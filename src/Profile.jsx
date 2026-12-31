import React, {createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState} from 'react'
import {AtSign, Check, ChevronRight, Copy, Eye, EyeOff, KeyRound, Laptop, LockKeyhole, LogOut, RefreshCw, ShieldAlert, Smartphone, X} from 'lucide-react'
import {api, post} from './api.js'
import {playerName as validName} from './model.js'
import {ErrorNote, PlayerLink, Spinner} from './ui.jsx'
import {onPhone, standalone} from './HomeScreen.jsx'
import './profile.css'

const ProfileContext=createContext(null)
export const useProfile=()=>useContext(ProfileContext)

function publicProfile(value) {
  if(value===null) return null
  if(!value || typeof value.username!=='string' || !validName.test(value.username)) throw Error('Couldn’t read your profile. Please try again.')
  return {username:value.username}
}

// Keep only the public name here. Neither credential nor cookie is copied
// into the app's persistent state. A single dialog can interrupt a composer
// without unmounting it or placing the draft in browser history.
export function ProfileProvider({children}) {
  const [profile,setProfile]=useState(null)
  const [ready,setReady]=useState(false)
  const [offline,setOffline]=useState(false)
  const [sheet,setSheet]=useState(null)
  const [pair,setPair]=useState('')
  const current=useRef(null)
  const request=useRef(null)
  const gate=useRef(null)
  const revision=useRef(0)

  const update=useCallback((next,notify)=>{
    const changed=current.current?.username!==next?.username
    current.current=next
    setProfile(next)
    setReady(true)
    setOffline(false)
    if(changed && notify) window.dispatchEvent(new Event('slop:profile'))
  },[])
  const refreshProfile=useCallback(()=>{
    if(gate.current) return Promise.resolve(current.current)
    if(request.current) return request.current
    const rev=++revision.current
    const work=api('/profile').then(result=>{
      const next=publicProfile(result.profile)
      if(rev===revision.current) update(next,rev>1)
      return current.current
    }).catch(()=>{
      if(rev===revision.current){setOffline(true);setReady(true)}
      return current.current
    }).finally(()=>{
      if(request.current===work)request.current=null
    })
    request.current=work
    return work
  },[update])
  useEffect(()=>{
    refreshProfile()
    const visible=()=>{if(!document.hidden)refreshProfile()}
    const resume=e=>{if(e.persisted)refreshProfile()}
    document.addEventListener('visibilitychange',visible)
    window.addEventListener('pageshow',resume)
    window.addEventListener('online',visible)
    return ()=>{
      revision.current++
      request.current=null
      gate.current?.resolve(null)
      gate.current=null
      window.removeEventListener('online',visible)
      window.removeEventListener('pageshow',resume)
      document.removeEventListener('visibilitychange',visible)
    }
  },[refreshProfile])

  const openProfile=useCallback((screen='claim')=>{
    if(gate.current) return gate.current.promise
    revision.current++
    request.current=null
    let done
    const promise=new Promise(resolve=>{done=resolve})
    gate.current={promise,resolve:done}
    setSheet(current.current && screen!=='maker'?'manage':screen)
    return promise
  },[])
  const ensureProfile=useCallback(async()=>{
    if(request.current) await request.current
    if(gate.current) return gate.current.promise
    return current.current || openProfile('claim')
  },[openProfile])
  // The QR code that Slop Maker shows opens Slop at #slop-maker=<code>.
  useEffect(()=>{
    async function connect() {
      const code=/^#slop-maker=([0-9A-Z]{8})$/i.exec(location.hash)?.[1]
      if(!code)return
      history.replaceState(history.state,'',location.pathname+location.search)
      await refreshProfile()
      if(gate.current)return
      setPair(code.slice(0,4).toUpperCase()+'-'+code.slice(4).toUpperCase())
      // Someone who signs in there first comes back to it.
      if(await openProfile('maker'))await openProfile('maker')
      setPair('')
    }
    connect()
    window.addEventListener('hashchange',connect)
    return ()=>window.removeEventListener('hashchange',connect)
  },[refreshProfile,openProfile])
  function finish(next,accepted=false) {
    const waiting=gate.current
    gate.current=null
    setSheet(null)
    if(next!==undefined) update(next,true)
    else refreshProfile()
    waiting?.resolve(accepted?next:null)
  }
  return <ProfileContext.Provider value={{profile,ready,offline,ensureProfile,refreshProfile,openProfile}}>
    {children}
    {sheet && <ProfileDialog initial={sheet} profile={profile} pair={pair} finish={finish}/>}
  </ProfileContext.Provider>
}

