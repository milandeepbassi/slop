'use strict'
const report = (type, data) => parent.postMessage({type:'slop:'+type,...data},'*')
const statusNode = document.querySelector('#status')
let paused = false, muted = true, previous = 0, raf = 0, touch = null
let held = false, keyHeld = false, left = false, right = false, audio = null, output = null
const textOn = ['#153456','#102d3c','#1e1241']
const accent = ['#ffeea0','#eaff7d','#ffe087']
const instructions = ['Hold to rise  ·  Release to glide','Drag sideways to dodge thorns','Tap when the ring touches moths']
const captions = [
  ['MAIL','GOLD MAIL','BEST RUN'],
  ['RESCUED','NECTAR','GATES'],
  ['MOTHS','DOUBLES','GOLD MOTHS']
]
const winLines = [
  ['Mail delivered!', 'First class!', 'Express streak!'],
  ['All aboard!', 'Sweet harvest!', 'Clear water!'],
  ['Full belly!', 'Perfect pairs!', 'Gold rush!']
]
const loseLines = ['Missed the post', 'Just short', 'Hungry at dawn']
function mission() {
  const {world,rule,goal} = recipe
  return [
    ['Deliver '+goal+' letters', 'Deliver '+goal+' gold letters', 'Deliver '+goal+' in a row'],
    ['Rescue '+goal+' hatchlings', 'Gather '+goal+' nectar drops', 'Survive '+goal+' thorn gates'],
    ['Catch '+goal+' moths', 'Catch 2+ moths '+goal+' times', 'Catch '+goal+' gold moths']
  ][world][rule]
}

// Messages may originate in any embedding page. Limit all numeric input and
// array lengths before constructing a scene or allocating a canvas.
function validRecipe(p) {
  const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b
  if(!p || !int(p.seed,0,4294967295) || !int(p.world,0,2) || !int(p.rule,0,2) ||
    !int(p.theme,0,2) || !int(p.landmark,0,2) || !int(p.goal,1,50) || !int(p.n,4,20) ||
    typeof p.title!=='string' || p.title.length>24) return false
  const course=a=>Array.isArray(a)&&a.length===p.n
  const timing=(a,row,i)=>!!row&&int(row.at,1000,48000)&&(!i||a[i-1].at+800<=row.at)
  if (p.world===0) return int(p.speed,105,150)&&int(p.glide,280,360)&&int(p.lift,420,550)&&course(p.gates)&&
    p.gates.every((q,i)=>timing(p.gates,q,i)&&int(q.y,100,900)&&int(q.gap,100,210)&&
      int(q.drift,0,70)&&int(q.wind,-60,60)&&int(q.fork,0,900)&&typeof q.gold==='boolean')
  if (p.world===1) return int(p.speed,165,230)&&int(p.hearts,2,5)&&course(p.rows)&&
    p.rows.every((q,i)=>timing(p.rows,q,i)&&int(q.x,60,330)&&int(q.drift,0,30)&&int(q.width,100,190)&&
      int(q.fork,0,325)&&int(q.bend,-1,1)&&typeof q.baby==='boolean')
  return int(p.range,10,20)&&course(p.waves)&&p.waves.every(q=>q&&int(q.spin,-24,24)&&int(q.speed,44,95)&&
    int(q.limit,6000,9500)&&int(q.initial,0,2)&&int(q.ripple,0,7)&&Array.isArray(q.swarm)&&q.swarm.length===6&&q.swarm.every(m=>m&&
      int(m.angle,0,359)&&int(m.radius,75,163)&&int(m.phase,0,630)&&typeof m.gold==='boolean'))
}
function unlock() {
  if (muted) return
  try {
    const AC=window.AudioContext||window.webkitAudioContext
    if (!audio && AC) {
      audio=new AC()
      output=audio.createGain()
      output.connect(audio.destination)
    }
    if (audio?.state==='suspended') audio.resume().catch(()=>{})
  } catch {}
}
// Short, isolated sound effects. Frequencies follow the flight gestures.
function chirp(f1,f2,duration,volume=.043,type='sine') {
  if (muted || paused || !output || audio.state!=='running') return
  const wave=audio.createOscillator(), volumeNode=audio.createGain(), t=audio.currentTime
  wave.type=type
  wave.frequency.setValueAtTime(f1,t)
  wave.frequency.exponentialRampToValueAtTime(f2,t+duration)
  volumeNode.gain.setValueAtTime(.0001,t)
  volumeNode.gain.exponentialRampToValueAtTime(volume,t+.008)
  volumeNode.gain.exponentialRampToValueAtTime(.0001,t+duration)
  wave.connect(volumeNode)
  volumeNode.connect(output)
  wave.start(t)
  wave.stop(t+duration+.01)
}

