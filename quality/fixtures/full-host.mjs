// Runs the host for full games (host/worker.mjs) in Node, on the arcade's own database and files.
import {createServer} from 'node:http'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'

// The Worker's build gives it this file as text.
registerHooks({load(url,context,next) {
  return url.endsWith('/kit/slop.js') ? {format:'module',shortCircuit:true,source:'export default '+JSON.stringify(readFileSync(new URL(url),'utf8'))} : next(url,context)
}})
export const {default:worker,kinds,validPath}=await import('../../host/worker.mjs')

// A Map of files, as the arcade and as the Worker see it.
export function sharedFiles() {
  const held=new Map(),bytes=value=>typeof value==='string' ? new TextEncoder().encode(value) : new Uint8Array(value)
  return {held,
    assets:{async put(key,value) {held.set(key,bytes(value))},async get(key) {const value=held.get(key);return value && value.length<=16384 ? value : null}},
    bucket:{async put(key,value) {held.set(key,bytes(value))},async head(key) {return held.has(key) ? {} : null},
      async get(key,{range}={}) {
        let value=held.get(key)
        if(!value)return null
        if(range)value=value.slice(range.offset,range.offset+range.length)
        return {body:value,json:async()=>JSON.parse(new TextDecoder().decode(value)),arrayBuffer:async()=>value.buffer.slice(value.byteOffset,value.byteOffset+value.byteLength)}
      }}}
}

export async function fullHost({bucket,db,site}) {
  const env={GAME_FILES:bucket,DB:null,SITE:site}
  const server=createServer(async (req,res)=>{
    env.DB??=db()
    const chunks=[]
    for await(const chunk of req)chunks.push(chunk)
    const answer=await worker.fetch(new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,
      body:['GET','HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks)}),env)
    res.writeHead(answer.status,Object.fromEntries(answer.headers))
    res.end(Buffer.from(await answer.arrayBuffer()))
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const origin='http://127.0.0.1:'+server.address().port
  process.env.SLOP_FULL_HOST=origin
  return {origin,env,close:()=>server.close()}
}
