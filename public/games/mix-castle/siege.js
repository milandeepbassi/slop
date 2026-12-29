'use strict'

const dragons=[
  {sky:['#281747','#973567','#ff7456','#ffd073'],river:['#f66036','#ab2540','#421332'],ridge:'#65204b',haze:'#b74159',
    hide:['#ffb44d','#f65238','#b92041','#611d3f'],wing:'#ed633b',power:'#49f2fd',shine:'#dcffff',fire:'#fff07b'},
  {sky:['#0c1648','#385890','#54c1df','#ffdbad'],river:['#65d6eb','#3c6abb','#291743'],ridge:'#1c3169',haze:'#4876ab',
    hide:['#87f8ff','#2daccd','#3557ad','#25266b'],wing:'#2ec9d7',power:'#ffb433',shine:'#fffa97',fire:'#c4fff4'},
  {sky:['#271441','#75316f','#f96896','#ffe08c'],river:['#fc83c1','#a42b77','#291035'],ridge:'#522061',haze:'#a4448a',
    hide:['#f999ff','#bb46ca','#80299a','#401d63'],wing:'#dd4ca7',power:'#54ffcf',shine:'#f6ffcf',fire:'#ffc5e6'},
  {sky:['#142643','#155773','#5ec08e','#ffdf7c'],river:['#72d88f','#137774','#14214b'],ridge:'#1c3359',haze:'#427583',
    hide:['#c7ff73','#31c18c','#107c72','#224052'],wing:'#98d749',power:'#ff754b',shine:'#fff292',fire:'#f1ff7d'}
]
const abyss='#1c1334'

