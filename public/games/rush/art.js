// Sunset Rush. Original low-resolution scene, sprites and bitmap type.
const SunsetArt = (() => {
  'use strict';
  const W = 240, X = W / 2, focal = 17;
  const {floor, round, ceil, sin, cos, min, max, abs, sqrt} = Math;
  const clamp = (n, a=0, b=1) => max(a, min(b, n));
  const mod = (x,n) => ((x%n)+n)%n;
  const rng = seed => () => (seed = (Math.imul(1664525,seed)+1013904223)>>>0) / 4294967296;
  const rand = (r, min, max) => floor(min+r()*(max-min+1));
  const color = n => '#' + n.toString(16).padStart(6,'0');
  const mix = (a,b,t) => {
    const f = clamp(t);
    const c = n => round(((a>>n)&255)*(1-f)+((b>>n)&255)*f);
    return color((c(16)<<16)|(c(8)<<8)|c(0));
  };
  const grad = (stops, x) => {
    for (let i=1; i<stops.length; i++) {
      const [a,c]=stops[i-1],[b,d]=stops[i];
      if(x<=b) return mix(c,d,(x-a)/(b-a));
    }
    return color(stops[stops.length-1][1]);
  };
  function surface(w,h,paint) {
    const c = document.createElement('canvas');
    c.width=w; c.height=h;
    const g=c.getContext('2d');
    g.imageSmoothingEnabled=false;
    if(paint) paint(g,w,h);
    return c;
  }
  // Opaque road strips are rasterized in a reusable RGBA buffer. This avoids
  // thousands of canvas state changes and draw calls on each animation frame.
  const pixelsByColor=Object.create(null);
  const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0]===1;
  function pixel(c) {
    if(typeof c==='number') return c;
    if(pixelsByColor[c]!==undefined)return pixelsByColor[c];
    const col=parseInt(c.slice(1,7),16);
    const a=c.length>7?parseInt(c.slice(7,9),16):255;
    return pixelsByColor[c]=littleEndian?(a<<24)|((col&255)<<16)|(col&65280)|(col>>16):((col<<8)|a);
  }
  function raster(h,top) {
    const layer=surface(W,h);
    const ctx=layer.getContext('2d');
    const data=ctx.createImageData(W,h);
    const scan=new Uint32Array(data.data.buffer);
    return {
      scan,top,h,
      draw(target){
        ctx.putImageData(data,0,0);
        target.drawImage(layer,0,top);
        scan.fill(0);
      }
    };
  }
  function rect(g,c,x,y,w=1,h=1) {
    if(g.scan) {
      const x0=round(x),x1=min(W,x0+round(w)),lo=max(x0,0);
      const y0=round(y)-g.top,y1=min(g.h,y0+round(h));
      if(x1<=lo || y1<=0 || y0>=y1)return;
      const color=pixel(c);
      for(let j=max(y0,0);j<y1;j++){
        const off=j*W;
        if(x1-lo<6)for(let i=lo;i<x1;i++)g.scan[off+i]=color;
        else g.scan.fill(color,off+lo,off+x1);
      }
      return;
    }
    g.fillStyle=c;
    g.fillRect(round(x),round(y),round(w),round(h));
  }
  function line(g,c,x,y,X,Y,b=1) {
    x=round(x);y=round(y);X=round(X);Y=round(Y);
    g.fillStyle=c;
    const dx=abs(X-x),dy=-abs(Y-y),ix=x<X?1:-1,iy=y<Y?1:-1;
    let e=dx+dy;
    for(;;){
      g.fillRect(x,y,b,b);
      if(x===X&&y===Y) break;
      const p=e*2;
      if(p>=dy){e+=dy;x+=ix}
      if(p<=dx){e+=dx;y+=iy}
    }
  }
  // Crisp scanlines even on engines that antialias fill paths.
  function poly(g,c,...pts) {
    let a=Infinity,b=-Infinity;
    for(let i=1;i<pts.length;i+=2){a=min(a,pts[i]);b=max(b,pts[i])}
    g.fillStyle=c;
    for(let y=ceil(a);y<=floor(b);y++){
      const xs=[];
      for(let i=0,j=pts.length-2;i<pts.length;j=i,i+=2){
        const u=pts[i+1],v=pts[j+1];
        if((y>=u&&y<v)||(y>=v&&y<u)) xs.push(round(pts[i]+(pts[j]-pts[i])*(y-u)/(v-u)));
      }
      xs.sort((u,v)=>u-v);
      for(let i=0;i+1<xs.length;i+=2) g.fillRect(xs[i],y,xs[i+1]-xs[i]+1,1);
    }
  }
  function oval(g,c,x,y,rx,ry=rx) {
    g.fillStyle=c;
    for(let j=-floor(ry);j<=floor(ry);j++){
      const k=round(rx*sqrt(1-(j/(ry+.15))**2));
      g.fillRect(round(x)-k,round(y)+j,k*2+1,1);
    }
  }
  function glow(g,c,x,y,r,alpha=1) {
    const gr=g.createRadialGradient(x,y,0,x,y,r);
    gr.addColorStop(0,c);gr.addColorStop(.28,c+'90');gr.addColorStop(1,c+'00');
    g.save();g.globalAlpha*=alpha;g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2);g.restore();
  }
  function stamp(g,im,x,y,w,h) {
    if(w<=0 || h<=0 || x>W || x+w<0 || y>g.canvas.height || y+h<0) return;
    g.drawImage(im,round(x),round(y),round(w),round(h));
  }

  const glyphs={
    '0':'0e11131519110e','1':'040c040404040e','2':'0e11010204081f','3':'1e01010e01011e',
    '4':'02060a121f0202','5':'1f10101e01011e','6':'0608101e11110e','7':'1f010204080808',
    '8':'0e11110e11110e','9':'0e11110f01020c','A':'0e11111f111111','B':'1e11111e11111e',
    'C':'0f10101010100f','D':'1e11111111111e','E':'1f10101e10101f','F':'1f10101e101010',
    'G':'0f10101311110f','H':'1111111f111111','I':'0e04040404040e','J':'0702020212120c',
    'K':'11121418141211','L':'1010101010101f','M':'111b1515111111','N':'11191915131311',
    'O':'0e11111111110e','P':'1e11111e101010','Q':'0e11111115120d','R':'1e11111e141211',
    'S':'0f10100e01011e','T':'1f040404040404','U':'1111111111110e','V':'11111111110a04',
    'W':'1111111515150a','X':'11110a040a1111','Y':'11110a04040404','Z':'1f01020408101f',
    '+':'0004041f040400','/':'01010204081010','!':'04040404040004','-':'0000000e000000',
    '>':'10080402040810','<':'01020408040201','?':'0e110102040004','|':'04040404040404',
  };
  const glyphMap={};
  for(const k of Object.keys(glyphs)) glyphMap[k]=glyphs[k].match(/../g).map(v=>parseInt(v,16));
  function type(g,t,x,y,c='#fff7df',size=1,stroke=0,slant=0,track=1) {
    g.fillStyle=c;
    for(let k=0;k<t.length;k++){
      const glyph=glyphMap[t[k]];
      if(!glyph)continue;
      for(let j=0;j<7;j++){
        const left=round(x+(size*5+track)*k+(6-j)*slant*size);
        let start=-1;
        for(let i=0;i<=5;i++){
          if(glyph[j]&(16>>i)){if(start<0)start=i}
          else if(start>=0){
            g.fillRect(left+size*start,round(y+j*size),(i-start)*size+stroke,size);
            start=-1;
          }
        }
      }
    }
  }
  const label = (g,t,x,y,col='#fff6e4',sz=1,st=0,sl=0,tr=1)=>{
    type(g,t,round(x-((sz*5+tr)*t.length-tr+st+sl*6*sz)*.5),y,col,sz,st,sl,tr);
  };

  // Sun, a few distant vapor trails and bands of sunlit cumulonimbus.
  function skyArt(hz,sunY,R){
    return surface(W,hz+2,(g,w,h)=>{
      const r=rng(414);
      const sky=[[0,0x372568],[.22,0x6544bd],[.4,0xb461cd],[.57,0xfb739c],[.74,0xff9a72],[.89,0xffc36b],[1,0xffd582]];
      for(let y=0;y<h;y++){
        const c=grad(sky,y/h);
        rect(g,c,0,y,w);
        if(y%3===0){
          for(let x=0;x<w;x+=3) if(r()>.72)rect(g,grad(sky,(y-2)/h),x,y);
        }
      }
      glow(g,'#ff994e',X,sunY,R*2.1,.6);
      glow(g,'#ffdf6d',X,sunY,R*1.4,.8);
      const bands=[[0,0xffffca],[.32,0xfff58e],[.64,0xffce60],[1,0xff885a]];
      for(let i=-R;i<=R;i++){
        if(i>44) continue;
        const x=round(sqrt(R*R-i*i));
        const stripe=i===4||i===10||i===16||i===17||i===23||i===24||i===29||i===30||i===31||i===36||i===37||i===38||i===39;
        rect(g,stripe?mix(0xffbb75,0xff826e,i/38):grad(bands,(i+R)/(R*2)),X-x,sunY+i,x*2+1);
      }
      for(let i=0;i<110;i++){
        const x=rand(r,2,w-2),y=rand(r,0,h*.54);
        if((x-X)**2+(y-sunY)**2<(R+5)**2)continue;
        rect(g,r()<.9?'#f6d7ff85':'#fff9e6',x,y);
      }
      for(let i=0;i<3;i++){
        const left=i===0, y=round(h*[.3,.15,.51][i]);
        const x=left?23:W-(i===1?63:31);
        const dx=i===2?14:38;
        for(let j=0;j<dx;j++){
          rect(g,'#ffead956',x-j,y+floor(j*.38),1,1);
          if(j<3)rect(g,'#fff6c5',x-j,y+floor(j*.38));
        }
      }
      function cloudCluster(x,y,w,h,base,shadow,crest,sunlit) {
        const p=Array.from({length:w},()=>0);
        for(let i=0;i<15;i++){
          const c=rand(r,2,w-2),ww=rand(r,4,max(4,w*.22));
          const hh=(.35+.7*r())*h*min(c/(w*.35),(w-c)/(w*.35),1);
          for(let j=max(0,c-ww);j<min(w,c+ww);j++){
            p[j]=max(p[j],round(hh*sqrt(1-(j-c)**2/ww**2)));
          }
        }
        for(let i=0;i<w;i++){
          const n=p[i];
          if(n<1)continue;
          const k=p[i+(x<X?2:-2)]||0;
          rect(g,base,x+i,y-n,1,n);
          rect(g,crest,x+i,y-n,1,max(1,round(n*.18)+max(0,n-k)));
          if(k<n || i%11<7)rect(g,sunlit,x+i,y-n,1,1);
          const m=round(n*.42*(.85+.2*sin(i*.4)));
          if(m)rect(g,shadow,x+i,y-m,1,m);
        }
        for(let i=0;i<15;i++){
          const start=rand(r,1,w-2);
          rect(g,r()<.5?shadow:crest,x+start,y+rand(r,-2,2),rand(r,2,max(4,w*.28)));
        }
      }
      cloudCluster(-22,round(h*.48),85,18,'#d173b8','#a659b0','#ff9da1','#ffbbb0');
      cloudCluster(172,round(h*.36),88,19,'#a463b9','#874cac','#dc7bba','#ffabbe');
      cloudCluster(184,round(h*.42),61,8,'#dc77c0','#b460b9','#ff9cbd','#ffb8c2');
      cloudCluster(-30,round(h*.63),107,24,'#ec7e9f','#c866a0','#ffb587','#ffdd98');
      cloudCluster(159,round(h*.61),115,23,'#e37fa1','#c35bae','#ffb58b','#ffe69b');
      cloudCluster(136,round(h*.74),88,10,'#ff907e','#ef798c','#ffb77f','#ffdd99');
      cloudCluster(2,round(h*.75),77,14,'#ff9378','#f27887','#ffc088','#ffe595');
      for(const [x,y,w] of [[47,.565,25],[68,.55,11],[55,.68,38],[168,.475,34],[156,.487,7],[144,.526,39],[194,.712,31],[137,.757,37],[71,.795,29],[159,.65,10],[38,.712,39]]){
        rect(g,'#fff0aa',x,y*h,w);
        rect(g,'#ffb28c',x+2,y*h+1,w-7);
      }
    });
  }

  // When the coast turns, neon towers and the rising moon come into view.
  // Regenerate this backdrop on resize only. Individual light windows stay
  // warm against the cooler facades.
  function nightSky(hz) {
    return surface(W,hz+2,(g,w,h)=>{
      const r=rng(1879), moonY=round(h*.645), R=round(min(34,h*.18));
      const sky=[[0,0x101537],[.28,0x282260],[.54,0x4436a6],[.73,0x7753cd],[.9,0xc568c0],[1,0xff89ab]];
      for(let j=0;j<h;j++)rect(g,grad(sky,j/h),0,j,w);
      glow(g,'#a88cff',X,moonY,R*2.64,.64);
      glow(g,'#c8c9ff',X,moonY,R*1.55,.68);
      for(let i=0;i<265;i++){
        const x=rand(r,0,W),y=rand(r,0,h*.86);
        rect(g,r()<.3?'#efdef7':'#b0cef782',x,y);
      }
      const pale=[[0,0xfafff8],[.45,0xe1f5ff],[1,0xa4bcff]];
      for(let i=-R;i<=R;i++){
        const x=round(sqrt(R*R-i*i));
        rect(g,grad(pale,(i+R)/(R*2)),X-x,moonY+i,x*2+1);
      }
      for(let i=0;i<16;i++){
        const a=r()*Math.PI*2,radius=(.4+r()*.45)*R;
        const x=X+sin(a)*radius,y=moonY+cos(a)*radius;
        oval(g,'#758be723',x,y,rand(r,1,4),rand(r,1,3));
      }
      for(let i=0;i<30;i++){
        const x=rand(r,-5,W),y=rand(r,h*.35,h*.86);
        if(abs(X-x)<45&&y<h*.72)continue;
        rect(g,r()>.6?'#be85e4c2':'#9775e1bf',x,y,rand(r,10,45));
        rect(g,'#8760ce7a',x+2,y+1,rand(r,6,51));
      }
      for(let i=0;i<3;i++){
        const x=27+i*76,y=round(h*[.39,.22,.31][i]);
        for(let n=0;n<32;n++)rect(g,'#a895e6a3',x+n,y-floor(n*.36));
        rect(g,'#fffdea',x,y,3);
      }
    });
  }
  function afterDark(im) {
    return surface(im.width,im.height,(g,w,h)=>{
      g.drawImage(im,0,0);
      const data=g.getImageData(0,0,w,h);
      const a=data.data;
      for(let p=0;p<a.length;p+=4){
        const R=a[p],G=a[p+1],B=a[p+2];
        const lit=R>224&&G>152;
        a[p]=lit?95+G*.65:R*.51;
        a[p+1]=lit?G+48:G*.59;
        a[p+2]=lit?B+131:B*1.05;
      }
      g.putImageData(data,0,0);
    });
  }

  function skyline(hz){
    return surface(W+100,hz,(g,w,h)=>{
      const r=rng(2244);
      for(let layer=0;layer<2;layer++){
        let p=10;
        for(let x=0;x<w;x++){
          p=clamp(p+(r()-.5)*3,4,18);
          const H=round(2+(p*(1-.32*layer)+5*sin(x*.095)+8*abs(sin(x*.03)))*clamp(abs((x-w*.5)/72),.18,1));
          rect(g,layer?'#dd7289':'#f58a7e',x,h-H,1,H);
        }
      }
      for(let layer=0;layer<2;layer++){
        for(let x=-3;x<w;){
          const bw=rand(r,3,10),H=round(rand(r,6,40)*clamp(abs((x-w*.5)/94),.22,1));
          const c=(layer?['#b84f8e','#9f4889','#af5685']:['#c76086','#de7086'])[floor(r()*(layer?3:2))];
          rect(g,c,x,h-H,bw,H);
          if(r()>.55)rect(g,c,x+1,h-H-2,bw*.5,2);
          if(r()>.7)rect(g,c,x+2,h-H-5,1,5);
          rect(g,'#ffaa79',x+(x<w/2?bw-1:0),h-H,1,H);
          for(let j=0;j<H/2;j++)rect(g,r()>.8?'#ffe091':'#ec838a',x+rand(r,0,bw-2),h-rand(r,1,H),rand(r,1,2));
          x+=bw+rand(r,0,3);
        }
      }
      const near=[
        [0,24,45,0],[15,12,71,1],[29,24,58,2],[46,16,87,0],[68,18,64,1],[81,8,44,0],
        [100,12,34,2],[111,9,41,3],[126,13,20,2],[135,12,29,0],[147,8,14,1],
        [191,10,18,1],[200,12,26,3],[215,10,38,2],[224,11,55,1],[237,19,44,0],
        [256,14,79,3],[267,22,69,2],[283,18,98,1],[298,29,84,0],[321,17,45,1]
      ];
      function tower(x,bw,H,style,front=false){
        const right=x>w*.5;
        const top=h-H;
        const bright=right?x:x+bw-1;
        const fade=front?0:clamp((83-abs(x-w*.5))/90,0,.8);
        const wall=mix(front?0x402271:0x552871,0xc6558c,fade);
        const edge=mix(front?0x853880:0x944282,0xff926c,fade);
        const stripe=mix(0x70328d,0xf5848a,fade);
        const split=right?x+4:x+bw-4;
        rect(g,wall,x,top,bw,H);rect(g,edge,right?x:split,top,4,H);
        rect(g,'#ffa66a',bright,top,1,H);
        if(style===1 || style===3){
          rect(g,wall,x+2,top-5,bw-4,5);
          rect(g,edge,x+3,top-7,bw-6,2);
          rect(g,wall,x+floor(bw/2),top-14,1,8);
          rect(g,'#ffbbb0',x+bw/2,top-15);
        }
        if(style===0){
          rect(g,wall,x+3,top-2,bw/2,2);
          rect(g,'#fdb174',x,top,bw);
        }
        if(style===2)rect(g,'#ffa281',x,top+2,bw);
        for(let y=top+3;y<h-1;y+=style===3?5:3){
          if(style===1 || style===3)rect(g,stripe,x+1,y,bw-2);
          if(style===2)rect(g,edge,x+floor(bw*.25),y,1,3);
          for(let i=x+1;i<x+bw-2;i+=3){
            if(r()<.47)continue;
            rect(g,['#ffbc78','#f28397','#ffdd8b','#bf79be','#fe8ea4','#d85594'][floor(r()*6)],i,y,style===3?2:1,style===2?2:1);
          }
        }
        if(style===1)rect(g,front?'#6af3ee':'#ec79b2',right?x+5:x+bw-6,top,1,H);
        if(style===3){
          rect(g,'#fa57ae',x+(right?2:bw-3),top-4,1,H*.85);
          rect(g,'#ffcb94',x+1,top+4,bw-2);
        }
      }
      for(const [x,bw,H,j] of near)tower(x,bw,H,j);
      for(let x=0;x<w;){
        const bw=rand(r,7,21),H=round(rand(r,16,46)*clamp((abs(x-w/2)-32)/73,.09,1));
        if(H>=6)tower(x,bw,H,rand(r,0,3),true);
        x+=bw+rand(r,-3,1);
      }
      rect(g,'#75448d',0,h-2,w,2);
      for(let i=0;i<200;i++)rect(g,r()>.48?'#ffbd7a':'#ff8297',rand(r,0,w),h-2);
      glow(g,'#ffa255',w*.5,h,52,.55);
    });
  }

  // A pool of roadside elements. The same projection is used for every lane
  // marker, post, rival and palm, so they move together at the horizon.
  function palm(seed,lean,side) {
    return surface(152,236,(g,w,h)=>{
      const r=rng(seed), ink='#211442',shade='#382064', edge='#97417a';
      const x0=76+lean,y0=53;
      for(let y=y0;y<h;y++){
        const t=(y-y0)/(h-y0),x=round(76+lean*(1-t)**2),b=round(2+3*t);
        rect(g,ink,x-b,y,2*b+1);
        rect(g,shade,x-b+1,y,b*.62);
        if(y%6!==0)rect(g,edge,x-b,y);
        if(y%7===1)rect(g,shade,x-b-1,y,b*1.7);
      }
      function frond(ax,ay,bx,by,L,key){
        let ox=x0,oy=y0;
        const dark=key%3===1?'#35205a':ink;
        const sign=ax>0?1:-1;
        for(let i=1;i<=L;i++){
          const t=i/L,u=1-t;
          const x=x0+2*t*u*ax+t*t*bx,y=y0+2*t*u*ay+t*t*by;
          const depth=sin(t*2.91),d=depth*rand(r,6,18)*(L>31?1:.73);
          const dx=sign*(3+2*t),dy=by<0?abs(by)*.09:0;
          if(i%2 && r()>.08){
            const c=i%6===1?shade:dark;
            line(g,c,x,y,x+dx,y+d+dy,abs(i-L)>6?2:1);
            line(g,dark,x,y,x+dx+1,y+d*.77);
          }
          if(r()>.32)line(g,key%4===0?shade:dark,x,y,x+sign*d*.35,y-d*.41);
          line(g,dark,ox,oy,x,y,i<L*.7?3:2);
          if(i<L*.35)line(g,shade,ox,oy-1,x,y-1);
          if(sign===-side && i%5<3)rect(g,'#ab4d85',x,y-1);
          ox=x;oy=y;
        }
      }
      frond(18,-36,35,-30,35,1);
      frond(-22,-36,-50,-27,42,2);
      frond(-38,-29,-65,-5,56,4);
      frond(15,-29,58,-22,48,6);
      frond(-39,-14,-56,17,45,5);
      frond(42,-18,69,8,57,3);
      frond(-23,-6,-35,32,32,3);
      frond(26,-15,45,26,45,2);
      frond(15,-4,13,30,30,5);
      frond(-12,-24,-15,-38,25,8);
      oval(g,ink,x0,y0+6,7,6);
      for(let i=0;i<5;i++)oval(g,i%2?'#612663':'#452457',x0-7+rand(r,1,12),y0+rand(r,5,12),2,2);
    });
  }
  function streetlight(side){
    return surface(176,247,(g,w,h)=>{
      const x=w/2,dx=-side;
      line(g,'#33205c',x-1,28,x-1,h,4);
      line(g,'#fc8e87',x+2*dx,28,x+2*dx,h);
      line(g,'#251446',x-1,29,x+dx*19-1,11,4);
      line(g,'#271843',x+dx*19-1,11,x+dx*54-1,11,3);
      line(g,'#663284',x,53,x+dx*25,13,2);
      line(g,'#ff977f',x+dx*19,11,x+dx*54,11);
      rect(g,'#29153f',x+dx*56-15,9,31,8);
      rect(g,'#ff7d80',x+dx*56-13,16,27,3);
      rect(g,'#fff0a3',x+dx*56-10,16,21,2);
      glow(g,'#ffc371',x+dx*56,17,32,.58);
      rect(g,'#281336',x-5,h-38,12,38);
      rect(g,'#ff6b8c',x-5,h-37,12,4);
      rect(g,'#ffd16c',x-5,h-27,12,5);
    });
  }
  function roadsideSign(side,sea=false){
    return surface(146,153,(g,w,h)=>{
      const edge=sea?'#66ffea':'#ff82c8';
      const pole=side<0?94:47;
      rect(g,'#22183b',pole-3,22,9,131);
      rect(g,'#a54680',pole,22,2,131);
      rect(g,'#221942',21,18,103,52);rect(g,'#55206c',22,19,101,50);
      rect(g,edge,25,22,95,42);rect(g,'#261844',27,24,91,38);
      if(!sea){
        // Neon double chevron on the inside of the corner
        for(let i=0;i<3;i++){
          const x=50+i*22;
          line(g,'#fe52a5',x,30,x-11*side,41,5);line(g,'#fe52a5',x-11*side,41,x,52,5);
          line(g,'#ffd68e',x,30,x-11*side,41,3);line(g,'#ffd68e',x-11*side,41,x,52,3);
        }
      } else {
        label(g,'COAST',72,30,'#8afdef',2,1,.16,3);
        rect(g,'#ff897f',37,51,48,2);rect(g,'#ffb1ae',37,55,40);
        line(g,'#fff6be',90,54,108,54,2);
        line(g,'#fff6be',108,54,102,49,2);
        line(g,'#fff6be',108,54,102,59,2);
      }
      glow(g,edge,71,39,55,.16);
    });
  }
  function makeRoadAssets() {
    return [-1,1].map(side=>[
      palm(8821,8*side,side),palm(47,-18*side,side),palm(32,-9*side,side),
      streetlight(side),roadsideSign(side),roadsideSign(side,true)
    ]);
  }

  // The player coupe. The backlight, louvers and roof follow the turn while
  // the exhaust and contact patches stay at the tire line.
  function sportsCar(yaw){
    return surface(108,54,g=>{
      const dark='#180f2c',red='#ff293e',hot='#ff6246',shade='#af153c',deep='#661039';
      rect(g,dark,8,33,16,19);rect(g,dark,84,33,16,19);
      rect(g,'#392043',9,47,13,2);rect(g,'#392043',86,47,13,2);
      for(const x of [10,16,20,86,91,96])rect(g,'#0c1022',x,41,2,10);
      const u=yaw;
      poly(g,dark,7,26,14,18,28+u,5,35+u,3,73+u,3,80+u,5,94,18,100,26,99,44,86,48,21,48,8,44);
      poly(g,hot,11,22,26+u,8,32+u,5,75+u,5,81+u,7,96,22,74,29,31,30);
      rect(g,'#ffd1a2',34+u,4,40);
      rect(g,'#ffb56d',30+u,5,46);
      poly(g,red,15,21,30+u,7,78+u,7,94,21,54,33);
      poly(g,'#470f37',20,22,31+u,7,76+u,7,88,22);
      poly(g,'#2b183b',22,21,33+u,8,75+u,8,86,21);
      poly(g,'#664082',27,17,34+u,8,74+u,8,82,17);
      poly(g,'#a75e8c',35+u,8,50+u,8,43,11,32+u,11);
      poly(g,'#f59d98',37+u,8,45+u,8,42+u,9,36+u,10);
      poly(g,'#ce7795',64+u,8,74+u,8,79+u,14,73+u,14);
      for(let i=0;i<4;i++){
        const a=round(u*(1-i*.22)), x=31-2*i;
        rect(g,'#221332',x+a,11+i*3,108-2*x,2);
        rect(g,i<1?'#bc6e97':'#773969',x+a+1,10+i*3,106-2*x);
      }
      for(const side of [-1,1]){
        const q=n=>side<0?n:107-n;
        const half=(c,...a)=>poly(g,c,...a.map((x,i)=>i%2?x:q(x)));
        const b=(c,x,y,w,h=1)=>rect(g,c,side<0?x:108-x-w,y,w,h);
        const l=(c,x,y,xx,yy)=>line(g,c,q(x),y,q(xx),yy);
        const turn=-u*side;
        // Body, wing mirrors and C pillars
        half(red,5,26,14,18,21,16,29+turn,7,26+turn,15,34,25,24,42,7,41);
        half('#ff9449',10,23,18,16,23,16,29+turn,9,27+turn,15,18,23);
        half(shade,10,26,26+turn,15,25,22,18,33);
        l('#ffc480',18,16,27+turn,9);
        l('#ff5260',26+turn,13,35+turn,6);
        l('#ffe7b3',30+turn,6,37+turn,4);
        b(dark,3,15,10,5);b(dark,9,19,7,2);
        b('#fc384c',3,15,8,3);b('#ff9663',4,15,6);
        b('#ed2942',11,18,6);
      }
      poly(g,red,5,26,13,19,94,19,102,26,100,41,6,41);
      rect(g,'#ff945c',16,19,76);rect(g,'#ff4151',19,20,70,2);
      rect(g,shade,21,21,66,2);
      // Floating rear wing with a thin amber edge
      rect(g,dark,20,18,5,6);rect(g,dark,83,18,5,6);
      rect(g,deep,10,16,88,3);rect(g,red,9,15,90,2);
      rect(g,'#ffaf62',10,15,88);rect(g,'#ffc997',16,15,21);
      rect(g,'#ff7847',13,17,81);rect(g,'#fff4c8',9,15,3);
      for(const x of [9,96]){rect(g,'#ef2139',x,14,3,5);rect(g,'#ff985a',x,14,3)}
      rect(g,'#ff8852',10,23,88);
      rect(g,'#ffc977',12,24,84);
      rect(g,'#fc4352',10,25,88);
      rect(g,'#5c1036',8,26,92,12);
      rect(g,dark,11,27,86,10);
      for(let i=0;i<3;i++)rect(g,'#451a38',34,28+i*3,40,1);
      rect(g,'#ffc286',50,30,8);rect(g,'#ffd3a2',52,31,4);
      for(const side of [-1,1]){
        const mirror=x=>side<0?x:107-x;
        const half=(c,...a)=>poly(g,c,...a.map((x,i)=>i%2?x:mirror(x)));
        const b=(c,x,y,w,h=1)=>rect(g,c,side<0?x:108-x-w,y,w,h);
        half('#ff3851',5,25,10,23,13,24,9,39,7,41);
        half('#ff713e',5,26,12,23,26,23,11,25,8,33,6,33);
        b('#ffb571',7,26,2,4);b('#ffedce',9,24,7);
        b('#f53f56',9,28,2,7);b('#ff7a56',10,29,1,4);
        for(const x of [17,28]){
          oval(g,'#951334',mirror(x),31,5,5);
          oval(g,'#fb2040',mirror(x),31,4,4);
          oval(g,'#ff824a',mirror(x),31,3,3);
          oval(g,'#ffdb70',mirror(x),31,2,2);
          rect(g,'#fffcdd',mirror(x)-1,30,3,2);
          glow(g,'#ff4d29',mirror(x),31,9,.37);
        }
      }
      poly(g,deep,6,37,101,37,100,44,96,46,11,46,7,44);
      poly(g,red,6,37,101,37,99,42,88,43,19,43,8,42);
      rect(g,'#ff6453',8,37,91);
      rect(g,'#ff9370',10,38,88);
      rect(g,'#ef233f',9,39,90,2);
      rect(g,'#27112d',36,37,36,11);
      rect(g,'#650f32',37,37,34,2);
      rect(g,'#fc3645',40,37,28);
      rect(g,'#101025',18,44,72,4);
      rect(g,'#2f1d3c',31,47,46,2);
      rect(g,dark,44,37,20,9);
      rect(g,'#d7bcaa',45,38,18,7);rect(g,'#fff1ca',46,38,16,6);
      // 3x5 custom number plate
      ['110010100110101','101010101000101','110010100100111','101010100010101','101011101100101'].forEach((row,y)=>{
        for(let i=0;i<row.length;i++)if(row[i]==='1')rect(g,'#432149',47+i,39+y);
      });
      for(const x of [19,26,81,88]){
        oval(g,'#816a80',x,45,3,2);rect(g,'#f9a38c',x-2,43,4);
        oval(g,'#1c1328',x,45,2,1);rect(g,'#e45754',x-1,46,2);
      }
      for(const x of [13,17,31,35,73,77,91,95])rect(g,deep,x,40,2,3);
      rect(g,'#9d1539',11,43,5);rect(g,'#9d1539',92,43,5);
    });
  }
  function rival(id){
    const colors=[
      ['#e46237','#ffa532','#ffe079','#fffab1'],
      ['#14568b','#1d98d2','#47edef','#bcfff0'],
      ['#653170','#b56fd8','#ec98f9','#ffd6f6'],
      ['#77678c','#ac9dbe','#eae3ed','#ffffd8'],
      ['#204479','#3769d6','#55b3ff','#8deafb']
    ][id];
    const [deep,base,light,shine]=colors,dark='#211539';
    return surface(54,38,g=>{
      const boxy=id===2||id===3;
      const y=boxy?2:8;
      rect(g,dark,5,24,9,13);rect(g,dark,40,24,9,13);
      poly(g,dark,3,21,8,16,10,y+3,14,y,39,y,43,y+4,46,16,50,21,50,33,4,33);
      poly(g,base,4,21,9,17,11,y+3,15,y+1,38,y+1,42,y+3,45,17,49,21,49,31,4,31);
      rect(g,light,13,y+1,27);rect(g,shine,18,y+1,13);
      poly(g,'#291b4c',11,18,14,y+3,39,y+3,42,18);
      poly(g,'#684278',13,17,15,y+3,38,y+3,40,17);
      poly(g,'#ac679d',15,y+3,27,y+3,21,y+6,14,y+6);
      rect(g,'#321940',12,17,30);
      if(id===0){rect(g,dark,23,y-3,9,3);rect(g,'#ffffa3',24,y-3,7,2)}
      for(const x of [2,46]){rect(g,dark,x,15,6,3);rect(g,light,x,15,5)}
      rect(g,light,7,19,40,3);rect(g,shine,10,19,34);
      rect(g,deep,5,23,44,5);rect(g,base,14,23,26,4);
      for(const x of [6,37]){
        rect(g,dark,x-1,22,13,6);
        rect(g,'#ff294c',x,23,11,4);rect(g,'#ff8554',x,24,11,2);
        rect(g,'#ffe6ab',x+1,24,5);rect(g,'#ffd698',x+8,24,3);
      }
      rect(g,light,4,28,45);rect(g,deep,5,30,44,2);rect(g,dark,6,32,42,2);
      rect(g,dark,21,27,12,5);rect(g,'#ffedbd',22,27,10,4);
      for(const x of [23,25,26,28,30])rect(g,'#79536d',x,28,1,2);
      rect(g,'#f8b791',39,32,5);
      if(id===4){rect(g,dark,8,17,38,2);rect(g,shine,8,17,38)}
    });
  }

  function create(canvas) {
    const g=canvas.getContext('2d',{alpha:false});
    const hero=Array.from({length:11},(_,i)=>sportsCar(i-5));
    const rivals=Array.from({length:5},(_,i)=>rival(i));
    const scenery=makeRoadAssets();
    const stars=[[22,.16],[84,.39],[115,.075],[148,.26],[184,.15],[220,.41],[56,.24],[9,.36],[145,.41]];
    const glint=surface(48,14,(c,w,h)=>{
      for(const [rx,ry,col] of [[23,1,'#fc313d48'],[11,3,'#ff473f5c'],[7,4,'#ff8d574d'],[4,2,'#fff3b284']])oval(c,col,24,7,rx,ry);
    });
    const trail=surface(20,66,(c,w,h)=>{
      for(let i=0;i<h;i++){
        const k=1-i/h;
        rect(c,'rgba(255,36,78,'+(.38*k*k)+')',10-7*k,i,14*k);
        rect(c,'rgba(255,103,90,'+(.46*k*k)+')',10-2*k,i,4*k);
      }
    });
    const seaNoise=Array.from({length:113},(_,i)=>[mod(i*83,246),mod(i*17,29),mod(i*9,11)+2]);
    let H=442,hz=180,baseY=0,scale=1,roadColors,roadP,sky,city,sea,tarmac,rail,moon,lamps;
    let night=0;
    function resize(width,height) {
      if(!width||!height)return;
      scale=width/W;
      H=clamp(round(height/scale),300,670);
      canvas.width=W;canvas.height=H;
      g.imageSmoothingEnabled=false;
      hz=round(H*.416);
      baseY=round(min(H*.716,H-112/scale-36));
      baseY=max(baseY,hz+69);
      const radius=round(min(53,hz*.33));
      sky=skyArt(hz,hz-round(radius*.77),radius);
      city=skyline(hz);
      moon=nightSky(hz);
      lamps=afterDark(city);
      sea=surface(W,H-hz,(c,w,h)=>{
        const shades=[[0,0xffb685],[.11,0xdf609f],[.23,0xa052a2],[.58,0x562b81],[1,0x251745]];
        for(let j=0;j<h;j++)rect(c,grad(shades,j/h),0,j,w);
      });
      tarmac=raster(H-hz,hz);
      rail=raster(H-hz,hz);
      roadP=new Float32Array(H-hz+2);
      roadColors=[];
      const asphalt=[[0,0xf7908c],[.07,0xb1648c],[.21,0x73498c],[.58,0x473668],[1,0x28234b],[1.65,0x1c1738],[2.5,0x1b1437]];
      for(let j=0;j<H-hz+2;j++){
        const p=roadP[j]=(j+.5)/(baseY-hz);
        roadColors.push([grad(asphalt,p),grad(asphalt,p+.058),grad(asphalt,p+.115),grad(asphalt,max(0,p-.12)),grad(asphalt,max(0,p-.04))].map(pixel));
      }
    }
    function heavens(s,bend) {
      g.drawImage(sky,0,0);
      if(night){
        g.globalAlpha=night;g.drawImage(moon,0,0);g.globalAlpha=1;
      }
      const t=s.time;
      for(const [x,y] of stars){
        const a=sin(t*2+x*65);
        if(a<.5)continue;
        const j=round(hz*y);
        rect(g,'#ffefeb',x,j);
        rect(g,'#ffdea983',x-1,j,3);
        rect(g,'#ffdea9ba',x,j-1,1,3);
        if(a>.86)rect(g,'#ffefeb87',x,j-2,1,5);
      }
      const skylineX=round(-50+bend*.27-s.camera*2.5);
      g.drawImage(city,skylineX,0);
      if(night) {
        g.globalAlpha=night;g.drawImage(lamps,skylineX,0);g.globalAlpha=1;
      }
      // Small seabirds, in loose formation
      if(night<.54)for(let i=0;i<3;i++){
        const x=floor(mod(133+i*9-t*5,320)-17),y=round(hz*.65-sin(t*.8+i*.1)*3+(i===1?4:1));
        if(x<0||x>=W)continue;
        const dy=round(sin(4.2*t+.54*i)*1.44);
        rect(g,'#9c4f74',x,y,2);
        rect(g,'#9c4f74',x-1,y-1,4);rect(g,'#9c4f74',x-2,y-1+min(dy,0));
        rect(g,'#9c4f74',x+3,y-1+min(dy,0));
      }
      g.drawImage(sea,0,hz);
      if(night)rect(g,'rgba(34,25,147,'+(.78*night)+')',0,hz,W,H-hz);
      for(const [x,y,w] of seaNoise){
        const v=round(mod(x-s.camera*4+sin(y+t*1.8)*4,W));
        rect(g,night>.62?(y%2===1?'#74e9ff':'#c28aee'):(y%2===1?'#ffd885':'#ed949c'),v,hz+y,w);
        rect(g,'#ad639b80',v+3,hz+y+1,w*.55);
      }
    }
    function project(s) {
      const z=s.road;
      const bend = .20*W*sin(z*.008+.75) + .075*W*sin(z*.016+.23);
      const L=114+s.startEase*4;
      const D=baseY-hz;
      const p=z=>focal/(z+focal);
      const y=t=>hz+D*t;
      const center=t=>X-s.camera*L*t+bend*max(0,1-t)**2;
      const x=(t,lane)=>center(t)+t*L*lane;
      return {bend,L,D,p,y,center,x};
    }
    function road(s,P,g) {
      const {L,center}=P;
      const z0=s.road;
      for(let j=1;j<=H-hz+1;j++){
        const p=roadP[j],z=focal*(1/p-1)+z0,y=hz+j-1;
        const mid=center(p), lane=p*L,outer=lane*1.68;
        const left=round(mid-outer),right=round(mid+outer);
        const stripe=(floor(z/4.3)&1),dot=(floor(z/1.6)&1);
        const tones=roadColors[j];
        rect(g,tones[stripe],left,y,right-left+1);
        if(p<.85) {
          const k=round(lane*(.52+(.83-p)*.45));
          rect(g,tones[4],mid-k,y,2*k);
        }
        for(const sig of [-1,1]){
          const bound=sig<0?left:right, edge=sig<0?round(bound+p*14):round(bound-p*14);
          if(bound>-42&&bound<W+42){
            const lip=round(p*7)+1;
            // Flashing cat's eyes and two white edge lines
            rect(g,tones[2],sig<0?bound:edge,y,max(2,p*15));
            rect(g,dot?'#fc7283':'#ffe7bd',bound-(sig>0?lip:0),y,lip);
            rect(g,'#ffe392',edge,y,max(1,p*2));
            rect(g,'#fff2c4',edge-sig*round(p*4),y,max(1,p*1.4));
          }
          if(bound>-1&&bound<=W){
            // A slim planted embankment separates the asphalt from the bay.
            const out=round(mid+sig*2.50*lane);
            const start=min(bound+sig,out);
            rect(g,stripe?'#653672':'#703871',start,y,abs(out-bound));
            rect(g,dot?'#dd5888':'#f97083',out,y,max(1,p*2));
            rect(g,'#422767',out-sig*round(p*7),y,max(1,p*3));
          }
          const guide=mid+sig*lane*.5;
          if(mod(z,9)<4.7){
            const ww=max(1,round(4.5*p));
            rect(g,p<.5?'#ffe9c6':'#dcbccc',round(guide-ww*.5),y,ww);
            if(ww>=3)rect(g,'#ffd9ba',round(guide-ww*.5),y);
          }
        }
        if(p>.4){
          for(let n=-1;n<=1;n++){
            const c=mid+lane*n;
            const k=round(19*p);
            const b=max(1,round(6*p));
            if(c+k<0||c-k>W)continue;
            rect(g,tones[2],c-k-b,y,b);
            rect(g,tones[2],c+k,y,b);
          }
        }
      }
      }
    function flecks(s,P) {
      // Coarse chips and reflective road studs.
      for(let i=0;i<102;i++){
        const z=mod(i*71.331-s.road,52)-9;
        const p=P.p(z),x=P.x(p,(i*487%320-160)*.01),y=P.y(p);
        if(y>H||x<0||x>=W)continue;
        rect(g,i%3===1?'#ffc19c22':'#15113644',x,y,max(1,p*1.4),max(1,p*p*2));
      }
      for(let i=1;i<17;i++){
        const p=P.p(mod(i*9+5-s.road,144)-5), y=P.y(p);
        for(const l of [-.5,.5]) {
          const x=P.x(p,l);
          if(x<-8||x>W+8)continue;
          rect(g,'#ffae58',x-1.9*p,y,max(1,p*3.6),max(1,2.1*p*p));
        }
      }
    }
    function roadside(s,P){
      // Place the near plane just beyond the player. No sprites appear
      // out of thin air in front of the driver.
      const spacing=15;
      const near=floor((s.road-9)/spacing);
      for(let n=near+20;n>=near;n--){
        for(let i=0;i<2;i++){
          const side=i?1:-1;
          const z=n*spacing-s.road+(side===1?8:0);
          if(z< -10)continue;
          const kind=mod(n*7+i*9,16);
          const p=P.p(z),k=P.y(p);
          let im,ratio,lane;
          if(kind===2||kind===8||kind===11){
            im=scenery[i][3];lane=1.83;ratio=1.10;
          } else if(kind===0||kind===9){
            im=scenery[i][kind===9?5:4];lane=2.03;ratio=.99;
          } else {
            im=scenery[i][mod(n+i*4,3)];lane=1.99+(kind%4)*.08;ratio=(1.26+.15*(kind%5));
          }
          const x=P.x(p,side*lane),w=im.width*p*ratio,h=im.height*p*ratio;
          stamp(g,im,x-w*.5,k-h,w,h);
        }
      }
      }
    function rails(s,P,g) {
      // Rails with inset grooves. Paint each wall from far to near.
      for(const side of [-1,1]){
        const end=max(.95, (X+24)/(P.L*(1.68-side*s.camera)));
        const xx=p=>P.x(p,side*1.68);
        for(let k=1;k<=min(164,round(100*end));k++){
          const a=(k-1)/100,b=k/100,x0=round(xx(a)),x1=round(xx(b)),y0=P.y(a),y1=P.y(b);
          if((x0<0&&x1<0)||(x0>=W&&x1>=W)) continue;
          const dx=abs(x1-x0);
          const index=floor((s.road+focal*(1/b-1))/3.3);
          for(let j=0;j<=dx;j++){
            const u=j/max(1,dx),p=a+(b-a)*u,y=round(y0+(y1-y0)*u),x=x0+Math.sign(x1-x0)*j;
            const top=y-round(p*25);
            rect(g,index%2===0?'#4f3368':'#603e75',x,top,1,y-top+1);
            rect(g,'#251b48',x,top+4*p,1,round(p*3)+1);
            rect(g,'#2c1e4a',x,y-3*p,1,max(1,p*3));
            rect(g,'#d46495',x,top+10*p,1,max(1,2*p));
            rect(g,index%3===1?'#ff5b6b':'#eea0b4',x,top+1,1,max(1,3*p));
            rect(g,'#ffe4a1',x,top);
          }
        }
        for(let i=0;i<21;i++){
          const z=mod(i*6-s.road,126)-7.6,p=P.p(z),x=xx(p),y=P.y(p);
          if(x<-6||x>W+6)continue;
          rect(g,'#29134c',x-2*p,y-31*p,max(1,p*4),max(2,p*29));
          rect(g,'#ff7c5e',x-2*p,y-30*p,max(1,4*p),max(1,p*7));
          rect(g,'#fff5bb',x-2*p,y-30*p,max(1,4*p),max(1,p*3));
        }
      }
    }
    function traffic(s,P) {
      for(const car of s.cars){
        if(car.z<=-10)continue;
        const p=P.p(car.z);
        const x=P.x(p,car.lane), y=P.y(p);
        const w=79*p,h=w*38/54;
        if(x+w*.65<0||x-w*.65>W||y-h>H)continue;
        oval(g,'#190f2cc7',x,y-1,w*.53,max(1,5*p));
        stamp(g,rivals[car.kind],x-w*.5,y-h,w,h);
        if(p>.26){
          if(night)glow(g,'#ff5251',x,y-h*.35,w*.68,night*.25);
          for(const sig of [-1,1]){
            stamp(g,glint,x+sig*.285*w-w*.25,y-h*.355-w*.06,w*.5,w*.14);
          }
        }
      }
    }
    function heroCar(s,P){
      const x=P.x(1,s.pos), y=baseY+round(.55*sin(s.time*13));
      const w=110-12*s.startEase,h=w*.5;
      const turn=clamp(round(s.vel*1.95),-5,5);
      if(s.crash>0){
        g.save();
        g.translate(round(x),round(y-h*.5));
        g.rotate(s.crashDir*min(s.crash,.42)*.8);
        g.translate(-round(x),-round(y-h*.5));
      }
      oval(g,'#160f2a94',x,y-1,w*.57,8);
      oval(g,'#0f0c22',x,y-2,w*.49,6);
      oval(g,'#a00a429e',x,y,w*.35,4);
      for(const sign of [-1,1]) {
        const xx=x+sign*.287*w;
        if(abs(s.vel)>1.5 && s.mode==='drive'){
          g.save();g.globalAlpha=.75;
          const drift=s.vel*1.1;
          for(let i=0;i<4;i++){
            const j=mod(s.road*4+i*14,56);
            oval(g,'#b68bc24a',xx+sign*9-j*drift*.065,y-2+j*.64,3+j*.1,1+j*.09);
          }
          g.restore();
        }
        if(s.mode!=='over'){
          g.save();
          g.globalAlpha=s.boost>0?.96:.75;
          stamp(g,trail,xx-13,y-11,26,61+s.boost*55);
          g.restore();
        }
        // two tiny blue jets and hot orange tips
        if((s.boost>0 || sin(s.time*43+sign*2)>.82) && s.mode!=='over'){
          const j=round(6+(2+sin(s.time*39+sign))*9*s.boost);
          poly(g,'#ff732e',xx-4,y-7,xx+4,y-7,xx+2,y+j*.6,xx+sign*1,y+j);
          poly(g,'#fff7b5',xx-3,y-7,xx+3,y-7,xx,y+j*.63);
          rect(g,'#5ffcfe',xx-2,y-5,4,4);
          glow(g,'#ff7c40',xx,y,10+s.boost*15,.55);
        }
      }
      stamp(g,hero[turn+5],x-w*.5,y-h,w,h);
      for(const side of [-1,1]){
        const xx=x+side*w*.29,yy=y-h*.41;
        stamp(g,glint,xx-26,yy-6,52,12);
        if(s.mode!=='over' && (s.boost>0||night))glow(g,'#ff3348',xx,yy,w*.22,s.boost*.65+night*.32);
      }
      if(s.crash>0)g.restore();
    }

    function particles(s,P) {
      const v=clamp((s.speed-140)/145+s.boost*.9);
      if(s.mode==='drive'){
        for(let i=0;i<floor(v*28);i++){
          const y=hz+round(mod(i*43+s.road*9,H-hz)), dx=(i%2?1:-1)*(y-hz)/(H-hz);
          const x=round((i%2?W:0)+(i%29-36)*dx);
          line(g,i%3===1?'#ffdeaf73':'#ffb4bf42',x,y,x+dx*(3+s.boost*6),y+4+v*12);
        }
      }
      for(const dot of s.particles){
        g.globalAlpha=clamp(dot.life*4);
        const x=P.x(1,s.pos)+dot.x,y=baseY+dot.y;
        if(dot.size<0) line(g,dot.c,x,y,x-dot.vx*.04,y-dot.vy*.04);
        else rect(g,dot.c,x,y,dot.size,dot.size);
      }
      g.globalAlpha=1;
    }
    function hud(s,P) {
      const y=clamp(ceil(68/scale),26,hz-64);
      const score=String(floor(s.score)).padStart(6,'0');
      const speed=String(round(s.speed));
      const flagX=14;
      // checkered flag
      for(let j=0;j<4;j++){
        for(let i=0;i<5;i++)rect(g,(i+j)%2?'#412555':'#fff8dd',flagX+3*i-j,y+j*3,3,3);
      }
      line(g,'#dfc6e6',flagX-1,y,flagX-5,y+15,2);
      type(g,score,35,y+2,'#56265e',2,1,.22,3);
      type(g,score,35,y,'#fffae1',2,1,.22,3);
      const v=228-speed.length*13-31;
      type(g,speed,v,y+2,'#56265e',2,1,.22,3);type(g,speed,v,y,'#fffae1',2,1,.22,3);
      type(g,'KM/H',201,y+8,'#542658',1,1,.23,2);type(g,'KM/H',201,y+7,'#ffe993',1,1,.23,2);
      for(let i=0;i<14;i++){
        const c=i<round(s.speed/20)?(i<7?'#ffe384':i<11?'#ff996b':'#ff476e'):'#51275e';
        line(g,c,162+i*5,y+20,164+i*5,y+17,2);
      }
      if(s.mode==='ready'){
        const wobble=round(sin(s.time*4)*2);
        const top=round(min(H-114/scale-20,baseY+19));
        const left=51, wide=W-2*left;
        rect(g,'#1e1237cf',left,top,wide,21);
        rect(g,'#1e1237cf',left-2,top+2,2,17);rect(g,'#1e1237cf',left+wide,top+2,2,17);
        label(g,'DRAG TO STEER',X,top+7,'#fff5de',1,1,0,2);
        for(const side of [-1,1]){
          const a=X+side*(60+wobble);
          for(const off of [0,-5]){
            const x=a+side*off;
            line(g,off?'#fa7b6d':'#ffe586',x-side*4,top+6,x,top+10,2);
            line(g,off?'#fa7b6d':'#ffe586',x,top+10,x-side*4,top+14,2);
          }
        }
      } else if(s.mode==='drive'){
        if(s.combo){
          const t='X'+s.combo+' CLOSE';
          type(g,t,12,y+21,'#381636',1,1,.15,2);
          type(g,t,12,y+20,'#ffe17e',1,1,.15,2);
          rect(g,'#ffb356',12,y+30,s.timer*15,2);
        }
        if(s.flash>0){
          const a=clamp(s.flash*3);
          g.globalAlpha=a;
          const sy=round(baseY-63-(1-s.flash)*14);
          const msg='+'+s.bonus;
          label(g,msg,P.x(1,s.pos),sy+2,'#51184c',2,1,.2,3);
          label(g,msg,P.x(1,s.pos),sy,'#fff59f',2,1,.2,3);
          g.globalAlpha=1;
        }
      } else if(s.mode==='over' && s.crash>.31){
        // Compact result strip keeps the highway visible behind the car.
        const a=clamp((s.crash-.31)*6);
        const t=round(hz-39+(1-a)*8);
        g.globalAlpha=a;
        rect(g,'#211134ee',27,t,186,89);rect(g,'#211134ee',24,t+3,3,83);rect(g,'#211134ee',213,t+3,3,83);
        rect(g,'#f65265',27,t,186,2);rect(g,'#96497f',27,t+87,186,2);
        label(g,s.record?'NEW BEST':'RUN OVER',X,t+11,'#ff927a',1,1,.14,3);
        label(g,score,X,t+27,'#fff4c5',3,2,.2,4);
        const stats=s.record?s.passes+' PASSED   '+s.closeCalls+' CLOSE':'BEST  '+String(s.best).padStart(6,'0');
        label(g,stats,X,t+55,'#ddc1e7',1,0,0,2);
        label(g,'TAP TO RETRY',X,t+71,'#ffe381',1,1,0,2);
        g.globalAlpha=1;
      }
    }
    function frame(s,ui=true) {
      const P=project(s);
      const phase=mod(s.elapsed||0,50);
      night=clamp((phase-18)/6)*clamp((49-phase)/7);
      const shock=clamp(1-s.crash*3.7);
      const shake=s.mode==='over'&&!s.reduceMotion?shock:0;
      if(shake){
        g.save();
        g.translate(round(3*sin(s.crash*78)*shake),round(3*cos(s.crash*68)*shake));
      }
      heavens(s,P.bend);
      road(s,P,tarmac);
      tarmac.draw(g);
      if(night)rect(g,'rgba(27,13,92,'+(.43*night)+')',0,hz,W,H-hz);
      flecks(s,P);
      roadside(s,P);
      rails(s,P,rail);
      rail.draw(g);
      if(night){
        g.globalAlpha=night;
        for(let i=0;i<14;i++){
          const p=P.p(mod(i*7-s.road,98)-7.6);
          for(const side of [-1,1]){
            const x=P.x(p,side*1.68);
            if(x<0||x>W)continue;
            const y=P.y(p)-30*p;
            glow(g,side===1?'#f747e4':'#3ad9ff',x,y,15*p,.75);
            rect(g,'#d2fff9',x-p*2,y,max(1,p*4),max(1,p*2));
          }
        }
        glow(g,'#a33be5',X,hz,40,.18);
        g.globalAlpha=1;
      }
      traffic(s,P);
      heroCar(s,P);
      particles(s,P);
      if(shake){
        g.restore();
        rect(g,'rgba(255,166,91,'+(.36*shake*shake)+')',0,0,W,H);
      }
      if (ui) hud(s,P);
    }
    return {resize,frame};
  }
  return {create};
})();
