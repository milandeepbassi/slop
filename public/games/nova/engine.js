/* Fixed-step simulation. The game width is 400 units at every pixel density. */
class NovaFlight {
  constructor(width, height, send) {
    this.send = send;
    this.best = 0;
    this.clock = 0;
    this.resize(width, height);
    this.reset();
  }

  resize(width, height) {
    const oldFloor = this.floor;
    const oldTop = this.top;
    this.u = 400 / Math.max(width,1);
    this.height = Math.max(440,height*this.u);
    this.top = Math.min(62*this.u,this.height*.143)+26;
    this.floor = this.height - Math.min(115*this.u,this.height*.226)-59;
    if (oldFloor && this.enemies) {
      const ratio = (this.floor-this.top)/(oldFloor-oldTop);
      for (const e of this.enemies) {
        e.y = this.top+(e.y-oldTop)*ratio;
        e.home = this.top+(e.home-oldTop)*ratio;
      }
      for (const a of [this.bolts,this.ammo,this.bonuses,this.rings,this.dust,this.labels]) {
        for (const item of a) item.y = this.top+(item.y-oldTop)*ratio;
      }
    }
  }

  reset() {
    this.state = 'idle';
    this.time = this.finish = this.transition = 0;
    this.wave = this.points = this.kills = this.comboTime = 0;
    this.combo = 1;
    this.shake = this.sting = 0;
    this.player = { x:200, target:200, tilt:0, life:3, gun:1, immune:0, guard:false, fire:0, roll:0 };
    this.keys = [false,false];
    this.bolts = [];
    this.ammo = [];
    this.bonuses = [];
    this.rings = [];
    this.dust = [];
    this.labels = [];
    this.enemies = [];
    this.waveStart();
  }

  start() {
    if (this.state === 'finished') this.reset();
    if (this.state !== 'idle') return;
    this.state = 'playing';
    this.send('play');
    this.sound('start');
  }

  stop(won) {
    if (this.state !== 'playing') return;
    this.state = 'ended';
    this.finish = 0;
    this.won = won;
    this.record = this.points > this.best;
    this.best = Math.max(this.best, this.points);
    this.shake = won ? 1.9 : 5;
    if (!won) this.breakup(this.player.x,this.floor,'blue',2.3);
    this.send('score',this.points);
    this.sound(won ? 'bonus' : 'down');
  }

  sound(kind) { this.send('sound',kind); }

  get range() { return this.floor-this.top; }

  waveStart() {
    this.wave++;
    this.waveTime = 0;
    this.transition = 0;
    this.sector = Math.floor((this.wave-1)/4);
    this.phase = this.wave%4;
    this.boss = null;
    const s = this.sector;
    this.nextFire = this.wave===1 ? 2.1 : 1.3;
    if (!this.phase) {
      const home = this.top + Math.max(99,this.range*.31);
      const hp = 395 + 218*s;
      const queen = { x:200, y:-90, kind:3, hp, max:hp, boss:true, home, arc:0, flash:0, angle:0, charging:0, volley:0, timer:1.88, rage:0, core:0 };
      this.boss = queen;
      this.enemies.push(queen);
      this.sound('queen');
      return;
    }
    const cols = this.phase===1 ? 5 : this.phase===2 ? 4 : 6;
    const rows = this.phase===1 ? 2 : 3;
    const span = this.phase===3 ? 302 : this.phase===1 ? 278 : 246;
    let id = 0;
    for(let row=0;row<rows;row++) {
      const count = this.phase===1&&row===0 ? cols-1 : this.phase===3&&row===1 ? cols-1 : cols;
      for(let i=0;i<count;i++) {
        const center = i-(count-1)/2;
        const dx=span/(cols-1)*center;
        const front = row === rows-1;
        let home = this.top + Math.min(85,this.range*.185)+row*Math.min(58,this.range*.147);
        if(this.phase===1) home += (2-Math.abs(center))*21;
        if(this.phase===2) home += Math.sin(center*1.1)*18;
        if(this.phase===3) home += Math.abs(center)*11;
        let kind=(i+row+this.sector)%3===1 ? 1 : 0;
        if (this.phase===1) kind = front ? 0 : 1;
        if ((front && Math.abs(center)<.2) || (!front && this.phase===2&&i===(row===1?1:2)) || (s>0 && (i+row)%4===1)) kind=2;
        const max = (kind===2?6:kind===1?3:4)+3*s;
        const start = this.wave===1 ? 0 : .079*(i+row*2);
        this.enemies.push({ i:id++, kind, center, dx, home,
          x:200+dx, y:this.wave===1?home:-60, start, hp:max, max,
          flash:0, angle:0, row, charging:0, swoop:0, timer:0, fall:0, first:this.wave===1 });
      }
    }
    this.nextDive = this.phase===1 ? 5.8 : 4.8;
    this.pose();
  }

