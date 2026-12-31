/*
 * Holds full games from Slop Maker, on an address of its own. They are whole
 * folders of up to 50 MB, which Slop's own site does not take. This shares
 * Slop's database and bucket, but never sees a player: no cookies, no names.
 *
 * Uploading: Slop gives Slop Maker a ticket for one game. With it, the app
 * sends the list of files, then the files that are not here yet, then `done`.
 * Playing: a game is only served while Slop lists that exact version of it.
 */
import slop from '../maker/kit/slop.js'
import {clipPage} from './clip.mjs'

export const most={bytes:50<<20,files:500,one:20<<20,cover:200_000}
export const kinds={
  html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json',
  txt:'text/plain; charset=utf-8',glsl:'text/plain; charset=utf-8',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',
  webp:'image/webp',hdr:'application/octet-stream',mp3:'audio/mpeg',ogg:'audio/ogg',wav:'audio/wav',m4a:'audio/mp4',woff2:'font/woff2',
  ttf:'font/ttf',glb:'model/gltf-binary',gltf:'model/gltf+json',bin:'application/octet-stream',wasm:'application/wasm',ktx2:'image/ktx2'
}
const cover='slop-cover.jpg',clip='slop-clip.jpg'
const partBytes=12_000
const kindOf=path=>kinds[path.slice(path.lastIndexOf('.')+1)]
const fileKey=hash=>'full/files/'+hash
const listKey=id=>'full/'+id+'/files.json'
const hex=buffer=>[...new Uint8Array(buffer)].map(b=>b.toString(16).padStart(2,'0')).join('')
const digest=async data=>hex(await crypto.subtle.digest('SHA-256',typeof data==='string' ? new TextEncoder().encode(data) : data))

