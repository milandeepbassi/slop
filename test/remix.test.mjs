import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createArcade} from '../server/index.mjs'
import {openStore} from '../server/store.mjs'
import {profileStore} from '../server/profiles.mjs'
import {studioFor} from '../server/gen/studio.mjs'
import {providerFor} from '../server/gen/providers.mjs'
import {example} from '../server/gen/design.mjs'
import {changeInstructions,craftGame,craftSchema,prepareCode,sourceCode} from '../server/gen/craft.mjs'
import {editInstructions,editSchema} from '../server/gen/edits.mjs'
import {changeBrief} from '../server/gen/player-idea.mjs'
import {generatedMetadata,generatedRecord} from '../server/validation.mjs'
import {catcher,shooter3d,tarot,tarot3d} from '../quality/fixtures/crafted.mjs'

const better={...tarot,title:'Another Name',description:'Draw five cards for a longer reading.',accent:'#33ccff'}
function simulation() {
  const sim={
    clock:Date.UTC(2028,0,1,12),runs:0,craft:()=>tarot,objects:new Map(),schedule:false,
    env:{SLOP_AI_ENABLED:'1',SLOP_AI_SCHEDULED:'2d',SLOP_AI_PROMPTS:'1',SLOP_MONTHLY_USD:'250'},
    now:()=>sim.clock,
    assets:{
      // Like the live bucket, refuse to replace a stored file.
      async put(key,body){assert.ok(!sim.objects.has(key),key);sim.objects.set(key,new TextEncoder().encode(body))},
      async get(key){return sim.objects.get(key)}
    },
    makeProvider:()=>({prepare:input=>({maxMicros:25_000,async run(){
      sim.runs++
      sim.last=input
      return {data:[craftSchema,editSchema].includes(input.schema) ? {edits:[],...await sim.craft()} : example(sim.runs),costMicros:15_000}
    }})})
  }
  return sim
}
// Every request starts after the short pause between games.
function paced(sim,studio) {
  return {...studio,prompt:(...args)=>{sim.clock+=2000;return studio.prompt(...args)}}
}
async function fixture(t) {
  const sim=simulation(),store=openStore(':memory:',[])
  t.after(()=>store.close())
  const users=profileStore(store.generationDb,{now:sim.now})
  const {profile:fox}=await users.claim('space_fox'),{profile:frog}=await users.claim('moon_frog')
  const studio=paced(sim,studioFor({...sim,store}))
  const id=await studio.prompt('A tarot reading',fox)
  return {sim,store,db:store.generationDb,studio,users,fox,frog,id}
}

test('stored code turns back into exactly what the model wrote',()=>{
  const nested='for(let i=0;i<2;i++)for(const x of [1])while(false);\nconst s="{$slopTick();}";return {start(){do{s}while(0)},draw(){}}'
  for(const code of [tarot.code,catcher.code,nested]) {
    assert.equal(sourceCode(prepareCode(code)),code.trim())
    assert.equal(prepareCode(sourceCode(prepareCode(code))),prepareCode(code))
  }
})

