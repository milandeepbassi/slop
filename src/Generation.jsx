import React, {useEffect, useRef, useState} from 'react'
import {Check, ChevronRight, GitFork, Link2, Sparkles, Play, Undo2, X, WandSparkles} from 'lucide-react'
import {api, read, write} from './api.js'
import {playtest} from './playtest.js'
import {Cover, Creator, Dialog, ErrorNote, Spinner} from './ui.jsx'
import {useProfile} from './Profile.jsx'
import {simpleNumber} from './model.js'
import './generation.css'

const usd = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
const count = new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1})
const money = n=>usd.format(Math.floor(n/10000)/100)
const short = n=>n>=1000_000_000 ? '$'+count.format(Math.floor(n/1e6)) : money(n).replace(/\.00$/,'')
const states = {ready:'Ready',building:'Designing a game',day:'Daily stop',month:'Monthly stop',week:'Weekly stop',paused:'Paused'}
// A server with a weekly budget sends a week. An older one sends a day and a month.
const main = g=>g.week ? {...g.week,name:'this week'} : {...g.month,name:'this month'}
const remaining = g=>money(main(g).remainingMicros)+' left '+main(g).name
const validBudget = b=>b?.visible && states[b.state] && (b.week || b.month && b.day) && Number.isSafeInteger(b.totalGames)
const example='Make me a space shooter where I’m a bunny blasting stars, dodging meteors and fighting a giant bat at the end.'
const stopped={
  day:'Today’s AI budget is used up. Try again after midnight UTC.',
  month:'This month’s AI budget is used up. Try again next month.',
  week:'This week’s AI budget is used up. It refills on Monday.',
  paused:'AI generation is paused right now.',
  building:'A game is being built. Please wait a moment.'
}

const lost='Slop couldn’t confirm the result. Check My games before trying again.'
const rest=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const isId=id=>/^ai-[a-f0-9]{24}$/.test(id)
const newId=()=>'ai-'+Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('')
// The server can still be writing a game when a phone locks or a page reloads.
const longestWrite=5*60_000
const ask=data=>api('/generation',{method:'POST',data,timeout:300000})
// Another player's game can hold the generator for a moment.
async function patiently(data,tries=8) {
  for(;;) {
    try {return await ask(data)} catch(error) {
      if(--tries<=0 || (error.status && !['BUSY','UNCONFIRMED'].includes(error.code)))throw error
      await rest(6000)
    }
  }
}

// Two tabs must not finish the same draft at once.
function alone(run,skip=false) {
  if(!navigator.locks)return skip ? undefined : run()
  return navigator.locks.request('slop-making',{ifAvailable:true},lock=>lock || !skip ? run() : undefined)
}
async function waitForDraft(id,since) {
  for(;;) {
    try {return await ask({draft:id})} catch(error) {
      if((error.status && error.code!=='NO_DRAFT') || !(Date.now()-since<longestWrite))throw error
    }
    await rest(15000)
  }
}

/* A new game is written, played by a test in this browser, improved with what
  the test saw, tested again and only then published. The draft's ID is kept on
  this device, never the idea, so a reload picks up where it stopped. */
async function finishDraft(draft,prompt,show) {
  let best,score=-1
  for(let reviewed=draft.round>0;;reviewed=true) {
    show(reviewed ? 'check' : 'test')
    const result=await playtest(draft.recipe)
    // Without a result, trust the newer version.
    const now=result ? result.score : 2
    if(now>=score || (now===2 && score>0)) {best=draft;score=now}
    write('draft',{...read('draft'),id:best.id})
    if(draft.round>=2 || (reviewed && now>1))break
    show('improve')
    try {
      draft=(await patiently({draft:draft.id,report:result?.report || 'The test could not run on this device.',...(prompt && {prompt})})).draft
    } catch {break}
  }
  if(!score)throw Object.assign(Error('That game didn’t come out right, so it wasn’t published. Please try again.'),{status:503})
  show('publish')
  return patiently({publish:best.id})
}

const hourly='Each player can make 5 new games and 15 edits an hour. A remix counts as a new game.'

