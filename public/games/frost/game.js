// Fish Slide. Pip slides to the next ridge and catches fish along the way.
// The search includes both stopping positions and which fish still remain.
'use strict';
const Floes=(()=>{
  const {cos,sin,min,max,floor,abs,sqrt,PI,tau,clamp,mix,ease,random,at,end,grad,glow,
    shape,poly,line,arc,oval,box,gem,star,label,plate,haze}=Studio;
  const help='Tap an arrow to slide to the next ridge and catch fish. Tap Pip to undo.';
  const dirs=[[1,0],[0,-1],[-1,0],[0,1]],names=['Right','Up','Left','Down'];
  function glide(g,pos,d,left){
    const [dx,dy]=dirs[d];
    let p=pos,x=pos%g.n,y=floor(pos/g.n),dist=0;
    while(true){
      x+=dx;y+=dy;
      const next=x+g.n*y;
      if(x<0||x>=g.n||y<0||y>=g.n||g.ice.has(next))break;
      p=next;dist++;
      const idx=g.fish.indexOf(p);
      if(idx>=0)left&=~(1<<idx);
    }
    return {p,left,dist};
  }
  function solve(g){
    const seen=new Set(),q=[{p:g.pos,left:g.left,path:[]}];
    for(const {p,left,path} of q){
      if(!left)return path;
      const id=left*64+p;
      if(seen.has(id))continue;seen.add(id);
      for(let d=0;d<4;d++){
        const res=glide(g,p,d,left);
        if(res.dist&&!seen.has(res.p+res.left*64))q.push({...res,path:[...path,d]});
      }
    }
    return null;
  }
  function make(level){
    const rnd=random(8922+level*431);
    for(let tries=0;tries<=105;tries++){
      let n=level>6&&level%4!==0?6:5,ice,fish,pos;
      if(level===1||tries===105) {
        n=5;ice=new Set([0,6,9,12,19,22]);fish=[18,3,1];pos=16;
      }else{
        const pool=Array.from({length:n*n},(_,i)=>i);
        const take=()=>pool.splice(floor(rnd()*pool.length),1)[0];
        pos=take();
        ice=new Set(Array.from({length:n+(level%4)},take));
        fish=Array.from({length:level<4?2:level<10?3:4},take);
      }
      const g={level,n,pos,ice,fish,left:(1<<fish.length)-1,history:[],start:-2,duration:0,from:pos,dir:0,trail:[]};
      g.path=solve(g);
      if(g.path&&(level===1||tries>75||g.path.length>=min(8,floor(level/2)+3)))return g;
    }
  }
  function layout(g,h){
    const span=min(314,h-273),w=span/g.n,bh=w*.91;
    const cx=184,cy=h*.459;
    const pts=Array.from({length:g.n*g.n},(_,i)=>({x:cx+(i%g.n-(g.n-1)/2)*w,y:cy+(floor(i/g.n)-(g.n-1)/2)*bh}));
    return {h,w,bh,cx,cy,span,pts,top:cy-.455*span,bottom:cy+.455*span,tip:min(h-127,cy+span*.455+68+(h-610)*.097)};
  }
  function targets(g,l,a) {
    if(a.motion && a.age-g.start<g.duration)return [];
    const {x,y}=l.pts[g.pos],out=[];
    for(let d=0;d<4;d++){
      const {dist}=glide(g,g.pos,d,g.left);if(!dist)continue;
      const [dx,dy]=dirs[d];
      const hit=(X,Y)=>{
        const u=(X-x)/l.w,v=(Y-y)/l.bh;
        return u*dx+v*dy>.42&&u*dx+v*dy<dist+.51&&abs(u*dy-v*dx)<.55;
      };
      out.push({key:d,x:x+dx*l.w*.78,y:y+dy*l.bh*.78,r:l.w*.31,hit,label:names[d]+', '+dist+' squares'});
    }
    if(g.history.length)out.push({key:4,x,y,r:l.w*.43,tap:l.w*.45,label:'Undo last slide'});
    return out;
  }
  function select(g,l,a,key) {
    g.from=g.pos;g.start=a.age;g.trail=[];
    if(key===4){
      const b=g.history.pop();
      g.dir=(b.dir+2)%4;g.pos=b.pos;g.left=b.left;g.duration=.21;
      a.sound('down');
    }else {
      const step=glide(g,g.pos,key,g.left);
      g.history.push({pos:g.pos,left:g.left,dir:key});g.dir=key;
      g.duration=a.motion ? .15+step.dist*.061 : 0;
      const [dx,dy]=dirs[key];
      for(let i=1;i<=step.dist;i++){
        const j=g.pos+i*(dx+g.n*dy),idx=g.fish.indexOf(j);
        if(idx>=0 && g.left&(1<<idx)){
          const atTime=g.duration*(1-(1-i/step.dist)**(1/3));
          g.trail.push({idx,end:a.age+atTime});
          a.burst(l.pts[j].x,l.pts[j].y,['#ffe787','#ff784b','#fffce6','#e2faff'],19,.74,atTime);
        }
      }
      g.left=step.left;g.pos=step.p;a.sound(g.trail.length?'pop':'ice');
      if(!g.left)a.finish(true,g.duration+.15);
    }
    g.path=solve(g);
  }
  const count=g=>g.fish.reduce((n,_,i)=>n+1-((g.left>>i)&1),0);
  const status=g=>count(g)+' of '+g.fish.length+' fish caught. '+(g.path?'':'Tap Pip to undo.');
  function mountain(x,y,size,deep){
    at(x,y,size);
    const shadow=deep?'#3858aa':'#6096d9',light=deep?'#729be3':'#a7c8e6';
    shape('M-123 0 L-36 -69 L-21 -66 L-10 -86 L4 -110 L29 -79 L36 -79 L104 0Z',shadow);
    shape('M-122 0 L-34 -72 L-21 -66 L4 -110 L-17 -35 L-28 -22 L-35 -13 L-39 0Z',light);
    shape('M-77 -35 L-34 -74 L-21 -67 L4 -111 L31 -80 L38 -79 L72 -35 L40 -58 L43 -48 L23 -67 L19 -53 L5 -81 L-1 -73 L-6 -47 L-13 -58 L-49 -35 L-29 -59Z',
      deep?'#d1f7ff':'#fff4fe');
    shape('M5 -109 L28 -71 L19 -78 L19 -62 L7 -83 L4 -71Z','#88baef');
    shape('M-87 -18 L-50 -47 L-69 -25 L-70 -20 L-32 -44 L-55 -3 L-102 -4Z','#a7dbfd68');
    end();
  }
  function seal(x,y,size,t){
    at(x,y,size,.08*sin(t));
    oval(3,12,39,14,'#277bcc4f');
    shape('M15 12 Q38 16 44 -10 Q54 -15 51 0 Q65 0 55 6 Q47 10 40 15 Q25 23 15 12Z','#badbef');
    oval(0,1,37,20,grad(0,-20,0,16,'#fffaff','#cbecff','#80a8da'));
    oval(9,15,14,5,'#e2fcff',.53);
    at(-22,-11+sin(t*1.4)*2);
    oval(0,0,23,21,grad(0,-21,0,22,'#fdfdff','#d0efff','#a3c7f7'));
    for(const d of [-1,1]){
      oval(10*d,-2,2.6,3.9,'#222342');
      oval(10*d+1,-3,1,1.3,'#fff');
      oval(14*d,5,4,2.3,'#ffb5bc');
      oval(d*3.7,4,5.8,4.8,'#fffefa');
      for(let k=-1;k<2;k++)line(6*d,4+1.85*k,24*d,3+k*5,'#55467b',.64);
    }
    oval(0,1,3.1,2.3,'#33243d');
    end();end();
  }
  function back(g,l){
    const {h,top,bottom,span,cx}=l,c=Studio.c,rnd=random(4147+g.level%3);
    const horizon=top+46;
    c.fillStyle=grad(0,0,0,horizon,'#20205d','#576dea','#8bb8fc','#ffb1be','#ffe4a6');c.fillRect(0,0,390,horizon);
    for(let j=0;j<39;j++){
      const k=j/39;
      shape('M-7 '+(40+k*73)+' Q90 '+(97+k*46)+' 214 '+(13+k*43)+' T425 '+(21+k*58),null,
        j%4?'#74ffc825':'#89ffdf39',2.6);
    }
    for(let i=0;i<70;i++)star(rnd()*390,rnd()*horizon,rnd()*2.2,'#fff8f4');
    haze(288,top*.62,74,'#fdd8d4d6');oval(288,top*.62,31,31,'#fff5db');
    for(let i=0;i<4;i++)mountain(40+i*118,horizon,1+rnd()*.44,false);
    for(let i=0;i<6;i++)mountain(-50+i*93,horizon,.6+rnd()*.52,true);
    c.fillStyle=grad(0,horizon,0,h,'#4ac6f9','#3680ee','#204294','#14356d','#0c2150');
    c.fillRect(0,horizon,390,h-horizon);
    for(let j=0;j<360;j++){
      const x=rnd()*390,y=horizon+(h-horizon)*rnd();
      oval(x,y,rnd()*27+1,.41+rnd()*1.6,j%3?'#aff2ff41':'#033c913e');
    }
    for(let i=0;i<53;i++){
      const x=rnd()*390,y=horizon+rnd()*(h-horizon),s=3+rnd()**3*28;
      gem(x,y+3,s,5,.12*i,'#2f79c6');
      at(x,y,1,0,.51);gem(0,0,s,5,.12*i,'#d9f6ff');end();
    }
    const baseY=h-46;
    oval(90,baseY,98,28,'#2373ce');oval(88,baseY-9,98,25,'#d2eeff');
    oval(88,baseY-12,86,22,'#f9faff');
    oval(310,h-25,103,22,'#84d6eb');oval(307,h-32,98,25,'#e3fbff');
    // Faceted floating shelf with submerged blue strata and ice teeth.
    const x=cx-span/2,y=top,w=span,b=bottom-top;
    box(x-9,y+18,w+18,b+16,22,'#0a3574a5');
    for(let i=0;i<12;i++){
      const u=x-5+w*i/12;
      const k=rnd()*25+29;
      poly([[u,bottom+5],[u+w/12+8,bottom+2],[u+8,bottom+k]],i%2?'#3e99eb':'#66c7ef');
      poly([[u,bottom+5],[u+12,bottom+9],[u+8,bottom+k]],'#baeafc');
    }
    box(x-11,y-1,w+22,b+24,19,'#2171cd','#143985',2.4);
    box(x-11,y-5,w+22,b+22,18,grad(x,y,x+w,bottom,'#e1ffff','#50a9f6','#51d6ff'),'#d1f9fd',1.6);
    box(x-13,y-12,w+26,b+24,18,'#fcffff','#b6e6ff',2);
    box(x-4,y-4,w+8,b+8,9,'#5fabec');
    const k=l.w,m=l.bh;
    for(let i=0;i<l.pts.length;i++) {
      const p=l.pts[i];at(p.x,p.y,k/64,0,m/64);
      const color=(floor(i/g.n)+i%g.n)%2;
      box(-31.65,-31.5,63.3,63,5,grad(-18,-31,4,34,color?'#c9f7ff':'#e0ffff',color?'#8bdeff':'#aff0fd',color?'#79bff3':'#83cffd'));
      shape('M-31 10 L10 -31 L18 -31 L-31 18Z M-31 23 L22 -31 L31 -31 L-28 31 L-31 31Z','#fcffff38');
      shape('M-29 23 V-24 Q-29 -30 -24 -30 H21',null,'#ffffffaf',2);
      if(i%4===0)shape('M-19 30 L-20 21 L-13 15 L-14 10 M-20 21 L-24 17',null,'#54b2e665',1.2);
      for(let j=0;j<8;j++)oval(rnd()*52-27,rnd()*50-26,1.1,.83,'#ffffffad');
      end();
    }
    for(const i of g.ice) {
      const p=l.pts[i];at(p.x,p.y,k/64,0,m/64);
      oval(2,15,30,13,'#2379ba70');
      const deep=grad(0,-29,7,21,'#8afffe','#228cde','#233ea2');
      shape('M-26 5 L-21 -22 L-10 -24 L3 -33 L19 -21 L27 6 L19 21 L-9 24 L-26 15Z',deep,'#236db7',1.8);
      shape('M-21 -22 L-7 -9 L-13 14 L-9 24 L-26 15Z','#69c1fd');
      shape('M11 -12 L20 -23 L26 4 L19 19 L17 10Z','#2455b4');
      shape('M-6 -8 L3 -30 L10 -12 L4 -4 L1 19 L-5 14Z','#56d6f4');
      shape('M-22 -24 L-9 -28 L2 -35 L21 -24 L23 -12 Q17 -6 11 -12 Q3 -5 -3 -9 Q-10 -2 -13 -12 Q-26 -11 -22 -24Z','#f9ffff','#98cafa',1.2);
      shape('M-18 -16 Q-4 -13 -2 -22 Q10 -18 14 -24 Q12 -12 -2 -12 Q-9 -7 -18 -16Z','#d1eeff');
      line(-20,-6,-22,8,'#f6ffff',2.4);line(4,-4,2,6,'#cfffff',1.3);
      star(13,-24,4.8,'#fff');end();
    }
  }
  function salmon(x,y,r,t,d=1){
    at(x,y,r*d,.06*cos(t*3.2),r);
    oval(0,7,18,7,'#3454a347');
    shape('M-8 -5 Q-7 -18 5 -15 L9 -6Z','#ef4d4b','#a4395a',1.7);
    at(-12,-1,1,sin(t*5)*.18);
    shape('M0 0 Q-3 -12 -13 -12 Q-7 -1 -13 10 Q-1 10 0 0Z','#ff8861','#b53a49',2);
    end();
    shape('M-15 -1 Q-7 -14 7 -12 Q18 -11 22 -1 Q17 9 7 10 Q-6 12 -15 -1Z',grad(0,-13,0,12,'#ffb54c','#ff6b43','#f85654'),'#b6314d',2);
    shape('M-9 3 Q1 8 19 0 Q8 16 -9 3Z','#fffabe');
    for(const i of [-6,0,5])line(i,-7,i-2,-3,'#cc3c43',1.75);
    oval(12,-3,3.8,4,'#fff9e4');oval(13,-3,2,2.4,'#2b2146');
    line(-5,-7,1,-9,'#fff8b8',1.65);end();
  }
  function pip(x,y,r,t,dir,bounce,moving) {
    at(x,y,r,.07*sin(t*3.25)+moving*.21*(dir===2?-1:1),r*(1+bounce*.08));
    oval(0,18,24,8,'#3150a95c');
    for(const d of [-1,1]){
      oval(10*d,18,10,4.75,'#eb7024',d*.2);
      oval(10*d,16.4,9,4.2,'#ffb823',d*.2);
      oval(19*d,3,6,12,'#1a285a',d*(.44+.4*moving));
    }
    shape('M-20 0 Q-23 -25 0 -26 Q23 -26 21 1 Q20 20 1 20 Q-18 19 -20 0Z',
      grad(-10,-23,9,18,'#53658c','#212a5b','#101c4d'),'#142052',2.1);
    oval(0,5.3,15.9,13.8,'#d4eaff');
    oval(-1,6,14.2,10.6,'#fffcf8');
    shape('M-17 -7 Q-9 -22 0 -14 Q12 -22 17 -5 C17 8 -16 9 -17 -7Z','#fffef4');
    for(const d of [-1,1]){
      const blink=t%4.1>4.01;
      oval(d*8.4,-7,2.6,blink ? .64 : 3.55,'#172049');
      if(!blink)oval(d*8.4+.8,-8.2,.94,1.21,'#fff');
      oval(d*12,-2.7,3.55,1.94,'#ffadb0');
    }
    shape('M-4.5 -3 Q0 -7 4.7 -3 L1 .6 Q0 1.4 -4.5 -3Z','#ffb02a','#d76416',1);
    // A knitted striped scarf streams behind on each glide.
    at(-12,5,1,.08*sin(t*4)+moving*.53);
    shape('M1 -1 Q-4 4 -15 9 L-7 16 Q-2 13 6 3Z','#dd2850','#a02245',1.36);
    line(-8,8,-4,12,'#ffd98f',2.45);end();
    shape('M-17 0 Q-1 6 18 0 L17 5 Q0 12 -17 5Z','#ff3d54','#ae2842',1.44);
    line(8,3.6,7,6.6,'#ffd799',2);line(10.8,3,10,6,'#ffd799',1.4);
    shape('M-5 -21 Q-10 -29 -4 -31 L0 -26 L4 -32 Q8 -27 5 -22Z','#263261');
    end();
  }
  function draw(g,l,a,ui) {
    const {h,pts,w,bh}=l,t=a.t;
    seal(93,h-75,.99,t);
    seal(325,h-52,.71,t+3);
    const e=a.motion&&g.duration?clamp((a.age-g.start)/g.duration):1,k=ease(e);
    for(let j=0;j<g.fish.length;j++){
      if(!(g.left&(1<<j))&&!g.trail.some(p=>p.idx===j&&p.end>a.age))continue;
      const p=pts[g.fish[j]];
      haze(p.x,p.y,w*.38,'#fff8a7ba');
      salmon(p.x,p.y+2.25*sin(t*3+j),w*.0158,t+j,j%2?1:-1);
      star(p.x+14,p.y-14,4.1+2*sin(t*4+j),'#fffdcc');
    }
    const from=pts[g.from],to=pts[g.pos],x=mix(from.x,to.x,k),y=mix(from.y,to.y,k);
    if(e<1){
      for(let i=0;i<9;i++){
        const u=max(0,k-(1-e)*(i+1)*.096);
        oval(mix(from.x,to.x,u)+sin(i*2)*6,mix(from.y,to.y,u)+cos(i)*6,(9-i)*1.13,(9-i)*.84,'#f8ffffb5');
      }
    } else if(!a.done&&ui){
      for(const opt of targets(g,l,a)){
        const d=opt.key;if(d===4)continue;
        const best=(g.level===1&&!a.started||a.idle>5.5)&&g.path?.[0]===d;
        const [dx,dy]=dirs[d],walk=glide(g,g.pos,d,g.left);
        const adjacentIndex=g.fish.indexOf(g.pos+dx+dy*g.n);
        if(adjacentIndex>=0&&(g.left&(1<<adjacentIndex))) {
          const x0=x+w*dx,y0=y+bh*dy;
          arc(x0,y0,w*.43,bh*.43,0,tau,best?'#ffad23':'#1879cf',2.4);
          at(x0+dx*w*.39,y0+dy*bh*.39,w/63,-d*PI/2);
          oval(0,0,8.3,8.3,best?'#ff9423':'#1879cf');
          shape('M-2 -4 L2 0 L-2 4',null,'#fff',2.3);end();
          continue;
        }
        for(let j=1.42;j<=walk.dist;j+=.37) {
          const u=x+dx*w*j,v=y+dy*bh*j;
          if(g.fish.some((f,n)=>((g.left>>n)&1)&&Math.hypot(pts[f].x-u,pts[f].y-v)<24))continue;
          oval(u,v,3.2,3.2,best?'#fff494':'#218cdcc2');
        }
        const shift=2.25*sin(t*4.65);
        at(opt.x+dx*shift,opt.y+dy*shift,w/62,-d*PI/2);
        oval(0,0,15.6,15.6,best?'#fb9b17':'#2678d5e0');
        arc(0,0,14.7,14.7,0,tau,best?'#fff5a8':'#edffff',2.15);
        shape('M-3 -7 L4 0 L-3 7',null,'#fff',4.3);end();
      }
    }
    pip(x,y,w/59,t,g.dir,sin(e*PI),sin(e*PI));
    if(!g.path&&!a.done)arc(x,y,w*.43,w*.43,-.4,5.3,'#ff9463',3);
    for(let i=0;i<64;i++){
      const u=(i*117+sin(i+t*.5)*13)%400,v=(i*77+t*(7+i%13))%h;
      oval(u,v,.66+i%4*.46,.76+i%3*.56,'#fbffffb8');
    }
    if(!ui)return;
    at(190,88);
    box(-88,-17,176,38,12,'#193376');
    box(-88,-20,176,37,12,'#f4ffff','#6dcfff',2);
    label('Floe '+g.level,-45,-1,17,'#243567',70);
    line(-4,-10,-4,8,'#abdeff',2.25);salmon(19,-1,.62,0);
    label(count(g)+' / '+g.fish.length,56,-1,17,'#243567',48);
    end();
    const hint=a.clear?'Every fish caught!':!g.path?'No route. Tap Pip to undo':
      g.history.length?'Catch every fish  ·  Tap Pip to undo':'Tap an arrow to slide for fish';
    plate(hint,183,l.tip,15.4,'#142964f5','#e8fbff','#78e7ff','system-ui, sans-serif',10,294);
  }
  return {help,make,targets,layout,select,status,back,draw};
})();
Studio.launch(Floes);
