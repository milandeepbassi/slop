'use strict'

const islandColors=[
  {water:['#89eddf','#16b8c4','#097bb3','#085298'],sky:['#66d4fd','#ffedba'],grass:['#dbef73','#a3d64b','#6ab849','#48954a'],leaf:['#fcd35a','#f78830','#cc4132','#863a3d']},
  {water:['#d3fcf6','#55d2de','#299dce','#3156a0'],sky:['#7dc9ff','#ffe7f0'],grass:['#f6ffec','#bef0c6','#6bd4b9','#318da7'],leaf:['#e7fff6','#65d1bf','#219495','#235174']},
  {water:['#fccfc5','#6bd4de','#3a93ce','#3952a8'],sky:['#ffc0d3','#ffe6bc'],grass:['#e5ee8c','#a5db68','#78bd6a','#549e63'],leaf:['#ffd1d9','#ff83a2','#d14276','#903758']},
  {water:['#95f2d2','#32d3c1','#139bb5','#11639d'],sky:['#55cbef','#fff3c1'],grass:['#c1eb6e','#7acf51','#44b368','#278969'],leaf:['#a5ec63','#49c766','#219050','#185f51']}
]
const houseNames=['mill','keep','grove','inn']
const seaInk='#24334d',wood='#6c3934'
function islandCloud(x,y,s,fill) {
  push(x,y,s)
  curve('M-72 1Q-70-10-54-10Q-51-22-31-18Q-13-49 16-23Q29-29 38-14Q54-18 59-6Q73-8 82 1Z',fill)
  pop()
}
function ship(x,y,s,t,dir) {
  push(x,y,s*dir,s,sin(t*1.9)*.045)
  for(let i=0;i<3;i++){
    const x1=-37-i*17+sin(t*3+i)*4
    line([x1,11+i*4,x1+30,10+i*4],'#b8f5e194',2)
  }
  oval(0,14,52,7,'#edffe9a3')
  oval(1,14,42,5,'#326fa0b3')
  curve('M-41-8L-21-5L-20 1L30-1L43-8Q37 6 21 13L-25 13Z',vert(-8,13,'#faad48','#a34a31','#623441'),seaInk,3)
  curve('M-34-2Q0 7 36-1',null,'#ffc863',2.4)
  for(let i=0;i<6;i++)dot(-20+i*8,7,2,'#2a2c43')
  line([-2,-70,-2,0],seaInk,3.5)
  line([-2,-68,-2,-3],'#e5a55e',1.4)
  line([-34,-7,-3,-58,38,-4],'#834235',1.2)
  curve('M-5-58Q-24-44-42-22Q-28-29-5-13Q-19-39-5-58Z','#fff3cd',seaInk,1.6)
  curve('M1-60Q32-38 32-10Q17-16-1-8Q12-39 1-60Z',vert(-57,-6,'#fffdda','#ffe9b6','#e7a365'),seaInk,2)
  curve('M10-47Q26-27 24-17L19-17Q21-32 10-47Z','#fb6247')
  curve('M-8-42Q-19-29-16-20L-23-22Z','#df4b3b')
  push(-3,-69,1,.87+sin(t*4)*.12)
  curve('M0 0Q-13-5-24 1L-15 4L-24 11L0 9Z','#ff5946',seaInk,1.5)
  pop()
  for(let i=0;i<3;i++)oval(-20+i*21,14+sin(t*2+i),8,1.3,'#f8fff1')
  pop()
}
function lighthouse(x,y,s) {
  push(x,y,s)
  oval(0,4,55,6,'#e1ffe4')
  oval(3,6,43,3,'#2686a8')
  poly([-44,0,-35,-7,-23,-10,-15,-15,19,-11,36,-8,42,1],vert(-15,1,'#769879','#4d6977'),seaInk,1.5)
  poly([-44,0,-26,-6,-36,-1,-25,0,-10,-10,-13,0],'#aab98c')
  oval(5,-12,23,5,'#7bc74d','#4b8357',1.4)
  poly([-11,-11,-6,-52,6,-52,11,-11],'#fff8db',seaInk,2)
  poly([-7,-43,7,-43,8,-34,-8,-34],'#f4593c')
  poly([-9,-26,9,-26,10,-17,-10,-17],'#f4593c')
  box(-6,-62,12,11,2,'#ffdf52',seaInk,1.8)
  line([-10,-51,10,-51],seaInk,3)
  poly([-9,-62,0,-70,9,-62],'#fd5c40',seaInk,2)
  line([0,-72,0,-80],seaInk,1.4)
  poly([0,-79,11,-76,0,-73],'#f87746',wood,1)
  box(-1,-30,4,5,2,seaInk)
  glow(0,-56,14,'#fff395b3','#ffce4800')
  for(const dx of [20,27]) {
    poly([dx-6,-12,dx,-26+dx*.23,dx+6,-12],'#3da46b','#2d6253',1.2)
  }
  pop()
}
function sea(w,board) {
  const p=islandColors[w.theme],rand=rng(w.seed^8745),horizon=board.horizon
  rect(0,0,W,horizon+1,vert(0,horizon,...p.sky))
  glow(280,57,126,'#fffabc','#fff4bf00')
  dot(280,57,34,'#fff8d0')
  for(let i=0;i<7;i++)islandCloud(rand()*W,horizon*.25+rand()*horizon*.73,.46+.51*rand(),'#fffde1cf')
  for(let i=0;i<18;i++) {
    const x=rand()*W,dy=8+rand()*26
    poly([x-54,horizon,x-19,horizon-dy*.52,x-6,horizon-dy*.48,x+5,horizon-dy,x+22,horizon-dy*.7,x+45,horizon],
      i<10?'#86c6cb':'#62b5bd')
  }
  rect(0,horizon,W,H-horizon,vert(horizon,H,...p.water))
  rect(0,horizon,W,1.7,'#f4ffe2')
  for(let i=0;i<440;i++) {
    const x=rand()*W, y=horizon+rand()*(H-horizon), r=(y-horizon)/(H-horizon), a=rand()
    const length=2+rand()*24*(1+r)
    box(x-length*.5,y,length,.65+rand()*2.5*(.5+r),2,a<.58?'#d3fff529':'#04639e26')
    if(rand()<.18)oval(x+6,y+5,length*.34,.9,'#ffffff4a')
  }
  // Distant trading ports and their reflections.
  for(let i=0;i<4;i++) {
    const x=[-2,69,290,393][i], y=horizon+6+rand()*23
    push(x,y,.35+.52*rand())
    oval(0,0,60,6,'#fffce7')
    poly([-61,0,-44,-11,-31,-11,-12,-25,12,-16,29,-17,55,-6,65,0],'#679399')
    oval(-4,-15,35,7,'#97cb88')
    for(let j=0;j<5;j++){
      const hx=rand()*43-25,hy=-18-rand()*17
      rect(hx,hy,9,-hy-13,'#ffe2b5')
      poly([hx-3,hy,hx+5,hy-10,hx+12,hy],'#d96b56')
    }
    for(let j=0;j<8;j++)oval(rand()*80-40,j*4,3+rand()*12,1.6,'#2d9dac44')
    pop()
  }
  const lightScale=clamp((board.y-board.scale*155-horizon)/116,0,.93)
  if(lightScale>.4)lighthouse(52,horizon+lightScale*95,lightScale)
  for(let i=0;i<27;i++) {
    const x=rand()*W, y=H-110+rand()*149
    push(x,y,.56+rand()*.72)
    curve('M-37 2L-18 1Q-10-12 3-2Q18-7 26 1L44 2Z','#a5ffe93d')
    curve('M-27 3Q-14 8 9 4Q22 0 28 3',null,'#91ecfe48',1.2)
    pop()
  }
  rect(0,H-112,W,112,vert(H-112,H,'#101a4500','#181d4fc0'))
}
function seaMotion(w,b) {
  const rand=rng(w.seed^296)
  for(let i=0;i<65;i++) {
    const x=rand()*W, y=lerp(b.horizon,H,rand())
    const a=sin(time*2+3*i)
    if(a<.05)continue
    c.globalAlpha=a*.8
    if(i%5)oval(x+sin(i+time)*4,y,5*a,.8,'#e5fff8')
    else shine(x,y,5*a)
  }
  c.globalAlpha=1
  for(let i=0;i<5;i++) {
    const x=((time*12+31*i+146)%450)-27,y=29+sin(i*.9+time*.7)*13
    const height=4+sin(time*5+i)*4
    line([x-7,y-height,x,y,x+7,y-height],'#377d92',1.8)
  }
  const upper=clamp((b.y-b.scale*156-b.horizon)/102,0,.87)
  if(upper>.36)ship(311+sin(time*.22)*18,b.horizon+upper*80+sin(time*2.1)*2,upper,time,-1)
  const lower=clamp((b.top-12-b.y-b.scale*168)/90,0,.83)
  if(lower>.36)ship(55+sin(time*.26)*13,b.top-14+sin(time*1.8)*2,lower,time+1,1)
}

