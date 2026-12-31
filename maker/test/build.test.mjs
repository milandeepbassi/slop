import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createGzip} from 'node:zlib'
import {createGunzip} from 'node:zlib'
import {Readable} from 'node:stream'
import {build,goBack,latest,newBuild} from '../lib/build.mjs'
import {Codex} from '../lib/codex.mjs'
import {shimTarget,unpack} from '../lib/find.mjs'
import {gameStore} from '../lib/games.mjs'
import {site,splitCode} from '../lib/site.mjs'
import {plan,replyTo} from './replies.mjs'

const tools=(extra={})=>{
  const asked=[],saved=[]
  return {asked,saved,ask:async options=>{asked.push(options);return replyTo(options.text,options.schema)},
    test:async()=>({score:3,report:'No errors.',shots:['a.jpg']}),save:async game=>{saved.push(structuredClone(game))},...extra}
}

test('a big game is planned, built in steps and polished, and a bad step is thrown away',async()=>{
  const kit=tools(),game=await build(newBuild({id:'1',idea:'a tarot reading'}),kit)
  assert.equal(game.state,'ready')
  assert.deepEqual(game.versions.map(v=>v.name),['First version','A darker sky','Warmer cards','Playing it and polishing','Final polish'])
  assert.match(latest(game).source.code,/#07041a[^]+/)
  assert.match(latest(game).source.code,/#ffe2b0/)
  assert.doesNotMatch(latest(game).source.code,/nowhere|sparkle/)
  assert.equal(game.log.filter(line=>line.kind==='skipped').length,1)
  // Later steps see the pictures of the version they start from.
  assert.deepEqual(kit.asked.at(-1).images,['a.jpg'])
})

test('a request goes before the rest of the plan, and a finished game takes more',async()=>{
  const kit=tools(),game=newBuild({id:'1',idea:'a tarot reading'})
  game.requests.push('a gold table')
  await build(game,kit)
  assert.equal(game.versions[1].name,'a gold table')
  const before=game.versions.length
  game.requests.push('a gold table again')
  await build(game,{...kit,ask:async()=>({...latest(game).source,cover:[],edits:[{find:'const SPOTS',replace:'\nconst SPOTS'}],code:''})})
  assert.equal(game.versions.length,before+1)
  assert.equal(goBack(game).versions.length,before)
})

test('a limit pauses the game, and continuing picks up where it stopped',async()=>{
  const kit=tools(),game=newBuild({id:'1',idea:'a tarot reading'})
  let calls=0
  await build(game,{...kit,ask:async options=>{
    if(++calls===4)throw Object.assign(Error('Limit reached'),{code:'LIMIT'})
    return kit.ask(options)
  }})
  assert.deepEqual([game.state,game.problem.code,game.versions.length],['paused','LIMIT',1])
  const again=JSON.parse(JSON.stringify(game))
  await build(again,kit)
  assert.equal(again.state,'ready')
  assert.deepEqual(again.versions.map(v=>v.name).slice(0,2),['First version','A darker sky'])
})

test('a version that plays worse never replaces a clean one',async()=>{
  let n=0
  const kit=tools({test:async()=>++n===1 ? {score:3,report:'No errors.'} : {score:1,report:'Error after 3 seconds'}})
  const game=await build(newBuild({id:'1',idea:'a tarot reading',size:'quick'}),kit)
  assert.equal(game.state,'ready')
  assert.equal(game.versions.length,1)
})

test('stopping keeps what is there',async()=>{
  const controller=new AbortController(),kit=tools({signal:controller.signal})
  const game=await build(newBuild({id:'1',idea:'a tarot reading'}),{...kit,test:async()=>{controller.abort();return {score:3,report:''}}})
  assert.equal(game.state,'paused')
  assert.equal(game.problem,null)
})

test('Codex answers with JSON, without the person’s tools, and says when it is signed out',async t=>{
  const tool={program:process.execPath,before:[fileURLToPath(new URL('fake-codex.mjs',import.meta.url))]}
  const codex=new Codex({tool,cwd:tmpdir()})
  t.after(()=>codex.stop())
  assert.deepEqual(await codex.account(),{type:'chatgpt',plan:'plus'})
  const answer=await codex.ask({instructions:'x',text:'x',schema:{properties:{steps:{}}}})
  assert.deepEqual(answer,plan)
  const controller=new AbortController(),asking=codex.ask({instructions:'x',text:'x',schema:{properties:{steps:{}}},signal:controller.signal})
  controller.abort()
  await assert.rejects(asking,{code:'STOPPED'})
  const missing=new Codex({tool:{program:'no-such-codex',before:[]},cwd:tmpdir()})
  await assert.rejects(missing.account(),{code:'GONE'})
})

test('a script made by npm is seen through',{skip:process.platform==='win32' ? false : 'Windows paths'},()=>{
  assert.match(shimTarget('C:\\npm\\codex.cmd','"%_prog%"  "%dp0%\\node_modules\\@openai\\codex\\bin\\codex.js" %*'),/bin\\codex\.js$/)
})

test('unpacking saves only the files it is asked for, however the stream is cut',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'maker-'))
  const file=(name,body)=>{
    const head=Buffer.alloc(512)
    head.write(name)
    head.write(body.length.toString(8).padStart(11,'0'),124)
    head.write('0',156)
    return Buffer.concat([head,body,Buffer.alloc((512-body.length%512)%512)])
  }
  const big=Buffer.from(Array.from({length:100_000},(_,n)=>n%251))
  const tar=Buffer.concat([file('package/README.md',Buffer.from('no')),file('package/bin/codex',big),file('../evil',Buffer.from('no')),Buffer.alloc(1024)])
  const cut=function*() {for(let n=0;n<tar.length;n+=777)yield tar.subarray(n,n+777)}
  await unpack(Readable.from(cut()).pipe(createGzip()).pipe(createGunzip()),name=>name==='package/bin/codex' ? join(dir,'codex') : null)
  assert.deepEqual(await readFile(join(dir,'codex')),big)
  await assert.rejects(unpack(Readable.from([tar.subarray(0,3000)]),()=>join(dir,'part')),/incomplete/)
  await rm(dir,{recursive:true})
})

