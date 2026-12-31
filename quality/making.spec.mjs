import {test,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'
import {craftSchema} from '../server/gen/craft.mjs'
import {catcher,shooter3d,tarot,tarot3d} from './fixtures/crafted.mjs'

const button=(page,name)=>page.getByRole('button',{name,exact:true})
const broken={...tarot3d,code:tarot3d.code.replace('function start() {','function start() { S.after(2,()=>{ missing.flip(); }); let missing;')}
const fix={description:'Draw three cards.',controls:'Tap the deck.',edits:[{find:'S.after(2,()=>{ missing.flip(); }); let missing;',replace:''}]}

// The whole path with sample replies: write, test in this browser, improve,
// test again, publish. `gate` holds a reply until the test lets it go.
async function arcade(page,answer) {
  const objects=new Map(),asked=[]
  let clock=Date.UTC(2028,0,1,8)
  const app=createArcade({port:0,dataDir:':memory:',generation:{
    env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1',SLOP_WEEKLY_USD:'60'},schedule:false,now:()=>clock+=50,
    makeProvider:()=>({prepare:input=>({maxMicros:500000,run:async()=>{asked.push(input);return {costMicros:150000,data:await answer(input,asked.length)}}})}),
    assets:{put:async(k,s)=>objects.set(k,new TextEncoder().encode(s)),get:async k=>objects.get(k)}
  }})
  const home='http://127.0.0.1:'+(await app.listen()).port
  await page.request.post(home+'/api/profile/claim',{headers:{origin:home},data:{username:'space_fox'}})
  return {app,home,asked,later:ms=>{clock+=ms}}
}
const start=async(page,home,idea)=>{
  await page.goto(home+'/explore')
  await button(page,'Generate a game').click()
  await page.getByLabel('Describe your game').fill(idea)
  await button(page,'Generate').click()
}

for(const size of [{width:320,height:568},{width:1366,height:768}])
test('a broken game is found, fixed and published, with its progress in My games at '+size.width,async({page},info)=>{
  test.setTimeout(120000)
  await page.setViewportSize(size)
  const gates=[Promise.withResolvers(),Promise.withResolvers()]
  const {app,home,asked}=await arcade(page,async(_,n)=>{await gates[n-1]?.promise;return n===1 ? broken : fix})
  const shot=async name=>info.attach(name,{body:await page.screenshot(),contentType:'image/png'})
  const now=scope=>scope.locator('[aria-current=step]')
  try {
    await start(page,home,'A tarot card game')
    await expect(now(page.getByRole('dialog'))).toContainText('Writing your game')
    await shot('dialog')
    await button(page,'Keep browsing').click()
    await button(page,'Your profile').click()
    await page.getByRole('button',{name:/^My games/}).click()
    const card=page.getByRole('status',{name:'Being made'})
    await expect(now(card)).toContainText('Writing your game')
    await shot('My games')
    gates[0].resolve()
    await expect(now(card)).toContainText('Playing it to find problems')
    await expect(now(card)).toContainText('Fixing and improving it',{timeout:50000})
    expect(asked[1].schema).not.toEqual(craftSchema)
    expect(JSON.parse(asked[1].source).report).toMatch(/Error after 2 seconds.+\(line \d+\)/s)
    gates[1].resolve()
    const ready=page.locator('.game-ready')
    await expect(ready).toContainText('Your game is ready',{timeout:50000})
    await expect(card).toHaveCount(0)
    await expect(page.locator('.tile')).toHaveCount(1)
    expect(asked).toHaveLength(2)
    expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('slop.v1.making')))).toEqual([])
    await button(ready,'Play').click()
    await expect(page.locator('.slide.live iframe:not(.waiting)')).toBeVisible()
  } finally {gates.forEach(gate=>gate.resolve());await app.close()}
})

test('two games can be made at once, and a reload picks both up',async({page},info)=>{
  test.setTimeout(120000)
  await page.setViewportSize({width:390,height:844})
  const hold=Promise.withResolvers()
  let ideas=0
  const {app,home}=await arcade(page,async input=>{
    if(input.schema!==craftSchema)return {...fix,edits:[]}
    const n=++ideas
    await hold.promise
    return {...tarot,title:n===1 ? 'First Table' : 'Second Table'}
  })
  const dialog=page.getByRole('dialog'),making=dialog.getByRole('status',{name:'Being made'})
  try {
    await start(page,home,'A tarot card game')
    await expect(dialog.locator('[aria-current=step]')).toContainText('Writing your game')
    await button(page,'Make another').click()
    await expect(page.getByLabel('Describe your game')).toHaveValue('')
    await page.getByLabel('Describe your game').fill('Another tarot card game')
    await button(page,'Generate').click()
    await expect(making).toHaveCount(2)
    await expect.poll(()=>ideas).toBe(2)
    await info.attach('two at once',{body:await page.screenshot(),contentType:'image/png'})
    await page.reload()
    hold.resolve()
    await button(page,'Your profile').click()
    await page.getByRole('button',{name:/^My games/}).click()
    await expect(page.locator('.tile')).toHaveCount(2,{timeout:90000})
    await expect(page.getByRole('status',{name:'Being made'})).toHaveCount(0)
    const {games}=await (await page.request.get(home+'/api/games')).json()
    expect(games.filter(game=>game.owner==='space_fox').map(game=>game.title).sort()).toEqual(['First Table','Second Table'])
  } finally {hold.resolve();await app.close()}
})

