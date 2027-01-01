#!/usr/bin/env node
// Stands in for Claude Code with canned answers, so tests cost nothing. It uses the app's tools over MCP.
import {readFileSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {fullWork,replyTo} from './replies.mjs'

const args=process.argv.slice(2),option=name=>args[args.indexOf(name)+1],send=message=>process.stdout.write(JSON.stringify(message)+'\n')
if(args[0]==='auth') {
  send({loggedIn:true,authMethod:'claude.ai',subscriptionType:'max'})
  process.exit()
}
if(!args.includes('--system-prompt-file')) {
  // The app asks what there is to choose from.
  await new Promise(done=>createInterface({input:process.stdin}).once('line',done))
  const model=(value,resolvedModel,displayName,description)=>({value,resolvedModel,displayName,description,supportedEffortLevels:['low','medium','high','xhigh','max']})
  send({type:'control_response',response:{subtype:'success',request_id:'models',response:{models:[model('default','claude-o','Default (recommended)','Use the default model · $4/$20 per Mtok'),
    model('opus','claude-o','Opus','Opus 9 · For complex work · $4/$20 per Mtok'),model('haiku','claude-h','Haiku','Haiku 9 · Fastest for quick answers')]}}})
  await new Promise(()=>{setInterval(()=>{},1000)})
}
if(option('--tools')!=='' || option('--setting-sources')!=='' || !args.includes('--strict-mcp-config'))throw Error('It could use the person’s own things')
if(!readFileSync(option('--system-prompt-file'),'utf8'))throw Error('No rules')
const schema=args.includes('--json-schema') && JSON.parse(option('--json-schema'))
createInterface({input:process.stdin}).once('line',async line=>{
  const text=JSON.parse(line).message.content[0].text
  send({type:'system',subtype:'init'})
  send({...JSON.parse(line),isReplay:true})
  send({type:'rate_limit_event',rate_limit_info:{status:'allowed',rateLimitType:'five_hour',utilization:.3,resetsAt:4102444800}})
  let answer
  const talk=text=>send({type:'assistant',parent_tool_use_id:null,message:{role:'assistant',content:[{type:'text',text}]}})
  if(args.includes('--mcp-config')) {
    const {url,headers}=JSON.parse(readFileSync(option('--mcp-config'),'utf8')).mcpServers.slop
    let id=0
    const ask=async(method,params)=>(await (await fetch(url,{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:++id,method,params})})).json()).result
    if((await fetch(url,{method:'POST',body:'{}'})).status!==401)throw Error('Anyone could use the tools')
    await ask('initialize',{protocolVersion:'2025-11-25'})
    const names=(await ask('tools/list',{})).tools.map(({name})=>name)
    if(!names.includes('delegate'))throw Error('No delegate')
    talk('I’ll look at the knot first.')
    answer=await fullWork(text,(name,given)=>ask('tools/call',{name,arguments:given}))
  } else answer=replyTo(text,schema)
  send({type:'result',subtype:'success',is_error:false,...schema ? {result:JSON.stringify(answer),structured_output:answer} : {result:answer}})
  process.exit()
})
