'use strict'

// Clockwork orchard. The backplate, stamped brass rails and glass pipes are
// painted once. Only the cogs, lamps, fruit, pistons and cart move each frame.
const FruitArt=(()=>{
  const palettes=[
    ['#181034','#322068','#6549a3','#492275','#ae50d9','#ef99ff','#f2bcff','#40204d'],
    ['#2d1424','#713339','#af4842','#763238','#d73938','#ff7455','#ffd298','#491e2a'],
    ['#102e3e','#154d63','#238e93','#225366','#17bcaa','#8df2cd','#b0ffeb','#10263d'],
    ['#36162f','#792657','#ad4471','#82244d','#df4270','#ff9d91','#ffd6b7','#501f38']
  ]
  const ink='#311938'
  const flavors=[
    ['#ffba72','#ff4e42','#c41a42','#84183b','#ffe0a8'],
    ['#fff797','#ffac12','#ff7027','#ab391e','#fff797'],
    ['#a6e9ff','#588bff','#4835c8','#371f78','#b9eaff'],
    ['#fcffa0','#bcec46','#47b35c','#1c6c50','#e8ffb7']
  ]
  const brass=(x,w)=>linear(x,0,x+w,0,'#aa5422','#ffe37e','#fff5b6','#ffc456','#a94529')
  const brassV=(y,h)=>vertical(y,h,'#fff3a8','#ffc74a','#f69232','#9e4130')
  function leaf(x,y,a=0,s=1) {
    local(x,y,a,s)
    c.beginPath()
    c.moveTo(0,0)
    c.quadraticCurveTo(1,-11,15,-9)
    c.quadraticCurveTo(12,3,0,0)
    paint(vertical(-9,10,'#def75a','#77d43c','#219752'),'#195133',1.25)
    curve(0,0,4,-4,11,-7,'#398041',1)
    end()
  }
  function coal(blink,t) {
    curve(0,-14,1,-29,9,-23,ink,4)
    curve(0,-14,1,-29,9,-23,'#cf793c',2.2)
    dot(10,-23,6+sin(t*27),'#ff673783')
    star(10,-23,5+sin(t*21),'#ffed67','#ff7833',.7,t*2,6,.44)
    rect(-5,-20,10,6,1,'#bd717a',ink,1.6)
    for(let i=0;i<9;i++) {
      local(0,0,i*TAU/9)
      path([14,-4,21,0,14,4],vertical(-4,8,'#c396d1','#5b4a72'),ink,1.4)
      end()
    }
    dot(0,0,16.8,radial(-7,-9,29,'#b285d4','#533467','#2d1b46','#14112f'),ink,1.7)
    arc(-1,-1,13.5,3.65,4.68,'#af90ce',1.6)
    for(const side of [-1,1]) {
      local(0,0,0,side,1)
      oval(6,0,4.5,blink?1:4.1,'#ffce50',ink,1.2,-.2)
      dot(5,.5,1.75,ink)
      line(2,-1,11,-5,ink,2.9)
      end()
    }
    path([-7,9,-4,6,0,10,4,6,7,9],null,'#fff5be',1.6)
  }
  function fruit(type,x,y,size=1,angle=0,blink=false,t=0) {
    local(x,y,angle,size)
    if(type<0) { coal(blink,t); end(); return }
    const F=flavors[type]
    const gloss=radial(-7,-11,31,F[0],F[1],F[1],F[2],F[3])
    if(type===0) {
      c.beginPath()
      c.moveTo(0,-14)
      c.bezierCurveTo(-11,-20,-21,-10,-17,4)
      c.bezierCurveTo(-14,14,-8,20,0,16)
      c.bezierCurveTo(9,20,15,13,17,4)
      c.bezierCurveTo(21,-10,11,-20,0,-14)
      paint(gloss,ink,1.8)
      curve(-4,-13,0,-10,5,-13,F[3],1.2)
      curve(.5,-12,0,-18,-4,-22,ink,3.1)
      curve(.5,-12,0,-18,-4,-22,'#996034',1.5)
      leaf(0,-17,-.04,.92)
    } else if(type===1) {
      oval(0,0,17.8,17,gloss,ink,1.8)
      for(let i=0;i<12;i++) {
        const a=i*2.39
        dot(cos(a)*14,sin(a)*13,.66,'#bf4c1c8d')
      }
      path([-6,-15,-3,-18,0,-17,6,-20,3,-15,1,-14],'#2b8847','#154628',1.15)
      leaf(-1,-16,-.2,.7)
    } else if(type===2) {
      dot(0,0,17.6,gloss,ink,1.8)
      star(0,-13,7.8,F[3],ink,.95,-1.38,5,.64)
      oval(0,-13,3.1,2,'#8f89ee')
      arc(0,0,14,.32,1.28,'#d7beff82',1.8)
    } else {
      c.beginPath()
      c.moveTo(0,-19)
      c.bezierCurveTo(-11,-19,-10,-10,-15,-3)
      c.bezierCurveTo(-22,9,-12,18,0,18)
      c.bezierCurveTo(14,18,21,8,14,-3)
      c.bezierCurveTo(9,-10,10,-19,0,-19)
      paint(gloss,ink,1.8)
      curve(0,-17,2,-22,5,-23,ink,2.6)
      leaf(1,-18,-2.04,.78)
      for(const xx of [-11,11]) dot(xx,10,.95,F[2])
    }
    shine(-9,-8,type===3?3:4,2.15,-.76)
    arc(0,1,14,.71,1.66,'#ffffff5a',1.6)
    for(const side of [-1,1]) {
      const xx=side*6.7
      oval(side*10,5.5,3.6,2,type===0?'#ffa995':'#ff6f68ad',null,0,side*.12)
      if(blink) curve(xx-2,1,xx,-1,xx+2,1,ink,1.5)
      else {
        oval(xx,.8,2.18,3.05,ink)
        dot(xx-.65,-.36,.8,'#fff')
      }
    }
    if(type===1 || type===3) {
      c.beginPath()
      c.moveTo(-3,4)
      c.quadraticCurveTo(0,11,3,4)
      c.closePath()
      paint(ink,ink,1.1)
      curve(-1.3,6,0,7.6,1.3,6,'#ff7796',1.3)
    } else curve(-2.5,4.6,0,8,2.5,4.6,ink,1.6)
    end()
  }
  function gear(x,y,r,angle,color,edge,teeth=12) {
    local(x,y,angle,r/24)
    const points=[]
    for(let j=0;j<teeth;j++) {
      for(const [f,d] of [[0,19],[.12,24],[.5,24],[.61,19]]) {
        const a=(j+f)*TAU/teeth
        points.push(d*cos(a),d*sin(a))
      }
    }
    path(points,color,edge,1.3)
    dot(0,0,11,null,edge,1.5)
    for(let i=0;i<6;i++) dot(13.5*cos(i*PI/3),13.5*sin(i*PI/3),3.1,edge)
    dot(0,0,6,color,edge,1.6)
    line(-2,2,2,-2,edge,2.6)
    end()
  }
  function cabinet(g) {
    const A=palettes[g.theme], rand=stream(g.decor)
    box(V.left-3,V.top-4,V.right-V.left+6,V.bottom-V.top+7,vertical(V.top,V.bottom-V.top,A[0],A[1],A[0]))
    // Stained wooden cabinet, chamfered shoulders, pinstripes, corner screws.
    for(let i=-14;i<=14;i++) {
      const x=180+i*38
      box(x,V.top,36,V.bottom-V.top,linear(x,0,x+37,0,A[1],A[3],A[1]))
      line(x+2,V.top,x+2,V.bottom,'#ffc88e46',1)
      for(let j=0;j<6;j++) {
        const xx=x+3+rand()*30,yy=V.top+rand()*(V.bottom-V.top)
        curve(xx,yy,xx+(rand()-.5)*10,yy+32,xx,yy+77,'#180a292e',1.2)
      }
    }
    for(const side of [-1,1]) {
      local(180,0,0,side,1)
      rect(141,V.top-7,47,V.bottom-V.top+14,10,brass(141,47),ink,2)
      rect(148,V.top-7,33,V.bottom-V.top+14,8,linear(148,0,181,0,A[1],A[4],A[5],A[4],A[1]),ink,1.6)
      for(let j=0;j<7;j++) {
        const yy=j*121-90
        rect(145,yy,40,24,4,brassV(yy,24),ink,2)
        bolt(166,yy+11,4.6,ink)
      }
      end()
    }
    rect(9,-108,342,640,23,brass(9,342),ink,3)
    rect(14,-104,332,630,20,linear(14,0,346,0,A[3],A[5],A[3]),ink,2)
    rect(21,-95,318,598,18,vertical(-90,552,A[0],A[2],A[1]),ink,2)
    rect(25,-90,310,588,16,null,'#ffe29b',1.5)
    c.save()
    rect(27,-80,306,570,17,'#0000')
    c.clip()
    box(24,-40,312,515,radial(180,229,282,A[2],A[1],A[0]))
    for(let i=0;i<19;i++) {
      local(180,248,i*TAU/19)
      path([0,0,0,-370,56,-370],'#fff4cb0a')
      end()
    }
    for(let i=0;i<240;i++) {
      const x=rand()*310+25,y=rand()*426+38
      if(i%10===0) gleam(x,y,2+rand()*4,'#fff3b76b')
      else dot(x,y,.45+rand()*1.4,'#fff4d837')
    }
    for(let i=0;i<5;i++) {
      const x=i%2?338:16,y=i*84+74
      gear(x,y,53+rand()*24,i*.3,A[3]+'96',A[0]+'88',15)
      gear(x+(i%2?-58:58),y+47,28,i*.5,A[3]+'96',A[0]+'88')
    }
    for(let i=0;i<15;i++) {
      const x=34+20*i
      rect(x,410,13,88,6,vertical(410,60,'#150e2c00','#150d3255'))
    }
    end()
    // Ticket slot and a line of polished rails at the bottom.
    rect(12,486,336,34,8,brassV(486,34),ink,2)
    rect(25,488,310,14,7,vertical(488,14,'#c0e9e7','#6a8dab','#3a3150'),ink,1.6)
    line(31,492,329,492,'#fdfffd',2.5)
    for(let j=0;j<13;j++) {
      const x=26+j*25
      rect(x,507,10,4,2,'#6e3332',ink,1)
    }
    rect(7,518,346,39,8,vertical(518,39,A[5],A[4],A[1]),ink,1.7)
    rect(12,524,336,27,5,null,'#fce2a6',1.1)
    for(const x of [22,338]) bolt(x,539,4.2,ink)
    for(const side of [-1,1]) {
      local(180,0,0,side,1)
      rect(149,-12,19,499,7,brass(149,19),ink,2.1)
      rect(152,-8,13,490,6,linear(152,0,165,0,A[0],A[1],A[0]),ink,1)
      for(let j=0;j<15;j++) {
        const yy=16+j*31.8
        dot(158.5,yy,5.3,brassV(yy-6,12),ink,1)
        dot(158.5,yy,3.5,'#ffc851')
        dot(157.6,yy-1,1.8,'#fff4b8')
      }
      for(const y of [3,203,391,465]) {
        rect(145,y-7,27,13,2,brassV(y-7,13),ink,1)
        bolt(158,y-.8,3.7,ink)
      }
      end()
    }
    // Glass delivery tubes are transparent between the two metal collars.
    for(let i=0;i<3;i++) {
      const x=80+100*i
      rect(x-29,V.top-20,58,64-V.top,16,linear(x-29,0,x+29,0,'#204563','#67b4c0','#194a64','#0d2d49','#82b9c4'),ink,2.6)
      for(let j=-2;j<=0;j++) fruit(g.types[(i+j+3)%3],x,-34+j*36,.89,.2*j)
      rect(x-23,V.top-20,6,65-V.top,2,'#bcffff54')
      rect(x+20,V.top-20,3,65-V.top,1,'#e7ffff70')
    }
    rect(15,-10,330,26,6,vertical(-10,26,A[5],A[4],A[1]),ink,2)
    rect(16,-8,328,6,3,brassV(-8,6),ink,1)
    for(let j=0;j<4;j++) {
      const x=30+100*j
      bolt(x,6,4.5,ink)
      for(const bb of [-1,1]) if(x+bb*10>20&&x+bb*10<340) dot(x+bb*10,5,1.6,'#fff2b4')
    }
    for(let i=0;i<3;i++) {
      const x=80+100*i
      rect(x-33,2,66,11,4,brassV(2,11),ink,1.8)
      rect(x-33,45,66,12,4,brassV(45,12),ink,1.8)
      for(const dx of [-25,25]) bolt(x+dx,50,2.7,ink)
      path([x-29,56,x+29,56,x+21,64,x-21,64],brass(x-29,58),ink,1.4)
      rect(x-21,61,42,6,2,'#271b38',ink,1.5)
    }
    for(const [x,y,r,k] of g.pegs) {
      dot(x+3,y+5,r+2,'#110d2f5c')
      dot(x,y+1,r+1.8,ink)
      dot(x,y,r+.5,brassV(y-r,r*2),ink,1.2)
      if(k) {
        dot(x,y,r-2.7,vertical(y-10,20,A[5],A[4],A[3]),ink,1)
        dot(x,y,r-4.2,null,'#fff0a8',.8)
      } else {
        dot(x,y,r-2.4,radial(x-2,y-2,10,'#fff7b3','#f9b333','#b84932'),ink,.8)
        shine(x-2,y-2,2,1.15)
        arc(x,y,6,0,PI*.52,'#ffed8e',1.1)
      }
    }
  }
  function cart(x,y,w,t,blink,catching,hurt,look,roll,theme) {
    // A smile, telescoping wheel struts and a bi-colour enamel faceplate.
    const T=palettes[theme]
    local(x,y,0,w/84)
    oval(0,52,45,6,'#150e3470')
    for(const side of [-1,1]) {
      local(side*25,44)
      rect(-5,-10,10,12,3,'#f8a745',ink,1.7)
      dot(0,4,10,vertical(-7,18,'#56618a','#251b38'),ink,1.8)
      dot(0,4,6.8,brassV(-3,14),ink,1.2)
      bolt(0,4,3.4,ink,'#fff2ad',roll/8)
      end()
    }
    const bounce=max(catching,hurt)
    c.translate(0,bounce*7)
    c.scale(1+bounce*.045,1-bounce*.15)
    for(const side of [-1,1]) {
      local(0,0,0,side,1)
      rect(30,-1,10,33,4,brass(30,10),ink,1.7)
      rect(33,16,9,15,4,T[4],ink,1.5)
      bolt(37,23,3,ink)
      end()
    }
    rect(-35,0,70,41,12,vertical(2,39,T[5],T[4],T[3]),ink,2.4)
    rect(-31,8,62,29,10,vertical(8,29,'#fff2c8','#ffcd74'),ink,1.8)
    path([-39,1,-34,-7,34,-7,39,1],T[4],ink,2)
    rect(-43,-3,86,13,6,brassV(-3,13),ink,2)
    line(-34,.1,32,.1,'#fff5bd',2)
    rect(-5,1,10,5,2,T[4],ink,.9)
    for(const side of [-1,1]) {
      const xx=side*13
      oval(xx*1.41,27,5,2.3,'#fd7861a1')
      if(hurt>0.1) path([xx-2*side,17,xx+2*side,21,xx-2*side,25],null,ink,2.5)
      else if(blink || catching>.2) curve(xx-4,23,xx,15,xx+4,23,ink,2.5)
      else {
        oval(xx,21,4.2,5.5,ink)
        dot(xx+look*1.7,19,1.55,'#fff')
      }
    }
    if(hurt>.1) curve(-4,29,0,24,4,29,ink,2.1)
    else if(catching>.14) oval(0,26,4.4,4.2,'#c1354c',ink,1.3)
    else curve(-4,25,0,31,4,25,ink,2)
    for (const xx of [-36,36]) bolt(xx,3.3,2.7,ink)
    for(const side of [-1,1]) {
      const xx=side*37
      line(xx,-4,xx+4*side,-13,ink,3.6)
      line(xx,-4,xx+4*side,-13,'#f3b358',2)
      dot(xx+4*side,-14,4.6,hurt?'#ed264a':T[5],ink,1.8)
      dot(xx+4*side-1,-15,1.4,'white')
    }
    end()
  }
  return {palettes,flavors,brass,brassV,gear,cabinet,fruit,cart,ink}
})()

