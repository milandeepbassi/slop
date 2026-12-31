/* Connects a full game to Slop. Slop puts this file next to index.html itself,
   in the app and on the site, so changing a copy of it does nothing. */
(()=>{
  'use strict'
  const post=(type,more)=>parent.postMessage({type:'slop:'+type,...more},'*')
  const heard=new EventTarget(),sounds=new Set()
  let muted=true,paused=false,ready=false,played=false,saved=null,answer=null
  const asked=new Promise(resolve=>{answer=resolve})

  // Sound and pictures stop by themselves while the game is paused, even if it forgets to.
  const hush=()=>{for(const sound of sounds)if(sound.state!=='closed')(muted || paused ? sound.suspend() : sound.resume()).catch(()=>{})}
  if(window.AudioContext)window.AudioContext=class extends window.AudioContext {
    constructor(...args) {super(...args);sounds.add(this);hush()}
    resume() {return muted || paused ? Promise.resolve() : super.resume()}
  }
  const frame=window.requestAnimationFrame.bind(window),cancel=window.cancelAnimationFrame.bind(window)
  let held=new Map(),count=0
  window.requestAnimationFrame=run=>{
    const id=++count
    if(paused)held.set(id,{run})
    else held.set(id,{at:frame(time=>{if(paused && held.has(id))held.set(id,{run});else if(held.delete(id))run(time)}),run})
    return id
  }
  window.cancelAnimationFrame=id=>{const one=held.get(id);held.delete(id);if(one?.at)cancel(one.at)}
  function wake() {
    const waiting=[...held].filter(([,{at}])=>!at)
    for(const [id,{run}] of waiting)held.set(id,{at:frame(time=>{if(held.delete(id))run(time)}),run})
  }
  const tell=(type,value)=>heard.dispatchEvent(new CustomEvent(type,{detail:value}))

  addEventListener('message',({source,data})=>{
    if(source!==parent || typeof data?.type!=='string')return
    if(data.type==='slop:hello')post('bridge',{swipe:false})
    if(data.type==='slop:mute') {muted=data.muted!==false;hush();tell('mute',muted)}
    if(data.type==='slop:pause') {
      const now=!!data.paused
      if(now===paused)return
      paused=now
      hush()
      if(!paused)wake()
      tell('pause',paused)
    }
    if(data.type==='slop:restart')location.reload()
    if(data.type==='slop:saved') {saved=typeof data.data==='string' ? data.data : null;answer()}
  })
  const first=()=>{hush();if(ready && !played) {played=true;post('play')}}
  for(const type of ['pointerdown','keydown'])addEventListener(type,first,true)
  addEventListener('error',({message,filename,lineno})=>{
    if(!ready && message)post('failed',{error:message+(filename ? ' in '+filename.split('/').pop()+' (line '+lineno+')' : '')})
  })

  window.Slop=Object.freeze({
    get muted() {return muted},
    get paused() {return paused},
    // The first screen can be seen and used.
    ready() {if(!ready) {ready=true;post('ready')}},
    // A finished run, for the leaderboard.
    score(value) {if(Number.isSafeInteger(value) && value>=0)post('score',{score:value})},
    // What save() kept last on this player's device, or null.
    async load() {
      post('load')
      await Promise.race([asked,new Promise(resolve=>setTimeout(resolve,2500))])
      try {return JSON.parse(saved)} catch {return null}
    },
    save(value) {
      const text=JSON.stringify(value)
      if(typeof text!=='string' || text.length>200_000)throw Error('Slop.save takes up to 200,000 characters of JSON')
      saved=text
      post('save',{data:text})
    },
    on(type,run) {
      const hear=event=>run(event.detail)
      heard.addEventListener(type,hear)
      return ()=>heard.removeEventListener(type,hear)
    }
  })
  post('bridge',{swipe:false})
})()
