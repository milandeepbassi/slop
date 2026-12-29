import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {illustrationSource} from '../scripts/studio-art.mjs'
import {schema,example} from '../server/gen/design.mjs'
import {studioPoster} from '../server/gen/poster.mjs'

const digest=data=>createHash('sha256').update(data).digest('hex')

test('the server uses the same artwork as the studio player',()=>{
  const file=new URL('../server/gen/illustrations.mjs',import.meta.url)
  const actual=readFileSync(file,'utf8').replace(/\r\n?/g,'\n')
  assert.equal(digest(actual),digest(illustrationSource()),'Regenerate covers with node scripts/studio-art.mjs')
})

test('two pandas in the same world have distinct, repeatable portraits and wide cards',()=>{
  const hopper={...example(7),hero:'Panda',world:'moonport',pilot:'hop',light:'sunset'}
  const shooter={...hopper,pilot:'blaster',light:'dawn'}
  const topLevelReordered=Object.fromEntries(Object.entries(hopper).reverse())
  const images=new Set()
  for (const wide of [false,true]) {
    const art=studioPoster(hopper,wide)
    assert.ok(art.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'))
    assert.ok(art.includes(wide?'viewBox="0 0 1200 630"':'viewBox="0 0 720 1080"'))
    assert.ok(art.endsWith('</svg>'))
    assert.equal(digest(art),digest(studioPoster(topLevelReordered,wide)))
    images.add(digest(art))
    images.add(digest(studioPoster(shooter,wide)))
  }
  assert.equal(images.size,4)
})

test('every world, character and pilot combination draws a separate self-contained cover',()=>{
  const p=schema.properties,images=new Set(),base=example(33)
  for(const world of p.world.enum) for(const hero of p.hero.enum) for(const pilot of p.pilot.enum) {
    const svg=studioPoster({...base,world,hero,pilot})
    const id=[world,hero,pilot].join('/')
    assert.ok(svg.length>1000 && svg.length<=160000,id)
    assert.ok(!/href|<script|<style|<text|<image|<foreignObject|NaN|Infinity|undefined|url\((?!#g\d+\))/i.test(svg),id)
    const references=new Set(Array.from(svg.matchAll(/\bid="(g\d+)"/g),match=>match[1]))
    for(const [,ref] of svg.matchAll(/url\(#(g\d+)\)/g)) assert.ok(references.has(ref),id)
    const key=digest(svg)
    assert.ok(!images.has(key),id)
    images.add(key)
  }
})

test('the renderer rejects unvalidated fields and foreign content before drawing',()=>{
  const d=example(5)
  assert.throws(()=>studioPoster({...d,hero:'<script/>'}),TypeError)
  assert.throws(()=>studioPoster({...d,art:'#not-a-sprite'}),TypeError)
  assert.throws(()=>studioPoster({...d,stages:[]}),TypeError)
  assert.throws(()=>studioPoster(d,'wide'),TypeError)
})
