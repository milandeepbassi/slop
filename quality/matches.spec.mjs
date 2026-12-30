import {test,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'

const button=(page,name)=>page.getByRole('button',{name,exact:true})
const status=page=>page.locator('.match-status strong')
const board=page=>page.frameLocator('.match-stage iframe').locator('#play')
test('a friend link plays turns across browsers, persists and keeps spectators read-only',async({browser})=>{
  test.setTimeout(85000)
  const app=createArcade({port:0,dataDir:':memory:'})
  const {port}=await app.listen()
  const home='http://127.0.0.1:'+port
  const errors=[]
  const contexts=[]
  async function player(width,height){
    const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,reducedMotion:'reduce'})
    contexts.push(context)
    const page=await context.newPage()
    page.on('pageerror',e=>errors.push(e.message))
    return page
  }
  async function takeTurn(page){
    await expect(board(page)).toHaveAttribute('aria-disabled','false',{timeout:13000})
    const box=await board(page).boundingBox()
    const response=page.waitForResponse(r=>r.url().endsWith('/move'))
    await page.touchscreen.tap(box.x+box.width*.46,box.y+box.height*.35)
    expect((await response).ok()).toBeTruthy()
  }
  try{
    const host=await player(390,844)
    await host.goto(home+'/explore')
    await button(host,'2 players').tap()
    await expect(host.locator('.tile')).toHaveCount(1)
    await button(host,'Play Pocket Putt').tap()
    await button(host,'Play 2-player').tap()
    await button(host,'Invite a friend').tap()
    await expect(status(host)).toHaveText('Your turn')
    const link=host.url()
    expect(link).toMatch(/\/g\/putt\?match=[0-9a-f]{32}$/)
    await expect(host.locator('iframe')).toHaveCount(1)
    await expect(host.locator('iframe')).not.toHaveAttribute('src',/match=/)
    await button(host,'Share match').tap()
    await expect(host.getByLabel('Match link')).toHaveValue(link)
    await button(host,'Close').tap()
    const guest=await player(320,635)
    await guest.goto(link)
    await expect(button(guest,'Join game')).toBeVisible()
    await expect(board(guest)).toHaveAttribute('aria-disabled','true')
    await takeTurn(host)
    await expect(status(host)).toHaveText('Waiting for a friend')
    await button(guest,'Join game').tap()
    await expect(status(guest)).toHaveText('Your turn')
    await takeTurn(guest)
    await expect(status(guest)).toHaveText('Their turn')
    await expect(status(host)).toHaveText('Your turn',{timeout:12000})
    await host.reload()
    await expect(status(host)).toHaveText('Your turn')
    await button(host,'Leave match').tap()
    await button(host,'Your profile').tap()
    await host.locator('.match-track button').first().tap()
    await expect(host).toHaveURL(link)
    await expect(status(host)).toHaveText('Your turn')
    const visitor=await player(393,780)
    await visitor.goto(link)
    await expect(status(visitor)).toHaveText('Spectating')
    await expect(button(visitor,'Join game')).toHaveCount(0)
    await expect(board(visitor)).toHaveAttribute('aria-disabled','true')
    await takeTurn(host)
    await expect(status(host)).toHaveText('Their turn')
    await guest.reload()
    await expect(status(guest)).toHaveText('Your turn')
    await visitor.goto(home+'/g/putt?match='+'0'.repeat(32))
    await expect(visitor.getByRole('heading',{name:'Match unavailable'})).toBeVisible()
    expect(errors).toEqual([])
  }finally{
    for(const c of contexts)await c.close()
    await app.close()
  }
})

test('searching pairs strangers, tells the first player, and counts who is here',async({browser})=>{
  test.setTimeout(85000)
  const app=createArcade({port:0,dataDir:':memory:'})
  const {port}=await app.listen()
  const home='http://127.0.0.1:'+port
  const contexts=[],errors=[]
  async function player(options){
    const context=await browser.newContext({reducedMotion:'reduce',...options})
    contexts.push(context)
    const page=await context.newPage()
    page.on('pageerror',e=>errors.push(e.message))
    return page
  }
  const shot=async(page,name)=>process.env.SHOTS && await page.waitForTimeout(700)===undefined && page.screenshot({path:process.env.SHOTS+'/'+name+'.png'})
  const phone={viewport:{width:390,height:844},hasTouch:true,isMobile:true}
  try{
    const ann=await player(phone)
    await ann.goto(home+'/g/putt')
    await button(ann,'Play 2-player').tap()
    await shot(ann,'choose')
    await button(ann,'Find an opponent').tap()
    await expect(status(ann)).toHaveText('Your turn')
    await expect(ann.locator('.match-status span')).toContainText('while we look')
    await expect(board(ann)).toHaveAttribute('aria-disabled','false',{timeout:13000})
    await shot(ann,'searching')
    const link=ann.url()
    // Keep swiping while the search stays open.
    await button(ann,'Leave match').tap()
    const bob=await player({viewport:{width:1440,height:900}})
    await bob.goto(home+'/g/stack')
    await expect(bob.getByText('Someone wants to play')).toBeVisible()
    await expect(bob.locator('.top-end .swiping')).toHaveText('2 people swiping')
    await shot(bob,'offer-pc')
    const cat=await player(phone)
    await cat.goto(home+'/g/stack')
    await expect(cat.getByText('Someone wants to play')).toBeVisible()
    await expect(cat.locator('.mobile-brand .swiping')).toHaveText('3 people swiping')
    await shot(cat,'offer-phone')
    await button(cat,'Not now').tap()
    await expect(cat.getByText('Someone wants to play')).toHaveCount(0)
    await shot(cat,'count-phone')
    await bob.locator('.match-card').getByRole('button',{name:'Play'}).click()
    await expect(bob).toHaveURL(link)
    await expect(status(bob)).toHaveText('Their turn')
    await expect(ann.getByText('You’ve got an opponent')).toBeVisible({timeout:40000})
    await shot(ann,'found')
    await ann.locator('.match-card').getByRole('button',{name:'Play'}).tap()
    await expect(ann).toHaveURL(link)
    await expect(status(ann)).toHaveText('Your turn')
    expect(errors).toEqual([])
  }finally{
    for(const c of contexts)await c.close()
    await app.close()
  }
})
