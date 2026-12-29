(() => {
  'use strict';
  const main = document.querySelector('main');
  const canvas = document.querySelector('canvas');
  const tiles = document.getElementById('tiles');
  const layout = document.getElementById('layout');
  const progress = document.getElementById('progress');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const {pond,flow,spin,sides,neighbor} = PondPuzzle;
  const send = (type, extra={}) => {
    if (window.parent !== window) window.parent.postMessage({type:'slop:'+type, ...extra},'*');
  };
  let b, state, art, lastTick, raf=0, paused=false, drag=null, keyboard=false;
  let audio, muted=true, dirty=true;
  const buttons = new Map();

  // Short rising bubble sounds, generated only after user input.
  function pop(volume=1) {
    if (muted || paused || document.hidden || !window.AudioContext) return;
    try {
      if (!audio) audio = new AudioContext();
      if (audio.state==='suspended') audio.resume().catch(()=>{});
      const osc=audio.createOscillator(), level=audio.createGain(), now=audio.currentTime;
      const pitch=230+70*Math.random();
      osc.type='sine';
      osc.frequency.setValueAtTime(pitch,now);
      osc.frequency.exponentialRampToValueAtTime(pitch*2.7,now+.075);
      level.gain.setValueAtTime(.001,now);
      level.gain.exponentialRampToValueAtTime(.054*volume,now+.009);
      level.gain.exponentialRampToValueAtTime(.001,now+.146);
      osc.connect(level).connect(audio.destination);
      osc.start(now);osc.stop(now+.16);
    } catch { /* Touch feedback and water animation don't depend on audio. */ }
  }

  function announce() {
    const {count,won} = state.flow;
    const describe = i => sides.filter(d=>b.cells[i]&d).map(d=>({1:'up',2:'right',4:'down',8:'left'})[d]).join(', ');
    const cell = i => 'row '+(Math.floor(i/b.cols)+1)+', column '+(i%b.cols+1);
    layout.textContent = b.rows+' rows, '+b.cols+' columns. Spring at '+cell(b.source)+
      ', facing '+describe(b.source)+'. '+b.goals.map(i=>'Lotus at '+cell(i)+', facing '+describe(i)+'.').join(' ');
    progress.textContent = 'Pond '+b.level+'. '+(won?'Full bloom!':'Watered '+count+' of '+b.goals.length+' lotus buds.');
    for(const [i,btn] of buttons) {
      const what = i===b.source?'Spring':b.goals.includes(i)?'Lotus bud':b.turnable.includes(i)?'Turn path':'Crossing';
      btn.setAttribute('aria-label',what+', '+cell(i)+'. '+(state.flow.depth[i]>=0?'Wet':'Dry')+'. Open '+describe(i)+'.');
    }
  }
  function resize(force=false) {
    const w=main.clientWidth,h=main.clientHeight;
    if(!w||!h) return;
    const ratio=Math.min(2.5,devicePixelRatio||1,Math.sqrt(1650000/(w*h)));
    if (!force && art && canvas.width===Math.round(w*ratio) && canvas.height===Math.round(h*ratio) && w===state.w && h===state.h) return;
    state.w=w;state.h=h;
    art=PondArt.create(canvas,b,w,h,ratio);
    const {x,y,cw,ch}=art.L;
    for(const [i,btn] of buttons) {
      Object.assign(btn.style,{
        left:x+cw*(i%b.cols)+'px',top:y+ch*Math.floor(i/b.cols)+'px',
        width:cw+'px',height:ch+'px'
      });
    }
    art.draw(state);
    drag=null;
  }
  function start(level=1) {
    b=pond(level);drag=null;
    const reach=flow(b);
    state={
      time:0,season:level>1?state.time+state.season:0,
      motion:!reduce.matches,flow:reach,finished:false,wonAt:Infinity,
      wetAt:reach.depth.map(n=>n>=0?-10:Infinity),
      changedAt:b.cells.map(()=>-10),hintAt:level===1?0:9,lastMove:-10,
      petals:[],blips:[],done:false
    };
    buttons.clear();
    tiles.replaceChildren();
    b.cells.forEach((_,i)=>{
      const btn=document.createElement('button');btn.type='button';
      if(!b.turnable.includes(i)) {
        btn.disabled=true;
        btn.style.cursor='default';
      } else {
        btn.addEventListener('pointerdown',e=>{
          if (!e.isPrimary || e.button!==0) return;
          keyboard=false;
          drag={id:e.pointerId,x:e.clientX,y:e.clientY,i};
          try { btn.setPointerCapture(e.pointerId); } catch { /* A cancelled pointer is harmless. */ }
        });
        // Native keyboard activation and assistive-technology clicks. Actual
        // touch and mouse gestures are handled at pointerup, never pointerdown.
        btn.addEventListener('click',e=>{
          if(e.detail===0 && !e.pointerType){keyboard=true;turn(i);}
        });
      }
      buttons.set(i,btn);
      tiles.append(btn);
    });
    announce();
    resize(true);
    dirty=true;
    if(keyboard&&!paused&&document.hasFocus())buttons.get(PondPuzzle.hint(b))?.focus({preventScroll:true});
  }
  function burst(i,birth) {
    if(!state.motion)return;
    const colors=['#fffcc9','#ffd7e1','#ff9db2','#fffcec','#ff78a2'];
    for(let j=0;j<24;j++){
      state.petals.push({
        from:i,birth:birth+Math.random()*.12,life:.76+Math.random()*.59,
        rot:Math.random()*6.28,dx:(Math.random()-.5)*2.1,dy:-Math.random()*2.5-1.2,
        color:colors[j%colors.length],size:.034+.046*Math.random(),star:j%3===0
      });
    }
  }
  function turn(i) {
    if(paused || document.hidden || state.finished || !b.turnable.includes(i)) return;
    const before=state.flow.depth, time=state.time;
    if(state.lastMove<0)send('play');
    pop();
    b.cells[i]=spin(b.cells[i]);
    state.changedAt[i]=state.lastMove=time;
    state.hintAt=time+(b.level===1?3.2:9);
    state.flow=flow(b);
    const {depth,arrival,won}=state.flow;
    const wet=state.wetAt;
    // Stagger the inflow from the junction that just changed. A second
    // turn during a cascade can safely divert or stop the incoming water.
    const order=b.cells.map((_,j)=>j).sort((a,d)=>depth[a]-depth[d]);
    for(const j of order) {
      if(depth[j]<0) { wet[j]=Infinity; continue; }
      if (before[j]>=0&&wet[j]<=time) continue;
      const prev=neighbor(j,arrival[j],b.cols,b.rows);
      wet[j]=!state.motion?time-.4:Math.max(time+.065,wet[prev]+.087);
    }
    state.blips=state.blips.filter(q=>depth[q.from]>=0);
    state.petals=state.petals.filter(q=>q.birth<time||depth[q.from]>=0);
    for(const j of b.goals) {
      if(before[j]<0&&depth[j]>=0) {
        burst(j,wet[j]+.155);
        state.blips.push({from:j,time:wet[j]+.125});
      }
    }
    if(won) {
      state.finished=true;
      state.wonAt=Math.max(time,...b.goals.map(j=>wet[j]))+(state.motion ? .28 : .04);
    }
    announce();dirty=true;
  }
  function tick(now) {
    raf=0;
    if(paused||document.hidden)return;
    const delta=Math.min(.5,(now-(lastTick??now))/1000);
    const active=state.time<state.lastMove+1.4||state.finished||(state.motion&&b.level>1&&state.time<.44);
    const interval=active?1/65:state.motion?1/31:.08;
    if(delta>=interval||dirty) {
      lastTick=now;
      const old=state.time;
      state.time+=delta;
      const t=state.time;
      state.petals=state.petals.filter(p=>t-p.birth<p.life);
      if(state.blips.some(q=>q.time<=t)){
        pop(1.25);state.blips=state.blips.filter(q=>t<q.time);
      }
      if(state.finished&&!state.done&&t>=state.wonAt) {
        send('score',{score:b.level});state.done=true;
      }
      if(state.done&&t>=state.wonAt+(state.motion?1.62:1.05))start(b.level+1);
      if(art&&(dirty||active||state.motion||(old<state.hintAt&&t>=state.hintAt)))art.draw(state);
      dirty=false;
    }
    schedule();
  }
  function schedule() {
    if(!raf&&!paused&&!document.hidden)raf=requestAnimationFrame(tick);
  }
  function visibility() {
    drag=null;
    if(paused||document.hidden) {
      if(raf)cancelAnimationFrame(raf);raf=0;
      if(audio?.state==='running')audio.suspend().catch(()=>{});
    } else {
      lastTick=undefined;dirty=true;schedule();
    }
  }
  function valid(e) {return drag?.id===e.pointerId;}
  function moved(e) {return Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>13;}
  window.addEventListener('pointermove',e=>{if(valid(e)&&moved(e))drag=null;});
  window.addEventListener('pointercancel',e=>{if(valid(e))drag=null;});
  window.addEventListener('pointerup',e=>{
    if(valid(e)&&!moved(e))turn(drag.i);
    if(valid(e))drag=null;
  });
  window.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||paused||state.finished)return;
    const key=e.key.toLowerCase();
    const dir={w:1,d:2,s:4,a:8,arrowup:1,arrowright:2,arrowdown:4,arrowleft:8}[key];
    const focused=[...buttons].find(([,v])=>v===document.activeElement)?.[0];
    if(!dir&&key!=='enter'&&key!==' ')return;
    keyboard=true;
    if (!dir && e.repeat) { e.preventDefault();return; }
    if (!dir && focused!=null && e.target===buttons.get(focused)) return; // native button action
    e.preventDefault();
    let i=focused??PondPuzzle.hint(b);
    if(dir && focused!=null) {
      let next=neighbor(i,dir,b.cols,b.rows);
      while(next!==-1&&!b.turnable.includes(next))next=neighbor(next,dir,b.cols,b.rows);
      if(next!==-1)i=next;
    }
    buttons.get(i)?.focus({preventScroll:true});
    if(!dir)turn(i);
  });
  window.addEventListener('message',e=>{
    if(e.source!==window.parent||!e.data)return;
    const msg=e.data;
    if (msg.type==='slop:pause') {paused=!!msg.paused;visibility();}
    if (msg.type==='slop:mute') {
      muted=!!msg.muted;
      if (muted && audio?.state==='running')audio.suspend().catch(()=>{});
    }
    if (msg.type==='slop:restart') {start();visibility();}
  });
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('blur',()=>{drag=null;});
  reduce.addEventListener('change',()=>{state.motion=!reduce.matches;dirty=true;});
  start();
  new ResizeObserver(()=>resize()).observe(main);
  schedule();
  send('ready');
})();
