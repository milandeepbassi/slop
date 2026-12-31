import {randomBytes} from 'node:crypto'

/*
 * Slop itself. The app holds a session of its own, made with a short code from
 * the site. Only a finished game is sent, when its maker presses Publish.
 */
export class SiteError extends Error {
  constructor(code,message) {super(message);this.code=code}
}
const lost=()=>new SiteError('OFFLINE','Can’t reach Slop. Check your connection and try again.')
const partBytes=9000

// Hosts accept at most 16 KB in a request, so count the JSON that is sent.
export function splitCode(code,most=partBytes) {
  const parts=['']
  let size=0
  for(const char of code) {
    const length=Buffer.byteLength(JSON.stringify(char))-2
    if(size+length>most) {parts.push('');size=0}
    parts[parts.length-1]+=char
    size+=length
  }
  return parts
}
const newId=()=>'ai-'+randomBytes(12).toString('hex')

export function site(origin,send=fetch) {
  async function call(data,session) {
    let response,result
    try {
      response=await send(origin+'/api/generation',{method:'POST',redirect:'error',signal:AbortSignal.timeout(30_000),
        headers:{'content-type':'application/json',...(session && {cookie:'slop_profile='+session})},body:JSON.stringify(data)})
      result=await response.json()
    } catch {throw lost()}
    if(!response.ok)throw new SiteError(result.code ?? 'FAILED',result.error ?? 'Slop could not do that.')
    return result
  }
  return {
    async connect(code) {
      const {username,session}=await call({connect:code})
      if(typeof username!=='string' || !/^[\w-]{43}$/.test(session))throw new SiteError('FAILED','Slop gave an unexpected answer. Update Slop Maker.')
      return {username,session}
    },
    // `sent` remembers an attempt whose answer never came, so that trying again
    // can't publish the same game twice.
    async publish({source,replaces,sent,remember=()=>{}},session) {
      const {code,...details}=source,parts=splitCode(code),print=JSON.stringify([source,replaces ?? null])
      const id=sent?.print===print ? sent.id : newId()
      await remember({id,print})
      try {
        for(const [part,text] of parts.entries())await call({made:id,part,text},session)
        const {game}=await call({made:id,parts:parts.length,...details,...(replaces && {replaces})},session)
        await remember(null)
        return {id:game.id,title:game.title,url:origin+'/g/'+game.id}
      } catch(error) {
        if(!['OFFLINE','UNCONFIRMED'].includes(error.code))await remember(null)
        throw error
      }
    }
  }
}
