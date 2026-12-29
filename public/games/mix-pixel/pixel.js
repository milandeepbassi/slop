// Pocket Arcade. All art is drawn on the same 192-pixel grid. Sprites and
// scenery are cached locally so only moving layers need work on each frame.
const Pixel = (() => {
  'use strict'
  const canvas = document.getElementById('play')
  const status = document.getElementById('live')
  const W = 192, INK = '#190e32', PAPER = '#fffbe2', PINK = '#ff407b', GOLD = '#ffdf50'
  const { round, abs, min, max, floor, sin, cos, sqrt, PI } = Math
  const clamp = (n,a,b) => max(a,min(n,b))
  const lerp = (a,b,t) => a + (b-a)*t
  const range = (n,f) => Array.from({length:n},(_,i)=>f(i))
  function random(seed) {
    let n = (seed ^ 0xbe2854f1) >>> 0
    return (cap=1) => {
      n=(Math.imul(n,1664525)+1013904223)>>>0
      return n / 4294967296 * cap
    }
  }
  let g = canvas.getContext('2d',{alpha:false})
  function sheet(w,h,paint) {
    const last=g, c=document.createElement('canvas')
    c.width=w
    c.height=h
    g=c.getContext('2d')
    g.imageSmoothingEnabled=false
    paint(w,h)
    g=last
    return c
  }
  function blit(img,x,y,scale=1,flip=false) {
    if (!flip) g.drawImage(img,round(x),round(y),round(img.width*scale),round(img.height*scale))
    else {
      g.save()
      g.translate(round(x+img.width*scale),round(y))
      g.scale(-1,1)
      g.drawImage(img,0,0,round(img.width*scale),round(img.height*scale))
      g.restore()
    }
  }
  function transformed(x,y,s,f) {
    g.save()
    g.translate(round(x),round(y))
    g.scale(s,s)
    f()
    g.restore()
  }
  function alpha(a,f) {
    const prev=g.globalAlpha
    g.globalAlpha = prev*clamp(a,0,1)
    f()
    g.globalAlpha=prev
  }
  function clip(x,y,w,h,f) {
    g.save()
    g.beginPath()
    g.rect(round(x),round(y),round(w),round(h))
    g.clip()
    f()
    g.restore()
  }
  function box(x,y,w,h,c) {
    if (w<=0||h<=0) return
    g.fillStyle=c
    g.fillRect(round(x),round(y),round(w),round(h))
  }
  function dot(x,y,c) { box(x,y,1,1,c) }
  function beveled(x,y,w,h,c,n=2) {
    const r=min(floor(w/2),floor(h/2),n)
    box(x,y+r,w,h-r*2,c)
    for(let i=0;i<r;i++) {
      box(x+r-i,y+i,w-(r-i)*2,1,c)
      box(x+r-i,y+h-i-1,w-(r-i)*2,1,c)
    }
  }
  function line(x,y,u,v,c,w=1) {
    x=round(x); y=round(y); u=round(u); v=round(v)
    let dx=abs(u-x), dy=-abs(v-y), e=dx+dy
    const sx=x<u?1:-1,sy=y<v?1:-1
    for(let i=0;i<2048;i++) {
      box(x,y,w,w,c)
      if(x===u && y===v) break
      const d=e*2
      if(d>=dy) { e+=dy; x+=sx }
      if(d<=dx) { e+=dx; y+=sy }
    }
  }
  function oval(x,y,rx,ry,c) {
    rx=round(rx)
    ry=round(ry)
    if(ry<=0||rx<=0) return
    for(let i=-ry;i<=ry;i++){
      const w=round(rx*sqrt(1-i*i/((ry+.25)*(ry+.25))))
      box(x-w,y+i,1+w*2,1,c)
    }
  }
  function disk(x,y,r,c){ oval(x,y,r,r,c) }
  function poly(pts,c) {
    let lo=Infinity,hi=-Infinity
    for(let i=1;i<pts.length;i+=2){lo=min(lo,pts[i]);hi=max(hi,pts[i])}
    for(let y=round(lo);y<=round(hi);y++){
      const xs=[]
      for(let i=0;i<pts.length;i+=2) {
        const j=(i+2)%pts.length
        if((pts[i+1]<=y && pts[j+1]>y)||(pts[j+1]<=y && pts[i+1]>y))
          xs.push(pts[i]+(pts[j]-pts[i])*(y-pts[i+1])/(pts[j+1]-pts[i+1]))
      }
      xs.sort((a,b)=>a-b)
      for(let i=0;i+1<xs.length;i+=2)box(round(xs[i]),y,1+round(xs[i+1])-round(xs[i]),1,c)
    }
  }
  function gradient(y,h,colors,x=0,w=W) {
    const fill=g.createLinearGradient(0,y,0,y+h)
    colors.forEach((c,i)=>fill.addColorStop(i/(colors.length-1),c))
    box(x,y,w,h,fill)
  }
  function glow(x,y,r,color,intensity=.5) {
    const f=g.createRadialGradient(x,y,0,x,y,r)
    f.addColorStop(0,color)
    f.addColorStop(1,color+'00')
    alpha(intensity,()=>box(x-r,y-r,r*2,r*2,f))
  }
  function sprite(rows,palette) {
    return sheet(max(...rows.map(s=>s.length)),rows.length,()=>{
      rows.forEach((row,y)=>{
        for(let i=0;i<row.length;) {
          let j=i+1
          while(j<row.length && row[j]===row[i]) j++
          if(palette[row[i]]) box(i,y,j-i,1,palette[row[i]])
          i=j
        }
      })
    })
  }
  function shine(x,y,r=2,c=PAPER) {
    if(r<1)return
    box(x-r,y,r*2+1,1,c)
    box(x,y-r,1,r*2+1,c)
    if(r>2)box(x-1,y-1,3,3,c)
  }
  const letters = {
    'A':[14,27,27,31,27,27,27], 'B':[30,27,27,30,27,27,30],
    'C':[15,24,24,24,24,24,15], 'D':[30,27,27,27,27,27,30],
    'E':[31,24,24,30,24,24,31], 'F':[31,24,24,30,24,24,24],
    'G':[15,24,24,27,27,27,15], 'H':[27,27,27,31,27,27,27],
    'I':[15,6,6,6,6,6,15], 'J':[7,3,3,3,3,27,14],
    'K':[27,27,30,28,30,27,27], 'L':[24,24,24,24,24,24,31],
    'M':[17,27,31,31,27,27,27], 'N':[27,27,31,31,31,27,27],
    'O':[14,27,27,27,27,27,14], 'P':[30,27,27,30,24,24,24],
    'Q':[14,27,27,27,27,30,15], 'R':[30,27,27,30,30,27,27],
    'S':[15,24,24,14,3,3,30], 'T':[31,12,12,12,12,12,12],
    'U':[27,27,27,27,27,27,14], 'V':[27,27,27,27,27,14,4],
    'W':[27,27,27,31,31,27,17], 'X':[27,27,14,4,14,27,27],
    'Y':[27,27,27,14,12,12,12], 'Z':[31,3,6,12,24,24,31],
    '0':[14,27,27,27,27,27,14], '1':[4,12,28,12,12,12,30],
    '2':[30,3,3,14,24,24,31], '3':[30,3,3,14,3,3,30],
    '4':[27,27,27,31,3,3,3], '5':[31,24,24,30,3,3,30],
    '6':[15,24,24,30,27,27,14], '7':[31,3,6,6,12,12,12],
    '8':[14,27,27,14,27,27,14], '9':[14,27,27,15,3,3,30],
    '/':[1,1,2,4,8,16,16], '+':[0,4,4,31,4,4,0],
    '!':[6,6,6,6,6,0,6], '-':[0,0,0,31,0,0,0],
    '.':[0,0,0,0,0,0,6], ' ':[0,0,0,0,0,0,0]
  }
  const alphabet = new Map()
  function charImg(ch,col,stroke){
    const k=ch+col+stroke
    if(!alphabet.has(k)) {
      const img=sheet(7,10,()=>{
        function draw(dx,dy,c) {
          const rows=letters[ch]||letters[' ']
          for(let y=0;y<7;y++)for(let x=0;x<5;x++)if(rows[y]&(16>>x))dot(1+x+dx,1+y+dy,c)
        }
        if(stroke){
          draw(0,2,stroke);draw(-1,1,stroke);draw(1,1,stroke);draw(0,-1,stroke)
          draw(-1,0,stroke);draw(1,0,stroke);draw(0,1,stroke)
        }
        draw(0,0,col)
      })
      alphabet.set(k,img)
    }
    return alphabet.get(k)
  }
  function text(str,x,y,col=PAPER,scale=1,align='center',stroke=INK){
    str=String(str).toUpperCase()
    const size=(str.length*6-1)*scale
    x=round(x-(align==='center'?size/2:align==='right'?size:0))
    for(const ch of str) {
      blit(charImg(ch,col,stroke),x-scale,y-scale,scale)
      x+=scale*6
    }
  }
  const heart=sprite([
    '.kkk.kkk.', 'kpppkpppk','kpwwppppk','kpwpppppk','krppppprk',
    '.krppprk.','..krprk..','...krk...','....k....'
  ], {k:INK,w:PAPER,p:PINK,r:'#c41c58'})
  const empty=sprite([
    '.kkk.kkk.', 'kaaaaaaak','kabbbbbak','kabbbbbak',
    'kabbbbbak','.kabbbak.','..kabak..','...kak...','....k....'
  ], {k:INK,a:'#b19abe',b:'#3e224e'})
  const factories=[], keys=new Set()
  const S={h:384,top:33,bottom:342,rightEdge:162,t:0,elapsed:0,phase:'idle',score:0,hp:3,progress:0,hit:0}
  let world,scene,particles=[],floaters=[],rng,paused=false,muted=true
  let audio,master,frameId=0,last=0,input=null
  const post=(type,extra)=>parent.postMessage({type:'slop:'+type,...extra},'*')
  function say(label) {status.textContent=label}
  function unlock(){
    if(muted||paused)return
    try{
      const Ctx=window.AudioContext||window.webkitAudioContext
      if(!Ctx)return
      if(!audio){
        audio=new Ctx()
        master=audio.createGain()
        master.gain.value=.13
        master.connect(audio.destination)
      }
      if(audio.state==='suspended')audio.resume().catch(()=>{})
    }catch{}
  }
  // Single, short pitch sweeps for game events. No continuous audio source.
  function ping(hz,end,duration=.11,wave='square',strength=.35){
    if(!audio||muted||paused||audio.state!=='running')return
    const now=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain()
    osc.type=wave
    osc.frequency.setValueAtTime(hz,now)
    osc.frequency.exponentialRampToValueAtTime(end,now+duration)
    gain.gain.setValueAtTime(.001,now)
    gain.gain.linearRampToValueAtTime(strength,now+.007)
    gain.gain.exponentialRampToValueAtTime(.001,now+duration)
    osc.connect(gain).connect(master)
    osc.start(now)
    osc.stop(now+duration+.02)
    osc.onended=()=>{osc.disconnect();gain.disconnect()}
  }
  function syncAudio(){
    if(master)master.gain.value=muted||paused?0:.13
    if(audio && (muted||paused) && audio.state==='running')audio.suspend().catch(()=>{})
    else if(audio&&!muted&&!paused)unlock()
  }
  function burst(x,y,colors=[PAPER,GOLD,PINK],count=12,power=1){
    for(let i=0;i<count && particles.length<160;i++){
      const a=rng(PI*2), v=(15+rng(53))*power, life=.24+rng(.35)
      particles.push({x,y,vx:cos(a)*v,vy:sin(a)*v-13,life,max:life,c:colors[i%colors.length],big:i%6===0})
    }
  }
  function pop(x,y,txt,c=GOLD){
    if(floaters.length<12)floaters.push({x:clamp(x,19,W-19),y,txt,c,life:.64})
  }
  function effects(dt){
    for(let i=particles.length-1;i>=0;i--){
      const p=particles[i]
      p.life-=dt
      p.x+=p.vx*dt
      p.y+=p.vy*dt
      p.vy+=110*dt
      if(p.life<=0)particles.splice(i,1)
    }
    for(let i=floaters.length-1;i>=0;i--){
      const p=floaters[i]
      p.life-=dt
      p.y-=26*dt
      if(p.life<=0)floaters.splice(i,1)
    }
  }
  function hud(drawToken,accent=GOLD){
    const y=S.top
    if(world.mode===0){
      beveled(7,y-3,41,14,'#170f35a8',3)
      beveled(68,y-3,57,14,'#170f35a8',3)
      beveled(147,y-3,37,14,'#170f35a8',3)
    }
    text(String(S.score).padStart(6,'0'),10,y,PAPER,1,'left')
    drawToken(79,y+3)
    text(S.progress+'/'+world.goal,93,y,accent,1,'left')
    for(let i=0;i<3;i++)blit(i<S.hp?heart:empty,150+i*11,y-1)
  }
  function cue(msg,y,accent=GOLD,x=89){
    const w=msg.length*6+26
    x=min(x,(S.phase==='over'?W:S.rightEdge)-2-w/2)
    beveled(x-w/2,y-5,w,19,INK,3)
    box(x-w/2+5,y-4,w-10,1,'#453362')
    box(x-w/2+6,y+12,w-12,1,'#332148')
    text(msg,x,y,PAPER)
    const dx=round(sin(S.t*4))
    for(let i=-2;i<=2;i++){
      box(x-w/2+6+abs(i)-dx,y+3+i,2,1,accent)
      box(x+w/2-8-abs(i)+dx,y+3+i,2,1,accent)
    }
  }
  function hurt(){
    S.hp--
    S.hit=.28
    ping(230,49,.28,'sawtooth',.52)
    if(S.hp<=0)finish(false)
  }
  function finish(win){
    if(S.phase!=='play')return
    S.phase='over'
    S.over=0
    S.win=win
    if(win)S.score+=500+S.hp*200
    S.score=clamp(round(S.score),0,999999)
    input=null
    S.outcome=win?scene.cleared:S.hp<=0?'GAME OVER':scene.expired
    ping(win?390:173,win?1670:39,.42,'triangle',.9)
    say(S.outcome+'. Score '+S.score+'. Tap to replay.')
    post('score',{score:S.score})
  }
  function results(){
    const y=round(S.h*.5)-4, x=W/2, a=S.win?GOLD:PINK
    alpha(min(1,S.over*5),()=>{
      box(0,0,W,S.h,'#13082e99')
      beveled(x-66,y-55,132,116,'#150923',6)
      beveled(x-64,y-53,128,111,a,5)
      beveled(x-63,y-52,126,109,INK,5)
      beveled(x-60,y-49,120,103,'#30204b',4)
      gradient(y-45,96,['#39264c','#271848','#1b1037'],x-60,120)
      box(x-59,y-46,119,1,'#664372')
      box(x-59,y+50,119,1,'#664372')
      for(const side of [-1,1]){
        for(let j=-2;j<=2;j++)shine(x+side*55,y+j*16,1+(j===0),a)
        shine(x+side*35,y-36,round(2+sin(4*S.t+side)),PAPER)
      }
      scene.trophy(x,y-38+sin(S.t*4)*1.8)
      text(S.outcome,x,y-17,a)
      text(String(S.score),x,y-3,PAPER,2)
      text(S.progress+' / '+world.goal,x,y+17,'#d4bdea')
      cue('TAP TO REPLAY',y+34,a,x)
    })
  }
  function paint(){
    if(!scene)return
    scene.draw()
    if(S.hit>0)alpha(S.hit*.8,()=>box(0,0,W,S.h,'#ff4262'))
    for(const p of particles) {
      if(p.big)shine(p.x,p.y,1+(p.life/p.max>.55),p.c)
      else box(p.x,p.y,1+(p.life>.22),1+(p.life>.22),p.c)
    }
    for(const p of floaters)alpha(min(1,p.life*6),()=>text(p.txt,p.x,p.y,p.c))
    if(S.phase==='over')results()
  }
  function tick(now){
    frameId=0
    if(paused||!scene)return
    const d=now-last
    if(last && d<(S.phase==='play'?12:30)){schedule();return}
    const dt=last?clamp(d*.001,0,.075):0
    last=now
    if(input&&!input.started && world.mode===0 && now-input.at>=120)begin(input.x,input.y,true)
    S.t+=dt
    S.hit=max(0,S.hit-dt)
    effects(dt)
    if(S.phase==='play'){
      const sub=max(1,Math.ceil(dt*120))
      for(let i=0;i<sub && S.phase==='play';i++) {
        S.elapsed+=dt/sub
        scene.step(dt/sub)
      }
    }else if(S.phase==='over'){
      S.over+=dt
      if(S.win && S.over<1.2 && rng()<.25)burst(15+rng(162),S.h*.27+rng(32),[PINK,GOLD,PAPER,'#60ffff'],9)
    }
    paint()
    schedule()
  }
  function schedule(){
    if(!paused && scene && !frameId)frameId=requestAnimationFrame(tick)
  }
  function size(){
    const unit=W/max(1,innerWidth)
    S.h=clamp(round(innerHeight*unit),246,552)
    S.top=clamp(round(56*unit)+4,24,44)
    S.bottom=S.h-clamp(round(71*unit)+7,37,64)
    S.rightEdge=W-clamp(round(52*unit),19,36)
    canvas.width=W
    canvas.height=S.h
    g.imageSmoothingEnabled=false
  }
  function reset(){
    keys.clear()
    input=null
    last=0
    rng=random(world.seed^573456)
    Object.assign(S,{t:0,elapsed:0,phase:'idle',score:0,hp:3,progress:0,hit:0,over:0,win:false,outcome:''})
    particles=[]
    floaters=[]
    scene=factories[world.mode](api,world)
    scene.resize()
    canvas.setAttribute('aria-label',world.title+'. '+scene.instructions)
    canvas.style.cursor=world.mode===1?'pointer':world.mode===2?'ew-resize':'pointer'
    say(scene.instructions)
    paint()
    schedule()
  }
  function cancel(){
    if(scene && (input?.started||keys.has('space')))scene.up()
    keys.clear()
    input=null
  }
  function begin(x,y,hold,key){
    if(!scene||paused)return
    if(S.phase==='over'){
      if(S.over<.36)return
      const gesture=input
      reset()
      input=gesture
    }
    if(input)input.started=true
    unlock()
    if(S.phase==='idle'){
      S.phase='play'
      S.elapsed=0
      last=0
      post('play')
    }
    scene.down(x,y,hold,key)
  }
  const mapX=e=>e.clientX*W/innerWidth, mapY=e=>e.clientY*S.h/innerHeight
  addEventListener('pointerdown',e=>{
    if(!scene||paused||!e.isPrimary||e.button!==0 || input || S.phase==='over'&&S.over<.36)return
    input={id:e.pointerId,at:performance.now(),sx:e.clientX,sy:e.clientY,x:mapX(e),y:mapY(e),started:false}
    try{canvas.setPointerCapture(e.pointerId)}catch{}
  })
  addEventListener('pointermove',e=>{
    if(!input||input.id!==e.pointerId||paused)return
    const dx=abs(e.clientX-input.sx),dy=abs(e.clientY-input.sy)
    if(dy>(input.started?10:8) && dy>dx*1.25){cancel();return}
    if(world.mode===2 && dx>10 && dx>=dy){
      if(!input.started)begin(input.x,input.y,true)
      if(input?.started)scene.move(mapX(e))
    }else if(!input.started && max(dx,dy)>15)cancel()
    else if(input.started && world.mode===2)scene.move(mapX(e))
  })
  addEventListener('pointerup',e=>{
    if(!input||input.id!==e.pointerId||paused)return
    const x=e.clientX,y=e.clientY
    if(x<0||y<0||x>=innerWidth||y>=innerHeight){cancel();return}
    if(!input.started && abs(input.sx-x)<=15 && abs(input.sy-y)<=10)begin(mapX(e),mapY(e),false)
    if(input?.started)scene.up()
    input=null
  })
  addEventListener('pointercancel',e=>{if(input?.id===e.pointerId)cancel()})
  addEventListener('blur',cancel)
  const controlKey=e=>e.key===' '||e.code==='Space'?'space':e.key==='ArrowLeft'||e.key==='a'?'left':e.key==='ArrowRight'||e.key==='d'?'right':''
  addEventListener('keydown',e=>{
    const key=controlKey(e)
    if(!scene||paused||!key||e.metaKey||e.altKey||e.ctrlKey||e.repeat||keys.has(key))return
    if(world.mode===0 && key!=='space')return
    e.preventDefault()
    if(world.mode===1 && key!=='space'){scene.select(key==='left'?-1:1);return}
    begin(W/2,S.h/2,true,key)
    keys.add(key)
  })
  addEventListener('keyup',e=>{
    const key=controlKey(e)
    if(!key)return
    keys.delete(key)
    if(scene&&key==='space')scene.up()
  })
  const api={W,S,keys,INK,PAPER,PINK,GOLD,round,abs,min,max,floor,sin,cos,sqrt,PI,clamp,lerp,range,random,
    sheet,blit,transformed,alpha,clip,box,dot,beveled,line,oval,disk,poly,gradient,glow,sprite,shine,text,heart,
    say,ping,burst,pop,hud,cue,hurt,finish}
  function valid(b){
    const int=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi
    if(!b||!int(b.seed,0,4294967295)||!int(b.mode,0,2)||!int(b.task,0,2)||!int(b.world,0,3)||
       !int(b.goal,1,100)||typeof b.title!=='string'||b.title.length>24)return false
    if(b.mode===0)return int(b.startSpeed,40,85)&&int(b.rise,0,40)&&int(b.breeze,0,2)&&
      Array.isArray(b.gates)&&int(b.gates.length,1,32)&&b.gates.every(a=>a&&int(a.x,1,5000)&&
        int(a.center,0,100)&&int(a.drift,0,10)&&int(a.phase,0,64)&&int(a.sign,0,5)&&
        int(a.width,10,32)&&int(a.gap,10,32))
    if(b.mode===1)return int(b.rows,3,4)&&int(b.roof,0,2)&&int(b.trim,0,3)&&
      Array.isArray(b.waves)&&int(b.waves.length,1,20)&&b.waves.every(w=>w&&int(w.target,0,4)&&
        int(w.ms,500,6000)&&Array.isArray(w.rooms)&&w.rooms.length===b.rows*3&&w.rooms.every(q=>int(q,-1,4)))
    return int(b.speed,80,160)&&int(b.aim,0,6)&&int(b.theme,0,2)&&int(b.limit,30,120)&&
      Array.isArray(b.tiles)&&int(b.tiles.length,1,60)&&b.tiles.every(t=>t&&int(t.col,0,6)&&
        int(t.row,0,6)&&int(t.kind,0,5)&&int(t.tint,0,5))
  }
  function boot(){
    addEventListener('resize',()=>{
      size()
      if(scene){scene.resize();paint()}
    })
    addEventListener('message',e=>{
      if(e.source!==parent||!e.data)return
      const m=e.data
      if(m.type==='slop:build'&&!world&&valid(m.recipe)){
        world=m.recipe
        size()
        reset()
        post('ready')
      }else if(m.type==='slop:pause'){
        paused=!!m.paused
        last=0
        if(paused){cancel();cancelAnimationFrame(frameId);frameId=0}
        else schedule()
        syncAudio()
      }else if(m.type==='slop:mute'){
        muted=m.muted!==false
        syncAudio()
      }else if(m.type==='slop:restart'&&world)reset()
    })
    paused=!!window.SlopFeed?.paused
    muted=window.SlopFeed?.muted!==false
    post('recipe')
  }
  addEventListener('DOMContentLoaded',boot,{once:true})
  return Object.freeze({register:(i,f)=>{factories[i]=f}})
})()
