import {test,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'

const adminKey='a'.repeat(40)
for(const [name,use] of [['small phone',{viewport:{width:320,height:568},isMobile:true,hasTouch:true}],['desktop',{viewport:{width:1366,height:768}}]])
test.describe(name,()=>{
  test.use(use)
  test('a visitor’s play reaches the maker’s stats',async({page,context,browser})=>{
    const app=createArcade({port:0,dataDir:':memory:',adminKey})
    const home='http://127.0.0.1:'+(await app.listen()).port,headers={origin:home}
    const visitor=await browser.newContext(use)
    const send=async(path,data,method='post')=>{
      const res=await context.request[method](home+'/api'+path,{headers:{...headers,...(path.startsWith('/admin') && {authorization:'Bearer '+adminKey})},data})
      expect(res.ok(),path+' '+await res.text()).toBe(true)
      return res.json()
    }
    const shot=async step=>process.env.SHOTS && (await page.waitForTimeout(500),page.screenshot({path:process.env.SHOTS+'/'+name+'-'+step+'.png'}))
    try {
      await send('/profile/claim',{username:'turbo_otter'})
      const ids=[]
      for(const title of ['Otter Slide','River Rush Deluxe']) {
        const {submission}=await send('/submissions',{title,description:'Slide down the river.',controls:'Tap to jump.',category:'Arcade',
          url:'https://games.example.com/'+title.length,contact:'otter@example.com',rights:true})
        await send('/admin/submissions/'+submission.id,{status:'approved',note:'',expectedUpdatedAt:submission.updatedAt},'patch')
        ids.push(submission.id)
      }
      const guest=await visitor.newPage()
      const visits=[]
      guest.on('request',r=>{const visit=r.method()==='POST' && r.url().endsWith('/comments') && r.postDataJSON().visit;if(visit)visits.push([r.url().split('/').at(-2),visit])})
      await guest.route('https://games.example.com/**',route=>route.fulfill({contentType:'text/html',
        body:'<body style="background:#234"><button onclick="parent.postMessage({type:\'slop:play\'},\'*\')">Go</button>'}))
      await guest.goto(home+'/g/'+ids[0])
      await guest.getByRole('button',{name:'Play game'}).click()
      await guest.frameLocator('.slide.live iframe').getByRole('button',{name:'Go'}).click()
      await expect(guest.locator('.feed')).toHaveClass(/in-play/)
      await guest.waitForTimeout(2200)
      await guest.locator('.deck').focus()
      await guest.keyboard.press('j')
      await expect.poll(()=>visits.length).toBe(1)
      expect(visits[0][0]).toBe(ids[0])
      expect(visits[0][1].played).toBe(true)
      expect(visits[0][1].seconds).toBeGreaterThanOrEqual(2)
      expect(visits[0][1].seconds).toBeLessThan(20)
      // Looking at a game without playing it isn't a play.
      await guest.goto(home+'/g/'+ids[1])
      await guest.waitForTimeout(1500)
      await guest.locator('.deck').focus()
      await guest.keyboard.press('j')
      await expect.poll(()=>visits.filter(([id])=>id===ids[1]).map(v=>v[1])).toEqual([{played:false,seconds:0}])

      await page.goto(home+'/me')
      await page.getByRole('button',{name:'My games',exact:true}).click()
      await shot('entry')
      await page.getByRole('button',{name:/^Game stats/}).click()
      const sheet=page.locator('dialog.game-stats[open]')
      await expect(sheet.locator('.stat-tiles')).toContainText('of 1 who saw them')
      await expect(sheet.locator('.stat-tiles dd').nth(1)).toHaveText('1')
      await expect(sheet.locator('.daily-bars i')).toHaveCount(28)
      await sheet.locator('.daily-bars').focus()
      await page.keyboard.press('End')
      // A mouse left resting where the chart appears doesn't change the day.
      await sheet.locator('.daily-bars span').nth(14).dispatchEvent('pointerover')
      await sheet.locator('.daily-bars span').nth(14).dispatchEvent('pointermove')
      await expect(sheet.locator('figcaption')).toContainText('1 play on')
      await shot('all')
      await sheet.getByRole('button',{name:/River Rush Deluxe/}).click()
      await expect(sheet.getByRole('heading',{level:2})).toHaveText('River Rush Deluxe')
      await expect(sheet.locator('.stat-tiles dd').first()).toHaveText('0')
      expect(await sheet.evaluate(n=>n.scrollWidth<=n.clientWidth)).toBe(true)
      await shot('one')
      await sheet.getByRole('button',{name:'Back'}).click()
      await expect(sheet.locator('.stat-games li')).toHaveCount(2)
    } finally {await visitor.close();await app.close()}
  })
})
