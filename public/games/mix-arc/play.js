'use strict'

const announce = (type, data={}) => parent.postMessage({ type:'slop:'+type, ...data }, '*')
const xCoord = x => clamp((x - V.ox) / V.sx, 0, 360)
const held = new Set()
let cursor=null, lastStamp=0, remainder=0, frame=0
const step = 1/120

function prime() {
  stage='ready'
  time=elapsed=score=shake=remainder=lastStamp=0
  particles=[]
  labels=[]
  held.clear()
  cursor=null
  result=null
  rng=stream(recipe.seed ^ 0x114756a5)
  toy=toys[recipe.mode](recipe)
  toy.cache()
  canvas.setAttribute('aria-label', toy.label)
  draw()
}
function finish(won,heading,detail) {
  if (stage!=='active') return
  score=clamp(round(score),0,99999999999)
  stage='over'
  result={won,heading,detail,at:time}
  announce('score',{score})
  if (won) {
    burst(180,210,['#fff499','#ffe04b','#ff4b82','#68fff2','#faffff'],80,1.8,1)
    sound(470,1380,.32,'triangle',.7)
  } else sound(280,80,.3,'triangle',.65)
}
function act(x,holding=false) {
  if (!toy || paused) return
  if (stage==='over') {
    if(time-result.at<.54) return
    const touch=cursor
    prime()
    cursor=touch
  }
  if (stage==='ready') {
    stage='active'
    elapsed=0
    announce('play')
  }
  toy.press(x,holding)
}
function abort() {
  if (cursor?.active) toy?.release?.()
  cursor=null
}
function releaseAll() {
  held.clear()
  abort()
  toy?.release?.()
}
canvas.addEventListener('pointerdown', e=>{
  if (!toy || paused || !e.isPrimary || e.button!==0 || cursor) return
  unlock()
  try { canvas.setPointerCapture(e.pointerId) } catch {}
  cursor={id:e.pointerId,x:e.clientX,y:e.clientY,now:e.clientX,rise:0,age:0,active:false}
})
addEventListener('pointermove',e=>{
  if (!cursor || e.pointerId!==cursor.id) return
  const dx=abs(e.clientX-cursor.x), dy=abs(e.clientY-cursor.y)
  if (dy>10 && dy>1.22*dx || e.clientX<0 || e.clientX>V.w || e.clientY<0 || e.clientY>V.h) return abort()
  cursor.now=e.clientX
  cursor.rise=max(cursor.rise,dy)
  if (recipe.mode===1 && dx>9 && !cursor.active) {
    cursor.active=true
    act(xCoord(e.clientX),true)
  }
  if (cursor?.active) toy.move?.(xCoord(e.clientX))
})
addEventListener('pointercancel',e=>{ if (cursor?.id===e.pointerId) abort() })
addEventListener('lostpointercapture',e=>{ if (cursor?.id===e.pointerId) abort() })
addEventListener('pointerup',e=>{
  if (cursor?.id!==e.pointerId) return
  const was=cursor
  cursor=null
  const dx=abs(e.clientX-was.x), dy=abs(e.clientY-was.y)
  if (paused || (dy>11 && dy>dx*1.2) || e.clientX<0 || e.clientX>V.w || e.clientY<0 || e.clientY>V.h) {
    if (was.active) toy.release?.()
    return
  }
  if (was.active) {
    toy.move?.(xCoord(e.clientX))
    toy.release?.()
  } else if (dx<14 && dy<14 || recipe.mode===1 && dx>dy) act(xCoord(e.clientX))
})
function keyCode(e) {
  if (e.key===' ' || e.code==='Space') return 'space'
  if (e.key==='ArrowLeft' || e.key==='a') return 'left'
  if (e.key==='ArrowRight' || e.key==='d') return 'right'
}
addEventListener('keydown',e=>{
  const k=keyCode(e)
  if (!toy || paused || !k || k!=='space' && recipe.mode!==1) return
  e.preventDefault()
  if (e.repeat || held.has(k)) return
  unlock()
  act(null,true)
  held.add(k)
})
addEventListener('keyup',e=>{
  const k=keyCode(e)
  if (!held.delete(k)) return
  if (k==='space') toy?.release?.()
})
addEventListener('blur',releaseAll)

