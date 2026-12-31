import React, {useEffect, useRef, useState} from 'react'
import {Check, ChevronRight, GitFork, Laptop, Link2, Sparkles, Play, Undo2, Users, X, WandSparkles} from 'lucide-react'
import {api, read, write} from './api.js'
import {StyleInput} from './CoverInput.jsx'
import {playtest} from './playtest.js'
import {Cover, Creator, Dialog, ErrorNote, Spinner} from './ui.jsx'
import {useProfile} from './Profile.jsx'
import {ComputerNote, ComputerGames, useComputer} from './Computer.jsx'
import {simpleNumber} from './model.js'
import {beyondTurns, wantsTwo} from '../server/gen/players.mjs'
import './generation.css'

const usd = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
const count = new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1})
const money = n=>usd.format(Math.floor(n/10000)/100)
const short = n=>n>=1000_000_000 ? '$'+count.format(Math.floor(n/1e6)) : money(n).replace(/\.00$/,'')
const states = {ready:'Ready',building:'Designing a game',day:'Daily stop',month:'Monthly stop',week:'Weekly stop',paused:'Paused'}
// A server with a weekly budget sends a week. One without gives each day a share of the month.
// Close to the end of a month, less can be left for the month than for the week.
const main = g=>g.week?.remainingMicros<=g.month.remainingMicros ? {...g.week,name:'this week'} : {...g.month,name:'this month'}
const remaining = g=>money(main(g).remainingMicros)+' left '+main(g).name
const validBudget = b=>b?.visible && states[b.state] && b.month && b.day && Number.isSafeInteger(b.totalGames)
const example='Make me a space shooter where I’m a bunny blasting stars, dodging meteors and fighting a giant bat at the end.'
const stopped={
  day:'Today’s AI budget is used up. Try again after midnight UTC.',
  month:'This month’s AI budget is used up. Try again next month.',
  week:'This week’s AI budget is used up. It refills on Monday.',
  paused:'AI generation is paused right now.',
  building:'Lots of games are being made right now. Please wait a moment.'
}

const lost='Slop couldn’t confirm the result. Check My games before trying again.'
const rest=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const isId=id=>/^ai-[a-f0-9]{24}$/.test(id)
const newId=()=>'ai-'+Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('')
// The server keeps writing a game when a phone locks or a page reloads. When the
// maker stays away it finishes the game too, and answers FINISHING until it is out.
const longestWrite=5*60_000
const ask=data=>api('/generation',{method:'POST',data,timeout:300000})
// The generator can be full for a moment.
async function patiently(data,tries=8) {
  for(;;) {
    try {return await ask(data)} catch(error) {
      if(--tries<=0 || (error.status && !['BUSY','UNCONFIRMED'].includes(error.code)))throw error
      await rest(6000)
    }
  }
}

// Games being made on this device. Only their IDs are kept, never the ideas, so
// a reload picks up where they stopped.
const mostMaking=3
const saved=()=>{const list=read('making',[]);return Array.isArray(list) ? list.filter(one=>isId(one?.key) && isId(one.id)) : []}
const keepDraft=(key,values)=>write('making',[...saved().filter(one=>one.key!==key),{...saved().find(one=>one.key===key),...values,key}])
const dropDraft=key=>write('making',saved().filter(one=>one.key!==key))

// Two tabs must not finish the same draft at once.
function alone(key,run,skip=false) {
  if(!navigator.locks)return skip ? undefined : run()
  return navigator.locks.request('slop-making-'+key,{ifAvailable:true},lock=>lock || !skip ? run() : undefined)
}
// Tests take turns, because two at once would slow each other down.
let testing=Promise.resolve()
const taketurn=recipe=>testing=testing.then(()=>playtest(recipe))
async function waitForDraft(id,since) {
  for(;;) {
    let finishing
    try {return await ask({draft:id})} catch(error) {
      finishing=error.code==='FINISHING'
      if(!finishing && ((error.status && error.code!=='NO_DRAFT') || !(Date.now()-since<longestWrite)))throw error
    }
    await rest(finishing ? 30000 : 15000)
  }
}

