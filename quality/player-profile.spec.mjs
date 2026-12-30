import {test,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'

const adminKey='a'.repeat(40)
for(const [name,use] of [['small phone',{viewport:{width:320,height:568},isMobile:true,hasTouch:true}],
  ['medium phone',{viewport:{width:360,height:740},isMobile:true,hasTouch:true}],
  ['phone',{viewport:{width:390,height:844},isMobile:true,hasTouch:true}],['desktop',{viewport:{width:1366,height:768}}]])
test.describe(name,()=>{
  test.use(use)
  test('a username opens that player’s games and scores, and Back returns',async({page,playwright})=>{
    const app=createArcade({port:0,dataDir:':memory:',adminKey,generation:{
      env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1',SLOP_MONTHLY_USD:'250'},schedule:false,
      makeProvider:()=>({prepare:()=>({maxMicros:1,run:async()=>{throw Error('unused')}})}),
      assets:{put:async()=>{},get:async()=>null}
    }})
    const home='http://127.0.0.1:'+(await app.listen()).port,headers={origin:home}
    const player=await playwright.request.newContext()
    const send=async(path,data,method='post')=>{
      const res=await player[method](home+'/api'+path,{headers:{...headers,...(path.startsWith('/admin') && {authorization:'Bearer '+adminKey})},data})
      expect(res.ok(),path+' '+await res.text()).toBe(true)
      return res.json()
    }
    const shot=async step=>process.env.SHOTS && (await page.waitForTimeout(500),page.screenshot({path:process.env.SHOTS+'/'+name+'-'+step+'.png'}))
    try {
      await send('/profile/claim',{username:'turbo_otter'})
      for(const title of ['Otter Slide','River Rush Deluxe']) {
        const {submission}=await send('/submissions',{title,description:'Slide down the river.',controls:'Tap to jump.',category:'Arcade',
          url:'https://games.example.com/'+title.length,contact:'otter@example.com',rights:true})
        await send('/admin/submissions/'+submission.id,{status:'approved',note:'',expectedUpdatedAt:submission.updatedAt},'patch')
      }
      await send('/games/rush/comments',{score:900})
      await send('/games/stack/comments',{score:31})
      await send('/games/rush/comments',{text:'Brake late on the coast road'})
      await page.route('https://games.example.com/**',route=>route.fulfill({contentType:'text/html',body:'<body style="background:#234">'}))
      const overflows=()=>page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)
      const title=page.getByRole('heading',{name:'@turbo_otter',level:1})

      await page.goto(home+'/g/rush')
      // Slop's own games lead to their maker's profile, not to other sites.
      const credit=page.locator('.creator:visible').getByRole('button',{name:'View @milanbassi’s profile'})
      await expect(credit).toBeInViewport({ratio:1})
      await expect(credit).toHaveText('Made by @milanbassi')
      await expect(page.locator('.change-buttons:visible').getByRole('button',{name:'Remix'})).toBeInViewport({ratio:1})
      expect(await credit.locator('.one-line').evaluate(n=>n.scrollWidth<=n.clientWidth)).toBe(true)
      await expect(page.getByRole('link',{name:/GitHub| on X/})).toHaveCount(0)
      // On a phone they share a line with the swipe button.
      if(name!=='desktop') {
        const remix=await page.locator('.change-buttons:visible').boundingBox()
        const swipe=await page.locator('.swipe-bar').getByRole('button',{name:'Next game'}).boundingBox()
        expect(remix.x+remix.width).toBeLessThanOrEqual(swipe.x+1)
      }
      await expect(page.locator('.creator:visible').getByRole('button',{name:'Follow @milanbassi'})).toBeInViewport({ratio:1})
      await shot('original')
      await page.locator('.board-btn:visible').click()
      const board=page.getByRole('dialog',{name:'Leaderboard'})
      await board.getByRole('button',{name:'View @turbo_otter’s profile'}).click()
      await expect(title).toBeVisible()
      await expect(page.locator('.player-stats')).toContainText('2 games')
      await expect(page.locator('.player-page .tile')).toHaveCount(2)
      await expect(page.locator('.player-scores li')).toHaveCount(2)
      await expect(page.locator('.player-page')).not.toContainText('otter@example.com')
      expect(await overflows()).toBe(false)
      await shot('profile')
      await page.getByRole('button',{name:'Back',exact:true}).click()
      await expect(board).toBeVisible()
      await board.getByRole('button',{name:'Close'}).click()

      await page.locator('.comments-btn:visible').click()
      await page.getByRole('dialog',{name:'Comments'}).getByRole('button',{name:'View @turbo_otter’s profile'}).click()
      await expect(title).toBeVisible()
      // The link works on its own, and a game's maker leads back to the profile.
      await page.reload()
      await expect(title).toBeVisible()
      await page.getByRole('button',{name:'Play Otter Slide'}).click()
      const maker=page.locator('.creator:visible').getByRole('button',{name:'View @turbo_otter’s profile'})
      await expect(maker).toBeInViewport({ratio:1})
      await shot('game')
      await maker.click()
      await expect(title).toBeVisible()
      await page.getByRole('button',{name:/^Play Sunset Rush, number 1/}).click()
      await expect(page).toHaveURL(home+'/g/rush')

      await page.goto(home+'/explore?player=nobody_here')
      await expect(page.getByRole('heading',{name:'Player not found'})).toBeVisible()
      await shot('missing')
    } finally {await player.dispose();await app.close()}
  })
})
