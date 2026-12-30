/* Runs a game written for one player's idea. The code arrives from the feed
   after the server has parsed it. This frame has an opaque origin, no network
   beyond /games/ and no eval, and the names below hide the page from the game. */
(() => {
  'use strict'
  const W=360,H=600,loopBudget=4e6
  const {min,max,PI,sin,cos,random,round}=Math
  const post=(type,data={})=>parent.postMessage({type:'slop:'+type,...data},'*')
  const status=document.querySelector('#status')
  const clamp=(n,l,h)=>min(h,max(l,n))
  const font='"Trebuchet MS","Segoe UI",system-ui,sans-serif'
  let canvas,ctx,recipe,game,view={s:1,x:0,y:0,w:1,h:1}
  let state='idle',frozen=false,muted=true,broken=false,raf=0,last=0
  let steps=0,clock=0,shaking=0,over=null,overAt=0
  let tweens=[],timers=[],motes=[],buttons=[],click=null,press=null
  let audio,master

  function crash(error) {
    if(broken)return
    broken=true
    cancelAnimationFrame(raf)
    console.warn('This game stopped:',error?.message||error)
    post('failed')
  }
  function safely(run) {
    if(broken)return
    steps=0
    try {return run()} catch(error) {crash(error)}
  }
  function tick() {if(++steps>loopBudget)throw Error('Loop limit')}

  function tone(freq,at,length,type='sine',volume=.08) {
    const o=audio.createOscillator(),v=audio.createGain(),t=audio.currentTime+at
    o.type=type
    o.frequency.setValueAtTime(freq,t)
    v.gain.setValueAtTime(.0001,t)
    v.gain.exponentialRampToValueAtTime(volume,t+.008)
    v.gain.exponentialRampToValueAtTime(.0001,t+length)
    o.connect(v).connect(master)
    o.start(t)
    o.stop(t+length+.02)
  }
  const sounds={
    tap:[[520,0,.07]],flip:[[330,0,.06,'triangle'],[495,.05,.1,'triangle']],good:[[660,0,.1],[990,.08,.16]],
    bad:[[220,0,.14,'square',.04],[165,.1,.2,'square',.04]],win:[[523,0,.14],[659,.12,.14],[784,.24,.14],[1047,.36,.34]],
    lose:[[392,0,.18,'triangle'],[330,.16,.18,'triangle'],[262,.32,.36,'triangle']]
  }
  function soundLevel() {if(master)master.gain.value=muted||frozen?0:1}
  function sound(name) {
    if(muted||frozen||!Object.hasOwn(sounds,name))return
    try {
      if(!audio) {
        audio=new (window.AudioContext||window.webkitAudioContext)()
        master=audio.createGain()
        master.connect(audio.destination)
      }
      if(audio.state==='suspended')audio.resume().catch(()=>{})
      for(const note of sounds[name])tone(...note)
    } catch {}
  }

  function wrap(value,width) {
    const lines=[]
    for(const part of value.split('\n')) {
      let line=''
      for(const word of part.split(' ')) {
        const next=line?line+' '+word:word
        if(line && ctx.measureText(next).width>width) {lines.push(line);line=word}
        else line=next
      }
      lines.push(line)
    }
    return lines
  }
  function text(value,x,y,{size=18,color='#ffffff',align='center',weight=700,width,lines=0}={}) {
    // Without a width, keep the text inside the world at this position.
    width??=max(20,(align==='center'?min(x,W-x)*2:align==='right'||align==='end'?x:W-x)-12)
    ctx.save()
    let rows
    for(;;) {
      ctx.font=weight+' '+size+'px '+font
      rows=wrap(String(value),width)
      if(size<=9 || ((!lines||rows.length<=lines) && rows.every(row=>ctx.measureText(row).width<=width)))break
      size=max(9,size-1)
    }
    ctx.textAlign=align
    ctx.textBaseline='middle'
    ctx.fillStyle=color
    rows.forEach((row,i)=>ctx.fillText(row,x,y+i*size*1.28))
    ctx.restore()
    return rows.length*size*1.28
  }
  function finishShape(fill,stroke,line) {
    if(fill) {ctx.fillStyle=fill;ctx.fill()}
    if(stroke) {ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.stroke()}
  }
  function box(x,y,w,h,{r=0,fill,stroke,line=2}={}) {
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(x,y,w,h,max(0,min(r,Math.abs(w)/2,Math.abs(h)/2)))
    finishShape(fill??(stroke?null:'#ffffff'),stroke,line)
    ctx.restore()
  }
  function circle(x,y,r,{fill,stroke,line=2}={}) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(x,y,max(0,r),0,PI*2)
    finishShape(fill??(stroke?null:'#ffffff'),stroke,line)
    ctx.restore()
  }
  const inside=(px,py,x,y,w,h)=>px>=x&&px<=x+w&&py>=y&&py<=y+h
  function ink(color) {
    if(!/^#[0-9a-f]{6}$/i.test(color))return '#ffffff'
    const n=parseInt(color.slice(1),16)
    return (n>>16)*.299+(n>>8&255)*.587+(n&255)*.114>150?'#17131f':'#ffffff'
  }
  function button(label,x,y,w,h,{fill=recipe.accent,color,size=18,disabled=false}={}) {
    const held=press?.button && inside(press.x,press.y,x,y,w,h)
    ctx.save()
    if(disabled)ctx.globalAlpha*=.4
    box(x,y+(held?2:0),w,h,{r:14,fill})
    text(label,x+w/2,y+h/2+(held?2:0),{size,color:color??ink(fill),width:w-14,lines:1})
    ctx.restore()
    if(disabled)return false
    buttons.push([x,y,w,h])
    if(state!=='play' || !click || !inside(click.x,click.y,x,y,w,h))return false
    click=null
    sound('tap')
    return true
  }
  const S=Object.freeze({
    get ctx(){return ctx},w:W,h:H,get time(){return clock},
    text,box,circle,button,inside,clamp,sound,
    rand:(a=1,b)=>b===undefined?random()*a:a+random()*(b-a),
    int:(a,b)=>Math.floor(a+random()*(b-a+1)),
    pick:list=>list[Math.floor(random()*list.length)],
    shuffle(list) {
      const next=[...list]
      for(let i=next.length-1;i>0;i--) {
        const j=Math.floor(random()*(i+1))
        ;[next[i],next[j]]=[next[j],next[i]]
      }
      return next
    },
    tween(target,to,seconds=.3,{delay=0,done}={}) {
      tweens.push({target,to,seconds:max(.001,seconds),wait:delay,age:0,done,from:null})
    },
    after(seconds,run) {
      const timer={left:seconds,run}
      timers.push(timer)
      return timer
    },
    burst(x,y,color=recipe.accent,count=16) {
      for(let i=0;i<min(60,count);i++) {
        const a=random()*PI*2,v=50+random()*130
        motes.push({x,y,vx:cos(a)*v,vy:sin(a)*v-50,r:2+random()*4,age:0,life:.45+random()*.35,color})
      }
      if(motes.length>240)motes.splice(0,motes.length-240)
    },
    shake(seconds=.25) {shaking=clamp(seconds,0,.6)},
    finish(result={}) {
      if(state!=='play')return
      const score=Number.isFinite(result.score)?max(0,round(result.score)):null
      over={title:String(result.title||'Finished!'),message:String(result.message||''),score}
      state='over'
      overAt=0
      press=null
      status.textContent=over.title+'. '+over.message+(score===null?'':' '+score+' points.')+' Tap to replay.'
      if(score!==null)post('score',{score})
    }
  })

  function reset() {
    tweens=[];timers=[];motes=[];buttons=[]
    click=press=over=null
    clock=shaking=0
    safely(()=>game.start())
  }
  function begin() {
    if(state==='over')reset()
    state='play'
    status.textContent=recipe.title+'. '+recipe.controls
    post('play')
  }
  function advance(dt) {
    if(state==='over')overAt+=dt
    shaking=max(0,shaking-dt)
    for(const m of motes) {m.age+=dt;m.x+=m.vx*dt;m.y+=m.vy*dt;m.vy+=260*dt}
    motes=motes.filter(m=>m.age<m.life)
    if(state==='idle')return
    for(const t of [...tweens]) {
      if(t.wait>0) {t.wait-=dt;continue}
      t.from??=Object.fromEntries(Object.keys(t.to).map(key=>[key,Number(t.target[key])||0]))
      t.age+=dt
      const q=min(1,t.age/t.seconds),ease=1-(1-q)**3
      for(const key in t.to)t.target[key]=t.from[key]+(t.to[key]-t.from[key])*ease
      if(q<1)continue
      tweens=tweens.filter(other=>other!==t)
      t.done?.()
    }
    if(state!=='play')return
    clock+=dt
    for(const t of [...timers]) {
      if((t.left-=dt)>0 || !timers.includes(t))continue
      timers=timers.filter(other=>other!==t)
      t.run()
      if(state!=='play')return
    }
    game.update?.(dt)
  }
  function panel(title,body,score,hint,alpha) {
    ctx.save()
    ctx.setTransform(canvas.width/view.w,0,0,canvas.height/view.h,0,0)
    ctx.globalAlpha=.66*alpha
    ctx.fillStyle='#0c0a14'
    ctx.fillRect(0,0,view.w,view.h)
    ctx.restore()
    ctx.save()
    ctx.globalAlpha=alpha
    ctx.translate(0,(1-alpha)*18)
    // Measure off the visible world first so long results still fit the card.
    const measure=(value,options)=>{
      ctx.save();ctx.globalAlpha=0
      const height=text(value,W/2,0,options)
      ctx.restore()
      return height
    }
    const head={size:27,weight:900,width:272,lines:2},copy={size:16,weight:600,width:268,lines:8,color:'#ddd8ea'}
    const a=measure(title,head),b=body?measure(body,copy):0,c=score===null?0:46
    const height=a+b+c+116,y=(H-height)/2
    box(24,y,W-48,height,{r:24,fill:'#1d1929',stroke:recipe.accent,line:2.5})
    text(title,W/2,y+42,head)
    if(score!==null)text(score+(score===1?' point':' points'),W/2,y+48+a,{size:23,weight:900,color:recipe.accent})
    if(body)text(body,W/2,y+44+a+c,copy)
    box(W/2-92,y+height-58,184,42,{r:21,fill:recipe.accent})
    text(hint,W/2,y+height-37,{size:17,weight:800,color:ink(recipe.accent),width:170,lines:1})
    ctx.restore()
  }
  function paint() {
    ctx.reset?.()
    const {w,h,s,x,y}=view,ratio=canvas.width/w
    ctx.setTransform(ratio,0,0,ratio,0,0)
    ctx.fillStyle=recipe.background
    ctx.fillRect(0,0,w,h)
    const jolt=shaking?sin(clock*90)*shaking*22:0
    const world=()=>ctx.setTransform(ratio*s,0,0,ratio*s,ratio*(x+jolt*s),ratio*y)
    world()
    buttons=[]
    ctx.save()
    game.draw()
    ctx.restore()
    click=null
    world()
    ctx.globalAlpha=1
    ctx.globalCompositeOperation='source-over'
    ctx.shadowBlur=0
    for(const m of motes) {
      ctx.globalAlpha=1-m.age/m.life
      circle(m.x,m.y,m.r,{fill:m.color})
    }
    ctx.globalAlpha=1
    if(state==='idle')panel(recipe.title,recipe.controls,null,'Tap to start',1)
    // Leave the final move on screen for a moment before covering it.
    if(state==='over'&&overAt>.7)panel(over.title,over.message,over.score,'Tap to replay',min(1,(overAt-.7)/.25))
  }
  function frame(stamp) {
    raf=0
    if(frozen||broken||!game)return
    const dt=last?clamp((stamp-last)/1000,0,.05):0
    last=stamp
    safely(()=>{advance(dt);paint()})
    if(!broken)raf=requestAnimationFrame(frame)
  }
  function playback() {
    cancelAnimationFrame(raf)
    raf=last=0
    press=null
    if(game&&!frozen&&!broken)raf=requestAnimationFrame(frame)
  }
  function resize() {
    const w=max(1,innerWidth),h=max(1,innerHeight),ratio=clamp(devicePixelRatio||1,1,2)
    // Keep the world clear of the feed's header and footer.
    const top=56,room=max(80,h-top-74),s=min(w/W,room/H)
    view={w,h,s,x:(w-W*s)/2,y:top+(room-H*s)/2}
    canvas.width=round(w*ratio)
    canvas.height=round(h*ratio)
    if(game&&!broken)safely(paint)
  }

  const point=e=>({x:(e.clientX-view.x)/view.s,y:(e.clientY-view.y)/view.s})
  const drop=()=>{
    const held=press
    press=null
    if(held && !held.button && state==='play')safely(()=>game.up?.(held.x,held.y))
  }
  // A key let go while paused or outside the frame never sends its keyup.
  const keys=new Set()
  function release() {
    const held=[...keys]
    keys.clear()
    if(state==='play')for(const name of held)safely(()=>game.key?.(name,false))
  }
  function listen() {
    addEventListener('pointerdown',e=>{
      if(frozen||broken||e.button!==0||!e.isPrimary)return
      const p=point(e)
      press={id:e.pointerId,sx:e.clientX,sy:e.clientY,moved:false,state,...p,
        button:buttons.some(b=>inside(p.x,p.y,...b))}
      try {canvas.setPointerCapture(e.pointerId)} catch {}
      if(state==='play'&&!press.button&&safely(()=>game.down?.(p.x,p.y))===true)window.SlopFeed?.claim(e.pointerId)
    })
    addEventListener('pointermove',e=>{
      if(!press||e.pointerId!==press.id)return
      Object.assign(press,point(e))
      if(Math.hypot(e.clientX-press.sx,e.clientY-press.sy)>11)press.moved=true
      if(state==='play'&&press.state==='play'&&!press.button)safely(()=>game.move?.(press.x,press.y))
    })
    addEventListener('pointerup',e=>{
      if(!press||e.pointerId!==press.id)return
      const done={...press,...point(e)}
      press=null
      if(done.state!==state)return
      if(state==='play') {
        if(done.button) {if(!done.moved)click=done;return}
        safely(()=>game.up?.(done.x,done.y))
        if(!done.moved&&state==='play')safely(()=>game.tap?.(done.x,done.y))
      } else if(!done.moved&&(state==='idle'||overAt>1.1))begin()
    })
    addEventListener('pointercancel',e=>{if(press?.id===e.pointerId)drop()})
    addEventListener('blur',()=>{drop();release()})
    const names={arrowleft:'left',a:'left',arrowright:'right',d:'right',' ':'space',enter:'space'}
    for(const type of ['keydown','keyup'])addEventListener(type,e=>{
      const name=names[e.key.toLowerCase()],down=type==='keydown'
      if(!name||frozen||broken||e.altKey||e.metaKey||e.ctrlKey)return
      e.preventDefault()
      if(down&&e.repeat)return
      if(down)keys.add(name)
      else if(!keys.delete(name))return
      if(state==='play')safely(()=>game.key?.(name,down))
      else if(down&&name==='space'&&(state==='idle'||overAt>1.1))begin()
    })
    addEventListener('resize',resize)
  }

  // Page objects a game has no use for. Its own local names may reuse them.
  const hidden=('window self globalThis document parent top frames opener location navigator history fetch XMLHttpRequest '+
    'WebSocket EventSource Worker SharedWorker RTCPeerConnection postMessage open close alert confirm prompt importScripts '+
    'localStorage sessionStorage indexedDB caches setInterval requestAnimationFrame SlopFeed StudioPolicy').split(' ')
  function build() {
    const old=document.querySelector('canvas')
    canvas=old.cloneNode()
    old.style.display='none'
    old.after(canvas)
    canvas.setAttribute('aria-label',recipe.title+'. '+recipe.controls)
    ctx=canvas.getContext('2d',{alpha:false})
    document.title=recipe.title
    let make
    const key='slopCraft'
    window[key]=run=>{make=run}
    const script=document.createElement('script')
    script.textContent=key+'(function(S,$slopTick,setTimeout,clearTimeout,'+hidden.join(',')+'){return (function(){'+recipe.code+'\n})()})'
    document.head.append(script)
    script.remove()
    delete window[key]
    if(!make)return crash(Error('Could not start'))
    game=safely(()=>make(S,tick,(run,ms=0)=>S.after(ms/1000,run),timer=>{timers=timers.filter(t=>t!==timer)}))
    if(broken)return
    if(typeof game?.start!=='function'||typeof game.draw!=='function')return crash(Error('Incomplete game'))
    // Fonts and layout are ready, so a game that cannot draw fails here.
    reset()
    resize()
    if(broken)return
    listen()
    playback()
    status.textContent=recipe.title+'. '+recipe.controls+' Tap to start.'
    post('ready')
  }
  addEventListener('message',e=>{
    if(e.source!==parent||!e.data)return
    const {type}=e.data
    if(type==='slop:build'&&typeof e.data.recipe?.code==='string') {
      e.stopImmediatePropagation()
      if(!recipe) {recipe=e.data.recipe;build()}
    } else if(type==='slop:pause') {
      // The feed repeats this message. Only a change may interrupt a press.
      if(frozen===!!e.data.paused)return
      if(e.data.paused&&game)release()
      frozen=!!e.data.paused
      soundLevel()
      playback()
    } else if(type==='slop:mute') {
      muted=e.data.muted!==false
      soundLevel()
    } else if(type==='slop:restart'&&game&&!broken) {
      keys.clear()
      state='idle'
      reset()
      playback()
    }
  })
})()
