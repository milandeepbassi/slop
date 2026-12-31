import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Journey } from './order.js'
import { mixGame } from '../mix/index.mjs'

export function useFeed(games, id, recents, mixState, shown) {
  const journey=useRef()
  const [ids,setIds]=useState([])
  const byId=useMemo(()=>new Map(games.map(game=>[game.id,game])),[games])
  useLayoutEffect(()=>{
    if(!journey.current)journey.current=new Journey()
    setIds(journey.current.seek(games,id,recents,byId,shown).ids)
  },[games,id,byId])
  // Legacy share links and saved cards are still playable on direct visits.
  const entries=ids.map(key=>byId.get(key)||mixGame(key,mixState[key])).filter(Boolean)
  if(entries.some(game=>game.id===id))return entries
  const linked=mixGame(id,mixState[id])
  return linked?[linked,...games.slice(0,6)]:games
}
