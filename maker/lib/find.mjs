import {createHash} from 'node:crypto'
import {execFile} from 'node:child_process'
import {once} from 'node:events'
import {createWriteStream} from 'node:fs'
import {access,chmod,constants,mkdir,readFile,readdir,rename,rm,stat} from 'node:fs/promises'
import {homedir} from 'node:os'
import {delimiter,dirname,isAbsolute,join,resolve} from 'node:path'
import {Readable} from 'node:stream'
import {createGunzip} from 'node:zlib'
import {promisify} from 'node:util'

/*
 * Finds the Codex that is already on this computer, the way T3 Code does, or
 * downloads OpenAI's own build of it.
 */
const windows=process.platform==='win32'
const run=promisify(execFile)

// An app keeps the PATH it was started with. Tools installed since are in the registry.
async function registryPath() {
  if(!windows)return []
  const read=async key=>{
    try {
      const {stdout}=await run('reg',['query',key,'/v','Path'],{windowsHide:true,timeout:5000})
      return (/REG_(?:EXPAND_)?SZ\s+(.+)/.exec(stdout)?.[1] ?? '').trim().replace(/%([^%]+)%/g,(all,name)=>process.env[name] ?? all).split(';')
    } catch {return []}
  }
  return (await Promise.all(['HKCU\\Environment','HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment'].map(read))).flat()
}

export async function folders(env=process.env) {
  const home=homedir(),at=(key,...rest)=>env[key] ? [join(env[key],...rest)] : []
  const list=[...(env.PATH ?? env.Path ?? '').split(delimiter),...await registryPath(),...(windows ? [
    ...at('APPDATA','npm'),...at('LOCALAPPDATA','Programs','nodejs'),...at('LOCALAPPDATA','Volta','bin'),...at('LOCALAPPDATA','pnpm'),
    ...at('LOCALAPPDATA','Programs','OpenAI','Codex','bin'),...at('LOCALAPPDATA','Microsoft','WinGet','Links'),...at('ProgramFiles','nodejs'),join(home,'scoop','shims')
  ] : ['/opt/homebrew/bin','/usr/local/bin',join(home,'.npm-global','bin'),join(home,'.volta','bin')]),join(home,'.local','bin'),join(home,'.bun','bin')]
  // A relative folder would depend on where the app was started.
  return [...new Set(list.map(dir=>dir.replace(/^"|"$/g,'')).filter(isAbsolute))]
}

const usable=file=>access(file,windows ? constants.F_OK : constants.X_OK).then(()=>stat(file)).then(info=>info.isFile(),()=>false)

// npm puts a script in front of a program. Windows can't start a script itself,
// and cmd.exe would mangle arguments, so start what the script starts.
export function shimTarget(shim,text) {
  const found=[...text.matchAll(/"%(?:~dp0|dp0%)\\?([^"%]+\.(?:exe|js|mjs|cjs))"/gi)].map(match=>match[1]).filter(path=>!/(?:^|\\)node\.exe$/i.test(path)).at(-1)
  return found ? resolve(dirname(shim),...found.split('\\').filter(Boolean)) : null
}

async function search(name,dirs) {
  for(const dir of dirs)for(const ending of windows ? ['.exe','.cmd'] : ['']) {
    const file=join(dir,name+ending)
    if(!await usable(file))continue
    if(ending!=='.cmd')return {program:file,before:[]}
    const target=shimTarget(file,await readFile(file,'utf8'))
    if(!target || !await usable(target))continue
    if(/\.exe$/i.test(target))return {program:target,before:[]}
    const node=await search('node',dirs)
    if(node)return {program:node.program,before:[target]}
  }
  return null
}

const exe=windows ? 'codex.exe' : 'codex'
async function downloaded(folder) {
  for(const version of (await readdir(folder).catch(()=>[])).filter(name=>/^\d/.test(name)).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))) {
    const program=join(folder,version,'bin',exe)
    if(await usable(program))return {program,before:[]}
  }
  return null
}

// `folder` is where this app keeps its own copy.
export async function findCodex(folder,env=process.env) {
  // Lets a test, or a person with an unusual setup, choose which one to run.
  const chosen=env.SLOP_MAKER_CODEX
  if(chosen)return /\.mjs$/.test(chosen) ? {program:'node',before:[chosen]} : {program:chosen,before:[]}
  return await search('codex',await folders(env)) ?? await downloaded(folder)
}

