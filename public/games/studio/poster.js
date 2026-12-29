// Key art comes from the same first stage, character and collectible as the game.
// Keep the top right clear for the bookmark and the bottom third for the title.
function drawStudioPoster(g,d,seed,wide=false) {
  const {at,end,path,grad,fill,oval,box,line,poly,glow,star,flower,hero,item,enemy}=StudioPaint.kit(g)
  const {cloud,coral,planet,fish,sprig,tower}=StudioScene.kit(g)
  const {sin,cos,PI}=Math
  const roll=StudioEngine.random(seed^0x172bdd7)
  const a=d.stages[0], pilot=d.pilot, sea=d.world==='reef', space=d.world==='moonport'
  const ink='#24193f',cream='#fffbd6', flash='#b1ffff',gold='#ffcc41',night='#33235b'
  const w=wide?1440:720, left=360-w/2, right=left+w
  const X=x=>360+(x-360)*(wide?1.93:1)
  const light=['day','dawn','sunset','aurora'].indexOf(d.light)
  const palette=(space?[
    ['#231859','#494dd2','#63ecfb','#ebfcff','#5640a1'],
    ['#231461','#6943cd','#9fcfff','#ffbfba','#452b87'],
    ['#35103e','#aa2675','#fe7347','#ffda69','#82245f'],
    ['#151743','#2c329c','#1aaccd','#a7ffd7','#57379c']
  ]:sea?[
    ['#fffa9a','#5df1da','#099aca','#2850a0','#093887'],
    ['#ffd2ae','#92e5ed','#2e88c7','#466bbe','#30549b'],
    ['#ff9872','#db70b8','#786cce','#386baf','#332a85'],
    ['#52ffc7','#16c4ce','#2249bb','#302272','#291c76']
  ]:[
    ['#2766c7','#2ebede','#a7f4f7','#ffffb9','#218873'],
    ['#5753bc','#ed8eb6','#ffb999','#fffbab','#b9517f'],
    ['#7438bc','#ef5989','#ff9747','#ffe48c','#773379'],
    ['#271869','#194994','#16c7b4','#bbfbb1','#1d6863']
  ])[light]
  const hue=space?['#88f2ff','#ffc9da','#ffe18a','#7cffe9'][light]:sea?'#a4fdf2':'#fff699'
  const time=.26+roll()*.35, wind=roll()*2-1
  at(wide?300:0,wide?-78:0,wide?5/6:1)
  fill(left,0,w,1080,grad(0,930,palette[0],palette[1],palette[2],palette[3],palette[4]))

  function flare(x,y,s,c=cream) {
    glow(x,y,s*2.4,c+'98')
    star(x,y,s,c,.13)
    star(x,y,s*.58,'#ffffff',.88)
  }
  function burst(x,y,size,n,tint) {
    at(x,y,size)
    for(let j=0;j<n;j++) {
      at(0,0,1,PI*2*(j+roll()*.32)/n)
      const tip=-.63-roll()*.67
      poly([-.02,-.1,-.076,tip,.026,tip,.06,-.13],tint)
      end()
    }
    end()
  }
  function bubble(x,y,r) {
    at(x,y,r/40,-.16)
    oval(0,0,40,40,'#bdf6ff16','#9bffff99',2)
    path('M-32 -12 Q-26 -28 -11 -32',null,'#fffdecd9',4)
    path('M31 15 Q24 29 8 33',null,'#ffaaffbf',3)
    oval(-1,-34,3.2,2,'#fff')
    end()
  }
  function streak(x,y,s,theta,tint) {
    at(x,y,s,theta)
    path('M-110 -1 L-2 -3 Q7 0 -2 3Z',tint)
    end()
  }
  function sun(x,y,r) {
    glow(x,y,r*2.2,'#ff9369bb')
    oval(x,y,r*1.12,r*1.12,null,'#ffffbf5a',4)
    oval(x,y,r,r,grad(y-r,y+r,'#fffeda','#ffdf74','#ff9075'))
    oval(x,y,r,r,null,'#fff9bd',3)
  }
  function harbor() {
    const warm=light===2
    if(warm){
      const x=X(272+wind*40)
      sun(x,403,238)
      for(let j=0;j<5;j++)fill(left,412+j*33,w,3+j*2,'#fc665978')
    }else{
      const x=X(pilot==='blaster'?359:315+wind*109),y=277+wind*35
      glow(x,y,307,'#fca7f4ba')
      oval(x,y,146,146,grad(y-150,y+135,'#c1ffff','#86d7ff','#d8a7ff'))
      oval(x,y,146,146,null,'#fff6fb',5)
      for(let i=0;i<8;i++){
        const theta=roll()*2*PI,s=8+roll()*24,r=57+roll()*56
        oval(x+r*cos(theta),y+r*sin(theta),s,s*.75,'#704dc539')
      }
      at(x,y,1,-.28)
      path('M-132 -46 C-427 -34 -188 95 187 47 Q343 20 132 -42',null,'#fff1be',11)
      path('M-132 -52 C-437 -40 -194 110 187 56 Q354 23 132 -48',null,'#ffa7e7',3)
      end()
    }
    for(let j=0;j<(wide?34:23);j++){
      const x=left+w*roll(),y=roll()*637,s=2+roll()*7
      if(j%4)oval(x,y,s*.5,s*.5,'#fff2bcc0')
      else star(x,y,s*1.55,'#ffffdc')
    }
    if(!warm&&!wide)planet(X(650),347,1.31)
    const base=wide?785:879
    for(let j=0;j<(wide?21:13);j++){
      const x=left+w*j/(wide?20:12), y=base-95-roll()*155
      box(x-36,y,65,480,6,palette[4]+'bb')
      line([x-21,y-21,x-21,y+57],palette[4]+'af',9)
      for(let i=0;i<3;i++)box(x-21,y+i*34+10,12,18,4,i%2?'#ff9c8c':'#ffeea2')
    }
    path('M-430 505 Q-83 863 390 721 Q667 655 1140 478',null,night,16)
    path('M-430 503 Q-83 861 390 719 Q667 653 1140 476',null,'#ffce7c',4)
    tower(left+64,base+24,2.39,warm?'#ff9e47':flash)
    tower(right-36,base-41,2.04,warm?'#ffdb61':'#ff8aad')
    if(wide)planet(right-156,218,1.84)
  }
  function lagoon() {
    glow(X(151),81,410,'#fffee995')
    for(let j=0;j<10;j++){
      const x=left+w*1.17*roll(),r=18+roll()*52
      poly([x,0,x+r,0,x-227,800,x-216-r*3,800],grad(0,800,'#fff9cc76','#f3ffcc00'))
    }
    for(let j=0;j<13;j++)fish(left+w*roll(),122+roll()*300,.6+roll()*1.23,'#06378058')
    for(let j=0;j<6;j++){
      const x=left+j*(w/5),y=560+roll()*237
      box(x-39,y,78,556,12,palette[4]+'82')
      box(x-54,y,108,24,6,palette[4]+'b3')
      line([x-22,y+35,x-22,y+367],'#abe9ff32',10)
    }
    coral(left+66,902,3.28,.16,'#ff6b68')
    coral(right-23,973,3.98,-.17,'#fa71ad')
    for(let j=0;j<7;j++)bubble(left+roll()*w,109+roll()*600,4+roll()*26)
  }
  function valley() {
    sun(X(187+roll()*312),295,128)
    for(let i=0;i<7;i++)cloud(left+roll()*w,140+roll()*411,1.12+roll()*1.49,i%4!==0)
    for(let i=-1;i<=1;i++){
      const x=360+i*460
      at(x,550+i*55)
      path('M-313 363 L-105 132 -52 195 47 12 91 128 150 86 270 275 311 378Z',palette[4]+'c4')
      poly([6,89,47,12,76,89,48,66,32,83,26,68],'#fffeefce')
      end()
    }
    path('M-385 592 Q-45 504 258 778 Q713 660 1122 557 L1122 1099 -385 1099Z',grad(665,1000,'#bff951','#34b768','#165966'),ink,7)
    for(const side of [-1,1]){
      const x=360+side*(w/2-62)
      sprig(x,946,2.32,-side*.45,['#edff71','#73d850','#1e7c5d'])
      flower(x,780,86,side>0?'#ffc043':'#ff6475',.4)
    }
  }
  if(space)harbor()
  else if(sea)lagoon()
  else valley()
  // Ground the scene in the first chamber's weather.
  for(let j=0;j<(wide?15:10);j++){
    const x=left+roll()*w,y=68+roll()*727,s=6+roll()*15
    if(d.weather==='lanterns'){
      glow(x,y,2.9*s,'#ffae40db')
      box(x-s*.56,y-s*.82,s*1.12,s*1.64,s*.26,grad(y-s,y+s,'#ff7957','#fff585','#ff9147'))
      line([x-s*.32,y+s*.91,x+s*.32,y+s*.91],'#ffcf67',3)
    } else if(d.weather==='bubbles')bubble(x,y,s*1.17)
    else if(d.weather==='meteors')streak(x,y,s*.09,-.74,'#d6fffba8')
    else if(d.weather==='petals')oval(x,y,s*.3,s*.61,'#ffbedbda',null,0,roll()*PI)
    else if(d.weather==='sparks')star(x,y,s*.85,'#fff8c8',.19)
    else oval(x,y,s*.39,s*.39,'#fff7aabe')
  }
  function prize(x,y,size,index=0){
    const icon=a.goal==='relay' && index%2?'heart':a.treasure
    glow(x,y,size*.77,'#fff345a1')
    if(a.goal==='rescue'){
      bubble(x,y,size*.52)
      hero(d.hero,x,y,size*.84,time,.13,'smile',-1)
    }else item(icon,x,y,size,time)
    flare(x+size*.34,y-size*.24,size*.129)
  }
  function foe(x,y,size,theta){
    glow(x,y,size*.7,'#ff597080')
    enemy(a.enemy,x,y,size,time,theta)
    if(a.goal==='boss'){
      at(x,y-size*.33,size/100,theta)
      path('M-17 1 L-20 -16 -7 -10 0 -23 7 -10 20 -16 16 1Z',grad(-19,3,'#fff990','#ff993d'),ink,3.3)
      oval(0,-7,4,4,'#fb4a81',ink,1.7)
      end()
    }
  }
  function pilotAt(x,y,size,angle,mood,face=1){
    const z=d.hero==='Bunny'?.81:d.hero==='Moth'?.84:1
    glow(x,y,size*.62,hue+'b7')
    hero(d.hero,x,y+(d.hero==='Bunny'?29:0),size*z,time,angle+wind*.061,mood,face,1)
  }
  function jump(){
    const x=X(268)+wind*12,y=457
    // A scarf-shaped contrail rises into the next pair of relay prizes.
    burst(x,y,521,16,'#ffe18242')
    at(x,y,wide?1.53:1,0,1)
    path('M-19 -62 Q-218 -17 -255 173 Q-313 378 -612 334 C-279 520 -161 298 -119 190 Q-96 95 19 55Z',grad(0,351,'#fff169','#ff9c29','#ff4557'),ink,13)
    path('M-172 112 C-245 236 -264 421 -523 376 C-203 515 -145 131 -104 117Z','#ff5e4b')
    path('M-228 124 C-291 222 -217 394 -598 346 C-199 427 -268 208 -176 155Z','#fffdab')
    end()
    for(let i=0;i<6;i++){
      const q=i/5
      streak(x-101-284*q,y+40+q*251,.72+q,-.57,'#fffad6c0')
    }
    const tx=X(546),ty=279+wind*15
    for(let i=0;i<4;i++)oval(x+(tx-x)*(.4+i*.12),y-(y-ty)*(.42+i*.12),6,6,cream)
    prize(X(d.hero==='Bunny'?399:323),wide?203:151,128,1)
    prize(tx,ty,217)
    foe(X(572),581,225,-.22)
    pilotAt(x,y,476,-.21,'win')
    flare(x-155,y+165,24)
    flare(x+141,y-171,27)
  }
  function shoot(){
    const x=X(467),y=478,tx=X(165),ty=247
    const cx=x-106,cy=y+118,theta=Math.atan2(ty-cy,tx-cx)
    const distance=Math.hypot(ty-cy,tx-cx)
    burst(tx,ty,492,13,'#98fff943')
    for(let i=0;i<10;i++)streak(x+roll()*360,y+roll()*421,1.1+roll(),theta,'#e4feff5d')
    foe(X(d.hero==='Bunny'?415:504),wide?229:180,190,.21)
    prize(tx,ty,212)
    pilotAt(x,y,486,.19,'wink',-1)
    at(cx,cy,1,theta)
    // The amber nozzle and star bolt match the blaster in the playfield.
    const tip=196,bolt=distance-119
    glow(tip+51,0,159,'#93faffff')
    poly([159,-22,bolt,0,161,22],'#fffcec')
    line([tip,0,bolt-12,0],'#ffe05a',27)
    line([tip,0,bolt,0],'#fffad4',10)
    star(bolt,0,56,cream,.02)
    star(bolt,0,32,'#fff',.74)
    if(wide)flare(302,0,25,flash)
    box(-41,-48,213,96,21,grad(-48,48,'#fffb9c','#ffc442','#eb6c34','#bd3557'),ink,12)
    box(0,-28,84,54,14,night,ink,7)
    for(let j=0;j<3;j++)box(11+j*24,-20,14,34,4,j===2?gold:flash)
    line([20,-36,102,-36],'#ffffb4',7)
    box(113,-62,82,124,20,grad(-58,53,'#fff8c5','#ffcd39','#df5258'),ink,12)
    box(135,-54,27,108,9,grad(-50,52,'#bbfffd','#4dd1f0','#3466ca'),ink,7)
    oval(-28,0,55,55,grad(-57,52,'#ffa449','#fd424d','#ae2649'),ink,12)
    oval(-28,0,32,32,grad(-34,26,'#fff','#55eff7','#566ad5'),ink,7)
    star(-28,-4,25,'#fffff7',.21)
    end()
    flare(cx+149*cos(theta),cy+149*sin(theta)-38,20)
    flare(X(577),603,25,flash)
    if(wide)prize(X(676),365,121,1)
  }
  function glide(){
    const x=X(356)+wind*25,y=447
    for(let i=0;i<15;i++)streak(X(31+roll()*752),154+roll()*545,1+roll()*1.8,2.94,'#ffffff80')
    if(d.hero==='Bunny')foe(X(119),208,177,.19)
    else foe(X(137),263,216,.19)
    prize(X(d.hero==='Bunny'?500:456),wide?189:149,155)
    prize(X(611),303,111,1)
    at(x,y,1,-.19)
    glow(180,196,552,'#81fffbd3',.38)
    for(let i=0;i<4;i++)poly([132,114+i*31,1042,110+i*46,147,146+i*32],i%2?'#ffffaa':'#68e8ff')
    path('M-346 78 Q-32 191 294 106 Q275 220 31 234 Q-226 244 -346 78Z',grad(112,240,'#ffffb5','#ffb737','#fb525a'),ink,15)
    path('M-247 168 Q-68 222 202 180 Q-101 256 -247 168Z','#b72760')
    line([-51,231,102,224,171,208],ink,27)
    line([-51,231,102,224,171,208],flash,13)
    end()
    pilotAt(x,y-29,435,-.27,'smile',-1)
    at(x,y,1,-.19)
    path('M-346 78 Q-28 159 302 92 Q154 202 -101 169 Q-238 155 -346 78Z',grad(96,183,'#fffdbc','#ffcb3d','#f07446'),ink,12)
    path('M-203 117 Q-27 154 197 118',null,'#fffddd',8)
    for(let i=0;i<3;i++)oval(90+i*34,140-i*6,10,8,flash,ink,5)
    end()
    flare(x-293,y+167,34)
    flare(x+228,y+128,21)
  }
  function orbit(){
    const x=X(237),y=488
    const ring=wide?1.54:1
    glow(371,410,501,'#201576a8')
    at(359,423,1,-.31)
    for(const n of [0,1]){
      const rx=(247+n*145)*ring,ry=169+n*132
      oval(0,0,rx,ry,null,ink,21)
      oval(0,0,rx,ry,null,n?'#fff2a3':flash,12)
      for(let i=0;i<14;i++){
        const t=PI*i/7
        oval(rx*cos(t),ry*sin(t),8,8,'#fff',ink,3)
      }
    }
    end()
    prize(X(365),wide?207:159,151)
    prize(X(568),437,171,1)
    foe(X(548),662,203,-.16)
    for(let i=0;i<5;i++)streak(x-83+i*17,y+111+i*16,1.37,-1.78,'#ffffcb')
    pilotAt(x,y,422,-.32,'win')
    flare(X(381),632,28)
    flare(X(103),228,26)
  }
  function dash(){
    const x=X(419),y=422
    const mint='#99ffeb'
    burst(x,y,596,14,'#fffef033')
    at(x,y,wide?1.55:1,0,1)
    // A sharply changing direction is the key to chaining spring dashes.
    const trace='M-732 442 L-64 331 -327 196 2 -12'
    for(const [w,c] of [[101,ink],[82,'#199bd9'],[47,mint],[13,'#fffde9']])path(trace,null,c,w)
    oval(-322,197,50,50,night,ink,8)
    oval(-322,197,39,39,'#448afd',mint,8)
    star(-322,197,31,cream)
    for(let j=0;j<4;j++){
      const px=-177+j*47,py=285+j*10
      line([px,py-24,px+18,py,px-3,py+20],cream,8)
    }
    end()
    foe(X(127),241,225,.22)
    prize(X(d.hero==='Bunny'?297:515),wide?200:155,153)
    if(a.goal==='relay'||wide)prize(X(145),451,122,1)
    pilotAt(x,y,469,.32,'smile')
    flare(x-67,y+307,33,mint)
    flare(x-144,y-108,24,mint)
  }
  function pulse(){
    const x=X(241),y=460,tx=x+235,ty=y-94
    const c='#99fff8'
    glow(tx,ty,427,'#4334b58c')
    burst(tx,ty,521,14,'#fffee455')
    for(let i=0;i<3;i++){
      const r=133+i*105
      oval(tx,ty,r,r,'#b0ffff17',ink,16)
      oval(tx,ty,r,r,null,i%2?c:gold,9)
      oval(tx,ty,r-24,r-24,null,'#fffbeeae',4)
    }
    foe(X(122),wide?221:173,176,.13)
    prize(X(477),wide?206:150,166)
    prize(X(586),578,154,1)
    if(wide)prize(X(659),295,186)
    pilotAt(x,y,424,-.12,'wink')
    line([x+72,y+105,tx,ty],ink,41)
    line([x+72,y+105,tx,ty],gold,22)
    at(tx,ty,1,-.19)
    glow(0,0,164,'#96fffdd1')
    for(const [s,paint] of [[111,ink],[87,gold],[69,flash],[38,'#fff']])star(0,0,s,paint)
    end()
    flare(tx+126,ty+36,27)
    flare(tx-57,ty-86,18)
    flare(x-135,y+165,31)
  }
  // Only the horizontal runner has a fixed direction of travel.
  const mirror=pilot!=='hop' && ['freeze','guard','magnet'].includes(d.ability)
  at(mirror?720:0,0,mirror?-1:1,0,1)
  if(pilot==='hop')jump()
  else if(pilot==='blaster')shoot()
  else if(pilot==='orbit')orbit()
  else if(pilot==='glide')glide()
  else if(pilot==='pulse')pulse()
  else dash()
  end()
  fill(left,655,w,425,grad(655,1080,'#1c123500','#170a3778','#0b0929ed'))
  end()
}
