'use strict'

const SkyArt=(()=>{
  const palettes=[
    ['#1674cf','#43c9ff','#a2fcf5','#fff3b1','#fffede','#f4ffff','#a6dcff','#7dadde','#70bcd0','#3881b7','#84e89b'],
    ['#7845ac','#f389a4','#ffc78b','#fff48f','#fffccd','#fff0cf','#ffbf9e','#db859e','#ed9891','#a15a88','#ffc582'],
    ['#17124b','#4a35a0','#755ece','#38cfe1','#fff8bb','#bdb9ff','#817bd8','#5e52aa','#5545a4','#352f77','#8bd5d8'],
    ['#7446c8','#c082ef','#ffbdf4','#fff3b6','#fff5ff','#fff6fc','#e7b2fa','#bc8bdb','#b28bd1','#7853b8','#ffd399']
  ]
  const birds=[
    ['#fff5a9','#ffce36','#f69022','#d35d23','#e63946','#ff9368'],
    ['#c4ffe6','#45ded4','#24a7ca','#257093','#eb4245','#ff9156'],
    ['#ffe5c5','#ff969e','#ed577a','#a93a6d','#258cdc','#75deff']
  ]
  const ink='#362035'
  const gold=(y,h)=>vertical(y,h,'#fff3a3','#ffce40','#eb7c29','#ad3f31')
  function cloud(x,y,s,tint,shade,variant=0) {
    local(x,y,0,s*(variant%2?-1:1),s)
    const h=variant%3===1?31:42
    c.beginPath()
    c.moveTo(-62,8)
    c.bezierCurveTo(-95,8,-90,-16,-63,-11)
    c.bezierCurveTo(-58,-29,-45,-27,-35,-22)
    c.bezierCurveTo(-22,-h-15,13,-h-7,18,-23)
    c.bezierCurveTo(28,-35,46,-30,49,-13)
    c.bezierCurveTo(84,-21,94,5,65,7)
    c.quadraticCurveTo(-7,13,-62,8)
    paint(vertical(-h,h+11,tint,tint,shade))
    curve(-60,-13,-52,-24,-41,-21,'#ffffff64',2)
    oval(-54,12,28,2.8,shade)
    oval(21,14,18,2,shade)
    oval(61,12,7,1,shade)
    end()
  }
  function balloon(x,y,s,T,theme=0) {
    local(x,y,0,s)
    const tint=['#f9544d','#04accc','#ffac38','#fd72b6'][theme%4]
    line(-5,11,-4,23,'#814660',1.2)
    line(5,11,4,23,'#814660',1.2)
    path([-6,22,6,22,4,28,-4,28],vertical(22,6,'#ffcb74','#a55b51'),'#844665',1.1)
    c.beginPath()
    c.moveTo(-6,15)
    c.bezierCurveTo(-13,5,-23,-6,-18,-19)
    c.bezierCurveTo(-13,-34,12,-34,18,-19)
    c.bezierCurveTo(23,-6,13,5,6,15)
    paint(tint,'#8a4660',1.1)
    for(const side of [-1,1]) {
      local(0,0,0,side,1)
      c.beginPath()
      c.moveTo(0,-29)
      c.bezierCurveTo(10,-24,6,-1,2,14)
      c.lineTo(5,14)
      c.bezierCurveTo(17,-3,19,-27,0,-29)
      paint('#fff4be')
      end()
    }
    rect(-6,12,12,3,1,'#ca5650','#853b43',.8)
    shine(-9,-19,4.6,2.3,-.65)
    end()
  }
  function turbine(x,y,s,T,a) {
    local(x,y,0,s)
    path([-3,4,-1,-34,1,-34,3,4],T[5])
    local(0,-34,a)
    for(let i=0;i<3;i++) {
      c.rotate(TAU/3)
      path([0,0,-2,-7,1,-22,2,-7],T[5])
    }
    dot(0,0,2.7,T[7])
    end()
    end()
  }
  function islands(x,y,scale,T,seed) {
    const rand=stream(seed)
    local(x,y,0,scale)
    path([-54,0,-43,20,-21,27,-16,43,1,54,10,31,28,26,37,12,48,9,53,-1],
      vertical(-2,50,T[9],T[8],T[7]))
    path([-42,-1,-30,16,-25,4,-13,26,-8,10,-2,23,10,10,37,13,53,-1],T[9]+'ab')
    for(let i=0;i<6;i++) {
      const xx=i*16-37
      const h=10+rand()*46
      if(i===3) {
        turbine(xx,-5,1.35,T,rand()*4)
        continue
      }
      rect(xx-7,-h,15,h+8,5,vertical(-h,h,T[8],T[9]))
      path([xx-9,-h+1,xx,-h-12,xx+9,-h+1],T[7])
      for(let j=0;j<h/10-1;j++) box(xx-3,5-h+9*j,3,4,T[4])
    }
    for(let i=0;i<13;i++) {
      const xx=-54+i*9, r=6+rand()*7
      dot(xx,-r*.4,r,vertical(-r,2*r,T[10],T[8]))
    }
    curve(-55,2,0,17,55,0,T[8],9)
    line(-27,12,-27,52,'#e0ffff7a',4)
    line(-21,11,-21,44,'#e0ffff70',2)
    dot(-26,56,1.6,'#e0ffff8f')
    end()
  }
  function sky(g) {
    const T=palettes[g.theme], rand=stream(g.decor)
    const night=g.theme===2
    const dir=g.pads[1].dir
    box(V.left-3,V.top-3,V.right-V.left+6,V.bottom-V.top+6,vertical(V.top,V.bottom-V.top,T[0],T[1],T[2],T[3]))
    const sx=dir===1?283:74, sy=62
    local(sx,sy)
    if (!night) {
      for(let j=0;j<17;j++) {
        c.rotate(TAU/17)
        path([0,0,-20,690,92,671],vertical(0,630,'#fff5bd44','#f8f4c100'))
      }
    } else {
      c.save()
      c.globalAlpha=.22
      oval(0,0,88,16,null,'#ffd6ec',3,-.28)
      oval(0,0,94,21,null,'#ffd6ec',1,-.28)
      end()
    }
    dot(0,0,137,radial(0,0,137,'#fffde7d6','#fff2c68e','#fff1b100'))
    dot(0,0,45,null,'#fffcde52',2)
    dot(0,0,40,'#ffffe77a')
    dot(0,0,34,vertical(-35,70,'#fffffa',T[4]))
    if(night) {
      for(let i=0;i<12;i++) {
        const a=rand()*TAU,r=rand()*25
        dot(cos(a)*r,sin(a)*r,2+rand()*6,'#b28f9728')
      }
    }
    end()
    for(let i=0;i<90;i++) {
      const x=V.left+rand()*(V.right-V.left), y=V.top+rand()*390
      if(night) dot(x,y,rand()*1.5,'#fff4cfa8')
      else oval(x,y,rand()*22,rand()*1.4,'#fffce035',null,0,-.08)
      if(i%7===0) gleam(x,y,rand()*4,'#fff7dccf')
    }
    const clouds=[[-33,41,1.04],[268,98,.74],[90,144,.57],[375,228,.75],[-24,285,.86],[172,310,.33]]
    c.save()
    for(let i=0;i<clouds.length;i++) {
      const [xx,y,s]=clouds[i]
      c.globalAlpha=.41+(i%3)*.1
      cloud(dir===1?xx:360-xx,y,s,T[5],T[6],i)
    }
    c.globalAlpha=.45
    islands(dir===1?45:320,231,.71,T,g.decor)
    islands(dir===1?288:76,349,.99,T,g.decor+2)
    end()
    for(let j=0;j<3;j++) {
      c.save()
      c.globalAlpha=.5+j*.2
      const y=402+j*86
      for(let i=-1;i<7;i++) cloud(i*78,y+rand()*21,1+rand()*.75,T[j===2?5:6],T[7],i+2)
      end()
    }
    box(V.left-2,473,V.right-V.left+4,V.bottom-470,vertical(473,max(1,V.bottom-473),T[7]+'00',T[7],T[9]))
    for(let i=-1;i<7;i++) cloud(i*76,555+rand()*75,1.2+rand()*.63,T[5],T[6],i+3)
    for(let j=0;j<2;j++) {
      const xx=dir===1?86+j*137:273-j*138,y=118+j*148
      for(let i=0;i<4;i++) {
        const x=xx+(i%2?1:-1)*i*8
        const yy=y+abs(i)*8-16
        curve(x-5,yy-2,x-2,yy-2,x,yy+1,T[9]+'8c',1.4)
        curve(x+5,yy-3,x+2,yy-2,x,yy+1,T[9]+'8c',1.4)
      }
    }
  }
  function parcel(x,y,s=1,angle=0) {
    local(x,y,angle,s)
    rect(-11,-10,22,20,3,vertical(-10,20,'#ffdc8f','#eea64a','#a85329'),ink,1.6)
    rect(-12,-10,24,5,1.8,'#ffc464',ink,1.2)
    rect(-4,-10,6,20,1,'#e24533','#7b251a',.8)
    line(-2,-10,-2,9,'#ffab69',1)
    rect(3,-2,6,5,.8,'#fff8ce','#b5642b',.6)
    for(const side of [-1,1]) oval(-1+side*3,-11,3.5,2.1,null,'#ac392f',1.35,-side*.43)
    end()
  }
  function letter(x,y,s,angle=0) {
    local(x,y,angle,s)
    rect(-14,-9,28,18,2,'#fff6ce',ink,1.4)
    path([-13,8,-2,-2,2,-2,13,8],null,'#d7926c',1.2)
    path([-13,-8,0,3,13,-8],'#fffef2','#a75248',1.15)
    heart(0,1,4.6)
    end()
  }
  function hero(x,y,size,dir,kind,t,air=0,turn=0,squash=0,blink=false) {
    const B=birds[kind]
    local(x,y,turn*dir,dir*size*(1+squash*.14),size*(1-.2*squash))
    const flap=sin(t*(air?23:6))
    // Long silk scarf and wrapped parcel.
    local(-10,8,.1+flap*.08)
    c.beginPath()
    c.moveTo(1,5)
    c.bezierCurveTo(-11,1,-25,17,-43,8-flap*2)
    c.lineTo(-37,4-flap*3)
    c.lineTo(-45,-2-flap*2)
    c.bezierCurveTo(-26,5,-13,-11,1,-4)
    paint(vertical(-4,14,B[5],B[4],'#af2843'),ink,1.9)
    curve(-5,-2,-19,-4,-29,4,'#fff5d392',1.4)
    end()
    parcel(-22,11,1.07,-.19)
    // Tiny paddling feet under the flight suit.
    for(const side of [-1,1]) {
      local(side*9+2,24+flap*air*side*2,side*(air?.25:.06))
      oval(0,0,7.6,3.5,vertical(-3,7,'#ffbc4a','#f97a2f'),ink,1.8)
      line(3,-.6,6,-.7,'#cb4121',.8)
      end()
    }
    oval(0,8,19.5,17.7,vertical(-7,31,B[1],B[2]),ink,2)
    oval(5,11,13,11.5,vertical(1,21,'#fff9dd','#ffe3a7'))
    rect(-18,0,37,9,4.5,vertical(0,9,B[5],B[4],'#b51f41'),ink,1.6)
    dot(9,6,3.6,'#fff7a0','#9e4627',.8)
    // Foreground wing has two notched feathers.
    local(-13,10,-.47+flap*(air?.94:.17))
    c.beginPath()
    c.moveTo(6,0)
    c.bezierCurveTo(2,-9,-10,-6,-19,-3)
    c.quadraticCurveTo(-21,2,-13,4)
    c.quadraticCurveTo(-13,10,-6,9)
    c.quadraticCurveTo(-2,13,4,6)
    c.closePath()
    paint(vertical(-5,16,B[0],B[1],B[2]),ink,1.8)
    curve(-15,2,-11,5,-8,4,B[3],1)
    curve(-10,6,-6,8,-4,6,B[3],1)
    end()
    // Polished aviator helmet with a strap, blue lenses and an ear flap.
    oval(0,-10,26,23,radial(-8,-21,39,B[0],B[1],B[1],B[2]),ink,2.25)
    oval(8,-4,17,13,'#fff2b5a1')
    c.beginPath()
    c.moveTo(-25,-6)
    c.bezierCurveTo(-32,-13,-26,-38,0,-38)
    c.bezierCurveTo(13,-38,23,-30,25,-18)
    c.quadraticCurveTo(6,-23,-13,-13)
    c.lineTo(-15,-4)
    c.closePath()
    paint(vertical(-38,32,'#c87a4b','#945237','#5f2c31'),ink,2.1)
    c.beginPath()
    c.moveTo(-9,-36)
    c.quadraticCurveTo(1,-38,8,-21)
    c.lineTo(16,-20)
    c.quadraticCurveTo(9,-39,-4,-38)
    paint('#f4b563','#7f3c2e',.82)
    arc(-2,-12,22,3.88,4.48,'#ffce898e',1.7)
    rect(-28,-15,12,18,6,vertical(-15,18,'#9a6441','#713636'),ink,1.8)
    dot(-22,-6,4.1,gold(-11,9),ink,1.2)
    dot(-22,-6,1.3,'#af6330')
    local(5,-22,-.1)
    line(-30,0,17,0,ink,8)
    line(-30,0,17,0,'#e7a058',4.2)
    for(const side of [-1,1]) {
      const xx=side*10.2
      oval(xx,0,10.1,8.8,gold(-8,17),ink,1.8)
      oval(xx,0,7.1,6.2,vertical(-6,13,'#292657','#176ba0','#69eeef'),ink,1.1)
      oval(xx-2.4,-2,3.1,1.4,'#e3fffd',null,0,-.59)
      dot(xx+2.5,.6,1,'#baf9fe')
      line(xx+2,-4,xx-4,3,'#feffff55',1.6)
    }
    end()
    for(const side of [-1,1]) {
      const xx=8+side*9.6
      oval(xx+side*2,-.8,4.1,2.5,'#ff665b8d')
      if(blink) curve(xx-2.6,-5,xx,-2,xx+2.6,-5,ink,1.9)
      else {
        oval(xx,-5.7,2.7,3.8,ink)
        dot(xx-.7,-6.9,1.05,'#fff')
      }
    }
    oval(10,1,5.4,3.2,'#fb8437',ink,1.25)
    c.beginPath()
    c.moveTo(4,0)
    c.quadraticCurveTo(7,-5,12,-3.9)
    c.quadraticCurveTo(18,-3,18,0)
    c.quadraticCurveTo(9,2,4,0)
    paint('#ffbf40',ink,1.35)
    line(9,-2.3,12,-2.3,'#ffe076',.9)
    end()
  }
  function propeller(x,y,s,t) {
    local(x,y,0,s)
    const p=cos(t*26)
    oval(0,1,24,5,'#fffef473')
    oval(0,0,24,4,null,'#fff5cf70',1.5)
    for(const side of [-1,1]) {
      local(0,0,.08*sin(t*26),side*p,1)
      oval(12,0,13,2.8,vertical(-2,5,'#ffefe1','#ec734e'),ink,1)
      line(20,-1,20,1.5,'#fffeca',2)
      end()
    }
    dot(0,0,4,gold(-3,7),ink,1.4)
    end()
  }
  function platform(x,y,r,t,skin,squash=0,target=false,ready=false,final=false,dir=1) {
    local(x,y,0,r/48)
    const band=['#f64a3d','#1389d0','#ef5c96'][skin]
    const light=['#ffa74e','#56eddf','#ffb562'][skin]
    const dark=['#93233e','#234b98','#b03665'][skin]
    if(target) {
      // Pennant marks the receiving nest and stays clear of the landing deck.
      local(34*dir,0,0,dir,1)
      line(0,0,0,-42,ink,3.5)
      line(0,-2,0,-42,'#ffe4a9',1.5)
      dot(0,-44,3.1,'#ffd641',ink,1.3)
      const flag=final?'#ffe43f':band
      path([1,-42,24,-39+sin(t*5)*1.7,19,-31,23,-25,1,-27],flag,ink,1.4)
      if (final) {
        for(let i=0;i<3;i++) for(let j=0;j<2;j++) if((i+j)%2===0) box(2+i*6,-40+j*6,6,6,ink)
      } else letter(10,-34,.58,.04*sin(t*5))
      end()
    }
    const piston=13-8*squash
    rect(-6,10,12,28+piston,3,linear(-6,0,6,0,'#9c6675','#fff6d5','#63708d'),ink,2)
    for(let j=0;j<3;j++) {
      const yy=23+j*(piston+5)/3
      line(-12,yy,12,yy+4,ink,5.5)
      line(-12,yy,12,yy+4,'#ffc434',3.3)
      line(-7,yy+.1,0,yy+1.5,'#fff3a8',1)
    }
    rect(-15,28+piston,30,9,4,gold(27+piston,10),ink,1.8)
    if(skin===1) {
      for(const side of [-1,1]) {
        line(0,34+piston,side*21,36+piston,ink,4)
        propeller(side*21,37+piston,.72,t+side)
      }
    } else propeller(0,39+piston,1.17,t)
    for (const side of [-1,1]) {
      local(side*36,15,-side*.16+sin(t*4)*.08,side,1)
      path([0,0,25,-10,22,-3,16,0,20,2,14,7,7,8,3,11,-1,9],
        vertical(-9,20,'#fff9e1','#ffebbb','#eda55f'),ink,1.7)
      line(4,3,15,-1,'#d4793f',1)
      end()
    }
    rect(-39,1,78,25,12,vertical(0,27,light,band,dark),ink,2)
    rect(-32,17,64,10,5,gold(17,10),ink,1.5)
    for(let j=0;j<5;j++) {
      const xx=-24+12*j
      dot(xx,21,2.5,target&&ready?'#68ffab':'#fff3ad',ink,.94)
    }
    rect(-48,-1,96,15,6,vertical(-1,16,'#fff8d8','#f4b05c','#a84434'),ink,2)
    for(let i=0;i<6;i++) {
      const xx=-39+15*i
      path([xx,3,xx+8,3,xx+4,13,xx-4,13],band)
    }
    oval(0,0,48,9,vertical(-9,18,light,band,dark),ink,2.1)
    oval(0,0,36,6.5,target&&ready?'#b7ff8b':'#fff3cf')
    oval(0,0,22,4.9,target&&ready?'#20bc80':band)
    oval(0,-.3,9.6,2.7,'#fff9df')
    if(target&&ready) {
      oval(0,-1,51,11,null,'#e3ffb1',2.6)
      for(const side of [-1,1]) gleam(side*51,-2,5+sin(t*8)*2,'#fffbc6')
    }
    end()
  }
  function hoop(x,y,t,lit,front=false) {
    local(x,y,-.14)
    c.beginPath()
    c.ellipse(0,0,14,30,0,front?-PI/2:PI/2,front?PI/2:PI*1.5)
    paint(null,ink,7)
    paint(null,vertical(-31,62,'#fffabe','#ffd034','#ff9742','#ffdc57'),4.8)
    if(lit) paint(null,'#fff9be',2)
    if(!front) {
      dot(0,0,19,radial(0,0,18,'#fff8ac9e','#fff5bb00'))
      star(0,0,9,'#ffd42a','#a23b37',1.2,t*.6)
    } else {
      gleam(5,-27,5+sin(t*5)*1.7)
      gleam(-4,29,4+sin(t*4))
    }
    end()
  }
  return {sky,cloud,balloon,hero,parcel,letter,platform,hoop,palettes,ink,gold,islands}
})()

