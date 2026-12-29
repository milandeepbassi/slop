(() => {
  'use strict';

  // All rink coordinates are in a 420-unit-wide plane. Origin is the middle
  // of the goal line, so the player and the net keep the same proportions.
  const canvas = document.getElementById('ice');
  const status = document.getElementById('announce');
  const ctx = canvas.getContext('2d', { alpha: false });
  const sheet = document.createElement('canvas');
  const skater = document.createElement('canvas');
  const layer = skater.getContext('2d');
  const W = 420, X = W / 2;
  const G = 171, H = 222;
  const TAU = Math.PI * 2;
  const ink = '#0a1331';
  const cold = '#2cfddc';
  const gold = '#ffbe2e';
  const red = '#ff3655';
  const white = '#f9ffff';
  const sin = Math.sin, cos = Math.cos, abs = Math.abs;
  const clamp = (a, lo, hi) => Math.max(lo, Math.min(hi, a));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const out = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const hypot = Math.hypot;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function random(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  let c = ctx;
  let height = 840, base = 470, bottom = 370, scale = 1, ratio = 1;
  let tip = 100, puckY = 165, topBoard = -350;
  let sparkle = [];
  const paths = new Map();
  function geo(d) {
    let p = paths.get(d);
    if (!p) { p = new Path2D(d); paths.set(d, p); }
    return p;
  }
  function paint(p, color, stroke, width) {
    if (color) { c.fillStyle = color; c.fill(p); }
    if (stroke) { c.lineWidth = width; c.strokeStyle = stroke; c.stroke(p); }
  }
  function shape(d, color, stroke, width = 1) {
    paint(geo(d), color, stroke, width);
  }
  function path(points, color, stroke, width = 1) {
    c.beginPath(); c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    if (color) { c.closePath(); c.fillStyle = color; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
  }
  function line(x1, y1, x2, y2, color, width = 1) {
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2);
    c.strokeStyle = color; c.lineWidth = width; c.stroke();
  }
  function rect(x, y, w, h, color) {
    c.fillStyle = color; c.fillRect(x, y, w, h);
  }
  function oval(x, y, w, h, color, stroke, width = 1) {
    c.beginPath(); c.ellipse(x, y, w, h, 0, 0, TAU);
    if (color) { c.fillStyle = color; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
  }
  function ring(x, y, r, color, width = 1) { oval(x, y, r, r, null, color, width); }
  function disc(x, y, r, color) { oval(x, y, r, r, color); }
  function curve(x, y, u, v, a, b, color, width) {
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(u, v, a, b);
    c.strokeStyle = color; c.lineWidth = width; c.stroke();
  }
  function band(x, y, u, v, ...colors) {
    const g = c.createLinearGradient(x, y, u, v);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  function fade(y, v, ...colors) { return band(0, y, 0, v, ...colors); }
  function beam(x, y, radius, ...colors) {
    const g = c.createRadialGradient(x, y, 0, x, y, radius);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  function glow(x, y, w, h, ...colors) {
    c.save(); c.translate(x, y); c.scale(w, h);
    rect(-1, -1, 2, 2, beam(0, 0, 1, ...colors));
    c.restore();
  }
  function text(label, x, y, size, color, weight = 900, align = 'center', italic = true) {
    c.fillStyle = color;
    c.textAlign = align; c.textBaseline = 'middle';
    c.font = (italic ? 'italic ' : '') + weight + ' ' + size + 'px "Arial Black", "Arial", sans-serif';
    c.fillText(label, x, y);
  }

  // A stylised mountain cat is the rink's home crest. The same patches
  // appear on the dasher boards, the centre of the sweater and the puck.
  function crest(x, y, size, primary = white, accent = '#ff6835', outline = ink) {
    c.save(); c.translate(x, y); c.scale(size / 60, size / 60);
    shape('M-30 -26L-14 -21Q0 -27 14 -21L30 -26L25 -5L29 4L22 3L25 12L16 10L15 16L0 28L-15 16L-16 10L-25 12L-22 3L-29 4L-25 -5Z', primary, outline, 3);
    for (const sign of [-1, 1]) {
      c.save(); c.scale(sign, 1);
      shape('M0 -19Q7 -19 14 -15L25 -21L21 -4L11 6L14 11L3 18L0 14Z', outline);
      shape('M5 -17L13 -16L19 -11L4 -5L12 -11Z', accent);
      shape('M5 2L18 -5L13 1Z', primary);
      shape('M0 -14L5 -8L0 3Z', accent);
      c.restore();
    }
    shape('M-7 10L-4 7H4L7 10L0 17Z', outline);
    c.restore();
  }

  function crowd(top, floor, count, seed) {
    const rnd = random(seed);
    const cloth = ['#176db0','#436ad3','#163578','#2894cb','#ce3d51','#e75c45','#92d9fc','#393a9a','#283c79','#131b5f'];
    const faces = ['#d19b99','#e0ac8f','#9c6372','#684669','#d8bccc'];
    const pitch = (floor - top) / count;
    for (let row = 0; row < count; row++) {
      const r = pitch * (0.25 + 0.057 * row / count);
      const y = top + pitch * row;
      for (let x = -X - 6; x < X + 7; x += 2.75 * r + rnd() * r) {
        const h = y + rnd() * r * 1.6;
        const jersey = cloth[Math.floor(rnd()*cloth.length)];
        const skin = faces[Math.floor(rnd() * faces.length)];
        const gap = (x + 180 - row * 0.8) % 91;
        if (Math.abs(gap) < 6) continue;
        const striped = rnd()<.26, arms=rnd()<.19;
        c.save();c.translate(x,h);c.scale(r,r);
        for(const side of [-1,1]) {
          const up=arms || rnd()<.046;
          const elbowY=up?.2:2.35;
          line(side*.74,1.45,side*1.65,elbowY,jersey,.89);
          if(up) {
            line(side*1.65,elbowY,side*1.82,-1.41,jersey,.84);
            disc(side*1.82,-1.61,.53,skin);
          }
        }
        shape('M-1.29 1.11L0 .45L1.29 1.04L1.7 4.7H-1.73Z',jersey);
        shape('M-1.1 1L-.32 1.23L-.07 1.95L.75 1.11L-.04 .6Z',ink);
        if (striped) {
          rect(-1.41,2.98,2.85,.42,'#ddf0ff');
          rect(-.55,1.64,.43,.97,'#ddf0ff');
          rect(.1,1.64,.49,.97,'#ddf0ff');
        }
        oval(0,0,.98,1.15,ink);
        oval(.06,.24,.8,.88,skin);
        if(rnd()<.53) {
          const cap=rnd()>.5?'#baddee':jersey;
          shape('M-1 -.34Q0 -2.7 1 -.34Z',cap);
          rect(-1.12,-.52,2.27,.61,cap);
          if(rnd()>.5) disc(0,-1.37,.38,white);
        } else {
          shape('M-.87 .27L-.46 -.23L.32 -.31L.85 -.06L.71 -.97L-.6 -.9Z',ink);
        }
        if(rnd()<.35) oval(.08,.64,.22,.27,'#3a2942');
        c.restore();
        if (rnd() < .046) sparkle.push([x, h + 1.5*r, rnd()*17]);
      }
    }
    rect(-X, top-8, W, floor - top + 12, fade(top, floor,'#091644af','#1a295545','#182c5666'));
  }

  function truss(y, curveDepth, color, w) {
    const dy = x => y + curveDepth * (1 - Math.pow(x / X, 2));
    curve(-X, y, 0, y + curveDepth * 2, X, y, color, w);
    curve(-X, y + 14, 0, y + curveDepth * 2 + 14, X, y + 14, color, w*.6);
    for(let x=-X; x<X; x+=17) {
      path([x,dy(x),x+8.5,dy(x+8.5)+14,x+17,dy(x+17)],null,color,w*.6);
    }
  }

  function floodlights(x, y, a) {
    c.save(); c.translate(x, y); c.rotate(a);
    rect(-46,-14,92,29,'#11193c');
    for (let col=-4; col<=4; col++) {
      for (let row=-1; row<=1; row++) {
        const X = col*9.5, Y = row*8;
        oval(X,Y,3.35,3,'#8cdfff');
        rect(X-2.65,Y-2.35,5.3,4.7,white);
      }
    }
    c.globalCompositeOperation = 'lighter';
    glow(0,0,108,64,'#2ebfff80','#1763f14c','#168bf400');
    for (const j of [-33, 28]) {
      glow(j,0,23,23,'#effeff','#47c9ff5e','#076bca00');
      glow(j,0,85,2.5,'#ebffff','#47c9ffb8','#0d65ca00');
      glow(j,0,2.5,38,'#efffff','#47c9ff80','#0d65ca00');
    }
    c.restore();
  }

  function arena() {
    sparkle = [];
    const rnd = random(999);
    const roof = -base;
    const middle = -H - (base - H) * .29;
    const lightY = Math.min(-H - 78, topBoard - 30);
    rect(-X,roof,W,height,fade(roof,-90,'#071232','#112e69','#1974ba','#9fdbef'));
    for(let i=0;i<22;i++){
      const x = (i-11)*47;
      line(x,roof,x*.47,middle,'#0b143b',4);
      line(x+2,roof,x*.47+2,middle,'#31619a',1);
    }
    truss(roof+14,24,'#182a59',3);
    truss(roof+62,31,'#0f2046',3.8);
    truss(lightY-5,41,'#0c205b',4.5);
    for (let i = 0; i < 7; i++) {
      const x = (i-3)*55, y = lightY + 18 - Math.abs(i-3)*4;
      const h = Math.min(65, middle - y + 12);
      if (h > 18) {
        path([x-16,y, x+16,y, x+16,y+h-10, x,y+h, x-16,y+h-10], i%2 ? '#983958' : '#10437a', '#70aecc', 1);
        path([x-16,y+h-15,x,y+h-6,x+16,y+h-15],null,'#7d9bbd',2);
        if (h>40) crest(x,y+18,23,'#82b6db','#a35260','#293769');
      }
    }
    rect(-X,middle-16,W,195,'#0d1945');
    crowd(middle-7,-H+31,Math.max(6,Math.ceil((-H+38-middle)/8.9)),9716);
    // Large team pennants shake up the fine rows of seats.
    for(const s of [-1,1]) {
      c.save(); c.translate(145*s,-H-13); c.scale(s,1); c.rotate(s*.13);
      line(0,-23,0,16,'#96b6d8',1.4);
      shape('M0 -22Q13 -25 18 -21T35 -20L35 0Q25 -3 15 -4Q7 -7 0 -3Z',s===1?'#a4294b':'#19539b');
      shape('M0 -6Q13 -9 17 -6T35 -4',null,'#9bc4de',1.4);
      crest(16,-15,13,'#acc8e8','#d56854','#16356b');
      c.restore();
    }
    const lower = -H + 26;
    rect(-X,lower-4,W,30,fade(lower-4,lower+26,'#294a8d','#0b1e57','#11183a'));
    rect(-X,lower,W,14,'#035bbe');
    rect(-X,lower-1,W,2,'#40e9ff');
    rect(-X,lower+13,W,1.8,'#7deeff');
    for (let j=-2; j<=2; j++) {
      let x = j * 100;
      text('FIVE HOLE',x,lower+7.7,10,'#bfeaff');
      for (let i=0;i<3;i++) {
        let a = x+34+i*9;
        path([a,lower+2,a+6,lower+7,a,lower+12,a+4,lower+12,a+10,lower+7,a+4,lower+2],'#26d9ff');
      }
    }
    for (let y=0;y<6;y++) rect(-X,lower+y*2,W,.45,'#17307355');
    crowd(lower+28,-84,7,170);
    const boardsY = -90;
    const glassY = -169;
    rect(-X,glassY,W,boardsY-glassY,fade(glassY,boardsY,'#93cfff12','#73caff58','#94dfff7c'));
    line(-X,glassY,X,glassY,'#bbdcff',1.35);
    for (let i=-4;i<5;i++) {
      let x = i*61+25;
      rect(x-1,glassY,3,boardsY-glassY,'#0e295b');
      rect(x,glassY,1,boardsY-glassY,'#aedbff');
      path([x+2,glassY,x+14,glassY,x-36,boardsY,x-43,boardsY],'#bbecff1b');
    }
    rect(-X,boardsY,W,55,fade(boardsY,-34,'#80a9dc','#e4faff','#dbecfb'));
    rect(-X,boardsY,W,5,'#cc2447');
    rect(-X,boardsY+5,W,2,'#122953');
    for(const s of [-1,1]) {
      line(166*s,boardsY+6,166*s,-43,'#809dbe',1);
      crest(194*s,-63,25,'#f9feff','#fc593a','#173c78');
    }
    rect(-X,-44,W,10,'#ffb720');
    rect(-X,-35,W,2,'#d56d15');
    for (const sign of [-1,1]) {
      const x = 156*sign, y = lightY;
      const light = fade(y,10,'#d6ffff4d','#94ffff1f','#93dbff00');
      path([x-27,y,x+27,y,x-sign*90,10,x-sign*320,10],light);
      line(x,y,x-245*sign,30,'#e4ffff10',2);
      floodlights(x,y,-sign*.192);
    }
    glow(0,-H+10,300,130,'#4c9ee72e','#2486ea10','#97c8ff00');
    for(let i=0;i<180;i++) {
      const x = rnd()*W-X, y = roof+rnd()*(base-92);
      disc(x,y,rnd()*.63,'#acffff76');
    }
    rect(-X,roof,W,48,fade(roof,roof+48,'#040e3397','#11225700'));
  }

  function ice() {
    const rnd = random(37630);
    rect(-X,-33,W,bottom+33,fade(-33,bottom,'#abd3ec','#edfdff','#d8f5fc','#bdedfa','#85b5e1'));
    const r = Math.min(bottom*.57,194);
    for (let i=-4;i<=4;i++) {
      let x = i*64;
      path([x-20,-33,x+22,-33,x*2+10,bottom,x*2-60,bottom],fade(-33,bottom,'#3461a323','#81cdff30','#91c7f200'));
    }
    for(const sign of [-1,1]) {
      let x = sign * 138;
      glow(x,123,48,149,'#fff','#f8ffffdd','#d1eeff00');
      for(let j=0;j<85;j++) {
        const y = rnd()*bottom;
        const a = sign*(133+44*rnd()+y*.05);
        line(a-24*rnd(),y,a+25*rnd(),y+1,'#ffffff91',rnd()*4);
      }
      path([sign*101,-18,sign*108,-18,sign*167,-33,sign*161,-33],'#db5483');
      curve(sign*280, r-37,sign*90,r-23,sign*215,r+39,'#e45d7d',4);
      curve(sign*277,r-26,sign*122,r-19,sign*224,r+28,'#e45d7d99',1.4);
      line(sign*174,r+18,sign*234,r+13,'#d54875a7',3.5);
      line(sign*172,r+33,sign*235,r+26,'#d54875a7',3.5);
    }
    oval(0,0,219,57,fade(0,57,'#467db0','#60c3e2','#8ee5f0'),'#e93c5c',4);
    rect(-X,-33,W,33,fade(-33,0,'#789fce','#a7d2ef','#d8f3ff'));
    rect(-X,-33,W,2,'#6798bc');
    line(-X,0,X,0,'#ea3e5f',4);
    for(const sign of [-1,1]) {
      line(sign*110,1,sign*112,19,'#ea3e5fa6',4);
      line(sign*112,19,sign*137,19,'#ea3e5fa6',3);
      line(sign*96,-1,sign*160,-32,'#e7668983',3);
      line(sign*171,0,sign*180,91,fade(0,91,'#ff18366e','#e34b6e24','#e34b6e00'),8);
    }
    for(let j=0;j<430;j++) {
      let x = rnd()*W - X, y = rnd()*(bottom+26)-8;
      let n = rnd()*43+20;
      let k = rnd()*8+1;
      if (j % 2) k*=-1;
      curve(x-n, y-k, x, y-8, x+n, y+k, j%4===0 ? '#21548e1e' : '#ffffff4f', rnd()*.96+.18);
    }
    for (let j=0;j<540;j++) {
      let x = rnd()*W-X, y = rnd()*(bottom+8)-8;
      line(x,y,x+rnd()*14,y+.3,j%3===0?'#2868a417':'#ffffff7d',.7+rnd()*.8);
    }
    for (let i=0;i<15;i++) {
      let x = rnd()*W-X, y = rnd()*70+10;
      line(x-5,y,x+14,y,'#ffffff84',1.4);
    }
    rect(-X,bottom*.7,W,bottom*.3,fade(bottom*.7,bottom,'#2a6ca600','#163c7b33'));
  }

  function goal() {
    // The back rail sits upstage of the goal line. The diagonal mesh is
    // clipped independently from the front posts to keep the edges crisp.
    const rim = 'M-171 0L-171 -203Q-171 -222 -152 -222H152Q171 -222 171 -203L171 0';
    const back = 'M-148 -21L-148 -187Q-148 -202 -132 -202H132Q148 -202 148 -187L148 -21Z';
    glow(0,-9,200,35,'#062653ba','#21376382','#311d3900');
    c.save(); c.clip(geo(rim));
    rect(-G,-H,G*2,H,fade(-H,0,'#122854dd','#12315bd9','#346699dc','#75aecedc'));
    shape(back,fade(-202,-21,'#172452b5','#26477c77','#7dcbfaba'),'#05264b',6.5);
    shape(back,null,'#92ccf7',3.5);
    const g = fade(-202,-21,'#81aff9a8','#bbd6fda8','#f6ffff8a');
    c.save(); c.clip(geo(back));
    for(let i=-34;i<35;i++) {
      line(i*14,-205,i*14-183,-19,'#0319367b',1.9);
      line(i*14,-205,i*14+183,-19,'#0319367b',1.9);
      line(i*14+.7,-205,i*14-182,-19,g,1.08);
      line(i*14-.7,-205,i*14+182,-19,g,1.08);
    }
    c.restore();
    for(let sign of [-1,1]) {
      const a = sign;
      for (let y=0;y<=16;y++){
        let p = y/16;
        line(a*171,-205*(1-p),a*148,-187+166*p,'#bad8ffa4',1.2);
        line(a*171,-205*(1-p)-11,a*148,-187+166*p+10,'#bdddf99f',1);
      }
      for(let i=0;i<=24;i++) {
        let p=i/24;
        line(a*(16+133*p),-222,a*(131*p),-202,'#bbdbff93',1);
        line(a*(131*p),-222,a*(13+130*p),-202,'#bbdbff93',1);
      }
      line(a*148,-187,a*171,-205,'#94afcb',4);
      line(a*148,-21,a*171,0,'#a1d1ea',6);
      line(a*151,-24,a*173,-3,'#f9faff',2);
      for(let j=0;j<160;j++) {
        const x=(38+Math.pow(rndMesh(j+230),.6)*131)*a;
        const y=-(rndMesh(j+620)*4 + 1);
        oval(x,y,1+rndMesh(j+210)*3,1+rndMesh(j)*3,'#d0efff');
      }
    }
    line(0,-219,0,-200,'#96add8',6);
    line(-2,-219,-2,-201,white,2);
    c.restore();
    shape(rim,null,'#4c142b',13);
    shape(rim,null,'#c8142a',10);
    c.save(); c.translate(-.85,-1.12);
    shape(rim,null,'#ff1835',6.7);
    c.translate(-1.3,-1.9);
    shape(rim,null,'#ff8a88',1.8);
    c.restore();
    line(-149,-225,145,-225,'#ffbd9c',1.1);
    line(-99,-225,-22,-225,'#fff6dc',1.3);
    for(const sign of [-1,1]) {
      const x = sign * G;
      for (let i=0;i<4;i++) {
        const y=-42-41*i;
        line(x+6,y,x+6,y+7,'#9a072b',2);
        line(x-5,y,x+4,y+1,'#990321',.6);
      }
      for(let j=0;j<45;j++) {
        let u = x + rndMesh(j+512)*22 - 10;
        let y = (rndMesh(j+800)-.6)*9;
        oval(u,y,rndMesh(j+11)*3,rndMesh(j+911)*2, j%3===1 ? '#85a8c3':'#e3f7ff');
      }
    }
    // Cage-mounted goal lamp.
    rect(-15,-234,30,6,'#0b1636');
    rect(-13,-234,26,2,'#7891bc');
    shape('M-10 -234L-9 -246Q-9 -252 -3 -252H3Q9 -252 9 -246L10 -234Z',band(-10,0,10,0,'#751537','#db244a','#8f183b'),ink,1.5);
    shape('M-6 -243L-6 -246Q-6 -249 -2 -249H2',null,'#ff8c8f',2);
    line(-9,-237,9,-237,'#440728',1);
  }
  function rndMesh(n) {
    const s = sin(n*32.2345+37)*4735;
    return s-Math.floor(s);
  }

  function drawSheet() {
    sheet.width = canvas.width; sheet.height = canvas.height;
    c = sheet.getContext('2d', { alpha:false });
    c.setTransform(scale,0,0,scale,scale*X,scale*base);
    c.lineJoin = 'round'; c.lineCap = 'round';
    arena(); ice(); goal();
    c = ctx;
  }

  // The goalie is a collection of illustrated pieces linked at anatomical
  // joints. Their hit regions are evaluated from the same coordinates.
  function pad(side, x, y, lean) {
    c.save(); c.translate(x,y); c.scale(side,1); c.rotate(lean);
    // Steel runner, toe and the skate's eyelets.
    shape('M-18 -10L29 -10L39 -7Q37 0 27 1H-15Z','#94b7d8',ink,1.8);
    shape('M-9 -15L27 -15L25 -4H-9Z',ink);
    line(-16,-2,32,-2,white,1.8);
    shape('M-19 -40L12 -40L20 -24L35 -19Q43 -16 40 -8Q21 -5 -20 -8Z',ink,'#020a24',2);
    shape('M-17 -19L6 -30L14 -23L1 -15L23 -18L32 -12L-15 -11Z','#315586');
    shape('M20 -20L36 -17L40 -13L28 -14Z','#6785a8');
    for(let i=0;i<3;i++) line(10+3*i,-26+3*i,15+3*i,-29+3*i,white,2.2);
    // Strapped leg pad, side channel, knee wing and folded foam.
    shape('M-23 -110Q-12 -114 18 -111L23 -105L24 -27L29 -15Q15 -9 -21 -13L-25 -20Z',band(-24,0,25,0,'#7caed6','#eefaff','#c3def1','#527590'),ink,3.4);
    shape('M-19 -106L15 -108L19 -84L17 -68L20 -19L-20 -18L-22 -44Z',fade(-109,-18,'#ccedff','#fff','#b5def4','#eefbff'), '#2b4e7c',1.1);
    shape('M-15 -98L16 -100L16 -89L-17 -87Z',ink);
    shape('M-19 -81L17 -85L17 -78L-18 -75Z','#ec392e');
    shape('M-18 -72L17 -75L16 -62L-16 -68Z','#294677');
    shape('M-18 -64L13 -61L0 -54L-17 -54Z','#fff');
    shape('M-14 -52L6 -57L-2 -46L10 -47L-9 -30L-4 -41L-14 -39Z','#f15435');
    shape('M12 -57L16 -58L18 -30L5 -31L10 -38L14 -38Z',ink);
    shape('M-17 -32L-11 -29L18 -28L18 -22L-18 -22Z','#90b9d7');
    shape('M18 -107L23 -102L25 -25L21 -18L17 -43Z','#6086b4',ink,.85);
    for(let j=0;j<5;j++){
      const y = -97+j*17;
      line(18,y,23,y+1,'#c2e5f7',1.8);
      line(18,y+2,24,y+3,ink,.9);
    }
    line(-18,-104,12,-106,white,2);
    line(-21,-86,-20,-22,'#fcffff',3.8);
    line(-15,-17,10,-15,white,1.8);
    c.restore();
  }

  function arm(side, sx, sy, hx, hy) {
    // Solve a two-link elbow with a lateral bend.
    const dx=hx-sx, dy=hy-sy, dist=Math.max(1,hypot(dx,dy));
    const bend = Math.sqrt(Math.max(0,39*39 - dist*dist*.25))*.75;
    const ex=(hx+sx)/2 - side*dy/dist*bend + side*4;
    const ey=(hy+sy)/2 + side*dx/dist*bend + 8;
    line(sx,sy,ex,ey,ink,44);
    line(ex,ey,hx,hy,ink,38);
    line(sx,sy,ex,ey,'#cb1d43',38);
    line(ex,ey,hx,hy,'#ec3e30',33);
    line(sx-4,sy-6,ex-5,ey-5,'#ff5e23',26);
    line(sx-3,sy-12,ex-7,ey-10,'#ff993a',9);
    const a = Math.atan2(hy-ey,hx-ex);
    c.save(); c.translate(ex,ey); c.rotate(a);
    const span = hypot(hx-ex,hy-ey);
    rect(0,-15,span,30,fade(-15,15,'#ff873d','#ff4529','#c91e43'));
    rect(span*.14,-17,span*.55,34,ink);
    rect(span*.18,-17,span*.24,34,white);
    rect(span*.46,-16,span*.065,32,'#ff7849');
    rect(span*.60,-16,span*.08,32,white);
    line(2,11,span,11,'#071e424b',6);
    c.restore();
  }

  function sweater(x,y,tilt) {
    c.save(); c.translate(x,y); c.rotate(tilt);
    // The jersey flares over the breezers. Rim light falls from both banks.
    shape('M-55 -49Q-52 -64 -22 -67L20 -67Q53 -64 56 -49L51 -23L42 -19L39 11L51 37Q0 49 -50 37L-40 13L-47 -23L-56 -34Z',fade(-62,43,'#ff7131','#fa4325','#eb282d','#bb1436'),ink,3.2);
    shape('M-52 -48Q-43 -62 -25 -61L-14 -54L-28 -47L-43 -42L-44 -29L-53 -36Z','#ff9e46');
    shape('M-51 -53Q-38 -66 -25 -61L-36 -57L-50 -49Z',white);
    shape('M48 -55Q53 -51 53 -43L45 -32L44 -22L36 -17L36 -6L42 9L38 20L28 17L18 6L30 6L34 -15L30 -28L39 -27Z','#ac143b');
    shape('M-47 -39L-32 -23L-37 -21L-28 4L-40 -2Z','#c01a38');
    shape('M-28 3L-33 14L-18 11L-11 17L-33 17L-35 23L-44 20Z','#7e1538');
    shape('M-41 17Q4 24 41 15L49 36Q0 47 -48 35Z',ink);
    shape('M-43 22Q3 30 43 20L46 28Q4 38 -46 30Z',fade(21,37,'#a4c7d9','#fff','#9dbad5'));
    shape('M-27 -62Q0 -55 27 -62L22 -45L0 -33L-21 -45Z',ink,ink,2);
    shape('M-22 -57L0 -43L24 -57L16 -48L0 -38L-17 -48Z',white);
    line(-39,-33,-32,-31,'#ffad54',2.7);
    line(38,-48,45,-49,'#ffb04f',2.8);
    crest(0,-10,52);
    c.restore();
  }

  function mask(x,y,tilt) {
    c.save(); c.translate(x,y); c.rotate(tilt);
    shape('M-25 -3Q-28 -31 0 -32Q29 -31 25 -3L28 18L13 31L-13 31L-28 18Z',band(-27,-2,21,14,'#f6ffff','#b5d2e7','#dfedfb','#6a91b4'),ink,3);
    shape('M-24 -6Q-21 -30 0 -30Q23 -29 24 -7Q18 -16 0 -15Q-14 -15 -24 -6Z','#fdffff');
    shape('M-15 -25L-2 -30L10 -28L5 -24L14 -20L-7 -16L0 -22Z','#fa4637');
    shape('M17 -24L21 -20L23 -11L11 -14L18 -16Z','#253957');
    shape('M-25 4L-17 10L-9 26L-21 17Z','#da3036');
    shape('M25 4L17 10L9 26L21 17Z','#da3036');
    shape('M-22 -10Q0 -20 22 -10L18 9L8 21H-8L-18 9Z',ink,'#416ca0',1.7);
    shape('M-19 -7Q-7 -12 0 -6Q7 -12 19 -7L16 -1L6 2L0 0L-6 2L-16 -1Z','#c67557');
    for(const s of [-1,1]) {
      c.save(); c.scale(s,1);
      shape('M3 -5L16 -6L12 -1L6 -1Z',white);
      disc(9,-4,2.5,ink); disc(8,-4,.72,white);
      line(4,-7,15,-9,ink,2.7);
      line(5,24,9,24,'#234980',1.7);
      disc(19,-14,1.6,ink); disc(16,-17,1.3,ink);
      disc(21,11,1.5,ink);
      disc(19,15,.95,white);
      c.restore();
    }
    // Titanium cage.
    const bars = 'M-21 -11L-20 6L-10 20H10L20 6L21 -11Q0 -16 -21 -11M-12 -12L-15 6L-8 19M12 -12L15 6L8 19M-4 -13L-4 20M4 -13L4 20M-19 2Q0 6 19 2M-16 10Q0 14 16 10M-10 17H10';
    shape(bars,null,'#050d26',3.4);
    shape(bars,null,'#adcfea',1.5);
    shape('M-21 -11Q0 -17 21 -11M-18 2Q0 5 18 2M-4 -10V17',null,'#ffffff',1.1);
    line(-8,28,8,28,white,1.9);
    c.restore();
  }

  function catcher(x,y,tilt,closed) {
    c.save(); c.translate(x,y); c.rotate(tilt);
    shape('M-21 -3Q-18 -20 -20 -26L-10 -30Q16 -28 27 -11Q34 3 18 19L-3 26L-20 16L-30 9L-29 -5Z',band(-24,-21,23,14,'#effaff','#eefbff','#6186af'),ink,3.3);
    shape('M-17 0L-14 -23Q-2 -28 14 -15L19 -5L17 7L2 13Z','#162748',ink,1);
    shape('M-11 -20L5 -17L17 -8L14 3L7 6L-6 0Z','#52698d',ink,1.2);
    for(let j=0;j<4;j++){
      line(-14+j*6,-19+j*1.4,-10+j*6,0+j*1.1,'#98aec2',1.3);
      line(-12+j*2,-18+j*5,6+j*3,-13+j*5,'#afc5da',1.3);
    }
    shape('M-22 8L-24 -3L-18 -17L-13 -22L-10 -2L4 9L14 1L18 -5L23 -4L18 10L-2 21Z',closed?'#da352e':'#b6d3e8',ink,1.5);
    shape('M-20 8L-14 0L7 17L-2 21Z','#f0432a');
    shape('M-30 -5L-25 -10L-14 -6L-7 12L-15 22L-31 10Z',white,ink,1.7);
    line(-28,-1,-13,11,ink,4);
    line(-27,6,-15,15,'#f4472d',2.8);
    for(let i=0;i<6;i++) {
      let a=-1.75+i*.41;
      line(cos(a)*23,sin(a)*24,cos(a)*26,sin(a)*27,ink,1.5);
    }
    if (closed) oval(-1,-8,7.2,6.5,'#040822',white,1);
    c.restore();
  }

  function blocker(x,y,tilt) {
    c.save(); c.translate(x,y); c.rotate(tilt);
    shape('M-21 -25Q-9 -29 18 -26L20 24L-18 29Q-23 11 -21 -25Z',fade(-26,24,'#fff','#b7d1ef','#ecfbff'),ink,3);
    shape('M-18 -19L14 -21L16 -13L-17 -5Z',ink);
    shape('M-15 -1L14 -11L9 -3L-14 7Z','#ff5735');
    shape('M-17 10L13 -1L6 8L-16 17Z','#192e53');
    line(-16,24,14,20,'#77abca',3);
    line(-19,-22,-17,18,white,2.2);
    c.restore();
  }

  function goalieStick(p) {
    const hx=p.bx, hy=p.by;
    const tx=p.tx, ty=p.ty;
    const ang = Math.atan2(ty-hy,tx-hx);
    const len = hypot(ty-hy,tx-hx);
    c.save(); c.translate(hx,hy); c.rotate(ang);
    rect(-93,-3.6,110,7.2,ink);
    rect(-92,-1.8,88,3.5,'#a8c7d7');
    rect(-96,-5,14,10,ink);
    rect(-78,-3.4,16,6.8,'#ff4a24');
    path([5,-6,20,-10,len,-8,len,7,22,8], white, ink, 2);
    path([22,0,30,-8,len-9,-4,40,-3,25,4],ink);
    path([25,4,53,-4,42,2,26,6],'#ff5d27');
    rect(len-21,-7,9,13,ink);
    c.restore();
    c.save(); c.translate(tx,ty); c.rotate(p.tilt*.4);
    shape('M-7 -5Q-6 4 2 5L80 5Q87 2 85 -7L77 -10Q52 -8 8 -11Z',ink,ink,1.7);
    shape('M-4 -5L77 -8L83 -6L79 0L5 1Z','#264067');
    line(8,-9,73,-8,'#759abd',1.4);
    for(let i=0;i<9;i++) line(i*7+17,-7,i*7+12,3,'#061330',2.2);
    path([61,-7,73,-8,69,4,57,4],white);
    c.restore();
  }

  const ROUNDS = 5;
  const LAUNCH = .075, HIT = .408, CLEAR = 1.04;
  let elapsed = 0, sway = 0, results = [], points = 0, best = 0;
  let animation = null, complete = false, particles = [];
  let focus = null, oldFocus = null, pointer = null;
  let message = '', messageEnd = 0, hovering = false;
  let paused = false, drawable = false, raf = 0, last = null, muted = true, round = 0;
  let aimPlan = [], sawHint = false;

  function pose(t, shot = null, blend = 0) {
    const q = t * (reduce.matches ? .74 : 1);
    const slide = sin(q);
    let x = 67*slide + 9*sin(q*2.24);
    const pressure = (shot ? shot.index : results.length) / 4;
    const delta = shot ? shot.x-x : 0;
    const dir = delta<0 ? -1 : 1;
    const chase = clamp(delta/136,-1,1);
    const dive = blend * chase;
    const low = shot ? ease((shot.y+123)/120) * blend : 0;
    x += dive * (8+pressure*15);
    const tilt = cos(q)*.042 + dive*.16;
    const h = 3.5*sin(q*2.4) + low*23 - blend*7;
    const motion = Math.abs(cos(q));
    const lean = 9*cos(q) + dive*15;
    const cy = -136+h;
    const maskY = cy - 73 + blend*4 + sin(t*3)*1.6;
    const legA = -42+4*sin(q) - low*13 - Math.max(0,dive)*11;
    const legB = 42+4*sin(q) + low*13 - Math.min(0,dive)*11;
    const step = cos(q);
    const b = dir<0 ? blend : 0;
    const g = dir>0 ? blend : 0;
    const reachX = shot ? shot.x - x : 0;
    const reachY = shot ? shot.y - 23 : 0;
    const bx = mix(-81+lean*.6+8*sin(t*2.4), clamp(reachX,-104+lean*.3,-60), b*(.35+.24*pressure));
    const by = mix(-107+h+8*cos(t*3.4), clamp(reachY,-184,-72+h/2), b*(.36+.26*pressure));
    const gx = mix(93+lean*.4+7*sin(t*3), clamp(reachX,59,104+lean*.4), g*(.35+.27*pressure));
    const gy = mix(-151+h+12*cos(t*2.75),clamp(reachY,-212,-94+h),g*(.39+.24*pressure));
    const tx = -34 + step*20 + 12*sin(q*1.47) + dive*35;
    const ty = by < -140 ? mix(6,-48,(-140-by)/65) : 5+2*motion;
    return {
      x, tilt, lean, cy, maskY, legA, legB, bx, by, gx, gy, tx, ty,
      la:.105+.105*cos(q*1.1)+low*.34, lb:.105-.105*cos(q*1.1)+low*.34,
      ay:2.4*step, dy:-2.4*step, glove:-.08+.1*sin(t)+dive*.44,
      block:.09+.14*cos(t*2)-dive*.50, close:shot && shot.stop==='glove' && blend>.78
    };
  }

  function saveAt(p, x, y) {
    x -= p.x; y -= 22;
    const at = (u,v,a,b) => ((x-u)/a)**2 + ((y-v)/b)**2 < 1;
    const box = (u,v,angle,x0,x1,y0,y1) => {
      const dx=x-u,dy=y-v;
      const xx=dx*cos(angle)+dy*sin(angle);
      const yy=dy*cos(angle)-dx*sin(angle);
      return xx>x0 && xx<x1 && yy>y0 && yy<y1;
    };
    const shaft = (ax,ay,bx,by,rad) => {
      const tx = bx-ax, ty=by-ay;
      const f = clamp(((x-ax)*tx + (y-ay)*ty)/(tx*tx+ty*ty),0,1);
      return hypot(ax+f*tx-x,ay+f*ty-y) < rad;
    };
    if(at(p.gx,p.gy,34,33)) return 'glove';
    if(box(p.bx,p.by,p.block,-24,26,-31,32)) return 'blocker';
    if(at(p.lean*1.52,p.maskY,30,36)) return 'mask';
    if(box(p.lean,p.cy,p.tilt,-49,49,-65,44) || at(p.lean*.38,p.cy+47,52,28)) return 'chest';
    if(shaft(p.lean-46,p.cy-43,p.bx,p.by,22) || shaft(p.lean+46,p.cy-43,p.gx,p.gy,22)) return 'arm';
    if(box(p.legA,p.ay,-p.la,-30,27,-116,-5) || box(p.legB,p.dy,p.lb,-27,30,-116,-5)) return 'pad';
    if(shaft(p.bx,p.by,p.tx,p.ty,12) || shaft(p.tx,p.ty,p.tx+81,p.ty,11)) return 'stick';
    return '';
  }

  function drawSkater(p) {
    // Render to a small surface, reused upside-down for the reflection.
    c=layer; c.setTransform(1,0,0,1,0,0);
    c.clearRect(0,0,skater.width,skater.height);
    c.setTransform(ratio,0,0,ratio,ratio*177,ratio*292);
    c.lineJoin='round'; c.lineCap='round';
    c.save(); c.translate(p.lean*.38,p.cy+51);
    shape('M-47 -34Q0 -44 47 -34L61 16L19 29L10 16L-9 16L-21 31L-61 16Z',fade(-20,27,'#1c3459','#213d5d','#070e27'),ink,3.3);
    shape('M-42 -7L-18 4L-17 14L-48 12Z','#30547b');
    shape('M13 13L21 3L48 -9L35 17Z','#283e66');
    c.restore();
    arm(-1,p.lean-42,p.cy-41,p.bx,p.by);
    arm(1,p.lean+42,p.cy-41,p.gx,p.gy);
    sweater(p.lean,p.cy,p.tilt);
    pad(-1,p.legA,p.ay,p.la);
    pad(1,p.legB,p.dy,p.lb);
    mask(p.lean*1.52,p.maskY,p.tilt*.6);
    goalieStick(p);
    blocker(p.bx,p.by,p.block);
    catcher(p.gx,p.gy,p.glove,p.close);
    c=ctx;
    c.save(); c.translate(p.x,22);
    glow(0,0,139,20,'#162f65d1','#1d43878f','#245c9900');
    oval(p.legA-4,p.ay,36,3,'#133571c2');
    oval(p.legB+4,p.dy,36,3,'#133571c2');
    // Ice planed off by the skate edge trails the weight shift.
    if(!reduce.matches && !complete){
      const dir=p.ay>=0?1:-1;
      const strength=abs(p.ay)/2.4;
      const edge=dir===1?p.legA-22:p.legB+22;
      for(let j=0;j<13;j++){
        const life=(elapsed*2.95+.077*j)%1;
        const x=edge-dir*life*strength*(23+27*rndMesh(j));
        const y=-sin(life*Math.PI)*(1+7*rndMesh(j+41))*strength+life*5;
        c.globalAlpha=strength*(1-life)*.9;
        line(x,y,x-dir*life*7,y+.25,white,1+1.7*rndMesh(j+11));
      }
      c.globalAlpha=1;
    }
    c.save(); c.translate(0,1); c.scale(1,-.37); c.globalAlpha=.135;
    c.drawImage(skater,-177,-292,354,324);
    c.restore();
    c.drawImage(skater,-177,-292,354,324);
    c.restore();
  }

  function star(x,y,r,col,edge) {
    c.save(); c.translate(x,y); c.scale(r/10,r/10);
    shape('M0 -11L3 -3.2L10.5 -3L5 2L6.5 9.5L0 5.5L-6.5 9.5L-5 2L-10.5 -3L-3 -3.2Z',col,edge,1.2);
    c.restore();
  }

  function setTargets() {
    const side = round%2 ? 1 : -1;
    aimPlan = [
      [side*126,-174,0,0],
      [-side*124,-51,9,10],
      [-side*120,-173,18,15],
      [side*118,-68,15,26],
      [0,-176,132,24]
    ];
    if (round>1) {
      if(round%3>0) [aimPlan[0][1],aimPlan[1][1]]=[aimPlan[1][1],aimPlan[0][1]];
      if(round%3===0) [aimPlan[2][1],aimPlan[3][1]]=[aimPlan[3][1],aimPlan[2][1]];
    }
  }
  function target(index, t) {
    const a = aimPlan[Math.min(index,ROUNDS-1)];
    const q = t*(reduce.matches?.6:1);
    return { x:a[0]+a[2]*sin(q*1.95), y:a[1]+a[3]*sin(q*2.72) };
  }
  function drawTarget(a) {
    const f = reduce.matches ? .35 : elapsed*1.12%1;
    c.save(); c.translate(a.x,a.y);
    glow(0,0,50,50,'#ff4e00aa','#ff822f73','#ffb42400');
    c.save(); c.globalAlpha=.8*(1-f);
    ring(0,0,23+f*13,'#fff5ad',2);
    c.restore();
    disc(0,1,24.5,'#412038');
    disc(0,0,23.2,fade(-23,23,'#fff8a2','#ffb41e','#f55a1e'));
    ring(0,0,20.6,'#fffcce',1.9);
    disc(0,0,16.3,'#4c2841');
    disc(0,0,15.1,fade(-15,15,'#ff8e16','#f14723'));
    star(0,.4,13,'#fffceb','#da5416');
    const q=elapsed*2;
    const x=cos(q)*21,y=sin(q)*21;
    line(x-5,y,x+5,y,'#fff9d6',1.6);
    line(x,y-5,x,y+5,'#fff9d6',1.6);
    c.restore();
  }
  function marker(x,y,distance=17) {
    c.save(); c.translate(x,y);
    for(let i=0;i<4;i++){
      c.rotate(Math.PI/2);
      line(distance-5,0,distance+2,0,ink,4.1);
      line(distance-5,0,distance+2,0,white,2.25);
    }
    ring(0,0,distance-2,'#06173498',3.7);
    ring(0,0,distance-2,white,1.65);
    disc(0,0,3,ink); disc(0,0,1.7,white);
    c.restore();
  }

  function puck(x, y, size, air=0, spin=0) {
    c.save(); c.translate(x,y); c.scale(size,size);
    const v = .34 + air*.44;
    if (air===0) {
      glow(0,5,45,14,'#071837e0','#112b5f86','#11345600');
      oval(0,5,28,8,'#13295081');
      oval(0,16,24,7,'#1a3e6448');
    }
    oval(0,7,26,26*v,ink,ink,1);
    rect(-26, -3,52,10,band(-26,0,26,0,'#193463','#39527a','#10182e','#0b1125','#162140'));
    for(let j=-24;j<25;j+=3){
      const y=v*Math.sqrt(Math.max(0,26*26-j*j));
      line(j,y-2,j-1,y+4,'#8499b934',1.4);
      line(j-1,y-2,j+1,y+4,'#8294b527',1.2);
    }
    oval(0,-3,26,26*v,fade(-18,11,'#4c6790','#0e1831'),'#06142a',1.4);
    oval(0,-3,22,22*v,'#111d34','#61759e',.9);
    c.translate(0,-3); c.scale(1,v); c.rotate(spin);
    crest(0,0,31,'#b3d6e9','#ff7130','#1b3047');
    c.restore();
  }

  function playerStick(t) {
    // Short backswing, then a wrist roll and follow-through.
    const swing = t<0 || t>LAUNCH ? 0 : sin(t/LAUNCH*Math.PI);
    const release=t<0 ? 0 : ease(t/LAUNCH)*(1-ease((t-LAUNCH)/.04));
    const flick = t < LAUNCH ? 0 : out((t-LAUNCH)/.16) * (1-ease((t-.4)/.49));
    const rest = reduce.matches ? 0 : sin(elapsed*1.94)*3.2;
    const aim = animation ? animation.x/G : 0;
    c.save(); c.translate(21+rest + swing*18 + flick*(-24+aim*38),puckY+23+swing*26-flick*85-release*10);
    c.rotate(.012*rest+flick*(-.26+aim*.16));
    c.scale(1-flick*.17,1-flick*.23);
    if(flick<.3) {
      c.save(); c.translate(0,18+flick*64); c.scale(1,-.63);
      shape('M-62 -1Q-39 10 51 9L111 -14L111 2Q73 21 -20 19L-67 13Z','#162d5f33');
      c.restore();
      glow(15,14,113,17,'#172b5e8a','#2142764e','#1d3c7900');
    }
    // Stick shaft runs past the player's right shoulder.
    shape('M64 9L92 -9L365 173L338 223L81 22Z',band(111,12,97,34,'#152244','#1f426d','#0c1a36','#172341'),ink,2.7);
    shape('M88 -4L357 175L348 187L75 9Z','#325c88');
    path([96,2,326,159,310,151,121,23,99,13],'#769bbb');
    path([105,2,131,20,127,27,103,11],'#ebfbff');
    path([119,32,135,18,141,22,124,36],'#1fe7db');
    path([131,41,146,25,150,28,135,44],'#2dfeca');
    path([142,46,155,32,163,36,149,50],'#5faabb');
    path([155,53,174,44,169,52,184,56,167,65,172,57],'#bffff7');
    // Wrapped blade, above the ice just before the shot.
    shape('M-63 -8Q-20 1 54 -10L82 -17Q89 -18 96 -11L112 2L89 20L75 13Q5 22 -61 15Q-71 13 -73 2Q-73 -8 -63 -8Z',fade(-16,18,'#254169','#09132c','#152d4a'),ink,2.7);
    shape('M-65 -5Q-13 3 49 -7L39 13Q-9 18 -61 13Q-68 11 -69 3Q-68 -5 -65 -5Z',fade(-6,15,'#c1d9ed','#edf9f8','#8ca8c2'));
    for(let i=0;i<10;i++){
      const a=-59+i*11, b=.00087*(a+14)*(a+14);
      line(a,-2-b,a-5.8,13-b*.62,'#6e8ca9',1.3);
      line(a+1,-2-b,a-4.8,13-b*.62,white,1.3);
    }
    shape('M44 -5L78 -13L60 -5L72 -5L49 5L56 -2Z','#30f8d2');
    line(72,-12,83,-15,white,1.4);
    line(56,11,78,7,'#234075',1.5);
    // Sculpted glove at the edge of the field of view.
    c.save(); c.translate(187,80); c.rotate(.615); c.scale(1.21,1.21);
    shape('M-20 -20L-13 -45L43 -53L79 -31L106 -31L111 35L38 43L-14 30L-25 11Z','#121f41',ink,4.3);
    shape('M-20 -14L-12 -42Q17 -53 41 -48L44 -35L-9 -19Z','#3166a6',ink,2.2);
    shape('M-25 14L-11 -13L17 -15L24 39L-9 31Z','#03bcbe',ink,3.2);
    for(let j=0;j<4;j++){
      c.save(); c.translate(-15+j*15,-15-j*2);
      shape('M-7 0L1 -13Q7 -18 13 -9L10 20Q0 28 -7 19Z',fade(-17,22,'#4d79b0','#092852','#152246'),ink,2.1);
      line(-1,5,9,5,'#07183a',2.7);
      line(2,-10,8,-11,'#97e6fa',2);
      c.restore();
    }
    c.restore(); c.restore();
  }

  function scorebug() {
    c.save(); c.translate(0,topBoard);
    shape('M-137 -21H139L130 26H-145Z','#05102986');
    shape('M-138 -25H142L132 21H-147Z',fade(-25,21,'#293b72','#0b1435'),'#051535',2.5);
    path([-138,-25,142,-25,141,-23,-138,-23],'#a2daff');
    path([-135,-24,-129,-24,-138,20,-145,20],cold);
    path([56,-24,141,-24,132,20,47,20],fade(-24,20,'#abfff3','#1ef4d2'));
    path([50,-24,53,-24,44,20,41,20],cold);
    text('SHOTS',-105,-.8,12,white);
    for(let i=0;i<ROUNDS;i++) {
      const x=-65+i*22.8, result=results[i];
      const current=results.length===i;
      disc(x,-1,9.9,ink);
      if(result===undefined){
        ring(x,-1,8.6,current?white:'#7594bd',1.75);
        if(current) disc(x,-1,4.2,white);
      } else if(result>0) {
        disc(x,-1,9.6,result===2?gold:cold);
        if(result===2) star(x,-1,7.7,ink);
        else path([x-4.5,-1,x-1,2.75,x+5,-5],null,ink,2.7);
      } else {
        disc(x,-1,9.3,red);
        line(x-3.4,-4.4,x+3.4,2.4,ink,2.4);
        line(x-3.4,2.4,x+3.4,-4.4,ink,2.4);
      }
    }
    const age = animation ? elapsed-animation.time-HIT : 1;
    const size=age<0||reduce.matches ? 31 : 31+5*sin(Math.PI*clamp(age/.22,0,1));
    text(points,79,0,size,ink);
    text('PTS',113,.7,13,ink);
    c.restore();
  }
  function instructions() {
    const point = tip;
    if (complete) {
      c.save(); c.translate(0,point);
      const wave = animation ? out((elapsed-animation.time-HIT-.4)/.23) : 1;
      c.globalAlpha=wave;
      c.scale(.94+wave*.06,.94+wave*.06);
      shape('M-126 -33H136L127 7H-136Z',ink,white,2);
      text(points === 10 ? 'PERFECT 10' : points >= 7 ? 'TOP SHELF' : points >= 4 ? 'NICE SHOTS' : 'ROUND OVER',-36,-12,19.5, white);
      text(points+' / 10',83,-12,20,cold);
      shape('M-127 6H127L119 35H-133Z',cold,ink,2.25);
      text('TAP TO PLAY AGAIN',-40,21,13,ink);
      text('BEST '+best,78,21,13,ink);
      c.restore(); return;
    }
    if(animation) {
      const age=elapsed-animation.time-HIT;
      if(age<0) return;
      const f=out(age/.14), a=animation;
      c.save(); c.translate(0,point);
      c.globalAlpha=f;
      const scale=reduce.matches?1: .76+f*.24+.14*sin(Math.PI*clamp(age/.25,0,1));
      c.scale(scale,scale);
      const label=a.fiveHole?'FIVE HOLE  +2':a.value===2?'BULLSEYE  +2':a.value===1?'GOAL  +1':a.stop==='post'?'OFF THE POST':a.stop==='wide'?'WIDE':a.stop==='mask'?'MASK SAVE':a.stop==='glove'?'GLOVE SAVE':'SAVED';
      shape('M-100 -23H110L99 21H-111Z',ink,white,2);
      text(label,0,.1,23,a.value===2?gold:a.value===1?cold:'#ffac9d');
      c.restore(); return;
    }
    if(messageEnd>elapsed){
      text(message,-2,point,16,ink);
      return;
    }
    if(!sawHint || results.length===0) {
      c.save(); c.translate(-3,point);
      text('TAP THE NET TO SHOOT',0,-6,17,ink);
      star(-46,15,9,gold,'#9e4823');
      text('2 POINTS',8,16,13,'#19335c');
      c.restore();
    } else {
      const hint=results.length===4?'FINAL SHOT':results.length===1?'BETWEEN THE PADS  +2':'SHOT '+(results.length+1)+' OF 5';
      text(hint,-2,point,16,ink);
    }
  }

  function splinters(x,y,count,colors,power=1,up=0) {
    if (reduce.matches) return;
    for(let i=0;i<count;i++) {
      const a = Math.random()*TAU, v = (70+Math.random()*175)*power;
      particles.push({
        x,y,u:cos(a)*v,v:sin(a)*v-up,size:1.5+Math.random()*3.9,
        born:elapsed,life:.25+Math.random()*.52,
        color:colors[Math.floor(Math.random()*colors.length)]
      });
    }
  }
  function particlesNow(){
    const live=[];
    for(const p of particles){
      const t=elapsed-p.born, left=1-t/p.life;
      if(left<=0) continue;
      live.push(p);
      const x=p.x+p.u*t,y=p.y+p.v*t+222*t*t;
      c.globalAlpha=Math.min(1,left*2);
      line(x,y,x-p.u*.023,y-(p.v+444*t)*.023,p.color,p.size*left+.45);
    }
    c.globalAlpha=1;
    particles=live;
  }

  // A wrist shot uses short flight time and a perspective scale change.
  // For the rebound we use a separate arc curving toward the near boards.
  function flight(a, t) {
    const u=clamp((t-LAUNCH)/(HIT-LAUNCH),0,1);
    const z=1 - (1-u) / (1+1.25*u);
    return {x:mix(-31,a.x,z),y:mix(puckY,a.y,z)-28*z*(1-z),s:mix(1,.345,z)};
  }
  function shotPath(a, t) {
    if(t<LAUNCH) { puck(-31,puckY,1); return; }
    if(t<HIT){
      const f=flight(a,t);
      const u=(t-LAUNCH)/(HIT-LAUNCH);
      const sh=mix(puckY,3,1-(1-u)/(1+1.25*u));
      glow(f.x,sh,31*f.s,9*f.s,'#15295780','#18486700');
      if(!reduce.matches){
        const tail=flight(a,t-.095);
        const dx=f.x-tail.x,dy=f.y-tail.y,d=hypot(dx,dy);
        if(d>2) {
          c.save(); c.translate(f.x,f.y); c.rotate(Math.atan2(-dy,-dx));
          const w=16*f.s;
          path([0,-w,d*.94,-w*.15,d,0,d*.73,w*.54,0,w],band(0,0,d,0,'#1582ffdb','#42c2ffac','#64d6ff00'));
          path([0,-w*.56,d*.51,-w*.45,d,0,d*.48,w*.24,0,w*.61],band(0,0,d,0,'#fff','#e3ffffe8','#f4ffff00'));
          for(const s of [-1,1]) {
            const v=s*w*(1.26+s*.11);
            path([d*.1,v,d*.21,v*1.14,d*.91,v*.7],band(0,0,d,0,'#eaffff','#75dfffac','#64d6ff00'));
          }
          c.restore();
        }
      }
      puck(f.x,f.y,f.s,u,12*u);
    } else {
      const d=t-HIT;
      if(a.value) {
        const j=out(d/.095);
        const y=a.y-7*j,x=a.x*(1-.095*j);
        const dy=Math.max(0,d-.095);
        const drop=dy*dy*546;
        const reach=Math.min(-18,y+drop);
        const ix=x - Math.sign(x)*dy*36;
        if(d<.4) {
          c.save(); c.globalAlpha=.73*(1-d/.4);
          ring(ix,reach,11+28*d,white,2);
          c.restore();
        }
        puck(ix,reach,.3,.72,9*dy);
      } else if(a.stop!=='glove') {
        const f=clamp(d/.6,0,1);
        const x=a.x+(a.x>=0?1:-1)*(95+abs(a.x))*f;
        const y=a.y-49*Math.sin(Math.PI*f)+f*f*(bottom-a.y);
        puck(x,y,.345+f*.7,.9-f*.9,-14*f);
      }
    }
  }

  function lighting(a,age) {
    if(!reduce.matches) {
      for (const [x,y,t] of sparkle) {
        const k = (elapsed*.32 + t) % 1;
        if(k<.04) {
          const g=1-k/.04;
          glow(x,y,10*g,10*g,'#f2ffff','#93ebff93','#7ad3ff00');
          line(x-5*g,y,x+5*g,y,'#fff',g*1.2);
        }
      }
    }
    if(a && age>0 && age<.77) {
      const f=1-age/.77;
      if (a.value) {
        c.save(); c.globalCompositeOperation='lighter'; c.globalAlpha=reduce.matches?.35:f;
        glow(0,-243,111,64,'#ff303c','#ff1b4266','#ff263e00');
        glow(0,-243,48,36,'#ffefbc','#ff103aa3','#ff263e00');
        rect(-9,-249,18,14,'#ff2020');
        glow(0,0,130,50,'#fa50388e','#ff4d3845','#f81a0700');
        c.restore();
      }
      if (age<.18) {
        c.save(); c.globalAlpha=(1-age/.18)*.74;
        glow(a.x,a.y,46,46,'#ffffffff','#8adfff6b','#a8eaff00');
        ring(a.x,a.y,12+age*182,white,3.4-12*age);
        c.restore();
      }
    }
  }

  function update(dt) {
    elapsed+=dt;
    if(complete) return;
    if (!animation) {
      sway += dt*(1.68 + results.length*.33 + .065*Math.min(5,round));
      return;
    }
    const a=animation, t=elapsed-a.time;
    if (t>=LAUNCH && !a.struck) {
      a.struck=true;
      splinters(-31,puckY,16,['#fff','#eaffff','#75bcdf'],.69,55);
      sfx('shot');
    }
    if(t>=HIT && !a.landed) {
      a.landed = true;
      results.push(a.value);
      points+=a.value;
      best=Math.max(best,points);
      sawHint=true;
      if(a.value===2) splinters(a.x,a.y,50,['#f47922','#fff19a',gold,'#fff'],1.2,45);
      else if(a.value) splinters(a.x,a.y,34,['#38ffeb','#fff','#63dfff'],.83,44);
      else splinters(a.x,a.y,14,['#fff','#c7f2ff','#6bc8ff'],.59,15);
      sfx(a.value?'goal':a.stop==='post'?'post':'save');
      const result=a.value?'Goal for '+count(a.value,'point')+'.':a.stop==='wide'?'Wide.':a.stop==='post'?'Hit the post.':'Saved.';
      announce(result+' '+count(points,'point')+', '+count(ROUNDS-results.length,'shot')+' left.');
      if(results.length===ROUNDS) {
        parent.postMessage({type:'slop:score',score:points},'*');
      }
    }
    if (t>=HIT+.43 && results.length===ROUNDS && !complete) {
      complete=true;
      announce('Finished with '+points+' of 10 points. Press Space or tap to play again.');
    }
    if(t>=CLEAR && !complete) {
      animation = null; sway=a.end;
      if(oldFocus && focus===oldFocus) hovering=true;
    }
  }

  function render(withHud=true) {
    c=ctx;
    c.setTransform(scale,0,0,scale,scale*X,scale*base);
    c.lineJoin='round'; c.lineCap='round';
    const a=animation,t=a?elapsed-a.time:-1;
    const age=t-HIT;
    const anim = !!a && age<1.3;
    c.save();
    if(anim && !reduce.matches){
      const punch=out(t/.45)*(1-ease((t-.43)/.42));
      const kick=age>0?Math.max(0,1-age/.15):0;
      c.translate(-a.x*.036*punch+kick*3*sin(age*165),6*punch+3*kick*cos(age*128));
      c.scale(1+.063*punch,1+.063*punch);
    }
    c.drawImage(sheet,-X,-base,W,height);
    if(withHud && !complete && (!a || !a.landed)) drawTarget(a?a.bonus:target(results.length,elapsed));
    if (anim && age>=0 && a.value) shotPath(a,t);
    const lunge=anim?ease((t-.048)/(.36))*(1-ease((age-.13)/.52)):0;
    const pos=a?mix(a.origin,a.end,ease(t/HIT)):sway;
    const who=pose(pos,a,lunge);
    drawSkater(who);
    lighting(a,age);
    playerStick(t);
    if(!a || t>CLEAR) puck(-31,puckY,1);
    else if(!a.value || age<0) shotPath(a,t);
    particlesNow();
    if(withHud && !a && (hovering||pointer) && focus && inside(focus.x,focus.y,0)) marker(focus.x,focus.y);
    if(withHud && anim && t<HIT) {
      c.save(); c.globalAlpha=.72*(1-t/HIT); marker(a.x,a.y,17+22*t); c.restore();
    }
    c.restore();
    if(withHud){ scorebug(); instructions(); }
  }

  // Faint arena noise, ice contact and score lamp. No remote audio.
  let audio=null, volume=null, noise=null;
  function enableSound() {
    if(muted || !window.AudioContext) return;
    try {
      if(!audio){
        audio = new AudioContext();
        volume = audio.createGain();
        volume.gain.value=.44;
        volume.connect(audio.destination);
        noise=audio.createBuffer(1, Math.floor(audio.sampleRate*.82),audio.sampleRate);
        const data=noise.getChannelData(0);
        for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
      }
      if(audio.state==='suspended') audio.resume().catch(()=>{});
    } catch { muted=true; }
  }
  function sfx(name) {
    if(muted || !audio || audio.state!=='running' || paused || document.hidden) return;
    const start=audio.currentTime;
    function impact(hz,end,amp,duration,delay=0,kind='sine'){
      const sound=audio.createOscillator(), env=audio.createGain();
      sound.type=kind;
      sound.frequency.setValueAtTime(hz,start+delay);
      sound.frequency.exponentialRampToValueAtTime(end,start+delay+duration);
      env.gain.setValueAtTime(amp,start+delay);
      env.gain.exponentialRampToValueAtTime(.0003,start+delay+duration);
      sound.connect(env);env.connect(volume);sound.start(start+delay);sound.stop(start+delay+duration);
    }
    function hiss(cut,amp,duration,rise=.003) {
      const fx=audio.createBufferSource(), env=audio.createGain(), filter=audio.createBiquadFilter();
      fx.buffer=noise;
      filter.type='bandpass'; filter.frequency.value=cut;
      env.gain.setValueAtTime(.0001,start);
      env.gain.linearRampToValueAtTime(amp,start+rise);
      env.gain.exponentialRampToValueAtTime(.0001,start+duration);
      fx.connect(filter);filter.connect(env);env.connect(volume);
      fx.start(start); fx.stop(start+duration);
    }
    if(name==='shot') {
      hiss(3700,.79,.093); impact(860,131,.52,.095); hiss(970,.31,.23,.062);
    } else if(name==='goal') {
      hiss(2460,.37,.134);hiss(1160,.53,.79,.28);
      impact(173,170,.17,.67,.052,'sawtooth');
      impact(175,173,.12,.68,.055,'sawtooth');
    } else if(name==='post') {
      impact(1630,1573,.45,.39); impact(2983,2721,.12,.202);
    } else {
      hiss(1600,.42,.17); impact(198,55,.5,.16);
    }
  }

  function announce(s) { status.textContent=s; }
  function count(n, noun) { return n+' '+noun+(n===1?'':'s'); }
  function inside(x,y,extra) { return abs(x)<=G+extra && y>=-H-extra && y<=extra; }
  function restart(next=false) {
    if(next) round++;
    focus=oldFocus=pointer=null; particles=[];
    animation=null; results=[]; points=0; complete=false;
    elapsed=0; sway=round%2?-.4:.4;
    messageEnd=0; hovering=false;
    setTargets(); announce('Five shots. Aim at a gap in the net.');
  }
  function fire(x,y) {
    if(!drawable||paused||document.hidden) return;
    enableSound();
    if(complete) { restart(true); return; }
    if(animation) return;
    if(!inside(x,y,55)){
      message='AIM INSIDE THE RED POSTS';
      messageEnd=elapsed+1.07; announce('Aim inside the red posts.');
      return;
    }
    if(results.length===0) parent.postMessage({type:'slop:play'},'*');
    const index=results.length;
    const a={x,y,index,origin:sway,end:sway+.115+index*.026,time:elapsed,
      bonus:target(index,elapsed),stop:'',value:0,landed:false,struck:false};
    const p=pose(a.end,a,1);
    if(!inside(x,y,9)) a.stop='wide';
    else if(abs(x)>G-7 || y<-H+7 || y>1) a.stop='post';
    else a.stop=saveAt(p,x,y);
    a.fiveHole=!a.stop && abs(x-p.x)<=22 && y>-36;
    if(!a.stop) a.value=a.fiveHole || hypot(a.bonus.x-x,a.bonus.y-y)<=25?2:1;
    animation=a; messageEnd=0; hovering=false;
  }

  function toPoint(e) {
    const box=canvas.getBoundingClientRect();
    return {x:(e.clientX-box.left)*W/box.width-X,y:(e.clientY-box.top)*height/box.height-base};
  }
  function validTap(e) {
    if(!pointer || e.pointerId!==pointer.id) return false;
    const d=hypot(e.clientX-pointer.x,e.clientY-pointer.y);
    if(d>(e.pointerType==='touch'?16:10)) { pointer=null; focus=null; return false; }
    return true;
  }
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0 || !event.isPrimary || paused) return;
    enableSound();
    canvas.focus({preventScroll:true});
    pointer={id:event.pointerId,x:event.clientX,y:event.clientY};
    focus=toPoint(event);
    if (canvas.setPointerCapture) {
      try { canvas.setPointerCapture(event.pointerId); } catch { /* Released during frame switching. */ }
    }
  });
  canvas.addEventListener('pointermove',event=>{
    if(paused) return;
    if(event.pointerType==='mouse') hovering=true;
    if(pointer && !validTap(event)) return;
    focus=toPoint(event);
  });
  canvas.addEventListener('pointerup',event=>{
    if(!validTap(event)) return;
    pointer=null;
    const end=toPoint(event);
    fire(end.x,end.y);
  });
  function cancelPointer(){ pointer=null; hovering=false; focus=null; }
  canvas.addEventListener('pointercancel',cancelPointer);
  canvas.addEventListener('lostpointercapture',()=>{ pointer=null; });
  canvas.addEventListener('pointerleave',()=>{ if(!pointer) hovering=false; });
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  window.addEventListener('blur',cancelPointer);
  window.addEventListener('keydown',event=>{
    if(event.ctrlKey||event.altKey||event.metaKey||paused) return;
    const axes = {ArrowLeft:[-1,0],KeyA:[-1,0],ArrowRight:[1,0],KeyD:[1,0],ArrowUp:[0,-1],KeyW:[0,-1],ArrowDown:[0,1],KeyS:[0,1]};
    if(axes[event.code]){
      event.preventDefault();
      const axis=axes[event.code];
      const pt=oldFocus || {x:0,y:-H/2};
      const step=event.shiftKey?5:16;
      focus=oldFocus={x:clamp(pt.x+step*axis[0],-G+11,G-11),y:clamp(pt.y+step*axis[1],-H+11,-11)};
      hovering=true;
    } else if(event.code==='Space'||event.code==='Enter'){
      event.preventDefault();
      if(event.repeat) return;
      const pt=oldFocus || {x:0,y:-H/2};
      fire(pt.x,pt.y);
    }
  });

  function frame(time) {
    raf=0;
    if(!drawable||paused||document.hidden) return;
    const dt=last===null?0:clamp((time-last)/1000,0,.062);
    last=time;
    update(dt);
    render();
    raf=requestAnimationFrame(frame);
  }
  function activity(){
    last=null; cancelPointer();
    if(volume) volume.gain.value=(muted||!drawable||paused||document.hidden)?0:.44;
    if(!drawable||paused||document.hidden) {
      if(raf) cancelAnimationFrame(raf);
      raf=0;
    } else if(!raf) raf=requestAnimationFrame(frame);
  }
  window.addEventListener('message',event=>{
    if(event.source!==parent || !event.data) return;
    const msg=event.data;
    if(msg.type==='slop:pause') { paused=!!msg.paused; activity(); }
    if(msg.type==='slop:restart') { restart(true); if(drawable) render(); }
    if(msg.type==='slop:mute') {
      muted=!!msg.muted;
      if(volume) volume.gain.value=(muted||!drawable||paused||document.hidden)?0:.44;
    }
  });
  document.addEventListener('visibilitychange',activity);
  function resize() {
    const box=canvas.getBoundingClientRect();
    const w=box.width, h=box.height;
    if (w<12 || h<16) { drawable=false; activity(); return; }
    const dpr=Math.min(2.25,devicePixelRatio||1,1152/w,2304/h);
    const width=Math.round(w*dpr),size=Math.round(h*dpr);
    if(drawable && canvas.width===width && canvas.height===size) return;
    drawable=true;
    canvas.width=width; canvas.height=size;
    scale=canvas.width/W;
    height=canvas.height/scale;
    base=height*.436+H/2;
    bottom=height-base;
    const margin=Math.min(58*W/w,base-H-94);
    topBoard=Math.max(margin+34,height*.155)-base;
    tip=clamp(.663*height-base,81,136);
    puckY=Math.max(tip+57,.766*height-base);
    ratio=clamp(Math.ceil(scale*2)/2,1.5,3);
    skater.width=Math.ceil(354*ratio); skater.height=Math.ceil(324*ratio);
    drawSheet();
    render();
    activity();
  }
  window.addEventListener('resize',resize);
  if(window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
  restart(); resize();
  parent.postMessage({type:'slop:ready'},'*');
})();