test('a creator improves a game in place and can go back one version at a time',async t=>{
  const {sim,store,db,studio,fox,id}=await fixture(t)
  store.state(id,'browser',{vote:1,saved:true})
  const first=store.getGame(id,'browser')
  sim.craft=()=>better
  assert.equal(await studio.prompt('Draw five cards',fox,{kind:'improve',id}),id)
  assert.equal(sim.last.instructions,editInstructions.improve)
  assert.ok(sim.last.brief.includes('"Draw five cards"'))
  const sent=JSON.parse(sim.last.source)
  assert.equal(sent.code,tarot.code.trim())
  assert.ok(!sim.last.source.includes('space_fox'))
  const second=store.getGame(id,'browser')
  assert.equal(second.title,first.title)
  assert.equal(second.description,better.description)
  assert.equal(second.createdAt,first.createdAt)
  assert.deepEqual([second.vote,second.saved,second.likeCount],[1,true,1])
  assert.notEqual(second.art,first.art)
  assert.equal(second.shareArt,first.shareArt)
  assert.equal(store.games().length,1)
  assert.equal((await studio.status()).totalGames,1)
  assert.deepEqual((await studio.recipe(id)).recipe,craftGame({...better,title:tarot.title}))
  sim.craft=()=>({...better,description:'Third version.'})
  await studio.prompt('Again',fox,{kind:'improve',id})
  assert.equal(store.getGame(id).description,'Third version.')
  assert.equal(await studio.undo(id,fox),id)
  assert.deepEqual(store.getGame(id,'browser'),second)
  await studio.undo(id,fox)
  assert.deepEqual(store.getGame(id,'browser'),first)
  assert.deepEqual((await studio.recipe(id)).recipe,craftGame(tarot))
  await assert.rejects(studio.undo(id,fox),{status:409,code:'NOTHING_TO_UNDO'})
  assert.equal(await db.prepare("SELECT count(*) AS n FROM generation_budget WHERE outcome='success'").first('n'),3)
})

test('only the creator can improve or undo, and hidden games cannot be changed',async t=>{
  const {sim,store,db,studio,fox,frog,id}=await fixture(t)
  await assert.rejects(studio.prompt('Mine now',frog,{kind:'improve',id}),{status:403,code:'NOT_OWNER'})
  await assert.rejects(studio.prompt('Mine now',{...fox,key:'wrong'},{kind:'improve',id}),{status:401})
  await studio.prompt('Better',fox,{kind:'improve',id})
  await assert.rejects(studio.undo(id,frog),{status:403})
  await assert.rejects(studio.undo(id,{...fox,key:'wrong'}),{status:409})
  await assert.rejects(studio.undo(id,null),{status:403})
  for(const input of ['',' ','https://example.test','x'.repeat(241)])
    await assert.rejects(studio.prompt(input,fox,{kind:'improve',id}),{status:400})
  const missing='ai-'+'0'.repeat(24)
  await assert.rejects(studio.prompt('Better',fox,{kind:'remix',id:missing}),{status:404})
  await db.prepare("UPDATE games SET status='hidden'").run()
  for(const kind of ['improve','remix'])await assert.rejects(studio.prompt('Better',fox,{kind,id}),{status:404})
  await assert.rejects(studio.undo(id,fox),{status:404})
  assert.equal(sim.runs,2)
  assert.deepEqual(store.games(),[])
})

test('a remix is a new credited game, and of the version people see',async t=>{
  const {sim,store,studio,fox,frog,id}=await fixture(t)
  sim.craft=()=>better
  await studio.prompt('Better',fox,{kind:'improve',id})
  sim.craft=()=>({...catcher,title:tarot.title})
  const remix=await studio.prompt('Make it pancakes',frog,{kind:'remix',id})
  assert.notEqual(remix,id)
  assert.equal(sim.last.instructions,editInstructions.remix)
  assert.equal(JSON.parse(sim.last.source).description,better.description)
  const game=store.getGame(remix)
  assert.equal(game.remixOf,id)
  assert.equal(game.owner,'moon_frog')
  assert.equal(game.title,tarot.title+' 2')
  assert.equal(store.getGame(id).owner,'space_fox')
  assert.equal((await studio.status()).totalGames,2)
  // The credit survives an improvement of the remix, and undoing it.
  await studio.prompt('Better',frog,{kind:'improve',id:remix})
  assert.equal(store.getGame(remix).remixOf,id)
  await studio.undo(remix,frog)
  assert.deepEqual(store.getGame(remix),game)
})

test('a remix title that differs only in accented capitals or width is numbered',async t=>{
  const {sim,store,studio,frog,id}=await fixture(t)
  const titles=['CAFÉ TAROT','Café Tarot','Ｃafé Tarot']
  for(const title of titles) {
    sim.craft=()=>({...tarot,title})
    await studio.prompt('My own',frog,{kind:'remix',id})
  }
  assert.deepEqual(new Set(store.games().map(g=>g.title)),new Set([tarot.title,'CAFÉ TAROT','Café Tarot 2','Ｃafé Tarot 3']))
})

