import {test as base,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'

const iphone='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
const pixel='Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'
const button=(page,name)=>page.getByRole('button',{name,exact:true})
const card=page=>page.locator('.home-card')
const saved=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('slop.v1.homescreen')))
const test=base.extend({
  home:async({page},use)=>{
    const app=createArcade({port:0,dataDir:':memory:'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    try{
      await use('http://127.0.0.1:'+(await app.listen()).port)
      expect(errors).toEqual([])
    }finally{await app.close()}
  }
})
async function swipe(page,times) {
  for(let i=0;i<times;i++){
    const live=page.locator('.slide.live')
    const before=await live.getAttribute('data-game')
    await page.waitForTimeout(300)
    await button(page,'Next game').filter({visible:true}).first().tap()
    await expect(live).not.toHaveAttribute('data-game',before)
  }
}
// Stand in for Chrome's one-use install event.
const offer=(page,outcome)=>page.evaluate(outcome=>{
  const event=new Event('beforeinstallprompt',{cancelable:true})
  event.prompt=async()=>{window.prompted=(window.prompted||0)+1}
  event.userChoice=Promise.resolve({outcome})
  dispatchEvent(event)
},outcome)
test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true})

test.describe('iPhone',()=>{
  test.use({userAgent:iphone})
  test('the Home Screen app opens a fresh game after a long break',async({page,home})=>{
    const showing=page.locator('.slide.live')
    const leave=minutes=>page.evaluate(minutes=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:true})
      document.dispatchEvent(new Event('visibilitychange'))
      sessionStorage.setItem('slop.v1.left',JSON.stringify(Date.now()-minutes*60000))
    },minutes)
    const comeBack=()=>page.evaluate(()=>{
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}))
    // The icon was added from a game's own address.
    await page.goto(home+'/g/putt')
    await expect(showing).toHaveAttribute('data-game','rush')
    await expect(page).toHaveURL(home+'/')
    // Asleep in the background, then opened again.
    await swipe(page,1)
    const last=await showing.getAttribute('data-game')
    await leave(2)
    await comeBack()
    await page.waitForTimeout(300)
    await expect(showing).toHaveAttribute('data-game',last)
    await leave(20)
    await comeBack()
    await expect(showing).not.toHaveAttribute('data-game',last)
    // A quick reload keeps the game, and so does a challenge from a friend.
    const next=await showing.getAttribute('data-game')
    await page.reload()
    await expect(showing).toHaveAttribute('data-game',next)
    await page.evaluate(()=>sessionStorage.clear())
    await page.goto(home+'/g/putt?beat=12')
    await expect(showing).toHaveAttribute('data-game','putt')
  })
  test('each launch starts on a game from the full catalogue that was not shown before',async({page,home})=>{
    const game=(id,extra)=>({id,title:id,creator:'Slop Arcade',category:'Racing',color:'#ff5267',description:'A game.',controls:'Drag.',
      action:'Drag',input:'point',source:'seed',url:'/games/'+id+'/index.html',art:'/games/'+id+'/cover.webp',render:'webgl',
      likeCount:0,playCount:0,liked:false,saved:false,...extra})
    const games=Array.from({length:12},(_,i)=>game('fest-visit-'+i))
    await page.route('**/api/games?compact=1',async route=>{
      const reply=await route.fetch(), body=await reply.json()
      await route.fulfill({response:reply,json:{games:[...body.games,...games]}})
    })
    const showing=page.locator('.slide.live'), opened=[]
    for(let visit=0;visit<4;visit++){
      await page.goto(home)
      await expect(showing).toHaveAttribute('data-game',visit?/^fest-visit-/:'rush')
      const id=await showing.getAttribute('data-game')
      expect(opened).not.toContain(id)
      opened.push(id)
      await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('slop.v1.next'))?.id)).toMatch(/^fest-visit-/)
      await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('slop.v1.next')).id)).not.toBe(id)
    }
  })
  test('likes, saves and quick skips teach the feed, on this device only',async({page,home})=>{
    const sent=[]
    page.on('request',r=>sent.push(r.url()+(r.postData()||'')))
    const taste=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('slop.v1.taste'))||{})
    const category=await (await page.request.get(home+'/api/games')).json().then(r=>r.games.find(g=>g.id==='rush').category)
    await page.goto(home+'/g/rush')
    const live=page.locator('.slide.live')
    await expect(live).toHaveAttribute('data-game','rush')
    await button(page,'Upvote').filter({visible:true}).first().tap()
    expect((await taste())[category]).toBe(3)
    await expect(button(page,'Upvote').filter({visible:true}).first()).toHaveAttribute('aria-pressed','true')
    await button(page,'Upvote').filter({visible:true}).first().tap()
    expect(Math.abs((await taste())[category])).toBeLessThan(.1)
    await button(page,'Save game').filter({visible:true}).first().tap()
    const saved=(await taste())[category]
    expect(saved).toBeGreaterThan(1.8)
    await page.reload()
    await expect(live).toHaveAttribute('data-game','rush')
    await button(page,'Next game').filter({visible:true}).first().tap()
    await expect.poll(async()=>(await taste())[category]).toBeLessThan(saved)
    expect(sent.filter(text=>/taste/.test(text) && !/assets/.test(text))).toEqual([])
  })
  test('asks after three swipes, and closing it lasts 14 days',async({page,home})=>{
    await page.goto(home)
    await swipe(page,2)
    await expect(card(page)).toHaveCount(0)
    await swipe(page,1)
    await expect(card(page)).toBeVisible()
    await button(card(page),'Dismiss').tap()
    await expect(card(page)).toHaveCount(0)
    const days=((await saved(page)).later-Date.now())/864e5
    expect(days).toBeGreaterThan(13.9)
    expect(days).toBeLessThanOrEqual(14)
    await page.reload()
    await swipe(page,3)
    await expect(card(page)).toHaveCount(0)
    await page.evaluate(()=>localStorage.setItem('slop.v1.homescreen',JSON.stringify({later:Date.now()-1})))
    await page.reload()
    await swipe(page,3)
    await expect(card(page)).toBeVisible()
  })
  test('shows the steps and stops asking after Got it',async({page,home})=>{
    await page.goto(home)
    await swipe(page,3)
    await button(page,'Show me how').tap()
    await expect(page.getByRole('dialog')).toContainText('Tap Share in Safari')
    await button(page,'Got it').tap()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(card(page)).toHaveCount(0)
    expect(await saved(page)).toEqual({added:true})
  })
  test('makes way when a game starts',async({page,home})=>{
    await page.goto(home)
    await swipe(page,3)
    await expect(card(page)).toBeVisible()
    await expect(page.locator('.slide.live iframe:not(.waiting)')).toBeVisible()
    // Games need different first moves, so send the message they all share.
    const frame=await (await page.locator('.slide.live iframe').elementHandle()).contentFrame()
    await frame.evaluate(()=>parent.postMessage({type:'slop:play'},'*'))
    await expect(card(page)).toHaveCount(0)
    expect(await saved(page)).toBeNull()
  })
  test('never asks inside the Home Screen app',async({page,home})=>{
    await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}))
    await page.goto(home)
    await swipe(page,4)
    await expect(card(page)).toHaveCount(0)
  })
})

test.describe('X in-app browser',()=>{
  test.use({userAgent:iphone.replace(/Version.*/,'Mobile/15E148 Twitter for iPhone/11.0')})
  test('does not offer steps that cannot work there',async({page,home})=>{
    await page.goto(home)
    await swipe(page,4)
    await expect(card(page)).toHaveCount(0)
  })
})

test.describe('Android',()=>{
  test.use({userAgent:pixel})
  test('opens the browser install prompt from the card',async({page,home})=>{
    await page.goto(home)
    await swipe(page,3)
    await expect(card(page)).toHaveCount(0)
    await offer(page,'accepted')
    await button(page,'Add to Home Screen').tap()
    await expect.poll(()=>saved(page)).toEqual({added:true})
    expect(await page.evaluate(()=>window.prompted)).toBe(1)
    await expect(card(page)).toHaveCount(0)
  })
  test('waits 14 days when the install is declined',async({page,home})=>{
    await page.goto(home)
    await offer(page,'dismissed')
    await swipe(page,3)
    await button(page,'Add to Home Screen').tap()
    await expect.poll(()=>page.evaluate(()=>window.prompted)).toBe(1)
    expect((await saved(page)).later).toBeGreaterThan(Date.now())
  })
})
