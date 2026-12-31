import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createArcade} from '../server/index.mjs'
import {openStore} from '../server/store.mjs'
import {profileStore} from '../server/profiles.mjs'
import {studioFor} from '../server/gen/studio.mjs'
import {example} from '../server/gen/design.mjs'
import {craftGame,craftSchema,newGameInstructions} from '../server/gen/craft.mjs'
import {tarot,tarot3d} from '../quality/fixtures/crafted.mjs'
import {houseIdea,playerBrief} from '../server/gen/player-idea.mjs'

const idea='A bunny in space dodging meteors with a giant bat as the final boss'
const january=Date.UTC(2028,0,1,12)
function simulation() {
  const sim={
    clock:january,runs:0,max:25_000,cost:15_000,objects:new Map(),schedule:false,
    env:{SLOP_AI_ENABLED:'1',SLOP_AI_SCHEDULED:'2d',SLOP_AI_PROMPTS:'1',SLOP_WEEKLY_USD:'0.10'},
    now:()=>sim.clock,
    assets:{
      async put(key,body){sim.objects.set(key,new TextEncoder().encode(body))},
      async get(key){return sim.objects.get(key)}
    },
    makeProvider:()=>({prepare:input=>({
      maxMicros:sim.max,
      async run(){
        sim.runs++
        sim.last=input
        return {data:input.schema===craftSchema ? await sim.craft() : example(sim.runs),costMicros:sim.cost}
      }
    })}),
    craft:()=>tarot
  }
  return sim
}
async function fixture(t) {
  const sim=simulation()
  const store=openStore(':memory:',[])
  t.after(()=>store.close())
  const db=store.generationDb
  const users=profileStore(db,{now:sim.now})
  const {profile,code}=await users.claim('space_fox')
  const studio=studioFor({...sim,store})
  return {sim,store,db,studio,users,profile,code,submit:()=>studio.prompt(idea,profile)}
}

test('only authenticated POST can turn the quoted idea into a credited public game',async t=>{
  const sim=simulation()
  const app=createArcade({port:0,dataDir:':memory:',generation:sim})
  t.after(()=>app.close())
  const home='http://127.0.0.1:'+(await app.listen()).port
  let cookie=''
  async function request(path,body,status=200){
    const res=await fetch(home+'/api/'+path,{
      method:body?'POST':'GET',headers:{origin:home,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)
    })
    assert.equal(res.status,status)
    assert.match(res.headers.get('cache-control'),/no-store/)
    if(path==='profile/claim')cookie=res.headers.get('set-cookie').split(';')[0]
    return res.json()
  }
  assert.equal((await request('generation?prompt=ignored')).prompts,true)
  await request('generation',{prompt:idea},401)
  const {code}=await request('profile/claim',{username:'space_fox'},201)
  await request('generation',{prompt:idea,username:'impostor'},400)
  await request('generation',{prompt:'Do not send '+code},400)
  assert.equal(sim.runs,0)
  const result=await request('generation',{prompt:idea},201)
  const {id,game,budget}=result
  assert.match(id,/^ai-[0-9a-f]{24}$/)
  assert.equal(game.id,id)
  assert.equal(game.creator,'@space_fox')
  assert.equal(game.owner,'space_fox')
  assert.equal(budget.totalGames,1)
  assert.equal(budget.day.remainingMicros,100_000-sim.cost)
  assert.deepEqual(await request('games/'+id+'/recipe'),{recipe:craftGame(tarot),version:id})
  assert.equal(sim.runs,1)
  assert.equal(sim.last.schema,craftSchema)
  assert.equal(sim.last.instructions,newGameInstructions)
  assert.ok(sim.last.brief.includes(JSON.stringify(idea)))
  for(const secret of ['space_fox',code,cookie])assert.ok(!sim.last.brief.includes(secret))
  assert.equal(game.title,tarot.title)
  assert.equal(game.description,tarot.description)
  const image=await fetch(home+game.art)
  assert.equal(image.status,200)
  assert.match(await image.text(),/^<svg /)
  assert.deepEqual([...sim.objects.keys()],['games/'+id+'/v1/code-0.json','games/'+id+'/v1/game.json'])
  assert.ok(!JSON.stringify(result).includes(idea))
  assert.equal(sim.runs,1)
})

