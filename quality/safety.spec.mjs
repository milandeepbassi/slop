import {test as base,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'

const test=base.extend({
  home:async({},use)=>{
    const app=createArcade({port:0,dataDir:':memory:'})
    const {port}=await app.listen()
    try{await use('http://127.0.0.1:'+port)}finally{await app.close()}
  }
})
test.use({viewport:{width:320,height:640},isMobile:true,hasTouch:true})
const button=(scope,name)=>scope.getByRole('button',{name,exact:true})

async function claim(page,home,username) {
  await page.goto(home+'/g/rush')
  const response=await page.evaluate(async username=>(await fetch('/api/profile/claim',{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({username})})).status,username)
  expect(response).toBe(201)
}
const comment=(page,text)=>page.evaluate(text=>fetch('/api/games/rush/comments',{method:'POST',
  headers:{'Content-Type':'application/json'},body:JSON.stringify({text})}).then(r=>r.status),text)

test('block a player, see their comments go, then unblock them',async({page,browser,home})=>{
  const other=await browser.newPage()
  await claim(other,home,'loudfox')
  expect(await comment(other,'Too loud')).toBe(201)
  await other.close()
  await claim(page,home,'quietowl')
  expect(await comment(page,'Nice drift')).toBe(201)
  await page.goto(home+'/g/rush')
  await button(page.locator('.mobile-actions'),'Comments').tap()
  const thread=page.getByRole('region',{name:'Game comments'})
  await expect(thread.locator('.comment')).toHaveCount(2)
  await button(page,'Report comment').tap()
  await button(page,'Block @loudfox').tap()
  await expect(thread.locator('.comment')).toHaveCount(1)
  await expect(thread).toContainText('Nice drift')
  await page.goto(home+'/me')
  await page.getByText('Blocked players (1)').tap()
  await button(page,'Unblock @loudfox').tap()
  await expect(page.locator('.blocked-list')).toHaveCount(0)
  await page.goto(home+'/g/rush')
  await button(page.locator('.mobile-actions'),'Comments').tap()
  await expect(thread.locator('.comment')).toHaveCount(2)
})

test('blocking a creator hides their games from the feed and Explore',async({page,home})=>{
  const game={id:'g-0123456789abcdef0123',title:'Loud Game',creator:'@loudfox',owner:'loudfox',description:'Noise',
    controls:'Tap',category:'Arcade',url:'https://loud.example/play',source:'community',color:'#ffffff',
    vote:0,liked:false,saved:false,likeCount:0,dislikeCount:0,playCount:0,commentCount:0}
  await page.route('**/api/games',async route=>{
    const response=await route.fetch(),json=await response.json()
    json.games.push(game)
    return route.fulfill({response,json})
  })
  await page.route('**/api/games?compact=1',async route=>{
    const response=await route.fetch(),json=await response.json()
    json.games.push(game)
    return route.fulfill({response,json})
  })
  await page.goto(home+'/g/'+game.id)
  await expect(page.locator('.slide.live')).toHaveAttribute('data-game',game.id)
  await button(page.locator('.mobile-actions'),'Game details').tap()
  await button(page,'Block @loudfox').tap()
  await expect(page.locator('.slide.live')).not.toHaveAttribute('data-game',game.id)
  await page.goto(home+'/explore')
  await expect(page.locator('.tile').first()).toBeVisible()
  await expect(page.locator('.tile[data-game="'+game.id+'"]')).toHaveCount(0)
})

test('delete an account from the profile sheet',async({page,home})=>{
  await claim(page,home,'leavingsoon')
  expect(await comment(page,'Bye')).toBe(201)
  await page.goto(home+'/me')
  await button(page,'Manage profile').tap()
  const dialog=page.locator('dialog.profile-sheet[open]')
  await button(dialog,'Delete account').tap()
  await expect(dialog).toContainText('@leavingsoon')
  await button(dialog,'Cancel').tap()
  await button(dialog,'Delete account').tap()
  await button(dialog,'Delete account').tap()
  await expect(button(page,'Claim username')).toBeVisible()
  const result=await page.evaluate(async()=>[(await (await fetch('/api/profile')).json()).profile,
    (await (await fetch('/api/games/rush/comments')).json()).commentCount])
  expect(result).toEqual([null,0])
})

test('the privacy page is linked from You, fits a phone and leads back',async({page,home})=>{
  await page.goto(home+'/me')
  await page.getByRole('link',{name:'Privacy and rules'}).tap()
  await expect(page.getByRole('heading',{level:1})).toHaveText('Privacy and rules')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  for(const id of ['ai','delete','rules','contact'])await expect(page.locator('#'+id)).toHaveCount(1)
  await page.getByRole('link',{name:'Back to Slop'}).tap()
  await expect(page).toHaveURL(home+'/')
})
