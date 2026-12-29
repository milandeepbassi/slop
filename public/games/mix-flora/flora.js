'use strict'
;(() => {
  const {pi,tau,sin,cos,min,max,abs,floor,sqrt,clamp,rng,paint} = FLORA
  const canvas = document.querySelector('canvas'), output = document.querySelector('output')
  const ctx = canvas.getContext('2d',{alpha:false})
  const ink = paint(ctx), sky = dreamSky(ink)
  const {c,begin,end,alpha,grad,glow,finish,svg,oval,dot,box,polygon,line,curve,sparkle,star,
    leaf,frond,daisy,smile,wreath,flower,bud,crown,seedling,lantern,fruit,mouse}=ink
  const backdrop=document.createElement('canvas')
  const stamps=new Map()
  const W=390
  let s, g, layout, H, unit, scaleX, scaleY, live=false
  let paused=false, muted=true, frame=0, last=0, pointer=null, timer=0, r
  let activity=0, ending=null, note=null, magic=[], dust=[], sounds
  const ease=x=>x*x*(3-2*x)
  const mix=(a,b,t)=>a+(b-a)*t
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
  const post=(name,data={})=>parent.postMessage({type:'slop:'+name,...data},'*')
  // Keep the detailed botanical art at display resolution. Reusing the same
  // fruit or lily avoids rebuilding its gradients and veins on every frame.
  function stamp(key,x,y,radius,angle,base,margin,render) {
    let picture=stamps.get(key)
    if(!picture) {
      const extent=base*margin
      const size=Math.ceil(extent*2*max(2,scaleX*1.2))
      picture=document.createElement('canvas')
      picture.width=picture.height=size
      const brush=paint(picture.getContext('2d'))
      brush.begin(size*.5,size*.5,size/(extent*2))
      render(brush,base)
      brush.end()
      if(stamps.size>=7)stamps.delete(stamps.keys().next().value)
      stamps.set(key,picture)
    }
    begin(x,y,1,angle)
    const w=radius*margin
    c.drawImage(picture,-w,-w,w*2,w*2)
    end()
  }
  function orchardFruit(x,y,radius,kind,angle=0) {
    stamp(kind,x,y,radius,angle,layout.radius*1.08,1.33,(k,r)=>k.fruit(0,0,r,kind))
  }
  function lily(x,y,radius,kind,petals,angle) {
    const id=kind*20+petals
    const breathing=1+.022*sin(timer*2+id)
    stamp(id,x,y,radius*breathing,angle,layout.radius*1.18,1.76,(k,r)=>dreamSky(k).blossom(0,0,r,kind,petals,0))
  }
  const text=(str,x,y,size,color='#fffde5',maxWidth=360,weight=800)=>{
    c.font=weight+' '+size+'px "Trebuchet MS",Arial,sans-serif'
    c.textAlign='center'
    c.textBaseline='middle'
    c.fillStyle=color
    c.fillText(str,x,y+.7,maxWidth)
  }
  // Short synthesized pops. The audio context is only opened by an unmuted gesture.
  function audioStart() {
    if(muted)return
    try {
      if(!sounds) {
        const ac=new AudioContext()
        const bus=ac.createGain()
        bus.gain.value=.09
        bus.connect(ac.destination)
        sounds={ac,bus}
      }
      if(sounds.ac.state==='suspended')sounds.ac.resume().catch(()=>{})
    }catch{}
  }
  function pop(hz=500,length=.15,endHz=hz*1.4,volume=.6) {
    if(muted||paused||!sounds)return
    const {ac,bus}=sounds, osc=ac.createOscillator(), gain=ac.createGain(), t=ac.currentTime
    osc.type='sine'
    osc.frequency.setValueAtTime(hz,t)
    osc.frequency.exponentialRampToValueAtTime(endHz,t+length)
    gain.gain.setValueAtTime(.0001,t)
    gain.gain.exponentialRampToValueAtTime(volume,t+.009)
    gain.gain.exponentialRampToValueAtTime(.0001,t+length)
    osc.connect(gain)
    gain.connect(bus)
    osc.start(t)
    osc.stop(t+length+.01)
  }
  function usable(value) {
    if(!value||typeof value!=='object')return false
    const num=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b
    const {seed,title,mode,rule,world,difficulty,w,h}=value
    if(!num(seed,0,4294967295)||typeof title!=='string'||title.length>24||
      !num(mode,0,2)||!num(rule,0,mode===0?3:2)||!num(world,0,3)||!num(difficulty,0,3))return false
    if(mode===0) {
      const {route,links,marks,crown,loom}=value
      if(!num(w,4,5)||!num(h,5,6)||!Array.isArray(route)||!Array.isArray(links)||
        !num(loom,0,3)||!Array.isArray(marks)||route.length<3||route.length>w*h||links.length>70||marks.length>4)return false
      const valid=n=>num(n,0,w*h-1)&&route.includes(n)
      return [...route].every(valid)&&[...marks].every(valid)&&(crown===-1||valid(crown))&&
        new Set(route).size===route.length&&[...links].every(p=>Array.isArray(p)&&p.length===2&&valid(p[0])&&valid(p[1]))
    }
    if(mode===1) {
      const {board,bag,match,target}=value
      return num(w,6,7)&&h===8&&num(match,3,4)&&num(target,0,3)&&Array.isArray(board)&&board.length===w*h&&
        [...board].every(a=>num(a,-1,4))&&Array.isArray(bag)&&bag.length>0&&bag.length<86&&[...bag].every(a=>num(a,0,3))
    }
    const {flowers,steps,limit}=value
    return num(steps,8,13)&&num(limit,20,65)&&num(value.pulse,0,11)&&Array.isArray(flowers)&&flowers.length===steps+1&&[...flowers].every(f=>
      f&&num(f.x,100,900)&&num(f.y,0,5300)&&num(f.alt,0,900)&&num(f.move,0,70)&&num(f.phase,0,640)&&
      num(f.size,80,140)&&num(f.species,0,3)&&num(f.petals,5,15)&&num(f.sweep,900,2500)&&num(f.direction,-1,1))
  }
  function position() {
    unit=max(.1,innerWidth/W)
    H=innerHeight/unit
    stamps.clear()
    // Keep several preloaded game canvases affordable on high-density phones.
    const dpr=clamp(devicePixelRatio||1,1,max(1,min(2.5,850/max(1,innerWidth))))
    canvas.width=backdrop.width=max(1,Math.round(innerWidth*dpr))
    canvas.height=backdrop.height=max(1,Math.round(innerHeight*dpr))
    scaleX=canvas.width/W
    scaleY=canvas.height/max(H,.01)
    c.setTransform(scaleX,0,0,scaleY,0,0)
    c.lineJoin=c.lineCap='round'
    if(!s||H<5)return
    pointer=null
    const compact=H<690, tiny=H<555
    const top=max(49/unit,44), cx=clamp((W-52/unit)/2+10,174,189)
    const hud=max(top+(compact?27:32),H*.111)
    const hint=H-max(77/unit,H*.1)-(compact?17:22)
    layout={cx,hud,hint,compact,tiny,top}
    if(s.mode===0) {
      const x1=cx-128,x2=cx+128,dx=256/(s.w-1+(s.loom===1?.5:0))
      const y1=max(hud+(compact?62:75),H*.24),y2=max(y1+70,hint-(compact?66:86))
      const arch=s.loom===2?min(38,(y2-y1)*.12):0
      const dy=(y2-y1-arch)/(s.h-1+(s.loom===3?.5:0)), radius=min(27,dx*.394,dy*.401)
      const positions=Array.from({length:s.w*s.h},(_,i)=>{
        const col=i%s.w,row=floor(i/s.w)
        return {
          x:x1+(col+(s.loom===1?row%2/2:0))*dx,
          y:y1+(row+(s.loom===3?col%2/2:0))*dy+arch*(2*col/(s.w-1)-1)**2
        }
      })
      Object.assign(layout,{x1,x2,y1,y2,dx,dy,radius,positions,helper:{x:320,y:hud}})
    }else if(s.mode===1) {
      const dx=(cx*2-38)/s.w, x1=cx-(s.w-1)*dx/2
      const y1=max(hud+(compact?57:68),H*.20)
      const mouseY=hint-(compact?42:54)
      const launch=mouseY-(compact?34:48)
      const dy=max(15,min(dx*1.02,(launch-y1-(compact?30:38))/(s.h-1)))
      const radius=.51*min(dx,dy)
      Object.assign(layout,{x1,y1,dx,dy,radius,mouseY,launch,helper:{x:354,y:hud}})
    }else {
      const base=H*.685, vert=min(H,930)/1000
      const radius=min(48,H*.065)
      Object.assign(layout,{base,vert,radius,skyX:19,skyW:cx*2-32})
    }
    const bg=backdrop.getContext('2d',{alpha:false})
    bg.setTransform(scaleX,0,0,scaleY,0,0)
    const k=paint(bg)
    landscape(k,s,H,layout)
    if(s.mode===0) {
      for(const [a,b] of s.links) wire(k,a,b,false)
    }
    if(s.mode===1) {
      const {dx,x1,y1,dy,mouseY}=layout
      for(let i=0;i<s.w;i++) {
        const x=x1+i*dx
        k.box(x-dx*.49,y1-15,dx*.98,mouseY-y1+23,dx*.48,k.grad(0,y1,0,mouseY,'#61313725','#8f442116','#5c373324'))
      }
      k.oval(cx,mouseY+24,W*.64,9,'#52232c60')
      k.curve(-19,mouseY+29,98,mouseY+22,277,mouseY+38,418,mouseY+25,'#502228',18)
      k.curve(-19,mouseY+28,98,mouseY+21,277,mouseY+37,418,mouseY+24,'#a14c27',14)
      k.curve(-19,mouseY+23,98,mouseY+17,277,mouseY+32,418,mouseY+20,'#ee9144',4)
      const art=rng(s.seed^0x26c818d4)
      for(let i=0;i<8;i++)k.leaf(353+(i%3)*17,mouseY+24,15+art(44),18,1.2-art(2.5),i%2?3:0)
    }
    draw()
  }
  function initial() {
    cancelPointer()
    live=false
    ending=null
    activity=timer=0
    last=0
    note=null
    magic=[]
    r=rng(s.seed^0xab663115)
    dust=Array.from({length:35},()=>({x:r(W),y:r(),phase:r(tau),size:r(2)+.4,vel:r(9)+3}))
    g={score:0}
    if(s.mode===0) {
      g.chain=[s.route[0]]
      g.adj=Array.from({length:s.w*s.h},()=>[])
      for(const [a,b] of s.links){g.adj[a].push(b);g.adj[b].push(a)}
      Object.assign(g,{rewinds:0,hints:0,focus:null,stepTime:-5})
    }else if(s.mode===1) {
      const middle=floor((s.w-1)/2)
      Object.assign(g,{board:s.board.slice(),cursor:middle,pos:middle,next:0,shot:null,combo:0,
        history:[],undos:0,bounce:0,drop:[]})
      // Start beneath an available match when possible.
      for(let j=0;j<s.w;j++) {
        const x=(middle+j)%s.w
        const result=trial(x)
        if(result&&result.size>=s.match) {
          g.cursor=g.pos=x
          break
        }
      }
    }else {
      Object.assign(g,{index:0,side:0,hearts:3,nectar:0,left:s.limit,flight:null,chain:0,phase:0,visited:[0],launched:false})
    }
    canvas.setAttribute('aria-label',s.title+'. '+hintText())
    output.textContent=s.title+'. '+goalText()+'. '+hintText()
  }
  function start() {
    if(live||ending)return
    live=true
    activity=0
    post('play')
  }
  function notify(str,seconds=1.7) {
    note={str,until:timer+seconds}
    output.textContent=str
  }
  function complete(win,score) {
    if(ending)return
    const value=clamp(Math.round(score),0,99999999999)
    ending={win,score:value,time:timer}
    cancelPointer()
    note=null
    magic=magic.filter(p=>!p.word)
    post('score',{score:value})
    output.textContent=(win?'Complete. ':'Round over. ')+value+' points. Tap to play again.'
    if(win) {
      burst(layout.cx,H*.46,['#fff7ad','#ffb36d','#fff','#ff75a9','#90ffe0'],68,1.7)
      pop(490,.5,1400)
    }else pop(260,.4,90)
  }
  function retry() {
    initial()
    start()
    pop(430,.15,820)
  }
  function burst(x,y,colors,n=13,force=1) {
    for(let j=0;j<n&&magic.length<145;j++) {
      const a=r(tau),v=(r(80)+20)*force,life=.43+r(.7)
      magic.push({x,y,dx:cos(a)*v,dy:sin(a)*v-48*force,t:0,life,
        color:colors[floor(r(colors.length))],size:1.4+r(3.8),spark:r()<.42,rot:r(tau)})
    }
  }
  function floatWord(str,x,y,color='#fffac8') {
    y=max(y,layout.hud+79)
    magic=magic.filter(p=>!p.word||abs(p.x-x)>130||abs(p.y-y)>32)
    magic.push({word:str,x:clamp(x,81,W-81),y,dx:0,dy:-43,t:0,life:.97,color})
  }
  function drawDust() {
    for(const p of dust) {
      const phase=p.phase+timer
      const x=p.x+9*sin(phase*.7),y=((p.y*H-timer*p.vel)%H+H)%H
      begin(x,y)
      alpha(.3+.26*sin(phase*2))
      if(p.phase<1.6)sparkle(0,0,p.size*1.8,'#fff5ad')
      else dot(0,0,p.size,'#fff6b1')
      end()
    }
  }
  function effects() {
    for(const p of magic) {
      const t=p.t/p.life
      begin(p.x,p.y)
      alpha(min(1,(1-t)*3))
      if(p.word) {
        c.font='800 17px "Trebuchet MS", Arial, sans-serif'
        c.textAlign='center'
        c.textBaseline='middle'
        c.lineWidth=4
        c.strokeStyle='#311838'
        c.strokeText(p.word,0,0)
        c.fillStyle=p.color
        c.fillText(p.word,0,0)
      }else if(p.spark)sparkle(0,0,p.size*(1+sin(t*pi)),p.color,p.rot+p.t)
      else oval(0,0,p.size*.6,p.size*1.3,p.color,null,0,p.rot+p.t*5)
      end()
    }
  }

  // The trellis keeps a single winding path. Tapping any open bloom trims it.
  function wire(k,a,b,active) {
    const {positions,radius}=layout
    const from=positions[a],to=positions[b]
    const x=from.x,y=from.y,u=to.x,v=to.y
    const dx=u-x,dy=v-y,mag=Math.hypot(dx,dy)
    if(!mag)return
    const l=sin(27*(a+b)+3)*5.7
    const bend=-dy/mag*l, rise=dx/mag*l
    const path=[x,y,x+dx*.35+bend,y+dy*.35+rise,u-dx*.35+bend,v-dy*.35+rise,u,v]
    if(active) {
      k.curve(...path,'#032a27',12)
      k.curve(...path,'#4eb74c',8.7)
      k.curve(...path,'#b3ed4e',4.4)
      k.curve(...path,'#f0ff8e',1.6)
      const angle=Math.atan2(dy,dx)
      k.leaf(x+dx*.52+bend*.76,y+dy*.52+rise*.76,min(16,mag*.24),9,angle+(l>0?.23:2.78),0)
    }else {
      k.curve(...path,'#042c32',8)
      k.curve(...path,'#937240',4.8)
      k.c.setLineDash([3,5])
      k.curve(...path,'#ffe9a3',2.8)
      k.c.setLineDash([])
      if(mag>radius*3){
        k.dot(x+dx*.5+bend*.78,y+dy*.5+rise*.78,2.3,'#ffdb86')
      }
    }
  }
  function allowed(id,chain=g.chain) {
    if(chain.includes(id)||!g.adj[chain[chain.length-1]].includes(id))return false
    if(id===s.crown&&chain.length<s.route.length-1)return false
    const ix=s.marks.indexOf(id)
    return ix<=0||chain.includes(s.marks[ix-1])
  }
  function clue() {
    let common=0
    while(common<g.chain.length&&g.chain[common]===s.route[common])common++
    if(common===g.chain.length)return {id:s.route[common]}
    // Try to preserve the player's alternative route before suggesting an undo.
    let budget=11000, answer=null
    const chain=g.chain.slice()
    const seen=new Set(chain)
    function solve() {
      if(chain.length===s.route.length)return true
      if(--budget<0)return false
      const list=g.adj[chain[chain.length-1]].filter(x=>allowed(x,chain))
      const count=x=>g.adj[x].reduce((v,k)=>v+(!seen.has(k)?1:0),0)
      list.sort((a,b)=>count(a)-count(b)||a-b)
      for(const id of list) {
        seen.add(id);chain.push(id)
        if(solve())return true
        seen.delete(id);chain.pop()
      }
      return false
    }
    for(let n=chain.length;n>common&&budget>0;n--) {
      if(solve()) {
        answer=n===g.chain.length?{id:chain[n]}:{id:chain[n-1],back:true}
        break
      }
      seen.delete(chain.pop())
    }
    return answer||{id:g.chain[common-1],back:true}
  }
  function grow(p) {
    const {positions,radius,helper,dx,dy}=layout
    if(dist(p,helper)<29) {
      start()
      const hint=clue()
      if(g.focus?.id!==hint.id)g.hints++
      g.focus=hint
      notify(hint.back?'Tap the glowing bloom to rewind':'Follow the firefly',2.75)
      pop(780,.25,1350)
      return
    }
    let id=-1, nearest=max(radius*1.39,min(dx,dy)*.49)
    for(const i of s.route) {
      const d=dist(p,positions[i])
      if(d<nearest){nearest=d;id=i}
    }
    const previous=g.chain.indexOf(id)
    if(previous>=0&&previous<g.chain.length-1) {
      start()
      g.rewinds+=g.chain.length-previous-1
      g.chain.length=previous+1
      g.stepTime=-1
      g.focus=null
      note=null
      pop(370,.16,185)
      return
    }
    if(id<0||!allowed(id)) {
      if(id===s.crown&&id!==-1)notify('Save the crown for last')
      else if(s.marks.includes(id)&&s.marks.indexOf(id)>0&&!g.chain.includes(s.marks[s.marks.indexOf(id)-1])) {
        notify('Find bud '+(s.marks.findIndex(x=>!g.chain.includes(x))+1)+' first')
      }
      else if(!g.adj[g.chain[g.chain.length-1]].some(j=>allowed(j)))notify('Stuck? Tap a bloom to rewind')
      else notify('Tap a bud with a glowing ring')
      pop(180,.11,110,.32)
      return
    }
    start()
    note=null
    g.focus=null
    g.chain.push(id)
    g.stepTime=timer
    const {x,y}=positions[id]
    burst(x,y,['#eeff77','#bdff7e','#fff9bd','#ff98aa'],10)
    pop(420+g.chain.length*8,.19,960)
    output.textContent=goalText()
    if(g.chain.length===s.route.length) {
      const neat=max(0,1800-g.rewinds*55-g.hints*140)
      complete(true,100*g.chain.length+150*s.marks.length+neat+max(0,1800-activity*22))
    }
  }
  function drawTrellis() {
    const {positions,radius:R}=layout
    const lastId=g.chain[g.chain.length-1]
    const pulse=(sin(timer*4)+1)*.5
    for(let i=1;i<g.chain.length;i++)wire(ink,g.chain[i-1],g.chain[i],true)
    for(const i of s.route) {
      const {x,y}=positions[i]
      if(g.chain.includes(i))continue
      const mark=s.marks.indexOf(i)
      const active=allowed(i)
      const k=R*(active?1.11:.915)
      const tone=(s.world===3?3:s.world===1?2:0)
      begin(x,y)
      if(active) {
        dot(0,0,k*1.58,glow(0,0,k*1.58,'#ffc44fce','#fff95500'))
        dot(0,0,k*1.025+pulse*2,'#fff09929','#fcff9c',2.4)
        sparkle(k*.85,-k*.66,3+pulse*2.3,'#fff')
      }
      stamp('bud'+Number(active),0,0,k,0,R*1.1,1.28,(brush,r)=>brush.bud(0,0,r,active,tone))
      if(i===s.crown)crown(0,-k*.41,k*.83)
      if(mark>=0) {
        dot(0,1,k*.61,'#642840','#ffe877',2.1)
        text(String(mark+1),0,1,min(21,k*.94))
      }
      end()
    }
    for(let j=0;j<g.chain.length;j++) {
      const i=g.chain[j]
      const head=i===lastId&&!ending
      const {x,y}=positions[i]
      const open=clamp((timer-g.stepTime)/.28,0,1)
      if(head) {
        const prev=j?positions[g.chain[j-1]]:{x,y}
        const progress=ease(min(open*1.55,1))
        const u=mix(prev.x,x,progress),v=mix(prev.y,y,progress)-sin(progress*pi)*12
        dot(u,v,R*1.6,glow(u,v,R*1.6,'#ffff75a8','#fffd8f00'))
        seedling(u,v-2*sin(timer*2),R*(1.13+.17*sin(open*pi)),timer%4.2>4.07,timer)
      }else {
        const scale=j===g.chain.length-2?.8+.2*open+.23*sin(open*pi):1
        const kind=(s.world+j)%3
        stamp('rose'+kind,x,y,R*scale,1.5*i+.04*sin(timer+i),R,1.27,
          (brush,r)=>brush.flower(0,0,r,kind))
      }
    }
    if(g.focus) {
      const {x,y}=positions[g.focus.id],angle=timer*3
      dot(x,y,R*1.36,null,'#fef260',3)
      const u=x+cos(angle)*R*1.36,v=y+sin(angle)*R*1.36
      dot(u,v,17,glow(u,v,17,'#fff666','#fff59300'))
      sparkle(u,v,10,'#fff9a3')
      if(g.focus.back)undoArrow(x,y,1.1,'#ffe584')
    }
  }

  // Match the launched fruit, then flood from the canopy to detach loose bunches.
  function adjacent(i) {
    const out=[]
    if(i%s.w)out.push(i-1)
    if(i%s.w!==s.w-1)out.push(i+1)
    if(i>=s.w)out.push(i-s.w)
    if(i+s.w<g.board.length)out.push(i+s.w)
    return out
  }
  function flood(initial,ok) {
    const group=new Set(initial)
    for(const i of group)for(const j of adjacent(i))if(ok(j))group.add(j)
    return group
  }
  function orchardGoal(board=g.board) {
    const target=s.rule===1?4:s.target
    return board.reduce((sum,k)=>sum+(s.rule===0?k>=0:k===target),0)
  }
  function cell(i) {
    return {x:layout.x1+i%s.w*layout.dx,y:layout.y1+floor(i/s.w)*layout.dy}
  }
  function column(x) {
    return clamp(Math.round((x-layout.x1)/layout.dx),0,s.w-1)
  }
  function trial(col) {
    let i=col
    for(let j=col;j<g.board.length;j+=s.w)if(g.board[j]>=0)i=j+s.w
    if(i>=g.board.length||g.next>=s.bag.length)return null
    const color=s.bag[g.next]
    const group=flood([i],j=>g.board[j]===color)
    return {i,color,group,size:group.size}
  }
  function launch(col) {
    if(g.shot||ending)return
    const shot=trial(col)
    if(!shot) {
      notify('That branch is full')
      pop(160,.12,80)
      return
    }
    start()
    note=null
    g.cursor=g.pos=col
    g.history.push({board:g.board.slice(),score:g.score,combo:g.combo,cursor:g.cursor})
    g.shot={...shot,t:0,span:.13+.19*clamp((layout.launch-cell(shot.i).y)/(layout.launch-layout.y1),0,1)}
    g.next++
    g.bounce=1
    pop(270,.14,820)
  }
  function takeBack() {
    if(!g.history.length||g.shot)return
    const old=g.history.pop()
    g.board=old.board
    g.score=old.score
    g.combo=old.combo
    g.pos=g.cursor=old.cursor
    g.next--
    g.undos++
    g.drop=[]
    magic=[]
    note=null
    pop(510,.15,180)
  }
  function resolve() {
    const {i,color,group,size}=g.shot
    g.shot=null
    g.board[i]=color
    if(size>=s.match) {
      // Only the fruit in this match can free a neighbouring lantern.
      for(const k of [...group])for(const j of adjacent(k))if(g.board[j]===4)group.add(j)
      const removed=[]
      for(const k of group) {
        removed.push([k,g.board[k],true])
        g.board[k]=-1
      }
      const tops=[]
      for(let x=0;x<s.w;x++)if(g.board[x]!==-1)tops.push(x)
      const held=flood(tops,j=>g.board[j]!==-1)
      for(let j=0;j<g.board.length;j++)if(!held.has(j)&&g.board[j]>=0) {
        removed.push([j,g.board[j],false])
        g.board[j]=-1
      }
      const hues=[['#fff6b3','#ff3955','#ff775e'],['#fff5b8','#cbff38','#9acc2e'],
        ['#f7cbff','#d97bff','#9947f3'],['#fff998','#ffbb39','#ff7b0d'],['#fff885','#ffffffff','#ffca39']]
      let freed=0
      for(const [j,kind,pop] of removed){
        const pos=cell(j)
        if(kind===4)freed++
        burst(pos.x,pos.y,hues[kind],6)
        g.drop.push({...pos,kind,pop,t:0,spin:r(6)-3,vel:r(170)-85})
      }
      g.combo++
      const loose=removed.length-group.size
      const gain=group.size*65+loose*110+freed*200+max(0,g.combo-1)*80
      g.score+=gain
      const pos=cell(i)
      floatWord((freed?'Freed! ':loose?'Cascade ':g.combo>1?g.combo+'× ':'')+'+'+gain,pos.x,pos.y)
      pop(545,.26,1100+g.combo*45)
    }else {
      g.combo=0
      const pos=cell(i)
      burst(pos.x,pos.y,['#f5dfa4','#ffe886'],5)
      pop(390,.11,285)
    }
    output.textContent=goalText()+'. '+(s.bag.length-g.next)+' shots left.'
    if(!orchardGoal())complete(true,g.score+max(0,1300+(s.bag.length-g.next)*200-g.undos*100))
    else if(g.next>=s.bag.length||!Array.from({length:s.w},(_,i)=>trial(i)).some(Boolean))complete(false,g.score)
  }
  function drawOrchard() {
    const {x1,y1,dx,dy,radius:R,mouseY,launch,compact}=layout
    const x=x1+g.pos*dx
    const to=trial(g.cursor)
    if(!g.shot&&to&&!ending) {
      const goal=cell(to.i),hit=to.size>=s.match
      const color=hit?'#caff80':'#ffffd5'
      begin()
      c.setLineDash([1.2,9])
      c.lineDashOffset=timer*23
      line(goal.x,goal.y+R*.35,x,launch,'#5423327a',7)
      line(goal.x,goal.y+R*.35,x,launch,color,4)
      end()
      dot(goal.x,goal.y,R*.94,hit?'#eaff8a57':'#fffdf32c','#553322ab',4.5)
      dot(goal.x,goal.y,R*.94,null,color,2)
      if(pointer) {
        begin(goal.x,goal.y)
        alpha(.55)
        orchardFruit(0,0,R*.9,to.color)
        end()
      }else {
        begin(goal.x,goal.y+sin(timer*4)*2)
        svg('M-9 4L0 -5L9 4',null,'#65372a',5)
        svg('M-9 4L0 -5L9 4',null,color,2.9)
        end()
      }
    }
    for(let i=0;i<g.board.length;i++) {
      const kind=g.board[i]
      if(kind<0)continue
      const p=cell(i)
      if(i>=s.w&&g.board[i-s.w]>=0) {
        curve(p.x,p.y-dy,p.x+4,p.y-.6*dy,p.x-5,p.y-.43*dy,p.x,p.y,'#6c542c',4)
      }
      if(i%s.w&&g.board[i-1]>=0)line(p.x-dx,p.y,p.x,p.y,'#74412d',5)
    }
    for(let i=0;i<g.board.length;i++) {
      const kind=g.board[i]
      if(kind<0)continue
      const {x:u,y:v}=cell(i)
      const active=to&&!g.shot&&to.size>=s.match&&to.group.has(i)
      if(kind===4)dot(u,v,R*1.41,glow(u,v,R*1.41,'#ffff87','#ffdb7b00'))
      if(active) {
        dot(u,v,R*1.13,'#f7ff809f','#f7ffab',1.7)
        sparkle(u+R*.8,v-R*.68,4+sin(timer*4)*1.7)
      }
      const spin=.13*sin(s.seed+i*3)+.04*sin(timer*2+i)
      const size=R*(1+(active?sin(timer*4)*.04:0))
      orchardFruit(u,v+sin(timer*2+i*.3)*.92,size,kind,spin)
    }
    if(g.shot) {
      const {i,color,t,span}=g.shot
      const p=cell(i)
      const f=clamp(t/span,0,1), y=mix(launch,p.y,1-(1-f)**1.5)
      for(let n=1;n<=4;n++)dot(p.x,y+n*10,7-n,'#fffbc99a')
      orchardFruit(p.x,y,R,color,f*1.2)
    }
    const shake=4*g.bounce*sin(g.bounce*pi*2)
    const mouseScale=compact?.74:.95
    mouse(x,mouseY+shake,mouseScale,timer,g.cursor<s.w*.5)
    const pole=compact?13:19
    for(const side of [-1,1]) {
      const ox=x+side*(compact?17:23)
      line(ox,mouseY+5,x+side*pole,launch+R*.63,'#572c1e',6)
      line(ox,mouseY+5,x+side*pole,launch+R*.63,'#d98e3b',3)
      oval(ox,mouseY+5,5,4,'#ffcc84','#5e2823',1.2)
    }
    begin(x,launch+R*.72,pole/18)
    svg('M-24 -3Q0 8 24 -3L19 3Q0 13 -19 3Z','#bf6037','#58221e',2.2)
    svg('M-20 -1Q0 7 20 -1',null,'#ffbc52',2)
    end()
    if(!g.shot&&g.next<s.bag.length) {
      dot(x,launch,R*1.45,glow(x,launch,R*1.45,'#ffffbab3','#ffcc5500'))
      orchardFruit(x,launch-2*sin(timer*4),max(19,R*1.05),s.bag[g.next],.08*sin(timer*3))
    }
    for(const p of g.drop) {
      const t=p.t
      if(p.kind===4) {
        const u=p.x+sin(t*8)*19,v=p.y-t*125
        begin(u,v)
        alpha(clamp(1.6-2*t,0,1))
        dot(0,0,28,glow(0,0,28,'#fff95f','#ffbc2000'))
        for(const k of [-1,1])oval(k*9,-3,8,5,'#fffedb',null,0,k*sin(t*31)*.6)
        dot(0,0,8,'#ffff78','#f09c31',1.2)
        smile(0,0,.65)
        end()
      }else if(p.pop) {
        const f=clamp(t/.21,0,1)
        if(f<1)orchardFruit(p.x,p.y,R*(1+.22*sin(f*pi)-f*f),p.kind,t*p.spin)
      }else {
        begin()
        alpha(clamp((.9-t)*3,0,1))
        orchardFruit(p.x+p.vel*t,p.y-65*t+680*t*t,R,p.kind,p.spin*t)
        end()
      }
    }
  }

  // Time a launch as the beam sweeps the next row of sky lilies.
  function flowerPoint(index,side=0,cam=s.flowers[g.index].y) {
    const f=s.flowers[index]
    const x=(side?f.alt:f.x)+f.move*sin(1.9*timer+f.phase*.01)
    const pulse=index>1?1+s.pulse*.01*sin(timer*2.8+f.phase):1
    return {
      x:layout.skyX+layout.skyW*x/1000,
      y:layout.base-(f.y-cam)*layout.vert,
      r:layout.radius*(f.size/100)*(side?.72:1)*pulse,
      kind:side?3:f.species===3?(index+s.world)%3:f.species
    }
  }
  function aim() {
    if(g.index>=s.steps)return null
    const f=s.flowers[g.index+1]
    const p=flowerPoint(g.index+1)
    let x=layout.skyX+layout.skyW*(.5-.51*f.direction*cos(pi*g.phase))
    if(!g.launched) {
      x=p.x+sin(timer*3.5)*p.r*.67
    }
    const q=f.alt?flowerPoint(g.index+1,1):null
    const side=q&&abs(q.x-x)<abs(p.x-x)?1:0
    const goal=side?q:p
    const ratio=abs(x-goal.x)/goal.r
    return {x,y:p.y,side,goal,hit:ratio<=1.02,perfect:ratio<=.42}
  }
  function takeOff() {
    if(g.flight||ending)return
    const target=aim()
    if(!target)return
    start()
    note=null
    g.launched=true
    g.flight={...target,t:0,span:target.hit?.60:.71}
    pop(440,.22,1340)
  }
  function land() {
    const flight=g.flight
    g.flight=null
    if(flight.hit) {
      g.index++
      g.side=flight.side
      g.visited.push(g.side)
      g.chain++
      const n=1+Number(flight.perfect)+g.side
      const points=170*n+35*min(12,g.chain-1)
      g.nectar+=n
      if(g.side&&s.rule===1)g.left+=2
      g.score+=points
      const p=flowerPoint(g.index,g.side)
      burst(p.x,p.y,['#fffb98','#fff3d6','#77ffe4','#ff78cc'],20)
      const word=flight.perfect?'Perfect ':g.side?'Golden ':''
      floatWord(word+(s.rule===2?'+'+n+' nectar':s.rule===1&&g.side?'+2 sec':'+'+points),p.x,p.y-75)
      pop(flight.perfect?690:515,.28,1060)
      output.textContent=goalText()
    }else {
      if(s.rule!==1)g.hearts--
      g.chain=0
      notify(s.rule===1?'Missed! Try again':'One heart lost',.87)
      pop(350,.24,120)
    }
    g.phase=.28+(.01*s.flowers[g.index].phase)%1.45
    if(s.rule===2&&g.nectar>=s.steps+2)complete(true,g.score+g.hearts*280+300*(s.steps-g.index))
    else if(g.index>=s.steps)complete(s.rule!==2,g.score+(s.rule===2?0:s.rule===1?floor(g.left*80):g.hearts*280))
    else if(!g.hearts||s.rule===1&&g.left<=0)complete(false,g.score)
  }
  function drawSky() {
    const flight=g.flight
    const t=flight?clamp(flight.t/flight.span,0,1):0
    let cam=s.flowers[g.index].y
    if(flight?.hit)cam=mix(cam,s.flowers[g.index+1].y,ease(t))
    const from=flowerPoint(g.index,g.side,cam)
    const petals=[]
    for(let index=min(s.steps,g.index+2);index>=g.index;index--) {
      const f=s.flowers[index]
      for(let side=0;side<=(f.alt?1:0);side++) {
        const p=flowerPoint(index,side,cam)
        if(p.y<layout.hud-100||p.y>H+180)continue
        const dir=p.x>layout.cx?1:-1
        const fading=clamp((p.y-layout.hud+15)/100,0,1)
        const layer=index===g.index+2?(flight?.hit?ease(t):0):
          index===g.index&&flight?.hit?1-ease(t):1
        const spent=index<=g.index&&side!==g.visited[index]
        p.opacity=fading*layer*(spent?.32:1)
        if(p.opacity<.012)continue
        p.index=index
        p.side=side
        begin()
        alpha(p.opacity)
        sky.stalk(p.x,p.y,dir===1?W+30:-30,p.y+layout.radius*4.5,p.r,dir,p.kind)
        end()
        petals.push(p)
      }
    }
    for(const p of petals) {
      const f=s.flowers[p.index]
      begin()
      alpha(p.opacity)
      lily(p.x,p.y,p.r,p.kind,f.petals,f.phase+p.index*.7+timer*.068)
      if(p.side) {
        for(let i=0;i<4;i++) {
          const a=timer+i*pi/2
          sparkle(p.x+cos(a)*p.r*1.12,p.y+sin(a)*p.r*1.12,4+1.5*cos(timer*3+i))
        }
      }
      end()
    }
    let tx=from.x,ty=from.y-from.r*.77+sin(timer*3.4)*3
    let rot=.064*sin(timer*2)
    if(!flight&&!ending) {
      const a=aim()
      if(a) {
        const color=a.hit?'#ceff7d':'#fff2ff'
        const pulse=.5+sin(timer*6)*.5
        if(a.hit) {
          dot(a.goal.x,a.goal.y,a.goal.r*1.12+pulse*3,null,'#deff9e',2.2)
          dot(a.goal.x,a.goal.y,a.goal.r*1.23+pulse*3,null,'#fffbc571',1)
          for(let j=0;j<5;j++){
            const angle=timer*1.3+j*tau/5, orbit=a.goal.r*1.13+pulse*3
            sparkle(a.goal.x+orbit*cos(angle),a.goal.y+orbit*sin(angle),3.4+pulse*2,'#ffffb6',angle)
          }
        }
        if(a.hit)line(tx,ty,a.x,a.y,'#dbff7940',12)
        line(tx,ty,a.x,a.y,'#190e55a7',a.hit?7:4)
        line(tx,ty,a.x,a.y,a.hit?'#e6ff9b':'#fff7e568',a.hit?3.8:1.6)
        for(let i=0;i<11;i++) {
          const q=(i/11+timer*.58)%1
          dot(mix(tx,a.x,q),mix(ty,a.y,q),1.55+q*1.5,color)
        }
        const angle=Math.atan2(a.x-tx,ty-a.y)
        begin(a.x,a.y,1,angle)
        dot(0,0,13,a.hit?'#235250':'#211143aa',color,2.4)
        svg('M-6 5L0 -7L6 5L0 2Z',color)
        end()
        rot=angle*.38
      }
    }
    if(flight) {
      const a=flight.hit?flowerPoint(g.index+1,flight.side,cam):flight
      const q=flight.hit?ease(t):sin(t*pi)
      const u=mix(tx,a.x,q),v=mix(ty,a.y-(flight.hit?a.r*.77:0),q)-sin(t*pi)*24
      for(let i=0;i<12;i++) {
        const k=max(0,q-i*.025)
        const x=mix(tx,a.x,k),y=mix(ty,a.y-(flight.hit?a.r*.77:0),k)-sin(t*pi)*24
        dot(x,y,3.5-i*.2,'#fffcb1ae')
      }
      rot=Math.atan2(a.x-tx,ty-a.y)*sin(pi*t)+(flight.hit?0:t*tau)
      tx=u
      ty=v
    }
    sky.moth(tx,ty,min(54,layout.radius*1.22),rot,timer*(flight?2:1),s.world)
    sparkle(tx-38,ty-16,3+sin(timer*5),'#fff6be')
  }

  // A compact, illustrated status sign sits below the feed header.
  const fruitNames=['apples','pears','grapes','oranges']
  function goalText() {
    if(s.mode===0)return 'Bloom '+g.chain.length+' / '+s.route.length
    if(s.mode===1) {
      const count=orchardGoal()
      if(s.rule===1)return 'Free '+count+' '+(count===1?'firefly':'fireflies')
      if(s.rule===2) {
        const name=fruitNames[s.target]
        return 'Pick '+count+' '+(count===1?name.slice(0,-1):name)
      }
      return 'Clear '+count+' fruit'
    }
    return s.rule===2?'Nectar '+g.nectar+' / '+(s.steps+2):'Blooms '+g.index+' / '+s.steps
  }
  function hintText() {
    if(note&&note.until>timer)return note.str
    if(s.mode===0) {
      if(!live)return 'Tap a linked bud to grow'
      if(!g.adj[g.chain[g.chain.length-1]].some(i=>allowed(i)))return 'Stuck? Tap a bloom to rewind'
      if(g.focus)return g.focus.back?'Rewind to the firefly':'Grow toward the firefly'
      if(s.crown!==-1&&g.chain.length===s.route.length-1)return 'Finish at the crown'
      return 'Tap a bloom to rewind'
    }
    if(s.mode===1) {
      if(g.next&&s.bag.length-g.next===1)return 'Last shot! Match '+s.match
      if(s.rule===1&&live)return 'Match '+s.match+' next to a lantern'
      return 'Tap a column to match '+s.match
    }
    if(s.rule===2&&live&&g.index>=1)return 'Center hits earn extra nectar'
    if(s.rule===1&&live&&g.index>=1)return 'Golden blooms add 2 seconds'
    return 'Tap when the beam glows'
  }
  function plaque(x,y,w,h,style=s.mode) {
    const bg=['#0d3d36','#632931','#26194c'][style]
    const trim=['#ffce6d','#ffbf52','#a78cfa'][style]
    const light=['#1e5d46','#883934','#442969'][style]
    const edge=['#62311e','#592129','#28144b'][style]
    const round=style===1?13:h*.5
    begin(x,y)
    box(-w/2,-h/2+3,w,h,round,'#1711325e',edge,4)
    box(-w/2,-h/2,w,h,round,grad(0,-h*.5,0,h*.5,light,bg),trim,2.3)
    box(-w/2+3,-h/2+3,w-6,h-6,max(3,round-3),null,trim+'66',1)
    for(const k of [-1,1]) {
      if(style===1)dot(k*(w*.5-7),0,2,'#ffc64b')
      else sparkle(k*(w*.5-9),0,3,trim)
    }
    end()
  }
  function undoArrow(x,y,s,col='#ffe89e') {
    begin(x,y,s)
    svg('M-10 -4Q-4 -12 5 -8Q14 -5 11 4Q9 11 -1 10',null,col,3.4)
    svg('M-11 -13L-12 -2L-1 -2Z',col)
    end()
  }
  function hud() {
    const {hud:y,hint:hy,cx,helper,compact}=layout
    if(s.mode===0) {
      const next=s.marks.findIndex(i=>!g.chain.includes(i))+1
      const ordered=next?'Next '+next+' · Crown last':'Crown last'
      const sub=['Open every bud','Crown last','Follow the numbers',ordered][s.rule]
      const x=173
      plaque(x,y,210,compact?48:54)
      flower(x-72,y,16,1,.17)
      text(goalText(),x+17,y-8,19,'#fff9cf',133)
      text(sub,x+17,y+10,13,'#d7f7a5',131)
      dot(helper.x,helper.y,23,'#153c36','#ffce6d',2)
      lantern(helper.x,helper.y-2,20,!!g.focus)
      text('Hint',helper.x,helper.y+17,10.4,'#fff6b1')
    }else if(s.mode===1) {
      plaque(108,y,181,42)
      if(s.rule===1)lantern(45,y,19,true)
      else fruit(45,y,16,s.rule===0?0:s.target)
      text(goalText(),122,y,16,'#fff4ca',125)
      plaque(267,y,119,42)
      const left=s.bag.length-g.next
      text(String(left),231,y-5,18,'#ffde77',28)
      text('left',231,y+9,10.8,'#ffcf94',28)
      line(249,y-11,249,y+11,'#d68146',1.4)
      for(let i=0;i<2;i++) {
        const x=267+i*32
        dot(x,y,13.5,'#36151d7e')
        if(g.next+i+1<s.bag.length)fruit(x,y,14.7,s.bag[g.next+i+1],-.1)
      }
      begin(helper.x,y)
      dot(0,2,20,'#542429','#592129',2)
      dot(0,0,20,'#833e31','#ffbf52',2.1)
      undoArrow(0,0,.94,g.history.length?'#fff3ad':'#d99455')
      end()
    }else {
      plaque(132,y,185,45)
      if(s.rule===2) {
        begin(69,y)
        svg('M0 -15Q15 1 9 9Q0 18 -9 9Q-15 1 0 -15Z',grad(0,-13,0,13,'#fffece','#ffbd34','#fc7623'),'#fff6c0',1.4)
        oval(-3,2,1.8,4,'#fffaf3',null,0,.3)
        end()
      }else stamp('sign',68,y,14,timer*.12,15,1.76,(k,r)=>dreamSky(k).blossom(0,0,r,0,8,0))
      text(goalText(),147,y,17,'#fff5da',131)
      plaque(296,y,106,45)
      if(s.rule===1)text(Math.ceil(g.left)+' sec',296,y,18,'#ffe399',83)
      else for(let i=0;i<3;i++){
        begin(272+i*24,y,.87)
        svg('M0 11C-20 -4 -7 -15 0 -7C7 -15 20 -4 0 11Z',i<g.hearts?'#ff688e':'#2d154c',i<g.hearts?'#ffd1a1':'#a25596',1.6)
        if(i<g.hearts)dot(-4,-5,1.9,'#ffdec7')
        end()
      }
    }
    if(!ending) {
      const label=hintText()
      const ww=clamp(label.length*8.15+32,184,323)
      begin(cx,hy)
      const base=['#082e30f7','#622530f7','#170e39e8'][s.mode]
      box(-ww/2,-18,ww,36,18,base,['#a5da705b','#ffcd6b99','#b59cf592'][s.mode],1.3)
      text(label,0,0,15.8,note?.until>timer?'#ffe58c':'#fff9df',ww-20)
      end()
    }
  }
  function finishCard() {
    const {score,win}=ending
    const tt=timer-ending.time, show=clamp((tt-.23)/.29,0,1)
    if(!show)return
    const x=layout.cx,y=H*.46
    begin()
    alpha(show)
    c.fillStyle='#100b2880'
    c.fillRect(0,0,W,H)
    begin(x,y+18*(1-show),.81+.19*ease(show))
    plaque(0,0,266,191)
    const label=win?['In full bloom','Harvest complete','Sky in bloom'][s.mode]:
      s.mode===1?'Basket empty':s.rule===1?'Time’s up':s.rule===2&&g.index>=s.steps?'Out of nectar':'Wings at rest'
    if(s.mode===0) {
      for(let i=0;i<7;i++)flower(-77+i*26,-89+i%2*9,20,i%3,.4*i)
      seedling(0,-98,36,false,timer)
    }else if(s.mode===1) {
      for(let i=0;i<7;i++)fruit(-86+i*29,-93+i%2*6,24,i%4)
      mouse(0,-99,1.27,timer)
    }else sky.moth(0,-111,52,0,timer,s.world)
    text(label,0,-38,25,'#fff6d3',231)
    text(score.toLocaleString('en-US'),0,4,43,'#ffde74',210)
    text('points',0,31,14,'#ffebc3',130)
    text('Tap to play again',0,65,16,'#fffdef',201)
    for(let k=-1;k<=1;k+=2)sparkle(k*92,65,4,'#fff9a7')
    end()
    end()
  }
  function update(dt) {
    if(!s)return
    timer+=dt
    if(live&&!ending)activity+=dt
    if(s.mode===1) {
      g.pos=mix(g.pos,g.cursor,1-Math.exp(-24*dt))
      g.bounce=max(0,g.bounce-dt*5)
      for(const p of g.drop)p.t+=dt
      g.drop=g.drop.filter(p=>p.t<.91)
      if(g.shot&&!ending) {
        g.shot.t+=dt
        if(g.shot.t>=g.shot.span)resolve()
      }
    }else if(s.mode===2&&!ending) {
      if(s.rule===1&&g.launched)g.left=max(0,g.left-dt)
      if(g.flight) {
        g.flight.t+=dt
        if(g.flight.t>=g.flight.span)land()
      }else {
        const f=s.flowers[g.index+1]
        if(f)g.phase=(g.phase+dt*1000/f.sweep)%2
        if(s.rule===1&&g.left===0)complete(false,g.score)
      }
    }
    for(const p of magic){
      p.x+=p.dx*dt
      p.y+=p.dy*dt
      if(!p.word)p.dy+=148*dt
      p.t+=dt
    }
    magic=magic.filter(p=>p.t<p.life)
  }
  function draw() {
    if(!s||!layout)return
    c.drawImage(backdrop,0,0,W,H)
    drawDust()
    if(s.mode===0)drawTrellis()
    else if(s.mode===1)drawOrchard()
    else drawSky()
    hud()
    effects()
    if(ending)finishCard()
  }
  function animation(now) {
    frame=0
    if(paused||!s||document.hidden)return
    const dt=last?clamp((now-last)*.001,0,.067):0
    last=now
    update(dt)
    draw()
    schedule()
  }
  function schedule() {
    if(!frame&&!paused&&s&&!document.hidden)frame=requestAnimationFrame(animation)
  }
  function stopFrame() {
    if(frame)cancelAnimationFrame(frame)
    frame=last=0
    cancelPointer()
  }
  function cancelPointer() {
    if(pointer&&s?.mode===1&&!g.shot)g.cursor=pointer.old
    pointer=null
  }
  function operate(p) {
    audioStart()
    if(ending) {
      if(timer-ending.time>.6)retry()
      return
    }
    if(s.mode===0)grow(p)
    else if(s.mode===1) {
      if(dist(p,layout.helper)<26)takeBack()
      else launch(column(p.x))
    }else takeOff()
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!s||paused||pointer||e.button!==0||!e.isPrimary)return
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY,old:g.cursor}
    try{canvas.setPointerCapture(e.pointerId)}catch{}
  })
  function moved(e) {
    const dx=abs(e.clientX-pointer.x),dy=abs(e.clientY-pointer.y)
    if((dy>10&&dy>dx*.9)||(s.mode!==1||ending)&&max(dx,dy)>14||dy>80) {
      cancelPointer()
      return true
    }
    return false
  }
  canvas.addEventListener('pointermove',e=>{
    if(!pointer||e.pointerId!==pointer.id||moved(e))return
    if(s.mode===1&&!ending&&!g.shot&&abs(e.clientX-pointer.x)>7)g.cursor=column(e.clientX/unit)
  })
  canvas.addEventListener('pointerup',e=>{
    if(!pointer||e.pointerId!==pointer.id||paused||moved(e))return
    if(e.clientX<0||e.clientY<0||e.clientX>=innerWidth||e.clientY>=innerHeight) {
      cancelPointer()
      return
    }
    pointer=null
    operate({x:e.clientX/unit,y:e.clientY/unit})
  })
  for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{
    if(e.pointerId===pointer?.id)cancelPointer()
  })
  addEventListener('blur',cancelPointer)
  addEventListener('keydown',e=>{
    if(!s||paused||e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight','a','d',' '].includes(e.key))return
    if(s.mode===0||s.mode===2&&e.key!==' ')return
    e.preventDefault()
    if(e.key===' ') {
      if(e.repeat)return
      audioStart()
      if(ending){if(timer-ending.time>.6)retry()}
      else if(s.mode===1)launch(g.cursor)
      else takeOff()
    }else if(!ending&&!g.shot) {
      const delta=e.key==='ArrowLeft'||e.key==='a'?-1:1
      g.cursor=clamp(g.cursor+delta,0,s.w-1)
    }
  })
  addEventListener('resize',position)
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)stopFrame()
    else schedule()
  })
  addEventListener('message',e=>{
    if(e.source!==parent||!e.data)return
    const {type}=e.data
    if(type==='slop:build') {
      if(s||!usable(e.data.recipe))return
      s=e.data.recipe
      initial()
      position()
      post('ready')
      schedule()
    }else if(type==='slop:pause') {
      paused=!!e.data.paused
      if(paused)stopFrame()
      else schedule()
    }else if(type==='slop:mute') {
      muted=e.data.muted!==false
    }else if(type==='slop:restart'&&s) {
      initial()
      draw()
      schedule()
    }
    if(sounds)sounds.bus.gain.value=muted||paused?0:.09
  })
  post('recipe')
})()