test('invalid, invisible or sensitive ideas never reach a provider or reserve budget',async t=>{
  const {sim,studio,profile,code,db}=await fixture(t)
  for(const input of [null,[],42,'','   ','\u200b','bad\u0000','x'.repeat(241),
    code,code.replaceAll('-',' ').toLowerCase(),code.replaceAll('-',''),code.replaceAll('-','\u200b'),code.replaceAll('-',' - '),
    '<script>hello</script>','https://example.test','sk-'+ 'a'.repeat(32)]){
    await assert.rejects(studio.prompt(input,profile),{status:400})
  }
  await assert.rejects(studio.prompt(idea,null),{status:401})
  await assert.rejects(studio.prompt(idea,{...profile,key:'wrong'}),{status:401})
  assert.equal(sim.runs,0)
  assert.equal(await db.prepare('SELECT count(*) AS n FROM generation_budget').first('n'),0)
  for(const value of ['飛'.repeat(240),'🎮'.repeat(120),'a','space "shooter" with \\ lasers']){
    const brief=playerBrief(value)
    assert.ok(Buffer.byteLength(brief)<=1500)
    assert.equal(JSON.parse(brief.split('\n')[1]),value)
  }
})

test('self-hosting requires opt-in',async t=>{
  const {sim,store,profile}=await fixture(t)
  for(const env of [{SLOP_AI_ENABLED:'1'},{SLOP_AI_ENABLED:'0',SLOP_AI_PROMPTS:'1'},
    {...sim.env,SLOP_WEEKLY_USD:'0'},{...sim.env,SLOP_AI_PROMPTS:'0'}]){
    const studio=studioFor({...sim,store,env})
    assert.ok(!(await studio.status()).prompts)
    await assert.rejects(studio.prompt(idea,profile),{status:503})
  }
  assert.equal(sim.runs,0)
})

test('several players can make games at once, up to a limit each and a hard weekly stop',async t=>{
  const {sim,studio,submit,users}=await fixture(t)
  assert.equal((await studio.tick()).state,'published')
  const other=(await users.claim('moon_frog')).profile
  sim.max=sim.cost=2_000
  const gate=Promise.withResolvers()
  let writing=0
  sim.craft=async()=>{const n=++writing;await gate.promise;return {...tarot,title:'Table '+n}}
  const until=async n=>{while(writing<n)await new Promise(resolve=>setTimeout(resolve,1))}
  const active=[submit(),studio.prompt(idea,other),submit(),submit()]
  await until(4)
  try{
    await assert.rejects(submit(),{status:429,code:'PLAYER_BUSY',message:/3 games/})
    active.push(studio.prompt(idea,other))
    await until(5)
    // Slop's own games wait until no player is making one.
    assert.equal((await studio.tick()).state,'waiting')
    const {state,day}=await studio.status()
    assert.equal(state,'ready')
    assert.equal(day.heldMicros,5*sim.max)
  }finally{gate.resolve()}
  assert.equal(new Set(await Promise.all(active)).size,5)
  assert.deepEqual((await studio.status()).day,{...(await studio.status()).day,heldMicros:0,remainingMicros:100_000-15_000-5*sim.cost,games:6})
  sim.clock+=2000
  assert.equal((await studio.tick()).state,'waiting')
  sim.max=90_000
  await assert.rejects(submit(),{status:429,code:'WEEK_LIMIT',message:/refills on Monday/})
  sim.max=25_000
  // Midnight is only a stop at the end of the week, a Sunday.
  sim.clock=Date.UTC(2028,0,2,23,59)
  await assert.rejects(submit(),{status:429,code:'ROLLOVER'})
  assert.equal(sim.runs,6)
})

test('requests that arrive together cannot exceed an hourly allowance',async t=>{
  const {sim,submit}=await fixture(t)
  sim.max=sim.cost=2_000
  for(let i=0;i<4;i++)await submit()
  const results=await Promise.allSettled([submit(),submit(),submit()])
  assert.equal(results.filter(result=>result.status==='fulfilled').length,1)
  assert.ok(results.every(({reason})=>!reason || reason.code==='PLAYER_LIMIT'))
  assert.equal(sim.runs,5)
})

