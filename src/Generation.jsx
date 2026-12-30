import React, {useEffect, useRef, useState} from 'react'
import {ArrowRight, ChevronRight, Link2, Sparkles, Dices, Play, X, WandSparkles} from 'lucide-react'
import {api} from './api.js'
import {Cover, Dialog, ErrorNote, Spinner} from './ui.jsx'
import {useProfile} from './Profile.jsx'
import {simpleNumber} from './model.js'
import {newMix} from '../mix/index.mjs'
import './generation.css'

const usd = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
const count = new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1})
const money = n=>usd.format(Math.floor(n/10000)/100)
const short = n=>n>=1000_000_000 ? '$'+count.format(Math.floor(n/1e6)) : money(n).replace(/\.00$/,'')
const states = {ready:'Ready',building:'Designing a game',day:'Daily stop',month:'Monthly stop',paused:'Paused'}
const remaining = g=>money(g.month.remainingMicros)+' left this month'
const validBudget = b=>b?.visible && states[b.state] && b.month && b.day && Number.isSafeInteger(b.totalGames)
const example='Make me a space shooter where I’m a bunny blasting stars, dodging meteors and fighting a giant bat at the end.'
const stopped={
  day:'Today’s AI budget is used up. Try again after midnight UTC.',
  month:'This month’s AI budget is used up. Try again next month.',
  paused:'AI generation is paused right now.',
  building:'A game is being built. Please wait a moment.'
}

export function useGeneration(load) {
  const [budget,setBudget]=useState()
  const [creating,setCreating]=useState(false)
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
  async function requestGame(idea) {
    const prompt=idea.trim()
    if(pending.current || !budget?.prompts || budget.state!=='ready' || !prompt || prompt.length>240) return
    pending.current=true
    setError('')
    try {
      if(!await ensureProfile()) return
      setCreating(true)
      const result=await api('/generation',{method:'POST',data:{prompt},timeout:195000})
      const {id,game}=result
      if(!/^ai-[a-f0-9]{24}$/.test(id) || game?.id!==id || game.source!=='ai' || game.url!=='/games/studio/index.html')
        throw Error('Slop couldn’t confirm the result. Check My games before trying again.')
      if(validBudget(result.budget)){
        revision.current++
        setBudget(result.budget)
      }else refresh.current()
      return game
    } catch(e) {
      setError(e.status ? e.message : 'Slop couldn’t confirm the result. Check My games before trying again.')
      if(e.status===401)refreshProfile().catch(()=>{})
      refresh.current()
    } finally {
      pending.current=false
      setCreating(false)
    }
  }
  return {budget,creating,error,requestGame,refresh:refresh.current,clearError:()=>setError('')}
}

const budgetTitle = b=>'AI game budget · '+(b.offline?'Last update · ':'')+remaining(b)+' · '+simpleNumber(b.totalGames)+' generated'

export function GenerationButton({budget:b,open}) {
  if(!b) return null
  const title=budgetTitle(b)
  return <button className="generation" onClick={()=>open('budget')} aria-label={title} title={title}>
    <Sparkles size={15} strokeWidth={2.3}/>
    <span>{b.offline?'Offline':short(b.month.remainingMicros)}<span className="gen-more">{b.offline?'':' left'}</span></span>
    <span className="gen-count">{count.format(b.totalGames)} AI<span className="gen-more"> {b.totalGames===1?'game':'games'}</span></span>
  </button>
}