toys[2]=function airmail(g) {
  const home=414, foot=28
  const {hero,platform,hoop,cloud,letter,balloon,ink}=SkyArt
  const T=SkyArt.palettes[g.theme]
  const s={index:0,hearts:3,base:g.pads[0].x,phase:-.21,air:null,pan:0,cam:0,level:0,land:0,
    cooldown:0,clock:g.clock,center:0,rings:0,wake:[],blur:0,pop:0,previous:0,trail:0,streak:0}
  let buffer
  function cache() { buffer=cacheScene(()=>SkyArt.sky(g)) }
  const moving=(p,t)=>p.x+p.amp*sin(p.freq*t+p.phase)
  // The aiming preview, ring placement and actual flight all use this same
  // constant-acceleration solution. The spring clears the destination by lift.
  function position(j,u) {
    const curve=u*(u-1)
    return {
      x:lerp(j.from,j.aim,u)+j.wind*curve,
      y:home-foot-j.pad.rise*u+j.height*curve
    }
  }
  function predict() {
    const pad=g.pads[s.index+1]
    if(!pad) return null
    const aim=clamp(pad.x+pad.dir*pad.sweep*sin(s.phase),6,354)
    const landing=moving(pad,time+pad.duration)
    const height=pad.rise+2*pad.lift+2*sqrt(pad.lift*(pad.rise+pad.lift))
    const wind=pad.wind*pad.duration*pad.duration*.5
    const j={from:s.base,aim,wind,pad,height,landing,t:0,hit:false,miss:false}
    const ring=position(j,pad.ringAt)
    ring.x+=(pad.x+pad.offset-aim)*pad.ringAt
    j.ring=ring
    j.bull=abs(aim-landing)<pad.radius*.31
    j.safe=abs(aim-landing)<pad.radius*.87
    j.loop=abs((aim-pad.x-pad.offset)*pad.ringAt)<19
    j.green=j.safe && (g.variant!==1 || j.loop)
    return j
  }
  function press() {
    if(s.air || s.pan || s.cooldown) return
    s.air=predict()
    if(!s.air) return
    s.pop=.35
    sound(155,625,.17,'triangle',.66)
    burst(s.base,home,['#fff9d0','#fff4ed','#f8ffff'],10,.52,2)
  }
  function endFlight(arrived) {
    const success=arrived && (g.variant!==1 || s.rings>=g.rings)
    if(success) score+=250*s.hearts+(g.variant===2?round(s.clock*50):0)
    const title=success?['Mail delivered!','Air show ace!','Special delivery!'][g.variant]:
      g.variant===2 && !s.clock?'Time’s up':arrived?'More hoops needed':'Grounded!'
    const detail=g.variant===1?s.rings+' hoops   /   Goal '+g.rings:
      s.index+' of '+g.count+' nests   /   '+s.center+' perfect'
    finish(success,title,detail)
  }
  function arrive(j) {
    const p=j.pad
    const center=j.bull
    s.center+=center?1:0
    s.streak=center?s.streak+1:0
    s.index++
    const bonus=100+(center?100+25*s.streak:0)+(j.hit?85:0)
    score+=bonus
    s.air=null
    s.level+=p.rise
    s.pan=.48
    s.cam=-p.rise
    s.previous=s.base
    s.base=j.landing
    s.land=j.aim-j.landing
    s.phase=-1.33
    s.pop=.35
    if(center && g.variant===2) s.clock++
    const tag=center?(g.variant===2?'Perfect! +1s':'Perfect!'):'+'+bonus
    popup(tag,s.base,home-p.rise-60,center?'#fff792':'#fff9db')
    burst(s.base,home-p.rise,['#fffda4','#ffc138','#fff'],center?19:12,.78)
    sound(center?695:484,center?1145:788,.145,'sine',.65)
    if (s.index===g.count) endFlight(true)
  }
  function tickAir(dt) {
    if(stage==='active' && g.variant===2) {
      s.clock=max(0,s.clock-dt)
      if(s.clock<=0) return endFlight(false)
    }
    if(stage==='active' && elapsed>112) return endFlight(false)
    s.pop=max(0,s.pop-dt)
    s.cooldown=max(0,s.cooldown-dt)
    if(s.pan>0) {
      s.pan=max(0,s.pan-dt)
      s.cam=-g.pads[s.index].rise*smooth(s.pan/.48)
    }
    if(s.wake.length) s.wake=s.wake.filter(p=>time-p.t<.25)
    if(!s.air) {
      if(!s.pan && !s.cooldown && s.index<g.count) s.phase+=dt*g.pads[s.index+1].rate
      return
    }
    const j=s.air,p=j.pad
    j.t+=dt
    const u=j.t/p.duration
    const pos=position(j,u)
    s.trail+=dt
    if(s.trail>.031) {
      s.trail=0
      s.wake.push({x:pos.x,y:pos.y,t:time})
    }
    if(p.ring && !j.hit && j.loop && u>=p.ringAt) {
      j.hit=true
      burst(j.ring.x,j.ring.y,['#ffe128','#fff6a8','#fff'],18,.85)
      sound(880,1430,.126,'sine',.48)
    }
    if(u<1) return
    if(j.safe) {
      if(j.hit) s.rings++
      arrive(j)
    } else {
      if(!j.miss) {
        j.miss=true
        s.streak=0
        sound(395,76,.33,'triangle',.45)
        popup('Miss!',clamp(j.aim,50,310),home-p.rise-33,'#ffc1a2')
      }
      if(u<1.34) return
      s.hearts--
      shake=3.5
      s.air=null
      s.cooldown=.35
      s.phase=-1.14
      s.pop=.28
      if(!s.hearts) endFlight(false)
    }
  }
  function paintAir() {
    backdrop(buffer)
    const alt=s.level+s.cam
    const dir=g.pads[1].dir
    const here=g.pads[s.index]
    const j=s.air || predict()
    const next=j?.pad
    const ground=home+s.cam
    const targetX=next?moving(next,time):0, targetY=next?ground-next.rise:0
    const ready=j && !s.pan && !s.air && !s.cooldown
    const dx=next?.dir || -here.dir
    const rand=stream(g.decor+92)
    // Slow independent depth planes emphasize ascent between deliveries.
    c.save()
    c.globalAlpha=.68
    for(let i=0;i<5;i++) {
      const x=mod(40+rand()*446+time*(4+2*i),508)-74
      const y=mod(i*125+alt*.29+rand()*27,680)-37
      cloud(x,y,.4+rand()*.46,T[5],T[6],i)
    }
    end()
    balloon(dir===1?46+sin(time*.47)*7:313+sin(time*.47)*7,mod(78+alt*.23,541)+3*sin(time*1.2),.93,T,g.hero)
    balloon(dir===1?337:22,mod(293+alt*.17,541)+sin(time)*3,.58,T,g.theme+2)
    for(let i=0;i<19;i++) {
      const x=mod(rand()*360+time*5,360), y=mod(rand()*638+alt*.21,638)-65
      gleam(x,y,2.5+sin(2.9*time+i)*2.2,'#fffbdca0')
    }
    if(next?.wind) {
      const sign=Math.sign(next.wind)
      for(let i=0;i<4;i++) {
        const xx=mod(i*97+time*sign*112,422)-32,yy=169+i*43+sin(time+i)*6
        local(xx,yy,0,sign,1)
        line(-31,0,4,0,'#fffcdfbe',2)
        line(-19,5,-6,5,'#fffcdfbb',1.2)
        arc(3,-4,4,-PI*.7,PI*.5,'#fffce1cc',2)
        end()
      }
    }
    if(s.pan>0) {
      platform(s.previous,ground+here.rise,g.pads[s.index-1].radius,time,g.pads[s.index-1].skin)
    }
    const squeeze=max(0,s.pop/.35)
    const beat=sin(time*3.5)
    if(next) {
      if (ready && next.amp) {
        line(next.x-next.amp,targetY+3,next.x+next.amp,targetY+3,'#fbffeea8',2)
      }
      platform(targetX,targetY,next.radius,time,next.skin,0,true,j.green,s.index===g.count-1,next.dir)
      if(ready) {
        const inkArc=j.green?'#154d50':'#784465'
        const fill=j.green?'#9dff85':'#fff6d6'
        for(let k=1;k<=17;k++) {
          const u=(k+mod(time*2.7,1))/18
          const pos=position(j,u)
          const r=(k%3===0?3.6:2.95)+(j.green?.45:0)
          if(pos.y<0) continue
          dot(pos.x,pos.y+1.4,r+.6,'#42174145')
          dot(pos.x,pos.y,r,fill,inkArc,1.3)
          dot(pos.x-.7,pos.y-.8,1,'#fff')
        }
        const tip=position(j,1)
        const x=tip.x,y=tip.y+beat*2
        path([x-10,y-2,x+10,y-2,x,y+9],fill,inkArc,2.2)
        if (j.green) {
          oval(j.landing,targetY,17+beat*2.2,4,null,'#ffffb5',2)
          gleam(x,y-5,5+beat,'#fffff4')
        }
      }
      if(next.ring && !j.hit && !s.pan) hoop(j.ring.x,j.ring.y,time,j.loop)
    }
    platform(s.base,ground+6*squeeze,here.radius,time,here.skin,squeeze)
    for(const p of s.wake) {
      const a=clamp(1-(time-p.t)/.25)
      c.save()
      c.globalAlpha=a*.68
      dot(p.x,p.y+s.cam,4+a*8,'#fffdea')
      end()
    }
    if(s.air) {
      const u=j.t/j.pad.duration, pos=position(j,u)
      const turn=j.miss?(u-1)*8:.47*(2*u-1)
      hero(pos.x,pos.y,1.04,next.dir,g.hero,time,1,turn,0,j.miss)
    } else {
      const x=s.base+s.land*clamp(s.pan/.27)
      const y=ground-foot-1.2*beat+10*squeeze
      const facing=s.pan>.25?here.dir:dx
      hero(x,y,1,facing,g.hero,time,0,.02*cos(time*2),squeeze,s.cooldown>0 || mod(time,4.19)>4.04)
    }
    if(next?.ring && !j.hit && !s.pan) hoop(j.ring.x,j.ring.y,time,j.loop,true)
    cloud(-36+sin(time*.37)*14,481+sin(time*.43)*2,1.04,T[5],T[6])
    cloud(378+cos(time*.42)*21,505+sin(time*.34)*3,1.32,T[5],T[6],2)
    cloud(99+cos(time*.31)*24,577+sin(time*.28)*4,1.68,T[5],T[6],1)
    if (stage==='active' && ready) {
      screenSpace()
      local(V.w/2-11,V.h-78,0,V.ui)
      const col=j.green?'#90ff9d':'#fff8e4'
      rect(-74,-15,148,32,15,'#282445e4',col,1.7)
      text(j.green?'Launch!':'Watch the arc',0,0,15.5,col)
      end()
    }
  }
  function hud() {
    displayBoard(vertical(-22,40,'#fffdf0','#ffe3ae'),ink,'#fffbee')
    letter(-132,-1,.82,-.1)
    text(s.index+'/'+g.count,-93,-1,17,ink,'center',null,0,900,false,45)
    if(g.variant===0) {
      for(let i=0;i<3;i++) heart(-28+i*24,-1,10,i<s.hearts)
    } else {
      if(g.variant===1) {
        local(-38,-1,.23)
        oval(0,0,6,10,null,ink,4.7)
        oval(0,0,6,10,null,'#ffba18',2.9)
        end()
        text(s.rings+'/'+g.rings,-10,-1,15,ink,'center',null,0,900,false,32)
      } else text(ceil(s.clock)+'s',-19,-1,17,ink)
      heart(20,-1,9)
      text('×'+s.hearts,43,-1,14,ink)
    }
    line(-62,-12,-62,9,'#90594f99',1)
    line(62,-12,62,9,'#90594f99',1)
    star(79,-2,10,'#ffc136','#8d3830',1.4)
    text(String(score),118,-1,18,ink,'center',null,0,900,false,50)
  }
  const goal=['Deliver to '+g.count+' nests','Fly through '+g.rings+' hoops','Reach '+g.count+' nests in '+g.clock+'s'][g.variant]
  return {cache,press,step:tickAir,paint:paintAir,hud,label:goal+'. Tap when the arc turns green.',
    hint:['Tap on green',goal]}
}
