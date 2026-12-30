import {test,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'

const adminKey='a'.repeat(40)
for(const [name,use] of [['small phone',{viewport:{width:320,height:568},isMobile:true,hasTouch:true}],
  ['phone',{viewport:{width:390,height:844},isMobile:true,hasTouch:true}],['desktop',{viewport:{width:1366,height:768}}]])
test.describe(name,()=>{
  test.use(use)
  test('a guest follows a game’s maker, then finds their next game',async({page,playwright})=>{
    const app=createArcade({port:0,dataDir:':memory:',adminKey})
    const home='http://127.0.0.1:'+(await app.listen()).port,headers={origin:home}
    const maker=await playwright.request.newContext()
    const send=async(path,data,method='post')=>{
      const res=await maker[method](home+'/api'+path,{headers:{...headers,...(path.startsWith('/admin') && {authorization:'Bearer '+adminKey})},data})
      expect(res.ok(),path+' '+await res.text()).toBe(true)
      return res.json()
    }
    const publish=async title=>{
      const {submission}=await send('/submissions',{title,description:'Slide down the river.',controls:'Tap to jump.',category:'Arcade',
        url:'https://games.example.com/'+title.length,contact:'otter@example.com',rights:true})
      await send('/admin/submissions/'+submission.id,{status:'approved',note:'',expectedUpdatedAt:submission.updatedAt},'patch')
      return submission.id
    }
    const shot=async step=>process.env.SHOTS && (await page.waitForTimeout(2700),page.screenshot({path:process.env.SHOTS+'/'+name+'-'+step+'.png'}))
    const overflows=()=>page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)
    const you=page.locator('.account:visible,.bottom-nav button:visible').last()
    try {
      await send('/profile/claim',{username:'turbo_otter_the_2nd'})
      const first=await publish('Otter Slide')
      await page.route('https://games.example.com/**',route=>route.fulfill({contentType:'text/html',body:'<body style="background:#234">'}))
      await page.goto(home+'/g/'+first)
      const follow=page.locator('.creator:visible').getByRole('button',{name:'Follow @turbo_otter_the_2nd'})
      await expect(follow).toBeInViewport({ratio:1})
      await shot('game')
      await follow.click()
      const sheet=page.locator('dialog.profile-sheet[open]')
      await sheet.getByLabel('Username',{exact:true}).fill('moon_pilot')
      await sheet.getByRole('button',{name:'Claim username',exact:true}).click()
      await sheet.getByRole('button',{name:'I saved my code',exact:true}).click()
      const unfollow=page.locator('.creator:visible').getByRole('button',{name:'Unfollow @turbo_otter_the_2nd'})
      await expect(unfollow).toBeVisible()
      // Games that were already out when you follow aren't news.
      await expect(page.locator('.fresh-dot')).toHaveCount(0)
      await shot('followed')

      await publish('River Rush Deluxe')
      await page.reload()
      await expect(unfollow).toBeVisible()
      await expect(you.locator('.fresh-dot')).toBeVisible()
      await you.click()
      await shot('you')
      await page.getByRole('button',{name:/^Following/}).click()
      await expect(page.locator('.library .tile')).toHaveCount(2)
      await expect(page.locator('.library .tile').first()).toContainText('River Rush Deluxe')
      await expect(page.locator('.fresh-dot,.fresh-count')).toHaveCount(0)
      expect(await overflows()).toBe(false)
      await shot('following')

      await page.getByRole('button',{name:'View @turbo_otter_the_2nd’s profile'}).click()
      const stats=page.locator('.player-stats')
      await expect(stats).toContainText('1 follower')
      expect(await overflows()).toBe(false)
      await shot('profile')
      await page.locator('.player-page').getByRole('button',{name:'Unfollow @turbo_otter_the_2nd'}).click()
      await expect(stats).toContainText('0 followers')
      await page.getByRole('button',{name:'Back',exact:true}).click()
      await page.getByRole('button',{name:/^Following/}).click()
      await expect(page.getByRole('heading',{name:'You’re not following anyone yet'})).toBeVisible()
    } finally {await maker.dispose();await app.close()}
  })
})
