/* Stage backdrops are painted once per chamber at display resolution. */
const StudioScene=(()=>{
  'use strict'
  const {sin,cos,PI}=Math
  const skies={
    meadow:{
      day:['#2283cc','#62e6ed','#fff7b1','#6fbe96','#248284'],
      dawn:['#6d66d9','#ff9ca7','#ffe79a','#bb80a8','#53659c'],
      sunset:['#83409e','#ff8168','#ffdc83','#bb6573','#6d407b'],
      aurora:['#252477','#29839b','#90ffca','#3b84a0','#2c416f']
    },
    reef:{
      day:['#a8f5ed','#199fca','#136393','#11528f','#133765'],
      dawn:['#feedc0','#4cccd2','#217ea7','#185999','#1d366c'],
      sunset:['#ffa19c','#7969c0','#343880','#383379','#292058'],
      aurora:['#85ffcb','#1a9fa0','#0f567f','#273e88','#24236b']
    },
    moonport:{
      day:['#312c94','#5366da','#82d4f1','#467ac1','#383579'],
      dawn:['#2c216b','#8a62cf','#ff9e98','#783a96','#46337d'],
      sunset:['#311746','#7c287d','#ff9176','#9f4479','#4c215e'],
      aurora:['#141852','#2f389e','#4edfd6','#487dba','#292772']
    }
  }
  function kit(g) {
    const {at,end,both,path,grad,fill,oval,box,line,poly,glow,star,flower,item}=StudioPaint.kit(g)
    const ink='#22204a'
    function cloud(x,y,s,light=true) {
      at(x,y,s)
      const base=light?'#fff9dc':'#ffccd2'
      const shade=light?'#ffd6b5':'#df9cba'
      path('M-70 8 Q-77 -7 -53 -10 Q-48 -30 -27 -20 Q-17 -51 14 -34 Q23 -30 23 -22 Q52 -36 56 -8 Q77 -7 72 8Z',base)
      path('M-69 8 Q-42 2 -30 5 Q-23 -10 -5 -3 Q12 -18 26 -7 Q43 -15 48 -2 Q63 -6 71 8Z',shade)
      line([-52,13,19,13],base,1.6)
      line([32,15,62,15],base,1.3)
      end()
    }
    function hill(x,y,s,col) {
      at(x,y,s)
      path('M-68 10 C-41 -12 -55 -130 -9 -136 Q26 -142 30 -68 Q57 -63 65 10Z',col)
      path('M-48 -41 Q-30 -67 -30 -116 Q-19 -132 0 -131 Q-29 -98 -14 -51 L-34 -63 -39 -41Z','#fffacd26')
      end()
    }
    function sprig(x,y,s,rot,colors) {
      at(x,y,s,rot)
      path('M0 0 Q-28 -54 -9 -96 Q1 -122 12 -97 Q32 -55 0 0Z',colors[0],colors[2],1.8)
      path('M0 -5 Q-2 -73 3 -104 Q24 -55 0 -5Z',colors[1])
      line([0,-6,2,-73],colors[2],1.2)
      for(let i=0;i<4;i++)line([0,-22-14*i,-10,-34-13*i],colors[2],1.1)
      end()
    }
    function rotor(x,y,size,rotation) {
      at(x,y,size,rotation)
      for(let i=0;i<4;i++) {
        at(0,0,1,i*PI/2)
        line([0,-45,0,0],'#8b4654',3.5)
        poly([0,-10,1,-43,14,-39,12,-16],'#fff5bc','#ac5952',1.8)
        line([2,-40,11,-37],'#ff6961',4)
        line([1,-30,12,-28],'#eb9961',2)
        end()
      }
      oval(0,0,7,7,'#ffbf42','#853d50',2)
      oval(-1,-1,3,3,'#fff8b0')
      end()
    }
    function cottage(x,y,s,mill) {
      at(x,y,s)
      const timber='#823745'
      if(mill) {
        poly([-26,0,-14,-69,16,-69,26,0],grad(-70,0,'#ffdf9c','#ffefa9','#d87d43'),timber,2)
        path('M-22 -65 Q0 -111 22 -65Z','#dc3a4b',timber,3)
        box(-9,-24,18,24,6,timber)
        box(-6,-20,10,20,5,'#c76135')
        oval(0,-43,8,10,timber)
        line([-19,-34,19,-34],timber,3)
        line([-18,-32,18,-32],'#f8a54b',2)
        rotor(0,-65,1,.34)
      } else {
        box(-26,-37,52,41,5,'#ffd883',timber,2.4)
        box(11,-58,9,25,2,'#d6744a',timber,2)
        path('M-35 -34 L-9 -61 Q0 -69 8 -61 L34 -34 Q29 -25 17 -30 Q13 -25 0 -31 Q-10 -24 -17 -30 Q-30 -25 -35 -34Z',grad(-64,-26,'#ff9966','#e83d58'),timber,3)
        oval(0,-46,6,6,'#ffcb53',timber,2)
        box(-7,-22,14,23,6,'#8c4457')
        both(()=>box(14,-22,8,10,3,'#fff89f',timber,1.7))
      }
      end()
    }
    function island(x,y,s,mill=false) {
      at(x,y,s)
      path('M-84 -5 L-65 31 -46 26 -33 52 -16 46 -6 71 6 62 14 37 33 31 40 41 70 22 81 -6Z',grad(-5,57,'#ef9956','#924856','#714266'),'#683c60',3)
      poly([-42,8,-18,14,-33,46], '#be694b')
      poly([-8,5,9,51,24,9],'#f69a4f')
      for(let j=-2;j<=2;j++)oval(j*28,-7,25,14,j%2?'#50b452':'#2e975e')
      cottage(mill?13:-8,-8,mill?.93:1.08,mill)
      path('M-84 -8 Q-60 -17 -25 -8 Q4 -15 35 -7 Q76 -13 82 -8 Q73 13 55 7 Q46 23 23 9 Q5 26 -16 8 Q-28 14 -38 8 Q-65 17 -84 -8Z',grad(-11,16,'#e5ff5c','#56c74a','#189774'),'#1d6567',2.3)
      for(let i=0;i<6;i++)flower(-64+i*21,-7+3*sin(i*3),4,i%2?'#fff8db':'#fe717a')
      path('M-51 9 Q-40 28 -50 45 M-49 23 Q-60 28 -45 33',null,'#48aa66',3)
      end()
    }
    function meadow(h,C,r) {
      const y0=h*.63
      glow(288,h*.28,202,'#fff6b4ad')
      oval(288,h*.28,56,56,'#fffaaf')
      oval(288,h*.28,49,49,'#fffcca')
      for(let i=0;i<14;i++) {
        at(287,h*.28,1,i*PI/7)
        line([0,-67,0,-78-r()*8],'#fffab570',2.5)
        end()
      }
      g.save();g.globalAlpha=.32
      for(let j=0;j<5;j++) {
        g.beginPath()
        g.arc(126,h*.51,237-10*j,Math.PI,2*Math.PI)
        g.lineWidth=10
        g.strokeStyle=['#ff5e74','#ffae4b','#fffa81','#59e294','#5881e8'][j]
        g.stroke()
      }
      g.restore()
      for(let i=0;i<14;i++){
        g.save();g.globalAlpha=.38+r()*.39
        cloud(r()*420,h*(.08+r()*.57),.42+r()*.98,i%4!==0)
        g.restore()
      }
      for(let i=0;i<13;i++)hill(-7+i*38,y0,(.49+r()*.77),C[3])
      fill(0,y0,420,h-y0,grad(y0,h,C[3],C[4]))
      for(let i=0;i<8;i++)hill(i*85,h*.8,r()*.8+.64,C[4])
      g.save();g.globalAlpha=.82
      island(52,h*.36,.62,true)
      island(384,h*.51,.78)
      g.restore()
      cloud(345,h*.69,1.3)
      cloud(38,h*.77,1.6)
      pathGround(h,'#5eae4d','#1e7563')
      cottage(347,h-82,1.28,true)
      cottage(54,h-55,1.06,false)
      pathGround(h+34,'#b5ed4a','#2a8a4c')
      for(let i=0;i<27;i++) {
        const x=420*r()
        const y=h-45+r()*50
        const s=7+r()*12
        sprig(x,y,.26+r()*.25,r()*1.5-.78,['#8de957','#32b66b','#287262'])
        flower(x,y-s*2,s,i%3===0?'#fff6c9':i%3===1?'#ff6786':'#ffb836',i*.43)
      }
    }
    function pathGround(h,light,dark) {
      at(0,h)
      path('M-8 -105 Q66 -122 214 -62 Q350 -105 440 -90 L440 25 -10 25Z',grad(-117,20,light,dark))
      path('M-6 -105 Q69 -120 184 -72 Q109 -91 -6 -83Z','#ffff9830')
      end()
    }
    function coral(x,y,s,angle,color) {
      at(x,y,s,angle)
      const d='M0 1 Q-11 -27 4 -57 L0 -91 M1 -37 Q-38 -47 -33 -74 M-28 -54 Q-54 -47 -52 -78 M4 -52 Q32 -45 31 -77 M24 -59 Q43 -56 47 -91 M2 -69 Q-17 -71 -14 -97'
      path(d,null,'#37264e',13)
      path(d,null,color,10)
      line([-1,-3,-1,-23,4,-42],'#ffebcd66',2)
      for(const [px,py] of [[0,-91],[-33,-74],[-52,-78],[31,-77],[47,-91],[-14,-97]])oval(px,py-1,4.7,4.7,'#fff7cfaa')
      end()
    }
    function fish(x,y,size,c) {
      at(x,y,size)
      poly([-8,0,-18,-6,-17,6],c)
      oval(0,0,10,6,c)
      oval(5,-1,1,1,'#fff4b3')
      end()
    }
    function reef(h,C,r) {
      glow(145,26,206,'#fffbd2b3')
      for(let i=0;i<12;i++) {
        const x=r()*480
        poly([x,-5,x+6+r()*28,-5,x-80,h*.75,x-143,h*.77],grad(0,h*.72,'#eaffd674','#efffff00'))
      }
      for(let i=0;i<21;i++) {
        const y=r()*58
        const x=r()*450-10
        oval(x,y,r()*68+20,r()*5+1,'#dcffef4f')
      }
      // The distant whale and its escort.
      at(234,h*.26,1.04,-.18)
      g.globalAlpha=.34
      path('M-83 0 Q-111 -26 -120 -22 Q-122 -4 -93 8 Q-118 14 -118 34 Q-85 33 -81 13 C-16 48 71 37 88 -1 Q90 -33 36 -39 Q-13 -40 -44 -14 Q-70 2 -83 0Z',C[4])
      path('M-7 12 Q-12 41 -44 48 Q-50 28 -33 21Z',C[4])
      oval(62,-13,2,2,'#d5fffa')
      end()
      for(let i=0;i<26;i++)fish(60+r()*330,h*(.31+r()*.17),.24+r()*.47,'#1a4b8977')
      for(let i=0;i<6;i++) {
        const x=-6+i*93
        const ht=h*(.13+r()*.34)
        box(x,h-ht,55,ht+5,8,C[4]+'7b')
        box(x-8,h-ht,71,18,4,C[4]+'77')
        fill(x+8,h-ht+22,7,ht,'#b8ffff17')
      }
      pathGround(h+18,'#3e6399','#102756')
      for(const sign of [-1,1]) {
        const x=sign<0?0:420
        for(let j=0;j<9;j++)sprig(x-sign*r()*39,h-10,1.05+r()*1.67,-sign*(.06+r()*.62),['#35d6b0','#11869d','#0c5072'])
      }
      coral(51,h-49,1.05,.05,'#ff5875')
      coral(397,h-66,1.22,-.23,'#ff8558')
      coral(288,h+23,.91,-.18,'#de6fff')
      pathGround(h+59,'#7c8fd0','#4254a0')
      for(let i=0;i<32;i++)oval(r()*420,h-r()*51,r()*13,r()*7,'#70caec50')
      for(let i=0;i<52;i++) {
        const x=r()*420,y=r()*h,s=1+r()*6
        oval(x,y,s,s,'#bbfaff14','#adfff957',.9)
        oval(x-s*.3,y-s*.45,s*.35,s*.2,'#f2ffffa6')
      }
    }
    function tower(x,y,size,cap) {
      at(x,y,size)
      box(-29,-55,58,260,5,grad(-50,98,'#674199','#312c72','#241843'),ink,2)
      fill(-26,-44,8,177,'#aa79eb52')
      both(()=>{
        box(22,-77,6,182,2,'#cd755e',ink,1.5)
        oval(25,-76,6,6,'#ffde85',ink,1.5)
      })
      path('M-30 -54 Q-30 -91 0 -109 Q30 -91 30 -54Z',grad(-105,-54,cap,'#9d5396'),ink,2)
      path('M-15 -56 Q-14 -92 0 -107 Q15 -94 15 -56 M0 -105 L0 -124',null,'#ffce87',2.2)
      oval(0,-125,4.5,4.5,'#ffea99',ink,1.8)
      box(-33,-58,66,8,3,'#e79a65',ink,2)
      for(let j=0;j<4;j++)for(let i=-1;i<=1;i++){
        box(i*15-4,-40+25*j,8,13,4,'#ffdd8a',ink,1)
        line([i*15-4,-35+j*25,i*15+4,-35+j*25],'#d68176',1.3)
      }
      end()
    }
    function planet(x,y,size) {
      at(x,y,size,-.23)
      oval(0,0,53,14,null,'#ffdc87',4)
      oval(0,0,33,33,grad(-34,34,'#ffe8b3','#ff9772','#b14498'),ink,1.8)
      path('M-52 0 C-48 22 48 22 52 0',null,'#ffe880',4.2)
      path('M-24 -10 Q2 -2 31 -7',null,'#f2c089',4)
      end()
    }
    function port(h,C,r) {
      for(let i=0;i<157;i++) {
        const x=r()*420,y=r()*h*.81,s=r()*1.7
        if(i%13===0)star(x,y,3+s*2,'#fbedffad')
        else oval(x,y,s,s,'#fff4dc8c')
      }
      const x=101+r()*138,y=h*.26
      glow(x,y,180,'#ffc4a686')
      oval(x,y,76,76,grad(y-70,y+70,'#fffadd','#ffd48c','#fe8d94'))
      oval(x,y,86,86,null,'#ffdfb852',1.5)
      for(let i=0;i<15;i++) {
        const q=r()*2*PI,radius=r()*58,s=4+r()*11
        oval(x+cos(q)*radius,y+sin(q)*radius,s,s*.8,'#e4789236')
      }
      planet(363,h*.36,.82)
      for(let i=0;i<8;i++){
        g.save();g.globalAlpha=.16
        cloud(r()*420,h*(.46+r()*.25),.85+r(),false)
        g.restore()
      }
      for(let i=0;i<18;i++) {
        const xx=i*29-10,hh=h*(.10+r()*.22)
        box(xx,h-hh,24,hh+2,3,C[4])
        fill(xx+5,h-hh-14,5,20,C[4])
        for(let k=0;k<hh/18;k++){
          fill(xx+6,h-hh+7+k*18,4,7,'#ffd89e83')
          fill(xx+14,h-hh+7+k*18,4,7,'#fe86ce69')
        }
      }
      at(203,h*.78)
      path('M-212 -30 Q-92 20 97 -5 Q161 -18 228 -53',null,'#30234c',10)
      path('M-212 -30 Q-92 20 97 -5 Q161 -18 228 -53',null,'#ef9a74',2.6)
      end()
      tower(24,h-86,1.32,'#ffd58b')
      tower(397,h-108,1.48,'#9ffff3')
      tower(302,h-14,.95,'#ff958f')
      tower(118,h-13,.76,'#97cbff')
      pathGround(h+46,'#523581','#1f143d')
    }
    function paint(d,seed,w,h,level=0) {
      const r=StudioEngine.random(seed^Math.imul(level+5,17037))
      const z=w/420,ht=h/z
      at(0,0,z)
      const colors=skies[d.world][d.light]
      fill(0,0,420,ht,grad(0,ht,...colors))
      if(d.world==='meadow')meadow(ht,colors,r)
      else if(d.world==='reef')reef(ht,colors,r)
      else port(ht,colors,r)
      for(let j=0;j<430;j++) {
        const x=r()*420,y=r()*ht,s=r()*1.4
        oval(x,y,s,s,r()>.5?'#fffcea17':'#2517410c')
      }
      fill(0,0,420,ht,grad(0,ht,'#14132b68','#130e3106','#180e320b','#15123712','#100d3680'))
      end()
    }
    function weather(d,seed,w,h,t) {
      const r=StudioEngine.random(seed^591075)
      const size=w/420
      g.save()
      for(let i=0;i<(d.weather==='lanterns'?10:24);i++) {
        const x=r()*w+sin(t*.92+i)*11*size
        const y0=r()*h
        const vy=(11+r()*25)*size
        const y=((y0-t*vy)%h+h)%h
        const s=size*(.8+r()*2.4)
        g.globalAlpha=.45+sin(t*1.4+i)*.17
        switch(d.weather) {
          case 'bubbles':
            oval(x,y,s*2.6,s*2.6,'#cefff622','#cafaff',size)
            oval(x-s,y-s,s*.61,s*.61,'#fff')
            break
          case 'lanterns':
            glow(x,y,12*s,'#ffca4288')
            box(x-2*s,y-3*s,4*s,6*s,s,'#ffb967')
            box(x-s,y-2*s,2*s,3*s,s,'#fff5b3')
            break
          case 'petals':oval(x,h-y,s,s*2,'#ffc2e5',null,0,t*2+i);break
          case 'meteors': {
            const xx=(x+t*vy*2)%w
            line([xx-14*s,h-y-5*s,xx,h-y],'#ffefa888',size)
            star(xx,h-y,s*1.8,'#ffffd4')
            break
          }
          case 'pollen':oval(x,y,s,s,'#fffba9');break
          default:star(x,y,s*2.9,'#fff8af',t*.5)
        }
      }
      g.restore()
    }
    return {paint,weather,cloud,fish,tower,coral,planet,island,rotor,sprig}
  }
  return {kit}
})()
