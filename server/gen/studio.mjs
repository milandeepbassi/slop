import { createBudget } from './budget.mjs'
import { providerFor } from './providers.mjs'
import { schema, brief, describeDesign, validateDesign } from './design.mjs'
import { playerBrief } from './player-idea.mjs'
import { ApiError } from '../validation.mjs'

const fileKey = id => 'games/'+id+'/v1/game.json'
const unavailable = () => new ApiError(404,'NOT_FOUND','Game unavailable.')
const utcReserveWindow = 5*60_000
const promptCooldown = 2000
const promptLimits = {
  BUSY:'A game is being made. Please try again in a moment.',
  COOLDOWN:'Give it a couple of seconds before making another game.',
  DAY_LIMIT:'Today’s AI budget is used up. Try again after midnight UTC.',
  MONTH_LIMIT:'This month’s AI budget is used up. Try again next month.',
  ROLLOVER:'The daily AI budget is about to reset. Try again after midnight UTC.',
  PLAYER_LIMIT:'You’ve made three games in the last hour. Please try again later.'
}
const promptError = code => Object.hasOwn(promptLimits,code)
  ? new ApiError(429,code,promptLimits[code])
  : new ApiError(503,code,code==='UNCONFIRMED'
    ? 'Slop couldn’t confirm publication. Check My games before trying again.'
    : 'AI generation is unavailable right now. Please try again later.')
const idForGame = () => 'ai-'+Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('')

export function budgetConfig(env) {
  const money=String(env.SLOP_MONTHLY_USD ?? '250').trim()
  const seconds=String(env.SLOP_AI_INTERVAL_SECONDS ?? '3600').trim()
  if(!/^(?:0|[1-9][0-9]{0,5})(?:[.][0-9]{1,2})?$/.test(money)) throw Error('Invalid monthly amount')
  if(!/^[0-9]{1,6}$/.test(seconds) || +seconds<60 || +seconds>86400) throw Error('Invalid generation interval')
  return {monthlyMicros:Math.round(Number(money)*100)*10_000,cooldownMs:+seconds*1000}
}

