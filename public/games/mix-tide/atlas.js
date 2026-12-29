'use strict'
// The viewport is measured in 390th-of-a-screen units. All art is drawn
// directly at device resolution, including the cached landscape layers.
const canvas = document.querySelector('canvas')
const statusNode = document.querySelector('#status')
const W = 390, X = 195, TAU = Math.PI*2
const {sin,cos,min,max,abs,floor,ceil,round,PI,sqrt} = Math
const clamp = (v,a,b) => min(b,max(a,v)), mix = (a,b,u) => a + (b-a)*u
const frac = v => v-floor(v), sq = x => x*x
let H = 785, px = 1, topY = 75, hintY = 655
let g = canvas.getContext('2d',{alpha:false})
let R, G, game, stage = 'idle', now = 0, elapsed = 0, total = 0
let landscape, flecks, fault = 0, paused = false
const games = [], paths = new Map()
const milk = '#fff8de', navy = '#092c47', lemon = '#ffe06a'
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = a + 0x6d2b79f5 | 0
    let q = Math.imul(a ^ a >>> 15, 1 | a)
    q ^= q + Math.imul(q ^ q >>> 7, 61 | q)
    return ((q ^ q >>> 14) >>> 0) / 4294967296
  }
}
function setupContext(c) {
  c.setTransform(px,0,0,px,0,0)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.imageSmoothingEnabled = true
}
function cache(draw,w=W,h=H) {
  const c = document.createElement('canvas'), main = g
  c.width = ceil(w*px); c.height = ceil(h*px)
  g = c.getContext('2d')
  setupContext(g)
  draw()
  g = main
  return c
}
function stamp(c,x=0,y=0) {
  g.drawImage(c,x,y,c.width/px,c.height/px)
}
function local(x,y,s=1,a=0,sy=s) {
  g.save()
  g.translate(x,y)
  if (a) g.rotate(a)
  if (s!==1 || sy!==1) g.scale(s,sy)
}
function end() { g.restore() }
function stops(r,colors) {
  colors.forEach((c,i) => Array.isArray(c) ? r.addColorStop(c[0],c[1]) : r.addColorStop(i/(colors.length-1),c))
  return r
}
function grad(x,y,u,v,...colors) {return stops(g.createLinearGradient(x,y,u,v),colors)}
function glow(x,y,r,...colors) {return stops(g.createRadialGradient(x,y,0,x,y,r),colors)}
function box(x,y,w,h,c) {g.fillStyle=c;g.fillRect(x,y,w,h)}
function fillStroke(c,l,d=1) {
  if (c) {g.fillStyle=c;g.fill()}
  if (l) {g.strokeStyle=l;g.lineWidth=d;g.stroke()}
}
function capsule(x,y,w,h,r,c,l,d) {
  g.beginPath()
  g.roundRect(x,y,w,h,min(abs(w)*.5,abs(h)*.5,r))
  fillStroke(c,l,d)
}
function oval(x,y,w,h,c,l,d,a=0) {
  g.beginPath()
  g.ellipse(x,y,w,h,a,0,TAU)
  fillStroke(c,l,d)
}
function dot(x,y,r,c,l,d) {oval(x,y,r,r,c,l,d)}
function arc(x,y,r,a,b,c,w) {
  g.beginPath()
  g.arc(x,y,r,a,b)
  fillStroke(null,c,w)
}
function poly(c,...v) {
  g.beginPath()
  g.moveTo(v[0],v[1])
  for (let i=2;i<v.length;i+=2) g.lineTo(v[i],v[i+1])
  g.closePath()
  fillStroke(c)
}
function line(c,d,...v) {
  g.beginPath()
  g.moveTo(v[0],v[1])
  for (let i=2;i<v.length;i+=2) g.lineTo(v[i],v[i+1])
  fillStroke(null,c,d)
}
function art(s,c,l,d=1) {
  let p = paths.get(s)
  if (!p) {p=new Path2D(s); paths.set(s,p)}
  if (c) {g.fillStyle=c;g.fill(p)}
  if (l) {g.strokeStyle=l; g.lineWidth=d; g.stroke(p)}
}
function shine(x,y,r,c=milk) {
  poly(c,x,y-r,x+.18*r,y-.2*r,x+.77*r,y,x+.16*r,y+.2*r,x,y+r,x-.17*r,y+.2*r,x-.76*r,y,x-.17*r,y-.2*r)
}
function words(s,x,y,h,c,align='center',weight=900,font='system-ui, sans-serif',limit=380) {
  g.fillStyle=c; g.font=weight+' '+h+'px '+font
  g.textAlign=align; g.textBaseline='middle'
  g.fillText(s,x,y,limit)
}
function grain() {
  // Fine salt texture. One small tile shared by water, birds and landscape.
  const n=112, c=document.createElement('canvas'), r=rng(152)
  c.width=n; c.height=n
  const k=c.getContext('2d'), data=k.createImageData(n,n)
  for (let i=0;i<data.data.length;i+=4) {
    const v=r()<.5 ? 20 : 255
    data.data[i]=data.data[i+1]=data.data[i+2]=v
    data.data[i+3]=r()*14
  }
  k.putImageData(data,0,0)
  return g.createPattern(c,'repeat')
}

