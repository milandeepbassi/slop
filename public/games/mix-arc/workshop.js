'use strict'

const canvas = document.querySelector('canvas')
let c = canvas.getContext('2d', {alpha:false})
const toys = []
const V = { w:0, h:0, sx:1, sy:1, ox:0, oy:0, px:1, ui:1 }
const TAU = Math.PI * 2
const {sin,cos,abs,sqrt,min,max,floor,ceil,round,PI} = Math
const clamp = (x, a=0, b=1) => max(a, min(b, x))
const lerp = (a, b, f) => a + (b - a) * f
const smooth = t => t * t * (3 - 2 * t)
const mod = (x, m) => ((x % m) + m) % m
function stream(seed) {
  let s = seed | 0
  return () => {
    s = (s + 0x9e3779b9) | 0
    let z = Math.imul(s ^ s >>> 16, 0x21f0aaad)
    z = Math.imul(z ^ z >>> 15, 0x735a2d97)
    return ((z ^ z >>> 15) >>> 0) / 4294967296
  }
}

// Geometry uses 360 by 530 design units. UI and live actors stay round on
// short screens while the landscape and path can compress a little.
function resizeView() {
  V.w = max(1, innerWidth)
  V.h = max(1, innerHeight)
  V.px = min(2.3, max(1, devicePixelRatio || 1), 2048 / max(V.w,V.h))
  V.ui = clamp(min(V.w / 360, (V.h - 30) / 605), .68, 1.42)
  canvas.width = round(V.px * V.w)
  canvas.height = round(V.px * V.h)
  V.oy = 55 + V.ui * 47
  V.sy = max(.3, (V.h - V.oy - 94) / 530)
  V.sx = max(.3, min(V.w / 360, V.sy * 1.28))
  V.ox = (V.w - V.sx * 360) / 2
  V.left = -V.ox / V.sx
  V.right = 360 - V.left
  V.top = -V.oy / V.sy
  V.bottom = 530 + 94 / V.sy
  V.aspect = V.sx / V.sy
}
function screenSpace() {
  c.setTransform(V.px, 0, 0, V.px, 0, 0)
  c.lineJoin = 'round'
  c.lineCap = 'round'
}
function worldSpace() {
  screenSpace()
  c.translate(V.ox, V.oy)
  c.scale(V.sx, V.sy)
}
function cacheScene(draw) {
  const buffer = document.createElement('canvas')
  buffer.width = canvas.width
  buffer.height = canvas.height
  const context = c
  c = buffer.getContext('2d')
  worldSpace()
  draw()
  c = context
  return buffer
}
function backdrop(buffer, x = 0, y = 0) {
  const strength=shake*V.ui
  x+=cos(time*76)*strength
  y+=sin(time*55)*strength*.6
  c.setTransform(1,0,0,1,0,0)
  if(strength>0) {
    const pad=ceil(strength*V.px)
    c.drawImage(buffer,x*V.px-pad,y*V.px-pad,canvas.width+2*pad,canvas.height+2*pad)
  } else c.drawImage(buffer, x*V.px, y*V.px)
  worldSpace()
  c.translate(x/V.sx,y/V.sy)
}
function local(x, y, angle=0, sx=1, sy=sx) {
  c.save()
  c.translate(x, y)
  if (angle) c.rotate(angle)
  c.scale(sx, sy)
}
function end() { c.restore() }
function gradient(g, stops) {
  for (let i=0; i<stops.length; i++) {
    const color = stops[i]
    if (Array.isArray(color)) g.addColorStop(color[0], color[1])
    else g.addColorStop(i / (stops.length-1), color)
  }
  return g
}
function linear(x,y,a,b,...colors) { return gradient(c.createLinearGradient(x,y,a,b), colors) }
function vertical(y,h,...colors) { return linear(0,y,0,y+h,...colors) }
function radial(x,y,r,...colors) { return gradient(c.createRadialGradient(x,y,0,x,y,r),colors) }
function paint(fill, stroke, width=1) {
  if (fill) { c.fillStyle = fill; c.fill() }
  if (stroke && width>0) { c.strokeStyle=stroke; c.lineWidth=width; c.stroke() }
}
function box(x,y,w,h,fill,stroke,width=1) {
  if (fill) { c.fillStyle = fill; c.fillRect(x,y,w,h) }
  if (stroke && width>0) { c.strokeStyle=stroke; c.lineWidth=width; c.strokeRect(x,y,w,h) }
}
function rect(x,y,w,h,r,fill,stroke,width=1) {
  c.beginPath()
  c.roundRect(x,y,w,h,max(0,r))
  paint(fill,stroke,width)
}
function oval(x,y,rx,ry,fill,stroke,width=1,rotation=0) {
  c.beginPath()
  c.ellipse(x,y,rx,ry,rotation,0,TAU)
  paint(fill,stroke,width)
}
function dot(x,y,r,fill,stroke,width=1) { oval(x,y,r,r,fill,stroke,width) }
function arc(x,y,r,a,b,stroke,width=1) {
  c.beginPath()
  c.arc(x,y,r,a,b)
  paint(null,stroke,width)
}
function line(x,y,toX,toY,stroke,width=1) {
  c.beginPath()
  c.moveTo(x,y)
  c.lineTo(toX,toY)
  paint(null,stroke,width)
}
function path(coords,fill,stroke,width=1,closed=!!fill) {
  c.beginPath()
  c.moveTo(coords[0],coords[1])
  for(let i=2; i<coords.length; i+=2) c.lineTo(coords[i],coords[i+1])
  if (closed) c.closePath()
  paint(fill,stroke,width)
}
function curve(x,y,cx,cy,tx,ty,stroke,width=1) {
  c.beginPath()
  c.moveTo(x,y)
  c.quadraticCurveTo(cx,cy,tx,ty)
  paint(null,stroke,width)
}
function star(x,y,r,col='#ffe46a',outline='#a15c24',w=1,angle=-PI/2,count=5,inner=.57) {
  const p = []
  for (let i=0; i<2*count; i++) {
    const a = angle + i*PI/count, d = i%2 ? r*inner : r
    p.push(x+cos(a)*d, y+sin(a)*d)
  }
  path(p,col,outline,w)
}
function gleam(x,y,r,color='#ffffe5',a=0) {
  local(x,y,a)
  c.beginPath()
  c.moveTo(0,-r)
  for(let i=0;i<4;i++) {
    c.quadraticCurveTo(0,0,r,0)
    c.rotate(PI/2)
  }
  c.closePath()
  paint(color)
  end()
}
function shine(x,y,rx,ry,rot=-.45) {
  oval(x,y,rx,ry,'#ffffffd4',null,0,rot)
  dot(x+rx+1,y+1,min(rx,ry)*.6,'#ffffffbe')
}
function text(label,x,y,size,color,align='center',stroke=null,width=0,weight=900,slant=false,maxWidth=1000) {
  c.textAlign=align
  c.textBaseline='middle'
  c.font=(slant?'italic ':'')+weight+' '+size+'px "Arial Rounded MT Bold","Arial Black","Trebuchet MS",system-ui,sans-serif'
  if (stroke && width) {
    c.lineWidth=width
    c.strokeStyle=stroke
    c.strokeText(label,x,y,maxWidth)
  }
  c.fillStyle=color
  c.fillText(label,x,y,maxWidth)
}
function bolt(x,y,r=3,dark='#502947',light='#fff2ad',a=-.7) {
  dot(x,y+.8,r+.5,dark)
  dot(x,y,r,vertical(y-r,r*2,light,'#cf8550'),dark,.7)
  line(x-r*.62*cos(a),y-r*.62*sin(a),x+r*.62*cos(a),y+r*.62*sin(a),dark,r*.4)
}
function heart(x,y,size,on=true) {
  local(x,y,0,size/12)
  c.beginPath()
  c.moveTo(0,10)
  c.bezierCurveTo(-3,8,-13,2,-11,-5)
  c.bezierCurveTo(-9,-11,-3,-11,0,-6)
  c.bezierCurveTo(4,-11,9,-11,11,-5)
  c.bezierCurveTo(13,2,3,8,0,10)
  paint(on?vertical(-8,18,'#ffabc8','#ff4469','#cb1646'):'#a1a2b5','#541d41',1.4)
  if(on) shine(-6,-5,2,1)
  end()
}
function displayBoard(fill,edge,accent='#fff3c5') {
  rect(-164,-18,328,41,18,'#22193e4f')
  rect(-164,-20,328,40,17,edge,edge,2)
  rect(-163,-21,326,38,17,fill,edge,2)
  rect(-160,-18,320,32,14,null,accent,1.1)
  bolt(-154,-2,2.3,edge)
  bolt(154,-2,2.3,edge)
}

