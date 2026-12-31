import {test} from 'node:test'
import assert from 'node:assert/strict'
import {openStore} from '../server/store.mjs'
import {profileStore} from '../server/profiles.mjs'
import {studioFor} from '../server/gen/studio.mjs'
import {craftSchema} from '../server/gen/craft.mjs'
import {tarot3d} from '../quality/fixtures/crafted.mjs'

// Makers who leave. The AI writes in the background here, as OpenAI does, and
// `here(false)` ends every request that is waiting for it, as a host does.
const idea='A tarot card game',key='ai-'+'a'.repeat(24),minute=60_000
const better={description:'Draw three glowing cards.',controls:'Tap the deck.',edits:[{find:'Tap the deck to draw',replace:'Pick from the deck'}]}
const slip={...tarot3d,code:tarot3d.code.replace('function start() {','function start() { resetEverything();')}
const gone=()=>new Promise(()=>{})
async function arcade(t,answers=[tarot3d,better]) {
  const sim={clock:Date.UTC(2028,0,1,12),asked:[],replies:new Map(),background:true,ran:0}
  const store=openStore(':memory:',[]),objects=new Map()
  t.after(()=>store.close())
  const {profile}=await profileStore(store.generationDb,{now:()=>sim.clock}).claim('space_fox')
  const studio=pause=>studioFor({store,pause,now:()=>sim.clock,
    env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1',SLOP_WEEKLY_USD:'60'},
    assets:{async put(name,body){if(objects.has(name))throw Error('stored');objects.set(name,new TextEncoder().encode(body))},async get(name){return objects.get(name)}},
    makeProvider:()=>({
      prepare:input=>({maxMicros:500_000,
        async run(){sim.ran++;sim.asked.push(input);return {data:answers[sim.asked.length-1],costMicros:200_000}},
        async start(){
          if(!sim.background)return null
          sim.asked.push(input)
          const response='resp_'+sim.asked.length
          sim.replies.set(response,answers[sim.asked.length-1])
          return {response,maxMicros:500_000,inputLimit:1}
        }}),
      async collect({response}) {
        if(sim.writing)return null
        const data=sim.replies.get(response)
        if(!data)throw Error('gone')
        return {data,costMicros:200_000}
      }
    })})
  const games=()=>store.generationDb.prepare("SELECT g.id,g.title,o.username FROM games g JOIN game_owners o ON o.game_id=g.id").all().then(rows=>rows.results)
  const spent=()=>store.generationDb.prepare('SELECT SUM(charged_micros) AS n FROM generation_budget').first('n')
  // The first studio serves someone whose requests end while they wait.
  return {sim,profile,games,spent,leaving:studio(gone),studio:studio(async()=>{sim.clock+=5000;sim.writing=false})}
}
// Start something and let it get as far as it can before the maker leaves.
const leave=async promise=>{promise.catch(()=>{});await new Promise(resolve=>setTimeout(resolve,20))}

test('a game is finished and published when its maker leaves while it is being written',async t=>{
  const {sim,profile,games,spent,leaving,studio}=await arcade(t)
  sim.writing=true
  await leave(leaving.prompt(idea,profile,null,key))
  await studio.tick()
  assert.equal(sim.asked.length,1)
  assert.deepEqual(await games(),[])
  sim.clock+=2*minute
  await studio.tick()
  const [game,...rest]=await games()
  assert.equal(rest.length,0)
  assert.equal(game.username,'space_fox')
  assert.match((await studio.recipe(game.id)).recipe.code,/Pick from the deck/)
  assert.equal(sim.asked.length,2)
  assert.equal(await spent(),400_000)
  assert.deepEqual(await studio.draftFor(key,profile),{published:game.id})
  await studio.tick()
  assert.equal((await games()).length,1)
})

