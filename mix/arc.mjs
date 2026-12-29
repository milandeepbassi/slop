// Three toys from a box of clockwork parts. The seed owns the course, the rules,
// the hazards and the scenery. Keep the title draw independent of construction.
function dice(seed) {
  let x = seed >>> 0
  const roll = () => {
    x = (x + 0x9e3779b9) >>> 0
    let z = Math.imul(x ^ (x >>> 16), 0x21f0aaad)
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97)
    return ((z ^ (z >>> 15)) >>> 0) / 4294967296
  }
  const int = (a, b) => a + Math.floor(roll() * (b + 1 - a))
  return { int, pick: a => a[int(0, a.length - 1)] }
}

const tracks = [
  ['Tulip', 'Appletree', 'Daisy', 'Windmill', 'Elderwood', 'Acorn', 'Marigold', 'Spruce', 'Clover', 'Picnic'],
  ['Coral', 'Pelican', 'Lagoon', 'Mango', 'Vela', 'Coconut', 'Seashell', 'Breeze', 'Cove', 'Palm Bay'],
  ['Saffron', 'Maple', 'Cider', 'Copper', 'Firefly', 'Hazel', 'Amberleaf', 'Foxglove', 'Nutmeg', 'Red Oak'],
  ['Snowcap', 'Icicle', 'Fjord', 'Tundra', 'Blizzard', 'Glacier', 'Powder', 'Pinecone', 'Yeti', 'Frost']
]
const foundries = [
  ['Plum', 'Starlit', 'Starberry', 'Confetti', 'Moonlit', 'Twilight', 'Candy', 'Astro', 'Sugar', 'Stardust'],
  ['Copper', 'Toytown', 'Lucky', 'Whistle', 'Rocket', 'Carnival', 'Toffee', 'Jelly', 'Velvet', 'Ticktock'],
  ['Mint', 'Fizz', 'Soda', 'Bubble', 'Sprout', 'Sorbet', 'Sherbet', 'Taffy', 'Sprinkle', 'Popcorn'],
  ['Peachy', 'Cherry', 'Jam Jar', 'Blush', 'Honey', 'Lychee', 'Rosebud', 'Biscuit', 'Gumdrop', 'Ribbon']
]
const ports = [
  ['Puffin', 'Skylark', 'Cirrus', 'Kite', 'Cloudtop', 'Breezy', 'Windward', 'Pillow', 'Winglet', 'Birdsong'],
  ['Apricot', 'Sunbeam', 'Sundrop', 'Daybreak', 'Sunburst', 'Sparrow', 'Mallow', 'Poppy', 'Crimson', 'Dawn'],
  ['Starling', 'Nebula', 'Moonrise', 'Saturn', 'Opal', 'Aurora', 'Comet', 'Midnight', 'Orbit', 'Meteor'],
  ['Teatime', 'Primrose', 'Lilac', 'Petal', 'Wisteria', 'Dandelion', 'Dreamland', 'Bluebell', 'Bubblegum', 'Violet']
]
const endings = [
  [['GP', 'Derby', 'Cup', 'Speedway', 'Grand Prix'], ['Sprint', 'Hot Laps', 'Time Trial', 'Dash', 'Raceway'], ['Corners', 'Gold Run', 'Rally', 'Switchbacks', 'Circuit']],
  [['Tumble', 'Orchard', 'Drop', 'Fruitworks', 'Cascade'], ['Sorter', 'Harvest', 'Picker', 'Fruit Rush', 'Factory'], ['Blender', 'Smoothies', 'Squeeze', 'Juicery', 'Juice Co.']],
  [['Post', 'Airmail', 'Parcel Co.', 'Mail Run', 'Skyway'], ['Loops', 'Hoopla', 'Air Show', 'Ring Run', 'Aerobatics'], ['Express', 'Flyby', 'Air Race', 'Rush', 'Jetstream']]
]
const families = [tracks, foundries, ports]
const colors = [
  ['#77d449', '#18c4df', '#ff9443', '#73cbff'],
  ['#ae76ff', '#ffb543', '#24e2bc', '#ff758a'],
  ['#2cc7ff', '#ff8b67', '#9681ff', '#e890ff']
]

