// Honeytrail. Each new cell must touch the colony. A breadth-first search
// of the connected masks gives a real wax budget for every generated hive.
'use strict';
const Hive = (()=>{
  const {cos,sin,min,max,floor,abs,sqrt,PI,tau,clamp,mix,ease,random,at,end,grad,glow,
    shape,poly,line,arc,oval,box,gem,star,label,plate,haze}=Studio;
  const hex=[];
  for(let r=-2;r<=2;r++)for(let q=max(-2,-2-r);q<=min(2,2-r);q++)hex.push({q,r});
  const near=hex.map(({q,r})=>hex.reduce((m,v,i)=>
    max(abs(q-v.q),abs(r-v.r),abs(q+r-v.q-v.r))===1?m|(1<<i):m,0));
  const bit=i=>1<<i,maskOf=list=>list.reduce((m,i)=>m|bit(i),0);
  const home=9;
  function frontier(owned,walls){
    let neighbors=0;
    for(let left=owned;left;left&=left-1)neighbors|=near[31-Math.clz32(left&-left)];
    return neighbors&~(owned|walls);
  }
  function plan(owned,goals,walls){
    const from=new Map([[owned,0]]),queue=[owned];
    for(const m of queue){
      if((m&goals)===goals) {
        const out=[];
        for(let v=m;v!==owned;v=from.get(v))out.push(31-Math.clz32(v^from.get(v)));
        return out.reverse();
      }
      for(let opts=frontier(m,walls);opts;opts&=opts-1){
        const next=m|(opts&-opts);
        if(!from.has(next)){from.set(next,m);queue.push(next);}
      }
    }
    return null;
  }
  function make(level){
    const rng=random(5213*level+89);
    let walls,goals,path;
    for(let k=0;k<24&&!path;k++){
      if(level===1||k===23){goals=maskOf([0,10,16]);walls=maskOf([3,15,17]);}
      else if(level===2){goals=maskOf([1,7,11,18]);walls=maskOf([5,10,12]);}
      else {
        const pool=[0,1,2,3,6,7,11,12,15,16,17,18];
        goals=0;walls=0;
        for(let j=0;j<min(5,3+floor(level/4)+(level%2));j++){
          goals|=bit(pool.splice(floor(rng()*pool.length),1)[0]);
        }
        const rest=hex.map((_,i)=>i).filter(i=>i!==home&&!(goals&bit(i)));
        for(let j=0;j<3+(level%3);j++)walls|=bit(rest.splice(floor(rng()*rest.length),1)[0]);
      }
      path=plan(bit(home),goals,walls);
    }
    return {level,walls,goals,path,owned:bit(home),stack:[home],wax:path.length+(level<4?1:0),
      arrivals:hex.map(()=>-2),previous:home,landed:-2};
  }
  const help='Tap bright cells to reach every flower.';
  function layout(g,h){
    const r=min(36.9,(h-272)/8),cx=183,cy=h*.463;
    const pts=hex.map(({q,r:y})=>({x:cx+sqrt(3)*r*(q+y*.5),y:cy+r*1.5*y}));
    return {h,r,cx,cy,pts,tip:min(h-129,cy+4*r+max(50,(h-627)*.21+53))};
  }
  function targets(g,l){
    const choices=frontier(g.owned,g.walls);
    const cells=[];
    for(let i=0;i<19;i++)if(choices&bit(i)){
      cells.push({key:i,...l.pts[i],r:l.r*.84,tap:l.r,label:(g.goals&bit(i)?'Flower':'Wax')+' on row '+(hex[i].r+3)+' at cell '+(i+1)});
    }
    if(g.stack.length>1)cells.push({key:g.stack.at(-1),...l.pts[g.stack.at(-1)],r:l.r*.8,tap:l.r,label:'Undo last drop'});
    return cells;
  }
  function select(g,l,a,i){
    g.previous=g.stack.at(-1);g.landed=a.age;
    if(i===g.previous){
      g.owned&=~bit(g.stack.pop());g.wax++;a.sound('down');
    } else {
      g.stack.push(i);g.owned|=bit(i);g.arrivals[i]=a.age;g.wax--;
      const flower=g.goals&bit(i),p=l.pts[i];
      a.burst(p.x,p.y,flower?['#ffc8de','#ff5185','#fff8a1']:['#ffb611','#fff277','#fffce0'],flower?18:7,.66);
      a.sound('pop');
    }
    g.path=plan(g.owned,g.goals,g.walls)||[];
    if((g.owned&g.goals)===g.goals){
      a.finish(true,.32);
      for(let j=0;j<19;j++)if(g.goals&bit(j))a.burst(l.pts[j].x,l.pts[j].y,['#fffdbc','#fff','#ffae22','#ff78af'],18,.92,.32);
    } else if(!g.wax)a.finish(false,.34);
  }
  function status(g){return g.wax+' wax left. '+hex.filter((_,i)=>bit(i)&g.goals&~g.owned).length+' flowers still need honey.';}

  function leaf(x,y,r,angle,lite=false){
    at(x,y,r,angle);
    shape('M0 0 C-.47 -.37 -.35 -.77 .05 -1 C.43 -.67 .32 -.22 0 0Z',lite?'#abe83b':'#5fbd39','#43862d',.03);
    shape('M0 0 Q.17 -.36 .05 -1 Q.65 -.32 0 0Z',lite?'#68ae2f':'#319341');
    shape('M0 0 Q.15 -.34 .05 -.86',null,'#f1ff9577',.047);
    end();
  }
  const petals=[
    ['#ffd9df','#ff4f79','#c32757'],['#fffde8','#ffecb0','#dd9829'],
    ['#ffe7fe','#b074ff','#7a39bc'],['#ffd1e1','#ff6f56','#e34827']
  ];
  function daisy(x,y,r,k=0,angle=0,face=false){
    at(x,y,r/30,angle);
    const p=petals[k%4],n=k%2===1?11:8;
    oval(2,5,28,25,'#80421456');
    const gradPetal=grad(0,-31,1,-5,...p);
    for(let i=0;i<n;i++){
      at(0,0,i%2===0?1:.93,tau*i/n);
      shape('M-2 -3 Q-19 -21 -7 -28 Q-3 -31 0 -28 Q8 -32 10 -22 Q12 -15 3 -3Z',gradPetal,p[2],1.1);
      shape('M-6 -21 Q-10 -25 -4 -26',null,'#ffffef99',1.9);
      line(0,-12,-1,-20,'#fff9dc99',1.25);end();
    }
    oval(0,1.8,13.7,13.5,'#b55d12');
    oval(0,-.5,13.3,12.7,glow(-3,-5,17,'#fff579','#ffc51b','#fa8706'));
    if(face){
      for(const d of [-1,1]) {
        oval(5.5*d,-2,1.5,2.2,'#9f501e');
        oval(8*d,1,2,1.25,'#f07837');
      }
      arc(0,.9,3,3,.1,PI-.1,'#9c4520',1.35);
    }else for(let i=0;i<9;i++)oval(8*cos(i*tau/9),8*sin(i*tau/9)-.4,1.4,1.6,'#ffe05d');
    end();
  }
  function bee(x,y,r,t,flip=1,tilt=0){
    at(x,y,r*flip,tilt,r);
    const flutter=.24*cos(t*39);
    for(const d of [-1,1]) {
      at(-4,-6,1,d*(.65+flutter));
      oval(0,-13,7,13,'#abdbec','#644028',1.55);
      oval(0,-14,6,11,grad(1,-21,1,-4,'#ffffff','#b9f6ff'));
      oval(-1.8,-18,1.6,4,'#ffffff',.2);
      end();
    }
    shape('M-20 -4 L-30 -1 L-20 3Z','#512829');
    for(let d of [-1,1]){
      line(6*d,11,10*d,16,'#4c2324',2.8);oval(11*d,16,3.35,1.75,'#4c2324');
    }
    const body='M-23 0 C-23 -19 12 -24 20 -8 C34 17 -16 26 -23 0Z';
    const bodyPath=shape(body,grad(-5,-16,0,16,'#fff492','#ffca26','#f78607'),'#502024',2.4);
    Studio.c.save();Studio.c.clip(bodyPath);
    for(const sx of [-19,-7]){
      at(sx,0);shape('M0 -21 Q-13 2 2 21 H11 Q-4 -2 8 -21Z','#5b3225');
      shape('M6 -17 Q0 -11 1 -5',null,'#b88143',2.1);end();
    }
    Studio.c.restore();
    for(const i of [5,17]) {
      shape('M'+i+' -12 q-2 -8 3 -10',null,'#4a2523',1.65);
      oval(i+3,-22,2.35,2.16,'#4a2523');
      oval(i,-2,2.15,3.55,'#441f27');oval(i-.5,-3.3,.9,.95,'#fff');
      oval(i-1,2.4,3.15,1.94,'#ff8156');
    }
    arc(11,.9,3,3.3,.1,PI-.12,'#61251f',1.75);
    shape('M-11 -9 Q-8 -12 -2 -13',null,'#fffcbe',2.35);
    end();
  }
  function field(g,l){
    const {h,cy,r}=l,ctx=Studio.c,rnd=random(57336);
    ctx.fillStyle=grad(0,0,0,h,'#38b7df','#a6f2f2','#fff6ad','#bbe755','#4c9b32');ctx.fillRect(0,0,390,h);
    haze(77,102,163,'#fff6a1f6');oval(70,84,41,41,'#fff9be');
    for(let i=0;i<13;i++){
      at(70,84,1,tau*i/13);shape('M-4 51 L-6 144 L9 143 L4 51Z',grad(0,40,0,165,'#ffffea60','#ffffdd00'));end();
    }
    for(let i=0;i<9;i++){
      const x=rnd()*450-22,y=20+rnd()*(cy-81);
      for(const [dx,dy,size] of [[-45,3,27],[30,6,29],[-23,-6,23],[8,-14,31],[0,9,52]]){
        oval(x+dx,y+dy,size,size*.49,'#fafde1b8');
      }
    }
    for (let j=0;j<4;j++) {
      const y=cy+10+j*67;
      shape('M-15 '+y+' q90 -112 210 1 t215 -22 V'+h+' H-15Z',
        ['#b1df69','#91da39','#65c439','#4ea647'][j]);
    }
    for(let i=0;i<330;i++){
      const x=rnd()*390,y=cy+(h-cy)*rnd(),k=(y-cy)/(h-cy);
      line(x,y,x+8*k,y-16*k,'#a9e33d',1+3*k);
      if(i%3===1)oval(x,y-14*k,1+3*k,1+2*k,i%5?'#fff990':'#fff',-.6);
    }
    for(let side=0;side<2;side++){
      const edge=side?390:0;
      for(let i=0;i<49;i++){
        const x=edge+(side?-1:1)*rnd()*(i>30?173:62);
        const y=i>30?h-60*rnd():cy-1.5*r+h*.6*rnd();
        leaf(x,y,rnd()*93+38,(side?-1:1)*(.16+rnd()*1.24),i%3===2);
      }
    }
    for(const [x,y,r,k] of [[6,cy-83,34,1],[389,cy-117,32,0],[17,cy+108,33,3],[364,cy+147,41,2],
      [66,h-50,47,1],[130,h-12,34,2],[1,h-88,38,0],[307,h-46,39,0],[373,h-82,50,1],[228,h+7,34,3]]){
      daisy(x,y,r,k,x);
    }
    // A little wake of bee flight appears above the floating comb.
    at(9,cy-4*r-11);
    ctx.setLineDash([3,6]);shape('M-17 -5 C39 18 100 -6 75 -32 C49 -56 37 -10 124 -9 Q141 -8 158 -23',null,'#5c461d86',1.75);end();
    // Joined bevels and honey drops beneath the bottom row.
    for(const i of [7,12,16,17,18,15,11]){
      const {x,y}=l.pts[i];
      at(x,y,r/36);
      const d=14+(i*17)%21;
      shape('M-16 22 Q-4 29 -6 41 Q-9 '+(46+d)+' 0 '+(45+d)+' Q8 '+(45+d)+' 6 39 Q9 22 21 21Z',
        grad(-6,21,7,42,'#ffd63d','#ff9413','#d65d03'),'#c16515',1.5);
      oval(-2,39+d,2.2,4.7,'#fff487');end();
    }
    for(const p of l.pts)gem(p.x,p.y+8,r*1.116,6,PI/6,'#9e4910','#713511',3);
    for(const p of l.pts)gem(p.x,p.y+3,r*1.104,6,PI/6,'#ee8d1b');
    for(const p of l.pts)gem(p.x,p.y,r*1.059,6,PI/6,'#ffc538');
  }
  function stone(i){
    oval(1,7,19,13,'#4d1c2170');
    leaf(-1,1,24,-.99);leaf(5,-3,20,.6,true);
    at(0,0,.9,i*.8);
    shape('M-20 1 L-14 -13 L-2 -17 L13 -12 L19 4 L7 16 L-12 14Z','#65505b','#86502d',1.6);
    shape('M-20 1 L-14 -13 L-2 -17 L13 -12 L6 4 L-14 8Z','#a9a7a1');
    shape('M-20 1 L-14 -13 L-2 -17 L1 -4 L-14 8Z','#d3c8ad');
    shape('M13 -12 L19 4 L7 16 L3 0Z','#867b79');
    line(-14,-8,-10,-11,'#fff6dc',2.4);end();
  }
  function draw(g,l,a,ui){
    const {h,pts,r,cy,cx}=l,t=a.t;
    for(let i=0;i<21;i++){
      const x=(i*61+t*13)%406-8,y=((i*83)%h)+sin(t*.73+i)*9;
      oval(x,y,1.6,1.5,'#fffab9dc');
    }
    bee((h<680?54:79)+8*cos(t*1.64),cy-4*r-25+6*sin(t*2),.65,t,1,-.1);
    bee(317+15*cos(t*.92),h-105+8*sin(t*1.8),.72,t+2,-1,.18);
    const legal=frontier(g.owned,g.walls),hint=g.path.length<=g.wax?g.path[0]:g.stack.at(-1);
    for(let i=0;i<pts.length;i++){
      const {x,y}=pts[i],filled=g.owned&bit(i),allowed=legal&bit(i),goal=g.goals&bit(i);
      const p=1-clamp((a.age-g.arrivals[i])/.34);
      at(x,y,r/36*(1+(a.motion?sin(p*PI)*.07:0)));
      gem(0,1,34.9,6,PI/6,'#ffdf4b','#ffea89',1.2);
      gem(0,0,33,6,PI/6,filled?'#af4708':'#a75217');
      gem(0,1.1,30.8,6,PI/6,
        filled?grad(-12,-24,11,30,'#fff06b','#ffb212','#fa7903'):
        allowed?grad(0,-23,0,22,'#ffc54a','#ffee8d','#fff3a8'):grad(-6,-23,8,29,'#bd661f','#e29433','#ffbd4e'));
      if(allowed&&!a.done){
        gem(0,0,31.8,6,PI/6,null,'#fffee6',3.3);
        if(!goal&&ui) {
          gem(0,0,8,6,PI/6,'#f4ad30');
          line(-3.5,0,3.5,0,'#fffada',2.15);line(0,-3.5,0,3.5,'#fffada',2.15);
        }
      }
      if(filled){
        shape('M-21 -8 L-21 -12 L-3 -23',null,'#fff9bf',3.6);
        star(12,14,4+2*cos(t*3+i),'#fff');
        oval(-10,9,4,3,'#fff27b8f');
      }
      if(g.walls&bit(i))stone(i);
      if(goal){
        leaf(-3,3,29,-1.8,true);leaf(5,5,25,2.1,true);
        daisy(0,0,filled?26.4:allowed?23.9:21.3,([0,2,1,0][(i+g.level)%4]),.12*sin(t+i),!!filled);
        if(filled)star(-13,-18,5+sin(t+i)*2,'#fff');
      }
      if(ui&&i===hint&&a.idle>6&&!a.done)gem(0,0,34,6,PI/6,null,'#fff',3+1.5*sin(t*5));
      end();
    }
    const start=pts[g.previous],last=g.stack.at(-1),dest=pts[last],f=a.motion?ease((a.age-g.landed)/.3):1;
    const x=mix(start.x,dest.x,f),y=mix(start.y,dest.y,f)-sin(PI*f)*22;
    const face=start.x>dest.x?-1:1;
    oval(x,y+10,22,8,'#9b47184d');
    bee(x,y-3+2.8*sin(3.6*t),1.02,t,face,.05*sin(t*2)-.13*face);
    if(!ui)return;
    const buds=hex.filter((_,i)=>g.goals&bit(i)).length;
    const reached=hex.filter((_,i)=>g.goals&bit(i)&g.owned).length;
    at(190,87);
    box(-107,-16,214,39,17,'#a8581c');
    box(-107,-20,214,39,17,'#fff4cd','#9f4c19',1.65);
    label('Hive '+g.level,-64,.15,17.5,'#753417',72);
    line(-25,-9,-25,9,'#f2c879',1.5);
    at(-6,.4);
    shape('M0 -12 C-1 -9 -9 -1 -8 4 C-7 14 7 14 8 4 Q9 0 0 -12Z',grad(0,-10,0,11,'#ffe346','#ff9103'),'#b9600f',1.5);
    arc(0,3,4,5,2.3,3.7,'#fff8cd',1.85);end();
    label(g.wax+'',16,.15,17,'#703519',22);
    line(34,-9,34,9,'#f2c879',1.5);daisy(54,0,11,0,-.14);
    label(reached+'/'+buds,81,.15,16,'#703519',30);
    end();
    const message=a.clear?'Sweet success!':a.fail?'Out of wax. Tap to retry':
      g.path.length>g.wax?'Short on wax. Tap the bee to undo':
      g.stack.length>1?'Reach every flower  ·  Tap bee to undo':'Tap bright cells to reach every flower';
    plate(message,cx,l.tip,15,'#5b3018f5','#fffddf','#ffcf4a','system-ui, sans-serif',16,298);
  }
  return {make,help,layout,back:field,draw,targets,select,status};
})();
Studio.launch(Hive);
