// Writes the licences of everything that is built into the app to build/licences.txt, which both
// installers carry. The build scripts run it: node licences.mjs <target> [more targets]
import {execFileSync} from 'node:child_process'
import {mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'

const here=fileURLToPath(new URL('.',import.meta.url)),crates=new Map(),texts=new Map()
for(const target of process.argv.slice(2)) {
  const {packages,resolve}=JSON.parse(execFileSync('cargo',['metadata','--format-version','1','--locked','--filter-platform',target],{cwd:here,maxBuffer:1<<28}))
  const nodes=new Map(resolve.nodes.map(node=>[node.id,node])),found=new Set()
  // Only what ends up in the app: not what builds or tests it.
  const visit=id=>{
    if(found.has(id))return
    found.add(id)
    for(const {pkg,dep_kinds} of nodes.get(id).deps)if(dep_kinds.some(({kind})=>kind===null))visit(pkg)
  }
  visit(resolve.root)
  found.delete(resolve.root)
  for(const item of packages)if(found.has(item.id))crates.set(item.id,item)
}
const tidy=text=>text.replace(/\r\n?/g,'\n').trim()
const files=(folder,test)=>readdirSync(folder,{withFileTypes:true}).filter(file=>file.isFile() && test.test(file.name)).map(file=>join(folder,file.name))
const without=[]
for(const {name,version,license,repository,manifest_path} of crates.values()) {
  // Some keep the licence of the C code they carry beside that code.
  const folder=dirname(manifest_path),inside=readdirSync(folder,{withFileTypes:true}).filter(file=>file.isDirectory()).map(file=>join(folder,file.name))
  const found=[folder,...inside].flatMap(place=>files(place,/^(licen[cs]e|copying|notice|unlicense)/i)),title=`${name} ${version} (${license ?? 'see below'})${repository ? ' '+repository : ''}`
  if(!found.length)without.push(title)
  for(const file of found) {
    const text=tidy(readFileSync(file,'utf8'))
    texts.set(text,[...texts.get(text) ?? [],title])
  }
}
const rule='\n\n'+'='.repeat(80)+'\n\n',read=file=>tidy(readFileSync(join(here,file),'utf8'))
// Slop's own list has the rest, each under its name and version.
const listed=read('../THIRD_PARTY_NOTICES.txt').split(/\n(?=\S+ (?:r?\d[\w.]*)(?: \([^\n]+\))?\n(?:=+)?\n)/)
const ours=['@fontsource-variable/inter','@fontsource-variable/archivo','acorn','three.js'].map(name=>{
  const part=listed.find(part=>part.startsWith(name+' '))
  if(!part)throw Error('THIRD_PARTY_NOTICES.txt has nothing on '+name)
  return tidy(part)
})
const parts=['Slop Maker\n\n'+read('LICENSE'),'Slop Maker is built with the work below.',...ours,
  ...[...texts].map(([text,names])=>[...new Set(names)].sort().join('\n')+'\n\n'+text)]
if(without.length)parts.push('These come without a licence file of their own. Their licences are named here, and the texts are above.\n\n'+without.sort().join('\n'))
mkdirSync(join(here,'build'),{recursive:true})
writeFileSync(join(here,'build/licences.txt'),parts.join(rule)+'\n')
console.log(`Licences of ${crates.size} crates, ${without.length} without a file`)
