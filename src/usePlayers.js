import {useCallback, useEffect, useState} from 'react'
import {post} from './api.js'

const every = 30000
const quietFor = 10*60000

// While Slop is on screen, tell the server so. It counts who's here, keeps this
// browser's search open, and passes on anyone waiting for an opponent.
export function usePlayers(hydrated) {
  const [news,setNews]=useState({online:0,waiting:[]})
  const [found,setFound]=useState(null)
  const [quietUntil,setQuietUntil]=useState(0)
  useEffect(()=>{
    let timer, last=0, misses=0, disposed=false, busy=false
    async function check() {
      clearTimeout(timer)
      if(document.hidden || busy || disposed)return
      busy=true
      last=Date.now()
      try {
        // The first catalogue request sets the browser cookie.
        await hydrated.current
        if(disposed)return
        const {online,waiting,found}=await post('/matches',{here:true})
        if(disposed)return
        misses=0
        setNews({online,waiting})
        if(found)setFound(found)
      } catch {
        if(++misses>2 && !disposed)setNews({online:0,waiting:[]})
      } finally {
        busy=false
        if(!disposed)timer=setTimeout(check,every*Math.min(2**misses,8))
      }
    }
    const visible=()=>{
      clearTimeout(timer)
      if(!document.hidden)timer=setTimeout(check,Math.max(0,last+every/2-Date.now()))
    }
    check()
    document.addEventListener('visibilitychange',visible)
    return ()=>{
      disposed=true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange',visible)
    }
  },[hydrated])
  return {
    online:news.online, found, waiting:quietUntil>Date.now()?[]:news.waiting,
    clearFound:useCallback(()=>setFound(null),[]),
    accepted:gameId=>setNews(old=>({...old,waiting:old.waiting.filter(w=>w.gameId!==gameId)})),
    decline:()=>setQuietUntil(Date.now()+quietFor),
  }
}
