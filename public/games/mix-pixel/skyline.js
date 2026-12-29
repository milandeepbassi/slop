// Rooftop express. The vertical physics and all collision tests operate in
// flight-space units. The skyline, hanging bills and trams scroll separately.
Pixel.register(0,(p,b)=>{
  'use strict'
  const {W,S,INK,PAPER,GOLD,PINK,round,abs,min,max,floor,sin,cos,PI,clamp,lerp,range,random,
    sheet,blit,transformed,alpha,clip,box,dot,beveled,line,oval,disk,poly,gradient,glow,sprite,shine,
    text,heart,ping,burst,pop,hud,cue,hurt,finish}=p
  const skyColors=[
    ['#30205d','#874295','#ef6578','#ffab60','#ffe086','#fea66a'],
    ['#10123d','#212361','#393497','#7357bc','#f778be','#ffaab2'],
    ['#54368f','#8663b5','#e279b2','#ff9ca4','#ffd1a6','#ffa4a8'],
    ['#163d7e','#1d80bd','#3ac4da','#70e8dd','#ffe5a0','#fda06d']
  ][b.world]
  const [sun,rim,cloud,under,haze,far,shadow,mid,light,neon]=[
    ['#fff5a5','#fff6bb','#ffbd72','#f58779','#ff9772','#de6b74','#b0436f','#673064','#ffcd79','#ff5378'],
    ['#fffbd4','#b5f3ff','#8972cf','#4f48a6','#bc7bcb','#755bbb','#483590','#2c2462','#72ebff','#ff5ae7'],
    ['#fff8dc','#fff2ce','#ffcfcc','#ff98ae','#f7909f','#c56794','#9d5184','#522855','#ffdfaf','#fd7ab7'],
    ['#fffbd8','#fff9da','#fff2cf','#b3dcde','#69bac7','#498da9','#365a88','#2b346d','#ffcb6c','#61f7db']
  ][b.world]
  const teal='#44f7f0', white='#fff6d6', tar='#281638', red='#ff3b50'
  const cat=sprite([
    '.....kkk...........kkk....',
    '....kbbbk....kkkkkkbbk....',
    '....kbttbkkkkbccccctbk....',
    '....kbwtgttcccwwwtttbk....',
    '....kbwtccccwwtttccbbbk...',
    '...kbwtcccttttccckkkkkkk..',
    '..kbttcccccbbkkkkbbbaabk..',
    '.kbtttcccbkkkbaaaaooyyabk.',
    '.kbtcccckkbaoyyyyyywwwyak.',
    '.kbtccbkkaoyyyyyyyyyyyyak.',
    '.kbccbkkaayyyyyyyyyyyyyyk.',
    'kkbbkkkkyyykkkyyyyykkkyyk.',
    'kbttttbkoyykwkkyyyykwkkyk.',
    'ktwwwtckoyykkkkyyyykkkkyk.',
    'ktwtttckoaaykkyywwwykkyyk.',
    'ktctccbkoyprrwwwwkkwwrrpk.',
    'kbbccbbkboywwwwwbwwbwwwwk.',
    '.kkkkkkkbbywwwwwwbbwwwwk..',
    '....kkbbbaoowwwwwwwwwwk...',
    '......kkkaaaoowwwwwwkk....',
    '........kkkkkkkkkkkk......'
  ],{k:INK,b:'#392053',a:'#ae4236',o:'#f88828',y:'#ffcd4d',w:white,t:'#8dfff1',c:'#1ac1d4',g:'#3077ac',p:'#ff8138',r:'#ff7663'})
  const ear=sprite([
    '...kk.....','..kyyk....','..kyyyk...','.kypyyyk..','.kyppyyyk.',
    '.kypppooyk','kypppoyyyk','kyooyyyook','.koooookk.','..kkkkk...'
  ],{k:INK,y:'#ffd050',o:'#f2852a',p:'#ff7965'})
  const jacket=sprite([
    '......kkkkkkkkk......',
    '....kkrrrppppprkk....',
    '...krppppppwpppprk...',
    '...krrrrrrrrrrrrkk...',
    '..kbbgggkkkggkkbk....',
    '.kbccbgktwtkgkggbk...',
    '.kbwcbgkttckgkbktkk..',
    'kbttcbgbccbbbgkoyywk.',
    'kbbcbgbbbbgggkkywwwk.',
    '.kbbyykggbbbkbbkkk...',
    '.kkywwykkkkkkooyyk...',
    '..kywwwk...kyywwwk...',
    '..kkkkkk...kkkkkkk...'
  ],{k:INK,b:'#383067',r:'#9d1b54',p:'#ff385b',g:'#2e81ba',t:'#87f6f8',c:'#17b5cc',w:white,y:'#ffc151',o:'#eb7631'})
  const board=sprite([
    '..............................kkk',
    '...kkkkkkkkkkkkkkkkkkkkkkkkkkkwwk',
    '..kttttttttttttttttttttttttttcbk.',
    '.kbbbbbbbbbbbbbbbbbbbbbbbbbbbk...',
    'kwwwwkkkwpppppppppppppkkgkkk.....',
    'kcctcckkrppwwwwwwwwppkkk.........',
    'kbbccckkkkkkkkkkkkkkk............',
    '.kkkkk...........................'
  ],{k:INK,b:'#493673',t:'#74ffed',g:'#a7f6ff',c:'#3186cf',r:'#ea2d4b',p:'#ff4985',w:white})
  const fish=sprite([
    '......kkk......',
    'kk..kkyykkkk...',
    'kykkgyywwwyyk..',
    'kwygyywwyyyyyk.',
    'kyyygyyyyyykyk.',
    '.kyyggyywyykyyk',
    'kyygyagyywwyyk.',
    'kyk.kaggggggk..',
    'kk...kkyykkk...',
    '.......kk......'
  ],{k:'#411746',g:'#f79a14',y:'#ffe34e',a:'#c25222',w:'#fffdd3'})
  const star=sprite([
    '....kkk....','....kyk....','...kwyyk...','kkkwwyykkk.',
    'kywyyyyyyyk','.kyyyyyyyk.','..kgyyygk..','..kyyyygk..','.kgygkgygk.','.kygk.kggk.','.kkk...kkk.'
  ],{k:'#5a1650',g:'#ff9222',y:GOLD,w:PAPER})
  const fishSign=sprite([
    '.......kkk....','......kwwkk...','kk..kkwpppwkk.','kwkkwpppwwppwk',
    'kpwppppwwpppwk','kwppppwwppkwpk','kpwppwwpppppwk','kwkkwpppppwwk.','kk..kkwwwwkk..','......kkkk....'
  ],{k:'#690f55',p:neon,w:white})
  const bowl=sprite([
    '..w...w...w...', '...w.w...w....','..w...w...w...','...w...w...w..',
    '..............','..yywwyywwyy..','.ywwyywwyywwy.','wwwwwwwwwwwwww',
    '.pppppppppppp.','.pwwwwwwwwwwp.','..pppppppppp..','...pppppppp...','....wwwwww....'
  ],{w:white,y:'#ffc35d',p:neon})
  const paw=sprite([
    '...ww..ww...', '..www..www..','..www..www..','ww........ww','www..ww..www',
    'www.wwww.www','...wwwwww...','..wwwwwwww..','.wwwwwwwwww.','.wwwwwwwwww.','..ww....ww..'
  ],{w:white})
  const riderX=45
  let ceiling,span,horizon,sky,distant,towers,streets,rail,stars,petals,signs
  let travel=0,alt=.5,vy=0,pressed=false,pulse=0,chain=0,grace=0
  const route=b.gates.map(a=>({...a,got:[false,false],passed:false}))

  function cloudBank(x,y,w,h,r,c1=cloud,c2=under,c3=rim) {
    const puffs=range(5+floor(r(5)),()=>({x:x+round(r(w)),h:2+round(r(h)),r:4+round(r(12))}))
    box(x-5,y-2,w+13,3,c1)
    puffs.forEach(p=>oval(p.x,y-p.h*.34,p.r,p.h*.65,c3))
    puffs.forEach(p=>oval(p.x-1,y-p.h*.32+1,p.r,p.h*.63,c1))
    puffs.forEach(p=>oval(p.x-3,y+1,p.r,p.h*.45,c2))
    for(let j=0;j<10;j++){
      const l=round(r(23))+3
      box(x+round(r(w+25))-13,y+round(r(h+1))-h*.5,l,1,j%3===0?c3:c2)
    }
  }
  function heavens(w,h,r) {
    gradient(0,horizon+12,skyColors)
    box(0,horizon+12,w,h-horizon-12,haze)
    for(let i=0;i<8;i++){
      const y=round(11+r(horizon)*.6)
      alpha(.17+r(.3),()=>cloudBank(r(w)-12,y,15+round(r(34)),2+round(r(6)),r,cloud,under,rim))
    }
    const x=111+round(r(17)),y=round(h*.34),radius=min(40,round(h*.101))
    glow(x,y,radius*2.3,sun,.7)
    disk(x,y,radius,sun)
    if(b.world===1){
      for(const [dx,dy,size] of [[2,12,6],[21,2,4],[11,-14,8],[-12,15,3],[-17,1,4]])
        disk(x+dx,y+dy,size,'#f9d4bb')
    }else{
      for(let i=0;i<5;i++){
        const v=y+round(radius*(.24+i*.145)),w0=round(radius*(.96-i*.07))
        alpha(.3+i*.15,()=>box(x-w0,v,2*w0+1,1+floor(i/2),cloud))
      }
    }
    const high=horizon*.56
    alpha(.68,()=>{
      cloudBank(-12,high,55,12,r)
      cloudBank(157,high-32,55,14,r)
      cloudBank(130,high+22,65,10,r)
    })
    for(let i=0;i<7;i++){
      const yy=round(horizon*.68+r(horizon*.26))
      alpha(.64+r(.33),()=>cloudBank(r(w+50)-40,yy,22+round(r(68)),4+round(r(16)),r))
    }
    if(b.world===2||b.world===3) {
      const yy=horizon-24
      poly([-24,horizon,62,yy-25,72,yy-25,160,horizon],far)
      poly([34,yy-9,62,yy-25,72,yy-25,103,yy-7,81,yy-13,84,yy-10,66,yy-16,51,yy-11,52,yy-16],rim)
    }
    alpha(.7,()=>box(0,horizon-4,w,19,haze))
  }
  function pagoda(x,base,n){
    const roofColor=shadow
    for(let i=0;i<n;i++) {
      const y=base-10*i,hw=15-2*i
      box(x-hw+5,y-9,2*hw-9,9,roofColor)
      for(let u=-hw+6;u<hw-5;u+=4)box(x+u,y-4,2,3,rim)
      poly([x-hw-3,y-10,x-hw+2,y-8,x,y-14,x+hw-2,y-8,x+hw+3,y-10,x+hw,y-5,x-hw,y-5],roofColor)
      box(x-hw-1,y-7,hw*2+3,1,under)
    }
    line(x,base-10*n-15,x,base-10*n,roofColor)
    for(let i=0;i<3;i++)box(x-1,base-10*n-i*3-6,3,1,roofColor)
  }
  function wheel(x,y,rad) {
    const col=shadow
    line(x-15,y+rad+10,x,y,col,2)
    line(x+15,y+rad+10,x,y,col,2)
    for(let i=0;i<20;i++){
      const a=i*PI/10,d=(i+1)*PI/10
      const u=x+sin(a)*rad,v=y+cos(a)*rad
      line(u,v,x+sin(d)*rad,y+cos(d)*rad,col)
      line(u,v,x,y,far)
      box(u-1,v,3,3,col)
      dot(u,v+1,i%2?rim:neon)
    }
    disk(x,y,3,col)
    dot(x,y,rim)
  }
  function tower(x,y,h) {
    for(let i=0;i<8;i++){
      const w=round(2+i*i/5),ny=y-h+i*h/8
      line(x-w,ny,x-w-1-i*.4,ny+h/8,shadow,2)
      line(x+w,ny,x+w+1+i*.4,ny+h/8,shadow,2)
      line(x-w,ny,x+w+1,ny+h/8,shadow)
      line(x+w,ny,x-w-1,ny+h/8,shadow)
      if(i%2===0)box(x-w,ny,w*2+2,1,light)
    }
    box(x-1,y-h-27,3,29,shadow)
    for(let i=0;i<4;i++)box(x-1,y-h-25+i*6,3,2,rim)
    box(x-5,y-h-2,11,5,shadow)
    box(x-4,y-h,9,1,light)
    box(x-7,y-h*.61,16,5,shadow)
    box(x-6,y-h*.61+2,14,1,light)
    shine(x,y-h-28,1,rim)
  }
  function city(w,h,r,layer) {
    const col=layer===0?far:layer===1?shadow:mid
    const tint=layer===0?haze:layer===1?under:neon
    for(let x=-1;x<w;) {
      const bw=round(6+r(15)+layer*5)
      const y=horizon+round(layer*23+r(49)-31)
      box(x,y,bw,h-y,col)
      box(x,y,bw,1,tint)
      if(r()<.64) {
        box(x+2,y-4,bw-4,5,col)
        box(x+3,y-7,round(bw/3),4,col)
        const ht=round(9+r(12))
        line(x+4,y-ht,x+4,y,col)
        dot(x+4,y-ht-1,rim)
      }
      if(layer===2){
        box(x+bw-3,y,3,h-y,shadow)
        for(let j=0;j<4;j++)box(x+bw-3,y+j*5+2,1,2,tint)
      }
      for(let yy=y+4;yy<min(h,y+94);yy+=4+layer){
        const shade=r()<.5?light:tint
        if(r()<.43)continue
        for(let i=2;i<bw-2;i+=3+layer){
          if(r()<.34)continue
          alpha(.4+r(.6),()=>box(x+i,yy,layer===2?3:1,1+layer,shade))
        }
      }
      x+=bw+floor(r(4))
    }
  }
  function signPanel(x,y,w,h,j) {
    const c=[neon,teal,'#ffcc47','#ff5db4',light,'#36dafa'][j]
    beveled(x-1,y-1,w+2,h+2,INK)
    beveled(x,y,w,h,c,1)
    box(x+1,y+1,w-2,h-2,mid)
    box(x+2,y+2,w-4,h-4,INK)
    box(x+2,y,round(w*.42),1,white)
    box(x+w-1,y+2,1,min(8,h-4),white)
    const icon=[fishSign,bowl,paw,star,bowl,fishSign][j]
    const m=x+floor(w/2)
    blit(icon,m-floor(icon.width/2),y+4)
    if(h>24){
      for(let i=y+19;i<y+h-4;i+=4){
        const l=i%5===0?w-10:w-8
        box(m-l/2,i,l,2,c)
        dot(m-1,i+1,white)
      }
    }
  }
  function street(w,h,r) {
    for(let x=-2;x<w;){
      const y=round(h*.763+r(h*.135)),bw=round(24+r(44))
      const c=r()<.6?'#3b2151':'#2a183f'
      box(x,y,bw,h-y,c)
      box(x,y-1,bw,2,INK)
      box(x+1,y-2,bw-2,1,light)
      box(x+bw-5,y+2,5,h-y,tar)
      box(x+bw-3,y-1,2,h-y,mid)
      for(let v=y+6;v<h;v+=18){
        for(let u=x+4;u<x+bw-8;u+=9) {
          box(u,v,7,12,INK)
          const c0=r()<.3?shadow:r()<.45?neon:light
          box(u+1,v+1,5,9,c0)
          box(u+3,v+1,1,10,tar)
          box(u+1,v+3,5,1,tar)
          box(u,v+9,7,1,mid)
        }
      }
      if(r()<.6) {
        box(x+4,y-6,17,6,mid)
        box(x+5,y-5,15,4,INK)
        for(let i=0;i<6;i++)box(x+6+i*2,y-5,1,4,shadow)
        box(x+3,y-7,18,1,under)
      }else signPanel(x+4,y-22,20,20,floor(r(6)))
      if(r()>.3)signPanel(x+bw-14,y+1,21,34,floor(r(6)))
      x+=bw
    }
  }
  function pole(x,y,h) {
    box(x-2,y,4,h-y,INK)
    box(x+1,y,1,h-y,'#65315d')
    for(let j=0;j<2;j++){
      box(x-12,y+4+j*10,24,2,INK)
      for(let i=0;i<4;i++){
        const xx=x-10+i*6
        box(xx,y+j*10+2,2,4,INK)
        box(xx,y+j*10+1,2,1,mid)
      }
    }
    box(x-5,y+22,8,12,INK)
    for(let i=0;i<3;i++)box(x-5,y+23+i*4,6,1,mid)
    line(x,y+21,x+16,y+13,INK,2)
    box(x+14,y+13,10,4,INK)
    box(x+16,y+16,7,1,white)
    glow(x+19,y+17,12,light,.7)
  }
  function foreground(w,h,r){
    const y=round(h*.73)
    for(let i=0;i<4;i++){
      const a=i*128+9,yy=y+(i%2?25:0),other=y+(i%2?0:25)
      pole(a,yy,h)
      for(let j=0;j<4;j++){
        const sag=7+r(17)
        for(let u=0;u<128;u++){
          const v=lerp(yy,other,u/128)+4+j*3+sin(u/128*PI)*sag
          dot((a+u)%w,v,INK)
        }
      }
    }
    const ry=round(h*.916)
    box(0,ry,w,h-ry,INK)
    box(0,ry,w,2,mid)
    box(0,ry-3,w,1,INK)
    for(let u=0;u<w;u+=7)box(u,ry-4,2,8,INK)
    for(let u=0;u<w;u+=16)box(u+1,ry+5,13,1,shadow)
  }
  function resize(){
    const r=random(b.seed)
    ceiling=S.top+35
    span=S.bottom-24-ceiling
    horizon=round(S.h*.613)
    sky=sheet(W,S.h,(w,h)=>heavens(w,h,r))
    distant=sheet(384,S.h,(w,h)=>{
      city(w,h,r,0)
      const artists=[
        x=>tower(x,horizon+32,65),
        x=>wheel(x,horizon+9,33),
        x=>pagoda(x,horizon+8,5)
      ]
      const a=[0,1,2,1][b.world]
      artists[a](17)
      artists[(a+1)%3](201)
      artists[(a+2)%3](318)
    })
    towers=sheet(384,S.h,(w,h)=>{city(w,h,r,1);city(w,h,r,2)})
    streets=sheet(512,S.h,(w,h)=>street(w,h,r))
    rail=sheet(512,S.h,(w,h)=>foreground(w,h,r))
    stars=range(46,()=>[r(W),r(S.h*.41),r(7),r()<.16?2:1])
    petals=range(28,()=>[r(W),r(S.h),r(15),r(7)])
    signs=range(6,i=>sheet(22,38,()=>signPanel(1,1,20,36,i)))
  }
  function tile(img,u){
    const x=-round(u%img.width)
    blit(img,x,0)
    if(x+img.width<W)blit(img,x+img.width,0)
  }
  function traffic(t) {
    const x=W-round((t*24+86)%(W+200)),y=round(S.h*.915)-16
    for(let j=0;j<4;j++){
      const u=x+48*j
      if(u<-48||u>W)continue
      beveled(u,y,47,15,INK)
      beveled(u+1,y+1,45,11,'#aa5c84')
      box(u+3,y+1,41,1,light)
      for(let i=0;i<6;i++) {
        box(u+3+i*7,y+4,6,6,tar)
        box(u+4+i*7,y+4,4,4,i===3?neon:light)
        if((j*2+i)%3!==0)box(u+4+i*7,y+6,2,2,mid)
      }
      box(u+1,y+10,45,2,neon)
      if(j===0)shine(u,y+10,2,rim)
    }
  }
  function backdrop(t,d) {
    blit(sky,0,0)
    for(const [x,y,a,r] of stars){
      const z=sin(a+t*2)
      if(z>.72 && r===2)shine(x,y,2,white)
      else if(z>-.5)dot(x,y,rim)
    }
    for(let i=0;i<4;i++){
      const x=W+16-(t*9+i*11+132)%(W+32),y=horizon*.5+sin(i*2.1)*6+i*4
      const wing=round(sin(t*7+i)*1.6)
      line(x-2,y-wing,x,y,mid)
      line(x+2,y-wing,x,y,mid)
    }
    tile(distant,d*.072)
    tile(towers,d*.19)
    tile(streets,d*.43)
    traffic(t)
    tile(rail,d*.68)
    if(b.world===2||b.world===1) {
      for(const [u,v,z,a] of petals){
        const x=W-((u+t*(z+7)+d*.35)%W)
        const y=(v+t*(b.world===2?13:75)+sin(t*2+a)*5)%S.h
        if(b.world===1)alpha(.3,()=>line(x,y,x-1,y+4,'#8be1ff'))
        else {box(x,y,2,1,white);dot(x+1,y+1,'#ff93b4')}
      }
    }
  }
  function rider(x,y,t,boost,scale=1) {
    transformed(x,y,scale,()=>{
      const bob=round(sin(10*t))
      const len=boost?33:25
      const fl=sin(t*38)
      poly([-15,13,-19,11,-len-7,13+fl,-26,15,-len-3,18-fl,-15,17],PINK)
      box(-len-2,13,1+len-13,3,'#ff942e')
      box(-len+3,14,len-15,2,white)
      for(let j=0;j<6;j++){
        const u=(t*65+j*7)%23
        box(-19-u,14+sin(j+u*.38)*(1+u*.14),1+j%3,1,j%2?GOLD:white)
      }
      // Tail and scarf move independently as the board changes pitch.
      for(let edge=0;edge<2;edge++)for(let j=0;j<12;j++) {
        const x=-6-j,y=4-j*.5+sin(j*.5-t*7)*2
        disk(x,y,edge?2:3,edge?(j>=9?white:j%6<3?'#f88729':'#ffd363'):INK)
      }
      blit(board,-15,9)
      const dy=boost?-1:0
      const scarf=(i)=>round(sin(t*12-i*.46)*1.55-i*.15)
      for(let edge=0;edge<2;edge++)for(let j=0;j<20;j++){
        const x=-5-j,y=-6+scarf(j)+dy
        if(!edge)box(x-1,y-1,3,5,INK)
        else {
          box(x,y,1,3,j>15?'#d92153':'#ff3269')
          if(j%6<4)dot(x,y,'#ff9067')
        }
      }
      blit(jacket,-10,-2+dy)
      blit(ear,-10,-25+dy+bob)
      blit(ear,4,-25+dy+bob,1,true)
      blit(cat,-11,-20+dy+bob)
      for(const x of [-5,13]){
        box(x,-5+dy+bob,4,1,tar)
        box(x+(x<0?-1:1),-3+dy+bob,3,1,tar)
      }
      if(t%3.4>3.26)for(const x of [0,8]){
        box(x,-9+dy+bob,4,4,'#ffcd4d')
        box(x,-7+dy+bob,4,1,INK)
      }
      if(sin(t*4)>.88)shine(-3,-16+dy+bob,2,PAPER)
    })
  }
  function bumper(x,y,w,top,t) {
    const s=top?-1:1
    const offset=(v,h)=>s===1?y+v:y-v-h+1
    const left=x-floor(w/2)
    beveled(left-3,offset(0,11),w+6,11,INK)
    box(left-2,offset(2,7),w+4,7,'#872041')
    box(left-3,offset(1,3),w+6,3,red)
    box(left-2,offset(1,1),w+4,1,'#ffe3ad')
    box(left,offset(5,4),w,4,INK)
    for(let k=0;k<w-3;k+=6)line(left+k,offset(5,1),left+k+3,offset(8,1),'#ff9a32',2)
    glow(x,y,18,red,.48)
    const scan=round((t*20)%(w+3))
    box(left-3+scan,offset(1,1),4,1,PAPER)
    if(sin(t*13+x)>.65){
      const dir=top?1:-1
      line(left+1,y,left+6,y+dir*2,'#fff891')
      line(left+6,y+dir*2,left+9,y,white)
      dot(left+5,y+dir*4,white)
    }
    if(sin(t*5+x)>.6)shine(left+3,y,2,white)
  }
  function barrier(g,x,midpoint,t){
    const gap=round(g.gap*.01*span),u=midpoint-gap-7,v=midpoint+gap+7
    const w=g.width,hw=floor(w/2)
    for(const k of [-1,1]){
      box(x+k*6-1,0,3,u-5,INK)
      box(x+k*6-1,0,1,u-5,shadow)
      for(let l=u-56;l>=0;l-=16){
        box(x+k*6-2,l,5,3,tar)
        if(sin(t*7+l*.04)>.4)box(x+k*6-1,l,3,1,red)
      }
    }
    beveled(x-hw,u-48,w,46,INK)
    box(x-hw+2,u-46,w-4,42,mid)
    blit(signs[g.sign],x-11,u-47)
    bumper(x,u,w,true,t)
    box(x-hw,v+6,w,S.h-v,INK)
    box(x-hw+2,v+6,w-4,S.h-v,mid)
    for(let yy=v+13;yy<S.h;yy+=12) {
      box(x-hw+2,yy,w-4,9,tar)
      for(let u=x-hw+4;u<x+hw-4;u+=5){
        box(u,yy+2,3,5,shadow)
        if((yy+u)%3>0)box(u,yy+2,2,3,neon)
      }
    }
    blit(signs[(g.sign+2)%6],x-11,v+10)
    bumper(x,v,w,false,t)
  }
  function snack(x,y,t,scale=1){
    glow(x,y,13*scale,'#ffcb32',.8)
    blit(fish,x-7*scale,y-5*scale,scale)
    shine(x+4*scale,y-5*scale,round(1+sin(t*5)),PAPER)
  }
  function hoop(x,y,t,front){
    const r=round(span*.094)+2
    for(let i=-r;i<=r;i++){
      const v=Math.sqrt(max(0,1-i*i/(r*r)))
      const x0=x+round(v*6)*(front?1:-1)
      box(x0-2,y+i,5,1,INK);box(x0-1,y+i,3,1,'#fe822a')
      box(x0,y+i,1,1,front?GOLD:white)
    }
    if(front){
      blit(star,x-5,y-r-5)
      if(sin(t*6)>0)shine(x+6,y+6,2,white)
    }
  }
  function center(g){return (g.center+g.drift*sin(S.elapsed*1.8+g.phase*.1))/100}
  function pathY(i,slot){
    const g=route[i], prev=i?route[i-1]:null
    return slot===1?center(g):lerp(prev?center(prev):.5,center(g),1-48/(g.x-(prev?.x||0)))
  }
  function token(x,y) {
    if(b.task===0)blit(fish,x-7,y-5)
    if(b.task===1){
      box(x-6,y-6,2,13,INK)
      box(x-5,y-5,1,11,white)
      box(x-4,y-5,10,8,INK)
      for(let j=0;j<3;j++)for(let k=0;k<4;k++)if((j+k)%2===0)box(x-3+2*k,y-4+j*2,2,2,white)
    }
    if(b.task===2)blit(star,x-5,y-5)
  }
  function draw(){
    const t=S.t, idle=S.phase==='idle', y=round(ceiling+alt*span+(idle?sin(t*3)*3:0))
    backdrop(t,travel)
    for(let i=0;i<route.length;i++) {
      const g=route[i],x=round(riderX+g.x-travel)
      if(x<-28||x>W+67)continue
      const midY=round(ceiling+center(g)*span)
      barrier(g,x,midY,t)
      if(!g.passed){
        if(b.task===2)hoop(x,midY,t,false)
        if(b.task===1&&!g.got[1]){
          if(g.bonus)blit(heart,x-4,midY-4)
          else snack(x,midY+sin(t*4)*1.5,t)
        }
        if(b.task===0){
          for(let j=0;j<2;j++)if(!g.got[j]){
            const xx=x-(1-j)*48
            if(xx>riderX-12)snack(xx,ceiling+pathY(i,j)*span+sin(t*5+j)*1.5,t+j)
          }
        }
      }
      if(g.bonus && !g.passed && b.task!==1)shine(x+9,midY-7,2,GOLD)
    }
    if(idle||grace<=0||floor(grace*20)%2)rider(riderX,y,t,pressed||pulse>0)
    if(b.task===2)for(const g of route){
      const x=round(riderX+g.x-travel)
      if(x>=riderX-10 && x<W+15&&!g.passed)hoop(x,round(ceiling+center(g)*span),t,true)
    }
    hud(token)
    if(idle){
      const cy=S.bottom-28
      const prompt=['CATCH THE FISH','REACH THE FINISH','FLY THROUGH HOOPS'][b.task]
      beveled(82-prompt.length*3,cy-20,12+prompt.length*6,14,'#1a0e32d9')
      text(prompt,88,cy-17,GOLD)
      cue('HOLD TO RISE',cy)
    }else if(S.phase==='play'){
      const w=130
      box(11,S.top+14,w,3,INK)
      box(12,S.top+15,min(w-2,round((w-2)*travel/route.at(-1).x)),1,teal)
      if(chain>=3)text('X'+chain,12,S.top+21,GOLD,1,'left')
    }
  }
  function collect(x,y,isGoal,bonus){
    if(isGoal)S.progress++
    const pts=100+min(8,chain)*25
    S.score+=pts
    chain++
    burst(x,y,[GOLD,'#ff903b',PAPER],10)
    if(bonus && S.hp<3) {
      S.hp++
      pop(x,y-23,'+1 HP','#ff9fc1')
    }else pop(x,y-23,'+'+pts)
    ping(680+min(8,chain)*24,1300,.09,'square')
    if(S.progress>=b.goal)finish(true)
  }
  function step(dt) {
    pulse=max(0,pulse-dt)
    grace=max(0,grace-dt)
    const speed=b.startSpeed+b.rise*travel/route.at(-1).x
    travel+=speed*dt
    const breeze=b.breeze===1?.044*sin(S.elapsed*2):b.breeze===2?.054*sin(S.elapsed*3.3):0
    vy=lerp(vy,(pressed||pulse>0?-.6:.4)+breeze,dt*5.8)
    alt+=vy*dt
    if(alt<0||alt>1){alt=clamp(alt,0,1);vy=0}
    for(let i=0;i<route.length;i++){
      const g=route[i],d=g.x-travel
      if(d>64)break
      if(g.passed)continue
      const centerY=center(g),miss=abs(centerY-alt)
      if(d<=g.width/2+6 && miss>g.gap*.01 && grace<=0){
        chain=0
        hurt()
        burst(riderX,ceiling+alt*span,[PINK,GOLD,white],18,1.5)
        grace=.86
        alt=centerY
        vy=0
        g.got[1]=true
        if(S.phase==='over')return
      }
      for(let slot=b.task===0?0:1;slot<2;slot++){
        const d0=d-(1-slot)*48
        if(g.got[slot]||abs(d0)>11)continue
        const y=pathY(i,slot)
        if(abs(y-alt)<(b.task===2?.095:.115)){
          g.got[slot]=true
          collect(riderX+d0,ceiling+y*span,b.task!==1,g.bonus&&slot===1)
          if(S.phase==='over')return
        }
      }
      if(d<-(g.width/2+6)){
        g.passed=true
        S.score+=40
        if(!g.got[1])chain=0
        if(b.task===1)S.progress++
        if(i===route.length-1)finish(S.progress>=b.goal)
      }
    }
  }
  function down(x,y,hold){
    pressed=hold
    pulse=.145
    vy=min(-.34,vy-.2)
    ping(140,270,.09,'triangle',.47)
    burst(riderX-17,ceiling+alt*span+13,[white,GOLD,PINK],5,.72)
  }
  function up(){pressed=false}
  function trophy(x,y){rider(x,y,S.t,true)}
  const instructions=['Catch the glowing fish.','Clear the rooftop laser gates.','Fly through the star hoops.'][b.task]+
    ' Hold or press Space to rise. Release to dive.'
  const expired=b.task===2?'MISSED THE HOOPS':'MISSED THE CATCH'
  return {draw,step,down,up,resize,trophy,instructions,expired,cleared:['FULL CATCH','DELIVERED','STAR PILOT'][b.task]}
})
