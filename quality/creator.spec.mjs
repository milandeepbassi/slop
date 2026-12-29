import { test as base, expect } from '@playwright/test'
import { createArcade } from '../server/index.mjs'
import { randomUUID } from 'node:crypto'

const test = base.extend({
  app:async ({ context,page }, use) => {
    const key = randomUUID()
    const app = createArcade({port:0,adminKey:key,dataDir:':memory:'})
    const {port}=await app.listen()
    const home = 'http://127.0.0.1:' + port
    const hits = [], faults = []
    if (process.env.SLOP_DEBUG) {
      page.on('requestfailed',q => console.log(q.url(),q.failure()?.errorText))
      page.on('console',m=>{ if(m.type() === 'error') console.log(m.text().slice(0,380)) })
      page.on('response',r=>{if(r.url().includes('bridge') || r.status()>=400) console.log('response',r.status(),r.url())})
    }
    page.on('pageerror',e=>faults.push(e.message))
    // The public-looking hostname is intercepted in this test, never fetched.
    // This exercises a truly cross-origin document with no external traffic.
    await context.route('https://play.example.com/**',async route => {
      const req = route.request()
      // An HTTPS creator site cannot import a script from loopback. Serve
      // its own unchanged copy with an explicit allowed parent instead.
      if (req.url() === 'https://play.example.com/bridge.js') {
        return route.fulfill({path:'dist/games/bridge.js',contentType:'application/javascript'})
      }
      hits.push({url:req.url(),headers:req.headers()})
      const bridge = req.url().includes('bridge=yes')
      const html = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1.0">' +
        (bridge ? '<script data-host="' + home + '" src="/bridge.js"></script>' : '') +
        '<style>body{margin:0;display:grid;place-content:center;height:100dvh;background:#20385d}button{background:#53eabd;border:0;border-radius:32px;padding:22px;color:#102027;font:bold 20px Arial}</style></head>' +
        '<body><button id="jump" onclick="this.textContent=String(1+(Number(this.textContent)||0));window.SlopFeed?.play()">Jump</button></body></html>'
      await route.fulfill({status:200,body:html,contentType:'text/html'})
    })
    try {await use({home, key, hits})}
    finally {
      await page.close()
      await app.close()
      expect(faults).toEqual([])
      for (const hit of hits) {
        expect(hit.headers.authorization).toBeUndefined()
        expect(hit.headers.referer).toBeUndefined()
      }
    }
  }
})
const button = (page,name) => page.getByRole('button',{name,exact:true})
const pop = page => page.getByRole('dialog')
const username = 'sky_arcade'
async function start(page,home,{bridge=false,guest=false}={}) {
  if (!guest) {
    const claim = await page.request.post(home+'/api/profile/claim',{headers:{Origin:home},data:{username}})
    expect(claim.ok()).toBe(true)
  }
  await page.goto(home)
  await button(page,'Submit game').click()
  const input = page.getByPlaceholder('https://yourgame.com/play')
  await input.fill('http://localhost:7000/something')
  await button(page,'Preview game').click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.locator('.preview-frame')).toHaveCount(0)
  await input.fill('play.example.com/high-jump' + (bridge ? '?bridge=yes':''))
  await button(page,'Preview game').click()
  const testFrame = page.frameLocator('.preview-frame iframe')
  const tap = testFrame.locator('#jump')
  await expect(tap).toBeVisible()
  await tap.click()
  await expect(tap).toHaveText('1')
  await button(page,'Yes, it plays').click()
  await pop(page).getByLabel('Game title').fill('High Jump')
  for(const category of ['Adventure','Horror','Shooter']){
    await expect(pop(page).getByRole('option',{name:category,exact:true})).toHaveCount(1)
  }
  await pop(page).getByLabel('Category').selectOption('Arcade')
  await expect(pop(page).locator('input[name="creator"]')).toHaveCount(0)
  if (!guest) await expect(pop(page).getByText('@'+username,{exact:true})).toBeVisible()
  await pop(page).getByLabel('What’s the game?').fill('Jump over the clouds.')
  await pop(page).getByLabel('How to play').fill('Tap to jump.')
  await expect(button(page,'Submit for review')).toBeDisabled()
}
async function submit(page) {
  await pop(page).getByRole('checkbox').check()
  const submitted = page.waitForResponse(r => r.url().endsWith('/api/submissions'))
  await button(page,'Submit for review').click()
  const response = await submitted
  const body = await response.json()
  expect(response.status(),body.error).toBe(201)
  expect(body.submission.creator).toBe('@'+username)
  await expect(pop(page).getByText('Sent for review')).toBeVisible()
  await expect(pop(page).locator('.private-code')).toHaveText(body.receipt)
  await button(page,'View submissions').click()
  await expect(page.getByText('In review',{exact:true})).toBeVisible()
  await expect(button(page,'Refresh')).toBeEnabled()
  return body
}
async function review(page,app,id,status,note) {
  const response = await page.request.patch(app.home + '/api/admin/submissions/' + id,{
    headers:{Authorization:'Bearer '+app.key},data:{status,note}
  })
  expect(response.ok()).toBeTruthy()
}
async function swipeToPreview(page,x,y,endX,endY) {
  // A direct link gets a different next game on each visit.
  const next = page.locator('.slide.live + .slide')
  await expect(next).toHaveAttribute('data-game',/\S+/)
  const nextId = await next.getAttribute('data-game')
  expect(nextId).not.toBe(await page.locator('.slide.live').getAttribute('data-game'))
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(endX,endY,{steps:16})
  await page.mouse.up()
  await expect(page.locator('.slide.live')).toHaveAttribute('data-game',nextId)
  await expect(page.locator('.remote iframe')).toHaveCount(0)
}

