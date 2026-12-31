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
// A slow machine can still be sliding the next game in after a fixed wait,
// and a touch then lands outside it.
const settled = page => page.waitForFunction(() => !document.querySelector('.slide.live').getAnimations().length)
async function drag(page,x,y,dx,dy) {
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+dx,y+dy,{steps:12})
  await page.mouse.up()
}

test('a game reacting on pointer down counts the tap and hold but ignores a swipe',async ({page,local})=>{
  await page.goto(local.root)
  await current(page,'rush')
  // Simulate a game which starts its animation immediately on pointer down.
  const frame=page.frames().find(f=>f.url().includes('/games/rush'))
  await frame.evaluate(()=>{
    addEventListener('pointerdown',()=>window.SlopFeed.play(),{capture:true})
  })
  await page.evaluate(()=>{
    window.playSignals=0
    addEventListener('message',e=>{if(e.data?.type==='slop:play')window.playSignals++})
  })
  const box=await active(page).boundingBox()
  const x=box.x+box.width*.4,y=box.y+box.height*.56
  await drag(page,x,y,0,-box.height*.35)
  await current(page,'stack')
  await page.waitForTimeout(360)
  await settled(page)
  expect(await page.evaluate(()=>window.playSignals)).toBe(0)
  const next=page.frames().find(f=>f.url().includes('/games/stack'))
  await next.evaluate(()=>addEventListener('pointerdown',()=>window.SlopFeed.play(),{capture:true}))
  await page.mouse.click(x,y)
  await expect.poll(()=>page.evaluate(()=>window.playSignals)).toBeGreaterThan(0)
  const signals=await page.evaluate(()=>window.playSignals)
  await page.mouse.down()
  await expect.poll(()=>page.evaluate(()=>window.playSignals)).toBeGreaterThan(signals)
  await page.mouse.up()
})

test('a short first swipe leaves the next tap playable and preserves a running round',async ({page,local})=>{
  await page.goto(local.root)
  await current(page,'rush')
  const game=page.frames().find(f=>f.url().includes('/games/rush'))
  const box=await active(page).boundingBox()
  const x=box.x+box.width*.4, y=box.y+box.height*.5
  await page.evaluate(()=>{
    window.starts=0
    window.releases=0
    addEventListener('message',e=>{
      if(e.data?.type==='slop:play')window.starts++
      if(e.data?.type==='slop:release')window.releases++
    })
  })
  // Model a game that starts its clock on the first press, before the
  // bridge knows if the finger is trying to leave the game.
  await game.evaluate(()=>{
    window.round={running:false,restarts:0,repeat:false}
    SlopFeed.on('restart',()=>{round.running=false;round.restarts++})
    addEventListener('pointerdown',e=>{
      e.stopImmediatePropagation()
      if(!round.running||round.repeat)SlopFeed.play()
      round.running=true
    },true)
  })
  async function shortSwipe(n){
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x,y-24)
    await page.mouse.up()
    await expect.poll(()=>page.evaluate(()=>window.releases)).toBe(n)
    await current(page,'rush')
  }
  await shortSwipe(1)
  expect(await page.evaluate(()=>window.starts)).toBe(0)
  expect(await game.evaluate(()=>round)).toMatchObject({running:false,restarts:1})
  await page.mouse.click(x,y)
  await expect.poll(()=>page.evaluate(()=>window.starts)).toBe(1)
  // Some games signal play on every press. A later swipe must not
  // restart a round the player has already begun.
  await game.evaluate(()=>{round.repeat=true})
  await shortSwipe(2)
  expect(await page.evaluate(()=>window.starts)).toBe(1)
  expect(await game.evaluate(()=>round)).toMatchObject({running:true,restarts:1})
})

