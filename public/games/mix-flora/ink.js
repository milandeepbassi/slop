// Original miniature botanical illustrations. All dimensions are local to the art.
'use strict'
const FLORA = (() => {
  const pi = Math.PI, tau = pi * 2
  const {sin, cos, min, max, abs, floor, sqrt} = Math
  const clamp = (a, l, h) => max(l, min(h, a))
  function rng(seed) {
    let a = seed >>> 0
    return (n = 1) => {
      a = (a + 0x6d2b79f5) | 0
      let x = Math.imul(a ^ (a >>> 15), a | 1)
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
      return (((x ^ (x >>> 14)) >>> 0) / 4294967296) * n
    }
  }
  const paths = new Map()
  function paint(c) {
    c.lineCap = c.lineJoin = 'round'
    const begin = (x = 0, y = 0, s = 1, rot = 0, sy = s) => {
      c.save()
      c.translate(x, y)
      if (rot) c.rotate(rot)
      if (s !== 1 || sy !== 1) c.scale(s, sy)
    }
    const end = () => c.restore()
    const alpha = a => { c.globalAlpha *= a }
    function tint(g, colors) {
      for (let i = 0; i < colors.length; i++) {
        const k = colors[i]
        if (Array.isArray(k)) g.addColorStop(k[0], k[1])
        else g.addColorStop(i / (colors.length - 1), k)
      }
      return g
    }
    const grad = (x, y, u, v, ...colors) => tint(c.createLinearGradient(x, y, u, v), colors)
    const glow = (x, y, radius, ...colors) => tint(c.createRadialGradient(x, y, 0, x, y, radius), colors)
    function finish(fill, line, width = 1, p) {
      if (fill) {
        c.fillStyle = fill
        if (p) c.fill(p)
        else c.fill()
      }
      if (line) {
        c.strokeStyle = line
        c.lineWidth = width
        if (p) c.stroke(p)
        else c.stroke()
      }
    }
    function svg(str, fill, line, width) {
      let path = paths.get(str)
      if (!path) {
        path = new Path2D(str)
        paths.set(str, path)
      }
      finish(fill, line, width, path)
    }
    function oval(x, y, w, h, fill, line, width, angle = 0) {
      c.beginPath()
      c.ellipse(x, y, w, h, angle, 0, tau)
      finish(fill, line, width)
    }
    const dot = (x, y, r, fill, line, width) => oval(x, y, r, r, fill, line, width)
    function box(x, y, w, h, rad, fill, line, width) {
      c.beginPath()
      c.roundRect(x, y, w, h, rad)
      finish(fill, line, width)
    }
    function polygon(arr, fill, line, width, close = true) {
      c.beginPath()
      c.moveTo(arr[0], arr[1])
      for (let i = 2; i < arr.length; i += 2) c.lineTo(arr[i], arr[i + 1])
      if (close) c.closePath()
      finish(fill, line, width)
    }
    function line(x, y, a, b, color, width = 1) {
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(a, b)
      finish(null, color, width)
    }
    function curve(x, y, a, b, u, v, h, k, color, width = 1) {
      c.beginPath()
      c.moveTo(x, y)
      c.bezierCurveTo(a, b, u, v, h, k)
      finish(null, color, width)
    }
    function sparkle(x, y, size, color = '#fffaaf', rot = 0) {
      begin(x, y, size, rot)
      svg('M0 -1.4Q.06 -.09 .96 0Q.06 .08 0 1.4Q-.06 .08 -.96 0Q-.04 -.08 0 -1.4Z', color)
      end()
    }
    function star(x, y, size, color, stroke, width, amount = 5) {
      c.beginPath()
      for (let i = 0; i < amount * 2; i++) {
        const a = i * pi / amount, r = size * (i % 2 === 0 ? 1 : .55)
        const u = x + sin(a) * r, v = y - cos(a) * r
        if (i) c.lineTo(u, v)
        else c.moveTo(u, v)
      }
      c.closePath()
      finish(color, stroke, width)
    }
    const greens = [
      ['#104e37','#2a8051','#76b846','#d4ea62'],
      ['#064553','#077861','#63bc68','#a8df6d'],
      ['#103640','#135754','#248c63','#66ba63'],
      ['#57392c','#965429','#d99238','#ffcc43'],
      ['#182049','#473579','#ae56a1','#ff9ebb'],
      ['#112451','#164377','#1289a6','#72ffcf'],
      ['#09232b','#0e3734','#165241','#3b7b4b'],
      ['#522339','#9b2849','#f0564d','#ff9d55']
    ]
    function leaf(x, y, length, wide, rot, which = 0, detail = 1) {
      const k = Array.isArray(which) ? which : greens[which]
      begin(x, y, wide / 20, rot, length / 45)
      svg('M0 1C-22 -14 -5 -33 6 -45C3 -29 24 -19 0 1Z',k[2],k[0],.75)
      svg('M0 1Q-2 -21 6 -45C3 -29 24 -19 0 1Z',k[1])
      if (detail) {
        svg('M-1 1Q-1 -19 5 -42M1 -18L8 -26M1 -16L-6 -25M0 -9L-5 -16',null,k[3],.8)
        svg('M-7 -14Q-8 -24 -1 -31Q-5 -22 -7 -14Z',k[3])
      }
      end()
    }
    function frond(x, y, l, angle, palette, count = 8, tilt = 1) {
      begin(x, y, l / 100, angle)
      svg('M0 0Q-2 -58 22 -99', null, greens[palette][1], 2.2)
      for (let i = 0; i < count; i++) {
        const t = (i + 1) / (count + 1)
        for (const flip of [-1, 1]) {
          leaf(22*t*t, -100*t, 30 - t*17, 11 - 6*t, (.2+flip*(1.21-t*.53))*tilt, palette, l > 65)
        }
      }
      leaf(17,-90,19,9,.46,palette)
      end()
    }
    function daisy(x, y, r, col, middle = '#ffaf2b', spin = 0, count = 5) {
      begin(x, y, r / 12, spin)
      for (let i = 0; i < count; i++) {
        c.rotate(tau / count)
        oval(0,-6,4.4,7,col)
        oval(0,-5,1,4,'#fffbc866')
      }
      dot(0,0,4,middle)
      dot(-1,-1.2,1.4,'#fffdad')
      end()
    }
    function smile(x, y, scale, ink = '#442731', cheeks = '#fb8060') {
      begin(x,y,scale)
      for (const k of [-1,1]) {
        oval(k * 7.5, 2.7, 2.8, 1.5, cheeks)
        oval(k * 5.1,-1,1.65,2.5,ink)
        dot(k * 5.1-.44,-2, .68, '#fff')
      }
      svg('M-2 2Q0 4.5 2 2',null,ink,1.1)
      end()
    }
    function wreath(x, y, size, spin = 0, pine = false) {
      begin(x,y,size,spin)
      for (let i = 0; i < 6; i++) leaf(0,0,26,14,tau*i/6,pine ? 2 : i%2)
      end()
    }
    const petals = [
      ['#fffbb3','#ff9871','#fb4164','#951541'],
      ['#ffffe9','#fff7b2','#ffd758','#c35919'],
      ['#ffe3d1','#ff9cc1','#fe5091','#891c53'],
      ['#f7e9ff','#df9aff','#ac57ed','#582483']
    ]
    function flower(x,y,size,kind=0,spin=0,face=false) {
      begin(x,y,size/26,spin)
      const p = petals[kind]
      const count = kind===2?8:7
      wreath(0,0,1.1,spin)
      const outer = grad(0,-26,0,0,p[0],p[1],p[2],p[3])
      // Create the filaments in local petal space so each reflects the sky.
      for(let i=0;i<count;i++) {
        c.rotate(tau/count)
        svg('M0 0C-12 -10 -14 -25 -4 -25Q-1 -26 0 -23Q5 -29 9 -21C13 -14 6 -4 0 0Z',outer,p[3],.86)
        svg('M0 -3L-4 -17L1 -10L4 -16L1 -4Z',p[2])
        svg('M-6 -20Q-4 -24 -2 -21',null,p[0],1.25)
      }
      c.rotate(-spin)
      dot(0,0,10.8,glow(-3,-4,13,'#fffab7','#ffcc38','#e46c0d'),p[3],1)
      if(face) smile(0,0,.78)
      else for(let i=0;i<8;i++) {
        const a=tau*i/8
        dot(cos(a)*6,sin(a)*6,1.3,i%2?'#fff196':'#e77c1b')
      }
      end()
    }
    function bud(x,y,size,light=false,kind=0) {
      begin(x,y,size/24)
      dot(0,1,19,'#0b3032','#6a9a71',1.3)
      for(let i=-1;i<=1;i+=2) leaf(0,14,23,12,1.42*i,light?1:2)
      const p=petals[kind]
      svg('M-13 -2Q-11 -15 0 -21Q12 -14 13 -1Q13 14 0 14Q-13 13 -13 -2',grad(0,-20,0,15,p[0],p[1],p[2]),'#622437',1.2)
      svg('M11 -12Q19 5 1 13Q-7 1 11 -12',grad(12,-11,0,14,p[0],p[1],p[2]),p[3],.8)
      svg('M-13 -11Q0 -8 5 10Q-6 18 -13 4Q-16 -3 -13 -11Z',grad(-13,-11,0,13,p[0],p[1],p[2]),p[3],.8)
      svg('M-10 -7Q-5 -5 -3 0',null,'#fffcde',2.1)
      svg('M-15 4Q-7 9 -4 8L0 13L6 8Q9 9 16 3Q11 17 0 17Q-11 16 -15 4',light?'#99db54':'#5dbe64','#134c37',1)
      dot(-2,-13,1.8,'#ffffd9')
      end()
    }
    function crown(x,y,s) {
      begin(x,y,s/20)
      svg('M-16 10L-20 -10L-8 -3L0 -16L8 -3L20 -10L16 10Z',grad(0,-10,0,11,'#fffc90','#ffbc11','#fd7415'),'#6f3516',2)
      box(-17,6,34,7,3,'#fff18b','#713211',1.65)
      for(const [a,b] of [[-19,-10],[19,-10],[0,-16]])dot(a,b,3,'#fff399','#743c1c',1)
      polygon([-4,0,0,-5,4,0,0,5],'#f84b61','#9e351d',1)
      end()
    }
    function seedling(x,y,s,blink=false,t=0) {
      begin(x,y,s/25)
      oval(0,14,23,11,'#092c36aa')
      leaf(-1,13,29,16,-1.64,0)
      leaf(2,13,26,17,1.66,1)
      svg('M-17 3Q-15 -12 -1 -19Q16 -15 18 3Q19 19 0 19Q-19 19 -17 3',glow(-3,-7,26,'#fffed2','#ffed79','#f7c034','#e37911'),'#754418',1.7)
      svg('M-11 -6Q-9 -11 -5 -12',null,'#fffde9',3.2)
      svg('M-1 -15Q4 -19 0 -23',null,'#67491e',3)
      leaf(0,-18,23,13,-1.21+sin(t*2)*.13,0)
      leaf(0,-18,21,14,.9+sin(t*2)*.11,1)
      oval(-15,9,4,3,'#fff4a3','#a34c1c',.9,-.42)
      oval(15,9,4,3,'#fff4a3','#a34c1c',.9,.42)
      if(blink)svg('M-10 2Q-7 -2 -4 2M4 2Q7 -2 10 2M-3 6Q0 9 3 6',null,'#653022',1.8)
      else smile(0,2,1.32,'#491f20','#f68e4e')
      end()
    }
    function lantern(x,y,size,bright=false) {
      begin(x,y,size/25)
      dot(0,0,31,glow(0,0,31,bright?'#faff52cc':'#ffbc51aa','#ffc63600'))
      dot(0,-17,6,null,'#663119',3)
      dot(0,-17,6,null,'#ffdb69',1.4)
      svg('M-11 -13L11 -13Q20 4 11 14L-11 14Q-20 4 -11 -13Z',glow(-3,0,18,'#ffffd0','#ffe044','#ed7f0b'),'#522f1f',2.6)
      for (let i of [-1,1]) {
        begin(0,0,i,0,1)
        svg('M10 -11Q15 1 10 13',null,'#ffe88e',1.3)
        oval(6,-4,5,3,'#fffdea','#e9a931',.8,-.8)
        end()
      }
      dot(0,2,6.7,'#ffff94','#f29324',1)
      smile(0,2,.56)
      svg('M-17 -12L-8 -19L8 -19L17 -12Z',grad(0,-19,0,-12,'#fec338','#be581c'),'#5e301b',2)
      box(-13,12,26,5,2,'#f4ac39','#5a281d',2)
      dot(0,19,3,'#ffd855','#54261b',1.3)
      sparkle(10,-4,3)
      end()
    }
    function fruit(x,y,s,kind,spin=0) {
      if(kind===4)return lantern(x,y,s,true)
      begin(x,y,s/25,spin)
      const ink=['#761b39','#3b541b','#412067','#98391b'][kind]
      oval(0,4,22,20,'#49223445')
      if(kind===0) {
        svg('M-2 -15C-23 -25 -29 2 -15 17Q-8 25 0 20Q11 25 18 13C30 -8 13 -25 -2 -15Z',glow(-6,-9,33,'#ff8a65','#ff3548','#dd1640','#931b38'),ink,2)
        svg('M-17 7Q-2 25 16 7Q13 20 2 17Q-9 22 -17 7', '#ff7a4d99')
        svg('M-6 -14Q0 -10 6 -14',null,'#b31d26',1.5)
        oval(-11,-7,3.3,6.2,'#ffded2',null,0,.64)
        dot(-14,1,1.5,'#ffd3a7')
        dot(12,5,.9,'#ffb16c')
        dot(14,2,1.1,'#ffae77')
      } else if(kind===1) {
        svg('M-10 -10Q-10 -20 0 -20Q9 -20 11 -9C13 -3 22 2 19 12C16 26 -16 26 -19 11Q-21 5 -10 -10Z',glow(-6,-8,32,'#f8ff96','#bbe52c','#74b522','#388532'),ink,2)
        svg('M-7 -6Q-5 -15 -3 -14M-14 6L-12 3',null,'#fffed2',3.5)
        for(const [a,b] of [[-4,11],[3,12],[8,8],[10,1],[-9,9],[6,4],[12,11]])dot(a,b,1.1,'#619225')
        svg('M-17 11Q0 24 16 9Q13 20 0 20Q-12 20 -17 11Z','#f9e23380')
      } else if(kind===2) {
        for(const [a,b] of [[0,14],[-6,7],[8,6],[0,-10],[13,-5],[-13,-5],[-1,0]]) {
          dot(a,b,9.4,glow(a-3,b-4,13,'#eebfff','#ac69ff','#7335cb','#5921a3'),ink,1.6)
          oval(a-3,b-4,2.8,1.4,'#ffdaff',null,0,-.5)
        }
      } else {
        dot(0,2,21,glow(-6,-6,29,'#ffef6a','#ffc32b','#ff910e','#f36110'),ink,2)
        svg('M-15 -4Q-13 -9 -8 -11',null,'#fff7a3',4.4)
        for(let j=0;j<16;j++) {
          const a=j*2.39996, r=sqrt(j)*4.4
          dot(cos(a)*r,2+sin(a)*r,1.05,'#e162118a')
        }
        star(0,-15,5,'#698424')
      }
      if(kind!==1) {
        svg('M0 -14Q-3 -18 -1 -24',null,'#622e23',3)
        leaf(-1,-17,17,10,1.36,0)
      }else {
        svg('M0 -18L2 -25',null,'#6b341c',2.8)
        leaf(1,-20,13,8,-1.5,1)
      }
      end()
    }
    function mouse(x,y,s,t=0,faceRight=true) {
      begin(x,y,faceRight?s:-s,0,s)
      const ink='#582830'
      oval(0,22,35,8,'#59232a58')
      svg('M12 19Q55 29 43 1Q39 -7 34 -2',null,ink,5)
      svg('M12 19Q55 29 43 1Q39 -7 34 -2',null,'#e7916d',2.7)
      oval(0,9,20,18,'#bb5e34',ink,2)
      oval(0,14,12,11,'#ffe1a7')
      for(let side of [-1,1]) {
        oval(12*side,23,8,5,'#ffad82',ink,1.7,side*.18)
        dot(19*side,-18,14.7,'#c5603d',ink,2.5)
        dot(19*side,-18,10.5,'#f69980','#a84b38',1.5)
        dot(19*side-2,-21,5.7,'#ffc3987a')
      }
      begin(-14,8,1,sin(t*5)*.12)
      svg('M4 0Q-14 -12 -23 -4L-19 0L-26 6Q-13 5 -8 11L4 7Z','#d92b3b',ink,1.6)
      svg('M-5 3Q-12 -4 -19 0',null,'#ff7952',2)
      end()
      box(-17,5,34,10,5,'#f13935',ink,1.8)
      line(-12,9,6,9,'#ff8b52',2)
      svg('M-24 -4C-27 -32 25 -34 24 -5C29 17 -28 19 -24 -4Z',glow(-4,-14,29,'#ffbe68','#e49042','#ba5d35'),ink,2.4)
      svg('M-21 0Q-12 -8 0 -4Q11 -8 21 0Q17 11 0 11Q-15 12 -21 0','#fff1c3')
      for (const k of [-1,1]) {
        oval(10*k,-7,3.6,5,ink)
        dot(10*k-1.2,-8.8,1.45,'#fffaf0')
        oval(16*k,-.5,4.3,2.5,'#fa816b')
        line(19*k,1,30*k,0,ink,1)
        line(18*k,3,27*k,6,ink,1)
        oval(23*k,5+sin(t*4)*1.4,5,7,'#ffd699',ink,1.55,k*.3)
      }
      oval(0,-2.5,4,3,ink)
      dot(-1,-3.5,.9,'#fff')
      svg('M-5 3Q0 9 5 3M0 1L0 5',null,ink,1.45)
      end()
    }
    return { c, begin, end, alpha, grad, glow, finish, svg, oval, dot, box, polygon, line, curve, sparkle, star,
      leaf, frond, daisy, smile, wreath, flower, bud, crown, seedling, lantern, fruit, mouse }
  }
  return {pi,tau,sin,cos,min,max,abs,floor,sqrt,clamp,rng,paint}
})()
'use strict'
function dreamSky(ink) {
  const {pi,tau,sin,cos} = FLORA
  const {c,begin,end,alpha,grad,glow,finish,svg,oval,dot,curve,star,sparkle} = ink
  const palettes = [
    ['#700968','#c82c9b','#ff4e9f','#ffa6b8','#fffabf'],
    ['#0d4282','#166ca8','#22e4d8','#91ffe6','#fffebb'],
    ['#46128c','#733ae8','#b36aff','#f3caff','#fff6d4'],
    ['#74284c','#c84d51','#ff852c','#ffdb5c','#ffffa9']
  ]
  function blossom(x,y,r,kind,n,angle,t=0,closed=false) {
    begin(x,y,r/50,angle)
    const p=palettes[kind]
    dot(0,0,87,glow(0,0,87,p[2]+'80',p[1]+'31',p[1]+'00'))
    const layers=closed?1:2
    for(let k=0;k<layers;k++) {
      const scale=(k?.72:1)*(1+.024*sin(t*2+k))
      begin(0,0,scale,k*pi/n)
      const g=grad(0,-52,0,0,p[4],p[3],p[2],p[1],p[0])
      const stripes=grad(0,-50,0,0,p[4],p[2],p[2]+'00')
      for(let i=0;i<n;i++) {
        begin(0,0,10/n,0,1)
        svg('M0 0Q-30 -25 0 -52Q30 -26 0 0Z',g,p[3],1)
        svg('M0 -50Q-18 -30 0 -5Q-6 -26 0 -50',stripes)
        svg('M0 -48Q14 -29 3 -17Q8 -31 0 -48',p[4]+'73')
        svg('M-1 -7Q-6 -23 -.6 -44L0 -5Z',p[4]+'86')
        dot(.1,-40,1.5,p[4])
        dot(5,-35,1.2,p[4])
        dot(5,-30,.8,p[4])
        end()
        c.rotate(tau/n)
      }
      end()
    }
    for(let i=0;i<n;i++) {
      c.rotate(tau/n)
      curve(0,-8,7,-12,6,-13,4,-21,p[4],1.4)
      dot(4,-21,2.2,p[4])
      dot(4,-21,5,glow(4,-21,5,p[4],p[4]+'00'))
    }
    dot(0,0,17,glow(-4,-5,23,'#fffef3','#fff176','#f7861a'),p[0],1.3)
    dot(0,0,14,null,'#ffffb7',1.25)
    dot(0,0,9,'#fffcbe')
    sparkle(0,0,9,'#fff',-angle)
    end()
  }
  function stalk(x,y,baseX,baseY,r,side,kind=1) {
    const p=palettes[kind]
    const a=x+side*r*.36,b=y+r*1.5,u=baseX-side*r,v=baseY-r*1.7
    const g=grad(x,y,baseX,baseY,p[3],'#4376c3','#33205f')
    curve(x,y,a,b,u,v,baseX,baseY,'#14143a',r*.18)
    curve(x,y,a,b,u,v,baseX,baseY,g,r*.12)
    curve(x-1,y,a-1,b,u-1,v,baseX-1,baseY,p[3]+'8c',r*.035)
    for(let k=0;k<3;k++) {
      const t=.23+k*.19,q=1-t
      const f=(a,b,u,v)=>q*q*q*a+3*t*q*q*b+3*t*t*q*u+t*t*t*v
      const px=f(x,a,u,baseX),py=f(y,b,v,baseY)
      const s=r/50*(1-k*.1)
      begin(px,py,s,(1.28+k*.25)*side*(k%2?-1:1))
      svg('M0 0C-30 -24 2 -35 10 -55Q31 -7 0 0Z',grad(0,-50,0,0,p[3],p[1],'#143965'),p[2],.95)
      svg('M0 -3Q-4 -24 9 -50M3 -14L11 -25M0 -20L-4 -31',null,p[3],1)
      dot(10,-55,2.3,p[4])
      end()
    }
  }
  function moth(x,y,size,rot,t,world=0,flap=null) {
    const palettes=[
      ['#351350','#82227f','#f85391','#ffb0ba','#ffe4ac','#76ffdd'],
      ['#103c68','#18719b','#23cabf','#89ffdc','#fff4af','#ff9be2'],
      ['#391b66','#6e30b6','#cc6aff','#ffbaf9','#ffe5b2','#86fafe'],
      ['#4a1445','#c03770','#ff795c','#ffcb69','#fff6cc','#62effd']
    ]
    const p=palettes[world]
    begin(x,y,size/60,rot)
    dot(0,0,90,glow(0,0,90,p[2]+'5a',p[3]+'00'))
    const wing=flap??(.825+.17*cos(t*12))
    for (const side of [-1,1]) {
      begin(0,0,side*wing,sin(t*12)*.045*side,1)
      const g=grad(2,13,42,37,p[4],p[3],p[2],p[1],p[0])
      svg('M2 1C24 -31 62 24 32 33C26 36 29 62 51 59C32 77 14 49 19 33C2 38 2 16 2 1Z',g,p[0],2.6)
      svg('M8 12Q35 38 43 14Q41 27 29 30Q20 43 36 59Q22 55 23 30Q13 31 8 12Z',p[3])
      svg('M13 26Q26 33 33 27Q22 42 39 59Q22 49 27 32Q19 34 13 26Z',p[5])
      svg('M8 9Q29 14 31 25M9 13Q24 17 18 28',null,p[0]+'a3',1)
      dot(26,19,5.8,p[0],p[4],1.1)
      dot(26,19,3.1,p[5])
      dot(27,18,1.45,'#fff')
      const outer=grad(5,-1,51,-42,p[4],p[3],p[2],p[1],p[0])
      svg('M4 -5C4 -28 25 -30 61 -47Q66 -14 56 -5Q57 3 46 4Q43 13 33 10Q14 14 4 -5Z',outer,p[0],2.4)
      svg('M6 -9C27 -5 56 6 59 -41C51 -11 37 -4 6 -9',p[4])
      svg('M7 -10Q22 -15 28 -23Q19 -15 10 -15Q28 -30 58 -43Q48 -28 43 -25L41 -22L34 -20L29 -16Q25 -13 7 -10',p[3])
      svg('M11 -8Q35 -6 53 -28Q42 -2 11 -8Z','#fff36d66')
      svg('M7 -7Q28 0 38 6M8 -8Q38 -2 54 -8M9 -12Q37 -21 60 -45M11 -8Q31 -8 45 -31',null,p[0]+'a3',1)
      oval(37,-20,8,10,p[4],p[0],1.4,.85)
      oval(37,-20,6.4,8.1,p[0],null,0,.85)
      oval(38,-21,4.8,5.3,p[5],null,0,.85)
      dot(40,-23,2.2,'#fff')
      for(const [a,b,d] of [[55,-32,1.3],[53,-25,1.7],[50,-18,1.05],[53,-10,1.3],[46,-3,1.8],[38,4,1.5],[29,5,1.8],[24,-19,1.5],[20,-17,1.2],[14,-14,.8],[33,38,1],[35,47,.8]])dot(a,b,d,p[4])
      svg('M-1 -12C11 -25 13 -41 25 -36',null,p[0],3.8)
      svg('M-1 -12C11 -25 13 -41 25 -36',null,p[4],1.4)
      dot(25,-36,3.1,p[4])
      dot(25,-36,1.75,'#fff')
      end()
    }
    oval(0,9,6.2,18,grad(0,1,0,26,p[0],p[1],p[2]),p[0],1.8)
    for(let i=0;i<3;i++)curve(-4,9+i*5,-2,11+i*5,2,11+i*5,4,9+i*5,p[3],1.4)
    svg('M-6 9L-6 5L-12 6L-10 0L-13 -5L-7 -9L0 -13L7 -9L13 -5L10 0L12 6L6 5L6 9L0 7Z',grad(0,-11,0,9,'#fffdd8','#fff4c9',p[3]),p[0],1.8)
    oval(0,-12,11,9,p[4],p[0],2)
    oval(0,-15,8,5,'#fffad8')
    for(const side of [-1,1]){
      oval(7*side,-11,3.4,4.6,'#271144')
      dot(7*side-.75,-12.8,1.5,'#fff')
      oval(8*side,-5,2.6,1.1,p[2])
    }
    svg('M-2 -9Q0 -6 2 -9',null,p[0],1.3)
    star(0,0,5,p[5],p[1],.9)
    end()
  }
  return {moth,blossom,stalk,palettes}
}