  // Travel into formation. The opening fleet is already on screen before input.
  pose() {
    for (const e of this.enemies) {
      if (e.boss || e.swoop) continue;
      const t = this.clock;
      const d = this.waveTime-e.start;
      const u = e.first ? 1 : Math.min(1, Math.max(0,d/1.05));
      const cubic = 1-(1-u)**3;
      let x = 200+e.dx, a = 0;
      const cascade = this.phase===3 ? 11*Math.cos(t*1.4+e.i*.32) : 0;
      if (this.phase===1) {
        x += 18*Math.sin(t*1.17+e.row*.32);
        a = .075*Math.cos(t*1.17+e.row*.32);
      } else if (this.phase===2) {
        x += 37*Math.sin(t*1.27+e.row*1.6);
        a = .18*Math.cos(t*1.27+e.row*1.6);
      } else {
        x += 22*Math.sin(t*1.51+e.row*1.7);
        a = .12*Math.cos(t*1.51+e.row*1.7);
      }
      e.angle = a+(1-u)*.42*(e.center>0?1:-1);
      e.x = x + (1-cubic)*(e.row%2===0 ? 128 : -128);
      e.y = (-70)*(1-cubic)+(e.home+4.5*Math.sin(t*1.96+e.i*.71)+cascade+Math.min(34,this.waveTime*1.5))*cubic;
    }
  }

  warning(e,delay,pattern) {
    e.charging = e.warnTime = delay;
    e.origin = this.player.x;
    e.pattern = pattern;
  }

  fire(e) {
    let speed = 184+this.sector*24+Math.min(84,(this.range-340)*.28);
    const spawn = (x,y,angle,type=0,spd=speed)=>{
      this.ammo.push({x,y,vx:Math.sin(angle)*spd,vy:Math.cos(angle)*spd,angle,type});
    };
    const y=e.y+(e.boss ? 27 : 13);
    const a=Math.atan2(e.origin-e.x,this.floor-y);
    if(!e.boss){
      spawn(e.x,y,a);
      if(e.pattern===1 && this.sector>0) {
        spawn(e.x,y,a-.34,1);
        spawn(e.x,y,a+.34,1);
      }
    } else {
      switch(e.pattern) {
        case 0:
          for(let i=-2;i<=2;i++) spawn(e.x,y,a+i*.235,1);
          break;
        case 1:
          for (const side of [-1,1]) {
            let x=e.x+side*58;
            const dir=Math.atan2(e.origin-x,this.floor-y);
            spawn(x,y,dir);
            spawn(x,y,dir+side*.24,1,speed*.88);
          }
          break;
        case 2:
          for(let i=0;i<7;i++){
            const x=26+i*58;
            if(Math.abs(x-e.origin)<36)continue;
            const b=Math.atan2(x-e.x,this.floor-y);
            spawn(e.x,y,b,1,speed*.95);
          }
          break;
        case 3:
          for(let i=-1;i<=1;i++) spawn(e.x+i*54,y,a,1,speed*1.16);
          break;
      }
    }
    this.sound('enemy');
  }

