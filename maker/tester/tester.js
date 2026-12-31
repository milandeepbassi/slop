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
// Plays a full game. It answers once, with everything.
const testFull=({steps})=>new Promise(resolve=>{
  const token=location.hash.slice(1)
  let ready=false,known=''
  const finish=result=>{clearTimeout(slow);clearTimeout(end);tested.close();resolve(result)}
  tested=gameFrame(null,{src:'/full/test.'+token+'/index.html',title:'Test',onEvent(data) {
    if(data.type==='slop:ready' && !ready) {
      ready=true
      clearTimeout(slow)
      tested.send('mute',{muted:true})
      tested.frame.contentWindow.postMessage({type:'maker:test',steps:steps ?? null,strip:!steps},'*')
    } else if(data.type==='slop:load')tested.send('saved',{data:null})
    else if(data.type==='maker:problems')known=data.report
    else if(data.type==='slop:failed')known ||= data.error
    else if(data.type==='maker:tested')finish(data)
  }})
  const ask=()=>tested.frame.contentWindow.postMessage({type:'maker:problems'},'*')
  const slow=setTimeout(async()=>{
    ask()
    await wait(300)
    finish({score:0,report:'The game never called Slop.ready(). '+(known ? 'Problems:\n'+cleanText(known) : 'It had no errors, so look at how it starts. A loop may never end.'),shots:[]})
  },25_000)
  const end=setTimeout(()=>finish({score:0,report:'The game stopped responding while it was played. A loop may never end.',shots:[]}),90_000)
  document.body.append(tested.frame)
})
;(async()=>{
  const recipe=await (await fetch('/test/'+location.hash.slice(1))).json()
  if(recipe.full)return say(await testFull(recipe))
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