export function CreateDialog({budget:b,close,prompt,submit,open}) {
  const left=b?.month.limitMicros>0 ? 100*b.month.remainingMicros/b.month.limitMicros : 0
  return <Dialog title="Make a game" close={close}>
    <div className="sheet-body create-sheet">
      {prompt && <button className="create-row lead" onClick={prompt}>
        <Sparkles size={22}/><span><strong>Generate a game</strong><span>Describe an idea and AI builds it</span></span><ChevronRight size={18}/>
      </button>}
      <button className="create-row" onClick={submit}>
        <Link2 size={22}/><span><strong>Submit your own</strong><span>Already made one? Add its link</span></span><ChevronRight size={18}/>
      </button>
      {b && <button className="create-budget" aria-label={budgetTitle(b)} onClick={()=>open('budget')}>
        <span><span><strong>{money(b.month.remainingMicros)} left</strong> {b.offline?'at last update':'for AI games this month'}</span><span>{simpleNumber(b.totalGames)} made</span></span>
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

export function GenerationDialog({budget:b,close,move,prompt}) {
  return <Dialog title="AI game budget" close={close}>
    <div className="sheet-body gen-sheet">
      {!b ? <p className="body-copy">The counter is unavailable right now.</p> : <>
        <div className="gen-total">
          <div><Sparkles size={18}/><strong>{simpleNumber(b.totalGames)}</strong> AI {b.totalGames===1?'game':'games'} created</div>
          <span data-running={['ready','building'].includes(b.state)&&!b.offline}>{b.offline?'Last update':states[b.state]}</span>
        </div>
        <Allowance label="Today" period={b.day}/>
        <Allowance label="This month" period={b.month}/>
        <p className="body-copy">Slop reserves the cost of each new game before it starts. If the next game won’t fit, generation stops. The daily budget resets at midnight UTC.</p>
        <p className="subtle">These figures track Slop’s generation budget in USD. They include pending requests. Playing games and using Slop Mix are always free.</p>
      </>}
      {b?.prompts && <button className="primary" onClick={prompt}><Sparkles size={17}/>Generate a game</button>}
      <button className="row-action" onClick={()=>move(newMix())}><Dices size={19}/><span>Play a fresh Slop Mix</span><ArrowRight size={17}/></button>
    </div>
  </Dialog>
}

export function PromptDialog({generation,generate,close}) {
  const {profile,ready}=useProfile()
  const {budget,creating,error,clearError,refresh}=generation
  const [idea,setIdea]=useState('')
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
  return <Dialog title="Generate a game" className="prompt-sheet" close={close}>
    {creating ? <div className="sheet-body prompt-progress" role="status">
      <Spinner label="Generating"/><h3>Making your game…</h3>
      <p className="body-copy">This can take up to three minutes. Leave this open to play as soon as it’s ready, or keep browsing. You’ll find it under You → My games.</p>
      <button className="secondary" onClick={close}>Keep browsing</button>
    </div> : <div className="sheet-body prompt-body">
      <div className="field prompt-field">
        <span><label htmlFor="game-idea">Describe your game</label><em>{idea.length} / 240</em></span>
        <textarea id="game-idea" ref={input} rows={4} maxLength={240} autoComplete="off" placeholder={example}
          aria-describedby="prompt-privacy" value={idea} onChange={e=>edit(e.target.value)}/>
        {!idea.trim() ? <button className="text-link" onClick={()=>{edit(example);input.current.focus()}}>
          <WandSparkles size={15}/>Use example</button> : <button className="text-link prompt-clear"
            onClick={()=>{edit('');input.current.focus()}}><X size={15}/>Clear</button>}
      </div>
      <p id="prompt-privacy" className="subtle">The AI provider sees your prompt. Your game is public under {profile ? <strong>@{profile.username}</strong> : 'your username'}.</p>
      <ErrorNote message={error || unavailable}/>
      <button className="primary" disabled={!ready || !idea.trim() || !!unavailable} onClick={()=>generate(idea)}>
        <Sparkles size={18}/>Generate
      </button>
    </div>}
  </Dialog>
}

export function GameReady({game,play,dismiss}) {
  return <div className="game-ready appear" role="status">
    <Cover game={game}/>
    <div><small>Your game is ready</small><strong className="one-line">{game.title}</strong></div>
    <button className="primary" onClick={()=>play(game.id)}><Play size={14} fill="currentColor"/>Play</button>
    <button className="small-icon" onClick={dismiss} aria-label="Dismiss"><X size={18}/></button>
  </div>
}
