import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {schema,example,validateDesign,describeDesign,brief} from '../server/gen/design.mjs'

test('successive briefs rotate the hero, world, controls, ability and first objective',()=>{
  for(let seed=0;seed<96;seed++){
    const prev=example(seed),text=brief(seed,prev)
    assert.ok(!text.includes(' / '+prev.hero+' / '))
    assert.ok(!text.includes('Build a '+prev.world+' at'))
    assert.ok(!text.includes('with pilot '+prev.pilot+' ('))
    assert.ok(!text.includes('Give it '+prev.ability+' every'))
    assert.ok(!text.includes('Open with '+prev.stages[0].goal+','))
    assert.ok(text.length<900)
    assert.deepEqual(example(seed),prev)
  }
})

test('Studio accepts only strict, bounded JSON data',()=>{
  assert.ok(Buffer.byteLength(JSON.stringify(schema))<5500)
  const check=spec=>{
    if(spec.type==='object') {
      assert.equal(spec.additionalProperties,false)
      assert.deepEqual(spec.required,Object.keys(spec.properties))
      Object.values(spec.properties).forEach(check)
    } else if(spec.type==='array') {
      assert.ok(spec.minItems>=1 && spec.maxItems<=3)
      check(spec.items)
    } else if(spec.type==='string') {
      assert.equal(spec.enum.length,new Set(spec.enum).size)
      for(const token of spec.enum)assert.match(token,/^[a-z]{1,12}$/i)
    } else {
      assert.equal(spec.type,'integer')
      assert.ok(spec.minimum>=1 && spec.maximum<10)
    }
  }
  check(schema)
  const p=schema.properties
  const maxLen=spec=>Math.max(...spec.enum.map(s=>s.length))
  assert.ok(maxLen(p.word)+maxLen(p.hero)+maxLen(p.event)+2<=24)
})

test('Studio normalizes independent designs and rejects unexpected fields, strings and counts',()=>{
  const raw=example(123)
  const clean=validateDesign(raw)
  assert.deepEqual(clean,raw)
  assert.notEqual(clean,raw)
  assert.notEqual(clean.stages[0],raw.stages[0])
  const invalid=[
    null,[],42,'<html>',JSON.stringify(raw),
    {...raw,word:'<script>'},{...raw,hero:'https://example.invalid'},{...raw,light:'__proto__'},
    {...raw,stages:[raw.stages[0]]},{...raw,lives:3.5},{...raw,charge:'2'},
    {...raw,stages:Array(2)},{...raw,stages:Array(4).fill(raw.stages[0])},
    {...raw,stages:[{},{}]},{...raw,source:{js:'x'}},
    {...raw,stages:[{...raw.stages[0],goal:'constructor'},raw.stages[1]]},
    {...raw,stages:[{...raw.stages[0],speed:Infinity},raw.stages[1]]},
    {...raw,stages:[{...raw.stages[0],danger:0},raw.stages[1]]},
    {...raw,stages:[{...raw.stages[0],markup:''},raw.stages[1]]},
    {...raw,['__proto__']:{}},Object.create(raw)
  ]
  let touched=false
  invalid.push(Object.defineProperty({...raw},'physics',{get(){touched=true}}))
  invalid.push(Object.defineProperty({...raw},'hidden',{value:true}))
  for(const key of Object.keys(raw)) {
    const missing={...raw}
    delete missing[key]
    invalid.push(missing)
  }
  for(const input of invalid)assert.throws(()=>validateDesign(input),TypeError)
  assert.equal(touched,false)
})

test('Studio fixtures span all controls, worlds and objectives with shareable metadata',()=>{
  const pilots=new Set(),goals=new Set(),covers=new Set(),titles=new Set()
  for(let seed=0;seed<360;seed++) {
    const recipe=example(seed)
    assert.deepEqual(recipe,example(seed))
    assert.deepEqual(recipe,validateDesign(JSON.parse(JSON.stringify(recipe))))
    const meta=describeDesign(recipe)
    assert.ok(meta.title.length<=24 && meta.action.length<=22)
    assert.ok(meta.description.length<=100 && meta.controls.length<=110)
    assert.match(meta.color,/^#[A-F0-9]{6}$/)
    assert.match(meta.title,/^[A-Za-z]+ [A-Za-z]+ [A-Za-z]+$/)
    assert.ok(['point','tap','hold','arrows'].includes(meta.input))
    assert.ok(brief(seed).includes(recipe.pilot))
    assert.ok(brief(seed).length<900)
    titles.add(meta.title)
    covers.add(meta.cover)
    pilots.add(recipe.pilot)
    recipe.stages.forEach(a=>goals.add(a.goal))
  }
  assert.ok(titles.size>330)
  assert.equal(pilots.size,6)
  assert.equal(goals.size,5)
  assert.deepEqual([...covers].sort(),[0,1,2])
  assert.notDeepEqual(example('a'),example('b'))
  assert.equal(brief(0xffffffff),brief(0xffffffff))
})

test('Studio sandbox ships the same allowlist and parser as the server',()=>{
  const text=part=>fs.readFileSync(new URL(part,import.meta.url),'utf8').replaceAll('\r\n','\n')
  const server=text('../server/gen/design.mjs').split('function seedNumber(')[0].replace(/^export /gm,'')
  const browser=text('../public/games/studio/blueprint.js')
  assert.ok(browser.includes(server))
})
