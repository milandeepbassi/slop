// Tide charts. Run times and coordinates use integer units in the recipe.
function random(seed) {
  let n = seed >>> 0
  return m => {
    n = n + 0x9e3779b9 | 0
    let a = Math.imul(n ^ n >>> 16, 0x21f0aaad)
    a = Math.imul(a ^ a >>> 15, 0x735a2d97)
    return Math.floor(((a ^ a >>> 15) >>> 0) * (m / 4294967296))
  }
}

const places = [
  'Calico','Pelican','Lemon','Otter','Seafoam','Tangerine','Pearl','Marlin',
  'Clover','Kelp','Poppy','Orca','Coconut','Mango','Coral','Seaberry',
  'Opal','Ginger','Amber','Gull','Sparrow','Echo','Peach','Willow',
  'Ribbon','Tern','Dolphin','Lilac','Osprey','Maple','Cinnamon','Aster',
  'Jade','Turtle','Plover','Anemone','Starfish','Plum','Honey','Juniper'
]
const legends = [
  [
    ['Bay Rescue','Isle SOS','Cape Patrol'],
    ['Freight','Salvage Co.','Cargo Run'],
    ['Strait Dash','Gate Rally','Reef Sprint']
  ],
  [
    ['Marina','Harbor Jam','Dock Shuffle'],
    ['Ferry Shift','Water Taxi','Red Express'],
    ['Quay Keys','Port Locks','Lock & Launch']
  ],
  [
    ['Fish Feast','Bay Buffet','Wing & Fin'],
    ['Ring Dive','Bubble Glide','Hoop Plunge'],
    ['Deep Treasures','Shell Diver','Diving Club']
  ]
]
const orders = [
  [
    'Rescue sailors in life rings and reach the lighthouse. Three crashes sink the tug.',
    'Haul cargo to the lighthouse. Gold crates count double. Watch for reefs and sea mines.',
    'Pass between the racing flags. Aim for the middle to score a perfect gate.'
  ], [
    'Clear three crowded harbors before time runs out. Boats only sail straight ahead.',
    'Free the red ferries in three harbors. Each launch uses a move, so plan ahead.',
    'Send out the key boats to free the chained fleet. Empty three harbors before time runs out.'
  ], [
    'Feed a hungry puffin. Dive through schools of fish and dodge the jellyfish.',
    'Swim through underwater hoops. Chain perfect dives and dodge the jellyfish.',
    'Snatch a pearl, then surface to bank it. Carry one at a time and avoid jellyfish.'
  ]
]
const controls = [
  'Drag sideways or use the arrow keys to steer. Tap a spot to steer there. Avoid rocks and mines.',
  'Tap a boat to send it straight out along its arrow. Clear other boats from its path first.',
  'Hold the screen or Space to dive. Release to rise. Tap for a short dip.'
]
const tints = [
  ['#177ca9','#175588','#007c83','#345486'],
  ['#057f85','#2280a6','#0d7b90','#345783'],
  ['#5d439b','#264b95','#007894','#423384']
]

function chart(seed) {
  const r = random(seed)
  const mode = r(3), rule = r(3), sky = r(4), level = r(3)
  const title = places[r(places.length)] + ' ' + legends[mode][rule][r(3)]
  return { seed: seed >>> 0, mode, rule, sky, level, title }
}
export function describe(seed) {
  const {mode,rule,sky,title} = chart(seed)
  return {
    title, description:orders[mode][rule], controls:controls[mode],
    action:['Drag to steer','Tap to launch','Hold to dive'][mode],
    input:['arrows','point','hold'][mode],
    category:[rule === 2 ? 'Racing' : 'Arcade','Puzzle','Action'][mode],
    color:tints[mode][sky], cover:mode
  }
}

// A row is crossed at t. x is the exact intercept, including any drift.
// The entire safe corridor can be followed without hitting a hazard.
function passage({rule,level}, r) {
  const rows = []
  const count = 20 + 2 * level + r(5)
  const layout = r(3)
  let t = 1200, x = r(2) ? -250 : 250, value = 0
  for (let i = 0; i < count; ++i) {
    if (i) {
      const leg = layout === 0 ? 2 : layout === 1 ? 4 : 1 + r(4)
      const side = Math.floor(i / leg) % 2 ? -1 : 1
      const dest = side * (140 + r(rule === 2 ? 490 : 635))
      x += Math.max(-895, Math.min(895, dest - x))
    }
    const drift = rule === 0 && i > 1 ? 30 * (r(7) - 3) : 0
    const points = rule === 1 && i && (r(4) === 0 || i === 2 || i === count-2) ? 2 : 1
    value += points
    const hazards = []
    for (const dir of [-1,1]) {
      if (!i || i < 3 && dir * x > 0) continue
      const hx = x + dir * ((rule === 2 ? 655 : 535) + r(151))
      if (Math.abs(hx) > 1000) continue
      const mine = i > 3 && r(5) < level + 1
      hazards.push({x:hx, kind:mine ? 1 : 0, drift:mine ? r(171) - 85 : 0})
      if (dir * hx < 320 && i > 6 && r(4) <= level) {
        hazards.push({x:hx + 588 * dir, kind:0, drift:0})
      }
    }
    const current = i > 2 && r(6) < 1 + level ? (r(2) ? -1 : 1) : 0
    rows.push({t,x,points,drift,current,hazards})
    t += 1680 + r(395) - 89 * level - Math.floor(i * 13)
  }
  const goal = Math.ceil(value * ((rule === 2 ? 67 : 56) + 4 * level) / 100)
  return {rows, goal, end:t + 850, layout}
}