function primer() {
  const [title,goal] = toy.hint
  const m=recipe.mode
  const w=min(V.w-70,292*V.ui), s=w/288
  const x=V.w/2 - min(15, V.w*.042)
  const y=V.h - 77 - 25*s
  local(x,y,0,s,s)
  const ink=['#142744','#341b44','#252349'][m]
  const edge=['#ffdb39','#ffcb6b','#fff3d3'][m]
  const bg=['#132748f7','#391f45f7','#26244beF'][m]
  const r=m===0?9:19
  rect(-144,-23,288,51,r,ink+'65')
  rect(-144,-26,288,50,r,bg,edge,2.2)
  line(-85,-22,85,-22,'#ffffff30',1)
  for (const dir of [-1,1]) {
    local(dir*127,0,0,dir,1)
    if (m===0) {
      path([-7,-10,0,-10,7,0,0,10,-7,10,0,0],edge)
    } else if (m===1) {
      const d=sin(time*3)*2
      path([-6+d,-8,4+d,0,-6+d,8],null,edge,4)
    } else {
      gleam(0,1,6+sin(time*4),edge)
      gleam(-5,-7,3,edge)
    }
    end()
  }
  text(title,0,-7,17.5,edge,'center',null,0,900,m===0,226)
  text(goal,0,11,13.5,'#fffdf1','center',null,0,800,false,237)
  end()
}