  enemiesStep(dt) {
    const s=this.sector;
    this.pose();
    const b=this.boss;
    if (b && b.hp>0) {
      const u=Math.min(1,this.waveTime*.79);
      b.y=-100+(b.home+100+7*Math.sin(this.waveTime*2))*(1-(1-u)**3);
      b.x=200+76*Math.sin(b.arc)+12*Math.sin(b.arc*2.15);
      b.arc+=dt*(.91+.17*s+b.rage*.31);
      b.angle=.066*Math.cos(b.arc);
      b.core=Math.atan2(this.player.x-b.x,this.floor-b.y);
      if(!b.rage&&b.hp<b.max*.49){
        b.rage=1;
        b.timer=1.1;
        b.charging=0;
        this.breakup(b.x,b.y,'pink',1.15);
        this.reward(b.x,b.y,this.player.life<3?'heal':'guard');
        this.shake=3;
        this.sound('queen');
      }
      b.timer-=dt;
      if(b.timer<=0&&!b.charging){
        this.warning(b,.73-.05*s,b.volley%4);
        b.timer=1.36-.12*s-.18*b.rage;
        b.volley++;
      }
    } else {
      this.nextFire-=dt;
      this.nextDive-=dt;
      if (this.nextFire<=0 && this.enemies.length) {
        let group=this.enemies.filter(e=>!e.charging && !e.swoop && e.y>this.top+40 && e.y<this.floor-130);
        if(group.length) {
          const firing=group[Math.floor(Math.random()*group.length)];
          this.warning(firing,.63,firing.kind===2 ? 1 : 0);
          this.nextFire=Math.max(.51,1.54-.091*this.wave-.154*this.phase)+.14*Math.random();
        }
      }
      if (this.nextDive<=0 && this.enemies.length) {
        const group=this.enemies.filter(e=>!e.charging && !e.swoop && e.y<this.floor-125);
        group.sort((a,b)=>b.y-a.y);
        if(group.length){
          const e=group[0];
          e.swoop=.001;
          e.dy=0;
          e.origin=this.player.x;
          e.x0=e.x;
          e.y0=e.y;
          this.nextDive=Math.max(.8,2.06-.26*s-.16*Math.max(0,this.waveTime-7));
        }
      }
    }
    for (const e of this.enemies) {
      e.flash=Math.max(0,e.flash-dt);
      if (e.charging>0) {
        e.charging=Math.max(0,e.charging-dt);
        if(e.charging<=0) this.fire(e);
      }
      if(e.swoop) {
        e.swoop+=dt;
        const u=Math.max(0,(e.swoop-.43)/(1.58-.13*s));
        const sign=Math.sign(e.x0-e.origin)||1;
        e.x=e.x0+(e.origin-e.x0)*Math.min(1,u)+sign*32*Math.sin(u*Math.PI*2);
        e.y=e.y0+Math.max(130,this.floor-e.y0)*(u*u*.65+.35*u)-Math.sin(Math.min(1,e.swoop/.68)*Math.PI)*12;
        e.angle=Math.atan2(e.x0-e.origin,Math.max(120,this.floor-e.y0))*.67;
        if (e.y>this.floor+50)e.hp=0;
      }
      if (e.y>this.floor-24 && Math.hypot(this.player.x-e.x,this.floor-e.y)<25) {
        this.hit(e.x);
        this.breakup(e.x,e.y,'pink',.8);
        e.hp=0;
      }
    }
  }