// The test stands still while Slop is hidden. Someone who comes back after a
// while may find that the server finished their game, so ask before going on.
function comingBack(key) {
  let left=document.hidden ? Date.now() : 0,stop
  const game=new Promise(resolve=>{
    async function look() {
      if(document.hidden) {left=Date.now();return}
      if(!left || Date.now()-left<60_000)return
      left=0
      try {
        const made=await ask({draft:key})
        if(made.game)resolve(made)
      } catch(error) {if(error.code==='FINISHING')resolve(waitForDraft(key,Date.now()))}
    }
    document.addEventListener('visibilitychange',look)
    stop=()=>document.removeEventListener('visibilitychange',look)
  })
  return {game,stop}
}

/* A new game is written, played by a test in this browser, improved with what
  the test saw, tested again and only then published. */
async function finishDraft(key,draft,prompt,show,style) {
  let best,score=-1
  for(let reviewed=draft.round>0;;reviewed=true) {
    show(reviewed ? 'check' : 'test')
    const back=comingBack(key)
    const result=await Promise.race([taketurn(draft.recipe),back.game]).finally(back.stop)
    if(result?.game)return result
    // Without a result, trust the newer version.
    const now=result ? result.score : 2
    if(now>=score || (now===2 && score>0)) {best=draft;score=now}
    keepDraft(key,{id:best.id})
    if(draft.round>=2 || (reviewed && now>1))break
    show('improve')
    try {
      const data={draft:draft.id,report:result?.report || 'The test could not run on this device.',...(prompt && {prompt})}
      // A long report leaves no room for the picture. The draft already follows it.
      const styled={...data,...(style && {style})}
      draft=(await patiently(new Blob([JSON.stringify(styled)]).size>16000 ? data : styled)).draft
    } catch(error) {
      if(error.code==='FINISHING')return waitForDraft(key,Date.now())
      break
    }
  }
  // Otherwise the server would publish it later.
  if(!score)await patiently({drop:key}).catch(()=>{})
  if(!score)throw Object.assign(Error('That game didn’t come out right, so it wasn’t published. Please try again.'),{status:503})
  show('publish')
  return patiently({publish:best.id}).catch(error=>{
    if(error.code==='FINISHING')return waitForDraft(key,Date.now())
    throw error
  })
}

const hourly='Each player can make 5 new games and 15 edits an hour, with up to 3 on the go at once. A remix counts as a new game.'

const sameGame=(jobs,change)=>change ? jobs.filter(job=>job.game?.id===change.game.id && (job.kind==='remix')===(change.kind==='remix')) : jobs

