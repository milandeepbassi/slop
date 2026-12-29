// Three flight games. Keep all course generation here so a share link reproduces
// the same hoops, brambles, hatchlings and constellations on every screen.
function stream(seed) {
  let state = seed >>> 0
  return n => {
    let v = state = (state + 0x6d2b79f5) >>> 0
    v = Math.imul(v ^ (v >>> 15), v | 1)
    v ^= v + Math.imul(v ^ (v >>> 7), v | 61)
    return Math.floor((((v ^ (v >>> 14)) >>> 0) / 4294967296) * n)
  }
}

const names = [
  ['Juniper', 'Alpine', 'Alpenglow', 'Cotton Sky', 'Suncrest', 'Bluebird', 'Firwood', 'Summit',
    'Marzipan', 'Snowcap', 'Sugarloaf', 'Dawn', 'Cedar', 'Silverpine', 'Windmill', 'Mont Rosa',
    'Honey Peak', 'Russet', 'Tangerine', 'Cloudbank', 'Copperhill', 'Pinecone', 'Skylark', 'Chalet'],
  ['Pondberry', 'Lotus', 'Bramble', 'Frogpond', 'Pistachio', 'Dragonfly', 'Duckweed', 'Mistpool',
    'Reedbed', 'Orchid', 'Lily Pad', 'Watermint', 'Willow', 'Fernwater', 'Rosewater', 'Kingfisher',
    'Waterlily', 'Firetail', 'Jade', 'Peacock', 'Wetland', 'Cattail', 'Lilypad', 'Rainpool'],
  ['Moonlit', 'Velvet', 'Violet', 'Twilight', 'Sugarwing', 'Opal', 'Vesper', 'Stardust',
    'Grotto', 'Mothlight', 'Amethyst', 'Moonstone', 'Dusky', 'Crystal', 'Midnight', 'Lunar',
    'Nightfall', 'Quartz', 'Gemstone', 'Dusk', 'Daybreak', 'Blue Hour', 'Lavender', 'Starlit']
]
const endings = [
  [['Post', 'Letters', 'Airmail', 'Express'], ['Gold Rush', 'Priority', 'Airlift', 'Special'], ['Dash', 'Flyby', 'Relay', 'Streak']],
  [['Rescue', 'Nursery', 'Brood', 'Parade'], ['Harvest', 'Nectar', 'Forager', 'Dewdrop'], ['Escape', 'Sprints', 'Rapids', 'Run']],
  [['Echoflight', 'Supper', 'Sonar', 'Pulse'], ['Duets', 'Duos', 'Chorus', 'Choir'], ['Goldwing', 'Hunt', 'Glimmer', 'Firelight']]
]
const colors = [
  ['#ff6554', '#ff905f', '#fb6268'],
  ['#2bd8b5', '#68dd86', '#16d4ca'],
  ['#c88cff', '#849aff', '#fb89bd']
]

function plan(seed, r) {
  const world = r(3), rule = r(3), theme = r(3)
  const title = names[world][r(names[world].length)] + ' ' + endings[world][rule][r(4)]
  const n = [11 + r(5), 15 + r(5), 4 + r(3)][world]
  const goal = [
    [Math.round(n * .62), Math.floor(n / 2) - 1, n >= 14 ? 4 : 3],
    [Math.floor(n / 2) - 2, Math.ceil(n * .66), n],
    [n * 4, n + 1, n * 2 - 1]
  ][world][rule]
  return { seed: seed >>> 0, world, rule, theme, title, n, goal }
}

export function describe(seed) {
  const { world, rule, theme, title, n, goal } = plan(seed, stream(seed))
  const description = [
    [
      `Deliver ${goal} letters through the hoops. Pick the gold route at forks for double points.`,
      `Deliver ${goal} golden letters across the peaks. White letters earn extra points.`,
      `Deliver ${goal} letters in a row. Don't let the wind break your streak.`
    ],
    [
      `Free ${goal} baby dragonflies from amber bubbles and bring them home through the thorns.`,
      `Collect ${goal} drops of nectar before you leave the pond. Dodge the thorns.`,
      `Survive ${n} thorn gates. Collect pearls on side paths to mend a heart.`
    ],
    [
      `Catch ${goal} glowing moths in ${n} flights. Each flight gives you five sonar pings.`,
      `Catch two or more moths with one ping ${goal} times. You get five pings per flight.`,
      `Catch ${goal} golden moths with sonar. Blue moths earn extra points.`
    ]
  ][world][rule]
  const [controls, action, input, category] = [
    ['Hold or press Space to rise. Release to glide down through the hoops.', 'Hold to rise', 'hold', 'Arcade'],
    ['Drag sideways or use the arrow keys to steer. Follow the golden trail between the thorns.', 'Drag to steer', 'arrows', 'Action'],
    ['Tap or press Space when the moving ring touches the moths. Aim for several at once.', 'Tap to ping', 'tap', 'Arcade']
  ][world]
  return { title, description, controls, action, input, category, color: colors[world][theme], cover: world }
}

const bound = (x, lo, hi) => Math.max(lo, Math.min(hi, x))

