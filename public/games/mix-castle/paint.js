'use strict'

// All measurements are in a 390-unit-wide world. Use the frame's CSS scale
// for the external controls so even the shortest view has a clear tap area.
const surface = document.querySelector('canvas')
const statusText = document.getElementById('status')
const W = 390
let H=780, pixel=1, density=1, head=54, foot=700, rail=54, slim=0
let c = surface.getContext('2d',{alpha:false})
let time=0, playing=false, outcome=null, pressed=null, hover=null
let paused=false, muted=true, recipe=null, game=null

const TAU=2*Math.PI, PI=Math.PI, {sin,cos,abs,min,max,sqrt,floor,ceil} = Math
const clamp=(v,a=0,b=1)=>min(b,max(a,v))
const lerp=(a,b,t)=>a+(b-a)*t
const ease=t=>1-(1-clamp(t))**3
const ink='#331e38', cream='#fff2cd', gold='#ffce55', night='#201831'
const titleFace='Georgia, "Times New Roman", serif'
const sans='"Trebuchet MS", "Segoe UI", Arial, sans-serif'
const heavy='"Arial Black", "Segoe UI", Arial, sans-serif'
function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s,1664525)+1013904223)>>>0
    return s/4294967296
  }
}
function push(x=0,y=0,sx=1,sy=sx,angle=0) {
  c.save()
  c.translate(x,y)
  if(angle) c.rotate(angle)
  if(sx!==1 || sy!==1) c.scale(sx,sy)
}
function pop(){c.restore()}
function stops(gradient,colors) {
  for(let i=0;i<colors.length;i++) gradient.addColorStop(i/(colors.length-1),colors[i])
  return gradient
}
const vert=(top,bottom,...colors)=>stops(c.createLinearGradient(0,top,0,bottom),colors)
const horiz=(left,right,...colors)=>stops(c.createLinearGradient(left,0,right,0),colors)
const halo=(x,y,r,...colors)=>stops(c.createRadialGradient(x,y,0,x,y,r),colors)
function glow(x,y,r,color,fade=color+'00') {
  dot(x,y,r,halo(x,y,r,color,fade))
}
function shape(fill,stroke,width=1) {
  if(fill) {c.fillStyle=fill;c.fill()}
  if(stroke && width>0) {c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
}
const outlines = new Map()
function curve(key,fill,stroke,width=1) {
  let p=outlines.get(key)
  if(!p) {
    p=new Path2D(key)
    if(outlines.size<340) outlines.set(key,p)
  }
  if(fill) {c.fillStyle=fill;c.fill(p)}
  if(stroke && width>0) {c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p)}
}
function poly(points,fill,stroke,width=1,close=true) {
  c.beginPath()
  c.moveTo(points[0],points[1])
  for(let i=2;i<points.length;i+=2) c.lineTo(points[i],points[i+1])
  if(close)c.closePath()
  shape(fill,stroke,width)
}
const line=(points,color,width=1)=>poly(points,null,color,width,false)
function rect(x,y,w,h,color) {c.fillStyle=color;c.fillRect(x,y,w,h)}
function box(x,y,w,h,r,fill,stroke,width=1) {
  c.beginPath()
  c.roundRect(x,y,w,h,r)
  shape(fill,stroke,width)
}
function oval(x,y,rx,ry,fill,stroke,width=1,rotate=0) {
  c.beginPath()
  c.ellipse(x,y,rx,ry,rotate,0,TAU)
  shape(fill,stroke,width)
}
function dot(x,y,r,fill,stroke,width=1) {
  c.beginPath()
  c.arc(x,y,r,0,TAU)
  shape(fill,stroke,width)
}
function star(x,y,r,color,stroke,width=1,points=5,inner=.51,angle=0) {
  const path=[]
  for(let i=0;i<points*2;i++){
    const a=angle+PI*i/points, radius=i%2 ? r*inner : r
    path.push(x+sin(a)*radius,y-cos(a)*radius)
  }
  poly(path,color,stroke,width)
}
function shine(x,y,r,color='#fffbdc') {
  poly([x,y-r,x+.18*r,y-.19*r,x+.79*r,y,x+.18*r,y+.19*r,
    x,y+r,x-.18*r,y+.19*r,x-.79*r,y,x-.18*r,y-.19*r],color)
}
function lozenge(x,y,w,h,fill,stroke,width=1) {
  poly([x-w,y,x,y-h,x+w,y,x,y+h],fill,stroke,width)
}
function label(text,x,y,size,color=cream,font=sans,limit=390,align='center',stroke=null,strokeWidth=3) {
  c.font='900 '+size+'px '+font
  c.textAlign=align
  c.textBaseline='middle'
  const width=c.measureText(text).width
  if (width>limit) c.font='900 '+(size*limit/width)+'px '+font
  if (stroke) {
    c.lineWidth=strokeWidth
    c.strokeStyle=stroke
    c.strokeText(text,x,y)
  }
  c.fillStyle=color
  c.fillText(text,x,y)
}
function pair(text,x,y,size,limit,color=ink,font=titleFace) {
  c.font='900 '+size+'px '+font
  if(c.measureText(text).width<=limit) {
    label(text,x,y,size,color,font,limit)
    return
  }
  const words=text.split(' ')
  let best=0,dist=Infinity
  for(let i=1;i<words.length;i++){
    const v=abs(c.measureText(words.slice(0,i).join(' ')).width-c.measureText(words.slice(i).join(' ')).width)
    if(v<dist) {dist=v;best=i}
  }
  label(words.slice(0,best).join(' '),x,y-size*.55,size,color,font,limit)
  label(words.slice(best).join(' '),x,y+size*.55,size,color,font,limit)
}