// Signed in, the page heading is the username. Everyone else gets the panel below.
export function ProfileHeading() {
  const {profile,offline,openProfile}=useProfile()
  if(!profile || offline) return <h1>You</h1>
  return <>
    <h1 className="profile-name"><PlayerLink name={'@'+profile.username}/></h1>
    <button className="secondary" onClick={()=>openProfile('manage')}><KeyRound size={17}/>Manage profile</button>
  </>
}

export function ProfilePanel() {
  const {profile,ready,offline,openProfile,refreshProfile}=useProfile()
  if(!ready) return <section className="profile-panel"><Spinner label="Checking sign-in"/></section>
  if(offline) return <section className="profile-panel">
    <div className="profile-intro"><p>Can’t check your profile right now.</p></div>
    <button className="secondary" onClick={refreshProfile}><RefreshCw size={17}/>Try again</button>
  </section>
  if(profile) return null
  return <section aria-label="Your username" className="profile-panel">
    <div className="profile-intro"><AtSign size={24}/><p>Put your name on your games and comments.</p></div>
    <div className="profile-actions">
      <button className="primary" onClick={()=>openProfile('claim')}>Claim username</button>
      <button className="secondary" onClick={()=>openProfile('login')}>Sign in</button>
    </div>
  </section>
}

function CodeCard({username,code}) {
  const [copy,setCopy]=useState('')
  const text=useRef(null)
  const groups=code.split('-')
  const half=Math.ceil(groups.length/2)
  const lines=[groups.slice(0,half),groups.slice(half)].map(nums=>nums.join('-')).join('\n')
  async function copyCode(){
    try{
      await navigator.clipboard.writeText(code)
      setCopy('done')
    }catch{
      const selection=window.getSelection()
      if(selection && text.current)selection.selectAllChildren(text.current)
      setCopy('select')
    }
  }
  return <>
    <div className="profile-card">
      <div className="profile-code-id"><img src="/mark.svg" alt=""/><b>Slop</b><span/><strong translate="no">@{username}</strong></div>
      <code className="profile-code" ref={text} translate="no" dir="ltr">{lines}</code>
      <button type="button" className={'secondary '+copy} onClick={copyCode} aria-live="polite">
        {copy==='done'?<><Check size={18}/>Copied</>:<><Copy size={17}/>Copy code</>}
      </button>
      {copy==='select' && <p className="subtle" role="status">Copy the selected code or take a screenshot.</p>}
    </div>
    <p className="profile-warning"><ShieldAlert size={19}/>Save a screenshot or copy this code now. Anyone with it can sign in. You won’t see it again.</p>
  </>
}

