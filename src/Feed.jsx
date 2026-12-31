import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, ChevronRight, ChevronsUp, Globe, Maximize, Minimize, MousePointer2, Pause, Play, RotateCcw, Trophy, Volume2, VolumeX } from 'lucide-react'
import { Actions, Brand, Cover, Creator, IconBtn, SoundHint, Swiping, useSoundWaiting } from './ui.jsx'
import { advanceWheel, around, simpleNumber, swipeDirection } from './model.js'
import { Player, toFrame } from './Player.jsx'
import { ChangeButtons, GenerationButton } from './Generation.jsx'
import { Users } from 'lucide-react'
import {twoPlayer} from './matches.js'
import {useVisit} from './visits.js'

function InviteButton({open}) {
  return <button className="friend-action" onClick={()=>open('invite')} aria-haspopup="dialog">
    <Users size={16}/>Play 2-player
  </button>
}

function Details({game,best,open,toggle,budget}) {
  const steer = game.input === 'arrows'
  return <section key={game.id} className="details appear" aria-label="Now playing">
    <div className="genre">{game.category}{game.screens ? ' · Full game' : game.render==='webgl' && !game.liteMode && ' · 3D'}</div>
    <h1 className={game.title.length > 22 ? 'long' : ''}>{game.title}</h1>
    <Creator game={game} full/>
    <p className="game-copy">{game.description}</p>
    {twoPlayer(game) && <InviteButton open={open}/>}
    <Actions {...{game,toggle,open}}/>
    <ChangeButtons {...{game,budget,open}}/>
    <div className="key-guide">
      {game.source !== 'community' && !game.screens ?
        <div>{steer ? <><kbd><ArrowLeft size={14}/></kbd><kbd><ArrowRight size={14}/></kbd></> :
          game.input === 'point' ? <kbd><MousePointer2 size={14}/></kbd> : <kbd>Space</kbd>}
          <span>{game.action}</span></div> :
        <div className="external-how">{game.controls}</div>}
      {best > 0 && <div className="personal-best"><Trophy size={16}/><span>Best {simpleNumber(best)}</span></div>}
    </div>
    <GenerationButton {...{budget,open}}/>
  </section>
}

function Queue({list,move,previous,next,navigate}) {
  return <aside className="queue" aria-label="Game queue">
    <div className="queue-heading">
      <h2>Up next</h2>
      <button onClick={() => navigate('explore')} className="text-link">View all<ChevronRight size={15}/></button>
    </div>
    <div className="queue-list">
      {list.map(item => <button key={item.id} className="queue-row" onClick={() => move(item.id)}>
        <Cover game={item} loading="eager"><span className="play-cover"><Play size={19} fill="currentColor"/></span></Cover>
        <span className="queue-text"><strong>{item.title}</strong><span>{item.category}{twoPlayer(item)?' · 2 players':item.render==='webgl' && !item.liteMode?' · 3D':''}</span></span>
      </button>)}
    </div>
    <div className="paginate">
      <IconBtn label="Previous game" onClick={previous}><ArrowUp size={21}/></IconBtn>
      <IconBtn label="Next game" onClick={next}><ArrowDown size={21}/></IconBtn>
      <span>Scroll to switch</span>
    </div>
  </aside>
}

