import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Bookmark } from 'lucide-react'
import { api, read, write } from './api.js'
import { parseMix } from '../mix/index.mjs'

function votes(entry) {
  const vote=entry.vote ?? (entry.liked ? 1 : 0)
  return {vote, liked:vote===1, likeCount:entry.likeCount||0, dislikeCount:entry.dislikeCount||0}
}
function forecast(entry, vote) {
  const from=votes(entry)
  return {
    vote, liked:vote===1,
    likeCount:Math.max(0,from.likeCount + Number(vote===1) - Number(from.vote===1)),
    dislikeCount:Math.max(0,from.dislikeCount + Number(vote===-1) - Number(from.vote===-1)),
  }
}

export function useReactions({ current,setGames,updated,pending,hydrated,notify }) {
  const [mixState,setMixState]=useState(()=>read('mixState',{}))
  const inFlight=useRef(new Map())
  const patch=useCallback((id,changes)=>{
    if(!parseMix(id)) {
      setGames(list=>list.map(g=>g.id===id ? {...g,...changes} : g))
      return
    }
    setMixState(old=>{
      // Only keep the active page of unmarked generated games in memory.
      const next=Object.fromEntries(Object.entries(old).filter(([,s])=>s.saved || s.vote || s.liked))
      next[id]={...old[id],...changes}
      return next
    })
  },[setGames])
  useEffect(()=>{
    const keep=Object.fromEntries(Object.entries(mixState).filter(([,s])=>s.saved || s.vote || s.liked))
    if (!write('mixState',keep) && Object.keys(keep).length) notify('Only saved for this visit.',AlertTriangle)
  },[mixState,notify])
  useEffect(()=>{
    if (!parseMix(current)) return
    let dead=false
    const revision=updated.current.get(current)
    const timer=setTimeout(async()=>{
      try {
        await hydrated.current
        if(dead) return
        const {game}=await api('/games/'+current)
        if (dead || revision!==updated.current.get(current) || pending.current.has(current+':vote')) return
        patch(current,{...votes(game),commentCount:game.commentCount||0})
      } catch { /* A network error must not prevent playing a local game. */ }
    },140)
    return ()=>{ dead=true;clearTimeout(timer) }
  },[current,updated,pending,hydrated,patch])
  const onComments=useCallback((id,commentCount)=>{
    if(!Number.isSafeInteger(commentCount) || commentCount<0) return
    updated.current.set(id,(updated.current.get(id)||0)+1)
    patch(id,{commentCount})
  },[updated,patch])
  async function toggle(field, entry) {
    if(!entry) return
    const {id}=entry
    const saving=field==='saved'
    const key=id+':'+(saving?'saved':'vote')
    if(saving && entry.source==='mix'){
      patch(id,{saved:!entry.saved})
      notify(!entry.saved ? 'Saved this exact game' : 'Removed from saved',Bookmark)
      return
    }
    const desired=field==='up' ? 1 : -1
    const queue=inFlight.current.get(key)
    const value=saving ? !(queue?.next ?? entry.saved) : (queue?.next ?? votes(entry).vote)===desired ? 0 : desired
    const preview=saving ? {saved:value} : forecast(entry,value)
    patch(id,preview)
    // A quick second tap can cancel or change the first vote. Send only
    // the latest intent after a pending request, in server order.
    if(queue){queue.next=value;return}
    const job={next:value}
    inFlight.current.set(key,job)
    pending.current.add(key)
    let confirmed=entry
    try {
      const initial=await hydrated.current
      if(initial && !updated.current.has(id)) confirmed=initial.find(g=>g.id===id) || entry
      for(;;) {
        const request=job.next
        const data=saving ? {saved:request} : {vote:request}
        const {game:fresh}=await api('/games/'+id+'/state',{method:'PUT',data})
        confirmed=fresh
        if(request!==job.next) continue
        patch(id,saving ? {saved:fresh.saved} : votes(fresh))
        if(saving) notify(fresh.saved ? 'Saved to your library' : 'Removed from saved',Bookmark)
        break
      }
    } catch(error) {
      patch(id,saving ? {saved:confirmed.saved} : votes(confirmed))
      notify(error.message,AlertTriangle)
    } finally {
      updated.current.set(id,(updated.current.get(id)||0)+1)
      pending.current.delete(key)
      inFlight.current.delete(key)
    }
  }
  return {mixState,toggle,onComments}
}
