// Original Canvas artwork. The scenery is cached on two planes so fish can
// glide under the lilies while water, light and flower petals keep moving.
const PondArt = (() => {
  const {random} = PondPuzzle;
  const PI = Math.PI, TAU = 2 * PI;
  const {cos, sin, min, max, floor, abs} = Math;
  const clamp = n => min(1,max(0,n));
  const ease = n => 1 - (1-clamp(n)) ** 3;
  const mix = (a,b,f) => a+(b-a)*f;
  let c;
  const path = d => typeof d === 'string' ? new Path2D(d) : d;
  function shape(d,fill,stroke,width=1) {
    const p = path(d);
    if (fill) { c.fillStyle=fill; c.fill(p); }
    if (stroke) { c.strokeStyle=stroke; c.lineWidth=width; c.stroke(p); }
    return p;
  }
  function ellipse(x,y,rx,ry,color,a=0) {
    c.beginPath();
    c.ellipse(x,y,max(.0001,rx),max(.0001,ry),a,0,TAU);
    c.fillStyle=color; c.fill();
  }
  function line(x,y,X,Y,color,width=1) {
    c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);
    c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  function rect(x,y,w,h,r,color) {
    c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();
  }
  function arc(x,y,rx,ry,from,to,color,w=1,a=0) {
    c.beginPath();c.ellipse(x,y,rx,ry,a,from,to);
    c.strokeStyle=color;c.lineWidth=w;c.stroke();
  }
  function ramp(g,colors) {
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g;
  }
  function grad(x,y,X,Y,...colors) { return ramp(c.createLinearGradient(x,y,X,Y),colors); }
  function radial(x,y,r,...colors) { return ramp(c.createRadialGradient(x,y,0,x,y,r),colors); }
  function pos(x=0,y=0,size=1,rot=0,sy=size) { c.save(); c.translate(x,y);c.rotate(rot);c.scale(size,sy); }
  function pop(){c.restore();}
  function star(x,y,size,ink,rot=0) {
    pos(x,y,size,rot);
    shape('M0 -1 Q.07 -.11 .78 0 Q.08 .11 0 1 Q-.07 .09 -.78 0 Q-.08 -.11 0 -1',ink);
    pop();
  }
  function surface(w,h,dpr,paint) {
    const old = c;
    const canv = document.createElement('canvas');
    canv.width = Math.ceil(w*dpr);canv.height = Math.ceil(h*dpr);
    c=canv.getContext('2d');c.scale(canv.width/w,canv.height/h);
    c.lineCap=c.lineJoin='round';
    paint();c=old;
    return canv;
  }
  function leaf(x,y,size,angle,light,shade) {
    pos(x,y,size,angle);
    shape('M0 0 Q-.03 -.44 .88 -.4 Q.83 -.05 0 0Z',light);
    shape('M0 0 Q.46 -.27 .88 -.4 Q.66 .18 0 0Z',shade);
    pop();
  }
  function tuft(x,y,size,rng,shade=0) {
    pos(x,y,size);
    const p=shade ? ['#186742','#0b523e','#318645','#82b840','#a9d442'] : ['#4a9a33','#62ad31','#97d33a','#ccf04c','#e9ff89'];
    for (let j=0;j<6;j++) {
      pos((rng()-.5)*.5,0,.5+rng()*.65,(rng()-.5)*1.8);
      shape('M-.025 .03 Q-.35 -.38 -.22 -1 Q-.03 -.71 .14 -.12 Z',p[floor(rng()*2.9)+floor(.4*j)]);
      pop();
    }
    pop();
  }
  function rock(x,y,r,squash,rng) {
    pos(x,y,r,0,r*squash);
    ellipse(.09,.19,1.1,.93,'#032e3f65');
    shape('M-.99 .19 L-.68 -.67 L-.24 -.91 L.51 -.75 L.94 -.22 L.91 .43 L.48 .75 L-.12 .82 L-.84 .53Z','#184749');
    shape('M-.99 .17 L-.67 -.62 L-.24 -.92 L.5 -.78 L.94 -.22 L.45 .15 L-.3 .35 L-.81 .24 Z','#658781');
    shape('M-.99 .17 L-.68 -.67 L-.2 -.92 L-.36 -.28 L-.7 .24 Z','#b2be99');
    shape('M-.35 -.23 L-.18 -.92 L.5 -.78 L.53 -.21 L.02 -.02Z','#90a690');
    shape('M.52 -.76 L.94 -.22 L.91 .43 L.56 .42 L.34 -.13 Z','#456861');
    shape('M.91 .43 L.48 .75 L-.12 .82 L-.84 .53 L-.09 .6 L.27 .33Z','#0f3a40');
    for(let k=0;k<12;k++) {
      const a=rng()*TAU,rr=rng()*.52;
      ellipse(-.2+cos(a)*rr,-.49+sin(a)*rr*.6,.1+rng()*.21,.06+rng()*.12,k<6?'#497a35':'#82a942');
    }
    arc(0,.09,1.14,.93,.28,1.45,'#a2efa490',.035);
    pop();
  }
  function blossom(x,y,s,a,deep=false) {
    pos(x,y,s,a);
    for (let j=0;j<5;j++) {
      c.rotate(TAU/5);
      shape('M0 .06 C-.27 -.05 -.78 -.76 -.25 -.92 L0 -.79 L.14 -.99 C.62 -.9 .49 -.3 0 .06Z',
        deep?(j%2?'#e97993':'#f99ea9'):(j%2?'#fff3dd':'#ffc7cc'));
      ellipse(0,-.26,.095,.26,deep?'#c94c78':'#ff86a0');
      ellipse(.03,-.35,.061,.059,'#ffc375');
    }
    ellipse(0,0,.13,.13,'#ffdd78');
    pop();
  }
  function lotus(x,y,r,open,t=0) {
    pos(x,y,r);
    const f = clamp(open);
    const a = .055*sin(t*2);
    const lit=f>.05;
    ellipse(.08,.26,.8,.38,'#113d4080');
    // Rounded spreading lotus leaves, split at the midrib.
    for (let j=0;j<5;j++) {
      pos(0,.15,.75+.1*(j%2),-.15+j*1.33,.65);
      shape('M0 0 C-.56 -.12 -.45 -.88 -.1 -.89 L0 -.67 L.12 -.94 C.61 -.77 .62 -.08 0 0Z',j%2?'#227c40':'#145c42');
      shape('M0 0 C-.31 -.13 -.39 -.8 -.1 -.89 L0 -.65 L.11 -.91 Q.13 -.54 0 0Z','#77be42');
      pop();
    }
    if (lit) ellipse(0,0,1.6,1.6,radial(0,0,1.6,'#fff5a6ba','#ffdf7621','#ff9f5600'));
    pos(0,-.05,1,a);
    // Back petals start folded together and fan away from the centre.
    for(const side of [-1,1]) {
      pos(0,0,side,0,1);
      for(let i=0;i<3;i++) {
        const angle=[.14,.46,.72][i] + f*[.35,.64,.99][i];
        const length=(1.08-i*.12)+f*(i*.14-.14);
        pos(0,.12,length,angle);
        shape('M0 .08 Q-.52 -.35 .02 -1.1 C.17 -.87 .63 -.2 0 .08Z',
          grad(0,-1,0,.08,lit?'#fff8ee':'#ffe0ce',i===0?'#ff90ac':'#fa689a','#c73375'),'#bc306a',.031);
        shape('M.01 -.85 Q.26 -.43 0 .01 Q-.26 -.24 .01 -.85Z','#fff4ee66');
        pop();
      }
      pop();
    }
    pos(0,.12,1-f*.18,0,1-f*.4);
    shape('M0 .04 Q-.72 -.45 -.02 -1.26 C.77 -.38 .36 -.04 0 .04Z',
      grad(0,-1.25,0,0,'#fff2e1','#ff95a3','#eb4c8b','#ae235f'),'#c52e6a',.035);
    shape('M-.035 -1.15 Q-.4 -.53 -.08 -.29 Q-.5 -.49 -.035 -1.15Z','#fffdfa');
    pop();
    if (f>.001) {
      pos(0,-.02,f);
      for (let i=-3;i<=3;i++) {
        pos(0,.05,.69,i*.78,.57);
        shape('M0 .04 Q-.6 -.33 .04 -1.17 Q.6 -.35 0 .04Z',grad(0,-1.16,0,0,'#fff5eb','#ffb1b9','#ff648e'));
        pop();
      }
      ellipse(0,-.04,.31,.23,'#ee6146');
      ellipse(0,-.12,.29,.21,'#ffbc36');
      for (let n=0;n<8;n++) ellipse(.24*cos(n*.8),-.15+.17*sin(n*.8),.056,.065,'#fffaac');
      ellipse(0,-.17,.12,.1,'#fff888');
      pop();
    }
    pop();pop();
  }
  function lilyPad(x,y,r,a,rnd,flower) {
    pos(x,y,r,a,r*.85);
    ellipse(.08,.13,1.05,1.02,'#06424577');
    const pad='M-.23 -.95 C-.96 -.83 -1.27 -.03 -.73 .65 Q-.03 1.36 .76 .66 C1.34 .09 1 -.96 .21 -.99 L-.03 -.11Z';
    pos(0,.09);
    shape(pad,'#195f44');pop();
    shape(pad,rnd()<.5?grad(-.4,-1,.3,.9,'#bcdf52','#71b645','#299353'):grad(-.4,-1,.3,1,'#87d953','#42a353','#1d7650'));
    for (let i=0;i<8;i++) {
      const ang=-1.13+i*.73;
      line(0,0,cos(ang)*(.61+rnd()*.23),sin(ang)*.77,'#c9ff785d',.026);
    }
    arc(0,0,.96,.96,3.56,4.42,'#edff9fbb',.053);
    for(let i=0;i<3;i++) {
      const u=rnd()-.5,v=rnd()-.5;
      ellipse(u,v,.069,.063,'#146143a1');
      ellipse(u-.02,v-.04,.055,.047,'#97ebad');
      ellipse(u-.03,v-.055,.023,.021,'#fcffe8');
    }
    pop();
    if(flower) lotus(x,y,r*.92,1,a);
  }
  function cherryBough(x,y,s,flip,seed) {
    const rnd=random(seed);
    pos(x,y,flip?-s:s,0,s);
    shape('M-20 0 Q23 30 55 21 Q83 21 109 35 Q71 27 55 29 Q19 31 -20 11Z','#402e3d');
    shape('M-20 -4 Q26 24 55 19 Q83 21 109 35 Q71 22 52 24 Q19 26 -20 7Z','#80513e');
    shape('M6 14 Q43 21 51 62 Q39 29 14 24Z','#614039');
    shape('M34 20 Q68 14 83 -2 Q64 26 34 25Z','#5f3741');
    for(const [u,v,r] of [[2,23,35],[37,18,21],[49,51,12],[74,10,17],[98,31,12]]) {
      for(let j=0;j<36;j++){
        const a=rnd()*TAU, k=Math.sqrt(rnd())*r, xx=u+cos(a)*k,yy=v+sin(a)*k*.81;
        if(j<12) leaf(xx,yy,r*.53,a,'#7c9940','#426832');
        const col=['#713952','#ba5171','#e96c94','#ff92a6','#ffb2b8','#fee0dc'][floor(j/6)];
        ellipse(xx,yy+(.5-j/36)*r*.6,r*(.16+rnd()*.31),r*(.14+rnd()*.18),col,a);
      }
      for(let j=0;j<13;j++) blossom(u+(rnd()-.5)*r*2,v+(rnd()-.55)*r*1.65,2+rnd()*r*.22,rnd()*TAU,j<5);
    }
    pop();
  }
  function lantern(x,y,r) {
    pos(x,y,r/100);
    ellipse(0,10,43,10,'#062f394c');
    shape('M-30 0 L-16 -12 L-8 -34 L8 -34 L15 -13 L29 0 L22 6 L-20 6Z','#345354');
    shape('M-29 -1 L-14 -13 L-9 -35 L2 -35 L-1 -11 L18 -3 L9 1Z','#89a38d');
    shape('M-29 -1 L-14 -13 L-10 -34 L-5 -31 L-7 -11 L-12 -6Z','#c5cc9b');
    shape('M-23 -38 L25 -38 L18 -28 L-18 -28Z','#2c4e4c');
    rect(-26,-42,52,8,3,'#8f9e78');
    rect(-18,-64,36,23,2,'#583929');
    rect(-14,-64,24,21,1,grad(0,-62,0,-41,'#ffac41','#ffea87','#fff077'));
    rect(13,-64,4,21,1,'#ff9e26');
    rect(-3,-64,2,20,0,'#875028');rect(-14,-54,24,2,0,'#9a6020');
    shape('M-40 -62 Q-18 -66 -8 -80 L8 -80 Q20 -66 39 -62 L34 -57 L-31 -57Z','#234848');
    shape('M-42 -64 Q-17 -70 -7 -84 L8 -84 Q17 -70 40 -64 L18 -61 L-21 -61Z','#70927e');
    shape('M-42 -64 Q-17 -70 -7 -84 L0 -83 Q-13 -69 -21 -63Z','#bbd09e');
    shape('M-23 -64 Q-11 -68 -2 -84 L9 -84 Q18 -69 17 -63Z','#aec285');
    shape('M-38 -64 Q-30 -67 -12 -72 L-20 -63 L-29 -64 L-34 -61Z','#83ac35');
    ellipse(0,-86,10,4,'#325854');ellipse(0,-91,7,7,'#82a085');
    ellipse(-2,-95,4,3,'#d4d4a9');
    shape('M-4 -94 L0 -105 L5 -95Z','#8b986d');
    ellipse(-1,-52,43,43,radial(-1,-52,43,'#ffec8c88','#ffd15b36','#ffb54800'));
    pop();
  }
  function water(w,h,level,marker) {
    const rnd=random(8922+floor(level/3)), s=w/390;
    const colorway=floor((level-1)/4)%3;
    const shades=[
      ['#42d6b3','#22afa4','#097c85','#035060','#06394d'],
      ['#78d9ce','#38b4bf','#247eb1','#275487','#222d5e'],
      ['#53d1a2','#2fb093','#127777','#0c4e5c','#13384b']
    ][colorway];
    c.fillStyle=radial(w*.51,h*.43,h*.66,...shades);
    c.fillRect(0,0,w,h);
    // Broken pools of light and soft reed shadows below the surface.
    for (let j=0;j<120;j++) {
      const x=rnd()*w,y=rnd()*h,rr=(10+rnd()*66)*s;
      ellipse(x,y,rr*1.35,rr*.6,rnd()>.4?'#fff8bc0a':'#024b5d0b',-.32);
    }
    for (let i=0;i<29;i++) {
      const x=rnd()*w*1.3, y=rnd()*h;
      pos(x,y,s,-.94);
      const z=rnd()*280+45, hi=rnd()*21+2;
      c.fillStyle=grad(0,0,z,0,'#defffc00','#defffc0b','#defffc00');
      c.fillRect(0,0,z,hi);
      pop();
    }
    for(let j=0;j<640;j++) {
      const x=rnd()*w,y=rnd()*h,siz=(.4+rnd()**4*42)*s;
      ellipse(x,y,siz,.45+(.08*siz),rnd()>.32?'#9cfeec19':'#06427018',-.05+rnd()*.09);
    }
    for(let j=0;j<75;j++) {
      const x=rnd()*w,y=rnd()*h,r=(12+rnd()*44)*s, a=rnd()*TAU;
      arc(x,y,r,r*.39,a,a+1.12,'#b6ffeb29',.95*s);
      arc(x,y,r*1.11,r*.48,a+.31,a+.83,'#b6ffeb1a',.65*s);
    }
    for(const side of [0,1]){
      for(let j=0;j<82;j++) {
        const x=(side?1:-1)*rnd()**2*w*.21+w*(side?0:1),y=rnd()*h;
        const a=rnd()*5.5;
        ellipse(x,y,6+rnd()*17,4+rnd()*10,'#07344218',a);
      }
    }
    // Broken reflection of the lantern on the water.
    const x=w*.132,y=marker;
    for(let i=0;i<11;i++) {
      ellipse(x+(rnd()-.5)*15,y+(i*3+18)*s,(2+rnd()*17)*s,1.1*s,'#ffdf7860');
    }
  }
  function bank(w,h,board,L) {
    const {s,marker,bottom} = L;
    const rnd=random(2388+floor((board.level-1)/4));
    // Moss-covered stones and reeds along the near bank.
    for (const [x,y,r] of [
      [-5,4,41],[25,-16,24],[-9,34,27],[82,-11,17],[366,3,38],[399,30,44],[395,73,22],
      [8,h/s-85,21],[6,h/s-54,39],[39,h/s-21,43],[5,h/s-2,44],[73,h/s-4,30],
      [362,h/s-20,38],[322,h/s-6,26],[390,h/s-61,31],[376,h/s-85,23],[397,h/s-107,18]
    ]) {
      rock(x*s,y*s,r*s,.84,rnd);
      tuft((x+5)*s,(y-9)*s,s*r*1.1,rnd,1);
    }
    const stoneY = marker;
    for(const [x,y,r] of [[-2,-21,38],[19,-19,26],[8,6,30],[53,1,29],[28,20,17],[83,12,13]]) {
      rock(x*s,stoneY+y*s,r*s,.69,rnd);
    }
    for (const [x,y,l] of [[30,-17,40],[13,-6,56],[22,6,31],[2,15,50],[65,-9,25],[77,0,23]]) tuft(x*s,stoneY+y*s,l*s,rnd,1);
    lantern(w*.13,stoneY,84*s);
    tuft(44*s,stoneY+5*s,13*s,rnd);
    for (let j=0;j<6;j++) {
      const x=rnd()*28+14,y=rnd()*9+10;
      blossom(x*s,stoneY+y*s,(4+rnd()*4)*s,rnd()*6);
    }
    const low = max(h-130*s,bottom+82*s);
    for(const [x,yy,r,a,f] of [
      [374,32*s,28,.8,0],[332,26*s,22,.6,0],[358,65*s,24,.4,1],[382,83*s,14,1.5,0],
      [392,marker+15*s,18,.3,0],[384,marker+39*s,10,1.9,0],
      [14,stoneY+36*s,23,2.1,0],[28,stoneY+54*s,15,.6,0],
      [323,h-41*s,29,2.9,0],[356,low+27*s,22,.6,0],[382,low-15*s,19,.2,0],
      [370,low+4*s,35,.82,1],[303,h-78*s,15,1.7,0],[332,low-24*s,17,.8,0],
      [18,low+31*s,28,2.1,0],[50,low+31*s,22,-.6,1],[30,low-19*s,30,1.3,0],
      [16,low-56*s,23,.8,0],[75,h-38*s,33,-.7,0],[116,h-7*s,27,.5,0],
      [40,h-36*s,36,-1.3,1],[290,h-7*s,19,1.2,0]
    ]) lilyPad(x*s,yy,r*s,a,rnd,f);
    for(let j=0;j<15;j++) {
      const x=rnd()*w,y=rnd()>.5?rnd()*h*.21:h-rnd()*h*.21;
      if (x>w*.21&&x<w*.8) continue;
      blossom(x,y,(2+rnd()*4)*s,rnd()*6);
    }
    for(let j=0;j<20;j++){
      const side=j%2, x=side?w:0, y=h-rnd()*75*s;
      leaf(x,y,(20+rnd()*40)*s,(side?PI:0)+rnd()*1.6-1,'#6eac38','#1b6944');
      leaf(x,y,(20+rnd()*70)*s,(side?PI:0)+rnd()*1.6-1,'#27834a','#125044');
    }
    cherryBough(-3*s,-4*s,s*1.23,false,62);
    cherryBough(w+6*s,-16*s,s*.93,true,38);
    cherryBough(w+18*s,h-45*s,s*1.11,true,73);
    pos(0,h,1,-.55);cherryBough(-20*s,-10*s,s*.94,false,22);pop();
  }
  function koi(x,y,size,angle,t,gold=false) {
    // Head faces right. The tail and pectoral fins undulate at independent rates.
    pos(x,y,size/110,angle);
    const d=sin(t)*6.2, tail=sin(t-.88)*16;
    const white=gold?'#ffea83':'#fff8dc', shade=gold?'#ed8c26':'#bad2c5';
    const paint=gold?'#ed631f':'#fa4d25';
    const body = new Path2D();
    body.moveTo(38,-1);
    body.bezierCurveTo(37,-11,23,-14,11,-14);
    body.bezierCurveTo(-8,-14,-15,-9+d*.5,-41,d-3.4);
    body.quadraticCurveTo(-44,d,-41,d+3.4);
    body.bezierCurveTo(-16,9+d*.5,-7,14,12,14);
    body.bezierCurveTo(28,14,39,7,38,-1);
    pos(-4,6);shape(body,'#03374759');pop();
    pos(-39,d,1,-Math.atan2(tail-d,30));
    shape('M3 -2 Q-13 -15 -30 -13 Q-23 -2 -13 0 Q-24 4 -30 14 Q-14 16 3 2Z',white+'cc');
    shape('M0 0 Q-14 -10 -24 -11 Q-11 -11 1 -3Z',paint+'bd');
    shape('M0 0 Q-12 11 -27 13 Q-11 6 1 2Z',paint+'be');
    for(let side of [-1,1]) for(let n=1;n<5;n++) line(0,0,-8-4*n,side*(n*2+2),'#fff9dc8f',.7);
    pop();
    for(let side of [-1,1]){
      pos(11,8*side,1,.12*side*sin(t*1.22+side),side);
      shape('M5 0 Q2 14 -17 17 Q-17 4 -6 2Z',white+'cf');
      shape('M-24 -4 Q-26 5 -37 5 Q-35 0 -34 -4Z',white+'b8');
      for(let k=0;k<4;k++) line(2,-1,-3-k*4,9+k*2,'#fffced',.7);
      pop();
    }
    shape(body,grad(0,-15,0,15,shade,white,white,shade));
    c.save();c.clip(body);
    shape('M4 -17 Q16 -14 12 -8 Q20 -9 16 1 Q10 5 7 14 Q-2 10 -4 15 Q-14 3 -8 -3 Q-14 -9 -8 -11Z',paint);
    shape('M31 -8 C38 -2 33 6 28 7 C20 9 15 1 20 -5 Q23 -10 31 -8Z',paint);
    ellipse(-26,d*.6,8,11,paint);
    if (!gold) {
      shape('M-16 3 Q-24 -1 -21 -6 Q-9 -7 -8 1Z','#243d48');
      ellipse(7,-10,4,6,'#203b43',-.55);ellipse(11,9,3,4,'#203b43');
    }
    shape('M17 1 Q0 -6 -19 -2 L-11 2 Q-4 5 17 1Z','#fff2be80');
    ellipse(23,-3,8,2,'#fffefa89',-.4);
    line(-15,0,-39,d,'#fff3c263',1.3);
    c.restore();
    for (const sign of [-1,1]) {
      ellipse(29,sign*8,2.1,2.3,'#284448');
      ellipse(29.8,sign*8-.4,.75,.92,'#fff');
      arc(19,0,5.2,10.7,sign>0?1.4:3.5,sign>0?2.8:4.9,'#af6229aa',.8);
      line(35,sign*4,42,sign*8,white+'aa',.86);
    }
    pop();
  }
  function fish(w,h,L,t) {
    const {s,top,bottom}=L;
    const track = (cx,cy,rx,ry,a,size,speed,gold) => {
      const y=cy+ry*sin(a)+sin(t*.88)*2.5*s;
      const x=cx+rx*cos(a);
      const angle=Math.atan2(ry*cos(a)*speed,-rx*sin(a)*speed);
      koi(x,y,size*s,angle,t*3.24+speed*10,gold);
      arc(x,y,size*.62*s,size*.25*s,angle*.08+.2,angle*.08+1.67,'#d6ffe563',.9*s);
      arc(x,y,size*.6*s,size*.27*s,3.5,4.8,'#b8ffed38',.75*s);
    };
    track(w*.648,top*.297,w*.224,top*.177,1.01+t*.33,91,.33,false);
    track(w*.342,bottom+(h-bottom)*.594,w*.232,(h-bottom)*.176,4.88-t*.35,105,-.35,true);
    track(w*.695,bottom+(h-bottom)*.579,w*.121,(h-bottom)*.171,2.76+t*.46,85,.46,false);
  }
  function sun(w,h,L,t,level) {
    const rnd=random(3365+floor(level/4)),s=L.s;
    for (let j=0;j<70;j++) {
      const x=rnd()*w+sin(t*.7+j)*4*s;
      const y=rnd()*h;
      const p=(.5+.5*sin(t*2.65+j*5.3))**4;
      if (p<.02) continue;
      const r=(1+j%6)*p*s;
      star(x,y,r,'#fffed2e8',.12);
      ellipse(x,y,r*1.9,.52*s,'#b1fee78b');
    }
    for(let j=0;j<17;j++) {
      const x=rnd()*w, y=rnd()*h;
      const p=(t*.27+rnd())%1;
      c.globalAlpha=.65*sin(p*PI);
      arc(x,y,(7+p*28)*s,(3+p*12)*s,0,TAU,'#befbe3a1',.87*s);
      if (p>.24) arc(x,y,(1+p*22)*s,(.6+p*10)*s,2,4.83,'#daf7d8b5',.86*s);
      c.globalAlpha=1;
    }
  }
  function floating(w,h,L,t) {
    const rnd=random(6882),s=L.s;
    for(let j=0;j<51;j++) {
      const a=t*.36+j*2.81;
      const x=((rnd()*w+t*(1+rnd()*3)+cos(a)*9)%(w+36))-18;
      const y=rnd()*h+sin(a*.73)*6;
      const size=(1.3+rnd()*3.4)*s;
      const rot=a*.5+sin(t+j)*.08;
      ellipse(x+1,y+1.7,size,size*.5,'#00454266',rot);
      ellipse(x,y,size,size*.49,j%3?'#ffa9bf':'#ffdadf',rot);
      ellipse(x-.42,y-.5,size*.45,size*.2,'#fff2de',rot);
    }
  }
  function base(L,b) {
    const {x,y,cw,ch}=L;
    const w=b.cols*cw,h=b.rows*ch,r=cw*.23,f=cw*.12;
    // Weathered timber mooring around the little floating garden.
    pos(x,y);
    for(let j=8;j>=1;j--){
      const n=j*.032*cw;
      rect(-f-n,-f-n+cw*.12,w+2*(f+n),h+2*(f+n),r+n,'#06344013');
    }
    rect(-f,-f+cw*.11,w+2*f,h+2*f,r,'#13373a');
    rect(-f,-f+cw*.08,w+2*f,h+2*f,r,'#5f3c31');
    rect(-f,-f+cw*.05,w+2*f,h+2*f,r,'#b76131');
    rect(-f,-f,w+2*f,h+2*f,r,grad(0,0,w,h,'#f9cd72','#bd6c35','#e49845','#a75631'));
    rect(-f*.75,-f*.75,w+1.5*f,h+1.5*f,r*.89,'#734234');
    rect(-f*.56,-f*.56,w+1.12*f,h+1.12*f,r*.77,'#dc924e');
    rect(-f*.35,-f*.35,w+.7*f,h+.7*f,r*.7,'#173c32');
    rect(-f*.23,-f*.25,w+.46*f,h+.5*f,r*.65,'#0f352e');
    for (let i=0;i<4;i++){
      const a=i%2?-.004*w:1.004*w, g=i>1?-.005*h:1.005*h;
      ellipse(a,g+.014*cw,cw*.051,cw*.051,'#512e23');
      ellipse(a,g,cw*.046,cw*.046,'#fadd85');
      ellipse(a,g,cw*.03,cw*.03,'#b47328');
    }
    pop();
  }
  const end = {1:[0,-51],2:[51,0],4:[0,51],8:[-51,0]};
  const bitsFor = m => PondPuzzle.sides.filter(d=>m&d);
  function channel(m) {
    const p=new Path2D(), dirs=bitsFor(m);
    if(dirs.length===2) {
      const [a,b]=dirs.map(d=>end[d]);
      p.moveTo(...a);p.lineTo(a[0]*.65,a[1]*.65);
      p.quadraticCurveTo(0,0,b[0]*.65,b[1]*.65);
      p.lineTo(...b);
    } else {
      for(const d of dirs) {p.moveTo(0,0);p.lineTo(...end[d]);}
    }
    return p;
  }
  function tile(m,n,wet) {
    const rnd = random(n*671+863);
    const p=channel(m);
    const body='M-48 -35 Q-47 -47 -35 -48 L34 -48 Q46 -48 47 -35 L47 32 Q46 43 35 44 L-34 44 Q-47 44 -48 33Z';
    if(!wet) {
      pos(0,6);shape(body,'#28422e');pop();
      pos(0,4);shape(body,'#46632e');pop();
      pos(0,2);shape(body,'#6f9435');pop();
      shape(body,grad(-10,-47,4,40,'#d6ef7e','#78af32'),'#345b30',1.8);
      pos(0,-1,.978,0,.96);
      shape(body,grad(-35,-44,34,40,n%3===2?'#d8ee67':'#bde55c',n%3===2?'#9ed238':'#90cf36','#6db133'));
      pop();
      const lip=new Path2D(body);c.save();c.clip(lip);
      for(let j=0;j<32;j++){
        const x=rnd()*96-48,y=rnd()*95-49,z=rnd()*8;
        ellipse(x,y,z,z*.72,j%2?'#d6f77825':'#20803a14',-.43);
      }
      for(let j=0;j<105;j++) {
        const x=rnd()*99-48,y=rnd()*94-49,z=.6+rnd()*2.1;
        ellipse(x,y,z,z*.72,j%3?'#faffad4f':'#13753533',rnd()*TAU);
      }
      shape(p,null,'#4a8b27cc',43);
      shape(p,null,'#c0e269',39);
      shape(p,null,'#795223',35);
      shape(p,null,'#aa6f33',31);
      shape(p,null,grad(-20,-20,14,44,'#dbab5c','#edbe71','#c48a46'),26);
      // Sunlit rim of the soil cutting and a trail of fine river sand.
      pos(0,1);shape(p,null,'#ffe3a453',22.4);pop();
      const transform=c.getTransform();
      for(let j=0;j<142;j++) {
        const x=rnd()*100-50,y=rnd()*100-50,z=.45+rnd()*1.35;
        const a=rnd()*TAU;
        if(c.isPointInStroke(p,x*transform.a+transform.e,y*transform.d+transform.f)) {
          ellipse(x,y,z,z*.66,j%3?'#b576376a':'#ffefb3cb',a);
        }
      }
      c.restore();
      for(let j=0;j<4;j++) {
        const x=(j%2?1:-1)*(29+rnd()*10),y=(j>1?1:-1)*(28+rnd()*11);
        const roll=rnd();
        if(roll>.18) tuft(x,y,5+rnd()*6,rnd);
        if(roll<.44){
          const rx=2+rnd()*3;
          ellipse(x,y+1.7,rx+1,rx*.7,'#3c7735');
          ellipse(x,y,rx,rx*.7,'#9da771');
          ellipse(x-rx*.22,y-rx*.29,rx*.72,rx*.38,'#ebe0a0');
        } else if(roll>.77) {
          const xx=x+(j%2?-5:5);
          ellipse(xx,y,3.3,2.8,'#427d36aa');
          for(let v=0;v<5;v++) ellipse(xx+2*cos(v*TAU/5),y+1.8*sin(v*TAU/5)-1.8,1.57,1.52,'#fffcef');
          ellipse(xx,y-1.8,1.74,1.5,'#ffbb25');
        }
      }
      return;
    }
    // Keep the dynamic water layer separate so it can spill in from the
    // direction of the connected neighbour instead of changing colour at once.
    c.save();c.beginPath();c.rect(-51,-51,102,102);c.clip();
    shape(p,null,'#63832e',37);
    shape(p,null,'#184f44',34);
    shape(p,null,'#097983',31);
    shape(p,null,radial(-7,-7,43,'#82fcee','#32e7e6','#32d8e0'),27);
    shape(p,null,'#07b9d6',19);
    shape(p,null,radial(-6,-5,44,'#50f7ee','#36e8e6','#21d1dd'),15);
    c.lineWidth=20;
    // Flecks of foam along straight channels and elbows.
    const dirs=bitsFor(m);
    for(let j=0;j<16;j++) {
      const d=dirs[floor(rnd()*dirs.length)];
      const u=(rnd()>.5?1:-1)*(6+rnd()*5);
      const x=end[d][0],y=end[d][1];
      const a=(dirs.length===2 && m!==10 && m!==5 ? .46 : .08)+rnd()*.64;
      ellipse(x*a+(x?0:u),y*a+(y?0:u),.6+rnd()*2.4,.55+rnd()*.6,'#ecfff796',x?0:PI/2);
    }
    if(dirs.length===1) {
      ellipse(0,0,19.5,18,'#0b6e71');
      ellipse(0,-1.6,17.5,15,'#21e3df');
    }
    c.restore();
  }
  function bamboo(t) {
    pos(-.4,-.8);
    ellipse(3,4,18,9,'#0b646677');
    const phase=(t*1.35)%1;
    for(let p of [phase,(phase+.5)%1]){
      arc(0,3,2+16*p,2+10*p,.03,5.8,'#fbfff3ba',1.65*(1-p)+.23);
    }
    // A split length of bamboo carries water down to the spring.
    shape('M-4 -19 Q-1 -2 -8 5 L7 6 Q2 -5 4 -18Z',grad(-6,-10,6,-10,'#98faf5','#30cfe9','#c7ffff'));
    line(0,-10,0,-3,'#fffbe9',1.2);
    for(let k=0;k<5;k++){
      const u=(phase+k*.2)%1;
      ellipse((k%2?1:-1)*(2+8*u),2-u*15+u*u*18,1.6*(1-u)+.7,1.1,'#fcffed');
    }
    pos(2,-17,1,-.32);
    shape('M-12 -28 L12 -28 L12 2 Q1 13 -12 2Z',grad(-12,0,13,0,'#6f671f','#ded053','#dfb546','#94851e','#624421'),'#563c21',1.4);
    shape('M-10 -26 L-4 -26 L-4 -1 L-10 0Z','#fff38bba');
    ellipse(0,-29,13,5.8,'#6a4d21');
    ellipse(0,-30.5,12,5.3,'#f8d968');
    ellipse(0,-30.5,8.2,3.2,'#67652b');
    shape('M-13 -17 Q-1 -12 13 -17 L13 -11 Q1 -7 -13 -11Z','#474724');
    for(let k=0;k<2;k++) {
      shape('M-12 -16 Q-1 -11 12 -16',null,'#f8de6f',1.7);
      c.translate(0,2.2);
    }
    c.translate(0,-4.4);
    ellipse(0,1,12.5,8.3,'#825925');ellipse(0,-.1,12.1,7.9,'#f8d877');
    ellipse(0,-.1,8.8,5.4,'#415737');
    ellipse(0,2.4,7.3,3.4,'#83f7f0');
    pop();
    shape('M-3.8 -14 Q-5 -10 -4 -7 L4 -7 L6 -17 Q1 -17 -3.8 -14Z','#86faf5');
    line(-2,-13,-1,-7,'#fff',1.3);
    for (const [x,y,a] of [[15,-29,1],[16,-31,.04],[15,-31,-.68],[-10,-26,-2.94]]) leaf(x,y,23,a,'#188638','#91c72b');
    pop();
  }
  function current(m,inlet,t,n) {
    const dirs=bitsFor(m);
    // Each flowing branch gets a travelling pair of glints.
    for(const d of dirs) {
      const x=end[d][0], y=end[d][1], sign=d===inlet?-1:1;
      const bend=dirs.length===2&&m!==5&&m!==10;
      const p=(t*.73+n*.171+d*.375)%1;
      const f=(bend ? .33 : 0)+(sign>0?p:1-p)*(bend ? .59 : .91);
      const shift=sin(t*1.87+n*3.05)*3;
      c.globalAlpha=sin(p*PI)*.9;
      ellipse(x*f+(x?0:shift),y*f+(y?0:shift),4,.95,'#e3fffb',x?0:PI/2);
      ellipse(x*f*.71+(x?0:shift-3),y*f*.71+(y?0:shift-3),1.6,.77,'#feffef',x?0:PI/2);
      c.globalAlpha=1;
    }
  }
  function hint(t) {
    pos(0,0,1+.035*sin(t*4),.11*sin(t*3.2));
    ellipse(0,0,21,21,'#0a5454c5');
    arc(0,0,19.8,19.8,0,TAU,'#eeffe39c',1.4);
    arc(0,0,10.9,10.9,.44,5.83,'#fffde8',3.2);
    shape('M2 -6 L13.8 -11 L12 1.5Z','#fffde8');
    pop();
  }
  function HUD(w,h,b,L,opened,elapsed,win,showHint) {
    const {s,top,bottom,x,cw}=L;
    const mid=x+b.cols*cw*.5;
    const z=min(1.25,max(.88,s));
    const y=max(80,60+18*z,min(top-36*z,top*.64));
    pos(mid,y,z);
    rect(-78,-16,156,35,17,'#13313166');
    rect(-78,-18,156,35,17,'#073f41e8');
    rect(-76,-16,152,31,16,'#42665e88');
    rect(-75,-15,150,29,15,'#0c4646');
    c.font='700 15px system-ui, sans-serif';c.textAlign='center';c.textBaseline='middle';
    c.fillStyle='#fffae0';c.fillText('Pond '+b.level,-38,.1,66);
    line(0,-7,0,7,'#b8e4ba58',1);
    lotus(18,.5,11,1,0);
    c.fillStyle='#fffae0';c.fillText(opened+' / '+b.goals.length,51,.1);
    pop();
    const label = win ? 'Full bloom!' : b.level===1 && !opened ? 'Tap to turn  ·  Water both buds' :
      (showHint?'Tap the arrow to turn':'Water every bud');
    const textY = min(h-111-17*z,max(bottom+29*z,bottom+(h-105-bottom)*.37));
    const bump = win ? sin(clamp(elapsed/.48)*PI)*.095+1:1;
    pos(mid,textY,bump*z);
    c.font=win?'800 19px system-ui, sans-serif':'650 14px system-ui, sans-serif';
    const size=c.measureText(label).width+32;
    rect(-size*.5,-16,size,34,17,'#042b36a8');
    rect(-size*.5,-17,size,33,17,win?'#fff4ce':'#084849da');
    c.textAlign='center'; c.textBaseline='middle';c.fillStyle=win?'#355727':'#fffbe6';
    c.fillText(label,0,.4);
    pop();
  }
  function geometry(w,h,b) {
    const s=w/390, short=h<494;
    const z=min(1.25,max(.88,s));
    const maxWidth=(w-54*s)/b.cols;
    // Leave room for the game labels and for the feed controls outside them.
    const head=short?86:max(111,Math.ceil(68+37*z+.11*maxWidth));
    const foot=short?120:Math.ceil(120+35*z+.23*maxWidth);
    const room=max(115,h-head-foot);
    const cw=min(maxWidth,room/(.87*b.rows));
    const ch=min(cw*.922,room/b.rows);
    const guard=max(0,67-((w-b.cols*cw)*.5+cw*.5));
    const x=(w-b.cols*cw)*.5-min(guard,9);
    const y=max(head,min(h-foot-b.rows*ch,h*.455-b.rows*ch*.5));
    const top=y-.11*cw,bottom=y+ch*b.rows+.23*cw;
    const marker=min(top*.67+18*s,top-27*s);
    const centers=b.cells.map((_,i)=>({x:x+cw*(i%b.cols+.5),y:y+ch*(floor(i/b.cols)+.5)}));
    return {x,y,top,bottom,cw,ch,s,marker,centers,short};
  }
  function create(canv,b,w,h,ratio) {
    const L=geometry(w,h,b),{s,cw,ch,centers}=L;
    canv.width=Math.round(w*ratio);canv.height=Math.round(h*ratio);
    const ctx=canv.getContext('2d',{alpha:false});
    ctx.setTransform(canv.width/w,0,0,canv.height/h,0,0);
    ctx.lineCap=ctx.lineJoin='round';
    const bg=surface(w,h,ratio,()=>water(w,h,b.level,L.marker));
    const fg=surface(w,h,ratio,()=>{bank(w,h,b,L);base(L,b);});
    const cache=new Map();
    const getTile=(m,i,wet)=>{
      const key=m*128+((wet?64:0)+i);
      if (!cache.has(key)) cache.set(key,surface(106,108,max(1,cw*.01*ratio),()=>{
        c.translate(53,54);tile(m,i,wet);
      }));
      return cache.get(key);
    };
    function draw(state,ui=true) {
      const {time,wetAt,changedAt,flow,petals,finished,wonAt,hintAt,motion} = state;
      const t=motion?time+(state.season||0):.4;
      c=ctx;
      c.drawImage(bg,0,0,w,h);
      fish(w,h,L,t);
      sun(w,h,L,t,b.level);
      floating(w,h,L,t);
      c.drawImage(fg,0,0,w,h);
      const rotating = [];
      let visible=0;
      function drawTile(i,rot,waterOnly=false) {
        const {x,y}=centers[i],m=b.cells[i];
        const amount=clamp((time-changedAt[i])/.24);
        const angle=(amount===1 || !motion)?0:-(1-1.13*ease(amount)+.13*amount)*PI*.5;
        const landing=motion&&b.level>1?clamp((time-.016*(i%b.cols+floor(i/b.cols)))/.24):1;
        const k=rot&&motion?1-.155*sin(amount*PI):.9+.1*ease(landing);
        pos(x,y,cw*.01,0,ch*.01);
        if (landing<1 && !rot) c.scale(k,k);
        if (angle) {
          c.rotate(angle);c.scale(k,k);
          rect(-48,-47,99,100,11,'#15383183');
        }
        if (!waterOnly) c.drawImage(getTile(m,i,false),-53,-54,106,108);
        if (!rot&&!waterOnly) { pop();return; }
        const f=motion?clamp((time-wetAt[i])/.155):+(flow.depth[i]>=0);
        if(f>0) {
          c.save();
          if(f<1) {
            const [ex,ey]=end[flow.arrival[i]] || [0,0];
            c.beginPath();c.arc(ex,ey,118*f,0,TAU);c.clip();
          }
          c.drawImage(getTile(m,i,true),-53,-54,106,108);
          current(m,flow.arrival[i],t,i);
          c.restore();
        }
        pop();
      }
      for (let i=0;i<b.cells.length;i++) {
        if(motion&&time-changedAt[i]<.24) rotating.push(i); else drawTile(i,false);
      }
      // Paint all connected streams after their banks so the edge of a
      // neighbouring tile doesn't put a dark seam across a channel.
      for(let i=0;i<b.cells.length;i++){
        if(flow.depth[i]>=0 && !rotating.includes(i))drawTile(i,false,true);
      }
      for(const i of rotating) drawTile(i,true);
      for(const i of b.goals) {
        const {x,y}=centers[i];
        const age=time-wetAt[i]-.026;
        const f=motion?ease(age/.45):+(flow.depth[i]>=0);
        const pulse=f>0&&motion?sin(PI*clamp(age/.52))*.19:0;
        if(f>0) visible++;
        lotus(x,y,cw*(.324+.033*f+pulse),f,t+i*1.96);
        if (f) star(x+cw*.22,y-cw*.25,cw*(.056+.044*sin(t*4+i)), '#ffffcc');
      }
      pos(centers[b.source].x,centers[b.source].y,cw*.01);
      bamboo(t);pop();
      const next = time>=hintAt&&!finished?PondPuzzle.hint(b):undefined;
      if (ui&&next!=null) {
        pos(centers[next].x,centers[next].y,cw*.01);
        hint(t);pop();
      }
      const won=finished&&time>=wonAt;
      if (motion) for(const p of petals){
        const age=time-p.birth;if(age<0||age>p.life)continue;
        const k=age/p.life,{x,y}=centers[p.from];
        const xx=x+cw*(p.dx*ease(k)+.104*sin(7.4*k+p.rot));
        const yy=y+ch*(p.dy*age+2.21*age*age);
        const r=p.size*cw*(1-k*k*.9);
        c.globalAlpha=min(1,(1-k)*3);
        if(p.star)star(xx,yy,r,p.color,p.rot+k*2);
        else ellipse(xx,yy,r,.5*r,p.color,p.rot+k*8);
        c.globalAlpha=1;
      }
      if(ui&&!L.short) HUD(w,h,b,L,visible,time-wonAt,won,next!=null);
    }
    return {draw,L};
  }
  return {create,geometry};
})();
