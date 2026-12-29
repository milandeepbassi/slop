'use strict'
// A screen-printed alpine postcard, with cut-paper peaks and two moving
// foreground planes. All illustrations are authored in logical pixels.
const alpineColor = [
  ['#10669c','#52cde8','#ffe8bc','#ff9654','#98acc4','#5a80a7','#416297','#245581','#144569','#11345c','#0e2744'],
  ['#685699','#f8a587','#ffe0a4','#ffdf6e','#e78978','#a56581','#794d73','#61406c','#442f61','#2b2c59','#241d43'],
  ['#075883','#38a7cf','#c9f6ea','#ffbe52','#72a9b3','#4e8aa0','#31667c','#176277','#1b4d60','#123855','#0b243f']
]
function cloudCut(x, y, s, color, shade) {
  at(x, y, 0, s)
  path('M-101 7 L-68 4 Q-65 -4 -51 -3 Q-39 -16 -19 -11 C-12 -32 20 -41 34 -10 Q53 -13 56 0 Q70 -3 74 5 L101 8 L-34 10 Z', color)
  path('M-45 7 L-33 3 L-25 3 Q-17 -4 1 -2 C13 -7 23 -8 33 1 L45 1 L41 5 L84 8 L-10 10 Z', shade)
  line([-18,14,54,14], color, 1.8)
  line([-57,13,-35,13], color, .9)
  end()
}
function snowyPeak(r, x, y, w, h, face, shade, ice, snow) {
  at(x, y, 0, w / 100, h / 100)
  const left = [0,0,-7,8,-10,9,-22,24,-24,22,-30,31,-33,31,-37,37,-44,42,-47,41,-58,53,-61,52,-69,62,-75,63,-85,77,-100,88,-110,102]
  const right = [0,0,6,3,16,18,21,21,26,28,32,26,43,39,48,41,65,56,68,55,79,66,84,69,105,90,114,102]
  poly([...left,26,102,12,86,3,75,4,64,-8,58,4,41,-5,28,-1,24,-4,19], face)
  poly([...right,25,103,11,86,2,77,3,64,-9,58,3,41,-6,28,-2,24,-5,19,-1,0], shade)
  poly([...left.slice(0,26),-43,45,-44,43,-38,40,-33,34,-34,40,-29,35,-37,48,-22,35,-26,41,-13,28,-15,34,-8,28,-10,35,-6,33,-4,40,1,41,-6,28,-2,24,-5,19], snow)
  poly([...right.slice(0,22),54,51,42,43,39,45,31,34,32,41,24,34,18,34,14,27,12,33,4,23,7,34,-4,20], ice)
  poly([0,0,7,7,19,24,11,15,15,23,4,12,5,19,-3,9], snow)
  poly([32,26,43,39,35,33,32,35,27,31,24,34,23,29], snow)
  poly([-68,61,-54,50,-44,43,-58,62,-58,58,-65,64], snow)
  poly([-6,35,-23,64,-9,49,-16,62,0,42], ice)
  poly([-11,16,-15,24,-22,32,-17,22,-23,26], face)
  poly([7,36,15,45,22,63,12,52,3,40], face)
  poly([23,36,44,60,29,48,31,54,20,44], face)
  poly([14,62,38,81,36,84,17,73], face)
  poly([-40,53,-60,77,-37,57,-45,63], shade)
  for (let i = 0; i < 34; i++) {
    const sign = i % 2 ? 1 : -1
    const px = (r()*41+3)*sign, py = abs(px)*.62 + r()*36 + 20
    const size = r()*8+1
    fade(.3+r()*.35)
    poly([px,py,px+size*sign,py+size*1.29,px+sign*2,py+size*.66], i%2 ? face : ice)
    end()
  }
  end()
}
function fir(x, y, h, dark, lit) {
  at(x, y, 0, h / 100)
  poly([-1.8,0,0,-92,1.8,0], dark)
  for (let i = 0; i < 8; i++) {
    const t = i * 9.3 - 102, s = 5 + i * 1.63
    poly([0,t,-s*.62,t+12,-s*.35,t+11,-s,t+21,-s*.55,t+20,-s*.63,t+23,0,t+20,s*.86,t+23,s*.55,t+19,s,t+20,s*.4,t+10,s*.52,t+10], dark)
    if (lit) poly([0,t,-s*.62,t+12,-s*.33,t+10,-s,t+21,-s*.5,t+18,0,t+12], lit)
  }
  end()
}
function chalet(x, y, s, sign) {
  at(x, y, 0, s * sign, s)
  rect(4,-24,3,10,'#ab4b38')
  poly([-16,0,-16,-11,-7,-21,4,-10,4,0], '#fff4d1')
  rect(3,-11,17,11,'#df966b')
  poly([-7,-21,11,-21,22,-11,2,-11], '#b33634')
  line([-18,-10,-7,-22,3,-11,21,-11], '#692d3c', 1.5)
  line([-18,-11,-7,-23,11,-23,22,-12], '#ffefcc', 1.5)
  rect(-13,-10,4,5,'#593350')
  rect(-6,-7,4,7,'#8d3b35')
  for (let i=0;i<3;i++) rect(5+5*i,-9,3,4,'#5c3b4e')
  end()
}
function tower(x,y,s){
  at(x,y,0,s)
  rect(-8,-38,18,39,'#ffe6b5')
  rect(2,-38,8,39,'#dc9a67')
  for(let j=0;j<2;j++){
    box(-5,-31+j*14,4,8,2,'#4f3247')
    box(4,-31+j*14,2.6,7,1.4,'#91474a')
  }
  poly([-11,-36,0,-62,13,-36],'#b64239','#742f40',.8)
  poly([0,-62,2,-37,12,-37],'#7b2e43')
  line([-11,-35,12,-35],'#fff2bd',1.5)
  line([0,-61,0,-72],'#6d3340',.9)
  poly([0,-72,-13,-69,0,-66],'#f1552d')
  end()
}
function alpineCastle(x,y,scale){
  at(x,y,0,scale)
  tower(-21,-6,.84)
  tower(12,-4,1.12)
  rect(-24,-28,47,28,'#fbd49e')
  for(let i=0;i<7;i++)rect(-24+i*7,-31,4,5,'#fbd49e')
  rect(11,-28,11,28,'#cc815c')
  for(let k=0;k<5;k++)box(-18+k*7,-23,3,6,1.5,'#6c3f42')
  box(-7,-13,10,21,5,'#813f3f')
  tower(26,3,.79)
  tower(-30,3,.69)
  end()
}
function windmill(x,y,a) {
  at(x,y,0,.86)
  poly([-18,0,-11,-39,11,-39,18,0],'#ffe5bb','#76384a',1.1)
  poly([10,-36,17,-1,6,-1,4,-36],'#ca7254')
  box(-4,-12,8,12,3,'#703043')
  box(-4,-25,7,7,1.5,'#703043')
  path('M-13 -36 Q-12 -46 0 -52 Q12 -46 13 -36 Z','#b2373c','#7c3245',1)
  for(let i=0;i<4;i++){
    at(0,-39,a+i*PI/2)
    line([0,-2,0,-32],'#6d3545',2.5)
    poly([-7,-7,-9,-30,-2,-35,-2,-11],'#ffeeca','#74384d',1)
    line([-8,-22,-3,-25],'#e74f38',2)
    end()
  }
  dot(0,-39,3.7,'#e93732','#68263c',1.5)
  end()
}
function wildflowers(r,side) {
  at(side<0?W:0,H,0,side,1)
  for(let j=0;j<31;j++){
    const x=r()*137,h=(125-x*.75)*(.32+r()*.68),a=r()*.97-.32
    at(x,6,a)
    const leaf=choose(r,['#1a4a46','#326453','#406954','#0b2c39'])
    path('M0 0 Q-20 -26 -2 -83 Q-2 -22 4 0','#112f3e')
    line([0,0,0,-h],leaf,1.8)
    for(let k=0;k<3;k++){
      at(0,-h*(.22+k*.22),0,k%2?-1:1,1)
      path('M0 0 Q8 0 13 -14 Q1 -11 0 0',leaf)
      end()
    }
    if(j%2===0){
      const petal=choose(r,['#ffe6b3','#ff7042','#f24939','#ffc554'])
      at(0,-h,r()*TAU,.42+.68*r())
      for(let i=0;i<6;i++){
        at(0,0,i*TAU/6)
        ellipse(0,-5,2.8,4.9,petal)
        end()
      }
      dot(0,0,3,'#9d3b2b')
      dot(-.4,-1,1.9,'#ffe481')
      end()
    }
    end()
  }
  end()
}
function gondola(x, y, s) {
  at(x, y, -.085, s)
  line([-5,-1,7,-1], '#152338', 2)
  line([0,0,-4,11,0,14,0,19], '#243252', 2)
  box(-18,17,36,27,7,'#d83230','#531f37',1.6)
  box(-17,18,34,14,4,'#ffdfab')
  for (let i=0;i<4;i++) {
    box(-15+i*8,20,6.2,10,1.7,vert(20,30,'#2e4165','#68c0d4'))
    line([-14+i*8,23,-11+i*8,21], '#d5f4ef', .8)
  }
  box(-16,14,32,4,2,'#fe543a','#64273d',1.2)
  rect(-17,34,34,2,'#ffedc0')
  line([-15,39,-11,41,6,41], '#ff7652',1.5)
  end()
}
function balloon() {
  path('M-16 -9 L-5 18 L5 18 L16 -9 Z', null,'#592846',1.5)
  path('M-5 12 C-6 5 -25 -6 -25 -23 A25 25 0 0 1 25 -23 C25 -5 7 4 5 12 Z', '#d73836','#913042',1)
  path('M-3 11 C-5 4 -17 -7 -17 -24 Q-17 -43 0 -48 Q17 -43 17 -24 C17 -7 5 4 3 11 Z','#ffefd0')
  path('M-1 11 C-2 3 -6 -8 -6 -24 Q-6 -40 0 -48 Q6 -40 6 -24 C6 -8 2 3 1 11 Z','#f15538')
  path('M24 -30 Q29 -16 14 -2 L5 12 L-4 12 L-10 3 Q17 -3 24 -30','#92253550')
  path('M-21 -31 Q-16 -43 -6 -44',null,'#ffbd91',2)
  poly([-5,16,5,16,4,24,-4,24],'#692e32')
  line([-5,18,4,18],'#ffad52',2)
}
function alpsBackdrop() {
  const r = random(recipe.seed ^ 0xaca44181), col = alpineColor[recipe.theme]
  const sy = H*(.343 + r()*.038), sx = 238+r()*43, sun = min(85,H*.116)
  rect(0,0,W,H,vert(0,H*.58,col[0],col[1],col[2]))
  glow(sx,sy,175,'#ffec9b87')
  for (let i=0; i<29; i++) {
    at(sx,sy,i*TAU/29)
    poly([0,-sun, -13,-257,15,-244], '#fff9dd15')
    end()
  }
  dot(sx,sy,sun+12,null,'#fffbd378',1)
  dot(sx,sy,sun+6,null,'#fffbd378',1)
  dot(sx,sy,sun,vert(sy-sun,sy+sun,'#ffe196',col[3],col[3]))
  for (let j=0;j<8;j++){
    const y = sy+14+j*9
    const d = sqrt(max(0,sun**2-(y-sy)**2))
    line([sx-d,y,sx+d,y],'#ffe7bc7c',.4+j*.46)
  }
  cloudCut(26,sy-30,1.19,'#fff4d9','#f7dbbf')
  cloudCut(372,sy-6,.94,'#fff0d2','#ffd7ac')
  cloudCut(182,sy+16,.67,'#fff5d9','#ffd6ab')
  cloudCut(28,sy+11,.67,'#fff6db','#ffdcba')
  for (let i=0;i<11;i++) {
    const x=r()*390, y=sy-98+r()*137
    line([x,y,x+6+r()*56,y],'#fff5dcad',1+r()*2)
  }
  // Four layers of ranges climb across the valley.
  rect(0,H*.55,W,H*.45,col[4])
  for (let i=0;i<6;i++) snowyPeak(r,i*86-14,sy+(r()*.06+.044)*H,135,170,col[4],col[5],'#d3e1e5','#ffeccf')
  const peakX = 94 + r()*48
  snowyPeak(r,321,sy+16,168,H*.259,col[5],col[6],'#b5deed','#fff2d6')
  snowyPeak(r,peakX,sy-19,187,H*.304,col[5],col[6],'#bde1f1','#fff8de')
  snowyPeak(r,-18,sy+57,155,H*.252,col[6],col[7],'#97ccde','#ffe5c5')
  const lake = H*.651
  rect(0,lake,W,H-lake,vert(lake,H*.88,'#85d0d5','#328898'))
  for (let i=0;i<93;i++) {
    const x=r()*390, y=lake+r()*H*.14
    line([x,y,x+2+r()*35,y],r()<.5?'#fff6c475':'#28619566',.65+r()*1.8)
  }
  for(let j=0;j<3;j++) {
    const left = j%2===0
    const curve = x => H * (.63 + .079*j - .1 * (1-x/350)**2) + 9*sin(x*.027 + j*5) + (x>230 ? (x-230)*.153 : 0)
    at(left?0:W,0,0,left?1:-1,1)
    const hill = []
    for(let x=-3;x<=356;x+=5) {
      const y=curve(x)
      hill.push(x,y)
      fir(x,y+2,(6+r()*15)*(1+.3*j),col[7+j])
    }
    poly([...hill,301,curve(352)+3,-12,H*(.68+j*.1)],col[7+j])
    if (j===1) {
      poly([0,curve(0),95,curve(95)-4,178,curve(178)+2,205,curve(204)+7,72,curve(94)+14,0,curve(52)+17],'#e4af60')
      for(let k=0;k<5;k++) {
        const x=31+k*31
        chalet(x,curve(x)+2,.56+r()*.37,r()<.5?-1:1)
      }
      if(recipe.landmark===0)tower(80,curve(80)+1,.62)
      if(recipe.landmark===1)alpineCastle(107,curve(107),.82)
      for(let k=0;k<9;k++) {
        const x=r()*178
        fir(x,curve(x)+21,21+r()*17,col[8])
      }
    }
    end()
  }
  const base = H*.82
  for (let i=0;i<2;i++) line([-3,base+i*2,W+3,base-87+i*2],'#233351',1.25)
  poly([0,base+13,103,base+32,205,base+85,390,base-13,390,H+4,0,H+4],col[9])
  for(let i=0;i<102;i++) {
    const x = r()*W
    fir(x,base+138-abs(x-184)*.27,46+r()*63,col[9])
  }
  for(let i=0;i<12;i++) {
    const x=r()*W
    fir(x,H+44,(.09+r()*.11)*H + abs(x-165)*.29,col[10],col[9])
  }
  fir(2,base+60,146,col[9],col[8])
  fir(378,base+62,195,col[9],col[8])
  fir(354,base+79,134,col[10],col[9])
  wildflowers(r,-1)
  wildflowers(r,1)
  vignette('#210c343b')
  drawGrain(.57)
}

