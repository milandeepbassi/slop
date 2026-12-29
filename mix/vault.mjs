/*
 * A vault contains three chambers. Every chamber carries a witness in route,
 * encoded as tile taps, for the hint system and for offline solvability checks.
 * Cells are in row-major order and every board has five rows and columns.
 */
const dirs = [-5, 1, 5, -1]
const neighbor = (a,d) => a+d < 0 || a+d >= 25 ||
  (d === 1 && a % 5 === 4) || (d === -1 && a % 5 === 0) ? -1 : a+d
const cells = Array.from({length:25}, (_,i)=>i)
const inner = [6,7,8,11,12,13,16,17,18]
const bit = i => 1 << i
const mask = a => a.reduce((m,i) => m | bit(i),0)
const dist = (a,b) => Math.abs((a%5)-(b%5)) + Math.abs((a/5|0)-(b/5|0))

function random(seed) {
  let s = seed >>> 0
  return n => {
    s = (s + 0x9e3779b9) >>> 0
    let t = Math.imul(s ^ (s >>> 16),0x21f0aaad)
    t = Math.imul(t ^ (t >>> 15),0x735a2d97)
    return Math.floor(((t ^ (t >>> 15)) >>> 0) * (n / 4294967296))
  }
}
function mix(list,r) {
  const a = list.slice()
  for(let i=a.length-1; i; --i) {
    const j = r(i+1), v = a[i]
    a[i] = a[j]
    a[j] = v
  }
  return a
}

const worlds = [
  {
    adj: 'Copper Golden Amber Honey Sunken Ruby Lotus Gilded Jade Sacred Saffron Crimson Ancient Hidden Marble Silken'.split(' '),
    nouns: 'Idols Sentinels Paws Sphinx Crown Wardens Roar Shrine Totems Seals Guardians Claws'.split(' '),
    colors:['#ffae44','#ffc458','#fa9766'],
    summary: [
      'Push the cat idols onto gold seals in three lost shrines.',
      'Slide the cat idols all the way to a wall. Cover the gold seals in each shrine.',
      'Each push shifts a cat idol up to two tiles. Cover the gold seals in three shrines.'
    ],
    controls:'Tap the floor to walk. Tap a cat next to you to push it away. Undo if you get stuck.',
    action:'Tap to push'
  },
  {
    adj: 'Moonlit Frost Polar Crystal Sapphire Midnight Arctic Opal Starlit Cobalt Lunar Twilight Silver Winter Astral Velvet'.split(' '),
    nouns: 'Heist Hoard Larceny Dash Drift Chase Raid Thief Glide Escape Run Rush'.split(' '),
    colors:['#64e2ff','#ae9aff','#63fac9'],
    summary: [
      'Dash from wall to wall. Steal every jewel before you run out of dashes.',
      'Each jewel stops your slide. Grab them all with the fewest dashes.',
      'Steal every jewel in a few dashes. Purple portals warp you across the vault.'
    ],
    controls:'Tap in a straight line from the fox to dash in that direction. Undo to try a different route.',
    action:'Tap to dash'
  },
  {
    adj: 'Ember Obsidian Magma Ashen Sunfire Cinder Volcanic Phoenix Molten Scarlet Firelit Smoldering Eclipse Blazing Serpent Searing'.split(' '),
    nouns: 'Path Steps Exodus Trail Crossing Passage Descent Vault Ascent Escape Labyrinth Bridge'.split(' '),
    colors:['#ff6542','#ff836b','#ff4e71'],
    summary: [
      'Every stone crumbles behind you. Cross them all and finish on the sun.',
      'Hop over gaps in the lava. Break every stone and finish on the sun.',
      'Blue stones need two visits. Break the entire floor and finish on the sun.'
    ],
    controls:'Tap a lit stone to step there. Leave the sun for last. Undo to escape dead ends.',
    action:'Tap a stone'
  }
]
function identity(seed) {
  const r = random(seed), mode = r(3), rule = r(3), hue = r(3)
  const {adj,nouns} = worlds[mode]
  return {mode,rule,hue,title:adj[r(adj.length)]+' '+nouns[r(nouns.length)]}
}
export function describe(seed) {
  const {mode,rule,hue,title} = identity(seed)
  const {summary,controls,action,colors} = worlds[mode]
  return {title,description:summary[rule],controls,action,input:'point',category:'Puzzle',color:colors[hue],cover:mode}
}

