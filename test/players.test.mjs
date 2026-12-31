import {test} from 'node:test'
import assert from 'node:assert/strict'
import {beyondTurns,wantsTwo} from '../server/gen/players.mjs'
import {changeBrief,playerBrief} from '../server/gen/player-idea.mjs'
import {craftGame,craftSchema,describeCraft,newGame,storedCraft} from '../server/gen/craft.mjs'
import {providerFor} from '../server/gen/providers.mjs'
import {generatedMetadata,generatedRecord} from '../server/validation.mjs'
import {matchRequest} from '../server/matches.mjs'
import {openStore} from '../server/store.mjs'
import {socialPreviewForGame} from '../server/social.mjs'
import {fourInARow,tarot3d} from '../quality/fixtures/crafted.mjs'

test('ideas for two people are recognised, and what a match can’t do is named',()=>{
  for(const idea of ['A multiplayer pool game','multi-player chess','2 player checkers','Two players throw darts','1v1 archery',
    'Bowling against my friend','play with a friend','online draughts','PvP card game'])assert.ok(wantsTwo(idea),idea)
  for(const idea of ['A tarot card game','A single player puzzle, not multiplayer','A bunny shooter with a giant bat','Two bears cross a river',
    'Race cars around a track','Help my friend the duck find bread',null])assert.ok(!wantsTwo(idea),String(idea))
  assert.deepEqual(beyondTurns('multiplayer pool'),[])
  assert.deepEqual(beyondTurns('A multiplayer racing game'),['together'])
  assert.deepEqual(beyondTurns('Online battle royale for 100 players'),['together','crowd'])
  assert.deepEqual(beyondTurns('2 player battleship'),['secret'])
  assert.deepEqual(beyondTurns('A racing game'),[])
  assert.match(playerBrief('A multiplayer pool game'),/players is 2/)
  assert.match(changeBrief('Make it 2 player'),/players is 2/)
  assert.doesNotMatch(playerBrief('A pool game'),/players/)
})

test('a two-player request fits the price ceiling and asks for exactly that',()=>{
  const idea='two players '+'飛'.repeat(228),{schema,instructions}=newGame(idea)
  assert.deepEqual(schema.properties.players.enum,[2])
  assert.equal(newGame('A pool game').schema,craftSchema)
  for(const SLOP_AI_PROVIDER of ['openai','anthropic','bedrock'])
    assert.ok(providerFor({SLOP_AI_ENABLED:'1',OPENAI_API_KEY:'x',ANTHROPIC_API_KEY:'x',AWS_BEARER_TOKEN_BEDROCK:'x',SLOP_AI_PROVIDER})
      .prepare({schema,brief:playerBrief(idea),instructions,effort:'low'}).maxMicros)
})

test('a two-player game must be able to hand over its position, and keeps its mark in the listing',()=>{
  for(const [name,gone] of [['save',/save, /],['load',/, load /],['S.endTurn',/S\.endTurn\(\)/]])
    assert.throws(()=>craftGame({...fourInARow,code:fourInARow.code.replace(gone,name==='S.endTurn' ? '0' : ' ')}),{fault:'two players',detail:name})
  const id='ai-'+'a'.repeat(24),recipe=craftGame(fourInARow)
  assert.equal(storedCraft(recipe).players,2)
  const row=(craft,extra)=>({...generatedRecord({id,...describeCraft(craft),...extra}),created_at:'x'})
  for(const extra of [{},{version:'ai-'+'b'.repeat(24)},{version:'ai-'+'b'.repeat(24),remixOf:'mix-arc-0000000a'}]) {
    const game=generatedMetadata(row(recipe,extra))
    assert.equal(game.turns,true)
    assert.equal(game.version,extra.version)
    assert.equal(game.remixOf,extra.remixOf)
  }
  const single=craftGame({...tarot3d,players:1})
  assert.equal(single.players,undefined)
  assert.equal(generatedMetadata(row(single)).turns,undefined)
  const key='d'.repeat(32),card=socialPreviewForGame('/g/'+id,'/g/'+id+'?match='+key,'https://example.org',generatedMetadata(row(recipe)))
  assert.match(card.title,/^Play Beach Four/)
  assert.ok(!JSON.stringify(card).includes(key))
})

test('a match relays an AI game’s position, only from the player whose turn it is',async t=>{
  const store=openStore(':memory:',[])
  t.after(()=>store.close())
  const db=store.generationDb,now='2028-01-01T00:00:00Z'
  const id='ai-'+'1'.repeat(24),single='ai-'+'2'.repeat(24)
  const add=async(id,craft)=>{
    const {url,title,creator,description,controls,category,color}=generatedRecord({id,...describeCraft(craftGame(craft))})
    await db.prepare(`INSERT INTO games (source,id,url,title,creator,description,controls,category,color,status,created_at,updated_at)
      VALUES ('community',?,?,?,?,?,?,?,?,'approved',?,?)`).bind(id,url,title,creator,description,controls,category,color,now,now).run()
  }
  await add(id,fourInARow)
  await add(single,{...tarot3d})
  const ask=async(who,suffix,body)=>(await matchRequest({db,rules:{},path:'/api/matches'+suffix,method:body===undefined ? 'GET' : 'POST',
    browser:()=>who.repeat(64).slice(0,64),readBody:()=>body,charge:()=>{}}))[0]
  const start=async()=>(await ask('a','',{gameId:id})).match
  await assert.rejects(ask('a','',{gameId:single}),{status:400})
  await assert.rejects(ask('a','',{gameId:'ai-'+'3'.repeat(24)}),{status:400})
  const {id:key,state}=await start(),path='/'+key
  assert.equal(state.data,null)
  assert.ok(Number.isInteger(state.seed))
  const send=(who,revision,move)=>ask(who,path+'/move',{revision,move:{data:{n:revision},turn:2,winner:null,...move}})
  for(const bad of [{data:null},{data:[1]},{turn:0},{turn:3},{winner:1},{turn:0,winner:3},{extra:1},{data:{s:'x'.repeat(6200)}}])
    await assert.rejects(send('a',0,bad),{status:400})
  const full={data:{s:'x'.repeat(6000)}}
  assert.deepEqual((await send('a',0,full)).match.state,{...state,...full})
  await ask('b',path+'/join',{})
  await assert.rejects(send('a',1),{status:409})
  await assert.rejects(send('c',1),{status:403})
  assert.equal((await send('b',1)).match.turn,2) // Another go.
  const {match}=await send('b',2,{turn:0,winner:2})
  assert.equal(match.winner,2)
  await assert.rejects(send('a',3),{status:409})
  // Someone searching is offered to others, and hidden games never are.
  const waiting=(await ask('a','',{gameId:id,search:true})).match
  await ask('a','',{here:true})
  assert.deepEqual((await ask('b','',{here:true})).waiting.map(w=>w.gameId),[id])
  // An improved game starts afresh, because old positions may not fit it.
  const old=await start(),url=generatedRecord({id,...describeCraft(craftGame(fourInARow)),version:'ai-'+'4'.repeat(24)}).url
  await db.prepare('UPDATE games SET url=? WHERE id=?').bind(url,id).run()
  await assert.rejects(ask('a','/'+old.id),{status:404})
  const fresh=(await ask('b','',{gameId:id,search:true})).match
  assert.notEqual(fresh.id,waiting.id)
  assert.equal(fresh.seat,1)
  await db.prepare("UPDATE games SET status='hidden' WHERE id=?").bind(id).run()
  await assert.rejects(ask('b','/'+fresh.id),{status:404})
  assert.deepEqual((await ask('a','',{here:true})).waiting,[])
})
