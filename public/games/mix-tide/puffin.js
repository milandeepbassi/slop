'use strict'
games[2] = (() => {
  const ox=105, water=.413, ceiling=.286
  const palettes=[
    ['#6245a0','#e166a7','#ffc269','#fff9bb','#ffceb0','#ca6aa5','#aa62b2','#693f8d','#322966','#50f9e2','#086aab','#241754'],
    ['#b73f83','#ff8769','#ffdb83','#fffba0','#ffeaaa','#ff775d','#d75d7e','#8d3869','#461f59','#68ffe2','#0e89ae','#18234d'],
    ['#347cc9','#80e9ee','#ffeeb4','#fffbc4','#fffaec','#ffc895','#59a8b0','#286b8e','#174062','#69fff0','#088cb8','#0d275e'],
    ['#111245','#403690','#d486ba','#fffadc','#eabacf','#a571b1','#684a8a','#33366d','#1d2251','#6cc8eb','#2058ac','#130f48']
  ]
  const waterY=()=>H*water
  const sun=()=>R.sun?282:238
  let bubbles,rays,sandbar,shoal
  function sprig(x,y,s,flip,tint) {
    local(x,y,s*flip,0,s)
    for(let i=0;i<5;i++) {
      local((i-2)*6,(i%2)*4,1-(i%3)*.14,(i-2)*.27)
      art('M-4 0C-13 -40 21 -39 4 -88C33 -57 6 -37 7 -20L4 0Z',tint)
      art('M3 -9C4 -32 21 -48 9 -75C18 -44 1 -30 3 -9','#97fff352')
      end()
    }
    end()
  }
  function coral(x,y,s,flip,shade='#ff6150',lit='#ffa24b') {
    local(x,y,s*flip,0,s)
    const branch='M0 0L0 -23L-13 -38L-13 -53L-19 -67M1 -18L16 -28L17 -45L33 -56L33 -67M16 -45L10 -56L10 -71M0 -4L-21 -16L-30 -33L-40 -36L-46 -52M-30 -33L-28 -49M-12 -44L-2 -53L-2 -69M16 -29L34 -35L45 -49'
    art(branch,null,shade,8)
    art('M-2 -7L-2 -20L-15 -37L-15 -52L-21 -66M17 -46L31 -57L31 -66M-31 -33L-41 -37L-47 -51M8 -58L8 -70M-4 -55L-4 -68M35 -37L43 -48',null,lit,2.4)
    for(const [u,v] of [[-19,-67],[-2,-69],[33,-67],[10,-71],[-46,-52],[-28,-49],[45,-49]]) dot(u,v,4.5,lit)
    end()
  }
  function starfish(x,y,s,a) {
    local(x,y,s,a)
    art('M0 -18Q2 -20 6 -7L18 -6Q22 -5 9 4L12 17Q11 18 0 10L-11 17Q-14 18 -9 4L-18 -5Q-21 -8 -5 -7Z','#ff7344','#a52f62',1.4)
    for(let j=0;j<5;j++) {
      const b=j*TAU/5
      dot(sin(b)*8,-cos(b)*8,1.5,'#ffdc7a')
      dot(sin(b)*12,-cos(b)*12,1,'#ffdf85')
    }
    dot(0,0,3,'#ffe69a')
    end()
  }
  function makeFloor(r,p) {
    const y=H*.909
    for(let i=0;i<17;i++) {
      const x=i*26
      sprig(x,y+15,r()*.9+.24,r()>.5?1:-1,'#126e89')
    }
    g.beginPath()
    g.moveTo(-3,H)
    for(let i=-1;i<=18;i++) g.lineTo(i*24,y+sin(i*1.3)*11-r()*15)
    g.lineTo(W+15,H)
    fillStroke(grad(0,y-28,0,H,'#1d5a82',p[11]))
    for(let j=0;j<17;j++) {
      const x=r()*W,v=y+r()*72,radius=9+r()*36
      oval(x,v,radius,radius*.56,j%3===0?'#244486':'#182a68')
      arc(x,v,radius*.49,-2.5,-1.14,'#57b6cb68',2)
    }
    sprig(29,y,.99,1,'#007f88')
    sprig(359,y-6,1.21,-1,'#128c8e')
    coral(32,y+14,1.06,1)
    coral(362,y+11,.93,-1,'#df4781','#ff92a8')
    sprig(6,y+41,1.75,-1,'#113061')
    sprig(388,y+25,1.43,-1,'#073265')
    sprig(91,y+38,.73,-1,'#209595')
    starfish(139,y+25,.83,.47)
    starfish(303,y+7,.7,-.2)
    for(let j=0;j<21;j++) {
      const x=r()*W,v=y+15+r()*65
      oval(x,v,2+r()*7,1+r()*3,j%2?'#586a9d':'#21648e')
    }
  }
  function prepare() {
    const r=rng(R.seed^9623), p=palettes[R.sky]
    const y=waterY(), d=y-.079*H, sx=sun()
    bubbles=Array.from({length:42},()=>({x:r()*W,y:r(),r:r()*3+.65}))
    rays=Array.from({length:10},()=>({x:r()*W,w:6+r()*39,h:r()*.29+.12}))
    shoal=Array.from({length:23},()=>({x:r()*W,y:.52+r()*.33,k:r()*.74+.21}))
    landscape=cache(()=>{
      horizon(d,p,sx,R.sky===3)
      // Headland in silhouette behind the waterline.
      local(0,d)
      art('M0 -55L25 -41L48 -42L51 -22L63 -20L79 -14L89 -2L108 0H0Z',p[8])
      art('M0 -55L25 -41L48 -42L41 -39L25 -38L19 -30L15 -36L4 -36Z',p[5])
      art('M390 -36L362 -24L348 -27L344 -11L327 -7L320 0H390Z',p[8])
      end()
      if(R.headland%2===0) {
        beacon(24,d,.56,1)
      } else {
        for(let j=0;j<7;j++) fir(3+j*7,d-42+r()*5,.53+r()*.84,p[8],p[7])
      }
      for(let j=0;j<5;j++) fir(355+j*8,d-18-r()*6,.47+r()*.65,p[8],p[7])
      box(0,d,W,y-d+5,grad(0,d,0,y,p[7],p[8],'#148bac'))
      for(let j=0;j<86;j++) {
        const x=r()*W,z=r()
        oval(x,mix(d,y,z),2+r()*19,.37+r()*.94,p[4]+(j%3?'67':'24'))
      }
      for(let j=0;j<24;j++) {
        const z=r()
        oval(sx+(r()-.5)*(23+z*75),mix(d,y,z),r()*24+1,.35+r()*1.3,p[3])
      }
      box(0,y,W,H-y,grad(0,y,0,H,p[9],[.14,R.sky===3?'#438ec9':'#0eb5c1'],[.52,p[10]],p[11]))
      // Deep silhouettes and light shafts.
      for(const a of rays) {
        const v=y+a.h*H
        poly(grad(a.x,y,a.x-70,v,'#c7fff645','#b0fbff00'),a.x,y,a.x+a.w,y,a.x-63,v,a.x-105-a.w,v)
      }
      for(let j=0;j<35;j++) {
        const x=r()*W,v=y+r()*H*.4
        local(x,v,.48+r()*.69)
        art('M-40 -3Q-14 7 14 -1Q43 -8 62 5Q38 -4 14 2Q-17 9 -40 -3','#b6eeff24')
        end()
      }
      local(0,H*.89,1,0,H/780)
      art('M0 -158Q24 -143 49 -94L51 -67L84 -66L119 -18L152 8H0ZM390 -201L356 -164L338 -118L312 -108L300 -48L272 -36L259 24H390Z','#163a7552')
      art('M0 -107Q67 -136 91 -48L121 22H80Q62 -96 0 -43ZM390 -71L368 -112L338 -76L328 -39L302 -14L296 32H390Z','#10316b75')
      end()
      for(let j=0;j<12;j++) {
        const x=r()*W
        sprig(x,H*.89+r()*12,.36+r()*.75,j%2?1:-1,'#1748835e')
      }
    })
    sandbar=cache(()=>makeFloor(r,p))
  }
  function littleFish(x,y,s,shade) {
    local(x,y,s)
    art('M-10 0Q-3 -6 7 -1L13 -5L12 0L13 5L7 2Q-3 6 -10 0Z',shade)
    end()
  }
  function light() {
    const y=waterY(), sx=sun(), p=palettes[R.sky]
    for(let j=0;j<13;j++) {
      const a=sin(now*2.1+j*1.63)
      shine(sx+a*41,y-4-j*4,1+a*.7+j*.16,p[3])
    }
    seabirds(191,y*.5,.8,p[8])
    for(let i=0;i<3;i++) {
      // The two sides of each wave are offset to suggest a moving surface.
      const v=y+i*5-5
      g.beginPath()
      g.moveTo(-2,v+25)
      for(let j=-1;j<=52;j++) {
        const x=8*j
        g.lineTo(x,v+2.6*sin(x*.069+now*2.74+i)+2.4*cos(x*.04+now*.84))
      }
      g.lineTo(W+8,v+21)
      fillStroke(grad(0,v-2,0,v+21,['#05879a','#2ce6cc','#73ffe6a9'][i],'#5fffe500'))
      g.beginPath()
      for(let j=-1;j<=52;j++) {
        const x=8*j
        g.lineTo(x,v+2.6*sin(x*.069+now*2.74+i)+2.4*cos(x*.04+now*.84))
      }
      fillStroke(null,['#fffae7','#d8fff4','#d3fff5a6'][i],i===0?2.7:1.6)
    }
    for(const q of bubbles) {
      const x=frac((q.x-11*elapsed+7*sin(now+q.x))/W)*W
      const v=y+frac(q.y-now*(.021+q.r*.002))*(H-y)
      dot(x,v,q.r,'#cceaff19','#bdeeff7e',.74)
      if(q.r>2.6) dot(x-q.r*.33,v-q.r*.38,.95,'#ffffff8f')
    }
    for(const a of shoal) {
      const x=frac((a.x-now*12-23*elapsed)/W)*W
      littleFish(x,a.y*H+7*sin(now+a.x),a.k,'#16467950')
    }
    stamp(sandbar)
  }
  function puffin(x,y,s,a,flap,under,pearl) {
    local(x,y,s,a)
    const ink='#152445', blue='#1a3162', orange='#ff7625'
    // Trailing feet and far wing.
    local(-26,7,1,.11*sin(now*7))
    art('M-8 -6L-26 -3L-39 -9Q-44 -8 -38 -2Q-51 -4 -43 3L-27 11L-6 6Z','#e65026',ink,2.7)
    art('M1 -1L-21 11L-37 9Q-43 10 -36 15Q-45 17 -35 20L-21 22L3 9Z',orange,ink,2.6)
    art('M-32 12L-20 13L-33 16M-35 17L-20 16L-29 20','#ffd442')
    end()
    local(0,-5,1,-flap*.25)
    art('M-11 8Q-35 -22 -23 -57Q-10 -54 14 -14L17 5Z',blue,ink,3.1)
    end()
    // Long body and white breast.
    art('M-56 0Q-62 -6 -53 -9L-37 -12Q-15 -39 15 -24L39 -10L45 5Q44 31 13 37Q-27 42 -44 8L-53 7Q-60 5 -56 0Z',ink,ink,3)
    art('M-37 9Q-9 -10 22 -14L42 1Q49 24 18 35Q-16 44 -37 9Z','#bde4ee')
    art('M-29 10Q-6 -6 23 -12L42 1Q43 26 19 31Q-13 35 -29 10Z','#fff8de')
    art('M-15 26Q6 42 26 29Q10 36 -15 26','#88cce4')
    // Flapping, scalloped near wing.
    local(-12,1,1,flap)
    art('M8 -3Q6 -16 -13 -17Q-42 -19 -63 -39Q-71 -44 -69 -30L-62 -17Q-66 -13 -57 -9Q-60 -5 -51 1Q-51 7 -39 10C-20 17 6 12 8 -3Z','#274477',ink,3.5)
    art('M-13 -15Q-40 -15 -66 -36Q-56 -16 -37 -8Q-51 -12 -58 -17Q-51 -6 -33 -1Q-42 -1 -49 -5Q-43 5 -22 6Q-4 8 4 -2Q3 -13 -13 -15Z','#355990')
    art('M-62 -31Q-35 -12 -12 -14Q-36 -10 -62 -31M-34 -6Q-24 2 -16 -3Q-32 0 -34 -6M-47 -12Q-35 -4 -27 -6Q-40 -8 -47 -12','#70aff1')
    end()
    // Silk scarf.
    const scarf=['#f53e36','#ff5f32','#f63352'][R.paint]
    local(1,-9,1,sin(now*5)*.065)
    art('M5 -10Q-13 -26 -27 -25Q-43 -21 -53 -32L-50 -20L-63 -14Q-46 -5 -32 -10Q-19 -15 -4 -1Z',scarf,ink,2.3)
    art('M-5 -7Q-21 -22 -36 -18T-54 -21Q-45 -15 -34 -16Q-22 -19 -5 -7','#ffac39')
    end()
    art('M-2 -16Q11 -6 36 -9L37 0Q10 5 -4 -7Z',scarf,ink,2.4)
    // Black hood, white facial mask and glossy eye.
    art('M-7 -19C-11 -47 7 -65 29 -63C49 -62 61 -44 56 -21Q52 -2 29 -2Q-3 -1 -7 -19Z',ink,ink,2.6)
    art('M-5 -28Q3 -63 34 -59Q6 -66 -5 -28','#446697')
    art('M2 -23Q0 -42 14 -47Q25 -51 33 -40Q43 -50 51 -38Q59 -27 48 -14Q39 -2 22 -5Q4 -7 2 -23Z','#fdf7dc')
    art('M4 -18Q19 -4 37 -9Q50 -11 54 -26Q53 -10 38 -6Q13 0 4 -18','#9fd7e9')
    oval(18,-21,6,3.7,'#ffb892')
    if(frac(now*.37)>.962) {
      arc(26,-32,6,.18,2.88,ink,2.8)
    } else {
      art('M17 -35Q25 -47 34 -32Q35 -23 25 -19Q16 -28 17 -35Z','#396ca0')
      dot(26,-32,7.2,ink)
      dot(28.4,-35,2.8,'#fffefa')
      dot(23,-29,1.25,'#a6e6ff')
    }
    // Segmented, ribbed bill.
    art('M43 -37Q61 -39 73 -16Q58 -8 41 -14Q34 -26 43 -37Z','#ffb735',ink,2.7)
    art('M53 -35Q66 -32 73 -16Q61 -11 52 -13Q56 -25 53 -35Z',orange)
    art('M63 -29L73 -16L65 -14Z','#ed3f29')
    art('M45 -33Q49 -26 45 -16L41 -16Q37 -24 45 -33Z','#277799')
    line('#ffd85b',2,56,-31,57,-24,56,-17)
    art('M40 -18Q56 -15 72 -17',null,ink,2)
    dot(40,-17,4,'#ffcd21',ink,1.4)
    if(under) {
      dot(65,-38,3.2,'#b7fdf966','#faffeb',.96)
      dot(73,-48,1.8,'#cffff9')
    }
    if(pearl) gem(63,-7,.61)
    end()
  }
  function fish(x,y,s,k) {
    const c=['#ffc32f','#ff9141','#ffdb52','#ff7641'][k]
    local(x,y,s,.11*sin(now*5+k))
    const a=sin(now*9+x*.12)*.21
    local(10,0,1,a)
    art('M0 -2L15 -12L13 -2L17 10L1 4Z','#ff742b','#532950',2)
    art('M6 -1L12 -7L11 -2L13 5Z','#ffe665')
    end()
    art('M-5 -7Q0 -18 10 -13L5 -7Z','#ff752a','#582849',1.6)
    art('M-20 1Q-12 -16 5 -10L15 -1Q7 12 -6 11Q-17 9 -20 1Z',c,'#46224b',2)
    art('M-18 3Q-5 7 10 2Q-4 15 -18 3Z','#fff1a1')
    art('M-2 -10L1 -10Q8 -1 1 8L-2 8Q4 0 -2 -10Z',milk)
    art('M-2 1Q7 -3 9 2Q4 6 -2 1Z','#ef5f2c')
    dot(-10,-1,4.9,milk)
    dot(-11,-1,3.1,navy)
    dot(-12,-2,1.05,'white')
    arc(-15,1,3,.34,1.8,'#873439',1.1)
    end()
  }
  function gem(x,y,s) {
    local(x,y,s)
    dot(0,0,25,glow(0,0,25,'#fff9a8d7','#ffe58c00'))
    dot(0,0,15,'#ffba16','#fff6bd',2.6)
    dot(0,0,12,glow(-5,-8,23,'#ffffff','#fffbb4','#ffb0c2','#df6dbb'))
    dot(-5,-6,4,'#fff')
    arc(0,0,10,.44,1.94,'#fff8df',1.6)
    shine(11,-11,7,'#fff8e3')
    end()
  }
  function hoop(x,y,s,a) {
    local(x,y,s,.13*sin(now*2+a))
    oval(0,0,19,35,'#bbffff19','#174478',8)
    oval(0,0,19,35,null,'#fbaa1a',6)
    oval(0,-1,19,35,null,'#fff694',3.8)
    for(let i=0;i<3;i++) {
      const t=now*1.4+TAU*i/3
      shine(cos(t)*20,sin(t)*34,5.7,'white')
    }
    dot(-15,-37,2.8,'#eeffd7d9')
    dot(-8,-44,1.7,milk)
    end()
  }
  function jelly(x,y,s,k) {
    local(x,y,s)
    const j=sin(now*5+k)
    dot(0,-4,39,glow(0,-4,39,'#ff68f59f','#fc54d400'))
    for(let i=0;i<5;i++) {
      const u=(i-2)*8, v=sin(i+now*6)*6
      g.beginPath()
      g.moveTo(u,1)
      g.bezierCurveTo(u-v,17,u+v*2,18,u+v,24+7*(i%2))
      fillStroke(null,i%2?'#ff93e4':'#ed58bc',4.2)
    }
    local(0,0,1+j*.1,0,1-j*.08)
    art('M-24 5C-23 -37 22 -37 25 5Q18 12 12 5Q5 12 0 5Q-6 13 -12 5Q-20 12 -24 5Z',grad(0,-21,0,8,'#ffb6e2','#fe4ab1','#b729b2'),'#742378',2.1)
    art('M-16 -7Q-12 -22 2 -20',null,'#ffe3e2',3.1)
    dot(10,-14,2.2,'#ffd9e9')
    line('#73215c',3.1,-11,-7,-5,-4)
    line('#73215c',3.1,11,-7,5,-4)
    dot(-7,-3,2.3,'#58215f');dot(7,-3,2.3,'#58215f')
    end()
    end()
  }
  function targetX(a) {return ox+(a.t*.001-elapsed)*R.speed}
  function targetY(a) {return H*a.h*.001+sin(now*3.1+a.t)*3.7}
  function stingY(a) {return H*(a.h+a.drift*sin(now*2.8+a.t))*.001}
  function draw() {
    stamp(landscape)
    light()
    const s=clamp(H/750,.83,1.04)
    const y=G.h*H
    const ripple=elapsed-G.rippleAt
    if(ripple<.65) {
      const x=ox-ripple*R.speed*.81
      g.save()
      g.globalAlpha=1-ripple/.65
      oval(x,waterY(),22+ripple*85,4+ripple*9,'#dcfff549',milk,1.9)
      oval(x,waterY(),17+ripple*58,3+ripple*7,null,'#e1fff9cc',1.5)
      g.restore()
    }
    for(let i=0;i<R.catchables.length;i++) {
      const a=R.catchables[i], x=targetX(a)
      if(x < -35 || x>W+36 || G.taken.has(i)) continue
      const v=targetY(a)
      if(R.rule===0) fish(x,v,s,a.kind)
      else if(R.rule===1) hoop(x,v,s,i)
      else gem(x,v,1.05*s)
      if(i===0 && stage==='idle') {
        local(x,v-(R.rule===1?60:43)*s+sin(now*4)*3,s)
        art('M-11 -7L0 -3L11 -7L0 5Z',lemon,navy,2)
        end()
      }
    }
    for(const a of R.stings) {
      const x=targetX(a)
      if(x>W+43 || x< -43) continue
      jelly(x,stingY(a),s,a.t)
    }
    for(const q of G.trail) {
      const x=ox-116*q.age, r=q.age*6
      dot(x,q.y*H-r,r,'#aefffc35','#edffffbf',.8)
    }
    const dip=clamp((G.h-.34)*8,0,1)
    oval(ox,waterY()+4,(50+sin(now*3)*5)*s,5,'#1546794d')
    if (G.invincible>0 && sin(now*24)<0) g.globalAlpha=.52
    puffin(ox,y+cos(now*3.8)*2.3,s*(.81-dip*.22),G.tilt,
      sin(now*(dip>.5?6.7:9.7))*(.37-.15*dip)-.29,dip>.45,G.carry)
    g.globalAlpha=1
    if(G.carry) {
      const v=y-53*s
      for(let j=0;j<2;j++) {
        const u=v-j*10+sin(now*6)*3
        line(lemon,3,ox-8,u,ox,u-7,ox+8,u)
      }
    }
  }
  function reset() {
    return {h:ceiling,v:0,tilt:0,life:3,found:0,chain:0,held:false,lock:0,
      carry:false,invincible:0,trail:[],taken:new Set(),missed:0,lastTrail:0,rippleAt:-2}
  }
  function touch(type) {
    if(type==='hold') {
      G.held=true
      if(elapsed<.02) G.lock=.495
    }
    if(type==='up') G.held=false
    if(type==='tap') G.lock=elapsed+(G.h<water?.497:.165)
  }
  function collect(x,y) {
    G.found++
    G.chain++
    reward(x+24,y-35,80+min(G.chain,9)*12+(R.rule===2?100:0),G.chain%5===0?'Streak!':'')
    if(G.found===R.goal) announce('Goal met! Keep flying.')
  }
  function step(dt) {
    const dive=G.held || elapsed<G.lock, old=G.h
    if(dive) G.v=mix(G.v,.585,dt*10.5)
    else if(G.h>.394) G.v=mix(G.v,-.568,dt*10.5)
    else G.v+=dt*((ceiling-G.h)*53-G.v*10.7)
    G.h=clamp(G.h+G.v*dt,.218,.834)
    if((G.v>0 && G.h===.834)||(G.v<0 && G.h===.218)) G.v=0
    G.tilt=mix(G.tilt,clamp(G.v*1.79,-.93,1.09),dt*11)
    const y=G.h*H
    if((old-water)*(G.h-water)<0) {
      G.rippleAt=elapsed
      spray(ox,waterY(),'#dcfff5',14)
      sound('splash')
    }
    if(G.h<water && G.carry) {
      G.carry=false
      collect(ox+48,y-15)
    }
    if(G.h>water && elapsed-G.lastTrail>.052) {
      G.lastTrail=elapsed
      G.trail.push({age:0,y:G.h})
    }
    for(const a of G.trail) a.age+=dt
    if(G.trail.length && G.trail[0].age>.72) G.trail.shift()
    G.invincible=max(0,G.invincible-dt)
    for(const a of R.stings) {
      const x=targetX(a)
      if(!G.invincible && abs(x-ox)<36 && sq((x-ox)/34)+sq((stingY(a)-y)/(.052*H))<1) {
        G.chain=0
        G.invincible=1.16
        hurt(ox,y)
        if(G.life===0) return finish(false,'Stung!')
      }
    }
    for(let i=G.missed;i<R.catchables.length;i++) {
      const a=R.catchables[i], x=targetX(a)
      if(x>ox+53) break
      if(x<ox-48) {
        if(!G.taken.has(i)) G.chain=0
        G.missed=i+1
        continue
      }
      if(G.taken.has(i) || G.carry) continue
      const v=targetY(a)
      const hit=R.rule===1?abs(x-ox)<13 && abs(y-v)<H*.057:
        sq((x-ox-9)/40)+sq((v-y)/(.046*H+4))<1
      if(!hit) continue
      G.taken.add(i)
      if(R.rule===2) {
        G.carry=true
        spray(x,v,lemon,9)
        floatText('Surface!',x,v-26,lemon)
        sound('collect')
      } else collect(x,v-17)
    }
    if(elapsed>=R.end*.001) {
      const won=G.found>=R.goal
      if(won) total+=G.life*175
      finish(won,won?['Full belly!','Ring master!','Pearl haul!'][R.rule]:'Try another dive')
    }
  }
  function caption() {return G.found+(G.found<R.goal?' of '+R.goal:'')+' '+['fish caught','hoops cleared','pearls landed'][R.rule]}
  function hud() {
    routeHud(['Fish','Hoops','Pearls'][R.rule])
    if(stage==='idle') hint(R.rule===2?'Hold to dive • Rise to bank':'Hold to dive • Let go to rise',0)
  }
  return {prepare,reset,touch,step,draw,caption,hud}
})()
