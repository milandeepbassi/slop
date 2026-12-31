import {test,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'
import {fourInARow} from './fixtures/crafted.mjs'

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

test('an AI game made for two people is played from two phones to a win',async({browser},info)=>{
  test.setTimeout(150000)
  const objects=new Map()
  let clock=Date.UTC(2028,0,1,8)
  const app=createArcade({port:0,dataDir:':memory:',generation:{
    env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1',SLOP_WEEKLY_USD:'60'},schedule:false,now:()=>clock+=50,
    makeProvider:()=>({prepare:()=>({maxMicros:500000,run:async()=>({costMicros:150000,data:fourInARow})})}),
    assets:{put:async(k,s)=>objects.set(k,new TextEncoder().encode(s)),get:async k=>objects.get(k)}
  }})
  const home='http://127.0.0.1:'+(await app.listen()).port
  const contexts=[],errors=[]
  async function player() {
    const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'})
    contexts.push(context)
    const page=await context.newPage()
    page.on('pageerror',e=>errors.push(e.message))
    return page
  }
  const inner=page=>page.frameLocator('.match-stage iframe').locator('#status')
  const shot=async(page,name)=>process.env.SHOTS ? page.screenshot({path:process.env.SHOTS+'/'+name+'.png'}) : info.attach(name,{body:await page.screenshot(),contentType:'image/png'})
  async function drop(page,column) {
    await expect(status(page)).toHaveText('Your turn',{timeout:15000})
    const box=await page.locator('.match-stage iframe').boundingBox()
    // A press while the last disc is still landing is ignored, so go again.
    // A slow machine may take seconds to land this one, so judge by the match.
    await expect(async()=>{
      if(await status(page).textContent()==='Your turn')
        await page.touchscreen.tap(box.x+box.width*(.19+column*.125),box.y+box.height*.5)
      await expect(status(page)).toHaveText(/^(Their turn|You won)$/,{timeout:4000})
    }).toPass({timeout:40000})
  }
  try {
    const host=await player()
    await host.request.post(home+'/api/profile/claim',{headers:{origin:home},data:{username:'space_fox'}})
    const made=await (await host.request.post(home+'/api/generation',{headers:{origin:home},data:{prompt:'Four in a row for two players'}})).json()
    expect(made.game.turns).toBe(true)
    await host.goto(home+'/g/'+made.id)
    await expect(host.locator('.slide.live iframe:not(.waiting)')).toBeVisible()
    await host.waitForTimeout(500)
    await shot(host,'feed')
    await button(host,'Play 2-player').tap()
    await button(host,'Invite a friend').tap()
    await expect(inner(host)).toContainText('Your turn',{timeout:15000})
    const guest=await player()
    await guest.goto(host.url())
    await button(guest,'Join game').tap()
    await expect(inner(guest)).toContainText('Waiting for the other player',{timeout:15000})
    // The one waiting can't move for the other.
    const box=await guest.locator('.match-stage iframe').boundingBox()
    await guest.touchscreen.tap(box.x+box.width*.5,box.y+box.height*.5)
    await guest.waitForTimeout(900)
    expect((await (await guest.request.get(home+'/api/matches/'+new URL(host.url()).searchParams.get('match'))).json()).match.revision).toBe(0)
    for(let turn=0;turn<3;turn++) {
      await drop(host,1)
      await drop(guest,4)
      if(turn===1) {
        await guest.waitForTimeout(700)
        await shot(guest,'waiting')
        // A reload brings back the same board.
        await host.reload()
        await expect(inner(host)).toContainText('Your turn',{timeout:15000})
        await host.waitForTimeout(700)
        await shot(host,'my turn')
      }
    }
    await drop(host,1)
    await expect(status(host)).toHaveText('You won')
    await expect(status(guest)).toHaveText('They won',{timeout:15000})
    await guest.waitForTimeout(700)
    await shot(guest,'lost')
    expect(errors).toEqual([])
  } finally {
    for(const c of contexts)await c.close()
    await app.close()
  }
})
