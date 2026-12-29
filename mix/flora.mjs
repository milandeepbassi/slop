// Each recipe is independent of frame rate, viewport size and the previous game.
function random(seed) {
  let a = seed >>> 0
  return limit => {
    a = (a + 0x6d2b79f5) | 0
    let x = Math.imul(a ^ (a >>> 15), a | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return Math.floor((((x ^ (x >>> 14)) >>> 0) / 4294967296) * limit)
  }
}

const names = [
  [
    ['Mosslight', 'Amber', 'Sunlit', 'Wisteria', 'Marigold', 'Clover', 'Emerald', 'Wild Rose', 'Foxglove', 'Saffron', 'Olive', 'Glasswing', 'Dewdrop', 'Sage', 'Buttercup', 'Sweet Pea'],
    [['Trellis', 'Maze', 'Bower', 'Vines'], ['Crown', 'Throne', 'Kingdom', 'Palace'], ['Steps', 'Thread', 'Trail', 'Garland'], ['Chateau', 'Court', 'Parade', 'Jubilee']]
  ],
  [
    ['Picnic', 'Acorn', 'Briar', 'Chestnut', 'Maple', 'Honey', 'Cider', 'Buttercup', 'Autumn', 'Cricket', 'Hazelnut', 'Cinnamon', 'Snapdragon', 'Pecan', 'Fable', 'Harvest'],
    [['Orchard', 'Harvest', 'Hollow', 'Hill'], ['Lanterns', 'Lights', 'Fireflies', 'Flicker'], ['Jam', 'Preserves', 'Market', 'Basket']]
  ],
  [
    ['Luna', 'Aurora', 'Velvet', 'Cosmic', 'Midnight', 'Stardust', 'Halo', 'Nebula', 'Frost', 'Comet', 'Eclipse', 'Gossamer', 'Mirage', 'Twilight', 'Venus', 'Mothlight'],
    [['Wings', 'Ascent', 'Drift', 'Voyage'], ['Chase', 'Blitz', 'Rush', 'Relay'], ['Nectar', 'Honey', 'Pollen', 'Elixir']]
  ]
]
const colors = [
  ['#73dd8e', '#64dec5', '#aedc5a', '#81ce83'],
  ['#ff9960', '#fab244', '#ff847b', '#fb936c'],
  ['#cf8bff', '#6ef5d6', '#fc82da', '#78dfff']
]

function settings(seed) {
  const r = random(seed)
  const mode = r(3)
  const rule = r(mode === 0 ? 4 : 3)
  const world = r(4)
  const [first, last] = names[mode]
  const a = first[r(first.length)]
  const b = last[rule][r(4)]
  const title = (a === b ? 'Apple' : a) + ' ' + b
  const difficulty = r(4)
  const spec = { seed: seed >>> 0, title, mode, rule, world, difficulty }
  if (mode === 1) {
    spec.match = r(4) === 0 ? 4 : 3
    spec.target = r(4)
  }
  if (mode === 2) {
    spec.steps = 8 + difficulty + r(3)
    spec.limit = spec.steps * 3 + 4
  }
  return spec
}

const fruits = ['apples', 'pears', 'grapes', 'oranges']
export function describe(seed) {
  const s = settings(seed)
  const { mode, rule, title, world } = s
  const base = { title, color: colors[mode][world], cover: mode }
  if (mode === 0) return {
    ...base, category: 'Puzzle', input: 'point', action: 'Grow a vine',
    description: [
      'Grow one winding vine through every bud in the glasshouse.',
      'Open every bud in a single vine. Save the crown for last.',
      'Open every bud in a single vine. Visit the numbered buds in order.',
      'Open every bud. Follow the numbers in order and finish at the crown.'
    ][rule],
    controls: 'Tap a linked bud to grow. Tap an open flower to wind back. The lantern offers a hint.'
  }
  if (mode === 1) return {
    ...base, category: 'Puzzle', input: 'arrows', action: 'Launch fruit',
    description: [
      'Clear the orchard before your basket runs out. Loose fruit falls.',
      'Free every firefly by popping the fruit beside its lantern.',
      'Make jam by clearing all the ' + fruits[s.target] + ' before your basket runs out.'
    ][rule],
    controls: 'Drag and release or tap a column. Connect ' + s.match + ' matching fruit. Use arrows and Space on a keyboard.'
  }
  return {
    ...base, category: 'Arcade', input: 'tap', action: 'Fly to a flower',
    description: [
      'Pollinate ' + s.steps + ' sky flowers before your moth loses all three hearts.',
      'Race across ' + s.steps + ' flowers in ' + s.limit + ' seconds. Golden flowers give extra time.',
      'Gather ' + (s.steps + 2) + ' drops of nectar. Perfect landings and golden flowers give extra drops.'
    ][rule],
    controls: 'Tap or press Space when the beam crosses a flower. Aim for the glowing center.'
  }
}

// A backbite reverses a prefix or suffix of a Hamiltonian walk, preserving
// its coverage. Clipping small U-bends creates holes without severing it.
function trellis(s, r) {
  const w = 4 + (s.difficulty >= 2 ? 1 : r(2))
  const h = 5 + (s.difficulty >= 2 ? 1 : 0)
  // The two staggered lattices have six neighbours. Compute in half-steps
  // so adjacent stems line up exactly across every screen size.
  const loom = s.world
  function near(a, b) {
    const ax = a % w, ay = Math.floor(a / w), bx = b % w, by = Math.floor(b / w)
    const dx = Math.abs(ax - bx), dy = Math.abs(ay - by)
    if (dx + dy === 1) return true
    if (loom === 1 && dy === 1) return Math.abs(ax * 2 + ay % 2 - bx * 2 - by % 2) === 1
    if (loom === 3 && dx === 1) return Math.abs(ay * 2 + ax % 2 - by * 2 - bx % 2) === 1
    return false
  }
  let route = []
  for (let y = 0; y < h; y++) {
    for (let i = 0; i < w; i++) route.push(y * w + (y % 2 ? w - 1 - i : i))
  }
  route.length -= r(3)
  for (let n = 0; n < 85; n++) {
    if (r(2)) route.reverse()
    const joins = []
    for (let i = 3; i < route.length; i++) if (near(route[0], route[i])) joins.push(i)
    if (joins.length) {
      const at = joins[r(joins.length)]
      route = route.slice(0, at).reverse().concat(route.slice(at))
    }
    if ((n === 50 || n === 68) && route.length >= 20 && r(4)) {
      for (let i = 1 + r(route.length - 5); i < route.length - 4; i++) {
        if (near(route[i], route[i + 3])) {
          route.splice(i + 1, 2)
          break
        }
      }
    }
  }
  if (route[0] < route[route.length - 1]) route.reverse()
  const links = []
  const order = Array(w * h).fill(-1)
  route.forEach((id, i) => { order[id] = i })
  for (let i = 0; i < w * h; i++) if (order[i] !== -1) {
    for (let j = i + 1; j <= i + w + 1; j++) if (order[j] >= 0 && near(i, j)) {
      const density = loom % 2 ? 4 : 6
      if (Math.abs(order[i] - order[j]) === 1 || r(10) < density + s.difficulty) links.push([i, j])
    }
  }
  const marks = []
  if (s.rule >= 2) {
    const count = route.length >= 23 ? 4 : 3
    for (let k = 1; k <= count; k++) marks.push(route[Math.floor(route.length * k / (count + 1)) + r(3) - 1])
  }
  return { w, h, loom, route, links, marks, crown: s.rule % 2 ? route[route.length - 1] : -1 }
}

// The orchard grows down from its branches. -1 is air, 4 is a lantern.
function adjacent(i, w, len) {
  const near = []
  if (i % w) near.push(i - 1)
  if (i % w < w - 1) near.push(i + 1)
  if (i >= w) near.push(i - w)
  if (i + w < len) near.push(i + w)
  return near
}
function group(board, i, w) {
  const list = [i]
  for (let k = 0; k < list.length; k++) {
    for (const j of adjacent(list[k], w, board.length)) {
      if (board[j] === board[i] && !list.includes(j)) list.push(j)
    }
  }
  return list
}
function goalLeft(board, s) {
  const target = s.rule === 1 ? 4 : s.target
  return board.reduce((sum, c) => sum + (s.rule === 0 ? c >= 0 : c === target), 0)
}
function plant(s, r, w) {
  const board = Array(w * 8).fill(-1)
  const rows = 4 + (s.difficulty > 1 ? 1 : 0)
  const bottoms = []
  for (let x = 0; x < w; x++) bottoms.push(rows - r(3))
  // Piece together irregular bunches, preferring different species on borders.
  for (let i = 0; i < w * (rows + 1); i++) {
    if (board[i] !== -1 || Math.floor(i / w) > bottoms[i % w]) continue
    const cells = [i]
    const size = s.match - 1 + r(3)
    for (let k = 1; k < size; k++) {
      const choices = []
      for (const p of cells) {
        for (const j of adjacent(p, w, board.length)) {
          if (board[j] === -1 && !cells.includes(j) && Math.floor(j / w) <= bottoms[j % w]) choices.push(j)
        }
      }
      if (!choices.length) break
      cells.push(choices[r(choices.length)])
    }
    let palette = [0, 1, 2, 3]
    for (const p of cells) for (const j of adjacent(p, w, board.length)) palette = palette.filter(c => c !== board[j])
    const color = palette.length ? palette[r(palette.length)] : r(4)
    for (const p of cells) board[p] = color
  }
  if (s.rule === 1) {
    const count = 3 + r(2)
    for (let k = 0; k < count; k++) {
      const x = Math.floor((k + 0.5) * w / count)
      board[w * (1 + r(bottoms[x] - 1)) + x] = 4
    }
  }
  return board
}
function prune(board, w, cells) {
  for (const i of cells) {
    board[i] = -1
    for (const j of adjacent(i, w, board.length)) if (board[j] === 4) board[j] = -1
  }
  const held = []
  const visited = Array(board.length).fill(false)
  for (let i = 0; i < w; i++) if (board[i] !== -1) held.push(i), visited[i] = true
  for (let k = 0; k < held.length; k++) {
    for (const j of adjacent(held[k], w, board.length)) if (!visited[j] && board[j] !== -1) {
      held.push(j)
      visited[j] = true
    }
  }
  for (let i = 0; i < board.length; i++) if (!visited[i]) board[i] = -1
}
// Construct the ammunition queue by playing a full legal solution, then
// add a few spares. A short bunch is built up before the final match.
function harvest(board, s, r, w) {
  const trial = board.slice()
  const bag = []
  const moves = []
  let left = goalLeft(trial, s)
  for (let turn = 0; turn < 18 && left; turn++) {
    let best = null
    for (let x = 0; x < w; x++) {
      let end = x
      for (let j = x; j < trial.length; j += w) if (trial[j] !== -1) end = j + w
      if (end >= trial.length) continue
      const options = []
      for (const j of adjacent(end, w, trial.length)) {
        const c = trial[j]
        if (c >= 0 && c < 4 && !options.includes(c)) options.push(c)
      }
      for (const color of options) {
        const next = trial.slice()
        let count = 0
        let cells
        for (let p = end; p < trial.length; p += w) {
          count++
          next[p] = color
          cells = group(next, p, w)
          if (cells.length >= s.match) break
        }
        if (cells.length < s.match) continue
        const weight = 8 * count - Math.min(5, cells.length) + r(5)
        if (!best || weight < best.weight) best = { x, color, next, cells, weight, count }
      }
    }
    if (!best) return null
    for (let k = 0; k < best.count; k++) {
      moves.push(best.x)
      bag.push(best.color)
    }
    prune(best.next, w, best.cells)
    for (let i = 0; i < trial.length; i++) trial[i] = best.next[i]
    left = goalLeft(trial, s)
  }
  return left || !bag.length ? null : { bag, moves }
}
function orchard(s, r) {
  const w = s.difficulty === 3 ? 7 : 6
  let pick
  for (let attempt = 0; attempt < 7; attempt++) {
    const board = plant(s, r, w)
    if (s.rule === 2 && goalLeft(board, s) < 4) continue
    const route = harvest(board, s, r, w)
    if (!route) continue
    if (!pick || route.bag.length > pick.bag.length) pick = { board, ...route }
    if (pick.bag.length >= 5) break
  }
  if (!pick) {
    // A guaranteed solvable fan of separate hanging clusters.
    const board = Array(w * 8).fill(-1)
    const bag = [], moves = []
    for (let x = 0; x < w; x++) {
      const c = (s.target + x % 2) % 4
      for (let y = 0; y < s.match; y++) board[x + w * y] = y === 0 && s.rule === 1 && x % 2 === 0 ? 4 : c
      if (!s.rule || x % 2 === 0) moves.push(x), bag.push(c)
    }
    pick = { board, bag, moves }
  }
  for (let i = 0; i < 3 + (s.match === 4 ? 2 : 0); i++) pick.bag.push(r(4))
  return { w, h: 8, ...pick }
}

// Distances are fractions of the portrait playfield. Every sweep crosses
// every blossom even at the extremes of the wind animation.
function sky(s, r) {
  const flowers = []
  const wind = r(3) !== 0
  const twins = 2 + r(3)
  let y = 0
  let x = 500
  for (let i = 0; i <= s.steps; i++) {
    if (i) {
      y += 246 + r(59)
      x = x > 500 ? 185 + r(300) : 515 + r(300)
    }
    const pair = i >= 2 && (i % twins === 0 || (s.rule !== 0 && i === s.steps))
    if (pair) x = x < 500 ? 235 + r(75) : 690 + r(75)
    const alt = pair ? 1000 - x : 0
    const move = wind && i > 1 && r(4) ? 20 + r(35) : 0
    flowers.push({
      x, y, alt, move, phase: r(628),
      size: i < 2 ? 116 : 100 + r(14) - s.difficulty * 3,
      species: r(4), petals: 7 + r(6),
      sweep: 1830 - s.difficulty * 80 - i * 28 + r(285),
      direction: r(2) ? 1 : -1
    })
  }
  return { flowers, pulse: r(3) ? 0 : 6 + r(6) }
}

export function build(seed) {
  const s = settings(seed)
  const r = random(seed ^ 0xda82b301)
  const map = s.mode === 0 ? trellis(s, r) : s.mode === 1 ? orchard(s, r) : sky(s, r)
  return { ...s, ...map }
}
