import { test as base, expect } from '@playwright/test'
import { createArcade } from '../server/index.mjs'
import { randomUUID } from 'node:crypto'
import catalog from '../public/catalog.json' with { type: 'json' }

const test = base.extend({
  local:async ({}, use) => {
    const key = randomUUID()
    const app = createArcade({port:0,adminKey:key,dataDir:':memory:'})
    const {port} = await app.listen()
    try { await use({root:'http://127.0.0.1:' + port, key}) }
    finally { await app.close() }
  },
  faults:[async ({page},use) => {
    const errors = []
    page.on('pageerror',err => errors.push(err.message))
    await use(errors)
    expect(errors,'uncaught script errors').toEqual([])
  },{auto:true}]
})
const btn = (page,name) => page.getByRole('button',{name,exact:true})
const active = page => page.locator('.slide.live iframe:not(.waiting)')
const current = async (page,id) => {
  await expect(page.locator('.slide.live')).toHaveAttribute('data-game',id)
  await expect(active(page)).toBeVisible()
}
async function drag(page,x,y,dx,dy) {
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+dx,y+dy,{steps:12})
  await page.mouse.up()
}

test('desktop player, navigation, replay and saved library',async ({ page,local }) => {
  await page.goto(local.root)
  await current(page,'rush')
  const frame = await active(page).boundingBox()
  const x=frame.x+frame.width*.5, y=frame.y+frame.height*.61
  const record = page.waitForResponse(r=>r.url().endsWith('/rush/play'))
  await drag(page,x,y,frame.width*.22,-8)
  expect((await record).ok()).toBeTruthy()
  await expect(page.locator('.feed')).toHaveClass(/in-play/)
  await btn(page,'Pause game').click()
  await expect(page.getByText('Paused',{exact:true})).toBeVisible()
  await btn(page,'Resume').click()
  await btn(page,'Turn sound on').click()
  await btn(page,'Mute game').click()
  await btn(page,'Restart game').click()
  await expect(page.locator('.feed')).not.toHaveClass(/in-play/)
  await btn(page,'Upvote').click()
  await expect(btn(page,'Upvote')).toHaveAttribute('aria-pressed','true')
  await btn(page,'Save game').click()
  await expect(page.getByText('Saved to your library')).toBeVisible()
  await page.mouse.move(x,y)
  await page.mouse.wheel(0,165)
  await current(page,'stack')
  await page.waitForTimeout(390)
  await page.keyboard.press('j')
  await current(page,'ice')
  await page.waitForTimeout(390)
  await btn(page,'Previous game').click()
  await current(page,'stack')
  await btn(page,'Saved').click()
  await expect(btn(page,'Play Sunset Rush')).toBeVisible()
  await page.reload()
  await btn(page,'Play Sunset Rush').click()
  await current(page,'rush')
  await expect(btn(page,'Upvote')).toHaveAttribute('aria-pressed','true')
  await expect(btn(page,'Remove from saved')).toBeVisible()
  await btn(page,'Your profile').click()
  await expect(btn(page,'Play Sunset Rush')).toBeVisible()
  await btn(page,'Upvoted').click()
  await expect(btn(page,'Play Sunset Rush')).toBeVisible()
  await btn(page,'Play Sunset Rush').click()
  await btn(page,'Remove from saved').click()
  await expect(page.getByText('Removed from saved')).toBeVisible()
  await btn(page,'Saved').click()
  await expect(page.getByText('Save a game for later')).toBeVisible()
})