function cancelInput() { touch=null; held=keyHeld=left=right=false }
function reset() {
  cancelInput()
  time=0
  const p=recipe
  state={
    stage:'idle', score:0, value:0, chain:0, index:0, clock:0, age:0, doneAt:0, hit:0, missed:0, points:0,
    altitude:.534, vy:0, boost:0, tilt:0, puffs:[], notes:[], echoes:[], animate:random(p.seed^0x55a2b496),
    x:mid, target:mid, babies:[], hp:p.hearts, caught:[], rings:[], ammo:5, waveEnd:0, nextPing:0,
    ring:p.world===2?p.waves[0].swarm[0].radius:0
  }
  statusNode.textContent=mission()+'. '+instructions[p.world]+'.'
}
function start() {
  if (paused || !state) return false
  if (state.stage==='end') {
    if(time-state.doneAt<.32) return false
    const pointer = touch
    reset()
    touch=pointer
  }
  if (state.stage==='idle') {
    state.stage='play'
    state.clock=state.age=0
    state.boost=.29
    report('play')
    if (recipe.world !== 2) chirp(270,612,.124,.031)
  }
  return true
}
function burst(x,y,count,colors,large=1) {
  const s=state,r=s.animate
  for(let j=0;j<count&&s.puffs.length<108;j++) {
    const a=r()*TAU,d=(40+r()*115)*large
    s.puffs.push({x,y,vx:d*cos(a),vy:d*sin(a)-31,size:2+r()*5.6,age:0,life:.31+r()*.49,c:choose(r,colors),spin:r()*7,k:r()<.47})
  }
}
function message(x,y,value,color='#fffbd6') {
  state.notes.push({x:clamp(x,65,W-65),y,t:0,value,color})
}
function prize(x,y,n,word) {
  const s=state
  s.score+=n
  s.points=n
  s.hit=.37
  burst(x,y,17, ['#ffcc36','#ffefa0','#fff','#8dfaff'])
  message(x,y-38,word?word+'  +'+n:'+'+n)
  chirp(660,1360,.144)
}
function miss(x,y,label) {
  state.missed=.35
  state.chain=0
  message(x,y,label,'#ffdcbd')
  chirp(243,101,.16,.04,'triangle')
}
function finish() {
  const s=state
  if(s.stage!=='play')return
  s.stage='end'
  s.doneAt=time
  s.won=s.value>=recipe.goal && (recipe.world!==1||s.hp>0)
  if(s.won){
    s.score+=500+(recipe.world===1?100*s.hp:0)
    burst(mid,H*.43,65,['#f08d60','#ffc93d','#fff7bd','#97fff6','#fff'],2)
    chirp(440,1410,.4,.042,'triangle')
  } else chirp(331,151,.29,.035)
  s.score=clamp(round(s.score),0,99999999999)
  cancelInput()
  report('score',{score:s.score})
  statusNode.textContent=(s.won?'Mission complete. ':'Flight over. ')+s.score+' points. Tap to replay.'
}

