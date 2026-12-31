// Goes into a game's frame while the app tests it, before Slop's own scripts.
// Nobody sees that window, and a hidden page is shown no animation frames and
// has slow timers. Messages keep their speed, so they set the pace here.
'use strict'
{
  const channel=new MessageChannel(),post=channel.port2.postMessage.bind(channel.port2)
  let waiting=[],count=0,due=0,moving=false,looking=false
  window.requestAnimationFrame=run=>{
    waiting.push([++count,run])
    if(!moving) {moving=true;post(0)}
    return count
  }
  window.cancelAnimationFrame=id=>{waiting=waiting.filter(([n])=>n!==id)}
  // Both layers of a game are canvases. A 3D one can only be read right after it draws.
  function picture() {
    const all=[...document.querySelectorAll('canvas')].filter(c=>c.style.display!=='none' && c.width && c.height)
    const out=document.createElement('canvas')
    out.width=390
    out.height=Math.round(390*innerHeight/innerWidth)
    const pen=out.getContext('2d')
    for(const layer of all)pen.drawImage(layer,0,0,out.width,out.height)
    return out.toDataURL('image/jpeg',.82)
  }
  channel.port1.onmessage=()=>{
    const now=performance.now()
    if(now<due)return post(0)
    due=now+16
    moving=false
    const runs=waiting
    waiting=[]
    for(const [,run] of runs)run(now)
    if(looking) {
      looking=false
      let seen=null
      try {seen=picture()} catch {}
      parent.postMessage({type:'maker:seen',picture:seen},'*')
    }
  }
  addEventListener('message',({source,data})=>{
    if(source!==parent)return
    if(data?.type==='maker:look') {looking=true;if(!moving) {moving=true;post(0)}}
    if(data?.type==='maker:tap')for(const type of ['pointerdown','pointerup'])
      dispatchEvent(new PointerEvent(type,{pointerId:1,isPrimary:true,button:0,bubbles:true,clientX:data.x*innerWidth,clientY:data.y*innerHeight}))
  })
}