test('older and scheduled designs can be rebuilt as code',async t=>{
  const {sim,store,studio,frog,db}=await fixture(t)
  assert.equal((await studio.tick()).state,'waiting')
  sim.clock+=3600_000
  assert.equal((await studio.tick()).state,'published')
  const original=store.games().find(g=>!g.owner)
  await assert.rejects(studio.prompt('Better',frog,{kind:'improve',id:original.id}),{status:403})
  const remix=await studio.prompt('Make it slower',frog,{kind:'remix',id:original.id})
  const sent=JSON.parse(sim.last.source)
  assert.equal(sent.title,original.title)
  assert.ok(sent.design.stages.length && !sent.code)
  assert.equal(store.getGame(remix).remixOf,original.id)
  // Its creator can also return to a design after replacing it with code.
  await db.prepare('INSERT INTO game_owners VALUES (?,?)').bind(original.id,'moon_frog').run()
  const before=store.getGame(original.id)
  await studio.prompt('Better',frog,{kind:'improve',id:original.id})
  assert.ok((await studio.recipe(original.id)).recipe.code)
  await studio.undo(original.id,frog)
  assert.deepEqual(store.getGame(original.id),before)
})

test('new games and edits have separate hourly allowances, and failures leave the game alone',async t=>{
  const {sim,store,studio,fox,frog,id}=await fixture(t)
  const before=store.getGame(id)
  sim.craft=()=>({...tarot,code:'return {start('})
  await assert.rejects(studio.prompt('Better',fox,{kind:'improve',id}),{status:503,code:'FAILED'})
  assert.deepEqual(store.getGame(id),before)
  sim.craft=()=>tarot
  await studio.prompt('Better',fox,{kind:'improve',id})
  // Fox made the original, so four remixes reach five new games.
  for(let i=0;i<4;i++)await studio.prompt('Better',fox,{kind:'remix',id})
  await assert.rejects(studio.prompt('Better',fox,{kind:'remix',id}),{status:429,code:'PLAYER_LIMIT',message:/5 new games/})
  await assert.rejects(studio.prompt('A new game',fox),{status:429,code:'PLAYER_LIMIT'})
  for(let i=0;i<14;i++)await studio.prompt('Better',fox,{kind:'improve',id})
  await assert.rejects(studio.prompt('Better',fox,{kind:'improve',id}),{status:429,code:'EDIT_LIMIT',message:/15 edits/})
  await studio.prompt('Better',frog,{kind:'remix',id})
})

test('a game reported or undone while the model works is not overwritten',async t=>{
  const {sim,store,studio,fox,id}=await fixture(t)
  await studio.prompt('Better',fox,{kind:'improve',id})
  sim.craft=async()=>{await studio.undo(id,fox);return better}
  await assert.rejects(studio.prompt('Again',fox,{kind:'improve',id}),{status:409,code:'GAME_CHANGED'})
  assert.equal(store.getGame(id).version,undefined)
  sim.craft=()=>{store.report(id,'someone',{reason:'Other',details:''});return better}
  await assert.rejects(studio.prompt('Again',fox,{kind:'improve',id}),{status:409})
  assert.deepEqual(store.games(),[])
  assert.equal((await studio.status()).day.heldMicros,0)
})

test('improve and undo work on a host that names its table submissions',async t=>{
  const {sim,store,db,studio,fox,id}=await fixture(t)
  const read=async()=>generatedMetadata(await db.prepare('SELECT * FROM submissions WHERE id=?').bind(id).first())
  await db.prepare('ALTER TABLE games RENAME TO submissions').run()
  const live=paced(sim,studioFor({...sim,store:{...store,generated:read}}))
  sim.craft=()=>better
  await live.prompt('Better',fox,{kind:'improve',id})
  assert.equal((await read()).description,better.description)
  assert.equal((await live.recipe(id)).recipe.accent,better.accent)
  await live.undo(id,fox)
  assert.equal((await read()).description,tarot.description)
})

