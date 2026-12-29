// The hotel is one large cutaway. The curated guest silhouettes are kept
// separate from the building, the cage mechanism and the curtain motion.
Pixel.register(1,(p,b)=>{
  'use strict'
  const {W,S,PAPER,GOLD,PINK,round,abs,min,max,floor,sin,cos,sqrt,PI,clamp,lerp,range,random,
    sheet,blit,transformed,alpha,clip,box,dot,beveled,line,oval,disk,poly,gradient,glow,sprite,shine,
    text,ping,burst,pop,hud,cue,hurt,finish}=p
  const [zenith,sky,atmosphere,moon,beam,far,wall,low,brick,trim,shutter,lit,ray]=[
    ['#160f3b','#44246b','#965399','#ffeec7','#ffa56c','#38215b','#432553','#281c45','#6a3d73','#b5829a','#91224a','#fe782a','#fff185'],
    ['#091729','#13394c','#27898d','#c9fff3','#60f7dc','#133044','#343756','#1b213c','#4d5571','#88a6a3','#436896','#ff9157','#fff798'],
    ['#230e37','#662041','#dc5642','#fff1b0','#ff945d','#331235','#4b2042','#2d1433','#753256','#d18974','#b63641','#fe6954','#ffca6a'],
    ['#0e0d33','#38216d','#8946ab','#ffe9ff','#f99ae8','#27144a','#39204c','#22143e','#5f3572','#9b6fba','#671b6a','#f96675','#ffdb96']
  ][b.world]
  const black='#130e26',cyan='#75f9eb',copper='#d16a34',shineGold='#fff49b'
  const names=['GHOST','CAT','BAT','GOBLIN','WITCH']
  const xMid=89
  let rooms=[],wave=0,remaining=b.waves[0].ms*.001,combo=0,transition=0,cursor=-1
  let night,house,stars,bats,layout,top,bottom,pitch,roomW,roomH,clockY,clockR,scale
  const haunting=b.waves.map(w=>w.rooms.filter(q=>q===w.target).length)
  function openRooms() {
    const current=b.waves[wave]
    rooms=current.rooms.map((type,i)=>({
      ...layout[i],type,id:i,done:false,fade:0,anger:0,shake:0,
      target:type===current.target,locked:type===1&&b.task===1
    }))
    remaining=current.ms*.001
  }
  // White sheet, striped kitten, bat, little green bolt-head and a red-haired
  // witch. Two poses and one blink cel are composited for each guest.
  const sprites=[]
  const wing=sprite([
    '.........kk..','.......kkvk..','.....kkvvvk..','...kkvvllvk..','..kvvllppvkk.',
    '.kvvlpppppvk.','kvvlppkkppvk.','kvppkk..kppvk','kvpk....kppvk','kkk......kkk.'
  ],{k:black,v:'#50318f',l:'#9560ed',p:'#ed75c6'})
  function guestCel(type,frame) {
    return sheet(40,34,()=>{
      const blink=frame===2
      function eye(x,y,reflection=PAPER){
        if(blink)box(x-1,y+1,4,1,black)
        else{
          box(x-1,y-1,3,5,black)
          dot(x-1,y-1,reflection)
        }
      }
      function cheek(x,y,c='#ff8697'){box(x,y,3,2,c)}
      if(type===0){
        const aqua='#68d9d9',pale='#b5fff3',cream='#ffffef'
        for(let j=0;j<3;j++){
          const c=[black,aqua,cream][j],r=11-j
          disk(20,14,r,c)
          box(20-r,14,r*2+1,10-j,c)
          for(let k=0;k<3;k++){
            const dx=12+k*8,dy=24+(k%2===0?frame===1?-1:2:frame===1?2:0)
            disk(dx,dy,4-j,c)
          }
          for(const s of [-1,1]){
            const yy=frame===1?15:19
            oval(20+s*11,yy,5-j,4-j,c)
          }
        }
        oval(20,13,10,9,pale)
        oval(19,13,9,9,cream)
        box(12,14,15,9,cream)
        box(16,5,8,1,pale)
        eye(14,14);eye(25,14)
        cheek(11,17);cheek(26,17)
        oval(20,19,2,2,black)
        box(19,20,3,1,'#f45687')
        if(frame===1){dot(9,8,PAPER);dot(27,25,cyan)}
      }else if(type===1){
        const yellow='#ffbb4d',orange='#eb7426',apricot='#fff0be',red='#b84226'
        // Curled, striped tail above two white paws.
        for(let j=0;j<2;j++){
          for(let i=0;i<9;i++){
            const x=27+sin(i*.4)*5,y=26-i+(frame===1?1:0)
            disk(x,y,3-j,j===0?black:i>6?apricot:i%4<2?orange:yellow)
          }
        }
        oval(19,25,10,6,black)
        oval(19,25,9,5,orange)
        oval(19,25,6,5,apricot)
        for(const s of [-1,1]){
          const x=19+s*10
          poly([x,2,x+s*2,17,x-s*10,11],black)
          poly([x,5,x+s,14,x-s*7,10],yellow)
          poly([x,7,x,14,x-s*5,11],'#ff7581')
        }
        oval(19,16,13,10,black)
        oval(19,16,12,9,orange)
        oval(19,15,11,8,yellow)
        box(18,7,3,5,orange)
        box(14,8,2,3,orange)
        box(23,8,2,3,orange)
        for(const x of [9,26]){box(x,15,4,2,orange);box(x+1,19,3,1,red)}
        oval(19,20,6,4,apricot)
        eye(14,15);eye(24,15)
        cheek(10,18);cheek(26,18)
        box(18,18,3,1,red)
        dot(19,19,black)
        box(16,20,3,1,black);box(20,20,3,1,black)
        for(const x of [5,28]){
          box(x,19,5,1,black)
          box(x,21,5,1,black)
        }
        box(13,25,13,2,'#ec3558')
        disk(19,27,2,black);disk(19,27,1,GOLD)
        for(const x of [12,26]){
          oval(x,29,4,3,black);oval(x,29,3,2,apricot)
          dot(x,30,orange);dot(x-2,30,orange)
        }
      }else if(type===2){
        const purple='#7742b9',lilac='#c890ff',pink='#fb6fae'
        blit(wing,0,frame===1?8:14)
        blit(wing,27,frame===1?8:14,1,true)
        for(const s of [-1,1]){
          const x=20+s*10
          poly([x,2,x+s,15,x-s*10,12],black)
          poly([x,5,x,15,x-s*7,12],pink)
        }
        oval(20,24,7,6,black);oval(20,24,6,5,purple)
        oval(20,25,3,3,lilac)
        oval(20,16,12,10,black);oval(20,16,11,9,purple)
        oval(20,15,9,7,lilac)
        for(const x of [15,25]){
          disk(x,15,4,black);box(x-1,14,3,3,GOLD);dot(x,14,black)
          if(blink)box(x-2,13,5,5,black)
        }
        box(17,20,7,2,black);box(18,21,1,2,PAPER);box(22,21,1,2,PAPER)
        box(19,18,3,1,pink)
        for(const x of [16,23])box(x,29,2,2,black)
      }else if(type===3){
        const moss='#399e7f',green='#92ee76',lime='#dbff8e',violet='#684297'
        beveled(9,22,22,10,black)
        beveled(10,23,20,8,violet)
        box(19,24,3,7,black);dot(20,27,GOLD);dot(20,30,GOLD)
        for(const x of [4,30]){
          box(x,14,6,6,black);box(x+1,15,4,3,'#b6b9db');box(x+1,15,1,3,PAPER)
        }
        beveled(8,5,24,21,black,3)
        beveled(9,8,22,17,moss)
        box(10,9,19,13,green)
        box(10,9,19,2,lime)
        box(9,6,22,4,black)
        for(let i=0;i<6;i++)box(10+i*3,8,3,2+(i*7)%4,black)
        for(const x of [14,25]){
          box(x-3,14,6,5,PAPER);eye(x,15)
          box(x-2,12,5,2,black)
        }
        box(16,21,8,1,black);dot(19,20,black);dot(21,22,black)
        for(const x of [11,27])oval(x,28,2,2,green)
      }else{
        const hair='#de4b2c',highlight='#ff9843',skin='#ffd698',purple='#5541a0'
        oval(20,19,13,11,black);oval(20,20,12,9,hair)
        for(const x of [11,28]){
          disk(x,23,4,hair);box(x-2,20,2,4,highlight)
        }
        beveled(12,24,16,8,black)
        beveled(13,25,14,5,purple)
        box(18,26,4,2,GOLD)
        oval(20,19,9,7,black);oval(20,18,9,7,skin)
        eye(16,18);eye(24,18)
        cheek(12,21);cheek(25,21);box(19,22,3,1,black)
        for(const x of [10,16,23])poly([x,12,x+6,14,x-1,18],hair)
        poly([10,14,18,1,27,3,23,5,29,14],black)
        poly([13,12,19,3,24,4,21,5,26,12],purple)
        box(12,10,15,2,PINK)
        disk(20,11,2,GOLD)
        oval(20,14,16,2,black);box(8,13,24,1,purple)
      }
    })
  }
  for(let type=0;type<5;type++)sprites.push(range(3,frame=>guestCel(type,frame)))
  function guest(type,x,y,t,s=1,phase=0){
    const blink=(t+phase)%4.3>4.14
    const frame=blink?2:(sin(t*(type===2?15:5)+phase)>0?1:0)
    const dy=sin(t*4+phase)*(type===0?2:1)
    blit(sprites[type][frame],x-20*s,y-17*s+dy,s)
  }
  function landscape(w,h,r){
    gradient(0,h,[zenith,sky,atmosphere,far,low,black])
    const x=round(41+r(13)),y=round(top*.59),radius=round(min(26,top*.24))
    glow(x,y,radius*2.25,beam,.8)
    disk(x,y,radius,moon)
    alpha(.21,()=>{
      for(let j=0;j<12;j++){
        const ph=r(PI*2),d=r(radius*.75)
        disk(x+cos(ph)*d,y+sin(ph)*d,1+round(r(4)),atmosphere)
      }
    })
    for(let i=0;i<22;i++){
      const u=r(240)-45,v=r(top*.96),width=round(r(48))
      alpha(.2+r(.24),()=>{
        box(u,v,width,1,atmosphere)
        box(u+18,v-2,round(width*.6),1,sky)
      })
    }
    for(let i=0;i<2;i++)for(let u=-5;u<w+8;){
      const y=round(top-8+r(27)+i*18),ww=round(6+r(14)),col=i?low:far
      box(u,y,ww,h-y,col)
      poly([u-2,y+2,u+ww/2,y-8-r(17),u+ww+2,y+2],col)
      for(let row=0;row<9;row++)for(let j=0;j<2;j++)if(r()>.58)
        box(u+2+j*4,y+6+row*7,2,3,i?lit:trim)
      u+=ww
    }
    // Crooked, bare branches frame the sky from both sides.
    for(const s of [-1,1]){
      const xx=s===1?0:w-1
      line(xx,top+13,xx+s*3,top-33,black,3)
      line(xx,top-27,xx+s*8,top-49,black,2)
      line(xx+s*8,top-49,xx+s*5,top-63,black)
      line(xx,top-31,xx+s*14,top-38,black)
      line(xx+s*14,top-38,xx+s*16,top-45,black)
      line(xx+s*7,top-47,xx+s*18,top-53,black)
    }
  }
  function spire(x,y,height,rad){
    const a=b.roof===2?trim:brick
    box(x-rad,y-21,rad*2+1,24,black)
    box(x-rad+1,y-20,rad*2-1,23,wall)
    box(x+rad-3,y-21,3,21,low)
    for(let j=0;j<3;j++){
      const xx=x+(j-1)*5
      beveled(xx-2,y-17,4,11,black,1)
      box(xx-1,y-16,2,8,lit)
      box(xx-1,y-15,1,7,ray)
    }
    for(const v of [0,1,2]){
      const w=rad+4-v*2
      poly([x-w,y-17-v,x-w+5,y-24-v,x,y-height+v*2,x+w-5,y-24-v,x+w,y-17-v],[black,a,low][v])
    }
    for(let j=0;j<3;j++)box(x-rad+2+j*2,y-24-j*4,(rad-2-j*2)*2+1,1,brick)
    line(x,y-height-9,x,y-height+3,black)
    disk(x,y-height-8,2,black);dot(x,y-height-9,lit)
    box(x-rad-4,y-17,rad*2+9,2,black)
    box(x-rad-2,y-17,rad*2+5,1,trim)
    box(x-rad-2,y-3,rad*2+5,2,black)
  }
  function cornice(x,y,w){
    box(x,y,w,6,black)
    box(x+1,y+1,w-2,1,trim)
    box(x+2,y+2,w-4,2,brick)
    box(x+5,y+3,w-10,1,wall)
    for(let u=x+4;u<x+w-5;u+=8)box(u,y+4,4,1,low)
  }
  function vine(x,y,len,r){
    for(let j=0;j<len;j++){
      const u=x+round(sin(j*.33)*1.6)
      dot(u,y+j,black)
      if(j%3!==0)continue
      const d=(j%2?1:-1)
      line(u,y+j,u+2*d,y+j+1,black,2)
      box(u+2*d,y+j,2,3,r()>.5?'#30526a':'#346259')
      dot(u+2*d,y+j,trim)
    }
  }
  function arched(x,y,w,h,c) {
    const r=min(9,round(w*.25))
    box(x-floor(w/2),y+r,w,h-r,c)
    for(let i=0;i<r;i++){
      const inset=round(r-sqrt(r*r-(r-i-.15)*(r-i-.15)))
      box(x-floor(w/2)+inset,y+i,w-inset*2,1,c)
    }
  }
  function opening(room,r) {
    const {x,y}=room
    const h=roomH,u=x-floor(roomW*.5),v=y-floor(roomH*.5)
    arched(x,v-3,roomW+6,h+6,black)
    arched(x,v-2,roomW+4,h+4,trim)
    arched(x,v-1,roomW+2,h+3,brick)
    arched(x,v,roomW,h+1,black)
    arched(x,v+2,roomW-4,h-2,'#71264a')
    arched(x,v+3,roomW-6,h-3,lit)
    gradient(v+7,h-7,[lit,ray,lit],u+3,roomW-6)
    box(u+6,v+7,1,h-7,'#ffe58f77')
    box(u+roomW-8,v+7,1,h-7,'#ffe58f77')
    for(let j=0;j<5;j++){
      const d=round(r(3))
      box(u+4+j*6,v+h-5-d,4,5+d,'#c33d4455')
    }
    box(x-4,v-3,9,4,black)
    box(x-3,v-3,7,3,trim)
    box(x-2,v-2,5,2,brick)
    if(b.trim%2===0)dot(x,v-2,ray)
    for(const s of [-1,1]){
      const xx=x+s*(floor(roomW/2)+1)
      box(xx-1,v+9,3,h-10,black)
      box(xx,v+8,2,h-9,brick)
      box(xx-1,v+9,1,h-9,trim)
      box(xx-2,v+7,5,3,black)
      box(xx-1,v+7,3,1,trim)
    }
  }
  function masonry(w,h,r){
    box(11,top-4,157,h-top+4,black)
    box(14,top,151,h-top,low)
    for(let j=0;j<3;j++){
      const xx=xMid+(j-1)*49
      box(xx-22,top,45,h-top,wall)
      for(let y=top;y<h;y+=4)for(let x=xx-21+(y%8?0:4);x<xx+17;x+=9)
        if(r()>.59)box(x,y,8,3,r()>.5?brick:low)
      for(let s=-1;s<=1;s+=2){
        box(xx+s*23,top,2,h-top,black)
        box(xx+s*22,top,1,h-top,brick)
      }
    }
    for(let i=0;i<2;i++){
      const x=i?138:52
      box(x-4,top-36,9,26,black)
      box(x-3,top-35,6,25,brick)
      box(x-5,top-37,11,4,black)
      box(x-4,top-36,9,1,trim)
      for(let j=0;j<3;j++)box(x-3+j%2*2,top-31+j*5,4,3,low)
    }
    // Slate roof, dormer and two asymmetric turrets.
    poly([8,top,31,top-29,147,top-29,172,top],black)
    poly([12,top-2,33,top-27,145,top-27,169,top-2],low)
    for(let i=0;i<6;i++){
      const y=top-27+i*4
      box(33-i*3,y,113+i*6,1,brick)
      for(let x=33-i*3;x<146+i*3;x+=7)box(x,y,1,3,wall)
    }
    spire(18,top+1,min(53,top-20),10)
    spire(160,top+1,min(b.roof===1?68:56,top-14),11)
    const peak=clockY-clockR-9
    for(let i=0;i<4;i++){
      poly([xMid-34+i*2,top-5,xMid,peak+i*2,xMid+34-i*2,top-5],
        [black,trim,brick,wall][i])
    }
    line(xMid,peak-7,xMid,peak,black,2)
    disk(xMid+1,peak-7,2,black)
    dot(xMid,peak-8,ray)
    for(const side of [-1,1]){
      const x=xMid+side*18
      box(x-1,clockY,3,top-clockY-6,black)
      box(x,clockY+2,1,top-clockY-10,lit)
    }
    for(let i=0;i<=b.rows;i++)cornice(7,round(top+i*pitch)-5,165)
    for(const room of layout)opening(room,r)
    for(let i=0;i<b.rows;i++)for(let j=0;j<4;j++){
      const x=15+49*j,y=round(top+i*pitch)
      if(r()>.31)vine(x,y,round(r(pitch*.52)+3),r)
      if(i%2===j%2){
        const v=y+round(pitch*.52)
        box(x-2,v-1,5,8,black)
        box(x-1,v,3,5,lit)
        box(x,v+1,1,3,ray)
        glow(x,v+2,6,lit,.58)
      }
    }
    // Fenced entrance below the playable rooms.
    arched(xMid,bottom+5,37,53,black)
    arched(xMid,bottom+7,33,51,brick)
    arched(xMid,bottom+9,29,49,low)
    box(xMid,bottom+10,1,44,black)
    for(const s of [-1,1]){
      const x=xMid+s*6
      arched(x,bottom+14,8,16,black)
      box(x-3,bottom+17,6,11,lit);box(x-2,bottom+19,4,9,ray)
      box(x,bottom+16,1,13,black);box(x-3,bottom+21,6,1,black)
      for(let j=0;j<3;j++){
        const u=xMid+s*(28+j*19)
        box(u-4,bottom+5,9,53,black)
        box(u-3,bottom+6,7,49,brick)
        box(u-2,bottom+9,4,46,low)
      }
    }
    for(let i=0;i<8;i++){
      const u=19+i*3,v=bottom+40+i*5
      box(xMid-u,v,u*2,5,black)
      box(xMid-u+2,v,u*2-4,2,brick)
    }
    for(let x=-2;x<W;x+=5) {
      if(abs(x-xMid)<35)continue
      const v=bottom+11+round(6*cos(x*.05))
      box(x,v,2,h-v,black)
      poly([x-2,v+2,x+1,v-4,x+3,v+2],black)
    }
    for(let j=0;j<2;j++){
      box(0,bottom+22+j*10,xMid-33,2,black)
      box(xMid+33,bottom+22+j*10,W-xMid-33,2,black)
    }
    for(let j=0;j<6;j++){
      const x=j<3?8+j*18:142+(j-3)*19
      const y=bottom+10+round(cos(x*.05)*6)
      disk(x,y,3,black);box(x-1,y-2,2,1,trim)
      box(x-1,y+1,3,h-y,black)
    }
    // Low mist catches the lamps along both sides of the front walk.
    for(let i=0;i<14;i++){
      const x=r(240)-25,y=h-27+r(26)
      alpha(.07+r(.12),()=>oval(x,y,18+r(29),2+r(6),atmosphere))
    }
    gradient(h-37,37,['#140e2800','#140e28a0',black])
  }
  function resize(){
    const h=S.h
    top=S.top+clamp(round((S.bottom-S.top)*.24),40,85)
    bottom=S.bottom-23
    pitch=(bottom-top)/b.rows
    roomW=39
    roomH=clamp(floor(pitch)-10,20,53)
    scale=min(1,(roomH-2)/32)
    clockY=top-19
    clockR=12
    layout=range(b.rows*3,i=>({
      x:xMid+(i%3-1)*49,
      y:round(top+pitch*(floor(i/3)+.5))-2
    }))
    const r=random(b.seed)
    night=sheet(W,h,(u,v)=>landscape(u,v,r))
    house=sheet(W,h,(u,v)=>masonry(u,v,r))
    stars=range(57,()=>[r(W),r(top-8),r(8)])
    bats=range(7,()=>[r(W),r(top*.36)+13,5+r(16),r(7)])
    if(!rooms.length)openRooms()
    else rooms.forEach((q,i)=>Object.assign(q,layout[i]))
  }
  function flyingBat(x,y,t,s=1){
    const d=round(sin(t*12)*2)
    transformed(x,y,s,()=>{
      box(-1,-1,3,3,black)
      dot(-1,-2,black);dot(1,-2,black)
      for(const side of [-1,1]){
        line(0,0,side*3,d-1,black)
        line(side*3,d-1,side*6,d,black)
        line(side,1,side*3,d,black)
        dot(side*4,d,black)
      }
    })
  }
  function backdrop(t){
    blit(night,0,0)
    for(const [x,y,a] of stars){
      const v=sin(a+t*2)
      if(v>.89)shine(x,y,1,moon)
      else if(v>-.6)dot(x,y,trim)
    }
    for(const [u,v,z,a] of bats)flyingBat((u+t*z)%(W+20)-10,v+sin(t*2+a)*4,t+a)
    for(let i=0;i<3;i++){
      const x=(i*67+t*7)%(W+40)-18,y=round(top*.45)+i*8
      alpha(.28,()=>{
        box(x,y,31,1,atmosphere)
        box(x+15,y+1,21,1,atmosphere)
        box(x-7,y-2,22,1,atmosphere)
      })
    }
  }
  function facade(t){
    blit(house,0,0)
    for(const side of [-1,1]){
      const x=xMid+side*28,y=bottom+8
      glow(x,y+4,13,lit,.46+.16*sin(t*7))
      beveled(x-4,y,9,11,black,2)
      box(x-2,y+2,5,6,lit);box(x-1,y+2,3,6,ray)
      box(x,y+2,1,6,black)
      box(x-5,y,11,1,black)
      poly([x-4,y,x,y-5,x+4,y],black)
    }
    for(let i=0;i<8;i++){
      const x=i<4?6:172
      const u=x+6*sin(t*.8+i*4),v=(top+i*46-t*8+S.h)%S.h
      if(v>top){
        glow(u,v,6,beam,.42)
        dot(u,v,moon)
      }
    }
  }
  function portrait(t) {
    const x=xMid,y=clockY,target=b.waves[wave].target
    disk(x,y,clockR+2,black)
    disk(x,y,clockR+1,trim)
    disk(x,y,clockR,black)
    if(b.task===2){
      disk(x,y,clockR-1,lit)
      guest(target,x,y,t,.72)
      text('TAP',x-21,y-3,shineGold,1,'right')
      text(names[target],x+21,y-3,shineGold,1,'left')
      shine(x+11,y-10,2,shineGold)
    }else{
      disk(x,y,clockR-1,lit)
      disk(x,y,clockR-2,ray)
      for(let j=0;j<12;j++){
        const a=j*PI/6
        dot(x+sin(a)*8,y+cos(a)*8,black)
      }
      const a=t*.45-.3
      line(x,y,x+sin(a)*7,y-cos(a)*7,black)
      line(x,y,x+sin(a*.1+1)*4,y+cos(a*.1+1)*4,black,2)
      dot(x,y,shutter)
    }
  }
  function drapes(x,y,closed,front) {
    const h=roomH,w=roomW,v=y-floor(h/2)+1
    const fade=clamp(closed,0,1)
    for(let j=0;j<2;j++){
      const side=j===0?-1:1
      const u=x+side*floor(w/2)
      const size=round(lerp(3,w/2,fade))
      if(!front){
        box(side<0?u+2:u-size-1,v+6,size,h-6,black)
        box(side<0?u+2:u-size,v+5,size-1,h-5,shutter)
        for(let i=3;i<size;i+=4){
          box(u-side*i,v+4,1,h-5,'#ef64604f')
          box(u-side*(i+1),v+4,1,h-5,'#310f486e')
        }
      }else{
        for(let i=1;i<=7;i++){
          const dx=7-i
          const t=2+round(dx*dx*.19)
          const xx=u-side*(i+1)
          box(xx,v+max(2,dx-2),1,t,shutter)
          dot(xx,v+max(2,dx-2)+t,trim)
        }
        box(u-side*3,v+round(h*.56),2,2,copper)
        dot(u-side*3,v+round(h*.56),ray)
      }
    }
    if(front&&fade>.56){
      // Gold cords follow the drape of real fabric across the closed rooms.
      const drop=max(4,round(h*.14))
      for(const s of [-1,1])for(let j=0;j<=16;j++){
        const yy=v+4+round(sin(j*PI/16)*drop)+round(j*.08)
        const u=x+s*j
        box(u,v+3+(j>13?2:0),1,yy-v-2,wall)
        box(u,v+4+(j>13?2:0),1,yy-v-4,shutter)
        dot(u,yy,trim)
        if(j%4<2)dot(u,yy-2,'#ffb87066')
      }
      box(x-1,v+3,3,7,low)
      box(x,v+4,1,4,trim)
      dot(x,v+9,ray)
      for(const s of [-1,1]){
        const u=x+s*13
        box(u,v+8,1,min(10,h-11),copper)
        box(u-1,v+min(17,h-5),3,3,trim)
        dot(u,v+min(17,h-5),ray)
      }
      box(x,v+12,1,h-13,low)
      box(x-1,v+round(h*.71),1,round(h*.26),shutter)
    }
  }
  function bars(x,y,shake) {
    const u=round(x+sin(shake*70)*shake*5),h=roomH-7,v=y-floor(roomH/2)+5
    for(const dx of [-14,-9,9,14]){
      const xx=u+dx
      box(xx-1,v,3,h,black)
      box(xx,v,1,h,'#8678a8')
      dot(xx,v+3,'#ddd0f3')
    }
    box(u-17,v+h-5,35,3,black)
    box(u-16,v+h-5,33,1,trim)
    const cy=v+h-5
    transformed(u,cy,h<24?.72:1,()=>{
      oval(0,-3,4,5,black);oval(0,-3,3,4,PAPER);oval(0,-3,2,3,black)
      beveled(-6,-3,13,11,black)
      beveled(-5,-2,11,9,copper,1)
      beveled(-5,-2,11,7,GOLD,1)
      box(-4,-2,9,1,PAPER)
      box(-1,0,3,2,black);box(0,2,1,2,black)
    })
  }
  function windowAt(room,t){
    const {x,y,type,id,done,fade,locked}=room
    const closed=transition>0?min(1,(.23-transition)*8):type<0?1:done?1-fade/.3:0
    drapes(x,y,closed,false)
    const h=roomH,w=roomW
    const edge=y-floor(h/2)+h
    if(type>=0 && (!done||fade>0)){
      const jump=done?(1-fade/.3)*18:0
      const x0=x+round(sin(room.shake*52)*room.shake*8)
      const y0=y+(roomH>34?min(5,(roomH-34)*.5):1)
      const half=max(0,round(21*(1-closed)))
      clip(x-half,y-floor(h/2),2*half,h+1,()=>{
        if(!done && type===0)glow(x,y,18,cyan,.56)
        alpha(done?fade/.3:1,()=>guest(type,x0,y0-jump,t,scale,id*.68))
        if(locked&&!done)bars(x,y,room.shake)
        if(room.anger>0)alpha(room.anger*2.5,()=>box(x-16,y-floor(h/2),32,h,PINK))
      })
    }
    drapes(x,y,closed,true)
    const xx=x-floor(w/2)-3
    box(xx,edge,w+6,4,black)
    box(xx+1,edge,w+4,1,trim)
    box(xx+2,edge+1,w+2,1,brick)
    for(let j=0;j<3;j++)box(x-8+j*7,edge+2,3,1,wall)
    if(cursor===id){
      for(const side of [-1,1])for(const v of [-1,1]){
        const x0=x+side*20,y0=y+v*floor(h*.5)
        line(x0,y0,x0-side*6,y0,cyan,2)
        line(x0,y0,x0,y0-v*6,cyan,2)
      }
    }
  }
  function draw(){
    const t=S.t
    backdrop(t)
    facade(t)
    portrait(t)
    for(const room of rooms)windowAt(room,t)
    const target=b.waves[wave].target
    hud((x,y)=>guest(target,x,y,t,.47))
    if(S.phase==='idle'){
      cue(['TAP WHITE GHOSTS','TAP EACH CAT TWICE','MATCH THE PORTRAIT'][b.task],S.bottom-10,ray)
    }else if(S.phase==='play'){
      const ratio=remaining*1000/b.waves[wave].ms
      const width=round(153*clamp(ratio,0,1))
      box(10,top-6,158,5,black)
      box(12,top-5,width,3,ratio>.28?cyan:PINK)
      box(12,top-5,width,1,PAPER)
      if(width>1)shine(12+width,top-4,1+round(abs(sin(t*9))),PAPER)
      text('WAVE '+(wave+1)+'/'+b.waves.length,89,S.bottom-10,PAPER)
      if(combo>2)text('X'+combo,16,S.bottom-10,GOLD,1,'left')
    }
  }
  function wrapWave(){
    if(transition>0)return
    const missed=rooms.some(q=>!q.done&&q.target)
    if(missed)combo=0
    else {
      const bonus=50+floor(max(0,remaining)*50)
      pop(29,S.top+27,'+'+bonus,shineGold)
      S.score+=bonus
    }
    transition=.23
  }
  function step(dt){
    for(const room of rooms){
      room.fade=max(0,room.fade-dt)
      room.anger=max(0,room.anger-dt)
      room.shake=max(0,room.shake-dt)
    }
    if(transition>0){
      transition=max(0,transition-dt)
      if(transition<=0){
        const possible=haunting.slice(wave+1).reduce((sum,n)=>sum+n,0)
        if(wave===b.waves.length-1||S.progress+possible<b.goal){finish(false);return}
        wave++
        openRooms()
        cursor=cursor>=0?0:-1
      }
    }else{
      remaining=max(0,remaining-dt)
      if(!remaining)wrapWave()
    }
  }
  function down(x,y,hold,key){
    if(transition>0)return
    const keyboard=key==='space'
    if(keyboard&&cursor<0)cursor=0
    if(!keyboard)cursor=-1
    const q=keyboard?rooms[cursor]:rooms.find(o=>abs(x-o.x)<=23&&abs(y-o.y)<=pitch*.49)
    if(!q||q.done||q.type<0)return
    q.shake=.2
    if(!q.target){
      q.anger=.32
      q.done=true
      q.fade=.3
      combo=0
      burst(q.x,q.y,[PINK,'#ff6b46',brick],10)
      pop(q.x,q.y-9,'-1 HP',PINK)
      hurt()
      return
    }
    if(q.locked){
      q.locked=false
      S.score+=25
      burst(q.x,q.y+7,[GOLD,shineGold,copper],9)
      ping(1150,420,.07,'triangle',.84)
      return
    }
    q.done=true
    q.fade=.3
    combo++
    const pts=100+20*min(10,combo-1)
    S.score+=pts
    S.progress++
    burst(q.x,q.y,[shineGold,cyan,PAPER,GOLD],15)
    pop(q.x,q.y-8,'+'+pts,shineGold)
    ping(450+20*min(10,combo),1350,.12,'square',.32)
    if(S.progress>=b.goal){finish(true);return}
    if(!rooms.some(o=>o.target&&!o.done))wrapWave()
  }
  function up(){}
  function select(dir){
    if(cursor<0)cursor=dir>0?0:rooms.length-1
    else cursor=(cursor+dir+rooms.length)%rooms.length
  }
  function trophy(x,y){guest(b.waves[wave].target,x,y,S.t)}
  const instructions=['Tap the white ghosts.', 'Tap each caged cat twice.', 'Tap the guests matching the portrait above the windows.'][b.task]+
    ' Wrong guests cost a heart. Use left and right to select a window and Space to tap it.'
  return {draw,step,down,up,select,resize,trophy,instructions,expired:'DAYBREAK',cleared:['ALL CLEAR','CATS SAFE','CHECKED IN'][b.task]}
})
