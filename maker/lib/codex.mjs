import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'

/*
 * Talks to `codex app-server`, the interface OpenAI's own Codex apps use. The
 * sign-in stays with Codex: this app never sees it. Codex only writes text
 * here. It has no shell, no files, no web and none of the person's own tools,
 * and every answer must fit a JSON schema.
 */
export class CodexError extends Error {
  constructor(code,message) {super(message);this.code=code}
}
const off=Object.fromEntries(['shell_tool','unified_exec','apps','plugins','browser_use','computer_use','image_generation','multi_agent','multi_agent_v2','sleep_tool','skill_mcp_dependency_install','tool_suggest','hooks','memories','code_mode_host','view_image','goals'].map(name=>['features.'+name,false]))
const messages={
  usageLimitExceeded:['LIMIT','Your ChatGPT plan has reached its Codex limit. Your game is saved. Continue once the limit resets.'],
  unauthorized:['SIGNED_OUT','Codex is signed out. Sign in to ChatGPT again.'],
  serverOverloaded:['BUSY','ChatGPT is very busy right now. Try again in a few minutes.'],
  modelNotFound:['MODEL','Your Codex is set to a model it can’t use. Update Codex or change its model.']
}
function failure(error) {
  const info=error?.codexErrorInfo
  if(typeof info==='string' && Object.hasOwn(messages,info))return new CodexError(...messages[info])
  return new CodexError('FAILED',error?.message ? 'Codex stopped: '+String(error.message).slice(0,300) : 'Codex stopped without an answer.')
}
export class Codex {
  #child=null;#next=0;#waiting=new Map();#threads=new Map();#ready=null;#logins=new Map();#servers=[]
  constructor({tool,cwd,version='0'}) {Object.assign(this,{tool,cwd,version})}

