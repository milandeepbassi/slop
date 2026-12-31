import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, CircleAlert, Flag, Play, RefreshCw, SkipForward } from 'lucide-react'
import { Cover, Spinner } from './ui.jsx'
import { api, post } from './api.js'
import { FixButton } from './Generation.jsx'
import { recipeFor } from './maker.js'
import { FullSlide } from './FullGame.jsx'
import { closeSound, gateSound, heardSound, onSound, soundOffer } from './sound.js'

export const FRAME_ATTRS = {
  sandbox:'allow-scripts',
  referrerPolicy:'no-referrer',
  allow:'camera \'none\'; microphone \'none\'; geolocation \'none\'; payment \'none\'; display-capture \'none\'; clipboard-read \'none\'; clipboard-write \'none\'; fullscreen \'none\'; autoplay \'none\'',
}

export function toFrame(frame, action, extra) {
  // Sandboxed frames have opaque origins. Only non-sensitive commands go out.
  frame?.contentWindow?.postMessage({ type:'slop:' + action, ...extra }, '*')
}

// AI games take a route that keeps them in the feed. Reports on Slop's own
// games never hide them.
export function CrashPanel({game,crashed,error,version,retry,skip,skipName='Next game',open,budget}) {
  const [report,setReport] = useState('')
  async function send() {
    setReport('sending')
    try {
      if(game.source==='ai')await post('/generation',{crash:game.id,error,version})
      else await post('/games/'+game.id+'/report',{reason:'Game won’t load',details:error})
      setReport('sent')
    } catch {setReport('failed')}
  }
  return <div className="player-error">
    <CircleAlert size={30}/>
    <h3>{crashed ? 'This game hit a bug' : 'This game is taking too long'}</h3>
    <button className="primary" onClick={retry}><RefreshCw size={16}/> Try again</button>
    {crashed && <FixButton {...{game,budget,open,error}}/>}
    {game.source!=='community' && <button className="secondary" disabled={report==='sending'||report==='sent'} onClick={send}>
      {report==='sent' ? <Check size={16}/> : <Flag size={16}/>}
      <span aria-live="polite">{{sending:'Sending…',sent:'Reported, thank you',failed:'Couldn’t send. Try again'}[report] || (crashed ? 'Report this bug' : 'Report this problem')}</span>
    </button>}
    <button className="plain" onClick={skip}><SkipForward size={15}/> {skipName}</button>
  </div>
}

export const Player = props => props.game.screens ? <FullSlide {...props}/> : <FramePlayer {...props}/>

