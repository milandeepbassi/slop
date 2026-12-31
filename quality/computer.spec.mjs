import {test,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'

const button=(page,name)=>page.getByRole('button',{name,exact:true}),pc='00000000-0000-4000-8000-000000000001'

test.use({viewport:{width:390,height:844}})
test('a phone starts a game on the computer at home and publishes it',async({page},info)=>{
  const app=createArcade({port:0,dataDir:':memory:',generation:{schedule:false,env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1',SLOP_WEEKLY_USD:'60'},
    makeProvider:()=>({prepare:()=>({maxMicros:500000,run(){throw Error('The computer makes it')}})}),assets:{put:async()=>{},get:async()=>null}}})
  const home='http://127.0.0.1:'+(await app.listen()).port
  const post=async(path,data)=>(await page.request.post(home+'/api'+path,{headers:{origin:home},data})).json()
  const report=data=>post('/generation',{computer:{id:pc,able:true,...data}})
  const shot=async name=>info.attach(name,{body:await page.screenshot(),contentType:'image/png'})
  // Coming back to Slop asks again at once.
  const look=()=>page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  const sheet=page.getByRole('dialog'),idea='A lighthouse keeper who guides ships through a storm. '.repeat(6).trim()
  try {
    await post('/profile/claim',{username:'space_fox'})
    await report({take:0})
    await page.goto(home+'/explore')
    await button(page,'Generate a game').click()
    await expect(sheet).toContainText('Your computer makes this with your own AI plan')
    await button(sheet,'Let Slop make it instead').click()
    await expect(button(sheet,'Generate')).toBeVisible()
    await button(sheet,'Use my computer').click()
    await sheet.getByLabel('Describe your game').fill(idea)
    await shot('sheet')
    await button(sheet,'Make it on my computer').click()
    await expect(sheet).toContainText('Waiting for your computer')
    await shot('sent')
    const {orders:[order]}=await report({take:1})
    expect(order).toMatchObject({idea,state:'making'})
    await button(sheet,'Keep browsing').click()
    await button(page,'Your profile').click()
    await page.getByRole('button',{name:/^My games/}).click()
    const card=page.locator('.computer-game')
    await expect(card).toContainText('Your computer is making it')
    const say=game=>report({take:0,games:[{id:order.id,title:'Lantern Keeper',...game}]})
    await say({state:'making',note:'Ghost ships'})
    await look()
    await expect(card).toContainText('Lantern Keeper')
    await expect(card).toContainText('Ghost ships')
    await shot('making')
    await say({state:'ready',screens:'desktop'})
    await look()
    await expect(card).toContainText('everyone can play it on a computer')
    await button(card,'Publish').click()
    await expect(card).toContainText('Publishing')
    expect((await say({state:'ready'})).orders[0].state).toBe('publish')
    await say({state:'published',game:'ai-'+'a'.repeat(24)})
    await look()
    await expect(card).toHaveCount(0)
  } finally {await app.close()}
})
test('without a computer that is awake, Slop makes the game',async({page},info)=>{
  const app=createArcade({port:0,dataDir:':memory:',generation:{schedule:false,env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1',SLOP_WEEKLY_USD:'60'},
    makeProvider:()=>({prepare:()=>({maxMicros:500000,run(){throw Error('Not asked')}})}),assets:{put:async()=>{},get:async()=>null}}})
  const home='http://127.0.0.1:'+(await app.listen()).port,sheet=page.getByRole('dialog')
  try {
    await page.request.post(home+'/api/profile/claim',{headers:{origin:home},data:{username:'space_fox'}})
    await page.goto(home+'/explore')
    await button(page,'Generate a game').click()
    await expect(button(sheet,'Generate')).toBeVisible()
    await expect(sheet.locator('.computer-note')).toHaveCount(0)
    await page.request.post(home+'/api/generation',{headers:{origin:home},data:{computer:{id:pc,able:true}}})
    await app.store.generationDb.prepare('UPDATE maker_computers SET seen_ms=seen_ms-200000').run()
    await page.reload()
    await button(page,'Generate a game').click()
    await expect(sheet).toContainText('Your computer is asleep, or Slop Maker isn’t open, so Slop makes this one.')
    await expect(button(sheet,'Generate')).toBeVisible()
    await info.attach('asleep',{body:await page.screenshot(),contentType:'image/png'})
  } finally {await app.close()}
})
