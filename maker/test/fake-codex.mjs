#!/usr/bin/env node
// Stands in for `codex app-server` with canned answers, so tests cost nothing.
import {createInterface} from 'node:readline'
import {appendFileSync} from 'node:fs'
import {fullWork,png,replyTo} from './replies.mjs'

const send=message=>process.stdout.write(JSON.stringify(message)+'\n')
let signedIn=process.env.FAKE_CODEX_SIGNED_OUT!=='1',threads=0,used=42
const bases=new Map(),calls=new Map()
let asks=1000
createInterface({input:process.stdin}).on('line',line=>{
  const {id,method,params,result:given}=JSON.parse(line)
  // The app's answer to a tool.
  if(!method) {calls.get(id)?.(given);calls.delete(id);return}
  const answer=result=>send({id,result})
  if(method==='initialize')answer({userAgent:'fake'})
  else if(method==='config/read')answer({config:{mcp_servers:{mine:{}}}})
  else if(method==='account/read')answer({account:signedIn ? {type:'chatgpt',planType:'plus'} : null,requiresOpenaiAuth:true})
  else if(method==='account/rateLimits/read')answer({rateLimits:{primary:{usedPercent:used,windowDurationMins:60,resetsAt:4102444800},secondary:null}})
  else if(method==='model/list')answer({data:[{model:'gpt-big',displayName:'GPT-Big',description:'For complex work.',hidden:false,isDefault:true,supportedReasoningEfforts:['low','medium','high','max','ultra'].map(reasoningEffort=>({reasoningEffort}))},
    {model:'gpt-small',displayName:'GPT-Small',description:'Fast.',hidden:false,isDefault:false,supportedReasoningEfforts:['low','medium'].map(reasoningEffort=>({reasoningEffort}))},{model:'secret',displayName:'Secret',hidden:true}]})
  else if(method==='account/login/start') {
    answer({type:'chatgpt',loginId:'l1',authUrl:'https://auth.openai.com/fake'})
    signedIn=true
    setTimeout(()=>send({method:'account/login/completed',params:{loginId:'l1',success:true}}),50)
  } else if(method==='thread/start') {
    const thread='t'+ ++threads
    bases.set(thread,params)
    answer({thread:{id:thread},sandbox:{type:'readOnly'}})
  } else if(method==='turn/start') {
    const threadId=params.threadId,turn={id:'u'+threads},text=params.input[0].text
    if(process.env.FAKE_CODEX_LOG)appendFileSync(process.env.FAKE_CODEX_LOG,JSON.stringify({...params,config:bases.get(threadId).config,model:bases.get(threadId).model})+'\n')
    answer({turn})
    let reply
    try {if(!params.outputSchema?.properties.report && !params.outputSchema?.properties.accent || params.outputSchema.properties.cover)reply=replyTo(text,params.outputSchema)} catch(error) {reply=error;used=100}
    for(const delta of ['**Looking at ','the table**\n\nIt is purple.'])send({method:'item/reasoning/summaryTextDelta',params:{threadId,turnId:turn.id,itemId:'r1',summaryIndex:0,delta}})
    send({method:'item/started',params:{threadId,item:{type:'contextCompaction',id:'k1'}}})
    send({method:'item/completed',params:{threadId,item:{type:'contextCompaction',id:'k1'}}})
    send({method:'thread/tokenUsage/updated',params:{threadId,turnId:turn.id,tokenUsage:{last:{totalTokens:48200},total:{totalTokens:90000},modelContextWindow:400000}}})
    const full=params.outputSchema?.properties.accent && params.outputSchema.properties.controls && bases.get(threadId).dynamicTools
    setTimeout(async()=>{
      if(params.outputSchema?.properties.report) {
        send({method:'item/completed',params:{threadId,item:{type:'imageGeneration',id:'i1',status:'completed',result:png}}})
        reply={report:'I made new/picture-1.png, a warm panel.'}
      } else if(full)reply=await fullWork(text,(tool,args)=>new Promise(resolve=>{
        calls.set(++asks,resolve)
        send({id:asks,method:'item/tool/call',params:{threadId,turnId:turn.id,callId:'c'+asks,tool,arguments:args}})
      }),picture=>send({method:'item/completed',params:{threadId,item:{type:'imageGeneration',id:'i1',status:'completed',result:picture}}}))
      if(reply instanceof Error)return send({method:'turn/completed',params:{threadId,turn:{...turn,status:'failed',error:{message:'limit',codexErrorInfo:reply.message}}}})
      const said=typeof reply==='string' ? reply : JSON.stringify(reply)
      send({method:'item/agentMessage/delta',params:{threadId,delta:said.slice(0,500)}})
      send({method:'item/completed',params:{threadId,item:{type:'agentMessage',text:said}}})
      send({method:'turn/completed',params:{threadId,turn:{...turn,status:'completed',error:null}}})
    },Number(process.env.FAKE_CODEX_DELAY ?? 20))
  } else if(id!==undefined)answer({})
})