const dx = [0,1,0,-1], dy = [-1,0,1,0]
// Install ships from last departure to first. New ships can obstruct previous
// ones, but their own course must be clear. This gives a solution by construction.
function harbor(cols, rows, size, rule, r) {
  const boats = [], cells = Array(cols * rows).fill(-1), lanes = Array(cols * rows).fill(0)
  const inside = (x,y) => x >= 0 && x < cols && y >= 0 && y < rows
  for (let i = 0; i < size; ++i) {
    let best = -1, pick
    for (let j = 0; j < 53; ++j) {
      const d = r(4), u = dx[d], v = dy[d], n = r(6) === 0 ? 3 : 2
      const x = r(cols), y = r(rows)
      if (!inside(x - (n-1)*u,y - (n-1)*v)) continue
      let rank = r(92), k = 1 - n
      for (; inside(x + k*u,y + k*v); ++k) {
        const cell = x + k*u + cols * (y + k*v)
        if (cells[cell] !== -1) break
        if (k <= 0) rank += 51 * Math.min(2,lanes[cell])
        else rank += i < size / 2 ? 17 : 5
      }
      if (inside(x + k*u,y + k*v) || rank <= best) continue
      best = rank
      pick = {x,y,d,n,paint:r(6),role:0}
    }
    if (!pick) break
    const {x,y,d,n} = pick
    for (let k = 1 - n; inside(x + k*dx[d],y + k*dy[d]); ++k) {
      const cell = x + k*dx[d] + cols * (y + k*dy[d])
      if (k > 0) lanes[cell]++
      else cells[cell] = i
    }
    boats.push(pick)
  }
  // A run of rejected candidates must never leave too few ships to assign
  // keys or ferries. This all-clear template is also a valid reverse layout.
  if (boats.length < 5) {
    boats.length = 0
    cells.fill(-1)
    for (let x = 0; x < cols; ++x) {
      boats.push({x,y:1,d:0,n:2,paint:r(6),role:0})
      cells[x+cols] = cells[x+2*cols] = x
    }
  }
  const total = boats.length
  let goal = total, moves = total
  if (rule === 1) {
    goal = Math.max(1,Math.min(4,Math.floor(total / 3)))
    const needed = new Set()
    for (let i = 0; i < goal; ++i) {
      const at = i * 2 + r(2)
      boats[at].role = 1
      needed.add(at)
    }
    // Transitive closure of the ferries' exit paths is the minimum move count.
    for (const index of needed) {
      const {x,y,d} = boats[index]
      for (let k = 1; inside(x + k*dx[d], y + k*dy[d]); ++k) {
        const q = cells[x + k*dx[d] + cols * (y + k*dy[d])]
        if (q >= 0) needed.add(q)
      }
    }
    moves = Math.min(total,needed.size + 1)
  } else if (rule === 2) {
    const count = total >= 9 ? 2 : 1
    for (let i = 0; i < count; ++i) {
      boats[total - 1 - i*2 - r(2)].role = 2
    }
    for (let i = 0; i < Math.max(1,Math.floor(total * .36)); ++i) boats[i].role = 3
  }
  return {cols,rows,boats,goal,moves}
}
function docks({rule,level},r) {
  const boards = []
  let total = 0
  for (let j = 0; j < 3; ++j) {
    const cols = j + level > 2 || j === 1 && r(2) ? 6 : 5
    const rows = Math.min(7,5 + j + r(2))
    const target = Math.floor(cols * rows * (.31 + level * .016))
    let best
    for (let k = 0; k < 4; ++k) {
      const candidate = harbor(cols,rows,target,rule,r)
      if (!best || candidate.boats.length > best.boats.length) best = candidate
      if (best.boats.length >= target) break
    }
    boards.push(best)
    total += best.moves
  }
  return {boards, seconds:Math.min(104, 48 + total + (2-level)*4)}
}

// Schools follow sloping or undulating paths. Jellyfish are placed on the
// other side of each path. Pearl dives always leave time for a round trip.
function shoals({rule,level}, r) {
  const catchables = [], stings = []
  const groups = [10,12,13][rule] + level + r(3)
  const speed = 122 + level * 11 + r(13)
  let t = 800, h = 520
  for (let i = 0; i < groups; ++i) {
    const n = rule === 0 ? 3 + r(3) : rule === 1 ? 2 : 1
    const step = rule === 0 ? 345 + r(73) : 890 + r(251)
    const target = i === 0 ? 530 : (i % 2 ? 645 + r(140) : 491 + r(118))
    const bend = rule === 0 ? r(85) - 42 : 0
    const prev = i === 0 ? h : rule === 0 ? Math.round((h + target) / 2) : h
    for (let j = 0; j < n; ++j) {
      h = Math.round(prev + (target - prev) * (j+1) / n)
      if (j && j < n-1) h += bend
      h = Math.max(491,Math.min(803,h))
      catchables.push({t,h,kind:r(4)})
      if (j < n-1) t += step
    }
    if (i > 0 && (i % 2 || r(5) <= 2 + level)) {
      const offset = rule === 2 ? 675 + r(285) : n === 2 ? 55 : Math.floor(step/2)
      const danger = rule === 2 ? 645 + r(140) : h < 640 ? 767 + r(37) : 489 + r(38)
      stings.push({t:t + offset, h:danger, drift:15 + r(20)})
    }
    t += [1710,1640,2690][rule] - level * 105 + r(452)
  }
  const goal = Math.ceil(catchables.length * ([46,57,60][rule]+4*level) / 100)
  return {catchables, stings, speed, end:t + 300, goal}
}
export function build(seed) {
  const world = chart(seed)
  const r = random(seed ^ 0x68124ad7)
  const scenery = {sun: r(2), headland:r(4), grove:r(3), paint:r(3)}
  return {...world,...scenery,...[passage,docks,shoals][world.mode](world,r)}
}
