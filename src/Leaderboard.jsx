import React, {useCallback, useEffect, useRef, useState} from 'react'
import { RotateCw, Trophy } from 'lucide-react'
import { colorFor } from './Comments.jsx'
import { simpleNumber } from './model.js'
import { useProfile } from './Profile.jsx'
import { loadBoard } from './scores.js'
import { Avatar, Cover, Dialog, ErrorNote, PlayerLink, Spinner } from './ui.jsx'
import './leaderboard.css'

function Row({entry}) {
  return <li className={'score-row'+(entry.mine?' mine':'')}>
    <span className={'score-rank top-'+entry.rank}>{simpleNumber(entry.rank)}</span>
    <Avatar color={colorFor(entry.author)}/>
    <span className="score-name"><b className="one-line"><PlayerLink name={entry.author}/></b>{entry.mine && <em>You</em>}</span>
    <strong>{simpleNumber(entry.score)}</strong>
  </li>
}

export default function Leaderboard({game,best,hydrated,close}) {
  const {profile,ensureProfile}=useProfile()
  const [board,setBoard]=useState(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(true)
  const request=useRef(0)
  const latest=useRef()
  latest.current={game,best}
  const load=useCallback(async()=>{
    const n=++request.current
    setBusy(true)
    setError('')
    try {
      const data=await loadBoard(latest.current.game,latest.current.best,hydrated)
      if(n===request.current)setBoard(data)
    } catch(e) {
      if(n===request.current)setError(e.message)
    } finally {
      if(n===request.current)setBusy(false)
    }
  },[hydrated])
  // Claiming a username changes the name on this player's score.
  useEffect(()=>{
    load()
    return ()=>{request.current++}
  },[load,profile?.username])
  const mine=board?.mine
  return <Dialog title="Leaderboard" className="comments leaderboard" close={close}>
    <div className="chat-game">
      <Cover game={game}/>
      <strong className="one-line">{game.title}</strong>
      {board && <span className="chat-count">{simpleNumber(board.players)} {board.players===1?'player':'players'}</span>}
      <button className="small-icon" aria-label="Refresh leaderboard" disabled={busy} onClick={load}><RotateCw size={16}/></button>
    </div>
    <section className="thread" aria-label="Top scores">
      {!board && <div className="thread-state">{busy?<Spinner label="Loading leaderboard"/>:<button className="secondary" onClick={load}>Try again</button>}</div>}
      {board?.scores.length===0 && <div className="thread-state">
        <span className="bubble"><Trophy size={30}/></span>
        <h3>No scores yet</h3><p>Finish a round to take first place.</p>
      </div>}
      {!!board?.scores.length && <ol>{board.scores.map(entry=><Row key={entry.rank} entry={entry}/>)}</ol>}
    </section>
    <div className="board-foot">
      <ErrorNote message={error}/>
      {mine && !board.scores.some(entry=>entry.mine) && <ol aria-label="Your place"><Row entry={{...mine,mine:true}}/></ol>}
      {board && !mine && board.scores.length>0 && <p>Finish a round to get on the board.</p>}
      {mine && !profile && <div className="board-claim">
        <p>You’re playing as {mine.author}.</p>
        <button className="secondary" onClick={()=>ensureProfile().catch(e=>setError(e.message))}>Claim a username</button>
      </div>}
    </div>
  </Dialog>
}
