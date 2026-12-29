import { test as base, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { createArcade } from '../server/index.mjs'

const test=base.extend({
  local:async({},use)=>{
    const key=randomUUID()
    const app=createArcade({dataDir:':memory:',port:0,adminKey:key})
    const {port}=await app.listen()
    try{await use({home:'http://127.0.0.1:'+port,headers:{Authorization:'Bearer '+key}})}
    finally {await app.close()}
  },
  monitor:[async({page},use)=>{
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await use()
    expect(errors).toEqual([])
  },{auto:true}]
})
const button=(p,name)=>p.getByRole('button',{name,exact:true})
const ready=p=>expect(p.locator('.slide.live iframe:not(.waiting)')).toBeVisible()
const pressed=(p,name,on=true)=>expect(button(p,name)).toHaveAttribute('aria-pressed',String(on))
const count=(p,name,n)=>expect(button(p,name)).toHaveText(n ? String(n) : '')

test('votes switch, undo, survive reload and count once per browser', async({page,browser,local})=>{
  await page.goto(local.home)
  await ready(page)
  await button(page,'Upvote').click()
  await pressed(page,'Upvote')
  await count(page,'Upvote',1)
  await button(page,'Downvote').click()
  await pressed(page,'Downvote')
  await pressed(page,'Upvote',false)
  await count(page,'Upvote',0)
  const state=local.home+'/api/games/rush'
  await expect.poll(async()=>(await (await page.request.get(state)).json()).game.vote).toBe(-1)
  await page.reload()
  await pressed(page,'Downvote')
  await button(page,'Downvote').click()
  await count(page,'Downvote',0)
  await pressed(page,'Downvote',false)
  await button(page,'Upvote').click()
  await expect.poll(async()=>(await (await page.request.get(state)).json()).game.vote).toBe(1)
  const second=await browser.newPage()
  try{
    await second.goto(local.home)
    await ready(second)
    await count(second,'Upvote',1)
    await pressed(second,'Upvote',false)
    const done=second.waitForResponse(r=>r.url().endsWith('/rush/state'))
    await button(second,'Upvote').click()
    expect((await done).ok()).toBeTruthy()
    await count(second,'Upvote',2)
    await page.reload()
    await count(page,'Upvote',2)
    await pressed(page,'Upvote')
  }finally{await second.close()}
})

test('votes recover from a failed write and a rapid change',async({page,local})=>{
  await page.goto(local.home)
  await ready(page)
  await page.route('**/rush/state',r=>r.fulfill({status:429,json:{error:'Too many votes.'}}),{times:1})
  await button(page,'Upvote').click()
  await expect(page.getByText('Too many votes.')).toBeVisible()
  await pressed(page,'Upvote',false)
  await count(page,'Upvote',0)
  await page.route('**/rush/state',async r=>{await new Promise(ok=>setTimeout(ok,450));await r.continue()},{times:1})
  await button(page,'Upvote').click()
  await button(page,'Downvote').click()
  await pressed(page,'Downvote')
  await expect.poll(async()=>(await (await page.request.get(local.home+'/api/games/rush')).json()).game.vote).toBe(-1)
  await page.reload()
  await pressed(page,'Downvote')
  await count(page,'Upvote',0)
  await count(page,'Downvote',1)
})

for(const id of ['rush','mix-vault-00000011']) {
  test('comments, report and owner review on '+id,async({page,browser,local})=>{
    const url=local.home+'/g/'+id
    const text='Try a quick tap just before the turn 🎮'
    await page.goto(url)
    await ready(page)
    await button(page,'Comments').click()
    await expect(page.getByText('First one here')).toBeVisible()
    await expect(button(page,'Post comment')).toBeDisabled()
    const input=page.getByLabel('Add a comment')
    await input.fill('x'.repeat(281))
    await expect(button(page,'Post comment')).toBeDisabled()
    await input.fill('https://example.com')
    await button(page,'Post comment').click()
    await expect(page.getByRole('alert')).toContainText('links')
    await input.fill(text)
    await button(page,'Post comment').click()
    await expect(page.getByText(text)).toBeVisible()
    await expect(button(page,'Delete comment')).toBeVisible()
    await expect(button(page,'Report comment')).toHaveCount(0)
    await button(page,'Close').click()
    await count(page,'Comments',1)
    const second=await browser.newPage({viewport:{width:375,height:740},hasTouch:true,isMobile:true})
    try{
      await second.goto(url)
      await ready(second)
      await count(second,'Comments',1)
      await button(second,'Comments').tap()
      await expect(second.getByText(text)).toBeVisible()
      await button(second,'Report comment').tap()
      await button(second,'Send report').tap()
      await expect(second.getByText('Report sent for review')).toBeVisible()
      await expect(second.getByText(text)).toHaveCount(0)
      await button(second,'Close').tap()
      await count(second,'Comments',0)
      await button(page,'Comments').click()
      await expect(page.getByText('First one here')).toBeVisible()
      const {comments}=await (await page.request.get(local.home+'/api/admin/queue',{headers:local.headers})).json()
      expect(comments).toHaveLength(1)
      const decision=await page.request.post(local.home+'/api/admin/comments/'+comments[0].id+'/restore',{headers:local.headers,data:{}})
      expect(decision.ok()).toBeTruthy()
      await button(page,'Refresh comments').click()
      await expect(page.getByText(text)).toBeVisible()
      await button(page,'Delete comment').click()
      await button(page,'Delete').click()
      await expect(page.getByText('Comment deleted')).toBeVisible()
      await button(page,'Close').click()
      await count(page,'Comments',0)
    }finally{await second.close()}
  })
}
