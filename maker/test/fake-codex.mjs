#!/usr/bin/env node
// Stands in for `codex app-server` with canned answers, so tests cost nothing.
import {createInterface} from 'node:readline'
import {appendFileSync} from 'node:fs'
import {replyTo} from './replies.mjs'

const send=message=>process.stdout.write(JSON.stringify(message)+'\n')
let signedIn=process.env.FAKE_CODEX_SIGNED_OUT!=='1',threads=0
const bases=new Map()
createInterface({input:process.stdin}).on('line',line=>{
  const {id,method,params}=JSON.parse(line)
  const answer=result=>send({id,result})
  if(method==='initialize')answer({userAgent:'fake'})
  else if(method==='config/read')answer({config:{mcp_servers:{mine:{}}}})
  else if(method==='account/read')answer({account:signedIn ? {type:'chatgpt',planType:'plus'} : null,requiresOpenaiAuth:true})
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
    if(process.env.FAKE_CODEX_LOG)appendFileSync(process.env.FAKE_CODEX_LOG,JSON.stringify({...params,config:bases.get(threadId).config})+'\n')
    answer({turn})
    let reply
    try {reply=replyTo(text,params.outputSchema)} catch(error) {reply=error}
    setTimeout(()=>{
      if(reply instanceof Error)return send({method:'turn/completed',params:{threadId,turn:{...turn,status:'failed',error:{message:'limit',codexErrorInfo:reply.message}}}})
      const said=typeof reply==='string' ? reply : JSON.stringify(reply)
      send({method:'item/agentMessage/delta',params:{threadId,delta:said.slice(0,500)}})
      send({method:'item/completed',params:{threadId,item:{type:'agentMessage',text:said}}})
      send({method:'turn/completed',params:{threadId,turn:{...turn,status:'completed',error:null}}})
    },Number(process.env.FAKE_CODEX_DELAY ?? 20))
  } else if(id!==undefined)answer({})
})
