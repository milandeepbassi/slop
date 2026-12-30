import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createArcade} from '../server/index.mjs'
import {tarot} from '../quality/fixtures/crafted.mjs'

const adminKey='k'.repeat(32)
async function arcade(t) {
  const objects=new Map(),sim={clock:Date.UTC(2028,0,1,12),runs:0}
  const app=createArcade({port:0,dataDir:':memory:',adminKey,generation:{
    env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1',SLOP_MONTHLY_USD:'250'},schedule:false,now:()=>sim.clock,
    makeProvider:()=>({prepare:()=>({maxMicros:500000,run:async()=>{sim.runs++;return {costMicros:150000,data:{...tarot,edits:[]}}}})}),
    assets:{put:async(k,s)=>objects.set(k,new TextEncoder().encode(s)),get:async k=>objects.get(k)}
  }})
  t.after(()=>app.close())
  const home='http://127.0.0.1:'+(await app.listen()).port
  async function call(path,{body,cookie,key,method=body?'POST':'GET'}={}) {
    const r=await fetch(home+'/api/'+path,{method,headers:{origin:home,'content-type':'application/json',...(cookie&&{cookie}),
      ...(key&&{authorization:'Bearer '+key})},body:body&&JSON.stringify(body)})
    return {status:r.status,data:await r.json(),cookie:r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')}
  }
  const {cookie}=await call('profile/claim',{body:{username:'space_fox'}})
  const id=(await call('generation',{body:{prompt:'A tarot game'},cookie})).data.id
  const reports=async()=>(await call('admin/queue',{key:adminKey})).data.reports
  return {call,cookie,id,reports,sim}
}

test('anyone can report a crash once per version, and the game stays up',async t=>{
  const {call,cookie,id,reports,sim}=await arcade(t)
  const error='Cannot read properties of undefined (reading \'name\') (line 12)'
  // Different visitors, no profile and no cookie.
  for(let i=0;i<3;i++) {
    const sent=await call('generation',{body:{crash:id,error}})
    assert.equal(sent.status,201)
    assert.deepEqual(sent.data,{ok:true})
    assert.equal(sent.cookie,'')
  }
  const [report,...more]=await reports()
  assert.equal(more.length,0)
  assert.deepEqual([report.gameId,report.title,report.reason,report.details],[id,tarot.title,'Game crashed',error+' · Version '+id])
  assert.equal((await call('games/'+id)).status,200)
  assert.equal(sim.runs,1)

  // A fix makes a new version, so the same crash there is news again.
  sim.clock+=2000
  assert.equal((await call('generation',{body:{prompt:'Fix it',improve:id},cookie})).status,201)
  // Someone still on the old version says nothing about the new one.
  const {version}=(await call('games/'+id+'/recipe')).data
  assert.notEqual(version,id)
  assert.equal((await call('generation',{body:{crash:id,error,version:id}})).status,201)
  assert.equal((await reports()).length,1)
  await call('generation',{body:{crash:id,error,version}})
  assert.equal((await reports()).length,2)
  await call('admin/reports/'+report.id+'/resolve',{body:{},key:adminKey})
  assert.equal((await reports()).length,1)

  // A crash report never uses up the same visitor's right to flag the game.
  assert.equal((await call('games/'+id+'/report',{body:{reason:'Inappropriate content'}})).data.quarantined,true)
  assert.equal((await call('generation',{body:{crash:id,error}})).status,404)
})

test('crash reports are checked and cannot flood the queue',async t=>{
  const {call,id,reports}=await arcade(t)
  for(const body of [{crash:id},{crash:id,error:' '},{crash:id,error:'x'.repeat(301)},{crash:id,error:7},{crash:id,error:'x',version:'old'},
    {crash:'rush',error:'x'},{crash:id,error:'x',prompt:'A game'},{crash:id,error:'x',improve:id}])
    assert.equal((await call('generation',{body})).status,400,JSON.stringify(body))
  assert.equal((await call('generation',{body:{crash:'ai-'+'0'.repeat(24),error:'x'}})).status,404)
  for(let i=0;i<8;i++)assert.equal((await call('generation',{body:{crash:id,error:'Bad step '+i}})).status,201)
  assert.equal((await reports()).length,5)
  let status
  for(let i=0;i<20 && status!==429;i++)({status}=await call('generation',{body:{crash:id,error:'x'}}))
  assert.equal(status,429)
})
