// Runs the whole app against a local Slop and a stand-in for Codex: describe a
// game, watch it get built and tested, connect, publish and update it.
//   node test/app.mjs [folder for screenshots]
// SLOP_MAKER_APP tests a packaged program instead of the source.
import assert from 'node:assert/strict'
import {copyFile,mkdtemp,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {_electron} from 'playwright-core'
import {createArcade} from '../../server/index.mjs'

const here=fileURLToPath(new URL('.',import.meta.url)),shots=process.argv[2]
const data=await mkdtemp(join(tmpdir(),'slop-maker-')),objects=new Map(),log=join(data,'asked.jsonl')
const arcade=createArcade({port:0,dataDir:':memory:',generation:{schedule:false,env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1'},
  makeProvider:()=>({prepare(){throw Error('No AI here')}}),
  assets:{async put(key,text){objects.set(key,new TextEncoder().encode(text))},async get(key){return objects.get(key) ?? null}}}})
const {port}=await arcade.listen(),origin='http://127.0.0.1:'+port
let cookie=''
const api=async(path,body)=>{
  const response=await fetch(origin+'/api'+path,{method:body ? 'POST' : 'GET',headers:{'content-type':'application/json',cookie},body:body && JSON.stringify(body)})
  cookie=response.headers.getSetCookie().map(value=>value.split(';')[0]).find(value=>value.startsWith('slop_profile=')) ?? cookie
  return response.json()
}
await api('/profile/claim',{username:'space_fox'})

const packaged=process.env.SLOP_MAKER_APP
const open=()=>_electron.launch({...(packaged && {executablePath:packaged}),args:[...(packaged ? [] : [join(here,'..')]),...(process.platform==='linux' ? ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] : [])],
  env:{...process.env,SLOP_MAKER_DATA:data,SLOP_MAKER_SITE:origin,SLOP_MAKER_CODEX:join(here,'fake-codex.mjs'),FAKE_CODEX_LOG:log,FAKE_CODEX_SIGNED_OUT:'0',FAKE_CODEX_DELAY:'300'}})
let app=await open()
const started=Date.now()
try {
  let page=await app.firstWindow()
  page.on('pageerror',error=>{console.error('Page error:',error.message);process.exitCode=1})
  const shoot=async name=>{if(shots)await page.screenshot({path:join(shots,name+'.png')}).catch(()=>console.warn('No screenshot of '+name))}
  await page.getByText('Plus plan').waitFor({timeout:12_000})
  await page.getByLabel(/Describe your game/).fill('A tarot reader in a candle-lit tent')
  await shoot('1-start')
  // The steps of a big game are covered by build.test.mjs, without the wait.
  await page.getByText('Quick game').click()
  await page.getByRole('button',{name:'Make it'}).click()
  await page.getByLabel('Ask for a change').fill('Give it a gold table')
  await page.getByRole('button',{name:'Send'}).click()
  await page.frameLocator('iframe').locator('#status').filter({hasText:'Moonlit Tarot'}).waitFor({state:'attached',timeout:120_000})
  await shoot('2-building')
  await page.getByText('Your game is ready to play.').waitFor({timeout:240_000})
  assert.equal(await page.getByText('The code had a mistake. Fixing it.').count(),1)
  // The preview is the real game.
  await page.locator('iframe').click()
  await shoot('3-ready')

  await page.getByRole('button',{name:'Publish',exact:true}).click()
  await page.getByLabel('Code from Slop').fill('WRONG-CODE')
  await page.locator('dialog').getByRole('button',{name:'Connect'}).click()
  await page.getByText('That code is wrong').waitFor({timeout:12_000})
  const {link}=await api('/generation',{link:true})
  await page.getByLabel('Code from Slop').fill(link)
  await shoot('4-connect')
  await page.locator('dialog').getByRole('button',{name:'Connect'}).click()
  await page.locator('dialog').getByRole('button',{name:'Publish',exact:true}).click()
  await page.getByRole('button',{name:'Published',exact:true}).waitFor({timeout:12_000})
  const mine=async()=>(await api('/games')).games.filter(game=>game.source==='ai')
  const [game]=await mine()
  assert.equal(game.owner,'space_fox')
  const {recipe}=await api('/games/'+game.id+'/recipe')
  assert.match(recipe.code,/'#c79232', \{ y: -0\.27/)

  // The model sees real pictures of the game, and none of the person's tools.
  const asked=(await readFile(log,'utf8')).trim().split('\n').map(line=>JSON.parse(line)),last=asked.at(-1)
  assert.equal(last.config['mcp_servers.mine.enabled'],false)
  const pictures=last.input.filter(item=>item.type==='localImage')
  assert.equal(pictures.length,2)
  assert.notDeepEqual(...await Promise.all(pictures.map(({path})=>readFile(path))))
  for(const {path} of pictures) {
    const bytes=await readFile(path)
    assert.ok(bytes.length>8000,'An empty picture: '+bytes.length)
    if(shots)await copyFile(path,join(shots,'seen-'+pictures.findIndex(p=>p.path===path)+'.jpg'))
  }

  console.log('Made and published after '+Math.round((Date.now()-started)/1000)+' s.')

  // Everything is still there after a restart, and an update replaces the game.
  await app.close()
  app=await open()
  page=await app.firstWindow()
  await page.getByText('Plus plan').waitFor({timeout:12_000})
  await page.locator('#games button').click()
  // A computer without a keychain does not keep the session.
  if(await page.getByText('Not connected').count()) {
    await page.getByRole('button',{name:'Connect',exact:true}).click()
    await page.getByLabel('Code from Slop').fill((await api('/generation',{link:true})).link)
    await page.locator('dialog').getByRole('button',{name:'Connect'}).click()
    await page.getByText('@space_fox',{exact:true}).waitFor({timeout:12_000})
  }
  await page.getByLabel('Ask for a change').fill('Something small')
  await page.getByRole('button',{name:'Send'}).click()
  await page.getByRole('button',{name:'Publish update'}).and(page.locator(':enabled')).click({timeout:90_000})
  await page.locator('dialog').getByRole('button',{name:'Publish',exact:true}).click()
  await page.getByRole('button',{name:'Published',exact:true}).waitFor({timeout:12_000})
  const [after,...others]=await mine()
  assert.deepEqual([after.id,others.length],[game.id,0])
  assert.notEqual(after.version,game.version)
  console.log('The app works from idea to published update, in '+Math.round((Date.now()-started)/1000)+' s.')
} catch(error) {
  if(shots)await app.windows()[0]?.screenshot({path:join(shots,'failed.png')}).catch(()=>{})
  throw error
} finally {
  await app.close().catch(()=>{})
  await arcade.close()
  await rm(data,{recursive:true,force:true,maxRetries:5}).catch(()=>{})
}
