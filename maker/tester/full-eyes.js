// Goes into a full game's page while the app tests it, before anything else. It keeps the game running at
// full speed in a window nobody sees, plays it, and says what it saw. See eyes.js for the timing.
'use strict'
{
  const channel=new MessageChannel(),post=channel.port2.postMessage.bind(channel.port2)
  const problems=new Map(),frames=[]
  const problem=text=>{text=String(text).slice(0,300);problems.set(text,(problems.get(text) ?? 0)+1)}
  const where=url=>String(url ?? '').split('?')[0].replace(/^.*\/full\/[^/]+\//,'')
  let waiting=[],count=0,due=0,moving=false,looking=[]
  window.requestAnimationFrame=run=>{
    waiting.push([++count,run])
    if(!moving) {moving=true;post(0)}
    return count
  }
  window.cancelAnimationFrame=id=>{waiting=waiting.filter(([n])=>n!==id)}
  channel.port1.onmessage=()=>{
    const now=performance.now()
    if(now<due)return post(0)
    due=Math.max(due+16.6,now)
    moving=false
    const runs=waiting
    waiting=[]
    for(const [,run] of runs)try {run(now)} catch(error) {reportError(error)}
    frames.push([now,performance.now()-now])
    if(frames.length>600)frames.shift()
    // A 3D canvas can only be read right after it draws.
    const asked=looking
    looking=[]
    for(const take of asked)take()
  }
  addEventListener('error',({message,filename,lineno,error,target})=>{
    if(message)problem(message+(filename ? ' in '+where(filename)+' (line '+lineno+')' : '')+(error?.stack ? '\n  '+String(error.stack).split('\n').slice(0,4).map(l=>l.trim().replace(/\S*\/full\/[^/]+\//g,'')).join('\n  ') : ''))
    else if(target!==window)problem('Couldn’t load '+where(target.src || target.href))
  },true)
  addEventListener('unhandledrejection',({reason})=>problem('A promise failed: '+(reason?.stack ? reason.message+' '+String(reason.stack).split('\n').slice(0,3).join(' ').replace(/\S*\/full\/[^/]+\//g,'') : reason)))
  addEventListener('securitypolicyviolation',({blockedURI,effectiveDirective})=>problem('Not allowed on Slop: '+blockedURI+' ('+effectiveDirective+')'))
  const log=console.error.bind(console)
  console.error=(...args)=>{problem(args.map(a=>a?.message ?? a).join(' '));log(...args)}
  const get=window.fetch.bind(window)
  window.fetch=async(...args)=>{
    const response=await get(...args)
    if(!response.ok)problem('Couldn’t load '+where(response.url)+' ('+response.status+')')
    return response
  }

  // The mouse is never really caught here, but the game must think so.
  let caught=null
  Object.defineProperty(document,'pointerLockElement',{get:()=>caught})
  Element.prototype.requestPointerLock=async function() {caught=this;document.dispatchEvent(new Event('pointerlockchange'))}
  document.exitPointerLock=()=>{caught=null;document.dispatchEvent(new Event('pointerlockchange'))}
  Object.defineProperty(document,'hidden',{get:()=>false})
  Object.defineProperty(document,'visibilityState',{get:()=>'visible'})
  document.hasFocus=()=>true

  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  const next=()=>new Promise(resolve=>{looking.push(resolve);if(!moving) {moving=true;post(0)}})
  // The words and panels over the canvas, as a picture. Not every system allows this.
  async function overlay(width,height) {
    const copy=document.body.cloneNode(true)
    for(const node of copy.querySelectorAll('script,canvas,img,iframe'))node.replaceWith(Object.assign(document.createElement('i'),{hidden:true}))
    const styles=[...document.styleSheets].flatMap(sheet=>{try {return [...sheet.cssRules].map(rule=>rule.cssText)} catch {return []}}).filter(rule=>!rule.startsWith('@font-face'))
    const style=document.createElement('style')
    style.textContent=styles.join('\n').replace(/\bbody\b/g,'.slop-body')+'\n.slop-body{background:none!important;margin:0;width:'+innerWidth+'px;height:'+innerHeight+'px;position:relative;overflow:hidden}'
    const box=document.createElement('div')
    box.className='slop-body '+document.body.className
    box.setAttribute('xmlns','http://www.w3.org/1999/xhtml')
    box.append(style,...copy.childNodes)
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+innerWidth+' '+innerHeight+'"><foreignObject width="100%" height="100%">'+new XMLSerializer().serializeToString(box)+'</foreignObject></svg>'
    const image=new Image()
    image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
    await Promise.race([image.decode(),wait(1500).then(()=>{throw Error('slow')})])
    return image
  }
  async function picture(width,quality=.82,words=true) {
    await next()
    const height=Math.round(width*innerHeight/innerWidth)
    const layers=()=>{
      const out=document.createElement('canvas')
      out.width=width
      out.height=height
      const pen=out.getContext('2d')
      pen.fillStyle=getComputedStyle(document.body).backgroundColor
      pen.fillRect(0,0,width,height)
      for(const canvas of document.querySelectorAll('canvas')) {
        const {left,top,width:w,height:h}=canvas.getBoundingClientRect(),scale=width/innerWidth
        if(w && h && getComputedStyle(canvas).visibility!=='hidden')try {pen.drawImage(canvas,left*scale,top*scale,w*scale,h*scale)} catch {}
      }
      return [out,pen]
    }
    const [out,pen]=layers(),plain=out.toDataURL('image/jpeg',quality)
    if(!words)return plain
    try {
      pen.drawImage(await overlay(width,height),0,0)
      return out.toDataURL('image/jpeg',quality)
    } catch {return plain}
  }
  const target=()=>caught ?? document.elementFromPoint(at[0],at[1]) ?? document.body
  let at=[innerWidth/2,innerHeight/2]
  const mouse=(type,more={})=>{
    const Kind=type.startsWith('pointer') ? PointerEvent : MouseEvent
    const event=new Kind(type,{bubbles:true,cancelable:true,composed:true,view:window,pointerId:1,isPrimary:true,pointerType:'mouse',clientX:at[0],clientY:at[1],...more})
    for(const key of ['movementX','movementY'])Object.defineProperty(event,key,{value:more[key] ?? 0})
    target().dispatchEvent(event)
  }
  const keys={Space:' ',Enter:'Enter',Escape:'Escape',Tab:'Tab'}
  const press=(type,code)=>(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type,{bubbles:true,cancelable:true,code,
    key:keys[code] ?? (/^Key[A-Z]$/.test(code) ? code[3].toLowerCase() : /^Digit\d$/.test(code) ? code[5] : /^(Shift|Control|Alt)/.test(code) ? code.replace(/Left|Right/,'') : code)}))
  const act={
    async key({key='Space',ms=100}) {press('keydown',key);await wait(ms);press('keyup',key)},
    async click({x=.5,y=.5,ms=80}) {
      at=[x*innerWidth,y*innerHeight]
      for(const type of ['pointermove','mousemove'])mouse(type)
      const on=target()
      for(const type of ['pointerdown','mousedown'])mouse(type,{button:0,buttons:1})
      await wait(ms)
      for(const type of ['pointerup','mouseup'])mouse(type,{button:0})
      if(on.isConnected)on.click()
    },
    async move({x=0,y=0}) {
      for(let n=0;n<10;n++) {
        if(!caught)at=[Math.max(0,Math.min(innerWidth-1,at[0]+x/10)),Math.max(0,Math.min(innerHeight-1,at[1]+y/10))]
        for(const type of ['pointermove','mousemove'])mouse(type,{movementX:x/10,movementY:y/10})
        await wait(16)
      }
    },
    wait:({ms=500})=>wait(ms),
    async run({code=''}) {
      const script=document.createElement('script')
      script.textContent='window.__slopRan=(async()=>('+code+'\n))()'
      window.__slopRan=undefined
      document.head.append(script)
      script.remove()
      if(window.__slopRan===undefined)return 'run: that is not one JavaScript expression'
      try {
        const value=await Promise.race([window.__slopRan,wait(5000).then(()=>'(no answer after 5 seconds)')])
        return 'run gave: '+String(typeof value==='string' ? value : JSON.stringify(value)).slice(0,1500)
      } catch(error) {return 'run failed: '+error.message}
    }
  }
  const usual=[{do:'picture'},{do:'click'},{do:'wait',ms:900},{do:'key',key:'Enter'},{do:'wait',ms:900},{do:'click',x:.5,y:.6},{do:'key',key:'KeyW',ms:1200},{do:'move',x:220,y:-20},{do:'picture'},
    {do:'click',ms:700},{do:'key',key:'KeyD',ms:700},{do:'key',key:'Space',ms:120},{do:'move',x:-340,y:30},{do:'key',key:'KeyW',ms:1000},{do:'click',ms:900},{do:'picture'},{do:'key',key:'KeyA',ms:800},{do:'click',ms:900},{do:'wait',ms:700}]
  // Whether a picture shows more than one flat colour.
  async function blank(url) {
    const image=new Image(),canvas=document.createElement('canvas'),pen=canvas.getContext('2d')
    image.src=url
    await image.decode()
    canvas.width=canvas.height=24
    pen.drawImage(image,0,0,24,24)
    const {data}=pen.getImageData(0,0,24,24)
    let least=255,most=0
    for(let n=0;n<data.length;n+=4) {const light=(data[n]+data[n+1]+data[n+2])/3;least=Math.min(least,light);most=Math.max(most,light)}
    return most-least<6
  }
  // Lists show games in wide frames, so an upright game stands in the middle of one, in front of itself.
  async function framed(url) {
    if(innerWidth>=innerHeight)return url
    const image=new Image(),canvas=document.createElement('canvas'),pen=canvas.getContext('2d')
    image.src=url
    await image.decode()
    const {width:w,height:h}=image
    canvas.height=h
    canvas.width=Math.round(h*16/9)
    pen.fillStyle='#000'
    pen.fillRect(0,0,canvas.width,h)
    pen.globalAlpha=.35
    const tall=canvas.width*h/w
    pen.drawImage(image,0,(h-tall)/2,canvas.width,tall)
    pen.globalAlpha=1
    pen.drawImage(image,(canvas.width-w)/2,0)
    return canvas.toDataURL('image/jpeg',.82)
  }
  async function test(steps,strip) {
    const said=[],shots=[],small=[],began=performance.now(),upright=innerHeight>innerWidth,wide=upright ? 560 : 1024
    let done=false
    // A strip of twelve small moving pictures, for lists and phones.
    const filming=strip && (async()=>{
      await wait(3500)
      while(!done && small.length<12) {small.push(await framed(await picture(upright ? 102 : 320,.7,false)));await wait(280)}
    })()
    for(const step of steps ?? usual) {
      if(performance.now()-began>60_000) {said.push('The run took 60 seconds, so the rest was left out.');break}
      if(step.do==='picture') {if(shots.length<6)shots.push(await picture(wide))}
      else if(act[step.do]) {const text=await act[step.do](step);if(text)said.push(text)}
    }
    if(!shots.length)shots.push(await picture(wide))
    await filming
    done=true
    const recent=frames.slice(-240),spent=recent.map(([,ms])=>ms).sort((a,b)=>a-b),slow=spent[Math.floor(spent.length*.95)] ?? 0
    const words=document.body.innerText.replace(/\s+/g,' ').trim().slice(0,400)
    const empty=await blank(shots.at(-1)) && !words
    said.push(recent.length<10 ? 'It draws almost no frames.' : 'Its own code takes '+(spent[spent.length>>1] ?? 0).toFixed(1)+' ms a frame, and '+slow.toFixed(1)+' ms in the slowest. Over 12 is too slow.')
    if(words)said.push('Words on the screen: '+words)
    if(empty)said.push('The screen is one flat colour.')
    const errors=[...problems].slice(0,8).map(([text,times])=>text+(times>1 ? ' ('+times+' times)' : ''))
    let cover=null,clip=null
    if(strip) {
      cover=await framed(await picture(upright ? 304 : 960,.82))
      if(small.length===12) {
        const sheet=document.createElement('canvas'),pen=sheet.getContext('2d'),h=Math.round(320*(upright ? 9/16 : innerHeight/innerWidth))
        sheet.width=320*4
        sheet.height=h*3
        for(const [n,url] of small.entries()) {const image=new Image();image.src=url;await image.decode();pen.drawImage(image,n%4*320,Math.floor(n/4)*h,320,h)}
        clip=sheet.toDataURL('image/jpeg',.72)
      }
    }
    parent.postMessage({type:'maker:tested',score:empty || recent.length<10 ? 0 : errors.length ? 1 : 3,
      report:(errors.length ? 'Problems:\n'+errors.join('\n') : 'No errors.')+'\n'+said.join('\n'),shots,cover,clip},'*')
  }
  addEventListener('message',({source,data})=>{
    if(source!==parent)return
    if(data?.type==='maker:test')test(data.steps,data.strip).catch(error=>parent.postMessage({type:'maker:tested',score:0,report:'The test itself failed: '+error.message,shots:[]},'*'))
    if(data?.type==='maker:problems')parent.postMessage({type:'maker:problems',report:[...problems.keys()].slice(0,8).join('\n')},'*')
  })
}
