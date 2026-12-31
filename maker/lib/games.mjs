import {randomUUID} from 'node:crypto'
import {mkdir,readFile,readdir,rename,rm,writeFile} from 'node:fs/promises'
import {join} from 'node:path'

const valid=/^[0-9a-f-]{36}$/

// Each game is a folder with one JSON file and its test pictures.
export function gameStore(root) {
  const folder=id=>{
    if(!valid.test(id))throw Error('Unknown game')
    return join(root,id)
  }
  const writing=new Map()
  async function write(game) {
    const dir=folder(game.id),temp=join(dir,'game.new')
    await mkdir(dir,{recursive:true})
    // A crash while saving leaves the last complete file.
    await writeFile(temp,JSON.stringify(game))
    await rename(temp,join(dir,'game.json'))
  }
  return {
    newId:randomUUID,
    folder,
    save(game) {
      const next=(writing.get(game.id) ?? Promise.resolve()).catch(()=>{}).then(()=>write(game))
      writing.set(game.id,next)
      return next
    },
    async all() {
      const games=[]
      for(const id of await readdir(root).catch(()=>[]))if(valid.test(id))try {
        const game=JSON.parse(await readFile(join(root,id,'game.json'),'utf8'))
        // The app closed while it was working.
        if(game.state==='working')game.state='paused'
        games.push(game)
      } catch {}
      return games.sort((a,b)=>b.created-a.created)
    },
    remove:id=>rm(folder(id),{recursive:true,force:true})
  }
}
