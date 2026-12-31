import {parseMix} from '../mix/index.mjs'

const live = g => g.source==='ai' || g.source==='community' || /^(ai|g|community)-/.test(g.id)
const added = id => id.startsWith('fest-')
const catalogued = id => !parseMix(id)

// How much somebody enjoys each category, from -6 to 6. Older signals fade, so
// the feed follows a change of mood.
const scoreOf = (taste, category) => category && category!=='Other' && Number.isFinite(taste?.[category]) ? taste[category] : 0
export function learn(taste, category, amount) {
  if(!category || category==='Other')return taste
  const next={}
  for(const key of Object.keys(taste||{})){
    const value=scoreOf(taste,key)*.98
    if(Math.abs(value)>.1)next[key]=value
  }
  next[category]=Math.max(-6,Math.min(6,(next[category]||0)+amount))
  return next
}
export function worth({played,seconds,rounds}) {
  if(!played)return seconds<4 ? -.4 : 0
  return (seconds>=60 ? 2 : seconds>=20 ? 1 : 0) + (rounds>1 ? 1 : 0)
}
export function voteChange(field, entry) {
  if(field==='saved')return entry?.saved ? -2 : 2
  const vote=entry?.vote ?? (entry?.liked ? 1 : 0), wanted=field==='up' ? 1 : -1
  return 3*((vote===wanted ? 0 : wanted)-vote)
}
// Pick one of the liked categories, more often the ones they like most.
function favourite(taste, random, allowed) {
  const liked=Object.keys(taste||{}).filter(key=>scoreOf(taste,key)>=1 && allowed(key))
  let left=random()*liked.reduce((sum,key)=>sum+scoreOf(taste,key),0)
  return liked.find(key=>(left-=scoreOf(taste,key))<0) || null
}

// Only the home route rotates. A direct link, a score challenge and an
// invitation must always start on their own game.
export function openingGame(items, history, played) {
  const picks=items.filter(g=>g.opening && g.spotlight && !g.liteMode)
    .sort((a,b)=>a.spotlight-b.spotlight)
  if(!picks.length)return items[0]?.id
  const previous=Array.isArray(history)?history:[]
  const recent=Array.isArray(played)?played.slice(0,8):[]
  const next=picks.find(g=>!previous.includes(g.id) && !recent.includes(g.id))
    || picks.find(g=>!previous.includes(g.id))
    || picks.sort((a,b)=>previous.indexOf(b.id)-previous.indexOf(a.id))[0]
  return next.id
}

// Only a handful of games ship with the page, so every visit used to start on
// one of them. Once the whole catalogue is here, choose the next visit's first
// game from it, leaving out what this player has already been shown.
export function nextOpening(items, shown, random=Math.random, taste) {
  const seen=new Set(shown)
  const strong=items.filter(g=>added(g.id) && g.render==='webgl' && !g.liteMode && !g.turns)
  const fresh=strong.filter(g=>!seen.has(g.id))
  let picks=fresh.length ? fresh : strong
  if(taste) {
    const liked=random()<2/3 && favourite(taste,random,key=>picks.some(g=>g.category===key))
    const fit=picks.filter(g=>liked ? g.category===liked : scoreOf(taste,g.category)>-1)
    if(fit.length)picks=fit
  }
  return picks[Math.floor(random()*picks.length)] || null
}
// The choice is kept on the device, so check it before showing it.
export function savedOpening(game) {
  const id=game?.id
  return typeof id==='string' && /^fest-[\w-]{1,70}$/.test(id) && game.url==='/games/'+id+'/index.html' && game.art==='/games/'+id+'/cover.webp'
    ? {...game,opening:true} : null
}
export const shownLimit = 300
export const addShown = (shown, id) => [id,...(Array.isArray(shown)?shown:[]).filter(key=>key!==id)].slice(0,shownLimit)