test('a 3D game is changed by edits, and a game from before 3D is rebuilt',async t=>{
  const {sim,store,db,studio,fox,frog,id}=await fixture(t)
  sim.craft=()=>shooter3d
  const space=await studio.prompt('A space shooter',fox),before=(await studio.recipe(space)).recipe
  const line=sourceCode(before.code).split('\n').find(text=>text.trim().length>20 && shooter3d.code.split(text).length===2)
  const {code,...listing}=shooter3d
  sim.craft=()=>({...listing,cover:[],code:'',description:'Now with a tail wind.',edits:[{find:line,replace:line+'\n/* wind */'}]})
  await studio.prompt('Add wind',fox,{kind:'improve',id:space})
  assert.equal(sim.last.schema,editSchema)
  assert.equal(JSON.parse(sim.last.source).view,'3d')
  const after=(await studio.recipe(space)).recipe,game=store.getGame(space)
  assert.equal(sourceCode(after.code),sourceCode(before.code).replace(line,()=>line+'\n/* wind */'))
  assert.deepEqual([after.view,after.cover,game.render,game.description],['3d',before.cover,'webgl','Now with a tail wind.'])
  // A passage that no longer matches fails, and leaves the game alone.
  sim.craft=()=>({...listing,cover:[],code:'',edits:[{find:'not there',replace:''}]})
  await assert.rejects(studio.prompt('Again',frog,{kind:'remix',id:space}),{code:'FAILED'})
  assert.deepEqual(store.getGame(space),game)
  // Take the view out of a stored game, like one made before 3D.
  const key=[...sim.objects.keys()].find(key=>key.includes(id) && key.endsWith('game.json'))
  const file=JSON.parse(new TextDecoder().decode(sim.objects.get(key)))
  delete file.craft.view
  sim.objects.set(key,new TextEncoder().encode(JSON.stringify(file)))
  sim.craft=()=>tarot3d
  const remix=await studio.prompt('Moonlight',frog,{kind:'remix',id})
  assert.deepEqual([sim.last.schema,sim.last.instructions],[craftSchema,changeInstructions.remix])
  assert.equal(store.getGame(remix).render,'webgl')
})

test('anyone can remix Slop’s own games and mixes, but not a game on another site',async t=>{
  const seed={id:'fest-surf-41',title:'Coconut Caliber',creator:'Slop Arcade',category:'Shooter',color:'#01c4b3',
    description:'Surf a monster wave.',controls:'Drag to surf.',action:'Drag',input:'point',url:'/games/fest-surf-41/index.html',
    art:'/games/fest-surf-41/cover.webp',render:'webgl'}
  const sim=simulation(),store=openStore(':memory:',[seed])
  t.after(()=>store.close())
  const {profile:fox}=await profileStore(store.generationDb,{now:sim.now}).claim('space_fox')
  const studio=paced(sim,studioFor({...sim,store}))
  // Hosts keep these titles outside the table of published games.
  sim.craft=()=>({...tarot,title:'COCONUT caliber'})
  const remix=await studio.prompt('Set it in space',fox,{kind:'remix',id:seed.id})
  assert.deepEqual(JSON.parse(sim.last.source),{title:seed.title,category:seed.category,description:seed.description,controls:seed.controls,action:seed.action})
  const game=store.getGame(remix)
  assert.deepEqual([game.remixOf,game.owner,game.title],[seed.id,'space_fox','COCONUT caliber 2'])
  await studio.prompt('Faster',fox,{kind:'improve',id:remix})
  assert.equal(store.getGame(remix).remixOf,seed.id)
  await assert.rejects(studio.prompt('Faster',fox,{kind:'improve',id:seed.id}),{status:404})
  sim.clock+=3600_000
  const mix='mix-vault-00000011'
  assert.equal(store.getGame(await studio.prompt('Slower',fox,{kind:'remix',id:mix})).remixOf,mix)
  const runs=sim.runs
  const outside=studioFor({...sim,store:{...store,preview:()=>({...seed,source:'community'})}})
  await assert.rejects(outside.prompt('Mine',fox,{kind:'remix',id:'g-1'}),{status:409,code:'NOT_REMIXABLE'})
  await assert.rejects(studio.prompt('Mine',fox,{kind:'remix',id:'nothing'}),{status:404})
  assert.equal(sim.runs,runs)
})

