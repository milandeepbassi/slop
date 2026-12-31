import React, {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react'
import {ArrowLeft, Check, Copy, Info, Link2, Play, RefreshCw, Search, Share2, Users, Volume2, VolumeX, X} from 'lucide-react'
import {api, copyText, post} from './api.js'
import {FRAME_ATTRS, toFrame} from './Player.jsx'
import {Cover, Dialog, Empty, ErrorNote, IconBtn, SoundHint, Spinner, useSoundWaiting} from './ui.jsx'
import {closeSound, gateSound, heardSound, onSound, soundOffer} from './sound.js'
import {canMove, matchLabel, matchPath, recentMatches, rememberMatch, twoPlayer} from './matches.js'
import {useVisit} from './visits.js'
import './match.css'

export function Invite({game,hydrated,visitMatch,close}) {
  const [pending,setPending]=useState(false)
  const [error,showError]=useState('')
  const active=useRef(false)
  const recent=recentMatches().find(m=>m.gameId===game.id && m.winner===null)
  useEffect(()=>{active.current=true;return ()=>{active.current=false}},[])
  async function create(search){
    if(pending || !twoPlayer(game))return
    setPending(search?'search':'invite')
    showError('')
    try{
      await hydrated.current
      if(!active.current)return
      const {match}=await post('/matches',{gameId:game.id,...(search && {search})})
      if(active.current)visitMatch(game.id,match.id,match)
    }catch(e){
      if(active.current){setPending(false);showError(e.message)}
    }
  }
  return <Dialog title="2-player match" close={close} busy={!!pending}>
    <div className="sheet-body">
      <div className="invite-preview"><Cover game={game}/><div><strong>{game.title}</strong>
        <p>Take turns on the same board. We’ll offer your match to people on Slop, or you can send a friend the link.</p></div></div>
      {recent && <button className="secondary" onClick={()=>visitMatch(game.id,recent.id)} disabled={!!pending}>Resume last match</button>}
      <button className="primary" onClick={()=>create(true)} disabled={!!pending}>{pending==='search'?<Spinner/>:<Search size={18}/>}Find an opponent</button>
      <button className="secondary" onClick={()=>create(false)} disabled={!!pending}>{pending==='invite'?<Spinner/>:<Users size={18}/>}Invite a friend</button>
      <ErrorNote message={error}/>
      <p className="subtle">No sign-up needed. Come back in this browser from You. Matches expire after 14 days without a turn.</p>
    </div>
  </Dialog>
}

export function MatchList({games,visitMatch,hydrated}) {
  const [rows,setRows]=useState(recentMatches)
  useEffect(()=>{
    let disposed=false
    async function refresh(){
      await hydrated.current
      for(const row of recentMatches()){
        if(disposed)return
        if(row.winner!==null)continue
        try{
          const {match}=await api('/matches/'+row.id)
          if(disposed)return
          if(match.seat)rememberMatch(match)
          setRows(old=>old.map(m=>m.id===row.id ? match : m))
        }catch(e){
          if(e.status===404 && !disposed)setRows(old=>old.filter(m=>m.id!==row.id))
        }
      }
    }
    refresh()
    return ()=>{disposed=true}
  },[hydrated])
  const active=rows.map(m=>({m,game:games.find(g=>g.id===m.gameId && twoPlayer(g))})).filter(row=>row.game)
  if(!active.length)return null
  return <section className="recent-matches">
    <h2>Your matches</h2>
    <div className="match-track">{active.map(({m,game})=>
      <button key={m.id} onClick={()=>visitMatch(game.id,m.id)}>
        <Cover game={game}/><span><strong className="one-line">{game.title}</strong>
        <small data-active={canMove(m)}>{matchLabel(m)}</small></span>
      </button>)}</div>
  </section>
}

// Someone joined this player's search, or someone else is waiting for a game.
export function MatchCard({game,found,accept,dismiss}) {
  const [pending,setPending]=useState(false)
  async function go(){
    setPending(true)
    await accept()
    setPending(false)
  }
  return <section className="home-card match-card appear" role="status">
    <Cover game={game} loading="eager"/>
    <div><h2>{found?'You’ve got an opponent':'Someone wants to play'}</h2><p className="one-line">{game.title}</p></div>
    <button className="primary" onClick={go} disabled={pending}>{pending?<Spinner/>:<Play size={15} fill="currentColor"/>}Play</button>
    <button className="small-icon" onClick={dismiss} aria-label={found?'Dismiss':'Not now'}><X size={20}/></button>
  </section>
}

// Messages stay in this isolated player. The normal feed and submitted
// websites have no way to send moves. Never put the invite in the iframe.
function Board({game,match,submit,pending,muted,paused}) {
  const frame=useRef(null)
  const latest=useRef()
  latest.current={match,pending,submit,muted,paused}
  const [status,setStatus]=useState('loading')
  const [cycle,reset]=useState(0)
  const sync=useCallback(()=>{
    const {match:{revision,seat,joined,turn,winner,state},pending,muted,paused}=latest.current
    gateSound(frame.current,muted||paused)
    toFrame(frame.current,'mute',{muted:muted||paused,sound:soundOffer()})
    toFrame(frame.current,'pause',{paused})
    toFrame(frame.current,'turn',{match:{revision,seat,joined,turn,winner,state},pending})
  },[])
  useEffect(()=>onSound(()=>toFrame(frame.current,'sound',{sound:soundOffer()})),[])
  useLayoutEffect(()=>{
    const el=frame.current
    return ()=>closeSound(el)
  },[cycle])
  useLayoutEffect(()=>{
    setStatus('loading')
    let active=false, gone=false
    const fail=setTimeout(()=>setStatus('failed'),15000)
    function receive(e) {
      if(!frame.current || e.origin!=='null' || e.source!==frame.current.contentWindow)return
      const msg=e.data
      // An AI game waits for its code, as it does in the feed.
      if(msg?.type==='slop:recipe' && game.source==='ai') {
        api('/games/'+game.id+'/recipe').then(({recipe})=>{if(!gone)toFrame(frame.current,'build',{recipe})})
          .catch(()=>{if(!gone)setStatus('failed')})
        return
      }
      if(msg?.type==='slop:failed') {
        clearTimeout(fail)
        active=false
        setStatus('failed')
        return
      }
      if(msg && heardSound(frame.current,msg,latest.current.muted||latest.current.paused))return
      if(msg?.type==='slop:ready') {
        clearTimeout(fail)
        setStatus('ready')
        active=true
        sync()
      }
      const {match,pending,paused,submit}=latest.current
      if(active && !paused && !pending && canMove(match) && msg?.type==='slop:move' && msg.revision===match.revision){
        submit('move',{revision:match.revision,move:msg.move})
      }
    }
    function keys(e) {
      if(latest.current.paused || e.ctrlKey || e.altKey || e.metaKey ||
         !['ArrowLeft','ArrowRight','a','d',' '].includes(e.key) || e.target.closest?.('button,a,input'))return
      e.preventDefault()
      if(!e.repeat)toFrame(frame.current,'input',{key:e.key,down:e.type==='keydown'})
    }
    window.addEventListener('message',receive)
    window.addEventListener('keydown',keys)
    window.addEventListener('keyup',keys)
    return ()=>{
      gone=true
      clearTimeout(fail)
      window.removeEventListener('message',receive)
      window.removeEventListener('keydown',keys)
      window.removeEventListener('keyup',keys)
    }
  },[cycle,sync,game.id,game.source])
  useLayoutEffect(()=>{if(status==='ready')sync()},[match,pending,muted,paused,status,sync])
  return <>
    <iframe title={'Match · '+game.title} ref={frame} key={cycle} src={game.url+'?duel=1'} {...FRAME_ATTRS}/>
    {status!=='ready' && <div className="match-load">
      {status==='failed'?<button className="secondary" onClick={()=>reset(n=>n+1)}><RefreshCw size={16}/>Reload game</button>:<Spinner label="Preparing the board"/>}
    </div>}
  </>
}

export default function Match({id,game,hydrated,back,muted,changeSound,created,again,recordPlay,dialog}) {
  const waiting=useSoundWaiting()
  const silent=muted||waiting
  const [match,setMatch]=useState(created)
  const [problem,setProblem]=useState('')
  const [unavailable,setUnavailable]=useState(false)
  const [hidden,setHidden]=useState(document.hidden)
  const [pending,setPending]=useState(false)
  const [overlay,setOverlay]=useState('')
  const [copied,setCopied]=useState(false)
  const [slow,setSlow]=useState(false)
  const [refresh,bump]=useState(0)
  const live=useRef(false)
  useVisit(game,{shown:!hidden && !dialog && !overlay && !unavailable,playing:!!match?.seat && match.joined && match.winner===null,hydrated})
  const revision=useRef(0)
  const sending=useRef(false)
  const url=location.origin+matchPath(game.id,id)
  const save=useCallback(value=>{
    if(!live.current || value?.id!==id)return
    if(value.gameId!==game.id){setUnavailable(true);return}
    setProblem('')
    setMatch(old=>{
      if(old && (old.revision>value.revision || (old.revision===value.revision && old.joined && !value.joined)))return old
      return old && ['seat','turn','winner','revision','joined','searching'].every(k=>old[k]===value[k]) ? old : value
    })
  },[game.id,id])
  useEffect(()=>{
    live.current=true
    const visibility=()=>setHidden(document.hidden)
    const online=()=>bump(n=>n+1)
    document.addEventListener('visibilitychange',visibility)
    window.addEventListener('online',online)
    return ()=>{
      live.current=false
      document.removeEventListener('visibilitychange',visibility)
      window.removeEventListener('online',online)
    }
  },[])
  useEffect(()=>{if(match)rememberMatch(match)},[match])
  useEffect(()=>{
    if(hidden || pending || unavailable || (match && match.winner!==null))return
    let disposed=false, timer,attempts=0
    async function check(){
      // A first catalog request establishes the anonymous browser cookie.
      await hydrated.current
      if(disposed||sending.current)return
      const request=revision.current
      let retry=false
      try {
        const result=await api('/matches/'+id,{timeout:9000})
        if(!disposed && request===revision.current)save(result.match)
        attempts=0
      } catch(e){
        if(disposed || request!==revision.current)return
        if(e.status===404){setUnavailable(true);return}
        setProblem(e.message)
        attempts++
        retry=true
      }
      if(!disposed){
        const delay=retry?Math.min(60000,5000*2**Math.min(attempts,4)):match?.joined && canMove(match)?18000:5500
        timer=setTimeout(check,delay)
      }
    }
    if(!match || refresh || !created)check()
    else timer=setTimeout(check,4000)
    return ()=>{disposed=true;clearTimeout(timer)}
  },[id,hidden,match,pending,unavailable,refresh,save,hydrated,created])

  async function submit(action,body) {
    if(sending.current||hidden||!match||match.winner!==null ||
       (action==='join' ? !!match.seat || match.joined : !canMove(match)))return
    sending.current=true
    revision.current++
    setPending(true)
    setProblem('')
    try{
      const {match:next}=await post('/matches/'+id+'/'+action,body)
      if(!live.current)return
      save(next)
      if(action==='move')recordPlay(game.id)
    }catch(e){
      if(e.status===404)setUnavailable(true)
      else {setProblem(e.message);bump(n=>n+1)}
    }finally{
      sending.current=false
      setPending(false)
    }
  }
  async function copy(){
    const ok=await copyText(url)
    setCopied(ok)
    if(!ok)setOverlay('share')
  }
  async function share(){
    try {await navigator.share({title:game.title,text:'Take a turn with me in '+game.title+' on Slop.',url})}
    catch(e){if(e.name!=='AbortError')setOverlay('share')}
  }
  const searching=!!match?.searching
  useEffect(()=>{
    setSlow(false)
    if(!searching)return
    const timer=setTimeout(()=>setSlow(true),45000)
    return ()=>clearTimeout(timer)
  },[searching])
  const loading=!match && !unavailable && !problem
  const missing=unavailable || !twoPlayer(game)
  if(missing || !match)return <main className="match-empty">
    {loading && !missing ? <Spinner label="Opening match"/> :
      <Empty icon={Users} title={missing?'Match unavailable':'Couldn’t load the match'}
        copy={missing?'Check the invite link. A match ends after 14 days without a turn, or when its maker improves the game.':problem}
        action={missing?'Return to Slop':'Try again'} onAction={missing ? back : ()=>bump(n=>n+1)}/>}
    {!missing&&<button className="plain" onClick={back}>Back to the feed</button>}
  </main>
  const done=match.winner!==null
  const join=!done && !match.joined && !match.seat
  const invite=!done && !match.joined && match.seat===1
  const subtitle=join?'Take the second spot to play.':searching?
    (canMove(match)?'Go first while we look for an opponent.':slow?'Nobody yet. Keep swiping and we’ll tell you, or send a friend the link.':
      'You can keep swiping. We’ll tell you when someone joins.'):invite?
    (canMove(match)?'Go first or send the link now.':'Send the link for their turn.'):
    done?'Final result':canMove(match)?game.action:match.seat?'Come back here or find it in You.':'Both spots are taken.'
  return <main className="match-shell">
    <div className="match-art" style={{backgroundImage:'url('+game.art+')'}}/>
    <section className="match-stage" aria-label="2-player match">
      <Board {...{game,match,submit,muted,pending}} paused={hidden || !!overlay || dialog}/>
      <header className="match-head">
        <IconBtn label="Leave match" onClick={back}><ArrowLeft size={20}/></IconBtn>
        <button className="match-title one-line" onClick={()=>setOverlay('about')}>{game.title}</button>
        <IconBtn label="How to play" onClick={()=>setOverlay('about')}><Info size={18}/></IconBtn>
        <IconBtn label={silent?'Turn sound on':'Mute game'} onClick={changeSound}>
          {silent?<VolumeX size={19}/>:<Volume2 size={19}/>}
        </IconBtn>
        <IconBtn label="Share match" onClick={()=>{setCopied(false);setOverlay('share')}}><Share2 size={18}/></IconBtn>
      </header>
      {waiting && <SoundHint start={changeSound}/>}
      {problem && <button className="match-retry" onClick={()=>bump(n=>n+1)} role="alert">
        {problem} <RefreshCw size={16}/>Retry
      </button>}
      <footer className="match-footer">
        <div className="match-status" aria-live="polite">
          <strong><i data-active={canMove(match)||join}/>{pending?'Saving…':matchLabel(match)}</strong>
          <span>{subtitle}</span>
        </div>
        {join?<button className="primary" disabled={pending} onClick={()=>submit('join',{})}>Join game</button>:
          invite?<button className="primary" onClick={copy}>{copied?<Check size={17}/>:<Link2 size={17}/>}{copied?'Copied':'Copy invite'}</button>:
          done?<button className="primary" onClick={again}>New match</button>:
          <IconBtn label="Refresh match" onClick={()=>bump(n=>n+1)}><RefreshCw size={18}/></IconBtn>}
      </footer>
    </section>
    {overlay==='share' && <Dialog title="Share match" close={()=>setOverlay('')}>
      <div className="sheet-body">
        <p className="body-copy">{match.joined?'Send this link to watch or return to the match.':'The first person to join with this link gets the second spot. You can take your turn now.'}</p>
        <input className="match-link" aria-label="Match link" readOnly value={url} onFocus={e=>e.target.select()}/>
        <div className="match-buttons">
          {navigator.share && <button className="secondary" onClick={share}><Share2 size={17}/>Share</button>}
          <button className="primary" onClick={copy}>{copied?<Check size={17}/>:<Copy size={17}/>}{copied?'Copied':'Copy link'}</button>
        </div>
        <p className="subtle">Return in this browser. Matches expire after 14 days without a turn.</p>
      </div>
    </Dialog>}
    {overlay==='about' && <Dialog title={game.title} close={()=>setOverlay('')}>
      <div className="sheet-body">
        <p className="body-copy">{game.turnInstructions || game.controls}</p>
        <p className="subtle">Take turns on the same board. Each move saves automatically. You can leave and come back from You in this browser.</p>
        <button className="primary" onClick={()=>setOverlay('')}>Back to match</button>
      </div>
    </Dialog>}
  </main>
}
