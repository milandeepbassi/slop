import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createArcade} from '../server/index.mjs'

const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),pc=uuid(1),game=uuid(2)
const brief={id:game,title:'Lantern Keeper',state:'working',problem:false,changed:5}
const body={title:'Lantern Keeper',state:'working',doing:'Writing',lines:[{kind:'you',text:'A lighthouse',at:1},{kind:'step',text:'First version',at:2}],requests:[],made:false}

async function arcade(t) {
  const app=createArcade({port:0,dataDir:':memory:'}),{port}=await app.listen()
  t.after(()=>app.close())
  const call=async(data,cookie='',path='/generation')=>{
    const response=await fetch('http://127.0.0.1:'+port+'/api'+path,{method:'POST',headers:{'content-type':'application/json',cookie},body:JSON.stringify(data)})
    return {status:response.status,cookie:response.headers.getSetCookie().map(c=>c.split(';')[0]).join('; '),...await response.json()}
  }
  const claim=async username=>(await call({username},'','/profile/claim')).cookie
  const age=ms=>app.store.generationDb.prepare('UPDATE maker_computers SET seen_ms=seen_ms-?').bind(ms).run()
  return {call,claim,age,app}
}

test('a phone reads a chat that the computer sends only while it is open, and answers it',async t=>{
  const {call,claim}=await arcade(t),me=await claim('space_fox'),other=await claim('moon_cat')
  const desk=(news={},cookie=me)=>call({desk:{id:pc,...news}},cookie),chat=(what={},cookie=me)=>call({chat:{id:game,...what}},cookie)
  assert.deepEqual((await desk({chats:[brief]})).watching,[])
  await call({computer:{id:pc,able:true}},me)
  assert.deepEqual((await call({orders:true},me)).chats.map(({id,title,state})=>[id,title,state]),[[game,'Lantern Keeper','working']])
  assert.deepEqual((await call({orders:true},other)).chats,[])
  assert.equal((await chat({},other)).code,'CHAT_GONE')
  assert.equal((await chat({},'')).status,401)

  const opened=await chat()
  assert.deepEqual([opened.body,opened.awake,opened.title],[null,true,'Lantern Keeper'])
  const heard=await desk()
  assert.deepEqual([heard.look,heard.watching],[true,[game]])
  await desk({chat:{id:game,body}})
  const read=await chat({stamp:opened.stamp})
  assert.equal(read.body.lines[1].text,'First version')
  assert.equal('body' in await chat({stamp:read.stamp}),false)
  // Another player's computer cannot write in it.
  await desk({chat:{id:game,body:{...body,title:'Stolen'}}},other)
  assert.equal((await chat()).body.title,'Lantern Keeper')

  // Something new ends the app's wait at once.
  const started=Date.now(),wait=desk({told:{look:true,watching:[game],asks:[]}})
  const said={ask:{id:uuid(9),kind:'say',text:'Add a storm'}}
  assert.deepEqual((await chat(said)).asks.map(({text,error})=>[text,error]),[['Add a storm',null]])
  assert.equal((await chat(said)).asks.length,1)
  const {asks}=await wait
  assert.deepEqual(asks,[{id:uuid(9),chat:game,kind:'say',text:'Add a storm'}])
  assert.ok(Date.now()-started<6000)
  await desk({done:[{id:uuid(9),error:'ChatGPT isn’t connected.'}]})
  assert.equal((await chat()).asks[0].error,'ChatGPT isn’t connected.')
  await chat({ask:{id:uuid(10),kind:'stop'}})
  assert.deepEqual((await desk()).asks.map(({kind})=>kind),['stop'])
  await desk({done:[{id:uuid(10)}]})
  assert.deepEqual((await chat()).asks,[])
})

test('messages wait for a sleeping computer, and old presses of Stop do not',async t=>{
  const {call,claim,age,app}=await arcade(t),me=await claim('space_fox'),chat=what=>call({chat:{id:game,...what}},me)
  await call({computer:{id:pc,able:true}},me)
  await call({desk:{id:pc,chats:[brief]}},me)
  await age(200_000)
  const asked=await chat({ask:{id:uuid(9),kind:'say',text:'Add a storm'}})
  assert.equal(asked.awake,false)
  assert.deepEqual((await chat({drop:uuid(9)})).asks,[])
  for(let n=10;n<20;n++)assert.equal((await chat({ask:{id:uuid(n),kind:'say',text:'More '+n}})).status,201)
  assert.equal((await chat({ask:{id:uuid(20),kind:'say',text:'Too many'}})).code,'ASKS_WAITING')
  assert.equal((await call({desk:{id:pc}},me)).asks.length,10)
  await chat({drop:uuid(19)})
  await chat({ask:{id:uuid(21),kind:'stop'}})
  await app.store.generationDb.prepare('UPDATE maker_asks SET made_ms=made_ms-200000').run()
  assert.deepEqual((await call({desk:{id:pc}},me)).asks.map(({kind})=>kind),Array(9).fill('say'))
  // A game that is deleted there, and switching the phone off, leave nothing here.
  await call({desk:{id:pc,chats:[]}},me)
  assert.equal((await chat()).code,'CHAT_GONE')
  assert.equal((await call({desk:{id:pc}},me)).asks.length,0)
  await call({desk:{id:pc,chats:[brief]}},me)
  await call({computer:{id:pc,off:true}},me)
  assert.equal((await call({orders:true},me)).chats.length,0)
  assert.equal((await call({desk:{id:pc,chats:[{...brief,state:'odd'}]}},me)).status,400)
})
