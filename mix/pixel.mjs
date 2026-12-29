// Three night shifts in a pocket arcade. Seed prefixes are shared between the
// lightweight feed card and the stage builder. No display state lives here.
function dice(seed) {
  let x = seed >>> 0
  return limit => {
    x = (x + 0x9e3779b9) >>> 0
    let z = Math.imul(x ^ x >>> 16, 0x21f0aaad)
    z = Math.imul(z ^ z >>> 15, 0x735a2d97)
    return Math.floor(((z ^ z >>> 15) >>> 0) / 4294967296 * limit)
  }
}

const districts = [
  [
    ['Amber', 'Sunset', 'Citrus', 'Miso', 'Bento', 'Peach'],
    ['Neon', 'Midnight', 'Voltage', 'Laser', 'Indigo', 'Static'],
    ['Cherry', 'Petal', 'Blossom', 'Apricot', 'Mochi', 'Lotus'],
    ['Bayside', 'Lagoon', 'Island', 'Marina', 'Ocean', 'Palm']
  ],
  [
    ['Briar', 'Thistle', 'Grimwald', 'Hollow', 'Vesper', 'Crow'],
    ['Sable', 'Thorn', 'Bramble', 'Silver', 'Onyx', 'Bell'],
    ['Crimson', 'Copper', 'Ember', 'Bonfire', 'Raven', 'Ash'],
    ['Velvet', 'Eclipse', 'Orchid', 'Shadow', 'Mauve', 'Plum']
  ],
  [
    ['Velour', 'Bubble', 'Fuchsia', 'Sugar', 'Lipstick', 'Candy'],
    ['Satin', 'Chrome', 'Aqua', 'Jelly', 'Ice', 'Crystal'],
    ['Solar', 'Honey', 'Mango', 'Tangerine', 'Lava', 'Gold'],
    ['Prism', 'Ultra', 'Electric', 'Plasma', 'Glitter', 'Comet']
  ]
]
const endings = [
  [
    ['Fish Run', 'Cat Express', 'Catch', 'Snack Dash', 'Fin Chase'],
    ['Skyway', 'Jet Alley', 'Flyover', 'Rooftops', 'Rush'],
    ['Sky Rings', 'Star Loop', 'Halos', 'Hoop Tour', 'Air Show']
  ],
  [
    ['Haunt', 'House', 'Manor', 'Spirits', 'Inn'],
    ['Cat Rescue', 'Cattery', 'Catnap', 'Paws', 'Kittens'],
    ['Masquerade', 'Nightshift', 'Guests', 'Curse', 'Hotel']
  ],
  [
    ['Vinyl', 'Records', 'Turntable', 'Gold Club', 'Groove'],
    ['Subwoofer', 'Bass Club', 'Reverb', 'Soundcheck', 'Stereo'],
    ['Breakbeat', 'Boogie', 'Disco', 'Dance Hall', 'Bounce']
  ]
]
const colors = [
  ['#ff7651', '#50e4ff', '#ff98cb', '#43ecc8'],
  ['#ffaf4b', '#98ffd6', '#ff8053', '#eba0ff'],
  ['#ff63df', '#59edff', '#ffb04b', '#a48cff']
]
function sign(seed) {
  const roll = dice(seed)
  const mode = roll(3), task = roll(3), world = roll(4)
  const title = districts[mode][world][roll(6)] + ' ' + endings[mode][task][roll(5)]
  return { mode, task, world, title, color: colors[mode][world] }
}

const cards = [
  [
    'Catch the glowing fish on a rocket board. Duck between the rooftop lasers.',
    'Fly the length of the skyline. You can take two hits from the laser gates.',
    'Thread the star hoops between the laser gates. Watch for drifting rings.'
  ],
  [
    'Find the little white ghosts before the curtains close. Leave the other guests alone.',
    'Free the kittens from their cages before the curtains close. Leave other guests alone.',
    'Catch guests that match the portrait. The hotel changes its guest list every round.'
  ],
  [
    'Bounce the mirror ball through the gold records. Flashing bolts split the ball.',
    'Blow out the speakers with two hits each. Exploding speakers can start a chain.',
    'Break the neon tiles before the lights go out. Hit lightning bolts for extra balls.'
  ]
]
export function describe(seed) {
  const { mode, task, title, color } = sign(seed)
  const instructions = [
    'Hold or press Space to rise. Let go to dive. A quick tap gives a small boost.',
    [
      'Tap white ghosts in the windows. A wrong tap costs a heart.',
      'Tap a kitten twice, once to open the cage and once to free it.',
      'Tap the guests matching the portrait at the top. Check it each time the curtains open.'
    ][task],
    'Drag the deck sideways or use the arrow keys. Catch the ball near an edge to aim your return.'
  ]
  return {
    title, description: cards[mode][task], controls: instructions[mode],
    action: ['Hold to rise', ['Tap ghosts', 'Tap cats twice', 'Match the guest'][task], 'Move the deck'][mode],
    input: ['hold', 'point', 'arrows'][mode], category: ['Arcade', 'Action', 'Arcade'][mode],
    color, cover: mode
  }
}