test('the rolling hourly allowance follows the creator and counts only successes',async t=>{
  const {sim,submit,studio,users,db}=await fixture(t)
  sim.craft=()=>({...tarot,code:'return {start('})
  await assert.rejects(submit(),{status:503,code:'FAILED'})
  // The correction failed as well.
  assert.deepEqual([...sim.objects.keys()].map(key=>key.split('/').at(-1)),['rejected.json','rejected.json'])
  sim.craft=()=>tarot
  sim.max=sim.cost=2_000
  for(let i=0;i<5;i++){sim.clock+=2000;await submit()}
  sim.clock+=2000
  await assert.rejects(submit(),{status:429,code:'PLAYER_LIMIT'})
  assert.equal(sim.runs,7)
  await studio.prompt(idea,(await users.claim('moon_frog')).profile)
  sim.clock=january+3600_000+2000
  await submit()
  assert.equal(await db.prepare('SELECT count(*) AS n FROM game_owners').first('n'),7)
  assert.equal((await studio.status()).totalGames,7)
})

test('failed ownership insertion rolls back the public game and retains its hold',async t=>{
  const {db,sim,store,studio,submit}=await fixture(t)
  await db.prepare("CREATE TRIGGER refuse_owner BEFORE INSERT ON game_owners BEGIN SELECT RAISE(ABORT,'fixture'); END").run()
  await assert.rejects(submit(),{status:503,code:'UNCONFIRMED'})
  assert.deepEqual(store.games(),[])
  assert.equal(await db.prepare('SELECT count(*) AS n FROM reviews').first('n'),0)
  const status=await studio.status()
  assert.equal(status.day.heldMicros,sim.max)
  assert.equal(status.totalGames,0)
  assert.equal(sim.runs,1)
})

test('a long game spans several small files and fails closed when one is damaged',async t=>{
  const {sim,studio,submit}=await fixture(t)
  const facts=Array.from({length:700},(_,i)=>'fact "'+i+'" 飛🎮\\n')
  sim.craft=()=>({...tarot,code:'const facts='+JSON.stringify(facts)+';return {start(){},draw(){S.text(S.pick(facts),180,300)}}'})
  const id=await submit()
  assert.ok(sim.objects.size>2)
  for(const body of sim.objects.values())assert.ok(body.length<=16384)
  assert.deepEqual((await studio.recipe(id)).recipe,craftGame(sim.craft()))
  const key='games/'+id+'/v1/code-1.json',saved=sim.objects.get(key)
  sim.objects.set(key,sim.objects.get('games/'+id+'/v1/code-0.json'))
  await assert.rejects(studio.recipe(id),{status:404})
  sim.objects.set(key,saved)
  await studio.recipe(id)
  sim.objects.delete(key)
  await assert.rejects(studio.recipe(id),{status:404})
})

test('repeat titles are numbered, and a player game never stops the scheduler',async t=>{
  const {sim,store,studio,submit}=await fixture(t)
  await submit()
  sim.clock+=2000
  await submit()
  assert.deepEqual(store.games().map(g=>g.title).sort(),['Velvet Tarot','Velvet Tarot 2'])
  sim.cost=100
  for(let i=0;i<10;i++) {
    sim.clock+=1900_000
    await submit()
  }
  assert.ok(store.games().some(g=>g.title==='Velvet Tarot 12'))
  sim.clock+=3600_000
  await studio.notePlay()
  assert.equal((await studio.tick()).state,'published')
})

test('a few failed ideas do not close generation for everyone',async t=>{
  const {sim,studio,submit}=await fixture(t)
  sim.cost=100
  sim.craft=()=>null
  for(let i=0;i<4;i++) {
    await assert.rejects(submit(),{code:'FAILED'})
    sim.clock+=2000
  }
  assert.equal((await studio.status()).state,'ready')
  sim.craft=()=>tarot
  await submit()
})