function ProfileDialog({initial,profile,pair,finish}){
  const [screen,setScreen]=useState(initial)
  const [username,setUsername]=useState(profile?.username || '')
  const [secret,setSecret]=useState('')
  const [issued,setIssued]=useState(null)
  const [show,setShow]=useState(false)
  const [typed,setTyped]=useState('')
  const [connected,setConnected]=useState(false)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const sending=useRef(false)
  const dialog=useRef(null)
  const outside=useRef(false)
  const claim=screen==='claim'
  const login=screen==='login'
  const labels={claim:'Claim username',login:'Sign in',manage:'Manage profile',rotate:'Get a new code?',logout:'Log out?',code:'Save your sign-in code',maker:'Connect Slop Maker',leave:'Leave without saving?'}
  const title=labels[screen]

  // Native top-layer modality keeps the paused game and the previous sheet
  // inert and restores focus to the button that requested authentication.
  useLayoutEffect(()=>{
    const el=dialog.current
    el.showModal()
    const viewport=window.visualViewport
    const fit=()=>{
      if(!viewport)return
      el.style.setProperty('--profile-height',viewport.height+'px')
      el.style.setProperty('--profile-bottom',Math.max(0,innerHeight-viewport.height-viewport.offsetTop)+'px')
    }
    fit()
    viewport?.addEventListener('resize',fit)
    viewport?.addEventListener('scroll',fit)
    return ()=>{
      viewport?.removeEventListener('resize',fit)
      viewport?.removeEventListener('scroll',fit)
      el.close()
    }
  },[])
  useLayoutEffect(()=>{
    const el=dialog.current
    el.scrollTop=0
    const target=(claim||login) && matchMedia('(pointer:fine)').matches
      ? el.querySelector(login && username?'input.profile-secret':'input') : el.querySelector('h2')
    target?.focus({preventScroll:true})
  },[screen])
  useLayoutEffect(()=>{
    if(!error||!(claim||login))return
    const secret=login&&validName.test(username)
    dialog.current.querySelector(secret?'input.profile-secret':'#profile-name')?.focus()
  },[error])
  function wrapTab(e) {
    if(e.key!=='Tab'||e.ctrlKey||e.metaKey||e.altKey)return
    // Native modality makes the content beneath inert. Also wrap at the
    // ends so keyboard users stay in this sheet while filling out the form.
    const fields=[...dialog.current.querySelectorAll('button:enabled,input:enabled')]
    const first=fields[0],last=fields.at(-1)
    if(fields.includes(e.target)&&e.target!==(e.shiftKey?first:last))return
    e.preventDefault()
    const target=(e.shiftKey?last:first)||dialog.current.querySelector('h2')
    target.focus()
  }
  function change(next) {
    setError('')
    setSecret('')
    setShow(false)
    setScreen(next)
  }
  async function connect(e) {
    e.preventDefault()
    if(sending.current)return
    sending.current=true
    setBusy(true)
    setError('')
    try {
      await post('/generation',{allow:pair || typed})
      setConnected(true)
    } catch(err) {
      setError(err.status===401 ? 'You’re signed out. Close this and sign in again.' : err.message)
    } finally {
      sending.current=false
      setBusy(false)
    }
  }
  function close() {
    if(sending.current)return
    if(screen==='maker' && initial==='maker')return finish()
    if(screen==='code')return change('leave')
    if(screen==='leave')return change('code')
    if(['rotate','logout','maker'].includes(screen))return change('manage')
    finish()
  }
  function beyond(e) {
    const b=dialog.current.getBoundingClientRect()
    return e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom
  }
  async function submit(e) {
    e.preventDefault()
    if(sending.current)return
    const name=username.trim().toLowerCase()
    if((login||claim)&&!validName.test(name)){
      setError('Use 3–20 letters, numbers or underscores. Include at least one letter or number.')
      return
    }
    if(login&&!secret.trim()) {setError('Enter your sign-in code.');return}
    sending.current=true
    setBusy(true)
    setError('')
    try {
      const data=claim?{username:name}:login?{username:name,code:secret.trim()}:{}
      const response=await post('/profile/'+screen,data)
      const next=publicProfile(response.profile)
      if(screen==='logout')return finish(null)
      if(!next)throw Error('Couldn’t sign in. Try again.')
      if(login)return finish(next,true)
      if(!response.code || typeof response.code!=='string')throw Error('Couldn’t display your code. Open your profile to get a new one.')
      setIssued({profile:next,code:response.code})
      change('code')
    }catch(err) {
      if(!login && !claim && err.status===401)return finish(null)
      setError(err.message)
    }finally{
      sending.current=false
      setBusy(false)
    }
  }

  return <dialog className="sheet profile-sheet" ref={dialog} aria-labelledby="profile-title"
    onKeyDown={wrapTab}
    onCancel={e=>{e.preventDefault();close()}}
    onPointerDown={e=>{outside.current=beyond(e)}}
    onClick={e=>{if(outside.current&&beyond(e))close(); outside.current=false}}>
    <header className="sheet-head">
      <h2 id="profile-title" tabIndex={-1}>{title}</h2>
      <button type="button" disabled={busy} aria-label="Close" className="small-icon close" onClick={close}><X size={20}/></button>
    </header>
    {(claim||login) && <div className="sheet-body">
      <p className="body-copy">{claim?'Your username is public on games and comments. We’ll give you a private code to sign in.':'Use the username and code you saved when you claimed your profile.'}</p>
      <form className="profile-entry" onSubmit={submit} autoComplete="off">
        <div className="field">
          <span><label htmlFor="profile-name">Username</label></span>
          <div className="profile-field">
            <AtSign aria-hidden="true" size={18}/>
            <input id="profile-name" value={username} disabled={busy} maxLength={21}
              autoCapitalize="none" autoComplete="username" autoCorrect="off" spellCheck={false}
              onChange={e=>{setUsername(e.target.value.trim().replace(/^@/,'').toLowerCase());setError('')}}
              placeholder="yourname" enterKeyHint={login?'next':'go'} aria-describedby={claim?'profile-hint':undefined}/>
          </div>
          {claim&&<small id="profile-hint">3–20 letters, numbers or underscores. You can’t change it later.</small>}
        </div>
        {login&&<div className="field">
          <span><label htmlFor="signin-secret">Sign-in code</label></span>
          <div className="profile-field">
            <KeyRound aria-hidden="true" size={18}/>
            <input id="signin-secret" className="profile-secret" type={show?'text':'password'} autoComplete="off" autoCapitalize="characters"
              placeholder="Paste or type your code" disabled={busy} autoCorrect="off" spellCheck={false} maxLength={80} enterKeyHint="go"
              value={secret} onChange={e=>{setSecret(e.target.value);setError('')}}/>
            <button type="button" aria-label={show?'Hide code':'Show code'} aria-pressed={show} onClick={()=>setShow(v=>!v)} disabled={busy}>
              {show?<EyeOff size={18}/>:<Eye size={18}/>}
            </button>
          </div>
        </div>}
        <ErrorNote message={error}/>
        <button className="primary" disabled={busy||!username||(login&&!secret.trim())} type="submit">
          {busy?<Spinner label={claim?'Claiming username':'Signing in'}/>:title}
        </button>
      </form>
      <p className="profile-switch">{claim?'Already have a code?':'New here?'}{' '}
        <button type="button" disabled={busy} onClick={()=>change(claim?'login':'claim')}>{claim?'Sign in':'Claim username'}</button>
      </p>
    </div>}
    {screen==='code' && <div className="sheet-body">
      <CodeCard username={issued.profile.username} code={issued.code}/>
      <button type="button" className="primary" onClick={()=>finish(issued.profile,true)}>I saved my code</button>
    </div>}
    {screen==='leave' && <div className="sheet-body">
      <p className="body-copy">You’ll stay signed in here. You’ll need your code to sign in on a different device.</p>
      <div className="profile-confirm">
        <button className="primary" onClick={()=>change('code')}>Back to my code</button>
        <button className="plain" onClick={()=>finish(issued.profile)}>Leave without saving</button>
      </div>
    </div>}
    {screen==='manage'&&<div className="sheet-body profile-manage">
      <p className="body-copy">Signed in as <strong>@{profile.username}</strong></p>
      <button className="row-action" onClick={()=>change('rotate')}><LockKeyhole size={18}/>Get a new code<ChevronRight size={18}/></button>
      <button className="row-action" onClick={()=>change('maker')}><Laptop size={18}/>Connect Slop Maker<ChevronRight size={18}/></button>
      <button className="row-action" onClick={()=>change('logout')}><LogOut size={18}/>Log out</button>
    </div>}
    {screen==='maker' && (connected ? <div className="sheet-body" role="status">
      <p className="body-copy"><strong>Your computer is connected.</strong> Go back to Slop Maker there to make games. You can also start them here with Generate while the app is open.</p>
      <button type="button" className="primary" onClick={()=>finish()}>Done</button>
    </div> : !profile ? <div className="sheet-body">
      <p className="body-copy">Sign in to connect Slop Maker on your computer to your account.</p>
      <div className="profile-confirm">
        <button type="button" className="primary" onClick={()=>change('login')}>Sign in</button>
        <button type="button" className="secondary" onClick={()=>change('claim')}>Claim username</button>
      </div>
      {onPhone && !standalone && <p className="profile-warning"><Smartphone size={19}/><span>Is Slop on your Home Screen? Open it there instead, where you’re already signed in. Go to You, Manage profile, Connect Slop Maker, and type <strong translate="no">{pair}</strong>.</span></p>}
    </div> : <form className="sheet-body" onSubmit={connect} autoComplete="off">
      <p className="body-copy">{pair ? <>Is this the code on your computer’s screen? Slop Maker there will publish games as <strong>@{profile.username}</strong>.</>
        : 'Slop Maker is an app for your computer that makes bigger games with your own ChatGPT or Claude plan. Scan the QR code it shows with your camera, or type the code below it.'}</p>
      {pair ? <div className="profile-card"><code className="profile-code" translate="no" dir="ltr">{pair}</code></div> : <div className="field">
        <span><label htmlFor="maker-code">Code on your computer</label></span>
        <div className="profile-field"><Laptop aria-hidden="true" size={18}/><input id="maker-code" value={typed} disabled={busy} maxLength={12} placeholder="ABCD-2345" autoCapitalize="characters"
          autoCorrect="off" spellCheck={false} enterKeyHint="go" onChange={e=>{setTyped(e.target.value.toUpperCase());setError('')}}/></div>
      </div>}
      <ErrorNote message={error}/>
      <p className="profile-warning"><ShieldAlert size={19}/>Only connect a computer that is yours. If someone sent you this code, don’t go on. To disconnect it later, get a new sign-in code.</p>
      <div className="profile-confirm">
        <button className="primary" disabled={busy || !(pair || typed.trim())} type="submit">{busy ? <Spinner label="Connecting"/> : 'Connect this computer'}</button>
        {pair && <button type="button" className="plain" disabled={busy} onClick={()=>finish()}>Not now</button>}
      </div>
    </form>)}
    {(screen==='rotate'||screen==='logout') && <form className="sheet-body" onSubmit={submit}>
      <p className="body-copy">{screen==='rotate'?'Your old code will stop working and all other devices will be signed out. You’ll need to save the new code.':'You’ll need your code to sign back in as @'+profile.username+'. If you’ve lost it, get a new code before logging out.'}</p>
      <ErrorNote message={error}/>
      <div className="profile-confirm">
        <button className={'primary'+(screen==='logout'?' danger':'')} disabled={busy} type="submit">
          {busy?<Spinner/>:screen==='rotate'?'Get a new code':'Log out'}
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={close}>Cancel</button>
      </div>
    </form>}
  </dialog>
}