// Build one finite pass through the real catalogue. A second pass can
// shuffle old games back in, but swiping never manufactures a new game.
export class Journey {
  constructor(seed=crypto.getRandomValues(new Uint32Array(1))[0]) {
    this.seed=seed
    this.games=new Map()
    this.current=null
    this.past=[]
    this.ahead=[]
    this.forward=0
    this.pool=[]
    this.cycle=0
    this.visited=new Set()
  }
  random(n) {
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
    return Math.floor(this.seed/4294967296*n)
  }
  shuffle(list) {
    const result=[...list]
    for(let i=result.length-1;i>0;i--){
      const j=this.random(i+1)
      ;[result[i],result[j]]=[result[j],result[i]]
    }
    return result
  }
  // Start with a few hand-picked games, spread different kinds of input
  // across the first screenful, then space out the rest over the pass.
  deal(ids, recent) {
    const highlights=[], turns=[], worlds=[], picks=[], originals=[], rest=[], releases=[], later=[]
    for(const id of ids) {
      const g=this.games.get(id)
      if(recent.has(id)) later.push(id)
      else if(live(g)) releases.push(id)
      else if(g.turns && !g.liteMode) turns.push(id)
      else if(g.spotlight) highlights.push(id)
      else if(g.render==='webgl' && !g.liteMode) worlds.push(id)
      else if(g.featured) picks.push(id)
      else if(added(id)) rest.push(id)
      else originals.push(id)
    }
    const star=this.shuffle(highlights), two=this.shuffle(turns), world=this.shuffle(worlds)
    const pick=this.shuffle(picks), classic=this.shuffle(originals), library=this.shuffle(rest)
    // Give a first swipe to one of the strongest recent releases.
    star.sort((a,b)=>Number(this.games.get(b).spotlight>6)-Number(this.games.get(a).spotlight>6))
    const order=[]
    const pattern=[star,world,pick,two,star,classic,world,pick,star,classic,world,library]
    while(order.length<40 && pattern.some(list=>list.length)) {
      for(const list of pattern) if(list.length) order.push(list.pop())
      if(releases.length) order.push(releases.shift())
    }
    // Interleave the remaining groups proportionally. This avoids a long
    // run from a single source or a single genre at the end of a visit.
    const groups=[star,two,world,pick,classic,library,releases.reverse()].filter(list=>list.length)
      .map(list=>({list,total:list.length,step:0}))
    while(groups.length) {
      let next=0
      for(let i=1;i<groups.length;i++) if(groups[i].step<groups[next].step) next=i
      const group=groups[next]
      order.push(group.list.pop())
      group.step+=1/group.total
      if(!group.list.length) groups.splice(next,1)
    }
    this.pool=[...order,...this.shuffle(later)].reverse()
    this.rank=new Map(this.pool.map((id,i)=>[id,i]))
    this.old=recent
  }
  // About two cards in three come from categories the player likes. The rest
  // follow the usual order, so there is always something new to find.
  drawLiked(path) {
    if(!this.taste || this.cycle || !this.random(3))return null
    const before=path.slice(-3).map(id=>this.games.get(id)).filter(Boolean)
    const liked=favourite(this.taste,()=>this.random(1e6)/1e6,key=>key!==before.at(-1)?.category)
    if(!liked)return null
    for(let i=this.pool.length-1;i>=0;i--){
      const g=this.games.get(this.pool[i])
      if(g?.category!==liked || this.old?.has(g.id) || (live(g) && before.some(live)))continue
      return this.pool.splice(i,1)[0]
    }
    return null
  }
  // A new like should show within a few swipes. Put the cards further ahead
  // back where they were in the pass, and let them be chosen again.
  retune(taste) {
    if(taste===this.taste)return
    this.taste=taste
    if(!this.expanded || this.cycle || !this.rank)return
    const keep=Math.max(4,this.forward)
    const back=this.ahead.slice(keep).filter(id=>this.rank.has(id))
    if(!back.length)return
    this.ahead=this.ahead.filter((id,i)=>i<keep || !this.rank.has(id))
    this.pool=[...this.pool,...back].sort((a,b)=>(this.rank.get(a)??-1)-(this.rank.get(b)??-1))
  }
  draw() {
    if(!this.expanded && !this.cycle && this.pool.length)return this.pool.pop()
    const path=[...this.past.slice(-24),this.current,...this.ahead]
    if(!this.pool.length){
      this.cycle++
      this.deal(this.all,new Set(path.slice(-Math.min(24,Math.max(1,this.all.length-3)))))
    }
    const liked=this.drawLiked(path)
    if(liked)return liked
    const recent=path.slice(-Math.min(22,Math.max(1,this.all.length-2)))
    const games=path.slice(-5).map(id=>this.games.get(id)).filter(Boolean)
    let best=Infinity, choice=this.pool.length-1
    for(let i=choice;i>=0 && i>=this.pool.length-24;i--){
      const key=this.pool[i], g=this.games.get(key)
      if(!g) continue
      const position=recent.lastIndexOf(key)
      // Don't bury a featured game or the first invitation just because a
      // nearby title uses the same genre. Keep existing history intact.
      const dislike=Math.max(0,-scoreOf(this.taste,g.category))
      if(i===this.pool.length-1 && position<0 && !dislike && ((g.spotlight && path.length<3) ||
        (g.turns && !g.liteMode && !games.at(-1)?.turns)))break
      const genre=g.category ? games.map(entry=>entry.category).lastIndexOf(g.category) : -1
      const cost=(position<0 ? 0 : 100+position*10)
        + (genre<0 ? 0 : (genre+1)*2)
        + dislike*4
        + (live(g) && games.slice(-3).some(live) ? 12 : 0)
        + (g.input && games.slice(-2).length===2 && games.slice(-2).every(h=>h.input===g.input) ? 1 : 0)
        + (this.pool.length-i-1)*.45
      if(cost<best) {best=cost;choice=i}
      if(!cost) break
    }
    return this.pool.splice(choice,1)[0]
  }
  refresh(items, id, byId) {
    const before=this.games
    this.items=items
    this.games=byId || new Map(items.map(g=>[g.id,g]))
    this.all=[...this.games.keys()].filter(catalogued)
    const previous=this.expanded
    this.expanded=this.all.some(key=>added(key) && !this.games.get(key).opening)
    if(!this.current) return
    const allowed=key=>this.games.has(key) || !!parseMix(key)
    this.past=this.past.filter(allowed)
    this.forward=this.ahead.slice(0,this.forward).filter(allowed).length
    this.ahead=this.ahead.filter(allowed)
    this.pool=this.pool.filter(key=>this.games.has(key))
    if(this.expanded && !previous) {
      // Replace speculative cards when the larger collection arrives.
      // Preserve the exact path through cards the player actually saw.
      this.ahead.length=this.forward
      if(this.past.length===1 && this.synthetic===this.past[0])this.past.length=0
      this.pool=[]
      this.hydrating=true
      return
    }
    let slot=Math.max(1,this.forward)
    for(const key of this.all){
      if(before.has(key) || key===id)continue
      if(slot<26){this.ahead.splice(slot,0,key);slot+=6}
      else this.pool.unshift(key)
    }
  }
  move(id) {
    this.synthetic=null
    const keep=this.games.has(this.current) || parseMix(this.current)
    if(id===this.past.at(-1)){
      this.past.pop()
      if(keep){this.ahead.unshift(this.current);this.forward++}
    }else{
      if(keep)this.past.push(this.current)
      const index=this.ahead.indexOf(id)
      if(index>=0){
        this.past.push(...this.ahead.splice(0,index))
        this.ahead.shift()
        this.forward=Math.max(0,this.forward-index-1)
      }else{
        const i=this.pool.indexOf(id)
        if(i>=0)this.pool.splice(i,1)
      }
    }
    this.current=id
  }
  seek(items,id,recent=[],byId,earlier=[],taste) {
    if(!id||!items.length)return {ids:[]}
    if(items!==this.items)this.refresh(items,id,byId)
    if(!this.games.has(id) && !parseMix(id))id=this.all[0]
    const first=!this.current
    if(first)this.current=id
    else if(id!==this.current)this.move(id)
    if(!this.expanded)this.visited.add(id)
    if(first||this.hydrating){
      this.hydrating=false
      if(this.expanded){
        const used=new Set([id,...this.visited,...this.ahead])
        this.deal(this.all.filter(key=>!used.has(key)),new Set([...recent.slice(0,30),...earlier]))
      }else{
        const i=this.all.indexOf(id)
        const rotated=i<0?this.all:[...this.all.slice(i+1),...this.all.slice(0,i)]
        const seen=new Set(recent.slice(0,26))
        this.pool=[...rotated.filter(k=>!seen.has(k)),...rotated.filter(k=>seen.has(k))].reverse()
      }
    }
    this.retune(taste)
    this.past=this.past.slice(-80)
    if(this.ahead.length>110){
      this.ahead.length=110
      this.forward=Math.min(this.forward,110)
    }
    if(!this.past.length){
      const skip=new Set([id,...this.ahead.slice(0,4)])
      const prior=this.pool.find(k=>!skip.has(k)) || this.all.find(k=>!skip.has(k))
      if(prior){this.past.push(prior);this.synthetic=prior}
    }
    const count=Math.max(0,Math.min(26,this.all.length-1))
    while(this.ahead.length<count && this.all.length){
      const next=this.draw()
      if(!next)break
      this.ahead.push(next)
    }
    const shown=new Set([this.past.at(-1),id].filter(Boolean))
    for(const key of this.ahead) {
      shown.add(key)
      if(shown.size>=8)break
    }
    return {ids:[...shown]}
  }
}
