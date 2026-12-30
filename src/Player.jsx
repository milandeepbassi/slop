import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CircleAlert, Play, RefreshCw, SkipForward } from 'lucide-react'
import { Cover, Spinner } from './ui.jsx'
import { api } from './api.js'
import { recipeFor } from './maker.js'

export const FRAME_ATTRS = {
  sandbox:'allow-scripts',
  referrerPolicy:'no-referrer',
  allow:'camera \'none\'; microphone \'none\'; geolocation \'none\'; payment \'none\'; display-capture \'none\'; clipboard-read \'none\'; clipboard-write \'none\'; fullscreen \'none\'; autoplay \'none\'',
}

export function toFrame(frame, action, extra) {
  // Sandboxed frames have opaque origins. Only non-sensitive commands go out.
  frame?.contentWindow?.postMessage({ type:'slop:' + action, ...extra }, '*')
}

export function Player({ game, slot, play, blocked, paused, muted, onEvent, activeFrame, cycle, retry, skip, unavailable }) {
  const frame = useRef(null)
  const latest = useRef()
  latest.current = { onEvent, active:slot === 0, muted, blocked, paused }
  const [ready, setReady] = useState(false)
  const [broken, setBroken] = useState(false)
  const [lite,setLite] = useState(!!game.liteMode)
  const canRetryLite = game.render==='webgl' && game.fallback && !lite
  const [bridged, setBridged] = useState(false)
  const builtin = game.source !== 'community'
  const active = slot === 0
  const [remote,setRemote] = useState('cover')
  const [activated,setActivated] = useState(false)
  const showFrame = play && (builtin || (active && !blocked && remote === 'allowed'))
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
    toFrame(frame.current, 'mute', { muted: muted || sleep })
    toFrame(frame.current, 'pause', { paused: sleep })
  },[])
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
    if (!showFrame) return
    setReady(false)
    setBridged(false)
    setBroken(false)
    let seen = false
    let disposed = false
    let focusTimer
    const fail = window.setTimeout(() => {
      if(seen)return
      if(canRetryLite)setLite(true)
      else setBroken(true)
    }, 12500)
    const message = event => {
      if (event.origin !== 'null' || !frame.current || event.source !== frame.current.contentWindow) return
      const msg = event.data
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return
      if(msg.type==='slop:lite' && canRetryLite){setLite(true);return}
      if(msg.type==='slop:recipe' && (game.source==='mix'||game.source==='ai')) {
        const design=game.source==='mix' ? recipeFor(game.id)
          : api('/games/'+game.id+'/recipe').then(response=>response.recipe)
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
    {active && broken && <div className="player-error">
      <CircleAlert size={30}/>
      <h3>{broken==='crashed' ? 'This game hit a bug' : 'This game is taking too long'}</h3>
      <button className="primary" onClick={retry}><RefreshCw size={16}/> Try again</button>
      <button className="plain" onClick={skip}><SkipForward size={15}/> Next game</button>
    </div>}
  </div>
}
