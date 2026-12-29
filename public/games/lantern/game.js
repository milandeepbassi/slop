// Lantern Lane. Board bits represent dark lanterns. Every generated board
// comes from a shortest-path table built outward from the fully lit street.
'use strict';
const Festival=(()=>{
  const {cos,sin,min,max,floor,abs,sqrt,PI,tau,clamp,mix,ease,random,at,end,grad,glow,
    shape,poly,line,arc,oval,box,gem,star,label,plate,haze}=Studio;
  const help='Tap a lantern to switch it and the four beside it.';
  const books={};
  function atlas(n) {
    if(books[n])return books[n];
    const toggles=[];
    for(let i=0;i<n*n;i++){
      const x=i%n,y=floor(i/n);
      toggles.push((1<<i)|(x>0?1<<(i-1):0)|(x<n-1?1<<(i+1):0)|
        (y>0?1<<(i-n):0)|(y<n-1?1<<(i+n):0));
    }
    const steps=new Int8Array(1<<(n*n)).fill(-1),hint=new Int8Array(steps.length).fill(-1);
    const queue=[0],buckets=[[0]];steps[0]=0;
    for(const state of queue){
      for(let i=0;i<toggles.length;i++){
        const target=state^toggles[i];
        if(steps[target]>=0)continue;
        const depth=steps[state]+1;
        hint[target]=i;steps[target]=depth;
        (buckets[depth]??=[]).push(target);queue.push(target);
      }
    }
    return books[n]={toggles,steps,hint,buckets};
  }
  function make(level){
    const n=level<6||level%8===0?3:4,book=atlas(n);
    const rng=random(level*875+94);
    const difficulty=min(book.buckets.length-1,level<=5?[0,1,2,2,3,4][level]:level<10?level-4:4+floor(rng()*5));
    const maps=book.buckets[difficulty];
    const dark=level===1?book.toggles[4]:level===2?(book.toggles[0]^book.toggles[8]):maps[floor(rng()*maps.length)];
    return {n,level,dark,book,turns:0,changed:book.toggles.map(()=>-2),last:-1};
  }
  function layout(g,h) {
    const n=g.n;
    const dx=n===3?107:82,dy=min(n===3?133:101,(h-263)/n);
    const scale=min(dx/98,dy/113);
    const top=h*.458-dy*n/2;
    const pts=g.changed.map((_,i)=>{
      const x=185+(i%n-(n-1)/2)*dx;
      const u=(x-185)/190;
      return {x,y:top+(floor(i/n)+.5)*dy-13*u*u};
    });
    return {h,dx,dy,top,scale,pts,tip:min(h-131,top+n*dy+42)};
  }
  function targets(g,l){
    return l.pts.map(({x,y},i)=>({key:i,x,y,r:40*l.scale,tap:min(l.dx,l.dy)*.52,
      label:'Row '+(1+floor(i/g.n))+', lantern '+(1+i%g.n)+((g.dark>>i)&1?', dark':', lit')}));
  }
  function select(g,l,a,i){
    const flip=g.book.toggles[i];g.dark^=flip;g.turns++;g.last=i;
    for(let j=0;j<g.changed.length;j++){
      if(flip&(1<<j)){
        g.changed[j]=a.age;
        if(!(g.dark&(1<<j)))a.burst(l.pts[j].x,l.pts[j].y,['#fff1b1','#ffc431','#ff7751'],7,.48);
      }
    }
    a.sound(g.dark&(1<<i)?'wood':'pop');
    if(!g.dark) {
      a.finish(true,.24);
      for(const p of l.pts) a.burst(p.x,p.y,['#ffe7a3','#ff9e37','#fffce4'],5,.65,.13);
    }
  }
  const lit=g=>g.changed.reduce((n,_,i)=>n+1-((g.dark>>i)&1),0);
  const status=g=>lit(g)+' of '+g.n*g.n+' lit after '+g.turns+' turns.';

  function roof(x,y,s,hue){
    at(x,y,s);
    const top='M-62 -13 Q-36 -6 -9 -35 L7 -35 Q28 -9 61 -13 Q48 -1 23 0 L-21 0 Q-50 -1 -62 -13Z';
    shape(top,grad(0,-35,0,0,'#39335b','#27214b','#100f2d'),'#100f31',2);
    for(let i=-5;i<=5;i++){
      const k=i/5;
      const u=51*k,v=-3-7*abs(k)**2;
      shape('M'+(k*7)+' -33 Q'+(k*18)+' -14 '+u+' '+v,null,'#74517775',1.6);
    }
    shape('M-61 -14 Q-33 1 0 -3 Q38 -1 60 -14',null,'#9a557f',2);
    shape('M-61 -13 Q-38 8 0 3 Q36 7 59 -13 L32 4 L-32 4Z',hue);
    for(let i=-3;i<=3;i++)box(10*i-2,.1,4.5,6,1,'#ffad55');
    end();
  }
  function house(x,y,size,levels,seed){
    const rnd=random(seed);
    at(x,y,size);
    for(let j=0;j<levels;j++){
      const scale=1-.115*j;
      const y=-42*j;
      at(0,y,scale,0,1);
      box(-38,-39,76,43,1,'#281938');
      box(-32,-32,64,21,1,'#8b3540');
      for(let k=0;k<10;k++){
        const light=rnd()>.27;
        box(-30+6*k,-30,4.8,17,0,light?grad(0,-29,0,-13,'#ff7054','#ffca5b'):'#392041');
      }
      for(let k=-2;k<=2;k++)box(k*15-1,-31,2.1,26,0,'#421632');
      line(-36,-22,36,-22,'#862139',1.5);
      line(-38,-9,38,-9,'#dc5538',1.8);
      for(let k=-4;k<=4;k++)line(k*9,-10,k*9,2,'#421632',1.9);
      roof(0,-38,1,'#b63d45');
      end();
    }
    line(0,-levels*42-16,0,-levels*42-55,'#181230',2.3);
    for(let i=0;i<4;i++)oval(0,-levels*42-28-i*5,5-i,1.5,'#d9884a');
    end();
  }
  function clouds(x,y,r){
    at(x,y,r);
    shape('M-70 0 Q-61 -8 -45 -6 Q-40 -18 -24 -11 Q-11 -28 5 -13 Q20 -19 33 -6 Q57 -7 78 0 L8 0 Q-11 2 58 6 Q20 9 -19 4Z',
      grad(0,-24,0,6,'#ffc4ba4d','#b66eab54','#b3549700'));
    line(-33,-3,22,-3,'#ffe8bc3c',1.3);
    end();
  }
  function burst(x,y,r,k,phase,fill){
    const rnd=random(k);
    at(x,y,r);
    const age=clamp(phase);
    Studio.c.globalAlpha=1-age**3;
    for(let i=0;i<33;i++){
      const angle=i*tau/33;
      const size=(.54+rnd()*.47)*ease(age);
      const u=cos(angle)*size,v=sin(angle)*size;
      const d=age**2*.28;
      line(u*.71,v*.71+d*.56,u,v+d,fill+'ad',.017);
      oval(u,v+d,.018,.015,'#fff2b4');
      oval(u*.84,v*.84+d*.71,.009,.009,fill);
    }
    end();
  }
  function back(g,l){
    const {h}=l,ctx=Studio.c;
    const rnd=random(6406+g.level%3);
    const floorY=h-165;
    ctx.fillStyle=grad(0,0,0,h,'#111138','#252866','#66419c','#fb6684','#df685c');
    ctx.fillRect(0,0,390,h);
    for(let i=0;i<220;i++){
      const x=rnd()*392,y=rnd()*floorY;
      oval(x,y,.3+rnd()*.91,.31+rnd()*.8,i%3?'#ffe6caa2':'#afa8ffba');
    }
    const moonX=328,moonY=min(104,l.top*.74),r=43;
    haze(moonX,moonY,98,'#f4b6dc96');
    oval(moonX,moonY,r,r,grad(0,moonY-r,0,moonY+r,'#fff8cb','#ffcea1'));
    for(let i=0;i<15;i++){
      const u=rnd()*tau,s=rnd()*30;
      oval(moonX+cos(u)*s,moonY+sin(u)*s,rnd()*5+1,rnd()*6+1,'#e38c9b29');
    }
    clouds(317,moonY+24,1.16);clouds(44,139,1.37);clouds(245,78,.78);
    burst(87,96,65,947,.72,'#dd71ff');
    burst(21,194,40,53,.81,'#ff9499');
    burst(371,263,44,33,.76,'#ff9664');
    for(let i=0;i<2;i++){
      const p=[[0,floorY],[0,floorY-85]];
      for(let n=0;n<=15;n++)p.push([n*27,floorY-90+i*49-rnd()*87]);
      p.push([397,floorY]);
      poly(p,i?'#3a275b':'#543275');
    }
    for(let j=0;j<16;j++)house(j*30-11,floorY+10,.34+rnd()*.28,1+floor(rnd()*3),j*173);
    house(36,floorY+12,1.22,4,107);house(378,floorY-2,1.15,3,602);
    house(359,floorY+6,.71,2,376);house(54,floorY+26,.73,2,86);
    ctx.fillStyle=grad(0,floorY,0,h,'#522853','#291845','#111634');
    ctx.fillRect(0,floorY,390,h-floorY);
    for(let i=0;i<506;i++){
      const x=rnd()*411-8,y=floorY+rnd()*160,sz=rnd()*19+1;
      const pal=['#ffb94d57','#ff6c4279','#fe7c6a73','#effbff40','#a49bff50'];
      oval(x,y,sz,.15+rnd()*1.2,pal[floor(rnd()*pal.length)]);
    }
    const y=h-102;
    shape('M-7 '+(y+6)+' Q186 '+(y-63)+' 400 '+(y+6)+' v26 Q186 '+(y-42)+' -7 '+(y+26)+'Z','#24132e');
    for(let n=0;n<25;n++){
      const x=n*16,offset=34*(1-((x-195)/195)**2);
      line(x,y+10-offset,x,y-17-offset,'#9f2c43',5);
      line(x+1,y+8-offset,x+1,y-15-offset,'#ff9846',1.1);
    }
    for (const d of [-15,0,7]){
      shape('M-12 '+(y+d)+' Q187 '+(y-71+d)+' 407 '+(y+d),null,d===7?'#44142b':'#c7313b',6);
      shape('M-12 '+(y+d-3)+' Q187 '+(y-71+d-3)+' 407 '+(y+d-3),null,'#ff8a47',1.5);
    }
    for(let j=0;j<17;j++){
      const x=rnd()*394,y=h-52+rnd()*63;
      haze(x,y,22,'#f63c2fb3');box(x-4,y-8,8,13,2,'#ff7847');box(x-2,y-7,4,11,1,'#ffdd76');
    }
    ctx.fillStyle=grad(0,90,0,h-100,'#0c0e3700','#170e3868','#120d346d','#1a0e320f');ctx.fillRect(0,90,390,h-190);
    // Braided cords curve down between the roofs.
    for(let j=0;j<g.n;j++){
      const y=l.top+(j+.5)*l.dy-45*l.scale;
      const path='M-9 '+(y-13)+' Q185 '+(y+13)+' 398 '+(y-13);
      shape(path,null,'#0d0a24',5.5);shape(path,null,'#9d4144',2.6);
      for(let k=0;k<35;k++){
        const x=k*12,y0=y-13*((x-185)/190)**2;
        line(x,y0-1.25,x+2,y0+1.25,'#ffb35c',.9);
        if(k%3===1){haze(x,y0+5,9,'#ff792cbd');oval(x,y0+4,1.8,2.1,'#ffe289');}
      }
    }
  }
  function blossom(x,y,r,on){
    at(x,y,r);
    for(let i=0;i<5;i++){
      Studio.c.rotate(tau/5);
      shape('M0 0 C-.24 -.24 -.68 -.81 -.24 -.99 L0 -.84 L.18 -1 C.65 -.88 .47 -.39 0 0Z',
        on?'#f553239b':'#8687d45e');
      line(0,-.08,.01,-.59,on?'#ffda64':'#aa9bd2',.057);
      oval(0,-.59,.069,.069,on?'#ffffb1':'#bfade0');
    }
    oval(0,0,.17,.17,on?'#ffe068':'#8d87c2');
    end();
  }
  function lantern(x,y,size,on,t,i,swing,boost){
    const wobble=sin(t*1.38+i*3.66)*.035+sin(swing*8)*.21*(1-swing);
    if(on)haze(x,y,size*75,'#ff901789');
    at(x,y-45*size,size,wobble);
    line(0,0,0,92,'#2a122b',2.3);
    gem(0,5,5,4,0,'#fac752','#ae2722',1.45);
    at(0,45,boost);
    at(0,39,1,wobble*.8);
    const silk=on?'#e1392b':'#694676';
    for(let k=-3;k<4;k++)line(0,2,k*1.5,16-abs(k)*.43,k%2?silk:on?'#fe7e1d':'#815084',1.8);
    gem(0,2,4.6,4,0,'#ffc647','#7b2937',.9);end();
    const body='M-17 -32 Q-35 -27 -35 0 Q-35 26 -18 32 L17 32 Q35 27 35 0 Q35 -26 18 -32Z';
    const ink=on?glow(-2,-3,41,'#fffbd7','#ffdf54','#ff6b16','#bf1725'):glow(-7,-13,45,'#5362ad','#333b80','#211747','#140a28');
    const p=shape(body,ink,on?'#f4401d':'#0c1025',2.8);
    Studio.c.save();Studio.c.clip(p);
    for(let j=-5;j<6;j++){
      const y=j*6.1;
      shape('M-37 '+(y-1.5)+' Q1 '+(y+4)+' 37 '+(y-1.5),null,on?'#d7281988':'#131741ad',1.35);
      shape('M-37 '+(y-.38)+' Q1 '+(y+5)+' 37 '+(y-.38),null,on?'#fff57f86':'#a99bf72f',.83);
    }
    shape('M-13 -35 Q-28 0 -13 35 M13 -35 Q29 0 13 35',null,on?'#ffec7780':'#b2abfb26',.7);
    blossom(0,0,15,on);
    shape('M-18 -27 Q-30 -21 -30 -3',null,on?'#fff0adcf':'#b3c3ff91',2.45);
    shape('M28 9 Q27 20 19 25',null,on?'#f59228':'#734894',1.75);
    Studio.c.restore();
    for(const d of [1,-1]){
      box(-18,d*32-4,36,8.5,2,'#371326','#100d1e',1.1);
      box(-16,d*32-3,32,3,1,on?'#e89331':'#ac6685');
      line(-14,d*32-2,9,d*32-2,'#ffe099',1.05);
    }
    if(on)star(22,-20,3.25+sin(t*3+i)*1.53,'#fffad7');
    end();end();
  }
  function draw(g,l,a,ui){
    const {h,pts,scale}=l,t=a.t;
    for(let j=0;j<25;j++){
      const x=(j*41+sin(j+t)*6)%397,y=(.7*h+j*133-t*13%h+h)%h;
      if(j%3===0)star(x,y,2.7,'#fffac0',.05);
      else oval(x,y,1,2.15,'#ffbb7fc9',.3*sin(t));
    }
    if(a.clear&&a.motion) {
      const time=a.age-a.stop;
      burst(86,145,85,81,clamp(time/.99),'#fa83e8');
      burst(319,125,73,225,clamp((time-.26)/1.1),'#ffefa1');
    }
    for(let i=0;i<pts.length;i++){
      const {x,y}=pts[i],on=!(g.dark&(1<<i));
      const sw=a.motion?clamp((a.age-g.changed[i])/.45):1;
      lantern(x,y,scale,on,t,i,sw,1+sin(sw*PI)*.104);
    }
    if(!ui)return;
    const cue=(g.level===1&&!a.started)||a.idle>7;
    if(cue&&!a.done){
      const p=pts[g.book.hint[g.dark]];
      at(p.x,p.y,scale);
      const r=42+2.2*sin(t*4);
      for(let k=0;k<4;k++){
        at(0,0,1,k*PI/2);
        shape('M-'+(r-11)+' -'+r+' L-'+r+' -'+r+' V-'+(r-11),null,'#fff9c3',3.4);
        end();
      }
      end();
    }
    const msg='Night '+g.level+'   ·   '+lit(g)+' / '+g.changed.length+' lit';
    at(192,86);
    const ruby='#a42842';
    box(-101,-19,202,38,6,'#181332f5','#ffbe69',1.3);
    for(let d of [-1,1]){gem(101*d,0,8,4,0,ruby,'#ffcb69',1.5);gem(101*d,0,3.6,4,0,'#ffd883');}
    label(msg,0,.6,18,'#fff1cd',181,'Georgia, serif',700);
    end();
    const hint=a.clear?'The street is glowing!':cue&&g.level>1?'Try the marked lantern':'Tap to flip a lantern and its neighbors';
    plate(hint,185,l.tip,14.5,'#17122ff0','#fff1d7','#fa9e55','system-ui, sans-serif',6,305);
  }
  return {help,make,layout,targets,select,status,back,draw};
})();
Studio.launch(Festival);