  async #start() {
    const child=spawn(this.tool.program,[...this.tool.before,'app-server'],{cwd:this.cwd,stdio:['pipe','pipe','pipe'],windowsHide:true})
    this.#child=child
    let errors=''
    child.stderr.on('data',data=>{errors=(errors+data).slice(-2000)})
    child.stdin.on('error',()=>{})
    const gone=why=>{
      if(this.#child!==child)return
      this.#child=this.#ready=null
      const error=new CodexError('GONE',why)
      for(const {reject} of this.#waiting.values())reject(error)
      for(const thread of this.#threads.values())thread.reject(error)
      this.#waiting.clear()
      this.#threads.clear()
    }
    child.on('error',error=>gone('Couldn’t start Codex: '+error.message))
    child.on('exit',code=>gone('Codex closed unexpectedly'+(errors.trim() ? ': '+errors.trim().split('\n').at(-1).slice(0,300) : ' (code '+code+')')+'.'))
    createInterface({input:child.stdout}).on('line',line=>{
      let message
      try {message=JSON.parse(line)} catch {return}
      this.#hear(message)
    })
    await this.#request('initialize',{clientInfo:{name:'slop_maker',title:'Slop Maker',version:this.version}},30_000)
    this.#send({method:'initialized'})
    // The person's own tool servers have no part in a game.
    const {config}=await this.#request('config/read',{},30_000).catch(()=>({}))
    this.#servers=Object.keys(config?.mcp_servers ?? {})
  }
  ready() {return this.#ready??=this.#start().catch(error=>{this.stop();throw error})}
  stop() {
    const child=this.#child
    child?.kill()
  }

  #send(message) {this.#child?.stdin.write(JSON.stringify({jsonrpc:'2.0',...message})+'\n')}
  #request(method,params,timeout=60_000) {
    return new Promise((resolve,reject)=>{
      const id=++this.#next,timer=setTimeout(()=>{this.#waiting.delete(id);reject(new CodexError('SLOW','Codex did not answer.'))},timeout)
      const done=run=>value=>{clearTimeout(timer);run(value)}
      this.#waiting.set(id,{resolve:done(resolve),reject:done(reject)})
      this.#send({id,method,params})
    })
  }
  #hear({id,method,params,result,error}) {
    if(!method) {
      const waiting=this.#waiting.get(id)
      this.#waiting.delete(id)
      return error ? waiting?.reject(new CodexError('FAILED','Codex: '+String(error.message).slice(0,300))) : waiting?.resolve(result)
    }
    // Codex may ask for permission to do something. Making a game needs none.
    if(id!==undefined)return this.#send({id,error:{code:-32601,message:'Not available in Slop Maker.'}})
    if(method==='account/login/completed')return this.#logins.get(params.loginId)?.(params)
    const thread=this.#threads.get(params?.threadId)
    if(!thread)return
    if(method==='item/agentMessage/delta')thread.note({written:thread.written+=params.delta.length})
    else if(method==='item/started' && params.item.type==='reasoning')thread.note({thinking:true})
    else if(method==='item/completed' && params.item.type==='agentMessage')thread.text=params.item.text
    else if(method==='turn/completed') {
      const {status,error}=params.turn
      if(status==='completed')thread.resolve(thread.text)
      else thread.reject(status==='interrupted' ? new CodexError('STOPPED','Stopped.') : failure(error))
    }
  }

  // Who is signed in, or null. Codex set up with another provider needs nobody.
  async account() {
    await this.ready()
    const {account,requiresOpenaiAuth}=await this.#request('account/read',{refreshToken:false})
    if(account)return {type:account.type,plan:account.planType ?? null}
    return requiresOpenaiAuth ? null : {type:'other',plan:null}
  }
  // Gives the page to sign in on, and a promise for when that is done.
  async signIn() {
    await this.ready()
    const {authUrl,loginId}=await this.#request('account/login/start',{type:'chatgpt'})
    const done=new Promise((resolve,reject)=>this.#logins.set(loginId,({success,error})=>{
      this.#logins.delete(loginId)
      if(success)resolve()
      else reject(new CodexError('SIGNED_OUT',error || 'Sign-in did not finish.'))
    }))
    return {url:authUrl,done}
  }

  // One question, one JSON answer. Each has a conversation of its own, because
  // it holds the whole game and old versions would only use up the plan.
  async ask({instructions,text,images=[],schema,effort='medium',note=()=>{},signal}) {
    signal?.throwIfAborted()
    await this.ready()
    const config={...off,web_search:'disabled',model_verbosity:'medium',project_doc_max_bytes:0,...Object.fromEntries(this.#servers.map(name=>['mcp_servers.'+name+'.enabled',false]))}
    const {thread}=await this.#request('thread/start',{cwd:this.cwd,ephemeral:true,approvalPolicy:'never',sandbox:'read-only',baseInstructions:instructions,config})
    let turn,stopped=false
    const stop=()=>{
      stopped=true
      if(turn)this.#request('turn/interrupt',{threadId:thread.id,turnId:turn}).catch(()=>{})
      this.#threads.get(thread.id)?.reject(new CodexError('STOPPED','Stopped.'))
    }
    try {
      const answer=new Promise((resolve,reject)=>this.#threads.set(thread.id,{resolve,reject,note,written:0,text:null}))
      answer.catch(()=>{})
      signal?.addEventListener('abort',stop,{once:true})
      if(signal?.aborted)stop()
      const started=await this.#request('turn/start',{threadId:thread.id,effort,outputSchema:schema,
        input:[{type:'text',text},...images.map(path=>({type:'localImage',path}))]})
      turn=started.turn.id
      if(stopped)stop()
      const reply=await answer
      try {
        const data=JSON.parse(reply)
        if(data && typeof data==='object' && !Array.isArray(data))return data
      } catch {}
      throw new CodexError('UNREADABLE','Codex gave an answer that isn’t a game.')
    } finally {
      signal?.removeEventListener('abort',stop)
      this.#threads.delete(thread.id)
    }
  }
}
