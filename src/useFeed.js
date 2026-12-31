import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { read } from './api.js'
import { Journey } from './order.js'
import { mixGame } from '../mix/index.mjs'

export function useFeed(games, id, recents, mixState, shown) {
  const journey=useRef()
  const learned=useRef({text:'null',taste:null})
  const [ids,setIds]=useState([])
  const byId=useMemo(()=>new Map(games.map(game=>[game.id,game])),[games])
  useLayoutEffect(()=>{
    if(!journey.current)journey.current=new Journey()
    // Keep the same object until the player's taste changes.
    const taste=JSON.stringify(read('taste',null))
    if(taste!==learned.current.text)learned.current={text:taste,taste:JSON.parse(taste)}
    setIds(journey.current.seek(games,id,recents,byId,shown,learned.current.taste).ids)
  },[games,id,byId])
  // Legacy share links and saved cards are still playable on direct visits.
  const entries=ids.map(key=>byId.get(key)||mixGame(key,mixState[key])).filter(Boolean)
  if(entries.some(game=>game.id===id))return entries
  const linked=mixGame(id,mixState[id])
  return linked?[linked,...games.slice(0,6)]:games
}
