import {test as base,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'
import {example,describeDesign} from '../server/gen/design.mjs'
import {playerPicture} from '../server/gen/player-idea.mjs'

const recipe=example(2),meta=describeDesign(recipe)
const profile={username:'testplayer'}
const game={...meta,id:'ai-1234567890abcdef12345678',source:'ai',owner:profile.username,creator:'@testplayer',
  url:'/games/studio/index.html',art:'/games/studio/cover'+meta.cover+'.webp',createdAt:'2026-11-30T00:00:00Z',
  vote:0,liked:false,saved:false,likeCount:0,dislikeCount:0,playCount:0,commentCount:0}
const older={...game,id:'ai-000000000000000000000000',createdAt:'2026-06-01T00:00:00Z'}
const other={...game,id:'ai-111111111111111111111111',owner:'someoneelse',creator:'@someoneelse'}
// The browser names the draft, so it can find it again after a lost connection.
const sent=prompt=>({prompt,test:expect.stringMatching(/^ai-[a-f0-9]{24}$/)})
const button=(page,name)=>page.getByRole('button',{name,exact:true})

// Exercise the actual app, catalog and player with a local recipe. The paid
// request is intercepted and only resolves once the test releases it.
const test=base.extend({
  studio:async({page},use)=>{
    const app=createArcade({port:0,dataDir:':memory:'})
    const home='http://127.0.0.1:'+(await app.listen()).port
    const budget={visible:true,prompts:true,state:'ready',totalGames:2,
      day:{games:1,limitMicros:8050000,remainingMicros:7900000},
      month:{games:2,limitMicros:250000000,remainingMicros:249950000}}
    const studio={home,budget,requests:[],profile,fail:null,done:false,catalogReads:0}
    const gate=new Promise(resolve=>{studio.release=resolve})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/api/**',async route=>{
      const req=route.request(),path=new URL(req.url()).pathname
      const send=(json,status=200)=>route.fulfill({json,status})
      if(path==='/api/profile')return send({profile:studio.profile})
      if(path==='/api/profile/claim'){
        studio.profile=profile
        return send({profile,code:'demo-only-sample-test'},201)
      }
      if(path==='/api/generation'){
        if(req.method()==='GET')return send(budget)
        // Slop looks whether the player has a computer that makes games. That asks no AI.
        if(req.postDataJSON().orders)return send({computer:null,orders:[]},201)
        studio.requests.push(req.postDataJSON())
        if(studio.fail)return send({error:studio.fail},studio.failStatus || 429)
        await gate
        studio.done=true
        budget.totalGames++
        budget.month.remainingMicros-=100000
        return send({id:game.id,game,budget},201)
      }
      if(path==='/api/games/'+game.id+'/recipe')return send({recipe})
      if(path==='/api/games/'+game.id+'/play')return send({game})
      if(path==='/api/games')studio.catalogReads++
      if(path==='/api/games' && studio.done){
        const response=await route.fetch(),json=await response.json()
        json.games.push(older,other,game)
        return route.fulfill({response,json})
      }
      return route.continue()
    })
    try{
      await use(studio)
      expect(errors).toEqual([])
    }finally{
      studio.release()
      await app.close()
    }
  }
})

test('Explore lets players edit an example and publish once after claiming a username',async({page,studio})=>{
  studio.profile=null
  await page.goto(studio.home+'/explore')
  await expect(button(page,'Play Slop Mix')).toHaveCount(0)
  await button(page,'Generate a game').click()
  const idea=page.getByLabel('Describe your game')
  const submit=button(page,'Generate')
  await expect(idea).toHaveAttribute('maxlength','240')
  await expect(idea).toHaveAttribute('placeholder',/bunny.*meteors.*bat/)
  await expect(submit).toBeDisabled()
  await button(page,'Use example').click()
  await expect(idea).toHaveValue(/bunny.*meteors.*bat/)
  const prompt=(await idea.inputValue()).replace('bunny','tiger')
  await idea.fill(prompt)
  await submit.click()
  const claim=page.locator('dialog.profile-sheet[open]')
  await button(claim,'Close').click()
  await expect(idea).toHaveValue(prompt)
  expect(studio.requests).toEqual([])
  await submit.evaluate(b=>{b.click();b.click()})
  await claim.getByLabel('Username',{exact:true}).fill(profile.username)
  await button(claim,'Claim username').click()
  expect(studio.requests).toEqual([])
  const before=studio.catalogReads
  await button(claim,'I saved my code').click()
  await expect(button(page,'Keep browsing')).toBeVisible()
  await expect.poll(()=>studio.catalogReads).toBeGreaterThan(before)
  await expect.poll(()=>studio.requests).toEqual([sent(prompt)])
  studio.release()
  await expect(page).toHaveURL(studio.home+'/g/'+game.id)
  await expect(page.locator('.slide.live iframe:not(.waiting)')).toBeVisible()
  await expect(page.getByRole('button',{name:/AI game budget/})).toHaveAccessibleName(/\$249\.85 left this month · 3 generated/)
  expect(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage,history.state]))).not.toContain(prompt)
  await button(page,'Your profile').click()
  await button(page,'My games').click()
  await expect(page.locator('.tile')).toHaveCount(2)
  await expect(page.locator('.tile').first()).toHaveAttribute('data-game',game.id)
  expect(studio.requests).toEqual([sent(prompt)])
})

test.describe('Touch prompt',()=>{
  test.use({viewport:{width:320,height:568},isMobile:true,hasTouch:true})
  test('shows a recoverable limit, keeps browsing and offers Play without taking over',async({page,studio})=>{
    studio.fail='Please wait a moment before generating another game.'
    await page.goto(studio.home+'/')
    await expect(page.locator('.deck-header')).not.toContainText('$')
    await button(page,'Make a game').tap()
    await expect(page.getByRole('dialog')).toContainText('$249.95 left for AI games this month')
    await page.getByRole('button',{name:/AI game budget/}).tap()
    await expect(page.getByRole('heading',{name:'AI game budget'})).toBeVisible()
    await button(page,'Close').tap()
    await button(page,'Make a game').tap()
    await page.getByRole('button',{name:/^Submit your own/}).tap()
    await expect(page).toHaveURL(studio.home+'/submit')
    await button(page,'Close').tap()
    await expect(page).toHaveURL(studio.home+'/')
    await button(page,'Make a game').tap()
    await page.getByRole('button',{name:/^Generate a game/}).tap()
    const prompt='Dodge ghosts in a haunted maze'
    const idea=page.getByLabel('Describe your game')
    await idea.fill(prompt)
    await button(page,'Generate').tap()
    await expect(page.getByRole('alert')).toHaveText(studio.fail)
    await expect(idea).toHaveValue(prompt)
    expect(studio.requests).toEqual([sent(prompt)])
    studio.fail=null
    await button(page,'Generate').tap()
    await button(page,'Keep browsing').tap()
    await button(page,'Explore').tap()
    await button(page,'Generate a game').tap()
    await button(page,'Keep browsing').tap()
    studio.release()
    const ready=page.locator('.game-ready')
    await expect(ready).toContainText(game.title)
    await expect(page).toHaveURL(studio.home+'/explore')
    await button(ready,'Play').tap()
    await expect(page).toHaveURL(studio.home+'/g/'+game.id)
    await expect(ready).toHaveCount(0)
    expect(studio.requests).toEqual([sent(prompt),sent(prompt)])
  })
})

test('the desktop button opens the same menu as + on a phone',async({page,studio})=>{
  await page.goto(studio.home+'/')
  await button(page,'Make a game').click()
  const menu=page.getByRole('dialog')
  await expect(menu).toContainText('$249.95 left for AI games this month')
  await menu.getByRole('button',{name:/^Submit your own/}).click()
  await expect(page).toHaveURL(studio.home+'/submit')
  await expect(page.getByLabel('Game URL')).toBeVisible()
  await button(page,'Close').click()
  await button(page,'Make a game').click()
  await menu.getByRole('button',{name:/^Generate a game/}).click()
  await expect(page.getByLabel('Describe your game')).toBeVisible()
})

test('daily stop leaves the catalogue playable and never submits a prompt',async({page,studio})=>{
  studio.budget.state='day'
  await page.goto(studio.home+'/explore')
  await expect(button(page,'Play Slop Mix')).toHaveCount(0)
  await button(page,'Generate a game').click()
  await button(page,'Use example').click()
  await expect(page.getByRole('alert')).toContainText('midnight UTC')
  await expect(button(page,'Generate')).toBeDisabled()
  await button(page,'Close').click()
  await button(page,'Play a random game').click()
  await expect(page.locator('.slide.live')).not.toHaveAttribute('data-game',/^mix-/)
  expect(studio.requests).toEqual([])
})

test('a weekly budget is shown as one, with the hourly limits',async({page,studio})=>{
  studio.budget.week={games:2,limitMicros:60000000,remainingMicros:59950000}
  await page.goto(studio.home+'/')
  await page.getByRole('button',{name:/AI game budget.*left this week/}).click()
  const dialog=page.getByRole('dialog')
  await expect(dialog.getByText('$59.95 left')).toBeVisible()
  await expect(dialog.getByText('5 new games and 15 edits an hour')).toBeVisible()
  await expect(dialog.getByText('Today')).toHaveCount(0)
})

test('an expired session preserves the draft and never automatically retries',async({page,studio})=>{
  await page.goto(studio.home+'/explore')
  await expect(button(page,'Play Slop Mix')).toHaveCount(0)
  await button(page,'Generate a game').click()
  await expect(page.locator('#prompt-privacy')).toContainText('@testplayer')
  studio.profile=null
  studio.fail='Sign in to create a game.'
  studio.failStatus=401
  const idea=page.getByLabel('Describe your game')
  const prompt='Jump over moon craters'
  await idea.fill('   ')
  await expect(button(page,'Generate')).toBeDisabled()
  await idea.fill(prompt)
  await button(page,'Generate').click()
  await expect(page.getByRole('alert')).toHaveText(studio.fail)
  await expect(page.locator('#prompt-privacy')).not.toContainText('@testplayer')
  await expect(idea).toHaveValue(prompt)
  await button(page,'Generate').click()
  await expect(page.locator('dialog.profile-sheet[open]')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(idea).toHaveValue(prompt)
  expect(studio.requests).toEqual([sent(prompt)])
})

for(const size of [{width:320,height:568},{width:1366,height:768}])
test('a picture for the art style is shrunk, can be removed and is only sent once at '+size.width,async({page,studio},info)=>{
  await page.setViewportSize(size)
  await page.goto(studio.home+'/explore')
  // A large, noisy picture is the hardest to fit into one request.
  const file=async(width,height)=>({name:'mine.png',mimeType:'image/png',buffer:Buffer.from(await page.evaluate(([width,height])=>{
    const canvas=Object.assign(document.createElement('canvas'),{width,height}),c=canvas.getContext('2d')
    for(let i=0;i<9000;i++){c.fillStyle=`hsl(${i*47%360} 70% ${20+i%60}%)`;c.fillRect(i*7919%width,i*104729%height,40,40)}
    return canvas.toDataURL('image/png').split(',')[1]
  },[width,height]),'base64')})
  await button(page,'Generate a game').click()
  const picker=page.getByLabel('Upload style picture'),privacy=page.locator('#prompt-privacy')
  await picker.setInputFiles(await file(1600,1200))
  await expect(privacy).toContainText('Slop doesn’t keep the picture')
  await button(page,'Remove style picture').click()
  await expect(privacy).not.toContainText('picture')
  await picker.setInputFiles({name:'notes.txt',mimeType:'text/plain',buffer:Buffer.from('hello')})
  await expect(page.getByRole('alert')).toContainText('Choose a JPEG, PNG or WebP picture.')
  await picker.setInputFiles(await file(1600,1200))
  await button(page,'Preview style picture').waitFor()
  const prompt='Jump over moon craters'
  await page.getByLabel('Describe your game').fill(prompt)
  await info.attach('picture',{body:await page.screenshot(),contentType:'image/png'})
  await button(page,'Generate').click()
  await expect.poll(()=>studio.requests.length).toBe(1)
  const {style,...rest}=studio.requests[0]
  expect(rest).toEqual(sent(prompt))
  expect(JSON.stringify(studio.requests[0]).length).toBeLessThan(16384)
  expect(style).toMatch(/^data:image\/jpeg;base64,/)
  playerPicture(style)
  expect(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage,history.state]))).not.toContain(style.slice(30,90))
})
