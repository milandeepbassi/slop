// Mirror-ball matinee. Physics uses the same normalized court on every phone.
// The decorative house lights and crowd sit behind the playable stage.
Pixel.register(2,(p,b)=>{
  'use strict'
  const {W,S,keys,INK,PAPER,PINK,GOLD,round,abs,min,max,floor,sin,cos,sqrt,PI,clamp,lerp,range,random,
    sheet,blit,transformed,alpha,clip,box,dot,beveled,line,oval,disk,poly,gradient,glow,sprite,shine,
    text,heart,ping,burst,pop,hud,cue,hurt,finish}=p
  const black='#100b27',ocean='#b5ffff',white='#ffffff'
  const [ink,sky,dusk,hot,cool,sheen,hair,locks,skin,tan]=[
    ['#190e36','#492274','#d428a4','#ff47aa','#33e8fd','#fff488','#513092','#aa57dd','#ffb57b','#a94b48'],
    ['#140e38','#243787','#008abe','#37e9ff','#ff84c9','#92ffcf','#792059','#f43f8b','#ffe2a2','#c56459'],
    ['#241043','#6b235d','#ed5756','#ff944a','#f55fb7','#ffe847','#532960','#94419b','#ffb074','#b74839'],
    ['#160b39','#3d2090','#7945fb','#a26fff','#1bfac7','#ffd956','#3a227e','#5446e0','#ffb461','#a2424b']
  ][b.world]
  const paints=[
    ['#af195f','#f93478','#ff7faf','#ffdafa'],
    ['#b93431','#ff7238','#ffb254','#fff29a'],
    ['#c57b30','#ffd239','#ffea5f','#fffedd'],
    ['#0b8f83','#1bdf9d','#5bfac2','#dcffed'],
    ['#1556b9','#1dbbff','#69e8ff','#eaffff'],
    ['#6321aa','#ab58f8','#d890ff','#f8e2ff']
  ]
  const bolt=sprite([
    '....kkk.','...kwk..','..kwyk..','.kwyykk.','kwwwwwyk','kkkyyyk.',
    '..kyyk..','.kyyk...','.kyk....','.kk.....'
  ],{k:black,y:'#fff34d',w:white})
  const mini=sprite([
    '....kkk....','..kkwwwkk..','.kwwwwttwk.','.kwwtwwttk.','kwwwwttwttk',
    'kwttwwttyyk','kwwtwttytpk','.ktwbyybpk.','.kttbppbbk.','..kkbbpkk..','....kkk....'
  ],{k:black,w:white,t:'#86f6ff',y:'#fef688',b:'#637ef2',p:'#f14cae'})
  const radius=5
  const tiles=b.tiles.map((q,i)=>({...q,id:i,hp:q.kind===2?2:1,flash:0}))
  let wall,crowd,beads,sphere,performers
  let ceiling,deckY,boardTop,tileH,ballScale,actorY,actorScale,mirrorY,mirrorR,horizon
  let paddle=96,targetX=96,width=47,balls=[],reserve=0,volley=0,combo=0,impact=0,charged=0,returns=0
  function discoCel(rad,i){
    const d=rad*2+5,mid=rad+2
    const silver=['#5355bd','#93b6ff','#8cf0ff','#ffe0ff','#f090ef','#a962d9','#5b54bc','#707ee7']
    return sheet(d,d,()=>{
      disk(mid,mid,rad+2,black)
      disk(mid,mid,rad+1,sheen)
      disk(mid,mid,rad,ink)
      const step=max(3,round(rad/4.5))
      for(let j=-rad;j<=rad;j++){
        const row=floor((j+rad)/step)
        const nx=sqrt(max(0,rad*rad-j*j))
        if((j+rad)%step===0)continue
        for(let k=-floor(nx);k<=nx;k++){
          const arc=Math.asin(clamp(k/(nx||1),-1,1))*rad/step*1.1+i*.5
          const tile=floor(arc)
          if(arc-tile<.18)continue
          let c=silver[(row*3+tile*5+96)%8]
          if((row+tile)%4===0)c=hot
          if((row+tile+1)%6===0)c=cool
          if(abs(k+rad*.28)+abs(j+rad*.45)<rad*.45)c=white
          if(k>rad*.55||j>rad*.6)c=silver[(row*2+tile*4+98)%8]
          dot(mid+k,mid+j,c)
        }
      }
    })
  }
  function mirror(x,y,t,s=1){
    const img=sphere[floor(t*10)%sphere.length]
    glow(x,y,mirrorR*2.2*s,hot,.67)
    blit(img,x-floor(img.width*s*.5),y-floor(img.height*s*.5),s)
    const tw=round(3+sin(t*7)*2)
    shine(x-mirrorR*s*.55,y-mirrorR*s*.61,tw,white)
    shine(x+mirrorR*s*.79,y+mirrorR*s*.49,5-tw,white)
  }
  function grille(x,y,w,h) {
    box(x,y,w,h,black)
    box(x+1,y+1,w-2,h-2,sky)
    box(x+2,y+2,w-4,h-4,ink)
    for(let j=4;j<h-3;j+=3)box(x+3,y+j,w-6,1,black)
    for(const s of [-1,1])for(const t of [-1,1])
      dot(x+floor(w/2)+s*floor((w-4)/2),y+floor(h/2)+t*floor((h-4)/2),hot)
  }
  function speaker(x,y,r,accent,t) {
    disk(x,y,r+1,black)
    disk(x,y,r,accent)
    disk(x,y,r-1,ink)
    disk(x,y,r-2,sky)
    disk(x,y,r-3,black)
    disk(x,y,round(r*.45+sin(t*8)*.7),dusk)
    disk(x,y,round(r*.24),ink)
    box(x-r+1,y-2,1,4,accent)
    box(x-2,y-r+1,4,1,sheen)
  }
  function theatre(w,h,r) {
    gradient(0,h,[ink,sky,dusk,sky,ink])
    glow(96,actorY,84,dusk,.78)
    const rings=[dusk,sky,hot,ink]
    for(let i=0;i<4;i++){
      const u=82-i*7
      if(b.theme===0)disk(96,horizon,u,rings[i])
      else if(b.theme===1)poly([96-u,horizon,96,actorY-u,96+u,horizon,96,horizon+u],rings[i])
      else {
        beveled(96-u,actorY-u+15,u*2,u*2,rings[i],14)
      }
    }
    if(b.theme===0)for(let i=0;i<6;i++)box(54,horizon-45+i*6,84,3,sky)
    for(let i=0;i<146;i++){
      const x=r(w),y=r(horizon)
      if(i%8===0)shine(x,y,1,i%3?cool:hot)
      else dot(x,y,i%2?dusk:sky)
    }
    // Truss frame with criss-crossed steel and clipped neon strips.
    for(let i=0;i<w;i+=12){
      line(i,ceiling-5,i+6,ceiling+1,sky)
      line(i+6,ceiling+1,i+12,ceiling-5,sky)
    }
    box(0,ceiling-7,w,2,black)
    box(0,ceiling-5,w,1,hot)
    box(0,ceiling+1,w,2,black)
    box(0,ceiling+3,w,1,sky)
    for(const s of [-1,1]){
      const x=s===-1?0:w-9
      box(x,ceiling,9,horizon-ceiling,black)
      for(let y=ceiling;y<horizon;y+=11){
        line(x+1,y,x+7,y+5,sky)
        line(x+7,y+5,x+1,y+11,sky)
      }
      box(x,ceiling,1,horizon-ceiling,dusk)
      box(x+6,ceiling,1,horizon-ceiling,dusk)
    }
    // Dance floor recedes toward the stage. Smoked glass below the paddle.
    const depth=h-horizon
    gradient(horizon,depth,[sky,ink,black])
    const van=96
    for(let j=0;j<10;j++){
      const v1=horizon+round(depth*((j/10)**1.8)),v2=horizon+round(depth*(((j+1)/10)**1.8))
      const s1=7+j*j*.46,s2=7+(j+1)*(j+1)*.46
      for(let i=-14;i<14;i++){
        const color=(i+j)%2===0?sky:ink
        const shade=r()<.16?dusk:color
        alpha(.73,()=>poly([van+i*s1,v1+1,van+(i+1)*s1-1,v1+1,van+(i+1)*s2-1,v2,van+i*s2,v2],shade))
      }
      alpha(.55,()=>box(0,v2,w,1,hot))
    }
    for(let k=-13;k<=13;k++){
      for(let j=0;j<10;j++){
        const y1=horizon+depth*((j/10)**1.8),y2=horizon+depth*(((j+1)/10)**1.8)
        alpha(.4,()=>line(96+k*(7+j*j*.46),y1,96+k*(7+(j+1)*(j+1)*.46),y2,dusk))
      }
    }
    gradient(deckY+21,h-deckY-21,['#15082d00','#120820cc','#0e081f'])
    box(94,0,4,mirrorY,black)
    box(95,0,1,mirrorY,'#634092')
    for(let j=0;j<mirrorY;j+=5)box(94,j,4,1,hot)
  }
  function rig(t){
    // Sweeping light cones are silhouettes, drawn behind the tile field.
    for(const side of [-1,1]){
      for(let i=0;i<2;i++){
        const u=96+side*(i===0?74:44)
        const v=ceiling+6
        const x=96+side*(22+sin(t*1.17+i*3)*67),y=horizon+16
        const c=(i+(side===1?1:0))%2?cool:hot
        alpha(.12,()=>poly([u-4,v,u+4,v,x+27,y,x-27,y],c))
        alpha(.12,()=>poly([u-1,v,u+1,v,x+14,y,x-14,y],c))
        beveled(u-6,v-4,12,8,black,1)
        box(u-5,v-3,10,3,sky)
        box(u-4,v+1,8,2,c)
        glow(u,v+2,12,c,.56)
        box(u-2,v+1,4,1,white)
      }
    }
    for(let i=0;i<14;i++){
      const v=ceiling+10+i*13
      if(v>horizon)break
      const c=(i+floor(t*6))%6<2?hot:sky
      for(const x of [3,187])box(x,v,2,6,c)
    }
  }
  function fans(t){
    for(const [x,u,a] of crowd){
      const y=horizon-u+sin(a+t*6)*2
      disk(x,y,3,black)
      box(x-4,y+4,9,round(u)+3,black)
      for(const s of [-1,1]){
        const dx=sin(t*5+a)*3
        line(x,y+8,x+s*6,y+3,black,3)
        line(x+s*6,y+3,x+s*8+dx,y-4,black,2)
        line(x+s*8+dx,y-5,x+s*8+dx,y-8,s===1?cool:hot)
      }
    }
  }
  function dancerCel(beat) {
    return sheet(92,64,()=>{
      const x=46,y=28
      const jacket=['#21b9c4','#e95396','#ff8237','#34d5bc'][b.world]
      const coat=['#16507e','#92216a','#ad3247','#236cb2'][b.world]
      const lavender=['#b77bea','#ff99bc','#e866b2','#8193ff'][b.world]
      // Jacket, tank and gold chain.
      poly([21,64,25,45,38,39,54,39,66,44,73,64],black)
      poly([24,64,27,46,39,40,53,40,65,45,69,64],coat)
      poly([25,64,30,45,40,40,53,40,63,45,66,64],jacket)
      poly([35,41,56,41,59,64,37,64],black)
      poly([34,42,39,44,43,61,32,49],ocean)
      poly([52,46,59,42,57,50,51,61],ocean)
      box(39,39,14,6,tan)
      for(let i=0;i<=12;i++){
        const u=40+i,v=46+sin(i*PI/12)*6
        box(u,v,1,2,i%2?GOLD:PAPER)
      }
      disk(46,54,3,GOLD);dot(46,53,black);dot(45,55,black)
      // Hands alternate between a headphone and a peace sign.
      for(const side of [-1,1]){
        const up=(beat===0)===(side===-1)
        const ex=x+side*(up?26:31),ey=up?49:51
        const hx=x+side*(up?21:36),hy=up?28:20
        for(let k=0;k<3;k++){
          const n=[11,8,5][k]
          const c=[black,coat,jacket][k]
          line(x+side*16-floor(n/2),45-floor(n/2),ex-floor(n/2),ey-floor(n/2),c,n)
          line(ex-floor(n/2),ey-floor(n/2),hx-floor(n/2),hy-floor(n/2)+4,c,n)
        }
        box(hx-5,hy+4,11,5,black);box(hx-4,hy+5,9,3,GOLD)
        beveled(hx-5,hy-5,11,11,black)
        beveled(hx-4,hy-4,9,9,tan)
        beveled(hx-4,hy-4,8,7,skin)
        for(let j=0;j<3;j++)box(hx-3+j*3,hy-3,1,3,tan)
        if(!up){
          for(const dx of [-1,1])line(hx+dx*2-2,hy-4,hx+dx*5-2,hy-14,black,5)
          for(const dx of [-1,1])line(hx+dx*2-1,hy-4,hx+dx*5-1,hy-13,skin,3)
          box(hx-3,hy,6,2,tan);box(hx-4,hy-1,7,2,skin)
        }
        for(let j=0;j<2;j++){
          box(ex-4,ey-3-j*4,9,1,coat)
          box(ex-3,ey-4-j*4,4,1,j?cool:ocean)
        }
      }
      // Halo of curls, headphone band and ear cups.
      const locksXY=[[-14,0],[-18,-6],[-17,-13],[-13,-18],[-7,-20],[0,-21],[7,-20],[13,-18],[17,-13],[18,-6],[14,0]]
      for(const [dx,dy] of locksXY)disk(x+dx,y+dy,7,black)
      for(const [dx,dy] of locksXY){
        disk(x+dx,y+dy,6,hair)
        disk(x+dx-1,y+dy-2,3,locks)
        box(x+dx-2,y+dy-5,3,1,lavender)
      }
      oval(x,y-9,17,12,hair)
      if(b.world===1)for(const s of [-1,1]){
        const u=x+s*19
        disk(u,10,9,black);disk(u,10,8,hair)
        disk(u-1,8,6,locks);box(u-3,4,5,2,lavender)
        line(u-s*7,9,u-s*2,15,black,3)
        line(u-s*7,9,u-s*2,15,sheen,2)
        shine(u,8,2,white)
      }
      if(b.world===2){
        beveled(x-16,2,34,17,black,6)
        beveled(x-15,3,32,15,hot,6)
        box(x-8,5,16,2,sheen)
        beveled(x-22,11,33,6,black,2)
        box(x-20,12,30,2,sheen)
        box(x-19,14,27,1,hot)
      }
      if(b.world===3){
        for(const s of [-1,1]){
          const u=x+s*16
          poly([u,17,u+5*s,2,u-9*s,11],black)
          poly([u,14,u+3*s,5,u-6*s,11],cool)
          poly([u,13,u+2*s,8,u-3*s,11],hot)
        }
        beveled(x-11,3,23,12,black,3)
        box(x-8,5,17,7,locks)
        for(let j=0;j<5;j++)box(x-7+j*3,5,1,6,cool)
      }
      for(let k=0;k<3;k++){
        for(let i=0;i<48;i++){
          const a=i*PI/47
          const u=x+cos(a)*(19-k),v=y-4-sin(a)*(16-k)
          box(u,v,2,2,[black,sheen,black][k])
        }
      }
      for(const s of [-1,1]){
        const u=x+s*18
        beveled(u-5,y-6,11,15,black,3)
        beveled(u-4,y-5,9,13,hot,3)
        beveled(u-3,y-4,7,11,cool,2)
        box(u-1,y-3,3,9,ink)
        box(u-2,y-3,1,4,white)
      }
      oval(x,y,16,16,black);oval(x,y,15,15,tan)
      oval(x-1,y-1,14,14,skin)
      for(let i=-2;i<=2;i++)disk(x+i*5,y-12+abs(i)%2,4,hair)
      // Wraparound prism glasses and a big, toothy smile.
      beveled(x-16,y-6,33,10,black)
      box(x-14,y+3,10,2,black);box(x+5,y+3,10,2,black)
      box(x-14,y-6,29,1,white)
      for(const s of [-1,1]){
        const u=x+s*8
        beveled(u-6,y-4,13,7,sky,1)
        box(u-5,y-4,11,2,hot)
        box(u-5,y,11,2,dusk)
        line(u-4,y+1,u,y-4,white,2)
        line(u+1,y+1,u+5,y-4,cool)
      }
      box(x-2,y+4,4,1,tan)
      beveled(x-5,y+6,11,6,black,2)
      box(x-4,y+6,9,2,white);box(x-2,y+10,5,1,PINK)
      box(x-15,y+8,3,5,GOLD);box(x+13,y+8,3,5,GOLD)
      dot(x-14,y+8,PAPER);dot(x+14,y+8,PAPER)
    })
  }
  function dancer(x,y,t,s=1){
    const pose=floor(t*1.7)%2,dx=sin(t*5.34)*2.5
    blit(performers[pose],x-46*s+dx,y-32*s+sin(t*10.68)*1.6,s)
    shine(x+(pose===0?36:-36)*s,y-29*s,2+round(sin(t*10)),sheen)
    if(sin(t*5)>.64)shine(x+10*s+dx,y-7*s,2,white)
  }
  function backdrop(t){
    blit(wall,0,0)
    rig(t)
    mirror(96,mirrorY,t)
    for(const [x,y,d] of beads){
      const xx=round(x+sin(t+d)*4),v=(y+t*(6+d))%(horizon-ceiling)+ceiling
      if(d>7)shine(xx,v,1,white)
      else box(xx,v,2,1,d>3?hot:cool)
    }
    fans(t)
    for(const side of [-1,1]){
      const x=96+side*70
      const ht=clamp(horizon-round(actorY-29),48,80)
      const y=horizon-ht
      grille(x-18,y,36,ht)
      box(x-17,y+6,1,ht-13,hot)
      box(x+16,y+6,1,ht-13,cool)
      speaker(x,y+13,8,hot,t)
      speaker(x,horizon-18,13,cool,t)
      for(let j=0;j<5;j++){
        const u=96+side*(34+j*3)
        const peak=2+round((.5+.5*sin(t*7+j*3))*7)
        for(let k=0;k<peak;k++)box(u,horizon-2-k*3,2,2,k>6?PINK:k>4?GOLD:cool)
      }
    }
    dancer(96,actorY,t,actorScale)
    if(S.phase==='play'){
      box(0,ceiling,W,deckY-ceiling,'#100c3280')
      gradient(deckY,28,['#100c3280','#100c3200'])
    }
    else box(0,ceiling,W,boardTop-ceiling-3,'#100c3214')
  }
  function vinyl(x,y,r,t){
    disk(x,y,r,black)
    disk(x,y,r-1,'#e88318')
    disk(x,y,r-2,GOLD)
    const a=t*2.53
    line(x-cos(a)*(r-2),y-sin(a)*(r-2),x+cos(a)*(r-2),y+sin(a)*(r-2),white)
    disk(x,y,2,black);dot(x,y,'#ff475c')
  }
  function cabinet(x,y,damaged){
    box(x-9,y-4,19,9,black)
    box(x-8,y-3,17,7,'#423366')
    for(const side of [-1,1]){
      const a=x+side*4
      disk(a,y,4,black);disk(a,y,3,damaged?PINK:'#ff9a30')
      disk(a,y,2,black);dot(a,y,damaged?white:GOLD)
    }
    if(damaged){
      line(x-6,y+3,x,y-1,white)
      line(x,y-1,x+1,y+1,white)
      line(x+1,y+1,x+4,y-4,white)
    }
  }
  function brick(x,y,q,t,h=tileH-1){
    const w=23,u=round(x-11),v=round(y-floor(h/2))
    const col=q.kind===1?paints[2]:q.kind===2?paints[1]:q.kind===4?paints[3]:paints[q.tint]
    beveled(u,v,w,h,black,1)
    beveled(u+1,v+1,w-2,h-2,col[0],1)
    beveled(u+2,v+1,w-4,h-4,col[1],1)
    box(u+2,v+1,w-4,2,col[2])
    box(u+2,v+3,w-4,1,col[3])
    box(u+2,v+1,6,1,white)
    box(u+w-3,v+3,1,h-6,col[2])
    if(q.kind===0){
      line(u+3,v+5,u+5,v+3,col[3])
      line(u+6,v+5,u+8,v+3,col[3])
      box(u+4,v+h-3,w-8,1,col[2])
    }else if(q.kind===1){
      vinyl(x,y,max(5,min(7,floor(h/2))),t)
      if(sin(t*5+q.id)>.46)shine(x+5,y-3,2,white)
    }else if(q.kind===2)cabinet(x,y,q.hp===1)
    else if(q.kind===3){
      disk(x,y,5,black)
      shine(x,y,3,sheen)
      if(sin(t*6+q.id)>.43)dot(x+2,y-2,PAPER)
    }else if(q.kind===4)blit(bolt,x-4,y-5)
    else blit(heart,x-4,y-4)
    if(q.flash>0)alpha(q.flash*6,()=>beveled(u,v,w,h,white,1))
  }
  function deck(x,y,w,t,flash=false) {
    const n=round(w/2)
    glow(x,y,n+10,cool,.42)
    beveled(x-n-2,y-2,n*2+5,14,black,3)
    beveled(x-n,y-1,n*2+1,11,hot,2)
    beveled(x-n+1,y,n*2-1,9,sky,2)
    box(x-n+2,y-1,n*2-3,2,flash?GOLD:cool)
    box(x-n+3,y-1,n*2-5,1,white)
    box(x-n+3,y+8,n*2-5,1,black)
    for(const side of [-1,1]){
      const u=x+side*(n-9)
      oval(u,y+4,7,3,black);oval(u,y+4,5,2,hot)
      oval(u,y+4,4,1,black)
      box(u-1,y+4,3,1,sheen)
      dot(u+round(sin(t*8)*5),y+4+round(cos(t*8)*2),white)
    }
    for(let i=0;i<5;i++){
      const u=x-5+i*2
      box(u,y+2,1,5,black)
      box(u,y+4+round(sin(i*2+t*8)*2),2,1,i%2?cool:sheen)
    }
    box(x-n+6,y+10,n*2-11,1,cool)
    if(flash)shine(x+n-4,y-1,2,white)
  }
  function mirrorBall(x,y,t){
    glow(x,y,13,'#ffffff',.56)
    blit(mini,x-5,y-5)
    shine(x+sin(t*9)*3,y-3,1,white)
  }
  function resize(){
    const oldY=deckY,oldTop=ceiling
    ceiling=S.top+16
    deckY=S.bottom-44
    const depth=deckY-ceiling
    ballScale=depth/231
    mirrorR=clamp(round(depth*.082),10,23)
    mirrorY=ceiling+mirrorR+4
    boardTop=mirrorY+mirrorR+5
    const rows=max(...tiles.map(t=>t.row))+1
    tileH=clamp(floor(depth*.39/rows),10,17)
    for(const tile of tiles){
      tile.x=24+tile.col*24
      tile.y=boardTop+round(tileH*(tile.row+.5))
      tile.h=tileH-1
    }
    const lastY=boardTop+rows*tileH
    horizon=deckY-13
    actorY=round((lastY+horizon)*.5)
    actorScale=clamp((horizon-lastY-3)/64,.63,1.58)
    const r=random(b.seed)
    wall=sheet(W,S.h,(w,h)=>theatre(w,h,r))
    crowd=range(20,i=>[i*10+r(4),10+r(8),r(7)])
    beads=range(37,()=>[r(W),r(horizon),r(9)])
    sphere=range(16,i=>discoCel(mirrorR,i))
    performers=[dancerCel(0),dancerCel(1)]
    if(oldY)for(const ball of balls){
      ball.y=ceiling+(ball.y-oldTop)/(oldY-oldTop)*depth
      ball.tail=[]
    }
  }
  function draw(){
    const t=S.t
    backdrop(t)
    for(const q of tiles)if(q.hp>0)brick(q.x,q.y,q,t)
    deck(round(paddle),deckY,width,t,impact>0||charged>0)
    if(S.phase==='idle'||reserve>0){
      mirrorBall(paddle,deckY-9+sin(t*5)*1.5,t)
      for(const s of [-1,1]){
        const x=paddle+s*(width*.5+8+round(sin(t*5)))
        for(let j=-3;j<=3;j++)box(x-abs(j)*s,deckY+3+j,2,1,sheen)
      }
    }
    for(const ball of balls){
      for(let i=0;i<ball.tail.length;i++){
        const point=ball.tail[i]
        alpha((i+1)*.09,()=>disk(point.x,point.y,1+floor(i*.6),i<3?hot:cool))
      }
      mirrorBall(ball.x,ball.y,t)
    }
    hud((x,y)=>{
      if(b.task===0)vinyl(x,y,7,t)
      else if(b.task===1)cabinet(x,y,false)
      else brick(x,y,{tint:4,kind:0},t,10)
    })
    if(S.phase==='idle'){
      const msg=['HIT GOLD RECORDS','BREAK SPEAKERS','BREAK NEON TILES'][b.task]
      const cy=S.bottom-9
      beveled(82-msg.length*3,cy-20,12+msg.length*6,14,'#130c2be0')
      text(msg,88,cy-17,sheen)
      cue('DRAG TO BOUNCE',cy,cool)
    }else if(S.phase==='play'){
      const secs=max(0,Math.ceil(b.limit-S.elapsed))
      text(secs+'S',12,S.top+14,secs<15?PINK:PAPER,1,'left')
      if(combo>=2)text('X'+combo,180,S.top+14,GOLD,1,'right')
      if(reserve>0)text('GET READY',96,deckY+18,PAPER)
      else if(charged>0)text('POWER HIT',96,deckY+18,sheen)
    }
  }
  // An unobstructed first shot and an assisted serve on every remaining life.
  // The deck's edge is still free to send a return along either wall.
  function launch(){
    const visible=tiles.filter(q=>q.hp>0&&!tiles.some(o=>o.hp>0&&o.col===q.col&&o.row>q.row))
    const across=visible.filter(q=>abs(q.x-paddle)>30)
    const options=across.length?across:visible
    const goal=options.find(q=>q.col===b.aim&&q.kind===b.task+1)||options.find(q=>q.kind===b.task+1)||options[0]
    if(!goal){finish(true);return}
    const x=paddle,y=deckY-radius-1
    const dx=goal.x-x,dy=(y-goal.y)/ballScale
    const vx=clamp(dx/sqrt(dx*dx+dy*dy),-.76,.76)
    balls.push({x,y,vx,vy:-sqrt(1-vx*vx),tail:[],next:0,wait:0})
    ping(205,470,.11,'triangle',.68)
  }
  function smash(tile,ball,chain=false) {
    if(tile.hp<=0||S.phase!=='play')return
    const x=tile.x,y=tile.y,kind=tile.kind
    tile.hp--
    tile.flash=.14
    if(tile.hp>0){
      S.score+=60
      burst(x,y,[PINK,GOLD,PAPER],5)
      if(!chain)ping(97,51,.14,'sawtooth')
      return
    }
    combo++
    const pts=(kind===1||kind===2?250:100)+min(10,combo-1)*15
    S.score+=pts
    if(b.task===2||kind===b.task+1)S.progress++
    burst(x,y,[paints[tile.tint][1],cool,white,GOLD],chain?6:13)
    if(!chain)ping(kind===2?180:590,kind===2?58:1170,.12,'square',.27)
    if(kind===1||kind===2)pop(x,y-8,'+'+pts,sheen)
    if(S.progress>=b.goal){
      S.score+=floor((b.limit-S.elapsed)*9)
      finish(true)
      return
    }
    if(kind===4 && balls.length<3){
      const vx=clamp(-ball.vx+(ball.vx<0?.33:-.33),-.8,.8)
      balls.push({x:ball.x,y:ball.y,vx,vy:abs(sqrt(1-vx*vx)),tail:[],next:0,wait:.08})
      pop(x,y-7,'SPLIT',cool)
    }
    if(kind===5){
      if(S.hp<3){S.hp++;pop(x,y-7,'+1 HP',PINK)}
      else {S.score+=300;pop(x,y-7,'+300',PINK)}
    }
    const blast=kind===2||(!chain&&(kind===3||charged>0))
    if(!chain)charged=0
    if(blast)for(const q of tiles)if(q.hp>0&&abs(q.col-tile.col)+abs(q.row-tile.row)===1)smash(q,ball,true)
  }
  function returnBall(ball,x) {
    const off=clamp((x-paddle)/(width*.5),-1,1)
    let vx=clamp(.83*off+ball.vx*.09,-.83,.83)
    if(abs(vx)<.095)vx=(vx<0?-1:1)*.095
    returns++
    if(returns%4===0)charged=1
    if(returns%3===0){
      // Nudge a near miss toward an exposed target, preserving the chosen side.
      let best=.2
      for(const q of tiles){
        if(q.hp<=0||q.kind!==b.task+1||tiles.some(o=>o.hp>0&&o.col===q.col&&o.row>q.row))continue
        const dx=q.x-x,dy=(ball.y-q.y)/ballScale,desired=dx/sqrt(dx*dx+dy*dy)
        if(abs(vx-desired)<best&&abs(desired)<.84){
          best=abs(vx-desired)
          vx=desired
        }
      }
    }
    ball.vx=vx
    ball.vy=-sqrt(1-vx*vx)
    ball.y=deckY-radius-.2
    volley++
    combo=0
    S.score+=25
    impact=.19
    burst(x,deckY,[cool,white,sheen],6,.75)
    ping(240,90,.085,'triangle',.85)
  }
  function advance(ball,dt){
    const speed=min(167,b.speed+S.elapsed*.58+min(16,volley))
    const dx=ball.vx*speed*dt,dy=ball.vy*speed*dt*ballScale
    const nx=ball.x+dx,ny=ball.y+dy
    const rim=6+radius
    if(nx<rim||nx>W-rim){
      ball.vx=-ball.vx
      ball.x=clamp(nx,rim,W-rim)
      ping(390,270,.05,'triangle',.29)
    }else ball.x=nx
    if(ny<ceiling+radius){
      ball.vy=abs(ball.vy)
      ball.y=ceiling+radius
      return
    }
    if(ball.vy>0&&ball.y<=deckY-radius&&ny>=deckY-radius&&abs(ball.x-paddle)<=width/2+radius-1){
      returnBall(ball,ball.x)
      return
    }
    ball.y=ny
    if(ball.wait>0){ball.wait-=dt;return}
    // Earliest time of entry into a tile expanded by the radius. The game
    // takes substeps of at most 1/120 s even on a throttled display.
    let hit=null,entry=2,vertical=false
    for(const tile of tiles){
      if(tile.hp<=0)continue
      const hw=11+radius,hh=tile.h*.5+radius
      if(abs(ball.y-tile.y)>hh||abs(ball.x-tile.x)>hw)continue
      const tx=dx>0?(tile.x-hw-ball.x+dx)/dx:dx<0?(tile.x+hw-ball.x+dx)/dx:-Infinity
      const ty=dy>0?(tile.y-hh-ball.y+dy)/dy:(tile.y+hh-ball.y+dy)/dy
      const t=max(tx,ty)
      if(t>=-.0001&&t<=1.0001&&t<entry){
        entry=t
        hit=tile
        vertical=ty>=tx
      }
    }
    if(hit){
      ball.x-=dx*(1-entry)
      ball.y-=dy*(1-entry)
      if(vertical){ball.vy*=-1;ball.y+=Math.sign(ball.vy)*.1}
      else {ball.vx*=-1;ball.x+=Math.sign(ball.vx)*.1}
      smash(hit,ball)
    }
    ball.next-=dt
    if(ball.next<=0){
      ball.tail.push({x:ball.x,y:ball.y})
      if(ball.tail.length>6)ball.tail.shift()
      ball.next=.028
    }
  }
  function move(x){targetX=clamp(x,width/2+4,W-width/2-4)}
  function step(dt){
    if(S.elapsed>=b.limit){finish(false);return}
    impact=max(0,impact-dt)
    width=max(39,47-floor(S.elapsed*.13))
    if(keys.has('left')||keys.has('right'))move(targetX+(Number(keys.has('right'))-Number(keys.has('left')))*176*dt)
    paddle+=clamp(targetX-paddle,-dt*560,dt*560)
    for(const q of tiles)q.flash=max(0,q.flash-dt)
    if(reserve>0){
      reserve=max(0,reserve-dt)
      if(reserve===0)launch()
      return
    }
    for(let i=balls.length-1;i>=0;i--){
      const ball=balls[i]
      advance(ball,dt)
      if(S.phase!=='play')return
      if(ball.y>deckY+18)balls.splice(i,1)
    }
    if(!balls.length){
      hurt()
      combo=0
      charged=0
      if(S.hp>0)reserve=.83
    }
  }
  function down(x,y,hold,key){
    if(!key)move(x)
    else if(key==='left'||key==='right')move(targetX+(key==='left'?-7:7))
    if(!balls.length&&reserve<=0){paddle=targetX;launch()}
  }
  function up(){}
  function trophy(x,y){mirror(x,y,S.t,.68)}
  const instructions=['Hit the gold records.', 'Hit the speakers twice to break them.', 'Break the neon tiles.'][b.task]+
    ' Move the deck by dragging or using left and right. Catch the ball near the edge to aim.'
  return {draw,step,down,up,move,resize,trophy,instructions,expired:'TIME UP',cleared:['GOLD RECORD','SOUND CHECK','LIGHTS OUT'][b.task]}
})