function siegeLayout() {
  const hud=head+31, base=foot-lerp(102,91,slim)
  const battleground=base-hud-35
  const start=hud+35+battleground*.4
  const end=base-lerp(48,39,slim)
  const ds=min(1.09,(start-hud-14)/185)
  const x=(W-rail*.83)*.5, gap=lerp(108,103,slim)
  return {hud,base,end,start,gap,x,ds,dragonX:190,dragonY:start-ds*68}
}
function pathX(b,lane,t) {
  return lerp(b.x+10+(lane-1)*b.gap*.82,b.x+(lane-1)*b.gap,t)
}
function pathPosition(b,lane,t) {
  return {x:pathX(b,lane,t),y:lerp(b.start,b.end,t)}
}
function skyline(w,b) {
  const p=dragons[w.theme],rand=rng(w.seed^555)
  const horizon=b.start+34*b.ds
  rect(0,0,W,H,vert(0,horizon,...p.sky))
  glow(227,horizon-104,197,'#fff3a4ba','#ffcb4300')
  dot(227,horizon-104,99,'#fff5bf99','#fff7c17c',2)
  for(let i=0;i<100;i++) {
    const x=rand()*W,y=rand()*(b.start-60)
    dot(x,y,.35+rand(),i%2?'#ffeaae8c':'#f9f7ffb9')
  }
  for(let i=0;i<15;i++){
    const x=rand()*W,y=rand()*horizon*.8,s=rand()*.8+.18
    push(x,y,s)
    curve('M-94 0Q-99-6-74-7Q-73-14-50-12Q-29-38 6-18Q33-25 36-9Q56-15 68-5Q94-8 111 0Z',
      i%2?'#ffeab556':'#351a534a')
    pop()
  }
  for(let k=0;k<2;k++)for(let i=0;i<25;i++) {
    const x=rand()*W, y=horizon+4-rand()*(k===0?142:80)
    poly([x-55,horizon+5,x-31,y+47,x-16,y+40,x,y,x+27,y+32,x+49,horizon+5],k===0?p.haze:p.ridge)
    poly([x-16,y+40,x,y,x+3,y+20,x-6,y+32,x-3,y+48],p.sky[2]+'8c')
  }
  rect(0,horizon-2,W,H-horizon+2,vert(horizon,H,...p.river))
  for(let i=0;i<220;i++) {
    const x=rand()*W, y=lerp(horizon,H,rand())
    oval(x,y,(4+rand()*26)*(y-horizon+151)/300,.6+rand()*1.3,i%2?'#ffe7a242':'#2f193c3d')
  }
  for(const side of [-1,1]){
    push(side===1?0:W,horizon,side,1)
    for(let i=0;i<4;i++){
      const x=i*21, h=30+rand()*60
      rect(x,-h,17,h+27,p.ridge)
      poly([x-3,-h,x+8,-h-38,x+19,-h],p.ridge)
      for(let j=0;j<3;j++)rect(x+5,-h+9+j*12,3,6,p.sky[3])
    }
    poly([-12,-28,46,-14,61,9,109,19,73,28,31,27,24,55,42,66,33,87,6,101,25,131,-14,142],abyss)
    for(let i=0;i<5;i++){
      const x=rand()*28-5,y=-12+i*17
      poly([x-21,y-10,x+6,y-4,x+16,y+9,x-1,y+2,x+7,y+14,x-28,y+18],p.ridge)
      line([x-8,y-6,x+3,y-3,x+11,y+6],p.haze,1.5)
    }
    curve('M-5 111Q10 116 18 111M0 134Q13 131 28 136',null,p.sky[2],2)
    pop()
  }
  // Three causeways fan out from the pass toward the player's towers.
  for(let lane=0;lane<3;lane++) {
    function coord(t,offset) {
      return [pathX(b,lane,t)+offset*lerp(31,47,t),lerp(b.start,b.end,t)]
    }
    function slab(s,t,u,v,fill,stroke,width) {
      poly([...coord(s,u),...coord(s,v),...coord(t,v),...coord(t,u)],fill,stroke,width)
    }
    slab(.01,1.48,-1.12,1.12,'#251334')
    slab(0,1.33,-1,1,vert(b.start,b.end,'#453055','#33254a','#291e3a'))
    const n=max(5,floor((b.end-b.start)/30))
    for(let j=0;j<n+3;j++) {
      const u=j/n, v=(j+1)/n, edge=rand()*.75-.375
      for(const [left,right] of [[-.88,edge],[edge,.88]]) {
        slab(u,v,left,right,rand()>.6?'#61365052':'#7f66811d','#251638b8',1.5)
        line([...coord(u+.008,left+.05),...coord(u+.008,right-.05)],'#f8a5bc33',1.2)
        if(rand()<.27) {
          const x=lerp(left,right,.6)
          line([...coord(u,x-.24),...coord(u+.03,x-.07),...coord(u+.04,x-.12),...coord(u+.065,x+.04)],'#2817349c',1)
        }
      }
      if(j%2===1) {
        const [mx,my]=coord(v-.5/n,0)
        lozenge(mx,my,5+u*4,8+u*5,null,p.sky[2]+'85',1.8)
        lozenge(mx,my,1.5+u*2,4+u*2,p.sky[2]+'80')
      }
    }
    for(const side of [-1,1]) {
      slab(0,1.22,.87*side,1.03*side,p.ridge,abyss,1.6)
      line([...coord(.05,side*.97),...coord(1.22,side*.97)],p.sky[2],1.15)
      for(let k=0;k<=n;k++) {
        const z=k/n
        slab(z,z+.025,.88*side,1.04*side,'#997679',abyss,1.1)
      }
      const [x,y]=coord(.025,side*.93)
      poly([x-5,y+5,x-3,y-25,x,y-35,x+3,y-25,x+6,y+5],p.ridge,abyss,2)
      lozenge(x,y-20,2.1,5,p.fire)
    }
  }
}

