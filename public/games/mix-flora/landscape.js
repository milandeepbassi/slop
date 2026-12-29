// Draw once when the viewport or recipe changes. The living foreground is animated separately.
'use strict'
function landscape(ink, recipe, H, layout, cover=false) {
  const {pi,tau,sin,cos,min,max,floor,clamp,rng} = FLORA
  const {c,begin,end,alpha,grad,glow,finish,svg,oval,dot,box,polygon,line,curve,sparkle,star,
    leaf,frond,daisy,smile,wreath,flower,bud,crown,seedling,lantern,fruit,mouse}=ink
  const W=390, r=rng(recipe.seed^0x88d4b71a), night=recipe.mode===2, fruitFarm=recipe.mode===1
  const world=recipe.world
  const paint=fill=>{c.fillStyle=fill;c.fillRect(0,0,W,H)}
  const sky=[
    ['#139871','#8ddfb9','#fff2ae','#ffce77','#d67f59'],
    ['#28648d','#64cace','#fff0c9','#ffad81','#b67888'],
    ['#0da383','#98ddd6','#ffecaf','#ffa25d','#ca8659'],
    ['#3086ac','#9ed7c7','#ffebbe','#ff9b93','#b86795']
  ]
  const autumn=[
    ['#bc5555','#ff9956','#ffd060','#ffe98d','#ffc167'],
    ['#3999a0','#9cdad2','#ffdf86','#fda15e','#eb7651'],
    ['#933c6b','#fc7667','#ffb356','#ffde81','#dd6756'],
    ['#4f7493','#ffab77','#ffe5a5','#ffcc6a','#e6864a']
  ]
  const nightSky=[
    ['#0b0d38','#312065','#702681','#fc6ebe','#fba989'],
    ['#061631','#143a6d','#15688f','#64d8c5','#82e8e0'],
    ['#130d3d','#35105b','#692385','#cc58ac','#ffbca0'],
    ['#081b44','#25397d','#7755ad','#ff8099','#ffbb87']
  ]
  const orchardTrees=[
    ['#954128','#c54a22','#f07826','#d69c25','#f6a835'],
    ['#194b36','#246b39','#52923c','#91b640','#dae458'],
    ['#934322','#ad501e','#de7820','#fcaf24','#e4c62f'],
    ['#8c3644','#c44853','#ef7474','#ff9b88','#ffd695']
  ]
  const autumnLeaf=world===1?0:world===3?7:3
  function paper() {
    const paper=document.createElement('canvas')
    paper.width=paper.height=104
    const p=paper.getContext('2d')
    const data=p.createImageData(104,104)
    for(let i=0;i<data.data.length;i+=4) {
      const k=r()<.49?255:0
      data.data[i]=data.data[i+1]=data.data[i+2]=k
      data.data[i+3]=floor(r(15))
    }
    p.putImageData(data,0,0)
    begin(0,0,.63)
    c.fillStyle=c.createPattern(paper,'repeat')
    c.fillRect(0,0,W/.63,H/.63)
    end()
  }
  function clouds(x,y,s,color,shadow) {
    begin(x,y,s)
    svg('M-105 2Q-80 -1 -63 -7Q-55 -17 -41 -16Q-31 -33 -15 -27Q7 -49 26 -27Q48 -28 51 -14Q67 -18 76 -7L111 3Q61 6 18 3Q-53 14 -105 2Z',shadow)
    svg('M-103 2L-67 -4Q-60 -16 -40 -14Q-26 -32 -13 -25Q9 -48 26 -25Q40 -32 51 -12Q67 -12 72 -4L96 0Q60 -2 41 -4L-13 -4L-2 -8Q-21 -7 -28 -1Z',color)
    svg('M-77 8Q-47 4 -21 10L-73 11ZM35 9L94 6L56 12Z',color)
    end()
  }
  function sun(x,y,size) {
    dot(x,y,size*3.8,glow(x,y,size*3.8,'#fff9c9','#ffec957d','#ffea6b00'))
    for(let k=0;k<16;k++) {
      const a=pi*k/8
      polygon([x,y,x+cos(a-.08)*size*3.4,y+sin(a-.08)*size*3.4,x+cos(a+.10)*size*3.4,y+sin(a+.10)*size*3.4],'#ffef9c1b')
    }
    dot(x,y,size,grad(x,y-size,x,y+size,'#fffedd','#ffef92'), '#ffecaf',1.5)
    dot(x,y,size*1.15,null,'#fff4a69e',1.1)
    dot(x,y,size*1.33,null,'#fff4a640',.9)
  }
  function hills(y,col,height,angle=0) {
    const wave=r(tau), wave2=r(tau)
    const top=x=>y+sin(x*.014+wave)*height+sin(x*.048+wave2)*height*.21+x*angle
    const points=[-10,H]
    for(let x=-10;x<=405;x+=5)points.push(x,top(x))
    polygon([...points,405,H],col)
    return top
  }
  function farmHouse(x,y,s) {
    begin(x,y,s)
    const ink='#7c3730'
    svg('M-32 0L-32 -22L-16 -36L19 -36L36 -20L36 0Z','#b54433',ink,1.2)
    svg('M-1 -20L-17 -33L-31 -20L-31 0L-1 0Z','#f87543')
    svg('M-39 -18L-29 -37L-15 -45L22 -45L33 -38L43 -18Z','#73272a',ink,1.2)
    svg('M-15 -44L1 -34L9 -18L-37 -18L-26 -36Z','#dd4e2e')
    svg('M-37 -18L-28 -36L-15 -44L0 -36L9 -18L42 -18',null,'#ffd989',2.5)
    svg('M-26 0L-26 -17L-8 -17L-8 0M-25 -16L-9 0M-9 -16L-25 0',null,'#fff4ba',1.9)
    box(-20,-32,8,8,1,'#723539','#ffdf94',1.5)
    for(let i=0;i<3;i++)box(7+i*9,-14,5,7,.5,'#ffd182')
    line(-37,0,40,0,'#7b4a2e',3)
    end()
  }
  function landscapeDay() {
    const colors=fruitFarm?autumn[world]:sky[world]
    paint(grad(0,0,0,H*.75,...colors))
    const horizon=fruitFarm?H*.64:H*.33
    const sunX=fruitFarm?105+r(155):121+r(140)
    sun(sunX,horizon-(fruitFarm?68:70),fruitFarm?57:53)
    for(let j=0;j<8;j++) {
      const x=j%2?370-r(110):r(90)
      const y=20+horizon*.9*r()
      clouds(x,y,.4+r(.83),'#fff4c597','#ffc6a87b')
    }
    for(let j=0;j<22;j++) {
      const x=r(360), y=r(horizon)
      line(x,y,x+5+r(58),y,'#fffaba5e',1+r(1))
    }
    const far=hills(horizon,fruitFarm?'#d78a49':'#77b08a',29)
    for(let i=0;i<60;i++){
      const x=r(W),y=far(x)
      polygon([x-4,y+3,x,y-5-r(25),x+5,y+4],fruitFarm?'#d78a49':'#77b08a')
    }
    const middle=hills(horizon+34,fruitFarm?'#b97839':'#44906e',35)
    for(let j=0;j<8;j++){
      const x=r(385),y=middle(x)
      if(fruitFarm) {
        line(x,y,x,y-14,'#784a2c',1.5)
        oval(x,y-15,6,12,'#af6329')
        oval(x-2,y-18,4,8,'#e4972c')
      } else {
        oval(x,y-13,6,21,'#44906e')
      }
    }
    if(fruitFarm) {
      const arbor=hills(horizon+56,grad(0,horizon,0,H,'#a7af48','#f1b22b','#bd592a'),22)
      for(let i=0;i<9;i++) {
        const x=-20+i*50,y=arbor(x)
        curve(x,y+2,x+22,y+43,30+2*x,H-121,2*x,H,i%2?'#af7c2e51':'#ffdd5366',12+r(25))
      }
      const bx=world%2?85:280
      farmHouse(bx,arbor(bx)+6,.83)
      for(let j=0;j<7;j++) {
        const x=world%2?220+j*29:-5+j*28,y=arbor(x)
        line(x,y+4,x,y-20,'#96512d',3)
        dot(x-6,y-15,12,'#966226')
        dot(x+5,y-18,10,'#b87d26')
        dot(x-2,y-24,12,'#d38e1f')
        dot(x-5,y-28,8,'#eea730')
      }
      const edge=hills(horizon+118,'#768539',14)
      for(let j=0;j<17;j++){
        const x=j*29-22,y=edge(x)
        line(x,y-15,x+29,edge(x+29)-15,'#e9a957',5)
        line(x,y-5,x+29,edge(x+29)-5,'#e9a957',4)
        polygon([x-4,y-20,x,y-26,x+4,y-20,x+4,y+4,x-4,y+5],'#ffc778','#a95937',.9)
      }
    }else {
      hills(horizon+90,grad(0,horizon,0,H,'#186764','#286553','#102f35'),25)
    }
    for(let j=0;j<4;j++){
      const x=sunX+27+j*11,y=horizon-125+r(40)
      curve(x-6,y,x-3,y-1,x-1,y+1,x,y+3,'#5d4a4199',1.4)
      curve(x,y+3,x+1,y,x+5,y-2,x+8,y-1,'#5d4a4199',1.4)
    }
  }
  function hangingPlant(x,y,s,flip) {
    begin(x,y,s*flip,0,s)
    const ink='#5f372b'
    svg('M-15 0L2 -73L19 0M2 -73L2 -200',null,ink,2.5)
    svg('M-14 0L2 -73L18 0M2 -73L2 -200',null,'#ffde73',.9)
    dot(2,-76,5,'#ffd268',ink,1.5)
    svg('M-19 -3Q-16 19 -3 21L8 21Q17 15 20 -3Z',grad(-20,0,20,0,'#e98941','#a8472e','#752d27'),ink,1.6)
    svg('M-14 8L-9 13L-4 8L2 14L8 8L14 13',null,'#ffe384',1.3)
    box(-21,-4,43,7,3,'#e3853b',ink,1.5)
    for(let j=-2;j<3;j++) leaf(0,0,23+r(23),11+r(9),j*.55,1)
    for(let j=0;j<4;j++) {
      const x=8+j*4,y=-5
      const len=14+r(43)
      curve(x,y,x+11,4,x-3,len-10,x+8,len,'#184d36',1.3)
      for(let k=0;k<len;k+=7) leaf(x+3+k*.1,y+k,10,7,2.8*(r()>.5?-1:1),j%2)
    }
    daisy(-9,-10,8,'#ff795e')
    daisy(5,-15,6,'#fffcb8')
    end()
  }
  function archway() {
    for(const side of [-1,1]) {
      const x=195+side*15
      curve(x,0,x+30*side,55,195+side*175,-10,195+side*192,210,'#325231',8)
      curve(x,0,x+30*side,55,195+side*175,-10,195+side*192,210,'#c3b452',1.8)
      for(let j=0;j<3;j++) {
        curve(195+side*(34+j*45),-54,165+side*(75+j*50),0,195+side*(102+j*43),88,195+side*(103+j*48),220,'#35634e9c',4)
      }
    }
    for(let j=0;j<4;j++) {
      const y=32+j*33
      curve(-5,y+55,71,y-21,309,y-21,398,y+55,'#395c4494',2.2)
    }
    for(let i=0;i<14;i++) {
      const x=r(W)
      line(x,-10,x-38-r(33),H*.35,'#fffeb920',r(21))
    }
    for(const side of [-1,1]) {
      const x=side<0?0:390
      for(let k=0;k<25;k++) {
        const u=x-side*r(95)
        const y=-15+r(44)
        if(k%4===0)frond(u,y,45+r(90),pi-.62*side,k%3,7)
        else leaf(u,y,24+r(68),12+r(26),pi+r(1.4)-.7,k%3)
      }
      hangingPlant(x-44*side,89+r(29),.79,side)
    }
    hangingPlant(324,65,.45,-1)
  }
  function frame() {
    const {cx,x1,x2,y1,y2,radius}=layout
    const left=x1-radius-14, right=x2+radius+14, top=y1-radius-9, bottom=y2+radius+19
    const w=right-left
    function path() {
      c.beginPath()
      c.moveTo(left,top+38)
      c.bezierCurveTo(left,top-47,cx-56,top-24,cx,top-60)
      c.bezierCurveTo(cx+56,top-24,right,top-47,right,top+38)
      c.lineTo(right,bottom-34)
      c.quadraticCurveTo(right,bottom,right-41,bottom)
      c.quadraticCurveTo(cx+32,bottom,cx,bottom+18)
      c.quadraticCurveTo(cx-32,bottom,left+41,bottom)
      c.quadraticCurveTo(left,bottom,left,bottom-34)
      c.closePath()
    }
    begin(0,5)
    path()
    finish('#142e2d9a','#172925ad',17)
    end()
    path()
    finish(grad(0,top-62,0,bottom,'#306a5d','#0e514c','#063f40','#083136'),'#163d38',14)
    finish(null,grad(0,top-62,0,bottom,'#fff190','#bb6f2a','#814328','#db8f35'),9)
    finish(null,'#62311c',5)
    finish(null,'#eeb957',2.4)
    begin()
    path()
    c.clip()
    dot(cx,top-30,w,glow(cx,top-30,w,'#73dca14d','#43905b00'))
    for(let i=-5;i<8;i++) {
      const x=left+i*57
      line(x,top-58,x+220,bottom,'#68b59020',1)
      line(x,top-58,x-195,bottom,'#68b59020',1)
    }
    for(let i=0;i<145;i++)dot(left+7+r(w-14),top+r(bottom-top),r(1.15),'#96e9bc32')
    for(const side of [-1,1]) {
      const x=side===1?right:left
      begin(x,top+54,-side,0,1)
      svg('M5 28Q0 -67 67 -74Q88 -73 81 -61C73 -51 59 -65 71 -68M6 1Q7 -7 21 -11Q41 -16 28 -26Q21 -31 20 -22',null,'#fccc6588',1.3)
      svg('M10 -5Q37 -48 67 -48Q19 -29 10 -5','#fccc6540')
      end()
      begin(x,bottom,-side,0,1)
      svg('M7 -91Q5 -5 43 -6Q57 -6 56 -16Q54 -24 45 -20Q40 -14 48 -14M12 -47Q21 -24 34 -24',null,'#ffcd6d8a',1.2)
      end()
    }
    end()
    for(const y of [top-55,bottom+12]) {
      begin(cx,y)
      dot(0,0,12,'#804424','#b9753b',2)
      star(0,0,12,'#ffef86','#623615',1.2,8)
      dot(0,0,5,'#159e78','#56341e',1.2)
      dot(-1,-2,1.6,'#baefd4')
      end()
    }
    for(const side of [-1,1]) {
      const x=side<0?left:right
      for(let i=0;i<12;i++) {
        const y=top+24+(bottom-top-65)*i/11
        if(i%3===1)dot(x,y,3.9,'#ffd776','#572e1b',1.5)
        if((r()<.7&&i>2)||i===0)leaf(x,y,13+r(18),10+r(7),side*(1.7+r()),1+i%2)
      }
    }
    for(const side of [-1,1]) {
      const x=side===1?right:left
      for(let i=0;i<8;i++)leaf(x-4*side,bottom-16,21+r(31),16+r(9),r(3)-1.5,side===1?2:1)
      flower(x-side*6,bottom-14,13,1)
      daisy(x-side*16,bottom-4,7,'#fda882')
    }
  }
  function branch(x,y,flip,scale=1) {
    begin(x,y,scale*flip,0,scale)
    const bark='M-8 0Q14 -73 -5 -147L0 -300L38 -300Q19 -174 38 -160Q63 -137 128 -142Q162 -129 237 -142L239 -130Q171 -111 122 -121Q23 -131 27 -59L33 0Z'
    svg(bark,grad(-30,0,51,0,'#5a2722','#863626','#b95329','#9c4224'),'#702a20',2.7)
    svg('M19 -287Q5 -146 39 -139Q76 -122 112 -131M20 -1Q0 -74 30 -115Q39 -121 64 -121M8 -204Q-2 -127 6 -112Q16 -97 5 -73',null,'#f5953b',3.1)
    svg('M35 -124Q-3 -113 8 -82M35 -146Q76 -119 144 -134M85 -137Q153 -128 199 -132',null,'#6f2c22',3)
    oval(8,-137,6,13,'#6f2c22','#e47332',2,.16)
    for(let i=0;i<23;i++) {
      const x=24+i*9
      leaf(x,-136+r(11),11+r(22),10+r(7),r(3)-1.5,r()<.45?0:3)
    }
    end()
  }
  function canopy(x,y,s) {
    begin(x,y,s)
    for(let i=0;i<40;i++) {
      const u=r(200)-100,v=r(70)-35
      const color=orchardTrees[world][i%5]
      dot(u,v,15+r(25),color)
      if(i%2===1){
        leaf(u,v,32,18,r(4),autumnLeaf)
        leaf(u+10,v+10,23,16,r(4),world%2?0:3)
      }
    }
    for(let i=0;i<16;i++) {
      const u=r(200)-100,v=r(70)-22
      leaf(u,v,20,10,r(6.2),autumnLeaf)
      if(r()>.4)daisy(u,v,3+r(5),world===3?'#ffe1d9':'#fff6a7')
    }
    end()
  }
  function treeTop() {
    const y=cover?H*.31:layout.y1-layout.radius-14
    for(const side of [-1,1]) {
      const x=side===1?0:390
      branch(x,y+130,side)
      canopy(x+side*67,y-90,1)
      canopy(x+side*134,y-125,1.07)
      canopy(x+side*0,y-16,.83)
      for(let j=0;j<10;j++) {
        const u=x+side*(17+r(25)),v=y-60+r(87)
        leaf(u,v,23+r(26),13+r(19),pi+r(1.7)-.85,j%3?autumnLeaf:0)
      }
    }
    if(!cover) {
      for(let x=0;x<recipe.w;x++) {
        const u=layout.x1+x*layout.dx
        line(u,y-2,u,layout.y1,'#753624',3)
        leaf(u,y+4,17,9,r(2)-1,0)
      }
    }
  }
  function ground() {
    const warm=fruitFarm
    const color=warm?autumnLeaf:1
    for(const side of [-1,1]) {
      const x=side===1?390:0
      for(let i=0;i<30;i++) {
        const y=H*.32+H*r(.68), u=x-side*r(7)
        const n=r(24)+9
        if(i%4===0)frond(u,y,49+r(59),-side*(.2+r(.9)),warm?autumnLeaf:2)
        else leaf(u,y,n,n*.66,-side*(.2+r(1.4)),i%3?color:0)
      }
    }
    hills(H-65,grad(0,H-105,0,H,warm?'#92412e':'#145147',warm?'#4e2430':'#102831'),25)
    for(let i=0;i<48;i++) {
      const x=r(W),y=H-r(58)+9
      const s=45+r(89)
      leaf(x,y,s,r(28)+19,r(2.7)-1.35,warm?r()<.5?autumnLeaf:0:r()<.6?2:1)
    }
    for(let i=0;i<26;i++) {
      const x=r(W),y=H-r(77)
      if(i%3===0)flower(x,y,12+r(19),warm?1:i%3)
      else daisy(x,y,4+r(10),i%2?'#fff4b1':'#fa786b')
    }
    for(let i=0;i<15;i++) {
      const x=r(W)
      frond(x,H+15,75+r(90),r(1.8)-.9,warm?autumnLeaf:6)
    }
    paint(grad(0,H-105,0,H,'#081c2600',warm?'#42132bad':'#041a2bec'))
  }
  function moon(x,y,radius) {
    const p=[
      ['#70f5f7','#63aaff','#884acb','#ff91d8'],
      ['#fff7a6','#ffab7c','#be51ad','#9cf0e0'],
      ['#ffcbca','#e76bce','#822da4','#b5f6ff'],
      ['#fff9a3','#ffb08a','#c552a5','#f5cdff']
    ][world]
    begin(x,y,radius/80,-.29)
    dot(0,0,152,glow(0,0,152,p[1]+'7d',p[2]+'00'))
    oval(0,0,142,28,null,p[3]+'80',4)
    oval(0,0,134,24,null,p[3]+'5f',8)
    oval(0,0,123,20,null,p[3]+'8a',2)
    dot(0,0,80,glow(-39,-52,140,p[0],p[1],p[2],'#39277b'),p[0],1.2)
    begin()
    c.beginPath()
    c.arc(0,0,80,0,tau)
    c.clip()
    for(let i=0;i<48;i++) {
      const y=r(164)-82
      curve(-90,y,-35,y+20,51,y+13,111,y-7,i%3?p[3]+'2c':p[0]+'40',r(5.1))
    }
    oval(19,42,89,90,'#22145735')
    c.rotate(.12)
    oval(8,23,59,10,p[1]+'80')
    oval(9,22,41,6,p[2]+'85')
    end()
    for(const [w,h,width,color] of [[153,34,1,p[3]+'a3'],[142,28,4,p[3]],[134,24,7,p[3]+'ba'],[132,26,1,'#ffffdf'],[123,20,2,p[3]]]) {
      c.beginPath()
      c.ellipse(0,0,w,h,0,0,pi)
      finish(null,color,width)
    }
    sparkle(-87,23,8,'#fffbdc')
    sparkle(63,-51,5,'#fff')
    end()
  }
  function crystal(x,y,s,angle,kind=0) {
    const p=[['#21154d','#533996','#9c78fe','#f797ff'],['#131f52','#176493','#35d1d1','#afffff'],['#281141','#871569','#ff3d95','#ffade6']][kind]
    begin(x,y,s,angle)
    svg('M-16 0L-19 -71L-4 -106L15 -82L19 -1Z',grad(0,-104,0,0,p[2],p[1],p[0]),p[1],1)
    svg('M-19 -71L0 -78L-4 -106Z',p[3])
    svg('M-4 -106L0 -78L15 -82Z',p[2])
    svg('M-19 -71L0 -78L4 0Z',p[2]+'75')
    svg('M0 -78L15 -82L18 -2Z',p[0]+'7f')
    svg('M-19 -71L-4 -106L15 -82L0 -78L4 -16M-19 -71L0 -78',null,p[3],1.25)
    dot(-5,-103,14,glow(-5,-103,14,p[3]+'7f',p[3]+'00'))
    end()
  }
  function cosmos() {
    const p=nightSky[world]
    paint(grad(0,0,0,H*.91,...p))
    const haze=world===1?'#32f9e3':'#ed64e8'
    for(let k=0;k<5;k++){
      const x=r(480)-40,y=r(H)
      dot(x,y,160,glow(x,y,160,haze+'31',haze+'00'))
    }
    for(let j=0;j<6;j++) {
      const y=r(390)
      c.beginPath()
      c.moveTo(0,y)
      c.bezierCurveTo(134,y+120,253,y-100,390,y-63)
      c.lineTo(390,y-129)
      c.bezierCurveTo(253,y-129,134,y+112,0,y-70)
      finish(grad(0,y-60,90,y+30,haze+'00',haze+'0d','#75fdee21'))
    }
    for(let i=0;i<500;i++) {
      const x=r(W),y=r(H*.88)
      dot(x,y,r(1.12),['#ffe9b270','#fff4db90','#9cfbffd7','#f9e4ffb0'][i%4])
      if(i%24===0) {
        sparkle(x,y,1.4+r(2.7))
        dot(x,y,11,glow(x,y,11,'#fff69580','#ffef8d00'))
      }
    }
    for(let i=0;i<4;i++) {
      const x=r(350),y=r(H*.55)
      curve(x,y,x+27,y-19,x+55,y-38,x+80,y-54,grad(x,y,x+80,y-54,'#b9fffeca','#a0f7ff00'),1.3)
      sparkle(x,y,2.8,'#d3ffff')
    }
    const px=world%2?289:89,py=(cover?.29:.225)*H
    moon(px,py,cover?82:64)
    dot(W-px,py+34,15,glow(W-px-5,py+26,23,'#fff6c6','#ef83c4','#643491'))
    for(let k=0;k<3;k++) {
      const y=H*(.75+k*.069),x=r(55)
      const points=[0,H]
      for(let u=-5;u<422;u+=15) {
        points.push(u,y-sin(u*.025+x)*19-r(44))
      }
      polygon([...points,420,H],grad(0,y-33,0,H,['#5c3483','#38215f','#181c44'][k], '#0c1434'))
      for(let i=0;i<20;i++) {
        const x=r(390)
        polygon([x-8,y+14,x-3,y-33,x+1,y-45-r(45),x+6,y-23,x+12,y+15],['#593582','#352365','#23194b'][k])
      }
    }
    for(const side of [-1,1]) {
      const x=side<0?0:390
      for(let i=0;i<9;i++){
        crystal(x-side*r(47),H*.89+r(55),.52+r(.94),side*(r(.9)-.75),i%3)
      }
      for(let i=0;i<23;i++){
        const y=H*.74+r(.3*H)
        leaf(x-side*r(45),y,r(75)+50,14+r(24),side*(r(1.7)-1.2),i%2+4)
      }
    }
    hills(H*.93,'#0b102f',31)
    for(let i=0;i<42;i++){
      const x=r(390),y=H+r(15)
      if(i%4)leaf(x,y,61+r(64),20+r(19),r(2)-1,i%2+4)
      else frond(x,y,70+r(85),r(2)-1,i%2+4)
    }
    for(let i=0;i<21;i++){
      const x=r(390),y=H-15-r(97)
      curve(x-9,H,x+6,H-30,x-4,y+21,x,y,'#641d7b',1.6)
      dot(x,y,15,glow(x,y,15,haze+'99',haze+'00'))
      oval(x,y,3,6,i%2?'#fff793':'#fca5ff')
      dot(x-1,y-2,1.5,'#fff')
    }
    paint(grad(0,H-100,0,H,'#10103b00','#090825d0'))
  }
  if (night) cosmos()
  else {
    landscapeDay()
    if(fruitFarm)treeTop()
    else archway()
    ground()
    if(!fruitFarm&&!cover)frame()
  }
  paper()
}
