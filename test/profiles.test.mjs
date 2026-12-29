import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {openStore} from '../server/store.mjs'
import {profileStore} from '../server/profiles.mjs'

const schema=readFileSync(new URL('../server/profiles.sql',import.meta.url),'utf8')
const session=result=>result.cookie.split(';')[0]
const codePattern=/^[0-9A-HJKMNP-TV-Z]{5}(?:-[0-9A-HJKMNP-TV-Z]{5}){5}$/
const unauthorized={status:401,code:'PROFILE_REQUIRED'}
const loginError={status:401,code:'BAD_LOGIN'}
async function fixture(t) {
  const store=openStore(':memory:',[])
  t.after(()=>store.close())
  const db=store.generationDb
  const install=async()=>{
    for(const sql of schema.split(';').map(s=>s.trim()).filter(Boolean))await db.prepare(sql).run()
  }
  await install()
  let clock=Date.UTC(2027,0,1)
  const now=()=>clock
  return {db,install,api:profileStore(db,{now}),advance:ms=>{clock+=ms},now}
}

test('claim creates a canonical identity and stores no raw code or session cookie',async t=>{
  const {db,api,install}=await fixture(t)
  const first=await api.claim(' Sky_Fox2 ',null,true)
  assert.equal(first.profile.username,'sky_fox2')
  assert.match(first.profile.key,/^[0-9a-f]{64}$/)
  assert.match(first.code,codePattern)
  assert.match(first.cookie,/^slop_profile=[A-Za-z0-9_-]{43}; Path=\/api; Max-Age=7776000; HttpOnly; SameSite=Lax; Secure$/)
  const row=await db.prepare('SELECT * FROM profiles JOIN profile_sessions USING(profile_key)').first()
  const stored=JSON.stringify(row)
  for(const secret of [first.code,first.code.replaceAll('-',''),session(first).split('=')[1]])assert.ok(!stored.includes(secret))
  assert.match(row.code_hash,/^[0-9a-f]{64}$/)
  assert.match(row.session_hash,/^[0-9a-f]{64}$/)
  assert.equal(new Set([row.code_hash,row.session_hash,row.profile_key]).size,3)
  await install()
  assert.deepEqual(await api.current('before=1; '+session(first)+'; after=other'),first.profile)
  const pasted=first.code.toLowerCase().replaceAll('-',' ')
  const second=await api.login('SKY_FOX2',pasted,null,false)
  assert.ok(!second.cookie.includes('Secure'))
  assert.deepEqual(second.profile,first.profile)
  assert.ok(!Object.hasOwn(second,'code'))
  assert.notEqual(session(second),session(first))
  assert.deepEqual(await api.current(session(second)),first.profile)
})

test('usernames are single-use, including concurrent claims and case variants',async t=>{
  const {db,api}=await fixture(t)
  const results=await Promise.allSettled(['PixelRunner','PIXELRUNNER','pixelrunner'].map(u=>api.claim(u)))
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
  assert.equal(results.filter(r=>r.reason?.code==='NAME_TAKEN').length,2)
  assert.equal(await db.prepare('SELECT count(*) AS n FROM profiles').first('n'),1)
  assert.equal(await db.prepare('SELECT count(*) AS n FROM profile_sessions').first('n'),1)
  for(const name of ['','AA','___','123456789012345678901','❄fox','ab cd','foo!','a@b','a-b',
    'Slop','s_l_0_p','adm1n','ADMIN07','real_support','Slop_AI','slopstaff','f_u_c_k',42,{}]){
    await assert.rejects(api.claim(name),{status:400,code:'INVALID_INPUT'})
  }
  for(const name of ['1up','fox_','_otter','fruit_fly_1234567890']){
    assert.equal((await api.claim(name)).profile.username,name)
  }
})