test('the API accepts exactly one change to one game',async t=>{
  const sim=simulation(),app=createArcade({port:0,dataDir:':memory:',generation:sim})
  t.after(()=>app.close())
  const home='http://127.0.0.1:'+(await app.listen()).port
  let cookie=''
  async function send(path,body,status=201) {
    sim.clock+=2000
    const res=await fetch(home+'/api/'+path,{method:'POST',headers:{origin:home,cookie,'content-type':'application/json'},body:JSON.stringify(body)})
    assert.equal(res.status,status,JSON.stringify(body))
    if(path==='profile/claim')cookie=res.headers.get('set-cookie').split(';')[0]
    return res.json()
  }
  await send('profile/claim',{username:'space_fox'})
  const {id}=await send('generation',{prompt:'A tarot reading'})
  for(const body of [{prompt:'x',improve:id,remix:id},{prompt:'x',improve:'bloom'},{prompt:'x',delete:id},{improve:id},{undo:id,prompt:'x'},{undo:[id]},{}])
    await send('generation',body,400)
  assert.equal((await send('generation',{prompt:'Better',improve:id})).game.id,id)
  assert.equal((await send('generation',{prompt:'Other',remix:id})).game.remixOf,id)
  assert.equal((await send('generation',{undo:id})).game.version,undefined)
  assert.equal(sim.runs,3)
})

test('links between games survive storage and reject anything else',()=>{
  const id='ai-'+'a'.repeat(24),version='ai-'+'b'.repeat(24),remixOf='ai-'+'c'.repeat(24)
  const meta={id,title:'T',description:'D',controls:'C',category:'Puzzle',action:'Tap #1 ~ now',input:'tap',color:'#112233',cover:0}
  for(const links of [{},{version},{remixOf},{version,remixOf},{remixOf:'fest-surf-41'},{version,remixOf:'bloom'}]) {
    const game=generatedMetadata(generatedRecord({...meta,...links}))
    assert.equal(game.action,meta.action)
    assert.deepEqual([game.version,game.remixOf],[links.version,links.remixOf])
  }
  for(const bad of [{version:id},{version:'bloom'},{remixOf:id},{remixOf:'a#b'},{remixOf:'a b'},{remixOf:null}])assert.throws(()=>generatedRecord({...meta,...bad}))
})

test('the largest game to change fits, and reserves the cost of its own size',()=>{
  const env={SLOP_AI_ENABLED:'1',OPENAI_API_KEY:'x',ANTHROPIC_API_KEY:'x',AWS_BEARER_TOKEN_BEDROCK:'x'}
  const request=source=>({schema:craftSchema,brief:changeBrief('飛'.repeat(240)),instructions:changeInstructions.remix,effort:'low',source})
  for(const SLOP_AI_PROVIDER of ['openai','anthropic','bedrock']) {
    const prepare=providerFor({...env,SLOP_AI_PROVIDER}).prepare
    const small=prepare(request(JSON.stringify(tarot))).maxMicros,large=prepare(request('"\n'.repeat(13_000))).maxMicros
    assert.ok(small<large)
    if(SLOP_AI_PROVIDER==='openai')assert.ok(large<1_200_000)
    assert.throws(()=>prepare(request('x'.repeat(48_001))))
  }
})
