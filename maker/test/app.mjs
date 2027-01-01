// Runs the whole app against a local Slop and a stand-in for Codex: describe a
// game, watch it get built and tested, connect, publish and update it.
//   cargo build --features drive
//   node test/app.mjs <the app> [folder for pictures]
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {copyFile,mkdir,mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createArcade} from '../../server/index.mjs'
import {tarot3d} from '../../quality/fixtures/crafted.mjs'
import {fullHost,sharedFiles} from '../../quality/fixtures/full-host.mjs'

const here=fileURLToPath(new URL('.',import.meta.url)),program=resolve(process.argv[2]),shots=process.argv[3] && resolve(process.argv[3])
if(shots)await mkdir(shots,{recursive:true})
const folder=await mkdtemp(join(tmpdir(),'slop-maker-')),shared=sharedFiles(),log=join(folder,'asked.jsonl'),page=join(folder,'opened.txt')
const host=await fullHost({bucket:shared.bucket,db:()=>arcade.store.generationDb,site:'http://127.0.0.1:*'})
const arcade=createArcade({port:0,dataDir:':memory:',generation:{schedule:false,env:{SLOP_AI_ENABLED:'1',SLOP_AI_PROMPTS:'1'},
  makeProvider:()=>({prepare(){throw Error('No AI here')}}),
  assets:shared.assets}})
const {port}=await arcade.listen(),origin='http://127.0.0.1:'+port
let cookie=''
const api=async(path,body)=>{
  const response=await fetch(origin+'/api'+path,{method:body ? 'POST' : 'GET',headers:{'content-type':'application/json',cookie},body:body && JSON.stringify(body)})
  cookie=response.headers.getSetCookie().map(value=>value.split(';')[0]).find(value=>value.startsWith('slop_profile=')) ?? cookie
  return response.json()
}
const mine=async()=>(await api('/games')).games.filter(game=>game.source==='ai')

// Opens the app, lets drive.js use it, and waits until it has closed itself.
async function drive(plan) {
  const script=join(folder,'drive.js'),driven=join(folder,'driven.json')
  await rm(driven,{force:true})
  await writeFile(script,'const plan='+JSON.stringify(plan)+'\n'+await readFile(join(here,'drive.js'),'utf8'))
  const app=spawn(program,[],{stdio:'inherit',env:{...process.env,SLOP_MAKER_DATA:join(folder,'data'),SLOP_MAKER_SITE:origin,SLOP_MAKER_CODEX:join(here,'fake-codex.mjs'),SLOP_MAKER_CLAUDE:join(here,'fake-claude.mjs'),
    SLOP_MAKER_DRIVE:script,SLOP_MAKER_DRIVEN:driven,SLOP_MAKER_OPENED:page,FAKE_CODEX_LOG:log,FAKE_CODEX_SIGNED_OUT:'0',FAKE_CODEX_DELAY:'300'}})
  const timer=setTimeout(()=>app.kill(),500_000)
  if(shots)for(const [n,at] of [2000,8000,16000,24000].entries())setTimeout(()=>screen(join(shots,(plan.full ? 'full' : plan.phone ? 'phone' : plan.first ? 'first' : 'second')+'-'+n+'.png')),at).unref()
  const code=await new Promise((done,failed)=>app.on('exit',done).on('error',failed))
  clearTimeout(timer)
  const {error,steps}=JSON.parse(await readFile(driven,'utf8').catch(()=>JSON.stringify({error:'The app closed by itself, code '+code,steps:[]})))
  if(error)throw Error(error+'\nIt got as far as: '+steps.at(-1))
}
// What is on this computer's screen, for a person to look at.
function screen(file) {
  const [name,...args]=process.platform==='darwin' ? ['screencapture','-x',file]
    : process.platform==='win32' ? ['powershell','-NoProfile','-Command',`Add-Type -AssemblyName System.Windows.Forms,System.Drawing;$b=[Windows.Forms.Screen]::PrimaryScreen.Bounds;$p=New-Object Drawing.Bitmap $b.Width,$b.Height;[Drawing.Graphics]::FromImage($p).CopyFromScreen(0,0,0,0,$b.Size);$p.Save('${file}')`]
    : ['import','-window','root',file]
  spawn(name,args,{stdio:'ignore'}).on('error',()=>{})
}

