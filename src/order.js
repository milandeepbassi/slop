import {families, mixGame, mixID, parseMix} from '../mix/index.mjs'

const festival = id => id.startsWith('fest-')
const submission = game => game.source==='ai' || game.source==='community' || /^(ai|g|community)-/.test(game.id)

// Each visit has an open-ended queue. Only a small playable window and
// the most recent navigation history are retained as the player advances.
export class Journey {
  constructor(seed=crypto.getRandomValues(new Uint32Array(1))[0]) {
    this.seed = seed
    this.seq = 0
    this.index = 0
    this.current = null
    this.games = new Map()
    this.played = new Set()
    this.favouriteIndex = 0
    this.forward = 0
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
  // Build a complete pass separately from the small playable window. Keep
  // new submissions in publication order and shuffle the two seed catalogs.
  deal(keys, recent, opening=false) {
    const originals=[], titles=[], live=[], later=[], order=[]
    for(const key of keys) {
      if(recent.has(key)) later.push(key)
      else if(festival(key)) titles.push(key)
      else if(submission(this.games.get(key))) live.push(key)
      else originals.push(key)
    }
    const classics=this.shuffle(originals)
    let games=this.shuffle(titles)
    if(opening) {
      // Show a different title from each genre on every visit. A shuffled
      // sample prevents large categories from crowding out the smaller ones.
      const active=new Set([this.current,...this.ahead].map(key=>this.games.get(key)?.category))
      const sample=new Map()
      for(const key of games) {
        const genre=this.games.get(key).category
        if(!active.has(genre) && !sample.has(genre)) sample.set(genre,key)
      }
      const featured=this.shuffle(['Shooter','Adventure','Horror']).map(genre=>sample.get(genre)).filter(Boolean)
      const selected=new Set([...featured,...sample.values()])
      games=games.filter(key=>!selected.has(key))
      games.push(...[...selected].reverse())
    }
    // Keep originals frequent near the start, then pace the remaining
    // originals across the whole pass instead of exhausting them early.
    let nextClassic=4+this.random(3)
    while(games.length || classics.length) {
      if(!games.length || (classics.length && order.length>=nextClassic)) {
        order.push(classics.pop())
        const gap=order.length<40 ? 5 : 1+Math.round(games.length/Math.max(1,classics.length))
        nextClassic=order.length+Math.max(0,gap-2+this.random(3))
      } else order.push(games.pop())
    }
    const deck=[], firstLive=opening ? 3 : 1
    let newGame=0
    for(const key of order) {
      if(newGame<live.length && deck.length%4===firstLive) deck.push(live[newGame++])
      deck.push(key)
    }
    this.pool=[...deck,...live.slice(newGame),...this.shuffle(later)]
    this.pending=new Set(this.pool)
    this.pool.reverse()
  }
  // Scan only a small number of alternatives, even with a large catalog.
  // Cards are popped from the end. Direct visits and favourites can claim
  // a card out of sequence in O(1) by deleting it from pending.
  draw(lately, genres, recentLive) {
    let choice=-1, best=Infinity
    while(this.pool.length && !this.pending.has(this.pool.at(-1))) this.pool.pop()
    for(let i=this.pool.length-1;i>=0 && i>=this.pool.length-24;i--) {
      const key=this.pool[i]
      if(!this.pending.has(key) || lately.has(key)) continue
      const game=this.games.get(key)
      if(recentLive && submission(game)) continue
      const penalty=genres.lastIndexOf(game.category)
      if(penalty<best) {best=penalty;choice=i}
      if(best<0 || (submission(game) && penalty<genres.length-3)) break
    }
    if(choice<0 || best===genres.length-1) return this.freshMix(genres)
    const key=this.pool.splice(choice,1)[0]
    this.pending.delete(key)
    return key
  }
  freshMix(genres) {
    let pick, best=Infinity
    for(let n=0;n<12;n++) {
      const key=this.fresh()
      if(this.lastFamily===this.lastMix) continue
      const penalty=genres.lastIndexOf(mixGame(key).category)
      if(penalty<best) {best=penalty;pick=key}
      if(best<0) break
    }
    this.lastMix=parseMix(pick).family
    return pick
  }
  favourite(lately, genres, recentLive) {
    for(let i=0;i<Math.min(24,this.favourites.length);i++) {
      const key=this.favourites[this.favouriteIndex++ % this.favourites.length]
      if(!this.pending.has(key) || lately.has(key)) continue
      const game=this.games.get(key)
      if(genres.includes(game.category) || (recentLive && submission(game))) continue
      this.pending.delete(key)
      return key
    }
  }
  genre(key) {
    return this.games.get(key)?.category || mixGame(key)?.category
  }
  // App supplies a new immutable array on hydration, removals and count
  // changes. Ordinary swipes can reuse the existing index and deck.
  refresh(items, id, byId) {
    const before=this.games
    this.items=items
    this.games=byId || new Map(items.map(g=>[g.id,g]))
    this.all=[...this.games.keys()]
    this.favourites=items.filter(i=>i.saved||i.liked).map(g=>g.id)
    const opening=!this.pending && this.all.some(festival)
    if(!this.current) return opening
    const arriving=this.all.filter(key=>!before.has(key))
    if(before.size+arriving.length!==this.all.length) {
      const allowed=key=>this.games.has(key)||!!parseMix(key)
      this.past=this.past.filter(allowed)
      this.forward=this.ahead.slice(0,this.forward).filter(allowed).length
      this.ahead=this.ahead.filter(allowed)
      this.pool=this.pool.filter(allowed)
      for(const key of before.keys()) if(!allowed(key)) {
        this.pending?.delete(key)
        this.played.delete(key)
      }
    }
    if(opening) return true
    // Promote fresh approvals after the next swipe, or after the part of
    // the queue we're retracing. Large batches stay in the deck.
    let slot=Math.max(1,this.forward)
    const extra=[]
    for(const key of arriving) {
      if(key===id) continue
      const game=this.games.get(key)
      if(this.pending && submission(game)) {
        while(slot<26 && slot<this.ahead.length &&
          (this.genre(this.ahead[slot-1])===game.category || this.genre(this.ahead[slot])===game.category)) slot++
      }
      if(this.pending && (slot>=26 || !submission(game))) extra.push(key)
      else {this.ahead.splice(slot,0,key);slot+=4}
    }
    if(extra.length) this.deal([...extra,...this.pending],new Set())
    return false
  }
  move(id) {
    const keep=this.games.has(this.current) || parseMix(this.current)
    if(id===this.past.at(-1)) {
      this.past.pop()
      this.pending?.delete(id)
      if(keep) {this.ahead.unshift(this.current);this.forward++}
    } else {
      if(keep) this.past.push(this.current)
      const position=this.ahead.indexOf(id)
      if(position>=0) {
        this.past.push(...this.ahead.splice(0,position))
        this.ahead.shift()
        this.forward=Math.max(0,this.forward-position-1)
      } else if(this.pending) this.pending.delete(id)
      else this.pool=this.pool.filter(item=>item!==id)
    }
    this.current=id
  }
  seek(items, id, recent=[], byId) {
    if (!id || !items.length) return {ids:[],warm:[]}
    const opening=items!==this.items && this.refresh(items,id,byId)
    const all=this.all
    if(!this.games.has(id) && !parseMix(id)) id=all[0]
    if(!this.current) {
      this.current=id
      if(!opening) {
        const index = all.indexOf(id)
        const rotated = index<0 ? all : [...all.slice(index+1),...all.slice(0,index)]
        const older = new Set(recent.slice(0,26))
        this.pool = [...rotated.filter(key=>!older.has(key)),...rotated.filter(key=>older.has(key))]
        if (this.pool.length>6) this.past.push(this.pool.at(-1))
      }
      if (parseMix(id)) this.nextMix=3
    } else if(id!==this.current) this.move(id)
    if(!this.pending && this.games.has(id)) this.played.add(id)
    if(opening) {
      // Hydration may finish after several swipes, including swipes back.
      // Keep the actual path and replace only the unvisited preview.
      this.ahead.length=this.forward
      if(!this.forward && id==='rush' && this.games.has('stack') && !this.played.has('stack')) {
        this.ahead.push('stack')
      }
      for(const key of this.ahead) this.played.add(key)
      this.index=this.ahead.length
      this.cycle=0
      this.nextMix=parseMix(id)?3:8
      this.deal(all.filter(key=>!this.played.has(key)),new Set(recent.slice(0,26)),true)
      if(!this.past.length && this.pool.length>6) this.past.push(this.pool[0])
    }
    this.past=this.past.slice(-80)
    if(this.ahead.length>110) {
      // Return unvisited cards to the deck when going back beyond history.
      if(this.pending) for(const key of this.ahead.slice(Math.max(110,this.forward)).reverse()) {
        if(this.games.has(key) && !this.pending.has(key)) {
          this.pending.add(key)
          this.pool.push(key)
        }
      }
      this.ahead.length=110
      this.forward=Math.min(this.forward,110)
    }
    if(!this.past.length){
      const exclude=new Set([id,...this.ahead])
      const prev=[]
      if(this.pending) {
        for(let i=0;i<40 && prev.length<12;i++) {
          const key=all[this.random(all.length)]
          if(!exclude.has(key)) {exclude.add(key);prev.push(key)}
        }
      } else prev.push(...this.shuffle(all.filter(item=>!exclude.has(item))).slice(0,12))
      this.past=prev.length?prev:[this.fresh()]
    }
    while(this.ahead.length<26){
      this.index++
      const path=[...this.past.slice(-22),id,...this.ahead]
      const lately=new Set(path.slice(-Math.min(22,Math.max(3,all.length-2))))
      const genres=this.pending && path.slice(-Math.min(5,this.index)).map(key=>this.genre(key))
      if(this.index>=this.nextMix) {
        this.nextMix=this.index+(this.cycle?2:3)+this.random(2)
        this.ahead.push(this.pending ? this.freshMix(genres) : this.fresh())
        continue
      }
      if(this.pending) {
        if(!this.pending.size) {this.cycle++;this.deal(all,lately)}
        const recentLive=path.slice(-2).some(key=>this.games.has(key) && submission(this.games.get(key)))
        const pick=this.index%23===0 && this.favourite(lately,genres,recentLive)
        this.ahead.push(pick || this.draw(lately,genres,recentLive))
        continue
      }
      const replay=this.index%23===0 && this.favourites.find(game=>!lately.has(game))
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
    // A manual replay can appear twice while retracing a path. Keep the
    // exact history, but display each game only once in the preview.
    const shown=new Set([this.past.at(-1),id])
    for(const key of this.ahead) {
      shown.add(key)
      if(shown.size===8) break
    }
    return {ids:[...shown],warm:[id,...this.ahead].filter(key=>parseMix(key)).slice(0,7)}
  }
}
