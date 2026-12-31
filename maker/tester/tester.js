// Plays a game in the hidden window, and says how that went.
'use strict'
const cleanText=value=>String(value).replace(/[^\S\n]+/g,' ').replace(/[^\P{C}\n]/gu,'').trim().slice(0,900)
let tested=null
// Resolves with how a fast, random play went. `score` is 3 for a clean run, 1
// if errors were skipped and 0 if the game stopped or showed nothing.
const testGame=(recipe,timeout)=>new Promise(resolve=>{
  tested?.close()
  const timer=setTimeout(()=>finish({score:0,report:'The game did not respond. A loop may never end.'}),timeout)
  function finish(result) {clearTimeout(timer);tested?.close();tested=null;resolve(result)}
  tested=gameFrame(recipe,{page:'test.html',onEvent(data) {
    if(data.type==='slop:ready')tested.send('test')
    else if(data.type==='slop:failed')finish({score:0,report:'The game stopped before it could start: '+cleanText(data.error)})
    else if(data.type==='slop:tested')finish({score:data.stopped || data.blank ? 0 : data.errors ? 1 : 3,report:cleanText(data.report) || 'No errors.'})
  }})
  document.body.append(tested.frame)
})
// Opens the game for real, so it can be played and photographed.
const openGame=(recipe,timeout)=>new Promise(resolve=>{
  tested?.close()
  const timer=setTimeout(()=>resolve(false),timeout)
  tested=gameFrame(recipe,{page:'test.html',onEvent(data) {
    if(data.type==='slop:ready' || data.type==='slop:failed') {clearTimeout(timer);resolve(data.type==='slop:ready')}
  }})
  document.body.append(tested.frame)
})
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
// Asks the frame for a picture of what it shows. See eyes.js.
const look=()=>new Promise(resolve=>{
  const hear=({source,data})=>{
    if(source!==tested.frame.contentWindow || data?.type!=='maker:seen')return
    done(typeof data.picture==='string' ? data.picture : null)
  }
  const done=picture=>{removeEventListener('message',hear);clearTimeout(timer);resolve(picture)}
  const timer=setTimeout(()=>done(null),5000)
  addEventListener('message',hear)
  tested.frame.contentWindow.postMessage({type:'maker:look'},'*')
})
// Taps for the pictures, as fractions of the screen.
const taps=[[.5,.5],[.3,.6],[.7,.6],[.5,.75],[.5,.4]]
const tap=([x,y])=>tested.frame.contentWindow.postMessage({type:'maker:tap',x,y},'*')
const say=data=>fetch('/test/'+location.hash.slice(1),{method:'POST',body:JSON.stringify(data)})
;(async()=>{
  const recipe=await (await fetch('/test/'+location.hash.slice(1))).json()
  const result=await testGame(recipe,90_000)
  await say(result)
  if(!result.score)return
  const shots=[]
  if(await openGame(recipe,15_000)) {
    tap(taps[0])
    await wait(1200)
    shots.push(await look())
    for(const at of taps) {tap(at);await wait(700)}
    shots.push(await look())
  }
  await say({shots:shots.filter(Boolean)})
})()