test.describe('sound on a touch screen',() => {
  test.use({viewport:{width:390,height:760},hasTouch:true})
  for (const id of ['rush','stack','bloom','desk','ice']) test('one tap starts the sound in '+id,async ({page,local}) => {
    // Neither test browser has the iOS rule that a finger can only start audio
    // as it lifts, so apply it here. Interrupted sound follows the same rule.
    await page.addInitScript(() => {
      let lifting = false
      for (const type of ['touchend','click']) addEventListener(type,() => {
        lifting = true
        setTimeout(() => {lifting = false})
      },true)
      const Native = window.AudioContext
      window.contexts = []
      window.AudioContext = class extends Native {
        current = 'suspended'
        constructor(...args) {super(...args);window.contexts.push(this)}
        get state() {return this.current}
        async resume() {if (lifting) this.current = 'running'}
        async suspend() {this.current = 'suspended'}
      }
    })
    await page.goto(local.root+'/g/'+id)
    await current(page,id)
    await btn(page,'Turn sound on').tap()
    const frame = page.frames().find(f => f.url().includes('/games/'+id))
    const states = () => frame.evaluate(() => window.contexts.map(c => c.state))
    const box = await active(page).boundingBox()
    const tap = () => page.touchscreen.tap(box.x+box.width*.5,box.y+box.height*.56)
    await tap()
    await expect.poll(states).toEqual(['running'])
    await frame.evaluate(() => {window.contexts[0].current = 'interrupted'})
    await tap()
    await expect.poll(states).toEqual(['running'])
  })
})

test('sound plays as media only while it is on',async ({ page,local }) => {
  // Neither test browser has the iOS audio session API, so stand one in.
  await page.addInitScript(() => Object.defineProperty(navigator,'audioSession',{value:{type:'auto'}}))
  const type = () => page.evaluate(() => navigator.audioSession.type)
  await page.goto(local.root)
  await current(page,'rush')
  expect(await type()).toBe('auto')
  await btn(page,'Turn sound on').click()
  await expect.poll(type).toBe('playback')
  await page.reload()
  await current(page,'rush')
  await expect.poll(type).toBe('playback')
  await btn(page,'Mute game').click()
  await expect.poll(type).toBe('auto')
})

