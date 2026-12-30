import React, { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, ChevronRight, Code2, Copy, Gamepad2, Globe, Link2, RefreshCw, Smartphone } from 'lucide-react'
import { Dialog, ErrorNote, Spinner } from './ui.jsx'
import { copyText, post, read, write } from './api.js'
import { FRAME_ATTRS, toFrame } from './Player.jsx'
import { storeReceipt } from './Library.jsx'
import { useProfile } from './Profile.jsx'
import CoverInput from './CoverInput.jsx'

// A saved draft or old review receipt must never pick the next creator.
const empty = {title:'',description:'',controls:'',category:'',url:''}
const labels = ["Action","Adventure","Arcade","Comedy","Cooking","Cozy","Creative","Horror","Mystery","Physics","Platformer","Puzzle","RPG","Racing","Shooter","Simulation","Space","Sports","Stealth","Strategy","Survival","Water","Other"]

function Preview({url, reload, onReady}) {
  const frame = useRef(null)
  const frameArea = useRef(null)
  const [loading, setLoading] = useState(true)
  const [connected, setConnected] = useState(false)
  useEffect(() => {
    const wrapper = frameArea.current
    const size = () => {
      const scale = wrapper.clientWidth / 360
      if (scale > 0) wrapper.style.setProperty('--scale', scale)
    }
    size()
    const watcher = new ResizeObserver(size)
    watcher.observe(wrapper)
    return () => watcher.disconnect()
  },[])
  function sync() {
    toFrame(frame.current,'hello')
    toFrame(frame.current,'mute',{muted:true})
    toFrame(frame.current,'pause',{paused:false})
  }
  useEffect(() => {
    const message = e => {
      if (!frame.current || e.source !== frame.current.contentWindow || e.origin !== 'null') return
      if (e.data?.type === 'slop:bridge' || e.data?.type === 'slop:ready') {
        setConnected(true)
        setLoading(false)
        onReady(true)
      }
    }
    window.addEventListener('message',message)
    const timeout = setTimeout(() => setLoading(false),12500)
    return () => {
      clearTimeout(timeout)
      window.removeEventListener('message',message)
    }
  },[url,onReady])
  return <div className="preview-col">
    <div ref={frameArea} className="preview-frame">
      <iframe ref={frame} title="Portrait game preview" src={url} {...FRAME_ATTRS}
        onLoad={() => {sync();setLoading(false);onReady(true)}}/>
      {loading && <span className="preview-loading"><Spinner/></span>}
    </div>
    <div className="preview-bottom">
      <span className="one-line">{connected ? 'Game connected' : 'Portrait preview'}</span>
      <button type="button" aria-label="Reload preview" onClick={reload}><RefreshCw size={15}/></button>
    </div>
  </div>
}

function Compatibility() {
  const [copied,setCopied] = useState(false)
  const script = '<script src="' + location.origin + '/games/bridge.js" defer></script>'
  const prompt = [
    'Make my existing web game ready for the Slop portrait game feed.',
    'Use a responsive, full-bleed portrait layout from 320 × 560 to 510 × 910. Support touch and mouse. No page scrolling, sign-in, payments, pop-ups, splash pages or redirects. Start with a playable scene and one short hint. A tap, hold or horizontal drag should be the first move. Reserve vertical swipes to navigate.',
    'It runs in an iframe sandbox="allow-scripts" with an opaque origin. Use no storage or cookies. Bundle dependencies or serve public modules, fonts and textures with the appropriate CORS headers. Allow framing by ' + location.origin + ' via CSP frame-ancestors and remove conflicting X-Frame-Options on the game page.',
    'Optional Slop events: add ' + script + ' before the game code on a public Slop deployment. Listen with window.SlopFeed?.on("mute", muted => ...) and .on("pause", paused => ...). Start muted. Call window.SlopFeed?.play() on the first action and .score(nonNegativeInteger) on a completed run. The helper forwards vertical swipes. Do not hard-code a localhost script for a public site.'
  ].join(' ')
  return <details className="compat">
    <summary><Code2 size={16}/>Game requirements <ChevronRight size={16}/></summary>
    <ul>
      <li>Use the direct HTTPS game page and allow this site to frame it. A share page with a launch button may not work.</li>
      <li>Keep it free, touch-friendly and playable in portrait. Avoid pop-ups, login screens and redirects.</li>
      <li>The player allows scripts. Storage and cookies are unavailable. Bundle files or enable cross-origin access for public game assets.</li>
    </ul>
    <p>Adding our optional script lets players swipe inside your game. Without it they can use the strip below.</p>
    <code>{script}</code>
    {['localhost','127.0.0.1','[::1]'].includes(location.hostname) && <p>For a public game, replace this local address with the deployed feed address.</p>}
    <button type="button" className="secondary" onClick={async () => setCopied(await copyText(prompt))}>
      {copied ? <><Check size={16}/>Prompt copied</> : <><Copy size={16}/>Copy prompt for your coding agent</>}
    </button>
  </details>
}