test('titles are numbered on hosts that keep listings in a submissions table, and naming never loses a game',async t=>{
  const {sim,store,db,profile}=await fixture(t)
  sim.cost=100
  sim.craft=()=>({...tarot,title:'タロット占いの不思議な夜の物語 🔮🌙✨ 100%'})
  // The public host has no games table. Let this store keep reading one
  // through a view, and refuse it to the studio.
  await db.prepare('ALTER TABLE games RENAME TO submissions').run()
  await db.prepare('CREATE VIEW games AS SELECT * FROM submissions').run()
  let offline=false
  const generationDb={
    batch:list=>db.batch(list),
    prepare(sql) {
      if(/^SELECT title FROM games/.test(sql) || (offline && sql.includes('sqlite_master')))throw Error('no such table: games')
      return db.prepare(sql.replace(/INSERT INTO games\b/,'INSERT INTO submissions'))
    }
  }
  const studio=studioFor({...sim,store:{...store,generationDb}})
  const titles=async()=>(await db.prepare('SELECT title FROM submissions ORDER BY title').all()).results.map(row=>row.title)
  const make=()=>{sim.clock+=2000;return studio.prompt(idea,profile)}
  await make()
  await make()
  const [first,second]=await titles()
  assert.equal(second,first+' 2')
  offline=true
  sim.craft=()=>tarot
  await make()
  assert.ok((await titles()).includes(tarot.title))
})

test('titles that differ only in accented capitals or width are numbered',async t=>{
  const {sim,store,submit}=await fixture(t)
  for(const title of ['CAFÉ TAROT','Café Tarot','Ｃafé Tarot']) {
    sim.craft=()=>({...tarot,title})
    await submit()
    sim.clock+=2000
  }
  assert.deepEqual(new Set(store.games().map(g=>g.title)),new Set(['CAFÉ TAROT','Café Tarot 2','Ｃafé Tarot 3']))
})

test('Slop makes at most five of its own 3D games a day, spread out, whatever players make',async t=>{
  const {sim,db,studio:arcade,submit,store}=await fixture(t)
  assert.equal((await arcade.tick()).state,'published')
  assert.notEqual(sim.last.schema,craftSchema)
  sim.clock=Date.UTC(2028,0,2,0,1)
  let n=0
  sim.craft=()=>({...tarot3d,title:'Table '+ ++n})
  Object.assign(sim.env,{SLOP_AI_SCHEDULED:'3d',SLOP_WEEKLY_USD:'1'})
  const studio=studioFor({...sim,store})
  const made=[]
  for(let hour=0;hour<24;hour++) {
    if(hour===3){sim.clock+=5000;await submit();sim.clock+=5000}
    await studio.notePlay()
    for(let i=0;i<2;i++) {
      const result=await studio.tick()
      if(result.state==='published')made.push(hour)
      sim.clock+=1800_000
    }
  }
  assert.equal(made.length,5)
  assert.ok(made.at(-1)>=18,String(made))
  assert.equal(sim.last.schema,craftSchema)
  assert.equal(sim.last.instructions,newGameInstructions)
  const row=await db.prepare('SELECT job_id FROM generation_budget ORDER BY seq DESC LIMIT 1').first()
  assert.equal((await studio.recipe(row.job_id)).recipe.view,'3d')
  assert.equal(store.generated(row.job_id).render,'webgl')
  // Off unless the host asks, while players can still make games.
  for(const SLOP_AI_SCHEDULED of [undefined,'off','yes']) {
    const quiet=studioFor({...sim,store,env:{...sim.env,SLOP_AI_SCHEDULED}})
    assert.deepEqual(await quiet.tick(),{state:'disabled'})
    assert.equal((await quiet.status()).prompts,true)
  }
  const ideas=new Set(Array.from({length:500},(_,i)=>houseIdea(i*8589934)))
  assert.ok(ideas.size>450)
  for(const text of ideas)playerBrief(text)
})

