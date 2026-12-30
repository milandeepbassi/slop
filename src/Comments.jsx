import React, {useCallback, useEffect, useRef, useState} from 'react'
import { ArrowUp, Flag, MessageCircle, RotateCw, Trash2 } from 'lucide-react'
import { api, post } from './api.js'
import { Avatar, Cover, Dialog, ErrorNote, Spinner } from './ui.jsx'
import { useProfile } from './Profile.jsx'
import { accountOf, block, useBlocked } from './blocks.js'

const colors = ['#77e1da','#fcbb7d','#b5a1ff','#91cafe','#def176','#ffacbf']
const colorFor = name => colors[Array.from(name).reduce((h,c)=>(h*31+c.codePointAt(0))>>>0,0)%colors.length]
function age(iso) {
  const t=Math.max(0,Math.round((Date.now()-Date.parse(iso))/1000))
  if (t<60) return 'now'
  if (t<3600) return Math.floor(t/60)+'m'
  if (t<86400) return Math.floor(t/3600)+'h'
  if (t<604800) return Math.floor(t/86400)+'d'
  return new Date(iso).toLocaleDateString(undefined,{month:'short',day:'numeric'})
}

export default function Comments({game,hydrated,close,onComments}) {
  const {profile,ensureProfile,refreshProfile}=useProfile()
  const [items,setItems]=useState(null)
  const blocked=useBlocked()
  const shown=items?.filter(c=>c.mine || !blocked.includes(accountOf(c.author)))
  const [cursor,setCursor]=useState(null)
  const [draft,setDraft]=useState('')
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [working,setWorking]=useState('')
  const [confirm,setConfirm]=useState('')
  const box=useRef()
  const list=useRef()
  const request=useRef(0)
  const viewer=useRef(profile?.username)
  const base='/games/'+game.id+'/comments'
  const remaining=280-Array.from(draft).length
  const load=useCallback(async (cursor=null,quiet=false)=>{
    const n=++request.current
    if(!quiet){setError('');setWorking('read');setNotice('')}
    try {
      await hydrated.current
      if(n!==request.current) return
      const data=await api(base+(cursor?'?cursor='+encodeURIComponent(cursor):''))
      if(n!==request.current) return
      setItems(prev=>cursor ? [...prev,...data.comments.filter(c=>!prev.some(p=>p.id===c.id))] : data.comments)
      setCursor(data.nextCursor)
      onComments(game.id,data.commentCount)
      if(!quiet && !cursor && list.current) list.current.scrollTop=0
    } catch(e) {
      if(n===request.current && !quiet) setError(e.message)
    } finally {
      if(n===request.current && !quiet) setWorking('')
    }
  },[base,game.id,hydrated,onComments])
  useEffect(()=>{
    load()
    return ()=>{request.current++}
  },[load])
  useEffect(()=>{
    if(working || viewer.current===profile?.username) return
    viewer.current=profile?.username
    setConfirm('')
    load(null,true)
  },[profile?.username,working,load])
  useEffect(()=>{
    if(working||confirm||!items||items.length>20) return
    const refresh=()=>{if(!document.hidden && list.current?.scrollTop===0) load(null,true)}
    const timer=setInterval(refresh,30000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
  },[load,working,items,confirm])
  useEffect(()=>{
    const vv=window.visualViewport
    const fit=()=>box.current?.closest('dialog')?.style.setProperty('--chat-height',(vv?.height||window.innerHeight)+'px')
    fit()
    vv?.addEventListener('resize',fit)
    return ()=>vv?.removeEventListener('resize',fit)
  },[])
  async function send(e) {
    e.preventDefault()
    if(working || !items || remaining<0 || !draft.trim()) return
    const n=++request.current
    setWorking('send')
    setError('')
    setNotice('')
    setConfirm('')
    try {
      const account=await ensureProfile()
      if(n!==request.current) return
      if(!account) {
        box.current?.focus({preventScroll:true})
        return
      }
      const result=await post(base,{text:draft.trim()})
      setItems(old=>[result.comment,...(old||[]).filter(c=>c.id!==result.comment.id)])
      onComments(game.id,result.commentCount)
      setDraft('')
      box.current?.blur()
      if(list.current) list.current.scrollTop=0
      setNotice('Comment posted')
    }catch(e){
      if(e.status===401) await refreshProfile().catch(()=>{})
      setError(e.message)
    }
    finally{setWorking('')}
  }
  async function moderate(item) {
    if(working) return
    request.current++
    setWorking(item.id)
    setError('')
    setNotice('')
    try {
      const path=base+'/'+item.id
      const data=item.mine ? await api(path,{method:'DELETE',data:{}}) : await post(path+'/report',{})
      setItems(old=>old.filter(c=>c.id!==item.id))
      onComments(game.id,data.commentCount)
      setNotice(item.mine?'Comment deleted':'Report sent for review')
      setConfirm('')
    } catch(e){setError(e.message)}
    finally{setWorking('')}
  }
  return <Dialog title="Comments" className="comments" close={close} busy={!!working && working!=='read'}>
    <div className="chat-game">
      <Cover game={game}/>
      <strong className="one-line">{game.title}</strong>
      {items && <span className="chat-count">{(game.commentCount || 0).toLocaleString()}</span>}
      <button className="small-icon" aria-label="Refresh comments" disabled={!!working} onClick={()=>{setConfirm('');load()}}><RotateCw size={16}/></button>
    </div>
    <section className="thread" aria-label="Game comments" ref={list}>
      {!items && <div className="thread-state">{working?<Spinner label="Loading comments"/>:<button className="secondary" onClick={()=>load()}>Try again</button>}</div>}
      {shown?.length===0 && !cursor && <div className="thread-state">
        <span className="bubble"><MessageCircle size={30}/></span>
        <h3>First one here</h3><p>Share a tip or the score to beat.</p>
      </div>}
      {shown?.map(c=><article key={c.id} className="comment">
        <Avatar color={colorFor(c.author)}/>
        <div className="message">
          <div className="byline"><b>{c.author}</b>{c.mine && <span>You</span>}<time dateTime={c.createdAt} title={new Date(c.createdAt).toLocaleString()}>{age(c.createdAt)}</time></div>
          <p dir="auto">{c.text}</p>
          {confirm===c.id && <div className="comment-confirm">
            <strong>{c.mine?'Delete this comment?':'Report this comment for review?'}</strong>
            <button className="text-link" disabled={!!working} onClick={()=>setConfirm('')}>Cancel</button>
            <button className="text-link warning" disabled={!!working} onClick={()=>moderate(c)}>
              {working===c.id ? <Spinner/> : c.mine?'Delete':'Send report'}
            </button>
            {!c.mine && accountOf(c.author) && <button className="text-link warning" disabled={!!working} onClick={()=>{
              block(accountOf(c.author));setConfirm('');setNotice(c.author+' blocked. Unblock from You.')
            }}>Block {c.author}</button>}
          </div>}
        </div>
        <button disabled={!!working} className="comment-action" aria-label={c.mine?'Delete comment':'Report comment'}
          title={c.mine?'Delete comment':'Report comment'} onClick={()=>{setNotice('');setError('');setConfirm(old=>old===c.id?'':c.id)}}>
          {c.mine?<Trash2 size={16}/>:<Flag size={15}/>}
        </button>
      </article>)}
      {cursor && <button className="text-link older" disabled={!!working} onClick={()=>load(cursor)}>{working==='read'?<Spinner/>:'Show earlier comments'}</button>}
    </section>
    <form className="composer" onSubmit={send}>
      <ErrorNote message={error}/>
      {notice && <span role="status" className="chat-notice">{notice}</span>}
      <div className="compose-row">
        <textarea aria-label="Add a comment" rows={2} maxLength={560} ref={box} placeholder="Add a comment…" value={draft} onChange={e=>{
          setDraft(e.target.value);setNotice('');setError('')
        }} readOnly={working==='send'} onKeyDown={e=>{
          if(e.key==='Enter' && !e.nativeEvent.isComposing && (e.ctrlKey || e.metaKey)) send(e)
        }}/>
        <button className="primary send-comment" aria-label="Post comment" disabled={!!working || !items || !draft.trim() || remaining<0}>
          {working==='send'?<Spinner/>:<ArrowUp size={21}/>}
        </button>
      </div>
      <div className="compose-hint">
        {profile ? <span>Public as @{profile.username}. No links or contact details.</span> :
          <button className="text-link" type="button" disabled={!!working} onClick={()=>ensureProfile().catch(e=>setError(e.message))}>
            Claim a username or sign in to post
          </button>}
        <span className={remaining<0?'warning':''}>{remaining}</span></div>
    </form>
  </Dialog>
}
