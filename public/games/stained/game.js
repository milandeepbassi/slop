// Prism Chapel. The rose window is a graph of touching panes. A colour
// choice floods the centre and all connected panes of that colour.
'use strict';
const Chapel=(()=>{
  const {cos,sin,min,max,floor,abs,sqrt,PI,tau,clamp,mix,ease,random,at,end,grad,glow,
    shape,poly,line,arc,oval,box,gem,star,label,plate,haze}=Studio;
  const help='Choose a gem to grow the center until the window is one color.';
  const tones=[
    ['#671040','#e62268','#ff5786','#ffbe94','Ruby'],
    ['#ae420a','#ff9812','#ffcf23','#fff6a0','Amber'],
    ['#103796','#137deb','#09d6fd','#99fbff','Azure'],
    ['#4d1d85','#883cce','#be6dff','#ffbfff','Violet'],
    ['#005257','#00ac93','#31ef9f','#c6ffba','Jade']
  ];
  function acquire(g,hue,owned) {
    const all=new Set(owned),fresh=[];
    const queue=Array.from(owned,i=>[i,0]);
    for(const [i,depth] of queue)for(const j of g.links[i]){
      if(!all.has(j)&&g.colors[j]===hue){
        all.add(j);fresh.push([j,depth+1]);queue.push([j,depth+1]);
      }
    }
    return {all,fresh};
  }
  // A short look-ahead gives an achievable target. Players can beat this
  // route by finding a longer chain of panes in fewer turns.
  function guide(g,owned=g.owned) {
    const plan=[];
    while(owned.size<g.colors.length){
      let winner,best=-1;
      for(let i=0;i<g.count;i++){
        const {all,fresh}=acquire(g,i,owned);
        if(!fresh.length)continue;
        let gain=0;
        for(let j=0;j<g.count;j++)if(j!==i)gain=max(gain,acquire(g,j,all).fresh.length);
        const value=fresh.length+.77*gain;
        if(value>best){best=value;winner={hue:i,all};}
      }
      plan.push(winner.hue);owned=winner.all;
    }
    return plan;
  }
  function make(level){
    const rnd=random(721*level+1234);
    const count=level<3?3:level<7?4:5;
    const n=level<4?8:level<7?10:12;
    const rings=level<6||level%3===0?3:4;
    const total=n*rings+1;
    const colors=Array.from({length:total},()=>floor(rnd()*count));
    const links=colors.map(()=>[]);
    const index=(r,i)=>r<0?0:1+r*n+(i+n)%n;
    for(let r=0;r<rings;r++)for(let j=0;j<n;j++){
      const u=index(r,j);
      for(const v of [index(r-1,j),index(r,j+1)]){links[u].push(v);links[v].push(u);}
      if(level===1)colors[u]=[[1,2,1,1,1,2,1,1],[2,2,2,0,2,2,2,0],[0,0,0,0,0,0,0,0]][r][j];
      else if(level<6&&j>=n/2)colors[u]=colors[index(r,j-n/2)];
    }
    if(level===1)colors[0]=0;
    if(colors.every(v=>v===colors[0]))colors[1]=(colors[0]+1)%count;
    const current=colors[0];
    const g={level,n,count,rings,links,colors,current,arrival:colors.map(()=>-2),bad:-4,change:-3};
    g.owned=acquire(g,current,new Set([0])).all;
    g.plan=guide(g);g.left=g.plan.length+(level<4?1:0);
    return g;
  }
  function layout(g,h){
    const r=min(155,(h-341)/2),cx=185,cy=max(124+r,min(h-217-r,h*.427));
    const core=r*.195,band=(r-core)/g.rings,step=tau/g.n;
    const panes=g.colors.map((_,i)=>{
      if(!i)return null;
      const layer=floor((i-1)/g.n),theta=(i-1)%g.n*step-PI/2;
      const inner=core+layer*band,outer=inner+band;
      const x=cx+cos(theta)*(inner+band*.5),y=cy+sin(theta)*(inner+band*.5);
      return {x,y,inner,outer,theta,half:step*.5};
    });
    const keyGap=g.count===3?85:g.count===4?72:61;
    const tip=cy+r+min(62,41+max(0,h-609)*.089);
    const picks=Array.from({length:g.count},(_,i)=>({x:cx+(i-(g.count-1)/2)*keyGap,y:tip+56}));
    return {h,cx,cy,r,core,band,panes,picks,tip};
  }
  function targets(g,l){
    // A pane itself and its matching palette gem are both valid inputs.
    return l.picks.map(({x,y},i)=>({x,y,key:i,r:27,label:tones[i][4]+' glass',
      hit(X,Y){
        if(Math.hypot(x-X,y-Y)<29.9)return true;
        const u=X-l.cx,v=Y-l.cy,d=Math.hypot(u,v);
        if(d<l.core||d>=l.r)return false;
        const j=Math.round((Math.atan2(v,u)+PI*.5+tau)*g.n/tau)%g.n;
        const k=1+floor((d-l.core)/l.band)*g.n+j;
        return !g.owned.has(k)&&g.colors[k]===i;
      }
    })).filter(p=>p.key!==g.current);
  }
  function select(g,l,a,i){
    if(i===g.current)return;
    const {all,fresh}=acquire(g,i,g.owned);
    if(fresh.length===0){g.bad=a.age;a.sound('down');return;}
    g.current=i;g.owned=all;g.plan=guide(g);g.left--;g.change=a.age;g.bad=-4;
    a.sound('pop');
    let delay=0;
    for(const [idx,k] of fresh){
      const d=a.motion?min(.42,(k-1)*.055):0;
      g.arrival[idx]=a.age+d;delay=max(delay,d);
      const {x,y}=l.panes[idx];
      a.burst(x,y,[tones[i][3],'#fff4ad','#fffbd3'],3,.4,d);
    }
    if(all.size===g.colors.length){
      a.finish(true,delay+.23);
      a.burst(l.cx,l.cy,['#fff4a3','#fce6a1','#fff9f5',tones[i][3]],48,1.4,delay+.2);
    } else if(g.left===0)a.finish(false,delay+.24);
  }
  const status=g=>g.owned.size+' of '+g.colors.length+' panes. '+g.left+' turns remain.';
  function arch(x,y,w,bottom,d,fill,border,thick){
    const p=new Path2D();
    p.moveTo(x-w,bottom);p.lineTo(x-w,y+d);
    p.bezierCurveTo(x-w,y+d*.33,x-w*.21,y+d*.28,x,y);
    p.bezierCurveTo(x+w*.21,y+d*.28,x+w,y+.33*d,x+w,y+d);
    p.lineTo(x+w,bottom);
    return shape(p,fill,border,thick);
  }
  function back(g,l){
    const c=Studio.c,{h,cx,cy,r}=l,rnd=random(7543);
    c.fillStyle=grad(0,0,0,h,'#0c0c2a','#2a2674','#4b2e88','#502861','#1e173d');c.fillRect(0,0,390,h);
    for(let i=0;i<5;i++){
      const x=i*111-32;
      arch(x,23,57,h,96,grad(x,0,x+30,h,'#181243','#303b87','#512567'),'#8b5b50',5);
      for(let j=0;j<15;j++){
        const y=96+j*46;
        gem(x,y,23,4,0,j%2?'#423483':'#242768','#110e3b',3);
        gem(x,y,15.6,4,0,null,'#b696684f',1.2);
        for(const d of [-1,1])gem(x+43*d,y-24,27.5,4,0,'#312a64','#190f36',3);
      }
    }
    const spring=cy-r-99;
    arch(cx,spring,194,h,r+101,grad(0,0,0,h,'#1c1346','#413880','#23214d','#271441'),'#0b0929',26);
    for(const [v,k,col] of [[-3,5,'#c58146'],[3,1.8,'#fce798'],[10,3,'#694061']]){
      arch(cx,spring+v,194-v,h,r+101,null,col,k);
    }
    for(let i=0;i<15;i++){
      const rot=i*tau/15;
      at(cx,cy,1,rot);
      shape('M-16 0 L-56 -317 L0 -427 L38 -301 L1 0Z',grad(0,-285,0,-125,'#e674ff00','#bb4bff25','#ff85cf6a'));
      end();
    }
    for(let j=0;j<229;j++){
      const x=rnd()*394,y=rnd()*h;
      if(j%8)oval(x,y,.2+rnd()*1.2,.6+rnd()*.69,j%3?'#c6bfffaa':'#ffe3a3d9');
      else star(x,y,2+rnd()*4.6,'#fff4b3cc');
    }
    // Constellations, filigree chains, pillars and pointed vaults.
    for(const d of [-1,1]) {
      const x=cx+d*154;
      for(let j=0;j<3;j++){
        const u=x-j*d*28,len=cy-r+53-j*29;
        line(u,0,u,len,'#dc994f',1.35);
        for(let v=9;v<len-12;v+=14)gem(u,v,2.2,4,0,'#ffe694');
        gem(u,len,10,4,0,'#b45569','#ffd079',1.4);gem(u,len,5,4,0,'#fff3b6');
        star(u,len+17,7,'#fdb761');
      }
    }
    for(const x of [9,365]){
      box(x-16,cy-56,32,h,4,'#101435');
      for(let j=0;j<5;j++)box(x+j*6-15,cy-68,5.5,h,3,grad(x+j*6-15,0,x+j*6-10,0,'#5a3f68','#2b265c'));
      for(let i=0;i<2;i++){
        const y=cy-59+i*104;
        box(x-20,y-3,39,7,2,'#9a5760','#de9e5b');
        gem(x,y,12,4,0,'#d16a55','#fbe188',1.3);gem(x,y,7,4,0,'#9e235a');
      }
    }
    const surfaceY=h-100;
    c.fillStyle=grad(0,surfaceY,0,h,'#26214d','#130f2f');c.fillRect(0,surfaceY,390,110);
    for(let i=-8;i<=8;i++)line(cx+i*13,surfaceY,cx+i*83,h,'#d6a85840',1.25);
    for(let j=0;j<7;j++)line(0,surfaceY+j*j*2.8,390,surfaceY+j*j*2.8,'#ce8b704a',1.5);
    for(let q=-3;q<=3;q++) {
      const x=cx+q*48;
      c.fillStyle=grad(0,surfaceY,0,h,tones[(q+3)%5][2]+'7a','#fd735000');
      c.fillRect(x,surfaceY,16,104);
    }
    // A double brass bezel and a tracery of little raised diamonds.
    haze(cx,cy,r*1.69,'#ffaf63ce');
    const edge=grad(cx-r,cy-r,cx+r,cy+r,'#ffbb5c','#fff2ac','#954129','#f29937','#ffe397');
    oval(cx,cy+9,r+21,r+21,'#070723a1');
    oval(cx,cy,r+17,r+17,'#100d2f');
    arc(cx,cy,r+16,r+16,0,tau,edge,2.4);
    arc(cx,cy,r+5,r+5,0,tau,edge,2.2);
    for(let j=0;j<72;j++){
      const a=j*tau/72,x=cx+(r+10.2)*cos(a),y=cy+(r+10.2)*sin(a);
      gem(x,y,j%3===0?5.75:2.65,4,a,j%3?'#b5794e':'#f7c261');
      if(!(j%3))gem(x,y,3.45,4,a,'#fce491');
    }
    for(let k=0;k<8;k++){
      const angle=tau*k/8+PI/8;
      at(cx,cy,1,angle);
      shape('M-19 -'+(r+10)+' L0 -'+(r+33)+' L19 -'+(r+10)+' L0 -'+(r-2)+'Z','#342056','#ffc05c',1.65);
      gem(0,-r-14,9.4,4,0,'#eb8a33','#ffe99b',1.6);
      gem(0,-r-14,3.7,4,0,'#ffe896');
      end();
    }
  }
  function emblem(x,y,r,i,col){
    at(x,y,r);
    if(i===0)shape('M0 -.36 C-1.04 -1.6 -1.65 -.08 0 .97 C1.65 -.08 1.04 -1.6 0 -.36Z',col);
    if(i===1){
      for(let k=0;k<8;k++){Studio.c.rotate(tau/8);line(0,-.7,0,-1,col,.165);}
      oval(0,0,.48,.48,col);
    }
    if(i===2)shape('M0 -1.13 C-.4 -.6 -.9 .08 -.7 .52 Q0 1.45 .7 .52 C.9 .08 .4 -.6 0 -1.13Z',col);
    if(i===3)shape('M.3 -1 C-1.34 -1.14 -1.44 .99 0 1 Q.73 .95 1 .28 C.18 .78 -.58 -.55 .3 -1Z',col);
    if(i===4)shape('M-.57 .89 Q-1.39 -.34 .84 -1 Q1.18 .91 -.32 .74 L.42 -.4Z',col);
    end();
  }
  function sector(inner,outer,a) {
    const p=new Path2D();
    p.arc(0,0,outer,-a,a);p.arc(0,0,inner,a,-a,true);p.closePath();
    return p;
  }
  function pane(p,i,color,lit,spark) {
    const {inner,outer,theta,half}=p;
    const toneset=tones[color],m=(inner+outer)*.5;
    const [shade,mid,light,shine]=toneset;
    const span=outer-inner;
    at(0,0,1,theta);
    const ring=sector(inner,outer,half);
    const reflection=grad(inner,-half*outer,outer,half*outer,
      lit?shine:light,lit?light:mid,light,lit?light:mid,shade);
    shape(ring,reflection,'#0e0c29',4.5);
    const c=Studio.c;
    c.save();c.clip(ring);
    const t=outer*sin(half),u=inner*cos(half);
    const v=m+sin(i*2.83)*span*.19,k=t*.21*cos(i*2.3);
    poly([[u,-t],[outer,-t],[v,k]],'#fff9d82b');
    poly([[u,-t],[u,t],[v,k]],'#fff2d427');
    poly([[outer,t],[outer,-t],[v,k]],'#0d06461b');
    poly([[u,t],[v,k],[outer,t]],'#fff48a18');
    if((i%3)===0){
      poly([[u,t*.54],[outer,-t],[outer,-t*.76],[u,t*.71]],'#fff1dc55');
    }
    if(outer>100){
      for(let d of [-1,1]) {
        const yy=d*t*.63;
        gem(m,yy,2.94,4,0,shine+'c6');
        line(m+2,yy,m+8,yy+d*4,shine+'88',1.1);
      }
    }
    c.restore();
    shape(sector(inner+3.6,outer-3.6,half-3.6/max(inner,37)),null,lit?'#fff2bba3':shine+'7c',.98);
    if(spark>0)shape(ring,'#fffad9'+Math.round(spark*125).toString(16).padStart(2,'0'));
    end();
    const px=m*cos(theta),py=m*sin(theta),r=min(8.3,m*half*.43,span*.26);
    if(lit)star(px,py,r*.8,'#fffccea8');else emblem(px,py,r,color,shade+'e3');
  }
  function jewel(x,y,i,r,active,hinted,t){
    const [dark,mid,lit,shine]=tones[i];
    if(hinted)haze(x,y,r*1.83,shine+'ef');
    else if(active)haze(x,y,r*1.43,shine+'62');
    at(x,y,r/26);
    gem(0,5,26.6,8,PI/8,'#0b0924');
    gem(0,0,27,8,PI/8,hinted?'#fff1a7':'#614065',hinted?'#fff9db':'#ca8c4e',1.5);
    gem(0,0,23.65,8,PI/8,grad(-12,-20,14,22,shine,lit,mid,dark));
    for(let j=0;j<8;j++){
      const a=PI/8+j*PI/4,b=a+PI/4;
      const ink=(j===4||j===5?'#fffbea6b':j<3?'#1e093e5c':'#ffedea38');
      poly([[23.65*cos(a),23.65*sin(a)],[23.65*cos(b),23.65*sin(b)],
        [15.5*cos(b),15.5*sin(b)],[15.5*cos(a),15.5*sin(a)]],ink);
    }
    gem(0,0,16.6,8,PI/8,glow(-6,-6,26,lit,mid,dark),shine+'af',1);
    emblem(0,1.5,10.2,i,dark);emblem(0,-.2,10.2,i,'#fff8d4');
    if(hinted)star(17,-17,7+3*sin(t*5),'#fff');
    if(active)gem(0,-30,4.8,4,0,'#ffedaa');
    end();
  }
  function candle(x,y,s,t){
    at(x,y,s);
    box(-7,-32,14,32,2,grad(-7,0,7,0,'#e29953','#ffe691','#b35737'));
    oval(0,-31,7.2,2.3,'#fff0b0');
    line(0,-32,0,-37,'#1d0b29',1.5);
    haze(0,-42,41,'#ff9919ae');
    at(0,-35,1,sin(t*5)*.1);
    shape('M0 2 Q-11 -2 -1 -23 Q10 -5 0 2Z','#ffb12a');
    oval(0,-5,2.8,6,'#fffabf');end();
    box(-11,-2,22,5,1,'#ac6d35');end();
  }
  function draw(g,l,a,ui){
    const {cx,cy,r,core,panes,h}=l,t=a.t;
    for(let j=0;j<44;j++){
      const x=(j*127+8*sin(j*.3+t)+390)%390,y=(103*j+h-8*t%h)%h;
      star(x,y,1.7+1.5*sin(j+t*3),'#fdebb9',j*tau/17);
    }
    for(let d of [-1,1])for(let j=0;j<4;j++){
      candle(cx+d*(104+j*23),h-34-j*7,1+j*.14,t+j);
    }
    at(cx,cy);
    for(let i=1;i<panes.length;i++){
      const gap=a.age-g.arrival[i];
      const lit=g.owned.has(i)&&(!a.motion||gap>=0);
      pane(panes[i],i,lit?g.current:g.colors[i],lit,(lit&&a.motion)?1-clamp(gap/.38):0);
    }
    arc(0,0,r,r,0,tau,'#110c2b',4.4);
    const [shade,mid,light,shine]=tones[g.current];
    const scale=core*(1+(a.motion ? .074*sin(PI*clamp((a.age-g.change)/.28)) : 0));
    oval(0,0,scale+2.7,scale+2.7,'#100b2a');
    oval(0,0,scale,scale,glow(-4,-7,scale,shine,mid,shade));
    arc(0,0,scale-.3,scale-.3,0,tau,'#ffe192',2.4);
    for(let i=0;i<12;i++){
      const theta=i*tau/12+t*.08;
      gem(cos(theta)*scale*.79,sin(theta)*scale*.79,1.9,4,theta,'#fff3b5');
    }
    emblem(0,1.5,scale*.55,g.current,shade);emblem(0,0,scale*.55,g.current,'#fffbe3');
    star(-scale*.62,-scale*.6,3+sin(t*3)*2,'#fffbe1');end();
    if(!ui)return;
    const cue=a.idle>6.2||(g.level===1&&!a.started);
    for(let i=0;i<g.count;i++){
      const p=l.picks[i];
      jewel(p.x,p.y,i,g.count===5?26:28,g.current===i,cue&&g.plan[0]===i,t);
    }
    const hud='Rose '+g.level+'   ·   '+g.left+' '+(g.left===1?'turn':'turns');
    plate(hud,185,86,18,'#160f31f5','#fff2c9','#d6a662','Georgia, serif',5,248);
    const hint=a.clear?'A perfect glow':a.fail?'Out of turns. Tap to retry':
      a.age-g.bad<1.8?'Pick a color touching the center':'Pick a gem to grow the center';
    plate(hint,cx,l.tip,15,'#160f31f5','#fff4db','#eebc7a','system-ui, sans-serif',8,292);
  }
  return {help,make,layout,targets,select,status,back,draw};
})();
Studio.launch(Chapel);
