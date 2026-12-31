import {test,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'
import {tarot} from './fixtures/crafted.mjs'

const adminKey='k'.repeat(32)
for(const [name,use] of [['small phone',{viewport:{width:320,height:568},isMobile:true,hasTouch:true}],
  ['phone',{viewport:{width:390,height:844},isMobile:true,hasTouch:true}],['desktop',{viewport:{width:1366,height:768}}]])
test.describe(name,()=>{
  test.use(use)
  test('a player reports a crash and its creator can ask AI to fix it',async({page,playwright},info)=>{
    const objects=new Map(),code='return {start(){},\ndraw(){\nconst deck=[];\ndeck[0].name.trim()}}'
    let runs=0
    const app=createArcade({port:0,dataDir:':memory:',adminKey,generation:{
      env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1',SLOP_WEEKLY_USD:'60'},schedule:false,now:()=>Date.UTC(2028,0,1,8),
      makeProvider:()=>({prepare:()=>({maxMicros:500000,run:async()=>{runs++;return {costMicros:150000,data:{...tarot,code}}}})}),
      assets:{put:async(k,s)=>objects.set(k,new TextEncoder().encode(s)),get:async k=>objects.get(k)}
    }})
    const home='http://127.0.0.1:'+(await app.listen()).port,headers={origin:home}
    const creator=await playwright.request.newContext()
    const shot=async step=>await page.waitForTimeout(400)||info.attach(step,{body:await page.screenshot(),contentType:'image/png'})
    const panel=page.locator('.slide.live .player-error')
    try {
      await creator.post(home+'/api/profile/claim',{headers,data:{username:'space_fox'}})
      const {id}=await (await creator.post(home+'/api/generation',{headers,data:{prompt:'A tarot game'}})).json()
      await page.goto(home+'/g/'+id)
      await expect(panel).toContainText('This game hit a bug')
      await expect(panel.getByRole('button',{name:'Fix with AI'})).toHaveCount(0)
      await panel.getByRole('button',{name:'Report this bug'}).click()
      await expect(panel.getByRole('button',{name:'Reported, thank you'})).toBeDisabled()
      await shot('reported')
      const {reports}=await (await creator.get(home+'/api/admin/queue',{headers:{authorization:'Bearer '+adminKey}})).json()
      expect(reports).toHaveLength(1)
      expect(reports[0].details).toMatch(/undefined.*\(line 4\)/)
      expect((await creator.get(home+'/api/games/'+id)).status()).toBe(200)

      await page.context().addCookies((await creator.storageState()).cookies)
      await page.reload()
      await expect(panel.getByRole('button',{name:'Report this bug'})).toBeVisible()
      await shot('creator')
      for(const button of await panel.getByRole('button').all())await expect(button).toBeInViewport({ratio:1})
      await panel.getByRole('button',{name:'Fix with AI'}).click()
      await expect(page.getByLabel('What should change?')).toHaveValue(/^Fix this crash .+undefined/)
      await shot('fix')
      expect(runs).toBe(1)
    } finally {await creator.dispose();await app.close()}
  })
})

test('a game that keeps failing reports the error behind it',async({page})=>{
  const objects=new Map(),code='return {start(){},\nupdate(){\nnull.speed},\ndraw(){}}'
  const app=createArcade({port:0,dataDir:':memory:',adminKey,generation:{
    env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1',SLOP_WEEKLY_USD:'60'},schedule:false,now:()=>Date.UTC(2028,0,1,8),
    makeProvider:()=>({prepare:()=>({maxMicros:500000,run:async()=>({costMicros:150000,data:{...tarot,code}})})}),
    assets:{put:async(k,s)=>objects.set(k,new TextEncoder().encode(s)),get:async k=>objects.get(k)}
  }})
  const home='http://127.0.0.1:'+(await app.listen()).port,headers={origin:home}
  const panel=page.locator('.slide.live .player-error'),live=page.locator('.slide.live iframe:not(.waiting)')
  try {
    await page.request.post(home+'/api/profile/claim',{headers,data:{username:'space_fox'}})
    const {id}=await (await page.request.post(home+'/api/generation',{headers,data:{prompt:'A tarot game'}})).json()
    await page.goto(home+'/g/'+id)
    await expect(live).toBeVisible()
    // The first press on a new frame can be missed.
    await expect(async()=>{
      if(!await panel.isVisible())await live.click()
      await expect(panel).toBeVisible({timeout:3000})
    }).toPass()
    await panel.getByRole('button',{name:'Report this bug'}).click()
    await expect(panel.getByRole('button',{name:'Reported, thank you'})).toBeVisible()
    const {reports}=await (await page.request.get(home+'/api/admin/queue',{headers:{authorization:'Bearer '+adminKey}})).json()
    expect(reports[0].details).toMatch(/null.*\(line 3\)/)
  } finally {await app.close()}
})

test('a game whose frame opens another page is closed',async({page})=>{
  const objects=new Map()
  const app=createArcade({port:0,dataDir:':memory:',generation:{
    env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1',SLOP_WEEKLY_USD:'60'},schedule:false,now:()=>Date.UTC(2028,0,1,8),
    makeProvider:()=>({prepare:()=>({maxMicros:500000,run:async()=>({costMicros:150000,data:tarot})})}),
    assets:{put:async(k,s)=>objects.set(k,new TextEncoder().encode(s)),get:async k=>objects.get(k)}
  }})
  const home='http://127.0.0.1:'+(await app.listen()).port,headers={origin:home}
  const live=page.locator('.slide.live iframe:not(.waiting)'),panel=page.locator('.slide.live .player-error')
  try {
    await page.request.post(home+'/api/profile/claim',{headers,data:{username:'space_fox'}})
    const {id}=await (await page.request.post(home+'/api/generation',{headers,data:{prompt:'A tarot game'}})).json()
    await page.goto(home+'/g/'+id)
    await expect(live).toBeVisible()
    await expect(panel).toHaveCount(0)
    await (await (await live.elementHandle()).contentFrame()).evaluate(()=>{location.href='about:blank'})
    await expect(panel).toBeVisible()
    await expect(page.locator('.slide.live iframe')).toHaveCount(0)
    await panel.getByRole('button',{name:/again|restart|reload/i}).first().click()
    await expect(live).toBeVisible()
    await expect(panel).toHaveCount(0)
  } finally {await app.close()}
})