function identity(seed) {
  const { int, pick } = dice(seed)
  const mode = int(0, 2)
  const variant = int(0, 2)
  const theme = int(0, 3)
  const title = pick(families[mode][theme]) + ' ' + pick(endings[mode][variant])
  const rank = int(0, 2)
  const count = [[2, 3, 3], [12, 7, 3], [8, 10, 8]][mode][variant] + (mode === 0 ? +(rank === 2 && variant !== 2) : rank)
  return { seed: seed >>> 0, mode, variant, theme, title, rank, count }
}

export function describe(seed) {
  const game = identity(seed)
  const { mode, variant, title, count } = game
  const common = { title, color: colors[mode][game.theme], cover: mode }
  if (mode === 0) {
    const description = [
      'Beat the blue racer in ' + count + ' laps. Lift off before the striped bends to keep your grip.',
      'Beat the clock over ' + count + ' laps. Lift off before the striped bends to keep your grip.',
      'Take the gold bends without spinning out. Bank a chain for a perfect lap.'
    ][variant]
    return { ...common, category: 'Racing', description, input: 'hold', action: 'Hold to race',
      controls: 'Hold or press Space for gas. Release to slow down before a red bend.' }
  }
  if (mode === 1) {
    const description = [
      'Catch ' + count + ' bouncing fruits in the little robot cart. Steer clear of the spiky soot balls.',
      'Catch the ' + count + ' fruits on the order board. Let everything else fall through.',
      'Mix ' + count + ' smoothies. Collect one of each fruit for every blend and dodge the soot balls.'
    ][variant]
    return { ...common, category: 'Arcade', description, input: 'arrows', action: 'Slide to catch',
      controls: 'Tap or drag left and right to move the cart, or steer with the arrow keys.' }
  }
  const description = [
    'Deliver the mail to ' + count + ' floating nests. Land on the bullseye for a perfect delivery.',
    'Fly through ' + Math.ceil(count / 2) + ' golden hoops on the way to the last nest. You have three lives.',
    'Reach the ' + count + 'th nest before time runs out. A bullseye earns an extra second.'
  ][variant]
  return { ...common, category: 'Action', description, input: 'tap', action: 'Tap to launch',
    controls: 'Tap or press Space to launch when the dotted arc turns green over the next nest.' }
}

const round = a => Math.round(a * 10) / 10
const length = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))

// Closed cardinal splines sampled at almost constant distance. This lets the
// car coast at a speed in pixels/second independent of the control net.
function circuit(knots) {
  const n = knots.length
  const line = []
  let total = 0
  for (let i = 0; i <= n * 24; i++) {
    const k = Math.floor(i / 24)
    const t = i / 24 - k
    const p = [0, 1].map(j => {
      const a = knots[(k + n - 1) % n][j]
      const b = knots[k % n][j]
      const c = knots[(k + 1) % n][j]
      const d = knots[(k + 2) % n][j]
      return b + 0.5 * t * (c - a + t * (2*a - 5*b + 4*c - d + t * (3*b - a - 3*c + d)))
    })
    if (i) total += length(p, line[i - 1])
    line.push([p[0], p[1], total])
  }
  const size = Math.round(total / 4)
  const points = []
  for (let i = 0, j = 1; i < size; i++) {
    const pos = total * i / size
    while (j < line.length - 1 && line[j][2] < pos) j++
    const a = line[j - 1], b = line[j]
    const f = (pos - a[2]) / (b[2] - a[2])
    points.push([round(a[0] + (b[0] - a[0]) * f), round(a[1] + (b[1] - a[1]) * f)])
  }
  const get = i => points[(i + size) % size]
  let valid = true
  for (let i = 0; i < size; i++) {
    const p = points[i], a = get(i - 5), b = get(i + 5)
    const bend = Math.atan2((p[0]-a[0])*(b[1]-p[1]) - (p[1]-a[1])*(b[0]-p[0]),
      (p[0]-a[0])*(b[0]-p[0]) + (p[1]-a[1])*(b[1]-p[1]))
    const max = Math.round(clamp(Math.sqrt(410000 / (Math.abs(bend) + 0.015)), 760, 1950) / 7)
    p.push(max)
    if (p[0] < 34 || p[0] > 326 || p[1] < 32 || p[1] > 502 || Math.abs(bend) > 0.92) valid = false
  }
  return { path: points, perimeter: round(total), valid }
}

