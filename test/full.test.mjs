import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createArcade} from '../server/index.mjs'
import {kinds,validPath} from '../host/files.mjs'
import {fullHost,sharedFiles} from '../quality/fixtures/full-host.mjs'
import {uploadLimits} from '../server/gen/full.mjs'

const id=n=>'ai-'+n.toString(16).padStart(24,'0')
const sha=body=>createHash('sha256').update(body).digest('hex')
const jpeg=Buffer.concat([Buffer.from([0xff,0xd8]),Buffer.alloc(30_000,7),Buffer.from([0xff,0xd9])])
const game={'index.html':'<script src="slop.js"></script><script type="module" src="game.js"></script>','game.js':'Slop.ready()','music.mp3':'0123456789','slop-cover.jpg':jpeg,'slop-clip.jpg':jpeg}
const about={title:'Pilot School',description:'Fly a mech.',controls:'Mouse to look, W A S D to move.',category:'Action',accent:'#ffaa33',screens:'desktop'}

async function arcade(t) {
  const files=sharedFiles()
  let app
  const host=await fullHost({bucket:files.bucket,db:()=>app.store.generationDb,site:'https://slop.test'})
  app=createArcade({port:0,dataDir:':memory:',generation:{schedule:false,env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1'},
    makeProvider:()=>({prepare(){throw Error('Full games never ask an AI here')}}),assets:files.assets}})
  const {port}=await app.listen()
  t.after(()=>{host.close();return app.close()})
  const at=path=>fetch('http://127.0.0.1:'+port+'/api'+path)
  async function call(data,cookie='',path='/generation') {
    const response=await fetch('http://127.0.0.1:'+port+'/api'+path,{method:data ? 'POST' : 'GET',headers:{'content-type':'application/json',cookie},body:data && JSON.stringify(data)})
    return {status:response.status,cookie:response.headers.getSetCookie().map(c=>c.split(';')[0]).join('; '),...await response.json()}
  }
  const put=async(path,ticket,body)=>{const r=await fetch(host.origin+'/up/'+path,{method:'PUT',headers:{authorization:'Bearer '+ticket},body});return {status:r.status,...await r.json()}}
  async function upload(made,files,ticket) {
    const list=Object.entries(files).map(([path,body])=>({path,hash:sha(body),size:Buffer.byteLength(body)}))
    const {missing,...said}=await put(made+'/files.json',ticket,JSON.stringify(list))
    if(!missing)return said
    for(const hash of missing)await put(made+'/'+hash,ticket,Object.values(files).find(body=>sha(body)===hash))
    return {...await put(made+'/done',ticket,''),missing}
  }
  return {call,at,put,upload,host,held:files.held,claim:async username=>(await call({username},'','/profile/claim')).cookie}
}

