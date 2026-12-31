import { createHash } from 'node:crypto'
import { createBudget } from './budget.mjs'
import { providerFor } from './providers.mjs'
import { schema, brief, describeDesign, validateDesign } from './design.mjs'
import { changeBrief, houseIdea, pictureInstructions, playerBrief, playerPicture, playerText } from './player-idea.mjs'
import { changeInstructions, craftGame, maxCode, maxMadeCode, newGame, craftSchema, describeCraft, isCrafted, newGameInstructions, sourceCode, storedCraft } from './craft.mjs'
import { changedGame, correctRequest, editInstructions, editSchema, repairRequest, reviewRequest } from './edits.mjs'
import { workStore } from './work.mjs'
import { fullStore } from './full.mjs'
import { mixGame } from '../../mix/index.mjs'
import { ApiError, fullHost, generatedMetadata, generatedRecord, isGeneratedId, titleKey } from '../validation.mjs'

const fileKey = id => 'games/'+id+'/v1/game.json'
// Hosts read at most 16 KB per stored file, so a longer game spans several.
const partKey = (id,n) => 'games/'+id+'/v1/code-'+n+'.json'
const gameId = /^ai-[a-f0-9]{24}$/
// Kept for the operator, because a rejected game has no page. The player's
// words are left out.
const claimedKey = id => 'games/'+id+'/v1/reviewed.json'
const rejectedKey = id => 'games/'+id+'/v1/rejected.json'
const partBytes = 15_000
// Parts of a game that is on its way from Slop Maker.
const uploadKey = (id,n) => 'games/'+id+'/v1/upload-'+n+'.json'
const maxUploads = 10
const maxParts = 6
const encoder = new TextEncoder()
const unavailable = () => new ApiError(404,'NOT_FOUND','Game unavailable.')
const utcReserveWindow = 5*60_000
// Slop's own 3D games cost as much as a player's, so only a few are made a day.
const ownGamesDaily = 5
const dayMs = 24*3600_000
// For each player. A remix is a new game, and an improvement is an edit.
const gamesHourly = 5
const editsHourly = 15
// Games and new versions from Slop Maker. They cost Slop no AI budget.
const madeHourly = {maker:5,'maker-edit':20}
const hourMs = 3600_000
// How many games can be written at once, by everyone and by one player. Work on
// a game that has already started gets some room of its own.
const mostAtOnce = 12
const mostContinuing = 40
const mostEach = 3
// Players' ideas miss more often than Slop's own briefs. The budget still caps
// the cost, so a few odd requests should not close generation for everyone.
const promptFailures = 24
// A second try has to finish while the player is still waiting for the first.
const secondTryBefore = 110_000
// A correction is short, so it may start later than a whole new game.
const correctBefore = 180_000
// A draft gets one review and, if that breaks something, one more.
const draftReviews = 2
// When its maker has been gone this long, the server finishes a game itself. The
// longest quiet spell with the maker present is a few test plays in a row.
const leftAfter = 3*60_000
// A maker who waits for a reply is heard from every few seconds.
const leftRunning = 60_000
// A request without background writing can be silent for as long as it takes.
const longestRequest = 5*60_000
const longestRun = 10*60_000
// A scheduled job can run for fifteen minutes.
const finishLease = 15*60_000
const untested = 'The test could not run on this device. Read the code closely for anything that could stop the game.'
const crashReason = 'Game crashed'
// Error text can vary from run to run, so stop one game filling the queue.
const openCrashes = 5
// Anyone can report a crash, so repairs stay few whatever the queue holds.
const repairsDaily = 3
const repairsPerGame = 2
const repairing = {started:'Game crashed, AI fix started',fixed:'Game crashed, fixed by AI',failed:'Game crashed, AI could not fix it'}
const needsPerson = 'Game crashed, needs a person'
const promptLimits = {
  BUSY:'Lots of games are being made right now. Please try again in a moment.',
  PLAYER_BUSY:`You already have ${mostEach} games being written. You can start another when one is done.`,
  DAY_LIMIT:'Today’s AI budget is used up. Try again after midnight UTC.',
  WEEK_LIMIT:'This week’s AI budget is used up. It refills on Monday.',
  MONTH_LIMIT:'This month’s AI budget is used up. Try again next month.',
  ROLLOVER:'The AI budget is about to reset. Try again in a few minutes.',
  PLAYER_LIMIT:`You’ve made ${gamesHourly} new games in the last hour, which is the most for now. You can still improve the games you have.`,
  MADE_LIMIT:'You’ve published a lot from Slop Maker in the last hour. Please try again later.',
  EDIT_LIMIT:`You’ve made ${editsHourly} edits in the last hour, which is the most for now. Please try again later.`
}
const promptError = code => Object.hasOwn(promptLimits,code)
  ? new ApiError(429,code,promptLimits[code])
  : new ApiError(503,code,code==='UNCONFIRMED'
    ? 'Slop couldn’t confirm publication. Check My games before trying again.'
    : code==='REFUSED' ? 'The AI turned that idea down. Try describing it another way.'
    : code==='FAILED' ? 'That game didn’t come out right, so it wasn’t published. Please try again.'
    : 'AI generation is unavailable right now. Please try again later.')
// The picture travels only in the request. Nothing stores it.
const styled = (request,picture) => picture===undefined ? request
  : {...request,image:playerPicture(picture),instructions:request.instructions+pictureInstructions}
const finishing = () => new ApiError(409,'FINISHING','Slop is finishing this game for you. It will appear in My games in a few minutes.')
const noDraft = () => new ApiError(404,'NO_DRAFT','That game is no longer waiting. Please make it again.')
const notYours = () => new ApiError(403,'NOT_OWNER','Only the player who made this game can improve it. You can remix it instead.')
const changed = () => new ApiError(409,'GAME_CHANGED','This game changed in the meantime, so nothing was replaced. Take another look before trying again.')
const idForGame = () => 'ai-'+Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('')

function splitCode(code) {
  const parts=['']
  let size=0
  for(const char of code) {
    // Measure the JSON that is stored, where quotes and newlines grow.
    const length=encoder.encode(JSON.stringify(char)).length-2
    if(size+length>partBytes) {parts.push('');size=0}
    parts[parts.length-1]+=char
    size+=length
  }
  if(parts.length>maxParts)throw Error('Game is too large')
  return parts
}