// Flood fill is shared by the room generator and the push-state search.
function flood(start,solid) {
  let reached = bit(start), wave = reached
  while(wave) {
    wave = ((wave & 0xf7bdef) << 1 | (wave & 0x1ef7bde) >>> 1 | wave << 5 | wave >>> 5) &
      0x1ffffff & ~solid & ~reached
    reached |= wave
  }
  return reached
}
function chamber(r,number) {
  const order = mix(cells,r)
  let banned = 0
  const walls = []
  for(const p of order) {
    if(walls.length >= number) break
    const next = banned | bit(p)
    const first = 31 - Math.clz32((~next) & 0x1ffffff)
    if((flood(first,next) | next) === 0x1ffffff) {
      banned = next
      walls.push(p)
    }
  }
  return {walls,solid:banned,floor:order.filter(p=>!(banned & bit(p)))}
}

// Explore forward from the initial idol configuration. Identify states by the
// occupied cells and the connected component the fox can approach them from.
function shrine(r,rule,level) {
  const count = level ? 2 : 1
  const wanted = [2,4,6][level] + r(2)
  let best = null, value = -Infinity
  for(let attempt=0; attempt<10; attempt++) {
    const {walls,solid,floor} = chamber(r,3 + level + r(3))
    const idols = floor.filter(i=>inner.includes(i)).slice(0,count)
    if(idols.length!==count) continue
    const initial = mask(idols)
    const start = floor.find(p=>!(initial & bit(p)))
    const free = flood(start,solid | initial)
    const visited = new Set([initial*32 + Math.clz32(free)])
    const arrangements = new Set([initial])
    const queue = [{boxes:idols,free,steps:0}]
    const rotations = mix(dirs,r)
    for(let head=0; head<queue.length && head<160; head++) {
      const s = queue[head]
      if(s.steps >= wanted + 1) break
      const block = solid | mask(s.boxes)
      for(let k=0; k<count; k++) {
        const source = s.boxes[k]
        for(const d of rotations) {
          const behind = neighbor(source,-d)
          if(behind<0 || !(s.free & bit(behind))) continue
          let end = source
          const range = [1,4,2][rule]
          for(let n=0;n<range;n++) {
            const next = neighbor(end,d)
            if(next<0 || (block & bit(next))) break
            end = next
          }
          if(end === source) continue
          const boxes = s.boxes.slice()
          boxes[k] = end
          const filled = mask(boxes)
          const area = flood(source,solid | filled)
          const key = filled*32 + Math.clz32(area)
          if(visited.has(key)) continue
          visited.add(key)
          const state = {boxes,free:area,steps:s.steps+1,behind,source,prev:s,d,
            initialStand:s.initialStand??behind,glide:s.glide||Math.abs(end-source)>Math.abs(d)}
          queue.push(state)
          if(arrangements.has(filled)) continue
          arrangements.add(filled)
          if(filled & initial || filled & bit(state.initialStand) || state.steps < 2) continue
          const turn = state.prev.d !== d
          const quality = 14 - Math.abs(state.steps-wanted)*3 + (turn?0.6:0) - (rule && !state.glide?2.5:0) +
            (count>1 && dist(boxes[0],boxes[1])>1 ? 0.6 : 0) + r(100)/200
          if(quality <= value) continue
          const moves = []
          for(let n=state; n.prev; n=n.prev) moves.push([n.behind,n.source])
          moves.reverse()
          const start = moves[0][0], route = []
          let p = start
          for(const [from,box] of moves) {
            if(p!==from) route.push(from)
            route.push(box)
            p = box
          }
          best = {start,walls,idols,targets:boxes,route,par:state.steps}
          value = quality
        }
      }
    }
    if(value>=14) break
  }
  if(best) return best
  // An open shrine with two perpendicular shoves works at all push ranges.
  const end = rule===0 ? 13 : 14, goal = end - (rule===0 ? 5 : 10)
  return {start:11,walls:[0,20,24],idols:[12],targets:[goal],route:[12,end+5,end],par:2}
}