test('games survive a restart, and one that was being made comes back paused',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'maker-')),store=gameStore(dir)
  const game={...newBuild({id:store.newId(),idea:'x'}),state:'working'}
  await Promise.all([store.save(game),store.save({...game,idea:'y'})])
  const [found]=await store.all()
  assert.deepEqual([found.idea,found.state],['y','paused'])
  assert.throws(()=>store.folder('../x'))
  await rm(dir,{recursive:true})
})

test('a lost answer is retried under the same ID, and a refusal is not',async()=>{
  const source={title:'A',code:'é"\n'.repeat(6000)},ids=[]
  assert.equal(splitCode(source.code).join(''),source.code)
  let mode='lost',sent=null
  const slop=site('https://slop.test',async(url,{body})=>{
    const data=JSON.parse(body)
    assert.ok(Buffer.byteLength(body)<16_000)
    ids.push(data.made)
    if(data.parts && mode==='lost')throw Error('offline')
    return new Response(JSON.stringify(mode==='no' && data.parts ? {code:'MADE_LIMIT',error:'Later'} : {game:{id:data.made,title:'A'}}),{status:mode==='no' && data.parts ? 429 : 201})
  })
  const publish=()=>slop.publish({source,sent,remember:value=>{sent=value}},'s')
  await assert.rejects(publish(),{code:'OFFLINE'})
  mode='no'
  await assert.rejects(publish(),{code:'MADE_LIMIT'})
  assert.equal(new Set(ids).size,1)
  mode='yes'
  await publish()
  assert.equal(new Set(ids).size,2)
})
