/* Pocket Putt — top-down mini golf. Model units are metres. */
(() => {
  'use strict'
  const play = document.getElementById('play')
  const ocean = document.getElementById('sea')
  const live = document.getElementById('readout')
  const retry = document.getElementById('retry')
  const ctx = play.getContext('2d')
  const bg = ocean.getContext('2d', { alpha: false })
  const twoPi = Math.PI * 2, R = Putting.radius
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
  const mix = (a, b, t) => a + (b - a) * t
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const duel = new URLSearchParams(location.search).get('duel') === '1'
  const host = duel ? new URL(location.href).origin : '*'
  const send = (type, extra = {}) => {
    if (window.parent !== window) window.parent.postMessage({type:'slop:' + type, ...extra}, host)
  }
  const ink = '#0a4050', paper = '#fffdf0', coral = '#ff4937'
  const face = 'ui-rounded,"Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif'
  const cards = COURSES.map(() => null)
  const duck = new Image()
  duck.src = 'duck.webp'
  const hints = [
    'Tap the flag or hold to aim', 'Bank off the white edge', 'Cut across the bend',
    'Hold to preview your shot', 'Slip past the rails', 'Red bumpers kick harder',
    'Think two turns ahead', 'Play around the lighthouse', 'Last hole. Make it count!'
  ]
  let W = 0, H = 0, cx = 0, cy = 0, dpr = 1, s = 1, unit = 1, headerY = 0, hintY = 0
  let level = 0, course, camera, table, ball, strokes = 0, total = 0, score = 0
  let mode = 'rest', aim = 0, power = 0, keyAiming = false, input = null
  let time = 0, stamp = 0, accumulated = 0, frame = 0, paused = false
  let muted = true, sound = null, master = null, lastClack = -1
  let runStarted = false, next = null, lastHole = null, sunkAt = 0
  let tip = '', tipUntil = 0, trail = [], sparks = [], glitter = [], foam = []
  let roundBest = 0
  let match = null, pending = false, replay = null, actor = 1, flightFrames = 0
  const kit = ['#fff240','#ff4556','#ffffff','#0ad699','#ff9355','#5894fa']

  function canPutt() {
    return !duel || (!!match && !pending && !replay && match.seat !== 0 &&
      match.seat === match.turn && match.winner === null)
  }

  // The projection matches the orthographic cameras used for the island models.
  function project(x, y, z = 0) {
    const c = camera
    return [cx + s * (c.c * x + c.t * y - c.x), cy + s * ((c.t * x - c.c * y) * c.k - z * c.z - c.y)]
  }
  function unproject(x, y) {
    const c = camera, u = (x - cx) / s + c.x, v = ((y - cy) / s + c.y) / c.k
    return [u * c.c + v * c.t, u * c.t - v * c.c]
  }
  function ellipse(g, x, y, rx, ry, fill, rot = 0) {
    g.beginPath()
    g.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot, 0, twoPi)
    g.fillStyle = fill
    g.fill()
  }
  function ring(g, x, y, r, flat, color, thickness) {
    if (r <= 0) return
    g.beginPath()
    g.ellipse(x, y, r, r * flat, 0, 0, twoPi)
    g.lineWidth = thickness
    g.strokeStyle = color
    g.stroke()
  }
  function stroke(g, points, color, width) {
    g.strokeStyle = color
    g.lineWidth = width
    g.lineJoin = g.lineCap = 'round'
    g.beginPath()
    for (const [x, y] of points) g.lineTo(x, y)
    g.stroke()
  }
  function pill(g, x, y, w, h, fill, r = h / 2) {
    g.fillStyle = fill
    g.beginPath()
    g.roundRect(x, y, w, h, r)
    g.fill()
  }
  function radial(g, x, y, radius, stops) {
    const grad = g.createRadialGradient(x, y, 0, x, y, Math.max(.01, radius))
    for (const [n, color] of stops) grad.addColorStop(n, color)
    return grad
  }
  function label(text, x, y, size, fill = ink, weight = 850, anchor = 'center') {
    ctx.font = weight + ' ' + size + 'px ' + face
    ctx.fillStyle = fill
    ctx.textAlign = anchor
    ctx.textBaseline = 'middle'
    ctx.fillText(text, x, y)
  }
  function star(x, y, r, color) {
    ctx.fillStyle = color
    ctx.beginPath()
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4, size = (i % 2 ? .24 : 1) * r
      ctx.lineTo(x + Math.cos(angle) * size, y + Math.sin(angle) * size * 1.23)
    }
    ctx.closePath()
    ctx.fill()
  }

  // Prepaint caustic cells, shadows and island geometry. Dynamic layers are
  // kept off this canvas so the idle scene only redraws a few dozen details.
  function paintSea() {
    if (!W || !H || !course) return
    let state = 8021 + level * 314
    const rnd = () => (state = state * 16807 % 2147483647) / 2147483647
    const g = bg
    const grad = g.createLinearGradient(0, 0, 0, H)
    grad.addColorStop(0, '#36bfee')
    grad.addColorStop(.26, '#22d3e5')
    grad.addColorStop(.60, '#22d5da')
    grad.addColorStop(1, '#0b98d5')
    g.fillStyle = grad
    g.fillRect(0, 0, W, H)
    g.fillStyle = radial(g, W * .21, H * .34, W * .86, [[0,'#9fffee'],[1,'#84ffde00']])
    g.fillRect(0, 0, W, H)
    g.fillStyle = radial(g, W * .95, H * .8, W * .73, [[0,'#00dce890'],[1,'#11cdf000']])
    g.fillRect(0, 0, W, H)
    const size = W / 7.8
    const cells = new Map()
    function node(i, j) {
      const label = i + ',' + j
      if (!cells.has(label)) {
        const x = i + (j % 2) * .22 + .29 * Math.sin(j * 1.2 + i * .48) + (rnd() - .5) * .58
        const y = j + .23 * Math.cos(i * .94 + j * .49) + (rnd() - .5) * .53
        cells.set(label, [x * size, y * size * .78])
      }
      return cells.get(label)
    }
    for (let j = -2; j <= H / (size * .78) + 1; j++) {
      for (let i = -2; i < 10; i++) {
        const pts = [node(i,j), node(i+1,j), node(i+1,j+1), node(i,j+1)]
        g.beginPath()
        for (let k = 0; k <= pts.length; k++) {
          const a = pts[k % 4], b = pts[(k+1)%4]
          const mx = mix(a[0], b[0], .5), my = mix(a[1], b[1], .5)
          if (!k) g.moveTo(mx, my)
          else g.quadraticCurveTo(...a, mx, my)
        }
        g.fillStyle = 'rgba(1,143,185,' + (.075 * rnd()) + ')'
        g.fill()
        g.strokeStyle = 'rgba(193,255,246,' + (.025 + rnd() * .10) + ')'
        g.lineWidth = size * (.023 + .04 * rnd())
        g.stroke()
      }
    }
    for (let i = 0; i < 380; i++) {
      let x = rnd() * W, y = rnd() * H, length = size * (.025 + rnd() * rnd() * .38)
      ellipse(g, x, y, length, Math.min(1.4 * unit, length * .22), 'rgba(227,255,250,' + (.06 + rnd() * .29) + ')', (rnd()-.5)*.42)
    }

    // Repeatable open-water highlights, away from the playing surface.
    glitter = []; foam = []
    for (let i = 0; i < 90; i++) {
      const x = rnd()*W, y = rnd()*H
      if (Math.abs(y-cy) < s * camera.h * .48 && x > W * .13 && x < W * .87) continue
      glitter.push([x,y,rnd()*twoPi,1.2 + rnd()*3.1])
    }
    for (let i = 0; i < 19; i++) {
      const x = (.02 + rnd()*.96)*W, y = (i%2 ? .04 + rnd()*.17 : .81+rnd()*.18)*H
      foam.push([x,y,rnd()*twoPi, .35 + rnd()*.5])
    }

    const art = cards[level]
    if (art && art.naturalWidth) {
      const dw = camera.w * s, dh = camera.h * s
      const left = cx - dw / 2, top = cy - dh / 2
      g.save()
      g.imageSmoothingEnabled = true
      g.imageSmoothingQuality = 'high'
      g.shadowBlur = 20 * dpr * unit
      g.shadowOffsetX = 11 * dpr * unit
      g.shadowOffsetY = 15 * dpr * unit
      g.shadowColor = '#046ba770'
      g.drawImage(art, left, top, dw, dh)
      g.shadowBlur = 4 * dpr * unit
      g.shadowColor = '#03466651'
      g.shadowOffsetX *= .45
      g.shadowOffsetY *= .45
      g.drawImage(art, left, top, dw, dh)
      g.restore()
    } else {
      // Still playable during a slow image fetch.
      const pts = course.poly.map(([x,y]) => project(x,y))
      stroke(g, [...pts,pts[0]], paper, s * .55)
      g.fillStyle = '#72db35'
      g.fill()
      for (const [x,y,r] of course.beds) ellipse(g, ...project(x,y), s*r, s*r*camera.k, coral)
      for (const [x,y,u,v,r] of course.bars) stroke(g, [project(x,y),project(u,v)],paper,s*r*2)
      ellipse(g, ...project(...course.cup),s*.31,s*.31*camera.k,ink)
    }
    const [x, y] = project(...course.cup)
    g.save()
    g.translate(x,y)
    g.scale(s,s)
    stroke(g, [[0,0],[1.26,.345]], '#27652650', .061)
    g.beginPath()
    g.moveTo(.88,.24); g.lineTo(1.22,.34); g.lineTo(1.41,-.2); g.closePath()
    g.fillStyle = '#27652644'
    g.fill()
    g.restore()
  }

  function resize() {
    if (!course) return
    W = Math.max(1, window.innerWidth)
    H = Math.max(1, window.innerHeight)
    dpr = clamp(window.devicePixelRatio || 1, 1, 2.15)
    for (const [can,g] of [[play,ctx],[ocean,bg]]) {
      can.width = Math.round(W * dpr)
      can.height = Math.round(H * dpr)
      g.setTransform(dpr,0,0,dpr,0,0)
    }
    unit = clamp(W / 392, .78, 1.45)
    headerY = Math.max(62, Math.min(H * .115, 64 + (H - 540) * .10)) + 16 * unit
    hintY = H - Math.max(115 + 19*unit, H * .17)
    if (H < 460) {headerY = H * .15; hintY = H * .80}
    if (duel) {
      unit = Math.min(Math.max(1, W - 16) / 320, clamp(Math.min(W / 364, (H - 135) / 465), .82, 1.35))
      const margin = clamp((H - 560) * .11, 7, 42)
      headerY = 66 + margin + 27 * unit
      hintY = H - 68 - margin - 17 * unit
    }
    const top = headerY + (duel ? 34 : 27) * unit, bottom = hintY - 23 * unit
    cx = W * .492
    cy = (top + bottom) / 2 + 4 * unit
    s = Math.max(1, Math.min(W * 1.114 / camera.w, (bottom - top) / (camera.h * .82)))
    paintSea()
    draw()
  }

  function loadCard(n) {
    if (n >= COURSES.length || cards[n]) return
    const art = cards[n] = new Image()
    art.onload = () => { if (n === level) { paintSea(); draw() } }
    art.src = (n + 1) + '.webp'
  }
  function water() {
    if (duck.naturalWidth) {
      const t = reduced ? 0 : time
      const size = 38 * unit
      const x = W * .895 + Math.sin(.47 * t) * 9 * unit
      const y = headerY + (duel ? 55 : 30) * unit + Math.sin(.74 * t) * 6 * unit
      ctx.save()
      ctx.translate(x,y)
      ellipse(ctx,2*unit,8*unit,size*.38,size*.23,'#07648443',-.37)
      for(let i=0;i<2;i++){
        const period=(.53*t+.5*i)%1
        ring(ctx,0,6*unit,size*(.34+period*.45),.63,
          'rgba(242,255,248,'+(.68*(1-period))+')',1.55*unit)
      }
      ctx.rotate(Math.sin(t*1.59)*.11)
      ctx.drawImage(duck,-size*.5,-size*.5+Math.sin(2*t)*unit,size,size)
      ctx.restore()
    }
    if (reduced) return
    for (const [x,y,p,r] of glitter) {
      const glow = Math.sin(time * (1.64 + r * .12) + p)
      if (glow > .73) star(x + unit*3*Math.sin(p+time),y,r * unit * (glow - .73) / .27,'#f4ffffb0')
    }
    for (const [x,y,p,sp] of foam) {
      const q = time*sp+p, width = (Math.sin(q) + 1) * 6 * unit
      ellipse(ctx, x + Math.cos(q)*12, y + Math.sin(q)*1.3, width, width * .095, '#c5fff358', -.075)
    }
  }
  function flag(g,x,y,scale,small=false) {
    g.save()
    g.translate(x,y)
    g.scale(scale,scale)
    const t = reduced || small ? 0 : time
    const wind = .044 * Math.sin(t * 3.57)
    // Candy-striped pin, gold finial and two fluttering fabric panels.
    stroke(g, [[.022,.049],[.022,-1.57]],'#2142447a',.092)
    stroke(g, [[0,.02],[0,-1.55]], '#fffcf0',.072)
    for (let i=0; i<3; i++) stroke(g,[[0,-.09-.31*i],[0,-.212-.31*i]], '#fc523e',.076)
    g.beginPath()
    g.moveTo(.015,-1.506)
    g.bezierCurveTo(.35,-1.615+wind,.89,-1.324-wind,1.13,-1.348+wind)
    g.quadraticCurveTo(1.17,-1.341+wind,1.12,-1.295+wind)
    g.bezierCurveTo(.74,-1.122-wind,.54,-.822+wind,.015,-.847)
    g.closePath()
    const grad=g.createLinearGradient(0,0,1.12,0)
    grad.addColorStop(0,'#ff5b34');grad.addColorStop(.46,'#f71924')
    grad.addColorStop(.66,'#f83726');grad.addColorStop(.92,'#de1b28')
    g.fillStyle=grad;g.fill()
    g.strokeStyle='#ca2d2780';g.lineWidth=.018;g.stroke()
    if (!small) {
      g.fillStyle='#fff4dc'
      g.beginPath()
      g.moveTo(.04,-1.49)
      g.quadraticCurveTo(.20,-1.52,.32,-1.47+wind)
      g.lineTo(.32,-.94+wind)
      g.quadraticCurveTo(.18,-.88,.04,-.89)
      g.fill()
    }
    ellipse(g,0,-1.56,.086,.083,'#bf681b')
    ellipse(g,-.012,-1.58,.074,.068,'#ffcd37')
    ellipse(g,-.024,-1.603,.029,.021,'#fffbe4')
    g.restore()
  }

  function drawBall(b = ball, seat = actor) {
    const active = b === ball
    if ((mode === 'end' && lastHole?.made) || (b.sunk && (!active || mode === 'rest'))) return
    const p = active && mode === 'sunk' && lastHole?.made ? clamp((time - sunkAt) * 5, 0, 1) : 0
    if (p === 1) return
    const [x,y] = project(mix(b.x,course.cup[0],p),mix(b.y,course.cup[1],p),R*(1-p))
    const r = R * s * (1-p)
    if (active && mode === 'rest' && !input && !keyAiming && canPutt()) {
      const fade = reduced ? .6 : (.83 * time) % 1
      ring(ctx,x,y+r*.41,r * (1.58 + fade * 1.4), camera.k,'rgba(255,255,255,' + (.69*(1-fade)) + ')',2*unit)
      ring(ctx,x,y+r*.41,r * 1.5,camera.k,'#fffef5d0',1.45*unit)
    }
    const shadow = radial(ctx,x+r*.25,y+r*.62,r*1.55,[[0,'#174537b0'],[.63,'#17453743'],[1,'#17453700']])
    ellipse(ctx,x+r*.25,y+r*.62,r*1.5,r*1.15,shadow)
    sphere(x,y,r,seat,b.distance || 0)
  }
  function sphere(x,y,r,seat,distance) {
    const shine = radial(ctx,x-.31*r,y-.53*r,r*1.58,seat === 2 ?
      [[0,'#fff0e4'],[.39,'#ff7e65'],[.66,'#ff453b'],[.89,'#d5263f'],[1,'#9e1940']] :
      [[0,'#fff'],[.45,'#fffeef'],[.76,'#e2edf4'],[.94,'#a8c0d9'],[1,'#7799ab']])
    ellipse(ctx,x,y,r,r,shine)
    ring(ctx,x,y,r,1,'#2a6b6a4a',.7*unit)
    // Surface dimples roll across the lit hemisphere at the actual ball speed.
    for (let row=-2; row<=2; row++) {
      for (let j=0;j<10;j++) {
        const a = j*twoPi/10 + row*.27 + distance/R
        const h = Math.sin(row*.45), k = Math.cos(row*.45)
        if (Math.cos(a)<0) continue
        const u = Math.sin(a)*k
        const dx = x+r*(h*.84+u*.54),dy = y+r*(u*.84-h*.54)
        ellipse(ctx,dx,dy,r*.079,r*.055,'#7097b534',-.2)
      }
    }
    ellipse(ctx,x-.32*r,y-.44*r,.29*r,.16*r,'#ffffffa1',-.48)
  }


  function path() {
    if (mode === 'flight') {
      const n = trail.length
      for (let i = 0; i < n; i++) {
        const a = (i+1)/n
        ellipse(ctx, ...project(...trail[i],R), R*s*.67*a, R*s*.67*a, 'rgba(255,254,235,'+(.26*a)+')')
      }
      return
    }
    if (mode !== 'rest' || !canPutt()) return
    if (!input && !keyAiming) {
      if (duel || strokes || level) return
      for (let i=0;i<8;i++) {
        const pulse = reduced ? 0 : (time*.7)%1
        const d = .68 + (i+pulse)*.26
        const [x,y] = project(ball.x + Math.cos(aim)*d, ball.y + Math.sin(aim)*d)
        const r = (.071 - .003 * i) * s
        ellipse(ctx,x,y+1,r,r*camera.k,'#4ea61f98')
        ellipse(ctx,x,y,r,r*camera.k,'rgba(255,255,250,'+(1-i*.1)+')')
      }
      return
    }
    const pred = Putting.predict(table,ball,aim,power)
    for (const p of pred.dots) {
      const [x,y] = project(...p)
      ellipse(ctx,x+.4,y+.9,s*.057,s*.049,'#065744b0')
      ellipse(ctx,x,y,s*.054,s*.046,pred.sunk?'#fff686':'#fff')
    }
    for (const p of pred.banks) {
      const [x,y] = project(...p)
      ring(ctx,x,y,.135*s,camera.k,ink,1.35*unit)
      ellipse(ctx,x,y,.108*s,.108*s*camera.k,'#ffe347')
    }
    const target = pred.sunk ? course.cup : [pred.x,pred.y]
    const [x,y] = project(...target)
    const radius = pred.sunk ? s*.443 : s*R
    ring(ctx,x,y,radius,camera.k,'#095944b0',4*unit)
    ring(ctx,x,y,radius,camera.k,pred.sunk?'#ffeb21':'#fff',2.3*unit)
    if (pred.sunk) {
      const p = (time*1.9)%1
      if (!reduced) ring(ctx,x,y,radius*(1.1+.59*p),camera.k,'rgba(255,240,60,'+(1-p)+')',2*unit)
    } else ellipse(ctx,x,y,radius*.68,radius*.68*camera.k,'#fffbf4a0')
    const start = project(ball.x,ball.y,R)
    ring(ctx,...start,.34*s,1,'#004d5e77',3.6*unit)
    ctx.beginPath()
    ctx.arc(...start,.34*s,-Math.PI/2, -Math.PI/2 + twoPi*power/Putting.maximum)
    ctx.strokeStyle=power > 11 ? '#ff673c' : '#fff235'
    ctx.lineWidth=3.3*unit
    ctx.lineCap='round'
    ctx.stroke()
  }
  function decorate() {
    for (const p of sparks) {
      const a = clamp((p.end-time)/p.life,0,1)
      ctx.save()
      ctx.translate(p.x,p.y)
      ctx.rotate((time*p.spin)%twoPi)
      ctx.globalAlpha = clamp(a*3,0,1)
      if (p.confetti) {
        ctx.scale(Math.cos(time*p.spin*.74),1)
        pill(ctx,-3.7*unit,-1.65*unit,7.4*unit,3.3*unit,p.color,unit)
      } else {
        ellipse(ctx,0,0,(1.2+a*1.7)*unit,1.25*unit,p.color)
      }
      ctx.restore()
    }
  }
  function burst(x,y,confetti,count) {
    if (reduced) return
    const start=project(x,y)
    for (let i=0;i<count;i++) {
      const a = Math.random()*twoPi, life = (.47 + Math.random()*.55) * (confetti ? 1.22 : .34)
      const v = (57+Math.random()*133)*unit
      sparks.push({x:start[0],y:start[1], vx: Math.cos(a)*v, vy:Math.sin(a)*v - (confetti?137:24)*unit,
        color:confetti ? kit[i%kit.length] : '#fffbd4', confetti, life, end:time+life, spin:Math.random()*18-9})
    }
  }

  function player(seat) {
    return match.seat === seat ? 'You' : match.seat ? 'Friend' : 'Player ' + seat
  }
  function shotNumber() {
    const {strokes, limit} = match.state
    return replay ? replay.stroke : Math.min(limit, strokes[actor-1] + (match.turn ? 1 : 0))
  }
  function turnHeader() {
    const u = unit, x = W / 2, y = headerY
    const {hole, holes, points, limit} = match.state
    ctx.save()
    ctx.shadowColor='#006f9170';ctx.shadowBlur=9*dpr*u;ctx.shadowOffsetY=3.5*dpr*u
    pill(ctx,x-160*u,y-27*u,320*u,54*u,paper)
    ctx.restore()
    for (const seat of [1, 2]) {
      const mid = x + (seat === 1 ? -104 : 104) * u
      if (seat === actor && (replay || match.turn)) {
        pill(ctx,mid-52*u,y-23*u,104*u,46*u,seat === 1 ? '#c8f1f5' : '#ffe1d3')
      }
      sphere(mid-32*u,y,9.5*u,seat,0)
      label(player(seat),mid+12*u,y-8*u,14*u)
      const before = mode === 'flight' && replay?.won === seat ? 1 : 0
      const won = points[seat-1] - before
      label(won + (won === 1 ? ' hole' : ' holes'),mid+12*u,y+9*u,12*u,'#296174',750)
    }
    flag(ctx,x-23*u,y-.5*u,u*9.5,true)
    label(((replay?.hole ?? hole)+1) + ' / ' + holes.length,x+7*u,y-8*u,14.6*u)
    label(!match.turn && !replay ? 'Final' : 'Putt '+shotNumber()+'/'+(replay?.limit ?? limit),x,y+9*u,12*u,'#296174',750)
  }
  function turnHint() {
    const {last, limit} = match.state
    if (replay && mode === 'flight') return replay.seat === match.seat ? 'Your putt' : player(replay.seat) + '’s putt'
    if (pending) return 'Sending putt…'
    if (last?.won != null && (replay || time < tipUntil || !match.turn)) {
      if (last.won === 0) return 'Hole tied'
      const closest = !last.balls.some(b => b.sunk)
      return player(last.won) + ' won the hole' + (closest ? ' · Closest to the cup' : '!')
    }
    if (last?.seat === 1 && last.balls[0].sunk) {
      if (match.seat === 2) return 'Sink this to tie the hole'
      return player(1) + (last.stroke === 1 ? ' got a hole in one!' : ' sank it in ' + last.stroke)
    }
    if (shotNumber() === limit) return 'Final putt · Closest to the cup wins'
    if (reduced && last && time < tipUntil) {
      const b = last.balls[last.seat-1]
      const d = Math.hypot(b.x-course.cup[0], b.y-course.cup[1]).toFixed(1)
      return player(last.seat) + ' finished ' + d + ' m from the cup'
    }
    if (!canPutt()) return 'Fewer putts win the hole'
    if (!strokes) return 'Tap a spot or hold to aim'
    return course.title + '  ·  ' + Math.hypot(ball.x-course.cup[0], ball.y-course.cup[1]).toFixed(1) + ' m to cup'
  }
  function hud() {
    const u = unit
    if (duel) turnHeader()
    else soloHeader()
    if (mode === 'end') return
    const rightPad = duel ? 0 : Math.min(64,W*.19)
    const center=Math.min(W*.5, W-rightPad-115*u)
    if (input || keyAiming) {
      pill(ctx, center-106*u, hintY-17*u,212*u,34*u,'#073b4be8')
      const p = power / Putting.maximum
      label('Power',center-72*u,hintY,13*u,paper)
      pill(ctx,center-41*u,hintY-4*u,108*u,8*u,'#ffffff34')
      pill(ctx,center-41*u,hintY-4*u,Math.max(3,108*p)*u,8*u,p>.74?'#ff8c47':'#ffe551')
      label(Math.round(100*p)+'%',center+85*u,hintY,11*u,paper,800)
    } else if (duel || mode === 'rest') {
      const defaultTip = !strokes && (level===0 || time<tipUntil)
      const text = duel ? turnHint() : time<tipUntil && tip ? tip : defaultTip ? hints[level] : course.title + '   ·   ' + score.toLocaleString() + ' pts'
      ctx.font = '800 '+(13.8*u)+'px '+face
      const width = Math.min(W-rightPad-8, ctx.measureText(text).width+34*u)
      const mid=Math.min(W/2,W-rightPad-width/2)
      pill(ctx,mid-width/2,hintY-16.5*u,width,33*u,'#073949d8')
      const size = Math.min(13.8*u, (width-18) * 13.8*u/ctx.measureText(text).width)
      label(text,mid,hintY-.1*u,size,paper,800)
    }
  }
  function soloHeader() {
    const u = unit, x = W*.5, y = headerY, hw = 236*u, hh = 39*u
    ctx.save()
    ctx.shadowColor='#006f9170'; ctx.shadowBlur=9*dpr*u; ctx.shadowOffsetY=3.5*dpr*u
    pill(ctx,x-hw/2,y-hh/2,hw,hh,paper)
    ctx.restore()
    flag(ctx,x-98*u,y+9*u,u*11.5,true)
    label((level+1)+' / '+COURSES.length, x-61*u, y, 15.2*u)
    stroke(ctx,[[x-30*u,y-8*u],[x-30*u,y+8*u]], '#c9ded4',1.3*u)
    label('Par '+course.par, x+0*u,y,14.4*u)
    stroke(ctx,[[x+30*u,y-8*u],[x+30*u,y+8*u]], '#c9ded4',1.3*u)
    label(strokes + (strokes === 1 ? ' shot' : ' shots'),x+71*u,y,14.4*u,strokes>course.par? '#ca4528':ink)
    if (mode === 'sunk' && lastHole) {
      const f = reduced ? 1 : clamp((time - sunkAt)*7,0,1)
      ctx.save()
      ctx.translate(cx-6*u,cy)
      const zoom=.9+.1*f
      ctx.scale(zoom,zoom)
      ctx.globalAlpha=f
      pill(ctx,-108*u,-41*u,216*u,80*u,'#083d4df2',20*u)
      label(lastHole.name,0,-12*u,23*u,'#fff7b8',950)
      const note = level+1===COURSES.length ? 'Round complete' : 'On to the next hole'
      label(lastHole.plus ? '+'+lastHole.plus+' points' : note,0,14.5*u,15*u,paper,750)
      ctx.restore()
    }
    if (mode === 'end') {
      ctx.fillStyle='#0031406a';ctx.fillRect(0,0,W,H)
      const w=Math.min(264*u,W-78), h=225*u
      const ox=W*.5, oy=H*.5-17
      pill(ctx,ox-w/2,oy-h/2,w,h,'#083a4aee',24*u)
      label('COURSE COMPLETE',ox,oy-80*u,13*u,'#a2ffc8',900)
      label(score.toLocaleString(),ox,oy-36*u,46*u,paper,950)
      label('9 holes · '+total+' shots',ox,oy+1*u,15*u,paper,750)
      label('Best this session  '+roundBest.toLocaleString(),ox,oy+24*u,12*u,'#9bdfdc',650)
      retry.style.top = (oy + 45*u) + 'px'
    }
  }
  function draw() {
    if (!course || !W || !H) return
    ctx.clearRect(0,0,W,H)
    water()
    const [x,y] = project(...course.cup)
    if (duel) {
      const other = (replay || match.state).balls[2-actor]
      ctx.save()
      if (input || keyAiming) ctx.globalAlpha = .6
      drawBall(other, 3-actor)
      ctx.restore()
    }
    path()
    flag(ctx,x,y,s*.97)
    drawBall()
    decorate()
    hud()
  }

  // Purely local golf sound effects, started only on user input.
  function unlockAudio() {
    if (muted) return
    try {
      if (!sound) {
        const Audio = window.AudioContext || window.webkitAudioContext
        if (!Audio) return
        sound = new Audio()
        master=sound.createGain()
        master.gain.value = .44
        master.connect(sound.destination)
      }
      if (sound.state === 'suspended') sound.resume().catch(()=>{})
    } catch { sound = null }
  }
  function effect(from,to,length,loudness,offset=0) {
    if (muted || !sound || !master || sound.state !== 'running') return
    const at=sound.currentTime+offset
    const o=sound.createOscillator(),gain=sound.createGain()
    o.frequency.setValueAtTime(from,at)
    o.frequency.exponentialRampToValueAtTime(to,at+length)
    gain.gain.setValueAtTime(.0001,at)
    gain.gain.exponentialRampToValueAtTime(Math.max(.001,loudness),at+.003)
    gain.gain.exponentialRampToValueAtTime(.0001,at+length)
    o.connect(gain);gain.connect(master)
    o.start(at);o.stop(at+length+.01)
  }

  function defaultAim() {
    const dx=course.cup[0]-ball.x,dy=course.cup[1]-ball.y
    aim=Math.atan2(dy,dx)
    power=Math.min(Putting.maximum,Math.hypot(dx,dy))
  }
  function initHole(i) {
    level=i
    course=COURSES[level]
    camera=course.camera
    table=Putting.boundaries(course)
    mode='rest'; strokes=0; trail=[]; sparks=[]; input=null; keyAiming=false
    tip='';tipUntil=time+4.5; next=null; lastHole=null
    ball=Putting.shoot(...course.tee,0,0)
    defaultAim()
    // Discard decoded boards as we leave them to keep phone memory bounded.
    const following = duel ? match.state.holes[(replay?.hole ?? match.state.hole)+1] : i+1
    cards.forEach((art,n) => {
      if (art && n !== i && n !== following) {
        art.onload=null
        cards[n]=null
      }
    })
    loadCard(i)
    resize()
    if (!duel) live.textContent='Hole '+(i+1)+' of '+COURSES.length+'. '+course.title+'. Par '+course.par+'.'
    // Preload only one small adjacent island, never all nine on the first frame.
    if (i>0 && following !== undefined) loadCard(following)
  }

  function turnStatus() {
    const ready = canPutt()
    play.style.cursor = ready ? 'crosshair' : 'default'
    play.setAttribute('aria-disabled', String(!ready))
    if (!match) return
    const {hole, holes, points} = match.state
    const hint = 'Hole ' + ((replay?.hole ?? hole)+1) + ' of ' + holes.length + '. ' + course.title + '. '
    live.textContent = hint + player(1) + ' ' + points[0] + ', ' + player(2) + ' ' + points[1] + '. ' +
      (ready ? 'Your putt. ' : '') + turnHint()
  }
  function showTurn(shot = null) {
    const {holes, hole, balls, turn} = match.state
    replay = shot
    actor = shot?.seat || turn || match.seat || 1
    const island = holes[shot?.hole ?? hole]
    if (!course || island !== level) initHole(island)
    input=null;keyAiming=false;trail=[];next=null;lastHole=null
    mode='rest';tipUntil=time+2.8
    strokes = shot?.stroke ?? match.state.strokes[actor-1]
    ball = {...(shot?.from ?? balls[actor-1]), distance: 0}
    if (shot) {
      aim=shot.angle;power=shot.power
      launch()
    } else defaultAim()
    turnStatus()
  }
  function receiveTurn(update) {
    const incoming = update.match
    if (!incoming?.state || !Number.isSafeInteger(incoming.revision) ||
        incoming.revision < (match?.revision ?? 0) || typeof update.pending !== 'boolean') return
    const changed = incoming.revision !== match?.revision
    if (!changed && incoming.seat === match.seat && incoming.joined === match.joined && pending === update.pending) return
    match = incoming
    pending = update.pending
    // Only a new revision can start a replay. Polling and a friend joining
    // while a putt is being lined up must leave the aim and charge untouched.
    if (changed) {
      sparks=[]
      showTurn(reduced ? null : match.state.last)
    } else {
      if (!canPutt() && (input || keyAiming)) cancel()
      turnStatus()
    }
    draw()
    wake()
  }
  function finishPutt() {
    // Snap to the server's resting point, including on different JS engines.
    const end = replay.balls[actor-1]
    ball = {...end, distance:ball.distance}
    if (!end.sunk && replay.won === null) return showTurn()
    mode='sunk';sunkAt=time;trail=[]
    lastHole={made:end.sunk}
    if (end.sunk) celebrate()
    next=time+.78
    turnStatus()
  }

  function restart() {
    if (duel) return
    score=0; total=0; runStarted=false;retry.hidden=true
    accumulated=0
    initHole(0)
    wake()
  }
  function fire() {
    if (mode !== 'rest' || paused || document.hidden || !canPutt()) return
    input=null;keyAiming=false
    if (duel) {
      const angle = Math.abs(aim) <= Math.PI ? aim : Math.atan2(Math.sin(aim), Math.cos(aim))
      pending=true
      send('move',{revision:match.revision,move:{angle,power:clamp(power,.24,Putting.maximum)}})
      turnStatus()
      draw()
      return
    }
    if (!runStarted) {
      runStarted=true;send('play');loadCard(1)
    }
    strokes++;total++
    launch()
    live.textContent='Shot '+strokes+'.'
    wake()
  }
  function launch() {
    ball=Putting.shoot(ball.x,ball.y,aim,power)
    flightFrames=0
    mode='flight';accumulated=0;trail=[]
    effect(742,176,.14,.5)
    effect(1540,718,.055,.28)
    burst(ball.x,ball.y,false,4)
  }
  function celebrate() {
    burst(...course.cup,true,55)
    effect(527,221,.16,.55)
    effect(262,870,.16,.25,.085)
    effect(1630,1270,.31,.15,.105)
  }
  function endHole(made) {
    const diff=course.par-strokes
    const name= !made ? 'Stroke limit' : strokes===1 ? 'Hole in one!' : diff>=2?'Eagle!':diff===1?'Birdie!':diff===0?'Par!':diff===-1?'Bogey':'In the cup!'
    const plus = made ? Math.max(20,100 + diff*24 + (strokes===1?36:0)) : 0
    score+=plus
    mode='sunk';sunkAt=time;trail=[]
    lastHole={made,name,plus}
    if (made) {
      celebrate()
    } else {
      effect(186,106,.15,.36)
    }
    live.textContent=name+'. '+plus+' points.'
    if (level+1===COURSES.length) {
      roundBest = Math.max(roundBest, score)
      send('score',{score})
    }
    next = time + (reduced ? .88 : 1.26)
  }
  function fixed() {
    if (mode !== 'flight') return
    Putting.advance(table,ball)
    if (ball.impact>1 && time-lastClack > .046) {
      lastClack=time
      effect(386 + 10*ball.impact, 165, .1, Math.min(.5,ball.impact*.045))
      burst(ball.x,ball.y,false,Math.min(9,Math.ceil(ball.impact)))
    }
    if (duel) {
      if (!ball.speed || ++flightFrames >= 500) finishPutt()
      return
    }
    if (ball.sunk) return endHole(true)
    if (!ball.speed) {
      if (strokes >= course.par+5) return endHole(false)
      mode='rest'
      trail=[];tip='';tipUntil=0
      defaultAim()
      const [cx0,cy0] = project(...course.cup)
      const [bx,by] = project(ball.x, ball.y)
      live.textContent = 'At rest. Cup is '+ (cy0 < by ? 'above' : 'below') + ' and to the '+(cx0<bx?'left.':'right.')
    }
  }
  function charge() {
    if (!input) return
    const age=Math.max(0,time-input.at-.22)
    // A tap rolls to the target point. Holding sweeps through the full range
    // and shows an accurate landing preview, including each rebound.
    const min=.24, range=Putting.maximum-min
    const q=((input.d-min)/range+age*.76)%2
    power=min+range*(1-Math.abs(1-q))
  }
  function tick(dt) {
    time+=dt
    if (mode === 'rest') charge()
    if (mode === 'flight') {
      if (!reduced) {
        trail.push([ball.x,ball.y])
        if (trail.length>10) trail.shift()
      }
      accumulated += dt * (duel ? 1.4 : 1)
      while (accumulated >= Putting.step) {
        accumulated -= Putting.step
        fixed()
      }
    }
    if (sparks.length) {
      sparks=sparks.filter(p=>p.end>time)
      for (const p of sparks) { p.x+=p.vx*dt; p.y+=p.vy*dt;p.vy+=dt*525*unit }
    }
    if (mode==='sunk' && time>=next) {
      if (duel) return showTurn()
      if (level+1 < COURSES.length) initHole(level+1)
      else {
        mode='end'
        retry.hidden=false
        live.textContent='Course complete. '+score+' points in '+total+' shots. Play again or swipe to the next game.'
      }
    }
  }
  function loop(now) {
    frame=0
    if (paused||document.hidden) return
    const refresh = mode==='rest' && !input && !keyAiming && !sparks.length ? 1000/30 : 0
    if (now-stamp > refresh-.45) {
      const dt = stamp ? clamp((now-stamp)/1000,0,.08) : 0
      stamp=now
      tick(dt)
      draw()
    }
    if (mode!=='end' && !(reduced && mode==='rest' && !input && !sparks.length && time>tipUntil)) frame=requestAnimationFrame(loop)
  }
  function wake() {
    if (course && !frame && !paused && !document.hidden) {
      stamp=0
      frame=requestAnimationFrame(loop)
    }
  }


  function choose(x,y) {
    const [px,py] = unproject(x,y)
    const [gx,gy] = project(...course.cup)
    const snap = Math.hypot(x-gx,y-gy) < Math.min(21*unit,s*.5)
      || (x>gx-.19*s && x<gx+1.15*s && y<gy-.78*s && y>gy-1.76*s)
      || (Math.abs(gx-x)<s*.22 && y<gy && y>gy-1.68*s)
    const dx= (snap?course.cup[0]:px)-ball.x,dy=(snap?course.cup[1]:py)-ball.y
    let d= Math.hypot(dx,dy)
    if (d < .29) {
      defaultAim()
      d=power
    } else aim=Math.atan2(dy,dx)
    input.d=clamp(d,.24,Putting.maximum)
    charge()
  }
  function cancel() {
    input=null;keyAiming=false
    if (mode==='rest' && ball) defaultAim()
    draw()
  }
  function movingOut(e) {
    if(duel || input.adjusting || window.SlopFeed?.owns?.(e.pointerId)){
      input.adjusting=true
      return false
    }
    const dx = e.clientX - input.x, dy = e.clientY - input.y
    return Math.abs(dy)>34 && Math.abs(dy)>Math.abs(dx)*1.13
  }
  play.addEventListener('pointerdown',e=>{
    if (e.button!==0 || !e.isPrimary || mode!=='rest' || input || paused || document.hidden || !canPutt()) return
    if (duel) window.SlopFeed?.claim?.(e.pointerId)
    unlockAudio()
    play.setPointerCapture(e.pointerId)
    input={id:e.pointerId,x:e.clientX,y:e.clientY,at:time,d:power}
    keyAiming=false
    choose(e.clientX,e.clientY)
    draw()
    wake()
  })
  play.addEventListener('pointermove',e=>{
    if (!input || input.id!==e.pointerId) return
    if (movingOut(e)) return cancel()
    choose(e.clientX,e.clientY)
  })
  play.addEventListener('pointerup',e=>{
    if (!input || input.id!==e.pointerId) return
    if (movingOut(e)) return cancel()
    choose(e.clientX,e.clientY)
    fire()
  })
  for (const type of ['pointercancel','lostpointercapture']) {
    play.addEventListener(type,e=>{ if (input?.id===e.pointerId) cancel() })
  }
  play.addEventListener('contextmenu',e=>e.preventDefault())
  const activation=k=>k==='Space'|| k==='Enter'
  window.addEventListener('keydown',e=>{
    if (paused || e.ctrlKey || e.metaKey || e.altKey || document.hidden || !canPutt()) return
    if (e.code==='Escape' || e.code==='KeyC') { if (input || keyAiming) cancel(); return }
    if (mode==='end' && activation(e.code)) {
      e.preventDefault()
      if (!e.repeat) restart()
      return
    }
    if (mode!=='rest' || (input && input.id!=='key')) return
    const turn = ['ArrowLeft','KeyA','a'].includes(e.code) ? 1 : ['ArrowRight','KeyD','d'].includes(e.code) ? -1 : 0
    if (turn) {
      e.preventDefault()
      aim+=turn*(e.shiftKey ? .009 : .046)
      keyAiming=true
      if (!input) {tip='Hold Space for power';tipUntil=time+4}
    } else if (activation(e.code)) {
      e.preventDefault()
      if (e.repeat || input) return
      unlockAudio()
      input={id:'key',code:e.code,at:time,d:power}
      keyAiming=true
    } else return
    draw()
    wake()
  })
  window.addEventListener('keyup',e=>{
    if (input?.id==='key' && e.code===input.code) {
      e.preventDefault()
      fire()
    }
  })
  function synchronize() {
    const inactive = paused || document.hidden
    if (master) master.gain.value = inactive || muted ? 0 : .44
    if (inactive) {
      if (frame) cancelAnimationFrame(frame)
      frame=0
      cancel()
    } else wake()
  }
  window.addEventListener('message',e=>{
    if (e.source!==window.parent || (duel && e.origin!==host) || !e.data || typeof e.data!=='object') return
    const m=e.data
    if (duel && m.type==='slop:turn') receiveTurn(m)
    if (m.type==='slop:pause' && typeof m.paused==='boolean') {paused=m.paused;synchronize()}
    if (m.type==='slop:mute' && typeof m.muted==='boolean') {muted=m.muted;synchronize()}
    if (!duel && m.type==='slop:restart') restart()
  })
  document.addEventListener('visibilitychange',synchronize)
  window.addEventListener('blur',()=>{if(input || keyAiming) cancel()})
  window.addEventListener('resize',()=>{cancel();resize();wake()})
  if (duel) turnStatus()
  else {
    retry.addEventListener('click',()=>{restart();play.focus({preventScroll:true})})
    restart()
  }
  send('ready')
})()