// Reads a tar stream and saves the files that `place` gives a path for.
export async function unpack(stream,place) {
  let held=Buffer.alloc(0),file=null,left=0,padding=0,long=null
  const text=bytes=>bytes.subarray(0,bytes.indexOf(0)<0 ? bytes.length : bytes.indexOf(0)).toString('utf8')
  for await(const chunk of stream) {
    held=held.length ? Buffer.concat([held,chunk]) : chunk
    for(;;) {
      if(left) {
        if(!held.length)break
        const part=held.subarray(0,left)
        if(file && !file.write(part))await once(file,'drain')
        left-=part.length
        held=held.subarray(part.length)
        if(left)break
        if(file) {file.end();await once(file,'close');file=null}
      }
      if(padding) {
        const skip=Math.min(padding,held.length)
        held=held.subarray(skip)
        padding-=skip
        if(padding)break
      }
      if(held.length<512)break
      const head=held.subarray(0,512)
      held=held.subarray(512)
      if(!head[0])continue
      const size=parseInt(text(head.subarray(124,136)).trim() || '0',8),kind=String.fromCharCode(head[156])
      if(!Number.isSafeInteger(size))throw Error('The download is damaged')
      const prefix=text(head.subarray(345,500)),name=(prefix ? prefix+'/' : '')+text(head.subarray(0,100))
      left=size
      padding=(512-size%512)%512
      const to=kind==='0' || kind==='\0' ? place(name) : null
      if(to && size) {
        await mkdir(dirname(to),{recursive:true})
        file=createWriteStream(to)
      }
    }
  }
  if(left || file)throw Error('The download is incomplete')
}

// OpenAI publishes Codex on npm. Take the program for this computer from there
// and check it against the fingerprint the registry gives.
export async function downloadCodex(folder,progress=()=>{},signal) {
  const registry='https://registry.npmjs.org/@openai/codex/'
  const json=async path=>{
    const response=await fetch(registry+path,{signal})
    if(!response.ok)throw Error('Couldn’t reach the download. Check your connection and try again.')
    return response.json()
  }
  const main=await json('latest'),name='@openai/codex-'+process.platform+'-'+process.arch
  const wanted=/^npm:@openai\/codex@([\w.-]+)$/.exec(main.optionalDependencies?.[name])?.[1]
  if(!wanted)throw Error('Codex isn’t available for this computer.')
  const {dist}=await json(wanted),[algorithm,expected]=/^(sha512)-(.+)$/.exec(dist.integrity)?.slice(1) ?? []
  if(!expected || !dist.tarball.startsWith('https://registry.npmjs.org/'))throw Error('The download could not be checked.')
  const response=await fetch(dist.tarball,{signal})
  if(!response.ok)throw Error('Couldn’t download Codex. Try again.')
  const total=Number(response.headers.get('content-length')),hash=createHash(algorithm),temp=join(folder,'.new')
  await rm(temp,{recursive:true,force:true})
  let done=0
  const watched=Readable.from(async function*() {
    for await(const chunk of Readable.fromWeb(response.body)) {
      hash.update(chunk)
      done+=chunk.length
      progress(total ? done/total : 0)
      yield chunk
    }
  }())
  try {
    const gunzip=createGunzip()
    watched.on('error',error=>gunzip.destroy(error))
    await unpack(watched.pipe(gunzip),path=>{
      // Only the program itself, never a path from the archive.
      const program=/^package\/vendor\/[^/]+\/bin\/(codex[\w-]*(?:\.exe)?)$/.exec(path)?.[1]
      return program ? join(temp,'bin',program) : null
    })
    if(hash.digest('base64')!==expected)throw Error('The download is damaged. Try again.')
    if(!windows)for(const file of await readdir(join(temp,'bin')))await chmod(join(temp,'bin',file),0o755)
    const to=join(folder,wanted)
    await rm(to,{recursive:true,force:true})
    await rename(temp,to)
    return {program:join(to,'bin',exe),before:[]}
  } finally {await rm(temp,{recursive:true,force:true}).catch(()=>{})}
}
