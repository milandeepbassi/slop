import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fields } from '../server/validation.mjs'
import { socialPreviewForGame } from '../server/social.mjs'
import catalog from '../public/catalog.json' with {type:'json'}
import gestures from '../quality/gestures.json' with {type:'json'}

test('every bundled game has a unique identity, offline scene, cover, share card and test input',()=>{
  assert.deepEqual(catalog.slice(0,8).map(g=>g.id),['rush','stack','ice','bloom','drift','desk','nova','putt'])
  for(const field of ['id','url','art','title']) assert.equal(new Set(catalog.map(g=>g[field])).size,catalog.length)
  for(const game of catalog) {
    fields(game)
    assert.match(game.id,/^[a-z0-9-]+$/)
    assert.equal(game.url,'/games/'+game.id+'/index.html')
    assert.ok(gestures[game.id]?.length,game.id)
    const html = readFileSync('public'+game.url,'utf8')
    assert.ok(/<head>/i.test(html),game.id)
    assert.doesNotMatch(html,/<(?:script|img|audio|link|video)\b[^>]+(?:src|href)=["']https?:/i)
    assert.equal(readFileSync('public'+game.art).subarray(8,12).toString(),'WEBP')
    assert.equal(readFileSync('public'+game.shareArt).subarray(0,2).toString('hex'),'ffd8')
    const path='/g/'+game.id
    const preview=socialPreviewForGame(path,path+'?beat=88','https://games.example.org',{...game,source:'seed'})
    assert.equal(preview.image,'https://games.example.org'+game.shareArt)
    assert.match(preview.title,/Beat 88 in /)
  }
})
