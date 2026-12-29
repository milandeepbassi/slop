'use strict'
const caves = [
  ['#111434','#1f1a59','#533691','#416ad0','#312077','#ec7cf4','#8f44df','#45effd','#7e5afb'],
  ['#0e153d','#202976','#3f5cba','#337fc0','#10225b','#9291fa','#6552e6','#4bffed','#4d57f0'],
  ['#220e36','#321346','#672776','#be508a','#431669','#ff8cd5','#b335b0','#7eebfe','#8752fc']
]
function stalactite(x,y,w,h,c) {
  at(x,y,0,w/60,h/100)
  poly([-30,-2,-18,39,-11,44,-8,69,-2,77,0,100,9,60,18,46,24,22,30,-2], c[0])
  poly([30,0,24,22,18,46,9,60,0,100,3,52,12,37,10,24,19,0],c[1])
  poly([-24,1,-15,36,-8,42,-4,61,-10,20,-8,5], c[1])
  poly([24,18,20,34,16,38,12,49,13,38],c[2])
  poly([8,57,0,100,2,73],c[2])
  end()
}
function crystal(x,y,s,a,pink=false) {
  at(x,y,a,s)
  const tint = caves[recipe.theme]
  const base = pink ? tint[6] : tint[8], lit = pink ? tint[5] : tint[7]
  glow(0,-70,72,lit+'46')
  poly([-18,0,-15,-89,4,-117,20,-81,17,-4],
    vert(-117,0,lit,base,'#1e1e62'),'#251350',2)
  poly([-15,-89,4,-117,-3,-78], '#fff7ef')
  poly([4,-117,20,-81,-3,-78], lit)
  poly([-15,-89,-3,-78,-7,-4,-17,-11], vert(-91,-6,lit,base))
  poly([-3,-78,20,-81,17,-4,11,-16,4,-46], '#190c4b57')
  poly([-1,-78,20,-81,12,-73], '#fefaff7e')
  poly([-4,-62,15,-77,12,-61,-7,-46], '#fef3fc33')
  poly([-15,-84,-12,-80,-14,-14], '#ffffff82')
  line([-7,-12,-3,-78,4,-117], '#dbfcff97',1.3)
  line([20,-81,4,-117,-15,-89], '#ffffffa2',1.1)
  end()
}
function toadstool(x,y,s,angle) {
  at(x,y,angle,s)
  glow(0,-25,47,'#60faff48')
  path('M-8 2 C0 -9 -11 -22 -7 -33 L5 -33 C1 -19 6 -8 5 0 Z',vert(-33,0,'#b8ffff','#7566db','#312475'),'#21174d',1.4)
  ellipse(0,-32,21,6.4,'#b4fff5','#1a3580',2)
  path('M-22 -32 C-20 -46 -12 -54 0 -54 C14 -54 20 -40 22 -32 Q0 -25 -22 -32',vert(-54,-29,'#b8ffef','#41f4f3','#1587d5'),'#173375',1.35)
  path('M-19 -34 Q-9 -31 15 -33',null,'#dcfff5',1.7)
  ellipse(-8,-45,4,2.8,'#f2fff4',null,0,-.5)
  dot(8,-41,2.5,'#edffff')
  dot(-14,-38,1.8,'#ceffff')
  end()
}
function nightBloom(x,y,angle,s){
  at(x,y,angle,s)
  path('M0 1 Q-7 -22 2 -38 M2 -2 Q15 -21 2 -34',null,'#17103a',2.1)
  path('M0 -26 Q-17 -33 -16 -44 Q-4 -45 0 -26 M3 -16 Q7 -37 24 -34 Q20 -20 3 -16','#503787','#190f3b',1.3)
  glow(0,9,29,'#ff77d893')
  path('M-11 15 Q-13 3 -2 -5 C2 -8 10 1 9 13 L1 21 Z',vert(-3,20,'#5f3999','#da4aba','#ff968d'),'#4b225c',1.35)
  path('M-11 14 Q-5 8 1 16 Q6 7 9 12 Q3 25 -11 14','#ffe3d4')
  line([-2,14,-1,24],'#ffed9c',1)
  dot(-1,24,2.1,'#ffffc6')
  end()
}
function cavernBackdrop() {
  const c=caves[recipe.theme], r=random(recipe.seed^0xfac8b416)
  const lake=H*.755, cx=mid-25+r()*50
  rect(0,0,W,H,vert(0,H,c[0],c[1],c[2],c[3],c[4]))
  glow(cx,H*.405,H*.335,c[3]+'c4')
  glow(mid,H*.73,H*.34,c[5]+'66')
  // A narrow, lit fissure overhead throws shafts of blue light.
  for(let i=0;i<21;i++){
    const x=67+r()*280,w=6+r()*39
    poly([x,0,x+w,0,x+w-135,lake,x-210,lake],vert(0,lake,c[7]+'3d',c[7]+'15',c[7]+'00'))
  }
  for(let i=0;i<125;i++){
    const x=r()*W,y=H*(.1+r()*.7)
    if(r()<.14) star(x,y,r()*3+1,'#e0cbff9e')
    else dot(x,y,.4+r()*1.2,'#e0f9fe6e')
  }
  if(recipe.landmark===0) {
    // Moonlit opening under the overhang.
    const ox=240,oy=H*.274
    glow(ox,oy,104,'#ffffd46a')
    dot(ox,oy,39,vert(oy-38,oy+38,'#feffd9','#acc9fb'))
    for(let j=0;j<11;j++) {
      const a=r()*TAU,d=30*r()
      dot(ox+d*cos(a),oy+d*sin(a),1.8+r()*5,'#655abf30')
    }
    for(let i=0;i<4;i++){
      at(ox-36+14*i,oy-12+sin(i*1.7)*8,.15*i-.4,.57+.2*sin(i))
      path('M-10 -4 Q-4 -5 0 0 Q5 -4 10 -4 L6 1 Q4 0 2 3 L0 5 L-3 1 L-6 2 Z','#3a326e')
      end()
    }
  }
  // Jagged silhouettes closing in from both sides.
  for(let s of [-1,1]) {
    at(s<0?W:0,0,0,s,1)
    for(let i=0;i<3;i++) {
      const endX=177-i*33
      const ridge=[0,lake]
      for(let x=0;x<endX;x+=10) {
        const y=H*(.48+i*.064+r()*.09)+x*.56
        ridge.push(x,y,x+3,y+21,x+6,y+28)
      }
      fade(.45+i*.22)
      poly([...ridge,endX,lake+4,0,lake+4],c[4-i])
      end()
    }
    for(let i=0;i<8;i++){
      const x=18+i*21
      const h=(.16+r()*.17+max(0,80-x)/410)*H
      stalactite(x,-5,75,h,[c[1],c[4],c[3]])
    }
    at(0,0,0,1,H/785)
    poly([0,0,171,0,156,54,140,72,110,94,97,144,72,163,62,220,43,235,32,333,15,356,0,477],c[0])
    poly([0,114,91,69,54,158,41,158,23,216,0,265],c[1])
    poly([15,319,25,249,53,195,40,236,31,329,11,366],c[4])
    end()
    end()
  }
  for(let i=0;i<13;i++) {
    const x = i*34
    const h = (.08 + r()*.11 + abs(x-mid)/990)*H
    stalactite(x,-6,55+r()*44,h,['#100e30',c[0],c[4]])
  }
  for(let i=0;i<16;i++){
    const x = (i%2?1:-1)*(126+r()*64)+mid
    const y = H*(.15+.22*r())
    const e = i%3 ? c[7] : c[5]
    line([x,0,x,y],e+'54',.75)
    for(let j=0;j<5;j++)dot(x,y-12-j*10,.64+r(),e+'77')
    glow(x,y,12,e+'8c')
    ellipse(x,y,2.3,4.1,e)
    dot(x-.5,y-1,1.2,'#ebffff')
  }
  if(recipe.landmark===2){
    for(let i=0;i<9;i++){
      const x=(i%2?1:-1)*(107+r()*74)+mid,y=H*(.18+r()*.17)
      line([x+17,0,x-9,.44*y,x+8,.71*y,x,y-19],'#190e36',2.8)
      nightBloom(x,y,-.17+r()*.31,.59+r()*.52)
    }
  }
  // A thin waterfall in the distance and reflections in the cave pool.
  rect(0,lake,W,H-lake,vert(lake,H,c[6],c[4],c[0]))
  for(let j=0;j<6;j++){
    const x=cx-17+r()*39, y=lake-56-r()*38
    rect(x,y,1+r()*6,lake-y,vert(y,lake,c[7]+'00',c[7]+'62'))
  }
  glow(cx,lake,113,c[7]+'73')
  for(let j=0;j<153;j++) {
    const x=r()*W,y=lake+r()*(H-lake)
    const k=abs(x-cx)<53
    line([x,y,x+r()*(k?29:42),y],k?choose(r,[c[7]+'9c','#eeffff80']):choose(r,[c[5]+'67','#0b113b59']),.5+r()*2.8)
  }
  for(let s of [-1,1]) {
    at(s<0?W:0,0,0,s,H/785)
    poly([-5,310,25,382,27,466,48,487,66,538,103,549,147,613,146,620,0,637],'#171644')
    poly([-4,425,33,491,59,521,86,548,47,532,33,540,0,510],c[4])
    const left = s===1
    crystal(26,580,left?1.12:.88,left?.08:-.08)
    crystal(38,598,left?.9:1.32,left?.45:.24,true)
    crystal(46,611,left?.87:.63,.73, !left)
    crystal(87,615,left?.45:.59,.4,left)
    poly([-5,577,59,584,110,615,163,627,20,632,0,647],'#0c0c33')
    poly([0,581,59,584,110,615,68,601],c[4])
    poly([0,630,43,621,81,655,127,683,189,691,204,748,204,790,-5,790],'#111034')
    crystal(31,714,left?1.12:.78,.12,true)
    crystal(65,726,left?.79:1.04,.49)
    crystal(89,726,.71,.54, !left)
    crystal(135,724,.46,-.41,true)
    const mushY = left?693:718
    toadstool(96,mushY,.88,-.33)
    toadstool(107,mushY+3,.63,.35)
    toadstool(120,mushY+4,.41,.45)
    poly([-2,671,31,666,72,697,113,690,172,736,198,744,199,792,0,790],'#0a0928')
    poly([0,675,32,669,77,697,60,708,15,691],c[1])
    poly([94,704,113,693,142,719,124,715],c[4])
    toadstool(32,747,left?1.44:1.11,left?-.24:.14)
    toadstool(56,758,left?.83:.68,.41)
    if(!left)toadstool(5,721,1.44,.55)
    end()
  }
  vignette('#05001a77')
  drawGrain(.34)
}
function batWing() {
  path('M13 -4 C30 -19 49 -36 73 -29 C62 -20 64 -10 70 -1 C56 -5 51 3 51 13 Q34 6 29 24 L12 13 Z',vert(-31,24,'#9357c3','#5c3c8e','#2b255f'),'#140d3d',3.6)
  path('M18 8 Q37 -22 69 -28 Q52 -6 50 10 Q36 2 29 20 Z',vert(-20,24,'#de67bc','#aa4b9f','#5a387a'))
  path('M65 -24 Q56 -11 54 5 Q57 -5 67 -3 Q60 -11 65 -24', '#c152ad')
  path('M22 -9 Q45 -31 71 -29 M20 -5 Q42 -19 67 -28',null,'#c68af9',1.9)
  path('M35 -10 Q30 1 29 20 M42 -11 Q47 -5 50 11 M40 -16 Q56 -22 69 -28',null,'#402365',2.1)
  path('M39 -8 Q36 1 34 4 Q36 -1 42 -4 M56 -17 L49 -9 L53 -5 Z','#ed96d58c')
  path('M28 12 Q33 -4 42 -10 M43 -13 Q51 -22 67 -27',null,'#eba2d3ae',1)
  star(57,-10,2.2,'#fff3bb')
}
function batFace() {
  for(let side of [-1,1]){
    at(0,0,0,side,1)
    path('M10 -17 Q22 -38 33 -44 C39 -44 42 -13 27 -3 L22 -6 Z',vert(-43,-10,'#ac78de','#644496','#412969'),'#130e39',3)
    path('M16 -16 Q26 -34 33 -38 Q35 -20 26 -9 Z',vert(-38,-9,'#ffbad3','#fc719f','#842866'),'#612c72',1.7)
    path('M24 -22 Q29 -30 32 -31 L29 -22 L30 -19 L25 -14 Z','#ffced9')
    path('M7 12 Q19 15 15 27 Q8 31 4 24', '#60366e','#191036',2.7)
    ellipse(9,26,4,2.2,'#f793bd')
    end()
  }
  ellipse(0,11,22,19,radial(-3,8,24,'#f7c1f6','#8144a6','#392961'),'#170f3f',2.8)
  ellipse(0,18,13.5,10.6,'#ffb9df')
  const fur=[['#b88efe','#8050bc','#40316e'],['#b8d7ff','#6185cf','#392977'],['#ffb3e8','#bb6dcd','#562968']][recipe.theme]
  path('M-31 -4 C-29 -22 -17 -24 -8 -25 L-13 -31 Q-3 -29 2 -26 Q2 -30 10 -32 L8 -26 Q18 -27 26 -18 Q34 -10 31 -1 L34 0 L30 5 L32 7 Q23 22 0 21 Q-22 20 -32 7 L-30 4 L-34 0 Z',radial(-4,-18,40,...fur),'#180e3b',2.9)
  path('M-27 -7 Q-22 -20 -12 -18 Q-5 -18 0 -12 C10 -23 28 -18 28 0 Q28 16 0 18 C-16 17 -32 9 -27 -7',vert(-18,18,'#643b8e','#3c265b'))
  path('M-18 9 Q-12 0 -4 2 Q0 5 5 2 Q15 1 18 9 Q12 17 0 17 Q-12 17 -18 9','#f1a7d4')
  path('M-8 8 Q0 17 8 8 Q0 11 -8 8', '#4d183e','#371331',1)
  poly([-7,9,-3,10,-5,14],'#fff9e1')
  poly([7,9,3,10,5,14],'#fff9e1')
  path('M0 8 Q-10 2 -5 0 Q-2 -1 0 1 Q2 -1 5 0 Q10 2 0 8','#ff6594','#491747',1.2)
  ellipse(-2,1.6,2,1.1,'#ffe7ea')
  path('M-9 -21 Q-4 -25 5 -22 M-16 -21 L-12 -22 M3 -27 L7 -29',null,'#e2b8ff',1.9)
  for(let side of [-1,1]) {
    at(0,0,0,side,1)
    ellipse(21,6,5,2.6,'#ef7eae',null,0,-.15)
    dot(23,5,1,'#ffcad2')
    dot(19,6,.8,'#ffcad2')
    end()
  }
}
function batEyes() {
  for(let side of [-1,1]){
    at(0,0,0,side,1)
    ellipse(14,-4,9.5,10.3,'#efd4ff','#271037',1.3)
    ellipse(13,-4,8.5,9.4,vert(-14,6,'#151330','#0a0824','#4c4698'))
    path('M7 -1 Q11 5 18 1',null,'#b5afff',1.3)
    dot(11,-8,3.7,'#fff')
    dot(17,-3,1.9,'#fbffef')
    star(17,-9,2.2,'#f2c9fe')
    end()
  }
}
function tinyMoth(gold) {
  const tips=gold?'#ff9545':'#74bbff', core=gold?'#fff67e':'#92fff5', edge=gold?'#a34823':'#275897'
  path('M0 -1 Q-9 -18 -22 -14 C-26 -7 -17 4 -8 3 C-18 4 -17 14 -10 12 Q-9 16 -14 19 Q-6 20 -4 10 Q0 7 0 4 Z',linear(-20,-10,-1,10,tips,core,'#fffdec'),edge,1.8)
  path('M-21 -11 Q-17 -4 -15 -3 L-16 -8 L-12 -5 L-13 -10 Z','#fff2c8')
  path('M-4 -2 L-13 -10 M-1 2 L-10 1 M-3 4 L-9 9',null,edge+'bb',1.1)
  dot(-12,-4,3.1,edge)
  dot(-12,-4,1.6,'#fff6e3')
  dot(-9,8,1.9,tips)
}
function buildCave() {
  bg=bake(W,H,cavernBackdrop)
  const r=random(recipe.seed ^ 0x334f6e52)
  atlas={
    bat:bake(90,86,()=>{g.translate(45,50);batFace()},3),
    wing:bake(88,84,()=>{g.translate(5,42);batWing()},3),
    eyes:bake(56,38,()=>{g.translate(28,20);batEyes()},3),
    moth:[false,true].map(gold=>bake(32,44,()=>{g.translate(28,20);tinyMoth(gold)},2.6)),
    lights:[]
  }
  for(let j=0;j<53;j++) atlas.lights.push({ x:r()*W, y:r(), phase:r()*TAU, s:r()*1.7+.25 })
}
function caveLights() {
  g.drawImage(bg,0,0,W,H)
  for(const p of atlas.lights) {
    const x=p.x+sin(time*.9+p.phase)*12, y=mod(p.y*H-time*(4+p.s*4),H)
    fade(.68+.3*cos(p.phase+time*2))
    dot(x,y,p.s,'#d3fbff')
    if(p.s>1.32) {
      glow(x,y,p.s*6,'#65edff88')
      star(x,y,p.s*2,'#fffcd4')
    }
    end()
  }
  for(let j=0;j<12;j++){
    const x=mid+cos(j*17+time*.3)*64, y=H*(.758+j*.008)
    const w=7+sin(time*2+j)*5
    line([x-w,y,x+w,y],'#a0eeff7c',1.1)
  }
}
function drawBat(x,y,s,tilt,hit) {
  at(x,y+sin(time*3.7)*3,tilt,s)
  const flight=sin(time*8)
  for(const side of [-1,1]){
    at(0,3,0,side,1)
    at(19,0,.27*flight)
    stamp(atlas.wing,88,84,20,0,0,.98,.86-.13*flight)
    end()
    end()
  }
  at(0,2*flight,-tilt*.35)
  stamp(atlas.bat,90,86,0,-7)
  if (hit || mod(time,4.3) > 4.17) {
    path('M-21 -2 Q-14 -13 -7 -2 M7 -2 Q14 -13 21 -2',null,'#1b1038',3.3)
  } else stamp(atlas.eyes,56,38,0,-1)
  end()
  end()
}
function moth(x,y,s,a,phase,gold,lit) {
  at(x,y,a,s)
  const c=gold?'#ffdc51':'#7cffff'
  glow(0,0,lit?36:26,c+(lit?'fa':'ab'))
  if(lit) {
    dot(0,0,19,null,'#fffbdf99',1.25)
    star(18,-12,5.7,'#fffde1')
  }
  const flutter = .85+.16*sin(time*13+phase)
  for(let side of [-1,1]){
    at(0,0,0,side*flutter,1)
    stamp(atlas.moth[gold?1:0],32,44,-12,2)
    path('M0 -3 Q0 -12 -6 -14',null,gold?'#ffea9f':'#c2fffb',1.3)
    end()
  }
  ellipse(0,2,2.9,8,gold?'#a13236':'#2c336d',c,1.4)
  dot(0,-4,3.8, gold?'#fff6a6':'#e9ffff')
  end()
}
function sonar(x,y,r,matched) {
  dot(x,y,r,radial(x,y,r,'#4735a100','#76c4fd08','#7deeff1c'),matched?'#ffe97430':'#67cfff30',14)
  dot(x,y,r,null,matched?'#ffe36dcc':'#66edffb6',5.8)
  dot(x,y,r,null,matched?'#fffbd4':'#eaffff',2.5)
  g.setLineDash([1.2,6])
  g.lineDashOffset=time*10
  dot(x,y,r+8,null,matched?'#fff6b5bd':'#abfbfbc3',1.6)
  g.setLineDash([])
  for(let i=0;i<3;i++){
    const a=time*1.25+i*TAU/3
    star(x+r*cos(a),y+r*sin(a),6.4,'#f6ffff',a)
  }
}