// Plane altitude is measured in fractions of the playable strip, independent
// of display geometry. The centers of windblown hoops align at the crossing.
const airY = v => lerp(safe+82,H*.797,v)
const gateY = (q,t) => (q.y+q.drift*sin((t-q.at*.001)*2.6))*.001
function flyAir(dt) {
  const s=state,p=recipe,q=p.gates[s.index]
  const v=(held||keyHeld||s.age<s.boost?-p.lift:p.glide)+(q?.wind||0)
  s.vy=lerp(s.vy,v*.001,1-exp(-10*dt))
  s.altitude=clamp(s.altitude+s.vy*dt)
  if(s.altitude===0||s.altitude===1)s.vy=0
  s.tilt=lerp(s.tilt,s.vy*.87,1-exp(-9*dt))
  if(q && s.age*1000>=q.at) {
    const fork=q.fork>0 && abs(s.altitude*1000-q.fork)<=115
    const center=fork?q.fork:q.y,gold=fork?!q.gold:q.gold
    const err=abs(s.altitude*1000-center), gap=fork?115:q.gap
    if(err<=gap) {
      s.chain++
      if(p.rule===0 || (p.rule===1&&gold))s.value++
      if(p.rule===2)s.value=max(s.value,s.chain)
      const bull=err<=gap*.37
      const pts=((bull?160:90)+min(6,s.chain-1)*20)*(gold?2:1)
      prize(102,airY(center*.001),pts,gold?'Gold!':bull?'Perfect':p.rule===2?s.chain+' in a row':'')
    } else miss(108,airY(q.y*.001)-17,'Missed')
    s.index++
  }
  if(s.age>p.gates[p.n-1].at*.001+.73)finish()
}
function showAir() {
  const s=state,p=recipe,t=s.age,dist=t*p.speed
  const px=94,py=airY(s.altitude)+(s.stage==='idle'?sin(time*2.2)*5:0)
  alpsSky(dist)
  const gate=p.gates[s.index]
  if (gate && s.stage!=='end') {
    const x=px+(gate.at*.001-t)*p.speed,y=airY(gateY(gate,t))
    if(s.stage==='idle'){
      g.setLineDash([1.2,9.5])
      g.lineDashOffset=time*18
      g.beginPath()
      g.moveTo(px+40,py-6)
      g.quadraticCurveTo(x-63,min(py,y)-32,x-22,y)
      ink(null,'#fffef0',3.7)
      g.setLineDash([])
    }
    if(gate.wind && s.stage==='play') {
      for(let i=0;i<3;i++) {
        const tx=x-105+mod(i*48+dist*.8,146)
        const ty=y+(gate.wind>0?1:-1)*(47+mod(i*26+t*90,93))
        at(tx,ty,gate.wind>0?.24:-.24)
        path('M-44 4 L0 4 C10 4 9 -6 3 -6 Q-1 -6 -1 -3 M-32 8 H-13',null,'#fffdcdb3',1.5)
        end()
      }
    }
  }
  for(let i=s.index;i<p.n;i++){
    const q=p.gates[i],x=px+(q.at*.001-t)*p.speed
    if(x>W+67)break
    if(q.fork)hoop(x,airY(q.fork*.001),.115*(airY(1)-airY(0)),!q.gold,i+1)
    hoop(x,airY(gateY(q,t)),q.gap*.001*(airY(1)-airY(0)),q.gold,i)
  }
  for(let j=0;j<5;j++) {
    const u=mod(time*1.4+j*.2,1)
    fade(1-u)
    star(px-35-u*60,py+5+10*sin(6*u+j*3),4.2-u*3,'#fffbea')
    end()
  }
  flyPlane(px,py,s.tilt+(s.stage==='idle'?.08*sin(time*2.2)-.11:0),s.stage==='idle'?1.13:1+.13*clamp(1-s.age*2.5))
}

