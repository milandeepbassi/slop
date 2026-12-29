(() => {
  'use strict'
  const canvas=document.querySelector('canvas')
  const voice=document.querySelector('#voice')
  const g=canvas.getContext('2d',{alpha:false})
  const art=VaultArt.kit(g)
  const {set,end,shape,line,poly,oval,box,rect,halo,star,diamond,vgrad}=art
  const {bit,mask,size,step,dirs}=VaultPuzzle
  const send=(type,payload={})=>parent.postMessage({type:'slop:'+type,...payload},'*')
  const {sin,cos,PI,abs,min,max}=Math
  const back=document.createElement('canvas')
  const plate=document.createElement('canvas')
  const env=VaultArt.kit(back.getContext('2d',{alpha:false}))
  const stones=VaultArt.kit(plate.getContext('2d'))
  const clamp=(x,l=0,h=1)=>min(h,max(l,x))
  const ease=p=>1-(1-clamp(p))**3
  const mix=(a,b,t)=>a+(b-a)*t
  const dark='#181129', amber='#ffdc71', white='#fff9da'
  let world,levels,L,P,mode,rule,rnd,current,room,idx,s,legal
  let phase='idle',active=false,paused=false,muted=true,clock=0,last=0,raf=0
  let bank=0,penalty=0,earned=0,elapsed=0,completedAt=0,enteredAt=0
  let trail=[],fx=[],anim=null,touch=null,tip=-1,notice='',noticeEnd=0
  let shake=0,face=1,blocked=false,press=-1,pressAt=0
  let sound=null,master=null

  function chime(kind) {
    if(muted || paused) return
    try {
      if(!sound) {
        sound=new (window.AudioContext||window.webkitAudioContext)()
        master=sound.createGain()
        master.connect(sound.destination)
      }
      if(sound.state==='suspended') sound.resume().catch(()=>{})
      const tones={
        step:[390,210,.07],push:[150,55,.14],gem:[780,1640,.18],
        warp:[430,1150,.19],win:[660,1510,.36],undo:[410,560,.12],
        crack:[180,79,.09],no:[200,120,.11],dash:[340,660,.095]
      }
      const [from,to,length]=tones[kind]||tones.step
      const at=sound.currentTime, wave=sound.createOscillator(), gain=sound.createGain()
      wave.type=kind==='push'||kind==='crack'?'triangle':'sine'
      wave.frequency.setValueAtTime(from,at)
      wave.frequency.exponentialRampToValueAtTime(to,at+length)
      gain.gain.setValueAtTime(.001,at)
      gain.gain.exponentialRampToValueAtTime(.09,at+.009)
      gain.gain.exponentialRampToValueAtTime(.0001,at+length)
      wave.connect(gain).connect(master)
      wave.start(at)
      wave.stop(at+length+.01)
    } catch {}
  }
  function soundLevel() { if(master)master.gain.value=paused||muted?0:1 }

  function dimensions(w,h) {
    const u=clamp(min(w/390,h/682),.45,1.32)
    const cell=max(18,min((w-58)/5,(h-250)/4.55,97))
    const dy=cell*.91
    const cx=w/2-min(15,w*.046)
    const top=max(76*u,min(h*.52-dy*2.5,h-72-u*112-dy*5))
    const base=top+dy*5
    const spare=clamp((h-72-base-u*112)*.52,0,29*u)
    const guard=max(82*u,min(w*.57,(top-48*u)*1.37))
    const controls=base+86*u+spare
    const instructions=base+39*u+spare*.48
    const spacing=min(cell*1.69,102*u)
    return {w,h,u,cx,top,cell,dy,base,guard,controls,instructions,spacing}
  }
  function xy(p) {
    return [L.cx+(p%5-2)*L.cell,L.top+((p/5|0)+.5)*L.dy]
  }
  function coord(x,y) {
    const col=Math.floor((x-L.cx)/L.cell+2.5)
    let row=Math.floor((y-L.top)/L.dy)
    if(row===5 && y<L.base+L.dy*.17) row=4
    return col<0 || col>4 || row<0 || row>4 ? -1 : row*5+col
  }
  function controlAt(x,y) {
    if(abs(y-L.controls)>26*L.u)return -1
    const i=Math.round((x-L.cx)/L.spacing)
    return abs(i)<=1 && abs(x-(L.cx+i*L.spacing))<L.spacing*.49 ? i+1:-1
  }
  function paintBoard() {
    if(!current)return
    plate.getContext('2d').clearRect(0,0,L.w,L.h)
    for(let i=0;i<25;i++) {
      const [x,y]=xy(i)
      if(s.live & bit(i))stones.tile(x,y,L.cell,L.dy,i,P,world.seed+idx*529,!!(s.twice & bit(i)))
      else if(mode!==2)stones.wall(x,y,L.cell,L.dy,i,P,world.seed+idx*529)
    }
  }
  function paintWorld() {
    if(!current)return
    env.scene(L,P,world.seed,idx)
    paintBoard()
  }
  function resize() {
    const w=max(1,innerWidth),h=max(1,innerHeight)
    const ratio=clamp(window.devicePixelRatio||1,1,2)
    L=dimensions(w,h)
    for(const c of [canvas,back,plate]) {
      c.width=Math.round(w*ratio)
      c.height=Math.round(h*ratio)
      c.getContext('2d').setTransform(c.width/w,0,0,c.height/h,0,0)
    }
    touch=null
    paintWorld()
    if(current)draw()
  }
  function label(text,x,y,px,limit,fill=white,border=dark,bold=900) {
    g.save()
    g.font=bold+' '+px+'px "Trebuchet MS","Segoe UI",Arial,sans-serif'
    g.textAlign='center'
    g.textBaseline='middle'
    g.lineJoin='round'
    if(border) {
      g.strokeStyle=border
      g.lineWidth=px*.24
      g.strokeText(text,x,y+px*.06,limit)
    }
    g.fillStyle=fill
    g.fillText(text,x,y,limit)
    g.restore()
  }
  function objective() {
    if(current.won(s))return ['Seals lit!','Jewels secured!','Path cleared!'][mode]
    if(mode===0)return room.idols.length===1?'Cover the paw seal':'Cover both paw seals'
    if(mode===1) {
      const a=size(s.jewels), b=room.budget-s.moves
      return a+' gem'+(a!==1?'s':'')+' in '+b+' dash'+(b!==1?'es':'')
    }
    const remaining=room.par-s.moves
    return remaining===1 ? 'Land on the sun' : 'Break every stone'
  }
  function instructions() {
    if(notice && clock<noticeEnd) return notice
    if(blocked) return mode===1 && s.moves>=room.budget ? 'Out of dashes. Tap Undo.' : 'Dead end. Tap Undo.'
    if(tip>=0) return 'Tap the glowing tile'
    if(mode===0) return ['Tap to walk. Tap an idol to push.','Tap to walk. Tap an idol to slide.','Tap to walk. Tap idols to push 2.'][rule]
    if(mode===1) return ['Tap toward a wall to dash','Tap to dash. Each gem stops you.','Tap to dash. Purple rings warp you.'][rule]
    return ['Tap lit stones. Finish on the sun.','Tap to hop gaps. Finish on the sun.','Blue needs two visits. Sun goes last.'][rule]
  }
  function announce() {
    const name=p=>'ABCDE'[p%5]+(1+Math.floor(p/5))
    const initial='Room '+(idx+1)+' of 3. '+objective()+'. '+instructions()
    const map=[]
    if(mode===0) {
      map.push('Idols '+s.boxes.map(name).join(', '),'Paws '+room.targets.map(name).join(', '))
    } else if(mode===1) {
      map.push('Gems '+room.gems.filter(i=>s.jewels & bit(i)).map(name).join(', '))
      if(rule===2)map.push('Warp rings '+room.portals.map(name).join(', '))
    } else {
      map.push('Sun '+name(room.goal))
      if(s.twice)map.push('Blue '+room.twice.filter(i=>s.twice & bit(i)).map(name).join(', '))
    }
    if(mode!==2)map.push('Pillars '+room.walls.map(name).join(', '))
    const moves=dirs.filter(d=>byDirection(d)).map(d=>({'-5':'up','1':'right','5':'down','-1':'left'})[d])
    const here='Fox at '+name(s.p)+'. '+(moves.length?'Moves '+moves.join(', ')+'.':'')
    voice.textContent=initial+' '+here+(tip>=0?' Hint at '+name(tip)+'. Press Enter.':'')
    canvas.setAttribute('aria-label','Temple puzzle. Five rows and columns. A1 is top left. '+here+' '+
      map.join('. ')+'. Use W A S D to move, Z to undo, H for a hint and Enter to follow it.')
  }
  function flash(text,seconds=1.5) {
    notice=text
    noticeEnd=clock+seconds
    voice.textContent=text
  }
  function updateState(state) {
    s=state
    legal=current.options(s)
    blocked=current.stuck(s)
    tip=-1
    notice=''
    announce()
  }
  function chamber(index) {
    idx=index
    current=levels[idx]
    room=current.room
    phase='room'
    enteredAt=clock
    anim=null
    touch=null
    press=-1
    trail=[]
    fx=[]
    penalty=0
    elapsed=0
    shake=0
    updateState(current.entry)
    face=s.p%5<=2?1:-1
    paintWorld()
  }
  function restart(play=false) {
    active=play
    rnd=VaultArt.noise(world.seed ^ 0x929bf)
    bank=earned=0
    clock=0
    last=0
    chamber(0)
    draw()
    if(play)send('play')
  }
  function begin() {
    if(active)return
    active=true
    send('play')
  }
  function progress() {
    if(mode===0) return size(mask(s.boxes) & current.goals)*200
    if(mode===1) return (room.gems.length-size(s.jewels))*130
    return s.moves*30
  }
  function win() {
    phase=idx===2 ? 'done':'clear'
    touch=null
    const count=mode===0?s.pushes:s.moves
    const bonus=max(100,520+100*idx-penalty-max(0,count-room.par)*20-5*Math.floor(elapsed/3))
    earned=bonus+progress()
    bank+=earned
    completedAt=clock
    for(let i=0;i<6;i++)burst(L.cx+(rnd()-.5)*L.cell*4,L.top+(.1+rnd()*.72)*L.dy*5,amber,15,'spark',2)
    chime('win')
    voice.textContent=phase==='done'?'Vault cleared. '+bank+' points. Tap to replay.':'Chamber cleared.'
    if(phase==='done')send('score',{score:bank})
  }
  function burst(x,y,color,n=10,kind='spark',force=1) {
    for(let i=0;i<n;i++) {
      const angle=rnd()*PI*2, speed=(25+rnd()*68)*force*L.u
      fx.push({x,y,vx:cos(angle)*speed,vy:sin(angle)*speed-55*L.u,r:(1.5+rnd()*4)*L.u,
        age:0,life:(.3+rnd()*.35)*force,color,kind,theta:rnd()*PI})
    }
    if(fx.length>130)fx.splice(0,fx.length-130)
  }
  function reward(cell,points) {
    if(current.won(s))return
    const [x,y]=xy(cell)
    fx.push({x,y:y-L.dy*.18,vx:0,vy:-72*L.u,kind:'points',age:0,life:.59,points})
  }
  function apply(result) {
    if(!result || phase!=='room')return
    begin()
    const before=s
    trail.push(s)
    if(trail.length>140)trail.shift()
    updateState(result.next)
    const {kind,path,warp}=result
    const dx=path[0]%5-before.p%5
    if(dx)face=Math.sign(dx)
    const duration=kind==='dash' ? .08+path.length*.045+(warp ? .08:0):
      kind==='walk' ? min(.39,.045+path.length*.068) : kind==='push' ? .19:.16
    anim={...result,before,start:clock,duration}
    const [x,y]=xy(before.p)
    if(kind==='push') {
      const [bx,by]=xy(result.end)
      if(current.goals & bit(result.end)) {
        burst(bx,by,amber,12)
        if(!(current.goals & bit(result.source)))reward(result.end,200)
      }
      burst(x,y+L.dy*.31,'#ffdb82',5,'dust')
      chime('push')
    } else if(kind==='dash') {
      const collected=before.jewels & ~s.jewels
      for(const i of path)if(collected & bit(i)) {
        burst(...xy(i),'#ff8ed2',14)
        reward(i,130)
      }
      chime(collected?'gem':warp?'warp':'dash')
    } else if(kind==='cross') {
      paintBoard()
      burst(x,y+L.dy*.19,before.twice & bit(before.p)?'#81efff':'#ff8841',10,'rock')
      chime('crack')
    } else {
      burst(x,y+L.dy*.31,'#f6e4a4',5,'dust')
      chime('step')
    }
  }
  function undo(reset) {
    if(!trail.length)return
    anim=null
    fx=[]
    penalty+=reset?55:12
    const prev=reset?current.entry:trail.pop()
    if(reset)trail=[]
    updateState(prev)
    if(mode===2)paintBoard()
    burst(...xy(s.p),'#94ffda',7)
    chime('undo')
  }
  function help() {
    if(tip>=0) return
    const choice=current.guide(s)
    if(choice<0) {
      flash(choice===-1?'No route left. Tap Undo.':'Try undoing the last step.',2.4)
      blocked=choice===-1
      shake=.14
      chime('no')
      return
    }
    penalty+=35
    notice=''
    tip=choice
    chime('undo')
    announce()
  }
  function bad(message) {
    flash(message,1.6)
    shake=.15
    chime('no')
  }
  function byDirection(d) {
    const to=step(s.p,d)
    if(to<0)return null
    if(mode===2)return legal.find(a=>a.next.p===to || a.next.p===step(to,d))
    return current.move(s,to)
  }
  function tap(x,y) {
    if(paused || !current || phase==='clear')return
    if(phase==='done') {
      if(clock-completedAt>.52)restart(true)
      return
    }
    if(current.won(s))return
    const button=controlAt(x,y)
    if(button>=0) {
      press=button
      pressAt=clock
      if(button===1)help()
      else undo(button===2)
      return
    }
    const target=coord(x,y)
    if(target<0)return
    if(mode===1 && s.moves>=room.budget) {bad('Out of dashes. Tap Undo.');return}
    if(target===s.p) {
      if(!active && !s.moves)help()
      return
    }
    let result=current.move(s,target)
    if(!result && mode===0) {
      if(s.boxes.includes(target)) {
        // A distant idol is also a walking shortcut. Pick a reachable side
        // from which it can actually move, favoring the nearest free seal.
        const reachable=current.reach(s)
        let best=Infinity
        for(const d of dirs) {
          const from=step(target,-d)
          if(from<0 || reachable[from]===-1 || from===s.p)continue
          const action=current.move({...s,p:from},target)
          if(!action)continue
          for(const goal of room.targets) {
            const q=action.end
            const distance=abs(q%5-goal%5)+abs((q/5|0)-(goal/5|0))+(s.boxes.includes(goal)?4:0)
            if(distance<best) { result=current.move(s,from); best=distance }
          }
        }
        if(result) {
          apply(result)
          flash('Tap the idol again to push')
        } else bad('Walk around to push from behind')
      } else bad('Tap an open tile to walk')
      return
    }
    if(!result && mode===1) {
      const [px,py]=xy(s.p), dx=(x-px)/L.cell,dy=(y-py)/L.dy
      const order=abs(dx)>abs(dy)?[Math.sign(dx),Math.sign(dy)*5]:[Math.sign(dy)*5,Math.sign(dx)]
      for(const d of order)if(d && (result=byDirection(d)))break
    }
    if(!result) {
      if(mode===2 && target===room.goal)bad('Save the sun for last')
      else if(blocked)bad('Dead end. Tap Undo.')
      else bad(mode===1?'Dash along a lit line':'Tap a lit stone next to you')
      return
    }
    apply(result)
  }
  function onKey(e) {
    if(!current || paused || e.ctrlKey || e.metaKey || e.altKey || e.repeat)return
    const key=e.key.toLowerCase()
    const d={a:-1,d:1,w:-5,s:5,arrowleft:-1,arrowright:1}[key]
    if(!d && ![' ','enter','z','h','u'].includes(key))return
    e.preventDefault()
    if(phase==='done') { if(key===' '||key==='enter')tap(0,0); return }
    if(phase!=='room' || current.won(s))return
    if(d) {
      const action=byDirection(d)
      if(action)apply(action)
      else bad(blocked?'Dead end. Tap Undo.':'Try another direction')
    } else if(key==='z'||key==='u') undo(false)
    else if(key==='h') help()
    else if(tip>=0) tap(...xy(tip))
    else if(legal.length===1) apply(legal[0])
    else help()
  }

  // A swipe can be cancelled by the parent bridge at any point. Only a
  // deliberate in-bounds release is ever allowed to begin a run.
  addEventListener('pointerdown',e=>{
    if(paused || !current || !e.isPrimary || e.button!==0)return
    touch={x:e.clientX,y:e.clientY,id:e.pointerId}
    try { canvas.setPointerCapture(e.pointerId) } catch {}
  })
  addEventListener('pointermove',e=>{
    if(touch && touch.id===e.pointerId && Math.hypot(e.clientX-touch.x,e.clientY-touch.y)>10)touch=null
  })
  addEventListener('pointercancel',e=>{ if(touch && touch.id===e.pointerId)touch=null })
  addEventListener('pointerup',e=>{
    if(!touch || touch.id!==e.pointerId)return
    const start=touch
    touch=null
    const x=e.clientX,y=e.clientY
    if(x<0 || y<0 || x>=L.w || y>=L.h || Math.hypot(x-start.x,y-start.y)>10)return
    tap(x,y)
  })
  addEventListener('blur',()=>{touch=null})
  addEventListener('keydown',onKey)
  addEventListener('contextmenu',e=>e.preventDefault())
  addEventListener('resize',resize)

  function outline(cell,color,alpha=.8) {
    const [x,y]=xy(cell)
    const {cell:w,dy:h,u}=L
    g.save()
    g.globalAlpha=alpha
    box(x-w*.436,y-h*.433,w*.872,h*.86,w*.105,color+'20',color,2.6*u)
    g.restore()
  }
  function arrow(x,y,d,r,color,outline=dark) {
    const angle=d===1?0:d===5?PI*.5:d===-5?-PI*.5:PI
    set(x,y,r/9,r/9,angle)
    shape('M-8 -8 Q-8 -10 -6 -10 L7 -2 Q9 0 7 2 L-6 10 Q-9 11 -8 8 L-5 0Z',color,outline,2.3)
    end()
  }
  function paths() {
    const {cell:w,dy:h,u}=L
    const wave=.5+.5*sin(clock*3.9)
    const [x,y]=xy(s.p)
    for(const a of legal) {
      const dest=a.path[0],d=dest-s.p
      const [px,py]=xy(dest)
      if(mode===0) {
        if(tip>=0)continue
        const v=d===5||d===-5
        const off=(.42+.035*wave)*Math.sign(d)
        arrow(px+(v?0:w*off),py+(v?h*off:0),d,8*u,white)
      } else if(mode===1) {
        const route=a.warp?a.path.slice(0,-1):a.path
        const [ex,ey]=xy(route[route.length-1])
        for(let i=0;i<route.length*4;i++) {
          const n=(i+(clock*1.8)%1)/(route.length*4)
          if(n*route.length<.4)continue
          const xx=mix(x,ex,n),yy=mix(y,ey,n)
          oval(xx,yy,2.2*u,2.2*u,'#efffffbd','#165b8870',u)
        }
        outline(route[route.length-1],'#c4ffff',.42+wave*.29)
        arrow(mix(x,px,.57+wave*.04),mix(y,py,.57+wave*.04),d,8.5*u,'#eaffff','#1b4970')
      } else {
        outline(dest,'#ffec79',.78+wave*.2)
        if(dest===room.goal)continue
        const diff=dest-s.p
        const v=abs(diff)>=5
        const off=Math.sign(diff)*(.15+.06*wave)
        arrow(px-(v?0:w*off),py-(v?h*off:0),v?Math.sign(diff)*5:Math.sign(diff),8.6*u,white,'#803938')
      }
    }
  }
  function drawMotion(p) {
    const {u,cell:w,dy:h}=L
    let [hx,hy]=xy(s.p), sprint=0
    if(anim) {
      const seq=[anim.before.p,...anim.path]
      const n=seq.length-1
      const loc=clamp(p)*n,i=min(n-1,Math.floor(loc)),part=loc-i
      const [sx,sy]=xy(seq[i]),[tx,ty]=xy(seq[i+1])
      const lift=sin(part*PI)
      const q=mode===1?part:part*part*(3-2*part)
      hx=mix(sx,tx,q)
      hy=mix(sy,ty,q)-lift*(mode===2?13:5)*u
      sprint=sin(p*PI)
      if(mode===1) {
        if(anim.warp && i===n-1) {
          hx=part<.5?sx:tx
          hy=part<.5?sy:ty
          halo(hx,hy,54*u,'#fc8affac')
        } else {
          for(let k=1;k<=4;k++) {
            const x=mix(sx,hx,1-k*.17),y=mix(sy,hy,1-k*.17)
            halo(x,y,w*.45,'#83fffdaa',.8)
          }
          line([sx,sy,hx,hy],'#f8ffff9c',3*u)
        }
      }
      if(mode===2 && !(s.live & bit(anim.before.p))) {
        const [x,y]=xy(anim.before.p)
        set(x,y+h*.42*p,1-p*.28,1-p*.36,.22*p)
        g.globalAlpha=1-p
        art.tile(0,0,w,h,anim.before.p,P,world.seed+idx*529)
        end()
      }
    }
    if(mode===0) {
      for(const k of room.targets)art.seal(...xy(k),w*.96,P,clock)
      for(const idol of s.boxes) {
        let [x,y]=xy(idol)
        if(anim?.kind==='push' && idol===anim.end) {
          const [sx,sy]=xy(anim.source)
          x=mix(sx,x,ease(p))
          y=mix(sy,y,ease(p))-sin(p*PI)*4*u
        }
        art.idol(x,y,w*.88,clock+idol,P,!!(current.goals & bit(idol)))
      }
    } else if(mode===1) {
      for(const k of room.portals)art.portal(...xy(k),w,clock+k)
      for(const k of room.gems) {
        if(!(s.jewels & bit(k)))continue
        const [x,y]=xy(k)
        const yy=y-5*u+sin(clock*3+k)*2.4*u
        oval(x,y+h*.26,w*.26,h*.08,'#26165457')
        halo(x,yy,w*.57,'#ffb3f3ec')
        art.jewel(x,yy,w*.29,clock+k)
      }
    } else if(s.p!==room.goal) art.seal(...xy(room.goal),w*.96,P,clock,true)
    if(!anim && phase==='room')paths()
    oval(hx,hy+h*.32,w*.34,h*.105,'#1f0b3577')
    const warpFactor=anim?.warp && p>.67 ? 1-.7*sin((p-.67)/.33*PI):1
    art.fox(hx,hy+h*.025,w*.92*warpFactor,clock,face,sprint,phase!=='room'?1:blocked?4:0,mode)
    if(phase==='room' && !anim) {
      const teaching=mode===0 && !s.moves && tip<0
      if(tip>=0 || teaching) {
        const target=teaching?room.route[0]:tip
        const [x,y]=xy(target)
        const bob=sin(clock*5)
        if(teaching) {
          const orient=target%5>2?-1:1
          const px=x+orient*w*.405,py=y-h*.29
          star(px,py,(10+bob*2)*u,'#fff273')
          halo(px,py,19*u,'#fff7a4af')
        } else {
          outline(target,'#fffa84',.9)
          const arrowY=y-.38*h+bob*3*u
          halo(x,arrowY,21*u,'#ffdb2db8')
          arrow(x,arrowY,5,11*u,amber)
          star(x-w*.37,y-h*.37,(7+bob*2)*u,white)
        }
      }
    }
  }
  function paintSparks() {
    for(const v of fx) {
      const q=v.age/v.life
      g.save()
      g.globalAlpha=1-q*q
      if(v.kind==='points')label('+'+v.points,v.x,v.y,(16+sin(q*PI)*3)*L.u,L.cell,amber)
      else if(v.kind==='dust')oval(v.x,v.y,v.r*(1+q),v.r*.7,v.color)
      else if(v.kind==='rock') {
        set(v.x,v.y,v.r,v.r,v.theta+q*6)
        poly([-1,-.7,.6,-.4,1,.5,-.6,.8],v.color,dark,.2)
        end()
      } else star(v.x,v.y,v.r*(1.5-q),v.color,v.theta+q*2)
      g.restore()
    }
  }
  function icon(which,x,y,scale,color) {
    set(x,y,scale)
    if(which===0) {
      shape('M-8 -3 L0 -3 Q9 -3 8 4 Q7 9 -2 8',null,color,2.8)
      poly([-10,-3,-3,-9,-3,3],color)
    } else if(which===1) {
      shape('M-3 5 Q-3 3 -6 0 A7 7 0 1 1 6 0 Q3 3 3 5Z',color)
      line([-2,8,2,8],color,2.5)
      star(-1,-4,3,dark)
    } else {
      shape('M7 -4 A8 8 0 1 1 -1 -8',null,color,2.8)
      poly([10,-8,9,-1,2,-2],color)
    }
    end()
  }
  function tools() {
    const {controls:y,spacing,cx,u}=L
    for(let i=0;i<3;i++) {
      const x=cx+(i-1)*spacing
      const hot=(i===0 && blocked) || (i===1 && tip>=0)
      const disabled=i!==1 && !trail.length
      const down=press===i && clock-pressAt<.16 || touch && controlAt(touch.x,touch.y)===i
      set(x,y+(down?2:0)*u,u)
      const w=spacing/u*.88
      if(disabled)g.globalAlpha=.55
      if(hot)halo(0,0,w*.82,'#fdb33084',.67)
      const stroke=hot?amber:'#f8d379a1'
      const points=[-w/2+7,-18,w/2-7,-18,w/2,-10,w/2,10,w/2-7,18,-w/2+7,18,-w/2,10,-w/2,-10]
      poly(points,vgrad(-18,18,P.trim[3],P.deep),dark,4.2)
      poly(points,null,stroke,1.6)
      line([-w/2+9,-15,w/2-9,-15],'#fffedb38',1.2)
      icon(i,-w*.27,-.5,.91,amber)
      label(['Undo','Hint','Retry'][i],w*.12,.4,14.5,w*.54,hot?amber:white,null,800)
      end()
    }
  }
  function hud() {
    const {cx,w,u,top,cell,instructions:y}=L
    const hy=min(top-63*u,54+15*u)
    const score=phase==='room'?bank+progress():bank
    set(17*u,hy,u)
    // Engraved miniature archway sits beside the room counter.
    shape('M-8 9 L-8 -6 -11 -6 -11 -10 11 -10 11 -6 8 -6 8 9 3 9 3 0 A3 3 0 0 0 -3 0 L-3 9Z',amber,dark,2.5)
    line([-7,-6,7,-6],'#ffab36',1.2)
    diamond(0,-8,2,white)
    end()
    label((idx+1)+' / 3',57*u,hy+.8*u,18*u,56*u)
    art.emblem(w-87*u,hy,14*u,P)
    label(String(score).padStart(4,'0'),w-43*u,hy+.6*u,20*u,66*u,amber)
    if(phase==='room') {
      label(objective(),cx,top-27*u,22*u,cell*4.8,white)
      const attention=blocked || tip>=0 || (notice && clock<noticeEnd)
      label(instructions(),cx,y,16.3*u,cell*5.12,attention?amber:white,dark,800)
      tools()
    }
  }
  function cleared() {
    const {w,h,cx,top,dy,u,cell}=L
    const age=clock-completedAt
    const y=top+dy*2.5, done=phase==='done'
    const q=ease(age/.24)
    rect(0,0,w,h,'#0d092d'+Math.floor(q*(done?168:99)).toString(16).padStart(2,'0'))
    set(cx,y,.1+.9*q)
    halo(0,-32*u,cell*2.95,'#ffcd5169')
    if(done) {
      for(let i=0;i<15;i++) {
        set(0,-40*u,u,u,i*2*PI/15+age*.2)
        poly([-3,-28,-8,-112,6,-128,4,-30],'#ffdd5d30')
        end()
      }
      art.fox(0,-51*u,116*u,clock,1,0,1,mode)
      art.jewel(41*u,-98*u,20*u,clock,mode===1?0:1)
    }
    label(done?'Vault cleared!':'Room clear!',0,done?22*u:-11*u,30*u,cell*4.9)
    label(done?bank+' points':'+'+earned,0,(done?59:23)*u,22*u,cell*4.5,amber)
    if(done && age>.48)label('Tap to replay',0,106*u,17*u,cell*4.3,white)
    end()
  }
  function draw() {
    if(!world)return
    const {w,h,u}=L
    g.drawImage(back,0,0,w,h)
    art.air(L,P,world.seed,clock)
    const a=anim?clamp((clock-anim.start)/anim.duration):1
    const x=shake>0?sin(clock*94)*shake*18*u:0
    const shift=idx>0?(1-ease((clock-enteredAt)*4))*18*u:0
    set(x,shift,1)
    g.drawImage(plate,0,0,w,h)
    drawMotion(a)
    end()
    hud()
    if(phase!=='room')cleared()
    paintSparks()
  }
  function frame(stamp) {
    raf=0
    if(paused || !current)return
    const dt=last?clamp((stamp-last)/1000,0,.05):0
    last=stamp
    clock+=dt
    if(active && phase==='room')elapsed+=dt
    shake=max(0,shake-dt)
    if(anim && clock-anim.start>=anim.duration) {
      anim=null
      if(current.won(s))win()
    }
    if(phase==='clear' && clock-completedAt>1.05)chamber(idx+1)
    for(const v of fx) {
      v.age+=dt
      v.x+=v.vx*dt
      v.y+=v.vy*dt
      if(v.kind!=='points')v.vy+=250*L.u*dt
    }
    if(fx.length)fx=fx.filter(v=>v.age<v.life)
    draw()
    if(!paused)raf=requestAnimationFrame(frame)
  }
  function playback() {
    touch=null
    last=0
    if(raf)cancelAnimationFrame(raf)
    raf=0
    if(!current)return
    if(!paused)raf=requestAnimationFrame(frame)
  }
  addEventListener('message',e=>{
    if(e.source!==parent || !e.data)return
    const data=e.data
    if(data.type==='slop:build' && !world) {
      const checked=VaultPuzzle.parse(data.recipe)
      if(!checked)return
      levels=checked
      world=data.recipe
      mode=world.mode
      rule=world.rule
      P=VaultArt.palette(mode,world.hue)
      restart()
      playback()
      send('ready')
    } else if(data.type==='slop:pause') {
      paused=!!data.paused
      soundLevel()
      playback()
    } else if(data.type==='slop:mute') {
      muted=data.muted!==false
      soundLevel()
    } else if(data.type==='slop:restart' && world) {
      restart()
      playback()
    }
  })
  resize()
  send('recipe')
})()