test('a real submission is private, previewed by a moderator, approved, played, then hidden',async({app,page,context})=>{
  await start(page,app.home)
  const file = page.locator('input[type="file"]')
  await file.setInputFiles('public/slop-192.png')
  await expect(pop(page).getByRole('alert')).toContainText('portrait')
  await file.setInputFiles('public/games/stack/cover.webp')
  await expect(button(page,'Preview cover')).toBeVisible()
  const {submission} = await submit(page)
  expect(submission.hasCover).toBe(true)
  const publicUrl = app.home + '/api/games/' + submission.id
  expect((await page.request.get(publicUrl)).status()).toBe(404)
  expect((await page.request.get(publicUrl+'/cover')).status()).toBe(404)
  const admin = await context.newPage()
  await admin.goto(app.home + '/admin')
  await admin.getByLabel('Moderator key').fill(app.key)
  await button(admin,'Open queue').click()
  await expect(admin.locator('.admin-detail')).toContainText('High Jump')
  await expect(admin.locator('.admin-detail img').first()).toBeVisible()
  expect(app.hits.length).toBe(1)
  await button(admin,'Preview').click()
  await expect(admin.frameLocator('dialog iframe').getByText('Jump')).toBeVisible()
  await button(admin,'Close').click()
  await button(admin,'Approve').click()
  await button(pop(admin),'Approve').click()
  await expect(admin.getByText('Queue is clear')).toBeVisible()
  await admin.close()
  await page.bringToFront()
  await button(page,'Refresh').click()
  await page.locator('.receipt-heading').click()
  await button(page,'Play game').click()
  await expect(page).toHaveURL(app.home + '/g/' + submission.id)
  await expect(page.locator('.slide.live iframe')).toHaveCount(0)
  await button(page,'Play game').click()
  const f = page.frameLocator('.slide.live iframe')
  await f.getByText('Jump').click()
  await expect(f.locator('button')).toHaveText('1')
  const result = await (await page.request.get(publicUrl)).json()
  expect(result.game.creator).toBe('@'+username)
  expect(result.game.owner).toBe(username)
  expect(result.game.art).toBe('/api/games/' + submission.id + '/cover')
  await expect.poll(async () => (await (await page.request.get(publicUrl)).json()).game.playCount).toBe(1)
  expect((await page.request.get(publicUrl+'/cover')).headers()['content-type']).toContain('image/jpeg')
  await button(page,'Explore').click()
  await expect(button(page,'Play High Jump')).toBeVisible()
  await review(page,app,submission.id,'hidden','Under review')
  await page.reload()
  await expect(button(page,'Play High Jump')).toHaveCount(0)
  expect((await page.request.get(publicUrl+'/cover')).status()).toBe(404)
})