// A single fixed-step clock controls input, particles, game events and scoring.
let recipe, toy, stage='loading', time=0, elapsed=0, score=0, result=null, rng=stream(0)
let particles=[], labels=[], shake=0, paused=!!window.SlopFeed?.paused, muted=window.SlopFeed?.muted !== false
let audio, gain
function unlock() {
  if (muted) return
  try {
    if (!audio) {
      audio = new (window.AudioContext || window.webkitAudioContext)()
      gain = audio.createGain()
      gain.gain.value = .12
      gain.connect(audio.destination)
    }
    if (audio.state === 'suspended') audio.resume().catch(()=>{})
  } catch {}
}
function sound(from,to,secs=.12,type='sine',volume=.5) {
  if (!audio || !gain || paused || muted || audio.state !== 'running') return
  try {
    const o=audio.createOscillator(), v=audio.createGain(), now=audio.currentTime
    o.type=type
    o.frequency.setValueAtTime(from,now)
    o.frequency.exponentialRampToValueAtTime(to,now+secs)
    v.gain.setValueAtTime(0,now)
    v.gain.linearRampToValueAtTime(volume,now+.009)
    v.gain.exponentialRampToValueAtTime(.002,now+secs)
    o.connect(v)
    v.connect(gain)
    o.start()
    o.stop(now+secs+.01)
  } catch {}
}
function popup(label,x,y,color='#fff7b6',size=18) {
  labels.push({label,x:clamp(x,60,300),y:clamp(y,42,448),color,size,t:0})
  if(labels.length>8) labels.shift()
}
function burst(x,y,colors,count=12,power=1,kind=0) {
  for(let i=0; i<count && particles.length<170; i++) {
    const a=rng()*TAU, v=(42+rng()*130)*power
    particles.push({x,y,dx:cos(a)*v,dy:sin(a)*v-v*.45,gravity:260*power,
      angle:a,spin:rng()*15-7.5,r:(1.6+rng()*3.6)*powScale(power),color:colors[i%colors.length],life:.35+rng()*.47,t:0,kind})
  }
}
function powScale(power) { return .75 + power*.25 }
function updateEffects(dt) {
  for(const p of particles) {
    p.dy += dt*p.gravity
    p.y += dt*p.dy
    p.x += dt*p.dx
    p.angle += dt*p.spin
    p.t += dt
  }
  for(const f of labels) f.t += dt
  if (particles.length) particles=particles.filter(p=>p.t<p.life)
  if (labels.length) labels=labels.filter(p=>p.t<.91)
  shake=max(0,shake-dt*19)
}
function drawEffects() {
  c.save()
  for(const p of particles) {
    const u=p.t/p.life, r=p.r*(1-.48*u)
    c.globalAlpha=clamp((1-u)*3)
    if (p.kind===1) {
      local(p.x,p.y,p.angle)
      rect(-r,-r*.5,r*2,max(.2,r*abs(sin(p.angle))),.5,p.color)
      end()
    } else if (p.kind===2) dot(p.x,p.y,r,p.color)
    else gleam(p.x,p.y,r*1.45,p.color,p.angle)
  }
  c.restore()
  for(const f of labels) {
    const scale=1+.18*sin(min(f.t*12,PI))
    local(f.x,f.y-34*f.t,0,scale,scale*V.aspect)
    c.globalAlpha=clamp((.91-f.t)*4)
    text(f.label,0,0,f.size,f.color,'center','#291e46',4.7)
    end()
  }
}