const pondY = () => H*.623
const rowX = (q,t) => q.x+q.drift*sin((t-q.at*.001)*2.1)
function flyPond(dt) {
  const s=state,p=recipe,q=p.rows[s.index]
  const dir=(right?1:0)-(left?1:0)
  if(dir)s.target=clamp(s.target+dir*317*dt,24,W-24)
  const dx=clamp((s.target-s.x)*(1-exp(-24*dt)),-610*dt,610*dt)
  s.x=clamp(s.x+dx,24,W-24)
  s.tilt=lerp(s.tilt,clamp(dx/(dt*770),-.5,.5),1-exp(-11*dt))
  let lead=s.x
  for (let j=0;j<s.babies.length;j++){
    s.babies[j]=lerp(s.babies[j],lead,1-exp(-9*dt))
    lead=s.babies[j]
  }
  if (q && s.age*1000>=q.at) {
    const d=abs(s.x-q.x),fork=q.fork?abs(s.x-q.fork):Infinity
    if (d>q.width/2-7 && fork>43) {
      s.hp--
      burst(s.x,pondY(),18,['#f65478','#fa4793','#fff'])
      miss(s.x,pondY()-34,'Ouch!')
    } else if(d<=38 || fork<=32) {
      s.chain++
      if(fork<=32){
        const heal=s.hp<p.hearts
        if(heal)s.hp++
        prize(s.x,pondY(),340,heal?'Heart!':'Pearl')
      }
      else {
        if(q.baby)s.babies.push(s.babies.at(-1)??s.x)
        if(p.rule===1||p.rule===0&&q.baby)s.value++
        prize(s.x,pondY(),(q.baby?180:60)+min(7,s.chain-1)*15,q.baby?'Rescued':'')
      }
    } else {
      s.score+=25
      s.chain=0
    }
    s.index++
    if(p.rule===2&&s.hp>0)s.value=s.index
    if(!s.hp)finish()
  }
  if(s.age>p.rows[p.n-1].at*.001+.68)finish()
}
function showPond() {
  const s=state,p=recipe,t=s.age,v=p.speed*H/830
  const y=pondY()+(s.stage==='idle'?sin(time*3.1)*4:0)
  let tuck=0
  pondWater(t*v)
  for(let i=max(0,s.index-2);i<p.n;i++) {
    const q=p.rows[i], x=rowX(q,t), yy=pondY()+(t-q.at*.001)*v
    if(yy<-50)break
    if(yy>H+52)continue
    tuck=max(tuck,ease(clamp(1-abs(yy-pondY())/65)))
    fade(clamp((yy-safe-36)/71)*lerp(1,.35,clamp((yy-y)/77)))
    brambles(x,yy,q)
    if(i>=s.index){
      if(i===s.index) {
        for(let j=0;j<5;j++){
          const t0=mod(.18*j-time*.53,1)
          const dx=lerp(x,s.x,ease(t0)),dy=lerp(yy,pondY(),t0)
          if(dy<y-42 && dy>yy+24) {
            dot(dx,dy,3.8,'#6a4e25')
            dot(dx,dy,2.8,'#ffeb64')
          }
        }
      }
      if(q.baby)bubbleBaby(x,yy,i)
      else nectar(x,yy,.91)
      if(q.fork){
        glow(q.fork,yy,22,'#ffeaff')
        dot(q.fork,yy,13,radial(q.fork-4,yy-4,16,'#fff','#f9aaff','#3597d2'),'#fff3b6',1.7)
        if(s.hp<p.hearts){
          at(q.fork,yy,0,.69)
          path('M0 9 C-23 -6 -6 -15 0 -7 C6 -15 23 -6 0 9','#ff3c59','#651034',1.7)
          end()
        }
        star(q.fork-8,yy-9,6,'#fff')
      }
    }
    end()
  }
  if (s.stage==='idle'){
    for(let side of [-1,1]){
      at(s.x+(98+4*sin(time*4))*side,y,0,side,1)
      for(let j=0;j<2;j++) {
        const x=j*11
        line([x,-8,x+7,0,x,8],'#143849',6)
        line([x,-8,x+7,0,x,8],'#fff3a6',3.5)
      }
      end()
    }
  }
  for(let j=s.babies.length-1;j>=0;j--) {
    const yy=y+61+j*27
    if(yy<H+24) hatchling(s.babies[j]+sin(time*5+j)*5,yy,.12*sin(time*3+j),.83,j*.7)
  }
  fade(.24)
  ellipse(s.x+5,y+19,61,13,'#04253c',null,0,s.tilt)
  ellipse(s.x+5,y+21,13,40,'#04253c',null,0,s.tilt)
  end()
  if(s.missed>0) fade(.64+.34*sin(time*42))
  damselfly(s.x,y,s.tilt,.98,0,tuck)
  if(s.missed>0)end()
}