// Each coast has its own atmospheric perspective, water and reflected light.
const skies = [
  ['#268acf','#6ddbf4','#ffe7a1','#ffffc4','#fff9dd','#ffcf99','#56a3c2','#317e95','#125879','#4aebd1','#18b3bb','#05619a'],
  ['#5745a7','#ee7282','#ffca76','#fff4a0','#fff2bf','#ff926b','#aa6092','#674e8c','#2d3c71','#ffbf76','#248cad','#164476'],
  ['#1377c2','#5ad9dc','#fff8b4','#fff9b5','#fffada','#ffdc96','#43aaa8','#1f858c','#106478','#6affcb','#0ec1bb','#00668b'],
  ['#302874','#6e70c8','#ffa2a2','#ffecb0','#ffdfa7','#c77dad','#8361a0','#493e85','#272f69','#eb8a99','#3960ad','#243472']
]
function cloud(x,y,s,c,d,flip=1) {
  local(x,y,s*flip,0,s)
  art('M-93 1Q-85 -7 -61 -7Q-57 -22 -40 -19Q-40 -38 -19 -36C-13 -63 28 -65 31 -33Q50 -38 55 -14Q78 -18 83 -3L106 1Z',c)
  art('M-78 0Q-57 -5 -45 -5Q-40 -15 -25 -12Q-9 -30 10 -17C6 -25 19 -28 31 -28Q40 -26 42 -15Q50 -17 55 -6Q75 -8 79 -3L100 0Z',d)
  art('M-22 -6Q-2 -9 24 -5L60 -3H-48Z M-104 7L-56 4H14L-58 8Z M5 12L69 8L105 11Z',c)
  end()
}
function horizon(y,p,sunX,night=false) {
  const r=rng(R.seed^87219)
  const sy=y-min(y*.34,80), rad=min(58,y*.275)
  box(0,0,W,y+2,grad(0,0,0,y,p[0],p[1],p[2]))
  if (night || R.sky===3) {
    for(let i=0;i<52;i++) {
      const x=r()*W, v=r()*y*.69
      if(i%9===0) shine(x,v,1.4+r()*2,'#fffad3d0')
      else dot(x,v,.4+r()*.72,'#fff5dfa0')
    }
  }
  dot(sunX,sy,rad*2.58,glow(sunX,sy,rad*2.58,p[3]+'cd',p[2]+'00'))
  for(let i=0;i<11;i++) {
    const x=r()*W, v=y*(.27+r()*.53)
    poly('#fff5d73b',x-43,v+2,x,v,x+76,v-2,x+43,v+1)
  }
  dot(sunX,sy,rad+11,p[3]+'24')
  dot(sunX,sy,rad+5,p[3]+'40')
  dot(sunX,sy,rad,p[3])
  if(night) {
    dot(sunX-rad*.39,sy-rad*.24,rad*.14,'#ebb39080')
    dot(sunX-rad*.09,sy-rad*.46,rad*.06,'#ebb39080')
    dot(sunX+rad*.24,sy+rad*.26,rad*.18,'#ebb39070')
  }
  cloud(R.sun?44:339, y*.59, 1.13,p[4],p[5], R.sun?1:-1)
  cloud(R.sun?355:36, y*.83, .73,p[4],p[5])
  cloud(R.sun?191:198, y*.88, .46,p[4],p[5],-1)
  cloud(R.sun?391:0, y*.44, .53,p[4],p[5],-1)
  // Faceted distant cliffs, in two receding ranges.
  for(let j=0;j<2;j++) {
    let x=-55
    while (x<W+45) {
      const u=x+36+r()*78, m=mix(x,u,.3+r()*.43)
      const e=clamp(abs(m-sunX)/119,.22,1)
      const h=(j===0?64:38)*e*(.42+r()*.88)
      const col=p[6+j]
      poly(col,x-20,y,m-21,y-h*.78,m,y-h,m+13,y-h*.75,u+16,y,u,y+3,x,y+3)
      poly('#fff6bc51',m-21,y-h*.78,m,y-h,m-4,y-h*.64,x-10,y)
      poly('#102b6030',m,y-h,m+13,y-h*.75,u+9,y,m+10,y-h*.17)
      if (h>30 && R.grove===0) {
        poly(p[4],m-20,y-h*.78,m,y-h,m+12,y-h*.76,m+5,y-h*.79,m+3,y-h*.67,m-5,y-h*.79,m-14,y-h*.67)
      }
      x=u
    }
  }
  box(0,y-1,W,2,p[4])
}
function fir(x,y,s,c='#075265',light='#248671') {
  local(x,y,s)
  art('M-1 1V-3H-8L-4 -11H-6L-2 -20H-4L0 -31L5 -19H3L7 -10H5L9 -3H1V1Z',c)
  art('M-8 -3L-4 -11H-6L-2 -20H-4L0 -31V-19L-2 -18L0 -18V-11L-4 -9H0V-5Z',light)
  end()
}
function palm(x,y,s,flip=1) {
  local(x,y,s*flip,0,s)
  art('M-3 0L1 -19L6 -33H8L5 -18L3 0Z','#853e42')
  art('M-3 0L1 -19L6 -33H7L3 -14L0 0Z','#fdac55')
  art('M6 -33Q1 -46 -15 -39Q-8 -39 -4 -35Q-15 -35 -17 -23Q-8 -30 1 -30Q-7 -26 -5 -16Q-1 -25 8 -30Q16 -28 19 -19Q21 -30 14 -32Q21 -33 30 -27Q28 -39 13 -36Q23 -42 25 -41Q15 -47 6 -33Z','#095f56')
  art('M6 -33Q1 -46 -15 -39Q-6 -41 6 -33M5 -33Q-10 -39 -17 -23Q-9 -32 5 -33M7 -33Q19 -40 29 -29Q19 -36 7 -33M7 -33Q15 -48 25 -41Q17 -43 7 -33','#9cdb4b')
  dot(7,-31,2.6,'#a94a32')
  dot(4,-30,2,'#ffd34e')
  end()
}
function beacon(x,y,s,flip=1) {
  local(x,y,s*flip,0,s)
  // Cliff and foaming fringe.
  art('M-110 0L-77 -13L-47 -16L-29 -31L-18 -36L17 -40L37 -31L49 -12L69 -8L80 0Z','#174d64')
  art('M-77 -12L-47 -17L-29 -31L-18 -37L17 -40L8 -27L-27 -21L-34 -5L-39 -15L-58 -10L-70 0Z','#338a88')
  art('M17 -40L37 -31L49 -12L69 -8L80 0H61L47 -5L43 -2L34 -16L28 -10Z','#e77756')
  art('M20 -38L37 -31L45 -17L30 -22L27 -18ZM50 -10L67 -7L73 -3L60 -6Z','#ffcf72')
  art('M-71 -13L-46 -20L-27 -36L-9 -39L19 -43L31 -37L41 -26L16 -33L2 -29L-15 -31L-34 -22L-37 -17Z','#3e9a62')
  art('M-36 -27L-22 -38L-3 -41L15 -44L31 -38L34 -34L22 -37L-4 -33L-18 -35Z','#b4d655')
  if(R.grove===2) {
    palm(-36,-24,.8,-1)
    palm(-47,-20,.55)
  } else {
    for (const [a,b,k] of [[-40,-19,.86],[-53,-16,.56],[-30,-27,1.26],[-21,-32,1.14],[27,-34,.71]]) fir(a,b,k)
  }
  // Harbor keeper's cottage.
  art('M-30 -32V-46L-18 -54H-5L5 -45V-33Z','#ffe0a0',navy,1)
  art('M-29 -46H-8V-33H-29Z','#df7253')
  art('M-35 -45L-25 -56H-7L5 -46H-2L-8 -51L-13 -45Z','#d5353f',navy,1)
  line('#ffaf45',1.7,-33,-46,-25,-55,-7,-55)
  box(-24,-41,4,7,navy); box(-15,-42,4,4,milk)
  // Painted tower, gallery, glazed lantern and pennant.
  art('M-2 -35L4 -94H19L25 -35Z',milk,navy,1.4)
  art('M-1 -46L0 -59H23L24 -46ZM2 -73L3 -85H20L22 -73Z','#fa4341')
  art('M3 -93H10L9 -36H-2Z','#56356048')
  for (let i=0;i<3;i++) capsule(12,-83+i*17,3.1,5.8,1.5,navy)
  capsule(10,-46,6,11,2.3,navy)
  box(-1,-97,25,5,navy)
  box(3,-111,17,15,navy)
  box(5,-109,13,11,'#ffda54')
  dot(12,-104,5.1,'#fffcbb'); line(navy,1,7,-110,7,-97,16,-97,16,-111)
  dot(13,-104,19,glow(13,-104,19,'#fff6857d','#fff17500'))
  art('M0 -110L11 -120L23 -110Z','#f34441',navy,1.3)
  line(navy,1.8,11,-119,11,-130)
  poly('#ff4838',12,-130,26,-127,12,-124)
  line(navy,1,-1,-96,-1,-101,24,-101,24,-96)
  line('#fff8bd',1.3,-84,0,-40,-1,-10,0,47,-1,78,0)
  end()
}
function gull(x,y,s,a,c) {
  local(x,y,s,a)
  g.beginPath()
  g.moveTo(-10,-3)
  g.quadraticCurveTo(-4,-4,0,1)
  g.quadraticCurveTo(4,-5,10,-4)
  g.quadraticCurveTo(4,-3,0,4)
  g.quadraticCurveTo(-4,-2,-10,-3)
  fillStroke(c)
  end()
}
function seabirds(x,y,s,shade=navy) {
  const t=now*1.55
  gull(x+sin(t*.4)*12,y+cos(t)*3,s,.07*sin(t),shade)
  gull(x-27+sin(t*.43)*12,y-16+sin(t)*4,.68*s,-.18,shade)
  gull(x+26+sin(t*.52)*9,y-9+cos(t*1.3)*3,.54*s,.13,shade)
}
function lifesaver(x,y,r,a=0) {
  local(x,y,r/10,a)
  arc(0,0,7.6,0,TAU,navy,6.6)
  arc(0,0,7.6,0,TAU,'#fa4428',4.5)
  for(let i=0;i<4;i++) arc(0,0,7.6,i*PI/2-.13,i*PI/2+.13,milk,4.6)
  end()
}
function heart(x,y,s,col) {
  local(x,y,s)
  art('M0 8C-3 6 -9 2 -9 -3C-9 -8 -3 -10 0 -5C3 -10 9 -8 9 -3C9 2 3 6 0 8Z',col,navy,1.5)
  arc(-4,-3,2.5,-2.7,-1.8,'#ffffffab',1.4)
  end()
}
function smallFlag(x,y,s,col,flip=1) {
  local(x,y,s*flip,0,s)
  line(navy,2,0,0,0,-32)
  line('#ffc860',1,-.5,0,-.5,-32)
  dot(0,-32,1.7,'#ffec86')
  art('M0 -30Q6 -33 11 -30Q16 -28 21 -29L16 -24L20 -20Q15 -18 9 -21Q5 -23 0 -21Z',col,navy,.8)
  art('M0 -30Q6 -33 11 -30Q16 -28 21 -29L18 -27Q14 -26 10 -28Q7 -30 0 -28Z','#fff8b177')
  end()
}