function heist(r,rule,level) {
  const count = 2+level, wanted = [3,5,7][level] + r(2)
  let best = null, value = -Infinity
  for(let attempt=0; attempt<28; attempt++) {
    const {walls,solid,floor} = chamber(r,4+r(4))
    const start = floor[0], gems = floor.slice(1,1+count)
    const portals = rule===2 ? floor.slice(-2) : []
    if(portals.length && dist(...portals)<3) continue
    const initial = mask(gems), seen = new Set([initial*32+start])
    const queue = [{p:start,left:initial,route:[],warp:false}]
    const order = mix(dirs,r)
    let solved = null
    for(let head=0; head<queue.length && !solved; head++) {
      const s = queue[head]
      for(const d of order) {
        let p = s.p, left = s.left, warp = s.warp
        for(let n=0; n<4; n++) {
          const next = neighbor(p,d)
          if(next<0 || solid & bit(next)) break
          p = next
          if(left & bit(p)) {
            left &= ~bit(p)
            if(rule===1 || !left) break
          }
          if(portals.includes(p)) {
            p = portals[1-portals.indexOf(p)]
            warp = true
            break
          }
        }
        const key = left*32+p
        if(seen.has(key)) continue
        seen.add(key)
        const route = s.route.concat(neighbor(s.p,d))
        if(!left) {
          solved = {route,warp}
          break
        }
        if(route.length < 11) queue.push({p,left,route,warp})
      }
    }
    if(!solved || solved.route.length<2) continue
    const {route,warp} = solved
    const score = -Math.abs(route.length-wanted) - (rule===2 && !warp ? 1.8 : 0)
    if(score>value) {
      best = {start,walls,gems,portals,route,par:route.length,budget:route.length+2-level}
      value = score
    }
    if(score===0) break
  }
  if(best) return best
  // Corner jewels work with both braking and sliding. Portals, if any,
  // are kept away from the edge occupied by the witness.
  const gems = [4,24,20,0].slice(0,count)
  const route = [2,9,23,15].slice(0,count)
  return {start:1,walls:[6,8,16,18],gems,portals:rule===2 ? [7,17] : [],route,par:count,budget:count+2-level}
}

function crossing(r,rule,level) {
  // Search for a self-avoiding walk. A leap reserves its skipped cell as a
  // missing stone so a future section of the trail can never block that leap.
  const wanted = [13,16,20][level]+r(2) - (rule===2 ? 2 : 0)
  const maxLeaps = rule===1 ? level+1 : 0
  let chosen, value = -Infinity, remaining = 650
  const path = [r(5)+20]
  function extend(at,taken,jumps,turns,prev) {
    if(--remaining<0) return
    const quality = path.length*3 + jumps*1.7 + turns*0.13 + dist(path[0],at)*0.15
    if(quality>value) { chosen = path.slice(); value=quality }
    if(path.length===wanted) return
    const turnsToTry = mix(dirs,r)
    const leap = maxLeaps>jumps && r(3)===0
    for(let pass=0;pass<(maxLeaps>jumps ? 2:1);pass++) {
      const hop = pass===0 ? leap : !leap
      for(const d of turnsToTry) {
        const q = neighbor(at,d)
        if(q<0 || taken & bit(q)) continue
        const p = hop ? neighbor(q,d) : q
        if(p<0 || taken & bit(p)) continue
        path.push(p)
        extend(p,taken|bit(q)|bit(p),jumps+(hop?1:0),turns+(prev!==d?1:0),d)
        path.pop()
        if(remaining<0) return
      }
    }
  }
  for(let n=0;n<4;n++) {
    remaining = 160
    path[0] = r(5)+20
    extend(path[0],bit(path[0]),0,0,0)
    if(chosen.length===wanted && value>wanted*3 + maxLeaps*1.7 + 1.2) break
  }
  const twice = []
  if(rule===2) {
    // Add a spur and return to the central moonstone. This creates a
    // two-use junction with a provable second approach.
    const seen = new Set(chosen)
    for(const p of mix(chosen.slice(1,-1),r)) {
      const side = mix(dirs,r).map(d=>neighbor(p,d)).find(n=>n>=0 && !seen.has(n))
      if(side===undefined) continue
      chosen.splice(chosen.indexOf(p)+1,0,side,p)
      twice.push(p)
      seen.add(side)
      if(twice.length === level+1) break
    }
  }
  const start = chosen[0], goal = chosen[chosen.length-1], route = chosen.slice(1)
  return {start,goal,walls:cells.filter(p=>!chosen.includes(p)),twice,route,par:route.length}
}

export function build(seed) {
  const {mode,rule,hue} = identity(seed)
  const r = random(seed ^ 0x722ac2bb)
  const generate = [shrine,heist,crossing][mode]
  return {seed:seed>>>0,mode,rule,hue,rooms:[0,1,2].map(i=>generate(r,rule,i))}
}
