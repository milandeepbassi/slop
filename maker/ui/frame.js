/* Runs a game in the same sandboxed frame as Slop. Shared by the preview and
   by the hidden window that tests a game. */
'use strict'
function gameFrame(recipe,{onEvent=()=>{},title='Game preview'}={}) {
  const frame=document.createElement('iframe')
  frame.title=title
  frame.setAttribute('sandbox','allow-scripts')
  frame.setAttribute('allow',"camera 'none'; microphone 'none'; geolocation 'none'; fullscreen 'none'")
  frame.referrerPolicy='no-referrer'
  const send=(type,extra)=>frame.contentWindow?.postMessage({type:'slop:'+type,...extra},'*')
  const hear=({source,data})=>{
    if(source!==frame.contentWindow || typeof data?.type!=='string')return
    if(data.type==='slop:recipe')send('build',{recipe})
    onEvent(data)
  }
  addEventListener('message',hear)
  frame.src='/games/studio/index.html'
  return {frame,send,close() {removeEventListener('message',hear);frame.remove()}}
}
const cleanText=value=>String(value).replace(/[^\S\n]+/g,' ').replace(/[^\P{C}\n]/gu,'').trim().slice(0,900)
let tested=null
// Resolves with how a fast, random play went. `score` is 3 for a clean run, 1
// if errors were skipped and 0 if the game stopped or showed nothing.
window.testGame=(recipe,timeout)=>new Promise(resolve=>{
  tested?.close()
  const timer=setTimeout(()=>finish({score:0,report:'The game did not respond. A loop may never end.'}),timeout)
  function finish(result) {clearTimeout(timer);tested?.close();tested=null;resolve(result)}
  tested=gameFrame(recipe,{onEvent(data) {
    if(data.type==='slop:ready')tested.send('test')
    else if(data.type==='slop:failed')finish({score:0,report:'The game stopped before it could start: '+cleanText(data.error)})
    else if(data.type==='slop:tested')finish({score:data.stopped || data.blank ? 0 : data.errors ? 1 : 3,report:cleanText(data.report) || 'No errors.'})
  }})
  document.body.append(tested.frame)
})
// Opens the game for real, so it can be played and photographed.
window.openGame=(recipe,timeout)=>new Promise(resolve=>{
  tested?.close()
  const timer=setTimeout(()=>resolve(false),timeout)
  tested=gameFrame(recipe,{onEvent(data) {
    if(data.type==='slop:ready' || data.type==='slop:failed') {clearTimeout(timer);resolve(data.type==='slop:ready')}
  }})
  document.body.append(tested.frame)
})
window.closeGame=()=>{tested?.close();tested=null}
