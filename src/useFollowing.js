import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, UserCheck, UserMinus } from 'lucide-react'
import { api, post, read, write } from './api.js'
import { useProfile } from './Profile.jsx'

// The live site serves a fixed list of routes, so following shares this one.
const path='/games/all/comments'
const empty={following:[],games:[]}

// Who this username follows, and the newest games those players made. Games
// this device hasn't listed yet count as fresh.
export function useFollowing(notify) {
  const {profile,ensureProfile}=useProfile()
  const user=profile?.username
  const [state,setState]=useState(null)
  const [seen,setSeen]=useState([])
  const busy=useRef(false)
  const revision=useRef(0)
  const loadedAt=useRef(0)
  const saw=useCallback((name,ids)=>{
    setSeen(ids)
    write('followSeen',{user:name,ids})
  },[])
  const refresh=useCallback(async()=>{
    if(!user || busy.current)return
    const rev=++revision.current
    try {
      const next=await api(path+'?following=1')
      if(rev!==revision.current)return
      loadedAt.current=Date.now()
      const known=read('followSeen',null)
      // Nothing is news the first time a player signs in on a device.
      if(known?.user===user && Array.isArray(known.ids))setSeen(known.ids)
      else saw(user,next.games.map(g=>g.id))
      setState({...next,user})
    } catch { /* Following is extra. The next visit tries again. */ }
  },[user,saw])
  useEffect(()=>{
    revision.current++
    if(!user)return setState(null)
    refresh()
    const visible=()=>{if(!document.hidden && Date.now()-loadedAt.current>60000)refresh()}
    document.addEventListener('visibilitychange',visible)
    return ()=>document.removeEventListener('visibilitychange',visible)
  },[user,refresh])
  const mine=state?.user===user ? state : null
  const latest=useRef()
  latest.current=refresh
  const names=useMemo(()=>new Set(mine?.following),[mine])
  const toggle=async(name,on)=>{
    if(busy.current)return
    const who=await ensureProfile()
    if(!who || busy.current)return
    if(who.username===name)return notify('That’s you')
    busy.current=true
    let failed=false
    revision.current++
    const before=mine || {...empty,user:who.username}
    const others=before.following.filter(n=>n!==name)
    setState({...before,following:on ? [name,...others] : others,games:before.games.filter(g=>g.maker!==name)})
    try {
      const next=await post(path,{follow:name,on})
      setState({...next,user:who.username})
      // Games they made before you followed them aren't news.
      const known=read('followSeen',null)
      const old=known?.user===who.username && Array.isArray(known.ids) ? known.ids : null
      saw(who.username,next.games.filter(g=>!old || g.maker===name || old.includes(g.id)).map(g=>g.id))
      notify((on ? 'Following @' : 'Unfollowed @')+name,on ? UserCheck : UserMinus)
    } catch(error) {
      failed=true
      setState(mine)
      notify(error.message,AlertTriangle)
    } finally {
      busy.current=false
      if(failed)latest.current()
    }
  }
  const games=mine?.games || empty.games
  const fresh=games.filter(g=>!seen.includes(g.id)).length
  const markSeen=useCallback(()=>{if(user && games.length)saw(user,games.map(g=>g.id))},[user,games,saw])
  return {user,ready:!user || !!mine,names,following:mine?.following || empty.following,games,fresh,toggle,refresh,markSeen}
}