function results() {
  const t=time-result.at, u=smooth(clamp(t/.28))
  screenSpace()
  box(0,0,V.w,V.h,'rgba(18,15,42,'+(.43*u)+')')
  const s=min(V.ui, (V.w-53)/292)
  local(V.w/2 - 10,V.h*.465 + (1-u)*25,0,s*(.9+.1*u))
  c.globalAlpha=u
  const ink=['#152948','#391d46','#332c58'][recipe.mode]
  rect(-139,-97,278,210,24,'#130f326e')
  rect(-139,-105,278,210,24,vertical(-105,210,'#fffde7','#ffecbc'),ink,4)
  rect(-133,-99,266,198,20,null,'#e3ac5c',1.6)
  for(const x of [-122,122]) for(const y of [-87,87]) bolt(x,y,3,ink)
  const medal=result.won?['#fff6ad','#ffc231','#f57822']:['#eefffd','#96c9e4','#5791bf']
  path([-22,-103,-32,-66,-9,-74,0,-62,10,-74,30,-65,22,-103],'#f05663',ink,2.8)
  dot(0,-101,30,vertical(-128,55,...medal),ink,3.3)
  dot(0,-101,24,null,'#fff6c0',2)
  star(0,-101,18,'#fffde2',ink,2.2)
  gleam(21,-122,7+2*sin(5*t),'white')
  text(result.heading,0,-48,24,ink,'center',null,0,900,false,237)
  text(result.detail,0,-21,14,ink,'center',null,0,800,false,248)
  text(score+' pts',0,12,31,ink,'center',null,0,900,recipe.mode===0,239)
  const b=sin(t*4)
  rect(-99,41+b,198,43,21,ink)
  rect(-99,38+b,198,42,21,result.won?'#4dddb8':'#ffb34e',ink,2)
  text('Tap to replay',0,58+b,18,ink)
  end()
}
function draw() {
  if (!toy) return
  worldSpace()
  toy.paint()
  worldSpace()
  drawEffects()
  screenSpace()
  if (stage!=='over') {
    local(V.w/2,56+V.ui*21,0,V.ui)
    toy.hud()
    end()
    if (stage==='ready') primer()
  } else results()
}
function tick(dt) {
  time+=dt
  if (cursor && !cursor.active && recipe.mode===0) {
    cursor.age+=dt
    if (cursor.age>=(stage==='active' ? .045 : .135) && cursor.rise<=6 && abs(cursor.x-cursor.now)<11) {
      cursor.active=true
      act(null,true)
    }
  }
  if (stage==='active') elapsed+=dt
  if (stage!=='over') toy.step(dt)
  updateEffects(dt)
}
function loop(now) {
  frame=0
  if (paused || !toy) return
  remainder+=lastStamp?clamp((now-lastStamp)/1000,0,.075):0
  lastStamp=now
  while (remainder>=step) {
    remainder-=step
    tick(step)
  }
  draw()
  schedule()
}
function schedule() {
  if(!frame && toy && !paused) frame=requestAnimationFrame(loop)
}
// Reject malformed messages before selecting drawing palettes or allocating a
// scene. Nothing from a recipe is interpreted as markup or executable code.
function valid(v) {
  const range=(x,lo,hi)=>Number.isFinite(x) && x>=lo && x<=hi
  const whole=(x,lo,hi)=>Number.isInteger(x) && x>=lo && x<=hi
  const list=(a,lo,hi,test)=>{
    if (!Array.isArray(a) || a.length<lo || a.length>hi) return false
    for(let i=0;i<a.length;i++) if(!test(a[i],i)) return false
    return true
  }
  const tuple=(a,n)=>list(a,n,n,x=>range(x,-1000,1000))
  const flavor=x=>whole(x,0,3)
  if(!v || !whole(v.seed,0,4294967295) || !whole(v.mode,0,2) || !whole(v.variant,0,2) ||
    !whole(v.theme,0,3) || !whole(v.count,1,24) || !whole(v.decor,0,999999)) return false
  switch(v.mode) {
    case 0:
      return list(v.path,100,460,p=>tuple(p,3)&&range(p[2],1,400)) &&
        list(v.plots,0,42,p=>tuple(p,4)&&range(p[3],1,30)) &&
        list(v.gates,4,4,i=>whole(i,0,v.path.length-1)) &&
        list(v.laps,v.count,v.count,p=>p&&range(p.grip,50,120)&&range(p.boost,0,50)&&v.gates.includes(p.key)) &&
        range(v.perimeter,50,3000) && range(v.pace,1,30) && whole(v.goal,1,101) &&
        whole(v.gold,0,24) && whole(v.livery,0,3)
    case 1:
      return list(v.pegs,8,36,p=>tuple(p,4)&&range(p[2],6,14)) &&
        list(v.drops,8,50,p=>tuple(p,4)&&whole(p[0],-1,3)&&whole(p[1],0,2)) &&
        list(v.types,3,3,flavor) && list(v.orders,v.count,v.count,flavor) &&
        range(v.width,55,110) && range(v.gravity,150,900) && range(v.spring,10,250)
    case 2:
      return whole(v.hero,0,2) && whole(v.rings,1,20) && range(v.clock,1,120) &&
        list(v.pads,v.count+1,v.count+1,(p,i)=>p && whole(p.skin,0,2) && range(p.x,30,330) &&
          range(p.radius,20,60) && range(p.amp,0,40) && range(p.rise,0,250) && range(p.phase,0,9) &&
          range(p.freq,0,6) && (!i || ((p.dir===1 || p.dir===-1) && range(p.duration,.4,2) &&
          range(p.wind,-250,250) && range(p.lift,0,120) && range(p.sweep,20,180) &&
          range(p.rate,.2,5) && range(p.ringAt,0,1) && range(p.offset,-30,30))))
  }
}
addEventListener('resize',()=>{
  resizeView()
  if(toy) { toy.cache(); draw() }
})
addEventListener('message',e=>{
  if (e.source!==parent || !e.data) return
  const data=e.data
  if(data.type==='slop:build' && !recipe && valid(data.recipe)) {
    recipe=data.recipe
    prime()
    announce('ready')
    schedule()
  } else if (data.type==='slop:pause') {
    paused=!!data.paused
    if(gain) gain.gain.value=paused || muted ? 0 : .12
    if (paused) {
      if(frame) cancelAnimationFrame(frame)
      frame=lastStamp=0
      releaseAll()
    } else schedule()
  } else if (data.type==='slop:restart' && recipe) {
    prime()
    schedule()
  } else if (data.type==='slop:mute') {
    muted=data.muted!==false
    if(gain) gain.gain.value=paused || muted ? 0 : .12
  }
})
resizeView()
// The feed can pause a preloaded frame while the art scripts are still loading.
if (window.SlopFeed) {
  paused=window.SlopFeed.paused
  muted=window.SlopFeed.muted
}
announce('recipe')