// Each kind of game knows how to check a reply, describe it and store it.
const designed = {
  accept:validateDesign, describe:describeDesign,
  files:(id,design)=>[[fileKey(id),{v:1,id,design}]]
}
const crafted = {
  accept:craftGame, describe:describeCraft,
  files:(id,{code,...craft},extra)=>{
    const parts=splitCode(code)
    return [...parts.map((text,n)=>[partKey(id,n),{id,n,text}]),[fileKey(id),{v:2,id,craft,parts:parts.length,...extra}]]
  }
}

const describe = recipe => isCrafted(recipe) ? describeCraft(recipe) : describeDesign(recipe)

// Everyone shares this each week, unless the host sets another amount. The
// monthly limit still applies on top of it.
const weeklyDefault = 60_000_000

export function budgetConfig(env) {
  const {SLOP_WEEKLY_USD:weekly,SLOP_MONTHLY_USD:monthly}=env
  const seconds=String(env.SLOP_AI_INTERVAL_SECONDS ?? '3600').trim()
  if(!/^[0-9]{1,6}$/.test(seconds) || +seconds<60 || +seconds>86400) throw Error('Invalid generation interval')
  function micros(amount) {
    const money=String(amount).trim()
    if(!/^(?:0|[1-9][0-9]{0,5})(?:[.][0-9]{1,2})?$/.test(money)) throw Error('Invalid budget amount')
    return Math.round(Number(money)*100)*10_000
  }
  return {monthlyMicros:micros(monthly || '250'),...(weekly && {weeklyMicros:micros(weekly)}),cooldownMs:+seconds*1000}
}

