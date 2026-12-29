'use strict'
games[1] = (() => {
  const du=[0,1,0,-1], dv=[-1,0,1,0]
  const palettes=[
    ['#08798d','#04b6aa','#096088','#73d9b8'],
    ['#106186','#149eaf','#194c79','#45c2c1'],
    ['#037e92','#20b8ac','#0b6d8b','#69d6ba'],
    ['#1c527d','#208eab','#123364','#5eaac3']
  ]
  const paint=[
    ['#1c86da','#0d4984','#88e9ff'],
    ['#ff9141','#bf5124','#ffdd88'],
    ['#4bd6a5','#087c7e','#a3ffe3'],
    ['#b799eb','#63479c','#f1d9ff'],
    ['#32c2e7','#0f6099','#d2fcff'],
    ['#f9d976','#da7323','#fff3bd'],
    ['#f33843','#962340','#ffaca4'],
    ['#ffcf12','#d97922','#fff881']
  ]
  let cell,left,upper,wide,high,glints
  const board = () => R.boards[G.pier]
  function layout() {
    const b=board()
    cell=min((W-47)/b.cols,(hintY-topY-77)/b.rows,72)
    cell=max(cell,14)
    wide=b.cols*cell; high=b.rows*cell
    left=188-wide*.5
    upper=(hintY+topY-high)*.5-1
  }
  function deck(x,y,w,h,vertical=false) {
    const len=vertical?h:w
    local(x,y)
    if(vertical){g.translate(w,0);g.rotate(PI*.5)}
    const thick=vertical?w:h
    capsule(-2,-1,len+4,thick+5,3,'#633b32',navy,1.6)
    for(let i=0;i<len;i+=10) {
      const v=min(9.35,len-i)
      capsule(i,0,v,thick,1.2,i%30?'#cc7a44':'#bd623c')
      box(i+.3,.4,v-1,thick*.47,'#f9ae5a')
      box(i+.6,.4,1.38,thick-1.6,'#ffd989')
      if(v>5) {dot(i+4,3,.95,'#794337');dot(i+4,thick-2.3,.95,'#784234')}
    }
    end()
  }
  function post(x,y,s=1) {
    local(x,y,s)
    dot(1,2,7,'#714733',navy,1.7)
    dot(0,0,6.6,'#f2b463','#673737',1.3)
    dot(0,0,3.5,'#e09a4c','#ffc66c',1.2)
    arc(0,0,3,-2.5,-.3,'#9f573d',1.1)
    end()
  }
  function crown(x,y,s,r) {
    local(x,y,s)
    oval(4,8,22,18,'#0842576b')
    for(let i=0;i<7;i++) {
      const u=i===6?0:cos(i*TAU/6)*12, v=i===6?-7:sin(i*TAU/6)*9
      const rad=7+r()*6
      dot(u,v,rad,'#127862','#155664',.9)
      dot(u-1,v-2,rad*.88,i===6?'#98d949':'#50af5a')
      arc(u-2,v-2,rad*.71,-2.8,-1.1,'#cce96f',2)
      if(r()>.52) dot(u+1,v-2,2,'#ff9f27')
    }
    end()
  }
  function house(x,y,s,r) {
    local(x,y,s,(r()-.5)*.13)
    const roof=[['#e8532b','#9e3532','#ff9953'],['#328ba3','#1c5975','#70dad7'],['#ef6e48','#a83135','#ffc56d']][floor(r()*3)]
    const wall=['#f7c783','#fee89f','#ffcdac'][floor(r()*3)]
    capsule(-32,-30,68,63,3,'#0b384655')
    capsule(-32,-22,63,48,3,wall,'#733e3d',1.8)
    for(let j=0;j<4;j++) {
      const u=-25+j*15
      capsule(u-1,8,8,j===1?18:11,1,'#13506a','#a64d36',1.3)
      box(u+1,9,4,3,'#ffdd67')
      line('#fdaf44',1,u-1,13,u+7,13)
    }
    art('M-36 -22L-19 -40H19L36 -22V4H-36Z',roof[1],'#6c3740',1.9)
    art('M-35 -22L-15 -28H16L35 -22V1H-35Z',roof[0])
    art('M-35 -22L-19 -39H19L35 -22Z',roof[2])
    for(let j=-30;j<=30;j+=6) {
      line(roof[2],1.4,j,-20,j,.3)
      line(roof[0],1,j*.56,-38,j,-23)
    }
    line(roof[1],1.2,-34,-10,34,-10)
    line('#fdd795',2.1,-35,-22,35,-22)
    capsule(9,-43,9,15,1,'#ffdda1','#7f443e',1.5)
    capsule(8,-44,11,5,1,roof[1])
    if(r()>.35) {
      capsule(-33,6,23,7,2,roof[0])
      for(let q=0;q<3;q++) box(-30+q*8,6,3.7,7,milk)
    }
    end()
  }
  function terrace(y,flip,r) {
    local(0,y,1,0,flip)
    box(-4,-246,W+8,246,'#f5bf7a')
    for(let j=0;j<22;j++) {
      const u=r()*W,v=r()*-158
      capsule(u,v,12+r()*18,4,2,'#dc9259')
    }
    for(let j=2;j>=0;j--) {
      for(let i=0;i<7;i++) {
        house(-15+i*73+12*r()+(j%2)*22,-56-63*j-16*r(),.82+r()*.3,r)
        if (r()>.25) crown(i*73+29,-33-j*69-r()*12,.52+r()*.53,r)
      }
    }
    box(-3,-6,W+6,12,'#765036')
    for(let i=-9;i<=W;i+=27) {
      capsule(i,-8,26.4,10,2,'#d2915c')
      capsule(i,-10,26.4,8,2,'#ffdfa0')
      if(r()<.2) post(i+8,-6,.86)
    }
    for(const side of [0,1]) {
      const u=side?368:12
      deck(u-11,-12,22,53,true)
      post(u+8,37);post(u-8,37)
      if (side) lifesaver(u,9,8.7,.55)
      else smallFlag(u,13,.72,'#fa4335')
    }
    end()
  }
  function prepare() {
    layout()
    const r=rng(R.seed^2861^G.pier*193), p=palettes[R.sky]
    glints=Array.from({length:39},()=>({x:r()*W,y:r()*H,w:r()*4+1}))
    landscape=cache(() => {
      box(0,0,W,H,grad(0,0,W*.32,H,p[2],p[1],p[0],p[2]))
      for(let i=0;i<330;i++) {
        const x=r()*W,y=r()*H,w=7+r()*36
        poly(i%3?'#b5fff01c':'#0844781f',x-w,y,x-6,y-3,x+w,y,x+5,y+1)
        if (i%6===0) line('#ffffff4f',.9,x-3,y,x+3,y-1,x+w*.5,y)
      }
      // Shoals and little pier shadows around the perimeter.
      for(let i=0;i<32;i++) {
        const x=r()*W,y=i%2?upper-19-r()*35:upper+high+18+r()*45
        oval(x,y,5+r()*25,2+r()*11,'#57d9c323')
      }
      const a=upper-42,b=upper+high+44
      box(0,a,W,35,grad(0,a,0,a+35,'#06384b8f','#12768400'))
      box(0,b-34,W,34,grad(0,b-34,0,b,'#12768400','#06384b85'))
      terrace(a,1,r)
      terrace(b,-1,r)
      // A rope around the mooring area, with four timber corner brackets.
      capsule(left-9,upper-9,wide+18,high+18,12,'#06344e37','#0c5666ad',3)
      capsule(left-5,upper-5,wide+10,high+10,8,null,'#ffe99ece',1.75)
      for(const u of [left-6,left+wide+6]) for(const v of [upper-6,upper+high+6]) {
        const ox=u<188?0:-35, oy=v<upper?0:-28
        deck(u+ox,v-6,35,12)
        deck(u-6,v+oy,12,28,true)
        post(u,v,1.24)
        post(u+(ox?-29:29),v,.74)
      }
      for(let i=1;i<board().cols;i++) {
        const x=left+i*cell
        line('#a1ffef4c',1,x,upper+2,x,upper+high-2)
      }
      for(let i=1;i<board().rows;i++) {
        const y=upper+i*cell
        line('#a1ffef4c',1,left+2,y,left+wide-2,y)
        for(let j=1;j<board().cols;j++) dot(left+j*cell,y,1.6,'#bffff375')
      }
      // Flags are strung above the water, beyond the playable squares.
      for(let i=0;i<12;i++) {
        const x=45+25*i, y=a+7+sin(i*.27)*9
        line(navy,.8,x,y,x+25,a+7+sin((i+1)*.27)*9)
        poly(['#ff5d3b','#fff0ae','#ffbf29','#5ccbdd'][i%4],x,y,x+15,y+1.4,x+9,y+11)
      }
    })
  }
  function littleKey(x,y,s) {
    local(x,y,s,-.79)
    line(navy,9,0,-9,0,14,6,14)
    line(milk,5,0,-9,0,14,6,14)
    line(milk,4,0,8,5,8)
    dot(0,-8,8,milk,navy,1.7)
    dot(0,-8,3.5,navy)
    end()
  }
  function padlock() {
    for(let i=0;i<5;i++) {
      local((i-2)*9,4,.78,(i%2?.75:-.75))
      capsule(-8,-4,16,8,4,'#30536b',navy,4)
      capsule(-8,-4,16,8,4,null,'#a6c1ca',2.3)
      end()
    }
    arc(0,-3,7,PI,TAU,navy,7)
    arc(0,-3,7,PI,TAU,milk,3.8)
    capsule(-11,-3,22,17,3,'#ffc128',navy,2)
    capsule(-10,-2,20,4,2,'#fff293')
    dot(0,4,2.6,navy)
    line(navy,3,0,4,0,9)
  }
  function ship(b,x,y,s,angle,locked,halo=false) {
    const pal=paint[b.role===1?6:b.role===2?7:R.rule===2 && b.paint===5?3:b.paint]
    const n=b.n===3?53:0
    local(x,y,s,angle)
    if(halo) {
      capsule(-24,-23,48,96+n,24,'#fefea23f','#ffffb2',2.7)
    }
    oval(2,28+n*.5,22,48+n*.5,'#003d5266')
    // Tapered bow, waterline and double rim.
    g.beginPath()
    g.moveTo(0,-24)
    g.quadraticCurveTo(20,-13,21,14)
    g.lineTo(21,59+n)
    g.quadraticCurveTo(20,75+n,0,75+n)
    g.quadraticCurveTo(-20,75+n,-21,59+n)
    g.lineTo(-21,14)
    g.quadraticCurveTo(-20,-13,0,-24)
    fillStroke(pal[1],navy,2.3)
    capsule(-18,5,36,65+n,13,pal[0],milk,2.3)
    art('M-18 15Q-17 -10 0 -22Q17 -10 18 15Z',pal[0])
    art('M-18 15Q-17 -10 0 -22Q17 -10 18 15',null,milk,2)
    art('M-12 -7L-10 9L-16 13Q-15 0 -12 -7',pal[2])
    // Clear bow arrow stays readable regardless of the boat's paint job.
    art('M0 -15L12 1H5V10H-5V1H-12Z',navy,navy,1.2)
    art('M0 -12L9 0H3V8H-3V0H-9Z',milk)
    for(let j=0;j<2;j++) {
      const u=j?18:-18
      capsule(u-2,20,4,14,2,navy)
      capsule(u-2,46+n,4,14,2,navy)
      dot(u,13,2.1,j?'#39ffb4':'#ff492f',navy,1)
    }
    if(n) {
      for(let j=0;j<2;j++) {
        const v=56+23*j
        capsule(-13,v,26,20,2,j?pal[2]:'#ed9858',navy,1.6)
        for(let i=-9;i<13;i+=6) line('#723a4280',1.24,i,v+3,i,v+17)
        line(milk,1.7,-5,v,-5,v+20)
        line(milk,1.7,6,v,6,v+20)
      }
    }
    capsule(-13,14,26,37,6,navy)
    art('M-11 26L-10 19Q0 14 10 19L11 26Z','#5ecdd8')
    art('M-10 23L-9 19L-3 18L-7 23Z','#e1ffff')
    capsule(-10,24,20,22,3,b.role===1?'#ff7979':milk)
    if (b.role===1) {
      art('M0 25L3 31L10 32L5 37L6 44L0 41L-6 44L-5 37L-10 32L-3 31Z',milk,'#9c2343',1.3)
    } else if(b.role===2) {
      dot(0,34,15,'#734011',navy,1.6)
      littleKey(0,34,.83)
    } else if(locked) {
      local(0,30,.96,-angle)
      padlock()
      end()
    } else if(b.paint%3===0) {
      capsule(-7,27,14,8,2,pal[0])
      line(navy,1,-6,40,6,40)
    } else if(b.paint%3===1) {
      dot(0,34,7,navy); dot(0,34,4,pal[0]);dot(-1,33,2,lemon)
    } else {
      for(let j=0;j<3;j++) capsule(-8+j*6,27,4,16,1,pal[0])
    }
    line(pal[1],2.3,-13,54+n,13,54+n)
    if(b.role===1 || b.paint%2) {
      capsule(-12,57+n,24,7,2,pal[1])
      line(milk,1.4,-9,60+n,9,60+n)
    } else lifesaver(0,60+n,6.7,.76)
    for(const q of [-1,1]) dot(q*13,64+n,2,navy)
    end()
  }
  function position(b) {return [left+(b.x+.5)*cell,upper+(b.y+.5)*cell]}
  function aboard(b,x,y) {
    for(let i=0;i<b.n;i++) {
      if(b.x-du[b.d]*i===x && b.y-dv[b.d]*i===y) return true
    }
    return false
  }
  function blocking(b) {
    if(b.role===3 && G.keys) return -2
    let x=b.x+du[b.d], y=b.y+dv[b.d]
    while(x>=0 && x<board().cols && y>=0 && y<board().rows) {
      const i=G.fleet.findIndex(o=>!o.out && aboard(o,x,y))
      if(i>=0) return i
      x+=du[b.d];y+=dv[b.d]
    }
    return -1
  }
  function trace(b,ok) {
    const [x,y]=position(b)
    local(x,y,cell/53,b.d*PI*.5)
    const len=[b.y,board().cols-1-b.x,board().rows-1-b.y,b.x][b.d]*53+19
    g.save()
    g.beginPath()
    g.rect(-22,-len-9,44,len-9)
    g.clip()
    for(let i=0;i<=len+24;i+=28) {
      const a=-20-i-frac(now*1.24)*28
      line(ok?'#ffffb7':'#ff9676',3.3,-8,a+7,0,a,8,a+7)
    }
    g.restore()
    end()
  }
  function draw() {
    stamp(landscape)
    for (const a of glints) {
      if(a.y>upper-30 && a.y<upper+high+30) {
        const v=.56+.44*sin(now*3+a.x*.12)
        shine(a.x+sin(now+a.y)*2,a.y,a.w*v,'#ddfff4c9')
      }
    }
    let help=-1
    const guiding=stage==='idle' || (stage==='play' && elapsed-G.last>9 && !G.depart)
    if(guiding) help=G.fleet.findIndex(b=>!b.out && blocking(b)===-1 && b.role===R.rule)
    if(guiding && help<0) help=G.fleet.findIndex(b=>!b.out && blocking(b)===-1)
    if(G.focus>=0 && !G.fleet[G.focus].out) help=G.focus
    if(help>=0) trace(G.fleet[help],blocking(G.fleet[help])===-1)
    for(let i=0;i<G.fleet.length;i++) {
      const b=G.fleet[i], [x,y]=position(b)
      if(b.out) continue
      const bob=.7*sin(now*2.2+i*1.82)
      const shift=b.bump>0?sin(b.bump*PI/.32)*cell*.145:0
      const u=x+du[b.d]*shift, v=y+bob+dv[b.d]*shift
      if(G.blocked===i && G.flash>0) {
        local(u,v,cell/53,b.d*PI*.5)
        capsule(-25,-25,50,102+53*(b.n-2),24,'#ff58505a','#ff775e',3)
        end()
      }
      ship(b,u,v,cell/53,b.d*PI*.5,b.role===3 && G.keys>0,help===i)
    }
    // A departing boat vanishes down the canal before the quayside houses.
    g.save()
    g.beginPath()
    g.rect(0,upper-38,W,high+76)
    g.clip()
    for(const b of G.fleet) {
      if(!b.out || b.age>.93) continue
      const [x,y]=position(b), offset=cell*b.age*(5+11*b.age)
      const u=x+du[b.d]*offset,v=y+dv[b.d]*offset
      const outside=max(left-u,u-left-wide,upper-v,v-upper-high)
      if(outside>cell*1.5) continue
      g.save()
      g.globalAlpha=clamp(1-outside/(cell*1.5),0,1)
      local(u,v,cell/53,b.d*PI*.5)
      g.globalAlpha*=clamp(1-b.age,.05,1)
      for(let j=0;j<17;j++) {
        const z=frac(j*.376+now*2.17)
        oval((j%2?1:-1)*(11+sin(j*3.7)*8+z*10),47+(b.n-2)*53+z*57,1.5+z*3,4+z*3,'#eaffedbe')
      }
      end()
      ship(b,u,v,cell/53,b.d*PI*.5,false)
      g.restore()
    }
    g.restore()
  }
  function dock(n) {
    const b=R.boards[n]
    return {
      pier:n, fleet:b.boats.map(v=>({...v,out:false,bump:0,age:0})),
      keys:b.boats.filter(v=>v.role===2).length, moves:b.moves,
      left:b.goal, focus:-1, blocked:-1, flash:0, depart:0, chain:0, last:-4
    }
  }
  function reset() {
    return {...dock(0),timer:R.seconds,launched:0}
  }
  function launch(i) {
    if(i<0 || G.depart>0) return
    const b=G.fleet[i]
    if (b.out || b.bump>0) return
    const [x,y]=position(b), block=blocking(b)
    if(block!==-1) {
      G.blocked=block===-2?i:block
      G.flash=.36
      G.chain=0
      b.bump=.32
      if(block!==-2) G.timer=max(0,G.timer-1)
      floatText(block===-2?'Keys first':'Blocked',x,y,block===-2?lemon:'#ffad90')
      sound('knock')
      return
    }
    b.out=true
    G.launched++
    G.moves--
    if(b.role===2) {
      G.keys--
      if(!G.keys) {
        for(const o of G.fleet) if(o.role===3) {
          const [u,v]=position(o)
          spray(u,v,lemon,8)
        }
        announce('Fleet unlocked!')
      }
    }
    if(R.rule!==1 || b.role===1) G.left--
    G.chain=elapsed-G.last<2?G.chain+1:1
    G.last=elapsed
    reward(x,y+12,80+min(6,G.chain)*15+(b.role===1?100:0),b.role===2 && !G.keys?'Open!':'')
    if(!G.left) {
      G.depart=.75
      total+=200+G.moves*60
    } else if (R.rule===1 && !G.moves) {
      finish(false,'Out of moves')
    }
    G.focus=-1
  }
  function touch(type,x,y) {
    if(type!=='tap') return
    G.focus=-1
    const u=floor((x-left)/cell), v=floor((y-upper)/cell)
    const i=G.fleet.findIndex(b=>!b.out && aboard(b,u,v))
    if (i<0) spray(x,y,'#ccfff9',6)
    else launch(i)
  }
  function key(code) {
    if(G.depart>0) return
    if(code===' ') {
      if(G.focus<0) G.focus=G.fleet.findIndex(b=>!b.out)
      launch(G.focus)
      return
    }
    const dir=code==='ArrowLeft'||code==='a'?-1:1, n=G.fleet.length
    for(let j=0;j<n;j++) {
      G.focus=(G.focus+dir+n)%n
      if(!G.fleet[G.focus].out) break
    }
  }
  function step(dt) {
    for(const b of G.fleet) {
      if(b.out) b.age+=dt
      if(b.bump>0) b.bump-=dt
    }
    G.flash-=dt
    if (G.depart>0) {
      G.depart-=dt
      if(G.depart<=0) {
        if(G.pier===2) {
          total+=round(G.timer*16)
          finish(true,'Port cleared!')
        } else {
          Object.assign(G,dock(G.pier+1))
          prepare()
          announce('Pier '+(G.pier+1)+' of 3')
          spray(X,upper+high*.5,lemon,20)
        }
      }
      return
    }
    G.timer=max(0,G.timer-dt)
    if(!G.timer) finish(false,'Tide went out')
  }
  function caption() {
    return G.launched+(G.launched===1?' boat':' boats')+' launched'
  }
  function hud() {
    const clock=ceil(G.timer)
    const goal=R.rule===1?G.left+' red  •  '+G.moves+(G.moves===1?' move':' moves'):R.rule===2 && G.keys?G.keys+' key boat'+(G.keys===1?'':'s'):G.left+(G.left===1?' boat':' boats')+' left'
    plate(15,topY-17,360,34)
    words('Pier '+(G.pier+1)+'/3',32,topY,14,milk,'left',800)
    line('#a7f4ea66',1,108,topY-8,108,topY+8)
    words(goal,194,topY,15.7,lemon,'center',850,'system-ui, sans-serif',154)
    line('#a7f4ea66',1,281,topY-8,281,topY+8)
    dot(302,topY,7.3,null,clock<12?'#ff936c':milk,1.7)
    line(milk,1.5,302,topY-4,302,topY,305,topY+2)
    words(clock+'s',338,topY,15,clock<12?'#ff936c':milk,'center',900)
    if(stage==='idle' || elapsed-G.last>8 && G.launched===0) {
      hint(['Tap to clear every boat','Launch the red ferries','Launch keys to unlock'][R.rule],2)
    } else {
      const phrase=G.depart>0?'Pier clear!':R.rule===1?'Free the red ferries':G.keys?'Release the key boats':'Follow the arrows'
      plate(50,hintY-15,268,30)
      words(phrase,67,hintY,13.2,milk,'left',800)
      words(total.toString(),300,hintY,15,lemon,'right')
    }
  }
  return {prepare,reset,draw,step,touch,key,caption,hud}
})()
