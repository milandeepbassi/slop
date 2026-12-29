// Everything affecting a mission, including the scenery, is chosen before
// the cockpit opens. Keep the name stream independent of course generation.
function random(seed) {
  let a = seed >>> 0
  return n => {
    a = (a + 0x9e3779b9) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 16), 0x21f0aaad)
    t = Math.imul(t ^ (t >>> 15), 0x735a2d97)
    return Math.floor(((t ^ (t >>> 15)) >>> 0) * n / 4294967296)
  }
}

const worlds = [
  'Aster', 'Coral', 'Solstice', 'Tethys', 'Viridian', 'Copper', 'Mirage', 'Auric',
  'Lyra', 'Helio', 'Oriel', 'Iris', 'Saffron', 'Rigel', 'Oasis', 'Altair',
  'Vela', 'Cygnus', 'Ember', 'Atlas', 'Nova', 'Argo', 'Ion', 'Orchid',
  'Titan', 'Argent', 'Halo', 'Orion', 'Indigo', 'Juno', 'Stella', 'Kestrel',
  'Meridian', 'Kepler', 'Andromeda', 'Helix', 'Aquila', 'Vesper', 'Crimson', 'Zenith',
]
const missions = [
  [
    [['Slipstream', 'Solar Relay', 'Hyperloop'], 'Fly through the turquoise rings. Each miss costs a shield.'],
    [['Star Circuit', 'Star Hunt', 'Gold Streak'], 'Collect gold stars along the spaceway and dodge the red mines.'],
    [['Mine Run', 'Blast Belt', 'Minefield'], 'Survive the minefield. Catch green batteries to restore your hull.'],
  ],
  [
    [['Retaliation', 'Backfire', 'Rebound'], 'Bounce fireballs back at the mothership before it destroys your city.'],
    [['Night Watch', 'Last Stand', 'After Dark'], 'Save the city. Reflect orange fireballs and let blue repair pods land.'],
    [['Iron Tide', 'Twin Strike', 'Siege'], 'Bring down the armored titan. Its biggest fireballs take two taps.'],
  ],
  [
    [['Ridge Run', 'Frost Trail', 'Spore Hop'], 'Jump the spikes and ravines to reach the last beacon.'],
    [['Gold Rush', 'Star Chaser', 'Star Harvest'], 'Jump for high stars and stay on the ground for low stars. Reach your quota.'],
    [['Skybound', 'Rocket Ridge', 'Cloudbound'], 'Double jump over tall crystal spires to reach the outpost.'],
  ],
]
const colors = [
  ['#32eaff', '#ff9545', '#77efff'],
  ['#ff536c', '#ff8c45', '#ce78fd'],
  ['#ffb24a', '#77fcf1', '#ff64a8'],
]

function choose(seed) {
  const roll = random(seed ^ 0x63797a)
  const mode = roll(3), goal = roll(3), biome = roll(3)
  const world = worlds[roll(worlds.length)]
  const [names, description] = missions[mode][goal]
  return {mode, goal, biome, title: world + ' ' + names[biome], description}
}

export function describe(seed) {
  const {mode, goal, biome, title, description} = choose(seed)
  const controls = [
    'Drag left or right, tap a lane or use the arrow keys to steer.',
    goal === 2 ? 'Tap small fireballs once and armored fireballs twice. Space targets the nearest threat.'
      : 'Tap the orange fireballs to reflect them. Space targets the nearest threat.',
    goal === 2 ? 'Tap or press Space to jump. Tap again in the air to fire the booster.'
      : 'Tap or press Space before a hazard to jump the rover.',
  ][mode]
  const action = ['Drag to steer', 'Tap fireballs', goal === 2 ? 'Double jump' : 'Tap to jump'][mode]
  return {title, description, controls, action, input: ['arrows', 'point', 'tap'][mode],
    category: ['Racing', 'Action', 'Arcade'][mode], color: colors[mode][biome], cover: mode}
}

