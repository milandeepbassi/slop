import {test,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'
import {example,describeDesign} from '../server/gen/design.mjs'

test('a funded design is playable and shareable, and a report hides its recipe',async({page})=>{
  const data=example(0),meta=describeDesign(data),objects=new Map()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const app=createArcade({port:0,dataDir:':memory:',generation:{
    env:{SLOP_AI_ENABLED:'1',SLOP_AI_SCHEDULED:'2d',SLOP_MONTHLY_USD:'250'},schedule:false,
    now:()=>Date.UTC(2028,0,1,8),
    makeProvider:()=>({prepare:()=>({maxMicros:500000,run:async()=>({costMicros:150000,data})})}),
    assets:{put:async(k,s)=>objects.set(k,new TextEncoder().encode(s)),get:async k=>objects.get(k)}
  }})
  try{
    const home='http://127.0.0.1:'+(await app.listen()).port
    const result=await app.studio.tick()
    expect(result.state).toBe('published')
    const path='/g/'+result.id
    const active=page.locator('.slide.live iframe:not(.waiting)')
    const budget=page.getByRole('button',{name:/AI game budget/})
    const btn=name=>page.getByRole('button',{name,exact:true})
    await page.goto(home+path)
    await expect(active).toBeVisible()
    await expect(page.getByRole('heading',{name:meta.title})).toBeVisible()
    await expect(budget).toHaveAccessibleName(/\$249\.85 left this month · 1 generated/)
    await budget.click()
    const dialog=page.getByRole('dialog')
    await expect(dialog.getByText('$7.92 left')).toBeVisible()
    await expect(dialog.getByText('5 new games and 15 edits an hour')).toBeVisible()
    await expect(dialog.getByText('$249.85 left')).toBeVisible()
    await expect(dialog.getByText('1 AI game created')).toBeVisible()
    await btn('Close').click()
    for(const [width,height] of [[320,568],[390,844]]){
      await page.setViewportSize({width,height})
      await expect(budget).toBeHidden()
      await btn('Make a game').click()
      await expect(dialog.getByText('$249.85 left')).toBeVisible()
      await btn('Close').click()
    }
    const box=await active.boundingBox()
    await page.mouse.click(box.x+box.width*.4487,box.y+box.height*.4013)
    await expect(page.locator('.feed.in-play')).toBeVisible()
    await btn('Restart game').click()
    await btn('Share game').click()
    await expect(dialog.getByRole('textbox')).toHaveValue(home+path)
    await btn('Close').click()
    await btn('Game details').click()
    await btn('Report game').click()
    await btn('Send report').click()
    await expect(page.locator('.slide.live')).not.toHaveAttribute('data-game',result.id)
    expect((await page.request.get(home+'/api/games/'+result.id+'/recipe')).status()).toBe(404)
    await btn('Make a game').click()
    await budget.click()
    await expect(btn('Play a fresh Slop Mix')).toHaveCount(0)
    await btn('Close').click()
    await expect(page).not.toHaveURL(/\/g\/mix-/)
    await expect(active).toBeVisible()
    expect(errors).toEqual([])
  }finally{await app.close()}
})

test('a paused studio shows the allocation honestly without starting a job',async({page})=>{
  const app=createArcade({port:0,dataDir:':memory:',generation:{env:{SLOP_SHOW_BUDGET:'1'}}})
  try{
    const home='http://127.0.0.1:'+(await app.listen()).port
    await page.goto(home)
    await page.getByRole('button',{name:/AI game budget/}).click()
    await expect(page.getByRole('dialog').getByText('Paused',{exact:true})).toBeVisible()
    await expect(page.getByText('$250.00 left',{exact:true})).toBeVisible()
    expect((await app.studio.tick()).state).toBe('disabled')
  }finally{await app.close()}
})