function track(game, r) {
  const { int, pick } = r
  let road
  // Alternate narrow and wide sides to open up a chicane, a teardrop or
  // opposite esses. Reject turns where the kerb would fold across itself.
  for (let attempt = 0; attempt < 10; attempt++) {
    const type = int(0, 4)
    const wide = int(0, 1)
    const left = int(51, 77), right = int(270, 295)
    const crown = int(129, 205)
    const toe = int(146, 191)
    const a = int(145, 207), b = int(301, 352)
    const knots = [
      [left, 367], [type === 1 || type === 4 ? int(112, 146) : int(47, 82), b - 48],
      [type === 2 ? int(115, 154) : int(54, 97), a - 22],
      [crown - int(59, 78), int(65, 88)], [crown, int(43, 59)],
      [right - int(5, 33), int(71, 89)], [int(271, 305), a - 14],
      [type === 0 || type === 4 ? int(199, 234) : int(260, 301), int(214, 250)],
      [type === 3 || type === 2 ? int(205, 241) : right, b],
      [wide ? int(259, 280) : int(218, 252), int(394, 431)],
      [toe + 20, int(463, 483)], [toe - int(27, 58), int(465, 483)],
      [left + int(4, 23), int(422, 453)]
    ]
    road = circuit(knots)
    if (road.valid) break
  }
  if (!road.valid) {
    const x = int(0, 35)
    road = circuit([[60, 360], [60 + x, 260], [56, 144], [97, 67], [178, 54], [260, 87],
      [291, 160], [248 - x, 250], [279, 330], [257, 426], [180, 477], [98, 448]])
  }
  const { path, perimeter } = road
  const gates = []
  // One apex in each sector. The last gate is clear of the finish stripe.
  for (let sector = 0; sector < 4; sector++) {
    let best = Math.floor((sector + 0.17) * path.length / 4)
    for (let j = best; j < (sector + .86) * path.length / 4; j++) {
      if (path[j][2] < path[best][2]) best = j
    }
    gates.push(best)
  }
  const gravel = []
  // Tiny scenery plots where no part of a grandstand or tree can cover a lane.
  for (let i = 0; i < 130 && gravel.length < 38; i++) {
    const x = int(33, 327), y = int(41, 493)
    let inside = false, dist = 500 ** 2
    for (let j = 0; j < path.length; j += 3) {
      const [a, b] = path[j], [c, d] = path[(j + 3) % path.length]
      if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) inside = !inside
      dist = Math.min(dist, (a-x)**2 + (b-y)**2)
    }
    if (!inside || dist < 41**2 || gravel.some(p => (p[0]-x)**2 + (p[1]-y)**2 < 24**2)) continue
    gravel.push([x, y, int(0, 7), int(8, Math.min(18, Math.floor(Math.sqrt(dist) - 29)))])
  }
  // Rival and clock times account for how much of this specific track is tight.
  const par = path.reduce((t, p) => t + perimeter / path.length / Math.min(p[2] + 12, 193), 0)
  const pace = round(par * (1.405 - 0.047 * game.rank))
  const laps = Array.from({length:game.count}, (_, lap) => ({
    grip: 106 - lap * 4 - game.rank * 2,
    boost: pick([0, 6, 13]) + lap * 4,
    key: pick(gates)
  }))
  return { path, perimeter, gates, plots:gravel, pace, laps, goal: Math.ceil(pace * game.count + 0.5),
    gold: game.count * gates.length - (4 - game.rank), livery: int(0, 3), decor: int(0, 999999) }
}

