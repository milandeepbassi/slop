import {test,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'
import {catcher,shooter3d,tarot} from './fixtures/crafted.mjs'

const button=(page,name)=>page.getByRole('button',{name,exact:true})
const better={...tarot,description:'Draw three cards from a brighter deck.',background:'#0a3b46',accent:'#5ff0d0'}

for(const [name,use] of [['small phone',{viewport:{width:320,height:568},isMobile:true,hasTouch:true}],
  ['phone',{viewport:{width:390,height:844},isMobile:true,hasTouch:true}],['desktop',{viewport:{width:1366,height:768}}]])
test.describe(name,()=>{
  test.use(use)
  test('a creator improves and undoes a game, then another player remixes it',async({page},info)=>{
    test.setTimeout(150000)
    const objects=new Map(),errors=[]
    let clock=Date.UTC(2028,0,1,8),reply=tarot
    const app=createArcade({port:0,dataDir:':memory:',generation:{
      env:{SLOP_AI_ENABLED:'1',SLOP_AI_SCHEDULED:'2d',SLOP_AI_PROMPTS:'1',SLOP_MONTHLY_USD:'250'},schedule:false,now:()=>++clock,
      makeProvider:()=>({prepare:()=>({maxMicros:500000,run:async()=>({costMicros:150000,data:{edits:[],...reply}})})}),
      assets:{put:async(k,s)=>objects.set(k,new TextEncoder().encode(s)),get:async k=>objects.get(k)}
    }})
    const home='http://127.0.0.1:'+(await app.listen()).port,headers={origin:home}
    page.on('pageerror',e=>errors.push(e.message))
    // Let sheets finish sliding in before taking a picture.
    const shot=async step=>await page.waitForTimeout(400)||info.attach(step,{body:await page.screenshot(),contentType:'image/png'})
    const live=page.locator('.slide.live iframe:not(.waiting)')
    const background=()=>page.frameLocator('.slide.live iframe').locator('canvas:visible')
      .evaluate(c=>[...c.getContext('2d').getImageData(2,c.height/2,1,1).data].slice(0,3))
    // Buttons sit beside the game on desktop and over it on phones.
    const change=label=>page.locator('.change-buttons:visible').getByRole('button',{name:label,exact:true})
    try {
      await page.request.post(home+'/api/profile/claim',{headers,data:{username:'space_fox'}})
      const {id}=await (await page.request.post(home+'/api/generation',{headers,data:{prompt:'A tarot game'}})).json()
      await page.goto(home+'/g/'+id)
      await expect(live).toBeVisible()
      const old=await background()
      await shot('feed')
      await change('Improve').click()
      await expect(page.locator('#prompt-privacy')).toContainText('replaces this one')
      await expect(button(page,'Undo the last improvement')).toHaveCount(0)
      await page.getByLabel('What should change?').fill('Use a brighter deck')
      await shot('improve')
      clock+=2000
      reply=better
      await page.locator('dialog').getByRole('button',{name:'Improve',exact:true}).click()
      await expect(page.locator('dialog')).toHaveCount(0)
      await expect(page).toHaveURL(home+'/g/'+id)
      await expect(live).toBeVisible()
      await expect.poll(background).not.toEqual(old)
      await change('Improve').click()
      await button(page,'Undo the last improvement').click()
      await shot('undo')
      await button(page,'Discard the current version?').click()
      await expect(page.locator('dialog')).toHaveCount(0)
      await expect(live).toBeVisible()
      await expect.poll(background).toEqual(old)

      await page.request.post(home+'/api/profile/logout',{headers,data:{}})
      await page.request.post(home+'/api/profile/claim',{headers,data:{username:'moon_frog'}})
      await page.reload()
      await expect(live).toBeVisible()
      await expect(change('Remix')).toBeVisible()
      await expect(change('Improve')).toHaveCount(0)
      await change('Remix').click()
      await page.getByLabel('How should your version differ?').fill('Make it about pancakes')
      await expect(page.locator('#prompt-privacy')).toContainText('@moon_frog and credits the original')
      await shot('remix')
      clock+=2000
      reply=catcher
      await page.locator('dialog').getByRole('button',{name:'Remix',exact:true}).click()
      // It is played by a test first, which takes a moment.
      await expect(page).not.toHaveURL(home+'/g/'+id,{timeout:60000})
      await expect(live).toBeVisible()
      await expect(page.getByText('Remixed by').locator('visible=true')).toContainText('@moon_frog')
      await page.getByRole('button',{name:'Game details'}).locator('visible=true').click()
      await shot('details')
      await page.getByRole('button',{name:/^Remixed from Velvet Tarot by @space_fox/}).click()
      await expect(page).toHaveURL(home+'/g/'+id)

      // Slop's own games can be remixed by anyone, and improved by nobody.
      for(const id of ['putt','rush']) {
        await page.goto(home+'/g/'+id)
        await expect(live).toBeVisible()
        await expect(change('Remix')).toBeVisible()
        await expect(change('Improve')).toHaveCount(0)
        if(name!=='desktop') {
          const pill=await change('Remix').boundingBox(),next=await button(page,'Next game').boundingBox()
          expect(pill.x+pill.width).toBeLessThanOrEqual(next.x)
        }
        await shot(id)
      }
      await change('Remix').click()
      await expect(page.getByText('new game from this one’s idea')).toBeVisible()
      await shot('remix a Slop game')
      await page.getByLabel('How should your version differ?').fill('Race on the moon')
      clock+=2000
      reply=shooter3d
      await page.locator('dialog').getByRole('button',{name:'Remix',exact:true}).click()
      await expect(page).not.toHaveURL(home+'/g/rush',{timeout:60000})
      await expect(live).toBeVisible()
      await shot('3D remix')
      await page.getByRole('button',{name:'Game details'}).locator('visible=true').click()
      await page.getByRole('button',{name:/^Remixed from Sunset Rush by Slop Arcade/}).click()
      await expect(page).toHaveURL(home+'/g/rush')
      expect(errors).toEqual([])
    } finally {await app.close()}
  })
})