// An ordered sequence of racing lines, with alternate lanes and repair bays.
// A corner always passes through the middle. The shortest possible gap is
// over three times the time needed to change lanes.
function spaceway(r, goal) {
  const rows = [], bends = [], count = 26 + r(12), cadence = 1180 + r(190)
  let lane = r(2) ? -1 : 1, dir = -lane, at = 1260, pattern = r(4)
  for (let i = 0; i < count; i++) {
    if (i % 5 === 0) {
      pattern = (pattern + 1 + r(3)) % 4
      bends.push([at, r(117) - 58, r(3)])
    }
    if (i) {
      if (Math.abs(lane) === 1) dir = -lane
      else if (pattern === 1) dir = r(2) ? 1 : -1
      if (!(pattern === 2 && i % 3 === 0 || pattern === 3 && r(4) === 0)) lane += dir
    }
    const safe = 1 << (lane + 1)
    const other = [1, 2, 4].filter(x => x !== safe)
    const mask = goal === 0 ? 0 : i > 3 && r(10) < (goal === 2 ? 7 : 4) ? 7 ^ safe : other[r(2)]
    const gift = goal === 2 && i % 7 === 5 ? 2 : goal === 0 ? 0 : 1
    rows.push([at, lane, mask, gift, r(3), i > 3 && pattern === 1 ? dir : 0])
    at += cadence - Math.floor(385 * i / count) + r(135) + (i % 8 === 7 ? 235 : 0)
  }
  return {rows, bends, target: goal === 1 ? Math.ceil(count * .65) : count,
    duration: rows[count - 1][0] + 700}
}

// [impact, flight time, dome, launcher, armor, curve]. One shot per dome
// in each triple, so the pilot can distinguish even the fastest volleys.
function siege(r, goal, variant) {
  const rows = [], count = 29 + r(10), cadence = 1060 + r(160)
  const order = [-1, 0, 1]
  let at = 1400, last = 3, hostile = 0
  for (let i = 0; i < count; i++) {
    if (i % 3 === 0) {
      const a = r(3), b = r(2)
      ;[order[a], order[2]] = [order[2], order[a]]
      ;[order[b], order[1]] = [order[1], order[b]]
      // Leave the lower-right corner clear of the feed controls until play.
      if (order[0] === last || !i && order[0] === 1) [order[0], order[1]] = [order[1], order[0]]
    }
    const lane = order[i % 3]
    last = lane
    const armor = goal === 1 && i % 6 === 4 ? 0
      : goal === 2 && (i === 0 || (i > 2 && i % 3 === 1)) ? 2 : 1
    const flight = 2480 - Math.floor(740 * i / count) + r(310) + (armor === 2 ? 220 : 0)
    const source = i < 2 || variant === 0 && r(3) ? lane : variant === 2 && lane ? -lane : r(3) - 1
    rows.push([at, flight, lane, source, armor, (r(2) ? 1 : -1) * (9 + r(21))])
    if (armor) hostile++
    const volley = i > 7 && i % 6 === 3 && armor !== 2
    at += cadence + r(160) - Math.floor(423 * i / count) + (i % 6 === 5 ? 370 : 0) +
      (armor === 2 ? 155 : 0) - (volley ? 213 : 0)
  }
  return {rows, target: goal === 1 ? count : hostile - 4, duration: rows[count - 1][0] + 670}
}

// Obstacles are measured in world units. The same gravity and speed used in
// the game also set spacing, pickup height and the clear landing buffer.
function traverse(r, goal) {
  const rows = [], count = 18 + r(8), speed = 141 + r(28)
  const apex = 89 + r(12), airtime = 970 + r(110)
  const distance = speed * airtime / 1000
  // The launch tap doubles as the first jump. Its landing zone is clear.
  let x = Math.round(distance * .62), stars = 0
  for (let i = 0; i < count; i++) {
    const tall = goal === 2 && i > 0 && (i % 3 === 1 || r(3) === 0)
    const low = goal === 1 && i > 0 && rows[i - 1][1] !== 3 && (i === 2 || r(3) === 0)
    const kind = low ? 3 : tall ? 2 : i && r(4) === 0 ? 1 : 0
    const width = kind === 1 ? 48 + r(21) : 26 + r(13)
    const height = tall ? 100 + r(14) : kind === 1 || low ? 0 : 30 + r(17)
    const star = !i || goal === 1 || r(4) > 0 ? 1 : 0
    stars += star
    rows.push([x, kind, width, height, star, r(4)])
    x += Math.ceil(distance * (goal === 2 ? 1.84 : 1.33) + r(67) + (i % 5 === 4 ? 45 : 0))
  }
  return {rows, speed, apex, airtime, target: goal === 1 ? Math.ceil(stars * .76) : count,
    duration: Math.ceil((rows[count - 1][0] + 127) * 1000 / speed)}
}

export function build(seed) {
  const {mode, goal, biome, title} = choose(seed)
  const r = random(seed ^ 0x89bc4def)
  // Sky azimuth, planet radius and inclination, companion moons, vehicle,
  // topography and atmospheric drift use a stream separate from the route.
  const sky = [r(2), r(37), r(31), 1 + r(3), r(3), r(6), r(2) ? 1 : -1]
  const course = [spaceway, siege, traverse][mode](r, goal, sky[4])
  return {seed: seed >>> 0, mode, goal, biome, title, sky, ...course}
}
