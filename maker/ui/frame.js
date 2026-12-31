/* Runs a game in the same sandboxed frame as Slop. Shared by the preview and
   by the hidden window that tests a game. A full game has a page of its own. */
'use strict'
function gameFrame(recipe,{onEvent=()=>{},title='Game preview',page='index.html',src}={}) {
  const frame=document.createElement('iframe')
  frame.title=title
  frame.setAttribute('sandbox',src ? 'allow-scripts allow-pointer-lock' : 'allow-scripts')
  frame.setAttribute('allow',"camera 'none'; microphone 'none'; geolocation 'none'; fullscreen 'none'")
  frame.referrerPolicy='no-referrer'
  const send=(type,extra)=>frame.contentWindow?.postMessage({type:'slop:'+type,...extra},'*')
  const hear=({source,data})=>{
    if(source!==frame.contentWindow || typeof data?.type!=='string')return
    if(data.type==='slop:recipe')send('build',{recipe})
    onEvent(data)
  }
  addEventListener('message',hear)
  frame.src=src ?? '/games/studio/'+page
  return {frame,send,close() {removeEventListener('message',hear);frame.remove()}}
}
