import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Link2, Maximize, Minimize, Monitor, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import { Cover, IconBtn, Spinner } from './ui.jsx'
import { copyText, gameLink, read, write } from './api.js'
import { CrashPanel, FRAME_ATTRS, toFrame } from './Player.jsx'
import './full-game.css'

// Full games come from Slop Maker as whole projects and run on a host of their
// own. They open over the page at full size, because the feed is too narrow.
export const onComputer = () => matchMedia('(any-hover:hover) and (any-pointer:fine)').matches

const attrs = () => ({
  ...FRAME_ATTRS,
  sandbox:'allow-scripts allow-pointer-lock',
  allow:FRAME_ATTRS.allow.replace("autoplay 'none'",'autoplay *; gamepad *'),
})
// Some games download tens of megabytes before their first screen.
const patience = 90_000
const longestSave = 200_000

function FullPlayer({game,muted,changeSound,onEvent,close,open,budget}) {
  const box = useRef(null), frame = useRef(null), latest = useRef()
  latest.current = {muted,onEvent}
  const [cycle,setCycle] = useState(0)
  const [ready,setReady] = useState(false)
  const [broken,setBroken] = useState(null)
  const [big,setBig] = useState(false)
  useEffect(() => {
    const dialog = box.current
    dialog.showModal()
    const full = () => setBig(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange',full)
    return () => {
      document.removeEventListener('fullscreenchange',full)
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
      dialog.close()
    }
  },[])
  useEffect(() => {
    setReady(false)
    setBroken(null)
    const el = frame.current, key = 'full-save-'+game.id
    let loads = 0, done = false
    const slow = setTimeout(() => setBroken({crashed:false,error:'The game did not finish loading'}),patience)
    const sleep = () => toFrame(el,'pause',{paused:document.hidden})
    const settle = () => {toFrame(el,'mute',{muted:latest.current.muted});sleep()}
    const fail = error => {clearTimeout(slow);setBroken({crashed:true,error})}
    function message({source,origin,data}) {
      if (origin !== 'null' || source !== el.contentWindow || typeof data?.type !== 'string') return
      if (data.type === 'slop:bridge') settle()
      else if (data.type === 'slop:ready') {
        clearTimeout(slow)
        setReady(true)
        setBroken(null)
        settle()
        el.focus()
      } else if (data.type === 'slop:failed')
        fail((typeof data.error === 'string' ? data.error : '').slice(0,300).replace(/\p{C}+/gu,' ').trim() || 'The game stopped')
      // Its frame has no storage, so the page keeps one save for each game.
      else if (data.type === 'slop:load') toFrame(el,'saved',{data:read(key,null)})
      else if (data.type === 'slop:save') {
        if (typeof data.data === 'string' && data.data.length <= longestSave) write(key,data.data)
      } else if (data.type === 'slop:play') {
        if (!done) latest.current.onEvent({type:'slop:play'})
        done = true
      } else if (data.type === 'slop:score') latest.current.onEvent({type:'slop:score',score:data.score})
    }
    // The second page in the frame is one that the game opened itself.
    function loaded() {
      if (++loads > 1) {el.src = 'about:blank';el.removeEventListener('load',loaded);fail('The game tried to open another page')}
      else toFrame(el,'hello')
    }
    el.addEventListener('load',loaded)
    addEventListener('message',message)
    document.addEventListener('visibilitychange',sleep)
    return () => {
      clearTimeout(slow)
      el.removeEventListener('load',loaded)
      removeEventListener('message',message)
      document.removeEventListener('visibilitychange',sleep)
    }
  },[game.id,game.url,cycle])
  useEffect(() => toFrame(frame.current,'mute',{muted}),[muted])
  const restart = () => setCycle(n => n+1)
  const enlarge = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    else box.current.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape')).catch(() => {})
    frame.current?.focus()
  }
  return <dialog ref={box} className="full-game" aria-label={game.title} onCancel={e => {e.preventDefault();close()}}>
    <header>
      <button className="plain" onClick={close}><ArrowLeft size={18}/>Back</button>
      <strong className="one-line">{game.title}</strong>
      <span>
        <IconBtn label={muted ? 'Turn sound on' : 'Mute game'} onClick={() => {changeSound();frame.current?.focus()}}>{muted ? <VolumeX size={19}/> : <Volume2 size={19}/>}</IconBtn>
        <IconBtn label="Restart game" onClick={restart}><RotateCcw size={18}/></IconBtn>
        <IconBtn label={big ? 'Exit fullscreen' : 'Fullscreen'} onClick={enlarge}>{big ? <Minimize size={18}/> : <Maximize size={18}/>}</IconBtn>
      </span>
    </header>
    <div className="full-stage">
      <iframe ref={frame} key={cycle} title={'Play '+game.title} src={game.url} {...attrs()} className={ready ? '' : 'waiting'}/>
      {!ready && !broken && <div className="full-wait"><Spinner label={'Loading '+game.title}/><p>{game.controls}</p></div>}
      {broken && <CrashPanel {...{game,open,budget}} crashed={broken.crashed} error={broken.error} version={game.version ?? game.id} retry={restart} skip={close} skipName="Back"/>}
    </div>
  </dialog>
}

export function FullSlide({game,slot,blocked,muted,changeSound,onEvent,notify,open,budget}) {
  const active = slot === 0
  const [playing,setPlaying] = useState(false)
  const works = game.screens === 'both' || onComputer()
  useEffect(() => {if (!active) setPlaying(false)},[active,game.id])
  const close = useCallback(() => {setPlaying(false);onEvent({type:'slop:closed'})},[onEvent])
  async function send() {
    const url = gameLink(game.id)
    try {
      if (navigator.share) return await navigator.share({title:game.title,url})
    } catch (error) {if (error?.name === 'AbortError') return}
    notify(await copyText(url) ? 'Link copied. Open it on your computer.' : 'Open '+url+' on your computer.')
  }
  return <div className={'slide full-slide' + (active ? ' live' : '')} data-game={game.id}
    style={{'--slot':slot,'--game-color':game.color}} inert={!active} aria-hidden={!active}>
    <Cover game={game} className="splash" loading={active ? 'eager' : 'lazy'}/>
    {active && !blocked && <iframe className="full-clip" tabIndex={-1} aria-hidden="true" title={'Clip of '+game.title} src={game.url+'clip'} sandbox="" referrerPolicy="no-referrer"/>}
    {active && <div className="full-start">
      {works ? <button className="primary" onClick={() => setPlaying(true)}><Play size={18} fill="currentColor"/>Play full game</button>
        : <><p><Monitor size={17}/>Made for a computer</p><button className="primary" onClick={send}><Link2 size={18}/>Play on your computer</button></>}
    </div>}
    {active && playing && <FullPlayer {...{game,muted,changeSound,onEvent,close,open,budget}}/>}
  </div>
}