export default function Feed({game,games,move,muted,changeSound,visible,blocked,recordPlay,score,rankGame,rank,best,target,toggle,open,navigate,unavailable,notify,budget,swiped,online,hydrated}) {
  const waiting = useSoundWaiting()
  const silent = muted || waiting
  const deck = useRef(null)
  const activeFrame = useRef(null)
  const wheelState = useRef({last:-1000,total:0,until:0,consumed:false})
  const drag = useRef(null)
  const clickGuard = useRef(false)
  const clock = useRef(-1000)
  const [seen, setSeen] = useState([])
  const [nextWarm, setNextWarm] = useState(false)
  const [paused, pause] = useState(false)
  const [focusMode, setFocusMode] = useState(false)
  const [hidden, setHidden] = useState(document.hidden)
  const [playing, setPlaying] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [bridgeId, setBridgeId] = useState(null)
  const [cycles, setCycles] = useState({})
  const [beat, setBeat] = useState(null)
  const active = useRef({})
  const external = game.source === 'community'
  // Its controls are on its own player.
  const full = !!game.screens
  const bridged = !external || bridgeId === game.id
  const enabled = !hidden && !blocked
  const quiet = playing && !paused && !revealed
  useVisit(game,{shown:enabled && visible && !paused,playing,hydrated})
  const upNext = Array.from({length:Math.min(4,games.length-1)},(_,i) => around(games,game.id,i+1))
  const slots = games.length > 2 ? [-1,0,1] : games.length === 2 ? [0,1] : [0]
  const frames = slots.map(slot => ({item:around(games,game.id,slot),slot}))
  const stopDrag = useCallback(() => {
    deck.current?.classList.remove('dragging')
    deck.current?.style.removeProperty('--dy')
  },[])
  const advance = useCallback(direction => {
    const now = performance.now()
    stopDrag()
    if (games.length <= 1 || now - clock.current < 265) return
    clock.current = now
    activeFrame.current?.blur()
    // Some WebKit views retain keyboard focus in the outgoing document.
    // Focus a stable parent so subsequent keys reach the active game.
    deck.current?.focus({preventScroll:true})
    move(around(games,game.id,direction).id)
    swiped()
  },[games,game.id,move,stopDrag,swiped])
  const previous = () => advance(-1)
  const next = () => advance(1)

  useLayoutEffect(() => {
    stopDrag()
    setPlaying(false)
    setRevealed(false)
    pause(false)
    setBeat(null)
    setSeen(old => [game.id,...old.filter(i => i!==game.id)].slice(0,3))
    setNextWarm(false)
    const preload = setTimeout(() => setNextWarm(true),300)
    return () => clearTimeout(preload)
  },[game.id,game.version,stopDrag])
  useEffect(() => {
    const visibility = () => setHidden(document.hidden)
    const full = () => { if (!document.fullscreenElement) setFocusMode(false) }
    document.addEventListener('visibilitychange',visibility)
    document.addEventListener('fullscreenchange',full)
    return () => {
      document.removeEventListener('visibilitychange',visibility)
      document.removeEventListener('fullscreenchange',full)
    }
  },[])
  useLayoutEffect(() => {
    if (!visible && focusMode) {
      setFocusMode(false)
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    }
  },[visible,focusMode])
  const focus = () => {
    if (focusMode && document.fullscreenElement) document.exitFullscreen().catch(() => {})
    else if (!focusMode) document.documentElement.requestFullscreen?.().catch(() => {})
    setFocusMode(!focusMode)
  }
  function restart(reload = false) {
    if (external || reload === true) setCycles(old => ({[game.id]:(old[game.id] || 0)+1}))
    else toFrame(activeFrame.current,'restart')
    pause(false)
    setPlaying(false)
    setBeat(null)
    setRevealed(false)
  }
  function showDrag(value) {
    if (!Number.isFinite(value) || !deck.current || games.length < 2) return
    const lim = deck.current.clientHeight * .9
    const distance = Math.max(-lim, Math.min(lim,value))
    deck.current.classList.add('dragging')
    deck.current.style.setProperty('--dy',distance + 'px')
  }
  function release(y,ms) {
    if (![y,ms].every(Number.isFinite)) { stopDrag(); return }
    const dir = swipeDirection(y,ms,deck.current.clientHeight)
    if (dir) advance(dir)
    else stopDrag()
  }
  function scroll(y) {
    if (!Number.isFinite(y) || !enabled) return
    const dir = advanceWheel(wheelState.current,y,performance.now())
    if (dir) advance(dir)
  }
  function shortcut(key) {
    if (!enabled) return false
    if (key === 'ArrowDown' || key === 'PageDown' || key === 'j') next()
    else if (key === 'ArrowUp' || key === 'PageUp' || key === 'k') previous()
    else if (key === 'Escape') {
      if (paused) pause(false)
      else if (focusMode) focus()
      else return false
    } else if (key === 'm' && bridged) changeSound()
    else if (key === 'p' && !external && !full) pause(!paused)
    else if (key === 'f') focus()
    else if (key === 'r') restart()
    else return false
    return true
  }
  function frameEvent(msg) {
    if (msg.type === 'slop:bridge') { setBridgeId(game.id); return }
    if (msg.type === 'slop:key' && (!external || ['PageUp','PageDown','j','k','Escape'].includes(msg.key))) {
      shortcut(msg.key)
      return
    }
    if (msg.type === 'slop:closed') { setPlaying(false); return }
    if (!enabled || paused) return
    if (msg.type === 'slop:play' || msg.type === 'slop:interact') {
      recordPlay(game.id)
      setPlaying(true)
      setRevealed(false)
      setBeat(null)
    } else if (msg.type === 'slop:score') {
      if (Number.isSafeInteger(msg.score) && msg.score >= 0 && msg.score < 1e12) {
        score(game.id,msg.score)
        rankGame(game,msg.score)
        setPlaying(false)
        setBeat(msg.score)
      }
    } else if (msg.type === 'slop:drag') showDrag(msg.y)
    else if (msg.type === 'slop:release') release(msg.y,msg.ms)
    else if (msg.type === 'slop:wheel') scroll(msg.y)
  }
  active.current = { shortcut, external, paused, enabled }
  const targetLabel = target > 0 && !playing && !paused
    ? beat == null ? 'Beat ' + simpleNumber(target) : beat > target ? 'You beat ' + simpleNumber(target) + '!' : 'Target ' + simpleNumber(target)
    : ''
  useEffect(() => {
    const onKey = e => {
      const handler = active.current
      if (!handler.enabled || e.ctrlKey || e.altKey || e.metaKey ||
          e.target.closest?.('input,select,textarea,dialog,[contenteditable]')) return
      const key = e.key
      if (e.type === 'keydown' && !e.repeat && handler.shortcut(key)) {
        e.preventDefault()
        return
      }
      if (handler.paused || handler.external || !['ArrowLeft','ArrowRight','a','d',' '].includes(key)) return
      if (key === ' ' && e.target.closest?.('button,a')) return
      e.preventDefault()
      toFrame(activeFrame.current,'input',{key,down:e.type === 'keydown'})
    }
    addEventListener('keydown',onKey)
    addEventListener('keyup',onKey)
    return () => {
      removeEventListener('keydown',onKey)
      removeEventListener('keyup',onKey)
    }
  },[])
  const gesture = {
    onPointerDown(e) {
      clickGuard.current = false
      if (!enabled || !e.isPrimary || e.button || (e.target.closest('button,a,iframe') && !e.target.closest('[data-swipe]'))) return
      drag.current = {id:e.pointerId, x:e.clientX, y:e.clientY, at:performance.now(), vertical:false}
      e.target.setPointerCapture(e.pointerId)
    },
    onPointerMove(e) {
      const d = drag.current
      if (!d || d.id !== e.pointerId) return
      const dy = e.clientY - d.y
      if (Math.abs(dy) > Math.max(9, Math.abs(e.clientX - d.x)*1.2)) d.vertical = true
      if (d.vertical) showDrag(dy)
    },
    onPointerUp(e) {
      const d = drag.current
      if (!d || d.id !== e.pointerId) return
      drag.current = null
      if (d.vertical) {
        clickGuard.current = true
        release(e.clientY-d.y,performance.now()-d.at)
      }
    },
    onPointerCancel() { drag.current = null; stopDrag() },
    onClickCapture(e) {
      if (clickGuard.current) {
        clickGuard.current = false
        e.preventDefault()
        e.stopPropagation()
      }
    }
  }
  return <main inert={!visible} aria-hidden={!visible} className={'feed' + (!visible ? ' offstage' : '') + (visible && focusMode ? ' focused' : '') + (quiet ? ' in-play' : '') + (external ? ' community' : '')}
      onWheel={e => {if (!e.ctrlKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) scroll(e.deltaY * [1,18,window.innerHeight][e.deltaMode])}}>
    <div key={game.id} aria-hidden="true" className="aura" style={game.art ? {backgroundImage:'url(' + game.art + ')'} : {background:game.color}}/>
    <div className="layout">
      <Details {...{game,best,open,toggle,budget}}/>
      <section ref={deck} className="deck" tabIndex={-1} aria-label="Playable feed" {...gesture}>
        {frames.map(({item,slot}) => <Player key={item.id+(item.version||'')} game={item} slot={slot} cycle={cycles[item.id]||0}
          play={!slot || (item.render!=='webgl' && (seen.includes(item.id) || (slot === 1 && nextWarm && visible)))}
          {...{muted,changeSound,paused,activeFrame,unavailable,notify,open,budget}} blocked={!enabled} onEvent={frameEvent} retry={()=>restart(true)} skip={next}/>)}
        <div className="deck-header">
          <div className="mobile-brand"><Brand onClick={() => setRevealed(v => !v)}/>{!quiet && <Swiping online={online}/>}</div>
          {targetLabel && <button className="challenge" aria-label={targetLabel} title={targetLabel} onClick={() => open('share',beat ?? target)}>
            <Trophy size={14}/><span className="one-line">{targetLabel}</span>
          </button>}
          <div className="frame-tools">
            {!external && !full && <IconBtn label={paused ? 'Resume game' : 'Pause game'} onClick={() => pause(!paused)}>
              {paused ? <Play size={17} fill="currentColor"/> : <Pause size={16} strokeWidth={3} fill="currentColor"/>}
            </IconBtn>}
            {bridged && !full && <IconBtn label={silent ? 'Turn sound on' : 'Mute game'} onClick={changeSound}>
              {silent ? <VolumeX size={19}/> : <Volume2 size={19}/>}
            </IconBtn>}
            {!full && <IconBtn label="Restart game" onClick={restart}><RotateCcw size={18}/></IconBtn>}
          </div>
          <IconBtn className="expand" label={focusMode ? 'Exit fullscreen' : 'Fullscreen'} onClick={focus}>
            {focusMode ? <Minimize size={18}/> : <Maximize size={18}/>}
          </IconBtn>
        </div>
        {waiting && bridged && !paused && <SoundHint start={changeSound}/>}
        {external && <div className="site-strip">
          <button onClick={() => open('info')}><Globe size={14}/><span className="one-line">{new URL(game.url).hostname}</span></button>
          <button onClick={() => open('info')}>Game not loading?</button>
          <button onClick={() => open('report')}>Report</button>
        </div>}
        {beat > 0 && !playing && !paused && <div className="run-end">
          <button className="run-challenge" onClick={() => open('share',beat)}>
            <Trophy size={17} strokeWidth={2.4}/>Challenge a friend
          </button>
          <button className="run-rank" aria-label={rank ? 'Leaderboard, you’re number '+rank : 'Leaderboard'} onClick={() => open('leaderboard')}>
            {rank ? '#'+simpleNumber(rank) : 'Ranks'}
          </button>
        </div>}
        {paused && <div className="pause-pane">
          <h2>Paused</h2><span>{game.title}</span>
          <button className="primary" onClick={() => pause(false)}><Play size={18} fill="currentColor"/>Resume</button>
          <button className="plain" onClick={restart}><RotateCcw size={16}/>Restart</button>
        </div>}
        <div className="mobile-overlay">
          <Actions {...{game,toggle,open}} mobile/>
          <div className="mobile-meta">
            {twoPlayer(game) && !beat && <InviteButton open={open}/>}
            {game.id.startsWith('fest-') && !beat && !twoPlayer(game) && <span className="touch-hint" data-swipe>{game.action}</span>}
            <button className="meta-title" data-swipe onClick={() => open('info')}>{game.title}</button>
            {game.source==='seed' ? <div className="meta-line"><Creator game={game} full/><ChangeButtons {...{game,budget,open}}/></div>
              : <><Creator game={game} full/><ChangeButtons {...{game,budget,open}}/></>}
          </div>
        </div>
        <div className="swipe-bar">
          {quiet && <button data-swipe className="show-info" onClick={() => setRevealed(true)}>{game.title}<ChevronRight size={13}/></button>}
          <button data-swipe aria-label="Next game" onClick={next}><ChevronsUp size={17}/>Swipe up</button>
        </div>
        <div className="remote-nav">
          <IconBtn label="Previous game" onClick={previous}><ArrowUp size={16}/></IconBtn>
          <button data-swipe onClick={next}><span className="one-line">Next · {upNext[0]?.title}</span><ArrowDown size={15}/></button>
        </div>
        <span className="assist" role="status" aria-live="polite">{game.title}. {game.controls} Use J and K to change games.</span>
      </section>
      <Queue list={upNext} {...{move,previous,next,navigate}}/>
    </div>
  </main>
}