export function useGeneration(load) {
  const [budget,setBudget]=useState()
  const [creating,setCreating]=useState([])
  const [error,setError]=useState('')
  const {ensureProfile,refreshProfile}=useProfile()
  const starting=useRef(false)
  const jobs=useRef([])
  // Whether the open sheet is showing progress, rather than a new idea.
  const watching=useRef(false)
  const showJobs=next=>{jobs.current=next;setCreating(next)}
  const setJob=(key,values)=>showJobs(jobs.current.map(job=>job.key===key ? {...job,...values} : job))
  // Says whether the player was waiting for this one game, to open it for them.
  function endJob(key) {
    const watched=watching.current && jobs.current.length===1
    showJobs(jobs.current.filter(job=>job.key!==key))
    return watched
  }
  const revision=useRef(0)
  const refresh=useRef()
  useEffect(()=>{
    let disposed=false, busy=false, total, last=0, timer
    async function check(force=false) {
      if(disposed || busy || document.hidden || (force!==true && Date.now()-last<12000)) return
      busy=true
      last=Date.now()
      const before=revision.current
      try {
        const b=await api('/generation')
        if(disposed || before!==revision.current) return
        if(!b.visible){ setBudget(null);return }
        if(!validBudget(b)) throw Error()
        setBudget(b)
        if(total!=null && b.totalGames>total) load(true)
        total=b.totalGames
      } catch {
        if(!disposed && before===revision.current) setBudget(b=>b?{...b,offline:true}:null)
      } finally { busy=false }
    }
    refresh.current=()=>check(true)
    check()
    timer=setInterval(check,60000)
    window.addEventListener('online',check)
    document.addEventListener('visibilitychange',check)
    return ()=>{
      disposed=true
      clearInterval(timer)
      window.removeEventListener('online',check)
      document.removeEventListener('visibilitychange',check)
    }
  },[load])
  // One deliberate click starts one request. Keep it in the app while the sheet
  // is closed. Several can run at once, but only one change to the same game.
  // `change` holds the game to improve, remix or undo. Undo has no idea and
  // makes no model request, so a spent budget never blocks it.
  // `style` is a picture for the look of a new game or remix. It is only sent
  // along, never kept in this browser's storage.
  async function requestGame(idea,change,style) {
    const undo=change?.kind==='undo', prompt=undo ? undefined : idea.trim()
    if(starting.current || jobs.current.length>=mostMaking || !budget?.prompts ||
      (!undo && (budget.state!=='ready' || !prompt || prompt.length>240)) ||
      (change && change.kind!=='remix' && sameGame(jobs.current,change).length)) return
    starting.current=true
    setError('')
    const key=newId(),kind=change?.kind || 'new',tested=!change || kind==='remix'
    let entry
    try {
      if(!await ensureProfile()) return
      showJobs([...jobs.current,{key,kind,game:change?.game,...(tested && {step:'write'})}])
      starting.current=false
      const data={prompt,...(change && {[kind]:change.game.id}),...(tested && style && {style})}
      const result=!tested ? await ask(data) : await alone(key,async()=>{
        const show=step=>setJob(key,{step})
        keepDraft(key,{id:key,kind,at:Date.now()})
        const made=await ask({...data,test:key}).catch(error=>{
          if(error.status)throw error
          return waitForDraft(key,Date.now())
        })
        return made.draft ? finishDraft(key,made.draft,prompt,show,style) : made
      })
      dropDraft(key)
      const {id,game}=result
      if(!isId(id) || (change && (kind==='remix')===(id===change.game.id)) || game?.id!==id || game.source!=='ai' || game.url!=='/games/studio/index.html')
        throw Error(lost)
      if(validBudget(result.budget)){
        revision.current++
        setBudget(result.budget)
      }else refresh.current()
      entry=game
    } catch(e) {
      if(e.status && e.code!=='UNCONFIRMED')dropDraft(key)
      setError(e.status ? e.message : lost)
      if(e.status===401)refreshProfile().catch(()=>{})
      refresh.current()
    } finally {
      starting.current=false
      const watched=endJob(key)
      if(entry)entry={game:entry,watched}
    }
    return entry
  }
  // Finish games that a reload or a closed tab interrupted. Another open tab
  // may still be making them, so this only takes those that nobody else has.
  function resume(ready) {
    // Before several games could be made at once, there was one saved draft.
    const old=read('draft')
    if(isId(old?.id)) {
      write('draft',null)
      keepDraft(old.id,{id:old.id,kind:old.kind,at:old.at})
    }
    for(const {key,id,at,kind:type} of saved()) {
      if(jobs.current.some(job=>job.key===key))continue
      const kind=type==='remix' ? 'remix' : 'new'
      alone(key,async()=>{
        let made
        showJobs([...jobs.current,{key,kind,step:'write'}])
        try {
          const found=await waitForDraft(id,at)
          const {id:done,game,budget:next}=found.draft ? await finishDraft(key,found.draft,undefined,step=>setJob(key,{step})) : found
          dropDraft(key)
          if(!isId(done) || game?.id!==done || game.source!=='ai')return
          if(validBudget(next))setBudget(next)
          made=game
        } catch(e) {
          if(e.status && e.code!=='UNCONFIRMED')dropDraft(key)
          // There may never have been a game to finish.
          if(e.code!=='NO_DRAFT')setError(e.status ? e.message : lost)
        } finally {
          const watched=endJob(key)
          if(made)ready({game:made,kind,watched})
        }
      },true)
    }
  }
  return {budget,creating,error,watching,requestGame,resume,refresh:refresh.current,clearError:()=>setError('')}
}

