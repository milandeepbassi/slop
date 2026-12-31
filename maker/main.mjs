import {readFile,rename,writeFile} from 'node:fs/promises'
import {mkdirSync} from 'node:fs'
import {extname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {app,BrowserWindow,ipcMain,Menu,protocol,safeStorage,session,shell} from 'electron'
import {Codex} from './lib/codex.mjs'
import {downloadCodex,findCodex} from './lib/find.mjs'
import {build,goBack,latest,newBuild,titleOf} from './lib/build.mjs'
import {gameStore} from './lib/games.mjs'
import {site} from './lib/site.mjs'
import {createTester} from './lib/tester.mjs'

const here=fileURLToPath(new URL('.',import.meta.url)),root=fileURLToPath(new URL('..',import.meta.url))
// Tests use a folder and a Slop of their own.
if(process.env.SLOP_MAKER_DATA)app.setPath('userData',process.env.SLOP_MAKER_DATA)
const origin=process.env.SLOP_MAKER_SITE ?? 'https://slop.tradingstack.co.uk'
const data=app.getPath('userData'),pages='maker://app'
const mostAtOnce=2

protocol.registerSchemesAsPrivileged([{scheme:'maker',privileges:{standard:true,secure:true,supportFetchAPI:true}}])
if(!app.requestSingleInstanceLock())app.quit()

/* Pages. The app only opens its own files. */
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2'}
const appPolicy="default-src 'none'; script-src maker://app/ui/; style-src maker://app/ui/ 'unsafe-inline'; img-src maker://app/; font-src maker://app/; frame-src maker://app/games/; base-uri 'none'; form-action 'none'"
// The same rules as Slop's own game frame.
const gamePolicy="default-src 'none'; script-src maker://app/games/ 'unsafe-inline' blob:; style-src maker://app/games/ 'unsafe-inline'; font-src maker://app/games/ data: blob:; img-src maker://app/games/ data: blob:; media-src maker://app/games/ data: blob:; connect-src maker://app/games/ data: blob:; worker-src maker://app/games/ blob:; base-uri 'none'; form-action 'none'; sandbox allow-scripts"
const places=[[/^\/(?:ui|tester)\/[\w-]+\.(?:html|js|css|svg|woff2)$/,here],[/^\/games\/studio\/[\w-]+\.(?:html|js|webp)$/,join(root,'public')]]
async function serve(request) {
  const {host,pathname}=new URL(request.url),place=places.find(([pattern])=>pattern.test(pathname))
  if(host!=='app' || !place)return new Response('Not found',{status:404})
  try {
    const game=pathname.startsWith('/games/')
    return new Response(await readFile(join(place[1],pathname)),{headers:{'content-type':types[extname(pathname)],'x-content-type-options':'nosniff',
      'content-security-policy':game ? gamePolicy : appPolicy,...(game && {'access-control-allow-origin':'*'})}})
  } catch {return new Response('Not found',{status:404})}
}

/* What the app remembers. The Slop session is encrypted for this Windows account. */
const settingsFile=join(data,'settings.json')
let settings={}
async function saveSettings() {
  await writeFile(settingsFile+'.new',JSON.stringify(settings))
  await rename(settingsFile+'.new',settingsFile)
}
let held=null
function slopSession() {
  if(held)return held
  try {return settings.session ? safeStorage.decryptString(Buffer.from(settings.session,'base64')) : null} catch {return null}
}

const games=gameStore(join(data,'games')),all=new Map(),running=new Map(),slop=site(origin)
const codexFolder=join(data,'codex'),workFolder=join(data,'work')
let window,codex=null,account=null,codexState='checking',codexProblem=null,test,publishing=new Set()

const brief=game=>({id:game.id,title:titleOf(game),state:game.state,published:!!game.published,created:game.created})
const view=game=>({...brief(game),idea:game.idea,size:game.size,plan:game.plan,step:game.step,log:game.log.slice(-200),requests:game.requests,problem:game.problem ?? null,
  versions:game.versions.length,recipe:latest(game)?.recipe ?? null,made:latest(game)?.at ?? null,publishedAt:game.published?.at ?? null,url:game.published?.url ?? null})
const state=()=>({games:[...all.values()].sort((a,b)=>b.created-a.created).map(brief),username:slopSession() ? settings.username : null,
  codex:{state:codexState,plan:account?.plan ?? null,problem:codexProblem},site:origin})
const tell=change=>{if(window && !window.isDestroyed())window.webContents.send('maker:change',change)}
const tellState=()=>tell({state:state()})

async function checkCodex() {
  codexState='checking'
  codexProblem=null
  tellState()
  try {
    const tool=await findCodex(codexFolder)
    if(!tool) {codexState='missing';return}
    if(!codex || codex.tool.program!==tool.program) {
      codex?.stop()
      codex=new Codex({tool,cwd:workFolder,version:app.getVersion()})
    }
    account=await codex.account()
    codexState=account ? 'ready' : 'signed-out'
  } catch(error) {
    codexState='failed'
    codexProblem=error.message
  } finally {tellState()}
}

function start(game) {
  if(running.has(game.id))return
  if(running.size>=mostAtOnce)throw Error('Two games are already being made. Wait for one to finish, or stop it.')
  if(codexState!=='ready')throw Error('Connect ChatGPT first.')
  const controller=new AbortController()
  running.set(game.id,controller)
  let last=0
  const work=build(game,{signal:controller.signal,
    ask:options=>codex.ask(options),
    test:(recipe,signal)=>test(recipe,join(games.folder(game.id),'shots'),signal),
    save:async game=>{await games.save(game);tell({game:view(game)});tellState()},
    note:progress=>{
      if(progress.written && Date.now()-last<400)return
      last=Date.now()
      tell({progress:{id:game.id,...progress}})
    }})
  work.catch(error=>console.error('Build failed:',error.message)).finally(()=>{
    running.delete(game.id)
    if(['SIGNED_OUT','GONE'].includes(game.problem?.code))checkCodex()
    tellState()
  })
}

const idea=(value,most=2000)=>{
  if(typeof value!=='string' || !value.trim() || value.length>most)throw Error('Describe it in 1 to '+most+' characters.')
  return value.trim()
}
const find=id=>all.get(id) ?? (()=>{throw Error('That game is gone.')})()
const actions={
  state,
  game:id=>view(find(id)),
  async create(text,size) {
    const game=newBuild({id:games.newId(),idea:idea(text),size:size==='quick' ? 'quick' : 'big'})
    if(codexState!=='ready')throw Error('Connect ChatGPT first.')
    if(running.size>=mostAtOnce)throw Error('Two games are already being made. Wait for one to finish, or stop it.')
    all.set(game.id,game)
    start(game)
    return game.id
  },
  async ask(id,text) {
    const game=find(id)
    // It joins the queue. A game that is being made picks it up after this step.
    game.requests.push(idea(text,1000))
    game.log.push({kind:'you',text:text.trim(),at:Date.now()})
    await games.save(game)
    if(!running.has(id))start(game)
    return view(game)
  },
  resume(id) {start(find(id))},
  stop(id) {running.get(id)?.abort()},
  async back(id) {
    const game=find(id)
    if(running.has(id))throw Error('Stop the game first.')
    goBack(game)
    game.log.push({kind:'back',text:'Went back one version.',at:Date.now()})
    await games.save(game)
    return view(game)
  },
  async remove(id) {
    running.get(id)?.abort()
    find(id)
    all.delete(id)
    // Let a stopping build write its last lines before the folder goes.
    while(running.has(id))await new Promise(resolve=>setTimeout(resolve,50))
    await games.remove(id)
    tellState()
  },
  async publish(id) {
    const game=find(id),version=latest(game),session=slopSession()
    if(!version)throw Error('There is no version to publish yet.')
    if(!session)throw Object.assign(Error('Connect your Slop account first.'),{code:'NOT_CONNECTED'})
    if(publishing.has(id))throw Error('This game is already being published.')
    publishing.add(id)
    try {
      // A game made under another username is a new game for this one.
      const mine=game.published?.username===settings.username ? game.published : null
      const out=await slop.publish({source:version.source,replaces:mine?.id,sent:game.sent,remember:sent=>{game.sent=sent;return games.save(game)}},session)
      game.published={...out,username:settings.username,at:version.at}
      game.log.push({kind:'published',text:(mine ? 'Published the new version of ' : 'Published ')+out.title+' as @'+settings.username+'.',at:Date.now()})
      await games.save(game)
      tellState()
      return view(game)
    } catch(error) {
      if(error.code==='PROFILE_REQUIRED')await actions.disconnect()
      throw error
    } finally {publishing.delete(id)}
  },
  async connect(code) {
    const {username,session}=await slop.connect(String(code))
    settings.username=username
    held=session
    if(safeStorage.isEncryptionAvailable())settings.session=safeStorage.encryptString(session).toString('base64')
    await saveSettings()
    tellState()
    return username
  },
  async disconnect() {
    held=null
    delete settings.session
    delete settings.username
    await saveSettings()
    tellState()
  },
  checkCodex,
  async getCodex() {
    codexState='downloading'
    codexProblem=null
    tellState()
    try {
      let shown=0
      await downloadCodex(codexFolder,part=>{if(part-shown>.01) {shown=part;tell({download:part})}})
    } catch(error) {
      codexState='missing'
      codexProblem=error.message
      return tellState()
    }
    await checkCodex()
  },
  async signIn() {
    const {url,done}=await codex.signIn()
    if(!/^https:\/\/([\w-]+\.)*(openai|chatgpt)\.com\//.test(url))throw Error('Codex gave an unexpected sign-in page.')
    await shell.openExternal(url)
    done.catch(()=>{}).finally(checkCodex)
  },
  openLink(kind,id) {
    if(kind==='site')return shell.openExternal(origin)
    if(kind==='game')return shell.openExternal(origin+'/g/'+encodeURIComponent(find(id).published.id))
  }
}
for(const [name,run] of Object.entries(actions))ipcMain.handle('maker:'+name,async(event,...args)=>{
  if(event.senderFrame?.url!==pages+'/ui/index.html')return {error:{message:'Not allowed'}}
  try {return {value:await run(...args)}} catch(error) {return {error:{message:error.message,code:error.code}}}
})

// No page may leave the app, and a game's frame may not leave the game.
app.on('web-contents-created',(event,contents)=>{
  contents.setWindowOpenHandler(()=>({action:'deny'}))
  contents.on('will-frame-navigate',event=>{
    if(event.isMainFrame || event.url!==pages+'/games/studio/index.html')event.preventDefault()
  })
  contents.on('will-attach-webview',event=>event.preventDefault())
})
app.on('second-instance',()=>{if(window) {if(window.isMinimized())window.restore();window.focus()}})
app.on('window-all-closed',()=>app.quit())
app.on('before-quit',()=>{
  for(const controller of running.values())controller.abort()
  codex?.stop()
})

app.whenReady().then(async()=>{
  mkdirSync(workFolder,{recursive:true})
  try {settings=JSON.parse(await readFile(settingsFile,'utf8'))} catch {}
  for(const game of await games.all())all.set(game.id,game)
  protocol.handle('maker',serve)
  const {defaultSession}=session
  defaultSession.webRequest.onBeforeRequest((details,done)=>done({cancel:!/^(?:maker:\/\/app\/|blob:|data:|devtools:)/.test(details.url)}))
  defaultSession.setPermissionRequestHandler((contents,permission,done)=>done(false))
  test=createTester({BrowserWindow,url:pages+'/tester/index.html',session:defaultSession})
  if(app.isPackaged)Menu.setApplicationMenu(null)
  window=new BrowserWindow({width:1240,height:860,minWidth:860,minHeight:620,backgroundColor:'#16131f',title:'Slop Maker',autoHideMenuBar:true,
    icon:join(here,'ui','icon.png'),webPreferences:{preload:join(here,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}})
  // The hidden test window must not keep the app open.
  window.on('closed',()=>app.quit())
  await window.loadURL(pages+'/ui/index.html')
  checkCodex()
})
