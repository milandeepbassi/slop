/* Pure room rules. Encoded coordinates are 0…24. No clocks or drawing here. */
const VaultPuzzle = (() => {
  'use strict'
  const dirs = [-5,1,5,-1]
  const cell = i => Number.isInteger(i) && i>=0 && i<25
  const step = (a,d) => !cell(a+d) || (d===1 && a%5===4) || (d===-1 && a%5===0) ? -1 : a+d
  const bit = i => 1 << i
  const mask = a => a.reduce((m,i)=>m | bit(i),0)
  const size = m => {
    let n = 0
    while(m) { m &= m-1; n++ }
    return n
  }
  function roomFor(world,index) {
    const {mode,rule} = world
    const room = world.rooms[index]
    const floors = 0x1ffffff ^ mask(room.walls)
    const goals = mask(room.targets||[])
    const entry = {
      p:room.start, boxes:room.idols||[], jewels:mask(room.gems||[]),
      live:floors, twice:mask(room.twice||[]), moves:0, pushes:0
    }
    function won(s) {
      if(mode===0) return goals===mask(s.boxes)
      if(mode===1) return !s.jewels
      return s.p===room.goal && s.moves===room.par
    }
    // Breadcrumbs for automatic walking around pillars and idols.
    function reach(s) {
      const open = floors & ~mask(s.boxes), queue = [s.p]
      const parent = new Int8Array(25).fill(-1)
      parent[s.p] = s.p
      for(let n=0; n<queue.length; n++) {
        const here = queue[n]
        for(const d of dirs) {
          const p = step(here,d)
          if(p>=0 && (open & bit(p)) && parent[p]===-1) {
            parent[p] = here
            queue.push(p)
          }
        }
      }
      return parent
    }
    function push(s,source) {
      const i = s.boxes.indexOf(source)
      const d = source-s.p
      if(i<0 || !dirs.includes(d) || step(s.p,d)!==source) return null
      const free = floors & ~mask(s.boxes), length = [1,4,2][rule]
      let end = source
      for(let n=0;n<length;n++) {
        const p = step(end,d)
        if(p<0 || !(free & bit(p))) break
        end = p
      }
      if(end===source) return null
      const boxes = s.boxes.slice()
      boxes[i] = end
      return {kind:'push',path:[source],source,end,
        next:{...s,p:source,boxes,pushes:s.pushes+1,moves:s.moves+1}}
    }
    function walk(s,target) {
      if(s.boxes.includes(target)) return push(s,target)
      const via = reach(s)
      if(via[target]===-1) return null
      const path = []
      for(let p=target; p!==s.p; p=via[p]) path.push(p)
      path.reverse()
      return {kind:'walk',path,next:{...s,p:target,moves:s.moves+1}}
    }
    function dash(s,d) {
      if(s.moves>=room.budget) return null
      let jewels = s.jewels, p = s.p, warp = false
      const path = []
      for(let n=0;n<4;n++) {
        const q = step(p,d)
        if(q<0 || !(floors & bit(q))) break
        path.push(q)
        p = q
        if(jewels & bit(q)) {
          jewels &= ~bit(q)
          if(rule===1 || !jewels) break
        }
        if(room.portals.includes(q)) {
          p = room.portals[1-room.portals.indexOf(q)]
          path.push(p)
          warp = true
          break
        }
      }
      if(!path.length || (p===s.p && jewels===s.jewels)) return null
      return {kind:'dash',path,warp,next:{...s,p,jewels,moves:s.moves+1}}
    }
    function cross(s,d) {
      let p = step(s.p,d)
      if(p<0) return null
      if(!(s.live & bit(p)) && rule===1) p = step(p,d)
      if(p<0 || !(s.live & bit(p))) return null
      // The sun is a finish stone, never a through route.
      if(p===room.goal && s.moves!==room.par-1) return null
      const twice = s.twice & ~bit(s.p)
      const live = s.twice & bit(s.p) ? s.live : s.live & ~bit(s.p)
      return {kind:'cross',path:[p],next:{...s,p,live,twice,moves:s.moves+1}}
    }
    function move(s,target) {
      if(!cell(target) || target===s.p || won(s)) return null
      if(mode===0) return walk(s,target)
      const dx = target%5 - s.p%5, dy = (target/5|0)-(s.p/5|0)
      if(dx && dy) return null
      const d = dx ? Math.sign(dx) : Math.sign(dy)*5
      if(mode===1) return dash(s,d)
      const answer = cross(s,d)
      return answer && answer.next.p===target ? answer : null
    }
    function options(s) {
      if(won(s)) return []
      return dirs.map(d=>mode===0 ? push(s,step(s.p,d)) :
        mode===1 ? dash(s,d) : cross(s,d)).filter(Boolean)
    }
    // Keep a conservative graph of all present and future approaches to each
    // stone. In a leap chamber it includes jumps that open only after a break.
    const links=mode!==2 ? null : Array.from({length:25},(_,p)=>{
      let nearby=0
      for(const d of dirs) {
        let q=step(p,d)
        if(q===-1)continue
        nearby |= bit(q)
        if(rule===1 && (q=step(q,d))>=0)nearby |= bit(q)
      }
      return nearby
    })
    function disconnected(s) {
      if(won(s))return false
      const open=s.live & ~bit(room.goal)
      if(!(links[room.goal] & open))return true
      let reached=0, frontier=bit(s.p)
      while(frontier) {
        const p=31-Math.clz32(frontier)
        const edge=links[p] & s.live
        if(!s.twice && p!==s.p && !(edge & (edge-1)))return true
        reached |= bit(p)
        frontier=(frontier | edge) & open & ~reached
      }
      return reached!==open
    }
    function stuck(s) {
      if(won(s)) return false
      if(mode===1) return s.moves>=room.budget || !options(s).length
      if(mode===2) return !options(s).length || disconnected(s)
      // A statue against two perpendicular walls can never leave its corner.
      return s.boxes.some(p=>!(goals & bit(p)) && [1,-1].some(d=>!(floors & bit(step(p,d)))) &&
        [5,-5].some(d=>!(floors & bit(step(p,d)))))
    }
    const key = s => mode===0 ? mask(s.boxes)*32+s.p :
      mode===1 ? s.jewels*32+s.p : s.live+'|'+s.twice+'|'+s.p
    const witness = new Map()
    let solution = entry
    for(const target of room.route) {
      const result = move(solution,target)
      if(!result) throw new Error('Invalid room route')
      witness.set(key(solution),{target,moves:solution.moves})
      solution = result.next
    }
    if(!won(solution)) throw new Error('Unsolved room')

    // A hint does not rewind progress. If the player strays from the original
    // solution, search for a continuation from the position they actually made.
    function guide(s) {
      const known = witness.get(key(s))
      if(known && (mode!==1 || s.moves + room.par - known.moves <= room.budget)) return known.target
      const seen = new Set([key(s)])
      if(mode===2) {
        let budget = 5200
        function trail(state) {
          if(disconnected(state))return -1
          if(--budget<0) return -2
          for(const d of dirs) {
            const next = cross(state,d)?.next
            if(!next || seen.has(key(next))) continue
            seen.add(key(next))
            if(won(next) || witness.has(key(next)) || trail(next)>=0) return next.p
            if(budget<0) return -2
          }
          return -1
        }
        return trail(s)
      }
      const queue = [{state:s,first:-1}]
      for(let head=0;head<queue.length && head<2400;head++) {
        const {state,first} = queue[head]
        if(mode===1) {
          for(const action of options(state)) {
            const next = action.next
            if(seen.has(key(next))) continue
            const tap = first<0 ? action.path[0] : first
            if(won(next)) return tap
            seen.add(key(next))
            queue.push({state:next,first:tap})
          }
        } else {
          const via = reach(state)
          for(const source of state.boxes) for(const d of dirs) {
            const behind = step(source,-d)
            if(behind<0 || via[behind]===-1) continue
            const next = push({...state,p:behind},source)?.next
            if(!next || seen.has(key(next))) continue
            const tap = first<0 ? behind===s.p ? source : behind : first
            if(won(next) || witness.has(key(next))) return tap
            seen.add(key(next))
            queue.push({state:next,first:tap})
          }
        }
      }
      return queue.length>2400 ? -2 : -1
    }
    return {room,mode,rule,floors,goals,entry,won,move,options,stuck,guide,reach}
  }
  function parse(data) {
    const small = n=>Number.isInteger(n) && n>=0 && n<=2
    const list = (a,lo,hi) => Array.isArray(a) && a.length>=lo && a.length<=hi && a.every(cell)
    if(!data || !small(data.mode) || !small(data.rule) || !small(data.hue) ||
        !Number.isInteger(data.seed) || (data.seed>>>0)!==data.seed ||
        !Array.isArray(data.rooms) || data.rooms.length!==3) return null
    for(const r of data.rooms) {
      if(!r || !cell(r.start) || !list(r.walls,0,22) || !list(r.route,1,50) ||
        !Number.isInteger(r.par) || r.par<1 || r.par>50 || r.walls.includes(r.start)) return null
      if(data.mode===0 && (!list(r.idols,1,2) || !list(r.targets,r.idols.length,r.idols.length))) return null
      if(data.mode===1 && (!list(r.gems,1,5) || !list(r.portals,0,2) || r.portals.length===1 ||
        !Number.isInteger(r.budget) || r.budget<r.par || r.budget>24)) return null
      if(data.mode===2 && (!list(r.twice,0,5) || !cell(r.goal))) return null
    }
    try { return data.rooms.map((_,i)=>roomFor(data,i)) } catch { return null }
  }
  return {parse,dirs,step,bit,mask,size}
})()
