'use strict'

// The hall is built around a rose window. Glass, velvet and the ermine robe
// share the heraldic colors of this court, independently of the monarch's fur.
const courtColors=[
  {sky:'#3c2658',glass:'#ff6452',lit:'#ffa957',cloth:'#ae2547',light:'#fa5162',shade:'#550f38',jewel:'#53ebe2'},
  {sky:'#1b2555',glass:'#459ddb',lit:'#7ae2f2',cloth:'#354499',light:'#637fff',shade:'#251f55',jewel:'#ff686d'},
  {sky:'#392357',glass:'#f66fab',lit:'#ffa4bf',cloth:'#822b83',light:'#dd57b2',shade:'#451447',jewel:'#75f2df'},
  {sky:'#182755',glass:'#21b7be',lit:'#78e6b0',cloth:'#177272',light:'#29bc90',shade:'#12334a',jewel:'#ff755a'}
]
const gilded=(a,b)=>vert(a,b,'#fff5ab','#ffd767','#efa343','#b95229')
const walnut='#532036'
function roseGlass(p,t) {
  dot(0,0,192,p.sky,'#160f2e',11)
  dot(0,0,178,halo(0,0,170,'#ffffc7',p.lit,p.glass,p.sky),'#e59652',6)
  dot(0,0,171,null,'#ffdf78',1.8)
  for(let i=0;i<18;i++){
    push(0,0,1,1,i*PI/9)
    curve('M0-160Q35-134 0-61Q-35-134 0-160Z',i%2?p.lit:p.glass,p.sky,4)
    curve('M0-150Q12-128 0-80Q-12-128 0-150Z','#fff8ba69','#ffd485',1.3)
    line([0,-159,0,-176],p.sky,3)
    lozenge(0,-166,4,6,'#fff0a4')
    dot(0,-127,4,'#fff3a6')
    push(0,0,1,1,PI/18)
    lozenge(0,-141,7.3,20,p.glass,p.sky,2.5)
    lozenge(0,-142,3,10,'#ffe68b')
    dot(0,-166,5,p.lit,p.sky,3)
    line([0,-106,0,-154],p.sky,1.4)
    pop()
    pop()
  }
  for(const r of [94,99,175,183])dot(0,0,r,null,'#ffdd83',1.5)
  star(0,0,113,'#ffe594','#fdb155',4,12,.62,t)
  dot(0,0,61,'#fff8c2','#e89347',5)
}
function curtain(p) {
  // The reusable half faces inward.
  curve('M-12-5H125Q127 128 40 233Q19 257 64 407L5 452Z',horiz(0,112,p.shade,p.cloth,p.light,p.cloth,p.shade),walnut,3)
  curve('M105 -10C95 105 56 190 32 245C44 146 67 60 56 -8Z',p.shade)
  curve('M49 -4Q55 109 28 237Q38 163 23 -4Z',p.light)
  curve('M12 -4Q36 136 27 240Q20 123 -5 53Z',p.shade)
  curve('M27 240Q93 152 105 0',null,'#f4bc55',2)
  curve('M79 -10Q72 102 31 229',null,'#ffd487',1)
  curve('M0 389Q-2 343 25 241Q45 333 56 390L29 365L20 396Z',p.shade)
  curve('M29 247Q20 331 7 378L16 360L23 371Z',p.cloth)
  curve('M1 218Q18 237 38 222L44 236Q22 254-4 231Z',gilded(218,248),walnut,2)
  curve('M36 228Q58 235 49 280',null,gold,3)
  poly([49,271,40,301,50,306,60,301],gilded(274,308),walnut,2)
  dot(49,276,5,'#ffe078',walnut,1.4)
  lozenge(31,233,7,10,p.lit,walnut,1.5)
}
function throne(p) {
  // Curled walnut arms, high carved crest and tufted velvet.
  curve('M-124 153V-26Q-114-82-86-83Q-77-131 0-142Q77-131 86-83Q114-82 124-26V153Z',
    vert(-140,112,'#bd5f36','#853037','#521736'),walnut,6)
  curve('M-109 150V-20Q-108-67-75-71Q-64-112 0-120Q64-112 75-71Q108-67 109-20V150Z',
    vert(-110,110,p.cloth,p.shade),gold,5)
  for(let j=0;j<6;j++)for(let i=0;i<7;i++){
    const x=i*33-100+(j%2)*16.5,y=j*33-24
    if(abs(x)<92) {
      lozenge(x,y,16.5,33,null,'#210f3059',1.2)
      dot(x,y,2,'#eba350')
    }
  }
  for(const s of [-1,1]){
    push(0,0,s,1)
    box(103,-55,25,210,6,horiz(103,128,'#792638','#f59949','#8c3438','#55203a'),ink,3)
    for(const y of [-55,-41,63,74])box(100,y,31,7,3,gilded(y,y+7),walnut,1.8)
    lozenge(115,-83,15,31,gilded(-114,-52),walnut,3)
    gem(115,-83,10,p.jewel,p.shade)
    dot(115,-114,4.5,'#fff4a5',walnut,2)
    curve('M80 135Q94 59 118 72Q145 70 144 108Q145 158 137 164L79 166Z',horiz(80,146,'#a94d38','#e69646','#672239'),walnut,3)
    dot(120,101,18,gilded(80,120),walnut,2)
    dot(120,101,12,p.cloth,walnut,2)
    gem(120,101,8,p.jewel,p.shade)
    pop()
  }
}
function hall(w,place) {
  const p=courtColors[w.theme], {x,y,s}=place
  rect(0,0,W,H,vert(0,H,p.sky,'#46244a',p.shade,'#26142f'))
  push(x,y-42*s,s*1.14)
  roseGlass(p,w.theme*.2)
  pop()
  for(const side of [-1,1]) {
    push(side===1?0:W,0,side,1)
    rect(0,0,46,H,horiz(0,46,'#492949','#985554','#6a364b','#402045'))
    for(let i=0;i<12;i++) {
      const jy=y-(6-i)*65
      box(-5,jy,56,8,2,gilded(jy,jy+8),ink,2)
      lozenge(25,jy+33,10,17,'#76394d','#efae62',1.5)
    }
    push(0,-10,.92,Math.max(.8,(y-58*s)/235))
    curtain(p)
    pop()
    for(let i=0;i<=16;i++) {
      const v=i/16, py=48+v*12+sin(PI*v)*50
      dot(25+v*168,py,i%4===0?4:2.2,'#ffc251',walnut,.9)
    }
    pop()
  }
  push(x,y,s)
  throne(p)
  pop()
  const desk=y+141*s
  rect(0,desk,W,H,vert(desk,H,'#984733','#4c1830','#241531'))
  rect(0,desk+14,W,7,gilded(desk+14,desk+21))
  const rand=rng(w.seed)
  for(let i=0;i<100;i++) {
    const mx=rand()*W,my=desk+27+rand()*244
    line([mx-6,my+rand()*2,mx+12+rand()*30,my],'#3a122f80',rand()*1.8)
  }
  for(const side of [-1,1]) {
    push(side===1?0:W,desk+50,side*.84,.84)
    for(let i=0;i<17;i++) {
      const cx=rand()*78-18,cy=rand()*210
      push(cx,cy,1,.54)
      coin(0,0,15)
      pop()
    }
    pop()
  }
  rect(0,0,W,140,vert(0,140,'#1e1239bc','#1e123900'))
  rect(0,H-120,W,120,vert(H-120,H,'#1e123900','#1e1239bc'))
}
function candle(x,y,s,phase) {
  push(x,y,s)
  const flick=sin(time*7+phase)*2+sin(time*13)
  glow(0,-14,57+flick,'#ffbd4289','#ff941500')
  box(-8,0,16,65,5,horiz(-8,8,'#fdcb76','#fff1b2','#cc7038'),walnut,2)
  curve('M-8 1Q-7-3 0-2T8 1V12Q4 15 3 10V4H-2V19Q-4 24-6 19V5Z','#fff9c5')
  line([0,1,0,-8],ink,2)
  push(0,-6,1,1+flick*.06,flick*.08)
  curve('M0 0Q-14-4 1-30Q14-5 0 0Z','#ff9342','#ffe574',1.5)
  curve('M0 0Q-7-4 1-18Q8-3 0 0Z','#fffec0')
  pop()
  poly([-17,57,17,57,11,66,4,68,5,76,16,83,16,86,-16,86,-16,83,-5,76,-4,68,-11,66],
    gilded(57,85),walnut,2)
  pop()
}

