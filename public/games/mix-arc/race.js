'use strict'

// A tiny tin slot racer. The terrain and the kerbs are built from exactly the
// same centre line the tyres follow, including on the steepest chicanes.
const RaceArt = (() => {
  const themes=[
    ['#129fbf','#58ded7','#bcf69e','#cbee57','#84cf41','#53a138','#267655','#246f37','#39bc58','#bafa65'],
    ['#1369c0','#15cfda','#8aefee','#b6e822','#77d24f','#47ae66','#1c8163','#085f42','#26ba4e','#c6f11d'],
    ['#3976a6','#48c0bf','#ffd183','#ffe46a','#fbb247','#db7130','#aa6138','#af3929','#f75f28','#ffd158'],
    ['#3164ad','#79c3ef','#e7ffff','#fffdf1','#d3faff','#87d2e9','#4485ac','#267296','#6dbdbf','#f4fffb']
  ]
  const ink='#21243a'
  function tree(x,y,size,theme,T) {
    local(x,y,0,size/15)
    oval(3,1,10,3.7,'#30203e39',null,0,.25)
    rect(-2.4,-13,4.8,14,2,'#934327','#512c35',.8)
    if(theme===1) {
      local(-1,-15,.2)
      for(let j=0;j<7;j++) {
        local(0,0,j*TAU/7,1,.82)
        c.beginPath()
        c.moveTo(-1,0)
        c.quadraticCurveTo(6,-9,16,1)
        c.quadraticCurveTo(9,-1,4,3)
        paint(j%2?T[8]:T[9],T[7],1.4)
        curve(1,0,7,-4,13,-1,T[7],.8)
        end()
      }
      dot(-2,1,2.9,'#9c5722')
      dot(2,-1,2.6,'#e56913')
      end()
    } else if(theme===2) {
      for(const [xx,yy,r] of [[-4,-10,7],[4,-11,7],[0,-18,8]]) {
        dot(xx,yy,r,radial(xx-2,yy-4,r*1.6,T[9],T[8],T[7]),'#963b29',.7)
      }
      oval(-3,-21,3,2,'#fff4a394',null,0,-.38)
    } else {
      for(let j=0;j<3;j++) {
        const w=11-j*2,h=15-j,e=-4-j*6
        c.beginPath()
        c.moveTo(-w,e)
        c.lineTo(-1,e-h)
        c.quadraticCurveTo(0,e-h-2,1,e-h)
        c.lineTo(w,e)
        c.quadraticCurveTo(0,e+5,-w,e)
        paint(linear(-w,0,w,0,T[9],T[8],T[7]),T[7],1)
        path([-w*.8,e-1,0,e-h,0,e-2],theme===3?'#fffffe':'#fff8786a')
      }
    }
    end()
  }
  function cabin(x,y,s,tint) {
    local(x,y,0,s)
    oval(2,1,19,6,'#33204444')
    rect(-14,-20,28,22,2,'#ffdda1','#63343c',1.5)
    box(6,-18,8,19,'#c88559')
    rect(-10,-7,7,9,2,'#5b4150')
    rect(-1,-8,5,5,1,'#63ced8','#fff7d7',1)
    rect(6,-28,4,9,1,'#ffead0','#66383c',1)
    path([-18,-12,-6,-25,7,-12], '#fff0cc','#69343a',1)
    path([-6,-25,10,-25,18,-12,6,-12],tint,'#66333b',1.3)
    line(-18,-12,-6,-25,tint,2.8)
    line(-6,-25,7,-12,'#fff8d0',1.3)
    dot(-6,-17,2.2,'#3c6683','#ab593e',.8)
    end()
  }
  function lighthouse(x,y,theme) {
    local(x,y)
    oval(3,0,22,8,'#20526a69')
    oval(0,-1,18,7,'#df965d','#86544d',1.8)
    oval(0,-4,18,6,'#fee3a1')
    path([-8,-4,-5,-38,5,-38,8,-4],linear(-8,0,8,0,'#f7ccbd','#fffdf0','#9b9abc'),ink,1.5)
    for(let i=0;i<2;i++) path([-7+i,-11-i*13,-6+i,-18-i*13,6-i,-18-i*13,7-i,-11-i*13],'#fa5141')
    rect(-6,-46,12,9,1,'#ffef9d',ink,1.3)
    path([-8,-46,0,-53,8,-46],'#f64d49',ink,1.5)
    line(-8,-36,8,-36,ink,2)
    star(0,-42,5,'#fff',null,0,0,4,.22)
    end()
  }
  function sailboat(x,y,size,angle,color) {
    local(x,y,angle,size)
    for(let i=0;i<4;i++) {
      oval(-5-i*4,4+i*.6,8+i*2,1.5,'#e3feff70')
      line(-4-i*4,-2-i*1.5,-14-i*4,-2-i,'#dbffffab',1)
    }
    oval(1,4,17,3.8,'#17466860')
    path([-15,-2,17,-3,11,4,-9,4],color,'#164663',1.3)
    line(-14,-2,15,-3,'#fffadf',1.8)
    line(1,-27,1,-4,ink,1.5)
    path([-13,-6,0,-26,0,-5],'#fff9cc','#005b74',.9)
    path([2,-22,14,-6,2,-6],'#ffffff','#005b74',.9)
    path([1,-27,-8,-25,1,-23],'#ff4a44')
    end()
  }
  function sea(theme,random) {
    const T=themes[theme]
    box(V.left-3,V.top-3,V.right-V.left+6,V.bottom-V.top+6,
      vertical(V.top,V.bottom-V.top,T[0],T[1],T[1],T[0]))
    for(let i=0;i<580;i++) {
      const x=V.left+random()*(V.right-V.left), y=V.top+random()*(V.bottom-V.top)
      const w=2+random()*18
      oval(x,y,w,.7+random()*1.7,i%3?'#e5ffff34':'#00507624')
      if(i%4===0) curve(x-8,y+4,x-5,y,x+2,y+4,'#fff8df66',1)
    }
    for(let i=0; i<12; i++) {
      const x=random()*360, y=random()>.5 ? V.top+random()*62 : 575+random()*100
      const r=10+random()*24
      oval(x,y+1,r*1.25,r*.59,'#bdfff46b','#e8ffff82',1)
      oval(x,y-1,r,r*.45,'#cc7843')
      oval(x,y-4,r,r*.42,'#ffe6a5')
      oval(x,y-8,r*.84,r*.39,T[5])
      oval(x,y-10,r*.86,r*.4,T[4])
      for (let j=-1; j<2; j++) tree(x+j*9,y-6+random()*3,r*.4,theme,T)
    }
  }
  function flag(x,y,angle=0,red=false) {
    local(x,y,angle)
    oval(2,1,4,1.5,'#22183670')
    line(0,0,0,-22,ink,2.5)
    line(-.45,-1,-.45,-21,'#fff7dd',1.2)
    dot(0,-23,1.8,'#ffdc42',ink,.6)
    if (red) path([1,-21,13,-17,1,-13],'#ff4246',ink,1)
    else {
      rect(1,-22,12,9,.7,'#fff9db',ink,.9)
      for(let j=0;j<3;j++) for(let i=0;i<4;i++) if((i+j)%2) box(1+i*3,-22+j*3,3,3,ink)
    }
    end()
  }
  function ferris(x,y,scale,t,theme) {
    local(x,y,0,scale)
    oval(3,3,29,6,'#30274b42')
    for (const dir of [-1,1]) {
      line(dir*14,0,0,-38,ink,6)
      line(dir*14,-.4,0,-38,'#ff6345',3.3)
    }
    rect(-22,-3,44,7,3,'#ffe8a5',ink,1.5)
    local(0,-38,t*.26)
    dot(0,0,26,null,ink,5)
    dot(0,0,26,null,'#fff4ba',3)
    dot(0,0,20,null,'#b24948',2)
    for(let i=0; i<8; i++) {
      const a=i*TAU/8,xx=26*cos(a),yy=26*sin(a)
      line(0,0,xx,yy,ink,1.2)
      local(xx,yy,-t*.26)
      rect(-5,0,10,9,3,['#ff5450','#35d0d2','#ffcb33','#ff8ace'][i%4],ink,1.4)
      rect(-4,1,8,3,1,'#fffad5')
      rect(-6,-1,12,2,1,ink)
      end()
    }
    dot(0,0,9,'#ff4748',ink,1.6)
    star(0,0,6.5,'#ffe766','#fffac5',.6)
    end()
    end()
  }
  function windmill(x,y,s,t) {
    local(x,y,0,s)
    oval(3,0,23,6,'#23123a45')
    path([-15,0,-9,-35,9,-35,15,0],linear(-15,0,15,0,'#ffdca3','#fff6ca','#d18b5a'),ink,1.6)
    rect(-4,-11,8,12,3,'#815047',ink,1.2)
    rect(-8,-21,5,6,1,'#44b9d1',ink,1)
    path([-14,-31,0,-47,14,-31],'#ff5446',ink,2)
    local(0,-32,t*.58)
    for(let i=0;i<4;i++) {
      c.rotate(PI/2)
      line(0,0,0,-31,ink,2.5)
      path([0,-9,8,-12,8,-31,0,-31],'#fff7cf',ink,1.25)
      for(let j=0;j<3;j++) line(1,-15-j*5,7,-15-j*5,'#d97446',1)
    }
    dot(0,0,5,'#ffbe39',ink,1.5)
    dot(-1,-1,1.5,'#fff7b7')
    end()
    end()
  }
  function road(game,at,showpiece) {
    const T=themes[game.theme], p=game.path
    const n=p.length
    const random=stream(game.decor)
    function stroke(size,color,dy=0,fill=false) {
      c.beginPath()
      c.moveTo(p[0][0],p[0][1]+dy)
      for(let i=1;i<n;i++) c.lineTo(p[i][0],p[i][1]+dy)
      c.closePath()
      paint(fill?color:null,color,size)
    }
    sea(game.theme,random)
    stroke(116,'#b1f5f15b',15,true)
    stroke(104,'#fcffe595',13,true)
    stroke(94,'#19536b63',17,true)
    stroke(91,'#a76b51',12,true)
    stroke(91,'#ffc573',9,true)
    stroke(90,'#ffeaa6',7,true)
    stroke(80,T[6],8,true)
    stroke(80,T[5],4,true)
    stroke(79,T[3],1,true)
    stroke(76,vertical(35,450,T[3],T[4],T[4],T[5]),0,true)
    // Toy felt grain, small grass tufts and buttercups.
    c.save()
    c.clip()
    for(let i=0;i<2150;i++) {
      const x=random()*360,y=random()*524
      oval(x,y,1.2+random()*3,.6+random(),i%3?'#f9ffb729':'#25446323',null,0,-.35)
      if (i%12===0) {
        path([x-2,y-2,x,y,x+2,y-2],null,T[5],1.15)
        if(i%24===0) dot(x-2,y-3,1.35,i%48?'#fff9d6':'#ff5c66')
      }
    }
    end()
    // Flat shadows on the grass are baked once. The ferris wheel is live.
    const plots=game.plots.slice().sort((a,b)=>a[1]-b[1] || a[0]-b[0])
    let houses=0
    for(const [x,y,k,s] of plots) {
      if (showpiece && Math.hypot(x-showpiece.x,y-(showpiece.y-24))<38) continue
      if(k===0 && s>15 && houses<3) { cabin(x,y,.83,houses++%2?'#08a8c3':'#ff4943'); continue }
      if (k===5) {
        oval(x,y,10,4,'#484f3340')
        for(let i=0;i<3;i++) dot(x-5+5*i,y-2-random()*4,5,T[8],T[7],.7)
        dot(x-3,y-5,1.5,'#ff5b3f')
        dot(x+3,y-7,1.5,'#ffdc20')
      } else tree(x,y,s*(k<3?.72:.97),game.theme,T)
    }
    for(let i=0; i<n; i+=5) {
      const here=at(i*game.perimeter/n), d=32+random()*2
      const x=here.x+here.dy*d,y=here.y-here.dx*d
      if(i%15===0) {
        oval(x+1,y+1,4,2,'#12273853')
        dot(x,y,2.6,T[7])
        dot(x-.6,y-1,2.3,T[8])
        dot(x-1,y-2,.8,T[9])
      } else {
        dot(x,y,1,'#fffad4')
        dot(x+2,y+2,.9,'#f96e44')
      }
    }
    stroke(57,'#392b4368',4)
    stroke(55,'#33324a',2.3)
    stroke(54,'#f8ecbd')
    const step=game.perimeter/n
    for(let i=0; i<n; i+=2) {
      const zone=p[i][2]<199
      const pos=at((i+1)*step)
      if (i%4===0 || !zone) continue
      for(const d of [-1,1]) {
        local(pos.x-pos.dy*d*24,pos.y+pos.dx*d*24,pos.angle)
        box(-4.4,-3,8.8,6,'#ff4e43')
        end()
      }
    }
    stroke(46,'#34304a')
    stroke(42,linear(0,0,250,500,'#696479','#605f74','#4c5168'))
    stroke(37,'#5c5d73')
    for(let i=0; i<2300; i++) {
      const pos=at(random()*game.perimeter)
      const k=random()*42-21
      dot(pos.x-pos.dy*k,pos.y+pos.dx*k,.35+random()*.47,i%3?'#eef3ff1c':'#191c3520')
    }
    const rails=[[],[]]
    for(let i=0;i<n;i++) {
      const pos=at(i*step)
      for(const k of [-1,1]) rails[k<0?0:1].push(pos.x-pos.dy*k*10.2,pos.y+pos.dx*k*10.2)
    }
    for (const rail of rails) {
      path(rail,null,'#3a3546',2.8,true)
      path(rail,null,'#918590',.8,true)
    }
    c.setLineDash([7,10])
    stroke(1.7,'#fffdedaf')
    c.setLineDash([])
    // Four asphalt arrows are painted in the direction of travel.
    for(const i of game.gates) {
      const pos=at(i*step-39)
      local(pos.x,pos.y,pos.angle)
      for (let j=-1;j<=1;j++) {
        const x=j*6
        path([x-3,-5,x+1,0,x-3,5],null,'#ffdd6f',2.4)
      }
      end()
    }
    const f=at(0)
    local(f.x,f.y,f.angle)
    box(-5,-22,10,44,'#fff8e9')
    for(let i=0;i<9;i++) box(-5+(i%2)*5,-22+i*4.9,5,4.9,ink)
    for(const lane of [-10,10]) {
      for(let j=0; j<2; j++) {
        const x=-25-j*32-(lane===10?10:0)
        path([x-6,lane-7,x,lane-7,x,lane+7,x-6,lane+7],null,'#fff6d659',1.65)
      }
    }
    end()
    flag(f.x+f.dy*31,f.y-f.dx*31,-.19)
    flag(f.x-f.dy*31,f.y+f.dx*31,.06,true)
    if(game.theme===1) lighthouse(323,34,1)
  }
  // Drawn nose first along +X. Each toy has actual wheel wells, axles,
  // steering mask, a polished brass winding key and a separate driver.
  function car(x,y,angle,s,blue=false,livery=0,rotation=0,driverBlink=false) {
    const red=blue?'#058ada':['#f33232','#eb2541','#fe4634','#ea274f'][livery]
    const low=blue?'#1837a6':'#ae173c'
    const hi=blue?'#7ffaff':'#ff9c64'
    const cream=blue?'#c5fff7':'#fff5c3'
    local(x,y,angle,s)
    oval(0,2,19,10,'#18152f60')
    rect(-13,-8,28,17,5,'#1c183679')
    for(const xx of [-11,10]) {
      rect(xx-1,-10,2,20,.5,'#ffb44a',ink,.7)
      for(const z of [-1,1]) {
        const yy=z*8.4
        rect(xx-4.6,yy-2.7,9,5.5,1.3,vertical(yy-3,6,'#665d6c','#39364b','#15152a'),ink,.85)
        for(let u=-2;u<4;u+=2) line(xx+u,yy-2,xx+u-.5,yy+1.8,'#161427',.45)
        line(xx-3,yy-1.8,xx+3,yy-1.8,'#fff8eb5e',.55)
      }
    }
    rect(12,-9,4.6,18,1.4,cream,ink,.8)
    rect(13,-7,2.6,14,.5,red)
    rect(-15,-6.5,24,13,3,low,ink,1)
    rect(-11,-8,13,16,3,vertical(-8,16,hi,red,low),ink,.9)
    for(const d of [-1,1]) {
      rect(-9,d*6.5-1,8,2,.7,cream)
      line(-7,d*6.5,-6,d*6.5,red,.55)
    }
    c.beginPath()
    c.moveTo(-12,-5)
    c.quadraticCurveTo(6,-7,14,-3.5)
    c.quadraticCurveTo(22,0,14,3.5)
    c.quadraticCurveTo(6,7,-12,5)
    c.closePath()
    paint(vertical(-5,10,hi,red,red,low),ink,.8)
    path([4,-1.6,16,-1,17,0,16,1,4,1.6],cream)
    rect(-17,-9,4.5,18,1.4,vertical(-9,18,hi,red,low),ink,.8)
    rect(-16,-5,2.4,10,.5,cream)
    rect(-16.5,-2.6,3.2,5.2,.7,red)
    for(const d of [-1,1]) {
      oval(10,d*4.7,2.1,.9,'#fffad5',ink,.5,-d*.17)
      oval(12,d*3.9,.9,.6,'white')
    }
    dot(10,0,3.8,cream,low,.4)
    star(10,0,3,red,null,0,0)
    dot(-1.4,0,6.7,'#232039',ink,.5)
    // Driver with helmet stripe, tinted goggles, cheeks and bill.
    dot(-1.6,0,5.5,radial(-3,-3,10,'#fffdf2','#fff3c3','#df8a4b'),ink,.6)
    oval(-2.6,0,4.2,5.1,vertical(-5,10,'#fff9df','#ffa737','#ed692a'))
    oval(-4.4,0,1.7,5,red)
    rect(-1.5,-4.6,4.3,9.2,1.9,ink)
    for(const d of [-1,1]) {
      oval(.7,d*2.1,driverBlink?.4:1.5,1.8,vertical(-3,5,'#2c68a1','#72f4fc','#396ba1'))
      dot(.1,d*2.1-.4,.5,'white')
    }
    oval(3,0,1.35,2.4,'#ff7c2e',ink,.42)
    arc(-1.5,0,6,-.7,.6,'#e9fffde6',.8)
    shine(-4.6,-2.7,.95,.56)
    // Winding key rocks in and out as the spring relaxes.
    local(-11,-2,-.42)
    line(0,2,0,-8,ink,2.5)
    line(0,2,0,-8,'#ffca36',1.5)
    const d=3*(.25+.75*abs(cos(rotation)))
    for(const side of [-1,1]) {
      oval(side*d,-8,d,2.6,null,ink,2.3)
      oval(side*d,-8,d,2.6,null,'#ffd94f',1.28)
      dot(side*d,-10.4,.59,'#fffbd7')
    }
    end()
    end()
  }
  function gauge(speed,warning) {
    local(0,0)
    rect(-56,-13,112,24,9,'#171a31','#8f99ba',1)
    for(let j=0;j<11;j++) {
      const on=j<speed/21
      const col=on ? warning?'#ff5c4a':j>7?'#ffdb42':'#5bf9b0' : '#393e56'
      const x=-49+9.1*j
      path([x,-8,x+6,-8,x+3,5,x-3,5],col)
    }
    end()
  }
  return {road,car,tree,sea,sailboat,lighthouse,cabin,flag,themes,windmill,ferris,gauge}
})()

