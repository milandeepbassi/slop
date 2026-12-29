'use strict'
games[0] = (() => {
  const accent = ['#ed4338','#ff9417','#10a9be']
  const dark = ['#992b36','#b34430','#006386']
  const sea = () => H*.297
  const bow = () => H*.666
  const size = () => clamp(H/750,.81,1.08)
  const dx = 143
  const project = d => 1 / max(.29,1+d*.78)
  const depth = p => mix(sea(),bow(),p)
  const sun = () => R.sun ? 282 : 108
  let foam, banks
  function prepare() {
    const r=rng(R.seed^3284)
    foam=Array.from({length:102},() => ({
      x:r()*2-1,y:r(),size:r(),len:8+r()*33,kind:r()
    }))
    banks=Array.from({length:48},(_,i) => ({
      t:i*(1.38+.14*R.headland)+r()*.39, x:(i%2?-1:1)*(2.25+r()*.9), kind:floor(r()*4)
    }))
    landscape=cache(() => {
      const y=sea(), p=skies[R.sky], sx=sun()
      horizon(y,p,sx)
      const tower=clamp((y-topY-25)/130,.49,1.21)
      beacon(R.sun?70:320,y,tower,R.sun?1:-1)
      box(0,y,W,H-y,grad(0,y,0,H,p[9],[.17,p[10]],p[11]))
      box(0,y,W,H*.38,grad(0,y,0,y+H*.38,'#005a878c','#007e8800'))
      // Broken reflection of the sun.
      for(let j=0;j<69;j++) {
        const z=r(), w=5+r()*54*(1-z*.76)
        const x=sx + (r()-.5)*(42+z*116), v=y+z*z*H*.32
        oval(x,v,w,.52+z*1.4,p[3]+(z<.26?'b9':z<.57?'79':'34'))
      }
      box(0,y,W,1.2,p[4])
      for(let i=0;i<38;i++) {
        const x=r()*W, v=y+r()*19
        line('#ffefbd77',.64+r(),x-4,v,x+2+r()*17,v)
      }
      // A little flotilla on the distant shipping lane.
      for(let i=0;i<2+R.headland;i++) {
        const u=R.sun?i*19+293:i*19+27
        local(u,y+3+r()*8,.39+r()*.33)
        art('M-12 -4H12L8 0H-9Z',p[8])
        line(p[8],1.1,0,-27,0,-4)
        poly(p[4],-1,-26,-1,-6,-10,-6)
        poly(i%3===2?'#ff8a45':milk,2,-23,2,-6,10,-6)
        end()
      }
    })
  }
  function ripple(x,y,s) {
    local(x,y,s)
    art('M-49 -2Q-28 -12 0 -11Q-30 -9 -36 -3Q-40 1 -26 4Q-56 0 -49 -2M-28 7Q16 14 47 2Q33 12 5 12Q-19 11 -28 7','#dbfff2')
    art('M-48 5Q-18 16 -6 13M26 -9Q42 -8 48 -4',null,'#a6fdee',1.9)
    end()
  }
  function island(x,y,k,type,side) {
    local(x,y,k*side,0,k)
    oval(0,4,117,20,'#09536e8a')
    oval(0,0,112,14,'#81fff1a8')
    art('M-110 0L-86 -11L-74 -31L-42 -41L-33 -58L31 -68L77 -54L104 -8L112 -1L44 7L-14 3L-48 8Z','#0b4760')
    art('M-99 -5L-86 -11L-74 -31L-42 -41L-33 -58L2 -63L38 -41L-1 -41L-24 -31L-29 -10L-48 -21L-59 -6L-66 -12L-89 1Z','#37858b')
    art('M-86 -11L-74 -31L-42 -41L-33 -58L31 -68L41 -56L-18 -46L-63 -25L-68 -15Z','#eda064')
    art('M-72 -24L-45 -41L-51 -29L-68 -21L-60 -24L-65 -9ZM-40 -35L-15 -47L6 -45L-22 -32L-27 -21Z','#f8c982')
    art('M-84 -23Q-78 -40 -57 -44Q-55 -50 -43 -53Q-35 -67 -11 -65Q35 -90 62 -62Q77 -62 81 -44L26 -41L-13 -49L-39 -45L-63 -32Z','#238156')
    art('M-84 -23Q-78 -40 -57 -44Q-55 -50 -43 -53Q-35 -67 -11 -65Q35 -90 62 -62L14 -65L-9 -55L-34 -57L-41 -50L-62 -39Z','#abdf54')
    if (R.grove===2) {
      palm(-35,-54,1.88,-1);palm(-16,-57,2.4);palm(37,-60,1.67)
    } else {
      for(const [u,v,s] of [[67,-49,1.7],[52,-51,2.6],[22,-59,2.1],[9,-59,2.65],[-13,-60,1.94],[-36,-48,1.51],[-49,-42,.92]]) {
        fir(u,v,s,type===2?'#103d5b':'#095465',type===2?'#32b692':'#27865f')
      }
    }
    if(type===1 || type===3) {
      local(-23,-53,.9)
      art('M-15 0V-23L-2 -37L11 -23V1Z',milk,navy,1.8)
      art('M11 1V-23L-2 -37L30 -35L42 -20V0Z','#dc6b4b',navy,1.4)
      art('M-22 -20L-2 -41L31 -39L49 -20L11 -21L-2 -35L-15 -20Z','#ce3537',navy,1.6)
      line('#ffbd57',2.4,-20,-21,-2,-40,31,-38)
      box(-7,-14,8,14,'#12445a')
      box(17,-14,8,8,'#ffda5b');box(29,-14,8,8,'#ffdf5e')
      end()
    }
    ripple(0,3,2.35)
    end()
  }
  function reef(x,y,s,flip) {
    local(x,y,s*flip,0,s)
    oval(0,5,48,13,'#0b456688')
    oval(0,2,41,10,'#8cf4de')
    art('M-34 1L-27 -20L-12 -25L-5 -45L12 -49L24 -29L27 -19L38 -12L39 0L13 6L-10 8Z','#244d6a','#103850',2)
    art('M-34 1L-27 -20L-12 -25L-5 -45L12 -49L20 -33L3 -35L-2 -15L-19 -12Z','#8c8585')
    art('M-26 -20L-12 -25L-4 -22L-16 -19L-23 -12ZM-7 -36L-5 -45L12 -49L15 -41L6 -43Z','#ffc685')
    art('M-12 4L-1 -13L10 -22L29 -18L22 -11L7 -10Z','#55758b')
    art('M13 -48L24 -28L16 -31L12 -17L8 -29Z','#143849')
    art('M-15 1L-8 -10L2 -12L13 -4L17 5Z','#2a566b')
    art('M-15 1L-8 -10L2 -12L5 -9L-7 -6Z','#d6996e')
    ripple(0,1,.91)
    end()
  }
  function mine(x,y,s) {
    local(x,y,s)
    oval(4,4,35,8,'#0c4664b0')
    for(let j=0;j<8;j++) {
      local(0,-17,1,j*PI*.25+.1)
      capsule(-3,-31,6,14,2,'#412443',navy,1.6)
      capsule(-4,-32,8,5,2,'#ef6257',navy,1.5)
      end()
    }
    dot(0,-17,21,grad(-15,-40,14,-3,'#695777','#211f40'),navy,2)
    arc(-1,-17,17,-2.63,-1.45,'#ffbb9e',2.2)
    line('#ee4761',4,-11,-20,13,-21)
    dot(0,-18,9,'#ae1844',navy,2.4)
    dot(0,-18,6,sin(now*10)>0?'#fff789':'#ff5242')
    line('#ecfcdb',2,-27,1,-16,3,7,4,26,1)
    end()
  }
  function skipper(x,y,s,v) {
    local(x,y,s)
    oval(2,4,34,8,'#155465aa')
    oval(0,-1,32,10,'#ff6b25',navy,2.5)
    oval(0,-2,23,6,'#8d3530',navy,2.2)
    local(-12,-18,1,-.54 + sin(now*7+v)*.25)
    capsule(-6,-22,11,24,5,'#ffb614',navy,2)
    dot(-.5,-24,5.7,'#ffcb88',navy,1.9)
    end()
    capsule(-15,-24,30,23,10,'#ffba1b',navy,2)
    line('#fff17d',2,0,-17,0,-4)
    dot(1,-31,15,'#753e35',navy,2)
    oval(1,-30,13.8,12.5,v%3===0?'#bb714c':'#ffd299',navy,1.6)
    dot(-3,-31,1.8,navy);dot(5,-31,1.8,navy)
    arc(1,-27,3,.39,2.77,navy,1.7)
    art('M-13 -39Q-13 -55 1 -54Q15 -53 15 -39Z','#ff8f19',navy,2.4)
    capsule(-16,-43,34,6,2,'#ffda3d',navy,1.9)
    arc(0,-3,26,.1,3.05,'#ee4a27',9)
    for(const a of [.43,1.59,2.66]) arc(0,-3,26,a-.06,a+.06,milk,9.5)
    art('M-31 3Q-25 27 -1 27Q26 27 31 3',null,navy,2.3)
    dot(17,-9,5.4,'#ffd199',navy,1.7)
    end()
  }
  function freight(x,y,s,gold) {
    local(x,y,s,.06*sin(now*3+x*.12))
    oval(0,6,45,12,'#0b446888')
    const c=gold?'#ffdd34':'#ff993e', shade=gold?'#e39723':'#a55732'
    art('M-26 -32L-14 -45H27L33 -33V1L22 6H-26Z',shade,navy,2.6)
    poly('#fff292',-26,-32,-14,-45,27,-45,21,-32)
    box(-26,-32,47,38,c)
    line(navy,2,-26,-32,21,-32,21,6)
    for(let i=-22;i<0;i+=10) line(shade,1.8,-25,i,20,i)
    for(const u of [-19,11]) {
      line(navy,6,u,5,u,-32,u+9,-44)
      line(milk,3,u,5,u,-32,u+9,-44)
    }
    dot(-3,-14,12,'#ad5423',navy,1.7)
    shine(-3,-14,10,gold?'#fff677':milk)
    if (gold) shine(21,-37,11,milk)
    end()
  }
  function gate(x,y,s,d) {
    const gap=dx*.328*d
    const size=clamp(s,.2,1.5)
    line('#fff8b08d',max(1,3*size),x-gap,y,x+gap,y)
    for(const q of [-1,1]) {
      local(x+gap*q,y,size*q,0,size)
      oval(0,3,17,5,'#0c527acc')
      art('M-13 0L-9 -16H10L14 0Q2 8 -13 0Z',q===1?'#f64b29':'#ffd32a',navy,2)
      line(milk,4,-9,-8,10,-8)
      line(navy,3.3,0,-16,0,-72)
      dot(0,-72,3,lemon)
      art('M0 -71L29 -59L0 -46Z',q===1?'#ff443c':'#ffcf1c',navy,1.6)
      poly(milk,3,-67,17,-60,3,-53)
      end()
    }
    if(d<1.1) shine(x,y-9*size,8*size,lemon)
  }
  function prize(x,y,s,i,row) {
    if (R.rule===2) {gate(x,y,s,project((row.t*.001)-elapsed));return}
    const v=sin(now*4+i)
    oval(x,y+3,49*s,16*s,'#ffe67468','#fff196',2.3*s)
    if (R.rule===0) skipper(x,y-8*s+v*2,s,i)
    else freight(x,y-2*s+v*2,s,row.points===2)
    if(i===G.index && row.t*.001-elapsed>.32) {
      shine(x-43*s,y-10*s,(7+3*v)*s,'#fffea9')
      shine(x+34*s,y-31*s,(7-3*v)*s,'#fffaba')
    }
  }
  function tug(x,y,s,angle,paint) {
    local(x,y,s,angle)
    const c=accent[paint], shade=dark[paint]
    oval(3,27,51,18,'#052f51a9')
    // Mast and pennant.
    line(navy,3,-18,-56,-18,-110)
    line('#ffc45f',1,-18,-56,-18,-110)
    smallFlag(-18,-77,1,'#ff422d',-1)
    line(navy,1,-18,-90,-31,-27,-18,-60)
    // Rounded hull and gleaming gunwale.
    art('M-44 -12Q-40 -48 -18 -53L23 -53Q39 -42 45 -12L40 22Q38 43 0 45Q-38 43 -40 22Z',navy,navy,3.2)
    art('M-44 -11L45 -11L42 11Q26 32 0 32Q-33 31 -42 9Z',c)
    art('M-44 -8L45 -8L43 1Q31 23 0 24Q-31 22 -43 1Z',milk)
    art('M-42 -11Q-33 -45 -19 -51H22Q37 -39 42 -11Q36 17 0 17Q-38 16 -42 -11Z','#a25135',navy,2)
    art('M-40 -12Q-31 -43 -19 -48H21Q33 -37 39 -12Q35 11 0 12Q-36 9 -40 -12Z','#efa64b')
    for(let i=-30;i<=30;i+=10) line('#ad5a3c',1.3,i*.9,-21,i,6-abs(i)*.32)
    // Cabin, shaded sidewalls and windows.
    art('M-31 -53V-9Q-20 1 0 1Q20 1 31 -9V-53Z',milk,navy,2.8)
    art('M-31 -53L-18 -48V-3L-31 -9ZM31 -53L23 -47V-5L31 -9Z','#e5a56d')
    capsule(-27,-47,54,27,4,navy)
    for(let i=-1;i<=1;i++) {
      local(i*17,-33,.92)
      capsule(-7.5,-11,15,22,2,grad(0,-11,0,11,'#067988','#60dccc'))
      poly('#b8ffffa4',-7,-9,-3,-9,-7,-3)
      poly('#baffffa4',2,-9,6,-9,-6,7,-6,3)
      end()
    }
    line('#d89753',1.5,-29,-16,29,-16)
    for(const q of [-1,1]) {
      dot(q*17,-10,4,navy);dot(q*17,-10,2.4,'#5dc7cb')
    }
    // A raised wrap-around rail.
    art('M-39 -13L-39 -1Q-25 13 0 13Q28 13 39 -1V-13',null,navy,2.7)
    art('M-39 -12Q-26 2 0 2Q28 2 39 -12',null,milk,2.4)
    line(navy,2,-23,-3,-23,9)
    line(navy,2,23,-3,23,9)
    // Roof in perspective.
    art('M-36 -54L-28 -67Q0 -72 28 -67L36 -54L34 -48Q0 -42 -34 -48Z',shade,navy,2.8)
    art('M-36 -54L-28 -67Q0 -72 28 -67L36 -54Q0 -48 -36 -54Z',c,navy,1.6)
    line('#ffdb76',1.8,-30,-56,-25,-64,-9,-65)
    for(const q of [-1,1]) {
      capsule(q*25-3,-72,6,7,2,q<0?'#fa412d':'#46fc9e',navy,1.6)
    }
    // Stack, whistle and anchor light.
    capsule(-13,-69,26,9,4,navy)
    art('M-10 -66L-12 -94H12L10 -66Q0 -62 -10 -66Z',c,navy,2.5)
    art('M-11 -85Q0 -82 11 -85L11 -77Q0 -74 -11 -77Z',milk)
    box(-9,-88,3,20,'#fff4bb68')
    capsule(-14,-95,28,8,2.5,navy)
    oval(0,-94,12,2,'#334764')
    line(navy,2.8,16,-65,16,-80)
    capsule(12,-82,9,6,2,lemon,navy,1.8)
    dot(16,-82,2,'#ffffc8')
    // Fenders and rescue equipment on the stern.
    for (const q of [-1,1]) {
      local(q*41,1,1,-.17*q)
      capsule(-6,-15,12,30,6,'#172c40','#0a1e35',2)
      line('#42627c',1.8,-3,-9,-3,6)
      line('#0b1e31',2,-4,-4,4,-4)
      line('#0b1e31',2,-4,3,4,3)
      end()
    }
    line('#522e2c',2.4,-16,6,0,-13,16,6)
    lifesaver(0,7,14,.73)
    art('M-32 31Q-19 38 0 38Q20 38 32 31',null,'#31587b',2)
    end()
  }
  function wake() {
    const y=bow(), s=size(), x=X+G.x*dx
    const m=stage==='idle'?.46:1
    const trail=z=>X+G.traces[round(z*24)]*dx
    const foam=grad(0,y-24,0,H,'#edffffe3','#b4fffc89','#97fff824')
    for(const side of [-1,1]) {
      g.beginPath()
      g.moveTo(x+side*31*s,y-23*s)
      for(let i=0;i<25;i++){
        const z=i/24
        const v=mix(y-17*s,H,z)
        const u=trail(z)+side*((33+z*56+z*z*67*m)*s+sin(i*1.44-now*8)*5)
        g.lineTo(u,v)
      }
      for(let i=24;i>=0;i--){
        const z=i/24
        const u=trail(z)+side*((27+z*31+z*z*27*m)*s+cos(i*1.26-now*7)*5)
        g.lineTo(u,mix(y+3*s,H,z))
      }
      g.fillStyle=foam
      g.fill()
      for(let j=0;j<48;j++) {
        const z=frac(j*.238+now*.65*m), a=j*4.7
        const u=trail(z)+side*((36+z*51+z*z*62*m)*s+sin(a)*14*(1+z))
        const v=mix(y-18*s,H,z)
        oval(u,v,1.5+(j%4),2+z*6,j%3===0?'#ffffffa6':'#dafff487',null,1,-side*z*.48)
      }
      for(let j=0;j<15;j++){
        const z=frac(j/15+now*1.26*m)
        const u=x+side*(41+sin(j*4.32)*8+z*17)*s, v=y+z*79*s
        oval(u,v,3+sin(j*.8)*2.3,9*s,'#f1ffeb',null,1,-side*.29)
      }
    }
    for(let j=0;j<24;j++) {
      const z=frac(j*.285+now*1.35*m)
      const u=trail(.53*z)+sin(j*4.7)*29*(1+z)*s, v=y+(42+z*111)*s
      oval(u,v,3+z*5,2+z*3,'#edfff4a8')
    }
  }
  function waves() {
    const sky=skies[R.sky], m=stage==='idle'?.13:1
    for(const a of foam) {
      const z=frac(a.y+now*.22*m)
      const y=sea()+(H-sea())*z*z
      const x=X+a.x*X*(1.04+z*.18)+2*sin(now*2+a.x*9)
      const l=a.len*(.14+z), w=.29+z*(.75+a.size*2)
      if(a.kind>.65) {
        line('#b2fbef76',w,x-l*.5,y,x,y-w*.64,x+l*.72,y+.5)
      } else if(a.kind<.15 && z<.65) {
        shine(x,y,(.9+z*7.5)*(.65+.51*sin(now*2.9+a.x*25)),sky[3])
      } else {
        poly(a.kind<.34?'#9cf9ff45':'#084b8637',x-l,y,x-1,y-w,x+l,y-w*1.6,x,y+w)
      }
    }
  }
  function current(row,p,y) {
    local(X,y,p,0,p)
    g.globalAlpha*=.58
    for(let i=-2;i<=2;i++) {
      const u=66*i+row.current*(frac(now*.9)*66-33)
      local(u,0,row.current,0,1)
      art('M-20 -8H-2L11 0L-2 8H-20L-6 0Z','#bcffe2')
      art('M-4 -8H6L20 0L6 8H-4L9 0Z','#ffffdb')
      end()
    }
    end()
  }
  function lineOfFinish(p,y) {
    local(X,y,p)
    for(let j=0;j<2;j++) for(let i=-11;i<=10;i++) {
      box(i*16,j*8,16.2,8.4,(i+j)%2?milk:navy)
    }
    for(const q of [-1,1]) smallFlag(q*158,3,3.6,'#f63b39',-q)
    end()
  }
  function draw() {
    stamp(landscape)
    seabirds(R.sun?181:222,sea()*.59,.88,'#144871')
    waves()
    for(let i=banks.length-1;i>=0;i--) {
      const a=banks[i], d=a.t-elapsed
      if (d<-.28 || d>6.5) continue
      const p=project(d)
      const x=X+a.x*dx*p
      if(x < -119*p || x > W+119*p) continue
      island(x,depth(p),p,a.kind,a.x>0?1:-1)
    }
    if (R.end*.001-elapsed<5) {
      const p=project(R.end*.001-elapsed)
      lineOfFinish(p,depth(p))
    }
    for(let i=R.rows.length-1;i>=0;i--) {
      const a=R.rows[i], d=a.t*.001-elapsed
      if(d>4.2 || d<-.63) continue
      const p=project(d), y=depth(p), s=(p*.83+.24)*size()
      const x=X+dx*p*(a.x+a.drift*sin(d*2))*.001
      g.save()
      g.globalAlpha=clamp((4.2-d)*1.4,0,1)
      if (a.current && d>.03) current(a,p,y+58*p)
      for(const b of a.hazards) {
        const u=X+dx*p*(b.x+b.drift*sin(d*1.7))*.001
        if(u < -53*s || u>W+53*s) continue
        if (b.kind===1) mine(u,y+sin(now*4+i)*1.8*s,s)
        else reef(u,y,s,i%2?-1:1)
      }
      if (d>0 || a!==G.last) prize(x,y,s,i,a)
      g.restore()
    }
    wake()
    const x=X+dx*G.x, y=bow()+sin(now*3.1)*1.7, s=size()
    for(let i=0;i<6;i++) {
      const z=frac(i/6+now*.65)
      const u=x+((37+G.turn*12)*z+sin(z*8)*4)*s,v=y-(96+41*z)*s
      dot(u,v,(5+12*z)*s,'rgba(255,252,218,'+(.47*(1-z))+')')
    }
    tug(x,y,s,G.turn*.14+sin(now*2.1)*.032,R.paint)
  }
  function reset() {
    return {x:0,dest:0,turn:0,life:3,found:0,index:0,last:null,chain:0,traces:Array(25).fill(0)}
  }
  function touch(type,x,y,delta) {
    if(type==='drag') G.dest=clamp(G.dest+delta/118,-1,1)
    if(type==='tap') {
      let target=(x-X)/dx
      for (let i=G.index;i<min(R.rows.length,G.index+3);i++) {
        const a=R.rows[i], p=project(a.t*.001-elapsed)
        if(abs(X+a.x*dx*p*.001-x)<32 && abs(depth(p)-18-y)<40) {target=a.x*.001;break}
      }
      G.dest=clamp(target,-1,1)
    }
  }
  function step(dt,arrows) {
    const a=R.rows[G.index], d=a?a.t*.001-elapsed:99
    const wind=d<1.12 ? a.current*.136 : 0
    G.dest=clamp(G.dest+dt*(arrows*2.38+wind),-1,1)
    const speed=clamp((G.dest-G.x)*(R.rule===1?8:10),-2.6,2.6)
    G.x=clamp(G.x+speed*dt,-1,1)
    G.turn=mix(G.turn,speed/2.6,dt*7)
    // Let the wake trace the actual route through each turn.
    for(let j=24;j>0;j--) G.traces[j]=mix(G.traces[j],G.traces[j-1],min(1,dt*38))
    G.traces[0]=G.x
    if(d<=0) {
      G.index++
      const dist=abs(G.x-a.x*.001)
      const hit=a.hazards.some(b=>abs(G.x-b.x*.001)<(b.kind?.214:.249))
      const x=X+dx*G.x
      if (hit) {
        G.chain=0
        hurt(x,bow())
        if(G.life===0) return finish(false,'Shipwreck!')
      } else if(dist < (R.rule===2?.327:.249)) {
        G.last=a
        G.found+=a.points
        G.chain++
        const perfect=R.rule===2 && dist<.105
        const val=a.points*(80+min(8,G.chain)*10)+(perfect?80:0)
        reward(x,bow()-68,val,perfect?'Perfect!':a.points===2?'Double!':'')
        if (G.found>=R.goal && G.found-a.points<R.goal) announce('Goal met! Reach the lighthouse.')
      } else {
        G.chain=0
        floatText('Miss',x,bow()-62,'#ffffff')
      }
      total+=10
    }
    if(elapsed>=R.end*.001) {
      const win=G.found>=R.goal
      if(win) total+=G.life*160
      finish(win,win?['All aboard!','Cargo landed','Flag finish!'][R.rule]:'Try another run')
    }
  }
  function caption() {
    return G.found+(G.found<R.goal?' of '+R.goal:'')+' '+['sailors aboard','cargo points','gates passed'][R.rule]
  }
  function hud() {
    routeHud(['Rescue','Cargo','Gates'][R.rule])
    const titles=['Drag to rescue sailors','Drag to haul crates','Drag between flags']
    if(stage==='idle') hint(titles[R.rule],1)
  }
  return {prepare,reset,touch,step,draw,caption,hud}
})()
