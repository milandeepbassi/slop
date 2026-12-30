import React, {useContext, useEffect, useMemo, useState} from 'react'
import {Users} from 'lucide-react'
import {api, availableGames} from './api.js'
import {colorFor} from './Comments.jsx'
import {Avatar, Empty, FollowContext, OpenPlayer, Spinner} from './ui.jsx'

export function FollowingList({games,children,explore}) {
  const {following,games:made,ready,markSeen,refresh}=useContext(FollowContext)
  const openPlayer=useContext(OpenPlayer)
  const [older,setOlder]=useState(()=>new Map())
  const known=useMemo(()=>new Map(games.map(g=>[g.id,g])),[games])
  useEffect(()=>{refresh()},[refresh])
  useEffect(()=>{markSeen()},[markSeen])
  // The feed only carries the latest AI games. Fetch any that have left it.
  const missing=made.filter(g=>!known.has(g.id) && !older.has(g.id)).map(g=>g.id).join()
  useEffect(()=>{
    if(!missing)return
    let left=false
    Promise.all(missing.split(',').map(async id=>{
      try { return [id,availableGames({games:[(await api('/games/'+id)).game]}).games[0]] }
      catch { return [id,undefined] }
    })).then(found=>{if(!left)setOlder(old=>new Map([...old,...found]))})
    return ()=>{left=true}
  },[missing])
  const list=useMemo(()=>made.map(g=>known.get(g.id) || older.get(g.id)).filter(Boolean),[made,known,older])
  if(!ready)return <div className="player-loading"><Spinner label="Loading who you follow"/></div>
  if(!following.length)return <Empty icon={Users} title="You’re not following anyone yet"
    copy="Tap Follow on a game or a profile to find that player’s games here." action="Explore games" onAction={explore}/>
  return <>
    <ul className="following-people" aria-label="Players you follow">{following.map(name=><li key={name}>
      <button onClick={()=>openPlayer(name)} aria-label={'View @'+name+'’s profile'}><Avatar color={colorFor('@'+name)}/><span className="one-line">@{name}</span></button>
    </li>)}</ul>
    {list.length ? children(list) : missing ? <div className="player-loading"><Spinner label="Loading their games"/></div> :
      <p className="following-none">Games they publish will appear here.</p>}
  </>
}