const steps=[['write','Writing your game'],['test','Playing it to find problems'],['improve','Fixing and improving it'],['check','Playing it again'],['publish','Publishing it']]
function Steps({now}) {
  const at=steps.findIndex(([key])=>key===now)
  return <ol className="making-steps">{steps.map(([key,label],i)=>
    <li key={key} data-state={i<at ? 'done' : i===at ? 'now' : 'next'} aria-current={i===at ? 'step' : undefined}>
      <span>{i<at ? <Check size={14} strokeWidth={3}/> : i===at ? <Spinner/> : null}</span>{label}
    </li>)}</ol>
}
// Shown first in My games, one for each game being made.
export function MakingCard({job:{kind,step,game},brief}) {
  return <section className="making" role="status" aria-label="Being made">
    <div><Sparkles size={18}/><strong>{step ? kind==='remix' ? 'Your remix is being made' : 'Your new game is being made' : kind==='undo' ? 'Going back…' : 'Improving '+game.title}</strong></div>
    {step ? <><Steps now={step}/>{!brief && <p className="subtle">This usually takes 2 to 4 minutes. If you leave Slop, it finishes your game without you, which can take about 15 minutes. It will appear here when it’s ready.</p>}</>
      : <p className="subtle">{changes[kind]?.done || 'This only takes a moment.'}</p>}
  </section>
}

const budgetTitle = b=>'AI game budget · '+(b.offline?'Last update · ':'')+remaining(b)+' · '+simpleNumber(b.totalGames)+' generated'

export function GenerationButton({budget:b,open}) {
  if(!b) return null
  const title=budgetTitle(b)
  return <button className="generation" onClick={()=>open('budget')} aria-label={title} title={title}>
    <Sparkles size={15} strokeWidth={2.3}/>
    <span>{b.offline?'Offline':short(main(b).remainingMicros)}<span className="gen-more">{b.offline?'':' left'}</span></span>
    <span className="gen-count">{count.format(b.totalGames)} AI<span className="gen-more"> {b.totalGames===1?'game':'games'}</span></span>
  </button>
}

export function CreateDialog({budget:b,close,prompt,submit,open}) {
  const current=b && main(b),left=current?.limitMicros>0 ? 100*current.remainingMicros/current.limitMicros : 0
  return <Dialog title="Make a game" close={close}>
    <div className="sheet-body create-sheet">
      {prompt && <button className="create-row lead" onClick={prompt}>
        <Sparkles size={22}/><span><strong>Generate a game</strong><span>Describe an idea and AI builds it</span></span><ChevronRight size={18}/>
      </button>}
      <button className="create-row" onClick={submit}>
        <Link2 size={22}/><span><strong>Submit your own</strong><span>Already made one? Add its link</span></span><ChevronRight size={18}/>
      </button>
      {b && <button className="create-budget" aria-label={budgetTitle(b)} onClick={()=>open('budget')}>
        <span><span><strong>{money(current.remainingMicros)} left</strong> {b.offline?'at last update':'for AI games '+current.name}</span><span>{simpleNumber(b.totalGames)} made</span></span>
        <span className="gen-track" aria-hidden="true"><i style={{width:left+'%'}}/></span>
      </button>}
    </div>
  </Dialog>
}

function Allowance({label,period:p}) {
  const percent=p.limitMicros>0?100*p.remainingMicros/p.limitMicros:0
  return <section className="gen-period" aria-label={label}>
    <div><h3>{label}</h3><span>{simpleNumber(p.games)} {p.games===1?'game':'games'}</span></div>
    <div><strong>{money(p.remainingMicros)} left</strong><span>of {money(p.limitMicros)}</span></div>
    <div className="gen-track" aria-hidden="true"><i style={{width:percent+'%'}}/></div>
  </section>
}

