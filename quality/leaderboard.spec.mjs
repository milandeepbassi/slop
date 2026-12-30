import {test,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'

for(const [name,use] of [['small phone',{viewport:{width:320,height:568},isMobile:true,hasTouch:true}],
  ['phone',{viewport:{width:390,height:844},isMobile:true,hasTouch:true}],['desktop',{viewport:{width:1366,height:768}}]])
test.describe(name,()=>{
  test.use(use)
  test('a finished run joins the leaderboard and keeps its place after claiming a name',async({page,playwright},info)=>{
    const app=createArcade({port:0,dataDir:':memory:'})
    const home='http://127.0.0.1:'+(await app.listen()).port,headers={origin:home}
    const path=home+'/api/games/rush/comments'
    const shot=async step=>await page.waitForTimeout(400)||info.attach(step,{body:await page.screenshot(process.env.SHOTS?{path:process.env.SHOTS+'/'+name+'-'+step+'.png'}:{}),contentType:'image/png'})
    const others=[]
    try {
      for(const [i,score] of [900,700,300].entries()) {
        const player=await playwright.request.newContext()
        others.push(player)
        if(i===0)await player.post(home+'/api/profile/claim',{headers,data:{username:'turbo_otter'}})
        expect((await player.post(path,{headers,data:{score}})).ok()).toBe(true)
      }
      await page.goto(home+'/g/rush')
      await expect(page.locator('.slide.live iframe:not(.waiting)')).toBeVisible()
      await shot('feed')
      const finish=score=>page.frames().find(f=>f.url().includes('/games/rush/'))
        .evaluate(n=>parent.postMessage({type:'slop:score',score:n},'*'),score)
      await finish(500)
      const place=page.getByRole('button',{name:'Leaderboard, you’re number 3'})
      await expect(place).toBeInViewport({ratio:1})
      await expect(page.getByRole('button',{name:'Challenge a friend'})).toBeInViewport({ratio:1})
      await shot('run')
      await place.click()
      const board=page.getByRole('dialog',{name:'Leaderboard'})
      await expect(board.locator('.score-row')).toHaveCount(4)
      await expect(board.locator('.score-row').first()).toContainText('@turbo_otter')
      await expect(board.locator('.score-row.mine')).toContainText('500')
      await shot('board')
      await board.getByRole('button',{name:'Claim a username'}).click()
      await page.getByRole('textbox',{name:'Username'}).fill('space_fox')
      await page.getByRole('button',{name:'Claim username'}).last().click()
      await page.getByRole('button',{name:'I saved my code'}).click()
      await expect(board.locator('.score-row.mine')).toContainText('@space_fox')
      await expect(board.locator('.score-row')).toHaveCount(4)
      await expect(board.getByRole('button',{name:'Claim a username'})).toHaveCount(0)
      await shot('claimed')
      await board.getByRole('button',{name:'Close'}).click()
      // The action beside the game opens the same board, before or after a run.
      await page.reload()
      await page.locator('.board-btn:visible').click()
      await expect(board.locator('.score-row.mine')).toContainText('@space_fox')
    } finally {for(const player of others)await player.dispose();await app.close()}
  })
})
