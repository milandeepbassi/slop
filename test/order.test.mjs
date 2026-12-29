import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Journey } from '../src/order.js'
import { families, mixGame, mixID, parseMix } from '../mix/index.mjs'
import { buildRecipe } from '../mix/build.mjs'
import { routeFrom, swipeDirection, advanceWheel } from '../src/model.js'
import catalog from '../public/catalog.json' with {type:'json'}

test('the first eight stay curated, the feed continues and backtracking is exact',()=>{
  const order=new Journey(235)
  const names = new Set(catalog.map(g=>g.id))
  const visited = [], fresh = new Set()
  let game=catalog[0].id, sequence
  for(let n=0;n<3500;n++){
    const panel=order.seek(catalog,game)
    const [prev,now,next] = panel.ids
    assert.equal(now,game)
    if(n>0) assert.equal(prev,visited.at(-1))
    if(n<8) assert.equal(game,catalog[n].id)
    if(n===8) assert.ok(parseMix(game))
    assert.equal(new Set(panel.ids).size,panel.ids.length)
    if(n<180) names.delete(game)
    if(parseMix(game)){
      assert.ok(!fresh.has(game))
      fresh.add(game)
    }
    assert.ok(panel.warm.length>=2)
    assert.ok(order.ahead.length<=110 && order.past.length<=80)
    visited.push(game);game=next;sequence=panel
  }
  assert.deepEqual([...names],[])
  assert.ok(fresh.size>1150)
  for(let i=0;i<65;i++){
    const now=visited.pop()
    assert.equal(sequence.ids[1],now)
    sequence=order.seek(catalog,sequence.ids[0])
    assert.equal(sequence.ids[1],visited.at(-1))
    assert.equal(sequence.ids[2],now)
  }
  for(let i=0;i<1000;i++){
    sequence=order.seek(catalog,sequence.ids[0])
    assert.ok(sequence.ids.length>=6)
    assert.ok(order.ahead.length<=110 && order.past.length<=80)
  }
})

test('removing an approved game purges history and the queue',()=>{
  const feed=new Journey(888)
  const newcomer={id:'community-test'}
  const games=[newcomer,...catalog]
  feed.seek(catalog,'rush')
  let v=feed.seek(games,'rush')
  assert.ok(v.ids.includes(newcomer.id))
  v=feed.seek(games,newcomer.id)
  assert.equal(v.ids[1],newcomer.id)
  v=feed.seek(catalog,'rush')
  assert.ok(![...feed.past,...feed.pool,...feed.ahead].includes(newcomer.id))
})

test('each generator has three modes and stable, portable game recipes',()=>{
  for(const family of families){
    const names=new Set(), covers=new Set(), specs=new Set()
    for(let i=0;i<256;i++){
      const seed = i===1?4294967295:(Math.imul(i,16777619)>>>0)
      const id = mixID(family,seed)
      assert.deepEqual(parseMix(id),{family,seed})
      const g=mixGame(id)
      const a=JSON.stringify(buildRecipe(id))
      assert.equal(a,JSON.stringify(buildRecipe(id)))
      assert.ok(a.length>16 && a.length<70000,family)
      assert.equal(g.source,'mix')
      assert.ok(g.title && g.controls && g.action && g.description)
      assert.match(g.color,/^#[0-9a-f]{6}$/i)
      names.add(g.title)
      covers.add(g.cover)
      specs.add(a)
    }
    assert.equal(covers.size,3,family)
    assert.ok(names.size>60,family)
    assert.equal(specs.size,256,family)
  }
  for(const input of ['mix-glide-bad','mix-nosuch-00000000','mix-prototype-00000000','mix-arc-fffffffff']) {
    assert.equal(parseMix(input),null)
    assert.throws(()=>buildRecipe(input))
  }
})

test('share links reject ambiguous scores and scrolling has hysteresis',()=>{
  for(const value of ['-1','2.0','3.1','12&beat=13','NaN','1e5','0009','1000000000000']) {
    assert.equal(routeFrom('/g/rush','?beat='+value).target,0)
  }
  assert.equal(routeFrom('/g/rush','?beat=101').target,101)
  assert.equal(swipeDirection(35,35,780),0)
  assert.equal(swipeDirection(-80,88,780),1)
  assert.equal(swipeDirection(90,500,780),0)
  const state={last:-1000,total:0,until:0,consumed:false}
  assert.equal(advanceWheel(state,50,0),1)
  assert.equal(advanceWheel(state,90,30),0)
  assert.equal(advanceWheel(state,-80,350),-1)
})