test('a full game is uploaded, listed, played, replaced and hidden',async t=>{
  const {call,at,upload,host,claim}=await arcade(t),owner=await claim('space_fox'),other=await claim('moon_cat')
  assert.equal((await call({made:id(1),files:true})).status,401)
  assert.equal((await call({made:id(1),full:about},owner)).code,'INCOMPLETE')
  const {ticket,host:where}=await call({made:id(1),files:true},owner)
  assert.equal(where,host.origin)
  assert.equal((await call({made:id(1),files:true},other)).status,400)
  assert.equal((await upload(id(1),game,ticket)).done,true)
  const play=(path,version=1,options)=>fetch(host.origin+'/g/'+id(1)+'/'+id(version)+'/'+path,options)
  assert.equal((await play('')).status,404,'nobody can open it before it is listed')
  assert.equal((await call({made:id(1),full:about},other)).code,'INCOMPLETE','nobody else can list it')
  const out=await call({made:id(1),full:about},owner)
  assert.equal(out.status,201,JSON.stringify(out))
  assert.deepEqual([out.game.owner,out.game.screens,out.game.url],['space_fox','desktop',host.origin+'/g/'+id(1)+'/'+id(1)+'/'])
  const page=await play('')
  assert.equal(await page.text(),game['index.html'])
  assert.match(page.headers.get('content-security-policy'),/frame-ancestors https:\/\/slop\.test; .*sandbox allow-scripts allow-pointer-lock$/)
  assert.match(await (await play('slop.js')).text(),/window\.Slop=/)
  assert.match(await (await play('clip')).text(),/slop-clip\.jpg/)
  const piece=await play('music.mp3',1,{headers:{range:'bytes=2-4'}})
  assert.deepEqual([piece.status,piece.headers.get('content-range'),await piece.text()],[206,'bytes 2-4/10','234'])
  assert.equal((await play('files.json')).status,404)
  const cover=await at('/games/'+id(1)+'/poster.svg')
  assert.equal(cover.headers.get('content-type'),'image/jpeg')
  assert.deepEqual(Buffer.from(await cover.arrayBuffer()),jpeg)
  // Only what changed is sent for a new version, which takes over the address.
  const next=(await call({made:id(2),files:true},owner)).ticket
  assert.deepEqual((await upload(id(2),{...game,'game.js':'Slop.ready() // 2'},next)).missing,[sha('Slop.ready() // 2')])
  assert.equal((await call({made:id(2),full:{...about,screens:'both'},replaces:id(1)},other)).code,'NOT_OWNER')
  const update=await call({made:id(2),full:{...about,screens:'both'},replaces:id(1)},owner)
  assert.deepEqual([update.id,update.game.screens,update.game.url.split('/')[5]],[id(1),'both',id(2)],JSON.stringify(update))
  assert.match(await (await play('game.js',2)).text(),/\/\/ 2/)
  assert.equal((await call({screens:id(1),to:'desktop'},other)).code,'NOT_OWNER')
  assert.equal((await call({screens:id(1),to:'desktop'},owner)).game.screens,'desktop')
  assert.equal((await call({prompt:'Add a dragon',improve:id(1)},owner)).status,404)
  // One report takes it down everywhere.
  await call({reason:'Other',details:'Bad'},other,'/games/'+id(1)+'/report')
  t.mock.timers.enable({apis:['Date'],now:Date.now()+61_000})
  assert.equal((await play('',2)).status,404)
})

test('what could break the host or cost too much is refused',async t=>{
  const {call,put,upload,claim,held}=await arcade(t),owner=await claim('space_fox')
  const {ticket}=await call({made:id(1),files:true},owner)
  assert.equal((await put(id(1)+'/files.json','x'.repeat(43),'[]')).status,401)
  assert.equal((await put(id(2)+'/files.json',ticket,'[]')).status,401,'a ticket is for one game')
  for(const [name,body] of [['../a.js','1'],['a.exe','1'],['slop.js','1'],['A.png','1'],['new/a.png','1']])assert.equal((await upload(id(1),{...game,[name]:body},ticket)).status,400,name)
  const {['slop-clip.jpg']:_,...bare}=game
  assert.equal((await upload(id(1),bare,ticket)).status,400)
  const list=Object.entries(game).map(([path,body])=>({path,hash:sha(body),size:Buffer.byteLength(body)}))
  assert.equal((await put(id(1)+'/files.json',ticket,JSON.stringify([...list,...[1,2,3].map(n=>({path:n+'.bin',hash:sha('big'+n),size:18<<20}))]))).status,413)
  assert.equal((await put(id(1)+'/files.json',ticket,JSON.stringify(list))).status,200)
  assert.equal((await put(id(1)+'/'+sha('Slop.ready()'),ticket,'Slop.ready??')).status,400,'other contents')
  assert.equal((await put(id(1)+'/done',ticket,'')).status,409)
  assert.ok(![...held.keys()].some(key=>key.endsWith('ready.json')))
  for(let n=2;n<=uploadLimits.hour+1;n++)assert.equal((await call({made:id(n),files:true},owner)).status,n<=uploadLimits.hour ? 201 : 429)
})

test('the app and the host agree about files',()=>{
  const app=readFileSync(new URL('../maker/src/project.rs',import.meta.url),'utf8')
  const {md,...known}=Object.fromEntries([...app.slice(app.indexOf('const KINDS'),app.indexOf('const TEXTS')).matchAll(/\("(\w+)", "([^"]+)"\)/g)].map(m=>[m[1],m[2]]))
  assert.ok(md)
  assert.deepEqual(kinds,known)
  assert.ok(validPath('models/ship-2.glb') && !validPath('a/b/c/d/e/f.js') && !validPath('.a.js'))
})
