/* Nova Swarm — renderer and feed adapter. No storage, network calls or dependencies. */
(() => {
'use strict';
const screen = document.querySelector('canvas');
const status = document.querySelector('#status');
const c=screen.getContext('2d',{alpha:false});
const HALF=200, TAU=Math.PI*2;
const {cos,sin,max,min,abs}=Math;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const motion=reduced?.3:1;
const bg=new Image();
const colors={blue:'#89fdff',pink:'#ff7aa5',purple:'#fab4ff',amber:'#ffd678',white:'#fff'};
const send=(type,detail={})=>{if(window.parent!==window)window.parent.postMessage({type:'slop:'+type,...detail},'*')};
let muted=true,audio=null,master=null,lastZap=0;
let asleep=false,previous=0,hold=null,frame=0,ready=false;
let renderCap=2.25, sampleTime=0, sampleFrames=0;
const game=new NovaFlight(innerWidth,innerHeight,signal);

function unlock() {
  if(muted || asleep || document.hidden)return;
  try {
    if(!audio){
      const Context=window.AudioContext||window.webkitAudioContext;
      if(!Context)return;
      audio=new Context();
      master=audio.createGain();
      master.gain.value=.25;
      master.connect(audio.destination);
    } else if(audio.state==='suspended')audio.resume().catch(()=>{});
  } catch { muted=true; }
}
function fx(kind) {
  if(muted || !master || audio.state!=='running' || asleep || document.hidden)return;
  const now=audio.currentTime;
  if(kind==='shot' && now-lastZap<.125)return;
  if(kind==='shot')lastZap=now;
  const tone=(wave,start,end,seconds,amount)=>{
    const osc=audio.createOscillator(), gain=audio.createGain();
    osc.type=wave;
    osc.frequency.setValueAtTime(start,now);
    osc.frequency.exponentialRampToValueAtTime(end,now+seconds);
    gain.gain.setValueAtTime(.001,now);
    gain.gain.linearRampToValueAtTime(amount,now+.004);
    gain.gain.exponentialRampToValueAtTime(.0001,now+seconds);
    osc.connect(gain); gain.connect(master); osc.start(now);osc.stop(now+seconds+.005);
  };
  switch(kind) {
    case 'shot':tone('triangle',915,177,.109,.114);break;
    case 'clear':tone('sawtooth',121,25,.198,.12);tone('sine',170,34,.27,.3);break;
    case 'start':tone('sine',123,735,.29,.31);break;
    case 'hit':tone('square',97,36,.25,.19);tone('sine',248,33,.33,.28);break;
    case 'down':tone('sawtooth',178,17,.65,.29);tone('sine',105,27,.66,.46);break;
    case 'enemy':tone('triangle',430,114,.21,.1);break;
    case 'bonus':tone('sine',504,1499,.24,.28);break;
    case 'queen':tone('sawtooth',42,121,.69,.2);tone('sine',77,48,.66,.43);break;
  }
}
function signal(type,v) {
  if(type==='sound') {fx(v);return;}
  if(type==='score'){
    status.textContent=(game.won?'Swarm defeated. ':'Ship lost. ')+v+' points. Tap or press Space to retry.';
    send('score',{score:v});
  } else {
    status.textContent='Dodge orange shots and collect the glowing powerups.';
    send('play');
  }
}

function sprite(id,x,y,s=1,angle=0,ys=s) {
  const art=swarmArt[id];
  if(!art||s===0||ys===0)return;
  const w=art.w*s,h=art.h*ys;
  if(!angle && s>0 && ys>0) {
    c.drawImage(art.paper,x-w/2,y-h/2,w,h);
    return;
  }
  c.save(); c.translate(x,y);
  if(angle)c.rotate(angle);
  c.scale(s,ys);
  c.drawImage(art.paper,-art.w/2,-art.h/2,art.w,art.h);
  c.restore();
}
function path(points,color,width=1) {
  c.beginPath(); c.moveTo(points[0],points[1]);
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
  c.lineWidth=width; c.strokeStyle=color; c.stroke();
}
function pill(x,y,w,h,r,fill,stroke='',line=1) {
  c.beginPath();
  c.moveTo(x+r,y); c.arcTo(x+w,y,x+w,y+h,r);
  c.arcTo(x+w,y+h,x,y+h,r); c.arcTo(x,y+h,x,y,r); c.arcTo(x,y,x+w,y,r); c.closePath();
  c.fillStyle=fill;c.fill();
  if(stroke){c.strokeStyle=stroke;c.lineWidth=line;c.stroke();}
}
function ring(x,y,r,color,width=1) {
  c.beginPath(); c.arc(x,y,r,0,TAU); c.strokeStyle=color; c.lineWidth=width; c.stroke();
}
function text(str,x,y,size,color='#fff',weight=800,align='center',spacing=0,stroke=0,italic=false){
  c.save();
  c.translate(x,y);
  if(italic)c.transform(1,0,-.13,1,0,0);
  c.font=weight+' '+size+'px Arial, Helvetica, sans-serif';
  if (spacing && 'letterSpacing' in c)c.letterSpacing=spacing+'px';
  c.textBaseline='middle'; c.textAlign=align;
  if(stroke){ c.strokeStyle='#100c2baf';c.lineWidth=stroke;c.strokeText(str,0,0); }
  c.fillStyle=color;c.fillText(str,0,0);
  c.restore();
}

// A deliberately square, carved display alphabet for the score.
const numberPaths=[
 'M4 0H12L16 4V18L12 22H4L0 18V4Z M5 5V17H11V5Z',
 'M3 4L8 0H13V22H7V6L3 8Z',
 'M0 4L4 0H12L16 4V10L12 14H5V17H16V22H0V13L4 9H11V5H5V7H0Z',
 'M0 0H13L16 3V8L13 11L16 14V19L13 22H0V17H11V13H4V9H11V5H0Z',
 'M0 0H5V10H10V0H15V10H17V15H15V22H10V15H0Z',
 'M0 0H16V5H5V9H13L16 12V18L12 22H0V17H11V14H0Z',
 'M4 0H16V5H5V9H13L16 12V18L12 22H4L0 18V4Z M5 13V17H11V13Z',
 'M0 0H16V7L9 22H3L11 5H0Z',
 'M3 0H13L16 3V8L13 11L16 14V19L13 22H3L0 19V14L3 11L0 8V3Z M5 5V9H11V5Z M5 13V17H11V13Z',
 'M4 0H12L16 4V18L12 22H0V17H11V13H3L0 10V4Z M5 5V9H11V5Z'
].map(d=>new Path2D(d));
function digits(str,x,y,scale,bright=true) {
  c.save();c.translate(x,y);c.scale(scale,scale);c.transform(1,0,-.116,1,0,0);
  let leading=true;
  const ink=c.createLinearGradient(0,0,0,22);
  ink.addColorStop(0,'#fff');ink.addColorStop(.55,'#f4fbff');ink.addColorStop(1,'#c1edff');
  for(let i=0;i<str.length;i++){
    const p=numberPaths[+str[i]];
    if(+str[i]||i===str.length-1)leading=false;
    c.lineWidth=2.5;c.strokeStyle='#16103b80';c.stroke(p);
    c.fillStyle=leading&&!bright?'#d0dcffbb':ink;c.fill(p,'evenodd');c.translate(19.6,0);
  }
  c.restore();
}

const stars=Array.from({length:94},(_,i)=>({
  x:Math.random()*400,y:Math.random(),speed:Math.random()*.85+.18,size:Math.random()*.85+.24,phase:i*2.03
}));
function sky(t,H) {
  const x=-16-6*(game.player.x-200)/200;
  const bw=max(432,H*920/2310+50), bh=bw*2310/920;
  const dy=-11+motion*7*sin(t*.26);
  if(bg.naturalWidth) c.drawImage(bg,x-(bw-432)*.5,dy,bw,bh);
  else {c.fillStyle='#19114b';c.fillRect(-16,-16,432,H+34);}
  const speed=game.state==='playing'?motion*29:motion*7.5;
  c.globalCompositeOperation='lighter';
  for(const s of stars) {
    const y=((s.y*H+(game.clock*7.5+game.time*22)*s.speed*motion)%H);
    const X=s.x-(game.player.x-200)*s.speed*.044;
    const a=.45+.33*sin(t*1.29+s.phase);
    if(s.size>.89){
      c.globalAlpha=a*.35;
      sprite('blue',X,y,.25);
    }
    c.globalAlpha=a;
    c.fillStyle=s.phase%5>1?'#b1d7ff':'#f9c3ff';
    c.fillRect(X,y,s.size,s.size+speed*s.speed*.058);
  }
  c.globalAlpha=1;
  c.globalCompositeOperation='source-over';
}
function fighter(t,x,y,p) {
  c.save();c.translate(x,y);c.rotate(p.tilt*.235);
  c.scale(1-.12*abs(p.tilt),1);
  if(p.immune>0)c.globalAlpha=.77+.22*sin(t*27);
  const pulse=.96+.078*sin(t*37)+.033*cos(t*83);
  c.globalCompositeOperation='lighter';
  sprite('blue',0,24,1.52);
  sprite('thrust',0,32+32*pulse,1.37,0,1.12*pulse);
  for (const s of [-1,1])sprite('thrust',s*22,30+25*pulse,.78,0,.76*pulse);
  c.globalCompositeOperation='source-over';
  sprite('pilot',0,0);
  if(p.gun>=3){
    for(const side of [-1,1]){
      const yo=17+sin(t*3.5+side*.42)*3;
      sprite('thrust',side*43,yo+14,.48,0,.29*pulse);
      sprite('drone',side*43,yo);
    }
  }
  if(p.roll>0){
    c.globalCompositeOperation='lighter';
    c.globalAlpha=p.roll*.9;
    for(const s of [-1,1])sprite('blue',14*s,-16,.47);
  }
  c.globalAlpha=1;
  if(p.guard||p.immune>0){
    c.globalCompositeOperation='lighter';
    const r=48+sin(t*5)*1.8;
    const grad=c.createRadialGradient(0,0,r-15,0,0,r);
    grad.addColorStop(0,'#48daff00');grad.addColorStop(1,'#26c2fc66');
    c.beginPath();c.arc(0,0,r,0,TAU);c.fillStyle=grad;c.fill();
    ring(0,0,r,'#aaf9ffd0',1.15);
    c.setLineDash([8,5]);c.lineDashOffset=-t*8;ring(0,0,r+3,'#77ebff88',.94);
  }
  c.restore();
}
function enemy(t,e) {
  c.save(); c.translate(e.x,e.y);
  c.rotate(e.angle);
  if(e.boss){
    const flap=.12*sin(t*2.9);
    for(const side of [-1,1]){
      sprite('carapace'+(game.sector||''),side*20,3,side*.94,side*flap,.94);
    }
    sprite('crown'+(game.sector||''),0,0);
    sprite('queenEye',.68+sin(e.core)*6,0,1,0,.99-.9*(.5+.5*cos(t*2.5))**96);
    if(e.rage){
      c.globalAlpha=.51+.31*sin(t*11);
      c.globalCompositeOperation='lighter';sprite('pink',0,3,1.67);
    }
  } else {
    const flutter=e.kind===1? .36*sin(t*16+e.i*1.1) : .134*sin(t*6.9+e.i);
    const scale=e.kind===2?1.06:e.kind===1?.89:.94;
    c.scale(scale,scale);
    for(const side of [-1,1])sprite('wing'+e.kind,side*3,0,side,flutter*side,1);
    sprite('bug'+e.kind,0,0);
    if(e.swoop && e.swoop<.55) {
      c.globalCompositeOperation='lighter'; c.globalAlpha=.74+.3*sin(t*36);
      sprite('pink',0,0,1.04);
    }
  }
  if(e.flash>0){
    c.globalCompositeOperation='lighter'; c.globalAlpha=min(.71,e.flash*13);
    sprite('white',0,0,e.boss?2:1.29);
  }
  if(e.charging>0) {
    const k=1-e.charging/e.warnTime;
    const y=e.boss?33:16;
    c.globalCompositeOperation='lighter';
    c.globalAlpha=.27+.7*k;
    sprite('amber',0,y,.43+k*1.17);
    ring(0,y,17-11*k,'#ffe68e',1.6);
    sprite('white',0,y,.32+.23*k);
  }
  c.restore();
}
function preview(t) {
  if(reduced)return;
  const lead=game.enemies.find(e=>e.kind===2);
  if(!lead)return;
  const phase=(t*.69+.34)%1;
  const speed=game.floor-lead.y-42;
  c.save();c.globalCompositeOperation='lighter';
  for(let j=0;j<2;j++){
    const v=(phase-j*.178)*1.63;
    if(v>=0&&v<1){
      const y=game.floor-20-speed*v;
      const x=200+(lead.x-200)*v;
      c.globalAlpha=Math.min(1,8*v);
      for(const s of [-1,1])sprite('plasma',x+(13-6*v)*s,y,1);
    }
    if(v>=1&&v<1.37){
      const a=(v-1)/.37;
      c.globalAlpha=.77*(1-a);
      sprite('blue',lead.x,lead.y+22,1+a);
      ring(lead.x,lead.y+22,8+a*21,'#affcff',1.5);
      for(let i=0;i<7;i++){
        const angle=i*2.08+t*.22;
        const dist=(13+5*(i%3))*a;
        const p=lead.x+cos(angle)*dist,q=lead.y+22+sin(angle)*dist;
        path([p,q,p+5*cos(angle),q+5*sin(angle)],'#a5fbff',1.2);
      }
    }
  }
  c.restore();
}
function fields(t) {
  if(game.state==='idle')preview(t);
  c.globalCompositeOperation='lighter';
  for(const b of game.bolts)sprite(b.type?'nova':'plasma',b.x,b.y+13,1,Math.atan2(b.vx,-b.vy));
  c.globalCompositeOperation='source-over';
  for(const e of game.enemies) {
    if(e.y<-60)continue;
    enemy(t,e);
  }
  for(const d of game.bonuses) {
    const pulse=.94+sin(t*4.6)*.07;
    sprite(d.type,d.x,d.y,pulse);
    const k=(d.age*1.43)%1;
    c.globalAlpha=.64*(1-k);
    ring(d.x,d.y,14+k*11,'#fffbd9',1.23);
    c.globalAlpha=1;
  }
  const won=game.won&&(game.state==='ended'||game.state==='finished');
  if(game.player.life>0) {
    let idle=game.state==='idle';
    const bob=idle?motion*sin(t*2.51)*2.5:0;
    fighter(t,game.player.x,game.floor+bob+(game.player.roll*.96)-(won?game.finish**2*game.height:0),game.player);
  }
  for(const d of game.ammo)sprite('danger',d.x-7*sin(d.angle),d.y-7*cos(d.angle),d.type?.97:1.07,-d.angle);
}
function effects() {
  c.globalCompositeOperation='lighter';
  for(const r of game.rings){
    const a=1-Math.min(1,r.age/.42);
    c.globalAlpha=a*.78;
    sprite(r.color,r.x,r.y,r.size*(.39+1.8*a));
    c.globalAlpha=a**2;
    ring(r.x,r.y,4+(1-a*a)*34*r.size,colors[r.color],max(.5,a*2.4));
    sprite('white',r.x,r.y,r.size*2*a,0,.42*a);
  }
  for(const f of game.dust) {
    const a=f.life/f.max;
    c.globalAlpha=Math.min(1,a*1.55);
    const s=f.max*.31;
    path([f.x,f.y,f.x-f.vx*.038*a,f.y-f.vy*.038*a],colors[f.color],.65+1.5*a);
    if(f.max>.22)sprite(f.color,f.x,f.y,max(s,.19));
  }
  c.globalCompositeOperation='source-over';
  for(const l of game.labels){
    c.globalAlpha=Math.min(l.life*3,1);
    text(l.txt,l.x,l.y,l.size,l.color,900,'center',.16,3.5,true);
  }
  c.globalAlpha=1;
}
function hud(t,H) {
  const score=String(game.points).padStart(6,'0');
  const y=game.top;
  const boss=game.boss;
  const p=game.player;
  c.save();
  const g=c.createLinearGradient(0,y-82,0,y+62);
  g.addColorStop(0,'#0e0e2c33');g.addColorStop(.58,'#0b073d55');g.addColorStop(1,'#12053100');
  c.fillStyle=g;c.fillRect(0,0,400,y+62);
  text('SCORE',21,y-12,10.6,'#cef5ff',800,'left',1.65,2.4);
  digits(score,22,y-1,1.02,false);
  text(boss?'QUEEN':'WAVE',200,y-12,10.5,boss?'#ffbed0':'#cef5ff',800,'center',1.8,2.4);
  digits(String(game.wave).padStart(2,'0'),184,y,.99);
  text('HULL',381,y-12,10.6,'#cef5ff',800,'right',1.6,2.4);
  for(let i=0;i<3;i++)sprite(p.life>i?'life':'empty',321+24*i,y+10,1);
  if(game.combo>=2&&game.comboTime>0){
    const v=game.comboTime/2.25;
    pill(20,y+28,47,19,5,'#1e112fcb','#fdbc6175');
    text('×'+game.combo,32,y+38,12,'#fff3a0',900,'center',0,0,true);
    path([46,y+38,61,y+38],'#664164',3);
    path([46,y+38,46+v*15,y+38],'#ffd55a',3);
  }
  if(p.gun>1||p.guard){
    for(let i=0;i<4;i++) {
      const x=372-9*i;
      path([x,y+34,x+3,y+28],i<p.gun?'#ffd441':'#ffffff45',4.8);
    }
    if(p.guard)sprite('guard',326,y+31,.58);
  }
  if(boss && boss.hp>0) {
    const x=110, amt=boss.hp/boss.max;
    pill(x,y+33,180,6.6,3.2,'#221234ed','#ffffff43');
    if(amt>.01)pill(x,y+33,max(2,amt*180),6.6,3.2,boss.rage?'#ff9a51':'#ff478d');
  }
  if(game.transition>0 && game.state==='playing'){
    c.globalAlpha=min(1,game.transition*5,(1.33-game.transition)*5);
    const label=game.phase===0?'QUEEN DOWN':'WAVE CLEAR';
    text(label,200,game.top+game.range*.43,24,'#ffffff',900,'center',1.7,5,true);
  }
  if(game.state==='idle'){
    const x=200, hintY=game.floor-min(112,game.range*.235);
    const a=cos(t*4.2)*motion*2.5;
    c.save();
    c.translate(x,hintY);
    pill(-91,-19.5,182,39,19.5,'#130e39ce','#aacdff8a',1.15);
    for(const s of [-1,1]){
      const X=s*(73+a);
      path([X-s*5,-4.5,X,0,X-s*5,4.5],'#7ff7ff',2.4);
    }
    text('Drag to steer',0,.5,16,'#fff',800,'center',.16);
    c.restore();
  }
  if(game.sting>0&&!reduced){
    const a=game.sting/.28;
    c.globalAlpha=.61*a;
    const vignette=c.createRadialGradient(200,game.floor,90,200,game.floor,276);
    vignette.addColorStop(0,'#fe2b4900');vignette.addColorStop(1,'#fe2b49cc');
    c.fillStyle=vignette;c.fillRect(0,0,400,H);
  }
  c.restore();
  if(game.state==='finished'){
    const middle=game.top+game.range*.46;
    c.fillStyle='#0b072b9c';c.fillRect(0,0,400,H);
    sprite(game.won?'blue':'pink',200,middle-54,4.6,0,1.02);
    text(game.won?'SWARM CLEARED':'SHIP LOST',200,middle-62,29,'#ffffff',900,'center',1,3,true);
    const k=1.97;
    digits(score,200-(score.length*19.6-3)*k/2,middle-29,k,true);
    const foot=(game.record?'NEW BEST':'BEST '+game.best)+'    /    WAVE '+game.wave;
    text(foot,200,middle+37,12,game.record?'#ffe784':'#c7d8ff',800,'center',1);
    const y=middle+84;
    pill(114,y-21,172,42,21,'#a5f6ff');
    text(game.won?'Play again':'Tap to retry',200,y+1,16,'#0e123d',800);
  }
}
function draw(){
  const H=game.height, t=game.clock;
  c.setTransform(screen.width/400,0,0,screen.height/H,0,0);
  c.lineCap='round';c.lineJoin='round';
  c.save();
  if(!reduced&&game.shake>0)c.translate(game.shake*cos(t*131),game.shake*sin(t*174));
  sky(t,H);fields(t);effects();
  c.restore();
  hud(t,H);
}

function resolution(w,h) {
  const pixelRatio=Math.min(renderCap, Math.max(devicePixelRatio||1,1.45), 1200/w);
  const width=Math.round(w*pixelRatio),height=Math.round(h*pixelRatio);
  if(screen.width!==width)screen.width=width;
  if(screen.height!==height)screen.height=height;
}
function size() {
  const w=Math.max(1,innerWidth), h=Math.max(1,innerHeight);
  resolution(w,h);game.resize(w,h);
  sampleFrames=sampleTime=0;
  draw();
}
// A high-density canvas is lovely until an effect-heavy wave overwhelms a
// phone. Limit only raster work if sustained frame times exceed 28 ms.
function budget(dt) {
  if(renderCap<=1 || dt<=0)return;
  sampleFrames++;sampleTime+=dt;
  if(sampleTime<.62)return;
  const cost=sampleTime/sampleFrames;
  sampleFrames=sampleTime=0;
  if(cost>.028){
    renderCap=Math.max(1,screen.width/Math.max(1,innerWidth)*Math.sqrt(.019/cost));
    resolution(Math.max(1,innerWidth),Math.max(1,innerHeight));
  }
}
function animate(now) {
  frame=0;
  if(asleep||document.hidden||game.state==='finished')return;
  if(!previous)previous=now;
  const dt=Math.min(.066,(now-previous)/1000);
  const idle=game.state==='idle';
  if(idle && dt<(reduced?.059:.031)){request();return;}
  previous=now;
  if(idle)game.step(dt);
  else {
    if(game.state==='playing')budget(dt);
    let t=dt;
    while(t>0){const step=Math.min(t,1/120);game.step(step);t-=step;}
  }
  draw();
  request();
}
function request() {
  if(frame||asleep||document.hidden||game.state==='finished')return;
  frame=requestAnimationFrame(animate);
}
function blur() {
  hold=null;
  game.keys[0]=game.keys[1]=false;
  game.player.target=game.player.x;
}
function pause() {
  blur();
  previous=0;
  sampleFrames=sampleTime=0;
  if(asleep||document.hidden) {
    if(frame)cancelAnimationFrame(frame);
    frame=0;
    if(audio && audio.state==='running')audio.suspend().catch(()=>{});
  } else {unlock();request();}
}
function go() {
  if(game.state==='ended'||asleep||document.hidden)return false;
  unlock();
  game.start();
  request();
  return true;
}
screen.addEventListener('pointerdown',e=>{
  if(hold||!e.isPrimary||e.button!==0||asleep||game.state==='ended')return;
  unlock();
  try{screen.setPointerCapture(e.pointerId);}catch{}
  hold={id:e.pointerId,x:e.clientX,y:e.clientY,base:game.state==='finished'?200:game.player.x,moved:false,vertical:false};
});
screen.addEventListener('pointermove',e=>{
  if(!hold||e.pointerId!==hold.id||hold.vertical||asleep)return;
  const dx=e.clientX-hold.x,dy=e.clientY-hold.y;
  if(!hold.moved){
    if(abs(dy)>7&&abs(dy)>abs(dx)*1.45){hold.vertical=true;return;}
    if(abs(dx)<(e.pointerType==='touch'?11:3.5))return;
    if(!go())return;
    hold.moved=true;
  }
  game.player.target=hold.base+dx*game.u*1.11;
});
screen.addEventListener('pointerup',e=>{
  if(!hold||e.pointerId!==hold.id)return;
  if(!hold.moved&&!hold.vertical && abs(e.clientY-hold.y)<16) {
    const fresh=game.state==='finished';
    if(go()&&!fresh)game.player.target=e.clientX*game.u;
  }
  hold=null;
});
screen.addEventListener('pointercancel',blur);
screen.addEventListener('lostpointercapture',e=>{if(hold?.id===e.pointerId)hold=null;});
const keySide=key=>key==='arrowleft'||key==='a'?0:key==='arrowright'||key==='d'?1:-1;
addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||asleep)return;
  const side=keySide(e.key.toLowerCase());
  if(side<0&&e.key!==' '&&e.key!=='Enter')return;
  e.preventDefault();
  if(e.repeat||!go())return;
  if(side>=0)game.keys[side]=true;
});
addEventListener('keyup',e=>{
  const side=keySide(e.key.toLowerCase());
  if(side>=0)game.keys[side]=false;
});
addEventListener('message',e=>{
  if(e.source!==window.parent || !e.data)return;
  const msg=e.data;
  if(msg.type==='slop:pause' && typeof msg.paused==='boolean'){
    asleep=msg.paused;pause();
  }
  if(msg.type==='slop:mute' && typeof msg.muted==='boolean'){
    muted=msg.muted;
    if(!muted)unlock();
    if(master)master.gain.setValueAtTime(muted?0:.25,audio.currentTime);
  }
  if(msg.type==='slop:restart'){
    blur();game.reset();previous=0;draw();request();
    status.textContent='Drag left or right to steer.';
  }
});
addEventListener('blur',blur);
addEventListener('resize',size);
document.addEventListener('visibilitychange',pause);
function show() {
  size();request();
  if(!ready){ready=true;send('ready');}
}
bg.onload=show;
bg.onerror=show;
bg.src='orbit.webp';
size();
request();
})();