// Replies in order. Time passes while the model works, as it does for real.
async function replies(t,list,seconds=60) {
  const all=await fixture(t),{sim}=all,asked=[]
  const makeProvider=()=>({prepare:input=>({maxMicros:sim.max,async run(){
    sim.clock+=seconds*1000
    asked.push(input)
    sim.now=()=>++sim.clock
    return {costMicros:sim.cost,...list[asked.length-1]}
  }})})
  const studio=studioFor({...sim,now:()=>++sim.clock,store:all.store,makeProvider})
  const rows=async()=>(await all.db.prepare('SELECT job_id,outcome,charged_micros FROM generation_budget ORDER BY seq').all()).results
  return {...all,studio,asked,rows}
}
const slip={...tarot3d,code:tarot3d.code.replace('function start() {','function start() { resetEverything();')}

test('one slip in a new game is sent back and corrected',async t=>{
  const {sim,store,studio,asked,rows,profile}=await replies(t,[{data:slip},{data:{edits:[{find:' resetEverything();',replace:''}]}}])
  const id=await studio.prompt(idea,profile)
  assert.deepEqual((await studio.recipe(id)).recipe,craftGame(tarot3d))
  assert.equal(store.games()[0].owner,'space_fox')
  assert.equal(asked.length,2)
  assert.match(asked[1].brief,/does not exist: resetEverything/)
  assert.ok(!JSON.stringify(asked[1]).includes(idea))
  const made=await rows()
  assert.deepEqual(made.map(row=>row.outcome),['failed','success'])
  const saved=new TextDecoder().decode(sim.objects.get('games/'+made[0].job_id+'/v1/rejected.json'))
  const {reason,detail,code}=JSON.parse(saved)
  assert.deepEqual([reason,detail,code],['undefined name','resetEverything',slip.code])
  assert.ok(!saved.includes(idea))
  await assert.rejects(studio.recipe(made[0].job_id),{status:404})
})

test('a reply without a usable game is asked for once more',async t=>{
  for(const first of [{data:null,problem:'refused'},{data:null,problem:'incomplete'},{data:{...tarot,code:'return 1x'}},{data:null,problem:'malformed'}]) {
    const {studio,asked,profile}=await replies(t,[first,{data:tarot}])
    await studio.prompt(idea,profile)
    assert.equal(asked[1].schema,craftSchema)
    assert.equal(asked[1].brief.includes('12000'),first.problem==='incomplete')
  }
})

test('there is never a third try, a late second try, or one the budget cannot cover',async t=>{
  const twice=await replies(t,[{data:slip},{data:{edits:[]}}])
  await assert.rejects(twice.studio.prompt(idea,twice.profile),{status:503,code:'FAILED'})
  assert.equal(twice.asked.length,2)
  assert.equal((await twice.studio.status()).state,'ready')
  const refused=await replies(t,[{data:null,problem:'refused'},{data:null,problem:'refused'}])
  await assert.rejects(refused.studio.prompt(idea,refused.profile),{code:'REFUSED'})
  const late=await replies(t,[{data:slip}],201)
  await assert.rejects(late.studio.prompt(idea,late.profile),{code:'FAILED'})
  assert.equal(late.asked.length,1)
  const poor=await replies(t,[{data:slip}])
  poor.sim.max=poor.sim.cost=60_000
  await assert.rejects(poor.studio.prompt(idea,poor.profile),{code:'FAILED'})
  assert.equal(poor.asked.length,1)
})

test('a change that fails is asked for again and still applies to the same game',async t=>{
  const edits={...tarot3d,code:'',cover:[],edits:[{find:'not in the game',replace:'x'}]}
  const good={...edits,edits:[{find:'Tap the deck to draw',replace:'Pick from the deck'}]}
  const {sim,store,studio,asked,profile}=await replies(t,[{data:tarot3d},{data:edits},{data:good},{data:edits},{data:{...good,title:'Copy',edits:[{find:'Tap a card to reveal it',replace:'Turn one over'}]}}])
  const id=await studio.prompt(idea,profile)
  sim.clock+=2000
  assert.equal(await studio.prompt('Say pick',profile,{kind:'improve',id}),id)
  assert.deepEqual(asked[2],asked[1])
  assert.match((await studio.recipe(id)).recipe.code,/Pick from the deck/)
  sim.clock+=2000
  const remix=await studio.prompt('Say pick',profile,{kind:'remix',id})
  assert.equal(store.games().find(game=>game.id===remix).remixOf,id)
})

