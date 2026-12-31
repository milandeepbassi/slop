import React, {useEffect, useState} from 'react'
import {Check, Share, SquarePlus, X} from 'lucide-react'
import {read, write} from './api.js'
import {Dialog} from './ui.jsx'
import './home-screen.css'

const swipesBeforeAsking = 3
const quietFor = 14*24*60*60*1000
const agent = navigator.userAgent
const ios = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints>1)
const android = /Android/.test(agent)
export const onPhone = ios || android
// Browsers inside other apps can't add a site to the Home Screen.
const embedded = /FBAN|FBAV|Instagram|Twitter|LinkedInApp|Snapchat|Pinterest|TikTok|musical_ly|BytedanceWebview|\bLine\//i.test(agent) || (ios && !/Safari\//.test(agent))
const safari = ios && !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|GSA\//.test(agent)
export const standalone = navigator.standalone===true || matchMedia('(display-mode: standalone)').matches

// Chrome can offer its install prompt before React mounts.
let install = null
const announce = () => dispatchEvent(new Event('slop:install'))
if(android) addEventListener('beforeinstallprompt',event=>{
  event.preventDefault()
  install=event
  announce()
})
const remember = value => write('homescreen',value)
const finish = () => remember({added:true})
const snooze = () => remember({later:Date.now()+quietFor})
addEventListener('appinstalled',()=>{finish();install=null;announce()})
if(standalone) finish()

function allowed() {
  if(standalone || embedded || !(ios || (android && install))) return false
  const saved=read('homescreen',null)
  return !saved?.added && !(saved?.later>Date.now())
}

export function useHomeScreen(open) {
  const [swipes,setSwipes]=useState(0)
  const [playing,setPlaying]=useState(false)
  const [done,setDone]=useState(false)
  const [,refresh]=useState(0)
  useEffect(()=>{
    const changed=()=>refresh(n=>n+1)
    addEventListener('slop:install',changed)
    return ()=>removeEventListener('slop:install',changed)
  },[])
  const asking=!done && !playing && swipes>=swipesBeforeAsking && allowed()
  function dismiss() {
    snooze()
    setDone(true)
  }
  async function add() {
    dismiss()
    if(!install) { open('homescreen');return }
    const event=install
    install=null
    try {
      await event.prompt()
      if((await event.userChoice).outcome==='accepted') finish()
    } catch { /* The browser withdrew its prompt. The card stays snoozed. */ }
  }
  return {
    asking, playing, add, dismiss,
    swiped:()=>{setPlaying(false);setSwipes(n=>n+1)},
    // Starting a game puts the card away for the rest of this visit.
    played:()=>{setPlaying(true);if(asking)setDone(true)},
  }
}

export function HomeScreenCard({add,dismiss}) {
  return <section className="home-card appear" aria-labelledby="home-card-title">
    <div>
      <img src="/slop-192.png" width="50" height="50" alt=""/>
      <div><h2 id="home-card-title">Enjoying Slop?</h2><p>Add it to your Home Screen and play full screen.</p></div>
      <button className="small-icon" onClick={dismiss} aria-label="Dismiss"><X size={20}/></button>
    </div>
    <button className="primary" onClick={add}>{ios?'Show me how':'Add to Home Screen'}</button>
  </section>
}

export function HomeScreenSteps({close}) {
  return <Dialog title="Add Slop to your Home Screen" close={close}>
    <div className="sheet-body">
      <ol className="home-steps">
        <li><span>Tap <strong>Share</strong> in {safari?'Safari':'your browser'}. If you can’t see it, tap <strong>•••</strong> first.</span><Share size={20}/></li>
        <li><span>Scroll down and choose <strong>Add to Home Screen</strong>.</span><SquarePlus size={20}/></li>
        <li><span>Tap <strong>Add</strong>. Slop opens full screen from its icon.</span><Check size={20}/></li>
      </ol>
      <button className="primary" onClick={()=>{finish();close()}}>Got it</button>
    </div>
  </Dialog>
}