function postPlane() {
  // The fold underneath, the far wing, then a brightly lit front wing.
  path('M-54 -25 L57 -5 L-25 27 L-20 11 L-49 10 L-28 -1 Z', '#fcf4cc','#542942',3)
  poly([-54,-25,57,-5,-17,-1], vert(-25,0,'#fff4c4','#fffdf3'))
  poly([-54,-25,-18,-2,-21,11,-31,11], '#97cbea')
  poly([-28,1,-25,27,57,-5], '#315587')
  poly([-25,27,-8,10,57,-5], '#5798c2')
  poly([-49,10,-12,-5,57,-5,-21,14], vert(-5,15,'#fdfefa','#fff0c9'))
  poly([-49,10,-21,14,57,-5,-9,13], '#f7c474')
  poly([-49,-24,-42,-22,-15,-4,-22,-3], '#f14832')
  poly([-36,-21,-31,-20,-8,-5,-13,-5], '#2664a0')
  poly([-40,7,-31,3,-7,12,-16,14], '#f04732')
  poly([-26,1,-21,-1,1,9,-4,11], '#2365a0')
  line([-47,10,-12,-5,54,-5], '#fffdf0',1.5)
  line([-30,2,-12,-5,55,-5], '#81394a',.68)
  line([-49,10,-20,15,-25,27], '#542942',1.15)
  line([-23,23,2,9], '#21446a',1)
  line([-17,-12,24,-7], '#d9b47c',.64)
  line([-16,15,55,-5], '#442139',1.2)
  // A round stamp and a tiny heart printed across the fold.
  at(5,1,-.105,1,.68)
  dot(0,0,7,'#f23d2c','#a61e33',1)
  dot(0,0,5.5,null,'#ff8462',.84)
  path('M0 4 C-10 -3 -3 -6 0 -3 C3 -6 10 -3 0 4','#ffed9d')
  end()
}
function postEnvelope(gold) {
  box(-19,-13,38,26,3,gold?'#ffbd1c':'#fff9df','#4e2949',2.4)
  poly([-18,-9,-3,1,-18,11], gold?'#f39922':'#add3df')
  poly([18,-9,3,0,18,11], gold?'#f39922':'#add3df')
  path('M-18 10 L-2 -2 Q0 -3 2 -2 L18 10 L18 11 L-18 11 Z',gold?'#ffdc49':'#fff5d3','#bc7756',.75)
  path('M-18 -11 L-2 2 Q0 3 2 2 L18 -11 Z',gold?'#fff171':'#fffdf2','#b2734a',1)
  line([-15,-11,15,-11], '#fffbd1',1.5)
  dot(0,2,5.6,'#912f39')
  dot(0,1,5.2,'#ed3727')
  path('M0 4 C-6 -.5 -2 -3 0 -1 C2 -3 6 -.5 0 4','#fff1ad')
}
function buildAlps() {
  bg = bake(W,H,alpsBackdrop)
  atlas = {
    plane:bake(122,62,()=>{g.translate(61,31);postPlane()},2.5),
    balloon:bake(56,78,()=>{g.translate(28,51);balloon()},2),
    clouds:bake(210,64,()=>{cloudCut(105,40,1,'#fff7df','#ffd7be')},1.6)
  }
}
function alpsSky(distance) {
  g.drawImage(bg,0,0,W,H)
  for (let i=0;i<2;i++) {
    const x=mod((i===0?471:161)-distance*(.04+i*.048)-time*(i+2)+130,670)-130
    fade(.75)
    stamp(atlas.clouds,210,64,x,H*(i===0?.252:.195),0,i===0?.96:.53)
    end()
  }
  for(let i=0;i<2;i++) {
    const x=mod((i===0?271:43)-distance*(.162+i*.075)+42,539)-42
    const y=H*(i===0?.228:.325)+sin(time*1.2+i)*7
    stamp(atlas.balloon,56,78,x,y,.037*sin(time+i),i===0?.83:.47)
  }
  for(let i=0;i<4;i++) {
    at(mod(76+i*17+time*12-distance*.2,484)-52,H*.23+sin(i*1.3+1)*13,0,.65+i*.045)
    const flap = 4+4*sin(time*6+i*.8)
    g.beginPath()
    g.moveTo(-8,-flap);g.quadraticCurveTo(-1,-3,0,0);g.quadraticCurveTo(1,-3,8,-flap)
    ink(null,'#304669',1.8)
    end()
  }
  if(recipe.landmark===2)windmill(277,H*.653,-.31+time*.55)
  for(let i=0;i<2;i++){
    const x=mod(283*i+177-distance*.22,566)-34
    gondola(x,H*.82-87*(x+3)/396,.76)
  }
}
function hoop(x,y,r,isGold,idx) {
  glow(x,y,72,isGold?'#ffca20ee':'#ffffd998')
  at(x,y,.09)
  const rx=r*.44
  ellipse(0,0,rx,r,isGold?'#fffbb245':'#daffff37','#532641',14)
  ellipse(0,0,rx,r,null,isGold?'#fff7af':'#fff9e5',10.5)
  g.setLineDash([r*.252,r*.245])
  g.lineDashOffset = .6*r
  ellipse(0,0,rx,r,null,isGold?'#ff9c0b':'#f24636',9.9)
  g.setLineDash([])
  ellipse(-1.15,-.6,rx+2.2,r+2.2,null,'#fffde690',1.6)
  end()
  at(x,y,-.1+sin(time*3+idx)*.07,1.04)
  postEnvelope(isGold)
  end()
  for (let i=0; i<3; i++) {
    const a = i*2.1 + idx
    star(x+cos(a)*27,y+sin(a)*r*.72,3.7+3.6*sin(time*4+a),'#fffbd2')
  }
}
function flyPlane(x,y,tilt,s=1) {
  at(x,y,tilt,s)
  for(let i=0;i<2;i++) {
    const d = -14 + i*21
    const tail = []
    for(let j=0;j<=24;j++){
      const t=j/24, v=sin(7*t-7*time+i*.45)*4.4*t
      tail.push(-32-91*t,d+v+6*t)
    }
    line(tail,linear(-117,0,-30,0,'#ffffff00','#fff5da','#fff9f2'),i===1?4:2.5)
  }
  stamp(atlas.plane,122,62,0,0)
  end()
}
