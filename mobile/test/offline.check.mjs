// Opens every packed game with all network access blocked and plays one input.
// Needs Playwright: node test/offline.check.mjs [screenshot folder]
import { createRequire } from 'node:module'
import { readdir } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { join } from 'node:path'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright')
const folder = fileURLToPath(new URL('../assets/games/', import.meta.url))
const shots = process.argv[2]
const browser = await chromium.launch()
const results = await Promise.all((await readdir(folder)).filter(n => n.endsWith('.html')).map(async name => {
  const context = await browser.newContext({ viewport:{ width:390, height:760 }, hasTouch:true, isMobile:true })
  const page = await context.newPage()
  const problems = []
  page.on('pageerror', e => problems.push(e.message))
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('focus-without-user-activation')) problems.push(m.text()) })
  page.on('request', r => { if (/^https?:/.test(r.url())) problems.push('requested ' + r.url()) })
  await page.addInitScript(() => {
    window.seen = []
    if (window === top) addEventListener('message', e => window.seen.push(e.data?.type))
  })
  await page.goto(pathToFileURL(join(folder, name)).href)
  await page.waitForFunction(() => window.seen.includes('slop:ready'), null, { timeout:8000 }).catch(() => problems.push('never became ready'))
  await page.evaluate(() => window.slop('mute', false))
  await page.touchscreen.tap(195, 400)
  await page.waitForTimeout(600)
  if (shots) await page.screenshot({ path:join(shots, name.replace('.html', '.png')) })
  await page.evaluate(() => window.slop('restart'))
  await page.waitForTimeout(200)
  await context.close()
  return [name, problems]
}))
await browser.close()
for (const [name, problems] of results) console.log(problems.length ? 'FAIL' : 'ok  ', name, problems.join(' | '))
if (!results.length || results.some(([, p]) => p.length)) process.exitCode = 1
