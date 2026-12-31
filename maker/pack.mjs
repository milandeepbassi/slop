// Builds the Windows installer into maker/dist. The app shares the game rules
// and the game frame with the site, so copy just those next to it first.
//   node pack.mjs [--dir]   (--dir skips the installer)
import {cp,mkdir,readFile,rm,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {dirname,join} from 'node:path'
import {build,Platform} from 'electron-builder'

const here=fileURLToPath(new URL('.',import.meta.url)),root=join(here,'..'),stage=join(here,'dist','app')
const info=JSON.parse(await readFile(join(here,'package.json'),'utf8'))
await rm(stage,{recursive:true,force:true})
const shared=['craft','edits','acorn','vector','three-names','examples','players'].map(name=>'server/gen/'+name+'.mjs')
const own=['main.mjs','preload.cjs','lib','ui','tester'].map(name=>'maker/'+name)
for(const path of [...shared,...own,'public/games/studio','LICENSE','THIRD_PARTY_NOTICES.txt']) {
  await mkdir(dirname(join(stage,path)),{recursive:true})
  await cp(join(root,path),join(stage,path),{recursive:true})
}
const {name,productName,version,description,author,license}=info
await writeFile(join(stage,'package.json'),JSON.stringify({name,productName,version,description,author,license,type:'module',main:'maker/main.mjs'}))
await build({
  targets:Platform.WINDOWS.createTarget(process.argv.includes('--dir') ? 'dir' : 'nsis'),
  projectDir:stage,
  publish:'never',
  config:{
    appId:'uk.co.tradingstack.slopmaker',
    productName,
    electronVersion:info.devDependencies.electron,
    directories:{output:join(here,'dist')},
    files:['**/*'],
    npmRebuild:false,
    win:{icon:join(here,'ui','icon.png')},
    electronFuses:{runAsNode:false,enableNodeOptionsEnvironmentVariable:false,onlyLoadAppFromAsar:true},
    // For one person, with no admin prompt.
    nsis:{oneClick:true,perMachine:false,artifactName:'Slop-Maker-Setup-${version}.${ext}',deleteAppDataOnUninstall:false}
  }
})
