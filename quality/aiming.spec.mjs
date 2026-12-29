import catalog from '../public/catalog.json' with {type:'json'}
import {test,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'
test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true})

test('Velvet Break owns the whole drag even when aiming straight up or down',async({page,browserName})=>{
  test.skip(!catalog.some(g=>g.id==='pool'),'Only for builds which include the pool table')
  const app=createArcade({port:0,dataDir:':memory:'})
  const root='http://127.0.0.1:'+(await app.listen()).port
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  try{
    await page.goto(root+'/g/pool')
    const pool=page.locator('.slide.live[data-game="pool"] iframe:not(.waiting)')
    await expect(pool).toBeVisible()
    const drag=async(x,start,end,wait=0)=>{
      await page.mouse.move(x,start)
      await page.mouse.down()
      if(wait) await page.waitForTimeout(wait)
      await page.mouse.move(x,end,{steps:12})
      await page.mouse.up()
    }
    for(const [x,start,end,wait] of [[148,488,240,0],[175,218,561,10],[195,454,185,360]]) {
      await drag(x,start,end,wait)
      await expect(page.locator('.feed.in-play')).toBeVisible()
      await expect(pool).toBeVisible()
      await expect(page).toHaveURL(root+'/g/pool')
      // Even while balls are rolling, touching the felt must not navigate.
      await drag(180,300,570)
      await expect(pool).toBeVisible()
      await page.getByRole('button',{name:'Restart game'}).tap()
      await expect(page.locator('.feed')).not.toHaveClass(/in-play/)
    }
    if (browserName==='chromium'){
      // Exercise actual browser touch events in addition to mouse pointer input.
      const session=await page.context().newCDPSession(page)
      const touch=(type,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:147,y}]:[]})
      await touch('touchStart',488)
      for(let y=476;y>210;y-=12) await touch('touchMove',y)
      await touch('touchEnd')
      await expect(page.locator('.feed.in-play')).toBeVisible()
      await expect(pool).toBeVisible()
      // A quick flick must not consume the next touch as a scroll stop.
      const rect=await page.getByRole('button',{name:'Restart game'}).boundingBox()
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2}]})
      await touch('touchEnd')
      await expect(page.locator('.feed')).not.toHaveClass(/in-play/)
      await session.detach()
    }
    await drag(168,677,285)
    await expect(page.locator('.slide.live')).not.toHaveAttribute('data-game','pool')
    expect(errors).toEqual([])
  }finally{await app.close()}
})