test('a reload during the test picks the game up again',async({page})=>{
  test.setTimeout(120000)
  const hold=Promise.withResolvers()
  const {app,home,asked}=await arcade(page,async(_,n)=>{if(n===2)await hold.promise;return n===1 ? tarot : {...fix,edits:[]}})
  try {
    await start(page,home,'Secret pancake tarot')
    await expect(page.locator('[aria-current=step]')).toContainText('Fixing',{timeout:40000})
    expect(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))).not.toContain('pancake')
    await page.reload()
    hold.resolve()
    await expect(page.locator('.game-ready')).toContainText('Your game is ready',{timeout:60000})
    const {games}=await (await page.request.get(home+'/api/games')).json()
    expect(games.filter(game=>game.owner==='space_fox')).toHaveLength(1)
    expect(asked.length).toBeLessThanOrEqual(3)
  } finally {hold.resolve();await app.close()}
})

test('a game is finished for a maker who left, and shows up when they come back',async({page})=>{
  test.setTimeout(120000)
  const {app,home,asked,later}=await arcade(page,async(_,n)=>n===1 ? tarot : {...fix,edits:[]})
  try {
    await start(page,home,'A tarot card game')
    await expect(page.getByRole('dialog')).toContainText('If you leave Slop, it finishes your game')
    await expect(page.locator('[aria-current=step]')).toContainText('Playing it',{timeout:20000})
    await page.goto('about:blank')
    later(10*60_000)
    await app.studio.tick()
    const made=asked.length
    await page.goto(home+'/explore')
    await expect(page.locator('.game-ready')).toContainText('Your game is ready',{timeout:10000})
    expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('slop.v1.making')))).toEqual([])
    const {games}=await (await page.request.get(home+'/api/games')).json()
    expect(games.filter(game=>game.owner==='space_fox')).toHaveLength(1)
    expect(asked).toHaveLength(made)
  } finally {await app.close()}
})

test('coming back to a locked phone shows the finished game at once',async({page})=>{
  test.setTimeout(120000)
  const {app,home,later}=await arcade(page,async(_,n)=>n===1 ? tarot : {...fix,edits:[]})
  // The test play never reports, as in a page that stands still.
  await page.route('**/games/studio/index.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}))
  const show=(hidden,skip)=>page.evaluate(([hidden,skip])=>{
    const time=Date.now;Date.now=()=>time()+skip
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden})
    document.dispatchEvent(new Event('visibilitychange'))
  },[hidden,skip])
  try {
    await start(page,home,'A tarot card game')
    await expect(page.locator('[aria-current=step]')).toContainText('Playing it',{timeout:20000})
    await show(true,0)
    later(10*60_000)
    await app.studio.tick()
    await show(false,10*60_000)
    await expect(page.locator('.slide.live, .game-ready').first()).toBeVisible({timeout:10000})
    await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('slop.v1.making')))).toEqual([])
    await expect(page.getByRole('alert')).toHaveCount(0)
  } finally {await app.close()}
})

test('a game that never works is not published',async({page})=>{
  test.setTimeout(120000)
  const dead={...tarot,code:tarot.code.replace('function draw() {','function draw() { null.x;')}
  const {app,home}=await arcade(page,async(_,n)=>n===1 ? dead : {...fix,edits:[]})
  try {
    await start(page,home,'A tarot card game')
    await expect(page.getByRole('alert')).toContainText('didn’t come out right',{timeout:60000})
    await expect(page.getByLabel('Describe your game')).toHaveValue('A tarot card game')
  } finally {await app.close()}
})

test('the test finishes games that work and reports no errors',async({page})=>{
  test.setTimeout(120000)
  const {app,home}=await arcade(page,async()=>tarot)
  const {craftGame}=await import('../server/gen/craft.mjs')
  try {
    await page.goto(home+'/explore')
    for(const game of [tarot,catcher,tarot3d,shooter3d]) {
      const result=await page.evaluate(recipe=>new Promise(resolve=>{
        const frame=document.createElement('iframe')
        frame.setAttribute('sandbox','allow-scripts')
        frame.style.cssText='position:fixed;inset:0;width:390px;height:760px;opacity:0'
        addEventListener('message',e=>{
          if(e.source!==frame.contentWindow)return
          const send=(type,extra)=>frame.contentWindow.postMessage({type,...extra},'*')
          if(e.data.type==='slop:recipe')send('slop:build',{recipe})
          if(e.data.type==='slop:ready')send('slop:test')
          if(['slop:tested','slop:failed'].includes(e.data.type)) {frame.remove();resolve(e.data)}
        })
        frame.src='/games/studio/index.html'
        document.body.append(frame)
      }),craftGame(game))
      expect(result,game.title).toMatchObject({type:'slop:tested',errors:0,stopped:false,blank:false})
      expect(result.report).toContain('No errors.')
    }
  } finally {await app.close()}
})
