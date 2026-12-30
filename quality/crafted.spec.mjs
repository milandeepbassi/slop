import {test,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'
import {catcher,shooter3d,tarot,tarot3d} from './fixtures/crafted.mjs'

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

test.describe('touch play',()=>{
  test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:844}})
  test('one tap starts a sandboxed 3D game with window input handlers',async({page})=>{
    const {app,frame,live}=await arcade(page,shooter3d)
    try {
      await expect(live).toBeVisible()
      await expect(frame.locator('#status')).toContainText('Tap to start')
      // The studio listens on window. Use a single real touch, with no
      // mouse-click fallback, in case the frame misses that first contact.
      await live.evaluate(node=>{
        window.starts=0
        addEventListener('message',e=>{
          if(e.source===node.contentWindow&&e.data?.type==='slop:play')window.starts++
        })
      })
      await page.touchscreen.tap(...await spot(live,180,300))
      await expect(frame.locator('#status')).not.toContainText('Tap to start')
      await expect.poll(()=>page.evaluate(()=>window.starts)).toBe(1)
    }finally{await app.close()}
  })
})

// Reads the scene's own canvas, which sits under the flat one.
const colours=frame=>frame.locator('canvas[aria-hidden]').evaluate(scene=>new Promise(done=>requestAnimationFrame(()=>{
  const c=document.createElement('canvas'),x=c.getContext('2d')
  c.width=c.height=32
  x.drawImage(scene,0,0,32,32)
  const {data}=x.getImageData(0,0,32,32),seen=new Set()
  for(let i=0;i<data.length;i+=4)seen.add((data[i]>>4)+','+(data[i+1]>>4)+','+(data[i+2]>>4))
  done(seen.size)
})))

for(const [name,size] of [['phone',{width:390,height:844}],['desktop',{width:1366,height:768}]])
test('a 3D card table can be played to the end on a '+name,async({page},info)=>{
  await page.setViewportSize(size)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const {app,frame,live}=await arcade(page,tarot3d)
  const shot=async step=>info.attach(step,{body:await page.screenshot(),contentType:'image/png'})
  const tap=async(x,y)=>{await page.mouse.click(...await spot(live,x,y));await page.waitForTimeout(900)}
  try {
    await expect(live).toBeVisible()
    await expect.poll(()=>colours(frame)).toBeGreaterThan(8)
    await begin(page,frame,live)
    const status=()=>frame.locator('#status').textContent()
    // Taps are ignored while a card moves, and slow machines draw few frames.
    for(let round=0;round<8 && !/^Your reading/.test(await status());round++) {
      await tap(180,440)
      for(let i=0;i<3;i++)await tap(72+i*108,280)
      if(round===2)await shot('spread')
      await tap(180,557)
    }
    await expect(frame.locator('#status')).toContainText(/Your reading\. Past: .+Present: .+Future: /s)
    expect(errors).toEqual([])
  } finally {await app.close()}
})

test('a 3D game follows a drag, is listed as 3D and starts again cleanly',async({page})=>{
  await page.setViewportSize({width:1366,height:768})
  const probe=shooter3d.code.replace('start, update,','start, update, probe:0,').replace('S.text(String(score)','S.ctx.canvas.dataset.x=ship.position.x.toFixed(2);S.ctx.canvas.dataset.n=S.scene.children.length;S.text(String(score)')
  const {app,frame,live}=await arcade(page,{...shooter3d,code:probe})
  const flat=frame.locator('canvas[role=application]:visible'),x=async()=>Number(await flat.getAttribute('data-x'))
  try {
    await expect(live).toBeVisible()
    await expect(page.getByText('Action · 3D')).toBeVisible()
    const fresh=await flat.getAttribute('data-n')
    await begin(page,frame,live)
    await page.mouse.move(...await spot(live,180,440))
    await page.mouse.down()
    await page.mouse.move(...await spot(live,60,440),{steps:6})
    await expect.poll(x).toBeLessThan(-1)
    await page.mouse.move(...await spot(live,300,440),{steps:6})
    await expect.poll(x).toBeGreaterThan(1)
    await page.mouse.up()
    await page.getByRole('button',{name:'Restart game',exact:true}).click()
    await expect.poll(()=>flat.getAttribute('data-n')).toBe(fresh)
  } finally {await app.close()}
})

test('removed and replaced 3D objects give their graphics memory back',async({page})=>{
  const code=`let n;return {
    start(){n=0;S.view([0,4,8],[0,0,0]);S.scene.onAfterRender=r=>{const m=r.info.memory;S.ctx.canvas.dataset.held=m.geometries+' '+m.textures}},
    update(){
      n++
      const m=S.mesh('ball',[1+n%50/50],'#ff0000'),g=S.group(),s=S.sign('Hi '+n,1,1,{parent:g})
      const raw=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());S.scene.add(raw)
      S.after(.1,()=>{m.removeFromParent();s.removeFromParent();g.removeFromParent();raw.removeFromParent()})
    },
    draw(){S.ctx.canvas.dataset.n=n}}`
  const {app,frame,live}=await arcade(page,{...tarot3d,code})
  const flat=frame.locator('canvas[role=application]:visible')
  const held=async()=>(await flat.getAttribute('data-held')).split(' ').map(Number)
  try {
    await expect(live).toBeVisible()
    await begin(page,frame,live)
    await expect.poll(async()=>Number(await flat.getAttribute('data-n')),{timeout:20000}).toBeGreaterThan(90)
    // Only shared shapes and the last few objects may remain.
    const [geometries,textures]=await held()
    expect(geometries).toBeLessThan(75)
    expect(textures).toBeLessThan(20)
    await page.getByRole('button',{name:'Restart game',exact:true}).click()
    await expect.poll(async()=>(await held())[0]).toBeLessThan(4)
  } finally {await app.close()}
})

test('a game survives a brief slip between turns, but not a lasting one',async({page})=>{
  // Raises the turn before the next card is dealt, as a real game did.
  const code=wait=>`let turn,cards;return {
    start(){turn=0;cards=['One']},
    draw(){
      S.text(cards[turn].toUpperCase(),180,100)
      if(S.button('Next',80,400,200,80)){turn++;S.after(${wait},()=>{cards.push('Two')})}
      if(cards[1])S.finish({title:'Second card'})
    }}`
  const first=await arcade(page,{...tarot,code:code(.3)})
  try {
    await expect(first.live).toBeVisible()
    await begin(page,first.frame,first.live)
    await page.mouse.click(...await spot(first.live,180,440))
    await expect(first.frame.locator('#status')).toContainText('Second card')
  } finally {await first.app.close()}
  const second=await arcade(page,{...tarot,code:code(60)})
  try {
    await expect(second.live).toBeVisible()
    await begin(page,second.frame,second.live)
    await page.mouse.click(...await spot(second.live,180,440))
    await expect(page.getByRole('heading',{name:'This game hit a bug'})).toBeVisible()
  } finally {await second.app.close()}
})