  shoot() {
    const p=this.player;
    p.fire+=.177-(p.gun>1?.009:0)-(p.gun>3?.009:0);
    p.roll=1;
    const dx=this.enemies.reduce((best,e)=>{
      const dist=e.x-p.x;
      if(e.hp>0&&Math.abs(dist)<Math.abs(best) && e.y<this.floor-45) return dist;
      return best;
    },70);
    const lean=Math.abs(dx)<50 ? dx*.72 : 0;
    const shot=(x,y,drift=0,type=0)=>{
      this.bolts.push({x:p.x+x,y:this.floor+y, vx:drift+lean,vy:-Math.max(650,this.range*1.6),type});
    };
    shot(-13,-10,13); shot(13,-10,-13);
    if(p.gun>=2)shot(0,-29,0,1);
    if(p.gun>=3) {shot(-42,7,-32,1);shot(42,7,32,1);}
    if(p.gun>=4) {shot(-20,-10,-143);shot(20,-10,143);}
    this.sound('shot');
  }

  reward(x,y,type) {
    this.bonuses.push({x,y,vy:102+Math.max(0,this.range-350)*.18,age:0,type});
  }

  label(x,y,txt,color,size=14) {
    this.labels.push({x:Math.max(43,Math.min(357,x)),y,txt,color,size,life:.78});
  }

  kill(e) {
    const mult=e.boss?2.35:e.kind===2?1.12:.83;
    const color=e.kind===2?'amber':e.kind===1?'purple':'pink';
    this.breakup(e.x,e.y,color,mult);
    if(e.boss){
      this.shake=5.9;
      this.ammo.length=0;
      this.boss=null;
      for(const q of [-1,1])this.breakup(e.x+q*54,e.y+14,'amber',1.23);
    }
    this.sound(e.boss?'down':'clear');
    this.kills++;
    if(this.comboTime>0)this.combo=Math.min(5,this.combo+1);
    this.comboTime=2.25;
    const value=(e.boss ? 1500 : e.kind===2 ? 180 : 100)*this.combo;
    this.label(e.x,e.y-3,'+'+value,e.boss||this.combo===5?'#ffed80':'#fff',e.boss?25:14);
    this.points+=value;
    if(e.boss) {
      if(this.wave<12)this.reward(e.x,e.y,this.player.life<3?'heal':'guard');
    } else if(this.kills===2 || this.kills%9===0) {
      const p=this.player;
      this.reward(e.x,e.y,p.life<3&&this.kills%18===0 ? 'heal' : p.gun===4&&!p.guard ? 'guard' : 'gun');
    }
  }

  hit(from) {
    const p=this.player;
    if(p.immune>0 || this.state!=='playing')return;
    if(p.guard)p.guard=false;
    else{
      p.life--;
      p.gun=Math.max(1,p.gun-1);
    }
    this.breakup(p.x,this.floor,'blue',.94);
    p.immune=1.7;
    this.shake=4.4;
    this.sting=.28;
    this.combo=1;
    this.comboTime=0;
    this.sound('hit');
    for(const a of this.ammo)if(Math.abs(this.floor-a.y)<86)a.dead=true;
    if(p.life<=0)this.stop(false);
  }

  collect(d) {
    const p=this.player;
    let label, color;
    d.dead=true;
    if(d.type==='guard'){
      p.guard=true;
      color='blue';label='SHIELD';
    } else if(d.type==='heal' && p.life<3) {
      p.life++;
      color='pink';label='+1 LIFE';
    } else if(p.gun<4) {
      p.gun++;
      color='amber';label='GUN LV.'+p.gun;
    } else {
      this.points+=500;
      color='amber';label='+500';
    }
    this.label(p.x,this.floor-43,label,'#fff2ac');
    this.breakup(d.x,d.y,color,.71);
    this.sound('bonus');
  }

