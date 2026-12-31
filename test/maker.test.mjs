import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createArcade} from '../server/index.mjs'
import {sourceCode} from '../server/gen/craft.mjs'
import {tarot3d} from '../quality/fixtures/crafted.mjs'

const id=n=>'ai-'+n.toString(16).padStart(24,'0')
const {code:raw,...details}=tarot3d,code=raw.trim()
// Harmless filler that makes a game as long as Slop Maker's big ones.
const long=n=>code+'\n'+Array.from({length:Math.ceil((n-code.length)/60)},(_,i)=>`// ${String(i).padStart(56,'.')}`).join('\n')

async function arcade(t) {
  const objects=new Map()
  const app=createArcade({port:0,dataDir:':memory:',generation:{schedule:false,env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1'},
    makeProvider:()=>({prepare(){throw Error('Slop Maker games never ask an AI here')}}),
    assets:{async put(k,v){assert.ok(!objects.has(k),'overwrote '+k);objects.set(k,new TextEncoder().encode(v))},async get(k){return objects.get(k) ?? null}}}})
  const {port}=await app.listen()
  t.after(()=>app.close())
  async function call(data,cookie='',path='/generation') {
    const response=await fetch('http://127.0.0.1:'+port+'/api'+path,{method:data?'POST':'GET',headers:{'content-type':'application/json',cookie},body:data && JSON.stringify(data)})
    return {status:response.status,cookie:response.headers.getSetCookie().map(c=>c.split(';')[0]).join('; '),...await response.json()}
  }
  const claim=async username=>(await call({username},'','/profile/claim')).cookie
  async function send(made,source,cookie,extra={}) {
    const size=8000,parts=Math.ceil(source.length/size)
    for(let part=0;part<parts;part++) {
      const sent=await call({made,part,text:source.slice(part*size,(part+1)*size)},cookie)
      if(sent.status!==201)return sent
    }
    return call({made,parts,...details,...extra},cookie)
  }
  return {call,claim,send,objects}
}

test('a player connects Slop Maker by allowing the code it shows, once',async t=>{
  const {call,claim}=await arcade(t),owner=await claim('space_fox'),other=await claim('moon_cat')
  const {code,secret}=await call({link:true})
  assert.match(code,/^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/)
  assert.equal((await call({connect:secret})).waiting,true)
  assert.equal((await call({allow:code})).status,401)
  assert.equal((await call({allow:'AAAA-2222'},owner)).code,'BAD_LINK')
  assert.equal((await call({allow:code.toLowerCase().replace('-',' ')},owner)).ok,true)
  // Nobody else can take it over, and the code that people see opens nothing.
  assert.equal((await call({allow:code},other)).code,'BAD_LINK')
  assert.equal((await call({connect:code})).code,'BAD_LINK')
  const app=await call({connect:secret})
  assert.equal(app.username,'space_fox')
  assert.deepEqual((await call(null,'slop_profile='+app.session,'/profile')).profile,{username:'space_fox'})
  assert.equal((await call({connect:secret})).code,'BAD_LINK')
  // A new sign-in code signs every other device out, the app included.
  await call({},owner,'/profile/rotate')
  assert.equal((await call(null,'slop_profile='+app.session,'/profile')).profile,null)
})

test('a long game is published under its maker and can be replaced',async t=>{
  const {call,claim,send}=await arcade(t),owner=await claim('space_fox'),other=await claim('moon_cat')
  const source=long(50_000)
  assert.equal((await send(id(1),source,'')).status,401)
  const out=await send(id(1),source,owner)
  assert.equal(out.status,201,JSON.stringify(out))
  assert.equal(out.game.owner,'space_fox')
  assert.equal(sourceCode((await call(null,'','/games/'+id(1)+'/recipe')).recipe.code),source)
  // A repeated request does not make a second game.
  assert.equal((await send(id(1),source,owner)).id,id(1))
  assert.equal((await send(id(2),code,other,{replaces:id(1)})).code,'NOT_OWNER')
  const next=await send(id(3),code+'\n// two',owner,{replaces:id(1),title:'Ignored'})
  assert.equal(next.id,id(1),JSON.stringify(next))
  assert.equal(next.game.title,out.game.title)
  assert.equal((await call(null,'','/games/'+id(1)+'/recipe')).version,id(3))
  assert.equal((await call({undo:id(1)},owner)).status,201)
  assert.equal(sourceCode((await call(null,'','/games/'+id(1)+'/recipe')).recipe.code),source)
  assert.equal((await call({prompt:'Add a dragon',improve:id(1)},owner)).code,'TOO_BIG')
})

test('broken, partial and stolen uploads are refused',async t=>{
  const {call,claim,send}=await arcade(t),owner=await claim('space_fox'),other=await claim('moon_cat')
  assert.equal((await send(id(1),'return {start(){},draw(){fetch("/api")}}',owner)).code,'BAD_GAME')
  assert.equal((await send(id(2),long(61_000),owner)).code,'BAD_GAME')
  assert.equal((await call({made:id(3),parts:1,...details},owner)).code,'INCOMPLETE')
  assert.equal((await call({made:id(4),part:0,text:code},owner)).status,201)
  assert.equal((await call({made:id(4),parts:1,...details},other)).code,'INCOMPLETE')
  assert.equal((await call({made:id(4),part:0,text:'other'},owner)).status,503)
})

test('one player can publish five new games an hour',async t=>{
  const {call,claim,send}=await arcade(t),owner=await claim('space_fox')
  for(let n=1;n<=5;n++)assert.equal((await send(id(n),code,owner)).status,201)
  assert.equal((await send(id(6),code,owner)).code,'MADE_LIMIT')
  assert.equal((await send(id(7),code,owner,{replaces:id(1)})).status,201)
  const {week}=await call(null)
  assert.ok(week.limitMicros-week.remainingMicros<=6)
})