export function useGeneration(load) {
  const [budget,setBudget]=useState()
  const [creating,setCreating]=useState(null)
  const [error,setError]=useState('')
  const {ensureProfile,refreshProfile}=useProfile()
  const pending=useRef(false)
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
  // One deliberate click can start one request. Keep this in the app while
  // the sheet is closed so reopening it cannot submit a duplicate.
  // `change` holds the game to improve, remix or undo. Undo has no idea and
  // makes no model request, so a spent budget never blocks it.
  async function requestGame(idea,change) {
    const undo=change?.kind==='undo', prompt=undo ? undefined : idea.trim()
    if(pending.current || !budget?.prompts || (!undo && (budget.state!=='ready' || !prompt || prompt.length>240))) return
    pending.current=true
    setError('')
    try {
      if(!await ensureProfile()) return
      const data={prompt,...(change && {[change.kind]:change.game.id})}
      const tested=!change || change.kind==='remix'
      const result=await alone(async()=>{
        if(!tested) {setCreating(change);return ask(data)}
        const id=newId(),kind=change?.kind || 'new'
        const show=step=>setCreating({...change,kind,step})
        show('write')
        write('draft',{id,kind,at:Date.now()})
        const made=await ask({...data,test:id}).catch(error=>{
          if(error.status)throw error
          return waitForDraft(id,Date.now())
        })
        return made.draft ? finishDraft(made.draft,prompt,show) : made
      })
      if(tested)write('draft',null)
      const {id,game}=result
      if(!isId(id) || (change && (change.kind==='remix')===(id===change.game.id)) || game?.id!==id || game.source!=='ai' || game.url!=='/games/studio/index.html')
        throw Error(lost)
      if(validBudget(result.budget)){
        revision.current++
        setBudget(result.budget)
      }else refresh.current()
      return game
    } catch(e) {
      if(e.status && e.code!=='UNCONFIRMED')write('draft',null)
      setError(e.status ? e.message : lost)
      if(e.status===401)refreshProfile().catch(()=>{})
      refresh.current()
    } finally {
      pending.current=false
      setCreating(null)
    }
  }
  // Finish a game that a reload or a closed tab interrupted. Another open tab
  // may still be making it, so this only starts when nobody else is.
  async function resume() {
    const saved=read('draft')
    if(!saved || !isId(saved.id) || pending.current)return
    pending.current=true
    try {
      return await alone(async()=>{
        const kind=saved.kind==='remix' ? 'remix' : 'new',show=step=>setCreating({kind,step})
        show('write')
        const {draft}=await waitForDraft(saved.id,saved.at)
        const {id,game,budget:next}=await finishDraft(draft,undefined,show)
        write('draft',null)
        if(!isId(id) || game?.id!==id || game.source!=='ai')return
        if(validBudget(next))setBudget(next)
        return {game,kind}
      },true)
    } catch(e) {
      if(e.status && e.code!=='UNCONFIRMED')write('draft',null)
      // There may never have been a game to finish.
      if(e.code!=='NO_DRAFT')setError(e.status ? e.message : lost)
    } finally {
      pending.current=false
      setCreating(null)
    }
  }
  return {budget,creating,error,requestGame,resume,refresh:refresh.current,clearError:()=>setError('')}
}

