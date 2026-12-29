import {families, mixID, parseMix} from '../mix/index.mjs'

// Each visit has an open-ended queue. Only a small playable window and
// the most recent navigation history are retained as the player advances.
export class Journey {
  constructor(seed=crypto.getRandomValues(new Uint32Array(1))[0]) {
    this.seed = seed
    this.seq = 0
    this.index = 0
    this.current = null
    this.seen = new Set()
    this.past = []
    this.ahead = []
    this.pool = []
    this.modes = []
    this.nextMix = 8
    this.cycle = 0
  }
  random(n) {
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
    return Math.floor(this.seed/4294967296*n)
  }
  shuffle(list) {
    const result = [...list]
    for(let i=result.length-1;i>0;i--){
      const j = this.random(i+1)
      ;[result[i],result[j]]=[result[j],result[i]]
    }
    return result
  }
  fresh() {
    if(!this.modes.length) {
      this.modes=this.shuffle(families)
      if (this.modes[0]===this.lastFamily) this.modes.push(this.modes.shift())
    }
    const family = this.modes.shift()
    this.lastFamily=family
    this.seq++
    return mixID(family,(this.random(4294967296) ^ Math.imul(this.seq,0x9e3779b1))>>>0)
  }
  seek(items, id, recent=[]) {
    if (!id || !items.length) return {ids:[],warm:[]}
    const all = items.map(g=>g.id)
    const available = new Set(all)
    const allowed = key=>available.has(key)||!!parseMix(key)
    if(!this.current) {
      this.current=id
      const index = all.indexOf(id)
      const rotated = index<0 ? all : [...all.slice(index+1),...all.slice(0,index)]
      const older = new Set(recent.slice(0,26))
      this.pool = [...rotated.filter(key=>!older.has(key)),...rotated.filter(key=>older.has(key))]
      this.seen = available
      if (this.pool.length>6) this.past.push(this.pool.at(-1))
      if (parseMix(id)) this.nextMix=3
    } else {
      // Retain position across count refreshes, and remove hidden entries
      // from both directions immediately. Insert new community games soon.
      this.past=this.past.filter(allowed)
      this.ahead=this.ahead.filter(allowed)
      this.pool=this.pool.filter(allowed)
      const arriving=all.filter(key=>!this.seen.has(key)&&key!==id)
      for(let j=0;j<arriving.length;j++) this.ahead.splice(1+j*4,0,arriving[j])
      this.seen=available
      if(id!==this.current) {
        if (id===this.past.at(-1)) {
          this.past.pop()
          if(allowed(this.current)) this.ahead.unshift(this.current)
        } else {
          if(allowed(this.current)) this.past.push(this.current)
          const position=this.ahead.indexOf(id)
          if(position>=0) {
            this.past.push(...this.ahead.splice(0,position))
            this.ahead.shift()
          } else {
            this.pool = this.pool.filter(item=>item!==id)
            this.ahead=this.ahead.filter(item=>item!==id)
          }
        }
        this.current=id
      }
    }
    this.past=this.past.slice(-80)
    if(this.ahead.length>110) this.ahead.length=110
    if(!this.past.length){
      const prev=this.shuffle(all.filter(item=>item!==id && !this.ahead.slice(0,7).includes(item))).slice(0,12)
      this.past=prev.length?prev:[this.fresh()]
    }
    const favourites=items.filter(i=>i.saved||i.liked).map(g=>g.id)
    while(this.ahead.length<26){
      this.index++
      const lately=new Set([...this.past.slice(-22),id,...this.ahead].slice(-Math.min(22,Math.max(3,all.length-2))))
      const replay = this.index%23===0 && favourites.find(game=>!lately.has(game))
      if(this.index>=this.nextMix) {
        this.nextMix=this.index+(this.cycle?2:3)+this.random(2)
        this.ahead.push(this.fresh())
        continue
      }
      if (replay) {this.ahead.push(replay);this.pool=this.pool.filter(key=>key!==replay);continue}
      if(!this.pool.length) {
        this.cycle++
        const batch=this.shuffle(all)
        this.pool=[...batch.filter(key=>!lately.has(key)),...batch.filter(key=>lately.has(key))]
      }
      const choice=this.pool.findIndex(key=>!lately.has(key))
      if(choice<0) {
        if(this.pool.length>all.length-3) this.ahead.push(this.fresh())
        else {
          this.pool=[]
          this.ahead.push(this.fresh())
        }
      } else this.ahead.push(this.pool.splice(choice,1)[0])
    }
    const prev = this.past.at(-1)
    const shown = [prev,id,...this.ahead.slice(0,6)].filter(Boolean)
    // Direct links and manual selections can coincide with a future slot.
    const unique = Array.from(new Set(shown))
    return {ids:unique,warm:[id,...this.ahead].filter(key=>parseMix(key)).slice(0,7)}
  }
}
