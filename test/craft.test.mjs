import {test} from 'node:test'
import assert from 'node:assert/strict'
import {craftGame,craftInstructions,craftPoster,craftSchema,describeCraft,prepareCode,storedCraft,studioAPI} from '../server/gen/craft.mjs'
import {providerFor} from '../server/gen/providers.mjs'
import {playerBrief} from '../server/gen/player-idea.mjs'
import {generatedRecord} from '../server/validation.mjs'
import {catcher,tarot} from '../quality/fixtures/crafted.mjs'

const game='return {start(){},draw(){}}'

test('the longest player request fits the existing price ceiling',()=>{
  const env={SLOP_AI_ENABLED:'1',OPENAI_API_KEY:'local-test'}
  for(const provider of ['openai','anthropic','bedrock']) {
    const job=providerFor({...env,ANTHROPIC_API_KEY:'x',AWS_BEARER_TOKEN_BEDROCK:'x',SLOP_AI_PROVIDER:provider})
      .prepare({schema:craftSchema,brief:playerBrief('飛'.repeat(240)),instructions:craftInstructions,effort:'low'})
    if(provider==='openai')assert.equal(job.maxMicros,16_384*8+9000*40)
  }
  for(const name of studioAPI)assert.ok(craftInstructions.includes('S.'+name) || ['w','h'].includes(name),name)
})

test('every loop gets a budget without changing what the code does',()=>{
  const source=`let n=0
    for(let i=0;i<3;i++)for(const x of [1,2])n+=x
    do n++; while(n<12)
    outer: while(true){for(const k in {a:1}){n++;break outer}}
    const o={n,top:1,for:2}; const {top:height=0}=o
    return {start(){return n+height+o.for},draw(){}}`
  let ticks=0
  const code=prepareCode(source)
  assert.equal(code.match(/\$slopTick\(\)/g).length,5)
  assert.equal(new Function('$slopTick',code)(()=>{ticks++}).start(),16)
  assert.ok(ticks>=9)
  const endless=new Function('$slopTick',prepareCode('while(true);\n'+game))
  assert.throws(()=>endless(()=>{if(++ticks>50)throw Error('stopped')}),/stopped/)
})

test('code that cannot run is rejected before publication',()=>{
  for(const bad of ['',null,'let x=','start()','const a=1',game+'\nlet x=1',
    'import("x");'+game,'let $slopTick=0;'+game,'S.sprite("x");'+game,'window.foo=1;'+game,'fetch("/");'+game,
    'return {start(){undefinedThing()},draw(){}}','"use strict";with({}){}'+game,game+'}),alert(1),(function(){',' '.repeat(5),'x'.repeat(27_000)])
    assert.throws(()=>prepareCode(bad),TypeError,String(bad).slice(0,60))
  // Ordinary local names may match page globals.
  prepareCode('const top=1,name="a",self={top};const location=typeof window;'+game)
  prepareCode('```js\n'+game+'\n```')
})

test('display text and cover values are cleaned rather than wasting a finished game',()=>{
  const clean=craftGame({...tarot,title:'  <b>Tarot</b>\u202e '+'long '.repeat(20),description:'Data: read more at https://x '+'word '.repeat(60),
    cover:[{shape:'box',x:-50,y:999,w:0,h:5.4,angle:720,color:'#ABCDEF'}]})
  assert.ok(clean.title.length<=40 && !/[<>\u202e]/.test(clean.title))
  assert.ok(clean.description.length<=160)
  assert.deepEqual(clean.cover,[{shape:'box',x:0,y:150,w:1,h:5,angle:180,color:'#abcdef'}])
  generatedRecord({id:'ai-'+'a'.repeat(24),...describeCraft(clean)})
  for(const change of [{background:'red'},{accent:'url(#x)'},{category:'Tarot'},{input:'swipe'},{cover:[]},{cover:[{shape:'image'}]},{title:4}])
    assert.throws(()=>craftGame({...tarot,...change}),TypeError)
  const {code,...details}=craftGame(tarot)
  assert.deepEqual(storedCraft({...details,code,extra:'dropped'}),{...details,code})
})

test('covers draw every shape as self-contained artwork',()=>{
  const every=craftSchema.properties.cover.items.properties.shape.enum
    .map((shape,i)=>({shape,x:50,y:10+i*18,w:20,h:15,angle:i*20,color:'#ff8800'}))
  for(const recipe of [craftGame(tarot),craftGame(catcher),craftGame({...tarot,cover:every})])for(const wide of [false,true]) {
    const svg=craftPoster(recipe,wide)
    assert.match(svg,wide?/width="1200" height="630"/:/width="720" height="1080"/)
    assert.ok(!/href|<script|<style|<text|<image|<foreignObject|NaN|Infinity|undefined|url\((?!#g\d+\))/i.test(svg))
  }
})
