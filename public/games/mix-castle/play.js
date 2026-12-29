'use strict'

const send=(event,fields={})=>parent.postMessage({type:'slop:'+event,...fields},'*')
function say(text) {statusText.textContent=text}

// Only bounded records from the embedder can initialize a board. All strings
// are drawn as text, and no part of the recipe is interpreted as markup.
function valid(w) {
  const num=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi
  const int=(n,lo,hi)=>Number.isInteger(n)&&num(n,lo,hi)
  const list=(a,lo,hi)=>{
    if(!Array.isArray(a)||!int(a.length,lo,hi))return false
    for(let i=0;i<a.length;i++)if(!Object.hasOwn(a,i))return false
    return true
  }
  const words=(s,n)=>typeof s==='string'&&s.length<=n
  const type=n=>int(n,0,3)
  if(!w || !int(w.seed,0,4294967295) || !type(w.theme) || !int(w.rule,0,2) ||
    !int(w.kind,0,2) || !int(w.turns,6,60) || !words(w.title,24) || !words(w.realm,20)) return false
  if(w.kind===0) {
    return list(w.days,w.turns,w.turns) && type(w.animal) && num(w.seconds,1,12) &&
      list(w.start,2,2) && w.start.every(n=>int(n,1,9)) && w.days.every((day,i)=>{
        if(!day || !int(day.from,-1,i-1))return false
        const size=day.from===-1?1:2
        return list(day.cards,size,size)&&day.cards.every(card=>card&&words(card.prompt,96)&&
          list(card.choices,2,2)&&card.choices.every(op=>op&&words(op.name,18)&&int(op.g,-4,4)&&int(op.h,-4,4)))
      })
  }
  if(w.kind===1) {
    return list(w.tiles,10,24)&&w.tiles.every(tile=>list(tile,3,3)&&int(tile[0],-4,4)&&
      int(tile[1],-3,3)&&int(tile[2],-1,3))&&w.tiles.filter(t=>t[2]===-1).length>=w.turns&&
      list(w.likes,4,4)&&w.likes.every(type)&&list(w.bonus,4,4)&&w.bonus.every(n=>int(n,1,6))&&
      list(w.queue,w.turns,w.turns)&&w.queue.every(type)&&int(w.goal,1,999)
  }
  return list(w.wave,w.turns,w.turns)&&int(w.lives,1,6)&&num(w.recharge,.5,5)&&
    w.wave.every(v=>v&&int(v.lane,0,2)&&int(v.type,0,2)&&num(v.at,-5,100)&&num(v.travel,1,9))
}

// Short, self-contained feedback sounds. No backing loop or audio requests.
let audioCtx
function chirp(from,to,duration=.12,volume=.045,shape='sine') {
  if(paused||muted||!window.AudioContext)return
  try {
    if(!audioCtx) audioCtx=new AudioContext()
    if(audioCtx.state==='suspended')audioCtx.resume().catch(()=>{})
    const osc=audioCtx.createOscillator(), gain=audioCtx.createGain(), t=audioCtx.currentTime
    osc.type=shape
    osc.frequency.setValueAtTime(from,t)
    osc.frequency.exponentialRampToValueAtTime(to,t+duration)
    gain.gain.setValueAtTime(.0001,t)
    gain.gain.exponentialRampToValueAtTime(volume,t+.01)
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
    osc.connect(gain)
    gain.connect(audioCtx.destination)
    osc.start(t)
    osc.stop(t+duration+.01)
  } catch { /* Some web views do not allow audio. */ }
}

let effects=[],randomFX
function burst(x,y,color=gold,n=12,v=88) {
  for(let i=0;i<n;i++) {
    const a=randomFX()*TAU, speed=v*(.35+randomFX()*.85)
    effects.push({x,y,color,vx:cos(a)*speed,vy:sin(a)*speed-28,size:1+randomFX()*3.3,
      life:.46+randomFX()*.37,age:0,star:i%3===0})
  }
}
function toast(x,y,text,color='#fff6b6',size=21) {
  effects=effects.filter(e=>!e.text || abs(x-e.x)>24 || abs(y-e.y)>23)
  effects.push({x,y,text,color,size,life:.98,age:0})
}
function fxUpdate(dt) {
  for(const e of effects) {
    e.age+=dt
    if(!e.text) {
      e.x+=dt*e.vx
      e.y+=dt*e.vy
      e.vy+=dt*155
    }
  }
  effects=effects.filter(e=>e.age<e.life).slice(-160)
}
function fxDraw() {
  for(const e of effects) {
    const t=e.age/e.life
    c.globalAlpha=clamp((1-t)*2.6)
    if(e.text) {
      label(e.text,e.x,e.y-40*ease(t),e.size*(1+.12*sin(min(1,t*5)*PI)),e.color,heavy,225,'center',ink,4)
    } else if(e.star) shine(e.x,e.y,e.size*2*(1-t),'#fff9c8')
    else dot(e.x,e.y,e.size*(1-t),e.color)
  }
  c.globalAlpha=1
}
function begin() {
  if(!playing && !outcome) {
    playing=true
    send('play')
  }
}
function finish(win,heading,detail,points) {
  if(outcome || !playing)return
  const score=clamp(Math.round(points)||0,0,99999999999)
  outcome={win,heading,detail,score,age:0}
  send('score',{score})
  say(heading+'. '+detail+'. Score '+score+'. Tap to replay.')
  chirp(win?255:170,win?1090:48,.45,.08,'triangle')
  if(win) {
    for(let i=0;i<3;i++)burst(85+110*i,H*.48,[gold,'#a0ffdb','#ff8f87'][i],28,164)
  }
}
function results() {
  const {win,heading,detail,score,age}=outcome
  const f=ease((age-.24)/.38)
  if(!f)return
  rect(0,0,W,H,'rgba(21,12,39,'+(.64*f)+')')
  const center=H*.49
  push(189,center+(1-f)*55,.94+.06*f)
  c.globalAlpha=f
  banner(0,0,314,202,'#321d3c','#ffd675')
  if(win) {
    glow(0,-95,74,'#ffcc5088','#ffcf4200')
    coronet(0,-100,39)
    for(const s of [-1,1]) star(s*57,-95,10,'#ffd97d',ink,2)
  } else {
    lozenge(0,-100,27,32,'#803857',gold,2)
    gem(0,-100,18)
  }
  label(heading,0,-52,27,cream,titleFace,243)
  label(detail,0,-20,15,'#ffd781',sans,245)
  label(score+' pts',0,19,28,'#fff6df',heavy,240)
  box(-86,45,172,37,18,'#ffa947','#ffe7a4',2)
  label('Tap to replay',0,64,17,ink,heavy,145)
  pop()
}