const started=Date.now(),seconds=()=>Math.round((Date.now()-started)/1000)+' s'
try {
  await api('/profile/claim',{username:'space_fox'})
  const connected=(async()=>{
    for(;;await new Promise(resolve=>setTimeout(resolve,500))) {
      const code=(await readFile(page,'utf8').catch(()=>'')).split('/#slop-maker=')[1]
      if(code)return api('/generation',{allow:code})
    }
  })()
  await drive({first:true,microphone:process.platform!=='linux',pause:shots ? 3000 : 0})
  assert.equal((await connected).ok,true)
  const [game]=await mine()
  assert.equal(game.owner,'space_fox')
  assert.match((await api('/games/'+game.id+'/recipe')).recipe.code,/'#c79232', \{ y: -0\.27/)

  // It used the model that was chosen, and was given the file.
  const asked=(await readFile(log,'utf8')).trim().split('\n').map(line=>JSON.parse(line))
  assert.ok(asked.every(one=>one.model==='gpt-small' && one.effort==='medium'),JSON.stringify(asked.map(({model,effort})=>[model,effort])))
  assert.match(asked[0].input[0].text,/Fox, Moon and Lamp/)
  // The model sees real pictures of the game, and none of the person's tools.
  const last=asked.at(-1)
  assert.equal(last.config['mcp_servers.mine.enabled'],false)
  const pictures=last.input.filter(item=>item.type==='localImage').map(({path})=>path)
  assert.equal(pictures.length,2)
  const seen=await Promise.all(pictures.map(path=>readFile(path)))
  if(shots)await Promise.all(pictures.map((path,n)=>copyFile(path,join(shots,'seen-'+n+'.jpg'))))
  assert.notDeepEqual(...seen)
  for(const {length} of seen)assert.ok(length>8000,'An empty picture: '+length)
  console.log('Made and published after '+seconds())

  await drive({first:false,pause:shots ? 3000 : 0})
  const [after,...others]=await mine()
  assert.deepEqual([after.id,others.length],[game.id,0])
  assert.notEqual(after.version,game.version)
  // A phone starts a game, which this computer makes and then publishes when the phone says so. A game that
  // was made on Slop comes here to be changed.
  const {code:text,...about}=tarot3d,made='ai-'+'5'.repeat(24),order='00000000-0000-4000-8000-000000000001',half=Math.ceil(text.length/2)
  await api('/generation',{made,part:0,text:text.slice(0,half)})
  await api('/generation',{made,part:1,text:text.slice(half)})
  assert.equal((await api('/generation',{made,parts:2,...about,title:'Made on Slop'})).id,made)
  const app=drive({phone:true,bring:'Made on Slop',pause:shots ? 3000 : 0}),phone=(async()=>{
    const until=async state=>{for(const end=Date.now()+300_000;Date.now()<end;await new Promise(resolve=>setTimeout(resolve,1000))) {
      const seen=await api('/generation',{orders:true}),one=seen.orders?.find(({id})=>id===order)
      if(state==='awake' ? seen.computer?.awake && seen.computer.able : one?.state===state)return one
    } throw Error('The phone gave up waiting for: '+state)}
    await until('awake')
    await api('/generation',{order:{id:order,idea:'A small tent of cards'}})
    await until('ready')
    // The phone opens that game's chat, asks for a change, and reads the answer there.
    const {chats}=await api('/generation',{orders:true}),{id}=chats.find(chat=>chat.order===order)
    await api('/generation',{chat:{id,ask:{id:'00000000-0000-4000-8000-000000000002',kind:'say',text:'Give it a gold table'}}})
    for(const end=Date.now()+240_000;;await new Promise(resolve=>setTimeout(resolve,1000))) {
      const {body,asks}=await api('/generation',{chat:{id}}),said=body?.lines.map(line=>line.kind+': '+line.text) ?? []
      if(body?.state==='ready' && said.includes('you: Give it a gold table') && said.includes('said: The table is gold now.'))break
      if(asks?.[0]?.error || Date.now()>end)throw Error('The chat on the phone never got there: '+JSON.stringify({asks,said}))
    }
    // The chat is ahead of the order, which the app reports every 25 seconds.
    for(let sent=false;!sent;await new Promise(resolve=>setTimeout(resolve,1000))) {
      await until('ready')
      sent=!(await api('/generation',{order:{id:order,publish:true}})).error
    }
    return (await until('published')).game
  })()
  phone.catch(()=>{})
  await app
  const sent=await phone,now=await mine()
  assert.equal(now.find(({id})=>id===sent)?.owner,'space_fox')
  assert.match((await api('/games/'+made+'/recipe')).recipe.code,/'#c79232', \{ y: -0\.27/)
  assert.equal(now.find(({id})=>id===made).title,'Made on Slop')
  console.log('A phone started and published a game, after '+seconds())
  // Claude builds a full game in a folder with the app's tools, tries it out, and gets a picture from ChatGPT.
  await drive({full:true,model:['Claude','Haiku 9'],expect:['Asked ChatGPT: Make a picture','Made a picture','ChatGPT answered'],pause:shots ? 3000 : 0})
  const saved=join(folder,'data','games'),full=(await Promise.all((await readdir(saved)).map(async id=>({id,...JSON.parse(await readFile(join(saved,id,'game.json'),'utf8'))})))).find(one=>one.size==='full')
  assert.deepEqual(full.versions.map(version=>version.score),[3,3,3,3,3],JSON.stringify(full.versions.map(version=>version.report)))
  assert.deepEqual([full.wants,full.shape,full.versions.at(-1).shape],['portrait','portrait','portrait'])
  for(const name of ['slop-cover.jpg','slop-clip.jpg']) {
    const file=full.versions.at(-1).files.find(({path})=>path===name)
    assert.ok(file?.size>8000,name+' is empty')
    if(shots)await copyFile(join(saved,full.id,'files',file.hash),join(shots,name))
  }
  if(shots)await Promise.all(full.versions.at(-1).shots.map((path,n)=>copyFile(path,join(shots,'full-seen-'+n+'.jpg'))))
  console.log('A full game was built and tested, after '+seconds())
  const listed=(await mine()).find(one=>one.screens)
  assert.deepEqual([listed?.owner,listed?.screens],['space_fox','both'])
  assert.match(await (await fetch(listed.url)).text(),/slop\.js/)
  assert.equal((await fetch(listed.url+'lib/three.js')).headers.get('content-type'),'text/javascript; charset=utf-8')
  assert.equal((await fetch(listed.url+'notes.md')).status,404)
  console.log('The app works from idea to published update, in '+seconds())
} finally {
  host.close()
  await arcade.close()
  await rm(folder,{recursive:true,force:true,maxRetries:5,retryDelay:500}).catch(()=>{})
}
