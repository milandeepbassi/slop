// Memory-bounded promise cache. Launch one background worker per tab,
// never one per swipe. No network calls or external code generation.
const cache = new Map()
const pending = new Map()
let worker, local = false
function finish({id,recipe,failed}) {
  const job=pending.get(id)
  if (!job) return
  pending.delete(id)
  if (failed) {cache.delete(id);job.reject(new Error('Could not build this game'))}
  else job.resolve(recipe)
}
async function fallback(id) {
  try {
    const {buildRecipe} = await import('../mix/build.mjs')
    finish({id,recipe:buildRecipe(id)})
  } catch {finish({id,failed:true})}
}
function useLocal() {
  if (local) return
  local=true
  worker?.terminate()
  for(const id of pending.keys()) setTimeout(()=>fallback(id),0)
}
export function recipeFor(id) {
  if(cache.has(id)) {
    const item=cache.get(id)
    cache.delete(id)
    cache.set(id,item)
    return item
  }
  const job = new Promise((resolve,reject)=>pending.set(id,{resolve,reject}))
  cache.set(id,job)
  while(cache.size>18) cache.delete(cache.keys().next().value)
  if(local) setTimeout(()=>fallback(id),0)
  else {
    try {
      if(!worker) {
        worker = new Worker(new URL('./maker.worker.js',import.meta.url),{type:'module',name:'Slop game builder'})
        worker.onmessage = event=>finish(event.data)
        worker.onerror = useLocal
        worker.onmessageerror = useLocal
      }
      worker.postMessage(id)
    } catch { useLocal() }
  }
  return job
}
export function warmUp(ids) {
  for (const id of ids) recipeFor(id).catch(()=>{})
}