test('explore filters, deep links, challenge links and player reports', async ({ page,local }) => {
  await page.goto(local.root + '/explore')
  await expect(page.locator('.tile')).toHaveCount(catalog.length)
  await btn(page,'Sports').click()
  await expect(page.locator('.tile')).toHaveCount(catalog.filter(g=>g.category==='Sports').length)
  await page.getByLabel('Search games or creators').fill('KOI BLOOM')
  await expect(page.getByText('No games found')).toBeVisible()
  await btn(page,'All games').click()
  await expect(page.locator('.tile')).toHaveCount(1)
  await btn(page,'Play Koi Bloom').click()
  await current(page,'bloom')
  await expect(page).toHaveURL(local.root + '/g/bloom')
  await page.goto(local.root + '/g/rush?beat=65')
  await current(page,'rush')
  await expect(page.getByRole('button',{name:'Beat 65'})).toBeVisible()
  await active(page).click({position:{x:40,y:320}})
  await expect(page.locator('.personal-best')).toBeVisible({timeout:15000})
  await btn(page,'Share game').click()
  const field = page.getByRole('dialog').getByRole('textbox')
  await expect(field).toHaveValue(/\/g\/rush\?beat=\d+$/)
  await page.getByRole('checkbox').uncheck()
  await expect(field).toHaveValue(local.root + '/g/rush')
  await page.keyboard.press('Escape')
  await btn(page,'Game details').click()
  await btn(page,'Report game').click()
  await page.getByRole('dialog').getByRole('combobox').selectOption({label:'Broken controls'})
  await page.getByRole('dialog').getByRole('textbox').fill('Synthetic integration test')
  await btn(page,'Send report').click()
  await expect(page.getByText('Report sent for review')).toBeVisible()
  const queue=await page.request.get(local.root+'/api/admin/queue',{headers:{Authorization:'Bearer '+local.key}})
  expect((await queue.json()).reports[0]).toMatchObject({gameId:'rush',reason:'Broken controls'})
  await page.goto(local.root + '/g/missing')
  await expect(page.getByText(/That game is unavailable/)).toBeVisible()
  await current(page,'rush')
})

test.describe('portrait interactions', () => {
  test.use({viewport:{width:390,height:844},isMobile:true, hasTouch:true,deviceScaleFactor:2})
  test('vertical swipes cross the opening lineup in both directions',async({page,local}) => {
    await page.goto(local.root)
    let currentID = 'rush'
    await current(page,currentID)
    for (const expected of ['stack','ice','bloom','drift','desk','nova','putt','nova','desk','drift','bloom','ice','stack','rush']) {
      await page.waitForTimeout(420)
      const index=id=>catalog.findIndex(g=>g.id===id)
      const dir = index(expected) < index(currentID) ? 1 : -1
      await drag(page,188,dir===1?250:515,2,dir*229)
      await current(page,expected)
      currentID = expected
    }
    await page.waitForTimeout(450)
    const entry=await page.request.get(local.root+'/api/games')
    const seen=(await entry.json()).games.filter(g=>g.playCount)
    expect(seen.map(g=>g.id),'vertical swipes should not count as gameplay').toEqual([])
    await page.waitForTimeout(420)
    const next=await btn(page,'Next game').boundingBox()
    await drag(page,next.x+next.width*.5,next.y+next.height*.5,0,-228)
    await current(page,'stack')
    await page.waitForTimeout(400)
    await page.touchscreen.tap(186,415)
    await expect(page.locator('.feed')).toHaveClass(/in-play/)
    await expect(btn(page,'Upvote')).toBeHidden()
    await btn(page,'Bunrise').tap()
    await btn(page,'Upvote').tap()
    await expect(btn(page,'Upvote')).toHaveAttribute('aria-pressed','true')
  })
  test('the first game stays usable through portrait changes and a round trip to Explore',async({page,local}) => {
    await page.goto(local.root)
    await current(page,'rush')
    for (const [width,height] of [[320,568],[390,844],[430,932],[412,850],[768,1024]]) {
      await page.setViewportSize({width,height})
      const bounds = await active(page).boundingBox()
      expect(bounds.width).toBeLessThanOrEqual(width)
      expect(bounds.height).toBeGreaterThan(bounds.width)
      expect(bounds.y+bounds.height).toBeLessThanOrEqual(height+1)
    }
    await page.setViewportSize({width:390,height:844})
    await btn(page,'Explore').tap()
    await expect(page.locator('.tile')).toHaveCount(catalog.length)
    await btn(page,'Feed').tap()
    await current(page,'rush')
    await page.touchscreen.tap(200,448)
    await expect(page.locator('.feed')).toHaveClass(/in-play/)
  })
})