export default function Submit({close,status,draft}) {
  const {profile,ensureProfile,refreshProfile} = useProfile()
  const [stage, setStage] = useState('url')
  const [form, setForm] = useState(() => {
    const source = draft || read('draft',{})
    return Object.fromEntries(Object.keys(empty).map(k => [k,typeof source[k] === 'string' ? source[k] : '']))
  })
  const [validated, setValidated] = useState('')
  const [permission,setPermission] = useState(false)
  const [coverData, setCoverData] = useState(null)
  const [processing, setProcessing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [canPreview,setCanPreview] = useState(false)
  const [previewKey,setPreviewKey] = useState(0)
  const [error,setError] = useState('')
  const [success,setSuccess] = useState(null)
  const [stored,setStored] = useState(false)
  const [copied,setCopied] = useState(false)
  const errorRef = useRef()
  useEffect(() => {if (error) errorRef.current?.scrollIntoView({block:'nearest'})},[error])
  function patch(event) {
    const {name,value} = event.target
    const next = {...form,[name]:value}
    setForm(next)
    setError('')
    write('draft',next)
  }
  function step(next) {
    setStage(next)
    setError('')
    setPermission(false)
    if (next === 'url') {setValidated('');setCanPreview(false)}
  }
  async function preview(event) {
    event.preventDefault()
    setBusy(true)
    const raw = form.url.trim()
    const input = raw && !/^[a-z][a-z0-9+.\-]*:/i.test(raw) ? 'https://' + raw : raw
    try {
      const {url} = await post('/validate-url',{url:input})
      setValidated(url)
      setForm(old => ({...old,url}))
      step('preview')
    } catch (e) {setError(e.message)}
    finally {setBusy(false)}
  }
  async function send(event) {
    event.preventDefault()
    if (!permission || !validated || processing || busy || !canPreview) return
    setBusy(true)
    setError('')
    try {
      const creator = await ensureProfile()
      if (!creator) return
      const result = await post('/submissions',{...form,creator:'@'+creator.username,url:validated,rights:permission,coverData})
      setStored(storeReceipt(result.receipt,result.submission))
      write('draft',null)
      setSuccess(result)
      step('done')
    } catch (e) {
      if (e.status===401) await refreshProfile().catch(()=>{})
      setError(e.message)
    }
    finally {setBusy(false)}
  }
  async function claim() {
    if (busy) return
    setBusy(true)
    setError('')
    try { await ensureProfile() }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  const back = stage === 'details' ? () => step('preview') : stage === 'preview' ? () => step('url') : null
  const title = { url:'Submit a game', preview:'Try it in portrait',details:'Game details',done:'Sent for review' }[stage]
  return <Dialog title={title} close={close} busy={busy||processing} back={back}
    className={'submit-dialog step-' + stage + (validated && !success ? ' with-preview' : '')}>
    {stage === 'url' && <form className="sheet-body" onSubmit={preview}>
      <p className="body-copy">Already have a game online? Try it here and submit it for free. You keep hosting it.</p>
      <label className="field"><span>Game URL</span>
        <div className="input-icon"><Link2 size={18}/><input name="url" placeholder="https://yourgame.com/play" inputMode="url" autoComplete="url" autoCapitalize="none"
          spellCheck={false} required maxLength={2048} value={form.url} onChange={patch}/></div>
      </label>
      <div ref={errorRef}><ErrorNote message={error}/></div>
      <button className="primary" disabled={busy || !form.url.trim()}>{busy ? <Spinner/> : <>Preview game <ArrowRight size={18}/></>}</button>
      <Compatibility/>
    </form>}
    {validated && !success && <div className="submission-layout">
      <Preview key={previewKey} url={validated} onReady={setCanPreview} reload={() => {setCanPreview(false);setPreviewKey(k => k+1)}}/>
      {stage === 'preview' ? <div className="sheet-body check-preview">
        <div className="site-name"><Globe size={16}/><span>{new URL(validated).hostname}</span></div>
        <h3>Can you play it here?</h3>
        <p className="body-copy">Try a round. Make sure the game fits, responds to touch and works without signing in.</p>
        <button className="primary" disabled={!canPreview} onClick={() => step('details')}>Yes, it plays <ArrowRight size={17}/></button>
        <button className="text-link" onClick={() => step('url')}>Blank screen? Try another URL</button>
        <Compatibility/>
      </div> : <form className="sheet-body details-form" onSubmit={send}>
        <div className="form-pair">
          <label className="field"><span>Game title</span><input value={form.title} name="title" onChange={patch} placeholder="Rocket Lunch" required maxLength={60}/></label>
          <label className="field"><span>Category</span>
            <select name="category" value={form.category} onChange={patch} required style={{padding:'0 8px'}}>
              <option value="" disabled>Choose</option>
              {[...new Set([...labels,form.category])].filter(Boolean).map(c => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        {profile ? <p className="body-copy">Made by <strong>@{profile.username}</strong></p> :
          <div className="field">
            <span>Your username will appear on the game.</span>
            <button type="button" className="secondary" disabled={busy} onClick={claim}>Claim a username or sign in <ArrowRight size={16}/></button>
          </div>}
        <label className="field"><span>What’s the game?</span><textarea value={form.description} name="description" onChange={patch} placeholder="Deliver a pizza to the moon before it gets cold." rows={2} required maxLength={280}/></label>
        <label className="field"><span>How to play</span><input value={form.controls} name="controls" onChange={patch} placeholder="Hold to fly, release to fall." required maxLength={120}/></label>
        <CoverInput value={coverData} change={setCoverData} onBusy={setProcessing}/>
        <label className="check-choice"><input type="checkbox" required checked={permission} onChange={e => setPermission(e.target.checked)}/>
          <span>I have permission to share this game. It’s free to play, works in portrait and is suitable for ages 13 and up.</span>
        </label>
        <div ref={errorRef}><ErrorNote message={error}/></div>
        <button className="primary" disabled={!permission || !canPreview || busy || processing}>{busy ? <Spinner/> : <>Submit for review <ArrowRight size={17}/></>}</button>
      </form>}
    </div>}
    {stage === 'done' && success && <div className="sheet-body">
      <p className="body-copy"><strong>{success.submission.title}</strong> will join the feed if approved. {stored ? 'Track it in You → Submissions.' : 'Keep your receipt to check the review status.'}</p>
      <div className="receipt-box"><span>Private receipt</span><code className="private-code">{success.receipt}</code>
        <button className="text-link" onClick={async () => setCopied(await copyText(success.receipt))}>
          {copied ? <><Check size={16}/>Copied</> : <><Copy size={16}/>Copy receipt</>}
        </button>
      </div>
      <div className="footer-actions"><button onClick={status} className="secondary">View submissions</button>
        <button className="primary grow" onClick={close}>Done</button></div>
    </div>}
  </Dialog>
}
