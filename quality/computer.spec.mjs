import {test,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'

const button=(page,name)=>page.getByRole('button',{name,exact:true}),pc='00000000-0000-4000-8000-000000000001'

test.use({viewport:{width:390,height:844}})
test('a phone starts a game on the computer at home and publishes it',async({page},info)=>{
  const app=createArcade({port:0,dataDir:':memory:',generation:{schedule:false,env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1',SLOP_WEEKLY_USD:'60'},
    makeProvider:()=>({prepare:()=>({maxMicros:500000,run(){throw Error('The computer makes it')}})}),assets:{put:async()=>{},get:async()=>null}}})
  const home='http://127.0.0.1:'+(await app.listen()).port
  const post=async(path,data)=>(await page.request.post(home+'/api'+path,{headers:{origin:home},data})).json()
  const report=data=>post('/generation',{computer:{id:pc,able:true,...data}})
  const shot=async name=>info.attach(name,{body:await page.screenshot(),contentType:'image/png'})
  // Coming back to Slop asks again at once.
  const look=()=>page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  const sheet=page.getByRole('dialog'),idea='A lighthouse keeper who guides ships through a storm. '.repeat(6).trim()
  try {
    await post('/profile/claim',{username:'space_fox'})
    await report({take:0})
    await page.goto(home+'/explore')
    await button(page,'Generate a game').click()
    await expect(sheet).toContainText('Your computer makes this with your own AI plan')
    await button(sheet,'Let Slop make it instead').click()
    await expect(button(sheet,'Generate')).toBeVisible()
    await button(sheet,'Use my computer').click()
    await sheet.getByLabel('Describe your game').fill(idea)
    await shot('sheet')
    await button(sheet,'Make it on my computer').click()
    await expect(sheet).toContainText('Waiting for your computer')
    await shot('sent')
    const {orders:[order]}=await report({take:1})
    expect(order).toMatchObject({idea,state:'making'})
    await button(sheet,'Keep browsing').click()
    await button(page,'Your profile').click()
    await page.getByRole('button',{name:/^My games/}).click()
    const card=page.locator('.computer-game')
    await expect(card).toContainText('Your computer is making it')
    const say=game=>report({take:0,games:[{id:order.id,title:'Lantern Keeper',...game}]})
    await say({state:'making',note:'Ghost ships'})
    await look()
    await expect(card).toContainText('Lantern Keeper')
    await expect(card).toContainText('Ghost ships')
    await shot('making')
    await say({state:'ready',screens:'desktop'})
    await look()
    await expect(card).toContainText('everyone can play it on a computer')
    await button(card,'Publish').click()
    await expect(card).toContainText('Publishing')
    expect((await say({state:'ready'})).orders[0].state).toBe('publish')
    await say({state:'published',game:'ai-'+'a'.repeat(24)})
    await look()
    await expect(card).toHaveCount(0)
  } finally {await app.close()}
})
test('without a computer that is awake, Slop makes the game',async({page},info)=>{
  const app=createArcade({port:0,dataDir:':memory:',generation:{schedule:false,env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1',SLOP_WEEKLY_USD:'60'},
    makeProvider:()=>({prepare:()=>({maxMicros:500000,run(){throw Error('Not asked')}})}),assets:{put:async()=>{},get:async()=>null}}})
  const home='http://127.0.0.1:'+(await app.listen()).port,sheet=page.getByRole('dialog')
  try {
    await page.request.post(home+'/api/profile/claim',{headers:{origin:home},data:{username:'space_fox'}})
    await page.goto(home+'/explore')
    await button(page,'Generate a game').click()
    await expect(button(sheet,'Generate')).toBeVisible()
    await expect(sheet.locator('.computer-note')).toHaveCount(0)
    await page.request.post(home+'/api/generation',{headers:{origin:home},data:{computer:{id:pc,able:true}}})
    await app.store.generationDb.prepare('UPDATE maker_computers SET seen_ms=seen_ms-200000').run()
    await page.reload()
    await button(page,'Generate a game').click()
    await expect(sheet).toContainText('Your computer is asleep, or Slop Maker isn’t open, so Slop makes this one.')
    await expect(button(sheet,'Generate')).toBeVisible()
    await info.attach('asleep',{body:await page.screenshot(),contentType:'image/png'})
  } finally {await app.close()}
})
test('a phone reads a chat from the computer, asks for a change and publishes',async({page},info)=>{
  const app=createArcade({port:0,dataDir:':memory:',generation:{schedule:false,env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1',SLOP_WEEKLY_USD:'60'},
    makeProvider:()=>({prepare:()=>({maxMicros:500000,run(){throw Error('Not asked')}})}),assets:{put:async()=>{},get:async()=>null}}})
  const home='http://127.0.0.1:'+(await app.listen()).port,game='00000000-0000-4000-8000-000000000002'
  const post=async(path,data)=>(await page.request.post(home+'/api'+path,{headers:{origin:home},data})).json()
  const desk=news=>post('/generation',{desk:{id:pc,...news}})
  const shot=async name=>{await page.waitForTimeout(300);await info.attach(name,{body:await page.screenshot(),contentType:'image/png'})}
  const line=(kind,text,files)=>({kind,text,at:1,...files ? {files} : {}})
  const start=[line('you','A lighthouse keeper who guides ships through a storm. Use my pictures for the ghosts.',['ghost.png']),line('step','Planning your game'),
    line('said','I’ll build this for computers: a stormy coast in 3D, with ghost ships that hide in the fog.'),line('step','First version'),line('said','You can walk the lighthouse and turn the lamp.')]
  const body={title:'Lantern Keeper',state:'working',doing:'Writing',screens:'desktop',requests:[],made:true,plan:{steps:['Ghost ships','The storm','Sound'],done:0},lines:[...start,line('step','Ghost ships'),line('work','Made a picture'),line('thought','Placing the ships along the reef so the beam reaches them')]}
  const brief=(id,title,state,more)=>({id,title,state,changed:Date.now()-4e6,...more})
  try {
    await post('/profile/claim',{username:'space_fox'})
    await post('/generation',{computer:{id:pc,able:true}})
    await desk({chats:[brief(game,'Lantern Keeper','working',{changed:Date.now()}),brief(game.replace(/2$/,'3'),'Moon Tarot','ready'),brief(game.replace(/2$/,'4'),'Neon Drift','paused',{problem:true,changed:1e12})]})
    await page.goto(home+'/me')
    await page.getByRole('button',{name:/^My games/}).click()
    const list=page.getByRole('region',{name:'On your computer'}),sheet=page.getByRole('dialog')
    await expect(list).toContainText('Needs you')
    await shot('list')
    await list.getByRole('button',{name:/Lantern Keeper/}).click()
    await expect(sheet).toContainText('Getting the chat from your computer')
    expect((await desk()).watching).toEqual([game])
    await desk({chat:{id:game,body}})
    await expect(sheet).toContainText('Placing the ships along the reef')
    await expect(sheet).toContainText('Making it, step 1 of 3')
    await expect(button(sheet,'Stop')).toBeVisible()
    await sheet.getByLabel('Ask for a change').fill('Make the storm scarier')
    await button(sheet,'Send').click()
    await expect(sheet).toContainText('Sending to your computer')
    await shot('chat')
    const {asks:[ask]}=await desk()
    expect(ask).toMatchObject({kind:'say',text:'Make the storm scarier'})
    await desk({done:[{id:ask.id}],chat:{id:game,body:{...body,requests:[ask.text]}}})
    await expect(sheet).toContainText('Up next')
    await desk({chat:{id:game,body:{...body,state:'ready',lines:[...start,line('you',ask.text),line('said','The waves are taller now, and lightning shows the ships for a moment.'),line('done','Your game is ready to play.')]}}})
    await button(sheet,'Publish').click()
    await expect(sheet).toContainText('Everyone on Slop can play it on a computer')
    await shot('publish')
    await button(sheet,'Publish now').click()
    await expect.poll(async()=>(await desk()).asks[0]?.kind).toBe('publish')
    const [{id}]=(await desk()).asks
    await desk({done:[{id,error:'You can publish 5 new games an hour.'}]})
    await expect(sheet).toContainText('You can publish 5 new games an hour.')
    await app.store.generationDb.prepare('UPDATE maker_computers SET seen_ms=seen_ms-200000').run()
    await expect(sheet).toContainText('Your computer is asleep')
    await expect(sheet).toContainText('The waves are taller now')
    expect(await sheet.evaluate(node=>node.scrollWidth-node.clientWidth)).toBe(0)
  } finally {await app.close()}
})
