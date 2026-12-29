'use strict'
const post=(name,fields={})=>parent.postMessage({type:'slop:'+name,...fields},'*')
let muted=true, soundContext, frameId=0, previous=0, pointer=null
let particles=[], signs=[], result=null, record=0, ratio=1
const keys=new Set()
const directions=()=>Number(keys.has('ArrowRight')||keys.has('d'))-Number(keys.has('ArrowLeft')||keys.has('a'))
const small=(n,a,b)=>Number.isInteger(n) && n>=a && n<=b
const list=(v,a,b)=>Array.isArray(v) && small(v.length,a,b)
const validTime=t=>small(t,1,120000)
const object=v=>v!==null && typeof v==='object' && !Array.isArray(v)
function valid(r) {
  if (!object(r) || !small(r.seed,0,4294967295) || !small(r.mode,0,2) ||
    !small(r.rule,0,2) || !small(r.sky,0,3) || !small(r.sun,0,1) ||
    !small(r.grove,0,2) || !small(r.headland,0,3) || !small(r.paint,0,2) ||
    typeof r.title!=='string' || r.title.length>24) return false
  if(r.mode===1) {
    return small(r.seconds,1,120) && list(r.boards,3,3) && Array.from(r.boards).every(b=>
      object(b) && small(b.cols,4,7) && small(b.rows,4,7) &&
      list(b.boats,1,24) && small(b.moves,1,b.boats.length) && small(b.goal,1,b.boats.length) &&
      Array.from(b.boats).every(o=>object(o) && small(o.x,0,b.cols-1) && small(o.y,0,b.rows-1) &&
        small(o.d,0,3) && small(o.n,2,3) && small(o.role,0,3) && small(o.paint,0,5))
    )
  }
  if(!validTime(r.end) || !small(r.goal,1,100)) return false
  if(r.mode===0) {
    const base=a=>object(a) && small(a.x,-1100,1100) && small(a.drift,-100,100)
    return list(r.rows,1,50) && Array.from(r.rows).every(a=>base(a) && validTime(a.t) &&
      small(a.points,1,2) && small(a.current,-1,1) && list(a.hazards,0,6) &&
      Array.from(a.hazards).every(b=>base(b) && small(b.kind,0,1)))
  }
  const at=a=>object(a) && validTime(a.t) && small(a.h,400,900)
  return list(r.catchables,1,100) && list(r.stings,0,50) && small(r.speed,60,250) &&
    Array.from(r.catchables).every(a=>at(a) && small(a.kind,0,3)) &&
    Array.from(r.stings).every(a=>at(a) && small(a.drift,0,75))
}
function enableAudio() {
  if(muted || paused) return
  try {
    const Context=window.AudioContext || window.webkitAudioContext
    if(Context && !soundContext) soundContext=new Context()
    if(soundContext?.state==='suspended') soundContext.resume().catch(()=>{})
  } catch {}
}
// Short procedural effects, no soundtrack.
function sound(type) {
  if(!soundContext || soundContext.state!=='running' || muted || paused) return
  const c=soundContext, start=c.currentTime
  const effect={
    collect:[540,920,.096,.045],knock:[135,72,.094,.08],
    splash:[390,140,.135,.017],crash:[148,44,.28,.08],
    finish:[328,860,.31,.043],fail:[187,79,.32,.06]
  }[type]
  const [from,to,len,level]=effect
  const src=c.createOscillator(), volume=c.createGain()
  src.type=type==='crash'||type==='knock'?'triangle':'sine'
  src.frequency.setValueAtTime(from,start)
  src.frequency.exponentialRampToValueAtTime(to,start+len)
  volume.gain.setValueAtTime(.0001,start)
  volume.gain.exponentialRampToValueAtTime(level,start+.008)
  volume.gain.exponentialRampToValueAtTime(.0001,start+len)
  src.connect(volume);volume.connect(c.destination)
  src.start(start);src.stop(start+len+.005)
}
function announce(s) {statusNode.textContent=s}
function floatText(s,x,y,c=lemon) {
  if(signs.length>8) signs.shift()
  signs.push({s,x:clamp(x,58,W-59),y:clamp(y,topY+52,H-84),c,age:0})
}
function spray(x,y,c,n) {
  const r=rng((R.seed+elapsed*1e5+x*16)|0)
  for(let j=0;j<n;j++) {
    const a=r()*TAU,v=45+r()*125
    particles.push({x,y,u:cos(a)*v,v:sin(a)*v-60,d:.31+r()*.44,t:0,
      color:j%3===0?milk:c,r:1+r()*4,star:j%4===0})
  }
  if(particles.length>117) particles.splice(0,particles.length-117)
}
function hurt(x,y) {
  G.life--
  fault=.32
  sound('crash')
  spray(x,y,'#ff773b',20)
  floatText('Ouch!',x,y-42,'#ffad80')
}
function reward(x,y,n,label) {
  total+=n
  sound('collect')
  spray(x,y,lemon,10)
  floatText((label?label+' ':'')+'+'+n,x,y)
}
function animate(dt) {
  fault=max(0,fault-dt)
  for(const a of particles) {
    a.t+=dt;a.x+=a.u*dt;a.y+=a.v*dt
    a.v+=dt*275
  }
  for(const a of signs) a.age+=dt
  if (particles.length) particles=particles.filter(a=>a.t<a.d)
  if (signs.length) signs=signs.filter(a=>a.age<.78)
}
function drawEffects() {
  g.save()
  for(const a of particles) {
    g.globalAlpha=1-a.t/a.d
    if(a.star) shine(a.x,a.y,a.r*2,a.color)
    else dot(a.x,a.y,a.r,a.color)
  }
  for(const a of signs) {
    const y=a.y-59*a.age
    g.globalAlpha=min(1,(.78-a.age)*3.4)
    local(a.x,y,1+sin(min(1,a.age*4)*PI)*.13)
    const width=clamp(a.s.length*8.2+20,44,158)
    capsule(-width/2,-12,width,24,12,'#0b2852d6')
    words(a.s,0,0,14.5,a.c)
    end()
  }
  g.restore()
  if(fault>.02) {
    g.globalAlpha=fault*.82
    box(0,0,W,H,'#ff6544')
    g.globalAlpha=1
  }
}
function plate(x,y,w,h) {
  capsule(x,y+2,w,h,h*.5,'#102b4452')
  capsule(x,y,w,h,h*.5,'#092b46ee','#d9fff55c',1.25)
}
function hint(label,icon) {
  const cx=181,cy=hintY
  g.font='800 14.5px system-ui, sans-serif'
  const width=clamp(g.measureText(label).width+(icon===1?83:50),156,288)
  plate(cx-width/2,cy-19,width,38)
  if(icon===1) {
    for(const q of [-1,1]) {
      const u=cx+q*(width*.5-18+sin(now*4)*2)
      line(lemon,2.5,u-q*6,cy-5,u,cy,u-q*6,cy+5)
      line(lemon,2.2,u-q*13,cy,u,cy)
    }
    words(label,cx,cy,14.5,milk,'center',800)
  } else {
    const x=cx-width*.5+21
    if(icon===2) {
      dot(x,cy,8+2*frac(now*1.3),null,'#ffec9966',1.8)
      dot(x,cy,4.4,lemon)
    } else {
      line(lemon,2.5,x-6,cy-2,x,cy+5,x+6,cy-2)
      line(lemon,2.5,x,cy-7,x,cy+4)
    }
    words(label,cx+11,cy,14.5,milk,'center',800,'system-ui, sans-serif',width-38)
  }
}
function routeHud(label) {
  const y=topY
  plate(15,y-17,137,34)
  words(label,29,y,14.8,milk,'left',800)
  words(G.found+'/'+R.goal,139,y,16,G.found>=R.goal?'#97ffb9':lemon,'right')
  for(let j=0;j<3;j++) heart(174+j*22,y,.98,j<G.life?'#ff574b':'#485270')
  plate(253,y-17,122,34)
  shine(272,y,10,lemon)
  words(String(total).padStart(5,'0'),359,y,18,milk,'right',900)
  if(stage==='play') {
    const v=clamp(elapsed*1000/R.end,0,1)
    capsule(24,y+26,342,4,2,'#092b46a6')
    if(v>.004) capsule(24,y+26,342*v,4,2,lemon)
    dot(24+v*342,y+28,4,milk,navy,1.2)
  }
}
function finish(won,title) {
  if(stage!=='play') return
  stage='over'
  result={won,title,age:0}
  cancel()
  total=clamp(round(total)||0,0,99999999999)
  record=max(record,total)
  post('score',{score:total})
  sound(won?'finish':'fail')
  announce(title+'. '+game.caption()+'. Score '+total+'. Tap to replay.')
  if(won) {
    spray(X,H*.4,lemon,44)
    spray(X-72,H*.38,'#ff6a50',22)
    spray(X+72,H*.38,'#36ffaf',22)
  }
}
function resultCard() {
  const a=min(1,result.age*3.4), y=H*.465
  box(0,0,W,H,'rgba(3,23,49,'+(.31*a)+')')
  if(result.won && result.age<1.9) {
    const r=rng(R.seed^891), t=result.age
    g.save()
    g.globalAlpha=clamp((1.9-t)*2,0,1)
    for(let i=0;i<62;i++) {
      const side=i%2?1:-1
      const u=X+side*(33+r()*42+(36+r()*232)*t)
      const v=y-71-t*(119+r()*231)+t*t*249
      const c=[lemon,milk,'#ef614d','#58ffdc'][i%4]
      if(i%3===0) shine(u,v,4+r()*6,c)
      else {
        local(u,v,1,i+t*6.85)
        box(-3,-4,6,9,c)
        end()
      }
    }
    g.restore()
  }
  local(X-8,y,.87+.13*a)
  g.globalAlpha=a
  capsule(-138,-99,276,210,27,'#071f3d6e')
  capsule(-138,-105,276,210,27,milk,navy,3)
  capsule(-130,-97,260,194,21,null,'#ebb561',1.6)
  for(const q of [-1,1]) {
    local(q*75,-102,q,0,1)
    art('M-60 -8H14L3 0L14 8H-60Z','#fb5437',navy,1.5)
    line('#ffbf60',1.5,-54,5,3,5)
    end()
    shine(q*55,-115,7,lemon)
  }
  dot(0,-104,28,navy)
  lifesaver(0,-104,26,now*.26)
  dot(0,-104,13,navy)
  shine(0,-104,12,lemon)
  words(result.title,0,-56,27,navy,'center',900,'system-ui, sans-serif',238)
  words(game.caption(),0,-28,14,'#175575','center',750)
  words(String(total),0,9,43,'#d84130','center',950)
  words('Best '+record,0,40,13,'#175575','center',800)
  capsule(-82,57,164,32,16,navy)
  words('Tap to replay',0,73,15.5,milk,'center',850)
  end()
}
function paint() {
  if(!R || !G || !landscape) return
  setupContext(g)
  g.save()
  if(fault>0) {
    g.translate(X,H/2)
    const k=1+fault*.068
    g.scale(k,k)
    g.translate(-X+fault*10*sin(now*76),-H/2+fault*7*cos(now*68))
  }
  game.draw()
  g.restore()
  drawEffects()
  box(0,0,W,H,flecks)
  if(stage==='over') resultCard()
  else game.hud()
}
function resize() {
  if(!R) return
  const w=max(innerWidth,1),h=max(innerHeight,1)
  ratio=w/W
  H=h/ratio
  px=ratio*min(2.4,max(1,devicePixelRatio||1))
  canvas.width=round(W*px);canvas.height=round(H*px)
  topY=max(76,54/ratio+18)
  hintY=H-max(101/ratio,H*.157)
  setupContext(g)
  flecks=grain()
  game.prepare()
  paint()
}
function cancel() {
  keys.clear()
  pointer=null
  if(G && R.mode===2) G.held=false
}
function reset() {
  cancel()
  stage='idle';result=null
  elapsed=now=total=fault=previous=0
  particles=[];signs=[]
  G=game.reset()
  announce(canvas.getAttribute('aria-label'))
}
function canStart() {
  return R && !paused && (stage!=='over' || result.age>.48)
}
function begin() {
  if(!canStart()) return false
  if(stage==='play') return true
  if(stage==='over') {
    reset()
    if(R.mode===1) game.prepare()
  }
  stage='play';now=elapsed=0
  post('play')
  return true
}
function checkHold(ts) {
  if(!pointer || pointer.committed || pointer.sliding || R.mode!==2 || ts-pointer.at<132) return
  const p=pointer
  if(begin()) {
    p.committed=true
    pointer=p
    game.touch('hold')
  }
}
function onFrame(ts) {
  frameId=0
  if(!R || paused) return
  checkHold(ts)
  const dt=previous?clamp((ts-previous)*.001,0,.067):0
  previous=ts
  now+=dt
  if(stage==='play') {
    const count=max(1,ceil(dt*90)), part=dt/count
    for(let i=0;i<count && stage==='play';i++) {
      elapsed+=part
      game.step(part,directions())
    }
  }
  if(stage==='over') result.age+=dt
  animate(dt)
  paint()
  schedule()
}
function schedule() {
  if(!paused && R && !frameId) frameId=requestAnimationFrame(onFrame)
}
function release(e) {
  if(!pointer || pointer.id!==e.pointerId) return
  pointer=null
  if(R?.mode===2 && G && !keys.has(' ')) game.touch('up')
}
function inside(e) {
  return e.clientX>=0 && e.clientX<innerWidth && e.clientY>=0 && e.clientY<innerHeight
}
canvas.addEventListener('pointerdown',e=>{
  if(!canStart() || !e.isPrimary || e.button!==0 || pointer) return
  e.preventDefault()
  enableAudio()
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY,last:e.clientX,at:performance.now(),committed:false}
  try {canvas.setPointerCapture(e.pointerId)} catch {}
})
canvas.addEventListener('pointermove',e=>{
  const p=pointer
  if(!p || p.id!==e.pointerId || paused) return
  const u=e.clientX-p.x,v=e.clientY-p.y
  if(abs(v)>5 && abs(v)>abs(u)) p.sliding=true
  if(!inside(e) || abs(v)>11 && abs(v)>abs(u)*1.32) return release(e)
  if(R.mode===0 && (p.committed || abs(u)>11)) {
    if(begin()) {
      p.committed=true
      pointer=p
      game.touch('drag',e.clientX/ratio,e.clientY/ratio,(e.clientX-p.last)/ratio)
      p.last=e.clientX
    }
  } else if(R.mode!==0 && !p.committed && max(abs(u),abs(v))>13) release(e)
})
canvas.addEventListener('pointerup',e=>{
  const p=pointer
  if(!p || p.id!==e.pointerId) return
  release(e)
  if(p.committed || paused || !inside(e) || max(abs(e.clientX-p.x),abs(e.clientY-p.y))>13) return
  // The replay button covers the puzzle. Don't spend a move on the boat
  // behind it before the player can see the new board.
  const replayBoard=stage==='over' && R.mode===1
  if(begin() && !replayBoard) game.touch('tap',e.clientX/ratio,e.clientY/ratio)
})
for(const type of ['pointercancel','lostpointercapture']) addEventListener(type,release)
addEventListener('blur',cancel)
addEventListener('keydown',e=>{
  if(!canStart() || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
  const k=e.key
  if(!['ArrowLeft','ArrowRight','a','d',' '].includes(k)) return
  if(R.mode===0 && k===' ' || R.mode===2 && k!==' ') return
  e.preventDefault()
  if(keys.has(k)) return
  enableAudio()
  const replayBoard=stage==='over' && R.mode===1 && k===' '
  if(!begin()) return
  keys.add(k)
  if(replayBoard) return
  if(R.mode===2) game.touch('hold')
  else if(R.mode===1) game.key(k)
  else G.dest=clamp(G.dest+directions()*.085,-1,1)
})
addEventListener('keyup',e=>{
  keys.delete(e.key)
  if(R?.mode===2 && e.key===' ' && !pointer?.committed) game.touch('up')
})
addEventListener('resize',resize)
addEventListener('message',e=>{
  if(e.source!==parent || !e.data) return
  const msg=e.data
  if(msg.type==='slop:build') {
    if(R || !valid(msg.recipe)) return
    R=msg.recipe
    game=games[R.mode]
    document.title=R.title
    const help=[
      'Drag left or right to steer. Avoid rocks and mines.',
      'Tap a boat to launch it along its arrow. Use left and right to select, then Space to launch.',
      'Hold to dive. Let go to rise. Avoid jellyfish.'
    ][R.mode]
    const aim=[
      ['Rescue '+R.goal+' sailors.','Earn '+R.goal+' cargo points. Gold crates count twice.','Pass '+R.goal+' pairs of flags.'],
      ['Clear three harbors.','Free red ferries using limited moves.','Launch yellow keys to open the locks.'],
      ['Catch '+R.goal+' fish.','Dive through '+R.goal+' gold hoops.','Return '+R.goal+' pearls to the surface one by one.']
    ][R.mode][R.rule]
    canvas.setAttribute('aria-label',R.title+'. '+aim+' '+help)
    reset();resize()
    post('ready')
    schedule()
  } else if(msg.type==='slop:pause') {
    paused=!!msg.paused
    previous=0
    if(paused) {
      cancel()
      if(frameId) cancelAnimationFrame(frameId)
      frameId=0
      if(soundContext?.state==='running') soundContext.suspend().catch(()=>{})
    } else {
      if(soundContext && !muted) enableAudio()
      schedule()
    }
  } else if(msg.type==='slop:mute') {
    muted=msg.muted!==false
    if(muted && soundContext?.state==='running') soundContext.suspend().catch(()=>{})
    if(!muted && soundContext && !paused) enableAudio()
  } else if(msg.type==='slop:restart' && R) {
    reset()
    if(R.mode===1) game.prepare()
    paint();schedule()
  }
})
post('recipe')
