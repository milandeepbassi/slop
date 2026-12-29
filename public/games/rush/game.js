// Sunset Rush | input, road traffic and sound effects.
(() => {
  'use strict';
  const canvas = document.querySelector('canvas');
  const live = document.getElementById('announcer');
  const art = SunsetArt.create(canvas);
  const clamp = (x,a,b)=>Math.max(a,Math.min(x,b));
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const post = (type,extra)=>parent.postMessage({type,...extra},'*');

  // Engine, wind and tire sounds use a filtered motor and a noise buffer.
  // The graph is never started before a player gesture.
  function soundEffects() {
    let muted=true, hidden=false, ctx, master, motor, engine, filter, noise;
    function sync(){
      if(!ctx)return;
      const silent=muted||hidden;
      master.gain.setTargetAtTime(silent?0:.22,ctx.currentTime,.017);
      if(silent && ctx.state==='running')ctx.suspend().catch(()=>{});
    }
    function activate(){
      if(muted||hidden)return;
      if(!ctx) {
        const Audio=window.AudioContext||window.webkitAudioContext;
        if(!Audio)return;
        try {
          ctx=new Audio();
          master=ctx.createGain();
          master.gain.value=.22;
          master.connect(ctx.destination);
          filter=ctx.createBiquadFilter();
          filter.type='lowpass';
          filter.frequency.value=340;
          filter.Q.value=.35;
          motor=ctx.createOscillator();
          motor.type='sawtooth';
          motor.frequency.value=55;
          engine=ctx.createGain();
          engine.gain.value=0;
          motor.connect(filter).connect(engine).connect(master);
          motor.start();
          noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
          const data=noise.getChannelData(0);
          for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1);
        } catch {ctx=null;return}
      }
      if(ctx.state==='suspended')ctx.resume().catch(()=>{});
      sync();
    }
    function rush(freq,to,duration,vol) {
      if(!ctx||muted||hidden)return;
      const t=ctx.currentTime;
      const src=ctx.createBufferSource();
      src.buffer=noise;
      const eq=ctx.createBiquadFilter();
      eq.type='bandpass';eq.Q.value=.75;
      eq.frequency.value=freq;
      eq.frequency.exponentialRampToValueAtTime(to,t+duration);
      const gain=ctx.createGain();
      gain.gain.setValueAtTime(.01,t);
      gain.gain.linearRampToValueAtTime(vol,t+.026);
      gain.gain.exponentialRampToValueAtTime(.001,t+duration);
      src.connect(eq).connect(gain).connect(master);
      src.start(t);src.stop(t+duration);
    }
    function update(s){
      if(!ctx||muted||hidden)return;
      const t=ctx.currentTime;
      const gear=s.speed<155?0:s.speed<198?1:2;
      const rate=54+(s.speed-100)*.84-gear*27+Math.sin(s.time*16)*1.6+s.boost*23;
      motor.frequency.setTargetAtTime(rate,t,.085);
      filter.frequency.setTargetAtTime(200+rate*1.7+s.boost*370,t,.12);
      engine.gain.setTargetAtTime(s.mode==='drive'?.18+s.boost*.15:0,t,.09);
    }
    return {
      activate,update,
      pause(p){hidden=p;sync();if(!p&&ctx)activate()},
      mute(m){muted=m;sync();if(!m)activate()},
      hit(){rush(1640,90,.56,2.3);rush(280,38,.84,3.3)},
      pass(near){rush(near?1760:920,near?368:180,near?.44:.28,near?.9:.32)},
      start(){rush(460,1020,.46,.34)}
    };
  }
  const fx=soundEffects();
  const cars = ()=>[
    {kind:2,lane:1,z:112},
    {kind:3,lane:0,z:66},
    {kind:1,lane:1,z:29},
    {kind:0,lane:-1,z:20}
  ];
  const s={
    mode:'ready',time:2,road:285,elapsed:0,camera:0,pos:0,vel:0,
    startEase:0,score:0,best:0,boost:.22,flash:0,speed:102,crash:0,
    combo:0,timer:0,bonus:0,passes:0,closeCalls:0,record:false,crashDir:1,
    particles:[],cars:cars(),reduceMotion:motion.matches
  };
  let target=0, lastSafe=0, wave=0, seed=347, pressed=0, held=0;
  let touch=null, paused=false, animation=0, lastTime=0;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);

  function reset() {
    target=0;lastSafe=0;wave=0;seed=347;pressed=0;held=0;
    Object.assign(s,{
      mode:'ready',elapsed:0,camera:0,pos:0,vel:0,startEase:0,score:0,
      boost:.22,flash:0,speed:102,crash:0,combo:0,timer:0,bonus:0,passes:0,closeCalls:0,
      particles:[],cars:cars()
    });
    live.textContent='';
  }
  function start() {
    if(s.mode==='over'){
      if(s.crash<.42)return false;
      reset();
    }
    if(s.mode==='ready'){
      s.mode='drive';
      s.boost=.42;
      fx.start();
      post('slop:play');
      live.textContent='Driving. Dodge traffic and get close for bonuses.';
    }
    return true;
  }
  function createWave() {
    const level=clamp(s.elapsed/61,0,1);
    const next= Math.max(0,...s.cars.map(c=>c.z)) + 42 - 12*level + rand()*10;
    // Consecutive tight gates are never more than one lane apart.
    const choices=[-1,0,1].filter(lane=>Math.abs(lane-lastSafe)<=1);
    const safe=choices[Math.floor(rand()*choices.length)];
    const blocked=[-1,0,1].filter(lane=>lane!==safe);
    const add=lane=>s.cars.unshift({kind:Math.floor(rand()*5),lane,z:next});
    const gate=wave>=2 && wave%5!==4 && rand()<.42+.48*level;
    if(gate)blocked.forEach(add);
    else add(blocked[Math.floor(rand()*2)]);
    wave++;lastSafe=safe;
  }
  function burst(hit,side) {
    const n=s.reduceMotion?3:hit?68:22;
    for(let i=0;i<n;i++){
      const a=Math.random(),b=Math.random();
      s.particles.push({
        x:side*(hit?21:39)+(a-.5)*10, y:hit?-33:-7,
        vx:(a-.48)*(hit?385:96)+side*(hit?11:54),
        vy:hit?b*260-203:b*116+62,
        c:['#fffade','#ffc458','#ff7539','#91fcf5'][i%4],
        life:.22+Math.random()*(hit?.64:.26),
        size:i%3===0?(i%2===0?3:2):-1
      });
    }
  }
  function finish(car) {
    s.mode='over';
    s.crashDir=car.lane<s.pos?1:-1;
    s.score=Math.floor(s.score);s.record=s.score>s.best;
    s.best=Math.max(s.score,s.best);
    pressed=0;touch=null;
    burst(true,-s.crashDir);
    fx.hit();
    live.textContent='Run over. Score '+s.score+'. Tap or press Space to retry.';
    post('slop:score',{score:s.score});
  }
  function drive(dt) {
    s.elapsed+=dt;
    const ramp=clamp(s.elapsed/55,0,1);
    const acceleration=1-Math.exp(-s.elapsed*1.35);
    s.startEase=acceleration;
    s.speed=102+37*acceleration+109*ramp;
    const travel=s.speed/3.6*dt;
    s.road+=travel;
    s.score+=travel*2;
    s.combo=s.timer>0?s.combo:0;
    s.timer=Math.max(0,s.timer-dt);
    s.boost=Math.max(0,s.boost-dt*1.45);
    s.flash=Math.max(0,s.flash-dt*1.25);
    if(pressed){
      held+=dt;
      if(held>.27)target=clamp(target+pressed*dt*3.4,-1.1,1.1);
    }
    const a=(target-s.pos)*143-20*s.vel;
    s.vel=clamp(s.vel+a*dt,-4.9,4.9);
    s.pos=clamp(s.pos+s.vel*dt,-1.12,1.12);
    s.camera+=(s.pos*.79-s.camera)*(1-Math.exp(-dt*22));
    s.camera=clamp(s.camera,s.pos-.27,s.pos+.27);
    const gain=dt*(3+12*acceleration+18*ramp);
    for (const car of s.cars){
      car.z-=gain;
      const lateral=Math.abs(s.pos-car.lane);
      if(car.z<=4.7 && car.z>=-2.3){
        if(lateral<.565){finish(car);return}
        car.gap=Math.min(car.gap??2,lateral);
      }
      if(car.z< -2.3&&!car.passed){
        car.passed=true;
        s.passes++;
        const near=car.gap<.89;
        fx.pass(near);
        if(near){
          s.closeCalls++;
          s.combo=Math.min(5,s.combo+1);
          s.bonus=150*s.combo;
          s.score+=s.bonus;
          s.timer=4.2;s.flash=1;s.boost=1;
          burst(false,car.lane>s.pos?1:-1);
        }
      }
    }
    while(s.cars.length&&s.cars.at(-1).z < -10)s.cars.pop();
    while(!s.cars.length||s.cars[0].z<142)createWave();
  }
  function step(dt){
    s.time+=dt;
    if(s.mode==='drive')drive(dt);
    else if(s.mode==='ready'&&!s.reduceMotion){
      s.road+=dt*13;
      s.boost=.095+.075*Math.sin(s.time*5);
    }
    else if(s.mode==='over'){
      s.crash+=dt;
      s.boost=Math.max(0,s.boost-dt*4);
      s.speed=Math.max(0,s.speed-dt*340);
      s.vel*=Math.exp(-dt*9);
    }
    for(let i=s.particles.length-1;i>=0;i--){
      const p=s.particles[i];p.life-=dt;
      if(p.life<=0){s.particles.splice(i,1);continue}
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=420*dt;
    }
  }

  function idle() {
    return s.mode==='over'&&s.crash>1.15 || s.mode==='ready'&&s.reduceMotion;
  }
  function request() {
    if(!animation&&!paused&&!document.hidden)animation=requestAnimationFrame(tick);
  }
  function tick(now) {
    animation=0;
    if(paused||document.hidden)return;
    // The attract loop can render at half rate. Gameplay stays full speed,
    // with smaller physics steps to keep collision timing independent of FPS.
    if(s.mode==='ready'&&lastTime&&now-lastTime<31){request();return}
    const dt=lastTime?clamp((now-lastTime)/1000,0,.084):0;
    lastTime=now;
    const substeps=Math.max(1,Math.ceil(dt*100));
    for(let i=0;i<substeps;i++)step(dt/substeps);
    fx.update(s);
    art.frame(s);
    if(!idle())request();else lastTime=0;
  }
  function pauseChange() {
    const stop=paused||document.hidden;
    fx.pause(stop);
    if(stop) {
      cancelAnimationFrame(animation);
      animation=0;touch=null;pressed=0;
    } else request();
    lastTime=0;
  }
  function nudge(dir) {
    if(dir)target=clamp(Math.round(target)+dir,-1,1);
    request();
  }
  canvas.addEventListener('pointerdown',e=>{
    if(paused||document.hidden||e.button!==0||touch||!e.isPrimary)return;
    fx.activate();
    touch={x:e.clientX,y:e.clientY,id:e.pointerId,origin:s.mode==='over'?0:target,drag:false};
    try{canvas.setPointerCapture(e.pointerId)}catch{}
  });
  canvas.addEventListener('pointermove',e=>{
    if(!touch||touch.id!==e.pointerId)return;
    const dx=e.clientX-touch.x,dy=e.clientY-touch.y;
    if(!touch.drag){
      if(Math.hypot(dx,dy)<6)return;
      if(Math.abs(dy)>Math.abs(dx)*1.1){touch=null;return}
      if(!start()){touch=null;return}
      touch.drag=true;
    }
    target=clamp(touch.origin+dx*3.8/(innerWidth||360),-1.1,1.1);
    request();
  });
  canvas.addEventListener('pointerup',e=>{
    if(!touch||touch.id!==e.pointerId)return;
    const tap=touch;touch=null;
    if(!tap.drag && Math.abs(tap.y-e.clientY)<12){
      const retry=s.mode==='over';
      if(!start())return;
      const x=e.clientX/innerWidth;
      nudge(retry?0:x<.4?-1:x>.6?1:0);
    }
  });
  canvas.addEventListener('pointercancel',()=>{touch=null});
  canvas.addEventListener('lostpointercapture',()=>{touch=null});
  const keys={ArrowLeft:-1,KeyA:-1,a:-1,ArrowRight:1,KeyD:1,d:1,Space:0,Enter:0};
  addEventListener('keydown',e=>{
    if(paused||document.hidden||!Object.hasOwn(keys,e.code)||e.ctrlKey||e.altKey||e.metaKey)return;
    e.preventDefault();
    if(e.repeat)return;
    fx.activate();
    if(!start())return;
    held=0;
    pressed=keys[e.code];nudge(pressed);
  });
  addEventListener('keyup',e=>{if(pressed===keys[e.code])pressed=0});
  addEventListener('blur',()=>{pressed=0;touch=null});
  document.addEventListener('visibilitychange',pauseChange);
  addEventListener('message',e=>{
    if(e.source!==parent||!e.data)return;
    const msg=e.data;
    if(msg.type==='slop:mute')fx.mute(!!msg.muted);
    if(msg.type==='slop:pause'){paused=!!msg.paused;pauseChange()}
    if(msg.type==='slop:restart'){
      touch=null;
      reset();
      fx.update(s);
      art.frame(s);
      request();
    }
  });
  function size(){
    // Embedded previews can begin at 0×0 before their host finishes layout.
    // Keep a valid backing scene until a real resize event supplies the size.
    art.resize(innerWidth || 360,innerHeight || 640);
    art.frame(s);
  }
  addEventListener('resize',size);
  if(motion.addEventListener)motion.addEventListener('change',()=>{s.reduceMotion=motion.matches;request()});
  size();
  request();
  post('slop:ready');
})();
