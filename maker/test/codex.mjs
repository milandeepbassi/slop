// Downloads OpenAI's real Codex the way the app does, and asks it one question
// with a stand-in for the model, so no account or plan is used.
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Codex} from '../lib/codex.mjs'
import {downloadCodex,findCodex} from '../lib/find.mjs'

const dir=await mkdtemp(join(tmpdir(),'maker-codex-')),home=join(dir,'home')
await mkdir(home)
const requests=[],reply='{"ok":true}'
const model=createServer((request,response)=>{
  let body=''
  request.on('data',part=>{body+=part}).on('end',()=>{
    if(request.method!=='POST')return response.end('{"data":[],"models":[]}')
    requests.push(JSON.parse(body))
    response.writeHead(200,{'content-type':'text/event-stream'})
    const send=(type,data)=>response.write('event: '+type+'\ndata: '+JSON.stringify({type,...data})+'\n\n')
    send('response.created',{response:{id:'r1'}})
    send('response.output_item.done',{output_index:0,item:{type:'message',role:'assistant',id:'m1',content:[{type:'output_text',text:reply}]}})
    send('response.completed',{response:{id:'r1',usage:{input_tokens:1,output_tokens:1,total_tokens:2}}})
    response.end()
  })
})
await new Promise(done=>model.listen(0,'127.0.0.1',done))
process.env.CODEX_HOME=home
const open=[]
try {
  const tool=await downloadCodex(join(dir,'codex'))
  assert.deepEqual(await findCodex(join(dir,'codex'),{PATH:''}).then(found=>!!found),true)
  const start=()=>{const codex=new Codex({tool,cwd:dir});open.push(codex);return codex}
  assert.equal(await start().account(),null,'A new Codex is signed out')
  await writeFile(join(home,'config.toml'),`model="gpt-6.3-astra"
model_provider="mock"
[model_providers.mock]
name="mock"
base_url="http://127.0.0.1:${model.address().port}/v1"
wire_api="responses"
supports_websockets=false
[mcp_servers.mine]
command="no-such-program"
`)
  const schema={type:'object',properties:{ok:{type:'boolean'}},required:['ok'],additionalProperties:false}
  assert.deepEqual(await start().ask({instructions:'Only these rules.',text:'Hello',schema}),{ok:true})
  const [{input,text}]=requests,sent=JSON.stringify(input)
  assert.deepEqual(text.format.schema,schema)
  assert.match(sent,/Only these rules/)
  // What it could use to touch this computer or the web is not offered.
  for(const name of ['exec_command','shell_command','web_search','view_image','mcp__mine'])
    assert.ok(!new RegExp('### `'+name+'|"name":"'+name).test(sent),name+' is on')
  console.log('Codex '+tool.program+' works.')
} finally {
  for(const codex of open)codex.stop()
  model.close()
  await new Promise(done=>setTimeout(done,500))
  await rm(dir,{recursive:true,force:true,maxRetries:5}).catch(()=>{})
}
process.exit()