function sorter(game, r) {
  const { int, pick } = r
  const fields = [[0, 1, 2], [2, 0, 3], [1, 3, 0], [3, 2, 1]]
  const types = fields[int(0, 3)]
  const rows = 5 + int(0, 1)
  const density = int(3, 4)
  const pegs = []
  const tilt = int(0, 1)
  const pitch = density === 3 ? int(86, 99) : int(65, 68)
  // Every row leaves a passage wider than the biggest fruit. Offset a whole
  // row as a unit so two adjacent pegs can never make an accidental pocket.
  for (let j = 0; j < rows; j++) {
    const n = density - ((j + tilt) % 2)
    const y = 112 + Math.round(j * 240 / (rows - 1))
    const shift = rows===6 ? int(-2, 2) : int(-4, 4)
    const spring = j === rows - 1 ? -1 : int(-1, n - 1)
    for (let i = 0; i < n; i++) {
      pegs.push([Math.round(180 + (i - (n-1) / 2) * pitch) + shift,
        y + (rows===6 ? int(-1, 1) : int(-4, 4)), spring === i ? 12 : 8, spring === i ? pick([-1, 1]) : 0])
    }
  }
  const orders = Array.from({length:game.count}, () => pick(types))
  const drops = []
  // Orders remain on the board until caught. Cycle all flavours often so one
  // miss never makes the remainder of the recipe impossible.
  const append = type => {
    const lane = int(0, 2)
    drops.push([type, lane, int(-88, 88), int(-6, 6)])
  }
  if (game.variant === 0) {
    for (let i = 0; i < game.count + 5; i++) {
      if (i > 1 && i % 3 === 0) append(-1)
      append(pick(types))
    }
  } else if (game.variant === 1) {
    for (let i = 0; i < orders.length; i++) {
      append(orders[i])
      if (i % 2 === 0) append(pick(types.filter(t => t !== orders[i])))
      else append(-1)
      append(orders[i])
    }
    for (let i = 0; i < 3; i++) types.forEach(append)
  } else {
    for (let i = 0; i < game.count + 2; i++) {
      const start = int(0, 2)
      const sign = pick([1, 2])
      for (let j = 0; j < 3; j++) append(types[(start + sign * j) % 3])
      if (i % 2 === 0) append(-1)
    }
  }
  return { pegs, types, drops, orders, gravity: int(447, 510), width: 83 - 2 * game.rank,
    spring: int(70, 119), decor: int(0, 999999) }
}

function airmail(game, r) {
  const { int, pick } = r
  const direction = pick([1, -1])
  const pads = [{ x: direction === 1 ? 72 : 277, rise: 0, amp: 0, phase: 0, freq: 0, radius: 49, skin: int(0, 2) }]
  const breeze = int(0, 2)
  const variant = game.variant
  const ornaments = int(0, 2)
  for (let i = 1; i <= game.count; i++) {
    const dir = direction * (i % 2 === 1 ? 1 : -1)
    const moving = i > 2 && (i + ornaments) % 3 !== 0
    const amp = moving ? int(8, Math.min(24, 12 + i * 2)) : 0
    const radius = Math.max(31, 50 - Math.floor(i * 1.45) - game.rank)
    const wind = i < 2 || breeze === 0 && i % 2 === 0 ? 0 : pick([-1, 1]) * int(55, 150)
    // All reachable x coordinates lie on screen, including the possible drift.
    // The velocity sweep includes every valid landing and comes back each cycle.
    pads.push({
      x: dir === 1 ? int(225, 283 - amp) : int(65 + amp, 130),
      dir, amp, radius, phase:int(0, 62) / 10, freq: int(7, 17) / 10,
      duration: int(88, 104) / 100, rise: int(151, 207), wind,
      lift: int(45, 83), sweep: 75 + int(0, 17) + 2 * i, rate: (145 + int(5, 30) + 9*i + 9*game.rank) / 100,
      skin: (i + ornaments) % 3, ring: variant === 1 || i % 3 === 0,
      ringAt: int(54, 70) / 100, offset: pick([-1, 1]) * int(1, 12)
    })
  }
  return { pads, rings: Math.ceil(game.count / 2), clock: Math.ceil(game.count * (3.8 - game.rank * .3)),
    hero: int(0, 2), decor: int(0, 999999) }
}

export function build(seed) {
  const game = identity(seed)
  return { ...game, ...[track, sorter, airmail][game.mode](game, dice(seed ^ 0x6bc3e797)) }
}
