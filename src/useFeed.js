import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Journey } from './order.js'
import { canMix, mixGame } from '../mix/index.mjs'
import { warmUp } from './maker.js'

export function useFeed(games, id, recents, mixState) {
  const journey = useRef()
  const previous = useRef({id:'',time:0})
  const [view,setView] = useState({ids:[],warm:[]})
  const byId=useMemo(()=>new Map(games.map(game=>[game.id,game])),[games])
  useLayoutEffect(()=>{
    if(!canMix) return
    if(!journey.current) journey.current=new Journey()
    const order=journey.current.seek(games,id,recents,byId)
    const now = performance.now()
    if(previous.current.id!==id) {
      const quick = !!previous.current.id && now-previous.current.time<940
      previous.current={id,time:now,quick}
    }
    setView({...order,warm:order.warm.slice(0,previous.current.quick?6:2)})
  },[games,id,byId])
  useEffect(()=>{
    if(!view.warm.length) return
    const timer=setTimeout(()=>warmUp(view.warm),previous.current.quick ? 0 : 100)
    return ()=>clearTimeout(timer)
  },[view])
  if (!canMix) return games
  const windowItems=view.ids.map(key=>byId.get(key) || mixGame(key,mixState[key])).filter(Boolean)
  if (windowItems.some(g=>g.id===id)) return windowItems
  const mix=mixGame(id,mixState[id])
  return mix?[mix,...games.slice(0,6)]:games
}