toys[0]=function race(g) {
  const n=g.path.length, length=g.perimeter, step=length/n, total=length*g.count
  const s={speed:0,drive:false,spin:0,slide:0,hold:0,dist:0,key:.5,lap:0,bonus:0,
    spins:0,clean:0,chain:0,collected:0,gate:0,warning:false,skid:0,opponent:-11,delta:0,skids:[]}
  const rivalTimes=[0]
  for(let i=0;i<n;i++) rivalTimes.push(rivalTimes[i]+step/min(193,g.path[i][2]+12))
  let buffer,showpiece
  function at(d) {
    const a=mod(d,length)/step, i=floor(a)%n, f=a-i
    const p=g.path[i], q=g.path[(i+1)%n]
    const prev=g.path[(i+n-1)%n], next=g.path[(i+2)%n]
    const angle=Math.atan2(lerp(q[1]-prev[1],next[1]-p[1],f),lerp(q[0]-prev[0],next[0]-p[0],f))
    return {
      x:lerp(p[0],q[0],f),y:lerp(p[1],q[1],f),angle,
      dx:cos(angle),dy:sin(angle),limit:lerp(p[2],q[2],f)
    }
  }
  function cache() {
    let best=0
    for(const [x,y] of g.plots) {
      let radius=110
      for(let j=0;j<n;j+=3) {
        const p=g.path[j]
        radius=min(radius,Math.hypot(p[0]-x,p[1]-y))
      }
      if (radius>best) {
        best=radius
        const scale=clamp((radius-34)/39,.4,1.28)
        showpiece={x,y:y+30*scale,scale}
      }
    }
    buffer=cacheScene(()=>RaceArt.road(g,at,showpiece))
  }
  function endRace(done) {
    const win=done && [s.opponent<total,elapsed<=g.goal,s.collected>=g.gold][g.variant]
    if (done) score+=round(max(0,g.pace*g.count*1.4-elapsed)*75)
    if (win) score+=1000
    const heading=done?[
      win?'Cup winner!':'Blue took the cup',
      win?'Clock beaten!':'Out of time',
      win?'Gold rush!':'Finish line'
    ][g.variant]:'Time’s up'
    const detail=g.variant===2?s.collected+' bends   /   Goal '+g.gold:elapsed.toFixed(2)+' s   /   '+s.spins+' spin'+(s.spins===1?'':'s')
    finish(win,heading,detail)
  }
  function press(x,holding) {
    if(holding) s.drive=true
    else s.hold=.47
    if(s.dist===0) {
      s.speed=69
      s.hold=holding?.19:.49
      sound(110,380,.19,'triangle',.56)
    } else if (s.speed<91) sound(123,242,.13,'triangle',.27)
  }
  function release() { s.drive=false }
  function rival(dt) {
    const d=mod(s.opponent,length)/step
    const i=floor(d)%n, frac=d-i
    const v=lerp(g.path[i][2],g.path[(i+1)%n][2],frac)
    s.opponent+=min(v+12,193)*rivalTimes[n]/g.pace*dt
    s.delta=(s.dist-s.opponent)*g.pace/length
  }
  function tickRace(dt) {
    s.key+=dt*(stage==='ready'?1.75:s.speed*.064)
    if(stage!=='active') return
    if (g.variant===0) rival(dt)
    const lap=g.laps[s.lap]
    s.hold=max(0,s.hold-dt)
    s.spin=max(0,s.spin-dt)
    s.bonus=max(0,s.bonus-dt)
    s.skid=max(0,s.skid-dt)
    const gas=s.drive || s.hold>0
    const pos=at(s.dist)
    const cap=pos.limit*lap.grip/100
    // Anticipate the stopping distance for the next corner. Amber on the
    // dial starts early enough to lift off at full speed.
    let brake=270
    for(let j=0;j<19;j+=2) {
      const lim=g.path[floor(mod(s.dist/step+j,n))][2]*lap.grip/100
      brake=min(brake,sqrt(lim*lim+2*302*j*step))
    }
    s.warning=brake<224 && s.speed>brake-16
    if(s.spin>0) {
      s.speed=max(39,s.speed-160*dt)
      s.slide=0
    } else {
      const top=230+lap.boost+21*(s.bonus>0)
      if(gas) s.speed=min(top,s.speed+(228-s.speed*.34)*dt)
      else s.speed=max(0,s.speed-(s.speed>77?326:67)*dt)
      const slip=s.speed-cap-7
      s.slide=clamp(s.slide+dt*(slip>0?slip/22:-2.2))
      if(s.slide>.38) {
        s.spin=.84
        s.slide=0
        s.speed*=.52
        s.chain=0
        s.spins++
        shake=3.4
        popup('Spin!',pos.x,pos.y-21,'#ffb69a',18)
        burst(pos.x,pos.y,['#ffe466','#ff883a','#fef6ca'],13,.81)
        sound(365,66,.24,'sawtooth',.24)
      }
    }
    if((s.slide>.025 || s.spin>.2) && s.skid===0) {
      s.skid=.047
      s.skids.push({x:pos.x+(rng()-.5)*17,y:pos.y+(rng()-.5)*17,t:time})
    }
    s.skids=s.skids.filter(f=>time-f.t<.48)
    s.dist+=dt*s.speed
    score+=dt*s.speed*.36
    const lapdist=s.dist-length*s.lap
    // Give the car time to clear the apex before crediting its clean turn.
    if(s.gate<4 && lapdist>=g.gates[s.gate]*step+27) {
      const gold=g.gates[s.gate]===lap.key || g.variant===2
      if(s.spin===0) {
        s.clean++
        s.collected++
        s.chain++
        const bonus=(gold?75:50)*min(s.chain,5)
        score+=bonus
        if(gold) {
          popup('+'+bonus,pos.x,pos.y-16,'#fff37f',17)
          burst(pos.x,pos.y,['#fff88c','#ffb830','#fff'],11,.65)
          sound(790,1280,.112,'sine',.45)
        }
      } else {
        s.chain=0
      }
      s.gate++
    }
    if(s.dist>=total) return endRace(true)
    if(elapsed>=87 || g.variant===1 && elapsed>=g.goal) return endRace(false)
    if(lapdist>=length) {
      s.lap++
      s.gate=0
      s.bonus=.6
      const p=at(0)
      popup(s.lap===g.count-1?'Final lap!':'Lap '+(s.lap+1),p.x,p.y-37)
      burst(p.x,p.y,['#fff77e','#ff3e47','#54f7ff'],20,1,1)
      score+=200
      sound(460,905,.165,'triangle',.58)
    }
  }
  function movingCar(blue) {
    const p=at(blue?s.opponent:s.dist)
    const lane=blue?10.5:g.variant===0?-10.5:0
    const dir=p.angle+(blue?0:-TAU*s.spin/.84)
    const x=p.x-p.dy*lane, y=p.y+p.dx*lane
    const idle=stage==='ready'
    const scale=blue?.89:idle?1.16:g.variant===0?.98:1.13
    const gas=!blue && stage==='active' && (s.drive || s.hold>0) && !s.spin
    if(!blue) {
      if(gas) {
        local(x,y,dir)
        for(const side of [-1,1]) {
          const k=side*6, l=23+sin(time*57+side)*5
          path([-13,k-2,-l,k,-13,k+2],'#ff9527')
          path([-13,k-1.5,-l+4,k,-13,k+1.5],'#fff99e')
        }
        end()
      }
      if(idle) {
        const a=sin(time*4.5)*2.2
        dot(x,y,26+a,'#ffdf5230','#fff7b685',1.8)
        path([x-8,y-39+a,x+8,y-39+a,x,y-30+a],'#ffd23c','#241a31',2.3)
      }
      if(s.warning && gas) {
        dot(x,y,28,'#ff432596','#fff4ab',1.5)
        const xx=clamp(x,36,325),yy=y<66?y+34:y-34
        local(xx,yy,0,1,V.aspect)
        rect(-25,-11,50,21,6,'#db223c','#fff7bb',1.6)
        text('LIFT',0,0,12,'#fff9e8','center',null,0,900,true)
        end()
      }
    }
    RaceArt.car(x,y,dir,scale,blue,g.livery,s.key+(blue?.9:0),mod(time,4)<.08)
  }
  function paintRace() {
    backdrop(buffer)
    if(showpiece) {
      const f=showpiece
      if(g.theme===0 || g.theme===3) RaceArt.windmill(f.x,f.y,f.scale,time)
      else RaceArt.ferris(f.x,f.y,f.scale,time,g.theme)
    }
    const random=stream(g.decor+345)
    for(let i=0;i<30;i++) {
      const x=random()*360, y=V.top+(V.bottom-V.top)*random()
      if(x>34 && x<326 && y>5 && y<528) continue
      gleam(x,y+sin(time*1.7+i)*2,2.1+sin(time*2+i)*1.8,'#fffcdaae')
    }
    RaceArt.sailboat(mod(367+time*6,421)-30,541+3*sin(time),.9,-.15,'#ff6154')
    RaceArt.sailboat(mod(63+time*3,430)-35,13+2*sin(time*.9),.74,.11,'#f4466a')
    for(let i=s.gate;i<4;i++) {
      if(g.variant!==2 && g.gates[i]!==g.laps[s.lap].key) continue
      const p=at(g.gates[i]*step)
      const fl=sin(time*4.3+i*2)*.12
      dot(p.x,p.y,11+fl*8,'#ffee7450')
      star(p.x,p.y,9+fl*4,'#ffbf21','#7d421f',1.7,-PI/2+fl)
      star(p.x,p.y-1,6,'#fffb8a',null,0,-PI/2+fl)
      gleam(p.x-5,p.y-5,2.5,'#fff')
    }
    for(const f of s.skids) {
      c.save()
      const u=(time-f.t)/.48
      c.globalAlpha=.76*(1-u)
      dot(f.x,f.y-u*14,3+u*7,'#fff8f5')
      end()
    }
    if(g.variant===0) movingCar(true)
    movingCar(false)
    if(g.theme===3) {
      for(let i=0;i<68;i++) {
        const x=mod(random()*360+time*8+5*sin(time+i),360)
        const y=V.top+mod(random()*780+time*(10+i%15),V.bottom-V.top)
        dot(x,y,.5+random()*1.4,'#ffffffa6')
      }
    }
    if(stage==='active') {
      screenSpace()
      const alert=s.spin?'SPIN!':s.warning?'LIFT OFF':s.drive||s.hold?'GAS ON':'HOLD'
      const col=s.spin?'#ffad86':s.warning?'#ff7159':s.drive||s.hold?'#72f7ad':'#fff7df'
      local(V.w/2-9,V.h-71,0,V.ui)
      rect(-122,-15,244,32,11,'#14223eea',col,1.3)
      RaceArt.gauge(s.speed,s.warning)
      text(alert,-88,1,12.8,col,'center',null,0,900,true,56)
      text(round(s.speed)+'',86,0,17,'#fff9dd','center',null,0,900,true)
      end()
    }
  }
  function hud() {
    displayBoard(vertical(-21,40,'#354969','#1a2441'),'#15233b','#ffffff73')
    local(-131,-2,.13)
    rect(-10,-8,20,16,2,'#fff0cf')
    for(let i=0;i<4;i++) for(let j=0;j<5;j++) if((i+j)%2) box(-10+j*4,-8+i*4,4,4,'#1d2140')
    end()
    text((s.lap+1)+'/'+g.count,-96,-2,19,'#fff7e5','center',null,0,900,true)
    for(const x of [-68,60]) line(x,-12,x,9,'#ffffff4a',1)
    if(g.variant===0) {
      const leading=s.delta>=0
      const label=stage==='ready'?'VS BLUE':(leading?'+':'−')+abs(s.delta).toFixed(1)+'s'
      dot(-39,-2,6,'#348cff','#8ce5ff',1.7)
      text(label,4,-2,15,leading?'#9bf6ff':'#ffba98','center',null,0,900,true)
    } else if(g.variant===1) {
      dot(-38,-2,7.5,null,'#ffe672',1.8)
      path([-38,-6,-38,-1,-34,-1],null,'#ffe672',1.5)
      text(max(0,g.goal-elapsed).toFixed(1)+'s',6,-2,17,'#ffec85','center',null,0,900,true)
    } else {
      star(-40,-2,10,'#ffcc24','#fff089',1.1)
      text(s.collected+'/'+g.gold,4,-2,18,'#fff0a1','center',null,0,900,true)
    }
    text(String(floor(score)),104,-2,19,'#fff6db','center',null,0,900,true,71)
  }
  const goal=['Beat blue over '+g.count+' laps','Beat '+g.goal+' seconds','Take '+g.gold+' gold bends'][g.variant]
  return {cache,press,release,step:tickRace,paint:paintRace,hud,
    label:goal+'. Hold for gas. Release before striped bends.',
    hint:['Hold to race',goal+' · Lift on red']}
}
