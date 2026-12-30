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
  await expect(active(page)).toBeVisible({timeout:12500})
}
async function drag(page,x,y,dx,dy) {
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+dx,y+dy,{steps:12})
  await page.mouse.up()
}


const where = page => page.evaluate(()=>{
  const s=document.querySelector('.slide.live'),r=s.getBoundingClientRect(),e=document.elementFromPoint(186,415)
  return {top:r.top,anims:s.getAnimations().length,hit:e?.closest('.slide')?.dataset.game||e?.className}
})
const settled = page => page.waitForFunction(()=>!document.querySelector('.slide.live').getAnimations().length)
test.describe('stress',()=>{
  test.use({viewport:{width:390,height:844},isMobile:true, hasTouch:true,deviceScaleFactor:2})
  test('OLD vertical swipes cross the opening lineup in both directions',async({page,local}) => {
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
    expect(seen.map(g=>g.id),'OLD vertical swipes should not count as gameplay').toEqual([])
    await page.waitForTimeout(420)
    const next=await btn(page,'Next game').boundingBox()
    await drag(page,next.x+next.width*.5,next.y+next.height*.5,0,-228)
    await current(page,'stack')
    await page.waitForTimeout(400)
    const at=await where(page)
    await page.touchscreen.tap(186,415)
    await expect(page.locator('.feed'),JSON.stringify(at)).toHaveClass(/in-play/)
    await expect(btn(page,'Upvote')).toBeHidden()
    await btn(page,'Bunrise').tap()
    await btn(page,'Upvote').tap()
    await expect(btn(page,'Upvote')).toHaveAttribute('aria-pressed','true')
  })
  test('NEW vertical swipes cross the opening lineup in both directions',async({page,local}) => {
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
    expect(seen.map(g=>g.id),'NEW vertical swipes should not count as gameplay').toEqual([])
    await page.waitForTimeout(420)
    const next=await btn(page,'Next game').boundingBox()
    await drag(page,next.x+next.width*.5,next.y+next.height*.5,0,-228)
    await current(page,'stack')
    await page.waitForTimeout(400)
    await settled(page)
    await page.touchscreen.tap(186,415)
    await expect(page.locator('.feed')).toHaveClass(/in-play/)
    await expect(btn(page,'Upvote')).toBeHidden()
    await btn(page,'Bunrise').tap()
    await btn(page,'Upvote').tap()
    await expect(btn(page,'Upvote')).toHaveAttribute('aria-pressed','true')
  })

  for (const mode of ['OLD','NEW']) test(mode+' short tap after a swipe',async({page,local})=>{
    await page.goto(local.root)
    await current(page,'rush')
    await page.waitForTimeout(420)
    const next=await btn(page,'Next game').boundingBox()
    await drag(page,next.x+next.width*.5,next.y+next.height*.5,0,-228)
    await current(page,'stack')
    if(mode==='OLD')await page.waitForTimeout(400)
    else await settled(page)
    const at=await where(page)
    await page.touchscreen.tap(186,415)
    await expect(page.locator('.feed'),JSON.stringify(at)).toHaveClass(/in-play/)
  })
})