test.describe('sliding games on an iPhone',() => {
  test.use({viewport:{width:390,height:760},hasTouch:true})
  test('one tap on the sound button gives every later game sound from a slide',async ({page,local}) => {
    // Stand in for iOS: a page can start sound only after a tap on that page or
    // on a page inside it. Record what really reaches the speakers.
    await page.addInitScript(() => {
      Object.defineProperty(navigator,'audioSession',{value:{type:'auto'}})
      Object.defineProperty(navigator,'maxTouchPoints',{value:5})
      let tapped = false
      addEventListener('click',() => {tapped = true},true)
      window.contexts = []
      const Native = window.AudioContext
      window.AudioContext = class extends Native {
        constructor(...args) {
          super(...args)
          this.meter = this.createAnalyser()
          super.suspend()
          window.contexts.push(this)
        }
        resume() {return tapped ? super.resume() : new Promise(() => {})}
      }
      const connect = AudioNode.prototype.connect
      AudioNode.prototype.connect = function(to,...rest) {
        if (to === this.context.destination) connect.call(this,this.context.meter)
        return connect.call(this,to,...rest)
      }
      window.loudness = () => {
        const wave = new Float32Array(2048)
        window.contexts[0]?.meter.getFloatTimeDomainData(wave)
        return Math.max(...wave.map(Math.abs))
      }
    })
    const slide = async () => {
      const box = await active(page).boundingBox()
      const y = box.y+box.height*.6
      await page.mouse.move(box.x+box.width*.3,y)
      await page.mouse.down()
      await page.mouse.move(box.x+box.width*.7,y,{steps:14})
    }
    const heard = () => expect.poll(() => page.evaluate(() => window.loudness()),{intervals:[20]}).toBeGreaterThan(.001)
    await page.goto(local.root+'/g/rush')
    await current(page,'rush')
    // Some games open their sound at the first touch, even while muted.
    await slide()
    await page.mouse.up()
    expect(await page.evaluate(() => window.contexts[0].state)).not.toBe('running')
    await btn(page,'Turn sound on').tap()
    const game = () => page.url().split('/').pop()
    for (const id of ['rush','drift']) {
      while (game() !== id) {
        const last = game()
        await page.keyboard.press('j')
        await expect.poll(game).not.toBe(last)
        await current(page,game())
        await settled(page)
      }
      await current(page,id)
      await settled(page)
      await slide()
      await heard()
      await page.mouse.up()
      const frame = page.frames().find(f => f.url().includes('/games/'+id))
      expect(await frame.evaluate(() => window.contexts.length)).toBe(0)
    }
    await btn(page,'Mute game').tap()
    await expect.poll(() => page.evaluate(() => window.contexts[0].state)).not.toBe('running')
    expect(await page.evaluate(() => window.contexts.length)).toBe(1)
    await btn(page,'Turn sound on').tap()
    await slide()
    await heard()
    await page.mouse.up()
    // Sound stays on for next time, but iOS wants a new tap then. Ask for it,
    // and don't let that tap mute the sound.
    for (const name of ['Tap for sound','Turn sound on']) {
      await page.reload()
      await expect(page.getByRole('button',{name:'Tap for sound'})).toBeVisible({timeout:12500})
      await btn(page,name).tap()
      await expect(page.getByRole('button',{name:'Tap for sound'})).toHaveCount(0)
      await expect(btn(page,'Mute game')).toBeVisible()
      await settled(page)
      await slide()
      await heard()
      await page.mouse.up()
    }
  })
})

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
  test('the challenge leaves the score clear and shares the run that just ended',async({page,local}) => {
    await page.addInitScript(()=>{
      if (window !== window.top) return
      localStorage.setItem('slop.v1.bests',JSON.stringify({rush:999999}))
      addEventListener('message',e=>{if(e.data?.type==='slop:score')window.lastRun=e.data.score})
    })
    await page.goto(local.root+'/g/rush?beat=788')
    await current(page,'rush')
    const badge=btn(page,'Beat 788')
    for(const [width,height] of [[320,568],[375,667],[390,844]]) {
      await page.setViewportSize({width,height})
      await expect(badge).toBeVisible()
      const box=await badge.boundingBox()
      const game=await active(page).boundingBox()
      expect(box.y+box.height).toBeLessThan(game.y+60)
      expect(box.x+box.width).toBeLessThan((await btn(page,'Pause game').boundingBox()).x)
      expect(await badge.locator('span').evaluate(s=>s.scrollWidth<=s.clientWidth)).toBe(true)
    }
    await expect(btn(page,'View @milanbassi’s profile')).toBeInViewport({ratio:1})
    await expect(page.getByRole('link',{name:/GitHub| on X/})).toHaveCount(0)
    await active(page).tap({position:{x:40,y:330}})
    const challenge=btn(page,'Challenge a friend')
    await expect(challenge).toBeVisible({timeout:18000})
    const score=await page.evaluate(()=>window.lastRun)
    expect(score).toBeGreaterThan(0)
    await challenge.tap()
    await expect(page.getByRole('dialog').getByRole('textbox')).toHaveValue(local.root+'/g/rush?beat='+score)
    await btn(page,'Close').tap()
    await btn(page,'Share game').tap()
    await expect(page.getByRole('dialog').getByRole('textbox')).toHaveValue(local.root+'/g/rush?beat=999999')
    await btn(page,'Close').tap()
    await btn(page,'Restart game').tap()
    await expect(challenge).toBeHidden()
    await expect(badge).toBeVisible()
    await page.goto(local.root+'/g/rush')
    await current(page,'rush')
    await active(page).tap({position:{x:40,y:330}})
    await expect(challenge).toBeVisible({timeout:18000})
  })
  test('vertical swipes cross the opening lineup in both directions',async({page,local}) => {
    await page.goto(local.root)
    let currentID = 'rush'
    await current(page,currentID)
    for (const expected of ['stack','ice','bloom','drift','desk','nova','putt','nova','desk','drift','bloom','ice','stack','rush']) {
      await page.waitForTimeout(420)
      await settled(page)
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
    await settled(page)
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
