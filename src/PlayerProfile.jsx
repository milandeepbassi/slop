import React, {useCallback, useContext, useEffect, useMemo, useState} from 'react'
import {AlertTriangle, ArrowLeft, Gamepad2, Play, ThumbsUp, Trophy, UserX, Users} from 'lucide-react'
import {api, availableGames} from './api.js'
import {colorFor} from './Comments.jsx'
import {Tiles} from './Library.jsx'
import {simpleNumber} from './model.js'
import {Avatar, Cover, Empty, FollowButton, FollowContext, Spinner} from './ui.jsx'
import {mixGame} from '../mix/index.mjs'
import './player-profile.css'

const shownScores=12
const count=(n,one,many)=><><b>{simpleNumber(n)}</b> {n===1 ? one : many}</>

// Everything here is already public under this username, on their games and
// on leaderboards.
export default function PlayerProfile({username,games,bests,play,toggle,navigate,back}) {
  const [player,setPlayer]=useState(null)
  const [error,setError]=useState(null)
  const load=useCallback(async signal=>{
    setError(null)
    try {
      // The live site serves a fixed list of routes, so profiles share this one.
      const {player}=await api('/games/all/comments?player='+username)
      if(!signal?.aborted)setPlayer({...player,...availableGames({games:player.games})})
    } catch(e) { if(!signal?.aborted)setError(e) }
  },[username])
  useEffect(()=>{
    const leaving=new AbortController()
    load(leaving.signal)
    return ()=>leaving.abort()
  },[load])
  const known=useMemo(()=>new Map(games.map(g=>[g.id,g])),[games])
  // The app's own copy has this visit's votes and bookmarks.
  const made=useMemo(()=>player?.games.map(g=>known.get(g.id) || g)
    .sort((a,b)=>(b.createdAt || '').localeCompare(a.createdAt || '')) || [],[player,known])
  const scores=useMemo(()=>{
    const theirs=new Map(made.map(g=>[g.id,g]))
    // An improved game starts a new leaderboard. Skip places on its old ones.
    return (player?.scores || []).map(s=>({...s,entry:known.get(s.game) || theirs.get(s.game) || mixGame(s.game)}))
      .filter(s=>s.entry && s.version===(s.entry.version || '')).slice(0,shownScores)
  },[player,known,made])
  const total=field=>made.reduce((n,g)=>n+(g[field] || 0),0)
  const follow=useContext(FollowContext)
  // The count loaded with the page doesn't know about a tap made since.
  const now=player && follow.ready && follow.user && follow.user!==username ? follow.names.has(username) : player?.following
  const followers=player ? player.followers-Number(player.following)+Number(now) : 0
  const start=id=>play(made.find(g=>g.id===id))
  return <main className="library player-page">
    <div className="library-content">
      <header className="library-head">
        <button className="small-icon" aria-label="Back" onClick={back}><ArrowLeft size={21}/></button>
        <Avatar color={colorFor('@'+username)}/>
        <div className="player-title">
          <h1>@{username}</h1>
          {player && <p className="player-stats">
            <span><Gamepad2 size={16}/>{count(made.length,'game','games')}</span>
            {made.length>0 && <><span><Play size={15}/>{count(total('playCount'),'play','plays')}</span>
              <span><ThumbsUp size={15}/>{count(total('likeCount'),'upvote','upvotes')}</span></>}
            <span><Users size={15}/>{count(followers,'follower','followers')}</span>
          </p>}
        </div>
        {player && <FollowButton name={username} following={player.following}/>}
      </header>
      {error ? error.status===404 ?
        <Empty icon={UserX} title="Player not found" copy={error.message} action="Explore games" onAction={()=>navigate('explore')}/> :
        <Empty icon={AlertTriangle} title="The profile didn’t load" copy={error.message} action="Try again" onAction={()=>load()}/> :
      !player ? <div className="player-loading"><Spinner label="Loading profile"/></div> : <>
        {made.length>0 && <section aria-labelledby="player-games">
          <h2 id="player-games">Games</h2>
          <Tiles games={made} move={start} {...{bests,toggle}}/>
        </section>}
        {scores.length>0 && <section aria-labelledby="player-scores">
          <h2 id="player-scores">Best scores</h2>
          <ol className="player-scores">{scores.map(({entry,score,rank})=><li key={entry.id}>
            <button aria-label={'Play '+entry.title+', number '+rank+' with '+simpleNumber(score)} onClick={()=>play(entry)}>
              <Cover game={entry}/>
              <span className="score-game"><strong className="one-line">{entry.title}</strong><span>#{simpleNumber(rank)} on the leaderboard</span></span>
              <span className="player-score"><Trophy size={15}/>{simpleNumber(score)}</span>
            </button>
          </li>)}</ol>
        </section>}
        {!made.length && !scores.length && <Empty icon={Gamepad2} title="Nothing here yet"
          copy="Games they make and scores they set will appear here." action="Explore games" onAction={()=>navigate('explore')}/>}
      </>}
    </div>
  </main>
}