export function GenerationDialog({budget:b,close,prompt}) {
  return <Dialog title="AI game budget" close={close}>
    <div className="sheet-body gen-sheet">
      {!b ? <p className="body-copy">The counter is unavailable right now.</p> : <>
        <div className="gen-total">
          <div><Sparkles size={18}/><strong>{simpleNumber(b.totalGames)}</strong> AI {b.totalGames===1?'game':'games'} created</div>
          <span data-running={['ready','building'].includes(b.state)&&!b.offline}>{b.offline?'Last update':states[b.state]}</span>
        </div>
        <Allowance label={b.week ? 'This week' : 'Today'} period={b.week || b.day}/>
        <Allowance label="This month" period={b.month}/>
        <p className="body-copy">{hourly}</p>
        <p className="body-copy">Slop reserves the cost of each new game before it starts. If the next game won’t fit, generation stops. {b.week ? 'The weekly budget refills on Monday at midnight UTC.' : 'The daily budget resets at midnight UTC.'}</p>
        <p className="subtle">These figures track Slop’s generation budget in USD. They include pending requests. Playing games is always free.</p>
      </>}
      {b?.prompts && <button className="primary" onClick={prompt}><Sparkles size={17}/>Generate a game</button>}
    </div>
  </Dialog>
}

const changes={
  improve:{title:'Improve with AI',label:'What should change?',verb:'Improve',
    example:'Make it harder over time, add a combo bonus and a bigger ending.',
    busy:'Improving your game…',done:'It replaces the current version when it’s ready.'},
  remix:{title:'Remix with AI',label:'How should your version differ?',verb:'Remix',
    example:'Set it underwater at night, and make everything twice as fast.',
    busy:'Making your remix…',done:'You’ll find it under You → My games.'}
}

export function ChangeButtons({game,budget,open,className=''}) {
  const {profile}=useProfile()
  // Submitted games run on their creators' own sites, so Slop can't change them.
  // Full games are changed in Slop Maker.
  if(!['ai','seed','mix'].includes(game.source) || game.screens || !budget?.prompts) return null
  return <div className={'change-buttons '+className}>
    {profile && game.owner===profile.username && <button onClick={()=>open('improve')}><WandSparkles size={15}/>Improve</button>}
    <button onClick={()=>open('remix')}><GitFork size={15}/>Remix</button>
  </div>
}

// Opens Improve with the crash filled in. Nothing is sent or spent until the
// creator presses Improve there.
export function FixButton({game,budget,open,error}) {
  const {profile}=useProfile()
  if(game.source!=='ai' || game.screens || !budget?.prompts || !profile || game.owner!==profile.username) return null
  // Ideas can't hold links or markup, and an error may look like either.
  const idea=('Fix this crash and keep everything else the same. The error was '+error.replace(/[<>&@:/\s]+/g,' ')).slice(0,240)
  return <button className="secondary" onClick={()=>open('improve',idea)}><WandSparkles size={16}/> Fix with AI</button>
}

function UndoImprovement({game,generate}) {
  const [sure,setSure]=useState(false)
  return <button className="text-link prompt-undo" onClick={()=>sure ? generate('',{kind:'undo',game}) : setSure(true)}>
    <Undo2 size={15}/>{sure ? 'Discard the current version?' : 'Undo the last improvement'}
  </button>
}

// Said before anything is made or spent, so nobody waits for a game that Slop
// can't make yet.
const limits={
  together:'Both players can’t move at the same time yet, so it will be turn-based.',
  crowd:'A match is for two people, so there’s no room for more players yet.',
  secret:'Both players see the whole board, so nothing can stay hidden from the other one yet.'
}
function TwoPlayerNote({idea}) {
  const missing=beyondTurns(idea)
  return <div className="two-player-note" role="status" data-limited={missing.length>0}>
    <Users size={18}/>
    <div>{missing.length>0 && <><strong>Slop can’t make all of this yet</strong>{missing.map(name=><p key={name}>{limits[name]}</p>)}</>}
      <strong>{missing.length ? 'What you’ll get' : 'A game for two phones'}</strong>
      <p>Two people take turns on the same board. Once it’s made, choose Play 2-player to invite a friend or find an opponent.</p>
    </div>
  </div>
}

