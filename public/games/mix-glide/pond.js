'use strict'
// The pond has three depths. The koi swim beneath the ripples, the pads
// drift with the current and the brambles pass just below the dragonfly.
const ponds = [
  ['#013942','#006565','#229995','#023852','#7eb444','#2c8e47','#14533c','#f8ff7e'],
  ['#0a363a','#145854','#4aa89a','#084a5b','#a6c84a','#629940','#216349','#fff994'],
  ['#0d2848','#145878','#199cac','#0d4254','#88c63b','#3b9954','#11625b','#e6ff91']
]
function lilyPad(r, tone) {
  const hue = ponds[recipe.theme]
  const rim = tone ? '#aece51' : '#62b557'
  path('M3 -1 L42 8 C40 31 20 44 -4 43 C-32 42 -48 21 -44 -5 C-42 -35 -15 -49 14 -41 Q36 -36 43 -13 Z', '#1e5541','#153f37',2.2)
  path('M-1 -3 L42 4 C40 29 19 40 -2 39 C-31 38 -47 20 -44 -8 C-40 -37 -13 -53 17 -43 Q37 -35 43 -16 Z',
    radial(-27,-32,75,tone?hue[7]:hue[4],tone?hue[4]:hue[5],tone?hue[5]:hue[6]),rim,1.25)
  for (let i=0;i<15;i++) {
    const a=.27+i*.382, dx=cos(a),dy=sin(a), len=36+r()*5
    const ex=dx*len, ey=dy*len-3
    line([-2,-3,dx*22,dy*19-3,ex,ey],'#18583a72',1)
    line([-2,-4,dx*22,dy*19-4,ex,ey-1],'#dcff8b64',.8)
    for(let j=0;j<2;j++) {
      const n = 16+j*9
      line([n*dx,n*dy-3,(n+6)*dx-dy*5,(n+6)*dy-3+dx*5],'#c5f99051',.7)
    }
  }
  dot(-2,-3,4,'#416d35')
  dot(-3,-5,2.4,'#d1e657')
  path('M-44 -6 Q-39 -49 0 -46 Q16 -47 26 -38',null,'#e4f478a8',2.4)
  for (let i=0;i<6;i++) {
    const a=r()*4+.9, d=9+r()*22, x=d*cos(a), y=d*sin(a)-2,s=.8+r()*2.8
    dot(x+1,y+1,s,'#17543977')
    dot(x,y,s,'#d2ffca7a','#eefead99',.45)
    dot(x-.3*s,y-.33*s,s*.37,'#faffd7')
  }
}
function lotus(pale = false) {
  const tones=[
    [['#ff7988','#f55183','#a12767'],['#fff7ef','#ffb5bf','#ee4d87'],['#fffdf6','#ffe4cd','#ff7f86']],
    [['#ffac38','#f9862f','#b33728'],['#fffca0','#ffe23f','#ff734e'],['#fffce4','#fff3a6','#f89c27']],
    [['#cb89ff','#a569eb','#422f91'],['#ebdfff','#d4a4ff','#9959ea'],['#fff8ff','#fce0fa','#ed8aef']]
  ][recipe.landmark]
  for (let k=0;k<3;k++){
    const count = [12,10,9][k]
    const s = [1,.79,.53][k]
    for(let i=0;i<count;i++){
      at(0,0,i/count*TAU+.45*k,s,s*(1+.05*sin(i*6)))
      const petal=tones[k]
      path('M0 1 Q-15 -11 -3 -29 L0 -35 L3 -29 Q14 -12 0 1 Z',vert(-35,0,...(pale?['#fff8e4','#ffe4e1','#f691ba']:petal)),k===0?'#58315b':tones[1][1],.8)
      path('M-1 -4 Q-6 -14 0 -32 Q-1 -17 1 -5', '#fffefa62')
      line([0,-4,1,-15],'#eb6d7880',.9)
      end()
    }
  }
  dot(0,0,9,'#f98321')
  for(let j=0;j<13;j++) dot(cos(j*.483)*8,sin(j*.483)*8,1.7,'#ffcb34','#ffd575',.7)
  dot(0,0,5,'#ffeb75')
  for(let j=0;j<5;j++) dot(3*cos(j*1.26),3*sin(j*1.26),.75,'#f89123')
}
function poolBackdrop() {
  const r = random(recipe.seed ^ 0x5566ac43), c = ponds[recipe.theme]
  rect(0,0,W,H,vert(0,H,c[0],c[1],c[2],c[1],c[3]))
  glow(306,H*.27,263,'#72eabd64')
  glow(45,H*.73,195,'#18d0d485')
  for(let j=0;j<12;j++){
    const x = r()*W, w = r()*85
    poly([x,0,x+w,0,x+w-300,H,x-300,H],vert(0,H,'#cefff819','#d9ffe810','#d1fff500'))
  }
  // Refracted lattices on the sandy bed.
  for(let j=0;j<2;j++){
    const layers=[]
    for(let y=-1;y<H/53+2;y++) {
      const row=[]
      for(let x=-2;x<9;x++) row.push([x*61+r()*47+23*j, y*53+r()*42])
      layers.push(row)
    }
    for(let y=1;y<layers.length;y++) {
      for(let x=1;x<layers[y].length;x++) {
        const a=layers[y][x], b=layers[y-1][x], d=layers[y][x-1]
        g.beginPath()
        g.moveTo(b[0],b[1])
        g.bezierCurveTo(lerp(b[0],a[0],.68),b[1]+26,a[0]+5,a[1]-5,a[0],a[1])
        g.quadraticCurveTo(d[0]+38,d[1]-5,d[0],d[1])
        ink(null,j?'#9df2d309':'#acefd516',r()*3.6+.5)
        if(r()<.38) glow(a[0],a[1],18,'#dfffea19')
      }
    }
  }
  for(let i=0;i<37;i++){
    const x=i%2?r()*60:W-r()*60,y=r()*H
    at(x,y,r()*2.1-.97,.65+.6*r())
    for(let j=0;j<9;j++){
      const a=j*14
      for(let side of [-1,1]) {
        at(2*sin(j),-a,0,side*(1-j*.058),1)
        path('M0 0 C10 0 25 -8 29 -24 Q8 -25 0 0','#003f4851')
        end()
      }
    }
    end()
  }
  for(let i=0;i<410;i++){
    const x=r()*W,y=r()*H,sz=.4+r()*2
    dot(x,y,sz,choose(r,['#b4fff222','#dbffcb2a','#094d5429']))
  }
  vignette('#001b2adc')
  drawGrain(.47)
}