function air(p, r) {
  const speed = 120 + r(22), lift = 465 + r(58), glide = 297 + r(47)
  const gates = []
  const type = r(3), gusty = r(2), phase = r(2)
  let y = 348 + r(80), at = 1540
  for (let i = 0; i < p.n; i++) {
    // y = thousandths of flight height. Space changes of altitude so even
    // against a gust, a full rise or fall can reach the next center line.
    const last = y
    const uphill = (Math.floor(i / (type + 1)) + phase) % 2
    const desire = i === 0 ? y : (uphill ? 190 : 610) + r(205)
    if (i) {
      at += 1800 + r(390) - Math.round(290 * i / p.n)
      y = bound(desire, last - 400, last + 314)
    }
    const drift = i < 2 ? 0 : r(2 + gusty) * 24
    const wind = i < 1 ? 0 : (r(3) - 1) * (gusty ? 47 : 24)
    const gap = 171 - Math.round(i * 38 / p.n) + r(17)
    const gold = p.rule === 1 ? i % 2 === 0 : (i + phase) % 4 === 2
    gates.push({ at, y, gap, drift, wind, gold, fork: 0 })
  }
  // Some legs split into two paths. Require an intercept from the previous
  // center and a reachable return to the main course before adding a fork.
  const canFly = (a,b,dt,wind) =>
    Math.abs(b-a) < ((b>a?glide+wind:lift-wind) * (dt-245)) / 1000
  for(let i=2;i<p.n-1;i++) {
    const a=gates[i-1], b=gates[i], c=gates[i+1]
    if(a.fork || r(4)===0)continue
    const y=b.y<500?805-r(81):195+r(81)
    if(Math.abs(b.y-y)-b.drift<348)continue
    if(canFly(a.y,y,b.at-a.at,b.wind) && canFly(y,c.y,c.at-b.at,c.wind))b.fork=y
  }
  return { ...p, speed, lift, glide, gates, landmark: r(3) }
}

function pond(p, r) {
  const speed = 173 + r(42), rows = []
  const swell = r(3), side = r(2)
  let x = 152 + r(87), at = 1360
  for (let i = 0; i < p.n; i++) {
    const last = x, dir = (Math.floor((i + side) / (swell + 1)) % 2) ? 1 : -1
    if (i) {
      at += 1320 + r(330) - Math.round(254 * i / p.n)
      x = bound(last + dir * (78 + r(96)), 75 + r(32), 293 + r(24))
    }
    const drift = i < 2 ? 0 : Math.min(325 - x, x - 65, r(3) * 12)
    const width = 166 + r(14) - Math.round(i * 54 / p.n)
    const baby = p.rule !== 1 && i % 2 === 0
    // A fork gives skilled players a shortcut with a bonus pearl, leaving
    // the main route and every mission-critical pickup intact.
    const fork = !baby && i > 2 && (x < 139 || x > 251) && r(3) !== 0 ? (x < 139 ? 316 : 74) : 0
    rows.push({ x, at, drift, width, baby, fork, bend: r(3) - 1 })
  }
  // At least one rescue pearl on every crossing, even on a winding course.
  if(!rows.some(q=>q.fork)) {
    const row=rows.find((q,i)=>i>=3&&!q.baby&&(q.x<=139||q.x>=251))
    if(row)row.fork=row.x<195?316:74
    else {
      const last=rows[p.n%2===0?p.n-1:p.n-2]
      last.x=last.x<195?92:298
      last.fork=last.x<195?316:74
      last.drift=12
    }
  }
  return { ...p, speed, rows, hearts: p.rule === 2 ? 3 : 4, landmark: r(3) }
}

function cave(p, r) {
  const waves = [], range = 14 + r(3)
  const tempo = 54 + r(8)
  const drift=stream(p.seed ^ 0x683b94a5)
  const formations=[[0,5,4,3,2,1],[0,3,1,4,2,5],[0,2,4,1,3,5],[1,4,0,2,5,3]]
  for (let i = 0; i < p.n; i++) {
    const swarm = []
    const base = r(360), direction = r(2) ? 1 : -1
    const double = 1 + r(2), bonus = r(3)
    const sizes=i===0?[2,double===1?3:1,double===2?3:1]:[[2,2,2],[1,2,3],[3,1,2],[2,3,1]][drift(4)]
    const pattern=formations[i===0?0:drift(4)]
    const initial=i===0?0:drift(3)
    // Three distinct distances with six sectors around the bat. Even at a
    // 320px viewport each moth has room to flutter independently.
    let slot = 0
    for (let j = 0; j < 3; j++) {
      const radius = 86 + j * 34 + r(5)
      const count = sizes[j]
      for (let k = 0; k < count; k++) {
        const angle = (base + pattern[slot] * 60 + r(16)) % 360
        const gold = p.rule === 2 ? (k === 0 || (i === 0 && j === 0)) : j === bonus
        swarm.push({ angle, radius, gold, phase: r(628) })
        slot++
      }
    }
    waves.push({ swarm, spin: (6 + r(14)) * direction, speed: tempo + i * 4, limit: 8500 - i * 240,
      initial, ripple: i===0?0:drift(7) })
  }
  return { ...p, range, waves, landmark: r(3) }
}

export function build(seed) {
  const r = stream(seed)
  const p = plan(seed, r)
  return [air, pond, cave][p.world](p, r)
}