let raf=0,last=0
function draw() {
  if(!game)return
  c.setTransform(density,0,0,density,0,0)
  c.lineJoin=c.lineCap='round'
  c.save()
  game.draw()
  c.restore()
  fxDraw()
  if(outcome)results()
}
function resize() {
  const visible=innerWidth>0 && innerHeight>0
  const w=visible?innerWidth:390, h=visible?innerHeight:785
  H=W*h/w
  pixel=min(1.65,W/w)
  density=Math.min(3,window.devicePixelRatio||1)*w/W
  surface.width=ceil(W*density)
  surface.height=ceil(H*density)
  head=max(54,54*pixel)
  foot=H-max(76,78*pixel)
  rail=56*pixel
  slim=clamp((747-H)/145)
  if(game) {
    game.resize()
    draw()
  }
}
function startFrame() {
  if(!paused && game && !raf) raf=requestAnimationFrame(frame)
}
function frame(now) {
  raf=0
  if(paused||!game)return
  const elapsed=last ? now-last : 0
  // Court and planning turns need fewer redraws than the live siege.
  if(last && (!playing||outcome||recipe.kind!==2) && elapsed<29) {startFrame();return}
  const dt=min(.08,max(0,elapsed*.001))
  last=now
  time+=dt
  if(outcome)outcome.age+=dt
  else game.tick(dt)
  fxUpdate(dt)
  draw()
  if(!outcome || outcome.age<2.2)startFrame()
}
function reset() {
  playing=false
  time=last=0
  outcome=pressed=hover=null
  effects=[]
  randomFX=rng(recipe.seed^0x45a804c9)
  game=[makeCourt,makeIsland,makeSiege][recipe.kind](recipe)
  surface.setAttribute('aria-label',recipe.title)
  game.resize()
  draw()
  startFrame()
}
function replay() {
  if(!outcome || outcome.age<.68)return
  reset()
  begin()
}
function pointer(e) {
  const b=surface.getBoundingClientRect()
  return {x:(e.clientX-b.left)*W/b.width,y:(e.clientY-b.top)*H/b.height,id:e.pointerId}
}
function drift(p,q) {
  return abs(p.y-q.y)>12*pixel || abs(p.x-q.x)>17*pixel
}
function cancel(e) {
  if(!e || e.pointerId===pressed?.id)pressed=null
  hover=null
}
surface.addEventListener('pointerdown',e=>{
  if(e.button!==0 || !e.isPrimary || !game || paused)return
  pressed=pointer(e)
  try{surface.setPointerCapture(e.pointerId)}catch{}
})
surface.addEventListener('pointermove',e=>{
  if(!game||paused||!e.isPrimary)return
  const p=pointer(e)
  if(pressed && drift(pressed,p))cancel(e)
  hover=e.pointerType==='mouse'?p:null
})
surface.addEventListener('pointerup',e=>{
  if(!pressed || e.pointerId!==pressed.id)return
  const p=pointer(e), start=pressed
  pressed=null
  if(paused || drift(start,p) || p.x<0 || p.x>=W || p.y<0 || p.y>=H)return
  if(outcome)replay()
  else game.tap(p)
  draw()
})
surface.addEventListener('pointercancel',cancel)
surface.addEventListener('lostpointercapture',cancel)
surface.addEventListener('pointerleave',()=>{hover=null})
addEventListener('blur',()=>cancel())
addEventListener('keydown',e=>{
  if(!game || paused || e.altKey||e.ctrlKey||e.metaKey||e.repeat)return
  const k=e.key
  if(!['ArrowLeft','ArrowRight','a','d','Enter',' '].includes(k))return
  e.preventDefault()
  if(outcome)replay()
  else game.key(k==='ArrowLeft'||k==='a'?-1:k==='ArrowRight'||k==='d'?1:0)
  draw()
})
addEventListener('resize',resize)
addEventListener('message',e=>{
  if(e.source!==parent || !e.data)return
  const m=e.data
  if(m.type==='slop:build' && !recipe && valid(m.recipe)) {
    recipe=m.recipe
    reset()
    send('ready')
  } else if(m.type==='slop:restart' && recipe)reset()
  else if(m.type==='slop:mute') {
    muted=m.muted!==false
    if(muted && audioCtx)audioCtx.suspend().catch(()=>{})
  } else if(m.type==='slop:pause' && typeof m.paused==='boolean') {
    paused=m.paused
    last=0
    if(paused) {
      cancel()
      cancelAnimationFrame(raf)
      raf=0
      if(audioCtx)audioCtx.suspend().catch(()=>{})
    } else startFrame()
  }
})
resize()
parent.postMessage({type:'slop:recipe'},'*')
