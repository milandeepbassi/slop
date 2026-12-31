import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {test,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'
import {fullHost,sharedFiles} from './fixtures/full-host.mjs'

const picture=readFileSync(new URL('../public/games/studio/share0.jpg',import.meta.url))
const page=`<!doctype html><html><head><script src="slop.js"></script></head><body style="margin:0;background:#123;color:#fff"><button id="go">Go</button><p id="said"></p>
<script type="module">
const kept=await Slop.load()
said.textContent='Best '+(kept?.best ?? 'none')
go.onclick=()=>{Slop.save({best:70});Slop.score(70);said.textContent='Scored'}
let up=0;addEventListener('keydown',e=>{if(e.key==='j')said.textContent='Pressed j'})
Slop.ready()
</script></body></html>`
const files={'index.html':page,'slop-cover.jpg':picture,'slop-clip.jpg':picture}
const id=n=>'ai-'+String(n).padStart(24,'0')

async function arcade(playwright) {
  const shared=sharedFiles()
  let app
  const host=await fullHost({bucket:shared.bucket,db:()=>app.store.generationDb,site:'http://127.0.0.1:*'})
  app=createArcade({port:0,dataDir:':memory:',generation:{schedule:false,env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1'},
    makeProvider:()=>({prepare(){throw Error('No AI here')}}),assets:shared.assets}})
  const home='http://127.0.0.1:'+(await app.listen()).port,maker=await playwright.request.newContext()
  const post=async(path,data)=>(await maker.post(home+'/api'+path,{headers:{origin:home},data})).json()
  await post('/profile/claim',{username:'space_fox'})
  async function publish(made,title,screens) {
    const {ticket}=await post('/generation',{made,files:true})
    const put=(what,data)=>fetch(host.origin+'/up/'+made+'/'+what,{method:'PUT',headers:{authorization:'Bearer '+ticket},body:data}).then(r=>r.json())
    const list=Object.entries(files).map(([path,data])=>({path,hash:createHash('sha256').update(data).digest('hex'),size:Buffer.byteLength(data)}))
    const {missing}=await put('files.json',JSON.stringify(list))
    for(const {path,hash} of list)if(missing.includes(hash))await put(hash,files[path])
    await put('done','')
    return post('/generation',{made,full:{title,description:'Fly a mech over a burning city.',controls:'Mouse to aim, W A S D to move.',category:'Action',accent:'#ffaa33',screens}})
  }
  return {home,publish,async close() {await maker.dispose();host.close();await app.close()}}
}

const shot=async(page,info,name)=>info.attach(name,{body:await page.screenshot(),contentType:'image/png'})

test('a computer has a shelf for desktop games and plays them at full size',async({page,playwright},info)=>{
  const slop=await arcade(playwright)
  try {
    await page.goto(slop.home+'/explore')
    await expect(page.locator('.tile').first()).toBeVisible()
    await expect(page.locator('.pc-shelf')).toHaveCount(0)
    expect((await slop.publish(id(1),'Pilot School','desktop')).game.screens).toBe('desktop')
    await slop.publish(id(2),'Tiny Harbour','both')
    await page.reload()
    const shelf=page.locator('.pc-shelf')
    await expect(shelf.getByRole('button')).toHaveCount(1)
    await expect.poll(()=>shelf.locator('img').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0)
    await shot(page,info,'shelf')
    await shelf.getByRole('button',{name:'Play Pilot School'}).click()
    await shot(page,info,'slide')
    await expect(page.getByRole('button',{name:'Remix'})).toHaveCount(0)
    await page.getByRole('button',{name:'Play full game'}).click()
    const dialog=page.getByRole('dialog',{name:'Pilot School'}),game=dialog.frameLocator('iframe')
    await expect(game.locator('#said')).toHaveText('Best none')
    expect((await dialog.locator('iframe').boundingBox()).width).toBe(1366)
    // Keys go to the game and do not move the feed.
    await page.keyboard.press('j')
    await expect(game.locator('#said')).toHaveText('Pressed j')
    await game.getByRole('button',{name:'Go'}).click()
    await expect(game.locator('#said')).toHaveText('Scored')
    await shot(page,info,'playing')
    await dialog.getByRole('button',{name:'Restart game'}).click()
    await expect(game.locator('#said')).toHaveText('Best 70')
    await dialog.getByRole('button',{name:'Back'}).click()
    await expect(dialog).toHaveCount(0)
    await expect(page).toHaveURL(new RegExp('/g/'+id(1)))
    await expect(page.locator('.personal-best')).toContainText('70')
  } finally {await slop.close()}
})

test.describe('phone',()=>{
  test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  test('a phone shows a clip and a link for a desktop game, and plays one that is for phones',async({page,playwright},info)=>{
    const slop=await arcade(playwright)
    try {
      await slop.publish(id(1),'Pilot School','desktop')
      await slop.publish(id(2),'Tiny Harbour','both')
      await page.addInitScript(()=>{navigator.share=async data=>{window.shared=data}})
      await page.goto(slop.home+'/g/'+id(1))
      const slide=page.locator('.slide.live')
      await expect(slide).toContainText('Made for a computer')
      await expect(slide.frameLocator('.full-clip').locator('div')).toBeVisible()
      await expect(slide.getByRole('button',{name:'Play full game'})).toHaveCount(0)
      await slide.getByRole('button',{name:'Play on your computer'}).click()
      expect((await page.evaluate(()=>window.shared)).url).toBe(slop.home+'/g/'+id(1))
      await shot(page,info,'desktop only')
      await page.goto(slop.home+'/explore')
      await expect(page.locator('.tile').first()).toBeVisible()
      await expect(page.locator('.pc-shelf')).toHaveCount(0)
      await page.goto(slop.home+'/g/'+id(2))
      await slide.getByRole('button',{name:'Play full game'}).click()
      await expect(page.getByRole('dialog',{name:'Tiny Harbour'}).frameLocator('iframe').locator('#said')).toHaveText('Best none')
      await shot(page,info,'playing on a phone')
    } finally {await slop.close()}
  })
})
