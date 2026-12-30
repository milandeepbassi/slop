import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {changeInstructions,craftGame,craftInstructions,craftPoster,craftSchema,describeCraft,newGameInstructions,prepareCode,sceneAPI,sourceCode,storedCraft,studioAPI} from '../server/gen/craft.mjs'
import {threeNames} from '../server/gen/three-names.mjs'
import {providerFor} from '../server/gen/providers.mjs'
import {playerBrief} from '../server/gen/player-idea.mjs'
import {generatedMetadata,generatedRecord} from '../server/validation.mjs'
import {catcher,shooter3d,tarot,tarot3d} from '../quality/fixtures/crafted.mjs'

const game='return {start(){},draw(){}}'

test('the longest player request fits the existing price ceiling',()=>{
  const env={SLOP_AI_ENABLED:'1',OPENAI_API_KEY:'local-test'}
  for(const provider of ['openai','anthropic','bedrock']) {
    const job=providerFor({...env,ANTHROPIC_API_KEY:'x',AWS_BEARER_TOKEN_BEDROCK:'x',SLOP_AI_PROVIDER:provider})
      .prepare({schema:craftSchema,brief:playerBrief('飛'.repeat(240)),instructions:newGameInstructions,effort:'low'})
    if(provider==='openai')assert.equal(job.maxMicros,32_768*8+12_000*40)
  }
  for(const name of [...studioAPI,...sceneAPI])assert.ok(craftInstructions.includes('S.'+name) || ['w','h'].includes(name),name)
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
  for(const bad of ['',null,'let x=','start()','const a=1','function start(){}','(function(){'+game+'})()',
    'import("x");'+game,'let $slopTick=0;'+game,'S.sprite("x");'+game,'window.foo=1;'+game,'fetch("/");'+game,
    'return {start(){undefinedThing()},draw(){}}','"use strict";with({}){}'+game,game+'}),alert(1),(function(){',' '.repeat(5),'x'.repeat(27_000)])
    assert.throws(()=>prepareCode(bad),TypeError,String(bad).slice(0,60))
  // Harmless differences in how the reply is laid out.
  prepareCode(game+';;\nfunction later(){}')
  for(const [view,args] of [['3d','S,THREE'],['2d','S']])
    for(const whole of [`function make(${args}){${game}}`,`(${args})=>{${game}}`,`(function(${args}){${game}});`]) {
      const made=Function('S','THREE',prepareCode(whole,view))({},{})
      assert.equal(typeof made.start,'function')
    }
  // The reason names the culprit, so it can be corrected.
  assert.throws(()=>prepareCode('foo();'+game),{fault:'undefined name',detail:'foo'})
  assert.throws(()=>prepareCode('let a=1\nlet b=;\n'+game),error=>error.fault==='syntax' && error.detail.includes('let b=;'))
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
  // Players lost two finished games to one odd colour each, so none of this may reject a game.
  for(const change of [{background:'red'},{accent:'url(#x)'},{category:'Tarot'},{input:'swipe'},{cover:[]},{cover:[{shape:'image'}]},{cover:null},{title:4},{description:null}]) {
    const game=craftGame({...tarot,...change})
    storedCraft(game)
    generatedRecord({id:'ai-'+'a'.repeat(24),...describeCraft(game)})
    assert.doesNotMatch(craftPoster(game),/NaN|undefined|url\(#x/)
    // Only our own checks write to storage, so stored games stay strict.
    assert.throws(()=>storedCraft({...tarot,...change}),TypeError)
  }
  const colours=['#FFF','#abcd','087b79','#123e49ee','teal',' rgb(300, 0,16)','rgba(1,2,3,.5)','lava',7]
  assert.deepEqual(colours.map(background=>craftGame({...tarot,background}).background),
    ['#ffffff','#aabbcc','#087b79','#123e49','#00897b','#ff0010','#010203','#1d1929','#1d1929'])
  const {code,...details}=craftGame(tarot)
  assert.deepEqual(storedCraft({...details,code,extra:'dropped'}),{...details,code})
})

test('covers draw every shape as self-contained artwork',()=>{
  const every=craftSchema.properties.cover.items.properties.shape.enum
    .map((shape,i)=>({shape,x:50,y:10+i*18,w:20,h:15,angle:i*20,color:'#ff8800'}))
  for(const recipe of [craftGame(tarot),craftGame(catcher),craftGame({...tarot,cover:every}),craftGame({...tarot3d,cover:every})])for(const wide of [false,true]) {
    const svg=craftPoster(recipe,wide)
    assert.match(svg,wide?/width="1200" height="630"/:/width="720" height="1080"/)
    assert.ok(!/href|<script|<style|<text|<image|<foreignObject|NaN|Infinity|undefined|url\((?!#g\d+\))/i.test(svg))
  }
})

test('3D code may use the scene and three.js, and only names the frame really has',async()=>{
  const use=line=>line+';'+game
  for(const line of ['S.mesh("ball",[1])','S.card("a","b")','new THREE.Vector3()','const {Color}=THREE']) {
    prepareCode(use(line),'3d')
    assert.throws(()=>prepareCode(use(line)),TypeError,line)
  }
  for(const line of ['new THREE.OrbitControls()','new THREE.TextureLoader()','new THREE.WebGLRenderer()','S.sprite()'])
    assert.throws(()=>prepareCode(use(line),'3d'),TypeError,line)
  assert.throws(()=>prepareCode(game,'4d'),TypeError)
  // The vendored file is a classic script that sets one global.
  const library=await readFile(new URL('../public/games/studio/three.js',import.meta.url),'utf8')
  const THREE=new Function(library+';return THREE')()
  assert.equal(THREE.REVISION,'180')
  assert.deepEqual([...threeNames].filter(name=>!(name in THREE)),[])
})

test('the view decides how a game is stored, listed and changed',()=>{
  for(const [data,view,render] of [[tarot3d,'3d','webgl'],[shooter3d,'3d','webgl'],[tarot,'2d'],[{...tarot,view:undefined},undefined]]) {
    const craft=craftGame(data)
    assert.equal(craft.view,view)
    assert.deepEqual(storedCraft(JSON.parse(JSON.stringify(craft))),craft)
    assert.deepEqual(craftGame({...craft,code:sourceCode(craft.code)}),craft)
    const meta={id:'ai-'+'a'.repeat(24),...describeCraft(craft)},version='ai-'+'b'.repeat(24),remixOf='ai-'+'c'.repeat(24)
    for(const links of [{},{version},{remixOf},{version,remixOf}]) {
      const listed=generatedMetadata(generatedRecord({...meta,...links}))
      assert.deepEqual([listed.render,listed.version,listed.remixOf],[render,links.version,links.remixOf])
    }
    assert.throws(()=>generatedRecord({...meta,render:'canvas'}))
  }
  assert.throws(()=>craftGame({...tarot,view:'vr'}),TypeError)
  for(const text of Object.values(changeInstructions))assert.match(text,/rebuild it in 3D/)
})
