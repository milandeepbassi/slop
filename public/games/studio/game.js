(() => {
  'use strict'
  const canvas=document.querySelector('canvas'),status=document.querySelector('#status')
  const ctx=canvas.getContext('2d',{alpha:false})
  const backing=document.createElement('canvas')
  const backdrop=StudioScene.kit(backing.getContext('2d',{alpha:false}))
  const sky=StudioScene.kit(ctx)
  const art=StudioPaint.kit(ctx)
  const {at,end,path,line,poly,oval,box,glow,star,fill,grad,item,enemy,hero}=art
  const {sin,cos,abs,max,min,PI,hypot}=Math
  const dark='#221b41',gold='#ffdc62',white='#fffbe6',mint='#93ffed'
  const clamp=(x,l,h)=>min(h,max(l,x))
  const post=(type,data={})=>parent.postMessage({type:'slop:'+type,...data},'*')
  const gesture={
    spring:'Tap a prize to dash',orbit:'Tap to switch rings',glide:'Drag sideways to catch',
    hop:'Tap to flap upward',blaster:'Tap a prize to fire',pulse:'Tap to cast a ring'
  }
  const powers={magnet:'Magnet',freeze:'Freeze',nova:'Nova',guard:'Shield',twin:'Twin',boost:'Double points'}
  const scoringHints={combo:'Chain catches for bonus points',rush:'Catch quickly for bonus points',
    close:'Score extra near red enemies',perfect:'Stay unhurt for bonus points'}
  let engine,g,d,meta,L,frozen=false,muted=true,last=0,raf=0,acc=0
  let motes=[],traces=[],messages=[],rnd,shake=0,touch=null,direction=0
  let audio,master
  function soundLevel() {if(master)master.gain.value=muted||frozen?0:1}
  function sfx(type) {
    if(muted || frozen || !d)return
    const shape={
      catch:[610,1220,.13],hurt:[250,82,.21],save:[410,730,.13],
      clear:[710,1660,.31],stage:[425,880,.16],action:[355,228,.07],power:[470,1310,.21]
    }[type]
    if(!shape)return
    try {
      if(!audio) {
        audio=new (window.AudioContext||window.webkitAudioContext)()
        master=audio.createGain()
        master.connect(audio.destination)
      }
      if(audio.state==='suspended')audio.resume().catch(()=>{})
      const at=audio.currentTime,o=audio.createOscillator(),v=audio.createGain()
      const [from,to,length]=shape
      const style={bell:['sine',1.1,1.3],bubble:['sine',.7,.64],laser:['sawtooth',.84,.71],timber:['triangle',.52,.9]}[d.sound]
      const dur=length*style[2]
      o.type=style[0]
      o.frequency.setValueAtTime(from*style[1],at)
      o.frequency.exponentialRampToValueAtTime(to*style[1],at+dur)
      v.gain.setValueAtTime(.0001,at)
      v.gain.exponentialRampToValueAtTime((d.sound==='laser'?.025:.078)*(type==='action'?.48:1),at+.006)
      v.gain.exponentialRampToValueAtTime(.0001,at+dur)
      o.connect(v).connect(master)
      o.start(at)
      o.stop(at+dur+.01)
    } catch {}
  }
  function layout(w,h) {
    const u=clamp(min(w/390,(h-90)/635),.68,1.33)
    const x=20*u,y=53+84*u
    const sx=max(.1,(w-53-x-10*u)/320),sy=max(.1,(h-y-75-89*u)/430)
    const z=min(u*1.12,Math.sqrt(sx*sy))
    return {w,h,u,z,x,y,sx,sy,cx:x+160*sx,cy:y+215*sy}
  }
  const X=x=>L.x+L.sx*x,Y=y=>L.y+L.sy*y
  function paint() {
    if(d)backdrop.paint(d,g.seed,L.w,L.h,g.idx)
  }
  function resize() {
    const w=max(1,innerWidth),h=max(1,innerHeight)
    L=layout(w,h)
    const ratio=clamp(devicePixelRatio||1,1,2)
    for(const c of [canvas,backing]) {
      c.width=Math.round(w*ratio)
      c.height=Math.round(h*ratio)
      c.getContext('2d').setTransform(c.width/w,0,0,c.height/h,0,0)
    }
    touch=null
    paint()
    if(d)draw()
  }
  function text(message,x,y,px,width,color=white,weight=900) {
    ctx.save()
    ctx.font=weight+' '+px+'px "Trebuchet MS","Segoe UI",Arial,sans-serif'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.lineJoin='round'
    ctx.strokeStyle=dark
    ctx.lineWidth=px*.28
    ctx.strokeText(message,x,y+px*.085,width)
    ctx.fillStyle=color
    ctx.fillText(message,x,y,width)
    ctx.restore()
  }
  function particle(x,y,color,n=9,force=1) {
    for(let i=0;i<n;i++) {
      const r=rnd()*PI*2,s=(36+rnd()*71)*force
      motes.push({x,y,vx:cos(r)*s,vy:sin(r)*s-48*force,r:1.7+rnd()*4.8,
        spin:r,age:0,life:(.31+rnd()*.26)*force,color})
    }
    if(motes.length>160)motes.splice(0,motes.length-160)
  }
  function cue(msg,x,y,tint=gold) {
    messages.push({msg,x:clamp(x,25,295),y:clamp(y,44,398),tint,age:0})
    if(messages.length>5)messages.shift()
  }
  function announce() {
    const goal=g.a.goal==='survive'?'Survive for '+g.limit+' seconds':
      g.a.goal==='rescue'?'Rescue '+g.a.quota+' friends':
      g.a.goal==='relay'?'Alternate '+g.a.treasure+' and hearts':
      g.a.goal==='boss'?'Collect treasure to defeat the boss':'Gather '+g.a.treasure+' prizes'
    status.textContent='Stage '+(g.idx+1)+'. '+goal+'. '+meta.controls
    canvas.setAttribute('aria-label',meta.title+'. '+status.textContent)
  }
  function clearFX() {
    motes=[];messages=[];traces=[];shake=0
  }
  function events() {
    for(const e of g.events) {
      sfx(e.kind)
      switch(e.kind) {
        case 'play':
          clearFX();rnd=StudioEngine.random(g.seed^1082);paint();announce();post('play')
          break
        case 'stage':clearFX();paint();announce();break
        case 'catch':particle(e.x,e.y,gold,13);cue('+'+e.points,e.x,e.y-15);break
        case 'power':particle(e.x,e.y,mint,22,1.35);cue(powers[e.action]+'!',160,210,mint);break
        case 'hurt':shake=.21;particle(e.x,e.y,'#ff675a',16);break
        case 'burst':particle(e.x,e.y,'#ffac75');break
        case 'save':cue('Saved!',e.x,e.y,mint);break
        case 'bolt':traces.push({x:e.x,y:e.y,age:0});break
        case 'action':particle(e.x,e.y,'#ffffc7',5,.68);break
        case 'clear':
          status.textContent='Stage cleared. '+g.score+' points.'
          for(let i=0;i<7;i++)particle(35+rnd()*250,80+rnd()*260,i%2?mint:gold,16,2.1)
          break
        case 'score':
          status.textContent=(e.win?'Victory. ':'Run complete. ')+e.score+' points. Tap to replay.'
          post('score',{score:e.score})
          break
      }
    }
    g.events.length=0
  }
  function simulate(dt) {
    if(direction && d.pilot==='glide' && g.state==='run')g.p.tx=clamp(g.p.tx+direction*328*dt,12,308)
    engine.step(dt)
    events()
    shake=max(0,shake-dt)
    for(const p of motes) {
      p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=222*dt
    }
    for(const q of traces)q.age+=dt
    for(const q of messages)q.age+=dt
    if(motes.length)motes=motes.filter(q=>q.age<q.life)
    if(traces.length)traces=traces.filter(q=>q.age<.21)
    if(messages.length)messages=messages.filter(q=>q.age<.58)
  }
  function landscape() {
    const {w,h,u,cx,cy,sx,sy,z}=L
    ctx.drawImage(backing,0,0,w,h)
    sky.weather(d,g.seed,w,h,g.clock)
    if(d.pilot==='orbit') {
      glow(cx,cy,167*z,'#30134880',sy/sx*1.24)
      for(const i of [0,1]) {
        const rx=(76+54*i)*sx,ry=(108+68*i)*sy
        oval(cx,cy,rx,ry,null,'#1a184773',8*z)
        oval(cx,cy,rx,ry,null,i===g.p.dest?'#ffef98df':'#f9ffff94',2*z)
        for(let j=0;j<22;j++) {
          const theta=j*PI/11-g.clock*.13
          oval(cx+rx*cos(theta),cy+ry*sin(theta),1.8*z,1.8*z,'#fffce9cc')
        }
      }
      if(g.a.goal!=='boss') {
        glow(cx,cy,47*z,'#fff19684')
        for(let i=0;i<8;i++) {
          const a=i*PI/4+g.clock*.13
          star(cx+cos(a)*29*z,cy+sin(a)*29*z,4*z,'#ffffbb',a)
        }
        at(cx,cy,z,g.clock*.18)
        oval(0,0,19,19,'#41275098','#fff4a7',1.4)
        path('M-11 1 A11 11 0 0 1 10 -5 M11 1 A11 11 0 0 1 -10 5',null,'#fff8c3',2.3)
        poly([3,-6,11,-2,12,-11],gold)
        poly([-3,6,-11,2,-12,11],gold)
        end()
      }
    }
    if(d.pilot==='glide') {
      const py=Y(405)
      line([X(0),py,X(320),py],'#fff8c778',2*u)
      for(let i=0;i<=10;i++)oval(X(i*32),py,2*u,2*u,'#ffffe6b0')
    }
    if(d.pilot==='hop')for(let i=0;i<5;i++){
      const y=Y(45+i*84)
      const x=X(320-((g.clock*24+i*21)%300))
      line([x,y,x+14*z,y],'#fffbdf61',1.8*u)
    }
    if(g.a.field==='tide'||g.a.field==='pulse') {
      const pace=g.a.field==='tide'?1.9:2.1
      for(let i=0;i<3;i++) {
        const swing=sin(g.stageTime*pace+i*.26)
        const y=Y(130+i*91)
        const x=X(132+swing*95)
        at(x,y,z)
        path('M-47 0 C-21 -8 -14 12 12 0 Q19 -6 12 -10',null,'#fff5d640',2)
        end()
      }
    }
  }
  function animateActor(q) {
    const {z}=L,t=g.clock
    const x=X(q.x),y=Y(q.y)+sin(t*3+q.seed)*2*z
    if(x<0 || x>L.w || y<L.y-14*z || y>Y(430)+12*z)return
    const r=q.age<q.grace?(.72+q.age/q.grace*.28):1
    const k=z*r
    ctx.save()
    if(q.kind==='enemy') {
      if(q.age<q.grace) {
        ctx.globalAlpha=.48+.29*sin(t*14)
        oval(x,y,28*k,28*k,null,'#ffaaa6',2*k)
      }
      glow(x,y,32*k,g.freeze>0?'#95eeffad':'#ff244b77')
      enemy(q.icon,x,y,47*k,t+q.seed,sin(t*2+q.seed)*.14)
      if(g.freeze>0) {
        oval(x,y,23*k,23*k,'#58c7fa60','#a5ffff',2*k)
        star(x+13*k,y-16*k,5*k,white)
      }
    } else {
      const live=engine.eligible(q)
      if(!live)ctx.globalAlpha=.42
      const unit=k*(live?1:.79)
      if(live) {
        glow(x,y,34*unit,'#fff598db')
        if(g.a.goal==='relay')oval(x,y,22*unit,22*unit,null,'#fff7a9',2*unit)
      }
      if(q.comet) {
        line([x-19*k,y-23*k,x+2*k,y+5*k],'#ffe95d9e',5*k)
        line([x-23*k,y-14*k,x-4*k,y+8*k],'#fff8aa9f',2*k)
      }
      if(g.a.goal==='rescue') {
        oval(x,y,22*unit,22*unit,'#affeef87',white,1.6*unit)
        hero(d.hero,x,y,40*unit,t+q.seed,.05,'smile',-1)
        star(x-13*unit,y-16*unit,6*unit)
      } else {
        item(q.icon,x,y,42*unit,t+q.seed)
        if(live)star(x+14*unit,y-13*unit,unit*(4+sin(t*4+q.seed)*2),white)
      }
    }
    ctx.restore()
  }
  function boss() {
    const b=g.boss,{z}=L,x=X(b.x),y=Y(b.y),t=g.clock
    glow(x,y,56*z,'#ff5654b0')
    if(b.roar>0) {
      const r=z*(40+90*(.82-b.roar))
      ctx.save()
      ctx.globalAlpha=b.roar
      oval(x,y,r,r,null,'#ffe595',4*z)
      oval(x,y,r-9*z,r-9*z,null,'#ff6577',3*z)
      ctx.restore()
    }
    enemy(g.a.enemy,x,y,z*(79+b.hit*25),t,.1*sin(t),b.hit>.15)
    at(x,y-31*z,z,sin(t)*.08)
    path('M-15 1 L-20 -16 -7 -10 0 -23 7 -10 20 -16 15 1Z',grad(-19,3,'#fff990','#ff993d'),dark,2.4)
    oval(0,-7,4,4,'#fb4a81',dark,1.5)
    end()
    box(x-32*z,y+33*z,64*z,8*z,4*z,dark)
    const left=max(0,1-g.progress/g.a.quota)
    if(left>0)box(x-30*z,y+35*z,60*z*left,4*z,2*z,'#ff6b83')
  }
  function player() {
    const {z}=L,p=g.p,t=g.clock
    const x=X(p.x),y=Y(p.y)+sin(t*3.7)*1.8*z
    const over=g.state!=='run' && g.state!=='idle'
    const tilt=clamp((d.pilot==='hop'?p.vy:p.vx)/1300,-.28,.28)
    const mood=over?(g.win || g.state==='clear'?'win':'hurt'):g.flash>0?'hurt':'smile'
    const face=d.pilot!=='hop'&&p.vx< -35?-1:1
    if(d.pilot==='glide') {
      at(x,y+18*z,z)
      glow(0,3,47,'#8fffea94',.51)
      path('M-35 -2 Q0 4 35 -2 L26 7 Q0 19 -26 7Z',grad(-4,11,'#ffffae','#ffc340','#fb625c'),dark,2.8)
      line([-14,12,14,12],mint,3)
      end()
    }
    if(p.shield||g.magnet>0) {
      const r=(p.shield?34:67)*z
      oval(x,y,r,r,'#91f9ff29','#b9fff8cd',2.1*z)
      for(let i=0;i<4;i++)star(x+r*cos(t*2+i*PI*.5),y+r*sin(t*2+i*PI*.5),5*z,mint)
    }
    if(g.clone) {
      ctx.save();ctx.globalAlpha=.67
      glow(X(g.clone.x),Y(g.clone.y),39*z,'#8cfffdde')
      hero(d.hero,X(g.clone.x),Y(g.clone.y),55*z,t,-tilt,'wink',-face,p.flap*3)
      ctx.restore()
    }
    if(d.pilot==='blaster') {
      const angle=Math.atan2(min(-12,Y(g.focus.y)-y),X(g.focus.x)-x)
      at(x,y,z,angle)
      box(12,-8,37,16,5,grad(-8,8,'#ffeb84','#e98049'),dark,2.6)
      box(40,-11,12,22,4,'#f68d4b',dark,2.6)
      box(44,-8,4,16,1,'#ffda66')
      end()
    }
    if(d.pilot==='pulse') {
      line([x+11*z,y+7*z,x+29*z,y-17*z],dark,6*z)
      line([x+11*z,y+7*z,x+29*z,y-17*z],gold,3*z)
      star(x+29*z,y-17*z,13*z,mint)
    }
    if(d.pilot==='spring'&&hypot(p.tx-p.x,p.ty-p.y)>48) {
      oval(X(p.tx),Y(p.ty),11*z,11*z,null,'#fffbeac2',2*z)
      star(X(p.tx),Y(p.ty),7*z)
    }
    for(const f of g.followers)hero(d.hero,X(f.x),Y(f.y),26*z,t+f.id,0,'wink',1)
    ctx.save()
    if(p.inv>0)ctx.globalAlpha=.6+.32*cos(t*30)
    const size=d.hero==='Moth'||d.hero==='Bunny'?63:70
    glow(x,y,41*z,g.boost>0?'#ffd833dd':'#ffffc666')
    hero(d.hero,x,y,size*z,t,tilt,mood,face,p.flap*3)
    ctx.restore()
  }
  function effects() {
    const {z,w,h,u}=L
    if(g.flash>0)fill(0,0,w,h,'#ff274030')
    for(const q of g.shots) {
      const x=X(q.x),y=Y(q.y)
      line([x-q.vx*.023*z,y-q.vy*.023*z,x,y],q.mirror?mint:gold,5*z)
      glow(x,y,17*z,'#fffc84ef')
      star(x,y,10*z,white,g.clock*9)
    }
    for(const r of g.rings) {
      ctx.save();ctx.globalAlpha=1-r.age/.45
      oval(X(r.x),Y(r.y),r.r*L.sx,r.r*L.sy,'#fffead40',r.mirror?mint:gold,5*z)
      oval(X(r.x),Y(r.y),r.r*L.sx*.82,r.r*L.sy*.82,null,white,2*z)
      ctx.restore()
    }
    for(const q of traces) {
      const v=q.age/.21
      const x=X(q.x+(g.boss.x-q.x)*v),y=Y(q.y+(g.boss.y-q.y)*v)
      glow(x,y,21*z,'#fffc7aeb')
      star(x,y,13*z)
    }
    for(const m of motes) {
      const q=m.age/m.life
      const x=X(m.x),y=Y(m.y)
      star(x,y,m.r*(1.6-q)*z,m.color,m.spin+q*4)
    }
    for(const q of messages) {
      ctx.save();ctx.globalAlpha=clamp((.58-q.age)/.21,0,1)
      text(q.msg,X(q.x),Y(q.y)-q.age*57*z,17*z,126*u,q.tint)
      ctx.restore()
    }
  }
  function objective() {
    const n=g.a.quota
    if(g.a.goal==='survive')return 'Survive '+Math.ceil(g.remaining)+'s'
    const verb={rescue:'Rescue',gather:'Collect',relay:'Next',boss:'Collect'}[g.a.goal]
    return verb+'   '+g.progress+' / '+n
  }
  function hud() {
    const {w,h,u,cx}=L
    const y=54+16*u
    const t=g.clock
    fill(0,0,w,137*u,grad(0,137*u,'#100c3775','#13133800'))
    item('star',23*u,y,29*u,t)
    text(String(g.score).padStart(4,'0'),72*u,y+u,21*u,74*u,gold)
    text((g.idx+1)+' / '+d.stages.length,w/2,y+u,17*u,62*u)
    const pitch=17.2*u
    for(let i=0;i<d.lives;i++) {
      ctx.save();ctx.globalAlpha=i<g.lives?1:.28
      item('heart',w-19*u-(d.lives-i-1)*pitch,y,21*u,t+i)
      ctx.restore()
    }
    if(g.state==='done'||g.state==='clear')return
    const oy=54+53*u
    const x=w*.5
    let offset=0
    if(g.a.goal!=='survive'&&g.a.goal!=='rescue') {
      offset=17*u
      const xx=x-(g.a.goal==='relay'?66:77)*u
      glow(xx,oy,23*u,'#fff07bb8')
      item(engine.wanted(),xx,oy,33*u,t)
    }
    text(objective(),x+offset,oy,22.5*u,222*u,white)
    const track=min(162*u,w*.55)
    box(x-track/2,oy+17*u,track,5*u,3*u,'#130e408c')
    box(x-track/2,oy+17*u,max(.1,track*g.remaining/g.limit),5*u,3*u,g.remaining<5?'#ff6775':mint)
    const footer=h-72
    let hint=gesture[d.pilot]
    if(g.state==='run'&&g.stageTime>1.7) {
      if(g.a.goal!=='survive'&&g.remaining<=5)hint='Time left   '+Math.ceil(g.remaining)+'s'
      else if(g.stageTime%8>5.1)hint=scoringHints[d.scoring]
      else if(g.a.goal==='survive')hint='Prizes clear red enemies'
      else if(g.a.goal==='boss')hint='Collect prizes to hit the boss'
      else if(g.a.goal==='relay')hint='Alternate prizes and hearts'
      else if(g.a.goal==='rescue')hint='Gather your crew. Dodge red.'
      else hint='Collect prizes. Dodge red.'
    }
    text(hint,cx,footer-56*u,18.4*u,w-62,white)
    const chargeY=footer-22*u
    const level=g[d.ability]||0
    const name=powers[d.ability]
    const slots=d.charge
    const width=(slots*14+name.length*7.1+21)*u
    text(name,cx-width*.5+(name.length*3.9+7)*u,chargeY,14.5*u,(name.length*8+16)*u,level?mint:gold,800)
    for(let i=0;i<slots;i++) {
      const xx=cx+width/2-(slots-i-.5)*14*u
      at(xx,chargeY,u,.12)
      box(-5,-6,10,12,2,i<g.charge?gold:level||pShield()?mint:'#42345a',dark,2)
      line([-2,-3,2,-3],'#ffffff72',1.2)
      end()
    }
  }
  function pShield(){return d.ability==='guard'&&g.p.shield}
  function endCard() {
    const {w,h,u,cx,cy}=L
    const q=min(1,g.timer/.23)
    const done=g.state==='done',won=g.win||!done
    ctx.save()
    ctx.globalAlpha=q*(done?.7:.52)
    fill(0,0,w,h,'#15102e')
    ctx.restore()
    const scale=u*(.35+.65*(1-(1-q)**3))
    at(cx,cy,scale)
    glow(0,-24,170,won?'#ffbf4d7d':'#ff82b35e')
    for(let i=0;i<16;i++) {
      at(0,-27,1,i*PI/8+g.timer*.19)
      poly([-3,-22,-14,-126,7,-132,5,-31],'#ffda6936')
      end()
    }
    hero(d.hero,0,-56,126,g.clock,sin(g.clock*3)*.046,won?'win':'hurt',1,1)
    if(won) {
      star(57,-91,14)
      star(-56,-69,9)
    }
    const result=g.win?'All stages clear!':g.lives===0?'Out of hearts':'Time’s up!'
    text(done?result:'Stage clear!',0,26,29,294)
    text(done?g.score+' points':'+'+g.bonus+' bonus',0,63,23,255,gold)
    if(done&&g.timer>.5)text('Tap to replay',0,110,18,237)
    if(!done)text('Next stage   '+(g.idx+2)+' / '+d.stages.length,0,109,16,240,mint)
    end()
  }
  function draw() {
    if(!engine)return
    landscape()
    at(shake*sin(g.clock*87)*17*L.u,0)
    if(g.a.goal==='boss')boss()
    for(const o of g.actors)if(o.kind==='prize')animateActor(o)
    for(const o of g.actors)if(o.kind==='enemy')animateActor(o)
    player()
    end()
    hud()
    if(g.state==='clear'||g.state==='done')endCard()
    effects()
  }
  function frame(stamp) {
    raf=0
    if(frozen||!engine)return
    if(last)acc+=clamp((stamp-last)/1000,0,.075)
    last=stamp
    while(acc>=1/120){simulate(1/120);acc-=1/120}
    draw()
    if(!frozen)raf=requestAnimationFrame(frame)
  }
  function playback() {
    if(raf)cancelAnimationFrame(raf)
    raf=0;last=0;acc=0;direction=0;touch=null
    if(engine&&!frozen)raf=requestAnimationFrame(frame)
  }
  function fresh() {
    engine.reset()
    clearFX()
    rnd=StudioEngine.random(g.seed^1082)
    announce()
    paint()
    playback()
    draw()
  }
  function press(x,y) {
    if(!engine||frozen)return
    engine.act((x-L.x)/L.sx,(y-L.y)/L.sy)
    events()
  }
  const inside=e=>e.clientX>=0 && e.clientX<L.w && e.clientY>=0 && e.clientY<L.h
  addEventListener('pointerdown',e=>{
    if(frozen||!engine||e.button!==0||!e.isPrimary)return
    touch={id:e.pointerId,x:e.clientX,y:e.clientY,drag:false}
    try {canvas.setPointerCapture(e.pointerId)} catch {}
  })
  addEventListener('pointermove',e=>{
    if(!touch||e.pointerId!==touch.id)return
    const dx=abs(e.clientX-touch.x),dy=abs(e.clientY-touch.y)
    if(!inside(e)||dy>10 && dy>dx || d.pilot!=='glide' && hypot(dx,dy)>11) {touch=null;return}
    if(d.pilot==='glide' && (touch.drag||dx>12&&dx>dy*1.25)) {
      touch.drag=true
      press(e.clientX,e.clientY)
    }
  })
  addEventListener('pointerup',e=>{
    if(!touch||touch.id!==e.pointerId)return
    const start=touch
    touch=null
    if(!inside(e) || !start.drag && hypot(e.clientX-start.x,e.clientY-start.y)>11)return
    press(e.clientX,e.clientY)
  })
  addEventListener('pointercancel',e=>{if(touch?.id===e.pointerId)touch=null})
  addEventListener('blur',()=>{touch=null;direction=0})
  addEventListener('keydown',e=>{
    if(frozen||!engine||e.repeat||e.altKey||e.metaKey||e.ctrlKey)return
    const key=e.key.toLowerCase()
    if(key===' '||key==='enter') {
      e.preventDefault();press(L.cx,L.cy)
    } else if(d.pilot==='glide'&&['arrowleft','arrowright','a','d'].includes(key)) {
      e.preventDefault()
      direction=key==='a'||key==='arrowleft'?-1:1
      press(X(g.p.x+direction*27),L.cy)
    }
  })
  addEventListener('keyup',e=>{
    if(['arrowleft','arrowright','a','d'].includes(e.key.toLowerCase()))direction=0
  })
  addEventListener('resize',resize)
  addEventListener('contextmenu',e=>e.preventDefault())
  addEventListener('message',e=>{
    if(e.source!==parent||!e.data)return
    const {type,paused,recipe}=e.data
    if(type==='slop:build'&&!engine) {
      try {d=StudioPolicy.validateDesign(recipe)} catch {return}
      meta=StudioPolicy.describeDesign(d)
      document.title=meta.title
      engine=StudioEngine.create(d)
      g=engine.g
      fresh()
      post('ready')
    } else if(type==='slop:pause') {
      frozen=!!paused
      soundLevel()
      playback()
    } else if(type==='slop:restart'&&engine)fresh()
    else if(type==='slop:mute') {muted=e.data.muted!==false;soundLevel()}
  })
  resize()
  post('recipe')
})()
