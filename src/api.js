export async function api(path, options = {}) {
  const { method = 'GET', data, signal, timeout = 15000, keepalive = false } = options
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const response = await fetch('/api' + path, {
      method, credentials:'same-origin', referrerPolicy:'same-origin', signal: signal ?? controller.signal,
      // A player may reload as soon as the bookmark or thumb lights up.
      keepalive: keepalive || method === 'PUT' && path.endsWith('/state'),
      headers: data ? { 'Content-Type':'application/json' } : {},
      body: data ? JSON.stringify(data) : undefined,
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok || !Object.keys(result).length) {
      const error = new Error(result.error || 'Couldn’t reach Slop. Try again.')
      error.code = result.code
      error.status = response.status
      throw error
    }
    return result
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('That took too long. Give it another try.')
    if (error instanceof TypeError) throw new Error('Can’t reach the arcade. Check your connection and retry.')
    throw error
  } finally { clearTimeout(timer) }
}
export const post = (path, data) => api(path, {method:'POST', data})

// The first 108 games can start before this request finishes. Cache the larger
// collection independently from upvotes, saves and other private state.
let catalog
async function festival(edition) {
  if(catalog?.edition===edition)return catalog.items
  if(!/^[0-9a-f]{20}$/.test(edition))throw Error('Invalid edition')
  const response=await fetch('/games/festival/catalog-'+edition+'.json',
    {credentials:'omit',signal:AbortSignal.timeout(9000)})
  if(!response.ok)throw Error('Unavailable edition')
  const items=await response.json()
  if(!Array.isArray(items)||items.some(g=>!/^fest-[a-z]+-\d\d$/.test(g.id) ||
     g.url!=='/games/'+g.id+'/index.html'||g.art!=='/games/'+g.id+'/cover.webp'))throw Error('Invalid game')
  catalog={edition,items}
  return items
}
let graphics
export function availableGames(packet){
  if(!packet.games?.some(game=>game.render==='webgl'))return packet
  if(graphics==null){
    try{
      const canvas=document.createElement('canvas')
      const gl=canvas.getContext('webgl2')
      graphics=!!gl
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    }catch{graphics=false}
  }
  if(graphics)return packet
  // Older phones can play the illustrated edition where one is available.
  const games=packet.games.filter(g=>g.render!=='webgl'||g.fallback)
    .map(g=>g.render!=='webgl'?g:{...g,liteMode:true,action:g.fallback.action,controls:g.fallback.controls,
      input:g.fallback.input,description:g.fallback.description})
  return {...packet,games,unsupported:packet.games.filter(g=>g.render==='webgl'&&!g.fallback).map(g=>g.id)}
}
export async function loadCatalog() {
  const packet=await api('/games?compact=1')
  if(!packet.edition)return availableGames(packet)
  try {
    const cards=await festival(packet.edition)
    const updates=new Map()
    const games=packet.games.filter(game=>{
      if(!game.id.startsWith('fest-'))return true
      updates.set(game.id,game)
      return false
    })
    for(const card of cards)games.push({...card,source:'seed',
      vote:0,liked:false,saved:false,likeCount:0,dislikeCount:0,commentCount:0,playCount:0,...updates.get(card.id)})
    return availableGames({games})
  }catch{
    // A deployment can replace a catalog while an old tab is opening.
    return availableGames(await api('/games'))
  }
}

const ns = 'slop.v1.'
export function read(key, fallback, tab = false) {
  try {
    const store = tab ? sessionStorage : localStorage
    return JSON.parse(store.getItem(ns + key)) ?? fallback
  } catch { return fallback }
}
export function write(key, value, tab = false) {
  try {
    const store = tab ? sessionStorage : localStorage
    if (value === null) store.removeItem(ns + key)
    else store.setItem(ns + key, JSON.stringify(value))
    return true
  } catch { return false }
}

export const sessionId = read('tab', null, true) || Array.from(crypto.getRandomValues(new Uint8Array(18)),
  n => n.toString(16).padStart(2,'0')).join('')
write('tab', sessionId, true)

export function gameLink(id, target = 0) {
  return location.origin + '/g/' + encodeURIComponent(id) + (target > 0 ? '?beat=' + target : '')
}

export async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    const el = document.createElement('textarea')
    el.value = value
    el.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px;'
    const active = document.activeElement
    const parent = document.querySelector('dialog[open]') || document.body
    parent.appendChild(el)
    el.select()
    let success = false
    try { success = document.execCommand('copy') } catch {}
    el.remove()
    active?.focus?.({preventScroll:true})
    return success
  }
}