const draftId=n=>'ai-'+String(n).padStart(24,'0')
const better={description:'Draw three glowing cards.',controls:'Tap the deck.',edits:[{find:'Tap the deck to draw',replace:'Pick from the deck'}]}

test('a new game stays a private draft until its maker has tested and published it',async t=>{
  const {sim,db,store,studio,asked,users,rows,profile}=await replies(t,[{data:tarot3d},{data:better}],5)
  const first=await studio.prompt(idea,profile,null,draftId(1))
  assert.equal(first.id,draftId(1))
  assert.deepEqual(first.recipe,craftGame(tarot3d))
  assert.deepEqual(store.games(),[])
  await assert.rejects(studio.recipe(first.id),{status:404})
  assert.deepEqual(await studio.draftFor(first.id,profile),first)
  const {profile:other}=await users.claim('someone_else')
  for(const run of [()=>studio.draftFor(first.id,other),()=>studio.review(first.id,'No errors.',idea,other),()=>studio.publishDraft(first.id,other)])
    await assert.rejects(run,{code:'NO_DRAFT'})
  sim.clock+=2000
  await assert.rejects(studio.prompt(idea,profile,null,first.id),{code:'NO_DRAFT'})

  const second=await studio.review(first.id,'Error after 2 seconds: boom (line 3)',idea,profile)
  assert.equal(second.round,1)
  assert.notEqual(second.id,first.id)
  assert.match(second.recipe.code,/Pick from the deck/)
  assert.equal(second.recipe.controls,better.controls)
  assert.equal(asked[1].effort,'medium')
  assert.ok(asked[1].brief.includes(idea))
  assert.match(JSON.parse(asked[1].source).report,/boom/)
  // Asking again after a lost connection finds the same review, unpaid.
  assert.equal((await studio.review(first.id,'No errors.',idea,profile)).id,second.id)
  assert.equal(asked.length,2)

  assert.equal(await studio.publishDraft(second.id,profile),second.id)
  assert.equal(await studio.publishDraft(second.id,profile),second.id)
  assert.deepEqual(store.games().map(game=>[game.id,game.owner]),[[second.id,'space_fox']])
  assert.deepEqual((await studio.recipe(second.id)).recipe,second.recipe)
  const budget=await studio.status()
  assert.equal(budget.totalGames,1)
  assert.deepEqual((await rows()).map(row=>[row.outcome,row.charged_micros]),[['success',15_000],['success',15_000],['success',0]])
  assert.equal(await db.prepare('SELECT count(*) AS n FROM game_owners').first('n'),1)
})

test('drafts count once each towards the hourly allowance',async t=>{
  const {sim,store,studio,profile}=await replies(t,[...Array(5).fill({data:tarot3d}),{data:{...tarot3d,code:'',cover:[],edits:[{find:'Tap the deck to draw',replace:'Pick 1'}]}}],5)
  sim.max=sim.cost=2_000
  for(const n of Array.from({length:5},(_,i)=>i+1)) {
    await studio.publishDraft((await studio.prompt(idea,profile,null,draftId(n))).id,profile)
    sim.clock+=2000
  }
  await assert.rejects(studio.prompt(idea,profile,null,draftId(6)),{code:'PLAYER_LIMIT'})
  // Edits have an allowance of their own.
  const [game]=store.games()
  await studio.prompt('Better',profile,{kind:'improve',id:game.id})
})

