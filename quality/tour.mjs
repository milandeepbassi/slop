// Launch each real game in the actual client. All interaction tests run
// against a disposable loopback server, never a public leaderboard.
import { webkit, chromium } from '@playwright/test'
import { readFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { createArcade } from '../server/index.mjs'
import { mixGame } from '../mix/index.mjs'

const web = process.env.BROWS==='webkit'
const browser = await (web ? webkit : chromium).launch({
  executablePath:(web ? process.env.WEBKIT_EXECUTABLE_PATH : process.env.CHROMIUM_EXECUTABLE_PATH) || undefined,
})
const app = createArcade({port:0,dataDir:':memory:'})
const url = 'http://127.0.0.1:'+(await app.listen()).port
const catalog = JSON.parse(readFileSync('public/catalog.json','utf8'))
const gestures = JSON.parse(readFileSync('quality/gestures.json','utf8'))
const filter = process.argv.slice(2)
const items = (filter.length ? filter : Object.keys(gestures)).map(id=>catalog.find(g=>g.id===id)||mixGame(id))
const folder = resolve(process.env.SLOP_SHOTS || 'test-results/tour',web?'webkit':'chromium')
mkdirSync(folder,{recursive:true})
const failed=[]
const issue = message => {throw new Error(message)}
const asleep = time=>new Promise(resolve=>setTimeout(resolve,time))
let count=0
try {
  for(const game of items) {
    const {id} = game
    const logs = []
    const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1})
    page.on('pageerror',e=>logs.push(e.message))
    page.on('console',m=>{if(m.type()==='error' && /content security|refused to|blocked by/i.test(m.text()))logs.push(m.text().slice(0,120))})
    const active=page.locator('.slide.live iframe:not(.waiting)')
    const deck=page.locator('.slide.live')
    const gesture = async (sx,sy,hold,dx,dy=0) => {
      const b = await active.boundingBox()
      const x=b.x+b.width*sx, y=b.y+b.height*sy
      if (!dx&&!dy&&hold<=90) { await page.touchscreen.tap(x,y);return }
      await page.mouse.move(x,y)
      await page.mouse.down()
      if(dx||dy) await page.mouse.move(x+dx*b.width,y+dy*b.height,{steps:7})
      await asleep(hold)
      await page.mouse.up()
    }
    try {
      page.setDefaultTimeout(7000)
      await page.goto(url+'/g/'+id)
      await active.waitFor({state:'visible'})
      if((await deck.getAttribute('data-game'))!==id) issue('deep link went to a different game')
      await page.evaluate(()=>document.fonts.ready)
      await asleep(370)
      const countPlays = async ()=>(await (await page.request.get(url+'/api/games/'+id)).json()).game.playCount
      const before=game.source!=='mix'?await countPlays():0
      if(!web || process.env.SLOP_SHOTS) await page.screenshot({path:resolve(folder,id+'.jpg'),quality:82,type:'jpeg'})
      // Pool uses the whole table for aiming. Start off the bottom rail.
      await gesture(.46,id==='pool'?.865:.65,0,.006,-.34)
      await page.locator('.slide.live:not([data-game="'+id+'"]) iframe:not(.waiting)').waitFor({timeout:3500})
      if(game.source!=='mix') {
        if (await countPlays()!==before) issue('swipe recorded a play')
      }
      await asleep(385)
      await page.keyboard.press('k')
      await page.locator('.slide.live[data-game="'+id+'"] iframe:not(.waiting)').waitFor({timeout:3000})
      await asleep(385)
      for(const g of gestures[id]||[]) {await gesture(...g); await asleep(60)}
      await page.locator('.feed.in-play').waitFor({timeout:2400})
      await page.getByRole('button',{name:'Pause game',exact:true}).click()
      await page.getByRole('button',{name:'Resume',exact:true}).click()
      await page.getByRole('button',{name:'Restart game',exact:true}).click()
      await page.locator('.feed:not(.in-play)').waitFor({timeout:1500})
      if(logs.length) issue(logs.join(' / '))
    } catch(err) {
      const summary=id+' '+err.message.split('\n')[0]+' '+logs.join(' ')
      console.error('FAILED',summary)
      failed.push(summary)
      await page.screenshot({path:resolve(folder,id+'-fail.png')}).catch(()=>{})
    } finally {
      await page.close()
    }
    count++
    if(count%10===0) console.log(count,'of',items.length,'checked')
  }
} finally {
  await browser.close()
  await app.close()
}
console.log(count-failed.length,'passed of',count)
if(failed.length){console.log(failed.join('\n'));process.exitCode=1}