const batY=()=>H*.46
const sonarScale=()=>clamp(min((batY()-safe-52)/183,(H*.773-39-batY())/182),.7,1)
function radiusAt(q,t) {
  // A new clutch can open on a wide inward sweep, a mid-range pulse
  // or a close ping. The first flight always starts on a visible pair.
  const start=q.initial===0?q.swarm[0].radius-66:q.initial===1?130:54
  const phase=start+t*q.speed
  return 176-abs(mod(phase,220)-110)
}
function mothAt(m,q,t) {
  const a=(m.angle+q.spin*t)*PI/180+.046*sin(m.phase*.01+t*1.43)
  const r=m.radius+2.4*sin(m.phase*.01+t*2.36)+q.ripple*sin(t*2.3)
  return {a,r,x:mid+cos(a)*r*sonarScale(),y:batY()+sin(a)*r*sonarScale()}
}
function ping() {
  const s=state,p=recipe,q=p.waves[s.index]
  if(!q||s.waveEnd||s.nextPing>s.age||!s.ammo)return
  s.ammo--
  s.nextPing=s.age+.29
  let n=0,gold=0,perfect=true
  for(let i=0;i<q.swarm.length;i++){
    if(s.caught[i])continue
    const m=q.swarm[i], pos=mothAt(m,q,s.clock)
    const err=abs(pos.r-s.ring)
    if(err<=p.range){
      n++
      if(m.gold)gold++
      if(err>p.range*.5)perfect=false
      s.caught[i]=true
      s.echoes.push({x:pos.x,y:pos.y,t:0,gold:m.gold})
      burst(pos.x,pos.y,11,m.gold?['#ffed6c','#ff9b30','#fff']:['#fff','#acffec','#63cbff'])
    }
  }
  s.rings.push({radius:s.ring,t:0,n})
  if(n){
    s.chain++
    s.value+=p.rule===0?n:p.rule===1?Number(n>=2):gold
    const pts=65*n+35*gold+(perfect?45:0)+30*(n-1)**2
    prize(mid,batY()-26,pts,n===3?'Triple':n===2?'Double':perfect?'Perfect':'')
  } else miss(mid,batY()-58,'Missed')
  if (!s.ammo || s.caught.filter(Boolean).length===q.swarm.length) {
    if(s.ammo)s.score+=s.ammo*55
    s.waveEnd=s.age+.61
  }
}
function flyCave(dt) {
  const s=state,q=recipe.waves[s.index]
  if(s.waveEnd) {
    if(s.age>=s.waveEnd) {
      if(s.index===recipe.n-1){finish();return}
      s.index++
      s.waveEnd=0
      s.clock=0
      s.caught=[]
      s.ammo=5
      s.ring=radiusAt(recipe.waves[s.index],0)
    }
    return
  }
  s.clock+=dt
  s.ring=radiusAt(q,s.clock)
  if(s.clock*1000>q.limit)s.waveEnd=s.age+.5
}
function showCave() {
  const s=state,p=recipe,q=p.waves[s.index],y=batY(),sc=sonarScale()
  caveLights()
  let lit=false
  const poses=q.swarm.map((m,i)=>{
    const pos=mothAt(m,q,s.clock)
    pos.match=!s.caught[i] && abs(pos.r-s.ring)<=p.range
    if(pos.match)lit=true
    return pos
  })
  const ring=s.ring+(s.stage==='idle'?sin(time*2.1)*5:0)
  if(!s.waveEnd||s.stage==='end')sonar(mid,y,ring*sc,lit)
  for(const echo of s.rings) {
    fade(1-echo.t/.41)
    dot(mid,y,(echo.radius+echo.t*180)*sc,null,echo.n?'#fff4a3':'#fc6d9b',4)
    dot(mid,y,(echo.radius-echo.t*84)*sc,null,echo.n?'#ffffd4':'#ffa2c8',2)
    end()
  }
  for(let i=0;i<poses.length;i++){
    if(s.caught[i])continue
    const m=q.swarm[i], pos=poses[i]
    const orient=pos.a+PI*.5+sin(time*2+m.phase)*.19
    moth(pos.x,pos.y,sc*(pos.match?1.08:.92),orient,m.phase,m.gold,pos.match)
  }
  for(const e of s.echoes){
    const f=clamp(e.t/.32)
    const col=e.gold?'#ffe78b':'#85f9ff'
    for(let j=0;j<7;j++) {
      const u=ease(clamp(f-j*.036))
      const x=lerp(e.x,mid,u)+sin(u*PI)*17, py=lerp(e.y,y,u)
      dot(x,py,4.3-j*.52,col)
      if(j===0)star(x,py,8,'#fffdef')
    }
  }
  drawBat(mid,y,sc*(1.06+s.hit*.19),sin(time*1.9)*.077,s.hit>.18)
}

