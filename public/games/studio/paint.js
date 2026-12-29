/* Pocket-sized original character illustrations. Every sprite is drawn in a
   local coordinate system so the game and the large covers share linework. */
const StudioPaint=(()=>{
  'use strict'
  const {sin,cos,PI}=Math, tau=2*PI, cache=new Map()
  const ink='#272044', cream='#fff8d8', gold='#ffcb42'
  function kit(g) {
    const at=(x,y,s=1,r=0,sy=s)=>{
      g.save()
      g.translate(x,y)
      if(r)g.rotate(r)
      g.scale(s,sy)
    }
    const end=()=>g.restore()
    const both=fn=>{
      for(const sign of [-1,1]){at(0,0,sign,0,1);fn(sign);end()}
    }
    function style(f,s,w,p) {
      if(f){g.fillStyle=f;if(p)g.fill(p);else g.fill()}
      if(s){
        g.lineJoin='round'
        g.lineCap='round'
        g.lineWidth=w||1
        g.strokeStyle=s
        if(p)g.stroke(p)
        else g.stroke()
      }
    }
    function path(d,f,s,w) {
      if(!cache.has(d))cache.set(d,new Path2D(d))
      style(f,s,w,cache.get(d))
    }
    function grad(y1,y2,...colors) {
      const z=g.createLinearGradient(0,y1,0,y2)
      colors.forEach((c,i)=>z.addColorStop(i/(colors.length-1),c))
      return z
    }
    const fill=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
    function oval(x,y,w,h,c,s,b,r=0) {
      g.beginPath()
      g.ellipse(x,y,Math.max(.001,w),Math.max(.001,h),r,0,tau)
      style(c,s,b)
    }
    function box(x,y,w,h,r,...colors) {
      g.beginPath();g.roundRect(x,y,w,h,r);style(...colors)
    }
    function route(a) {
      g.beginPath()
      g.moveTo(a[0],a[1])
      for(let i=2;i<a.length;i+=2)g.lineTo(a[i],a[i+1])
    }
    function line(a,c,w) {route(a);style(null,c,w)}
    function poly(a,...colors) {route(a);g.closePath();style(...colors)}
    function glow(x,y,r,c,s=1) {
      at(x,y,1,0,s)
      const fog=g.createRadialGradient(0,0,0,0,0,r)
      fog.addColorStop(0,c)
      fog.addColorStop(1,c.slice(0,7)+'00')
      fill(-r,-r,r*2,r*2,fog)
      end()
    }
    function star(x,y,s,c=cream,r=0) {
      at(x,y,s,r)
      path('M0 -1 Q.08 -.07 .8 0 Q.08 .07 0 1 Q-.08 .07 -.8 0 Q-.08 -.07 0 -1Z',c)
      end()
    }
    function flower(x,y,s,c='#ff687a',rot=0) {
      at(x,y,s/20,rot)
      for(let j=0;j<6;j++)oval(sin(j*PI/3)*12,cos(j*PI/3)*12,8,9,c)
      oval(0,0,8,8,'#e4772a')
      oval(-1,-1,7,7,'#ffdb4e')
      oval(-3,-3,2,2,'#fffaba')
      end()
    }
    function eye(x,y,w,h,mood,sign) {
      at(x,y,w/5,0,h/7)
      if(mood==='blink'||(mood==='wink'&&sign===1)) {
        path('M-5 1 Q0 -6 5 1',null,ink,3.5)
      } else if(mood==='hurt') {
        line([-4,-4,3,0,-4,4],ink,3)
      } else {
        oval(0,0,5.5,7.7,ink)
        oval(0,4,3.8,2.4,'#764360')
        oval(-sign*1.6,-2.8,2.4,2.6,'#fff')
        oval(sign*1.9,2.4,1.1,1.1,'#fbdef7')
      }
      end()
    }
    function hero(type,x,y,size,t,angle=0,mood='smile',face=1,act=0) {
      const palette={
        Otter:['#fdb65d','#cd6734','#813948','#ffedc7'],
        Puffin:['#5f72ab','#2e395d','#1e2445','#fff9df'],
        Moth:['#fff9bc','#ffa538','#bd4941','#fffbd5'],
        Axolotl:['#fff2f8','#ff92bd','#f04485','#ffdfed'],
        Frog:['#dcfe63','#6bc94d','#188a68','#f6f7a0'],
        Bunny:['#fffde8','#f6daef','#b875c2','#fffcef'],
        Panda:['#fffde3','#cde8eb','#353356','#fffafa'],
        Koi:['#ffdc4e','#ff7b28','#cc3648','#fff2bd']
      }
      const [a,b,c,d]=palette[type]
      at(x,y,size*face/100,angle,size/100)
      const fur=grad(-36,35,a,b,b,c)
      const high=grad(-20,29,d,d,a)
      const flap=sin(t*7)*.14+act*.3
      const moth=type==='Moth', frog=type==='Frog', bunny=type==='Bunny'
      const pink=type==='Axolotl', bird=type==='Puffin', koi=type==='Koi'
      const mask=type==='Panda', otter=type==='Otter'
      if((t+.7)%4.4>4.23 && mood==='smile')mood='blink'
      // Silhouette behind the face.
      if(moth) {
        both(()=>{
          at(8,5,1,flap)
          path('M4 7 Q9 -43 45 -39 C63 -35 51 -1 36 6 C65 32 25 44 6 15Z',grad(-42,35,'#b4fff4','#3bd4d5','#7562ea'),ink,3.5)
          path('M11 3 Q22 -28 45 -31 Q43 -3 11 3Z','#1f74c1')
          path('M12 5 Q43 -10 47 -32 M15 8 Q39 8 38 26',null,ink,2.3)
          oval(36,-20,7,9,'#ffdd54',ink,2,.55)
          oval(36,-20,3,4,'#eb4c65')
          oval(33,20,6,6,'#9effe9')
          oval(32,20,3,3,'#7056ca')
          end()
        })
      }
      if(otter) {
        at(-14,21,1,sin(t*4)*.14)
        path('M9 11 Q-29 26 -37 2 C-44 -22 -21 -15 -21 -5 Q-18 3 -4 -1Z',fur,ink,3)
        path('M-31 -7 Q-28 6 -12 9',null,a,2)
        end()
      }
      if(koi || pink) {
        at(-25,12,1,sin(t*4)*.12)
        path('M5 -4 Q-13 -27 -31 -22 Q-24 -4 -14 0 Q-29 1 -31 20 Q-13 30 8 8Z',fur,ink,3)
        path('M-25 -17 Q-17 -8 -8 -5 M-26 15 Q-13 9 -9 4',null,d,2.3)
        end()
      }
      // A flying scarf, boots and flippers.
      at(-11,11,1,sin(t*4)*.12)
      path('M1 0 Q-18 -17 -26 -4 Q-30 1 -41 -6 L-37 5 -43 10 Q-31 17 -21 9 Q-11 0 -2 11Z',grad(-8,10,'#ff9b46','#ff4e53','#c12758'),ink,3.1)
      path('M-36 1 L-32 10 M-31 0 L-26 8',null,'#ffcb55',2)
      end()
      if(!koi)both(sign=>{
        at(12,32+sign*sin(t*6)*2,1,-.4+flap*sign)
        oval(0,0,9,10,bird||frog?'#ff9c27':mask?c:b,ink,3.2)
        oval(-1,2,4.5,4.5,bird?'#ffc54a':pink||bunny?'#ff9bbd':a)
        end()
      })
      oval(0,17,23,21,fur,ink,3.5)
      oval(2,20,16,14,high)
      if(moth) {
        path('M-12 23 Q2 28 15 23 L14 28 Q2 33 -11 28Z',ink)
        path('M-14 16 Q1 20 16 16',null,ink,4)
      }
      both(sign=>{
        at(20,17,1,flap+sign*.21-.6)
        oval(5,0,bird?15:11,bird?8:7,bird||mask?ink:b,ink,2.8)
        oval(9,-2,4.5,2,bird||mask?'#78779d':a)
        end()
      })
      path('M-23 6 Q0 20 22 6 L22 17 Q3 28 -21 17Z',grad(8,21,'#ffbd5c','#ff414b','#ca2941'),ink,2.7)
      oval(5,18,5,5,'#ffcf46',ink,1.8)
      star(4,17,3.4)
      // Ears, feelers and gills.
      if(otter||mask)both(()=>{
        oval(28,-26,12.3,12,mask?ink:b,ink,3.4)
        oval(28,-26,6.4,6.4,mask?'#605688':'#aa4350')
        oval(26,-28,3.7,2.4,mask?'#8483a8':'#ff9882')
      })
      if(bunny)both(sign=>{
        at(17,-27,1,sign===1?.24:-.09+flap*.4)
        oval(0,-15,11,25,grad(-38,9,a,b),ink,3.2)
        oval(0,-15,5.7,17,'#fb8eb5')
        oval(-1,-20,2,9,'#ffc8d7')
        end()
      })
      if(moth)both(()=>{
        path('M10 -24 Q9 -43 22 -47',null,ink,3.2)
        oval(23,-47,5.2,5.2,'#ff668c',ink,2.6)
        oval(24,-48,2,2,'#ffc4e0')
      })
      if(pink)both(()=>{
        for(let k=0;k<3;k++) {
          at(23,-9+k*3,1,-.87+k*.72+flap*.3)
          box(-3,-5,28,10,5,'#fc4c84',ink,2.2)
          path('M11 -2 Q10 -12 17 -7 L17 -2 22 0 17 2 Q15 11 11 5Z','#fc4c84')
          line([5,0,20,0],'#ff9cb7',1.9)
          end()
        }
      })
      if(koi) {
        path('M-22 -20 Q-23 -41 9 -44 L3 -25Z',b,ink,2.8)
        line([-14,-30,-4,-39,-6,-32],d,1.9)
      }
      oval(0,-9,moth?27:34,frog?25:29,fur,ink,3.7)
      if(bird) {
        path('M-28 -12 C-27 -28 -6 -30 0 -19 C6 -30 27 -28 28 -12 C33 26 -32 26 -28 -12Z',high)
      } else if(otter||koi||mask) {
        path('M-28 0 Q-23 -6 -14 -2 Q0 -11 14 -2 Q27 -6 29 3 Q24 17 0 18 Q-22 17 -28 0Z',d)
      } else {
        oval(0,6,moth?19:25,10,d)
      }
      if(mask)both(()=>oval(16,-7,10,13,c,null,0,.51))
      if(koi) {
        path('M-30 -19 Q-22 -31 4 -36 Q-5 -19 7 -10 Q-11 -18 -16 -8Z',d)
        oval(10,-24,8,5,'#ed4236')
      }
      if(frog)both(()=>{
        oval(18,-25,14,14,a,ink,3.2)
        oval(18,-25,10,10,cream)
      })
      both(sign=>{
        const ex=frog?18:moth?12:16,ey=frog?-24:-8
        eye(ex,ey,5.2,6.9,mood,sign)
        oval(frog?20:moth?16:22,frog?-6:1,5,3,'#fa7384b9')
        line([ex+3,frog?-7:0,ex+4,frog?-5:2],'#ffd3a3',1.1)
        line([ex+6,frog?-7:0,ex+7,frog?-5:2],'#ffd3a3',1.1)
      })
      if(bird) {
        path('M-11 0 Q0 -14 11 0 L1 9Z',grad(-9,8,'#ffeb61','#ff7b22','#d9313c'),ink,2.1)
        line([-8,0,0,3,8,0],'#a2352c',1.3)
      } else if(mood==='hurt')oval(0,5,5,5,ink)
      else {
        if(otter||mask||bunny) {
          path('M-5 -2 Q0 -6 5 -2 Q0 6 -5 -2Z',ink)
          oval(-1,-2,2,.8,'#ffb8a3')
        }
        if(mood==='wink'||mood==='win'||frog||pink) {
          path('M-8 3 Q0 6 8 3 Q6 12 0 12 Q-6 12 -8 3Z','#562344',ink,1.5)
          path('M-4 9 Q-1 6 5 9 Q0 14 -4 9Z','#fd687e')
        } else path('M-8 4 Q-3 9 0 3 Q4 9 8 4',null,ink,2)
      }
      if(!frog&&!koi) {
        // Brass flight goggles rest above the eyebrows.
        path('M-28 -23 Q0 -33 28 -23',null,ink,6)
        path('M-27 -24 Q0 -34 27 -24',null,'#d96c35',3)
        both(()=>{
          at(11,-29,1,.16)
          oval(0,0,10,8.7,gold,ink,2.3)
          oval(0,0,7.3,6.1,grad(-6,7,'#adfff9','#35d5d9','#3e62a1'),ink,1.3)
          path('M-5 -1 Q-4 -5 2 -4',null,'#e4fffa',1.9)
          oval(4,2,1.2,1.2,'#c5fcff')
          end()
        })
      } else flower(3,-32,8,'#ff7885',t*.1)
      end()
    }
    function enemy(type,x,y,size,t,angle=0,hurt=false) {
      at(x,y,size/100,angle)
      const body=grad(-34,32,'#ff9162','#f53355','#9e174e')
      const dark='#461034', red='#f22a46', bright='#ffaf69'
      const wing=sin(t*12)*.25
      if(type==='wasp')both(()=>{
        at(16,-6,1,wing-.45)
        oval(15,-6,20,10,'#dbeeff',dark,3,-.32)
        oval(14,6,16,8,'#9eccff',dark,3,.48)
        end()
      })
      if(type==='bat')both(()=>{
        at(21,0,1,wing)
        path('M-3 -6 Q20 -34 35 -23 L31 8 Q24 -3 19 14 Q11 6 6 18 L-6 15Z',body,dark,3)
        path('M4 -3 L30 -19 18 6',null,dark,2)
        end()
      })
      if(type==='crab')both(()=>{
        path('M10 13 L30 19 33 27 M15 18 L29 30',null,dark,6)
        at(30,-4,1,wing*.5)
        path('M-7 4 Q-12 -20 3 -29 L5 -15 16 -23 Q24 6 4 10Z',body,dark,3.7)
        end()
      })
      if(type==='wisp') {
        path('M-26 -5 Q-42 -27 -24 -40 Q-26 -27 -13 -24 Q-16 -39 2 -54 Q6 -36 17 -29 Q23 -39 21 -43 Q41 -24 26 -4Z',red,dark,3)
        path('M-11 -22 Q-3 -27 0 -39 Q4 -29 13 -24Z',bright)
      }
      if(type==='mine'||type==='urchin')for(let i=0;i<9;i++) {
        at(0,0,1,i*tau/9+(type==='mine'?t*.36:0))
        if(type==='urchin')poly([-9,-27,0,-44,9,-27],body,dark,3)
        else box(-5,-44,10,17,3,bright,dark,3)
        end()
      }
      if(type==='bat'||type==='wasp')both(()=>poly([6,-23,28,-39,28,-11],body,dark,4))
      oval(0,1,31,30,hurt?'#fffaf0':body,dark,4)
      path('M-23 -13 Q-14 -28 0 -24',null,'#ffbe88',3.4)
      both(()=>{
        path('M2 -1 L25 -10 Q26 9 15 9 Q6 9 2 -1Z',dark)
        path('M7 0 L21 -5 Q19 7 11 4Z','#fff38d')
        oval(13,0,1.6,3,dark)
      })
      if(type==='wasp')path('M-23 16 Q0 27 23 16 L17 24 Q-1 32 -17 24Z',dark)
      path('M-10 15 Q0 6 10 15',null,dark,3)
      if(type==='bat')both(()=>poly([4,12,11,15,8,21],cream))
      end()
    }
    function item(type,x,y,size,t=0) {
      at(x,y,size/100,.07*sin(t*2))
      const warm=grad(-38,40,'#fff9a6','#ffcc22','#f67934')
      const red=grad(-26,34,'#ff9c9d','#fc477d','#b01d68')
      const wood=grad(-34,34,'#fff487','#feaa37','#c55235')
      const leaf=()=>path('M-2 -21 Q-6 -49 -31 -38 Q-26 -16 -2 -21Z','#59d57d',ink,3)
      switch(type) {
        case 'star':
          path('M-7 -37 Q0 -50 7 -37 L16 -17 38 -14 Q50 -12 40 -2 L23 14 27 35 Q27 46 17 41 L0 31 -17 41 Q-27 46 -27 35 L-23 14 -40 -2 Q-50 -12 -38 -14 L-16 -17Z',warm,ink,5)
          path('M0 -31 L9 -10 31 -7 10 -3Z','#fff8c3')
          both(()=>oval(9,4,3,5,ink))
          path('M-4 11 Q0 15 4 11',null,ink,2.4)
          break
        case 'cherry':
          path('M-19 9 Q-15 -24 12 -37 L22 7',null,ink,8)
          path('M-19 9 Q-15 -24 12 -37 L22 7',null,'#87c346',4)
          leaf()
          both(()=>{
            oval(17,14,22,24,red,ink,4)
            oval(11,6,6,5,'#ffecda')
          })
          break
        case 'bell':
          oval(0,-31,8,10,wood,ink,4)
          oval(0,29,13,12,'#f46a46',ink,4)
          path('M-27 -6 C-27 -41 27 -41 27 -6 Q27 9 36 15 Q46 29 30 29 L-30 29 Q-46 29 -36 15 Q-26 10 -27 -6Z',warm,ink,5)
          line([-29,17,29,17],'#db713c',5)
          path('M-17 -4 Q-16 -19 -4 -19',null,'#fffada',4)
          break
        case 'acorn':
          path('M-29 -13 Q-33 27 0 43 Q32 28 29 -13Z',wood,ink,4)
          line([0,-19,10,-41],ink,8)
          leaf()
          path('M-35 -5 Q-35 -34 0 -30 Q35 -34 35 -5 Q32 11 0 4 Q-32 11 -35 -5Z','#af5a35',ink,4)
          for(let i=-1;i<=1;i++)line([-9+i*17,-14,i*17,-7,8+i*17,-14],'#ffb661',3)
          break
        case 'heart':
          path('M0 42 C-77 -6 -24 -61 0 -24 C24 -61 77 -6 0 42Z',red,ink,5)
          path('M-28 -12 Q-20 -27 -13 -19',null,'#fff3e3',6)
          break
        case 'gem':
          poly([-40,-11,-21,-35,21,-35,40,-11,0,41],grad(-35,41,'#afffff','#4be8ff','#6b54fc'),ink,6)
          poly([-36,-12,-20,-32,-10,-12],cream)
          poly([-10,-12,0,-29,14,-12,0,34],'#b8feff')
          poly([15,-12,36,-12,2,35],'#7162e6')
          line([-36,-10,37,-10],'#f4ffff',3)
          break
        case 'lantern':
          box(-10,-44,20,20,7,gold,ink,4)
          line([0,24,0,41],ink,8)
          oval(0,-2,33,33,grad(-30,31,'#ff966b','#fff872','#ff6843'),ink,5)
          oval(0,-2,18,32,null,'#de4863',3)
          box(-18,-35,36,9,3,gold,ink,3)
          box(-18,24,36,8,3,gold,ink,3)
          star(0,-1,16,'#fff')
          break
        case 'blossom':
          for(let i=0;i<6;i++) {
            at(0,0,1,i*PI/3)
            oval(0,-21,16,19,grad(-35,0,'#fff1fb','#ff82d8','#ee4165'),ink,4)
            end()
          }
          oval(0,0,20,20,warm,ink,4)
          oval(-6,-6,6,4,cream)
          break
        case 'pearl':
          oval(0,0,35,35,grad(-35,35,'#ffeaff','#fbf8ff','#93d1ff','#ad85ff'),ink,5)
          oval(-12,-14,10,8,'#fff')
          path('M-16 19 Q5 34 22 9',null,'#ffe2df',5)
          break
      }
      star(-21,-22,9+2*sin(t*5),'#ffffdd')
      end()
    }
    return {at,end,both,path,grad,fill,oval,box,line,poly,glow,star,flower,hero,enemy,item}
  }
  return {kit}
})()
