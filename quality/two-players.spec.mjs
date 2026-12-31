import {test,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'
import {craftGame} from '../server/gen/craft.mjs'
import {fourInARow} from './fixtures/crafted.mjs'

const button=(page,name)=>page.getByRole('button',{name,exact:true})
async function arcade() {
  const app=createArcade({port:0,dataDir:':memory:',generation:{
    env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1',SLOP_WEEKLY_USD:'60'},schedule:false,now:()=>Date.UTC(2028,0,1,8),
    makeProvider:()=>({prepare:()=>({maxMicros:500000,run:async()=>({costMicros:150000,data:fourInARow})})}),
    assets:{put:async()=>{},get:async()=>null}
  }})
  return {app,home:'http://127.0.0.1:'+(await app.listen()).port}
}

for(const size of [{width:320,height:568},{width:1366,height:768}])
test('a maker learns what multiplayer means before generating at '+size.width,async({page})=>{
  await page.setViewportSize(size)
  const {app,home}=await arcade()
  const note=page.locator('.two-player-note'),idea=page.getByLabel('Describe your game')
  const shot=async name=>process.env.SHOTS && page.screenshot({path:process.env.SHOTS+'/'+name+'-'+size.width+'.png'})
  try {
    await page.goto(home+'/explore')
    await button(page,'Generate a game').click()
    await idea.fill('A tarot card game')
    await expect(note).toHaveCount(0)
    await idea.fill('A multiplayer pool game')
    await expect(note).toContainText('A game for two phones')
    await expect(button(page,'Generate')).toBeVisible()
    await shot('note')
    await idea.fill('A multiplayer racing game for 8 players')
    await expect(note).toContainText('Slop can’t make all of this yet')
    await expect(note).toContainText('turn-based')
    await expect(note).toContainText('no room for more players')
    await expect(button(page,'Make it for two, in turns')).toBeVisible()
    await shot('limits')
  } finally {await app.close()}
})

test('the test play hands the game over every turn and names what gets lost',async({page})=>{
  const {app,home}=await arcade()
  // The same steps as src/playtest.js, in a bare page.
  const play=recipe=>page.evaluate(recipe=>new Promise(resolve=>{
    const frame=document.createElement('iframe')
    frame.setAttribute('sandbox','allow-scripts')
    frame.style.cssText='width:390px;height:760px'
    const tell=(type,data)=>frame.contentWindow.postMessage({type:'slop:'+type,...data},'*')
    addEventListener('message',({source,data})=>{
      if(source!==frame.contentWindow)return
      if(data.type==='slop:recipe')tell('build',{recipe})
      if(data.type==='slop:ready')tell('test')
      if(['slop:tested','slop:failed'].includes(data.type)) {frame.remove();resolve(data)}
    })
    frame.src='/games/studio/index.html'
    document.body.append(frame)
  }),recipe)
  try {
    await page.goto(home+'/robots.txt')
    const good=await play(craftGame(fourInARow))
    expect(good.report).toContain('No errors.')
    expect(good.ends).toBeGreaterThan(0)
    const lost=await play(craftGame({...fourInARow,code:fourInARow.code.replace('last = data.last;','')}))
    expect(lost.report).toContain('load(data) did not restore last')
    const stuck=await play(craftGame({...fourInARow,code:fourInARow.code.replace('else S.endTurn();','else if(S.time<0)S.endTurn();')}))
    expect(stuck.report).toContain('S.endTurn was never called')
  } finally {await app.close()}
})