function koiBody() {
  // Brush fins, patterned scales and a high red crown.
  for (let s of [-1,1]) {
    at(0,0,0,s,1)
    path('M10 -25 C17 -22 42 -22 33 3 Q27 12 9 -6 Z', '#d7eee1c2','#608a87',.8)
    for(let j=0;j<4;j++) line([13,-20+j*2,34-j*2,-9+j*5],'#7ca59f',1)
    path('M9 13 C20 15 27 31 14 34 L5 23 Z','#f5eee0ac')
    path('M11 -48 Q18 -43 18 -38',null,'#d9efd2',1.2)
    end()
  }
  const dark=recipe.landmark===1
  const skin=dark?['#092433','#294047','#274c52']:['#b3cfc8','#fff4d7','#e1e4d2']
  path('M0 -54 C18 -54 24 -22 17 5 Q6 30 4 57 L-4 57 Q-6 30 -17 5 C-24 -22 -18 -54 0 -54 Z',linear(-19,0,19,0,...skin),'#346e71',1.3)
  path('M-14 -38 Q-10 -55 5 -50 Q15 -45 14 -33 C7 -39 4 -23 -4 -30 L-10 -29 Z',dark?'#ffd566':'#fa5425')
  path('M-17 -28 C-5 -30 -6 -11 7 -12 Q15 -17 19 -9 L15 8 C5 11 5 23 -8 16 L-16 5 Q-20 -13 -17 -28',dark?'#f7a637':'#f45a29')
  path('M-10 25 C-2 19 4 30 9 22 L6 39 L-5 43 Z',dark?'#ffdc84':'#e65125')
  path('M-15 -14 Q-8 -20 -4 -9 L-7 -5 L-12 -3 Z M8 2 Q6 1 3 10 L9 12 L12 5 Z M-6 29 L-1 32 L-5 37 Z','#39434a')
  for(let j=0;j<7;j++){
    const w=13-j
    g.beginPath()
    g.moveTo(-w,-15+j*6)
    g.quadraticCurveTo(0,-9+j*6,w,-15+j*6)
    ink(null,'#fff5d16c',.7)
  }
  path('M-1 -22 C-6 -7 -3 13 1 33 Q5 4 0 -22','#fff5d6aa')
  for (let s of [-1,1]) {
    dot(s*13,-39,2.6,'#243432','#fff3be',.7)
    dot(s*13-.5,-40,.8,'#fffce8')
  }
}
function swimmingKoi(x,y,a,s) {
  at(x,y,a,s)
  const wiggle = sin(time*3.6+a)
  at(0,49,wiggle*.59)
  path('M-5 -3 C-4 16 -19 20 -21 44 Q-7 42 0 29 Q8 40 20 44 C20 27 5 15 5 -3','#dee6d9da')
  for(let side of [-1,1]){
    line([side*2,6,side*15,35],'#c0dbcd',1.4)
    line([side*2,10,side*8,31],'#b8bcb8',1.4)
  }
  end()
  stamp(atlas.fish,86,126,0,0)
  end()
}
function damselflyWing(hind) {
  // Golden leading edge and a network of iridescent cells.
  const outline = 'M0 0 C16 -8 53 -29 66 -22 Q75 -19 67 -9 C54 6 23 8 0 0 Z'
  path(outline,linear(6,0,64,-15,'#d8ffd7ee','#f9fff0dc','#80edffda','#55bddacb','#d7ffedec'),'#102f46',2.5)
  path('M5 0 C20 -9 47 -14 64 -20 C50 -7 26 -1 5 0','#fffdef85')
  path('M2 0 C28 -6 49 -23 66 -22',null,hind?'#c4ed83':'#ffd273',1.7)
  path('M0 0 C24 -3 46 -11 68 -19 M4 0 C27 2 49 -3 67 -11 M23 4 Q38 -1 45 -19 M6 -2 Q18 -2 24 -11 M10 2 Q25 -5 29 -13 M29 4 Q34 -1 36 -6 M43 2 Q52 -5 54 -22 M53 -1 Q62 -7 62 -21 M13 -5 L18 3 M24 -10 L28 4 M36 -16 L41 2 M48 -19 L54 -3 M60 -21 L65 -9',
    null,'#0c5476b5',.78)
  path('M51 -20 Q61 -24 66 -22 L62 -18 L52 -16 Z',hind?'#f08035':'#1567a4','#17405b',.9)
  path('M5 -1 Q28 -7 34 -16',null,'#fff9ce',1)
  path('M2 0 L16 -1 L20 4 L10 2 Z','#e0a536')
}
function damselflyBody() {
  for(let s of [-1,1]) {
    at(0,0,0,s,1)
    line([4,-8,13,-18,14,-25],'#143241',2.2)
    line([4,-4,17,3,17,10],'#102f38',2.2)
    line([5,2,13,14,10,22],'#0d3339',2.2)
    end()
  }
  path('M-6 3 L-4 46 Q0 56 4 46 L6 3 Z','#062638','#08283f',2)
  for(let j=0;j<7;j++){
    const w = 5.4-.31*j
    box(-w,j*6.2+6,w*2,6.2,2,linear(-w,0,w,0,'#146b7e','#5ffcf4','#1390bb','#0a477a'),'#072842',1)
    rect(-w+.5,j*6.2+6,w*2-1,1.25,'#ffcd4c')
  }
  path('M-3 46 L0 54 L3 46 Z','#ffce53','#092636',1)
  ellipse(0,-3,10,16,linear(-10,0,9,0,'#164978','#3cf6d3','#16b6b2','#096b91','#123257'),'#11263b',2.5)
  path('M-8 -7 L0 -1 L8 -7 M-7 0 L0 5 L7 0',null,'#efb950',2)
  ellipse(0,-18,15,10,'#162b43','#0c243e',2)
  for(let s of [-1,1]){
    at(0,0,0,s,1)
    line([4,-21,5,-29,11,-34],'#17233b',1.5)
    dot(11,-34,1.8,'#ffc052','#34304d',.9)
    ellipse(9,-21,9,10,radial(6,-25,13,'#fffe7f','#92de22','#2e9d38','#15384d'),'#0b243c',1.8)
    ellipse(10,-23,6,6.5,'#092838')
    dot(8,-26,2.25,'#fffbe1')
    dot(13,-22,1,'#a2f7fa')
    end()
  }
  poly([-5,-18,0,-25,5,-18,0,-13], '#ffd36b','#362e3e',1)
  star(0,-19,3.5,'#fffde6')
}
function damselfly(x,y,a,s,phase,tuck=0) {
  at(x,y,a,s)
  const beat = .155*sin(time*23+phase)
  for(let side of [-1,1]){
    // Both pairs hinge at the thorax. Pull them back for a narrow squeeze.
    at(side*5,-6,0,side*(1-tuck*.35),1)
    at(0,3,.58-beat+.47*tuck,.89,1.12)
    stamp(atlas.hind,80,42,35,-8)
    end()
    at(0,-2,-.18+beat+.41*tuck)
    stamp(atlas.fore,80,42,35,-8)
    end()
    end()
  }
  stamp(atlas.body,52,98,0,8)
  const shine=mod(time*.62,1)
  if(shine<.39){
    const k=shine/.39
    star(10+55*k,-9-k*23,4*sin(PI*k),'#fff6b5')
    star(-11-55*k,-9-k*23,4*sin(PI*k),'#fff6b5')
  }
  end()
}
function hatchling(x,y,a,s,phase) {
  at(x,y,a,s)
  for(let sign of [-1,1]){
    at(0,0,0,sign,1)
    const beat = sin(time*19+phase)*.24
    ellipse(12,-4,11,4.7,'#eaffea','#084e66',1.6,-.4+beat)
    ellipse(9,5,8,3.6,'#86efea','#084e66',1.3,.41-beat)
    end()
  }
  ellipse(0,6,4.4,9.7,'#1fbbc4','#143249',1.75)
  line([-3,8,3,8],'#ffe85d',2)
  ellipse(0,-3,9.2,8.6,'#64f8eb','#0b2843',1.75)
  for(let side of [-1,1]){
    ellipse(4*side,-4,3.25,4.5,'#112742')
    dot(4*side-1,-6,1.3,'#fff')
  }
  path('M-1.4 0 Q0 2 1.4 0',null,'#09333a',1)
  end()
}
function bubbleBaby(x,y,i) {
  glow(x,y,46,'#ffec3cbb')
  dot(x,y,21.7,'#682c39','#ffefa1',2)
  dot(x,y,19,radial(x-10,y-12,35,'#fffee2','#fff173','#fc8911','#e75118'))
  hatchling(x,y+.5,sin(time*3+i)*.15,.8,i)
  at(x,y)
  path('M-15 -10 Q-10 -19 1 -17',null,'#ffffed',2.3)
  path('M10 14 Q15 10 16 6',null,'#fffdbe',1.4)
  end()
  star(x+16,y-14,5+2*sin(time*5+i),'#fffad4')
}
function nectar(x,y,s) {
  at(x,y,0,s)
  glow(0,0,34,'#ffe363bb')
  path('M0 -20 C-4 -12 -14 -3 -14 4 A14 14 0 1 0 14 4 C14 -4 4 -12 0 -20',vert(-20,16,'#fff688','#ffcb18','#ff7c16'),'#753039',2.4)
  path('M-9 8 Q-14 0 0 -16',null,'#fffeaf',1.9)
  ellipse(-4,0,3.7,6.1,'#fffedb',null,0,.52)
  path('M0 13 Q7 12 9 7',null,'#ffcb29',2)
  end()
}