class Refused extends Error {
  constructor(status,message) {super(message);this.status=status}
}
const plain={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-store'}
const answer=(data,status=200)=>Response.json(data,{status,headers:plain})

export function validPath(path) {
  return typeof path==='string' && path.length<=120 && path.split('/').length<=5 && !!kindOf(path) &&
    path.split('/').every(part=>/^[a-z0-9_-][a-z0-9_.-]*$/.test(part) && !part.endsWith('.')) && path!=='slop.js' && !path.startsWith('new/')
}

function checkList(files) {
  if(!Array.isArray(files) || files.length>most.files)throw new Refused(400,'That is not a list of up to '+most.files+' files.')
  const seen=new Set()
  let bytes=0
  for(const file of files) {
    const {path,hash,size}=file ?? {}
    if(!validPath(path) || seen.has(path) || typeof hash!=='string' || !/^[0-9a-f]{64}$/.test(hash) || !Number.isSafeInteger(size) || size<0 || size>most.one)
      throw new Refused(400,'One of the files can’t be used: '+String(path).slice(0,120))
    seen.add(path)
    bytes+=size
  }
  if(bytes>most.bytes)throw new Refused(413,'The game is larger than 50 MB.')
  for(const path of ['index.html',cover,clip])if(!seen.has(path))throw new Refused(400,path+' is missing.')
  if(files.find(file=>file.path===cover).size>most.cover)throw new Refused(413,'The cover is too large.')
  return files.map(({path,hash,size})=>({path,hash,size}))
}

// Workers stream a body of known length, so its size is checked before it is read.
async function body(request,limit) {
  const length=Number(request.headers.get('content-length'))
  if(!(length>=0) || length>limit)throw new Refused(413,'That is too large.')
  const data=await request.arrayBuffer()
  if(data.byteLength>limit)throw new Refused(413,'That is too large.')
  return data
}

async function upload(request,env,id,what) {
  const token=/^Bearer ([\w-]{43})$/.exec(request.headers.get('authorization') ?? '')?.[1]
  const ticket=token && await env.DB.prepare('SELECT username,ready FROM full_uploads WHERE id=? AND ticket=? AND expires_ms>?').bind(id,await digest(token),Date.now()).first()
  if(!ticket)throw new Refused(401,'This upload has expired. Publish the game again.')
  if(ticket.ready)return answer({missing:[],done:true})
  const files=env.GAME_FILES
  if(what==='files.json') {
    const list=checkList(JSON.parse(new TextDecoder().decode(await body(request,200_000))))
    const sizes=new Map(list.map(({hash,size})=>[hash,size])),missing=[]
    const hashes=[...sizes.keys()]
    for(let n=0;n<hashes.length;n+=20)
      await Promise.all(hashes.slice(n,n+20).map(async hash=>{if(!await files.head(fileKey(hash)))missing.push(hash)}))
    // What it adds counts towards the limits that Slop checks before the next upload.
    await env.DB.prepare('UPDATE full_uploads SET bytes=MAX(bytes,?) WHERE id=?').bind(missing.reduce((sum,hash)=>sum+sizes.get(hash),0),id).run()
    await files.put(listKey(id),JSON.stringify(list))
    return answer({missing})
  }
  const list=await (await files.get(listKey(id)))?.json()
  if(!list)throw new Refused(409,'Send the list of files first.')
  if(what==='done') {
    const hashes=[...new Set(list.map(file=>file.hash))]
    for(let n=0;n<hashes.length;n+=20)
      if((await Promise.all(hashes.slice(n,n+20).map(hash=>files.head(fileKey(hash))))).includes(null))throw new Refused(409,'A file did not arrive. Publish the game again.')
    // Slop itself only reads small files, so the cover for its lists is in parts.
    const picture=new Uint8Array(await (await files.get(fileKey(list.find(file=>file.path===cover).hash))).arrayBuffer())
    if(picture[0]!==0xff || picture[1]!==0xd8)throw new Refused(400,'The cover is not a JPEG picture.')
    const parts=Math.ceil(picture.length/partBytes)
    await Promise.all(Array.from({length:parts},(_,n)=>files.put('full/'+id+'/cover-'+n+'.jpg',picture.slice(n*partBytes,(n+1)*partBytes))))
    await files.put('full/'+id+'/ready.json',JSON.stringify({id,owner:ticket.username,cover:parts}))
    await env.DB.prepare('UPDATE full_uploads SET ready=1 WHERE id=?').bind(id).run()
    return answer({missing:[],done:true})
  }
  const file=list.find(file=>file.hash===what)
  if(!file)throw new Refused(400,'That file is not on the list.')
  const data=await body(request,file.size)
  if(data.byteLength!==file.size || await digest(data)!==what)throw new Refused(400,'The file changed on its way here.')
  await files.put(fileKey(what),data)
  return answer({ok:true})
}

// These only save lookups. A hidden game stops within a minute.
const lists=new Map(),listed=new Map()
function keep(cache,key,value) {
  if(cache.size>=200)cache.delete(cache.keys().next().value)
  cache.set(key,value)
  return value
}
let table
async function isListed(env,game,version) {
  const key=game+'/'+version,known=listed.get(key)
  if(known>Date.now())return true
  table??=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('submissions','games') ORDER BY name DESC LIMIT 1").first('name')
  const row=await env.DB.prepare(`SELECT url FROM ${table} WHERE id=? AND status='approved'`).bind(game).first()
  const now=/#v(ai-[0-9a-f]{24})/.exec(row?.url)?.[1] ?? game
  listed.delete(key)
  if(!row || !/#(?:full|desktop)(?:#|$)/.test(row.url) || now!==version)return false
  keep(listed,key,Date.now()+60_000)
  return true
}

function policy(own,site,page) {
  return page ? `default-src 'none'; img-src ${own}; style-src 'unsafe-inline'; frame-ancestors ${site}; base-uri 'none'; form-action 'none'; sandbox`
    : `default-src 'none'; script-src ${own} 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src ${own} 'unsafe-inline'; font-src ${own} data: blob:; ` +
      `img-src ${own} data: blob:; media-src ${own} data: blob:; connect-src ${own} data: blob:; worker-src ${own} blob:; ` +
      `frame-ancestors ${site}; base-uri 'none'; form-action 'none'; sandbox allow-scripts allow-pointer-lock`
}

async function play(request,env,game,version,path) {
  if(!await isListed(env,game,version))throw new Refused(404,'This game isn’t available.')
  const own=new URL(request.url).origin+'/g/'+game+'/'+version+'/',page=path==='clip'
  // The frame has no origin of its own, so its files are open to any.
  const headers=new Headers({'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Access-Control-Allow-Origin':'*','Cross-Origin-Resource-Policy':'cross-origin',
    'Content-Security-Policy':policy(own,env.SITE,page),'Content-Type':page ? kinds.html : kindOf(path) ?? '','Cache-Control':'no-cache'})
  const whole=text=>new Response(request.method==='HEAD' ? null : text,{headers})
  if(page)return whole(clipPage(clip))
  if(path==='slop.js')return whole(slop)
  const list=lists.get(version) ?? keep(lists,version,await (await env.GAME_FILES.get(listKey(version)))?.json())
  const file=list?.find(file=>file.path===path)
  if(!file)throw new Refused(404,'There is no such file.')
  if(!path.endsWith('.html'))headers.set('Cache-Control','public, max-age=31536000, immutable')
  headers.set('ETag','"'+file.hash+'"')
  headers.set('Accept-Ranges','bytes')
  if(request.headers.get('if-none-match')?.includes(file.hash))return new Response(null,{status:304,headers})
  // Browsers ask for music in pieces.
  const [,from,to]=/^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '') ?? []
  let range=null
  if(from || to) {
    const start=from ? Number(from) : Math.max(0,file.size-Number(to)),end=from && to ? Math.min(Number(to),file.size-1) : file.size-1
    if(start>end)return new Response(null,{status:416,headers:{...plain,'Content-Range':'bytes */'+file.size}})
    range={offset:start,length:end-start+1}
    headers.set('Content-Range',`bytes ${start}-${end}/${file.size}`)
  }
  headers.set('Content-Length',String(range ? range.length : file.size))
  if(request.method==='HEAD')return new Response(null,{status:range ? 206 : 200,headers})
  const stored=await env.GAME_FILES.get(fileKey(file.hash),range ? {range} : {})
  if(!stored)throw new Refused(404,'There is no such file.')
  return new Response(stored.body,{status:range ? 206 : 200,headers})
}

export default {
  async fetch(request,env) {
    try {
      const {pathname}=new URL(request.url)
      const sent=/^\/up\/(ai-[0-9a-f]{24})\/(files\.json|done|[0-9a-f]{64})$/.exec(pathname)
      if(sent && request.method==='PUT')return await upload(request,env,sent[1],sent[2])
      const asked=/^\/g\/(ai-[0-9a-f]{24})\/(ai-[0-9a-f]{24})\/([a-z0-9_./-]*)$/.exec(pathname)
      if(asked && ['GET','HEAD'].includes(request.method))return await play(request,env,asked[1],asked[2],asked[3] || 'index.html')
      throw new Refused(404,'Not found.')
    } catch(error) {
      if(error instanceof Refused)return answer({error:error.message},error.status)
      if(error instanceof SyntaxError)return answer({error:'That is not JSON.'},400)
      console.error(JSON.stringify({event:'full_games',type:error?.name}))
      return answer({error:'Full games are unavailable right now. Try again in a moment.'},503)
    }
  }
}