toys[1]=function sorter(g) {
  const {palettes,fruit,gear,cart,ink}=FruitArt
  const T=palettes[g.theme]
  const width=g.width
  const s={x:180,target:180,hearts:3,roll:0,next:0,progress:0,last:0,chain:0,caught:0,
    wince:0,cuddle:0,balls:[],mix:[],flash:g.pegs.map(()=>0),nozzles:[0,0,0],done:0}
  let buffer
  const point=x=>{ if(x!==null) s.target=clamp(x,55,305) }
  function cache() { buffer=cacheScene(()=>FruitArt.cabinet(g)) }
  function spawn() {
    const [type,lane,kick,offset]=g.drops[s.next]
    const x=80+100*lane+offset
    s.balls.push({id:s.next,x,y:s.next===0?83:68,dx:kick,dy:38,turn:0,type,t:0,
      recent:-1,bounces:0,stuck:0,peak:0,skip:-1})
    if(s.next>0) {
      sound(180,325,.095,'triangle',.26)
      s.nozzles[lane]=1
    }
    s.last=elapsed
    s.next++
  }
  spawn()
  function complete(won) {
    if(won) score+=s.hearts*125+max(0,g.drops.length-s.done)*25
    const title=won?['Fruit parade!','Order filled!','Perfect blend!'][g.variant]:
      s.hearts===0?'Cart jammed!':'Shift ended'
    const detail=s.progress+' / '+g.count+' '+['fruit caught','orders filled','smoothies'][g.variant]
    finish(won,title,detail)
  }
  function wanted(type) { return type>=0 && (g.variant!==1 || g.orders[s.progress]===type) }
  function land(b) {
    s.done++
    if (abs(b.x-s.x)>width*.5+4) {
      if(wanted(b.type)) s.chain=0
      else if (b.type===-1) {
        score+=15
        burst(b.x,443,['#ff986d','#fbc447','#d096ff'],6,.48)
      }
      return
    }
    if(!wanted(b.type)) {
      s.hearts--
      s.chain=0
      s.wince=1
      shake=4.3
      burst(b.x,423,['#ff4a60','#f9aa6f','#c289fc'],17,.75)
      popup(b.type<0?'Ouch!':'Wrong fruit',s.x,397,'#ffc28e',17)
      sound(290,54,.23,'sawtooth',.32)
      if(!s.hearts) complete(false)
      return
    }
    const repeat=g.variant===2 && s.mix.includes(b.type)
    s.cuddle=1
    s.caught++
    s.chain++
    let bonus=repeat?25:65+min(s.chain,7)*15
    let word='+'+bonus
    if(g.variant===2) {
      if (!repeat) s.mix.push(b.type)
      if (s.mix.length===3) {
        s.mix=[]
        s.progress++
        bonus+=180
        word='Blend! +'+bonus
        burst(s.x,426,['#fff4a4','#ff545a','#83e9ff'],20,1.12,1)
      }
    } else s.progress++
    score+=bonus
    const F=FruitArt.flavors[b.type]
    popup(word,s.x,402,'#fff699')
    burst(s.x,426,[F[0],F[1],F[2],'#fff6c3'],17,.84,2)
    sound(490+min(170,s.chain*31),995,.112,'sine',.55)
    if(s.progress>=g.count) complete(true)
  }
  function rollBall(b,dt) {
    b.t+=dt
    // Fixed-step semi-implicit Euler and a normal impulse at each pin.
    // Each spring pin nudges the exit direction and flashes on contact.
    b.dy+=dt*(g.gravity+19*s.progress+2*s.done)
    b.dx*=1-dt*.21
    b.x+=b.dx*dt
    b.y+=b.dy*dt
    b.turn=clamp(b.turn+b.dx*dt/27,-1.18,1.18)*(1-dt*2.1)
    if(b.x<44 || b.x>316) {
      b.x=clamp(b.x,44,316)
      b.dx=b.x<50?abs(b.dx)*.76:-abs(b.dx)*.76
      sound(320,166,.08,'triangle',.23)
    }
    if (b.y>b.peak+15) { b.stuck=0; b.peak=b.y }
    else b.stuck+=dt
    if(b.stuck>.77 && b.recent>=0) {
      // A settled fruit gets a small mechanical kick from the last bumper.
      // Avoid exact head-on balances and narrow pairs of pin/side-rail contacts.
      const old=g.pegs[b.recent]
      b.dx=old[0]<180?150:-150
      b.dy=38
      b.skip=b.recent
      s.flash[b.recent]=1
      b.stuck=0
    }
    for(let i=0;i<g.pegs.length;i++) {
      const [x,y,r,k]=g.pegs[i], radius=r+15
      const dx=b.x-x,dy=b.y-y,d=dx*dx+dy*dy
      if(i===b.skip || d>=radius*radius) continue
      const len=sqrt(d) || 1, nx=dx/len,ny=dy/len
      b.x=x+nx*(radius+.12)
      b.y=y+ny*(radius+.12)
      const nd=b.dx*nx+b.dy*ny
      if(nd>=0) continue
      const loss=k?1.57:1.33
      b.dx-=nd*nx*loss
      b.dy-=nd*ny*loss
      const side=abs(nx)>.12?Math.sign(nx):k || (x>180?-1:1)
      b.dx=clamp(b.dx*.98+side*(k?g.spring:32),-245,245)
      if(abs(b.dx)<52 && ny<-.3) b.dx=side*78
      b.dy=clamp(b.dy,-107,450)
      if(b.recent!==i || s.flash[i]<.32) {
        s.flash[i]=1
        b.bounces++
        sound(k?510:346,k?788:490,.07,'sine',.31)
        if(k) burst(b.x,b.y,['#ffe692','#fff'],4,.44)
      }
      b.recent=i
    }
    if (b.y>418 && (abs(b.x-s.x)<=width*.5+4 || b.y>451)) {
      land(b)
      return true
    }
    return false
  }
  function tickSorter(dt) {
    if(stage!=='active') return
    if(held.has('left')!==held.has('right')) {
      s.target=clamp(s.x+(held.has('left')?-1:1)*dt*542,55,305)
    }
    const dx=clamp(s.target-s.x,-905*dt,905*dt)
    s.x+=dx
    s.roll+=dx
    s.cuddle=max(0,s.cuddle-dt*3.12)
    s.wince=max(0,s.wince-dt*2.3)
    for(let i=0;i<s.flash.length;i++) s.flash[i]=max(0,s.flash[i]-dt*3.1)
    for(let i=0;i<3;i++) s.nozzles[i]=max(0,s.nozzles[i]-dt*4.5)
    for(let i=s.balls.length-1;i>=0;i--) {
      if(rollBall(s.balls[i],dt)) s.balls.splice(i,1)
      if(stage==='over') return
    }
    if(!s.balls.length && s.next>=g.drops.length || elapsed>=108) return complete(false)
    // Keep the last 100 units of travel clear for the catch. A new fruit
    // enters the machine only after the previous one has left the pegboard.
    if (s.next<g.drops.length && (!s.balls.length || s.balls[s.balls.length-1].y>359)
      && elapsed-s.last>.83) spawn()
  }
  function paintSorter() {
    backdrop(buffer)
    for(let j=0;j<15;j++) {
      const y=16+j*31.8
      if(j===6 || j===12) continue
      for(const x of [21.5,338.5]) {
        const phase=.5+.5*cos(time*5-j*.74)
        if(phase<.4) continue
        dot(x,y,9,radial(x,y,9,'#fff7beaa','#ffbd2700'))
        dot(x,y,2.8*phase,'#fffee5')
      }
    }
    for(const side of [-1,1]) {
      const x=180+side*137
      gear(x,30,11,time*side,T[4],ink,8)
      dot(x,30,4,'#ffce64',ink,.9)
    }
    for(let lane=0;lane<3;lane++) {
      const x=80+100*lane
      const upcoming=g.drops.slice(s.next).find(item=>item[1]===lane)
      if(upcoming) {
        fruit(upcoming[0],x,30+2.3*s.nozzles[lane],.82,.07*sin(lane+time*2),mod(time+lane*.6,4.2)<.12,time)
        rect(x-23,13,6,31,3,'#e0ffff69')
        rect(x+16,13,3.4,31,2,'#d4ffff63')
        path([x-19,41,x+1,14,x+10,14,x-12,41],'#ffffff28')
      }
      if(g.drops[s.next]?.[1]===lane) {
        dot(x,51,3.5,'#55ffab',ink,1)
        dot(x-1,50,1,'white')
      }
      if(s.nozzles[lane]>0) {
        line(x-20,64,x+20,64,'#fff6b1',2.6)
      }
    }
    for(let i=0;i<g.pegs.length;i++) {
      const [x,y,r,k]=g.pegs[i], f=s.flash[i]
      if(k) {
        local(x,y,time*k*.62)
        star(0,0,r*.53,'#ffe885',ink,.8)
        end()
      }
      if(f) {
        c.save()
        c.globalAlpha=f
        dot(x,y,r+11*(1-f),'#ffe78566','#fff4c8',1.2)
        gleam(x-3,y-4,5*f,'#fff')
        end()
      }
    }
    const active=s.balls[0]
    const look=active?clamp((active.x-s.x)/43,-1,1):0
    if(s.chain>=3 && stage==='active') {
      local(180,391,0,.83)
      c.globalAlpha=.61
      text('×'+s.chain,0,0,28,'#fff2bd','center',ink,4)
      end()
    }
    cart(s.x,432,width,time,mod(time,3.8)>.0&&mod(time,3.8)<.12,s.cuddle,s.wince,look,s.roll,g.theme)
    for(const b of s.balls) {
      const y=b.y+(stage==='ready'?sin(time*3)*2.5:0)
      const x=b.x
      const good=wanted(b.type)
      dot(x+3,y+5,17,'#170e2d75')
      if(good) {
        dot(x,y,29,radial(x,y,29,'#ffffa48c','#ffe47a00'))
        if (g.variant===1 || stage==='ready') {
          const r=22+sin(time*4)*1.4
          arc(x,y,r,.2,PI*1.2,'#ffdc76',1.3)
          gleam(x+r*.76,y-r*.62,5,'#fff9c1')
        }
      } else if (b.type!==-1) {
        dot(x,y,22,null,'#ff7775',1.4)
        dot(x+15,y-13,7,'#ff4343',ink,1.3)
        for(const j of [-1,1]) line(x+12,y-13-j*3,x+18,y-13+j*3,'#fffef4',1.8)
      }
      fruit(b.type,x,y,1,b.turn,mod(time+b.id*.2,3.5)>3.37,time)
    }
    if(stage==='ready') {
      const y=435+sin(time*3)*1.5
      for(const side of [-1,1]) {
        local(s.x+side*(65+sin(time*4)*3),y,0,side,1)
        for(let j=0;j<2;j++) path([j*9,-6,j*9+6,0,j*9,6],null,'#fff5a0',3.6)
        end()
      }
    }
    if(stage==='active') {
      screenSpace()
      local(V.w/2-8,V.h-72,0,V.ui)
      rect(-90,-13,180,28,12,ink,T[6],1)
      const status=g.variant===0?'Dodge the spikes':g.variant===1?'Match the order':'Collect one of each'
      text(status,0,0,13,'#ffefb6','center',null,0,900,false,162)
      end()
    }
  }
  function hud() {
    displayBoard(vertical(-23,40,'#fff5cf','#ffe6a1'),ink,'#fff9d2')
    let tx=-95
    if(g.variant===0) {
      fruit(g.types[0],-133,-5,.46,-.17)
      fruit(g.types[1],-124,1,.5,.2)
    } else if(g.variant===1) {
      const type=g.orders[s.progress]
      dot(-126,-2,15,T[4],ink,1.4)
      fruit(type,-126,-1,.71)
      tx=-91
    } else {
      for(let i=0;i<3;i++) {
        const xx=-133+i*21,type=g.types[i]
        dot(xx,-2,10.6,s.mix.includes(type)?'#74f6a1':T[3],ink,1.2)
        fruit(type,xx,-1,.53)
        if (s.mix.includes(type)) {
          path([xx-2,2,xx+2,6,xx+9,-3],null,ink,4)
          path([xx-2,2,xx+2,6,xx+9,-3],null,'#fffdf1',2)
        }
      }
      tx=-56
    }
    text(s.progress+'/'+g.count,tx,-2,17,ink,'center',null,0,900,false,48)
    const mid=g.variant===2?4:-12
    for(let i=0;i<3;i++) heart(mid+i*21-21,-1,9.4,i<s.hearts)
    line(51,-12,51,9,'#a04532aa',1)
    star(68,-3,9,'#ffa134','#913123',1.3)
    text(String(score),109,-2,18,ink,'center',null,0,900,false,56)
  }
  const goal=['Catch '+g.count+' fruit · Dodge spikes','Match the fruit shown above','Mix '+g.count+' sets · One of each'][g.variant]
  return {cache,press:point,move:point,step:tickSorter,paint:paintSorter,hud,label:goal+'. Slide or use arrow keys to move.',
    hint:['Slide to catch',goal]}
}
