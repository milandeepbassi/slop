/* Nova Swarm — original layered ship, beetle and effect sprites.
   Draw the parts once so the same art can animate on small phone GPUs. */
const swarmArt = (() => {
  'use strict';
  const TAU = Math.PI*2;
  const atlas = {};
  function paint(id, w, h, fn, resolution = 3) {
    const paper = document.createElement('canvas');
    paper.width = Math.round(w * resolution);
    paper.height = Math.round(h * resolution);
    const c = paper.getContext('2d');
    c.scale(resolution, resolution);
    c.translate(w/2, h/2);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    function p(d, fill, line = '', width = 1) {
      const shape = new Path2D(d);
      if (fill) { c.fillStyle = fill; c.fill(shape); }
      if (line) { c.lineWidth = width; c.strokeStyle = line; c.stroke(shape); }
    }
    function dot(x, y, r, fill, ry=r) {
      c.fillStyle = fill;
      c.beginPath(); c.ellipse(x,y,r,ry,0,0,TAU); c.fill();
    }
    function grad(x, y, X, Y, ...colors) {
      const g = c.createLinearGradient(x,y,X,Y);
      colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
      return g;
    }
    function glow(x,y,r,color,a=1,ry=r) {
      c.save();
      c.translate(x,y); c.scale(1,ry/r);
      const g = c.createRadialGradient(0,0,0,0,0,r);
      g.addColorStop(0,color+'e0');
      g.addColorStop(.29,color+'82');
      g.addColorStop(.62,color+'28');
      g.addColorStop(1,color+'00');
      c.globalAlpha=a;
      dot(0,0,r,g);
      c.restore();
    }
    function both(cb) {
      c.save(); cb(); c.scale(-1,1); cb(); c.restore();
    }
    fn({c,p,dot,grad,glow,both});
    atlas[id]={paper,w,h};
  }

  // The Kestrel. Each armored vane has separate facets, strakes and thruster vents.
  paint('pilot',102,98, ({c,p,dot,grad,glow,both}) => {
    const ink = '#0c1435', shadow = '#263570', highlight = '#fffdf7';
    const steel = grad(0,-24,0,28,'#f8fff2','#daebff','#9db7f3','#6477ce','#96afff');
    const gold = grad(10,0,35,15,'#e8442e','#ff990e','#ffe68b','#f68d22');
    glow(0,9,41,'#099dff',.6);
    both(()=>{
      p('M5 -12 L26 5 L39 8 L41 2 L45 10 L46 27 L36 25 L25 31 L10 25 L8 19 Z',ink,'#0f1338',2);
      p('M6 -9 L37 8 L44 22 L32 19 L13 23 Z',shadow,'#8ae6ff',.8);
      p('M20 13 L41 15 L44 24 L33 22 L27 25 L18 19 Z','#0b1d44');
      p('M33 20 L40 21 L40 23 L36 22 Z','#c4f8ff');
      p('M5 5 L20 19 L24 32 L20 32 L17 29 L11 29 L6 19 Z','#596dd1',ink,1.5);
      p('M10 10 L17 15 L22 25 L18 26 L11 21 Z',steel);
      p('M10 12 L16 18 L17 27 L13 23 Z','#14d7ff');
      p('M6 1 L13 5 L15 13 L12 25 L9 25 L8 32 L2 32 Z',ink,'#82caff',.65);
      p('M6 14 L12 17 L10 25 L7 26 L5 29 L3 24 Z','#385395');
      p('M5 24 L10 24 L8 29 L4 29 Z','#e0f8ff');
      p('M3 5 L22 -7 L27 -1 L34 12 L26 10 L13 16 L7 13 Z','#1d2a66',ink,2);
      // Swept outer wings.
      p('M8 -19 Q18 -8 27 1 L37 9 L40 0 L45 12 L46 25 L37 19 L22 16 L7 6 Z',steel,ink,1.8);
      p('M9 -17 Q23 -.5 38 10 L41 6 L43.5 13 L28 10 L13 2 Z',highlight);
      p('M8 -15 L13 -9 L26 6 L42 16 L29 13 L13 9 Z',gold);
      p('M15 -7 L26 5 L38 13 L29 7 Z','#fff5aa');
      p('M15 3 L29 13 L43 18 L33 16 L23 15 L14 12 Z',shadow);
      p('M39 0 L41 -7 L43 1 L45 13 L43 18 L41 15 Z','#283766',ink,1);
      p('M41 -6 L42 1 L43 9 L41 7 Z','#d0faff');
      dot(41,-5,1.05,'#80ffff');
      // Accelerator nacelles.
      p('M15 -20 L19 -16 L22 -6 L26 3 L28 17 L27 26 L25 30 L19 30 L15 24 L15 9 L10 1 Z','#18234e',ink,1.8);
      p('M16 -20 L19 -15 L21 -4 L24 4 L25 19 L23 25 L18 23 L16 10 L12 1 Z',steel);
      p('M16 -19 L19 -13 L21 -2 L24 8 L21 6 L19 0 L14 -2 Z','#fffefa');
      p('M16 -14 L17 -11 L18 -3 L16 -6 Z','#f58e29');
      p('M16 -2 L22 6 L24 19 L21 19 L19 11 Z','#152a56');
      p('M18 3 L21 9 L22 15 L20 12 Z','#32f6fc');
      p('M17 14 L19 19 L23 20 L25 16 L25 23 L22 26 L19 24 Z',gold);
      p('M18 24 L27 23 L26 28 L19 28 Z','#3f5493');
      p('M19 27 L26 26 L26 30 L19 30 Z','#172449');
      p('M18.5 29 L26 28.5 L25 31 L20 31 Z','#64dfff');
      p('M20 29.5 L25 29 L25 30.7 L20 31 Z','#fff');
      glow(22,31,7.4,'#00b4ff',.76,3.4);
    });
    // Hull and canopy.
    p('M0 -42 L5 -33 L7 -21 L14 -3 L12 13 L6 25 L5 32 L-5 32 L-6 25 L-12 13 L-14 -3 L-7 -21 L-5 -33 Z',steel,ink,2);
    both(()=>{
      p('M0 -41 L3 -33 L5 -20 L11 -4 L7 7 L2 16 L0 9 Z','#faffff');
      p('M2 -35 L4 -31 L7 -18 L12 -6 L11 5 L8 -1 L5 -13 Z','#91b6f4');
      p('M5 -21 L8 -13 L8 -8 L6 -15 Z','#ffaf39');
      p('M4 6 L12 -2 L11 12 L5 24 L2 27 Z','#587adf');
      p('M8 5 L10 2 L8 13 L4 19 L4 16 Z','#fff');
      p('M2 16 L5 21 L4 27 L0 28 Z','#ec7434');
    });
    p('M0 -21 C4 -18 7 -9 7 -1 L5 9 L0 16 L-5 9 L-7 -1 C-7 -9 -4 -18 0 -21 Z',grad(0,-20,0,14,'#263d81','#193460','#07193a'),ink,1.2);
    p('M0 -18 Q4 -15 5 -6 Q7 5 0 11 Q-7 5 -5 -6 Q-4 -15 0 -18 Z',grad(-4,-11,4,7,'#c9ffff','#00cdff','#2077f5','#242a8a','#4a278b'));
    p('M0 -17 Q-5 -9 -4 -3 L-2 -7 L1 -13 Z','#fff');
    p('M4 -7 Q6 5 0 10 L2 3 Z','#7291e7');
    p('M-5 23 L5 23 L5 29 L-5 29 Z','#183061');
    p('M-6 28 L6 28 L6 33 L-6 33 Z',ink,'#5370bd',.7);
    p('M-5 30 L5 30 L4 33 L-4 33 Z','#21eaff');
    p('M-3 30 L3 30 L3 32 L-3 32 Z','#fff');
    glow(0,32,12,'#14eaff',.9,6);
    dot(0,-39,.85,'#fff');
  });
  paint('thrust',32,72, ({p,glow,grad})=>{
    glow(0,-24,14,'#006cff',.9,31);
    p('M-5 -34 Q-6 -18 0 28 Q7 -18 5 -34 Z',grad(0,-38,0,26,'#daffff','#11f8ff','#346bfb','#6d3afa00'));
    p('M-4 -35 L-2 -20 L0 -9 L3 -23 L4 -35 Z',grad(0,-35,0,-10,'#fff','#deffff','#45ffff00'));
    glow(0,-31,12,'#35dfff',.75,8);
    p('M-3 -35 L0 -20 L3 -35 Z','#fff');
  });
  // Small symbiotic wingmen appear as the gun is upgraded.
  paint('drone',26,30, ({p,glow,dot})=>{
    glow(0,0,12,'#1ecbff');
    p('M0 -9 L8 5 L3 3 L0 7 L-3 3 L-8 5 Z','#e7feff','#12204f',1.5);
    p('M0 -6 L3 2 L0 5 L-3 2 Z','#15428e');
    dot(0,0,1.9,'#00efff'); dot(0,-1,.9,'#fff');
  });

  // Alien shells. Separate wing pieces have their pivots on the inner edge.
  const armor=[
    ['#ffdef6','#ff599e','#da116a','#6e1465','#2a0d42','#ffbe43','#fff8a5'],
    ['#ffedff','#ee8eff','#9b31ec','#572092','#220f42','#4cfff7','#efffff'],
    ['#fffeb0','#ffb523','#fa561c','#963036','#3a1038','#fc397c','#ffddac']
  ];
  for(let i=0;i<armor.length;i++){
    const [spec,hue,mid,dark,ink,iris,white] = armor[i];
    paint('wing'+i,66,64,({p,glow,grad,dot})=>{
      const shell=grad(5,-13,21,15,spec,hue,mid,dark);
      if(i===1){
        p('M0 -1 L14 -11 L28 -19 L26 -5 L22 2 L13 8 L6 19 L3 3 Z',shell,ink,2);
        p('M4 1 Q15 -8 26 -16 L21 -6 L13 -1 Z',spec);
        p('M7 3 L20 -3 L25 -10 L22 1 L11 7 Z',mid);
        p('M12 7 L20 3 L13 10 L8 15 Z',hue);
        p('M9 -1 L19 -6 L15 -2 L9 2 Z',iris);
      } else if(i===2){
        p('M0 -3 L9 -13 L12 -20 L18 -14 L23 -4 L20 -4 L26 6 L19 6 L18 14 L14 8 L10 18 L2 8 Z',shell,ink,2);
        p('M8 -9 L12 -17 L17 -12 L21 -6 L12 -10 L5 -5 Z',spec);
        p('M1 3 L9 -6 L17 -3 L23 4 L17 1 L11 1 L9 8 L6 13 Z',mid);
        p('M9 8 L13 2 L17 2 L17 8 L13 5 L11 13 Z',dark);
        dot(13,-6,2,iris);dot(13,-7,.95,white);
      } else {
        p('M1 -7 Q11 -8 20 -17 Q27 -8 22 4 L25 13 L15 10 L7 16 L0 7 Z',shell,ink,2);
        p('M1 -4 Q14 -8 20 -14 Q23 -11 22 -7 L16 -8 L10 -4 Z',spec);
        p('M5 -3 L16 -6 L22 -4 L20 1 L16 -2 L10 2 Z',hue);
        p('M9 4 L19 1 L22 10 L15 7 L6 13 Z',dark);
        p('M15 -1 L19 1 L14 4 L10 3 Z',iris);
        p('M19 5 L21 9 L17 8 Z',hue);
      }
      glow(11,1,6,iris,.52);
    });
    paint('bug'+i,58,62, ({p,grad,glow,dot,both})=>{
      const shell=grad(0,-21,0,17,spec,hue,mid,dark);
      both(()=>{
        p('M5 -7 L13 -18 L12 -24 L17 -17 L11 -4 Z',ink,ink,1);
        p('M8 -8 L14 -18 L15 -17 L11 -8 Z',hue);
        p('M5 6 L14 8 L15 14 L9 22 L11 15 L6 12 Z',hue,ink,1.8);
        p('M10 11 L12 10 L13 14 L10 18 Z',spec);
        p('M1 10 L7 13 L4 20 L0 24 Z',dark,ink,1.2);
      });
      p('M0 -21 L8 -13 L13 -5 L12 6 L6 15 L0 18 L-6 15 L-12 6 L-13 -5 L-8 -13 Z',shell,ink,1.9);
      p('M0 -18 L6 -10 L12 -4 L2 -10 L-6 -8 Z',spec);
      p('M0 -12 L9 -4 L0 -6 L-9 -4 Z',mid);
      p('M-11 -3 Q0 -9 11 -3 L10 6 L4 12 L-4 12 L-10 6 Z',ink);
      both(()=>{
        p('M3 13 L10 8 L6 15 L2 16 Z',hue);
        p('M4 13 L8 11 L6 14 Z',spec);
      });
      if(i===1){
        both(()=>{
          p('M1 3 L9 -1 Q9 8 3 7 Z',iris);
          p('M3 3 L8 1 L5 4 Z',white);
          glow(5,3,5.5,iris,.4);
        });
      }else{
        glow(0,3,11,iris,.74);
        dot(0,3,i===2?7.3:6.3,iris);
        dot(0,2,4.1,white);
        dot(0,3,1.7,ink,3.7);
        dot(-1,1,1,'#fff');
      }
      dot(-1,-13,1.2,'#fff');
    });
  }
  // The queen. Ivory rib cage, glass eye, split crest and articulated hooked wings.
  paint('crown',160,156,({p,grad,glow,both,dot})=>{
    glow(0,-3,75,'#ff236b',.56);
    const ink='#230c39', bone=grad(0,-50,0,48,'#fff6d3','#ffc69f','#fe4873','#7b1759');
    const shell=grad(-40,-30,28,38,'#d13f98','#780d5b','#400f58','#ff3159');
    both(()=>{
      p('M3 -12 L8 -42 L22 -57 L20 -28 L42 -50 L39 -14 L28 -1 Z',shell,ink,3);
      p('M9 -20 L11 -40 L19 -52 L17 -32 Z','#ff5f90');
      p('M19 -21 L39 -45 L24 -12 Z','#ff9d87');
      p('M24 -23 L39 -45 L35 -30 Z','#ffe7ac');
      p('M20 -3 L44 -22 L52 -33 L55 -9 L40 6 L49 16 L39 31 L33 22 L28 32 Z','#aa186b',ink,2.8);
      p('M23 -1 L46 -20 L50 -25 L47 -12 L31 2 Z','#ff6f69');
      p('M30 -4 L49 -22 L44 -12 Z','#ffccd5');
      p('M19 9 L47 13 L44 32 L29 52 L32 37 L26 29 L17 43 L9 30 Z',bone,ink,3);
      p('M32 14 L42 16 L39 29 L31 45 L34 32 L25 23 Z','#f28aba');
      p('M34 19 L39 19 L34 32 Z','#fffada');
      p('M6 24 L20 41 L13 53 L4 59 L8 41 L3 36 Z',bone,ink,2.4);
    });
    p('M0 -48 L23 -27 L36 -12 L29 17 L14 35 L0 40 L-14 35 L-29 17 L-36 -12 L-23 -27 Z',shell,ink,3);
    p('M0 -45 L10 -23 L0 -31 L-10 -24 Z','#f26692');
    both(()=>{
      p('M0 -32 L24 -25 L34 -12 L26 -16 L10 -22 L0 -19 Z',bone,ink,2);
      p('M10 -25 L24 -24 L31 -15 L21 -20 Z','#fffad0');
      p('M19 13 L32 4 L26 21 L15 28 L5 25 Z',bone,ink,2);
      p('M13 24 L28 10 L24 19 Z','#ffffda');
    });
    p('M-5 -35 L0 -43 L5 -35 L0 -26 Z','#ffb347',ink,1.4);
    p('M-3 -35 L0 -41 L2 -34 L0 -31 Z','#fff');
    dot(0,1,24,ink);
    dot(0,1,21.6,'#670950');
    dot(0,1,18.8,'#2b1338');
    dot(0,1,17.5,'#ff7c2b');
    dot(0,1,14,'#ffda3c');
    dot(0,1,10.7,'#fff6b6');
    glow(0,0,38,'#ff7b12',.78);
  });
  paint('queenEye',44,50,({p,dot,glow})=>{
    p('M0 -14 Q12 0 0 16 Q-12 0 0 -14 Z','#340a40','#fff0b4',1.4);
    dot(-3,-6,2.8,'#fff');
    dot(0,-3,1.1,'#fff');
    glow(0,11,6,'#ff895d',.66);
  });
  paint('carapace',215,178,({p,dot,grad,glow})=>{
    const ink='#1b0e38';
    const pink=grad(0,-50,0,44,'#ffc98a','#ff387c','#cc1f66','#681660','#ffa95e');
    const gold=grad(10,-12,70,12,'#ff5174','#f73d85','#ff8b76','#ffce9e','#fff7a9');
    p('M0 -13 Q29 -37 36 -55 L47 -40 L68 -47 L87 -68 L83 -32 L73 -17 L92 -21 L75 10 L61 19 L69 32 L44 36 L39 54 L27 36 L9 47 L1 15 Z',pink,ink,3);
    p('M3 -11 Q30 -39 35 -48 L41 -38 L34 -28 L21 -18 Z','#ffb990');
    p('M16 -12 L48 -37 L67 -43 L83 -59 L75 -36 L48 -22 L30 -11 Z',gold,ink,2);
    p('M25 -15 L54 -35 L67 -40 L79 -53 L74 -44 L63 -36 L49 -30 Z','#fff2cc');
    p('M11 -3 L39 -16 L73 -30 L67 -17 L46 -7 L34 -7 L24 4 Z','#77174d',ink,2);
    p('M43 -12 L71 -28 L62 -18 L52 -13 Z','#ff677b');
    p('M29 5 L54 -10 L86 -18 L70 8 L60 15 L49 11 L29 28 L14 14 Z',gold,ink,2);
    p('M35 3 L54 -7 L82 -15 L61 -5 L53 -4 L45 6 Z','#fff5d7');
    p('M59 9 L75 -6 L68 5 Z','#ed3d6b');
    p('M16 15 L34 6 L52 12 L64 29 L42 26 L34 33 L25 22 L12 32 Z',pink,ink,1.8);
    p('M29 15 L35 12 L49 16 L54 22 L42 18 Z','#ffcc9d');
    p('M16 19 L20 16 L32 31 L24 28 L15 38 Z','#ffbb9c');
    p('M15 28 L24 28 L36 40 L47 56 L26 44 L15 46 L9 39 Z',gold,ink,2);
    dot(14,1,15,ink);dot(14,1,12,'#cb2465');dot(14,1,8,'#301341');
    dot(14,1,6,'#ffab48'); dot(14,1,4,'#fffce5');
    glow(14,1,18,'#fb6124',.8);
  });
  // The three queens change color as the sectors advance. Tint the baked
  // armor, leaving the aiming eye, reticle and outgoing fire unaltered.
  for(const id of ['crown','carapace']){
    const {paper,w,h}=atlas[id];
    const source=paper.getContext('2d').getImageData(0,0,paper.width,paper.height);
    for(let sector=1;sector<=2;sector++){
      const copy=document.createElement('canvas');
      copy.width=paper.width;copy.height=paper.height;
      const ctx=copy.getContext('2d');
      const img=ctx.createImageData(source);
      img.data.set(source.data);
      const data=img.data;
      for(let k=0;k<data.length;k+=4) {
        if(data[k+3]===0)continue;
        const r=data[k],g=data[k+1],b=data[k+2];
        if(sector===1) {
          data[k]=b*.45+g*.26+r*.1;
          data[k+1]=r*.85+g*.3;
          data[k+2]=b*.95+r*.22;
        } else {
          data[k]=r*.97+g*.27;
          data[k+1]=b*.54+g*.44+Math.max(0,r-b)*.49;
          data[k+2]=g*.25+b*.39;
        }
      }
      ctx.putImageData(img,0,0);
      atlas[id+sector]={paper:copy,w,h};
    }
  }
  // Ordnance and pickups.
  for(const [name,color,light] of [['plasma','#009dff','#3ff7ff'],['nova','#971cff','#edacff']]){
    paint(name,24,62,({p,grad,glow,dot})=>{
      glow(0,0,11,color,.98,29);
      p('M0 -23 L3 -16 L1.2 3 L0 23 L-2 6 L-3 -16 Z',grad(0,-22,0,22,light,color,color+'00'));
      p('M0 -20 L1.35 -14 L0 7 L-1.35 -14 Z','#fff');
      dot(0,-15,1.7,'#fff',4);
    },2);
  }
  paint('danger',38,56,({p,grad,glow,dot})=>{
    glow(0,6,18,'#ff304f',.92);
    p('M-5 4 L-2 -8 L0 -25 L5 5 Z',grad(0,-25,0,8,'#f5004400','#ff3856','#ff9f00'));
    dot(0,7,6.7,'#a50942',7);
    dot(0,7,5.8,'#ff6200',6.1);
    dot(0,7,4.5,'#ffdf31',4.8);
    dot(0,7,3.2,'#fff',3.7);
  },2);
  for(const [name,color,ink] of [['gun','#ffdb45','#b54b0d'],['heal','#ff6ca8','#c6024f'],['guard','#56fbff','#0975c6']]){
    paint(name,58,58,({p,grad,glow,dot})=>{
      glow(0,0,29,color,.9);
      p('M0 -15 L13 -7.5 L13 7.5 L0 15 L-13 7.5 L-13 -7.5 Z',grad(0,-16,6,16,ink,'#160f42',ink),color,1.8);
      p('M-10 -8 L0 -13 L9 -9',null,'#fffdd7',1.15);
      if(name==='heal'){
        p('M-7 -2 L-2 -2 L-2 -7 L2 -7 L2 -2 L7 -2 L7 2 L2 2 L2 7 L-2 7 L-2 2 L-7 2 Z','#fff');
      } else if(name==='gun'){
        p('M1 -10 L-7 2 L-1 2 L-3 11 L7 -3 L1 -3 L4 -10 Z',color);
        p('M1 -8 L-3 0 L-.5 -1 Z','#fff');
      } else {
        p('M0 -8 L7 -4 L6 3 L0 9 L-6 3 L-7 -4 Z',color);
        p('M0 -5 L4 -3 L4 1 L0 5 Z',ink);
      }
    });
  }
  for(const [name,color] of [['blue','#28e3ff'],['amber','#ffaa44'],['pink','#ff3f83'],['purple','#bb78ff'],['white','#ffffff']]){
    paint(name,64,64,({glow})=>glow(0,0,32,color),1.25);
  }
  paint('life',26,24,({p,grad,dot})=>{
    p('M0 -5 C-5 -13 -15 -5 -8 2 L0 9 L8 2 C15 -5 5 -13 0 -5 Z',grad(0,-7,0,9,'#ff97b9','#fe315f','#dd1447'),'#ffccdf',1.1);
    dot(-5,-4,1.65,'#ffebfd',1.15);
  });
  paint('empty',26,24,({p})=>{
    p('M0 -5 C-5 -13 -15 -5 -8 2 L0 9 L8 2 C15 -5 5 -13 0 -5 Z','#19103488','#ffffff66',1.4);
  });
  return atlas;
})();

