import {test,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'
import {catcher,tarot} from './fixtures/crafted.mjs'

// Sample replies travel the real path: prompt, checks, storage, feed, frame.
async function arcade(page,craft) {
  const objects=new Map()
  const app=createArcade({port:0,dataDir:':memory:',generation:{
    env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1',SLOP_MONTHLY_USD:'250'},schedule:false,now:()=>Date.UTC(2028,0,1,8),
    makeProvider:()=>({prepare:()=>({maxMicros:500000,run:async()=>({costMicros:150000,data:craft})})}),
    assets:{put:async(k,s)=>objects.set(k,new TextEncoder().encode(s)),get:async k=>objects.get(k)}
  }})
  const home='http://127.0.0.1:'+(await app.listen()).port
  const headers={origin:home}
  await page.request.post(home+'/api/profile/claim',{headers,data:{username:'space_fox'}})
  const made=await page.request.post(home+'/api/generation',{headers,data:{prompt:'A tarot card game'}})
  expect(made.status()).toBe(201)
  await page.goto(home+'/g/'+(await made.json()).id)
  return {app,frame:page.frameLocator('.slide.live iframe'),live:page.locator('.slide.live iframe:not(.waiting)')}
}
// World positions are 360 by 600, scaled between the feed's header and footer.
async function spot(live,x,y) {
  const {x:left,y:top,width,height}=await live.boundingBox()
  const s=Math.min(width/360,(height-130)/600)
  return [left+(width-360*s)/2+x*s,top+56+(height-130-600*s)/2+y*s]
}

// A frame that has only just appeared may not receive the first click, and
// WebKit draws slowly on busy machines. Wait for the game to say it began.
async function begin(page,frame,live) {
  await expect(async()=>{
    await page.mouse.click(...await spot(live,180,300))
    await expect(frame.locator('#status')).not.toContainText('Tap to start',{timeout:500})
  }).toPass()
}

for(const [name,size] of [['small phone',{width:320,height:568}],['phone',{width:390,height:844}],['desktop',{width:1366,height:768}]])
test('a tarot idea becomes a tarot reading on a '+name,async({page},info)=>{
  await page.setViewportSize(size)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const {app,frame,live}=await arcade(page,tarot)
  const shot=async step=>info.attach(step,{body:await page.screenshot(),contentType:'image/png'})
  const tap=async(x,y,wait=650)=>{await page.mouse.click(...await spot(live,x,y));await page.waitForTimeout(wait)}
  try {
    await expect(live).toBeVisible()
    await page.waitForTimeout(300)
    await shot('start')
    await begin(page,frame,live)
    const reading=async()=>/^Your reading/.test(await frame.locator('#status').textContent())
    // The game ignores taps while a card is moving, so go round again if a
    // slow frame swallowed one. Extra taps on finished steps do nothing.
    for(let round=0;round<4 && !await reading();round++) {
      for(let i=0;i<3 && !await reading();i++)await tap(180,470)
      for(let i=0;i<3 && !await reading();i++)await tap(66+i*114,210)
      if(!round)await shot('spread')
      if(!await reading())await tap(180,467)
    }
    await page.waitForTimeout(700)
    await expect(frame.locator('#status')).toContainText(/Your reading\. Past: .+Present: .+Future: /s)
    await shot('reading')
    // Replay opens a moment after the result has been drawn.
    await expect(async()=>{
      await page.mouse.click(...await spot(live,180,300))
      await expect(frame.locator('#status')).toContainText('Velvet Tarot. Tap the deck',{timeout:500})
    }).toPass()
    expect(errors).toEqual([])
  } finally {await app.close()}
})

test('dragging plays the game and its score reaches the feed',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  await page.addInitScript(()=>addEventListener('message',e=>{if(e.data?.type==='slop:score')window.lastScore=e.data.score}))
  const {app,frame,live}=await arcade(page,catcher)
  try {
    await expect(live).toBeVisible()
    await begin(page,frame,live)
    await page.mouse.move(...await spot(live,180,525))
    await page.mouse.down()
    await page.mouse.move(...await spot(live,45,525),{steps:8})
    await page.mouse.up()
    await expect(frame.locator('#status')).toContainText('Breakfast is served',{timeout:30000})
    expect(await page.evaluate(()=>Number.isInteger(window.lastScore))).toBe(true)
  } finally {await app.close()}
})

test('a key let go while paused does not stay held',async({page})=>{
  const code=`let held;return {start(){held=false},draw(){S.box(0,0,360,600,{fill:held?'#ff0000':'#0000ff'})},key(name,down){held=down}}`
  const {app,frame,live}=await arcade(page,{...tarot,code})
  const pixel=()=>frame.locator('canvas:visible').evaluate(c=>[...c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data].slice(0,3))
  try {
    await expect(live).toBeVisible()
    // A frame that has only just appeared may not receive the first click yet.
    await expect(async()=>{
      await page.mouse.click(...await spot(live,180,300))
      expect(await pixel()).toEqual([0,0,255])
    }).toPass()
    await page.keyboard.down('ArrowLeft')
    await expect.poll(pixel).toEqual([255,0,0])
    await page.getByRole('button',{name:/^Pause/}).first().click()
    await page.keyboard.up('ArrowLeft')
    await page.getByRole('button',{name:/^(Resume|Play|Continue)/}).first().click()
    await expect.poll(pixel).toEqual([0,0,255])
  } finally {await app.close()}
})

test('a broken game offers a way out, and cannot freeze or read the page',async({page})=>{
  const {app}=await arcade(page,{...tarot,code:'return {start(){while(true);},draw(){}}'})
  try {
    await expect(page.getByRole('heading',{name:'This game hit a bug'})).toBeVisible()
    await expect(page.getByRole('button',{name:'Next game',exact:true}).last()).toBeVisible()
  } finally {await app.close()}
  // Reaching the global object through a constructor needs eval, which the frame's policy blocks.
  const other=await arcade(page,{...tarot,code:'const g=start.constructor("return this")();function start(){g.document.title="x"}return {start,draw(){}}'})
  try {await expect(page.getByRole('heading',{name:'This game hit a bug'})).toBeVisible()}
  finally {await other.app.close()}
})