export function PromptDialog({generation,generate,close,change}) {
  const {profile,ready}=useProfile()
  const {budget,creating,error,clearError,refresh,watching}=generation
  const [another,setAnother]=useState(false)
  const running=sameGame(creating,change)
  const mine=useComputer(!change),works=!!mine.computer?.awake && mine.computer.able
  // Their own plan is the better deal, unless they choose otherwise.
  const [chosen,setHome]=useState(null),home=!change && works && chosen!==false
  const [sent,setSent]=useState(''),[sending,setSending]=useState(false),[refused,setRefused]=useState('')
  const mostWords=home ? 1000 : 240
  const waiting=running.length>0 && !another && !sent, job=waiting && running.length===1 ? running[0] : null
  const full=creating.length>=mostMaking
  const [idea,setIdea]=useState(change?.idea || '')
  const [style,setStyle]=useState(null)
  const [preparing,setPreparing]=useState(false)
  const copy=changes[(job || change)?.kind]
  const sample=copy?.example || example
  const input=useRef(null)
  const unavailable=home ? undefined : !budget?.prompts ? 'AI generation is unavailable right now.' :
    budget.offline ? 'Reconnect to generate a game.' : stopped[budget.state] ||
    (full ? `You already have ${mostMaking} games being made. You can start another when one is done.` : undefined)
  useEffect(()=>{
    watching.current=waiting
    return ()=>{watching.current=false}
  },[waiting,watching])
  useEffect(()=>{
    if(waiting || full || !refresh || !unavailable) return
    const timer=setInterval(refresh,budget?.state==='building'?6000:30000)
    return ()=>clearInterval(timer)
  },[waiting,full,refresh,unavailable,budget?.state])
  useEffect(()=>{
    const sheet=input.current?.closest('dialog')
    if(!sheet)return
    if(matchMedia('(pointer:fine)').matches)input.current.focus({preventScroll:true})
    // Mobile keyboards can cover the bottom of a native dialog without
    // changing its layout viewport. Keep the sheet in the visible area.
    const view=window.visualViewport
    if(!view)return
    const fit=()=>{
      sheet.style.setProperty('--prompt-height',view.height+'px')
      sheet.style.setProperty('--prompt-bottom',Math.max(0,innerHeight-view.height-view.offsetTop)+'px')
    }
    fit()
    view.addEventListener('resize',fit)
    view.addEventListener('scroll',fit)
    return ()=>{
      view.removeEventListener('resize',fit)
      view.removeEventListener('scroll',fit)
      sheet.style.removeProperty('--prompt-height')
      sheet.style.removeProperty('--prompt-bottom')
    }
  },[waiting])
  async function sendHome() {
    setSending(true)
    setRefused('')
    const id=crypto.randomUUID()
    try {
      await mine.send({id,idea:idea.trim()})
      setSent(id)
      setIdea('')
    } catch(e) {setRefused(e.message)} finally {setSending(false)}
  }
  function edit(text) {
    setIdea(text)
    setRefused('')
    if(error)clearError()
  }
  return <Dialog title={copy?.title || 'Generate a game'} className="prompt-sheet" close={close}>
    {sent ? <div className="sheet-body prompt-progress">
      <h3>Sent to your computer</h3>
      <ComputerGames orders={mine.orders.filter(({id})=>id===sent)} chats={mine.chats.filter(({order})=>order===sent)} computer={mine.computer} send={mine.send}/>
      <p className="body-copy">You can close Slop. Your computer goes on while it’s awake, and you’ll find the game under You → My games.</p>
      <button className="primary" onClick={()=>setSent('')}><Sparkles size={18}/>Make another</button>
      <button className="secondary" onClick={close}>Keep browsing</button>
    </div> : waiting ? <div className="sheet-body prompt-progress" role="status">
      {job ? <>
        {!job.step && <Spinner label="Generating"/>}<h3>{job.kind==='undo' ? 'Going back…' : copy?.busy || 'Making your game…'}</h3>
        {job.step && <Steps now={job.step}/>}
        {job.kind!=='undo' && <p className="body-copy">This usually takes {job.step ? '2 to 4 minutes' : 'a minute or two'}. Leave this open to play as soon as it’s ready, or keep browsing Slop. {job.step && 'If you leave Slop, it finishes your game without you, which can take about 15 minutes. '}{copy?.done || 'You’ll find it under You → My games.'}</p>}
      </> : <>
        {running.map(one=><MakingCard key={one.key} job={one} brief/>)}
        <p className="body-copy">Each game appears under You → My games when it’s ready. It’s quickest if you keep Slop open. If you leave, Slop finishes it for you.</p>
      </>}
      <ErrorNote message={error}/>
      {!full && (!change || change.kind==='remix') && <button className="primary" onClick={()=>{if(!error){setIdea('');setStyle(null)}clearError();setAnother(true)}}><Sparkles size={18}/>Make another</button>}
      <button className="secondary" onClick={close}>Keep browsing</button>
    </div> : <div className="sheet-body prompt-body">
      {change && <div className="mini-game"><Cover game={change.game}/><div><strong>{change.game.title}</strong><Creator game={change.game}/></div></div>}
      <div className="field prompt-field">
        <span><label htmlFor="game-idea">{copy?.label || 'Describe your game'}</label><em>{idea.length} / {mostWords}</em></span>
        <textarea id="game-idea" ref={input} rows={4} maxLength={mostWords} autoComplete="off" placeholder={sample}
          aria-describedby="prompt-privacy" value={idea} onChange={e=>edit(e.target.value)}/>
        {!idea.trim() ? <button className="text-link" onClick={()=>{edit(sample);input.current.focus()}}>
          <WandSparkles size={15}/>Use example</button> : <button className="text-link prompt-clear"
            onClick={()=>{edit('');input.current.focus()}}><X size={15}/>Clear</button>}
      </div>
      {!change && mine.computer && <ComputerNote computer={mine.computer} {...{home,setHome}}/>}
      {!home && wantsTwo(idea) && <TwoPlayerNote idea={idea}/>}
      {change?.kind!=='improve' && !home && <StyleInput value={style} change={setStyle} onBusy={setPreparing}/>}
      {change?.kind==='remix' && change.game.source!=='ai' && <p className="subtle">AI builds a new game from this one’s idea, so expect it to look different. The original stays as it is.</p>}
      {home ? <p id="prompt-privacy" className="subtle">Slop passes your idea to your computer, and the AI you use there sees it. Nobody can play the game until you publish it.</p> : <><p id="prompt-privacy" className="subtle">The AI provider sees your prompt{change && (style ? ', this game' : ' and this game')}{style && ' and your picture'}. {style && 'Slop doesn’t keep the picture or show it to anyone. '}{change?.kind==='improve'
        ? 'The new version replaces this one. Its name, link and votes stay the same.'
        : <>Your {change ? 'remix' : 'game'} is public under {profile ? <strong>@{profile.username}</strong> : 'your username'}{change ? ' and credits the original' : ', and anyone can remix it'}.</>}</p>
      <p className="subtle">{hourly}</p></>}
      <ErrorNote message={home ? refused : error || unavailable}/>
      {idea.length>mostWords && <ErrorNote message={'Slop takes up to '+mostWords+' characters. Shorten your idea.'}/>}
      {home ? <button className="primary" disabled={!idea.trim() || sending} onClick={sendHome}><Laptop size={18}/>Make it on my computer</button> :
      <button className="primary" disabled={!ready || !idea.trim() || idea.length>mostWords || preparing || !!unavailable} onClick={()=>{setAnother(false);generate(idea,change,style)}}>
        <Sparkles size={18}/>{beyondTurns(idea).length ? 'Make it for two, in turns' : copy?.verb || 'Generate'}
      </button>}
      {change?.kind==='improve' && change.game.version && <UndoImprovement game={change.game} generate={generate}/>}
    </div>}
  </Dialog>
}

export function GameReady({game,kind,play,dismiss}) {
  return <div className="game-ready appear" role="status">
    <Cover game={game}/>
    <div><small>{{improve:'Your game is improved',remix:'Your remix is ready',undo:'Your game is back to the last version'}[kind] || 'Your game is ready'}</small><strong className="one-line">{game.title}</strong></div>
    <button className="primary" onClick={()=>play(game.id)}><Play size={14} fill="currentColor"/>Play</button>
    <button className="small-icon" onClick={dismiss} aria-label="Dismiss"><X size={18}/></button>
  </div>
}
