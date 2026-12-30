import {test} from 'node:test'
import assert from 'node:assert/strict'
import {craftGame,craftSchema,sourceCode} from '../server/gen/craft.mjs'
import {changedGame,editInstructions,editSchema} from '../server/gen/edits.mjs'
import {changeBrief} from '../server/gen/player-idea.mjs'
import {providerFor} from '../server/gen/providers.mjs'
import {catcher,tarot} from '../quality/fixtures/crafted.mjs'

const recipe=craftGame(catcher),source=sourceCode(recipe.code)
const {code,cover,...listing}=catcher
const reply=(edits,more)=>({...listing,cover:[],code:'',edits,...more})
const change=(edits,more)=>craftGame(changedGame(recipe,reply(edits,more)))
const line=source.split('\n').find(text=>text.trim().length>20 && source.split(text).length===2)

test('edits change only what they name, and keep the cover unless there is a new one',()=>{
  const game=change([{find:line,replace:line+'\n/* faster */'}],{title:'Quick Catch'})
  assert.equal(sourceCode(game.code),source.replace(line,()=>line+'\n/* faster */'))
  assert.equal(game.title,'Quick Catch')
  assert.deepEqual(game.cover,recipe.cover)
  assert.deepEqual(change([{find:line,replace:line}],{cover:tarot.cover}).cover,craftGame(tarot).cover)
})

test('later edits see earlier ones, dollar signs are literal, and spacing may differ',()=>{
  const twice=change([{find:line,replace:line+"\nconst added='$& one'"},{find:"'$& one'",replace:"'$1 two'"}])
  assert.ok(sourceCode(twice.code).includes("const added='$1 two'"))
  const spaced=change([{find:'  '+line.trim().replace(/ /g,'\n  '),replace:line.trim()}])
  assert.equal(sourceCode(spaced.code),source)
})

test('a missing, repeated or empty passage, and broken results, are rejected',()=>{
  for(const edits of [[],[{find:'not in the game',replace:''}],[{find:'S',replace:'T'}],[{find:' ',replace:''}],[{find:line}],[{find:line,replace:'return {start('}]])
    assert.throws(()=>change(edits),TypeError)
  assert.throws(()=>change([{find:line,replace:line}],{code:tarot.code}),TypeError)
  for(const bad of [null,{},{...reply([]),edits:'x'}])assert.throws(()=>changedGame(recipe,bad),TypeError)
})

test('a full rewrite can switch the view, and an edit cannot',()=>{
  const current={...recipe,view:'3d'}
  assert.equal(changedGame(current,reply([{find:line,replace:line}],{view:'2d'})).view,'3d')
  const rewritten=changedGame(current,reply([],{code:tarot.code,view:'2d'}))
  assert.deepEqual([rewritten.view,rewritten.code],['2d',tarot.code])
})

test('the schema covers every field of a game and is accepted by each provider',()=>{
  assert.deepEqual(new Set(Object.keys(editSchema.properties)),new Set([...Object.keys(craftSchema.properties),'edits']))
  for(const [SLOP_AI_PROVIDER,key] of [['openai','OPENAI_API_KEY'],['anthropic','ANTHROPIC_API_KEY'],['bedrock','AWS_BEARER_TOKEN_BEDROCK']])
    for(const instructions of Object.values(editInstructions))
      assert.ok(providerFor({SLOP_AI_ENABLED:'1',SLOP_AI_PROVIDER,[key]:'x'}).prepare({schema:editSchema,brief:changeBrief('飛'.repeat(240)),
        instructions,effort:'low',source:JSON.stringify({...recipe,code:source})}).maxMicros>0)
})
