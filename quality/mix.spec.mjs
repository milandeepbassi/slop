import {test as base,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'
import {mixGame} from '../mix/index.mjs'
import catalog from '../public/catalog.json' with {type:'json'}

const test=base.extend({
  root:async({},use)=>{
    const app=createArcade({port:0,dataDir:':memory:'})
    const {port}=await app.listen()
    try {await use('http://127.0.0.1:'+port)} finally {await app.close()}
  },
  faults:[async({page},use)=>{
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await use()
    expect(errors).toEqual([])
  },{auto:true}],
})
const btn=(page,name)=>page.getByRole('button',{name,exact:true})
async function check(page,expected) {
  const current=page.locator('.slide.live')
  await expect(current).toHaveAttribute('data-game',expected||/^mix-[a-z]+-[a-f0-9]{8}$/)
  await expect(current.locator('iframe:not(.waiting)')).toBeVisible()
  const id=await current.getAttribute('data-game')
  if(id.startsWith('mix-')) {
    const meta=mixGame(id)
    await expect(page).toHaveTitle(meta.title+' · Slop')
    await expect(current.locator('iframe')).toHaveAttribute('src',meta.url)
  }
  return id
}

test('legacy direct links, reload, votes and bookmarks retain an exact challenge',async({root,page})=>{
  await page.goto(root+'/mix')
  await check(page,catalog[0].id)
  await page.goto(root+'/g/mix-orbit-0000a1c0')
  const id=await check(page)
  const expected=mixGame(id)
  await expect(page).toHaveURL(root+'/g/'+id)
  await btn(page,'Share game').click()
  await expect(page.getByRole('textbox')).toHaveValue(root+'/g/'+id)
  await btn(page,'Close').click()
  await btn(page,'Save game').click()
  await expect(page.getByText('Saved this exact game')).toBeVisible()
  const saved=page.waitForResponse(r=>r.url().endsWith('/'+id+'/state'))
  await btn(page,'Upvote').click()
  expect((await saved).ok()).toBeTruthy()
  await page.reload()
  await check(page,id)
  await expect(btn(page,'Upvote')).toHaveAttribute('aria-pressed','true')
  await expect(btn(page,'Remove from saved')).toBeVisible()
  await btn(page,'Saved').click()
  await btn(page,'Play '+expected.title).click()
  await check(page,id)
  await btn(page,'Your profile').click()
  await btn(page,'Upvoted').click()
  await btn(page,'Play '+expected.title).click()
  await check(page,id)
  await btn(page,'Explore').click()
  await expect(btn(page,'Play Slop Mix')).toHaveCount(0)
  await expect(btn(page,'Generate a game')).toHaveCount(0)
  await page.goto(root+'/g/'+id+'?beat=798')
  await check(page,id)
  await expect(btn(page,'Beat 798')).toBeVisible()
  await btn(page,'Remove from saved').click()
  await btn(page,'Saved').click()
  await expect(page.getByText('Save a game for later')).toBeVisible()
})

test('the feed repeats catalogue games after the opening lineup and can backtrack',async({root,page})=>{
  await page.goto(root)
  for(const game of catalog.slice(0,8)) {
    await check(page,game.id)
    await page.waitForTimeout(370)
    await btn(page,'Next game').click()
  }
  const id=await check(page,new RegExp('^('+catalog.map(g=>g.id).join('|')+')$'))
  await page.waitForTimeout(400)
  await page.keyboard.press('k')
  await check(page,catalog[7].id)
  await page.waitForTimeout(400)
  await page.keyboard.press('j')
  await check(page,id)
  await expect(page.locator('.slide iframe')).toHaveCount(3)
})

test('a generated game accepts real input, resets and works without a background worker',async({root,page})=>{
  await page.addInitScript(()=>{window.Worker=undefined})
  await page.goto(root+'/g/mix-glide-00000000')
  await check(page,'mix-glide-00000000')
  await page.waitForTimeout(450)
  const frame=await page.locator('.slide.live iframe').boundingBox()
  await page.mouse.move(frame.x+frame.width*.48,frame.y+frame.height*.60)
  await page.mouse.down()
  await page.waitForTimeout(520)
  await page.mouse.up()
  await expect(page.locator('.feed')).toHaveClass(/in-play/)
  await btn(page,'Restart game').click()
  await expect(page.locator('.feed')).not.toHaveClass(/in-play/)
  await btn(page,'Your profile').click()
  await expect(btn(page,'Play Cotton Sky Letters')).toBeVisible()
})