test('a maker who comes back in time carries on with the same reply, and pays for it once',async t=>{
  const {sim,profile,games,spent,leaving,studio}=await arcade(t)
  sim.writing=true
  await leave(leaving.prompt(idea,profile,null,key))
  await assert.rejects(studio.draftFor(key,profile),{code:'NO_DRAFT'})
  sim.writing=false
  const first=await studio.draftFor(key,profile)
  assert.deepEqual([first.id,first.round],[key,0])
  sim.writing=true
  await leave(leaving.review(key,'No errors.',idea,profile))
  const second=await studio.review(key,'No errors.',idea,profile)
  assert.equal(second.round,1)
  assert.equal((await studio.review(key,'No errors.',idea,profile)).id,second.id)
  assert.equal((await studio.draftFor(key,profile)).id,second.id)
  await studio.publishDraft(second.id,profile)
  assert.equal((await games()).length,1)
  assert.equal(sim.asked.length,2)
  assert.equal(await spent(),400_000)
})

test('the server leaves a game alone while its maker is testing it, and then takes over for good',async t=>{
  const {sim,profile,games,studio}=await arcade(t)
  await studio.prompt(idea,profile,null,key)
  sim.clock+=2*minute
  await studio.tick()
  assert.deepEqual(await games(),[])
  assert.equal((await studio.draftFor(key,profile)).id,key)
  sim.clock+=4*minute
  // The server's own review is still being written when the maker returns.
  const other=studio.tick()
  await assert.rejects(Promise.all([studio.publishDraft(key,profile),other]),{code:'FINISHING'})
  await other
  assert.equal((await games()).length,1)
  assert.equal(await studio.publishDraft(key,profile),(await games())[0].id)
  assert.equal((await games()).length,1)
})

test('a game that failed its maker’s test is never published later',async t=>{
  const {sim,profile,games,studio}=await arcade(t)
  await studio.prompt(idea,profile,null,key)
  await studio.dropDraft(key,profile)
  sim.clock+=20*minute
  await studio.tick()
  assert.deepEqual(await games(),[])
  await assert.rejects(studio.draftFor(key,profile),{code:'FAILED'})
})

test('the server corrects a slip, and publishes the first draft if the review fails',async t=>{
  const {sim,profile,games,leaving,studio}=await arcade(t,[slip,{edits:[{find:'resetEverything();',replace:''}]},{edits:[]},{edits:[]}])
  sim.writing=true
  await leave(leaving.prompt(idea,profile,null,key))
  sim.clock+=2*minute
  await studio.tick()
  assert.deepEqual((await games()).map(game=>game.id),[key])
  assert.doesNotMatch((await studio.recipe(key)).recipe.code,/resetEverything/)
})

test('a reply that never comes ends as a clear failure',async t=>{
  const {sim,profile,games,leaving,studio}=await arcade(t,[])
  sim.writing=true
  await leave(leaving.prompt(idea,profile,null,key))
  sim.clock+=2*minute
  await studio.tick()
  assert.deepEqual(await games(),[])
  await assert.rejects(studio.draftFor(key,profile),{code:'FAILED'})
})

test('only the maker can follow a game, and a day later it is gone',async t=>{
  const {sim,profile,studio}=await arcade(t)
  await studio.prompt(idea,profile,null,key)
  await assert.rejects(studio.draftFor(key,{...profile,username:'someone'}),{code:'NO_DRAFT'})
  sim.clock+=25*60*minute
  await assert.rejects(studio.draftFor(key,profile),{code:'NO_DRAFT'})
})

test('a request that cannot run in the background runs the ordinary way',async t=>{
  const {sim,profile,studio}=await arcade(t)
  sim.background=false
  const first=await studio.prompt(idea,profile,null,key)
  assert.equal(first.id,key)
  assert.equal((await studio.review(key,'No errors.',idea,profile)).round,1)
  assert.equal(sim.ran,2)
})

test('a remix that is left still credits the original',async t=>{
  const {sim,profile,leaving,studio}=await arcade(t,[tarot3d,{...tarot3d,...better,title:'Moon Copy',code:'',cover:[]},{...better,edits:[{find:'Pick from the deck',replace:'Pick one card'}]}])
  const id=await studio.prompt(idea,profile)
  sim.writing=true
  await leave(leaving.prompt('Say pick',profile,{kind:'remix',id},key))
  sim.clock+=2*minute
  await studio.tick()
  const {published}=await studio.draftFor(key,profile)
  assert.notEqual(published,id)
  assert.notEqual(sim.asked[1].schema,craftSchema)
  assert.equal((await studio.recipe(published)).recipe.title,'Moon Copy')
  assert.match((await studio.recipe(published)).recipe.code,/Pick one card/)
})
