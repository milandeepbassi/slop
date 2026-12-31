import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createArcade} from '../server/index.mjs'
import {orderStore} from '../server/orders.mjs'

const uuid=n=>'00000000-0000-4000-8000-'+n.toString(16).padStart(12,'0'),game='ai-'+'a'.repeat(24)

async function shop(t) {
  const app=createArcade({port:0,dataDir:':memory:'}),clock={now:Date.now()}
  const {port}=await app.listen()
  t.after(()=>app.close())
  return {clock,port,...orderStore(app.store.generationDb,{now:()=>clock.now})}
}

test('a game started on a phone is made and published by the computer',async t=>{
  const {look,order,report,clock}=await shop(t),me='space_fox',pc=uuid(100)
  assert.deepEqual(await look(me),{computer:null,orders:[]})
  assert.deepEqual(await report(me,{id:pc,able:true,take:1}),{orders:[]})
  assert.deepEqual((await look(me)).computer,{awake:true,able:true})
  await order(me,{id:uuid(1),idea:'A lighthouse'})
  await order(me,{id:uuid(1),idea:'A lighthouse'})
  await order(me,{id:uuid(2),idea:'A tent'})
  // Nothing is taken while there is no room, and each order goes to one computer.
  assert.deepEqual((await report(me,{id:pc,able:true,take:0})).orders,[])
  assert.deepEqual((await report(me,{id:pc,able:true,take:1})).orders.map(o=>[o.id,o.state]),[[uuid(1),'making']])
  assert.deepEqual((await report(me,{id:uuid(101),able:true,take:2})).orders.map(o=>o.id),[uuid(2)])
  await assert.rejects(order(me,{id:uuid(1),publish:true}),{code:'NOT_READY'})
  const said=extra=>report(me,{id:pc,able:true,take:0,games:[{id:uuid(1),state:'ready',title:'Lantern',screens:'desktop',...extra}]})
  await said()
  assert.equal((await look(me)).orders.find(o=>o.id===uuid(1)).screens,'desktop')
  await order(me,{id:uuid(1),publish:true})
  assert.equal((await said()).orders[0].state,'publish')
  assert.equal((await said({tried:true,note:'Five games an hour'})).orders[0].state,'ready')
  assert.equal((await look(me)).orders.find(o=>o.id===uuid(1)).note,'Five games an hour')
  await order(me,{id:uuid(1),publish:true})
  await said({state:'published',game})
  assert.equal((await look(me)).orders.find(o=>o.id===uuid(1)).game,game)
  clock.now+=100_000
  assert.equal((await look(me)).computer.awake,false)
  await report(me,{id:pc,off:true})
  await report(me,{id:uuid(101),off:true})
  assert.equal((await look(me)).computer,null)
})

test('orders belong to one player, have a limit and can be taken back',async t=>{
  const {look,order,report}=await shop(t),pc=uuid(100)
  for(let n=1;n<=5;n++)await order('space_fox',{id:uuid(n),idea:'Idea'})
  await assert.rejects(order('space_fox',{id:uuid(6),idea:'Idea'}),{code:'ORDERS_WAITING'})
  await order('moon_cat',{id:uuid(1),drop:true})
  assert.deepEqual((await report('moon_cat',{id:pc,able:true,take:2})).orders,[])
  assert.equal((await look('space_fox')).orders.length,5)
  assert.equal((await order('space_fox',{id:uuid(1),drop:true})).orders.length,4)
  await report('space_fox',{id:pc,able:true,take:2})
  await report('space_fox',{id:pc,able:true,take:0,gone:[uuid(2)]})
  assert.equal((await look('space_fox')).orders.length,3)
  for(const bad of [{id:'x',idea:'A'},{id:uuid(9),idea:'A',size:'big'},{id:uuid(9)},{id:uuid(9),publish:true,drop:true}])
    await assert.rejects(order('space_fox',bad))
  await assert.rejects(report('space_fox',{id:pc,able:true,games:[{id:uuid(3),state:'publish'}]}))
})

test('only a signed-in player can use it',async t=>{
  const {port}=await shop(t)
  for(const data of [{orders:true},{order:{id:uuid(1),drop:true}},{computer:{id:uuid(100)}}]) {
    const answer=await fetch('http://127.0.0.1:'+port+'/api/generation',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)})
    assert.notEqual(answer.status,201)
  }
})