function hexCell(r,dy=0) {
  const b=r*.54
  return [0,dy-2*b,r,dy-b,r,dy+b,0,dy+2*b,-r,dy+b,-r,dy-b]
}
function crag(rand) {
  // Low tide exposes alternating bands of slate and sandstone.
  const d=13+rand()*10
  poly(hexCell(32,d+5),'#f3d090','#ffe7aa',2)
  poly([-32,0,32,0,32,d+15,7,d+29,-1,d+34,-32,d+17],
    horiz(-32,32,'#aa6438','#e29947','#9e523b','#693d41'),'#743b38',1.5)
  for(let i=0;i<11;i++) {
    const x=-31+i*5.75, y=32-abs(x)*.55
    poly([x,5,x+4,4,x+4,y+d-rand()*6,x,y+d],rand()>.5?'#723e4161':'#ffe0755e')
    if(rand()>.72)dot(x,y+d-4,1.1,'#976047')
  }
  poly(hexCell(32,8),'#775737','#805534',1.8)
  poly(hexCell(32,5),'#5c9e38','#52783a',1.3)
  for(let i=0;i<7;i++) {
    const x=rand()*49-26, y=34-abs(x)*.54+4
    oval(x,y,2,2+rand()*4,'#6a973b')
  }
}
function turf(w,i,rand) {
  const color=islandColors[w.theme].grass
  poly(hexCell(32.2),vert(-35,35,color[0],color[i%4===0?2:1],color[2]),color[3],1.35)
  line([-31,14,-31,-16,0,-33,31,-16],color[0],1.7)
  line([-31,17,0,33,31,17],color[3]+'8a',1.7)
  for(let j=0;j<8;j++) {
    const x=(rand()-.5)*50,y=(rand()-.5)*(52-.95*abs(x))
    oval(x,y,2+rand()*4,1+rand(),j%3?color[2]+'68':color[0]+'99')
    if(rand()<.4)line([x-3,y-3,x,y,x+1,y-3],color[3]+'9c',1.1)
  }
  for(const sign of [-1,1]) {
    const x=sign*(14+rand()*11),y=(rand()-.5)*24
    oval(x,y,4,1.4,color[3]+'80')
    for(let j=0;j<3;j++) {
      const h=3+rand()*4
      poly([x-1,y,x-7+6*j,y-h,x+2,y],j%2===0?color[3]:color[2])
    }
    if(i%3) {
      dot(x-3,y-4,1.8,i%4===1?'#fff8b4':'#fffade')
      dot(x+3,y-2,1.7,i%4===2?'#ff8673':'#ffcd40')
    }
  }
  if(w.theme===1) {
    curve('M-22-17Q-7-33 7-28L-1-23Q-20-10-22-17Z','#f7fff2be')
    oval(7,19,5,2,'#fafff0c2')
  }
}
function shoreline(w,b) {
  const rand=rng(w.seed^77)
  for(const [dy,r,col] of [[24,48,'#33bfa78d'],[22,42,'#ccffecb0'],[20,37,'#fff7d0d6']]) {
    for(const v of b.cells) {
      push(v.x,v.y,b.scale)
      poly(hexCell(r,dy),col)
      pop()
    }
  }
  for(const v of b.cells) {
    push(v.x,v.y,b.scale)
    crag(rand)
    pop()
  }
  b.cells.forEach((v,i)=>{
    push(v.x,v.y,b.scale)
    turf(w,i,rand)
    pop()
  })
}
function smallFlag(x,y,fill,t) {
  line([x,y+14,x,y-2],seaInk,1.8)
  push(x,y,1,.94+sin(t*3)*.16)
  curve('M0-1Q6-4 14 1L10 3L15 6Q5 4 0 7Z',fill,'#803836',1.1)
  dot(0,-1,1.7,'#ffdf73',seaInk,.8)
  pop()
}
function minidoor(x,y,w,h,fill) {
  box(x-w/2,y-h,w,h,[w*.5,w*.5,0,0],fill,seaInk,1.2)
}
function stoneTower(x,y,scale,spire) {
  push(x,y,scale)
  box(-9,-24,18,26,2,horiz(-8,9,'#fff0c0','#f9c88d','#bb8072'),seaInk,2)
  rect(4,-24,4,24,'#8f645b4d')
  for(let i=0;i<4;i++)rect(i%2?-7:3,-6-4*i,4,2,'#cb8c65')
  box(-11,-25,22,6,2,'#ffe2ae',seaInk,1.6)
  if(spire) {
    curve('M-13-24Q-5-32 0-47Q5-32 13-24Z',horiz(-11,11,'#238ac6','#3468b8','#253f89'),seaInk,2)
    line([-8,-26,-1,-41],'#72c5f7',1.8)
    dot(0,-46,2.8,gold,seaInk,1.1)
  } else {
    poly([-11,-24,-11,-31,-6,-31,-6,-27,-2,-27,-2,-31,2,-31,2,-27,6,-27,6,-31,11,-31,11,-24],
      '#ffe6b4',seaInk,1.8)
  }
  minidoor(0,-9,4.5,8,'#3e4974')
  line([-1,-15,-1,-11],'#ffbe45',1.4)
  pop()
}
function keepArt(t) {
  stoneTower(0,-16,.79,false)
  smallFlag(0,-52,'#ff5256',t)
  box(-20,-21,40,27,2,horiz(-18,16,'#fadb9e','#ffe5ac','#c48b6a'),seaInk,1.7)
  stoneTower(-18,1,.78,true)
  stoneTower(18,1,.78,true)
  poly([-13,-18,-13,-25,-8,-25,-8,-22,-3,-22,-3,-25,3,-25,3,-22,8,-22,8,-25,13,-25,13,-18],
    '#fff0c4',seaInk,1.7)
  box(-12,3,24,5,1,'#dc9c66',seaInk,1.5)
  minidoor(0,7,15,18,'#b85c3b')
  for(const x of [-3,0,3])line([x,-6,x,6],wood,1)
  line([-7,0,7,0],seaInk,1.5)
  gem(0,-17,4,'#fd666a','#c3314d')
  poly([-7,8,7,8,10,13,-9,13],'#ffdfa0',wood,1.2)
}
function millArt(t) {
  for(let i=0;i<5;i++){
    const y=1+i*3.3
    line([-24,y,21,y-5],wood,3.3)
    line([-24,y-1,21,y-6],'#ffc633',2.6)
    for(let j=0;j<7;j++)line([-20+j*6,y-2-j*.7,-16+j*6,y-5-j*.7],'#ffe161',1.5)
  }
  poly([-17,6,-10,-29,10,-29,17,6],horiz(-13,12,'#fff8c6','#ffdea7','#cd8261'),wood,2)
  poly([3,-28,10,-28,16,5,6,5],'#bd63473d')
  box(-16,-25,32,4,1,'#c1684a',wood,1.3)
  minidoor(1,7,9,13,'#9f4f34')
  dot(3,1,1.2,'#ffe784')
  poly([-16,-27,-11,-37,0,-44,11,-37,16,-27],vert(-44,-27,'#ff9351','#d53527'),wood,2)
  line([-11,-36,0,-43,5,-40],'#ffe29a',1.5)
  rect(-12,-4,4,2,'#cb8050')
  push(0,-27,1,1,t*.63-.72)
  for(let i=0;i<4;i++) {
    push(0,0,1,1,i*PI*.5)
    poly([-2,-7,-2,-27,6,-27,4,-8],'#fff4c7',wood,1.7)
    for(let j=0;j<3;j++)line([-1,-25+j*6,4,-25+j*6],'#dea762',1)
    line([-2,-27,-2,0],wood,2.5)
    pop()
  }
  dot(0,0,5.5,'#e7a83f',wood,2)
  dot(-1,-1,2,'#fff2af')
  pop()
}
function innArt(t) {
  for(let i=0;i<3;i++){
    const u=(t*.37+i*.33)%1
    c.globalAlpha=.65*(1-u)
    dot(11+7*u+sin(t*2+i)*2,-33-17*u,2.6+u*3,'#fff8e2')
  }
  c.globalAlpha=1
  box(7,-36,8,17,1,'#e59768',wood,1.6)
  box(6,-37,10,4,1,'#ffc395',wood,1.4)
  box(-19,-19,40,25,2,horiz(-17,18,'#ffde9a','#f7bb7d','#c2684d'),wood,2)
  poly([-25,-14,-18,-30,16,-30,26,-14],vert(-31,-14,'#ff9650','#e3402e'),wood,2)
  for(let i=0;i<3;i++)line([-19,-27+i*5,17+i*2,-27+i*5],'#b1322c',1)
  for(let i=0;i<3;i++)line([-15+i*9,-29,-13+i*10,-25],'#ffcb68',1.4)
  poly([-21,-13,-9,-32,4,-13,4,6,-21,6],'#ffe8aa',wood,2)
  line([-24,-11,-9,-34,7,-11],wood,6)
  line([-24,-12,-9,-35,7,-12],'#ff7542',3)
  minidoor(-9,6,9,15,'#984c35')
  dot(-7,0,1,'#ffdd6f')
  dot(-9,-19,4,seaInk,wood,1.2)
  dot(-10,-20,2.5,'#ffd650')
  box(9,-10,8,10,1,'#ffda53',wood,1.7)
  line([13,-9,13,-1],wood,1.4)
  line([10,-5,17,-5],wood,1.4)
  for(let i=0;i<6;i++)dot(8+i*3.5,6+sin(i)*1.6,3.1,'#699b31','#376830',1)
}
function tree(w,x,y,s,t) {
  const col=islandColors[w.theme].leaf
  push(x,y,s,s,sin(t*1.5+x)*.035)
  poly([-4,0,-1,-21,2,-21,4,0],'#af5b36',wood,1.6)
  if(w.theme===1 || w.theme===3) {
    for(let i=0;i<3;i++) {
      const b=i*9+7, r=15-i*2
      poly([-r,-b+2,0,-b-22,r,-b+2,3,-b-1,0,-b+4,-7,-b],col[2],col[3],1.8)
      poly([-r+2,-b,0,-b-20,2,-b-7,-6,-b-4,-5,-b-7],col[0])
      poly([0,-b-9,r-4,-b-2,4,-b-3,0,-b+2],col[1])
    }
  } else {
    curve('M-15-18Q-22-26-13-31Q-14-40-5-40Q4-48 11-37Q19-35 16-26Q22-18 13-13Q9-7 0-11Q-12-9-15-18Z',
      vert(-42,-11,col[0],col[1],col[2]),col[3],1.8)
    for(const [dx,dy,d] of [[-6,-33,6],[4,-35,5],[-11,-25,4],[5,-21,5],[13,-25,3]])dot(dx,dy,d,dy<-27?col[0]:col[1])
    for(const [dx,dy] of [[-7,-29],[6,-32],[2,-21],[12,-23]]) {
      dot(dx,dy,2.6,'#fffcaf')
      dot(dx+1.2,dy+1.2,2.2,'#e84639')
    }
  }
  pop()
}
function groveArt(w,t) {
  tree(w,-7,-9,1.04,t)
  tree(w,12,1,.91,t+.4)
  tree(w,-14,9,.71,t+1)
  for(let i=0;i<3;i++){
    const x=i*7+3
    line([x,4,x,14],wood,3)
    line([x-.5,3,x-.5,12],'#ffe19d',1.5)
  }
  line([0,8,19,8],wood,3.6)
  line([0,7,19,7],'#ffda90',1.9)
}
function building(w,type,x,y,s,t) {
  push(x,y,s)
  oval(2,4,29,9,'#28554246')
  if(type===0)millArt(t)
  else if(type===1)keepArt(t)
  else if(type===2)groveArt(w,t)
  else if(type===3)innArt(t)
  pop()
}
function villager(type,x,y,s,phase) {
  // Keep walkers on the path at the foot of an occupied tile. They never
  // cross a plot marker or a construction target.
  const t=time*.86+phase, stride=sin(t*8)*1.1
  const dx=16*sin(t),dy=16-abs(dx)*.22
  push(x+dx*s,y+dy*s,(cos(t)<0?-1:1)*s,s)
  oval(0,1,5,1.65,'#35573770')
  line([-1.3,-3,-1.4-stride,0],wood,1.6)
  line([1,-3,1+stride,0],wood,1.6)
  push(0,-abs(stride)*.55)
  poly([-3,-2,-2,-8,2,-8,3,-2],type===1?'#f34843':'#3a96d2',seaInk,1)
  dot(.4,-8,3.4,'#ffd79a',wood,.95)
  dot(2,-8,.67,seaInk)
  if(type===1) {
    box(-3.7,-13,7.5,5,[3,3,0,0],'#b7dbff',seaInk,1)
    line([-4,-9,4,-9],seaInk,1.1)
    oval(-2,-14,1.7,2.4,'#ff475c',wood,.7)
  } else {
    dot(0,-11,3.5,'#ffd451',wood,1)
    oval(0,-10,5.4,1.4,'#ffe06a',wood,.8)
  }
  pop()
  pop()
}
function islandLayout(w) {
  const top=foot-lerp(107,85,slim), horizon=head+63
  const span=top-horizon-12
  const scale=min(1.14,(W-rail*.68-18)/320,(span-8)/330)
  const x=(W-rail*.5)*.5, y=horizon+span*.53
  const cells=w.tiles.map(([q,r])=>({x:x+(q+r*.5)*64*scale,y:y+r*51.84*scale}))
  return {x,y,top,horizon,scale,cells}
}
function islandHud(w,b,moves,points) {
  const y=head+29
  banner(195,y,365,55,'#15365a','#ffda81')
  prize(52,y,18)
  label(points+' / '+w.goal,107,y-4,19,'#fffad9',heavy,82)
  box(69,y+11,77,5,3,'#051f40')
  if(points)box(69,y+11,max(4,77*min(1,points/w.goal)),5,3,'#ffce54')
  for(const x of [158,236])line([x,y-15,x,y+15],'#badad08c',1)
  label(w.turns-moves,197,y-7,20,cream,heavy)
  label('BUILDS',197,y+11,11.4,'#8eecdf',heavy,66)
  label('NEXT',261,y+1,12,'#ffde91',heavy,46)
  for(let j=1;j<=2;j++){
    const x=269+j*34
    const type=w.queue[moves+j]
    dot(x,y,15,'#497494','#0e2649',1.5)
    if(type!==undefined)building(w,type,x,y+10,.52,time)
    else line([x-4,y,x+4,y],'#76bcca',2)
  }
  const curr=w.queue[min(moves,w.turns-1)], target=w.likes[curr]
  const width=W-rail-25,h=foot-b.top,cx=12+width/2
  push(cx,b.top+h/2)
  const a=width/2, z=h/2
  box(-a,-z+4,width,h,16,'#3d3041',seaInk,3)
  box(-a,-z,width,h,16,vert(-z,z,'#2f6490','#123b63','#0d2b50'),seaInk,3)
  box(-a+4,-z+4,width-8,h-8,12,null,'#ffe19b',1.7)
  for(const s of [-1,1])for(const sign of [-1,1])dot(s*(a-14),sign*(z-13),2.6,'#ffe4a1',wood,.8)
  const medallion=-a+49
  dot(medallion,0,z*.73,'#134366','#002d4d',3)
  dot(medallion,0,z*.71,vert(-38,42,'#fffac8','#7adfe6','#3588c5'),gold,2.1)
  push(medallion,16,.72,.33)
  poly(hexCell(33),'#ffae51',wood,4)
  poly(hexCell(33,-7),'#aced73','#398f56',2)
  pop()
  building(w,curr,medallion,16,lerp(.93,.79,slim),time)
  const tx=-a+99
  label('Tap grass to build',tx,-z*.56,15,'#ffdc7d',sans,width-110,'left')
  const name=houseNames[curr]
  label(name[0].toUpperCase()+name.slice(1),tx,0,24,cream,titleFace,99,'left')
  label('+1',tx+118,0,19,'#fff4b9',heavy,36,'right')
  prize(tx+133,0,12)
  label('+'+w.bonus[curr]+' per adjacent '+houseNames[target],tx,z*.52,15,'#abffdf',sans,width-156,'left')
  glow(a-32,8,24,'#88d9d782','#88d9d700')
  building(w,target,a-32,25,.64,time)
  pop()
}
function makeIsland(w) {
  let board,water,land,score=0,moves=0,chosen=-1,popAge=1,jump=-1
  const state=w.tiles.map(t=>t[2])
  const adj=w.tiles.map(([q,r])=>w.tiles.map(([u,v],i)=>
    max(abs(u-q),abs(v-r),abs(u-q+v-r))===1?i:-1).filter(i=>i!==-1))
  let linked=[]
  function describeMove() {
    const t=w.queue[moves]
    say(score+' of '+w.goal+' stars. '+(w.turns-moves)+' builds. Place '+(t===3?'an ':'a ')+houseNames[t]+
      ' on grass. One star plus '+w.bonus[t]+' per adjacent '+houseNames[w.likes[t]]+
      '. Use left or right to pick a plot and Space to build.')
  }
  describeMove()
  function resize() {
    board=islandLayout(w)
    water=makeLayer(()=>sea(w,board))
    land=makeLayer(()=>shoreline(w,board))
  }
  function neighbors(i,t) {return adj[i].filter(j=>state[j]===w.likes[t])}
  function place(index) {
    if(index<0 || state[index]!==-1 || outcome)return
    begin()
    const t=w.queue[moves]
    linked=neighbors(index,t)
    const points=1+linked.length*w.bonus[t]
    score+=points
    state[index]=t
    moves++
    chosen=-1
    jump=index
    popAge=0
    const {x,y}=board.cells[index]
    toast(x,y-19,'+'+points,'#fff6a3',23)
    burst(x,y-7,linked.length?'#ffd644':'#e9ffc1',linked.length?16:8,72)
    for(const id of linked)burst(board.cells[id].x,board.cells[id].y-11,'#ffdb55',6,59)
    chirp(265+linked.length*70,linked.length?960:480,.24,.06,'triangle')
    if(moves===w.turns) {
      const win=score>=w.goal
      finish(win,win?'Island in bloom':'Out of plots',score+' of '+w.goal+' stars',score)
    } else describeMove()
  }
  function target(p) {
    if(!p)return -1
    return board.cells.findIndex(({x,y})=>{
      const dx=abs(x-p.x)/board.scale,dy=abs(y-p.y)/board.scale
      return dx<=32.1 && dy+.54*dx<=34.7
    })
  }
  function draw() {
    const {scale,cells}=board
    const t=w.queue[min(moves,w.turns-1)]
    layer(water)
    seaMotion(w,board)
    layer(land)
    const hii=chosen===-1?target(pressed||hover):chosen
    cells.forEach(({x,y},i)=>{
      const target=state[i]===w.likes[t]
      const empty=state[i]===-1
      push(x,y,scale)
      if(empty){
        const n=neighbors(i,t).length
        if(n || i===hii) {
          const blink=.5+.5*sin(time*3+i*.34)
          poly(hexCell(29),i===hii?'#fff6bf90':'#fff8a64a',i===hii?'#fffef5':'#fff39a',2+blink)
          if(i===hii) {
            label('+'+(1+n*w.bonus[t]),0,0,18,'#fff8bf',heavy,55,'center','#366441',3)
          } else {
            const count=min(n,4)
            for(let j=0;j<count;j++)prize((j-(count-1)*.5)*13,1+2*blink,count===1?10:8)
          }
        } else {
          c.globalAlpha=.64
          line([-5,0,5,0],'#fffad1',2.8)
          line([0,-5,0,5],'#fffad1',2.8)
          c.globalAlpha=1
        }
      } else if(target) {
        poly(hexCell(30),'#ffe53052','#ffdd55',2.7)
      }
      pop()
    })
    if(popAge<.45 && jump!==-1) {
      const from=cells[jump]
      for(const i of linked) {
        const to=cells[i]
        line([from.x,from.y,to.x,to.y],'#fff2a9',3)
        const f=ease(popAge/.45)
        shine(lerp(to.x,from.x,f),lerp(to.y,from.y,f),9)
      }
    }
    cells.forEach(({x,y},i)=>{
      if(state[i]===-1)return
      const bounce=i===jump?sin(min(1,popAge/.35)*PI):0
      building(w,state[i],x,y+5*scale-bounce*9,(.95+bounce*.11)*scale,time+i)
      if(state[i]===1 || (state[i]===0 && i%2===0))villager(state[i],x,y+3,scale*.88,i*5)
      if(state[i]===w.likes[t])shine(x-17*scale,y-22*scale,3.5+2*sin(time*3+i))
    })
    islandHud(w,board,moves,score)
  }
  function key(dir) {
    if(!dir) {
      const bonus=state.findIndex((v,i)=>v===-1 && neighbors(i,w.queue[moves]).length)
      place(chosen>=0?chosen:bonus>=0?bonus:state.indexOf(-1))
    } else {
      const start=chosen===-1?(dir>0?-1:0):chosen
      for(let i=1;i<=state.length;i++) {
        const at=(start+dir*i+state.length)%state.length
        if(state[at]===-1){chosen=at;break}
      }
    }
  }
  return {resize,draw,tick(dt){popAge+=dt},tap(p){place(target(p))},key}
}