function buildPond() {
  bg = bake(W,H,poolBackdrop)
  const r = random(recipe.seed ^ 0x9c73b271)
  atlas = {
    fish:bake(86,126,()=>{g.translate(43,63);koiBody()},1.8),
    pad:[0,1,2,3].map(i=>bake(98,98,()=>{g.translate(49,49);lilyPad(r,i%2===0)},2)),
    lotus:[false,true].map(p=>bake(78,78,()=>{g.translate(39,39);lotus(p)},2.2)),
    fore:bake(80,42,()=>{g.translate(5,29);damselflyWing(false)},2.5),
    hind:bake(80,42,()=>{g.translate(5,29);damselflyWing(true)},2.5),
    body:bake(52,98,()=>{g.translate(26,41);damselflyBody()},2.5),
    pads:[], specks:[], petals:[]
  }
  for (let side=0;side<2;side++) {
    for (let j=0;j<8;j++) {
      const x=5+r()*31, y=(j+.3+r()*.56)/8
      atlas.pads.push({x:side?W-x:x,y, a:r()*TAU, s:.85+r()*.66, flower: j%3===side || j===2, type:floor(r()*4), inner:r()>.35})
    }
  }
  for(let i=0;i<42;i++) atlas.specks.push({x:r()*W,y:r(),d:.2+r()*1.7,s:r()*6})
  for(let i=0;i<13;i++) atlas.petals.push({x:r()*W,y:r(),d:r()*5,s:r()*.7+.3})
}
function ripples(x,y,a) {
  for (let j=0;j<3;j++) {
    const t = mod(time*.41+a+.24*j,1)
    fade(.5*(1-t))
    ellipse(x,y,5+36*t,3+23*t,null,'#c4ffe8',1.6-t)
    end()
  }
}
function reeds(x,y,scale) {
  at(x,y,0,scale,abs(scale))
  for(let i=0;i<8;i++){
    const a=-.08+i*.14+.07*sin(time*.97+i*.74)
    at(3*i,7*i,a,1,.56+.3*cos(i))
    path('M0 0 Q-13 -119 13 -207 Q2 -115 9 0 Z',vert(-198,0,'#e5d04c','#548837','#1c572e'),'#18472e',1.4)
    path('M4 0 Q-2 -105 12 -194',null,'#cfed7866',1)
    end()
  }
  end()
}
function cattails(x,y,s){
  at(x,y,0,s,abs(s))
  for(let i=0;i<4;i++){
    at(i*4,10,sin(i*67+time*.81)*.11+i*.095,.71+.24*cos(i*4))
    line([0,0,5,-173],'#364330',3.9)
    line([0,0,5,-145],'#bbbc48',1.6)
    box(-3,-154,14,45,7,linear(-3,0,11,0,'#6e3627','#c8742b','#8a3322'),'#513029',1.45)
    line([0,-147,0,-131],'#ffb66a',1.65)
    end()
  }
  end()
}
function minnow(x,y,a,phase){
  at(x,y,a)
  at(0,8,.52*sin(phase+time*7))
  path('M0 -2 L-6 9 L0 7 L6 9 Z','#ffc077')
  end()
  path('M0 -12 C8 -10 6 4 0 9 C-6 4 -8 -10 0 -12',linear(-6,0,6,0,'#ff9961','#ffc257','#de5b39'))
  path('M-4 -5 Q0 -3 4 -5',null,'#ffeabb',1.5)
  dot(-3,-8,1,'#202437')
  dot(3,-8,1,'#202437')
  end()
}
function pondWater(distance) {
  g.drawImage(bg,0,0,W,H)
  fade(.75)
  const t = time*.29
  swimmingKoi(107+47*sin(t),mod(H*.37-time*19+distance*.17+110,H+220)-110,-.48*cos(t),.92)
  if(recipe.landmark!==2){
    swimmingKoi(265+44*cos(t+.56),mod(H*.67+time*14+distance*.21+110,H+220)-110,PI+.73*sin(t+.52),1.04)
    swimmingKoi(220+19*sin(t),mod(H*.75+time*14+distance*.21+110,H+220)-110,PI+.3*sin(t),.5)
  }else{
    for(let i=0;i<9;i++){
      const dx=39*sin(i*38)+51*cos(t+i*.23)
      const y=mod(H*.48+i*31+distance*.22+time*22,H+60)-30
      minnow(231+dx,y,PI+.63*sin(t+i*.23),i)
    }
  }
  end()
  for (const p of atlas.specks) {
    const x=p.x+4*sin(time*.56+p.s),y=mod(p.y*H+distance*.26,H)
    if(p.d>1.6) star(x,y,p.d*(2+sin(time*2+p.s)),'#f0ffc7ab')
    else dot(x,y,p.d,'#ccffdb87')
  }
  ripples(130,H*.46,0)
  ripples(265,H*.8,.45)
  ripples(236,H*.176,.66)
  for (const p of atlas.pads) {
    const x=p.x+4*sin(time*.41+p.a),y=mod(p.y*(H+170)+distance*.45,H+170)-85
    const a=p.a+sin(time*.73+p.a)*.062
    if(p.inner) {
      const ax=x+(x>mid?-1:1)*45
      ellipse(ax+5,y+45,29,27,'#032c3984')
      stamp(atlas.pad[(p.type+1)%4],98,98,ax,y+38,a+2,.63)
    }
    ellipse(x+7,y+12,47*p.s,43*p.s,'#0324318a')
    stamp(atlas.pad[p.type],98,98,x,y,a,p.s)
    if (p.flower) {
      const ax = x+(x>mid?-1:1)*17
      ellipse(ax+4,y+3,29*p.s,27*p.s,'#3723436f')
      stamp(atlas.lotus[p.type===1?1:0],78,78,ax,y-3,a,.76*p.s)
    }
  }
  for (const p of atlas.petals) {
    const x=p.x+sin(time+p.d)*11,y=mod(p.y*H+distance*.61+time*11,H)
    at(x,y,p.d+time*.43,p.s)
    path('M0 0 Q-8 -7 -2 -12 L0 -10 L2 -12 Q8 -6 0 0','#ffb2bc')
    end()
  }
  reeds(0,H+9,.93)
  reeds(W,H+31,-1.07)
  if(recipe.landmark===1){
    cattails(6,H+10,1.04)
    cattails(W+4,H,-.81)
  }
}
function thornBranch(x, y, length, sign, bend) {
  if(length<10) return
  const n = max(1,round(length/27))
  at(x,y,0,sign,1)
  const vine = []
  for(let j=0;j<=n*3;j++){
    const t=j/(n*3)
    vine.push(length*t,sin(t*PI)*bend+sin(t*TAU*1.13)*2)
  }
  at(4,7)
  line(vine,'#08223f8a',16)
  end()
  for(let j=0;j<n;j++){
    const t=(j+.56)/n
    const posx=t*length, posy=sin(t*PI)*bend+sin(t*TAU*1.13)*2
    for(let side of [-1,1]) {
      at(posx,posy,.21*side,1,side)
      path('M-10 4 Q-5 13 7 23 Q4 12 11 3 Z',vert(4,23,'#9d2454','#ff4a4d','#ffdb79'),'#441031',2.2)
      line([0,12,5,20],'#ffe09e',1.4)
      end()
    }
  }
  line(vine,'#441031',16)
  line(vine,'#962158',12.2)
  at(0,-3)
  line(vine,'#f94269',4.4)
  end()
  for(let j=0;j<n;j++) {
    const t=j/n
    at(length*t,sin(t*PI)*bend+sin(t*TAU*1.13)*2,-.22,1)
    line([0,-6,3,6],'#48113f',3)
    line([2,-5,4,2],'#ff7490',1.5)
    end()
  }
  for(let pos of [3,length-3]){
    dot(pos,0,10,'#ca1f4b','#451030',2)
    dot(pos,0,6,'#ff5551')
    dot(pos-3,-3,3,'#fff3c3')
  }
  end()
}
function brambles(x,y,row) {
  const left = x-row.width/2, right=x+row.width/2
  const fork=row.fork
  if (fork && fork<x) {
    thornBranch(-10,y,fork-40,1,row.bend*7)
    thornBranch(fork+50,y,left-fork-50,1,row.bend*7)
  } else thornBranch(-10,y,left+10,1,row.bend*11)
  if(fork && fork>x){
    thornBranch(W+10,y,W-fork-40,-1,row.bend*7)
    thornBranch(fork-50,y,fork-50-right,-1,row.bend*7)
  } else thornBranch(W+10,y,W+10-right,-1,row.bend*11)
}
