// Local canvas drawing primitives and the game's isolated input / lifecycle.
'use strict';
const Studio = (() => {
  let c;
  const {cos,sin,min,max,floor,abs,sqrt,PI}=Math, tau=2*PI;
  const clamp=x=>max(0,min(1,x)),mix=(a,b,u)=>a+(b-a)*u,ease=x=>1-(1-clamp(x))**3;
  function random(n) {
    return () => {
      n=(n+0x6D2B79F5)|0;
      let a=Math.imul(n^(n>>>15),1|n);
      a=(a+Math.imul(a^(a>>>7),61|a))^a;
      return ((a^(a>>>14))>>>0)/4294967296;
    };
  }
  function at(x=0,y=0,z=1,a=0,sy=z){c.save();c.translate(x,y);c.rotate(a);c.scale(z,sy);}
  function end(){c.restore();}
  function ramp(g,colors) {colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g;}
  function grad(x,y,X,Y,...colors){return ramp(c.createLinearGradient(x,y,X,Y),colors);}
  function glow(x,y,r,...colors){return ramp(c.createRadialGradient(x,y,0,x,y,r),colors);}
  function shape(d,fill,stroke,weight=1){
    const p=typeof d==='string'?new Path2D(d):d;
    if(fill){c.fillStyle=fill;c.fill(p);}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=weight;c.stroke(p);}
    return p;
  }
  function poly(points,fill,stroke,weight=1,close=true){
    const p=new Path2D();p.moveTo(...points[0]);
    for(let j=1;j<points.length;j++) p.lineTo(...points[j]);
    if(close)p.closePath();
    return shape(p,fill,stroke,weight);
  }
  function line(x,y,X,Y,col,w=1){
    c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);
    c.strokeStyle=col;c.lineWidth=w;c.stroke();
  }
  function arc(x,y,rx,ry,f,t,col,w=1,a=0){
    c.beginPath();c.ellipse(x,y,max(.001,rx),max(.001,ry),a,f,t);
    c.strokeStyle=col;c.lineWidth=w;c.stroke();
  }
  function oval(x,y,rx,ry,col,a=0){
    c.beginPath();c.ellipse(x,y,max(.001,rx),max(.001,ry),a,0,tau);c.fillStyle=col;c.fill();
  }
  function box(x,y,w,h,r,fill,stroke,k=1){
    const p=new Path2D();p.roundRect(x,y,w,h,r);
    return shape(p,fill,stroke,k);
  }
  function gem(x,y,r,n,angle,fill,stroke,w=1){
    const coords=Array.from({length:n},(_,i)=>[x+cos(angle+tau*i/n)*r,y+sin(angle+tau*i/n)*r]);
    return poly(coords,fill,stroke,w);
  }
  function star(x,y,r,col,a=0) {
    if(r<=0)return;
    at(x,y,r,a);shape('M0 -1 Q.12 -.09 .79 0 Q.12 .11 0 1 Q-.08 .07 -.8 0 Q-.11 -.13 0 -1Z',col);end();
  }
  function label(text,x,y,size,col,maxWidth=355,font='system-ui, sans-serif',weight=740) {
    c.font=weight+' '+size+'px '+font;c.textAlign='center';c.textBaseline='middle';
    c.fillStyle=col;c.fillText(text,x,y,maxWidth);
  }
  function plate(text,x,y,size,fill,ink,rim=null,font='system-ui, sans-serif',r=22,maxWidth=300){
    c.font='740 '+size+'px '+font;
    const w=min(maxWidth,c.measureText(text).width+34), h=size+21;
    box(x-w/2,y+3-h/2,w,h,r,'#10142834');
    box(x-w/2,y-h/2,w,h,r,fill,rim,rim?1.35:0);
    label(text,x,y+.4,size,ink,w-15,font);
  }
  function haze(x,y,r,col) {oval(x,y,r,r,glow(x,y,r,col,col.slice(0,7)+'00'));}
  function launch(scene) {
    const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d',{alpha:false});
    const readout=document.querySelector('output'),motion=matchMedia('(prefers-reduced-motion: reduce)');
    const bg=document.createElement('canvas');
    let width=0,height=0,ratio=1,sx=1,g,l,ready=false,paused=false,down=null;
    let audio=null,muted=true,frame=0,previous=0,bursts=[],focus=null;
    const post=(type,more={})=>{
      if (parent!==window) parent.postMessage({type:'slop:'+type,...more},'*');
    };
    function sound(kind='tap') {
      if(muted||paused||document.hidden||!window.AudioContext)return;
      try{
        if(!audio)audio=new AudioContext();
        if(audio.state==='suspended')audio.resume().catch(()=>{});
        const now=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain();
        const notes={tap:[410,198,.083],pop:[290,770,.105],down:[190,92,.16],ice:[920,270,.115],wood:[240,155,.094],glow:[410,1230,.17]};
        const [lo,hi,length]=notes[kind]||notes.tap;
        osc.type=kind==='wood'?'triangle':'sine';
        osc.frequency.setValueAtTime(lo,now);
        osc.frequency.exponentialRampToValueAtTime(hi,now+length*.81);
        gain.gain.setValueAtTime(.0001,now);
        gain.gain.exponentialRampToValueAtTime(.054,now+.008);
        gain.gain.exponentialRampToValueAtTime(.0001,now+length);
        osc.connect(gain).connect(audio.destination);osc.start(now);osc.stop(now+length+.02);
      }catch{ /* Audio is optional. */ }
    }
    function burst(x,y,colors,count=16,power=1,delay=0) {
      if(!a.motion)return;
      for(let i=0;i<count;i++) {
        const u=Math.random()*tau,v=(45+Math.random()*137)*power;
        bursts.push({x,y,t:a.age+delay+Math.random()*.105,vx:cos(u)*v,vy:sin(u)*v-114*power,
          size:2+Math.random()*4.3,spin:u,time:.5+Math.random()*.45,col:colors[i%colors.length],shine:i%3===0});
      }
    }
    function finish(win=true,delay=0) {
      if(a.done)return;
      a.done=win?'won':'lost';a.stop=a.age+(a.motion?delay:0);
      if(a.stop<=a.age)score();
    }
    function score(){
      if(a.scored)return;
      a.scored=true;focus=null;
      const success=a.done==='won';
      post('score',{score:min(99999999999,max(0,a.level-(success?0:1)))});
      readout.textContent=success?'Level '+a.level+' complete.':'Try again. Tap or press Space.';
      if(success)sound('glow');else sound('down');
    }
    const a={age:0,time:0,t:0,level:1,done:'',stop:Infinity,scored:false,started:false,
      last:0,motion:!motion.matches,burst,sound,finish,
      get idle(){return this.age-this.last;},get clear(){return this.scored&&this.done==='won';},
      get fail(){return this.scored&&this.done==='lost';}};
    function use(target){
      c=target;c.setTransform(sx,0,0,sx,0,0);c.lineCap=c.lineJoin='round';
    }
    function fit(force=false) {
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      const d=min(2.5,devicePixelRatio||1,sqrt(1670000/(w*h)));
      if(!force&&w===width&&h===height&&ratio===d)return;
      down=null;width=w;height=h;ratio=d;
      const px=Math.round(w*d),py=Math.round(h*d);
      if(canvas.width!==px||canvas.height!==py){
        bg.width=canvas.width=px;bg.height=canvas.height=py;
      } else if(!ready){bg.width=px;bg.height=py;}
      sx=px/390;
      l=scene.layout(g,py/sx,a);
      use(bg.getContext('2d'));c.clearRect(0,0,390,l.h);scene.back(g,l,a);
      use(ctx);if(!paused&&!document.hidden)draw();
    }
    function start(level=1){
      g=scene.make(level);down=null;focus=null;bursts=[];
      Object.assign(a,{level,started:false,done:'',scored:false,stop:Infinity,age:0,last:0});
      readout.textContent='Level '+level+'. '+scene.help;
      fit(true);previous=0;
    }
    function options(){return l?scene.targets(g,l,a):[];}
    function act(key){
      if(paused||document.hidden||!l)return;
      if(a.fail&&a.age-a.stop>.24){
        start(a.level);return;
      }
      if(a.done||key==null)return;
      if(!options().some(e=>e.key===key))return;
      if(!a.started){a.started=true;post('play');}
      a.last=a.age;
      scene.select(g,l,a,key);
      if(!a.done)readout.textContent=scene.status(g,l,a);
    }
    function draw(){
      if(!l)return;
      use(ctx);c.drawImage(bg,0,0,390,l.h);
      scene.draw(g,l,a,true);
      if(focus!=null&&!a.done) {
        const hit=options().find(p=>p.key===focus);
        if(hit){
          const {x,y,r=20}=hit;
          arc(x,y,r,r,0,tau,'#151b35cc',5);
          arc(x,y,r,r,0,tau,'#fff6af',2.7);
        }
      }
      if(!a.motion)bursts=[];
      bursts=bursts.filter(p=>a.age-p.t<p.time);
      for(const p of bursts) {
        const age=a.age-p.t;if(age<0)continue;
        const k=age/p.time, x=p.x+p.vx*age,y=p.y+p.vy*age+215*age*age;
        c.globalAlpha=min(1,(1-k)*2.2);
        if(p.shine)star(x,y,p.size*1.65,p.col,p.spin+k*2);
        else oval(x,y,p.size,p.size*.46,p.col,p.spin+k*8);
      }
      c.globalAlpha=1;
    }
    function loop(now){
      frame=0;if(paused||document.hidden)return;
      const dt=previous?min(.35,(now-previous)/1000):.024;
      const hz=a.idle<1.4||a.done?60:a.motion?30:9;
      if(dt>=.945/hz||!previous){
        previous=now;a.age+=dt;a.time+=dt;a.t=a.motion?a.time:.53;
        if(a.done&&!a.scored&&a.age>=a.stop)score();
        if(a.clear&&a.age-a.stop>(a.motion?1.48:1.15))start(a.level+1);
        else draw();
      }
      wake();
    }
    function wake(){if(!frame&&!paused&&!document.hidden)frame=requestAnimationFrame(loop);}
    function silence(){
      if(audio?.state==='running')audio.suspend().catch(()=>{});
    }
    function visibility(){
      down=null;previous=0;
      if(paused||document.hidden){if(frame)cancelAnimationFrame(frame);frame=0;silence();}
      else wake();
    }
    function pick(x,y) {
      if(a.fail)return 'replay';
      if(a.done)return null;
      let nearest=Infinity,key=null;
      for(const p of options()){
        const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);
        if((p.hit?p.hit(x,y):d<=(p.tap||p.r||26))&&d<nearest){nearest=d;key=p.key;}
      }
      return key;
    }
    canvas.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0||paused||!l)return;
      const key=pick(e.clientX*390/width,e.clientY*390/width);focus=null;
      if(key==null)return;
      down={id:e.pointerId,x:e.clientX,y:e.clientY,key};
      try{canvas.setPointerCapture(e.pointerId);}catch{}
    });
    const cancelled=e=>Math.hypot(e.clientX-down.x,e.clientY-down.y)>12;
    addEventListener('pointermove',e=>{if(down?.id===e.pointerId&&cancelled(e))down=null;});
    addEventListener('pointercancel',e=>{if(down?.id===e.pointerId)down=null;});
    addEventListener('pointerup',e=>{
      if(down?.id!==e.pointerId)return;
      const p=down;
      const ok=!cancelled(e)&&e.clientX>=0&&e.clientX<width&&e.clientY>=0&&e.clientY<height&&
        p.key===pick(e.clientX*390/width,e.clientY*390/width);
      down=null;if(ok)act(p.key);
    });
    addEventListener('blur',()=>{down=null;});
    addEventListener('keydown',e=>{
      if(e.altKey||e.metaKey||e.ctrlKey||paused||e.repeat)return;
      const key=e.key.toLowerCase(),dir=['arrowright','d'].includes(key)?1:['arrowleft','a'].includes(key)?-1:0;
      if(!dir&&key!==' '&&key!=='enter')return;
      e.preventDefault();
      if(a.fail){if(!dir)act('replay');return;}
      if(a.done)return;
      const choices=options();if(!choices.length)return;
      const from=choices.findIndex(p=>p.key===focus);
      if(dir) {
        const idx=from<0?(dir>0?0:choices.length-1):(from+dir+choices.length)%choices.length;
        focus=choices[idx].key;readout.textContent=choices[idx].label;
      } else {
        const chosen=choices[max(0,from)];focus=chosen.key;act(focus);
        if(!a.done&&!options().some(p=>p.key===focus))focus=options()[0]?.key??null;
      }
    });
    addEventListener('message',e=>{
      if(e.source!==parent||!e.data)return;
      const m=e.data;
      if(m.type==='slop:pause'){paused=!!m.paused;visibility();}
      if(m.type==='slop:mute'){muted=m.muted!==false;if(muted)silence();}
      if(m.type==='slop:restart'){start();visibility();}
    });
    document.addEventListener('visibilitychange',visibility);
    motion.addEventListener('change',()=>{a.motion=!motion.matches;});
    canvas.setAttribute('aria-label',scene.help+' Use left and right to choose and Space to select.');
    start();ready=true;
    new ResizeObserver(()=>fit()).observe(canvas);
    wake();post('ready');
  }
  return {cos,sin,min,max,floor,abs,sqrt,PI,tau,clamp,mix,ease,random,at,end,grad,glow,shape,poly,line,
    arc,oval,box,gem,star,label,plate,haze,launch,get c(){return c;}};
})();