// Scheduled designs and authenticated requests share one budget table,
// one outstanding hold and the same publication and validation path.
export function studioFor({store,assets,env={},makeProvider,now=Date.now}) {
  const db=store.generationDb
  const provider={anthropic:'Anthropic',bedrock:'Amazon Web Services'}[env.SLOP_AI_PROVIDER] || 'OpenAI'
  let config
  try {config=budgetConfig(env)} catch {}
  const show=env.SLOP_SHOW_BUDGET==='1' || env.SLOP_AI_ENABLED==='1'
  const enabled=!!config?.monthlyMicros && env.SLOP_AI_ENABLED==='1' && !!assets
  const ledger=createBudget(db,{...(config??{monthlyMicros:0}),now})
  const requests=enabled && env.SLOP_AI_PROMPTS==='1'
    ? createBudget(db,{...config,now,cooldownMs:promptCooldown}) : null
  async function prepare(description) {
    const factory=makeProvider || providerFor
    return factory(env).prepare({schema,brief:description})
  }

  async function lastDesign() {
    // Only an already published, validated game can influence the next brief.
    // Hidden or unavailable games never block future generation.
    try {
      const row=await db.prepare("SELECT job_id FROM generation_budget WHERE outcome='success' ORDER BY seq DESC LIMIT 1").first()
      if(row) return (await recipe(row.job_id)).recipe
    } catch {}
    return null
  }

  async function status() {
    if(!show) return {visible:false}
    const current=await ledger.snapshot()
    let maxMicros=0
    try { if(enabled) maxMicros=(await prepare(brief(0))).maxMicros } catch {}
    const {day,month,totalGames,busy}=current
    const state=!maxMicros ? 'paused' : busy ? 'building' : day.failures>=3 ? 'paused'
      : month.remainingMicros<maxMicros ? 'month' : day.remainingMicros<maxMicros ? 'day' : 'ready'
    function safe({limitMicros,remainingMicros,heldMicros,games,resetAt}){
      return {limitMicros,remainingMicros,heldMicros,games,resetAt}
    }
    return {visible:true,state,totalGames,day:safe(day),month:safe(month),
      ...(requests && maxMicros>0 && {prompts:true,provider})}
  }

  async function notePlay() {
    if(!enabled) return
    const time=now()
    await db.prepare(`INSERT INTO generation_activity(singleton,last_play_ms) VALUES(1,?)
      ON CONFLICT(singleton) DO UPDATE SET last_play_ms=excluded.last_play_ms
      WHERE generation_activity.last_play_ms < excluded.last_play_ms-300000`).bind(time).run()
  }

  async function tick() {
    if(!enabled) return {state:'disabled'}
    const current=await ledger.snapshot()
    if(current.busy || current.nextAttemptAt) return {state:'waiting'}
    if(current.day.failures>=3) return {state:'paused'}
    if(Date.parse(current.day.resetAt)-now()<utcReserveWindow) return {state:'rollover'}
    // Prime two games, then pause production when the arcade is quiet.
    if(current.totalGames>=2) {
      const last=await db.prepare('SELECT last_play_ms FROM generation_activity WHERE singleton=1').first()
      if(!last || last.last_play_ms<now()-Math.max(config.cooldownMs,3600_000)) return {state:'quiet'}
    }
    const seed=crypto.getRandomValues(new Uint32Array(1))[0]
    let job
    try {
      job=await prepare(brief(seed,current.totalGames ? await lastDesign() : null))
    } catch {return {state:'unconfigured'}}
    return generate(job,ledger)
  }

  async function prompt(input,profile) {
    if(!requests)throw promptError('DISABLED')
    const signIn=()=>new ApiError(401,'PROFILE_REQUIRED','Claim a username or sign in first.')
    if(!profile?.username || !profile.key)throw signIn()
    const description=playerBrief(input,crypto.getRandomValues(new Uint32Array(1))[0])
    try {
      const checkedAt=now()
      const current=await requests.snapshot()
      if(current.busy)throw promptError('BUSY')
      if(current.nextAttemptAt)throw promptError('COOLDOWN')
      if(current.day.failures>=3)throw promptError('PAUSED')
      if(Date.parse(current.day.resetAt)-now()<utcReserveWindow)throw promptError('ROLLOVER')
      // Count successful publications even if they have since been hidden.
      // A failed or rejected attempt never consumes a player's hourly slot.
      const owner=await db.prepare(`SELECT p.username, COUNT(b.job_id) AS made
        FROM profiles p LEFT JOIN game_owners o ON o.username=p.username
        LEFT JOIN generation_budget b ON b.job_id=o.game_id AND b.outcome='success' AND b.finished_ms>?
        WHERE p.username=? AND p.profile_key=? GROUP BY p.username`)
        .bind(checkedAt-3600_000,profile.username,profile.key).first()
      if(!owner)throw signIn()
      if(owner.made>=3)throw promptError('PLAYER_LIMIT')
      const job=await prepare(description).catch(()=>{throw promptError('UNAVAILABLE')})
      // The conditional reserve excludes any publication in the preceding
      // cooldown. Never use an owner count older than that window.
      if(now()-checkedAt>=promptCooldown)throw promptError('BUSY')
      const result=await generate(job,requests,owner.username)
      if(result.state==='published')return result.id
      throw promptError(result.state.toUpperCase())
    } catch(error) {
      if(error instanceof ApiError)throw error
      throw promptError('UNAVAILABLE')
    }
  }

  async function generate(job,funds,username=null) {
    const id=idForGame()
    const hold=await funds.reserve(job.maxMicros,id)
    if(!hold.ok) return {state:hold.code}
    let actualMicros=null, reason='provider'
    try {
      const billed=await job.run()
      if(!Number.isSafeInteger(billed.costMicros)||billed.costMicros<0||billed.costMicros>job.maxMicros) throw Error('Usage unavailable')
      actualMicros=billed.costMicros
      reason='design'
      const design=validateDesign(billed.data)
      const meta={id,...describeDesign(design)}
      const serialized=JSON.stringify({v:1,id,design})
      if(new TextEncoder().encode(serialized).length>16384) throw Error('Design is too large')
      reason='storage'
      await assets.put(fileKey(id),serialized,'application/json')
      const bytes=await assets.get(fileKey(id))
      if(!bytes||new TextDecoder().decode(bytes)!==serialized) throw Error('Verification failed')
      reason='publish'
      const committed=await store.publishGenerated(meta,plan=>funds.publish(hold.id,actualMicros,plan,username))
      if(!committed.ok) return {state:'unconfirmed'}
      return committed.published ? {state:'published',id} : {state:'failed',reason}
    } catch {
      // A lost acknowledgement may follow a committed transaction. Never
      // attempt a compensating settlement, refund or publication retry.
      if(reason==='publish') return {state:'unconfirmed'}
      try {
        const result=await funds.settle(hold.id,{success:false,actualMicros})
        if(result.ok) return {state:'failed',reason}
      } catch { /* The original hold stays charged on database failures. */ }
      return {state:'unconfirmed'}
    }
  }

  async function recipe(id) {
    if(!/^ai-[a-f0-9]{24}$/.test(id) || !assets || !await store.generated(id)) throw unavailable()
    const bytes=await assets.get(fileKey(id))
    if(!bytes || bytes.length>16384) throw unavailable()
    try {
      const record=JSON.parse(new TextDecoder().decode(bytes))
      if(record.v!==1 || record.id!==id) throw unavailable()
      // A moderator or report can hide the game while storage is responding.
      if(!await store.generated(id)) throw unavailable()
      return {recipe:validateDesign(record.design)}
    } catch {throw unavailable()}
  }
  return {status,notePlay,tick,prompt,recipe}
}