  weapons(dt) {
    const p=this.player;
    if(this.transition>0)p.fire=0;
    else {
      p.fire-=dt;
      if(p.fire<=0)this.shoot();
    }
    for(const bullet of this.bolts){
      bullet.x+=bullet.vx*dt;
      bullet.y+=bullet.vy*dt;
      for(let i=this.enemies.length-1;i>=0;i--){
        const e=this.enemies[i];
        if(e.hp<=0 || e.y<this.top-12)continue;
        const w=e.boss ? 73 : 22, h=e.boss ? 44 : 20;
        if(((bullet.x-e.x)/w)**2+((bullet.y-e.y)/h)**2<1){
          e.hp--;
          bullet.dead=true;
          e.flash=.061;
          for(let j=0;j<3;j++)this.spark(bullet.x,bullet.y,Math.random()*135+28,.14,'blue');
          if(e.hp<=0)this.kill(e);
          break;
        }
      }
    }
    this.bolts=this.bolts.filter(b=>!b.dead&&b.y>-22&&b.x>-15&&b.x<415);
    this.enemies=this.enemies.filter(e=>e.hp>0);
    for(const a of this.ammo){
      if(a.dead) continue;
      a.x+=a.vx*dt;
      a.y+=a.vy*dt;
      if(Math.hypot(a.x-p.x,a.y-this.floor)<15) {
        a.dead=true;this.hit(a.x);
      }
    }
    this.ammo=this.ammo.filter(a=>!a.dead&&a.y<this.floor+76&&a.x>-18&&a.x<418);
    if(this.state!=='playing')return;
    for(const d of this.bonuses){
      d.y+=dt*d.vy;
      d.age+=dt;
      if(Math.abs(d.x-p.x)<42 && d.y>this.floor-100)d.x+=(p.x-d.x)*dt*4.4;
      if(Math.hypot(d.x-p.x,d.y-this.floor)<32)this.collect(d);
    }
    this.bonuses=this.bonuses.filter(d=>!d.dead&&d.y<this.floor+53);
  }

  spark(x,y,v,t,color) {
    if(this.dust.length>190)return;
    const a=Math.random()*Math.PI*2;
    this.dust.push({x,y,vx:Math.sin(a)*v,vy:Math.cos(a)*v,life:t,max:t,color});
  }

  breakup(x,y,color,size) {
    this.rings.push({x,y,age:0,color,size});
    for(let i=0;i<size*24;i++){
      this.spark(x,y,(55+Math.random()*145)*Math.min(1.58,size),.17+Math.random()*.42,i%4?color:'white');
    }
  }

  effects(dt) {
    this.shake=Math.max(0,this.shake-dt*12);
    this.sting=Math.max(0,this.sting-dt);
    for(const p of this.dust) {
      p.life-=dt;
      p.x+=dt*p.vx;p.y+=dt*p.vy;
      p.vx*=1-dt*2.8;p.vy*=1-dt*2.8;
    }
    this.dust=this.dust.filter(p=>p.life>0);
    for(const r of this.rings)r.age+=dt;
    this.rings=this.rings.filter(r=>r.age<.42);
    for(const a of this.labels){a.life-=dt;a.y-=dt*32;}
    this.labels=this.labels.filter(a=>a.life>0);
  }

  step(dt) {
    this.clock+=dt;
    if(this.state==='idle'){this.pose();return;}
    if(this.state==='finished')return;
    this.effects(dt);
    if(this.state==='ended'){
      this.finish+=dt;
      if(this.finish>.52)this.state='finished';
      return;
    }
    this.time+=dt;
    this.waveTime+=dt;
    const p=this.player;
    if(this.keys[1]!==this.keys[0])p.target=p.x+(this.keys[1]?1:-1)*405*dt;
    p.target=Math.min(350,Math.max(50,p.target));
    const move=Math.min(675*dt,Math.max(-675*dt,p.target-p.x));
    p.x+=move;
    p.tilt+=(move/dt/675-p.tilt)*dt*13;
    p.roll=Math.max(0,p.roll-dt*10);
    p.immune=Math.max(0,p.immune-dt);
    this.comboTime=Math.max(0,this.comboTime-dt);
    if(!this.comboTime)this.combo=1;
    this.enemiesStep(dt);
    if(this.state!=='playing')return;
    this.weapons(dt);
    if(this.state!=='playing')return;
    if(!this.enemies.length) {
      this.transition+=dt;
      if(this.transition>1.33) {
        if(this.wave===12)this.stop(true);
        else this.waveStart();
      }
    }
  }
}

