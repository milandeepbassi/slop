import { readFile, writeFile, access } from 'node:fs/promises'
import { addBridge } from './frame.mjs'
import { families } from '../mix/index.mjs'
import { existsSync } from 'node:fs'

const games = JSON.parse(await readFile('public/catalog.json', 'utf8'))
for (const game of games) {
  const file = 'dist' + game.url
  const html = await readFile(file, 'utf8')
  await writeFile(file, addBridge(html))
  await access('dist' + game.art)
  if(game.shareArt) await access('dist'+game.shareArt)
}
for(const family of families){
  const path = 'dist/games/mix-'+family+'/index.html'
  if(existsSync(path)) await writeFile(path, addBridge(await readFile(path,'utf8')))
}
const studio = 'dist/games/studio/index.html'
await writeFile(studio, addBridge(await readFile(studio,'utf8')))
for (const i of [0,1,2]) {
  await access('dist/games/studio/cover'+i+'.webp')
  await access('dist/games/studio/share'+i+'.jpg')
}
console.log('Packaged ' + games.length + ' portrait games with feed controls.')