test.describe('creator on a phone',()=>{
  test.use({viewport:{width:375,height:760},isMobile:true,hasTouch:true})
  test('guests can preview, keep a draft when cancelling sign-in and claim its credit',async({app,page})=>{
    const attempts=[]
    page.on('request',r=>{if(r.method()==='POST' && r.url()===app.home+'/api/submissions') attempts.push(r)})
    await start(page,app.home,{guest:true})
    await expect(button(page,'Claim a username or sign in')).toBeVisible()
    await pop(page).getByRole('checkbox').check()
    await button(page,'Submit for review').click()
    const auth = page.locator('dialog.profile-sheet[open]')
    await expect(auth).toBeVisible()
    await button(auth,'Close').click()
    await expect(auth).toHaveCount(0)
    await expect(pop(page).getByLabel('Game title')).toHaveValue('High Jump')
    await expect(pop(page).getByLabel('How to play')).toHaveValue('Tap to jump.')
    await expect(pop(page).getByRole('checkbox')).toBeChecked()
    expect(attempts).toHaveLength(0)
    await button(page,'Claim a username or sign in').click()
    await auth.getByLabel('Username',{exact:true}).fill(username)
    await button(auth,'Claim username').click()
    await button(auth,'I saved my code').click()
    await expect(pop(page).getByText('@'+username,{exact:true})).toBeVisible()
    expect(attempts).toHaveLength(0)
    await submit(page)
    expect(attempts).toHaveLength(1)
  })
  test('creator can see a rejection, revise the game and follow a new receipt',async({app,page})=>{
    await start(page,app.home)
    const {submission} = await submit(page)
    await review(page,app,submission.id,'rejected','Please add a better hint.')
    await button(page,'Refresh').click()
    await expect(page.getByText('rejected',{exact:true})).toBeVisible()
    await page.locator('.receipt-heading').click()
    await expect(page.getByText(/Please add a better hint/)).toBeVisible()
    await button(page,'Revise game').click()
    await expect(page.getByPlaceholder('https://yourgame.com/play')).toHaveValue('https://play.example.com/high-jump')
    await button(page,'Preview game').click()
    await button(page,'Yes, it plays').click()
    await expect(pop(page).getByLabel('How to play')).toHaveValue('Tap to jump.')
    await pop(page).getByLabel('How to play').fill('Tap the blue button to fly.')
    const second = await submit(page)
    expect(second.submission.id).not.toBe(submission.id)
    await page.reload()
    await button(page,'Submissions').click()
    await expect(page.locator('.receipt-heading')).toHaveCount(2)
    await expect(button(page,'Refresh')).toBeEnabled()
    await review(page,app,second.submission.id,'approved')
    await page.goto(app.home + '/g/' + second.submission.id)
    await button(page,'Play game').click()
    await expect(page.frameLocator('.slide.live iframe').locator('button')).toBeVisible()
    await expect(page.getByRole('button',{name:'Game not loading?'})).toBeVisible()
    await swipeToPreview(page,169,678,165,329)
  })
  test('a page that opts into the helper can send its first play and swipe from inside its own frame',async({app,page})=>{
    await start(page,app.home,{bridge:true})
    const {submission} = await submit(page)
    await review(page,app,submission.id,'approved')
    await page.goto(app.home+'/g/'+submission.id)
    await button(page,'Play game').click()
    await expect(button(page,'Turn sound on')).toBeVisible()
    const f = page.frameLocator('.slide.live iframe')
    await f.getByText('Jump').click()
    await expect(f.locator('button')).toHaveText('1')
    await swipeToPreview(page,137,454,137,180)
  })
})
