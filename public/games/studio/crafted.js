/* Runs a game written for one player's idea. The code arrives from the feed
   after the server has parsed it. This frame has an opaque origin, no network
   beyond /games/ and no eval, and the names below hide the page from the game.
   A 3D game also gets three.js and a lit scene behind the flat canvas. */
(() => {
  'use strict'
  const W=360,H=600,loopBudget=4e6
  const {min,max,PI,sin,cos,round}=Math
  let random=Math.random
  const post=(type,data={})=>parent.postMessage({type:'slop:'+type,...data},'*')
  const status=document.querySelector('#status')
  const clamp=(n,l,h)=>min(h,max(l,n))
  const font='"Trebuchet MS","Segoe UI",system-ui,sans-serif'
  let canvas,ctx,recipe,game,view={s:1,x:0,y:0,w:1,h:1}
  let state='idle',frozen=false,muted=true,broken=false,raf=0,last=0
  let steps=0,clock=0,shaking=0,over=null,overAt=0
  let tweens=[],timers=[],motes=[],buttons=[],click=null,press=null
  let audio,master,stage
  let slipped=null,failing=0,strikes=0
  let trial=null
  /* A game for two people. In the feed they share one screen. In a match, the
    page around this frame sends the saved position and whose turn it is, and
    takes one new position back. Its server checks the seat and the turn. */
  const duel=new URLSearchParams(location.search).get('duel')==='1',positionBytes=6000
  let turn=1,match=null,pending=false,sent=null,queued=null,passes=0
  const pair=()=>recipe.players===2
  // Whether this screen may act now.
  const mine=()=>!duel||(!!match&&match.seat===turn&&match.turn===turn&&!pending&&!sent&&!queued)

  // Name the line in the game's own code, so the report can be acted on.
  // Stored code starts with a "use strict" line that its source doesn't have.
  // Safari ignores the script's own name and gives the page's instead.
  function describe(error) {
    const line=/(?:slop-game\.js|\/index\.html[^:\s]*):(\d+)/.exec(error?.stack)?.[1]
    return String(error?.message||error).slice(0,250)+(line?' (line '+(line-1)+')':'')
  }
  function crash(error) {
    if(broken)return
    broken=true
    cancelAnimationFrame(raf)
    if(trial)return trial.fault(error,true)
    console.warn('This game stopped:',error?.message||error)
    post('failed',{error:describe(error)})
  }
  function safely(run) {
    if(broken)return
    steps=0
    try {return run()} catch(error) {crash(error)}
  }
  // A game often reads something a moment before it exists, such as the next
  // card while this one slides away. Skip that step and carry on. Give up when
  // the game cannot recover, or was never able to draw.
  function attempt(run,input=false) {
    if(broken)return
    steps=0
    try {return run()} catch(error) {
      if(state==='idle'||steps>loopBudget||(input&&++strikes>4))return crash(error)
      if(trial)trial.fault(error)
      else if(!input&&!failing&&!slipped)console.warn('This game slipped:',error?.message||error)
      slipped=error||Error('Unknown error')
    }
  }
  function settle(seconds) {
    // A finished game keeps showing its result.
    failing=slipped&&state!=='over'?failing+min(seconds,.25):0
    if(failing>1.5)crash(slipped)
    slipped=null
  }
  function tick() {if(++steps>loopBudget)throw Error('Loop limit')}

  function tone(freq,at,length,type='sine',volume=.08) {
    const o=audio.createOscillator(),v=audio.createGain(),t=audio.currentTime+at
    o.type=type
    o.frequency.setValueAtTime(freq,t)
    v.gain.setValueAtTime(.0001,t)
    v.gain.exponentialRampToValueAtTime(volume,t+.008)
    v.gain.exponentialRampToValueAtTime(.0001,t+length)
    o.connect(v).connect(master)
    o.start(t)
    o.stop(t+length+.02)
  }
  const sounds={
    tap:[[520,0,.07]],flip:[[330,0,.06,'triangle'],[495,.05,.1,'triangle']],good:[[660,0,.1],[990,.08,.16]],
    bad:[[220,0,.14,'square',.04],[165,.1,.2,'square',.04]],win:[[523,0,.14],[659,.12,.14],[784,.24,.14],[1047,.36,.34]],
    lose:[[392,0,.18,'triangle'],[330,.16,.18,'triangle'],[262,.32,.36,'triangle']]
  }
  function soundLevel() {if(master)master.gain.value=muted||frozen?0:1}
  function sound(name) {
    if(muted||frozen||!Object.hasOwn(sounds,name))return
    try {
      if(!audio) {
        audio=new (window.AudioContext||window.webkitAudioContext)()
        master=audio.createGain()
        master.connect(audio.destination)
      }
      if(audio.state==='suspended')audio.resume().catch(()=>{})
      for(const note of sounds[name])tone(...note)
    } catch {}
  }

  function wrap(value,width) {
    const lines=[]
    for(const part of value.split('\n')) {
      let line=''
      for(const word of part.split(' ')) {
        const next=line?line+' '+word:word
        if(line && ctx.measureText(next).width>width) {lines.push(line);line=word}
        else line=next
      }
      lines.push(line)
    }
    return lines
  }
  let plainInk='#ffffff'
  function text(value,x,y,{size=18,color=plainInk,align='center',weight=700,width,lines=0}={}) {
    // Without a width, keep the text inside the world at this position.
    width??=max(20,(align==='center'?min(x,W-x)*2:align==='right'||align==='end'?x:W-x)-12)
    ctx.save()
    let rows
    for(;;) {
      ctx.font=weight+' '+size+'px '+font
      rows=wrap(String(value),width)
      if(size<=9 || ((!lines||rows.length<=lines) && rows.every(row=>ctx.measureText(row).width<=width)))break
      size=max(9,size-1)
    }
    trial?.words(String(value),rows,x,y,size,align)
    ctx.textAlign=align
    ctx.textBaseline='middle'
    ctx.fillStyle=color
    rows.forEach((row,i)=>ctx.fillText(row,x,y+i*size*1.28))
    ctx.restore()
    return rows.length*size*1.28
  }
  function finishShape(fill,stroke,line) {
    if(fill) {ctx.fillStyle=fill;ctx.fill()}
    if(stroke) {ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.stroke()}
  }
  function box(x,y,w,h,{r=0,fill,stroke,line=2}={}) {
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(x,y,w,h,max(0,min(r,Math.abs(w)/2,Math.abs(h)/2)))
    finishShape(fill??(stroke?null:'#ffffff'),stroke,line)
    if(fill)trial?.cover(x,y,w,h)
    ctx.restore()
  }
  function circle(x,y,r,{fill,stroke,line=2}={}) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(x,y,max(0,r),0,PI*2)
    finishShape(fill??(stroke?null:'#ffffff'),stroke,line)
    ctx.restore()
  }
  const inside=(px,py,x,y,w,h)=>px>=x&&px<=x+w&&py>=y&&py<=y+h
  function ink(color) {
    if(!/^#[0-9a-f]{6}$/i.test(color))return '#ffffff'
    const n=parseInt(color.slice(1),16)
    return (n>>16)*.299+(n>>8&255)*.587+(n&255)*.114>150?'#17131f':'#ffffff'
  }
  function button(label,x,y,w,h,{fill=recipe.accent,color,size=18,disabled=false}={}) {
    const held=press?.button && inside(press.x,press.y,x,y,w,h)
    ctx.save()
    disabled||=!mine()
    if(disabled)ctx.globalAlpha*=.4
    box(x,y+(held?2:0),w,h,{r:14,fill})
    text(label,x+w/2,y+h/2+(held?2:0),{size,color:color??ink(fill),width:w-14,lines:1})
    ctx.restore()
    if(disabled)return false
    buttons.push([x,y,w,h])
    if(state!=='play' || !click || !inside(click.x,click.y,x,y,w,h))return false
    click=null
    sound('tap')
    return true
  }
  const kit={
    get ctx(){return ctx},w:W,h:H,get time(){return clock},
    text,box,circle,button,inside,clamp,sound,
    rand:(a=1,b)=>b===undefined?random()*a:a+random()*(b-a),
    int:(a,b)=>Math.floor(a+random()*(b-a+1)),
    pick:list=>list[Math.floor(random()*list.length)],
    shuffle(list) {
      const next=[...list]
      for(let i=next.length-1;i>0;i--) {
        const j=Math.floor(random()*(i+1))
        ;[next[i],next[j]]=[next[j],next[i]]
      }
      return next
    },
    tween(target,to,seconds=.3,{delay=0,done}={}) {
      tweens.push({target,to,seconds:max(.001,seconds),wait:delay,age:0,done,from:null})
    },
    after(seconds,run) {
      const timer={left:seconds,run}
      timers.push(timer)
      return timer
    },
    burst(x,y,color=recipe.accent,count=16) {
      if(typeof x==='object') {
        if(!stage||!x)return
        color=y??recipe.accent
        ;({x,y}=stage.kit.screen(x))
      }
      for(let i=0;i<min(60,count);i++) {
        const a=random()*PI*2,v=50+random()*130
        motes.push({x,y,vx:cos(a)*v,vy:sin(a)*v-50,r:2+random()*4,age:0,life:.45+random()*.35,color})
      }
      if(motes.length>240)motes.splice(0,motes.length-240)
    },
    shake(seconds=.25) {shaking=clamp(seconds,0,.6)},
    get turn(){return turn},
    who:player=>duel&&match?.seat?player===match.seat?'You':'Opponent':'Player '+player,
    endTurn(next=3-turn) {
      if(!pair()||state!=='play'||queued||!mine())return
      queued={turn:next===turn?turn:3-turn,winner:null}
      turn=queued.turn
      passes++
    },
    finish(result={}) {
      if(state!=='play')return
      if(pair()) {
        if(!queued&&!mine())return
        const known=[0,1,2].includes(result.winner)
        if(trial&&!known)throw Error('S.finish needs winner: 1, 2 or 0')
        result={...result,score:undefined}
        if(duel)queued={turn:0,winner:known?result.winner:0}
      }
      const score=Number.isFinite(result.score)?max(0,round(result.score)):null
      over={title:String(result.title||'Finished!'),message:String(result.message||''),score}
      state='over'
      overAt=0
      press=null
      status.textContent=over.title+'. '+over.message+(score===null?'':' '+score+' points.')+' Tap to replay.'
      if(score!==null)post('score',{score})
    }
  }

  // Everything a 3D game needs that is the same in all of them: renderer,
  // light, shadows, framing, pointer rays and a few ready-made shapes.
  function createStage(T) {
    const view3d=document.createElement('canvas')
    view3d.setAttribute('aria-hidden','true')
    view3d.style.cssText='position:absolute;inset:0;width:100%;height:100%'
    canvas.before(view3d)
    canvas.style.cssText='position:absolute;inset:0;background:transparent'
    const renderer=new T.WebGLRenderer({canvas:view3d,antialias:true,powerPreference:'high-performance'})
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFSoftShadowMap
    renderer.toneMapping=T.NeutralToneMapping
    view3d.addEventListener('webglcontextlost',e=>e.preventDefault())
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,W/H,.1,400)
    const sky=new T.HemisphereLight('#ffffff','#8d86a8',1.5),sun=new T.DirectionalLight('#fff3df',2.6)
    sun.castShadow=true
    sun.shadow.mapSize.set(1536,1536)
    sun.shadow.normalBias=.04
    sun.shadow.bias=-.0004
    Object.assign(sun.shadow.camera,{left:-16,right:16,top:16,bottom:-16,near:1,far:90})
    const rig=[camera,sky,sun,sun.target],aim=new T.Vector3(),ray=new T.Raycaster(),spare=new T.Vector3()
    let move=null,base=[],quality=min(devicePixelRatio||1,2),slow=0
    const geometries=new Map()

    // Games remove shots and enemies all the time. Let go of what an object
    // used as soon as it leaves. Adding it again simply uploads it again.
    function release(object) {
      const shared=new Set(geometries.values())
      object.traverse(o=>{
        if(!shared.has(o.geometry))o.geometry?.dispose()
        for(const material of [o.material].flat()) {material?.map?.dispose();material?.dispose()}
      })
    }
    const watch=parent=>{parent.addEventListener('childremoved',e=>release(e.child));return parent}
    watch(scene)

    const number=(value,fallback)=>Number.isFinite(value)?value:fallback
    function place(object,{x=0,y=0,z=0,rx=0,ry=0,rz=0,parent=scene}={}) {
      object.position.set(x,y,z)
      object.rotation.set(rx,ry,rz)
      parent.add(object)
      return object
    }
    const shapes={
      box:(w=1,h=w,d=w)=>new T.RoundedBoxGeometry(w,h,d,2,min(w,h,d)*.12),
      ball:(r=.5)=>new T.SphereGeometry(r,28,20),
      cylinder:(a=.5,b=a,h=1)=>new T.CylinderGeometry(a,b,h,32),
      cone:(r=.5,h=1)=>new T.ConeGeometry(r,h,32),
      capsule:(r=.3,l=1)=>new T.CapsuleGeometry(r,l,6,20),
      torus:(r=.5,t=.15)=>new T.TorusGeometry(r,t,14,40),
      gem:(r=.5)=>new T.OctahedronGeometry(r),
      // A card's body, with the same round corners as the faces S.sign paints.
      slab(w,h,d) {
        const r=min(w,h)*.066,x=w/2,y=h/2,edge=new T.Shape()
        edge.moveTo(r-x,-y).lineTo(x-r,-y).quadraticCurveTo(x,-y,x,r-y).lineTo(x,y-r).quadraticCurveTo(x,y,x-r,y)
          .lineTo(r-x,y).quadraticCurveTo(-x,y,-x,y-r).lineTo(-x,r-y).quadraticCurveTo(-x,-y,r-x,-y)
        return new T.ExtrudeGeometry(edge,{depth:d,bevelEnabled:false,curveSegments:6}).translate(0,0,-d/2)
      },
      floor:(w=20,d=w)=>new T.PlaneGeometry(w,d).rotateX(-PI/2)
    }
    function shape(kind,size) {
      if(!Object.hasOwn(shapes,kind))throw Error('Unknown shape '+kind)
      const list=(Array.isArray(size)?size:[size]).map(n=>number(n,undefined)),key=kind+list
      if(!geometries.has(key))geometries.set(key,shapes[kind](...list))
      return geometries.get(key)
    }
    function vector(value) {
      if(Array.isArray(value))return new T.Vector3(...value)
      if(value?.isObject3D)return value.getWorldPosition(new T.Vector3())
      return new T.Vector3(number(value?.x,0),number(value?.y,0),number(value?.z,0))
    }
    // A pointer on the flat canvas, as a ray into the scene.
    function cast(x,y) {
      camera.updateMatrixWorld()
      ray.setFromCamera({x:(x*view.s+view.x)/view.w*2-1,y:1-(y*view.s+view.y)/view.h*2},camera)
      return ray
    }
    // Paint with the flat helpers on another canvas.
    function paintOn(target,color,run) {
      const flat=ctx
      const watching=trial
      ctx=target
      plainInk=color
      // Words on a sign are not words on the screen.
      trial=null
      try {run()} finally {ctx=flat;plainInk='#ffffff';trial=watching}
    }
    const api={
      scene,camera,
      group:options=>place(watch(new T.Group()),options),
      mesh(kind,size,color='#ffffff',options={}) {
        const {rough=.62,metal=0,glow=0,opacity=1}=options
        const mesh=new T.Mesh(shape(kind,size),new T.MeshStandardMaterial({color,roughness:rough,metalness:metal*.6,
          emissive:glow?color:'#000000',emissiveIntensity:+glow,transparent:opacity<1,opacity,flatShading:kind==='gem'}))
        mesh.castShadow=kind!=='floor'&&opacity>.5
        mesh.receiveShadow=true
        return place(mesh,options)
      },
      sign(content,w=1,h=w,options={}) {
        const {fill,color=fill?ink(fill):'#ffffff',size=min(150,300*h/w)}=options
        const face=document.createElement('canvas'),tall=360*h/w,scale=min(1.42,1024/tall)
        face.width=max(1,round(360*scale))
        face.height=max(1,round(tall*scale))
        const pen=face.getContext('2d')
        pen.scale(scale,scale)
        paintOn(pen,color,()=>{
          if(fill)box(0,0,360,tall,{r:22,fill})
          if(typeof content==='function')content(pen,360,tall)
          else {
            // Fit the words, then centre however many lines that took.
            let letters=size,height
            pen.globalAlpha=0
            while((height=text(content,180,0,{size:letters,color,width:330}))>tall*.92&&letters>12)letters*=.88
            pen.globalAlpha=1
            const rows=height/(letters*1.28)
            text(content,180,tall/2-(rows-1)*letters*.64,{size:letters,color,width:330})
          }
        })
        const map=new T.CanvasTexture(face)
        map.colorSpace=T.SRGBColorSpace
        map.anisotropy=4
        const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,alphaTest:.02,toneMapped:false}))
        return place(mesh,options)
      },
      // Stands facing +z. Turning it half way round on y shows the back.
      card(front,back,w=1.4,h=2,options={}) {
        const {fill='#fff8ea',backFill=recipe.accent,color=ink(fill),depth=.05}=options
        const card=place(new T.Group(),options)
        api.mesh('slab',[w,h,depth],fill,{parent:card,rough:.5})
        const face={parent:card,z:depth/2+.006,fill,color}
        api.sign(front,w*.97,h*.97,face)
        api.sign(back,w*.97,h*.97,{...face,z:-face.z,ry:PI,fill:backFill,color:ink(backFill)})
        return card
      },
      view(from,to,seconds=0) {
        const next={from:vector(from),to:vector(to)}
        if(seconds>0) {move={...next,a:camera.position.clone(),b:aim.clone(),age:0,seconds};return}
        move=null
        camera.position.copy(next.from)
        aim.copy(next.to)
        camera.lookAt(aim)
      },
      sky(top=recipe.background,bottom=top,fog) {
        const strip=document.createElement('canvas')
        strip.width=2
        strip.height=256
        const pen=strip.getContext('2d'),fade=pen.createLinearGradient(0,40,0,216)
        fade.addColorStop(0,top)
        fade.addColorStop(1,bottom)
        pen.fillStyle=fade
        pen.fillRect(0,0,2,256)
        scene.background?.dispose?.()
        scene.background=new T.CanvasTexture(strip)
        scene.background.colorSpace=T.SRGBColorSpace
        scene.fog=fog>0?new T.Fog(bottom,fog*.45,fog):null
      },
      hit(x,y,list) {
        const wanted=[...list].filter(item=>item?.isObject3D)
        if(trial)trial.targets=wanted
        for(const {object} of cast(x,y).intersectObjects(wanted.filter(o=>o.visible)))
          for(let o=object;o;o=o.parent)if(wanted.includes(o))return o
        return null
      },
      ground:(x,y,height=0)=>cast(x,y).ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-height),new T.Vector3()),
      screen(object) {
        camera.updateMatrixWorld()
        const p=vector(object).project(camera)
        return {x:((p.x+1)/2*view.w-view.x)/view.s,y:((1-p.y)/2*view.h-view.y)/view.s}
      }
    }
    return {
      kit:api,
      // Objects made outside start belong to every round, so keep those.
      ready() {base=scene.children.filter(o=>!rig.includes(o))},
      reset() {
        for(const o of [...scene.children])if(!base.includes(o)&&!rig.includes(o)) scene.remove(o)
        scene.add(...rig,...base)
        for(const geometry of geometries.values())geometry.dispose()
        geometries.clear()
        scene.overrideMaterial=null
        camera.fov=45
        camera.up.set(0,1,0)
        api.view([0,7,11],[0,0,0])
        api.sky(recipe.background)
      },
      resize() {
        renderer.setPixelRatio(quality)
        renderer.setSize(view.w,view.h,false)
        camera.aspect=W/H
        // The flat canvas and the scene share one 360 by 600 frame. The rest
        // of the window shows more of the same scene around it.
        camera.setViewOffset(W*view.s,H*view.s,-view.x,-view.y,view.w,view.h)
      },
      advance(dt) {
        if(!move)return
        move.age+=dt
        const q=min(1,move.age/move.seconds),ease=q*q*(3-2*q)
        camera.position.lerpVectors(move.a,move.from,ease)
        aim.lerpVectors(move.b,move.to,ease)
        camera.lookAt(aim)
        if(q===1)move=null
      },
      render(jolt) {
        // Follow whatever the camera is looking at with the shadowed area.
        camera.getWorldDirection(spare)
        const far=spare.y<-.05?clamp(-camera.position.y/spare.y,3,30):16
        spare.multiplyScalar(far).add(camera.position)
        sun.target.position.set(round(spare.x),round(spare.y),round(spare.z))
        sun.position.copy(sun.target.position).add({x:13,y:30,z:17})
        const x=camera.position.x
        camera.position.x+=jolt*.012
        camera.updateProjectionMatrix()
        renderer.render(scene,camera)
        camera.position.x=x
      },
      settle:()=>scene.updateMatrixWorld(),
      // Few colours in the finished picture means there is nothing to see.
      colours() {
        this.render(0)
        const small=document.createElement('canvas'),pen=small.getContext('2d')
        small.width=small.height=24
        pen.drawImage(view3d,0,0,24,24)
        const {data}=pen.getImageData(0,0,24,24),seen=new Set()
        for(let i=0;i<data.length;i+=4)seen.add((data[i]>>4)+','+(data[i+1]>>4)+','+(data[i+2]>>4))
        return seen.size
      },
      // Give up sharpness, then shadows, before giving up smooth motion.
      pace(seconds) {
        slow=clamp(slow+(seconds>1/40?1:-1),0,60)
        if(slow<45||seconds>.4)return
        slow=0
        if(quality>1)quality=max(1,quality-.5)
        else if(sun.castShadow) {sun.castShadow=false;return}
        else return
        this.resize()
      }
    }
  }
  const tools=()=>Object.freeze(Object.defineProperties({},{...Object.getOwnPropertyDescriptors(kit),
    ...(stage&&Object.getOwnPropertyDescriptors(stage.kit))}))

  // The position as plain data. Without it a match can't go on.
  function pack() {
    const data=safely(()=>{
      const copy=JSON.parse(JSON.stringify(game.save())??'null')
      if(!copy||typeof copy!=='object'||Array.isArray(copy))throw Error('save() must return an object')
      if(new TextEncoder().encode(JSON.stringify(copy)).length>positionBytes)throw Error('save() returned more than '+positionBytes+' characters')
      return copy
    })
    return broken?null:data
  }
  // Runs between frames, after the game has finished changing its own data.
  function hand() {
    if(!queued||broken)return
    const next=queued
    queued=null
    if(duel) {
      const data=pack()
      if(!data)return
      sent={revision:match.revision,move:{data,...next},seen:false}
      post('move',{revision:sent.revision,move:sent.move})
    } else if(trial) {
      // Carry on from the saved position, as the other phone would.
      const data=pack()
      if(!data)return
      reset(structuredClone(data))
      const again=pack()
      for(const name of again?Object.keys(data):[])if(JSON.stringify(data[name])!==JSON.stringify(again[name]))
        trial.fault(Error('load(data) did not restore '+name))
    }
  }
  function show() {
    const {state:{data},winner,seat}=match
    sent=queued=null
    state=winner===null?'play':'over'
    turn=match.turn||turn
    reset(data&&structuredClone(data))
    status.textContent=recipe.title+'. '+(winner!==null?'Finished.':seat===turn?'Your turn. '+recipe.controls:'Waiting for the other player.')
  }
  function receive(next,busy) {
    const old=match
    match=next
    pending=!!busy
    if(!game||broken)return
    if(!old)return show()
    if(next.revision!==old.revision) {
      // This screen already shows its own move.
      const own=sent&&next.revision===sent.revision+1&&next.turn===sent.move.turn&&JSON.stringify(next.state.data)===JSON.stringify(sent.move.data)
      if(!own)return show()
      sent=null
      turn=next.turn||turn
    } else if(sent) {
      if(pending)sent.seen=true
      else if(sent.seen)show() // It could not be saved, so take it back.
      else if(!frozen)post('move',{revision:sent.revision,move:sent.move})
    }
  }
  // Both phones have to deal the same first layout.
  function seeded(seed) {
    return ()=>{
      seed=seed+0x6d2b79f5|0
      let n=Math.imul(seed^seed>>>15,1|seed)
      n=n+Math.imul(n^n>>>7,61|n)^n
      return ((n^n>>>14)>>>0)/4294967296
    }
  }
  function reset(data) {
    tweens=[];timers=[];motes=[];buttons=[]
    click=press=over=null
    clock=shaking=failing=strikes=0
    slipped=null
    if(!duel&&!data) {turn=1;queued=null}
    safely(()=>{
      stage?.reset()
      if(match)random=seeded(match.state.seed)
      try {game.start()} finally {random=Math.random}
      if(data)game.load(data)
    })
  }
  function begin() {
    if(state==='over')reset()
    state='play'
    status.textContent=recipe.title+'. '+recipe.controls
    post('play')
  }
  function advance(dt) {
    if(state==='over')overAt+=dt
    shaking=max(0,shaking-dt)
    for(const m of motes) {m.age+=dt;m.x+=m.vx*dt;m.y+=m.vy*dt;m.vy+=260*dt}
    motes=motes.filter(m=>m.age<m.life)
    if(state==='idle')return
    stage?.advance(dt)
    for(const t of [...tweens]) {
      if(t.wait>0) {t.wait-=dt;continue}
      t.from??=Object.fromEntries(Object.keys(t.to).map(key=>[key,Number(t.target[key])||0]))
      t.age+=dt
      const q=min(1,t.age/t.seconds),ease=1-(1-q)**3
      for(const key in t.to)t.target[key]=t.from[key]+(t.to[key]-t.from[key])*ease
      if(q<1)continue
      tweens=tweens.filter(other=>other!==t)
      t.done?.()
    }
    if(state!=='play')return
    clock+=dt
    for(const t of [...timers]) {
      if((t.left-=dt)>0 || !timers.includes(t))continue
      timers=timers.filter(other=>other!==t)
      t.run()
      if(state!=='play')return
    }
    game.update?.(dt)
  }

  function panel(title,body,score,hint,alpha,shade=stage?.45:.66) {
    ctx.save()
    ctx.setTransform(canvas.width/view.w,0,0,canvas.height/view.h,0,0)
    ctx.globalAlpha=shade*alpha
    ctx.fillStyle='#0c0a14'
    ctx.fillRect(0,0,view.w,view.h)
    ctx.restore()
    ctx.save()
    ctx.globalAlpha=alpha
    ctx.translate(0,(1-alpha)*18)
    // Measure off the visible world first so long results still fit the card.
    const measure=(value,options)=>{
      ctx.save();ctx.globalAlpha=0
      const height=text(value,W/2,0,options)
      ctx.restore()
      return height
    }
    const head={size:27,weight:900,width:272,lines:2},copy={size:16,weight:600,width:268,lines:8,color:'#ddd8ea'}
    const a=measure(title,head),b=body?measure(body,copy):0,c=score===null?0:46
    const height=a+b+c+116,y=(H-height)/2
    box(24,y,W-48,height,{r:24,fill:'#1d1929',stroke:recipe.accent,line:2.5})
    text(title,W/2,y+42,head)
    if(score!==null)text(score+(score===1?' point':' points'),W/2,y+48+a,{size:23,weight:900,color:recipe.accent})
    if(body)text(body,W/2,y+44+a+c,copy)
    box(W/2-92,y+height-58,184,42,{r:21,fill:recipe.accent})
    text(hint,W/2,y+height-37,{size:17,weight:800,color:ink(recipe.accent),width:170,lines:1})
    ctx.restore()
  }
  function paint() {
    ctx.reset?.()
    const {w,h,s,x,y}=view,ratio=canvas.width/w
    ctx.setTransform(ratio,0,0,ratio,0,0)
    const jolt=shaking?sin(clock*90)*shaking*22:0
    if(stage) {
      ctx.clearRect(0,0,w,h)
      if(trial)stage.settle()
      else stage.render(jolt)
    } else {
      ctx.fillStyle=recipe.background
      ctx.fillRect(0,0,w,h)
    }
    const world=()=>ctx.setTransform(ratio*s,0,0,ratio*s,ratio*(x+jolt*s),ratio*y)
    world()
    buttons=[]
    ctx.save()
    attempt(()=>game.draw())
    ctx.restore()
    click=null
    world()
    ctx.globalAlpha=1
    ctx.globalCompositeOperation='source-over'
    ctx.shadowBlur=0
    for(const m of motes) {
      ctx.globalAlpha=1-m.age/m.life
      circle(m.x,m.y,m.r,{fill:m.color})
    }
    ctx.globalAlpha=1
    if(duel)return
    if(state==='idle')panel(recipe.title,recipe.controls+(pair()?'\n\nTake turns on this screen, or choose Play 2-player to use two phones.':''),null,'Tap to start',1)
    // Leave the final move on screen for a moment before covering it.
    if(state==='over'&&overAt>.7)panel(over.title,over.message,over.score,'Tap to replay',min(1,(overAt-.7)/.25))
  }
  function frame(stamp) {
    raf=0
    if(frozen||broken||trial||!game)return
    const dt=last?clamp((stamp-last)/1000,0,.05):0
    const passed=last?(stamp-last)/1000:0
    if(stage&&dt)stage.pace(passed)
    last=stamp
    hand()
    attempt(()=>advance(dt))
    safely(paint)
    settle(passed)
    if(!broken)raf=requestAnimationFrame(frame)
  }
  function playback() {
    cancelAnimationFrame(raf)
    raf=last=0
    press=null
    if(game&&!frozen&&!broken)raf=requestAnimationFrame(frame)
  }
  function resize() {
    const w=max(1,innerWidth),h=max(1,innerHeight),ratio=clamp(devicePixelRatio||1,1,2)
    // Keep the world clear of the feed's header and footer.
    const top=56,room=max(80,h-top-74),s=min(w/W,room/H)
    view={w,h,s,x:(w-W*s)/2,y:top+(room-H*s)/2}
    canvas.width=round(w*ratio)
    canvas.height=round(h*ratio)
    stage?.resize()
    if(game&&!broken)safely(paint)
  }

  const ours=()=>state==='play'&&mine()
  const point=e=>({x:(e.clientX-view.x)/view.s,y:(e.clientY-view.y)/view.s})
  const drop=()=>{
    const held=press
    press=null
    if(held && !held.button && ours())attempt(()=>game.up?.(held.x,held.y),true)
  }
  // A key let go while paused or outside the frame never sends its keyup.
  const keys=new Set()
  function release() {
    const held=[...keys]
    keys.clear()
    if(ours())for(const name of held)attempt(()=>game.key?.(name,false),true)
  }
  function listen() {
    addEventListener('pointerdown',e=>{
      if(frozen||broken||e.button!==0||!e.isPrimary)return
      const p=point(e)
      press={id:e.pointerId,sx:e.clientX,sy:e.clientY,moved:false,state,...p,
        button:buttons.some(b=>inside(p.x,p.y,...b))}
      try {canvas.setPointerCapture(e.pointerId)} catch {}
      if(ours()&&!press.button&&attempt(()=>game.down?.(p.x,p.y),true)===true)window.SlopFeed?.claim(e.pointerId)
    })
    addEventListener('pointermove',e=>{
      if(!press||e.pointerId!==press.id)return
      Object.assign(press,point(e))
      if(Math.hypot(e.clientX-press.sx,e.clientY-press.sy)>11)press.moved=true
      if(ours()&&press.state==='play'&&!press.button)attempt(()=>game.move?.(press.x,press.y),true)
    })
    addEventListener('pointerup',e=>{
      if(!press||e.pointerId!==press.id)return
      const done={...press,...point(e)}
      press=null
      if(done.state!==state)return
      if(state==='play') {
        if(done.button) {if(!done.moved)click=done;return}
        if(!mine())return
        attempt(()=>game.up?.(done.x,done.y),true)
        if(!done.moved&&ours())attempt(()=>game.tap?.(done.x,done.y),true)
      } else if(!duel&&!done.moved&&(state==='idle'||overAt>1.1))begin()
    })
    addEventListener('pointercancel',e=>{if(press?.id===e.pointerId)drop()})
    addEventListener('blur',()=>{drop();release()})
    const names={arrowleft:'left',a:'left',arrowright:'right',d:'right',' ':'space',enter:'space'}
    for(const type of ['keydown','keyup'])addEventListener(type,e=>{
      const name=names[e.key.toLowerCase()],down=type==='keydown'
      if(!name||frozen||broken||e.altKey||e.metaKey||e.ctrlKey)return
      e.preventDefault()
      if(down&&e.repeat)return
      if(down)keys.add(name)
      else if(!keys.delete(name))return
      if(state==='play') {if(mine())attempt(()=>game.key?.(name,down),true)}
      else if(!duel&&down&&name==='space'&&(state==='idle'||overAt>1.1))begin()
    })
    addEventListener('resize',resize)
  }

  /* Play a new game before anyone else does. This runs about two minutes of it
    as fast as the device can, pressing what is on the screen, and reports what
    went wrong. It cannot judge if a game is fun or play it well. */
  function test() {
    const step=1/30,longest=100,total=170,replays=3
    const faults=new Map(),crowded=new Map(),outside=new Map(),ends=[]
    let time=0,started=0,wait=.6,drag=null,held=null,words=[],looked=0,blank=0,pressed=0,stopped=false
    const seen=(map,key)=>map.set(key,(map.get(key)||0)+1)
    const short=value=>'"'+value.replace(/\s+/g,' ').slice(0,40)+'"'
    muted=true
    cancelAnimationFrame(raf)
    raf=0
    trial={
      targets:[],
      fault(error,fatal) {
        // Some games are one very long line, so quote the code as well.
        const [,line,column]=/slop-game\.js:(\d+):(\d+)/.exec(error?.stack)||[]
        const near=line?(lead+recipe.code).split('\n')[line-1]?.slice(max(0,column-41),+column+40).replaceAll('$slopTick();','').trim():''
        const name=describe(error)+(near?' near: '+near:''),old=faults.get(name)
        faults.set(name,{count:(old?.count||0)+1,at:old?.at??time,fatal:fatal||old?.fatal})
      },
      words(value,rows,x,y,size,align) {
        if(!looked||ctx.globalAlpha<.6||!value.trim())return
        const width=max(...rows.map(row=>ctx.measureText(row).width)),m=ctx.getTransform(),s=canvas.width/view.w*view.s
        const left=align==='center'?x-width/2:align==='right'||align==='end'?x-width:x
        // Rows are drawn around their middle. Ignore the space around letters.
        const a=m.transformPoint(new DOMPoint(left,y-size*.36)),b=m.transformPoint(new DOMPoint(left+width,y+(rows.length-1)*size*1.28+size*.36))
        const flat=p=>({x:p.x/s-view.x/view.s,y:p.y/s-view.y/view.s})
        if(Math.abs(m.b)>.01)return
        words.push({value,from:flat(a),to:flat(b)})
      },
      cover(x,y,w,h) {
        if(!looked||ctx.globalAlpha<.8)return
        const m=ctx.getTransform(),s=canvas.width/view.w*view.s
        const a=m.transformPoint(new DOMPoint(x,y)),b=m.transformPoint(new DOMPoint(x+w,y+h))
        const l=a.x/s-view.x/view.s,t=a.y/s-view.y/view.s,r=b.x/s-view.x/view.s,d=b.y/s-view.y/view.s
        words=words.filter(o=>o.to.x<l||o.from.x>r||o.to.y<t||o.from.y>d)
      }
    }
    function look() {
      for(const [i,a] of words.entries()) {
        if(a.from.x<-4||a.to.x>W+4||a.from.y<-4||a.to.y>H+4)seen(outside,short(a.value))
        for(const b of words.slice(i+1)) {
          const w=min(a.to.x,b.to.x)-max(a.from.x,b.from.x),h=min(a.to.y,b.to.y)-max(a.from.y,b.from.y)
          const least=min((a.to.x-a.from.x)*(a.to.y-a.from.y),(b.to.x-b.from.x)*(b.to.y-b.from.y))
          // The same words twice in one place are a shadow.
          if(a.value!==b.value&&w>3&&h>3&&w*h>least*.2)seen(crowded,short(a.value)+' and '+short(b.value))
        }
      }
      words=[]
      try {
        const colours=stage?stage.colours():9
        blank=colours<3?blank+1:0
      } catch(error) {crash(error)}
    }
    const send=(name,...args)=>{if(state==='play'&&!broken)return attempt(()=>game[name]?.(...args),true)}
    function act() {
      // Let go of whatever was held first, as a finger would.
      if(held) {send('key',held,false);held=null}
      if(drag) {const {x,y}=drag;drag=null;send('up',x,y)}
      strikes=0
      const roll=random(),shown=trial.targets.filter(o=>o.visible&&o.parent)
      wait=.2+random()*.6
      pressed++
      if(buttons.length&&roll<.5) {
        const [x,y,w,h]=buttons[Math.floor(random()*buttons.length)]
        click={x:x+w/2,y:y+h/2}
        return
      }
      let x=30+random()*300,y=110+random()*440
      if(stage&&shown.length&&random()<.7)({x,y}=stage.kit.screen(shown[Math.floor(random()*shown.length)]))
      if(roll>.88&&game.key) {
        held=['left','right','space'][Math.floor(random()*3)]
        send('key',held,true)
        return
      }
      if(buttons.some(b=>inside(x,y,...b))) {click={x,y};return}
      send('down',x,y)
      if(roll>.7) {drag={x,y,vx:(random()-.5)*400,vy:(random()-.5)*400};return}
      send('up',x,y)
      send('tap',x,y)
    }
    function play() {
      time+=step
      if(state==='over') {
        if(!ends[ends.length-1]||ends[ends.length-1].run!==started)ends.push({run:started,at:time-started,title:over.title})
        if(overAt<1.2) {
          advance(step)
        } else if(ends.length>=replays)return false
        else {drag=held=null;trial.targets=[];wait=.6;begin();started=time}
      } else {
        if(time-started>longest)return false
        if(drag) {
          drag.x=clamp(drag.x+drag.vx*step,8,W-8)
          drag.y=clamp(drag.y+drag.vy*step,70,H-20)
          send('move',drag.x,drag.y)
        }
        if((wait-=step)<=0)act()
        attempt(()=>advance(step))
      }
      hand()
      if(broken)return false
      looked=round(time*30)%23===0
      safely(paint)
      settle(step)
      if(looked&&!broken)look()
      looked=0
      return !broken&&time<total
    }
    function report() {
      const lines=[],often=(map,label)=>{
        const list=[...map].filter(([,n])=>n>5).sort((a,b)=>b[1]-a[1]).slice(0,3)
        if(list.length)lines.push(label+' '+list.map(([key])=>key).join('; ')+'.')
      }
      for(const [name,{count,at,fatal}] of [...faults].slice(0,4))
        lines.push((fatal?'The game stopped with this error ':'Error ')+'after '+round(at)+' seconds'+(count>1?', '+count+' times':'')+': '+name)
      if(blank>3)lines.push('The 3D view looked empty, in one plain colour.')
      if(ends.length)lines.push('It reached the end '+ends.length+' times, after '+ends.map(e=>round(e.at)).join(', ')+' seconds, showing '+short(ends[0].title)+'.')
      if(!ends.length&&!broken)lines.push('Random play did not reach an end in '+round(time)+' seconds.')
      if(pair()&&!passes)lines.push('S.endTurn was never called, so player 2 never had a turn.')
      if(ends.some(e=>e.at<6))lines.push('A round that ends within 6 seconds is probably unfair.')
      often(crowded,'Text that seems to overlap:')
      often(outside,'Text partly off the screen:')
      if(!faults.size)lines.push('No errors.')
      return {report:lines.join('\n').slice(0,900),errors:faults.size,stopped:broken,ends:ends.length,blank:blank>3,inputs:pressed}
    }
    begin()
    // Messages keep their speed in a background tab, where timers don't.
    const next=new MessageChannel()
    next.port1.onmessage=()=>{
      if(stopped)return
      const until=performance.now()+24
      while(performance.now()<until)if(!play()) {
        stopped=true
        const result=report()
        broken=true
        return post('tested',result)
      }
      next.port2.postMessage(0)
    }
    next.port2.postMessage(0)
  }

  // Page objects a game has no use for. Its own local names may reuse them.
  const hidden=('window self globalThis document parent top frames opener location navigator history fetch XMLHttpRequest '+
    'WebSocket EventSource Worker SharedWorker RTCPeerConnection postMessage open close alert confirm prompt importScripts '+
    'localStorage sessionStorage indexedDB caches setInterval requestAnimationFrame SlopFeed StudioPolicy').split(' ')
  function build() {
    const old=document.querySelector('canvas')
    canvas=old.cloneNode()
    old.style.display='none'
    old.after(canvas)
    canvas.setAttribute('aria-label',recipe.title+'. '+recipe.controls)
    const deep=recipe.view==='3d'
    ctx=canvas.getContext('2d',{alpha:deep})
    document.title=recipe.title
    if(!deep)return start()
    const library=document.createElement('script')
    library.src='three.js'
    library.onload=()=>{
      resize()
      safely(()=>{stage=createStage(window.THREE)})
      if(!broken)start()
    }
    library.onerror=()=>crash(Error('Could not load the 3D library'))
    document.head.append(library)
  }
  const key='slopCraft',lead=key+'(function(S,THREE,$slopTick,setTimeout,clearTimeout,'+hidden.join(',')+'){return (function(){'
  function start() {
    let make
    window[key]=run=>{make=run}
    const script=document.createElement('script')
    script.textContent=lead+recipe.code+'\n})()})\n//# sourceURL=slop-game.js'
    document.head.append(script)
    script.remove()
    delete window[key]
    if(!make)return crash(Error('Could not start'))
    game=safely(()=>make(tools(),stage&&window.THREE,tick,(run,ms=0)=>kit.after(ms/1000,run),timer=>{timers=timers.filter(t=>t!==timer)}))
    if(broken)return
    stage?.ready()
    if(typeof game?.start!=='function'||typeof game.draw!=='function'||(pair()&&(typeof game.save!=='function'||typeof game.load!=='function')))return crash(Error('Incomplete game'))
    // Fonts and layout are ready, so a game that cannot draw fails here.
    stage?.resize()
    reset()
    resize()
    if(broken)return
    listen()
    playback()
    if(match)show()
    else if(!duel)status.textContent=recipe.title+'. '+recipe.controls+' Tap to start.'
    post('ready')
  }
  addEventListener('message',e=>{
    if(e.source!==parent||!e.data)return
    const {type}=e.data
    if(type==='slop:build'&&typeof e.data.recipe?.code==='string') {
      e.stopImmediatePropagation()
      if(!recipe) {recipe=e.data.recipe;build()}
    } else if(type==='slop:test') {
      if(game&&!broken&&!trial)test()
    } else if(type==='slop:turn') {
      if(duel&&recipe&&e.data.match)receive(e.data.match,e.data.pending)
    } else if(type==='slop:pause') {
      // The feed repeats this message. Only a change may interrupt a press.
      if(frozen===!!e.data.paused)return
      if(e.data.paused&&game)release()
      frozen=!!e.data.paused
      soundLevel()
      playback()
    } else if(type==='slop:mute') {
      muted=e.data.muted!==false
      soundLevel()
    } else if(type==='slop:restart'&&!duel&&game&&!broken) {
      keys.clear()
      state='idle'
      reset()
      playback()
    }
  })
})()