function label(str,x,y,size,color,align='center',weight=900,stroke,width=3,maxWidth=340) {
  g.textAlign=align
  g.textBaseline='middle'
  g.font=weight+' '+size+'px "Arial Black", Arial, Helvetica, sans-serif'
  if(stroke) {
    g.strokeStyle=stroke
    g.lineWidth=width
    g.strokeText(str,x,y,maxWidth)
  }
  g.fillStyle=color
  g.fillText(str,x,y,maxWidth)
}
function token(x,y,size) {
  const w=recipe.world,rule=recipe.rule
  at(x,y,0,size)
  if(w===0)postEnvelope(rule===1)
  if(w===1){
    if(rule===1)nectar(0,0,.93)
    else if(rule===2)damselfly(0,0,.12,.31,.3)
    else hatchling(0,0,.08,1,.5)
  }
  if(w===2) {
    if(rule===1){
      moth(-8,-5,.62,-.45,0,false,false)
      moth(8,6,.62,.28,1,true,false)
    } else moth(0,0,1,.12,1,rule===2,false)
  }
  end()
}
function hud() {
  const s=state,p=recipe,c=textOn[p.world], shine=accent[p.world]
  const y=safe+13
  rect(0,0,W,safe+87,vert(0,safe+87,c+'a4',c+'79',c+'00'))
  token(38,y+6,.91+s.hit*.34)
  label(s.value>=p.goal?'GOAL MET':captions[p.world][p.rule],64,y-6,12,s.value>=p.goal?'#baff89':shine,'left',900,c,3)
  label(s.value+' / '+p.goal,64,y+14,23,'#fffbeb','left',900,c,3)
  label('SCORE',W-19,y-6,12,shine,'right',900,c,3)
  label(String(s.score).padStart(5,'0'),W-18,y+14,23,'#fffbeb','right',900,c,3)
  if(p.world===1) {
    const n=p.hearts
    for(let i=0;i<n;i++) {
      at(mid+(i-(n-1)/2)*21+10,y+8,0,.86)
      path('M0 9 C-23 -6 -6 -15 0 -7 C6 -15 23 -6 0 9',i<s.hp?'#ff5475':'#335152','#17283f',2.5)
      if(i<s.hp)dot(-5,-5,2,'#ffd2b6')
      end()
    }
  }
  if(p.world===0&&s.stage==='play'&&s.chain>=2) {
    label('×'+s.chain,mid+2,y+9,24,shine,'center',900,c,3.4)
  }
  if(p.world===2) {
    label('FLIGHT '+(s.index+1)+' / '+p.n,mid+7,y-6,11,'#f7deff','center',900,c,3)
    for(let j=0;j<5;j++){
      const x=mid-29+j*18
      poly([x-6,y+15,x,y+7,x+6,y+15,x,y+23],j<s.ammo?'#87faf9':'#45356e','#141538',2)
      if(j<s.ammo)poly([x-5,y+15,x,y+8,x,y+14],'#fff')
    }
    const f=clamp(1-s.clock*1000/p.waves[s.index].limit)
    box(18,y+34,354,5,3,'#100c32')
    if(f>0)box(18,y+34,354*f,4,2,f<.25?'#ff8c6e':'#74fbff')
  } else if(s.stage!=='idle'){
    for(let i=0;i<p.n;i++){
      const gap=354/p.n
      box(18+gap*i,y+33,gap-2,4,2,i<s.index?shine:'#ffffff44',c,1.2)
    }
  }
}
function banner(x,y,w,h,k) {
  at(x,y)
  if (k===0) {
    const a=w/2,b=h/2
    const ends=[-a,-b, a,-b, a-8,0, a,b, -a,b, -a+8,0]
    at(0,4)
    poly(ends,'#1c2d48')
    end()
    poly(ends,'#fff5d8','#482b49',2)
    for(let side of [-1,1]) {
      at(side*(a-18),0,0,side,1)
      const bars=h>50?2:1
      for(let i=-bars;i<=bars;i++){
        const z=i*11-3
        poly([-2,z,5,z-4,5,z+1,-2,z+5],i%2?'#1c6193':'#e14932')
      }
      end()
    }
  } else if(k===1){
    box(-w/2,4-h/2,w,h,28,'#0b243b')
    box(-w/2,-h/2,w,h,28,'#073c42ee','#bdea73',1.75)
    for(let side of [-1,1]){
      at(side*(w/2-10),3,0,side,1)
      path('M5 -5 Q-18 -8 -17 -22 Q-5 -22 5 -5', '#a7d950','#0e5945',1.2)
      path('M4 0 Q-4 -4 -13 6 Q-4 10 4 0', '#4fb656','#0e5945',1)
      end()
    }
  } else {
    const a=w/2,b=h/2
    poly([-a-2,4,-a+14,-b+3,a-14,-b+3,a+2,4,a-14,b+4,-a+14,b+4],'#130b34')
    poly([-a,0,-a+15,-b,a-15,-b,a,0,a-15,b,-a+15,b],vert(-b,b,'#36256cf5','#1d1549f5'),'#b5a0fa',1.6)
    for(let side of [-1,1])star(side*(a-9),0,9,'#81fffa')
  }
  end()
}
function hint() {
  const k=recipe.world
  const x=mid-21,y=min(H*(k===2?.773:.788),foot-34)
  banner(x,y,298,64,k)
  label(mission(),x,y-10,19.5,k===0?'#172b52':accent[k],'center',900,null,0,k===1?232:246)
  label(instructions[k],x,y+12,14.4,k===0?'#643043':'#fff9ee','center',700,null,0,k===1?239:254)
}
function summary() {
  const s=state,p=recipe,k=p.world,c=textOn[k],cream=k===0?'#fff3d3':k===1?'#e0ffc1':'#f8e6ff'
  const t=clamp((time-s.doneAt)*4),x=mid-14,y=H*.46
  rect(0,0,W,H,c+['00','10','20','30','40','50','60','70'][floor(t*7)])
  at(x,y,0,.92+.08*ease(t))
  box(-141,-94,282,211,23,c+'e8','#ffffff5c',2)
  box(-136,-89,272,201,18,null,cream+'63',1)
  dot(0,-92,36,c,accent[k],2.5)
  if(k===0)stamp(atlas.plane,122,62,0,-92,-.19,.64)
  if(k===1)damselfly(0,-92,-.12,.54,.2)
  if(k===2)drawBat(0,-90,.51,-.09,s.won)
  label(s.won?winLines[k][p.rule]:k===1&&s.hp<=0?'Caught in thorns':loseLines[k],0,-30,27,accent[k],'center',900,null,0,248)
  label(String(s.score),0,9,42,'#fffef7')
  label(captions[k][p.rule]+'   '+s.value+' / '+p.goal,0,42,14,cream)
  banner(0,82,207,39,k)
  label('Tap to fly again',0,82,17.5,k===0?c:'#fff9df')
  end()
}
function draw() {
  if(!state||!bg)return
  const s=state
  g.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)
  g.lineCap=g.lineJoin='round'
  ;[showAir,showPond,showCave][recipe.world]()
  if(s.missed>0){
    fade(s.missed)
    vignette('#ff183bd7')
    end()
  }
  for(const f of s.puffs) {
    const left=1-f.age/f.life
    fade(1.35*left)
    if(f.k)star(f.x,f.y,f.size*left*1.65,f.c,f.spin+f.age*3)
    else dot(f.x,f.y,f.size*.55*left,f.c)
    end()
  }
  for(const m of s.notes){
    fade(1.8-m.t*2.3)
    label(m.value,m.x,m.y-m.t*49,18,m.color,'center',900,textOn[recipe.world],4.5,156)
    end()
  }
  if(s.stage!=='end')hud()
  if(s.stage==='idle')hint()
  if(s.stage==='end')summary()
}
function tick(dt) {
  const s=state
  time+=dt
  s.hit=max(0,s.hit-dt)
  s.missed=max(0,s.missed-dt)
  if(s.stage==='play'){
    s.age+=dt
    ;[flyAir,flyPond,flyCave][recipe.world](dt)
  }
  for(let i=s.puffs.length-1;i>=0;i--){
    const f=s.puffs[i]
    f.age+=dt
    if(f.age>=f.life)s.puffs.splice(i,1)
    else{
      f.x+=f.vx*dt
      f.vy+=204*dt
      f.y+=f.vy*dt
    }
  }
  s.notes=s.notes.filter(m=>(m.t+=dt)<.8)
  s.rings=s.rings.filter(m=>(m.t+=dt)<.41)
  s.echoes=s.echoes.filter(m=>(m.t+=dt)<.35)
}
function resize() {
  const w=max(1,innerWidth),h=max(1,innerHeight)
  H=clamp(W*h/w,472,1050)
  dpr=clamp(devicePixelRatio*w/W,1,2.25)
  safe=max(56,56*H/h)
  foot=H-max(84,81*H/h)
  canvas.width=round(W*dpr)
  canvas.height=round(H*dpr)
  grain=paper()
  if(recipe) {
    ;[buildAlps,buildPond,buildCave][recipe.world]()
    draw()
  }
}
function animate(now) {
  raf=0
  if(!state || paused)return
  if(touch && !touch.committed && recipe.world===0 && performance.now()-touch.at>=127) {
    if(start()){held=true; touch.committed=true}
  }
  let dt=previous?clamp((now-previous)*.001,0,.088):0
  previous=now
  while(dt>.000001) {
    const f=min(dt,1/100)
    tick(f)
    dt-=f
  }
  draw()
  run()
}
function run() { if(!raf&&!paused&&state)raf=requestAnimationFrame(animate) }
function inside(e) {
  return e.clientX>=0 && e.clientX<=innerWidth && e.clientY>=0 && e.clientY<=innerHeight
}
function cancelPointer(e) {
  if(!touch||e.pointerId!==touch.id)return
  touch=null
  held=false
}
canvas.addEventListener('pointerdown',e=>{
  if(!state||paused||!e.isPrimary||e.button!==0||touch)return
  if(state.stage==='end'&&time-state.doneAt<.32)return
  unlock()
  touch={id:e.pointerId, x:e.clientX, y:e.clientY, origin:state.stage==='end'?mid:state.x, committed:false, at:performance.now()}
  try{canvas.setPointerCapture(e.pointerId)}catch{}
})
function movePointer(e) {
  if(!touch||e.pointerId!==touch.id||paused)return
  const dx=e.clientX-touch.x,dy=e.clientY-touch.y
  if(!inside(e)||abs(dy)>9&&abs(dy)>1.16*abs(dx)) {
    cancelPointer(e)
    return
  }
  if(recipe.world===1&&(abs(dx)>9||touch.committed)){
    if(!touch.committed) {
      if(!start())return
      touch.committed=true
    }
    state.target=clamp(touch.origin+dx*W/innerWidth*1.42,24,W-24)
  } else if(recipe.world!==1&&abs(dx)>16&&!touch.committed)cancelPointer(e)
}
addEventListener('pointermove',movePointer)
addEventListener('pointercancel',cancelPointer)
addEventListener('lostpointercapture',cancelPointer)
addEventListener('pointerup',e=>{
  if(!touch||e.pointerId!==touch.id)return
  movePointer(e)
  if(!touch)return
  if(!paused && !touch.committed && inside(e) && start()){
    if(recipe.world===0)state.boost=state.age+.285
    if(recipe.world===1)state.target=clamp(e.clientX*W/innerWidth,24,W-24)
    if(recipe.world===2)ping()
  }
  cancelPointer(e)
})
addEventListener('keydown',e=>{
  if(!state||paused||e.ctrlKey||e.metaKey||e.altKey)return
  const k=e.key.toLowerCase(),go=e.code==='Space'||e.key===' '
  const l=k==='arrowleft'||k==='a',r=k==='arrowright'||k==='d'
  if(!go&&(!(l||r)||recipe.world!==1))return
  e.preventDefault()
  if(e.repeat)return
  unlock()
  if(!start())return
  if(recipe.world===0) { keyHeld=true;state.boost=state.age+.16 }
  if(recipe.world===1){ if(l)left=true; if(r)right=true }
  if(recipe.world===2)ping()
})
addEventListener('keyup',e=>{
  const k=e.key.toLowerCase()
  if(e.code==='Space'||k===' ')keyHeld=false
  if(k==='arrowleft'||k==='a')left=false
  if(k==='arrowright'||k==='d')right=false
})
addEventListener('blur',cancelInput)
addEventListener('contextmenu',e=>e.preventDefault())
addEventListener('resize',resize)
addEventListener('message',e=>{
  if(e.source!==parent||!e.data)return
  const data=e.data
  if(data.type==='slop:build' && !recipe && validRecipe(data.recipe)) {
    recipe=data.recipe
    document.title=recipe.title
    canvas.setAttribute('aria-label',recipe.title+'. '+mission()+'. '+instructions[recipe.world]+'.')
    reset()
    resize()
    report('ready')
    run()
  } else if(data.type==='slop:restart'&&recipe) {
    previous=0
    reset()
    draw()
    run()
  } else if(data.type==='slop:mute') {
    muted=data.muted!==false
    if(output)output.gain.value=muted||paused?0:1
  } else if(data.type==='slop:pause') {
    paused=!!data.paused
    if(output)output.gain.value=muted||paused?0:1
    previous=0
    if(paused) {
      cancelInput()
      if(raf)cancelAnimationFrame(raf)
      raf=0
    } else run()
  }
})
parent.postMessage({type:'slop:recipe'},'*')