const furs=[
  ['#ffae4c','#f67635','#c04529','#fff3cf','#4f2231'],
  ['#8598c0','#62769b','#3f416d','#ffefd9','#282039'],
  ['#fff9dc','#ffe0b5','#e39575','#fff7e7','#5a2837'],
  ['#bc6c44','#a34c36','#7a2d30','#ffc57d','#411c2d']
]
function ears(animal,f,phase) {
  push(52,-32,1,1,.04*sin(time*2+phase))
  if(animal===0 || animal===1) {
    curve('M-31-12Q1-67 29-64Q42-19 19 27Z',f[2],ink,4)
    curve('M-25-9Q-1-50 25-59Q19-25 8 6Z',f[0])
    curve('M-14-5Q10-42 19-45Q23-11 8 4Z','#ff9581',f[2],3)
    poly([-5,-6,1,-22,5,-12,15,-20,10,0],f[3])
  } else if(animal===2) {
    curve('M-29 4C-5-106 31-118 36-93C39-47 20-28 12 12Z',vert(-109,0,f[0],f[1]),ink,4)
    curve('M-10 2C-1-38 17-96 25-90C35-75 13-29 4 10Z','#ff938d',f[2],2)
    curve('M-4-15Q22-96 25-78Q18-57 5-18Z','#ffc5ac')
  } else {
    dot(6,-18,29,f[0],ink,4)
    dot(7,-17,18,'#6f3031',f[2],2)
    dot(8,-14,15,'#ef9478')
  }
  pop()
}
function crown(p,t) {
  push(0,-58,1,1,.054*sin(t*1.4)-.07)
  curve('M-50 3Q-58-46-32-48Q0-69 32-48Q58-46 50 3Z',p.cloth,walnut,3.3)
  curve('M-46-15Q-49-41-33-44Q-22-54-4-51Q-20-42-19-24Z',p.light)
  curve('M-44 3L-63-46L-32-28L-28-58L-10-38L0-74L13-39L31-56L31-27L61-46L46 3Q-4-12-44 3Z',
    gilded(-59,0),ink,3.6)
  curve('M-57-41L-31-25L-27-49L-9-29L0-64L12-30L29-49L28-23L54-40',null,'#ffee9d',3)
  curve('M-48-5Q0-21 49-5L45 7Q0-9-44 7Z',gilded(-13,6),walnut,2.6)
  curve('M-44-3Q0-17 44-3',null,'#fff6a8',2.8)
  for(const [x,y,r] of [[-63,-46,5],[-28,-58,4],[0,-74,6],[31,-56,4],[61,-46,5]]) {
    dot(x,y,r,gilded(y-r,y+r),ink,2.2)
    dot(x-1.3,y-r*.4,r*.38,'#fffacc')
  }
  for(const x of [-34,34])gem(x,-15,8,'#ff617b','#9e244c')
  lozenge(0,-25,16,22,'#ffec92',walnut,2.5)
  gem(0,-25,16,p.jewel,p.shade)
  for(const x of [-28,-15,0,15,28])dot(x,-6+x*x*.003,2.2,'#fff4bf','#be6232',1.2)
  shine(5,-34,5+4*(.5+.5*sin(t*3)))
  pop()
}
function animalFace(w,p,f,expression) {
  const a=w.animal, earsY=a===2?-.08:0
  for(const side of [-1,1]) {
    push(0,earsY,side,1)
    ears(a,f,side*1.1)
    pop()
  }
  const face=vert(-67,60,f[0],f[1],f[2])
  if(a===0) {
    curve('M-75-4Q-71-67 0-67Q71-67 75-4L89 14L77 12L92 27L76 28L83 39L39 55Q0 74-39 55L-83 39L-76 28L-92 27L-77 12L-89 14Z',face,ink,4)
    for(const side of [-1,1]) {
      push(0,0,side,1)
      curve('M0 30Q30 21 40 12Q65-2 80 12L67 13L83 23L61 23L75 35L37 51Q12 63 0 60Z',f[3])
      curve('M74 34Q15 58 0 46V60Q42 55 74 34Z','#e9ac79')
      curve('M22-34Q46-46 62-31Q48-35 22-25Z','#ffe094')
      pop()
    }
  } else {
    curve('M-76 6Q-79-66 0-66Q79-66 76 6C88 42 31 62 0 62C-31 62-88 42-76 6Z',face,ink,4)
    for(const side of [-1,1]) {
      push(0,0,side,1)
      curve('M0 21Q22 15 41 28Q60 35 68 27Q50 52 0 59Z',f[3])
      if(a===1) {
        poly([72,-14,51,-10,73,-2],f[2])
        poly([73,4,57,8,72,14],f[2])
      }
      pop()
    }
    if(a===1) {
      for(let i=-1;i<=1;i++) poly([i*16-6,-54,i*13,-36+(!i?12:4),i*16+6,-54],f[2])
    }
  }
  if(a===0 || a===2)curve('M-12 22Q-10-11 0-24Q10-11 12 22Z',f[3])
  oval(0,32,a===3?35:28,22,f[3])
  const blink=clamp(abs((time+w.animal*.48)%3.5-2.6)*12,.04)
  for(const side of [-1,1]) {
    push(0,0,side,1)
    const ex=a===3?36:34
    oval(52,18,13,6,'#f47670b0')
    for(let j=0;j<3;j++)line([47+j*6,16,45+j*6,20],'#ffd3aeae',1.8)
    push(ex,-1,1,blink)
    oval(0,1,11,14,f[4])
    oval(0,3,9,11,'#21182e')
    oval(0,9,6,3,'#703441')
    dot(-3.5*side,-4,4.2,'#fff8ec')
    dot(3*side,3,1.9,'#ffe4be')
    pop()
    push(ex,expression<0?-25:-22,1,1,expression<0?.32:expression*.12)
    curve('M-8 1Q1-5 9 1',null,f[4],3.3)
    pop()
    if(a!==3) {
      for(const [dx,dy] of [[0,0],[4,8]])line([53+dx,27+dy,81+dx,26+1.8*dy],f[4],1.6)
    }
    pop()
  }
  if(expression>0) {
    curve('M-11 34Q0 29 11 34Q0 59-11 34Z',ink)
    oval(0,41,5,3,'#ff8891')
  } else if(expression<0)curve('M-9 41Q0 33 9 41',null,ink,2.8)
  else curve('M-16 33Q-7 42 0 31Q7 42 16 33',null,ink,2.8)
  line([0,25,0,32],ink,2.6)
  push(0,21,a===3?1.3:1)
  curve('M-9-3Q0-7 9-3Q12 3 0 8Q-12 3-9-3Z',a===2?'#ff7e81':ink,f[4],1.5)
  oval(-3,-1,3,1.2,'#ffcbba')
  pop()
  crown(p,time)
}
function regalia(w,p,f) {
  curve('M-119 160Q-100 61-55 47L56 47Q103 62 120 160Z',vert(49,160,p.light,p.cloth,p.shade),ink,4)
  curve('M-57 158L-35 53L35 53L57 158Z',p.shade,walnut,2)
  for(const side of [-1,1]) {
    push(0,0,side,1)
    curve('M16 80Q63 97 67 150L104 160Q76 103 85 81Z',p.light)
    curve('M28 158L14 79L24 80L44 158Z',gilded(80,157),walnut,1.8)
    curve('M0 99C15 100 66 81 78 58Q68 38 46 38L0 56Z',vert(45,99,'#fff7de','#ffe8bc','#e49872'),ink,3)
    for(let j=0;j<4;j++) {
      const pos=20+j*14
      lozenge(pos,86-j*6-j*j,2.3,4.5,ink)
    }
    curve('M6 105Q45 113 76 79',null,gold,2.5)
    for(let k=0;k<6;k++)dot(18+10*k,106-(k*k)*.68,3,'#ffe18d',walnut,1.2)
    pop()
  }
  for(const y of [121,140]) dot(0,y,5,gilded(y-6,y+6),walnut,1.5)
  star(0,93,25,gilded(66,118),walnut,2.7,8,.76)
  gem(0,93,17,p.jewel,p.shade)
  push(-85,119,1,1,-.19+.03*sin(time*2))
  box(-5,-115,10,161,4,horiz(-5,5,'#cb612b','#fff1a1','#bf5b30'),walnut,2.7)
  star(0,-108,23,gilded(-130,-86),walnut,2.5,8,.72)
  dot(0,-109,14,halo(-4,-114,19,'#fff9ce',p.jewel,p.shade),ink,2.3)
  shine(-5,-115,6)
  for(const y of [-88,-81,24])box(-8,y,16,6,3,gold,walnut,1.5)
  pop()
  for(const side of [-1,1]) {
    push(0,0,side,1)
    oval(83,132,29,21,'#fff6d5',ink,3)
    oval(82,119,22,17,vert(100,142,f[0],f[1],f[2]),ink,3)
    for(const x of [76,87])curvePaw(x)
    pop()
  }
}
function curvePaw(x) {
  push(x,123)
  curve('M0 0Q-3 8 2 10',null,'#562538',2)
  pop()
}
function monarch(w,place,react=0,worried=false) {
  const {x,y,s}=place, p=courtColors[w.theme], f=furs[w.animal]
  push(x,y,s)
  regalia(w,p,f)
  push(0,1.4*sin(time*2)+react*4,1+react*.015,1-react*.04,.025*sin(time*1.7)+.04*react)
  animalFace(w,p,f,worried?-1:react>.05?1:0)
  pop()
  for(const side of [-1,1])candle(side*143,82,1,side)
  pop()
}
function parchment(cx,cy,w,h,p) {
  push(cx,cy)
  const a=w*.5,b=h*.5
  box(-a,-b+4,w,h,7,'#32182c',ink,4)
  box(-a,-b,w,h,7,vert(-b,b,'#f6cf8c','#fff2c5','#ffe8b1','#f4bd72'),walnut,3)
  box(-a+7,-b+6,w-14,h-12,4,null,'#b56842',1.3)
  for(const side of [-1,1]) {
    push(0,0,side,1)
    box(a-7,-b-3,12,h+6,5,horiz(a-7,a+5,'#dc8d50','#ffdf90','#efb368'),walnut,2.2)
    for(const q of [-1,1]) {
      dot(a-1,q*(b+1),6,'#ffe39b',walnut,1.8)
      dot(a-1,q*(b+1),2.8,'#924639')
      lozenge(a-15,q*(b-12),3,4,p.cloth)
    }
    pop()
  }
  pop()
}
function decreeButton(x,y,w,h,op,down) {
  const isGold=op.g>=0,a=w*.5,b=h*.5
  push(x,y+(down?4:0))
  const outline=isGold?'#7c3933':'#41203f'
  const colors=isGold?['#bc5833','#903236','#6d2231']:['#387696','#294163','#282146']
  box(-a,-b+(down?0:5),w,h,12,outline,ink,3)
  box(-a,-b,w,h,12,vert(-b,b,...colors),ink,2)
  box(-a+3,-b+3,w-6,h-6,9,null,down?'#fffbd7':op.fatal?'#ff787f':'#ffd16e',op.fatal?2.6:1.6)
  label(op.name,0,-b*.35,17.5,'#fff7da',sans,w-15)
  for(const [index,value] of [op.g,op.h].entries()){
    const off=index===0?-w*.2:w*.2
    if(index===0)coin(off-14,b*.4,9)
    else heart(off-14,b*.4,10)
    const text=value===0?'MAX':(value>0?'+':'−')+abs(value)
    label(text,off+10,b*.43,value?16:11,value>=0?'#aeffd4':'#ffccbb',heavy,w*.22)
  }
  pop()
}
function courtMeter(x,y,amount,isGold) {
  push(x,y)
  const low=amount<=2
  box(-66,-25,132,50,13,'#241936eb',ink,4)
  box(-66,-25,132,50,13,null,low?'#ff777d':'#ffcd78',2)
  if(isGold)coin(-43,-6,13)
  else heart(-43,-6,13)
  label(isGold?'GOLD':'LOVE',-2,-7,13,cream,heavy,51)
  label(amount,43,-6,22,isGold?'#ffda67':'#ffa2aa',heavy,26)
  for(let i=0;i<9;i++) {
    const lit=i<amount
    box(-56+i*12.6,9,10.1,8,2,lit?(isGold?'#ffc046':'#f25175'):'#503958')
    if(lit)rect(-55+i*12.6,10,8,1.6,isGold?'#fff2a4':'#ffbec0')
  }
  pop()
}
function makeCourt(w) {
  const values=[...w.start],history=[]
  let day=0,remain=w.seconds,bob=0,score=0,layout,back
  const p=courtColors[w.theme], bonus=['+30 for a gap of 0 or 1','+30 if love leads','+30 if gold leads'][w.rule]
  function petition() {
    const d=w.days[min(day,w.turns-1)]
    const card=d.cards[history[d.from]||0]
    // Show the actual change, including a full treasury or empty meter.
    const choices=card.choices.map(op=>{
      const g=clamp(values[0]+op.g,0,9),h=clamp(values[1]+op.h,0,9)
      return {name:op.name,g:g-values[0],h:h-values[1],fatal:g===0||h===0}
    })
    return {prompt:card.prompt,choices}
  }
  function announce() {
    const {prompt,choices}=petition()
    const option=o=>o.name+', gold '+o.g+', love '+o.h
    say('Day '+(day+1)+' of '+w.turns+'. Gold '+values[0]+', love '+values[1]+'. '+prompt+
      ' Left for '+option(choices[0])+'. Right for '+option(choices[1])+'. Keep both above zero. '+bonus+'.')
  }
  announce()
  function resize() {
    const panelH=lerp(191,157,slim), top=foot-panelH
    const room=top-head-63, s=clamp(room/289,.5,1.24)
    const pw=W-rail-27, cx=12+pw*.5
    const ph=lerp(90,74,slim), bh=lerp(78,68,slim)
    layout={x:195,y:head+63+room*.5-2,s,cx,pw,top,ph,bh,by:foot-bh*.5}
    back=makeLayer(()=>hall(w,layout))
  }
  function choose(side) {
    if(outcome || bob>.46)return
    begin()
    const op=petition().choices[side]
    history.push(side)
    values[0]=clamp(values[0]+op.g,0,9)
    values[1]=clamp(values[1]+op.h,0,9)
    day++
    bob=.62
    const x=side?W-85:85
    for(const [i,value] of [op.g,op.h].entries()) {
      const sx=i===0?85:305
      burst(sx,head+51,value>0?gold:'#ff7380',9)
      toast(sx,head+95,value?(value>0?'+':'−')+abs(value):'MAX',value>=0?'#9affd3':'#ffafa5',19)
    }
    burst(x,layout.by,gold,10)
    chirp(op.g>0?510:340,op.g>0?1000:625,.22,.055,'triangle')
    if(!values[0] || !values[1]) {
      finish(false,values[0]?'Palace revolt':'Empty vault','Dethroned on day '+day,score+15)
      return
    }
    const favored=[abs(values[0]-values[1])<=1,values[1]>values[0],values[0]>values[1]][w.rule]
    score+=100+4*min(...values)+Math.ceil(remain*2)
    if (favored) {
      score+=30
      toast(layout.x,layout.y+96*layout.s,'Favor +30','#ffef8f',18)
    }
    remain=w.seconds
    if(day===w.turns)finish(true,'Long live the crown!',w.turns+' days on the throne',score+25*(values[0]+values[1]))
    else announce()
  }
  function tick(dt) {
    bob=max(0,bob-dt)
    if(!playing)return
    remain=max(0,remain-dt)
    if(remain<=0)finish(false,'The council left','Time ran out on day '+(day+1),score)
  }
  function pick(p) {
    if(!p)return -1
    const {cx,pw,by,bh}=layout
    if(abs(p.y-by)>bh*.5+10 || abs(p.x-cx)>pw*.5+9)return -1
    return p.x<cx ? 0:1
  }
  function draw() {
    const {cx,pw,top,ph,bh,by}=layout
    layer(back)
    monarch(w,layout,sin(bob*PI/.62),min(...values)<3)
    sprinkle(w.seed^937,43,top)
    courtMeter(82,head+28,values[0],true)
    courtMeter(308,head+28,values[1],false)
    push(195,head+29)
    poly([-35,-25,35,-25,35,14,0,34,-35,14],p.shade,ink,5)
    poly([-35,-25,35,-25,35,14,0,34,-35,14],null,'#ffda89',2)
    label('DAY',0,-12,12,'#ffdb85',heavy)
    label(min(w.turns,day+1)+'/'+w.turns,0,8,18,cream,heavy,53)
    pop()

    const card=petition()
    parchment(cx,top+ph/2,pw-4,ph,p)
    const warn=remain<2.5
    const hint=playing?ceil(remain)+'s · '+bonus:'Tap a decree · Keep both above 0'
    label(hint,cx,top+ph*.225,13.8,warn?'#a71738':'#8b3f36',sans,pw-39)
    pair(card.prompt,cx,top+ph*.6,lerp(21,18.8,slim),pw-38,ink)
    const tw=pw-24
    const barY=top+ph+(by-bh*.5-top-ph)*.55
    box(cx-tw*.5,barY-3,tw,6,3,'#32182c',ink,1.6)
    if(remain>0)box(cx-tw*.5,barY-3,tw*remain/w.seconds,6,3,warn?'#ff6780':'#ffc44b')
    const chosen=pick(pressed)
    for(let i=0;i<2;i++) {
      const x=cx+(i?1:-1)*(pw/4+3)
      decreeButton(x,by,pw/2-5,bh,card.choices[i],chosen===i)
    }
  }
  return {resize,draw,tick,tap(p){const side=pick(p);if(side!==-1)choose(side)},key(d){choose(d>0?1:0)}}
}
