/* Fixed-step local simulation. All distances are in a 320 by 430 playfield.
   Each stage composes a pilot, actor streams, a field, and a victory rule.
   The design selects bounded data only. */
const StudioEngine = (() => {
  'use strict'
  const {sin,cos,PI,hypot,abs,max,min}=Math
  const tau=PI*2
  const clamp=(v,a,b)=>max(a,min(b,v))
  const near=(a,b)=>hypot(a.x-b.x,a.y-b.y)
  const fold=(x,lo,hi)=>lo+(hi-lo)-abs((((x-lo)%(2*(hi-lo)))+2*(hi-lo))%(2*(hi-lo))-(hi-lo))
  const ellipse=(angle,lane)=>({x:160+cos(angle)*(76+54*lane),y:215+sin(angle)*(108+68*lane)})
  function hash(d) {
    let h=2166136261
    const text=JSON.stringify(d)
    for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619)
    return h>>>0
  }
  function random(seed) {
    let n=seed
    return ()=>{
      n=(n+0x9e3779b9)>>>0
      let y=Math.imul(n^(n>>>16),0x21f0aaad)
      y=Math.imul(y^(y>>>15),0x735a2d97)
      return ((y^(y>>>15))>>>0)/4294967296
    }
  }
  const setup={
    feather:{g:355,lift:186,pull:66,drag:15,spin:1.04,speed:590,ring:59},
    sharp:{g:530,lift:237,pull:185,drag:23,spin:1.34,speed:890,ring:43},
    elastic:{g:456,lift:226,pull:124,drag:14,spin:1.19,speed:715,ring:51}
  }
  function create(design) {
    const d=design, pilot=d.pilot, tune=setup[d.physics]
    const aim=pilot==='blaster'||pilot==='pulse'
    const stream=pilot==='glide'||pilot==='hop'
    const orbit=pilot==='orbit'
    const seed=hash(d)
    let rng,a,p,serial=0,token=0,rival=0
    const g={d,seed,events:[],score:0,lives:d.lives,idx:0,state:'idle',clock:0,charge:0}
    const signal=(kind,obj,payload={})=>{
      if(g.events.length<70)g.events.push({kind,x:obj.x,y:obj.y,...payload})
    }
    function wanted() { return a.goal==='relay' && g.progress%2 ? 'heart' : a.treasure }
    const eligible=o=>o.kind==='prize' && !o.dead && o.icon===wanted()
    function lanes(i) {
      switch(a.formation) {
        case 'pairs':return [.28,.72,.45,.59][i%4]
        case 'stairs':return [.16,.39,.62,.85,.62,.39][i%6]
        case 'wheel':return .5+.33*cos(i*1.12)
        case 'wave':return .5+.35*sin(i*.89)
        case 'gates':return [.22,.33,.67,.78,.5][i%5]
        default:return .14+rng()*.72
      }
    }
    function install(index,first=false) {
      a=d.stages[index]
      rng=random(seed^Math.imul(index+1,190171))
      serial=token=rival=0
      const y=pilot==='hop'?218:pilot==='spring'?256:orbit?391:380
      const x=pilot==='hop'?60:160
      p={x,y,tx:x,ty:y,vx:0,vy:0,angle:PI/2,lane:1,dest:1,cool:0,shield:false,inv:0,flap:0}
      const limit=a.goal==='survive'?a.quota+7:19+a.quota*2
      Object.assign(g,{idx:index,a,p,state:first?'idle':'run',actors:[],shots:[],rings:[],
        stageTime:0,limit,remaining:limit,progress:0,lost:0,bonus:0,timer:0,
        freeze:0,boost:0,magnet:0,twin:0,clone:null,combo:0,lastPick:-10,spent:0,
        boss:{x:160,y:orbit?215:52,hit:0,roar:0},nextCoin:.68,nextFoe:2.3,
        followers:[],focus:{x:160,y:222},flash:0})
      if(stream) {
        for(let i=0;i<4;i++)spawn(false,i)
        spawn(true,0)
      } else if(orbit) {
        for(let i=0;i<7;i++)spawn(false,i)
        spawn(true,0)
        spawn(true,1)
      } else {
        for(let i=0;i<6;i++)spawn(false,i)
        for(let i=0;i<2;i++)spawn(true,i)
      }
      if(!first)signal('stage',p)
    }
    function spawn(foe,index=-1,mirror=null) {
      if(g.actors.length>=21)return
      const start=index!==-1
      const i=foe?rival++:token++
      const t=i+g.idx*3
      const lane=lanes(t)
      const power=1+(a.speed-1)*.13
      const angle=rng()*tau
      const speed=(foe?30:18)*power*(a.field==='pinball'?1.46:1)
      const o={
        id:++serial,kind:foe?'enemy':'prize',icon:foe?a.enemy:a.goal==='relay'&&i%2?'heart':a.treasure,
        x:0,y:0,bx:0,by:0,age:0,life:foe?10:13,seed:angle,
        vx:cos(angle)*speed,vy:sin(angle)*speed,rate:power*(.91+rng()*.19),
        comet:!foe&&a.field==='comets'&&i%3===1,dead:false,
        grace:start?0:foe?.62:.08
      }
      if(orbit) {
        o.lane=foe?(i+1)%2:(a.formation==='pairs'?Math.floor(i/2)%2:i%2)
        o.arc=start ? PI/2+(foe?1.36+i*2.5:.72+i*.76) : p.angle+.85+lane*3.8
        o.turn=(foe?-.28:.13)*power*(a.formation==='wheel'?1.28:1)
        if(mirror){o.lane=1-mirror.lane;o.arc=mirror.arc+.4}
        for(let k=0;k<8;k++) {
          Object.assign(o,ellipse(o.arc,o.lane))
          if(near(o,p)>62 && g.actors.every(q=>near(q,o)>36))break
          o.arc+=.37
          if(k===3)o.lane=1-o.lane
        }
        o.life=foe?9:15
      } else if(stream) {
        const horizontal=pilot==='hop'
        const distance=horizontal?(start?(foe?200:130+i*61):347):(start?(foe?142:300-i*89):-26)
        const cross=horizontal ? 59+lane*284 : 19+lane*282
        o.bx=horizontal?distance:cross
        o.by=horizontal?cross:distance
        if(horizontal && start && i===0 && !foe)o.by=176
        if(mirror){
          o.bx=horizontal?mirror.bx+19:320-mirror.bx
          o.by=horizontal?430-mirror.by:mirror.by-24
        }
        if(foe && start) {
          if(horizontal)o.by=o.by<200?326:96
          else o.bx=o.bx<160?271:49
        }
        o.x=o.bx
        o.y=o.by
        o.flow=(horizontal?73:94)*power*(foe?1.01:.96)*(o.comet?1.23:1)
        o.life=12
      } else {
        const ceiling=a.goal==='boss'?107:28
        let x=24+lane*272,y=ceiling+(326-ceiling)*rng()
        if(start) {
          const angle=(i+.31)*tau/6
          if(a.formation==='wheel') {
            x=160+118*cos(angle)
            y=181+112*sin(angle)
          } else {
            x=57+103*(i%3)+rng()*26-13
            y=95+Math.floor(i/3)*151+(.5-lane)*64
            if(a.formation==='stairs')y=63+i*46
            if(a.formation==='wave')y+=34*sin(i*1.8)
            if(a.formation==='pairs')x=160+(x-160)*.78
          }
          if(foe) {x=78+i*165;y=166+35*rng()}
        }
        if(mirror){x=320-mirror.x;y=mirror.y+24}
        for(let k=0;k<14;k++) {
          o.x=clamp(x,20,300)
          o.y=clamp(y,ceiling,332)
          if(near(o,p)>(foe?91:49) && g.actors.every(q=>near(o,q)>44))break
          x=24+rng()*272
          y=ceiling+rng()*(327-ceiling)
        }
      }
      g.actors.push(o)
      if(foe && !start)signal('warning',o)
      if(!foe && !start && !mirror && (a.field==='twins'&&i%2===0 || a.formation==='pairs'&&i%3===0))spawn(false,-1,o)
    }
    function advanceActor(o,dt) {
      const foe=o.kind==='enemy'
      const pulse=a.field==='pulse'?1+.39*sin(g.stageTime*2.1):1
      const delta=dt*pulse*(foe&&g.freeze>0 ? .13 : 1)
      const flight=foe?a.flight:'straight'
      o.age+=delta
      if(o.age>o.life) {o.dead=true;return}
      if(o.age<o.grace)return
      const phase=o.age*2.1+o.seed
      const tide=a.field==='tide'?sin(g.stageTime*1.9)*20:0
      const bend=flight==='weave'?sin(phase)*35:flight==='zigzag'?Math.asin(sin(phase*1.3))*20:0
      const fast=flight==='lunge' ? .62+max(0,sin(phase))**5*2.4:1
      if(orbit) {
        let turn=o.turn*fast
        if(flight==='stalk')turn=sin(p.angle-o.arc)*.57
        if(flight==='bounce' || a.field==='pinball')turn*=sin(phase*.46)>0?1:-1
        o.arc+=delta*(turn+(bend+tide)*.005)
        const r=flight==='weave' || flight==='zigzag'?o.lane*(1-abs(bend)/100)+(1-o.lane)*abs(bend)/100:o.lane
        Object.assign(o,ellipse(o.arc,r))
      } else if(stream) {
        const side=pilot==='hop'
        const horizontal=side?'by':'bx',vertical=side?'bx':'by'
        let cross=o[horizontal]
        const axis=side?'y':'x'
        const remaining=side?o.bx-p.x:p.y-o.by
        if(flight==='stalk' && remaining>115)cross+=clamp(p[axis]-cross,-34,34)*delta
        if(flight==='bounce')cross+=o.vx*delta
        o[horizontal]=cross
        o[vertical]+=(side?-1:1)*o.flow*delta*fast
        const limit=side?405:300
        o[axis]=fold(cross+bend+tide,20,limit)
        o[side?'x':'y']=o[vertical]
        if(side?o.x< -22:o.y>455) {
          if(a.field==='pinball' && foe && !o.bounced) {
            o.flow*=-.72
            o.bounced=true
          } else if(!o.bounced)o.dead=true
        }
        if(o.bounced && (side?o.x>350:o.y< -27))o.dead=true
      } else {
        const hunting=foe && a.goal==='survive' && o.age>1
        const seek=flight==='stalk'||hunting
        const force=hunting?58:41
        const magnitude=max(1,near(p,o))
        if(seek) {
          o.vx+=(force*(p.x-o.x)/magnitude-o.vx)*delta*1.8
          o.vy+=(force*(p.y-o.y)/magnitude-o.vy)*delta*1.8
        }
        o.x+=(o.vx*fast+bend+tide)*delta
        o.y+=(o.vy*fast+(flight==='bounce'?32*cos(phase):0))*delta
        const cap=a.goal==='boss'?99:22,bottom=hunting?397:333
        if(o.x<18 || o.x>302)o.vx=(o.x<18?1:-1)*max(13,abs(o.vx))
        if(o.y<cap || o.y>bottom)o.vy=(o.y<cap?1:-1)*max(13,abs(o.vy))
        o.x=clamp(o.x,18,302)
        o.y=clamp(o.y,cap,bottom)
        if(a.field==='pinball') {
          o.x=fold(o.x+sin(phase)*16*delta,17,303)
          o.y=fold(o.y+cos(phase)*20*delta,cap,bottom)
        }
      }
      if(o.comet && !stream)o.y+=cos(phase*2)*2
    }
    function movePlayer(dt) {
      p.cool=max(0,p.cool-dt)
      p.inv=max(0,p.inv-dt)
      p.flap=max(0,p.flap-dt)
      if(orbit) {
        p.angle+=dt*tune.spin
        p.lane+=(p.dest-p.lane)*(1-Math.exp(-dt*tune.pull*.14))
        Object.assign(p,ellipse(p.angle,p.lane))
        p.vx=-sin(p.angle)*125
      } else if(pilot==='hop') {
        p.vy+=tune.g*dt
        p.y+=p.vy*dt
        if(p.y<20 || p.y>408) {
          p.vy*=-.22
          p.y=clamp(p.y,20,408)
        }
      } else {
        const k=pilot==='glide'?tune.pull*1.75:tune.pull
        const drag=pilot==='glide'?tune.drag*1.25:tune.drag
        p.vx+=((p.tx-p.x)*k-p.vx*drag)*dt
        p.vy+=((p.ty-p.y)*k-p.vy*drag)*dt
        p.x+=p.vx*dt
        p.y+=p.vy*dt
        if(p.x<14||p.x>306) {p.x=clamp(p.x,14,306);p.vx*=-.28}
        if(p.y<14||p.y>409) {p.y=clamp(p.y,14,409);p.vy*=-.28}
      }
      if(g.twin>0 && !aim) {
        g.clone=orbit?ellipse(p.angle+PI,1-p.lane):pilot==='hop'?{x:p.x,y:430-p.y}:{x:320-p.x,y:p.y}
      } else g.clone=null
      let tail=p
      for(const friend of g.followers) {
        const j=friend.id
        const x=pilot==='hop'?max(11,tail.x-14):tail.x+17*cos(g.clock*2.8+j)
        const y=tail.y-15+sin(g.clock*3+j)*4
        friend.x+=(x-friend.x)*dt*6
        friend.y+=(y-friend.y)*dt*6
        tail=friend
      }
    }
    function blast(o) {
      o.dead=true
      signal('burst',o)
    }
    function power() {
      g.charge=0
      signal('power',p,{action:d.ability})
      switch(d.ability) {
        case 'guard':p.shield=true;break
        case 'freeze':g.freeze=3.4;break
        case 'twin':g.twin=4;break
        case 'boost':g.boost=4.6;break
        case 'magnet':g.magnet=4.2;break
        case 'nova':
          for(const o of g.actors)if(!o.dead && o.kind==='enemy'){blast(o);g.score+=35}
          break
      }
    }
    function finish(victory) {
      if(g.state!=='run')return
      g.timer=0
      if(victory) {
        g.bonus=160+Math.ceil(g.remaining)*4+(g.lost===0?80:0)
        g.score+=g.bonus
        signal('clear',p,{points:g.bonus})
        if(g.idx<d.stages.length-1) {
          g.state='clear'
          return
        }
      }
      g.state='done'
      g.win=victory
      signal('score',p,{score:g.score,win:victory})
    }
    function hurt(o) {
      if(o.dead || p.inv>0 || g.state!=='run')return
      blast(o)
      p.inv=1.5
      if(p.shield){p.shield=false;signal('save',p);return}
      g.lives--
      g.lost++
      g.combo=0
      g.flash=.23
      if(a.goal==='rescue' && g.progress>0) {
        g.progress--
        g.followers.pop()
      }
      signal('hurt',p)
      if(g.lives<=0)finish(false)
    }
    function pick(o) {
      if(g.state!=='run' || !eligible(o))return
      o.dead=true
      const age=g.stageTime-g.lastPick
      g.combo=age<2.4?min(8,g.combo+1):1
      g.lastPick=g.stageTime
      const enemies=g.actors.filter(q=>!q.dead && q.kind==='enemy')
      let value=o.comet?175:100
      if(d.scoring==='combo')value+=(g.combo-1)*18
      if(d.scoring==='rush')value+=age<1.25?80:0
      if(d.scoring==='close' && enemies.some(q=>near(q,o)<88))value+=95
      if(d.scoring==='perfect' && !g.lost)value+=55
      if(g.boost>0)value*=2
      g.score+=value
      signal('catch',o,{points:value})
      if(a.goal==='survive') {
        const victim=enemies.reduce((best,q)=>!best || near(q,p)<near(best,p)?q:best,null)
        if(victim)blast(victim)
      } else {
        g.progress++
        if(a.goal==='rescue')g.followers.push({x:o.x,y:o.y,id:g.progress})
        if(a.goal==='boss') {
          g.boss.hit=.27
          signal('bolt',o)
          // Half health triggers a counterattack. New enemies have the same
          // visible warning and collision grace period as a regular spawn.
          if(g.progress===Math.ceil(a.quota/2)) {
            g.boss.roar=.82
            spawn(true)
            if(a.danger>=2)g.nextFoe=Math.min(g.nextFoe,g.stageTime+.8)
          }
        }
      }
      if(++g.charge>=d.charge)power()
      if(g.progress>=a.quota)finish(true)
    }
    function collide(o) {
      if(o.dead || o.age<o.grace)return
      if(o.kind==='enemy')hurt(o)
      else pick(o)
    }
    function projectile(x,y,mirror) {
      if(pilot==='pulse') {
        g.rings.push({x,y,r:0,cap:tune.ring*(g.magnet>0?1.6:1),age:0,mirror})
        return
      }
      let target=null
      for(const o of g.actors)if(!o.dead && near({x,y},o)<23 && (!target||near({x,y},o)<near({x,y},target)))target=o
      const angle=Math.atan2(min(-5,y-p.y),x-p.x)
      g.shots.push({x:p.x,y:p.y-8,vx:tune.speed*cos(angle),vy:tune.speed*sin(angle),age:0,target,mirror})
    }
    function fire(dt) {
      for(const shot of g.shots) {
        shot.age+=dt
        if(shot.target && !shot.target.dead) {
          const distance=max(1,near(shot.target,shot))
          shot.vx=tune.speed*(shot.target.x-shot.x)/distance
          shot.vy=tune.speed*(shot.target.y-shot.y)/distance
        }
        shot.x+=shot.vx*dt
        shot.y+=shot.vy*dt
        if((shot.x<0||shot.x>320)&&d.physics==='elastic'&&!shot.bounced) {
          shot.bounced=true;shot.vx*=-1;shot.x=clamp(shot.x,1,319)
        }
        for(const o of g.actors) {
          if(o.dead || o.age<o.grace || !eligible(o) && o.kind!=='enemy')continue
          if(near(shot,o)<(g.magnet>0&&o.kind==='prize'?43:21)) {
            if(!shot.mirror || o.kind!=='enemy')collide(o)
            shot.dead=true
            break
          }
        }
      }
      g.shots=g.shots.filter(q=>!q.dead && q.x>=0 && q.x<=320 && q.y>=-15 && q.age<1.1)
      for(const r of g.rings) {
        r.age+=dt
        r.r=r.cap*(1-(1-clamp(r.age/.31,0,1))**2)
        if(r.age<.32)for(const o of g.actors) {
          if(o.dead || r.mirror && o.kind==='enemy')continue
          if(near(o,r)<r.r+9)collide(o)
        }
      }
      g.rings=g.rings.filter(r=>r.age<.45)
    }
    function act(x,y) {
      if(g.state==='done') {
        if(g.timer<.5)return false
        reset()
      }
      if(g.state==='idle') {g.state='run';signal('play',p)}
      if(g.state!=='run')return false
      x=clamp(x,12,308)
      y=clamp(y,18,405)
      if(pilot==='glide') {p.tx=x;return true}
      if(p.cool>0)return false
      g.focus={x,y}
      p.cool=aim ? .095:.055
      p.flap=.28
      if(pilot==='spring') {p.tx=x;p.ty=y}
      if(pilot==='hop')p.vy=-tune.lift
      if(orbit)p.dest=1-p.dest
      if(aim) {
        projectile(x,y,false)
        if(g.twin>0)projectile(320-x,y,true)
        p.tx=160+(x-160)*.14
      }
      signal('action',p)
      return true
    }
    function step(dt) {
      g.clock+=dt
      if(g.state==='idle')return
      if(g.state!=='run') {
        g.timer+=dt
        if(g.state==='clear' && g.timer>=1.32) {
          g.lives=min(d.lives,g.lives+1)
          install(g.idx+1)
        }
        return
      }
      g.stageTime+=dt
      g.remaining=max(0,g.limit-g.stageTime)
      for(const k of ['freeze','twin','boost','magnet','flash'])g[k]=max(0,g[k]-dt)
      g.boss.hit=max(0,g.boss.hit-dt)
      g.boss.roar=max(0,g.boss.roar-dt)
      if(!orbit)g.boss.x=160+87*sin(g.stageTime*.84)
      movePlayer(dt)
      const treasures=g.actors.filter(q=>q.kind==='prize')
      const rivals=g.actors.length-treasures.length
      if(g.stageTime>=g.nextCoin) {
        if(treasures.length<(stream?9:orbit?8:7))spawn(false)
        else if(!treasures.some(eligible))treasures[0].icon=wanted()
        g.nextCoin=g.stageTime+(stream ? .74:orbit ? .75:.53)
      }
      if(g.stageTime>=g.nextFoe) {
        if(rivals<min(5,1+a.danger+(a.goal==='boss'?1:0)))spawn(true)
        g.nextFoe=g.stageTime+3.7-.52*a.danger-.13*a.speed+rng()*.56-(a.goal==='survive'?.6:0)
      }
      for(const o of g.actors) {
        advanceActor(o,dt)
        if(o.dead || o.age<o.grace)continue
        if(aim) {
          if(a.goal==='survive' && o.kind==='enemy' && near(o,p)<28)hurt(o)
          continue
        }
        if(eligible(o) && g.magnet>0 && near(o,p)<105) {
          o.x+=(p.x-o.x)*min(1,dt*9)
          o.y+=(p.y-o.y)*min(1,dt*9)
        }
        const reach=o.kind==='enemy'?22:g.magnet>0?72:34
        if(near(o,p)<=reach)collide(o)
        else if(g.clone && eligible(o) && near(o,g.clone)<31)pick(o)
      }
      if(aim)fire(dt)
      g.actors=g.actors.filter(o=>!o.dead)
      if(g.remaining<=0)finish(a.goal==='survive')
    }
    function reset() {
      Object.assign(g,{score:0,lives:d.lives,events:[],charge:0,clock:0,win:false})
      install(0,true)
    }
    reset()
    return {g,act,step,reset,wanted,eligible}
  }
  return {create,hash,random,ellipse}
})()