test('a claim or login cannot silently replace the current account',async t=>{
  const {api}=await fixture(t)
  const a=await api.claim('starlight')
  const b=await api.claim('moonrise')
  const header=session(a)
  const active={status:409,code:'ALREADY_SIGNED_IN'}
  await assert.rejects(api.claim('sunspot',header),active)
  await assert.rejects(api.login('moonrise',b.code,header),active)
  assert.deepEqual(await api.current(header),a.profile)
  for(const value of [null,'',header+'; '+header,'x'+header,header+'x',a.code]){
    assert.equal(await api.current(value),null)
  }
  for(const [name,code] of [['moonrise',a.code],['no_such_name',a.code],['starlight',''],['starlight',null],['starlight',a.code+'-!']]){
    await assert.rejects(api.login(name,code),loginError)
  }
})

test('logout revokes one device and expiration is enforced before cleanup',async t=>{
  const {db,api,advance}=await fixture(t)
  const first=await api.claim('bluejelly')
  const other=await api.login('bluejelly',first.code.replaceAll('-',''))
  const clear=await api.logout(session(first),true)
  assert.match(clear.cookie,/^slop_profile=; Path=\/api; Max-Age=0; HttpOnly; SameSite=Lax; Secure$/)
  assert.equal(await api.current(session(first)),null)
  assert.deepEqual(await api.logout(session(first),true),clear)
  advance(90*86400000-1)
  assert.deepEqual(await api.current(session(other)),first.profile)
  advance(1)
  assert.equal(await api.current(session(other)),null)
  await assert.rejects(api.rotate(session(other)),unauthorized)
  assert.deepEqual((await api.login('bluejelly',first.code,session(other))).profile,first.profile)
  assert.equal(await db.prepare('SELECT count(*) AS n FROM profile_sessions').first('n'),1)
})

test('only one racing rotation wins and game credits survive a new code',async t=>{
  const {api,db,advance}=await fixture(t)
  const a=await api.claim('pocketfox')
  const b=await api.login('pocketfox',a.code)
  const c=await api.claim('blueberry')
  await db.prepare('INSERT INTO game_owners(game_id,username) VALUES(?,?)').bind('game123',a.profile.username).run()
  advance(50)
  const both=await Promise.allSettled([api.rotate(session(a)),api.rotate(session(b))])
  assert.equal(both.filter(v=>v.status==='fulfilled').length,1)
  assert.equal(both.find(v=>v.status==='rejected').reason.code,'PROFILE_REQUIRED')
  const next=both.find(v=>v.status==='fulfilled').value
  assert.match(next.code,codePattern)
  assert.notEqual(next.code,a.code)
  assert.equal(await api.current(session(a)),null)
  assert.equal(await api.current(session(b)),null)
  assert.deepEqual(await api.current(session(c)),c.profile)
  assert.deepEqual(await api.current(session(next)),a.profile)
  await assert.rejects(api.login('pocketfox',a.code),loginError)
  assert.deepEqual((await api.login('pocketfox',next.code)).profile,a.profile)
  assert.equal(await db.prepare('SELECT username FROM game_owners WHERE game_id=?').bind('game123').first('username'),'pocketfox')
})

test('a login that was checking the old code cannot commit after rotation',async t=>{
  const {api,db,now}=await fixture(t)
  const first=await api.claim('stargazer')
  let second
  const delayed=profileStore({...db,async batch(statements){
    second=await api.rotate(session(first))
    return db.batch(statements)
  }},{now})
  await assert.rejects(delayed.login(first.profile.username,first.code),loginError)
  assert.deepEqual(await api.current(session(second)),first.profile)
  assert.equal(await db.prepare('SELECT count(*) AS n FROM profile_sessions').first('n'),1)
})

test('an interrupted batch rolls back the claim or rotation together with session changes',async t=>{
  const {api,db,now}=await fixture(t)
  const first=await api.claim('pocketforest')
  const failing=profileStore({...db,batch:statements=>db.batch([...statements,
    db.prepare("INSERT INTO profiles SELECT * FROM profiles WHERE username='pocketforest'")])},{now})
  await assert.rejects(failing.claim('bluefox'))
  assert.equal((await api.claim('bluefox')).profile.username,'bluefox')
  await assert.rejects(failing.rotate(session(first)))
  assert.deepEqual(await api.current(session(first)),first.profile)
  assert.deepEqual((await api.login(first.profile.username,first.code)).profile,first.profile)
})
