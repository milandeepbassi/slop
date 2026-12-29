/* Temple Atelier. All shapes are drawn locally, including the character art. */
const VaultArt = (() => {
  'use strict'
  const PI=Math.PI, tau=PI*2, {sin,cos}=Math
  const inks = ['#1f1832','#18132e','#27142b']
  function noise(seed) {
    let s=seed>>>0
    return () => {
      s = (s+0x9e3779b9)>>>0
      let t = Math.imul(s^(s>>>16),0x21f0aaad)
      t = Math.imul(t^(t>>>15),0x735a2d97)
      return ((t^(t>>>15))>>>0)/4294967296
    }
  }
  function palette(m,h) {
    const sky=[
      [['#06435d','#32c6bc','#ffe192','#f08048'],['#173262','#599bce','#ffda80','#ff9164'],['#0d3a4b','#22baa0','#ffe87b','#ff7a63']],
      [['#090d3e','#443d9d','#5ddee3','#b3f4fc'],['#210e49','#8158dc','#f596c7','#eeccff'],['#0b1847','#11547b','#1fcebc','#e7fbcb']],
      [['#310c36','#c01f43','#ff692d','#ffeb73'],['#250d3e','#92316d','#ff815c','#ffdc75'],['#260d39','#bf1761','#ff5058','#ffba54']]
    ][m][h]
    const stone=[
      [['#fff4ac','#ffcc66','#df9050','#8f4c42'],['#fff1b8','#ffc374','#cd8052','#6c3742'],['#fff7c1','#ffd98a','#d59259','#834c47']],
      [['#93dfff','#54a1d9','#2968a6','#1e2f65'],['#b3c5ff','#8689e7','#5347a2','#33245d'],['#b2fbf7','#59c3c7','#317aa8','#223e65']],
      [['#d97f6e','#985163','#653850','#381c37'],['#e99883','#ae6174','#693958','#411e44'],['#f59197','#a14366','#712c56','#421939']]
    ][m][h]
    const deep=['#092834','#101839','#230f2a'][m]
    const trim=[
      ['#8af9ce','#26ba99','#007778','#094a5d','#142e44'],
      ['#baf5ff','#6ec8ed','#5c78cb','#3e4090','#282559'],
      ['#ffb394','#d4595d','#8e3653','#54214a','#351937']
    ][m]
    const light=['#ffe571','#75fffe','#ffca4a'][m]
    const gold=['#fff6ac','#ffcb53','#db7525','#85402e']
    return {m,h,sky,stone,deep,trim,light,gold,ink:inks[m]}
  }
  const paths = new Map()
  function kit(g) {
    const set = (x,y,size,sy=size,rot=0) => {
      g.save()
      g.translate(x,y)
      if(rot)g.rotate(rot)
      g.scale(size,sy)
    }
    const end = ()=>g.restore()
    const vgrad = (y1,y2,...colors)=>{
      const grad = g.createLinearGradient(0,y1,0,y2)
      colors.forEach((v,i)=>grad.addColorStop(i/(colors.length-1),v))
      return grad
    }
    const style = (fill,stroke,w,path) => {
      if(fill) {
        g.fillStyle=fill
        if(path)g.fill(path)
        else g.fill()
      }
      if(stroke) {
        g.lineJoin='round'
        g.lineCap='round'
        g.lineWidth=w||1
        g.strokeStyle=stroke
        if(path)g.stroke(path)
        else g.stroke()
      }
    }
    const shape=(d,...args)=>{
      if(!paths.has(d)) paths.set(d,new Path2D(d))
      style(args[0],args[1],args[2],paths.get(d))
    }
    function poly(a,fill,stroke,w) {
      g.beginPath()
      g.moveTo(a[0],a[1])
      for(let i=2;i<a.length;i+=2)g.lineTo(a[i],a[i+1])
      g.closePath()
      style(fill,stroke,w)
    }
    function line(a,color,w) {
      g.beginPath()
      g.moveTo(a[0],a[1])
      for(let i=2;i<a.length;i+=2)g.lineTo(a[i],a[i+1])
      style(null,color,w)
    }
    function oval(x,y,rx,ry,...args) {
      g.beginPath()
      g.ellipse(x,y,Math.max(.001,rx),Math.max(.001,ry),0,0,tau)
      style(...args)
    }
    const rect=(x,y,w,h,c)=>{ g.fillStyle=c; g.fillRect(x,y,w,h) }
    function box(x,y,w,h,r,...args) {
      g.beginPath()
      g.roundRect(x,y,w,h,r)
      style(...args)
    }
    const halo=(x,y,r,color,aspect=1)=>{
      set(x,y,1,aspect)
      const fill=g.createRadialGradient(0,0,0,0,0,r)
      fill.addColorStop(0,color)
      fill.addColorStop(1,color.slice(0,7)+'00')
      rect(-r,-r,r*2,r*2,fill)
      end()
    }
    const diamond=(x,y,r,color,border,w,aspect=1)=>{
      poly([x-r,y,x,y-r*aspect,x+r,y,x,y+r*aspect],color,border,w)
    }
    const both=fn=>{
      for(let side of [-1,1]){ set(0,0,side,1); fn(side); end() }
    }
    const star=(x,y,r,c,a=0)=>{
      set(x,y,r,r,a)
      shape('M0 -1 Q.08 -.12 .79 0 Q.08 .12 0 1 Q-.08 .12 -.79 0 Q-.08 -.12 0 -1Z',c)
      end()
    }
    function emblem(x,y,r,P,lit=false) {
      const [a,b,c,d]=P.gold
      set(x,y,r/20)
      for(let i=0;i<8;i++) {
        set(0,0,1,1,i*PI/4)
        poly([-3,-10,0,i%2?-16:-20,3,-10,0,-9],lit?'#ffffba':b,d,1)
        end()
      }
      oval(0,0,11,11,lit?'#fffdbb':vgrad(-11,10,a,b,c),d,1.4)
      oval(0,0,7.5,7.5,null,a,1.6)
      diamond(0,0,4,lit?'#ffffef':d)
      end()
    }
    function jewel(x,y,r,t,kind=0) {
      const colors=[
        ['#fff3fb','#ff87d0','#ff38a6','#d6166e','#9f1969','#671468'],
        ['#f2ffff','#a4fff8','#37f9c0','#13c2b9','#0085a9','#124480'],
        ['#fffdd8','#ffe975','#ffb42d','#f16628','#c42b42','#871e4e']
      ][kind]
      const [shine,a,b,c,d,e]=colors
      set(x,y,r/25)
      const outer=[-25,-4,-12,-23,12,-23,25,-4,0,25]
      poly(outer,d,'#200f3c',5.5)
      poly([-25,-4,-12,-23,-8,-4],a)
      poly([-12,-23,12,-23,0,-14],shine)
      poly([-12,-23,-8,-4,0,-14],b)
      poly([12,-23,8,-4,0,-14],c)
      poly([0,-14,8,-4,-8,-4],a)
      poly([12,-23,8,-4,25,-4],b)
      poly([-25,-4,-8,-4,0,25],c)
      poly([8,-4,25,-4,0,25],e)
      poly([-8,-4,8,-4,0,25],b)
      poly([-8,-4,-1,16,-13,0],a)
      poly([4,11,19,-2,9,-2],d)
      poly([-8,-4,0,24,-2,1],'#ffffff38')
      poly([25,-4,4,21,14,4],'#ffffff24')
      poly([-24,-4,-8,4,-13,10],'#ad164448')
      poly([-6,-5,0,-13,5,-7,0,-8],'#ffffff50')
      line([-24,-4,-8,-4,8,-4,24,-4],shine,1.2)
      poly(outer,null,a,1.3)
      line([-21,-8,-12,-22,7,-22],shine,2.5)
      star(-13,-17,7+sin(t*5)*2,'#fff')
      end()
    }

    // The fox courier is built around its feet, not a baked sprite. The tail,
    // scarf, feet, ears and eyes all have independent timing.
    function fox(x,y,r,t,face=1,run=0,pose=0,hue=0) {
      const ink='#341931', tan='#ffe8ab', white='#fff8dd', red='#c83729'
      const coat=v=>v===0?['#88fff6','#1bdfd3','#078897','#165578']:
        v===1?['#ffe990','#ffbe25','#f16624','#c43326']:['#b8ffbb','#22e8a1','#168f87','#094c69']
      const scarf=coat(hue)
      const stride=pose===4?.97:sin(t*25)*run
      set(x,y,r*face/100,r/100)
      const fur = vgrad(-50,15,'#ffcb46','#ff8128','#e84921')
      set(-19,13,1,1,-.15+sin(t*3)*.12+run*.4)
      shape('M17 15 C-20 39 -46 16 -35 -13 Q-28 -25 -39 -33 C-10 -35 0 -26 0 -6 L9 -8 Q-1 9 17 15Z',fur,ink,4)
      shape('M-36 3 Q-37 -9 -32 -19 Q-28 -25 -37 -32 Q-11 -33 -4 -17 L-13 -19 L-9 -9 -20 -12 -20 -3 -26 -8 -33 4Z',tan)
      shape('M-35 -31 Q-19 -32 -10 -25 Q-24 -30 -29 -25Z',white)
      shape('M-33 8 Q-21 20 3 15 Q-15 29 -33 8Z',red)
      end()
      // Running ribbon ends behind the left shoulder.
      set(-12,5,1,1,sin(t*5)*.16+run*.16)
      shape('M-3 -4 Q-16 -10 -28 0 Q-34 4 -43 -1 L-38 8 -45 12 Q-36 17 -27 12 Q-15 4 -5 9Z',scarf[1],ink,3)
      shape('M-4 7 Q-20 2 -29 11 L-36 10 Q-26 3 -19 2 L-6 2Z',scarf[2])
      line([-31,4,-29,11],scarf[0],2)
      end()
      both(side=>{
        set(11+stride*5,27-side*stride*4,1,1,-.08+side*stride*.35-(pose===4?.36:0))
        box(-7,-3,13,12,4,'#572944',ink,3)
        box(-7,2,18,11,5,'#653548',ink,3)
        box(-5,2,14,5,2,'#a85539')
        line([-4,10,8,10],'#2b1934',2)
        box(-8,-1,15,4,2,'#dd8136',ink,1.1)
        end()
      })
      set(0,-Math.abs(stride)*3,1,1,run*.07)
      shape('M-17 4 Q-23 11 -19 28 Q-8 35 17 29 Q21 10 12 4Z',vgrad(4,30,'#692742','#313053','#312343'),ink,3.8)
      shape('M-10 6 Q-3 19 2 22 Q10 15 11 5Z',tan)
      shape('M-18 21 Q-2 26 18 19 L18 24 Q6 31 -19 26Z','#a33e28',ink,1.5)
      box(-4,22,11,7,1.5,'#ffc446',ink,1)
      box(-1,24,5,3,1,'#8f3f28')
      both(side=>{
        if(pose===3 && side===1)set(17,11,1.18,1.75,-1.77)
        else if(pose===4)set(17,10,1.09,1.25,side===1?-1.9:-1.03)
        else set(16,10,1,1,pose&&side===1?-1.85:-.32+side*stride*.8)
        shape('M-5 0 Q-2 -8 6 -4 L9 10 0 12Z',fur,ink,3)
        box(-1,7,11,12,5,'#573043',ink,2.5)
        box(-2,5,12,5,2,'#ffb432',ink,1.5)
        line([0,7,9,7],'#ffdf77',1)
        end()
      })
      shape('M-22 -1 Q0 4 20 -3 L21 8 Q0 20 -21 10Z',vgrad(-2,13,scarf[0],scarf[1],scarf[2]),ink,3)
      shape('M-19 3 Q1 12 19 3 Q6 14 -15 8Z',scarf[3])
      diamond(4,11,6,'#ffac23',ink,2,1.1)
      diamond(4,10,3,'#fff8ac')
      set(0,-21+sin(t*3.2)*.65,1,1,sin(t*2)*.025)
      both(side=>{
        set(20,-14,1,1,.03+sin(t*2+side)*.045+run*.14)
        shape('M-14 2 Q-8 -13 7 -24 Q13 -29 15 -20 Q20 -2 12 14Z',fur,ink,4)
        shape('M-7 -7 Q-1 -17 10 -24 Q16 -25 15 -4 L9 -11 6 -7 5 -13Z','#48223b')
        shape('M-7 1 Q-2 -8 8 -15 Q11 -7 9 5Z','#a03538',ink,1.7)
        shape('M-4 1 Q0 -8 7 -11 L5 -4 8 -6 8 6Z','#ff9572')
        shape('M1 4 L6 -2 6 3 10 1 10 8Z',tan)
        end()
      })
      shape('M-32 1 C-30 -34 29 -34 33 0 L39 5 33 7 37 12 C22 35 -22 35 -37 12 L-33 7 -39 5Z',fur,ink,4)
      shape('M-30 1 C-23 -28 20 -31 31 -5 C13 -23 -15 -21 -30 1Z','#ffde6b')
      shape('M-35 6 Q-20 6 -17 10 L-7 10 Q0 -1 10 9 L20 10 Q26 4 36 6 L29 9 34 12 C16 30 -17 30 -34 12 L-29 9Z',tan)
      shape('M-22 15 Q-6 15 4 6 Q16 15 28 13 Q18 25 5 25 Q-15 25 -22 15Z',white)
      shape('M-15 -15 L-4 -11 2 0 3 -9 13 -18 3 -16 -3 -19 -3 -15Z',red)
      const blink = (t%4.7)>4.51 || pose===2
      both(side=>{
        set(17,1,1,1,.07)
        if(blink || (pose===3 && side===-1)) {
          shape('M-6 4 Q-1 -3 5 3',null,ink,3.4)
        } else {
          oval(0,1,5.5,7.8,'#35192a')
          oval(0,4,4,3.6,'#724231')
          oval(0,1,4.4,5.6,'#20112a')
          oval(-side*2,-2,2.2,2.5,'#fffef1')
          oval(side*2,4,1,1,'#ffefaa')
        }
        if(pose===4)shape('M-7 -12 Q2 -11 7 -7 Q2 -8 -7 -9Z','#832633')
        else shape('M-5 -10 Q2 -14 7 -8 Q0 -10 -5 -7Z','#793028')
        oval(6,10,4.4,2.3,'#f28552')
        line([4,9.8,5,10.3],'#ffbc78',1)
        line([7,9,8,9.5],'#ffbc78',1)
        end()
      })
      shape('M-5 10 Q1 6 7 10 Q4 16 1 15 Q-2 14 -5 10Z',ink)
      oval(0,10,2.4,.9,'#a3645e')
      if(pose===4) {
        oval(1,19.5,3.5,3.8,'#6e163b',ink,1.3)
        oval(1,21,2.1,1.2,'#ff6972')
      } else if(pose===3) {
        shape('M-8 15 Q1 19 11 14 Q4 29 -8 15Z','#702239',ink,1.3)
        shape('M-1 20 Q2 18 6 19 Q2 23 -1 20Z','#fe6675')
        shape('M3 17 L8 16 6 20Z','#fff')
      } else if(pose===1) {
        shape('M-5 16 Q1 19 8 15 Q2 29 -5 16Z','#732239',ink,1.3)
        shape('M-1 20 Q2 18 5 19 Q1 23 -1 20Z','#fe6675')
      } else {
        shape('M-6 16 Q-3 20 1 15 Q5 19 8 15',null,ink,1.6)
      }
      // Traveler's circlet.
      shape('M-24 -15 Q0 -26 24 -17 L21 -14 Q0 -19 -23 -12Z','#a54328',ink,1.6)
      line([-20,-16,-3,-20,19,-17],'#ffdb58',2.1)
      diamond(0,-18,6,'#ffc442',ink,1.8,1.28)
      diamond(0,-18,3,scarf[1],'#9a522a',.8,1.3)
      star(-1,-20,2,'#fffee4')
      end()
      end()
      end()
    }

    function idol(x,y,r,t,P,lit=false) {
      const ink='#1b2633', [a,b,c,d,e]=['#bbffdc','#46ddb5','#139290','#11616c','#093947']
      const [ga,gb,gc,gd]=P.gold
      set(x,y,r/100)
      if(lit) halo(0,2,61,'#fff986d4')
      oval(0,35,45,10,'#130e2980')
      // Gold-edged plinth and carved lotus paws.
      box(-38,15,76,23,7,vgrad(16,37,c,d,e),ink,3.5)
      box(-39,22,78,8,3,vgrad(19,30,ga,gb,gc),ink,2)
      box(-34,-6,68,31,12,vgrad(-6,27,b,c,d),ink,3)
      for(let i=-1;i<=1;i++)diamond(i*22,32,2.5,gb)
      both(()=>{
        box(10,8,19,14,5,vgrad(8,22,a,b,c),ink,2.3)
        line([17,17,17,21],d,1.7)
        line([23,17,23,21],d,1.7)
      })
      shape('M-26 -6 L0 20 26 -6Z',gb,ink,2)
      diamond(0,11,6,lit?'#fffd99':'#ff6758',gd,1.7)
      shape('M-34 -17 L-37 -44 Q-36 -52 -29 -47 L-12 -35 Q0 -39 12 -35 L29 -47 Q36 -52 37 -44 L34 -17 L33 -5 Q25 7 0 10 Q-25 7 -33 -5Z',vgrad(-47,11,b,c,d),ink,4)
      both(()=>{
        poly([19,-33,32,-43,30,-24],e,gb,1.5)
        line([25,-37,31,-41,31,-33],ga,1.9)
        poly([3,-19,31,-24,26,-9,11,-8],d)
        shape('M6 -18 L29 -20 Q26 -8 15 -9 Q9 -9 6 -18Z',ink)
        shape('M10 -16 L25 -18 Q21 -8 10 -16Z',lit?'#fffedc':ga)
        if(lit) halo(17,-14,18,'#fff977dd')
        line([27,-5,21,-4],b,2.4)
        line([24,-1,19,0],b,1.5)
        shape('M6 -21 L11 -28 28 -26Z',b)
        line([1,-29,10,-32,17,-32],a,1.8)
      })
      shape('M-18 -26 L0 -41 18 -26 7 -26 0 -16 -7 -26Z',vgrad(-41,-16,ga,gb,gc),gd,1.7)
      diamond(0,-30,5,lit?'#fcffb2':'#ed4834',gd,1.4,1.2)
      poly([-6,-9,6,-9,0,-4],gb,ink,1.2)
      line([-8,1,0,-3,8,1],ink,2.2)
      line([-6,4,0,6,6,4],b,1.4)
      star(-8,-32,3+sin(t*3),'#fffef2')
      end()
    }

    // Three carved keepers of the upper galleries, with individually
    // rendered feather plates, inlaid brows and cabochons.
    function guardian(x,y,width,P,crest=0) {
      const {m,trim:[a,b,c,d,e],gold:[ga,gb,gc,gd],ink}=P
      const l=m===0?'#a7ff89':m===1?'#5cffff':'#ffcc31'
      set(x,y,width/200)
      const metal=vgrad(-60,62,ga,gb,gc,gd)
      const shade=vgrad(-60,65,b,c,d,e)
      // Fanned stone blades behind the cheeks.
      both(()=>{
        for(let i=0;i<5;i++) {
          set(37,22,1,1,-.13+i*.24)
          const reach=94+(i%2)*18+crest*3
          poly([7,-11,reach,-48,reach-14,-22,39,10,9,16],shade,ink,3.2)
          poly([19,-12,reach-5,-44,reach-22,-32,29,-7],i%2?b:gb)
          line([26,-3,reach-18,-27,reach-36,-15],e,2.2)
          diamond(reach-20,-33,3,a)
          end()
        }
      })
      shape('M-65 -2 L-48 60 -17 99 17 99 48 60 65 -2Z',vgrad(-2,93,c,d,e),ink,4)
      for(let i=0;i<3;i++) {
        const k=48-i*7
        line([-k,44+14*i,0,65+i*14,k,44+14*i],i%2?b:gb,5)
      }
      both(()=>{
        oval(70,9,17,18,metal,ink,3)
        oval(70,9,9,10,e,gd,1.6)
        diamond(70,9,5,l)
        poly([70,22,77,38,70,56,63,38],metal,ink,2.2)
        diamond(70,37,3,b,null,0,2)
      })
      if(m===0) {
        // Feline gate.
        shape('M-72 -4 L-80 -70 Q-78 -78 -71 -73 L-32 -49 Q0 -59 32 -49 L71 -73 Q78 -78 80 -70 L72 -4 62 25 25 53 0 57 -25 53 -62 25Z',shade,ink,5)
        both(()=>{
          poly([43,-42,73,-65,67,-22],e,gb,3)
          poly([56,-41,70,-56,66,-32],b)
          poly([6,-21,57,-30,63,-7,50,14,24,16,13,7],d)
          shape('M11 -14 Q31 -9 58 -17 Q51 11 25 4 Q15 1 11 -14Z',ink)
          shape('M18 -9 Q35 -7 50 -12 Q38 6 22 -4Z',l)
          poly([34,-9,37,-9,35,0,32,-2],e)
          halo(34,-6,21,'#acfe6f82')
          poly([8,-20,24,-36,58,-35,36,-23],metal,ink,2.4)
          line([21,-30,43,-33,29,-28],ga,2)
          poly([56,1,66,-10,58,19,27,40,14,29],c,e,2)
          line([26,17,54,8,29,23],b,3)
          line([41,23,25,32],gb,3)
        })
        shape('M-26 34 L-21 5 -8 0 0 -27 8 0 21 5 26 34 0 48Z',vgrad(-27,48,b,c,d),e,2)
        shape('M-15 14 L15 14 12 21 0 28 -12 21Z',metal,ink,2.4)
        line([-18,36,0,29,18,36],ink,4)
        line([-11,39,0,44,11,39],b,2)
      } else if(m===1) {
        // Owl observatory.
        shape('M-69 -19 L-91 -59 -46 -47 Q0 -74 46 -47 L91 -59 69 -19 Q81 39 0 65 Q-81 39 -69 -19Z',shade,ink,5)
        both(()=>{
          oval(35,-3,33,35,metal,ink,3)
          oval(35,-3,27,29,e,ga,1.7)
          oval(35,-3,21,23,d,c,3)
          oval(35,-3,17,18,l,e,2)
          oval(35,-3,11,12,ink)
          oval(31,-8,3,3,'#fbffff')
          halo(35,-3,30,'#72fff948')
          shape('M1 -19 Q15 -48 52 -43 L85 -56 69 -35 78 -36 Q65 -20 53 -20 L9 -9Z',vgrad(-49,-10,a,b,c),e,3)
          line([18,-30,54,-37,67,-41],ga,3)
          line([25,-26,51,-31],c,2)
          for(let n=0;n<3;n++) {
            set(23+n*12,29-n*3,1,1,-.5)
            poly([-6,0,0,16,8,0],n%2?gb:b,e,1.8)
            end()
          }
        })
        shape('M-12 9 Q0 -16 12 9 L0 38Z',metal,ink,3)
        poly([-8,8,0,0,0,28],ga)
        diamond(0,48,7,gb,e,2)
      } else {
        // Horned fire serpent.
        both(()=>{
          shape('M20 -6 Q94 -28 78 -78 Q101 -61 91 -30 Q87 -9 51 19Z',metal,ink,4)
          line([48,-2,74,-21,84,-47],ga,3)
          shape('M38 -32 L59 -62 Q64 -43 55 -23Z',gb,ink,3)
          shape('M21 2 L53 -23 76 -16 69 20 47 48 17 57Z',shade,ink,3)
          for(let i=0;i<5;i++) {
            poly([65-i*3,1+i*9,76-i*6,3+i*9,55-i*6,10+i*9],i%2?gc:gb)
          }
        })
        shape('M0 -51 L58 -29 48 7 37 29 34 54 0 66 -34 54 -37 29 -48 7 -58 -29Z',shade,ink,4)
        both(()=>{
          shape('M8 -12 Q24 -20 56 -28 L45 -1 19 10Z',e,ink,2)
          poly([14,-8,45,-19,36,-2,21,4],l)
          diamond(29,-7,2.4,e,null,0,3)
          halo(29,-7,21,'#ffa42199')
          poly([6,-19,28,-46,39,-39,67,-47,54,-27,16,-12],metal,ink,2.4)
          line([22,-23,40,-33,59,-40],ga,2.4)
          poly([13,9,48,-3,30,19],c,e,2)
          shape('M14 33 L30 31 Q33 48 16 57 Q20 46 14 33Z','#fff8ce',ink,2)
          line([28,36,24,45],gc,2)
        })
        shape('M-24 24 L-12 3 0 -14 12 3 24 24 19 33 0 39 -19 33Z',vgrad(0,39,b,c,d),ink,2)
        both(()=>{
          poly([6,23,17,19,14,27],ink)
          line([5,18,16,15],b,2)
        })
        shape('M-6 40 L6 40 1 55 8 66 0 61 -10 70 -4 54Z','#ff5036',ink,2.2)
      }
      // Crown and sun disc. Different seeds change the inlay geometry.
      both(()=>{
        poly([0,-31,20,-65,46,-68,32,-47,14,-33],metal,gd,2)
        line([8,-42,24,-61,41,-65],ga,2)
        if(crest) diamond(28,-56,5,c,e,1)
      })
      diamond(0,-48,23,metal,ink,3,1.37)
      diamond(0,-48,17,e,ga,2,1.3)
      if(crest===2)emblem(0,-48,15,P,true)
      else {
        diamond(0,-49,12,crest?gb:b,ink,2,1.35)
        poly([0,-63,0,-49,-11,-49],ga)
        poly([0,-34,0,-49,11,-49],c)
        star(-5,-55,5,'#ffffda')
      }
      end()
    }

    function leaf(x,y,r,rotation,colors) {
      set(x,y,r/80,r/80,rotation)
      shape('M0 0 Q-27 -43 0 -80 Q22 -58 14 -41 L10 -46 10 -35 Q14 -21 0 0Z',colors[1],colors[3],2.5)
      shape('M0 0 Q-7 -47 0 -79 Q20 -57 13 -44 L8 -50 Q7 -34 10 -33Z',colors[2])
      shape('M-12 -39 Q-9 -68 0 -79 Q-7 -62 -9 -41Z',colors[0])
      line([0,0,-2,-31,-1,-65],colors[0],1.3)
      end()
    }
    function frost(x,y,r,rotation,P) {
      set(x,y,r/80,r/80,rotation)
      const [a,b,c,d,e]=P.trim
      poly([-13,-4,-15,-57,0,-80,15,-57,11,-4,0,0],b,e,2)
      poly([0,-79,14,-57,0,-49],c)
      poly([-14,-57,0,-78,0,-49],a)
      poly([0,-49,14,-57,11,-4,0,0],d)
      poly([-13,-2,-13,-53,-7,-38,-6,-10],a)
      end()
    }
    function flame(x,y,h,t,P) {
      set(x,y,h/54,h/54)
      const color=P.m===1?'#22eeff':'#ff7224'
      halo(0,-19,45,P.m===1?'#60fff99e':'#ffb02bb3')
      set(0,0,1+sin(t*11)*.05,.94+sin(t*7.5)*.09,sin(t*6)*.08)
      shape('M-4 1 C-26 -9 -11 -19 -15 -30 Q-8 -28 -9 -21 C-9 -35 5 -37 -3 -54 Q16 -43 12 -25 Q14 -33 19 -34 C13 -22 27 -7 4 1Z',color)
      shape('M-4 -2 C-17 -11 -6 -16 -7 -24 Q-2 -21 -2 -18 Q5 -36 3 -39 Q12 -28 7 -14 L14 -22 Q17 -8 5 -2Z',P.m===1?'#9cffff':'#ffde4a')
      shape('M-5 -1 Q-10 -8 1 -21 Q9 -8 4 -1Z','#fffdea')
      end()
      for(let i=0;i<3;i++) {
        const p=(t*.85+i*.33)%1
        diamond(10*sin(i+t*4),-38-p*26,(1-p)*2.5,P.m===1?'#a1ffff':'#ffed6a',null,0,1.7)
      }
      end()
    }
    function brazier(x,y,s,P) {
      const {gold:[ga,gb,gc,gd],trim:[a,b,c,d,e],ink}=P
      set(x,y,s)
      box(-13,18,26,73,2,vgrad(18,75,c,d,e),ink,3)
      line([-8,23,-8,86],b,3)
      line([8,23,8,78],e,4)
      for(let i=0;i<2;i++)box(-16,21+i*32,32,6,1,gb,gd,2)
      poly([-25,0,25,0,15,15,0,20,-15,15],vgrad(0,19,c,d,e),ink,3)
      line([-22,4,-11,12,0,15,11,12,22,4],gc,3)
      diamond(0,11,5,gb,ink,1.4)
      box(-26,-4,52,7,2,vgrad(-4,3,ga,gb,gc),ink,2)
      end()
    }

    function scene(L,P,seed,level=0,poster=false) {
      const {w,h,u,top,cx,cell,dy,base}=L
      const {m,sky,deep,light,gold:[ga,gb,gc],trim:[a,b,c,d,e],ink}=P
      const rnd=noise(seed ^ (level*28037))
      const eye = poster ? w*.37 : top-43*u - L.guard*.29
      const mid = poster ? w*.5 : (cx+w*.5)*.5
      const radius = L.guard*.67
      rect(0,0,w,h,deep)
      rect(0,0,w,top+140*u,vgrad(0,top*1.22,...sky))
      halo(mid,eye,radius*1.65,m===1?'#7affffaa':'#fff697bd')
      // A scratched solar halo and radiating bands on the distant sky.
      set(mid,eye,1)
      for(let n=0;n<26;n++) {
        set(0,0,radius,radius,n*tau/26)
        poly([-.025,-.64,-.04,-2.6,.15,-2.6,.025,-.64],'#ffef9e23')
        end()
      }
      oval(0,0,radius,radius,m===1?'#99fff845':'#fff09761','#ffefab70',2*u)
      oval(0,0,radius*.93,radius*.93,null,'#fffedc8f',1.1*u)
      for(let n=0;n<42;n++) {
        set(0,0,1,1,tau*n/42)
        diamond(0,-radius*.964,(n%3?1:2.3)*u,'#fffddaaf',null,0,1.7)
        end()
      }
      end()
      if(m===1) {
        // Long rippled northern lights.
        for(let j=0;j<3;j++) {
          const stripe=vgrad(0,top*.64,'#69ffd000','#72ffc018','#a9fffa33')
          const points=[]
          for(let i=-1;i<=18;i++) {
            const xx=i*w/17
            points.push(xx,eye*(.45+j*.12)+sin(i*.32+j)*22*u)
          }
          poly([0,0,...points,w,0],stripe)
        }
      }
      for(let i=0;i<75;i++) {
        const x=rnd()*w,y=rnd()*top
        if(m===1 && i%8===0) star(x,y,(1+rnd()*3)*u,'#fffefcba')
        else oval(x,y,rnd()*1.7*u,rnd()*1.4*u,'#ffebaa96')
      }
      for(let i=0;i<26;i++) {
        const x=rnd()*w,y=top*(.17+rnd()*.66), z=rnd()*w*.22
        poly([x-z,y,x-z*.55,y-1.9*u,x+z*.9,y-1.4*u,x+z,y,x,y+1.4*u],'#fff6d029')
      }
      // Receding ridges and summit temples.
      const ridges=[
        ['#d8966b','#428880','#105054'],
        ['#8074cb','#494895','#192959'],
        ['#cb3950','#87213f','#481934']
      ][m]
      for(let k=0;k<3;k++) {
        const horizon=eye+radius*(.01+k*.24)
        const points=[]
        const offset=rnd()*5
        for(let j=-2;j<17;j++) {
          points.push(j*w/14,horizon+(sin(j*.72+offset)*.09-rnd()*.24)*radius)
        }
        poly([0,top+14*u,...points,w,top+14*u],ridges[k])
        if(k===1) {
          for(let j=0;j<5;j++) {
            const x=rnd()*w
            set(x,horizon-rnd()*26*u,u*(.4+rnd()*.6))
            for(let l=0;l<4;l++)rect(-24+l*4,-l*7,48-l*8,21+l*7,ridges[k])
            rect(-5,-37,10,20,ridges[k])
            poly([-9,-34,0,-49,9,-34],ridges[k])
            rect(-1,-30,2,5,ga)
            end()
          }
        }
      }
      // The deep lower gallery continues to the edge of the device.
      rect(0,top-42*u,w,h-top+42*u,vgrad(top-42*u,h,ridges[2],deep,e,deep))
      if(m===2) {
        // Cracks and dark floating crust on a river of magma under the puzzle.
        g.save()
        g.beginPath()
        g.rect(0,top-14*u,w,base-top+71*u)
        g.clip()
        rect(0,top-14*u,w,base-top+71*u,vgrad(top,base,'#7e172d','#f44426','#ff9b20','#cc3418','#691326'))
        const cols=Math.ceil(w/(52*u)),rows=Math.ceil((base-top)/(42*u))
        for(let j=-1;j<=rows+2;j++) for(let i=-1;i<=cols+1;i++) {
          const xx=52*u*(i+rnd()*.65)
          const yy=top+42*u*(j+rnd()*.55)
          set(xx,yy,u*(.65+rnd()*1.14),u*(.3+rnd()*.58),rnd()*.75-.37)
          const crust=[]
          const lobes=5+Math.floor(rnd()*4)
          for(let k=0;k<lobes;k++) {
            const angle=k*tau/lobes
            const dist=10+rnd()*15
            crust.push(cos(angle)*dist,sin(angle)*dist)
          }
          poly(crust,'#93142e85','#ff9b2c4a',1.4)
          line(crust.slice(0,6),'#ffcc414d',1.7)
          end()
        }
        for(let i=0;i<48;i++) {
          const xx=rnd()*w,yy=top+rnd()*(base-top)
          const r=(.7+rnd()*3)*u
          halo(xx,yy,r*6,'#ffdc2599',.76)
          oval(xx,yy,r*1.3,r*.77,'#e53e19','#ffed7088',u)
          oval(xx-r*.4,yy-r*.3,r*.47,r*.28,'#ffde69e5')
        }
        rect(0,top-14*u,w,41*u,vgrad(top-14*u,top+27*u,deep,deep+'00'))
        g.restore()
        rect(0,base-4*u,w,97*u,vgrad(base-4*u,base+92*u,'#26092700',deep,deep))
      } else {
        for(let i=0;i<70;i++) {
          const yy=top+rnd()*(h-top)
          const xx=rnd()*w,z=rnd()*w*.18
          line([xx-z,yy,xx+z,yy],'#67e4df12',(1+rnd())*u)
        }
      }
      // Framing stone pillars and their bands. Placement moves between chambers.
      for(let side of [-1,1]) {
        const xx=side<0 ? 0 : w, stop=top-18*u
        set(xx,0,-side*u,u)
        const len=top/u
        box(-10,-2,25,len+25,1,d,ink,2)
        rect(8,0,4,len,b)
        rect(1,0,4,len,e)
        for(let n=0;n<3;n++) {
          const yy=len*(.1+n*.33)
          box(-7,yy-11,26,22,2,c,e,1.5)
          line([-7,yy-9,19,yy-9],gb,2.4)
          line([-7,yy+9,19,yy+9],gc,2.1)
          diamond(9,yy,5,gb,P.gold[3],1.5)
          diamond(9,yy,2,a)
        }
        if(m!==2) {
          // Ropes, banners and dangling ornaments.
          const length= Math.min(len*.44,95)
          poly([18,-2,37,-3,36,length,27,length+11,18,length],m===0?'#d62f48':'#5d36ba',ink,1.4)
          line([21,-2,21,length-3,27,length+4,33,length-3,33,-2],gb,1.1)
          diamond(27,length-10,4,gb,null,0,1.8)
          shape('M40 -3 Q47 50 57 63',null,ink,1.6)
          diamond(57,63,4,gb,P.gold[3],1,1.5)
        }
        end()
        brazier(xx-side*23*u,stop,.8*u,P)
      }
      guardian(mid,eye,L.guard,P,(level+(seed%3))%3)
      if(!poster) {
        rect(0,top-67*u,w,65*u,vgrad(top-67*u,top-2*u,deep+'00',deep+'ce',deep+'bf'))
        rect(0,0,w,80*u,vgrad(0,80*u,'#100d29c7','#14183700'))
      }
      // Fine hand-cut ledges support the board. The lava path has no ledge.
      if(m!==2 && !poster) {
        const bw=cell*5, ht=base-top, x=cx-bw/2
        box(x-8*u,top-6*u,bw+16*u,ht+27*u,9*u,deep,ink,3*u)
        box(x-6*u,top-6*u,bw+12*u,ht+21*u,7*u,vgrad(top,base,e,c,d,e),gb,1.8*u)
        box(x-2*u,top-3*u,bw+4*u,ht+15*u,6*u,ink)
        for(let i=0;i<5;i++) {
          const xx=x+cell*(i+.5)
          diamond(xx,base+14*u,4*u,gb,e,1.3*u)
          line([xx-cell*.32,base+14*u,xx-7*u,base+14*u],gc,1.5*u)
          line([xx+cell*.32,base+14*u,xx+7*u,base+14*u],gc,1.5*u)
        }
      }
      // Thick leaves and crystals in the corners frame the scene without
      // covering the playable stones. They give the footer a second depth plane.
      for(let side of [-1,1]) {
        const xx=side<0 ? -4*u : w+4*u
        for(let i=0;i<10;i++) {
          const rotation=-side*(rnd()*1.57+.01), length=(56+rnd()*111)*u
          if(m===0)leaf(xx,h+rnd()*24*u,length,rotation,[b,c,d,e])
          else frost(xx,h+10*u,length,rotation,P)
        }
        if(m===0) for(let i=0;i<6;i++) {
          leaf(xx,0,(44+rnd()*72)*u,PI+side*rnd()*1.38,[b,c,d,e])
        }
        if(m===2) for(let i=0;i<8;i++) {
          const yy=rnd()*top
          diamond(xx-side*rnd()*46*u,yy,(1+rnd()*3)*u,'#ffb342bb')
        }
      }
      rect(0,base+20*u,w,h-base-20*u,vgrad(base+20*u,h,'#0c102000','#0c10201f','#070a1ca8'))
      if(m===2) halo(w*.5,h,w*.7,'#ff402451',.45)
      for(let i=0;i<450;i++) {
        const x=rnd()*w,y=rnd()*h
        oval(x,y,rnd()*1.3*u,rnd()*1.5*u,i%2?'#fffbe917':'#10072916')
      }
    }
    function air(L,P,seed,t) {
      const {w,h,top,u,base}=L
      const warm=P.m!==1
      flame(23*u,top-20*u,40*u,t,P)
      flame(w-23*u,top-20*u,40*u,t+1,P)
      const rnd=noise(seed^280516)
      if(P.m===2) for(let i=0;i<26;i++) {
        const xx=rnd()*w,yy=top+rnd()*(base-top)
        const progress=(rnd()+t*(.2+rnd()*.4))%1
        const r=(4+rnd()*10)*u
        g.save()
        g.globalAlpha=sin(PI*progress)*.7
        oval(xx,yy,r*progress,r*progress*.57,null,'#ffec72',1.35*u)
        diamond(xx,yy-progress*progress*33*u,r*.2,'#fffe9c',null,0,1.55)
        g.restore()
      }
      for(let i=0;i<33;i++) {
        const xx=rnd()*w+sin(t*(.4+rnd()*.3)+i*1.3)*5*u
        const yy=((rnd()*h-(t*(4+rnd()*20)*u)%h)+h)%h
        if(yy>top && yy<base && xx>w*.08 && xx<w*.87) continue
        const radius=(.3+rnd()*1.8)*u*(.88+.35*sin(i+t*2.7))
        if(i%5===0)star(xx,yy,radius*2.5,warm?'#fff7aaaf':'#b9ffffcd')
        else oval(xx,yy,radius,radius*(P.m===2?1.8:1),warm?'#ffda54ac':'#8ff8ffc2')
      }
    }

    function tile(x,y,cell,dy,index,P,seed,moon=false) {
      const {m,deep}=P
      const [a,b,c,d]=moon?['#b6feff','#31bce8','#4165bb','#21244d']:P.stone
      const rnd=noise(seed ^ Math.imul(index+13,28931))
      const l=rnd()*6,r=rnd()*6,k=rnd()*5
      set(x,y,cell/100,dy/100)
      const top=[-49,-41,-41+l,-49,40,-49,49,-43+r,49,40,39+k,49,-40,49,-49,41]
      const edge=[-49,-9,49,-12,49,50,39+k,60,-40,60,-49,51]
      poly(edge,vgrad(36,56,c,d),deep,3.2)
      line([-43,51,-39,55,35,55],d,2.4)
      line([22,53,22,58],deep+'a0',1.6)
      poly(top,vgrad(-49,45,a,b,b,c),deep,2.7)
      poly([-47,-39,-40+l,-47,39,-47,44,-43,-39,-41,-44,-34,-45,37,-47,40],a)
      poly([-46,39,-39,43,36,42,45,34,47,-30,47,39,39,47,-39,47],d+'9f')
      poly([-39,-40,35,-41,42,-34,-34,34,-42,23],a+'30')
      line([-41,22,-41,-33,-34,-40,33,-40],a+'82',1.6)
      line([39,-27,39,33,33,39,-32,39],d+'66',1.3)
      const tip = -31+rnd()*45
      if(m===2 || rnd()>.46) {
        set(0,0,1,1,Math.floor(rnd()*4)*PI/2)
        line([tip,-46,tip+5,-35,tip+1,-29,tip+8,-16],d+'a8',1.7)
        line([tip+6,-34,tip+15,-30],d+'ad',1.4)
        line([tip+1,-46,tip+7,-36],a+'7a',1.3)
        end()
      }
      for(let i=0;i<7;i++) {
        const px=rnd()*70-35,py=rnd()*70-35
        oval(px,py,rnd()*2.2,rnd()*1.5,rnd()>.45?a+'7c':d+'3a')
      }
      if(m===2 && !moon) {
        poly([40,-9,49,-13,49,-1],d)
        line([42,1,29,9,25,5,14,16],d,1.7)
        line([40,4,29,11],a+'6f',1)
        if(index%2) {
          diamond(0,0,15,null,d+'8e',2)
          diamond(0,0,6,d+'80')
        }
      } else if(rnd()>.6) {
        diamond(-1,0,22,null,d+'28',2.4)
        diamond(-1,0,14,null,a+'7a',2)
      }
      if(moon) {
        oval(0,0,29,29,c,d,2)
        oval(0,0,25,25,null,a,2)
        for(let i of [-6,6]) box(i-3,-15,6,30,2,'#fffce3',d,1.5)
      }
      end()
    }

    function wall(x,y,cell,dy,index,P,seed) {
      const {m,trim:[a,b,c,d,e],gold:[ga,gb,gc,gd],ink}=P
      const rnd=noise(seed ^ Math.imul(index+171,8261))
      set(x,y,cell/100,dy/100)
      oval(0,14,49,39,'#1b0c2944')
      poly([-45,-25,-29,-47,35,-43,45,-30,45,26,33,44,-33,44,-45,29],vgrad(-43,36,c,d,e),ink,4)
      poly([-45,-33,-33,-48,26,-48,45,-34,45,-4,32,10,-27,10,-45,-3],vgrad(-48,9,b,c),e,2)
      line([-42,-34,-34,-45,26,-45,42,-32],a,3)
      line([-37,7,-25,15,28,14,39,4],b+'70',2.4)
      for(let i=0;i<4;i++) {
        const xx=-29+i*18
        box(xx,18,6,16,2,e)
        line([xx+5,18,xx+5,33],c,1.7)
      }
      if(m===0) {
        poly([-32,-24,-2,-37,32,-24,4,1],d,e,1.5)
        poly([-22,-24,-2,-32,20,-22,4,-7],c,e,1.5)
        const dir=index%2 ? -1:1
        for(let j=0;j<6;j++) {
          leaf(18*dir,-13,(25+rnd()*18),dir*(1.3-j*.65),['#d6f56e','#73cc4e','#348d51','#0d5a4c'])
        }
        if(index%3!==0) {
          for(let j=0;j<5;j++) {
            oval(23*dir+sin(j*tau/5)*6,-22+cos(j*tau/5)*6,5,5,'#ff6060','#882747',1)
          }
          oval(23*dir,-22,5,5,'#ffed60',gd,1.2)
        }
      } else {
        for(let i=-1;i<=1;i++)frost(i*12,0,(i===0?55:39)+rnd()*8,.43*i,P)
        poly([-41,-17,-22,-10,3,-14,38,-7,29,3,15,4,9,13,2,4,-23,6],a)
        line([-38,-16,-21,-10,1,-13],'#f1ffff',2.6)
      }
      end()
    }

    function seal(x,y,r,P,t,exit=false) {
      const [ga,gb,gc,gd]=P.gold
      const pul=.5+.5*sin(t*3.5)
      set(x,y,r/100)
      halo(0,0,56+pul*5,'#fff96bc7')
      oval(0,3,38,36,'#773932',P.ink,2)
      oval(0,0,36,34,vgrad(-34,31,ga,gb,gc),gd,2.5)
      oval(0,0,29,28,exit?'#ac3436':'#7d402d',ga,2)
      if(exit)emblem(0,0,26,P)
      else {
        // Cutout paw print matches the statues.
        shape('M-16 9 Q-9 -3 0 -5 Q9 -3 16 9 Q19 20 6 17 L0 15 -6 17 Q-19 20 -16 9Z',ga)
        for(let i of [-1,1]) {
          oval(6*i,-14,4.8,6.4,ga)
          oval(17*i,-7,4.5,5.6,ga)
        }
      }
      for(let j=0;j<8;j++) {
        const angle=j*PI/4
        diamond(cos(angle)*33,sin(angle)*31,2.6,ga)
      }
      star(24,-24,6+pul*6,'#fff')
      end()
    }
    function portal(x,y,r,t) {
      set(x,y,r/100,r/113)
      halo(0,0,57,'#ed45fff1')
      oval(0,0,36,36,'#451079','#fff0ff',3)
      for(let i=0;i<3;i++) {
        const rad = (t*26+i*11)%33
        oval(0,0,rad,rad,null,i===0?'#ffabff':'#cc5cff',2.3)
      }
      for(let i=0;i<4;i++) {
        set(0,0,1,1,i*PI/2+t*.5)
        diamond(0,36,5,'#fff','#6a28b4',1.5,1.4)
        end()
      }
      end()
    }
    return {set,end,shape,line,poly,oval,rect,box,halo,diamond,star,vgrad,emblem,jewel,fox,
      idol,guardian,leaf,frost,flame,brazier,scene,air,tile,wall,seal,portal}
  }
  return {kit,palette,noise}
})()