const steps=[['write','Writing your game'],['test','Playing it to find problems'],['improve','Fixing and improving it'],['check','Playing it again'],['publish','Publishing it']]
function Steps({now}) {
  const at=steps.findIndex(([key])=>key===now)
  return <ol className="making-steps">{steps.map(([key,label],i)=>
    <li key={key} data-state={i<at ? 'done' : i===at ? 'now' : 'next'} aria-current={i===at ? 'step' : undefined}>
      <span>{i<at ? <Check size={14} strokeWidth={3}/> : i===at ? <Spinner/> : null}</span>{label}
    </li>)}</ol>
}
// Shown first in My games while something is being made.
export function MakingCard({creating}) {
  const {kind,step,game}=creating
  return <section className="making" role="status" aria-label="Being made">
    <div><Sparkles size={18}/><strong>{step ? kind==='remix' ? 'Your remix is being made' : 'Your new game is being made' : kind==='undo' ? 'Going back…' : 'Improving '+game.title}</strong></div>
    {step ? <><Steps now={step}/><p className="subtle">This usually takes 2 to 4 minutes. Keep Slop open. It will appear here when it’s ready.</p></>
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
        {b.week ? <>
          <Allowance label="This week" period={b.week}/>
          <p className="body-copy">{hourly}</p>
        </> : <>
          <Allowance label="Today" period={b.day}/>
          <Allowance label="This month" period={b.month}/>
        </>}
        <p className="body-copy">Slop reserves the cost of each new game before it starts. If the next game won’t fit, generation stops. {b.week ? 'The budget refills every Monday at midnight UTC.' : 'The daily budget resets at midnight UTC.'}</p>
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
  if(!['ai','seed','mix'].includes(game.source) || !budget?.prompts) return null
  return <div className={'change-buttons '+className}>
    {profile && game.owner===profile.username && <button onClick={()=>open('improve')}><WandSparkles size={15}/>Improve</button>}
    <button onClick={()=>open('remix')}><GitFork size={15}/>Remix</button>
  </div>
}

// Opens Improve with the crash filled in. Nothing is sent or spent until the
// creator presses Improve there.
export function FixButton({game,budget,open,error}) {
  const {profile}=useProfile()
  if(game.source!=='ai' || !budget?.prompts || !profile || game.owner!==profile.username) return null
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

export function PromptDialog({generation,generate,close,change}) {
  const {profile,ready}=useProfile()
  const {budget,creating,error,clearError,refresh}=generation
  const [idea,setIdea]=useState(change?.idea || '')
  const copy=changes[(creating || change)?.kind]
  const sample=copy?.example || example
  const input=useRef(null)
  const unavailable=!budget?.prompts ? 'AI generation is unavailable right now.' :
    budget.offline ? 'Reconnect to generate a game.' : stopped[budget.state]
  useEffect(()=>{
    if(creating || !refresh || !unavailable) return
    const timer=setInterval(refresh,budget?.state==='building'?6000:30000)
    return ()=>clearInterval(timer)
  },[creating,refresh,unavailable,budget?.state])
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
  },[creating])
  function edit(text) {
    setIdea(text)
    if(error)clearError()
  }
  return <Dialog title={copy?.title || 'Generate a game'} className="prompt-sheet" close={close}>
    {creating ? <div className="sheet-body prompt-progress" role="status">
      {!creating.step && <Spinner label="Generating"/>}<h3>{creating.kind==='undo' ? 'Going back…' : copy?.busy || 'Making your game…'}</h3>
      {creating.step && <Steps now={creating.step}/>}
      {creating.kind!=='undo' && <p className="body-copy">This usually takes {creating.step ? '2 to 4 minutes' : 'a minute or two'}. Leave this open to play as soon as it’s ready, or keep browsing Slop. {copy?.done || 'You’ll find it under You → My games.'}</p>}
      <button className="secondary" onClick={close}>Keep browsing</button>
    </div> : <div className="sheet-body prompt-body">
      {change && <div className="mini-game"><Cover game={change.game}/><div><strong>{change.game.title}</strong><Creator game={change.game}/></div></div>}
      <div className="field prompt-field">
        <span><label htmlFor="game-idea">{copy?.label || 'Describe your game'}</label><em>{idea.length} / 240</em></span>
        <textarea id="game-idea" ref={input} rows={4} maxLength={240} autoComplete="off" placeholder={sample}
          aria-describedby="prompt-privacy" value={idea} onChange={e=>edit(e.target.value)}/>
        {!idea.trim() ? <button className="text-link" onClick={()=>{edit(sample);input.current.focus()}}>
          <WandSparkles size={15}/>Use example</button> : <button className="text-link prompt-clear"
            onClick={()=>{edit('');input.current.focus()}}><X size={15}/>Clear</button>}
      </div>
      {change?.kind==='remix' && change.game.source!=='ai' && <p className="subtle">AI builds a new game from this one’s idea, so expect it to look different. The original stays as it is.</p>}
      <p id="prompt-privacy" className="subtle">The AI provider sees your prompt{change && ' and this game'}. {change?.kind==='improve'
        ? 'The new version replaces this one. Its name, link and votes stay the same.'
        : <>Your {change ? 'remix' : 'game'} is public under {profile ? <strong>@{profile.username}</strong> : 'your username'}{change ? ' and credits the original' : ', and anyone can remix it'}.</>}</p>
      {budget?.week && <p className="subtle">{hourly}</p>}
      <ErrorNote message={error || unavailable}/>
      <button className="primary" disabled={!ready || !idea.trim() || !!unavailable} onClick={()=>generate(idea,change)}>
        <Sparkles size={18}/>{copy?.verb || 'Generate'}
      </button>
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