// Flight space is normalized so the same course has the same timing on short
// and tall screens. Every pair of gate centers is reachable even with drift.
function skyline(r, task) {
  const n = 15 + r(8), startSpeed = 54 + r(8), rise = 13 + r(11)
  const breeze = r(3), rhythm = r(4)
  let x = 112, y = 35 + r(8)
  const gates = []
  for (let i = 0; i < n; i++) {
    if (i) {
      const step = 14 + r(22)
      const dir = y < 39 ? 1 : y > 61 ? -1 : rhythm === 1 ? (i % 2 ? 1 : -1) : r(2) ? 1 : -1
      y = Math.max(21, Math.min(79, y + dir * step))
      x += 108 + r(34) - Math.floor(9 * i / n)
    }
    const drift = i > 1 && (task === 2 || r(3) === 0) ? 2 + r(5) : 0
    gates.push({
      x, center: y, drift, phase: r(64), sign: r(6), width: 18 + r(9),
      gap: 26 - Math.floor(7 * i / n) + r(3), bonus: i % 5 === 4
    })
  }
  return { gates, startSpeed, rise, breeze, goal: task === 1 ? n : task === 0 ? Math.ceil(n * 1.25) : Math.ceil(n * .6) }
}

function shuffle(a, r) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = r(i + 1)
    const old = a[i]
    a[i] = a[j]
    a[j] = old
  }
  return a
}

// Each wave occupies unique rooms. At least one empty window and two innocent
// guests remain, even in the densest layout. All deadlines include reveal time.
function haunt(r, task) {
  const rows = 3 + r(2), size = rows * 3, waves = []
  const nights = 9 + r(5), order = shuffle([0, 1, 2, 3], r)
  let possible = 0, last = -1
  for (let i = 0; i < nights; i++) {
    let target = task === 2 ? order[r(4)] : task
    if (target === last && task === 2) target = (target + 1 + r(3)) % 4
    last = target
    const count = 2 + (i > 1 ? r(task === 1 ? 2 : 3) : 0)
    const open = Math.min(size - 1, count + rows + r(rows - 1))
    const rooms = Array(size).fill(-1)
    const sequence = shuffle(Array.from({ length: size }, (_, k) => k), r)
    for (let j = 0; j < open; j++) rooms[sequence[j]] = j < count ? target : (target + 1 + r(4)) % 5
    const ms = 2850 + count * 430 + (task === 1 ? 950 : task === 2 ? 480 : 0) - Math.floor(1550 * i / nights)
    waves.push({ target, rooms, ms })
    possible += count
  }
  return { rows, waves, goal: Math.ceil(possible * .8), roof: r(3), trim: r(4) }
}

// Rows are seven tiles wide. Fill silhouettes from the bottom up, reserving
// exposed targets for the serve and at least two power-ups for later volleys.
const stages = [
  [0b0110110, 0b1111111, 0b1111111, 0b0111110, 0b0011100, 0b0001000],
  [0b1001001, 0b1101011, 0b1111111, 0b1111111, 0b0111110],
  [0b0001000, 0b0011100, 0b0111110, 0b1111111, 0b0111110, 0b0011100],
  [0b0011100, 0b0111110, 0b1111111, 0b1011101, 0b1010101, 0b1000001],
  [0b1111111, 0b0111110, 0b0011100, 0b0111110, 0b1111111],
  [0b0100010, 0b0110110, 0b1111111, 0b1011101, 0b1111111, 0b0100010],
  [0b0011100, 0b0111110, 0b1101011, 0b1111111, 0b0110110, 0b0100010],
  [0b1000001, 0b1100011, 0b1110111, 0b1111111, 0b0111110, 0b0011100]
]
function club(r, task) {
  const art = stages[r(stages.length)], tiles = [], exposed = [], inside = []
  const stripes = r(4), tint = r(6), slant = r(3)
  for (let col = 0; col < 7; col++) {
    const offset = slant === 1 ? col % 2 : slant === 2 ? (col < 2 || col > 4 ? 1 : 0) : 0
    let found = false
    for (let row = art.length - 1; row >= 0; row--) {
      if (!(art[row] & (1 << col))) continue
      const type = stripes === 0 ? row : stripes === 1 ? Math.abs(3 - col) : stripes === 2 ? row + col : row + Math.abs(3 - col)
      const tile = { col, row: row + offset, kind: 0, tint: (tint + type) % 6 }
      tiles.push(tile)
      if (found) inside.push(tile)
      else exposed.push(tile)
      found = true
    }
  }
  shuffle(exposed, r)
  shuffle(inside, r)
  const specials = 6 + r(3)
  for (let j = 0; j < specials; j++) {
    const tile = j < 4 ? exposed[j] : inside[j - 4]
    tile.kind = task + 1
  }
  exposed[4].kind = 4
  inside[inside.length - 1].kind = 4
  inside[inside.length - 2].kind = 5
  const goal = task === 2 ? Math.ceil(tiles.length * .7) : specials - 2
  return { goal, tiles, speed: 110 + r(9), aim: exposed[0].col, theme: r(3), limit: 84 + r(12) }
}

export function build(seed) {
  const base = sign(seed)
  const roll = dice((seed ^ 0x64075d71) >>> 0)
  const fields = [skyline, haunt, club][base.mode](roll, base.task)
  return { seed: seed >>> 0, ...base, ...fields }
}
