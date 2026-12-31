import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Journey,addShown,nextOpening,openingGame,savedOpening } from '../src/order.js'
import { families, mixGame, mixID, parseMix } from '../mix/index.mjs'
import { buildRecipe } from '../mix/build.mjs'
import { launchRoute, routeFrom, swipeDirection, advanceWheel } from '../src/model.js'
import catalog from '../public/catalog.json' with {type:'json'}

test('the first eight stay curated, the feed continues and backtracking is exact',()=>{
  const order=new Journey(235)
  const names = new Set(catalog.map(g=>g.id))
  const visited = []
  let game=catalog[0].id, sequence
  for(let n=0;n<3500;n++){
    const panel=order.seek(catalog,game)
    const [prev,now,next] = panel.ids
    assert.equal(now,game)
    if(n>0) assert.equal(prev,visited.at(-1))
    if(n<8) assert.equal(game,catalog[n].id)
    assert.equal(new Set(panel.ids).size,panel.ids.length)
    if(n<180) names.delete(game)
    assert.ok(panel.ids.every(id=>!parseMix(id)))
    assert.ok(!visited.slice(-3).includes(game))
    assert.ok(order.ahead.length<=110 && order.past.length<=80)
    visited.push(game);game=next;sequence=panel
  }
  assert.deepEqual([...names],[])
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

test('a large catalogue leads with a showcase, visits every title and stays finite',()=>{
  const expanded=Array.from({length:1000},(_,i)=>({
    id:'fest-fixture-'+i, category:'Genre '+(i%19), input:i%2?'point':'hold',
    ...(i<15 ? {spotlight:i+1} : i<175 ? {render:'webgl'} : {featured:i<300}),
  }))
  expanded.push({...catalog[1],id:'friend',turns:true},{...catalog[2],id:'local',turns:true})
  const items=[...catalog,...expanded]
  for(let seed=0;seed<6;seed++){
    const j=new Journey(seed)
    j.seek(catalog,'rush')
    let next='rush'
    const played=new Set()
    for(let n=0;n<items.length;n++){
      assert.ok(!played.has(next),'a game repeated before the full pass')
      played.add(next)
      const panel=j.seek(items,next)
      assert.equal(panel.ids[1],next)
      assert.ok(panel.ids.every(key=>!parseMix(key)))
      next=panel.ids[2]
      if(!n)assert.ok(items.find(g=>g.id===next)?.spotlight<=6)
      if(n===10)assert.ok(items.some(g=>g.turns && played.has(g.id)))
    }
    assert.equal(played.size,items.length)
  }
})

test('spotlight games rotate on return and keep a stable first card through hydration',()=>{
  const head=Array.from({length:6},(_,i)=>({
    id:'fest-test-'+(i+10),spotlight:i+1,opening:true,render:'webgl'
  }))
  const first=[...catalog,...head]
  const seen=[]
  for(let i=0;i<head.length+2;i++){
    const next=openingGame(first,seen,[])
    assert.equal(next,head[i%head.length].id)
    seen.unshift(next)
  }
  assert.equal(openingGame(first,[],[head[0].id]),head[1].id)
  assert.equal(openingGame(catalog,[],[]),catalog[0].id)
  const j=new Journey(93)
  const here=head[0].id
  assert.equal(j.seek(first,here).ids[1],here)
  const full=[...catalog,...head.map(({opening,...g})=>g),{id:'fest-test-99'}]
  const panel=j.seek(full,here)
  assert.equal(panel.ids[1],here)
  assert.ok(head.some(game=>game.id===panel.ids[2]))
  const pass=new Set([here])
  let id=panel.ids[2]
  for(let i=1;i<full.length;i++){
    assert.ok(!pass.has(id))
    pass.add(id)
    id=j.seek(full,id).ids[2]
  }
  assert.equal(pass.size,full.length)
})

test('only an unambiguous match link opens a seat and overrides any score',()=>{
  const id='d'.repeat(32)
  assert.equal(routeFrom('/g/putt','?match='+id+'&beat=123').invite,id)
  assert.equal(routeFrom('/g/putt','?match='+id+'&beat=123').target,0)
  for(const value of ['abc',id+'f',id+'&match='+id,'z'.repeat(32)])assert.equal(routeFrom('/g/putt','?match='+value).invite,'')
  assert.equal(routeFrom('/explore','?match='+id).invite,'')
  assert.deepEqual([routeFrom('/explore','?player=space_fox')].map(r=>[r.page,r.player]),[['player','space_fox']])
  for(const value of ['','ab','Space','___','a b c','fox&player=owl'])assert.equal(routeFrom('/explore','?player='+value).page,'explore')
  assert.equal(routeFrom('/me','?player=space_fox').player,'')
})

test('an iPhone Home Screen app only stays on its last game for a short break',()=>{
  const now=1e12, minute=60*1000
  const open=(path,query,app,left)=>launchRoute(routeFrom(path,query),app,left,now).id
  assert.equal(open('/g/putt','',true,0),undefined)
  assert.equal(open('/g/putt','',true,now-16*minute),undefined)
  assert.equal(open('/g/putt','',true,now-2*minute),'putt')
  assert.equal(open('/g/putt','',false,0),'putt')
  assert.equal(open('/g/putt','?beat=12',true,0),'putt')
  assert.equal(open('/g/putt','?match='+'d'.repeat(32),true,0),'putt')
  assert.equal(launchRoute(routeFrom('/me'),true,0,now).page,'me')
})

test('each visit opens on a new game and leaves out what was shown before',()=>{
  const games=Array.from({length:400},(_,i)=>({id:'fest-new-'+i,render:'webgl',category:'Genre '+(i%19),
    url:'/games/fest-new-'+i+'/index.html',art:'/games/fest-new-'+i+'/cover.webp',...(i<20?{spotlight:i+1}:{})}))
  let shown=[]
  const opened=new Set(), cards=new Set()
  for(let visit=0;visit<30;visit++){
    const start=savedOpening(nextOpening(games,shown))
    assert.ok(start.opening)
    opened.add(start.id)
    const j=new Journey(visit), before=shown
    let id=start.id
    j.seek([...catalog,start],id,[],undefined,before)
    for(let n=0;n<8;n++){
      cards.add(id)
      shown=addShown(shown,id)
      j.seek(games,id,[],undefined,before)
      id=j.ahead[0]
    }
  }
  assert.equal(opened.size,30)
  assert.ok(cards.size>=200,'only '+cards.size+' different games')
  assert.equal(nextOpening(games.slice(0,1),['fest-new-0']).id,'fest-new-0')
  assert.equal(nextOpening(catalog,[]),null)
  for(const bad of [null,{},{...games[0],url:'https://example.com/'},{...games[0],id:'../x'}])assert.equal(savedOpening(bad),null)
  assert.equal(addShown(Array.from({length:400},(_,i)=>'g'+i),'new').length,300)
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