function wing(p,t) {
  const f=p.hide
  push(12,-10,1,1,.052*sin(t*1.7))
  curve('M12 8Q79-86 156-92Q196-70 223 9Q196-8 180 39Q155 8 133 55Q102 14 76 70L37 47Z',
    vert(-86,72,f[2],p.wing,f[3]),abyss,4)
  curve('M17 8Q77-111 151-106Q178-117 181-132Q188-114 176-91Q215-40 221-10Q182-67 156-79Q75-67 46 42Z',
    vert(-108,35,f[1],f[2],f[3]),abyss,4)
  curve('M93-76Q132-102 153-98Q169-98 176-114Q169-83 151-89Q130-92 93-76Z',f[0])
  curve('M77 56Q84-40 153-84Q115-44 131 42Q128-64 157-84Q170-43 180 27Q184-41 166-87L142-85Q66-24 66 44Z',
    f[3],abyss,2.6)
  curve('M157-89Q149-66 146-59Q138-90 157-89Z','#ffd183')
  for(let i=0;i<4;i++) {
    const x=86+i*15,y=-57-i*7
    poly([x,y,x-5,y+9,x+9,y-2],f[0])
  }
  pop()
}
function dragonHorn(p,theme) {
  const f=p.hide
  if(theme===0||theme===2) {
    curve('M35-39Q86-62 83-112Q98-103 104-75C111-30 78-12 64-11Z',
      horiz(39,103,'#b05343','#f69845','#ffe798'),abyss,4)
    curve('M85-106Q95-61 78-51Q101-55 85-106Z','#fff8d3')
    for(let j=0;j<3;j++) {
      push(68+6*j,-47-j*7,1,1,j*.16)
      curve('M-5-7Q7-11 19 5',null,'#b05a40',2.5)
      pop()
    }
  } else {
    curve('M34-33Q82-64 116-99Q98-54 91-47Q103-52 113-59Q89-23 55-10Z',
      vert(-95,-25,'#fffad8',p.fire,'#bb6b59'),abyss,4)
    poly([73,-47,105,-86,85,-55],'#fffded')
    line([63,-48,79,-31],'#aa4b45',2)
  }
  // Side fins split the silhouette against the wings.
  curve('M41-21Q79-27 110-41L92-17L119-12L96 1L110 14L66 22Z',
    vert(-41,20,f[1],f[2],f[3]),abyss,3.5)
  poly([56,-4,103,-34,80,-10,106,-10,75,9,93,13,59,14],p.wing)
  line([60,7,73,-4,84,-7],f[3],2.5)
}
function dragonHead(p,w,t,bite) {
  const f=p.hide
  for(const s of [-1,1]) {
    push(0,0,s,1)
    dragonHorn(p,w.theme)
    pop()
  }
  curve('M-68 16C-88-19-67-53-38-60L-33-72L-17-67L0-88L18-67L34-73L38-60Q90-46 68 16L76 33L46 46Q0 82-46 46L-76 33Z',
    vert(-80,55,f[0],f[1],f[2],f[3]),abyss,4.7)
  curve('M-37-55L-29-65L-14-60L0-80L14-60L29-65L38-53L17-46L0-24L-17-46Z',
    f[1],f[2],2.3)
  poly([-14,-59,0,-79,2,-46],f[0])
  gem(0,-48,12,p.fire,p.wing,abyss)
  const blink=clamp(abs(t%4.3-3.7)*11,.05)
  for(const s of [-1,1]) {
    push(0,0,s,1)
    curve('M19-25Q44-27 67-44Q75-6 61 14L73 25L42 31L14 9Z',f[2])
    push(0,-3,1,blink)
    curve('M12 4L55-18L67-25Q64 4 50 14Q28 21 12 4Z',abyss)
    curve('M18 4Q41-8 59-14Q55 9 44 11Q25 14 18 4Z',vert(-12,11,'#ff9c32','#fff439','#ffffc5'),'#981e38',1.5)
    curve('M42-7Q35 4 42 11Q50 1 42-7Z',abyss)
    dot(40,1,1.9,'#fff8bf')
    pop()
    curve('M4-15Q29-7 66-45L61-31L78-38Q63-15 13 2Z',
      vert(-44,0,f[0],f[1]),abyss,3.5)
    curve('M17-14Q39-19 60-38Q48-19 17-14Z',f[0])
    for(const [x,y] of [[46,19],[52,25],[60,18]]) {
      push(x,y,.72)
      curve('M-4-2Q0 5 5-2',null,abyss,2.2)
      pop()
    }
    pop()
  }
  push(0,6+bite*5,1,1+bite*.12)
  curve('M-52 28L-43 53Q-31 73 0 73Q37 75 52 28Z',f[2],abyss,4)
  curve('M-43 27Q-33 63 0 65Q36 61 44 27Z','#441534',abyss,3)
  curve('M-22 54Q0 43 22 54Q0 68-22 54Z','#f6606a')
  for(const side of [-1,1]) {
    push(0,0,side,1)
    curve('M20 59L29 44L32 55Z','#fff1b5',abyss,1.6)
    curve('M28 28L50 24Q44 47 34 52Z','#fff5c4',abyss,2.5)
    curve('M10 33L23 34L18 42Z','#fff5c4',abyss,1.7)
    pop()
  }
  pop()
  curve('M-41 21Q-37 0-14 7L0 0L16 7Q37 0 41 21Q58 32 39 40Q9 46 0 38Q-9 46-38 40Q-58 32-41 21Z',
    vert(0,41,f[0],f[1],f[2]),abyss,3.5)
  for(const side of [-1,1]){
    push(0,0,side,1)
    oval(22,22,5,9,abyss,null,1,.68)
    line([27,12,33,16],f[0],2.6)
    dot(13,28,2.1,f[2])
    dot(8,23,1.5,f[2])
    pop()
  }
  if(bite>.1) {
    glow(0,62,64*bite,p.fire+'b0',p.wing+'00')
    glow(0,62,38*bite,'#fff9b9',p.fire+'00')
  }
}
function boss(w,b,kick) {
  const p=dragons[w.theme],f=p.hide
  push(b.dragonX,b.dragonY+sin(time*2)*3-kick*5,b.ds)
  for(const s of [-1,1]) {
    push(0,0,s,1)
    wing(p,time)
    pop()
  }
  curve('M-106 60Q-100-16 0-19Q100-18 106 60Q90 85 56 46L0 83L-56 46Q-90 85-106 60Z',
    vert(-20,68,f[1],f[2],f[3]),abyss,4)
  for(const s of [-1,1]) {
    push(0,0,s,1)
    for(let i=0;i<3;i++){
      push(73+i*15,54-i*3,.85)
      oval(0,0,12,13,f[1],abyss,3)
      curve('M-9 0Q-12 11-4 21Q2 7 8 1Z',vert(1,19,'#f6a25a','#fff8c8'),abyss,2.7)
      pop()
    }
    pop()
  }
  push(0,1,1,1,.025*sin(time*1.4))
  dragonHead(p,w,time,kick)
  pop()
  pop()
}
function imp(p,type,s,x,y,t,iced,injured,hp) {
  const armored=type===1 && hp===2, bonus=type===2
  const [top,mid,base]=bonus?['#fff698','#ffc633','#e5672f']:['#ffae64','#ec4154','#9e184b']
  glow(x,y,52*s,bonus?'#fdda446e':'#ff792c59','#ff713900')
  push(x+sin(t*2.7)*2,y+sin(t*3)*2,s,s,injured*.15+sin(t*2.7)*.056)
  if(iced) {
    star(0,0,43,'#6ae7ffaa','#d4fff9',2,8,.6)
    for(let j=0;j<6;j++)shine(32*cos(j),32*sin(j),5)
  }
  for(const side of [-1,1]) {
    push(0,0,side,1)
    push(13,-1,1,.84+sin(t*12)*.34,.1*sin(t*9))
    curve('M0 9Q5-19 33-24Q22-13 31 0Q20-4 16 10Q11 6 4 15Z',
      bonus?'#ffca35':'#52245d',abyss,3)
    curve('M4 4Q13-13 27-19Q17-8 18 0L14-3L9 8Z',bonus?'#fff6af':'#bb4d83')
    pop()
    curve('M6 16Q13 26 11 30Q22 25 19 12Z',base,abyss,2.2)
    pop()
  }
  curve('M-22 0Q-25-21-9-23Q3-28 16-18Q29-7 21 8Q17 23 0 23Q-18 23-22 0Z',
    vert(-24,23,top,mid,base),abyss,3.2)
  for(const side of [-1,1]) {
    push(0,0,side,1)
    curve('M7-17Q21-23 22-32Q28-23 20-9Z','#fff3b9',abyss,2.3)
    curve('M2-1L17-8Q14 11 2 6Z','#fff17a',abyss,2.3)
    line([8,0,8,4],abyss,2)
    pop()
  }
  curve('M-9 13Q0 8 9 13L6 18L-1 14L-5 18Z','#fff4b7',abyss,1.8)
  if(armored) {
    curve('M-23-6Q-23-27 0-27Q23-27 23-6L4-3L2 4H-2L-4-3Z',
      horiz(-22,22,'#8898ce','#e0f1ff','#7781aa'),abyss,2.5)
    poly([-5,-21,0,-35,5,-21],gold,abyss,2)
    line([-20,-11,0,-8,20,-11],'#425585',2)
    for(const x of [-5,5])dot(x,-16,3.6,'#fff7ba',abyss,1.5)
  } else if(bonus) {
    heart(0,-19,11)
    shine(18,-19,6)
  }
  pop()
}
function walls(w,b) {
  const p=dragons[w.theme]
  const y=b.base+21
  rect(0,y,W,H-y,vert(y,H,'#604461','#201735'))
  for(let j=0;j<8;j++)for(let i=-1;i<10;i++) {
    const x=i*44+(j%2)*22
    box(x,y+j*23,42,22,2,j%2?'#443357':'#3b2c4e',abyss,1.5)
    line([x+4,y+j*23+3,x+38,y+j*23+3],'#8b6380',1.2)
  }
  for(let j=0;j<14;j++) {
    const x=j*31-9
    box(x,y-15,20,28,2,'#755674',abyss,2.5)
    rect(x+1,y-14,18,5,'#c68978')
  }
  for(let i=0;i<4;i++){
    push(b.x+(i-1)*b.gap,b.base,.96)
    box(-39,4,78,220,10,horiz(-38,38,'#3c294f','#756384','#47385d','#241832'),abyss,4)
    for(let j=0;j<8;j++){
      const y0=35+j*22
      line([-37,y0,0,y0+4,37,y0],abyss,1.7)
      const col=j%2?22:0
      line([col,y0+3,col,y0+24],abyss,1.5)
      if(j%2)line([-col,y0+3,-col,y0+24],abyss,1.5)
    }
    poly([-20,19,20,19,20,130,0,150,-20,130],vert(21,135,p.hide[1],p.hide[3]),abyss,2.5)
    line([-16,40,-16,128,0,143,16,128,16,40],gold,1.8)
    gem(0,117,10,p.power,p.hide[2],gold)
    for(const x of [-29,29]){
      box(x-4,77,8,20,4,vert(77,97,'#ff702f','#fff8b0'),abyss,2.4)
      glow(x,88,14,'#ffcc4d65','#ff7b1b00')
    }
    box(-44,0,88,29,5,vert(0,30,'#c68885','#6a516b'),abyss,3)
    for(const x of [-39,-20,0,20,39]) {
      box(x-7,-11,14,23,2,'#866380',abyss,2.4)
      rect(x-6,-9,12,4,'#e29a77')
    }
    box(-43,24,86,7,2,'#cc7958',abyss,2)
    pop()
  }
  rect(0,H-102,W,102,vert(H-102,H,'#16102f00','#141025bc'))
}
function tower(w,b,lane,power,shot,down) {
  const p=dragons[w.theme]
  const x=b.x+(lane-1)*b.gap,y=b.base+(down?4:shot*3)
  const full=power>=.999
  const z=lerp(1,.89,slim)
  push(x,y,z,z)
  glow(0,0,55+power*19,p.power+(full?'76':'3f'),p.power+'00')
  for(const s of [-1,1]) {
    push(0,0,s,1)
    poly([19,-14,28,-24,45,-33,40,-14,46,-16,40,0,26,8],vert(-30,7,'#fff3ac','#eb8b39'),abyss,2.6)
    poly([28,-8,42,-27,35,-8,41,-10,32,-1],'#be622f')
    pop()
  }
  dot(0,0,34,vert(-35,35,'#ffdc7a','#b05930','#ffb650'),abyss,3.5)
  dot(0,0,29,'#211b39',abyss,1.9)
  c.beginPath()
  c.arc(0,0,28,-PI/2,-PI/2+TAU*power)
  shape(null,p.power,3.5)
  if(full) {
    glow(0,0,36,p.power+'a3',p.power+'00')
    for(let k=0;k<3;k++) {
      const a=time*1.7+2*PI*k/3
      shine(28*cos(a),28*sin(a),3.5+1.4*sin(time*4+k),p.shine)
    }
  }
  push(0,0,.93+shot*.07)
  gem(0,0,24,full?p.power:'#9188c5',full?p.hide[2]:'#53436c',abyss)
  curve('M3-17L-11 2H-2L-5 15L10-4H2Z',p.shine,abyss,1.5)
  pop()
  pop()
}
function lightning(x,y,tox,toy,p,age,id) {
  const rand=rng(id)
  const route=[x,y],step=max(4,ceil(abs(y-toy)/19))
  for(let k=1;k<step;k++){
    const f=k/step
    route.push(lerp(x,tox,f)+rand()*18-9,lerp(y,toy,f))
  }
  route.push(tox,toy)
  const alpha=clamp(1-age/.27)
  c.globalAlpha=alpha
  line(route,p.power+'44',16*alpha)
  line(route,p.power,7*alpha)
  line(route,p.shine,3*alpha)
  glow(tox,toy,66,p.power+'cb',p.power+'00')
  star(tox,toy,31*alpha,'#fffcdb',null,0,8,.3,age*2)
  c.globalAlpha=1
}
function siegeHud(w,b,life,score,done) {
  banner(195,b.hud,364,55,'#221935','#f3b063')
  for(let i=0;i<w.lives;i++)heart(47+i*25,b.hud,11.5,i<life)
  const slot=195
  label('IMPS',slot,b.hud-10,11.5,'#ffc576',heavy)
  label(done+' / '+w.turns,slot,b.hud+9,18,cream,heavy,89)
  for(const x of [149,241])line([x,b.hud-14,x,b.hud+14],'#e89d6559',1.4)
  label('SCORE',299,b.hud-10,11.5,'#ffc576',heavy)
  label(score,299,b.hud+9,19,cream,heavy,87)
}
function makeSiege(w) {
  let b,back,wall,life=w.lives,score=0,chain=0,elapsed=0,next=0,downed=0,resolved=0
  let playerHit=0,kick=0,imps=[],shots=[],cast=0
  const p=dragons[w.theme]
  const charge=[w.recharge,w.recharge,w.recharge]
  const powerText=['Full gems pierce a lane','Full gems hit two lanes','Full gems freeze imps'][w.rule]
  function summon() {
    while(next<w.wave.length && w.wave[next].at<=elapsed) {
      const data=w.wave[next]
      imps.push({...data,id:next,progress:(elapsed-data.at)/data.travel,hp:data.type===1?2:1,freeze:0,hurt:0})
      if(playing)kick=.4
      next++
    }
  }
  summon()
  say('Repel '+w.turns+' imps. Tap a lane or press left, Space or right to fire. '+powerText+'.')
  function resize() {
    b=siegeLayout()
    back=makeLayer(()=>skyline(w,b))
    wall=makeLayer(()=>walls(w,b))
  }
  function checkEnd() {
    if(life<=0 || resolved===w.turns) {
      const won=life>0
      const bonus=won?life*150:0
      score+=bonus
      const detail=downed+(downed===1?' imp':' imps')+(won?' · +'+bonus+' for walls':' defeated')
      finish(won,won?'Siege lifted!':'The keep fell',detail,score)
    }
  }
  function hit(victim,damage) {
    victim.hp-=damage
    victim.hurt=.2
    const {x,y}=pathPosition(b,victim.lane,victim.progress)
    if(victim.hp>0) {
      toast(x,y-5,'Cracked!','#ffdf9b',16)
      burst(x,y,'#bdd3ff',9,85)
      return
    }
    downed++
    resolved++
    chain++
    const points=50+min(10,chain)*5+(victim.type===1?25:0)
    score+=points
    if(victim.type===2) {
      if(life<w.lives) {
        life++
        toast(x,y-7,'+1 heart','#ffa1a0',18)
      } else {
        score+=75
        toast(x,y-7,'+'+(points+75),'#ffdc62',18)
      }
    } else {
      toast(x,y-7,'+'+points,p.shine,18)
    }
    if(chain%5===0)toast(b.x,b.start+24,chain+' in a row!',gold,19)
    burst(x,y,victim.type===2?gold:p.power,19,107)
  }
  function fire(lane) {
    if(outcome || charge[lane]<.39)return
    begin()
    const ready=charge[lane]>=w.recharge
    charge[lane]=0
    const candidates=imps.filter(i=>i.lane===lane && i.hp>0)
    // Oldest in each lane is always nearest. A frozen procession retains order.
    const primary=candidates[0]
    const to=primary?primary.progress:0
    const pierce=ready&&w.rule===0
    shots.push({lane,target:lane,progress:pierce?0:to,age:0,id:++cast})
    if(primary) {
      hit(primary,ready?2:1)
      if(pierce) {
        for(const imp of candidates.slice(1))hit(imp,2)
      } else if(ready && w.rule===1) {
        let second
        for(const v of imps)if(v.lane!==lane&&v.hp>0&&(!second||v.progress>second.progress))second=v
        if(second) {
          shots.push({lane,target:second.lane,progress:second.progress,age:0,id:++cast})
          hit(second,1)
        }
      } else if(ready && w.rule===2) {
        for(const v of imps)if(v.hp>0)v.freeze=.73
      }
      imps=imps.filter(i=>i.hp>0)
    } else chain=0
    chirp(ready?1020:620,130,.21,.04,'triangle')
    checkEnd()
  }
  function tick(dt) {
    if(!playing)return
    elapsed+=dt
    playerHit=max(0,playerHit-dt)
    kick=max(0,kick-dt)
    for(let j=0;j<3;j++)charge[j]=min(w.recharge,charge[j]+dt)
    shots=shots.filter(o=>(o.age+=dt)<.27)
    const lead=[2,2,2]
    for(const imp of imps) {
      imp.freeze=max(0,imp.freeze-dt)
      imp.hurt=max(0,imp.hurt-dt)
      if(!imp.freeze)imp.progress+=dt/imp.travel
      imp.progress=min(imp.progress,max(0,lead[imp.lane]-.1))
      lead[imp.lane]=imp.progress
      if(imp.progress>=1) {
        life--
        chain=0
        resolved++
        playerHit=.34
        const x=pathX(b,imp.lane,1)
        burst(x,b.end+19,'#ff8056',21)
        toast(x,b.end,'−1 heart','#ff9380',18)
        chirp(132,39,.26,.061,'triangle')
        if(life===0)break
      }
    }
    imps=imps.filter(o=>o.progress<1)
    summon()
    checkEnd()
  }
  function laneFrom(pos) {
    const t=clamp((pos.y-b.start)/(b.end-b.start))
    const spacing=lerp(b.gap*.82,b.gap,t)
    return clamp(Math.round((pos.x-pathX(b,1,t))/spacing)+1,0,2)
  }
  function draw() {
    layer(back)
    boss(w,b,playing?kick/.4:.38+.18*sin(time*2))
    sprinkle(w.seed^494,47,b.base)
    for(let i=0;i<12;i++) {
      const t=(time*.71+i/12)%1,dx=sin(i*331+time)*33
      c.globalAlpha=1-t
      dot(b.dragonX+dx*t,b.dragonY+(61-20*t)*b.ds,1.6+sin(7*i),p.fire)
    }
    c.globalAlpha=1
    for(let lane=0;lane<3;lane++) {
      const v=(time*.42+lane*.27)%1
      c.globalAlpha=.34*sin(PI*v)
      const x=pathX(b,lane,1-v),y=lerp(b.end,b.start, v)
      line([x-9,y+5,x,y-3,x+9,y+5],p.shine,2)
    }
    c.globalAlpha=1
    for(let j=imps.length-1;j>=0;j--) {
      const v=imps[j],{x,y}=pathPosition(b,v.lane,v.progress)
      const s=lerp(.77,1.1,v.progress)*lerp(1,.9,slim)*clamp(v.progress*13+.36)
      if(v.progress<.11) {
        const t=v.progress/.11
        for(let k=0;k<6;k++){
          const q=clamp(ease(t)-.075*k)
          const ox=lerp(b.dragonX,x,q)
          const oy=lerp(b.dragonY+58*b.ds,y,q)+sin(k*1.54)*2
          c.globalAlpha=1-t
          glow(ox,oy,34-3*k,p.fire+'b1',p.fire+'00')
          dot(ox,oy,7-k,p.fire)
        }
        c.globalAlpha=1
      }
      imp(p,v.type,s,x,y,v.id*2.13+time,v.freeze>0,v.hurt*5,v.hp)
    }
    layer(wall)
    const held=pressed?laneFrom(pressed):-1
    for(let lane=0;lane<3;lane++) {
      tower(w,b,lane,charge[lane]/w.recharge,1-clamp(charge[lane]*4),held===lane)
    }
    for(const shot of shots) {
      const {x,y}=pathPosition(b,shot.target,shot.progress)
      lightning(pathX(b,shot.lane,1),b.base,x,y,p,shot.age,shot.id)
    }
    if(playerHit>0) {
      c.globalAlpha=playerHit/.34
      rect(0,0,W,H,halo(b.x,b.base*.65,H*.7,'#ff1c3400','#ff6d2900','#ff341fc9'))
      c.globalAlpha=1
    }
    siegeHud(w,b,life,score,resolved)
    const hy=foot-26
    banner(b.x,hy,min(306,W-rail-24),51,'#221a39','#ffc575')
    label(playing?(imps.some(i=>i.hp===2)?'Full gems beat armor':'Hold the keep'):'Tap a lane to fire',
      b.x,hy-8,18,cream,heavy,260)
    label(powerText,b.x,hy+10,13.5,p.shine,sans,241)
  }
  return {resize,draw,tick,tap(pos){fire(laneFrom(pos))},key(d){fire(d+1)}}
}