// Scheduled designs and authenticated requests share one budget table,
// one outstanding hold and the same publication and validation path.
export function studioFor({store,assets,env={},makeProvider,now=Date.now,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))}) {
  const db=store.generationDb,work=workStore(db,now)
  let config
  try {config={weeklyMicros:weeklyDefault,...budgetConfig(env)}} catch {}
  const show=env.SLOP_SHOW_BUDGET==='1' || env.SLOP_AI_ENABLED==='1'
  const enabled=!!config?.monthlyMicros && config.weeklyMicros!==0 && env.SLOP_AI_ENABLED==='1' && !!assets
  const ledger=createBudget(db,{...(config??{monthlyMicros:0,weeklyMicros:0}),now})
  // Slop's own games are off unless the host asks for '3d' ones or the cheap '2d' arcade format.
  const own=['3d','2d'].includes(env.SLOP_AI_SCHEDULED) ? env.SLOP_AI_SCHEDULED : 'off'
  const requests=enabled && env.SLOP_AI_PROMPTS==='1'
    ? createBudget(db,{...config,now,most:mostAtOnce}) : null
  const corrections=requests && createBudget(db,{...config,now,most:mostContinuing})
  // Leave time for a job to finish in the period that pays for it.
  const endsSoon=({day,week,month})=>Math.min(...[week ?? day,month].map(period=>Date.parse(period.resetAt)))-now()<utcReserveWindow
  async function prepare(input) {
    const factory=makeProvider || providerFor
    return factory(env).prepare(input)
  }

  async function lastDesign() {
    // Only an already published, validated game can influence the next brief.
    // Hidden or unavailable games never block future generation.
    try {
      const row=await db.prepare("SELECT job_id FROM generation_budget WHERE outcome='success' ORDER BY seq DESC LIMIT 1").first()
      if(row) {
        const last=(await recipe(row.job_id)).recipe
        return isCrafted(last) ? null : last
      }
    } catch {}
    return null
  }

  async function status() {
    if(!show) return {visible:false}
    const current=await (requests ?? ledger).snapshot()
    let maxMicros=0
    try { if(enabled) maxMicros=(await prepare({schema,brief:brief(0)})).maxMicros } catch {}
    const {day,week,month,totalGames,busy}=current
    const state=!maxMicros ? 'paused' : busy ? 'building' : day.failures>=(requests?promptFailures:3) ? 'paused'
      : month.remainingMicros<maxMicros ? 'month' : week?.remainingMicros<maxMicros ? 'week' : day.remainingMicros<maxMicros ? 'day' : 'ready'
    function safe({limitMicros,remainingMicros,heldMicros,games,resetAt}){
      return {limitMicros,remainingMicros,heldMicros,games,resetAt}
    }
    return {visible:true,state,totalGames,day:safe(day),month:safe(month),...(week && {week:safe(week)}),
      ...(requests && maxMicros>0 && {prompts:true})}
  }

  async function notePlay() {
    if(!enabled) return
    const time=now()
    await db.prepare(`INSERT INTO generation_activity(singleton,last_play_ms) VALUES(1,?)
      ON CONFLICT(singleton) DO UPDATE SET last_play_ms=excluded.last_play_ms
      WHERE generation_activity.last_play_ms < excluded.last_play_ms-300000`).bind(time).run()
  }

  // Players' games have an owner. Slop's own do not.
  async function ownGamesSince(time) {
    return db.prepare(`SELECT COUNT(*) AS made FROM generation_budget b LEFT JOIN game_owners o ON o.game_id=b.job_id
      WHERE b.outcome='success' AND b.started_ms>=? AND o.game_id IS NULL
        AND EXISTS (SELECT 1 FROM ${await gamesTable()} g WHERE g.id=b.job_id)`).bind(time).first('made')
  }

  async function tick() {
    if(!enabled) return {state:'disabled'}
    // Never let this stop the rest of the job.
    try {await finishLeft()} catch {console.warn(JSON.stringify({event:'unfinished_games'}))}
    const repaired=await repair()
    if(repaired) return repaired
    if(own==='off') return {state:'disabled'}
    const current=await ledger.snapshot()
    if(current.busy || current.nextAttemptAt) return {state:'waiting'}
    if(current.day.failures>=3) return {state:'paused'}
    if(endsSoon(current)) return {state:'rollover'}
    // Prime two games, then pause production when the arcade is quiet.
    if(current.totalGames>=2) {
      const last=await db.prepare('SELECT last_play_ms FROM generation_activity WHERE singleton=1').first()
      if(!last || last.last_play_ms<now()-Math.max(config.cooldownMs,3600_000)) return {state:'quiet'}
    }
    const seed=crypto.getRandomValues(new Uint32Array(1))[0]
    if(own==='3d') {
      // Spread the day's games out instead of making them all after midnight.
      const dayStart=Date.parse(current.day.resetAt)-dayMs
      if(await ownGamesSince(dayStart)>(now()-dayStart)/dayMs*ownGamesDaily) return {state:'waiting'}
      let job
      try {
        job=await prepare({schema:craftSchema,brief:playerBrief(houseIdea(seed)),instructions:newGameInstructions,effort:'low'})
      } catch {return {state:'unconfigured'}}
      return generate(job,ledger,crafted)
    }
    let job
    try {
      job=await prepare({schema,brief:brief(seed,current.totalGames ? await lastDesign() : null)})
    } catch {return {state:'unconfigured'}}
    return generate(job,ledger,designed)
  }

  // Hosts name their table of published games differently.
  let listing
  const gamesTable=async()=>listing??=await db.prepare(`SELECT name FROM sqlite_master
    WHERE type='table' AND name IN ('submissions','games') ORDER BY name DESC LIMIT 1`).first('name')

  // The exact row a change starts from. Its URL names the stored version, so
  // comparing it again on publication rejects a change based on an old one.
  async function published(id) {
    const row=await db.prepare('SELECT g.*, o.username AS verified_owner FROM '+await gamesTable()+
      " g LEFT JOIN game_owners o ON o.game_id=g.id WHERE g.id=? AND g.status='approved'").bind(id).first()
    const game=generatedMetadata(row)
    if(!game)throw unavailable()
    return {row,game,files:game.version ?? id}
  }

  // Fix one reported crash. Each version gets one attempt, paid from the same
  // budget as players' games. Anything else waits in the queue for a person.
  async function repair() {
    if(!requests || env.SLOP_AI_REPAIRS==='0')return null
    const since=new Date(now()-dayMs).toISOString()
    const {results:waiting}=await db.prepare(`SELECT r.id,r.game_id,r.details FROM reports r JOIN ${await gamesTable()} g ON g.id=r.game_id
      WHERE r.reason=? AND r.resolved_at IS NULL AND r.created_at>? AND r.details GLOB '* (line [0-9]*) · Version ai-*'
      AND g.status='approved' ORDER BY r.created_at LIMIT 200`)
      .bind(crashReason,since).all()
    if(!waiting.length)return null
    const current=await requests.snapshot()
    if(current.busy || current.day.failures>=promptFailures ||
       endsSoon(current))return null
    const {results:tried}=await db.prepare('SELECT game_id,details,created_at FROM reports WHERE reason IN (?,?,?) ORDER BY created_at DESC LIMIT 500')
      .bind(...Object.values(repairing)).all()
    const recent=tried.filter(report=>report.created_at>since)
    if(recent.length>=repairsDaily)return null
    for(const {id,game_id,details} of waiting) {
      const [,error,version]=/^(.+) · Version (ai-[a-f0-9]{24})$/s.exec(details) ?? []
      if(!version || tried.some(report=>report.details.endsWith(version)) ||
         recent.filter(report=>report.game_id===game_id).length>=repairsPerGame)continue
      // The daily limits count from the attempt, so it becomes the report's time.
      const mark=(reason,from,done=null)=>db.prepare('UPDATE reports SET reason=?,resolved_at=?,created_at=? WHERE id=? AND reason=? AND resolved_at IS NULL RETURNING id')
        .bind(reason,done,new Date(now()).toISOString(),id,from).first()
      let target,plan,job
      try {
        target=await published(game_id)
        if(target.files!==version) {
          // Its creator, or an earlier repair, has replaced that version.
          await db.prepare('UPDATE reports SET resolved_at=? WHERE id=?').bind(new Date(now()).toISOString(),id).run()
          continue
        }
        const recipe=await stored(version)
        plan=isCrafted(recipe) && sourceCode(recipe.code).length>maxCode ? null : repairRequest(recipe,error)
        // Set it aside, so it is not read again and cannot hold up the others.
        if(!plan) {await mark(needsPerson,crashReason);continue}
        job=await prepare(plan.request)
      } catch {continue}
      if(!await mark(repairing.started,crashReason))return null
      const result=await generate(job,requests,crafted,null,{kind:'improve',target,accept:plan.accept})
      if(result.state==='published')await mark(repairing.fixed,repairing.started,new Date(now()).toISOString())
      // Without a reservation nothing was spent, so it can wait for the next turn.
      else await mark(['failed','unconfirmed','changed'].includes(result.state) ? repairing.failed : crashReason,repairing.started)
      return result
    }
    return null
  }

  // A crash joins the review queue but, unlike a player's complaint, leaves the
  // game up. Players who hit the same crash share one open report, so its key
  // describes the crash and holds nothing about the browser that sent it.
  async function crashed(id,error,version) {
    const {game,files}=await published(id)
    // The creator has already replaced the version this player had open.
    if(version && version!==files)return
    const key=createHash('sha256').update('crash:'+files+':'+error).digest('hex')
    const titled=await gamesTable()==='submissions'
    await db.prepare(`INSERT OR IGNORE INTO reports (id,game_id,${titled ? 'title,' : ''}browser_hash,reason,details,created_at)
      SELECT ?,?,${titled ? '?,' : ''}?,?,?,? WHERE (SELECT COUNT(*) FROM reports WHERE game_id=? AND reason GLOB ? AND resolved_at IS NULL)<?
        AND NOT EXISTS (SELECT 1 FROM reports WHERE game_id=? AND browser_hash=? AND resolved_at IS NULL)`)
      .bind(idForGame().slice(3),id,...(titled ? [game.title] : []),key,crashReason,error+' · Version '+files,new Date(now()).toISOString(),
        id,crashReason+'*',openCrashes,id,key).run()
  }

  // The game must still be the exact version, and have the owner, it started with.
  const ownership=table=>`EXISTS (SELECT 1 FROM ${table} g LEFT JOIN game_owners o ON o.game_id=g.id
    WHERE g.id=? AND g.url=? AND g.status='approved' AND o.username IS ?)`
  // Votes, comments, plays, title and address all stay with the game.
  async function replacement(target,files,about) {
    const {row,game}=target,table=await gamesTable()
    const {description,controls,category,url,color}=generatedRecord({...about,id:game.id,title:game.title,
      ...(files!==game.id && {version:files}),...(game.remixOf && {remixOf:game.remixOf})})
    return {
      current:[ownership(table),game.id,row.url,game.owner ?? null],
      update:[`UPDATE ${table} SET description=?,controls=?,category=?,url=?,color=?,updated_at=? WHERE id=?`,
        description,controls,category,url,color,new Date().toISOString(),game.id]
    }
  }

  // Slop's own games are not stored here, so a remix starts from their listing.
  // Games on other people's sites are theirs and Slop has no copy of them.
  async function listed(id) {
    const game=mixGame(id) ?? await store.preview(id)
    if(!game)throw unavailable()
    if(!['seed','mix'].includes(game.source))
      throw new ApiError(409,'NOT_REMIXABLE','This game lives on its creator’s own site, so Slop can’t remix it.')
    return game
  }

  async function changeRequest({kind,id},input,profile) {
    const brief=changeBrief(input)
    const fromListing=game=>{
      const {title,category,description,controls,action}=game
      return {kind,target:{game},request:{schema:craftSchema,brief,effort:'low',instructions:changeInstructions.remix,
        source:JSON.stringify({title,category,description,controls,action})}}
    }
    if(kind==='remix' && !isGeneratedId(id))return fromListing(await listed(id))
    const target=await published(id)
    if(kind==='improve' && target.game.owner!==profile.username)throw notYours()
    const recipe=await stored(target.files)
    // A long game from Slop Maker is too much for one request here.
    if(isCrafted(recipe) && sourceCode(recipe.code).length>maxCode) {
      if(kind==='remix')return fromListing(target.game)
      throw new ApiError(409,'TOO_BIG','This game is too big to improve here. Change it in Slop Maker and publish the new version.')
    }
    const {title,description,controls,action}=target.game
    // Older designs have no code. Their tokens still describe the whole game.
    const source=isCrafted(recipe) ? {...recipe,title,code:sourceCode(recipe.code)}
      : {title,description,controls,action,design:recipe}
    // Games from before 3D have no view. They are rebuilt, so they become 3D.
    if(recipe.view)return {kind,target,accept:data=>craftGame(changedGame(recipe,data)),
      request:{schema:editSchema,brief,source:JSON.stringify(source),instructions:editInstructions[kind],effort:'low'}}
    return {kind,target,request:{schema:craftSchema,brief,source:JSON.stringify(source),
      instructions:changeInstructions[kind],effort:'low'}}
  }

  // Go back one version. The files of every version stay in storage.
  async function undo(id,profile) {
    if(!requests)throw promptError('DISABLED')
    try {
      const target=await published(id)
      if(!profile?.key || target.game.owner!==profile.username)throw notYours()
      if(!target.game.version)throw new ApiError(409,'NOTHING_TO_UNDO','This is already the first version.')
      const {previous}=await readFile(fileKey(target.files))
      if(!gameId.test(previous))throw unavailable()
      const {current,update}=await replacement(target,previous,describe(await stored(previous)))
      const done=await db.prepare(update[0]+' AND '+current[0]+' AND EXISTS (SELECT 1 FROM profiles WHERE username=? AND profile_key=?) RETURNING id')
        .bind(...update.slice(1),...current.slice(1),profile.username,profile.key).first()
      if(!done)throw changed()
      return id
    } catch(error) {
      if(error instanceof ApiError)throw error
      throw promptError('UNAVAILABLE')
    }
  }

  // `draftId` keeps the finished game as a draft for its maker's browser to play
  // first, and returns that draft instead of a published ID. The browser picks
  // the ID, so it can still find the draft after losing its connection.
  async function prompt(input,profile,change=null,draftId=null,picture=undefined) {
    if(!requests)throw promptError('DISABLED')
    const signIn=()=>new ApiError(401,'PROFILE_REQUIRED','Claim a username or sign in first.')
    if(!profile?.username || !profile.key)throw signIn()
    const description=change ? null : playerBrief(input)
    try {
      const changing=change && await changeRequest(change,input,profile)
      const checkedAt=now()
      const current=await requests.snapshot()
      if(current.busy)throw promptError('BUSY')
      if(current.day.failures>=promptFailures)throw promptError('PAUSED')
      if(endsSoon(current))throw promptError('ROLLOVER')
      const owner=await db.prepare('SELECT username FROM profiles WHERE username=? AND profile_key=?')
        .bind(profile.username,profile.key).first()
      if(!owner)throw signIn()
      // Games that are published count even if they have since been hidden. A
      // failed attempt never uses up an allowance. The reservation checks the
      // allowance again, so several requests at once cannot exceed it.
      const editing=change?.kind==='improve'
      const used=await requests.player(owner.username,checkedAt-hourMs)
      if(editing ? used.edited>=editsHourly : used.made>=gamesHourly)throw promptError(editing ? 'EDIT_LIMIT' : 'PLAYER_LIMIT')
      if(used.open>=mostEach)throw promptError('PLAYER_BUSY')
      const request=styled(changing?.request ?? {...newGame(input),brief:description,effort:'low'},picture)
      const job=await prepare(request).catch(()=>{throw promptError('UNAVAILABLE')})
      if(draftId && (await assets.get(fileKey(draftId)).catch(()=>null) || !await work.begin(draftId,owner.username)))throw noDraft()
      const drafting=draftId ? {id:draftId,round:0,key:draftId,how:changing ? 'remix' : 'new',base:changing?.target.files} : null
      let result=await generate(job,requests,crafted,owner.username,changing,drafting)
      if(result.rejected)result=await secondTry(result,request,owner.username,changing,drafting,now()-checkedAt)
      if(result.state==='draft')return result.draft
      if(result.state==='elsewhere') {
        await settled(draftId)
        return await draftFor(draftId,profile)
      }
      // Nothing is left to finish. An unconfirmed game may still turn up.
      if(draftId && result.state!=='unconfirmed')
        await work.failed(draftId,result.rejected?.fault==='refused' ? 'REFUSED' : result.state==='failed' ? 'FAILED' : result.state).catch(()=>{})
      if(result.state==='changed')throw changed()
      if(result.state==='published')return result.id
      throw promptError(result.rejected?.fault==='refused' ? 'REFUSED' : result.state.toUpperCase())
    } catch(error) {
      if(error instanceof ApiError)throw error
      throw promptError('UNAVAILABLE')
    }
  }

  // One slip should not cost a player their game. Correct a game that is nearly
  // right, and ask again for anything else. This is a paid attempt of its own.
  async function secondTry(first,request,username,changing,drafting,elapsed) {
    const {draft,...fault}=first.rejected
    // A change is checked against the current game, so only ask for it again.
    const fix=changing?.accept ? null : correctRequest(draft,fault)
    if(elapsed>=(fix ? correctBefore : secondTryBefore))return first
    const shorter=['incomplete','length'].includes(fault.fault) ? '\nKeep the code under 12000 characters.' : ''
    let job
    try {job=await prepare(fix?.request ?? {...request,brief:request.brief+shorter})} catch {return first}
    const result=await generate(job,corrections,crafted,username,fix ? {...changing,accept:fix.accept} : changing,
      fix && drafting ? {...drafting,how:'fix',base:{draft,fault}} : drafting)
    // Nothing was spent if another player got in first.
    return ['published','draft','elsewhere','failed','changed','unconfirmed'].includes(result.state) ? result : first
  }

  // A draft lives in storage only. It has no listing, so nobody can open it,
  // and only its maker can review or publish it, within a day.
  async function draftOf(id,profile) {
    if(!requests)throw promptError('DISABLED')
    try {
      const {draft}=await readFile(fileKey(id))
      if(draft?.owner===profile.username && now()-draft.made<dayMs)return {draft,recipe:await stored(id)}
    } catch {}
    throw noDraft()
  }
  // Also carries on with a reply that a lost connection left behind. A game that
  // is out already comes back as `published`.
  async function draftFor(id,profile) {
    if(!requests)throw promptError('DISABLED')
    const {row}=await workOn(id,profile)
    if(!row)return shown(id,profile)
    if(row.published)return {published:row.published}
    if(row.failed)throw promptError(row.failed)
    if(row.started_ms<now()-dayMs)throw noDraft()
    if(row.taken)throw finishing()
    await work.seen(row.key)
    if(row.run) {
      if(!await advance(row,1) && !row.draft)throw noDraft()
      const next=await work.get(row.key)
      if(next?.failed)throw promptError(next.failed)
      if(!next?.draft)throw noDraft()
      return shown(next.draft,profile)
    }
    if(!row.draft)throw noDraft()
    return shown(row.draft,profile)
  }
  const shown=async(id,profile)=>{
    const {draft,recipe}=await draftOf(id,profile)
    return {id,round:draft.round,recipe}
  }

  // The row for a game, from the ID of any of its drafts. Older drafts have none.
  async function workOn(id,profile) {
    let row=await work.get(id)
    if(!row) {
      const key=await draftOf(id,profile).then(({draft})=>draft.key,()=>null)
      row=key ? await work.get(key) : null
    }
    if(row && row.username!==profile.username)throw noDraft()
    return {row}
  }

  // What turns a reply into a game, for a run that another request started.
  async function acceptFor({how,base}) {
    if(how==='fix')return correctRequest(base.draft,base.fault).accept
    if(!base)return data=>craftGame(data)
    const recipe=await stored(base)
    if(how==='review')return reviewRequest(recipe,untested,null).accept
    return recipe.view ? data=>craftGame(changedGame(recipe,data)) : data=>craftGame(data)
  }

  // Wait for a background reply, looking up to `looks` times, and turn it into
  // a draft. Resolves with null if there is no reply yet.
  async function advance(row,looks) {
    const {key,run,username}=row
    const provider=(makeProvider || providerFor)(env)
    let billed,problem
    for(let n=0;;n++) {
      try {
        if(now()-run.at>longestRun)throw Error('The reply is gone')
        billed=await provider.collect(run)
      } catch(error) {problem=error}
      if(billed || problem)break
      if(n+1>=looks)return null
      // Few requests, because some hosts limit how many one job can make.
      await pause(n<12 ? 5000 : 10_000)
      await work.seen(key)
      if((await work.get(key))?.run?.hold!==run.hold)return {state:'elsewhere'}
    }
    if(!await work.collect(key,run.hold))return {state:'elsewhere'}
    const changing={accept:await acceptFor(run),...(run.remixOf && {target:{game:{id:run.remixOf,title:run.original ?? ''}},kind:'remix'})}
    const job={run:async()=>{if(problem)throw problem;return billed},maxMicros:run.maxMicros}
    return generate(job,corrections,crafted,username,changing,{...run,key,id:run.file,hold:run.hold})
  }

  // Another request may be turning the same reply into a draft right now.
  async function settled(key) {
    for(let n=0;n<10;n++) {
      const row=await work.get(key)
      if(!row?.run)return row
      await pause(2000)
    }
    return null
  }

  // Finish what a maker who left has waiting: collect the reply, review the
  // draft once and publish it. Nobody can test it in a browser here, so the
  // review reads the code without a report.
  async function finishLeft() {
    if(!requests)return
    const time=now(),limits=[time-leftAfter,time-leftRunning]
    await Promise.allSettled((await work.left(...limits,time-dayMs)).map(async key=>{
      const row=await work.take(key,...limits,finishLease)
      if(!row)return
      try {await finishOne(row)} finally {await work.release(key)}
    }))
  }
  async function finishOne(row) {
    const {key,username}=row
    if(row.run) {
      const result=await advance(row,40)
      // There is no reply yet. The next job looks again.
      if(!result)return
      if(result.state==='elsewhere')await settled(key)
      else if(result.rejected && !row.draft)await secondTry(result,null,username,row.run.remixOf && {target:{game:{id:row.run.remixOf,title:''}},kind:'remix'},{key,id:row.run.file,round:0,how:'new'},0)
      row=await work.get(key)
      if(row.run)return
    }
    if(!row.draft)return work.failed(key,'FAILED')
    const profile=await db.prepare('SELECT username,profile_key AS key FROM profiles WHERE username=?').bind(username).first()
    if(!profile)return work.failed(key,'FAILED')
    let id=row.draft
    if((await draftOf(id,profile)).draft.round===0)
      try {id=(await review(id,untested,undefined,profile,undefined,true)).id} catch { /* The first draft is a whole game too. */ }
    try {await publishDraft(id,profile,true)} catch(error) {
      if(error.code==='FAILED')await work.failed(key,'FAILED')
    }
  }

  // The maker's own test found that no version works.
  async function dropDraft(id,profile) {
    const {row}=await workOn(id,profile)
    if(row?.taken)throw finishing()
    if(row)await work.failed(row.key,'FAILED')
  }

  // Second pass over a draft, with what the test in the browser saw.
  async function review(id,report,input,profile,picture,server=false) {
    const {draft,recipe}=await draftOf(id,profile)
    const row=draft.key ? await work.get(draft.key) : null
    if(row?.taken && !server)throw finishing()
    if(row)await work.seen(row.key)
    // Asking again after a lost connection picks up the review that is under way.
    if(row?.run?.how==='review' && row.run.base===id) {
      const result=await advance(row,40)
      if(result?.state==='draft')return result.draft
      if(result?.state==='elsewhere')await settled(row.key)
      else throw promptError(result ? result.state.toUpperCase() : 'BUSY')
    }
    const newest=row && (await work.get(row.key)).draft
    if(newest && newest!==id) {
      const next=await shown(newest,profile)
      if(next.round>draft.round)return next
    }
    const idea=input===undefined ? null : playerText(input,'Game idea','Describe your game idea.')
    if(draft.round>=draftReviews)throw noDraft()
    const {request:plain,accept}=reviewRequest(recipe,report,idea)
    const request=styled(plain,picture)
    const startedAt=now(),current=await corrections.snapshot()
    if(current.busy)throw promptError('BUSY')
    if(current.day.failures>=promptFailures)throw promptError('PAUSED')
    if(endsSoon(current))throw promptError('ROLLOVER')
    const job=await prepare(request).catch(()=>{throw promptError('UNAVAILABLE')})
    // Each draft is reviewed once, however often it is asked for.
    if(await assets.get(claimedKey(id)).catch(()=>null))throw noDraft()
    await assets.put(claimedKey(id),JSON.stringify({id}),'application/json')
    const changing={accept,...(draft.remixOf && {target:{game:{id:draft.remixOf,title:''}},kind:'remix'})}
    const drafting={id:idForGame(),round:draft.round+1,...(row && {key:row.key,how:'review',base:id})}
    let result=await generate(job,corrections,crafted,profile.username,changing,drafting)
    if(result.rejected && now()-startedAt<secondTryBefore) {
      const again=await generate(await prepare(request),corrections,crafted,profile.username,changing,drafting)
      if(again.state==='draft')result=again
    }
    if(result.state==='draft')return result.draft
    if(result.state==='elsewhere') {
      const next=(await settled(row.key))?.draft
      if(next && next!==id)return shown(next,profile)
      throw promptError('FAILED')
    }
    throw promptError(result.state.toUpperCase())
  }

  // The draft was paid for when it was written, so this only lists it. It uses
  // a free row of the ledger, which keeps one record for each published game.
  async function publishDraft(id,profile,server=false) {
    const {draft,recipe}=await draftOf(id,profile)
    const row=draft.key ? await work.get(draft.key) : null
    if(row?.published)return row.published
    if(await store.generated(id)) {
      if(row)await work.published(row.key,id)
      return id
    }
    if(row?.taken && !server)throw finishing()
    if(row)await work.seen(row.key)
    const owner=await db.prepare('SELECT username FROM profiles WHERE username=? AND profile_key=?').bind(profile.username,profile.key).first()
    if(!owner)throw new ApiError(401,'PROFILE_REQUIRED','Claim a username or sign in first.')
    const hold=await corrections.reserve(1,id)
    // Another tab is publishing it. Asking again will find the game.
    if(!hold.ok)throw promptError(hold.code==='DUPLICATE' ? 'BUSY' : hold.code)
    let done
    try {
      const meta={id,...describeCraft({...recipe,title:await freeTitle(recipe.title)}),...(draft.remixOf && {remixOf:draft.remixOf})}
      done=await store.publishGenerated(meta,plan=>corrections.publish(hold.id,0,plan,owner.username))
    } catch {throw promptError('UNCONFIRMED')}
    if(!done.ok)throw promptError('UNCONFIRMED')
    if(!done.published)throw promptError('FAILED')
    // The game is out. The row only spares a later look.
    if(row)await work.published(row.key,id).catch(()=>{})
    return id
  }

  // Two players can both ask for tarot. Number the later title instead of
  // discarding a finished game.
  // SQLite cannot fold every script the way titleKey does, so compare here.
  // Naming is a courtesy: publication still checks for duplicates itself.
  async function freeTitle(title,original) {
    try {
      const {results}=await db.prepare('SELECT title FROM '+await gamesTable()).all()
      const taken=new Set([...results.map(row=>row.title),...(original ? [original] : [])].map(titleKey))
      let name=title
      for(let n=2;taken.has(titleKey(name));n++)name=title+' '+n
      return name
    } catch {return title}
  }

  // Stored files are never replaced, so a repeated request finds its own.
  async function keep(key,body) {
    const read=async()=>{
      const bytes=await assets.get(key).catch(()=>null)
      return bytes && new TextDecoder().decode(bytes)
    }
    const old=await read()
    if(old===body)return
    if(old || encoder.encode(body).length>16384)throw Error('File cannot be stored')
    await assets.put(key,body,'application/json')
    if(await read()!==body)throw Error('Verification failed')
  }

  /*
   * Games from Slop Maker, which were written and tested on their maker's own
   * computer. Their code gets the checks of any other game and runs in the
   * same sandbox. Nothing here asks an AI, so they use no budget: the ledger
   * records a millionth of a dollar, which is how it counts them.
   */
  async function receivePart(id,{part,text,...rest},profile) {
    if(!corrections)throw promptError('DISABLED')
    if(Object.keys(rest).length || !Number.isInteger(part) || part<0 || part>=maxUploads || typeof text!=='string' || !text)
      throw new ApiError(400,'INVALID_INPUT','Send one part of the code.')
    try {await keep(uploadKey(id,part),JSON.stringify({id,part,owner:profile.username,text}))}
    catch {throw promptError('UNAVAILABLE')}
  }
  async function publishMade(id,{parts,replaces,...game},profile) {
    if(!corrections)throw promptError('DISABLED')
    if(!Number.isInteger(parts) || parts<1 || parts>maxUploads || (replaces!==undefined && !isGeneratedId(replaces)))
      throw new ApiError(400,'INVALID_INPUT','Send one complete game.')
    // The reply to an earlier request may have been lost.
    if(!replaces && await store.generated(id)) {
      if((await published(id)).game.owner!==profile.username)throw notYours()
      return id
    }
    const target=replaces ? await published(replaces) : null
    if(target && target.game.owner!==profile.username)throw notYours()
    if(target?.files===id)return replaces
    let code=''
    try {
      for(let n=0;n<parts;n++) {
        const file=await readFile(uploadKey(id,n))
        if(file.owner!==profile.username || typeof file.text!=='string')throw Error()
        code+=file.text
      }
    } catch {throw new ApiError(409,'INCOMPLETE','Part of the game did not arrive. Please publish it again.')}
    let recipe,files
    try {
      recipe=craftGame({...game,code},maxMadeCode)
      recipe.title=target ? target.game.title : await freeTitle(recipe.title)
      files=crafted.files(id,recipe,{made:true,...(target && {previous:target.files})})
    } catch(error) {throw new ApiError(422,'BAD_GAME',String(error.message).slice(0,200)+(error.detail ? ' ('+String(error.detail).slice(0,100)+')' : ''))}
    return list(id,target,describeCraft(recipe),profile,files)
  }

  // Counts a finished game from Slop Maker, stores what is left to store, and lists it.
  async function list(id,target,about,profile,files=[]) {
    const kind=target ? 'maker-edit' : 'maker'
    const hold=await corrections.reserve(1,id,{username:profile.username,kind,since:now()-hourMs,limit:madeHourly[kind]})
    if(!hold.ok)throw promptError(hold.code==='DUPLICATE' ? 'UNCONFIRMED' : hold.code==='PLAYER_LIMIT' ? 'MADE_LIMIT' : hold.code)
    try {for(const [key,body] of files)await keep(key,JSON.stringify(body))} catch {
      await corrections.settle(id,{success:false,actualMicros:0}).catch(()=>{})
      throw promptError('UNAVAILABLE')
    }
    let done
    try {
      if(target) {
        const {current,update}=await replacement(target,id,about)
        done=await corrections.publish(id,1,{id,conflict:['NOT '+current[0],...current.slice(1)],update},profile.username)
      } else done=await store.publishGenerated({id,...about},plan=>corrections.publish(id,1,plan,profile.username))
    } catch {throw promptError('UNCONFIRMED')}
    if(!done.ok)throw promptError('UNCONFIRMED')
    if(!done.published)throw target ? changed() : promptError('FAILED')
    return target?.game.id ?? id
  }

  // Full games are on their own host. It has the files by now, and says whose they are.
  const fullKey=(id,name)=>'full/'+id+'/'+name
  const full=fullStore(db,{now})
  const fullDetails=({title,description,controls,category,accent,screens,...rest})=>{
    if(Object.keys(rest).length || !['both','desktop'].includes(screens))throw new ApiError(400,'INVALID_INPUT','Send one complete game.')
    return {title,description,controls,category,color:accent,screens,action:'Play',input:'point',cover:0}
  }
  async function fullTicket(id,profile) {
    if(!corrections)throw promptError('DISABLED')
    return {host:fullHost(),ticket:await full.ticket(id,profile.username)}
  }
  async function publishFull(id,details,replaces,profile) {
    if(!corrections)throw promptError('DISABLED')
    if(replaces!==undefined && !isGeneratedId(replaces))throw new ApiError(400,'INVALID_INPUT','Send one complete game.')
    if(!replaces && await store.generated(id)) {
      if((await published(id)).game.owner!==profile.username)throw notYours()
      return id
    }
    const target=replaces ? await published(replaces) : null
    if(target && target.game.owner!==profile.username)throw notYours()
    if(target?.files===id)return replaces
    if(target && !target.game.screens)throw new ApiError(409,'INVALID_INPUT','A full game can’t replace a small one.')
    const ready=await readFile(fullKey(id,'ready.json')).catch(()=>null)
    if(ready?.owner!==profile.username)throw new ApiError(409,'INCOMPLETE','Part of the game did not arrive. Please publish it again.')
    const about=fullDetails(details)
    // Says what is wrong with the words before anything is reserved.
    generatedRecord({id,...about})
    if(!target)about.title=await freeTitle(about.title)
    return list(id,target,about,profile)
  }
  // Its maker can change their mind about phones without sending the game again.
  async function changeScreens(id,screens,profile) {
    if(!['both','desktop'].includes(screens))throw new ApiError(400,'INVALID_INPUT','Choose where the game works.')
    const {row,game}=await published(id)
    if(game.owner!==profile.username)throw notYours()
    if(!game.screens)throw new ApiError(409,'INVALID_INPUT','Only full games have this choice.')
    const url=row.url.replace(/#(?:full|desktop)(?=#|$)/,screens==='both' ? '#full' : '#desktop')
    const done=await db.prepare(`UPDATE ${await gamesTable()} SET url=? WHERE id=? AND url=? AND status='approved' RETURNING id`).bind(url,id,row.url).first()
    if(!done)throw changed()
    return id
  }
  async function fullCover(id) {
    const game=gameId.test(id) && assets && await store.generated(id)
    if(!game?.screens)return null
    try {
      const version=game.version ?? id,{cover}=await readFile(fullKey(version,'ready.json'))
      if(!Number.isInteger(cover) || cover<1 || cover>20)throw Error()
      const parts=await Promise.all(Array.from({length:cover},(_,n)=>assets.get(fullKey(version,'cover-'+n+'.jpg'))))
      if(parts.some(part=>!part))throw Error()
      return Buffer.concat(parts)
    } catch {throw unavailable()}
  }

  async function reject(id,fault,draft) {
    const {fault:reason='reply',detail=''}=fault
    const code=typeof draft?.code==='string' ? draft.code.slice(0,60_000) : null
    try {await assets.put(rejectedKey(id),JSON.stringify({id,reason,detail,message:String(fault.message).slice(0,300),code}),'application/json')} catch {}
  }

  async function generate(job,funds,kind,username=null,changing=null,drafting=null) {
    const improved=changing?.kind==='improve' ? changing.target : null
    // A draft has its own ID, because its game gets a ledger row when published.
    const id=idForGame(),fileId=drafting?.id ?? id
    // A review belongs to a game that already counts.
    const player=username && (drafting?.round ? {username,kind:'review'}
      : {username,since:now()-hourMs,...(improved ? {kind:'edit',limit:editsHourly} : {kind:'new',limit:gamesHourly})})
    const hold=drafting?.hold ? {ok:true,id:drafting.hold} : await funds.reserve(job.maxMicros,id,player)
    if(!hold.ok) return {state:hold.code==='PLAYER_LIMIT' && improved ? 'EDIT_LIMIT' : hold.code}
    let actualMicros=null, reason='provider', draft=null
    const key=drafting?.key
    try {
      if(key && !drafting.hold) {
        const started=job.start ? await job.start() : null
        if(started) {
          const {round,how,base}=drafting,target=changing?.target?.game
          const run={...started,hold:hold.id,file:fileId,round,how,base,at:now(),...(target && {remixOf:target.id,original:target.title})}
          if(!await work.running(key,run))return {state:'unconfirmed'}
          // Wait as long as an ordinary request would.
          return await advance({key,run,username},40) ?? {state:'unconfirmed'}
        }
        await work.seen(key,longestRequest)
      }
      const billed=await job.run()
      if(!Number.isSafeInteger(billed.costMicros)||billed.costMicros<0||billed.costMicros>job.maxMicros) throw Error('Usage unavailable')
      actualMicros=billed.costMicros
      reason='design'
      draft=billed.data
      if(!draft && billed.problem)throw Object.assign(Error('No game in the reply'),{fault:billed.problem})
      const accepted=(changing?.accept ?? kind.accept)(billed.data)
      if(improved)accepted.title=improved.game.title
      else if(kind===crafted)accepted.title=await freeTitle(accepted.title,changing?.target?.game.title)
      const meta={id,...kind.describe(accepted),...(changing?.target && !improved && {remixOf:changing.target.game.id})}
      const files=kind.files(fileId,accepted,drafting ? {draft:{round:drafting.round,owner:username,made:now(),...(key && {key}),...(meta.remixOf && {remixOf:meta.remixOf})}}
        : improved && {previous:improved.files}).map(([key,body])=>[key,JSON.stringify(body)])
      if(files.some(([,body])=>encoder.encode(body).length>16384)) throw Error('Game is too large')
      reason='storage'
      for(const [key,body] of files) {
        await assets.put(key,body,'application/json')
        const bytes=await assets.get(key)
        if(!bytes||new TextDecoder().decode(bytes)!==body) throw Error('Verification failed')
      }
      if(drafting) {
        const paid=await funds.settle(hold.id,{success:true,actualMicros,games:0})
        // A late reply was charged in full when its hold ran out. It is still a game.
        if(!paid.ok && paid.code!=='EXPIRED') return {state:'unconfirmed'}
        if(key)await (drafting.hold ? work.ended(key,hold.id,fileId) : work.drafted(key,fileId))
        return {state:'draft',draft:{id:fileId,round:drafting.round,recipe:{...accepted}}}
      }
      reason='publish'
      let committed
      if(improved) {
        const {current,update}=await replacement(improved,id,describe(accepted))
        committed=await funds.publish(hold.id,actualMicros,{id,conflict:['NOT '+current[0],...current.slice(1)],update},username)
        if(committed.ok && !committed.published) return {state:'changed'}
      } else committed=await store.publishGenerated(meta,plan=>funds.publish(hold.id,actualMicros,plan,username))
      if(!committed.ok) return {state:'unconfirmed'}
      return committed.published ? {state:'published',id:improved?.game.id ?? id} : {state:'failed',reason}
    } catch(error) {
      // A lost acknowledgement may follow a committed transaction. Never
      // attempt a compensating settlement, refund or publication retry.
      if(reason==='publish') return {state:'unconfirmed'}
      try {
        const result=await funds.settle(hold.id,{success:false,actualMicros})
        if(drafting?.hold)await work.ended(key,hold.id)
        if(result.ok || (drafting && result.code==='EXPIRED')) {
          if(reason==='design' && kind===crafted)await reject(id,error,draft)
          return {state:'failed',reason,...(reason==='design' && username && {rejected:{draft,fault:error.fault,detail:error.detail}})}
        }
      } catch { /* The original hold stays charged on database failures. */ }
      return {state:'unconfirmed'}
    }
  }

  async function readFile(key) {
    const bytes=await assets.get(key)
    if(!bytes || bytes.length>16384) throw unavailable()
    return JSON.parse(new TextDecoder().decode(bytes))
  }

  // Read one stored version. Callers check that its game is still public.
  async function stored(id) {
    const record=await readFile(fileKey(id))
    if(![1,2].includes(record.v) || record.id!==id) throw unavailable()
    if(record.v===1) return validateDesign(record.design)
    if(!Number.isInteger(record.parts) || record.parts<1 || record.parts>maxParts) throw unavailable()
    const parts=await Promise.all(Array.from({length:record.parts},(_,n)=>readFile(partKey(id,n))))
    if(parts.some((part,n)=>part.id!==id || part.n!==n || typeof part.text!=='string')) throw unavailable()
    return storedCraft({...record.craft,code:parts.map(part=>part.text).join('')})
  }

  async function recipe(id) {
    const game=gameId.test(id) && assets && await store.generated(id)
    if(!game) throw unavailable()
    try {
      const version=game.version ?? id,recipe=await stored(version)
      // A moderator or report can hide the game while storage is responding.
      if(!await store.generated(id)) throw unavailable()
      return {recipe,version}
    } catch {throw unavailable()}
  }
  return {status,notePlay,tick,prompt,draftFor,review,publishDraft,dropDraft,undo,recipe,crashed,receivePart,publishMade,fullTicket,publishFull,changeScreens,fullCover}
}