test('a draft gets two reviews, expires after a day and survives a bad review',async t=>{
  const change=n=>({data:{...better,edits:[{find:'S.text(',replace:'S.text('}].map(()=>({find:n===1 ? 'Tap the deck to draw' : 'Pick 1',replace:n===1 ? 'Pick 1' : 'Pick 2'}))}})
  const {sim,studio,profile,asked}=await replies(t,[{data:tarot3d},change(1),change(2)],5)
  const first=await studio.prompt(idea,profile,null,draftId(1))
  const second=await studio.review(first.id,'No errors.',undefined,profile)
  const third=await studio.review(second.id,'No errors.',undefined,profile)
  assert.equal(third.round,2)
  await assert.rejects(studio.review(third.id,'No errors.',undefined,profile),{code:'NO_DRAFT'})
  assert.equal(asked.length,3)
  const bad=await replies(t,[{data:tarot3d},{data:{...better,edits:[{find:'nowhere',replace:'x'}]}},{data:null,problem:'refused'}],5)
  const draft=await bad.studio.prompt(idea,bad.profile,null,draftId(2))
  await assert.rejects(bad.studio.review(draft.id,'No errors.',idea,bad.profile),{code:'FAILED'})
  assert.equal(await bad.studio.publishDraft(draft.id,bad.profile),draft.id)
  sim.clock+=24*3600_000
  await assert.rejects(studio.publishDraft(third.id,profile),{code:'NO_DRAFT'})
})

test('a tested remix still credits the original',async t=>{
  const {sim,store,studio,profile}=await replies(t,[{data:tarot3d},{data:{...tarot3d,title:'Moon Copy',code:'',cover:[],edits:[{find:'Tap the deck to draw',replace:'Draw one'}]}},{data:{...better,edits:[{find:'Draw one',replace:'Draw two'}]}}],5)
  const id=await studio.prompt(idea,profile)
  sim.clock+=2000
  const draft=await studio.prompt('Say draw',profile,{kind:'remix',id},draftId(1))
  const next=await studio.review(draft.id,'No errors.','Say draw',profile)
  await studio.publishDraft(next.id,profile)
  assert.equal(store.games().find(game=>game.id===next.id).remixOf,id)
})

// The smallest file the check accepts: a start, a frame header with the size, and an end.
const jpeg=(width,height)=>'data:image/jpeg;base64,'+Buffer.from([0xff,0xd8,0xff,0xc0,0,11,8,height>>8,height&255,width>>8,width&255,1,1,17,0,0xff,0xd9]).toString('base64')
test('a picture for the art style reaches the model for new games, remixes and reviews, and is never stored',async t=>{
  const sim=simulation()
  sim.env.SLOP_WEEKLY_USD='60'
  sim.craft=()=>tarot3d
  const app=createArcade({port:0,dataDir:':memory:',generation:sim})
  t.after(()=>app.close())
  const home='http://127.0.0.1:'+(await app.listen()).port
  let cookie=''
  async function request(body,status=201,path='generation'){
    const res=await fetch(home+'/api/'+path,{method:'POST',headers:{origin:home,cookie,'content-type':'application/json'},body:JSON.stringify(body)})
    const json=await res.json()
    assert.equal(res.status,status,JSON.stringify(json))
    if(path==='profile/claim')cookie=res.headers.get('set-cookie').split(';')[0]
    return json
  }
  await request({username:'space_fox'},201,'profile/claim')
  const style=jpeg(512,300),data=style.split(',')[1],test='ai-'+'a'.repeat(24)
  for(const bad of ['','https://example.com/a.jpg',7,null,style.replace('jpeg','png'),jpeg(4000,300),jpeg(8,8),style+'!',
    'data:image/jpeg;base64,'+Buffer.from('not a picture').toString('base64')])await request({prompt:idea,style:bad},400)
  assert.equal(sim.runs,0)
  await request({prompt:idea,style,test})
  assert.equal(sim.last.image,data)
  assert.ok(sim.last.instructions.startsWith(newGameInstructions) && /art style/.test(sim.last.instructions.slice(newGameInstructions.length)))
  await request({draft:test,report:'No errors.',prompt:idea,style}).catch(()=>{})
  assert.equal(sim.runs>1 && sim.last.image,data)
  const {id}=await request({prompt:idea})
  assert.equal(sim.last.image,undefined)
  assert.equal(sim.last.instructions,newGameInstructions)
  await request({prompt:'Bluer',improve:id,style},400)
  const runs=sim.runs
  await request({prompt:'Bluer',remix:id,style}).catch(()=>{})
  assert.ok(sim.runs>runs)
  assert.equal(sim.last.image,data)
  for(const [key,body] of sim.objects)assert.ok(!new TextDecoder().decode(body).includes(data),key)
})
