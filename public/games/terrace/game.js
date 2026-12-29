// Canopy Steps. Each arrangement is a list of pots, smallest branch first.
// The shortest route is known from every legal arrangement, even after a detour.
'use strict';
const Gardens=(()=>{
  const {cos,sin,min,max,floor,abs,sqrt,PI,tau,clamp,mix,ease,random,at,end,grad,glow,
    shape,poly,line,arc,oval,box,gem,star,label,plate,haze}=Studio;
  const help='Move all the branches to the gold pot. Only a smaller branch fits on a larger one.';
  const maps=new Map();
  const id=pos=>pos.join('');
  const names=['Left','Middle','Right'];
  function canMove(pos,u,v) {
    const branch=pos.indexOf(u),other=pos.indexOf(v);
    return u!==v&&branch!==-1&&(other<0||branch<other);
  }
  function routes(n,goal) {
    const key=10*n+goal;
    if(maps.has(key))return maps.get(key);
    const finish=Array(n).fill(goal);
    const table=new Map([[id(finish),{cost:0}]]),layers=[[finish]],queue=[finish];
    for(const pos of queue){
      const cost=table.get(id(pos)).cost+1;
      for(let i=0;i<3;i++)for(let j=0;j<3;j++){
        if(!canMove(pos,i,j))continue;
        const next=pos.slice();next[pos.indexOf(i)]=j;
        if(table.has(id(next)))continue;
        table.set(id(next),{from:j,to:i,cost});(layers[cost]??=[]).push(next);queue.push(next);
      }
    }
    const out={table,layers};maps.set(key,out);return out;
  }
  function make(level) {
    const rnd=random(5847+level*881);
    const n=level===1?2:level<4?3:level<7||level%4===0?4:5;
    const goal=level<3||level===5?2:level%3;
    const {table,layers}=routes(n,goal);
    let pos=Array(n).fill(0);
    if(![1,2,5].includes(level)){
      const d=level===3?5:level<=6?8+floor(5*rnd()):n===4?10+floor(6*rnd()):12+floor(20*rnd());
      const group=layers[d];pos=group[floor(rnd()*group.length)].slice();
    }
    const best=table.get(id(pos));
    return {level,n,goal,pos,table,best,minimum:best.cost,turns:0,pick:-1,take:-1,put:-1,invalid:-2,fly:null};
  }
  function layout(g,h){
    const base=h*.587,dy=min(41,(base-162)/(g.n+.75)),lift=base-(g.n+.44)*dy;
    return {h,base,dy,lift,x:[67,183,299],tip:min(h-125,base+111)};
  }
  function targets(g,l,a){
    if(a.motion&&a.age-g.put<.32)return [];
    const y=(l.lift+l.base)/2+13;
    return l.x.flatMap((x,i)=>{
      const top=g.pos.indexOf(i);
      if(g.pick<0&&top<0)return [];
      return [{key:i,x,y,r:48,hit:(u,v)=>abs(u-x)<57&&v>=l.lift-43&&v<l.base+63,
        label:names[i]+(i===g.goal?' gold':'')+' pot. '+(top<0?'Empty':'Top branch '+(top+1))}];
    });
  }
  function select(g,l,a,i){
    g.invalid=-2;
    if(g.pick<0){
      g.pick=i;g.take=a.age;a.sound('wood');
      return;
    }
    if(i===g.pick){g.pick=-1;a.sound('wood');return;}
    if(!canMove(g.pos,g.pick,i)){
      g.invalid=a.age;a.sound('down');return;
    }
    const rank=g.pos.indexOf(g.pick);g.fly={rank,from:g.pick};
    g.pos[rank]=i;g.pick=-1;g.put=a.age;g.turns++;
    g.best=g.table.get(id(g.pos));
    a.sound('pop');
    const y=l.base-(g.pos.filter(p=>p===i).length-.36)*l.dy;
    a.burst(l.x[i],y,['#ffde77','#f98347','#fff2bc'],8,.47,.25);
    if(g.best.cost===0) {
      a.finish(true,.36);
      a.burst(l.x[i],l.lift+22,['#ffe589','#fff4c6','#fb795d','#e95542'],46,1.16,.34);
    }
  }
  const status=g=>(g.pick>=0?'Branch selected. ':'')+g.turns+' moves. Goal is the '+names[g.goal].toLowerCase()+' pot.';
  function layers(points,fill,stroke,w=1){return poly(points,fill,stroke,w);}
  function cloud(x,y,s,hue){
    at(x,y,s);
    shape('M-104 6 Q-97 0 -72 3 Q-71 -9 -58 -9 Q-48 -17 -35 -9 Q-16 -19 3 0 L55 0 Q92 1 77 3 L20 5 Q48 9 106 9 L-54 10 Q-64 8 -29 5Z',hue);
    line(-105,14,-67,14,hue,2);line(33,14,92,14,hue,1.3);
    end();
  }
  function maple(x,y,r,angle,ink){
    at(x,y,r,angle);
    shape('M0 .34 L-.7 .5 L-.45 .23 L-1 -.22 L-.42 -.16 L-.69 -.75 L-.21 -.48 L0 -1.1 L.22 -.47 L.7 -.78 L.52 -.17 L.97 -.19 L.48 .2 L.69 .44 L.035 .33 L0 .85Z',ink);
    shape('M0 .36 L-.05 -.72 L.014 .1 L.6 -.39Z','#ffdfa048');
    end();
  }
  function tree(x,y,scale,seed) {
    at(x,y,scale);
    const rnd=random(seed);
    shape('M-7 67 Q-22 27 -12 16 Q-6 5 -35 -6 Q-9 0 -6 5 Q-2 -8 -22 -32 Q11 -12 3 11 Q12 -3 39 -6 Q8 4 3 22 Q-7 43 12 64Z','#593d36');
    shape('M-7 61 Q-20 35 -5 17 L0 16 Q-12 39 1 64Z','#94513b');
    for(let k=0;k<27;k++){
      const z=rnd()*tau,b=45*sqrt(rnd()),x=b*cos(z),y=b*sin(z)*.76-19;
      const ink=['#8f372c','#bc4029','#da4f25','#eb6e24','#ff9138','#ffb240'][floor(k/4.6)];
      oval(x,y,21,11,ink);
      for(let i=0;i<8;i++)maple(x+(rnd()-.5)*48,y+(rnd()-.5)*29,5.1+rnd()*5.6,rnd()*tau,ink);
    }
    end();
  }
  function torii(x,y,r){
    at(x,y,r);
    for(const d of [-1,1]){
      at(d*31,0,1,d*.085);
      box(-4,-72,8,78,1,'#9f3728');box(-4,-71,3,70,1,'#db5832');
      box(-5,-11,10,19,1,'#322939');end();
    }
    box(-46,-55,92,6,0,'#af3426');box(-5,-70,10,18,1,'#963729');
    shape('M-58 -79 Q0 -68 58 -79 L49 -69 Q8 -63 -49 -69Z','#b64527');
    shape('M-59 -81 Q0 -72 59 -81 L57 -77 Q10 -68 -57 -77Z','#382939');
    box(-3.5,-69,7,11,0,'#473336','#ffd062',.75);
    end();
  }
  function cliff(x,y,w,rnd){
    at(x,y,w/108);
    shape('M-53 0 L-35 56 L-25 52 L-9 115 L6 105 L28 67 L29 40 L46 31 L55 -1Z',grad(0,0,0,113,'#334145','#49665c','#708574'));
    for(let j=-4;j<=4;j++){
      const u=j*10;
      const d=(1-abs(j)/5)*(84+rnd()*24);
      const ink=['#243d41','#748468','#526658','#2c4b4c','#697858'][floor(rnd()*5)];
      layers([[u-9,-3],[u+6,0],[u*.83+3,d*.74],[u*.73-6,d]],ink);
      line(u-6,9,u*.86-4,d*.72,'#bbc4974e',1.45);
    }
    for(let i=0;i<12;i++){
      const u=rnd()*104-52;
      oval(u,5+rnd()*6,9+rnd()*10,5+rnd()*5,'#36513c');
      oval(u,3,9+rnd()*10,5+rnd()*5,'#7c943b');
    }
    oval(0,0,57,11,'#979932');oval(0,-2,55,10,'#ced151');oval(0,-4,51,9,'#ecdc71');
    for(let i=0;i<10;i++){
      const u=rnd()*87-43,hh=rnd()*30+7;
      shape('M'+u+' 5 q-5 15 3 '+hh,null,'#294529',1.35);
      for(let j=0;j<4;j++)oval(u-1+(j%2)*4,8+j*hh*.24,1.9,3.2,j%2?'#97b637':'#5d892e',j%2 ? .97 : -.78);
    }
    end();
  }
  function back(g,l) {
    const {h,base}=l,c=Studio.c,rnd=random(352+g.level%4);
    c.fillStyle=grad(0,0,0,h,'#f5ac6e','#f8d895','#fff1c3','#ffd5a4','#a4c5aa');c.fillRect(0,0,390,h);
    const sy=base*.578;
    haze(247,sy,133,'#fff9b7ba');
    oval(247,sy,74,74,grad(0,sy-74,0,sy+74,'#da4436','#f9743e','#ffb651'));
    for(let i=0;i<13;i++)line(143,sy+24+i*4,328,sy+24+i*4,'#ffde9966',1.4);
    cloud(274,sy-13,1.12,'#fff6cd87');cloud(44,sy-49,1.38,'#fff5d2ac');
    // A distant snowcap is painted in layers like a landscape woodcut.
    at(124,base+19,1.47,0,(base+10-sy)/110);
    shape('M-156 0 Q-94 -8 -38 -74 L-11 -111 L11 -111 L25 -92 Q84 -13 149 0Z','#8e9281');
    shape('M-124 0 Q-76 -25 -11 -111 L5 -111 L-42 -46 L-23 -50 L-61 -7Z','#6b7773');
    shape('M-63 -47 Q-33 -82 -11 -112 L13 -111 Q25 -91 65 -53 L21 -81 L29 -64 L4 -92 L-2 -77 L-9 -91 L-37 -55 L-24 -81Z','#fff5d5');
    shape('M-63 -48 L-11 -110 L-4 -109 L-29 -81 L-19 -86Z','#eed4aa');
    end();
    for(let j=0;j<6;j++){
      const y0=base-50+(h-base-40)*j*.2;
      const colors=['#9f9872','#7c8969','#667f62','#557669','#315857','#183f43'];
      const p=[[0,h],[0,y0]];
      for(let i=0;i<=31;i++) {
        const x=i*13,y=y0-33*sin(i*.31+j*1.31)-rnd()*17;
        p.push([x,y]);
        if(j>0){
          const size=6+14*rnd();
          layers([[x-5,y+5],[x,y-size],[x+8,y+9]],colors[j]);
        }
      }
      p.push([409,h]);poly(p,colors[j]);
      cloud(rnd()*330,y0+15,rnd()+1,'#fff6d190');
      c.fillStyle=grad(0,y0,0,y0+44,'#fff2cc00','#fff4d7a1');c.fillRect(0,y0,390,76);
    }
    cloud(101,h-136,1.57,'#f9ecc6');cloud(327,h-90,1.48,'#ffefc7');
    at(296,h-64,.89);
    torii(0,0,1);tree(72,-10,.62,16);end();
    tree(36,h-110,1.06,94);
    at(0,h-26);
    shape('M0 -58 Q46 -38 95 -42 Q143 -46 176 9 Q236 -29 266 -47 L398 -49 V48 H0Z','#203f42');
    shape('M0 -57 Q58 -38 111 -45 M257 -46 L390 -50',null,'#789241',7);
    end();
    // A thin flecked grain softens the large sky and mountain shapes.
    for(let i=0;i<4000;i++)oval(rnd()*390,rnd()*h,rnd()*1.37,rnd()*.56,i%2?'#713c2321':'#fffbd72e',-.18);
    for(const x of l.x)cliff(x,base+39,101,rnd);
    at(0,0);
    shape('M-5 3 Q40 13 58 38 Q87 47 144 10 Q95 54 68 49 L102 89 L51 48 L-4 34Z','#503333');
    for(let i=0;i<97;i++){
      const u=rnd()*155-20,v=23+sin(u*.05)*19+(rnd()-.5)*60;
      maple(u,v,6+rnd()*12,rnd()*tau,['#b63626','#df4226','#eb6323','#ff9a24'][floor(rnd()*4)]);
    }
    end();
    at(388,2,-1,0,1);
    shape('M-8 5 Q23 -6 47 25 Q81 54 118 20 Q100 59 47 35 L66 81 L34 42 L-7 37Z','#482930');
    for(let i=0;i<79;i++)maple(rnd()*131,11+rnd()*59,rnd()*12+4,rnd()*tau,i%2?'#af3226':'#f66d23');
    end();
  }
  function pot(x,y,len,gold,t) {
    at(x,y);
    if(gold)haze(0,-len*.4,92,'#fff078b3');
    box(-5,-len,10,len+6,4,grad(-5,0,5,0,'#a96737','#6d3c22','#3b2a21'),'#47221b',1.5);
    for(let i=1;i<len/28;i++) {
      const y=-i*25;
      shape('M-5 '+y+' q5 4 10 0',null,'#cb9958',1.2);
    }
    oval(0,-len,6,3.6,'#f3d078');arc(0,-len,6,3.6,0,tau,'#603514');
    oval(0,34,46,7,'#112a254f');
    box(-30,30,60,7,1,gold?'#ec8d20':'#1b3836','#342820');
    const clay=gold?grad(-42,0,38,6,'#b96515','#fffa8d','#f4bb2c','#bd5c0d'):
      grad(-43,0,34,0,'#18262a','#374a49','#2f3938','#182526');
    shape('M-48 1 Q-44 16 -31 32 L31 32 Q45 16 48 1Z',clay,'#47321c',2);
    oval(0,2,48,6,gold?'#ffe779':'#718469');
    box(-48,2,96,7,2,gold?'#ffcb33':'#495945','#453524',1.7);
    line(-43,3,43,3,gold?'#fff9a2':'#739777',1.8);
    line(-33,27,33,27,gold?'#a95d15':'#607260',1.3);
    if(gold){
      gem(0,18,10,4,0,'#a95413');
      gem(0,18,6,4,0,'#fff39a');star(-26,13,6+sin(3*t),'#fff');
      star(26,9,5+cos(3*t),'#fffab8');
    }else for(let i=-1;i<2;i++)gem(12*i,18,5,4,0,'#748267');
    end();
  }
  const shades=[
    ['#862733','#bd253a','#ea4143','#ff7661','#ffb67b'],
    ['#406126','#67912c','#95bf29','#c8df37','#eff670'],
    ['#114644','#0c7157','#19956b','#56bd65','#9ed261'],
    ['#9b5916','#dc8013','#f7a914','#ffd22a','#fff38b'],
    ['#5e2445','#8f3064','#c65281','#ee7f94','#ffb9ae']
  ];
  function canopy(x,y,d,rank,n,angle){
    const color=shades[rank];
    const width=57+rank*49/(n-1),rnd=random(1327*rank+763);
    at(x,y,1,angle);
    oval(0,d*.31,width*.46,d*.17,'#27140d68');
    box(-width*.5,d*.078,width,d*.29,5,grad(0,1,0,d*.38,'#a46936','#6a3d1a','#3b271f'),'#41251c',1.3);
    line(-width*.47,d*.21,width*.47,d*.21,'#e2a14d',1.65);
    for(let j=0;j<=rank;j++)gem((j-rank/2)*6,d*.235,2.36,4,0,'#ffe487');
    const ctx=Studio.c;
    at(0,1,width*.01,0,d/37);
    shape('M-49 0 Q-47 -13 -29 -13 Q-24 -23 -11 -17 Q0 -25 12 -20 Q27 -22 30 -13 Q51 -14 50 0 Q45 7 31 6 H-37 Q-49 7 -49 0Z',
      grad(0,-21,0,6,color[3],color[1],color[0]),color[0],1.6);
    for(let j=0;j<35;j++){
      const u=rnd()*85-42,v=-6-7*(1-abs(u)/42)+rnd()*8;
      oval(u,v,4+rnd()*6,3+rnd()*3,color[1+floor(rnd()*3)],u*.008);
      if(j%3===0)maple(u,v-1,4.6,rnd()*4,color[4]);
    }
    for(let j=0;j<32;j++) {
      const u=rnd()*90-45,v=-5-rnd()*11*(1-abs(u)/57);
      oval(u,v,1+rnd()*2.2,1.21,color[j%2?3:4],rnd()*tau);
    }
    shape('M-40 -11 Q-29 -17 -19 -12 M-17 -17 Q-10 -21 -2 -18',null,color[4],2);
    if(rank===0){
      for(let i=0;i<4;i++){
        const u=(i%2?-1:1)*rnd()*29;
        at(u,-9-rnd()*9,1);
        for(let j=0;j<5;j++){ctx.rotate(tau/5);oval(0,-2.7,2,3,'#ffdfc1');}
        oval(0,0,1.35,1.41,'#ffd53b');end();
      }
    }
    end();end();
  }
  function down(x,y,col){
    at(x,y);
    shape('M-13 -6 L0 3 L13 -6',null,'#6d391e',7.2);
    shape('M-13 -7 L0 2 L13 -7',null,col,4.5);
    end();
  }
  function draw(g,l,a,ui){
    const {h,base,dy,lift,x}=l,t=a.t;
    for(let j=0;j<5;j++){
      const p=(t*8+103+j*18)%515-42,y=base*.42-28*cos(j);
      at(p,y,1,.05*sin(t+j));const f=2.5+2.4*sin(3*t+j);
      shape('M-9 0 q5 -'+f+' 9 .2 q3 -'+f+' 9 .5',null,'#7f4633',1.35);end();
    }
    for(let j=0;j<24;j++) {
      const y=(j*87+t*(12+j%4*4))%(h+16)-8;
      const u=((j*167+y*.23)%429)-15+sin(t+j)*18;
      maple(u,y,3+j%4,t*.67+j,j%2?'#c33524b8':'#f3831dd4');
    }
    for(let i=0;i<3;i++)pot(x[i],base,dy*(g.n+.13),i===g.goal,t);
    const theFly=g.fly&&a.motion&&a.age-g.put<.32;
    const picked=g.pos.indexOf(g.pick);
    for(let i=0;i<3;i++){
      let height=0;
      for(let r=g.n-1;r>=0;r--){
        if(g.pos[r]!==i)continue;
        const y=base-(.55+height)*dy;
        height++;
        if(theFly&&r===g.fly.rank)continue;
        if(r===picked){
          const q=a.motion?ease((a.age-g.take)/.22):1;
          const shake=a.age-g.invalid<.38&&a.motion?sin(57*(a.age-g.invalid))*3.8:0;
          const ypos=mix(y,lift,q)+2*sin(4*t);
          haze(x[i],ypos,60,'#fff578e8');
          canopy(x[i]+shake,ypos,dy,r,g.n,.034*sin(t*3));continue;
        }
        canopy(x[i],y,dy,r,g.n,0);
      }
    }
    if(theFly){
      const e=clamp((a.age-g.put)/.32),rank=g.fly.rank,j=g.pos[rank];
      const finalY=base-(g.pos.filter(p=>p===j).length-.45)*dy;
      const y=mix(lift,finalY,e**2.3)-sin(e*PI)*31;
      canopy(mix(x[g.fly.from],x[j],ease(e)),y,dy,rank,g.n,.16*sin(e*PI));
    }
    if(!ui)return;
    const idle=a.idle>6;
    if(!a.done) {
      for(let j=0;j<3;j++) {
        const showSource=idle||!g.turns;
        const okay=g.pick<0?j===(showSource?g.best.from:g.goal):canMove(g.pos,g.pick,j);
        if(okay){
          const bright=j===g.best.to&&g.pick===g.best.from;
          down(x[j],lift-29+3*sin(4*t+j*.1),bright&&idle?'#ff8d36':'#fff098');
        }
      }
    }
    at(190,87);
    box(-101,-17,202,37,4,'#6a2b23');
    box(-101,-20,202,36,4,'#fff2cb','#923d2a',1.5);
    for(const d of [-1,1])maple(d*88,-1,7,d*.4,'#c23622');
    label('Grove '+g.level+'   ·   '+g.turns+' '+(g.turns===1?'move':'moves'),0,-1,18,'#712f26',156,'Georgia, serif');
    end();
    const hint=a.clear?(g.turns===g.minimum?'Perfect balance':'In full bloom'):
      a.age-g.invalid<1.35?'Smaller branches go on top':
      g.pick>=0?'Tap a pot to set the branch down':'Move the tree to the gold pot';
    plate(hint,184,l.tip,15,'#482722f5','#ffefc0','#edb255','system-ui, sans-serif',5,293);
  }
  return {make,layout,targets,help,select,status,draw,back};
})();
Studio.launch(Gardens);
