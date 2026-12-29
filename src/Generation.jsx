import React, {useEffect, useState} from 'react'
import {ArrowRight, Sparkles, Dices} from 'lucide-react'
import {api} from './api.js'
import {Dialog} from './ui.jsx'
import {simpleNumber} from './model.js'
import {newMix} from '../mix/index.mjs'
import './generation.css'

const usd = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
const count = new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1})
const money = n=>usd.format(Math.floor(n/10000)/100)
const short = n=>n>=1000_000_000 ? '$'+count.format(Math.floor(n/1e6)) : money(n).replace(/\.00$/,'')
const states = {ready:'Ready',building:'Designing a game',day:'Daily stop',month:'Monthly stop',paused:'Paused'}
const remaining = g=>money(g.month.remainingMicros)+' left this month'

export function useGeneration(load) {
  const [budget,setBudget]=useState(null)
  useEffect(()=>{
    let disposed=false, busy=false, total, last=0, timer
    async function check() {
      if(disposed || busy || document.hidden || Date.now()-last<12000) return
      busy=true
      last=Date.now()
      try {
        const b=await api('/generation')
        if(disposed) return
        if(!b.visible){ setBudget(null);return }
        if(!states[b.state] || !b.month || !b.day || !Number.isSafeInteger(b.totalGames)) throw Error()
        setBudget(b)
        if(total!=null && b.totalGames>total) load(true)
        total=b.totalGames
      } catch {
        if(!disposed) setBudget(b=>b?{...b,offline:true}:null)
      } finally { busy=false }
    }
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
  return budget
}

export function GenerationButton({budget:b,open}) {
  if(!b) return null
  const title='AI game budget · '+(b.offline?'Last update · ':'')+remaining(b)+' · '+simpleNumber(b.totalGames)+' generated'
  return <button className="generation" onClick={()=>open('budget')} aria-label={title} title={title}>
    <Sparkles size={15} strokeWidth={2.3}/>
    <span>{b.offline?'Offline':short(b.month.remainingMicros)}<span className="gen-more">{b.offline?'':' left'}</span></span>
    <span className="gen-count">{count.format(b.totalGames)} AI<span className="gen-more"> {b.totalGames===1?'game':'games'}</span></span>
  </button>
}

function Allowance({label,period:p}) {
  const percent=p.limitMicros>0?100*p.remainingMicros/p.limitMicros:0
  return <section className="gen-period" aria-label={label}>
    <div><h3>{label}</h3><span>{simpleNumber(p.games)} {p.games===1?'game':'games'}</span></div>
    <div><strong>{money(p.remainingMicros)} left</strong><span>of {money(p.limitMicros)}</span></div>
    <div className="gen-track" aria-hidden="true"><i style={{width:percent+'%'}}/></div>
  </section>
}

export function GenerationDialog({budget:b,close,move}) {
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
      <button className="row-action" onClick={()=>move(newMix())}><Dices size={19}/><span>Play a fresh Slop Mix</span><ArrowRight size={17}/></button>
    </div>
  </Dialog>
}
