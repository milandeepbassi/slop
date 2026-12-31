import React, {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {ArrowUp, ChevronRight, Laptop, Paperclip, Play, Square} from 'lucide-react'
import {api, gameLink} from './api.js'
import {Dialog, ErrorNote, Spinner} from './ui.jsx'

/* Slop Maker's conversations on the phone: the list of games on the player's
  computer, and each game's chat. The computer sends a chat while it is open here. */
const says={waiting:'Waiting to start',working:'Making it',ready:'Ready',paused:'Paused'}
function ago(at) {
  const minutes=Math.max(0,Math.floor((Date.now()-at)/60_000))
  return minutes<1 ? 'now' : minutes<60 ? minutes+'m' : minutes<1440 ? Math.floor(minutes/60)+'h' : Math.floor(minutes/1440)+'d'
}

export function ComputerChats({chats,computer,reload}) {
  const [all,setAll]=useState(false),[open,setOpen]=useState(null)
  if(!chats.length)return null
  return <section className="computer-chats" aria-labelledby="computer-chats">
    <header><Laptop size={18}/><h2 id="computer-chats">On your computer</h2><span className="subtle">{computer?.awake ? 'Awake' : 'Asleep'}</span></header>
    {(all ? chats : chats.slice(0,4)).map(({id,title,state,problem,changed})=><button key={id} onClick={()=>setOpen({id,title})}>
      <i className={'chat-dot '+(problem ? 'problem' : state)}/><span className="one-line">{title}</span>
      <small>{problem ? 'Needs you' : state==='ready' ? ago(changed) : says[state]}</small><ChevronRight size={17}/></button>)}
    {chats.length>4 && !all && <button className="text-link" onClick={()=>setAll(true)}>Show all {chats.length}</button>}
    {open && <ComputerChat {...open} close={()=>{setOpen(null);reload?.()}}/>}
  </section>
}

function Line({kind,text,files}) {
  if(kind==='you')return <div className="said-you"><p>{text}</p>{files?.length>0 && <small><Paperclip size={12}/>{files.join(', ')}</small>}</div>
  if(kind==='problem')return <ErrorNote message={text}/>
  return <p className={'said-'+(['said','skipped','step','thought','work'].includes(kind) ? kind : 'note')}>{text}</p>
}

export function ComputerChat({id,title,close}) {
  const [chat,setChat]=useState(null),[error,setError]=useState(''),[draft,setDraft]=useState(''),[busy,setBusy]=useState(false),[sure,setSure]=useState(false)
  const thread=useRef(null),box=useRef(null),follow=useRef(true),known=useRef(null),latest=useRef(0),lost=useRef({})
  async function ask(data) {
    const turn=++latest.current,next=await api('/generation',{method:'POST',data:{chat:{id,...known.current===null ? {} : {stamp:known.current},...data}}})
    // An answer to an older question may come later.
    if(turn!==latest.current)return
    known.current=next.stamp
    setChat(last=>({...next,body:next.body===undefined ? last?.body ?? null : next.body}))
  }
  useEffect(()=>{
    let over=false,timer
    async function next() {
      clearTimeout(timer)
      if(over || document.hidden)return
      let wait=2500
      try {await ask();if(!over)setError('')} catch(e) {
        if(over)return
        setError(e.message)
        if([401,404].includes(e.status))return
        wait=e.status===429 ? 60_000 : 8000
      }
      if(!over) {clearTimeout(timer);timer=setTimeout(next,wait)}
    }
    next()
    document.addEventListener('visibilitychange',next)
    return ()=>{over=true;clearTimeout(timer);document.removeEventListener('visibilitychange',next)}
  },[id])
  useEffect(()=>{
    // The keyboard covers the bottom of a dialog without changing its size.
    const sheet=thread.current.closest('dialog'),view=window.visualViewport
    if(!view)return
    const fit=()=>{
      sheet.style.setProperty('--chat-height',view.height+'px')
      sheet.style.setProperty('--chat-bottom',Math.max(0,innerHeight-view.height-view.offsetTop)+'px')
      if(follow.current)thread.current.scrollTop=thread.current.scrollHeight
    }
    fit()
    view.addEventListener('resize',fit)
    view.addEventListener('scroll',fit)
    return ()=>{view.removeEventListener('resize',fit);view.removeEventListener('scroll',fit)}
  },[])
  useLayoutEffect(()=>{if(follow.current)thread.current.scrollTop=thread.current.scrollHeight},[chat])
  useLayoutEffect(()=>{
    box.current.style.height='auto'
    // It has no height until the dialog opens.
    if(box.current.scrollHeight)box.current.style.height=Math.min(box.current.scrollHeight,130)+'px'
  },[draft])
  async function act(kind,text) {
    setBusy(true)
    setError('')
    setSure(false)
    follow.current=true
    // Trying again after losing the connection sends the same message, not a second one.
    const key=lost.current.kind===kind && lost.current.text===text ? lost.current.key : crypto.randomUUID()
    lost.current={key,kind,text}
    try {
      await ask({ask:{id:key,kind,...text ? {text} : {}}})
      lost.current={}
      if(text)setDraft('')
    } catch(e) {setError(e.message)} finally {setBusy(false)}
  }
  const {body,awake=true,asks=[]}=chat ?? {},plan=body?.plan,state=body?.state ?? chat?.state
  const waiting=asks.filter(one=>!one.error),failed=asks.filter(one=>one.error),pending=kind=>waiting.some(one=>one.kind===kind)
  const resets=body?.problem?.until>Date.now() && new Date(body.problem.until).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})
  const canPublish=body?.made && !body.published && state!=='working'
  return <Dialog title={body?.title || chat?.title || title} className="comments computer-chat" close={close}>
    <div className="chat-game"><i className={'chat-dot '+(chat?.problem ? 'problem' : state ?? '')}/><span>{!chat ? 'Opening…' : !awake ? 'Your computer is asleep' : state==='working' && plan?.steps.length ? `Making it, step ${Math.min(plan.done+1,plan.steps.length)} of ${plan.steps.length}` : body?.published ? 'Published' : says[state]}</span>
      {body?.game && <a className="text-link" href={gameLink(body.game)}><Play size={14} fill="currentColor"/>Play on Slop</a>}</div>
    <div className="thread" ref={thread} role="log" aria-label="Chat" tabIndex={0} onScroll={({currentTarget:at})=>{follow.current=at.scrollHeight-at.scrollTop-at.clientHeight<40}}>
      {!body ? <div className="thread-state">{chat && !awake ? <p>Your computer is asleep, or Slop Maker isn’t open. Open it there to read this chat.</p> : !error && <><Spinner/><p>Getting the chat from your computer</p></>}</div> : <>
        {body.earlier && <p className="said-note">Earlier messages are on your computer.</p>}
        {body.lines.map((line,n)=><Line key={n} {...line}/>)}
        {state==='working' && awake && <p className="said-live" role="status"><Spinner/>{body.doing || 'Thinking'}</p>}
        {body.requests.map((text,n)=><div key={'next'+n} className="said-you later"><p>{text}</p><small>Up next</small></div>)}
      </>}
      {waiting.filter(one=>one.kind==='say').map(one=><div key={one.id} className="said-you later"><p>{one.text}</p>
        <small>{awake ? 'Sending to your computer' : 'Your computer gets this when it’s awake'}<button className="text-link" onClick={()=>ask({drop:one.id}).catch(e=>setError(e.message))}>Take back</button></small></div>)}
    </div>
    <div className="composer">
      {failed.map(one=><ErrorNote key={one.id} message={(one.kind==='say' ? '“'+(one.text.length>60 ? one.text.slice(0,60)+'…' : one.text)+'” wasn’t sent. ' : '')+one.error}/>)}
      <ErrorNote message={error}/>
      {body && state==='paused' && <div className="chat-next"><span>{resets ? `Your plan has reached its limit. It resets at ${resets}${body.waits ? ', and the game goes on by itself then.' : '.'}` : body.problem?.message ?? 'Paused'}</span>
        {body.unfinished && <button className="secondary" disabled={busy || !awake || pending('resume')} onClick={()=>act('resume')}>{body.problem ? 'Try again' : 'Continue'}</button>}</div>}
      {canPublish && <div className="chat-next"><span>{sure ? body.game ? 'It replaces the version on Slop.' : `Everyone on Slop can play it${body.screens==='desktop' ? ' on a computer' : ''}, right away.` : body.game ? 'This version isn’t on Slop yet.' : 'Only you have this game so far.'}</span>
        <button className={sure ? 'primary' : 'secondary'} disabled={busy || !awake || pending('publish')} onClick={()=>sure ? act('publish') : setSure(true)}>{pending('publish') ? <Spinner label="Publishing"/> : sure ? 'Publish now' : body.game ? 'Publish update' : 'Publish'}</button></div>}
      <form className="compose-row" onSubmit={e=>{e.preventDefault();if(draft.trim() && !busy)act('say',draft.trim())}}>
        <textarea ref={box} rows={1} maxLength={2000} aria-label="Ask for a change" placeholder={state==='working' ? 'Steer it' : 'Ask for a change'} value={draft} disabled={!chat} onChange={e=>setDraft(e.target.value)}
          onKeyDown={e=>{if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer:fine)').matches) {e.preventDefault();e.currentTarget.form.requestSubmit()}}}/>
        {state==='working' && awake && !draft.trim() ? <button type="button" className="secondary send-comment" aria-label="Stop" disabled={busy || pending('stop')} onClick={()=>act('stop')}><Square size={14} fill="currentColor"/></button>
          : <button className="primary send-comment" aria-label="Send" disabled={busy || !draft.trim()}><ArrowUp size={20}/></button>}
      </form>
    </div>
  </Dialog>
}
