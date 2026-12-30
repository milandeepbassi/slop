import assert from 'node:assert/strict'
import test from 'node:test'
import {openStore} from '../server/store.mjs'
import {accountSession} from '../server/accounts.mjs'
import {profileStore} from '../server/profiles.mjs'
import catalog from '../public/catalog.json' with {type:'json'}

const mix='mix-tide-00000011'
const sessionOf=result=>result.cookie.split(';')[0]
const draft=(url,contact)=>({title:'Deleted soon '+url.length,creator:'@leaver',description:'A test game',controls:'Tap',
  category:'Arcade',url,contact})

test('deleting an account removes its comments, games and sessions and leaves others alone',async t=>{
  const store=openStore(':memory:',catalog)
  t.after(()=>store.close())
  const db=store.generationDb,profiles=profileStore(db)
  const leaver=await profiles.claim('leaver'),stayer=await profiles.claim('stayer')
  const phone=await profiles.login('leaver',leaver.code)
  for(const id of ['rush',mix]) {
    await store.postComment(id,null,'From the leaver',leaver.profile)
    await store.postComment(id,null,'From the stayer',stayer.profile)
  }
  // A reported comment has already left the public count.
  const flagged=await store.postComment('rush',null,'Reported earlier',leaver.profile)
  await store.reportComment('rush',flagged.comment.id,'reader')
  const cover={jpeg:Buffer.alloc(100,1),width:360,height:640}
  const mine=store.submit(draft('https://leaver-games.com/play','leaver@mail.example'),cover,'leaver')
  const other=store.submit(draft('https://stayer-games.com/games','stayer@mail.example'),null,'stayer')
  for(const {submission:s} of [mine,other])store.moderate(s.id,{status:'approved',note:''},'slop-arcade.com')
  assert.equal(store.getGame(mine.submission.id).owner,'leaver')

  await assert.rejects(profiles.remove('slop_profile='+'x'.repeat(43)),{status:401})
  const {cookie}=await profiles.remove(sessionOf(leaver))
  assert.match(cookie,/^slop_profile=; Path=\/api; Max-Age=0;/)

  for(const result of [leaver,phone])assert.equal(await profiles.current(sessionOf(result)),null)
  await assert.rejects(profiles.login('leaver',leaver.code),{status:401})
  await assert.rejects(profiles.remove(sessionOf(leaver)),{status:401})
  for(const id of ['rush',mix]) {
    const thread=await store.comments(id,'reader',null)
    assert.deepEqual([thread.commentCount,thread.comments.map(c=>c.author)],[1,['@stayer']])
  }
  assert.throws(()=>store.getGame(mine.submission.id),{status:404})
  assert.throws(()=>store.cover(mine.submission.id,true),{status:404})
  assert.equal(store.getGame(other.submission.id).owner,'stayer')
  const queue=store.queue()
  const record=queue.submissions.find(s=>s.id===mine.submission.id)
  assert.deepEqual([record.status,record.contact,record.creator],['rejected','','Deleted player'])
  assert.equal(queue.submissions.find(s=>s.id===other.submission.id).contact,'stayer@mail.example')
  assert.equal(queue.comments.length,0)
  assert.equal((await profiles.current(sessionOf(stayer))).username,'stayer')

  // The name is free again. A new owner inherits nothing.
  const next=await profiles.claim('leaver')
  assert.notEqual(next.profile.key,leaver.profile.key)
  assert.equal(await db.prepare('SELECT count(*) AS n FROM game_owners WHERE username=?').bind('leaver').first('n'),0)
})

test('the delete route needs a session, a POST and an empty body',async t=>{
  const store=openStore(':memory:',catalog)
  t.after(()=>store.close())
  const db=store.generationDb
  const cookie=sessionOf(await profileStore(db).claim('routefox'))
  const call=(header,method,body)=>accountSession(db,header,true).route(method,'/api/profile/delete',async()=>body,async()=>{},()=>{})
  await assert.rejects(call('', 'POST',{}),{status:401})
  await assert.rejects(call(cookie,'GET',{}),{status:405})
  await assert.rejects(call(cookie,'POST',{username:'someoneelse'}),{status:400})
  assert.deepEqual(await call(cookie,'POST',{}),[{profile:null},200])
})