function gem(x,y,r,bright='#ff8680',dark='#a01f57',edge='#5b2934') {
  push(x,y,r/10)
  lozenge(0,0,8,11,dark,edge,1.4)
  poly([-7.5,0,0,-10,7.5,0,0,5],bright)
  poly([0,-10,7.5,0,0,5],'#ffffff4d')
  poly([-7.5,0,0,-10,-1,-1],'#ffffff80')
  line([-4,-1,0,-6],'#fffcdf',1.4)
  pop()
}
function coin(x,y,r) {
  push(x,y,r/10)
  dot(0,1,10,'#d87121','#582337',1.6)
  dot(0,-1,9.8,vert(-10,9,'#fff6af','#ffcb25','#f49220'),'#9c4c27',1)
  dot(0,-1,6.2,'#fead20','#cc6f22',1)
  lozenge(0,-1,3.6,5.4,'#fff6a0','#f19120',.6)
  shine(-6,-7,3.2)
  pop()
}
function heart(x,y,r,full=true) {
  push(x,y,r/10)
  curve('M0-5C-5-13-14-6-9 1Q-7 5 0 10Q7 5 9 1C14-6 5-13 0-5Z',full ? vert(-10,10,'#ff96a4','#ff4867','#c11659') : '#211937','#542242',1.6)
  if(full) {
    curve('M-7-2Q-6-6-3-5',null,'#ffdfd4',2)
    curve('M1 7Q6 4 8 0Q7 4 1 8Z','#ff8693')
  }
  pop()
}
function prize(x,y,r,lit=true) {
  star(x,y+1.5,r,'#bb652e',ink,2.5)
  star(x,y,r,lit?vert(y-r,y+r,'#fffca7','#ffd332','#ff9b2b'):'#81658a','#fff0a5',1.1)
  if(lit) star(x,y-1,r*.55,'#ffef76')
}
function coronet(x,y,r) {
  push(x,y,r/16)
  poly([-16,-7,-8,0,0,-12,8,0,16,-7,12,8,-12,8],vert(-12,8,'#fff4a9','#fabb3d','#e77c29'),'#5e3033',2)
  for(const dx of [-16,0,16]) dot(dx,dx===0?-12:-7,2.5,'#fff8b7','#9d5929')
  box(-13,6,26,5,2,'#ffd455','#6d302c',1.6)
  gem(0,1,4)
  pop()
}
function banner(x,y,w,h,base='#302145',edge='#ffcd72') {
  push(x,y)
  const a=w*.5, b=h*.5
  poly([-a,0,-a+11,-b,a-11,-b,a,0,a-11,b,-a+11,b],base,ink,5)
  poly([-a,0,-a+11,-b,a-11,-b,a,0,a-11,b,-a+11,b],null,edge,1.8)
  poly([-a+6,0,-a+14,-b+4,a-14,-b+4,a-6,0,a-14,b-4,-a+14,b-4],null,edge+'73',1)
  for(const s of [-1,1]) lozenge(s*(a-10),0,3,5,edge)
  pop()
}
function sprinkle(seed,amount,area=H) {
  const rand=rng(seed)
  for(let i=0;i<amount;i++){
    const x=rand()*W
    const y=(area*(1+rand())-time*(4+rand()*10)%area)%area
    c.globalAlpha=(.35+.32*sin(i*13+time*2))
    if(i%4) dot(x+sin(time+i)*5,y,.5+rand()*1.2,'#fff0ad')
    else shine(x+sin(time+i)*4,y,1+rand()*4)
  }
  c.globalAlpha=1
}

// Paint slow, detailed scenery once per view. These canvases never reference
// foreign assets and use exactly the visible canvas's backing-pixel scale.
function makeLayer(fn) {
  const cache = document.createElement('canvas')
  cache.width=surface.width
  cache.height=surface.height
  const visible=c
  c=cache.getContext('2d')
  c.setTransform(density,0,0,density,0,0)
  c.lineJoin=c.lineCap='round'
  fn()
  c=visible
  return cache
}
function layer(image) {
  c.save()
  c.resetTransform()
  c.drawImage(image,0,0)
  c.restore()
}