function FramePlayer({ game, slot, play, blocked, paused, muted, onEvent, activeFrame, cycle, retry, skip, unavailable, open, budget }) {
  const frame = useRef(null)
  const latest = useRef()
  latest.current = { onEvent, active:slot === 0, muted, blocked, paused }
  const [ready, setReady] = useState(false)
  const [broken, setBroken] = useState(false)
  const [error, setError] = useState('')
  // The version that is running, which can be newer than the one in the feed.
  const [version, setVersion] = useState()
  const [lite,setLite] = useState(!!game.liteMode)
  const canRetryLite = game.render==='webgl' && game.fallback && !lite
  const [bridged, setBridged] = useState(false)
  const [left, setLeft] = useState(false)
  const builtin = game.source !== 'community'
  const active = slot === 0
  const [remote,setRemote] = useState('cover')
  const [activated,setActivated] = useState(false)
  const showFrame = play && !left && (builtin || (active && !blocked && remote === 'allowed'))
  const launch = active && !builtin && !blocked && activated
  useLayoutEffect(() => {
    if (!active) setActivated(false)
    if (!launch) {setRemote(last=>last==='failed' && active && !blocked?'failed':'cover');return}
    let disposed = false
    let checkAgain
    async function recheck() {
      try {
        const {game:fresh} = await api('/games/'+game.id)
        if (disposed) return
        if (fresh?.url !== game.url || fresh.source !== 'community') {unavailable(game.id);return}
        setRemote('allowed')
        checkAgain = setTimeout(recheck,20000)
      } catch(error) {
        if (disposed) return
        setActivated(false)
        if (error.status===404) unavailable(game.id)
        else setRemote('failed')
      }
    }
    setRemote('checking')
    recheck()
    return () => { disposed = true;clearTimeout(checkAgain) }
  },[game.id,game.url,launch,active,unavailable,cycle])
  const configure = useCallback(() => {
    const {active,blocked,paused,muted} = latest.current
    const sleep = !active || paused || blocked
    gateSound(frame.current, muted || sleep)
    toFrame(frame.current, 'mute', { muted: muted || sleep, ...(builtin && {sound:soundOffer()}) })
    toFrame(frame.current, 'pause', { paused: sleep })
  },[builtin])
  useEffect(() => builtin ? onSound(() => toFrame(frame.current,'sound',{sound:soundOffer()})) : undefined,[builtin])
  useLayoutEffect(() => {
    if (active && frame.current) activeFrame.current = frame.current
    const el = frame.current
    return () => {
      if (el && activeFrame.current === el) activeFrame.current = null
    }
  },[active,activeFrame,showFrame,cycle])
  useLayoutEffect(() => {
    configure()
    if (active && bridged) latest.current.onEvent({type:'slop:bridge'})
  },[muted,active,paused,blocked,configure,bridged])

  useLayoutEffect(() => {
    const el = frame.current
    return () => closeSound(el)
  },[showFrame,cycle,game.id,lite])

  useLayoutEffect(() => setLeft(false),[cycle,game.id])
  useLayoutEffect(() => {
    if (!showFrame) return
    setReady(false)
    setBridged(false)
    setBroken(false)
    setVersion()
    let seen = false
    let disposed = false
    let focusTimer
    let loads = 0
    const fail = window.setTimeout(() => {
      if(seen)return
      if(canRetryLite)setLite(true)
      else setBroken(true)
    }, 12500)
    const message = event => {
      if (event.origin !== 'null' || !frame.current || event.source !== frame.current.contentWindow) return
      const msg = event.data
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return
      if(builtin) {
        const {active,blocked,paused,muted}=latest.current
        if(heardSound(frame.current,msg,muted || !active || paused || blocked))return
      }
      if(msg.type==='slop:lite' && canRetryLite){setLite(true);return}
      if(msg.type==='slop:recipe' && (game.source==='mix'||game.source==='ai')) {
        const design=game.source==='mix' ? recipeFor(game.id)
          : api('/games/'+game.id+'/recipe').then(({recipe,version})=>{if(!disposed)setVersion(version);return recipe})
        design.then(recipe=>{
          if(!disposed) {configure();toFrame(frame.current,'build',{recipe})}
        }).catch(error=>{
          if(disposed) return
          if(error?.status===404 && latest.current.active) unavailable(game.id)
          else setBroken(true)
        })
        return
      }
      if (msg.type === 'slop:failed' && game.source === 'ai') {
        seen = true
        clearTimeout(fail)
        // The text comes from the game's own frame, so keep only plain characters.
        setError((typeof msg.error==='string' ? msg.error : '').slice(0,300).replace(/\p{C}+/gu,' ').trim() || 'The game stopped')
        setBroken('crashed')
        return
      }
      if (msg.type === 'slop:ready' || msg.type === 'slop:bridge') {
        if (msg.type === 'slop:bridge') setBridged(true)
        if (msg.type === 'slop:ready' || !builtin) {
          seen = true
          clearTimeout(fail)
          setReady(true)
          setBroken(false)
        }
        configure()
      }
      if (!latest.current.active || latest.current.blocked) return
      latest.current.onEvent(msg)
    }
    function loaded() {
      // Slop's own frame loads once. After that, the game's code has opened
      // another page in it, which nobody has reviewed.
      if (game.source==='ai' && ++loads>1) {
        setError('The game tried to open another page')
        setBroken('crashed')
        setLeft(true)
        return
      }
      toFrame(frame.current,'hello')
      configure()
      if (!builtin) {
        // A remote document's load event isn't proof the site permits embedding.
        seen = true
        clearTimeout(fail)
        setReady(true)
        setBroken(false)
      }
    }
    function focus() {
      if (builtin) return
      clearTimeout(focusTimer)
      focusTimer = setTimeout(() => {
        if (latest.current.active && !latest.current.blocked && document.activeElement === frame.current)
          latest.current.onEvent({type:'slop:interact'})
      }, 20)
    }
    const el = frame.current
    el?.addEventListener('load',loaded)
    window.addEventListener('message',message)
    window.addEventListener('blur',focus)
    return () => {
      disposed = true
      clearTimeout(fail)
      clearTimeout(focusTimer)
      el?.removeEventListener('load',loaded)
      window.removeEventListener('message',message)
      window.removeEventListener('blur',focus)
    }
  },[showFrame,builtin,cycle,configure,game.id,game.source,unavailable,lite,canRetryLite])
  const waiting = !showFrame || !ready
  return <div className={'slide' + (active ? ' live' : '') + (builtin ? '' : ' remote')} data-game={game.id}
    style={{'--slot':slot,'--game-color':game.color}} inert={!active} aria-hidden={!active}>
    {showFrame && <iframe ref={frame} key={cycle} title={'Play ' + game.title} src={lite ? game.url+'?lite=1' : game.url} {...FRAME_ATTRS}
      className={waiting ? 'waiting' : ''}/>}
    {waiting && <Cover game={game} className="splash" loading={active ? 'eager' : 'lazy'}>
      {active && !broken && (builtin || launch) && <span className="spin-chip"><Spinner label={'Loading ' + game.title}/></span>}
    </Cover>}
    {!builtin && active && !launch && <div className="remote-start">
      <button className="primary" onClick={()=>setActivated(true)}><Play size={18} fill="currentColor"/>Play game</button>
      <p>{remote==='failed'?'Couldn’t check availability. Tap to try again.':'Hosted by '+new URL(game.url).hostname}</p>
    </div>}
    {active && broken && <CrashPanel {...{game,version,retry,skip,open,budget}} crashed={broken==='crashed'}
      error={broken==='crashed' ? error : 'The game did not finish loading'}/>}
  </div>
}
