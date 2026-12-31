import React, {useCallback, useEffect, useRef, useState} from 'react'
import {Laptop, X} from 'lucide-react'
import {api} from './api.js'
import {ErrorNote, Spinner} from './ui.jsx'
import {useProfile} from './Profile.jsx'
import './computer.css'

/* Games that Slop Maker makes on the player's own computer. A phone sends the
  idea, and the app at home picks it up from Slop within half a minute. */
const ask=data=>api('/generation',{method:'POST',data})
const live=order=>order.state!=='published'

export function useComputer(wanted=true,published) {
  const {profile}=useProfile(),name=profile?.username
  const [seen,setSeen]=useState(null)
  const out=useRef(null),tell=useRef(published)
  tell.current=published
  const take=useCallback(next=>{
    if(!Array.isArray(next?.orders))return
    const now=new Set(next.orders.filter(order=>!live(order)).map(({id})=>id))
    if(out.current && [...now].some(id=>!out.current.has(id)))tell.current?.()
    out.current=now
    setSeen(next)
  },[])
  useEffect(()=>{
    setSeen(null)
    out.current=null
    if(!name || !wanted)return
    let over=false,timer
    async function look() {
      clearTimeout(timer)
      if(over || document.hidden)return
      try {
        const next=await ask({orders:true})
        if(over)return
        take(next)
        // Most players have no computer linked, so they ask only once.
        if(!next.computer && !next.orders?.some(live))return
      } catch(error) {if([400,401].includes(error.status))return}
      if(!over)timer=setTimeout(look,20_000)
    }
    look()
    document.addEventListener('visibilitychange',look)
    return ()=>{over=true;clearTimeout(timer);document.removeEventListener('visibilitychange',look)}
  },[name,wanted,take])
  const send=useCallback(async order=>take(await ask({order})),[take])
  return {computer:seen?.computer ?? null,orders:seen?.orders.filter(live) ?? [],send}
}

const sizes=[['full','Full game','For a computer screen. Takes hours'],['big','Big game','For phones too. Built in stages'],['quick','Quick game','For phones too. One version']]
const choice=(name,value,title,about,chosen,choose,disabled)=><label key={value}>
  <input type="radio" name={name} value={value} checked={chosen===value} disabled={disabled} onChange={()=>choose(value)}/>
  <span><strong>{title}</strong><small>{about}</small></span></label>

export function ComputerChoice({computer:{awake,able},home,setHome,size,setSize}) {
  const works=awake && able
  return <>
    <fieldset className="computer-choice"><legend>Who makes it?</legend>
      {choice('home','home','Your computer',works ? 'With your own AI plan, in Slop Maker' : awake ? 'Slop Maker isn’t signed in to ChatGPT or Claude' : 'Asleep, or Slop Maker isn’t open',home ? 'home' : 'slop',()=>setHome(true),!works)}
      {choice('home','slop','Slop',works ? 'In a few minutes' : 'In a few minutes. You can go on with it in Slop Maker later',home ? 'home' : 'slop',()=>setHome(false))}
    </fieldset>
    {home && <fieldset className="computer-choice"><legend>How big?</legend>{sizes.map(([value,title,about])=>choice('size',value,title,about,size,setSize))}</fieldset>}
  </>
}

const says={waiting:'Waiting for your computer',making:'Your computer is making it',paused:'Paused',ready:'Ready to publish',publish:'Publishing'}
function ComputerGame({order:{id,idea,title,state,note,size,game},send}) {
  const [busy,setBusy]=useState(false),[sure,setSure]=useState(false),[error,setError]=useState('')
  async function act(what) {
    setBusy(true)
    setError('')
    try {await send({id,[what]:true})} catch(e) {setError(e.message)} finally {setBusy(false);setSure(false)}
  }
  return <section className="making computer-game" aria-label={title || idea}>
    <div><Laptop size={18}/><strong className="one-line">{title || idea}</strong></div>
    <p className="subtle" role="status">{['making','publish'].includes(state) && <Spinner/>}<span>{says[state]}{state==='making' && note && ': '+note}</span></p>
    {state!=='making' && <ErrorNote message={note}/>}
    {state==='ready' && !game && <p className="subtle">Slop Maker has test-played it. Once you publish it, everyone can play it{size==='full' ? ' on a computer. You can add phones in Slop Maker' : ''}.</p>}
    <ErrorNote message={error}/>
    <div>
      {state==='ready' && <button className="primary" disabled={busy} onClick={()=>act('publish')}>{game ? 'Publish the update' : 'Publish'}</button>}
      {state!=='publish' && <button className="text-link" disabled={busy} onClick={()=>sure || state==='waiting' ? act('drop') : setSure(true)}><X size={15}/>
        {state==='waiting' ? 'Cancel' : !sure ? state==='making' ? 'Stop' : 'Remove from this list' : state==='making' ? 'Stop making it?' : 'It stays on your computer. Remove?'}</button>}
    </div>
  </section>
}
export const ComputerGames=({orders,send})=>orders.map(order=><ComputerGame key={order.id} order={order} send={send}/>)
