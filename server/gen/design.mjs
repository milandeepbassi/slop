/*
 * Studio v1. A design is only a bounded tree of tokens and small integers.
 * No resource identifiers, render instructions, model prose or executable
 * expressions cross this boundary. Every accepted token has a local meaning.
 */
const words = text => ({type:'string', enum:text.split(' ')})
const integer = (minimum,maximum) => ({type:'integer', minimum, maximum})
const record = properties => ({
  type:'object', properties, required:Object.keys(properties), additionalProperties:false
})
const act = record({
  goal:words('gather rescue survive boss relay'),
  quota:integer(4,8),
  treasure:words('cherry pearl acorn star blossom bell gem lantern'),
  enemy:words('wasp urchin bat crab wisp mine'),
  formation:words('scatter pairs stairs wheel wave gates'),
  flight:words('straight weave stalk zigzag lunge bounce'),
  field:words('calm tide twins pulse pinball comets'),
  speed:integer(1,5),
  danger:integer(1,3)
})
function immutable(value) {
  if(value && typeof value==='object') {
    for(const field of Object.values(value)) immutable(field)
    Object.freeze(value)
  }
  return value
}
export const schema = immutable(record({
  word:words('Alpine Amber Apple Aqua Arctic Aurora Berry Blue Brave Candy Cherry Cloud Clover Cocoa Comet Coral Cosmic Daring Dawn Dream Dusty Echo Ember Emerald Fancy Frost Ginger Gold Happy Honey Jade Jolly Lemon Lilac Little Lucky Lunar Mango Maple Merry Mint Misty Moonlit Neon Nova Olive Opal Peach Pearl Pepper Pink Plum Popcorn Rainbow River Ruby Saffron Silver Snow Solar Starry Storm Sunny Sweet Taffy Teal Tiny Velvet Violet Wild Winter'),
  hero:words('Otter Puffin Moth Axolotl Frog Bunny Panda Koi'),
  event:words('Arc Bay Blast Bloom Bolt Bounce Burst Chase Choir Circuit Club Cove Cruise Dance Dash Dive Drift Escape Fair Flight Glide Harbor Hop Hunt Isle Jam Jump Leap Loop March Orbit Parade Party Patrol Peak Quest Race Raid Rally Reef Rescue Ride Rise Run Rush Scout Skies Splash Sprint Squad Storm Trail Trek Trip Valley Voyage Wave'),
  world:words('meadow reef moonport'),
  light:words('dawn day sunset aurora'),
  weather:words('petals sparks meteors lanterns bubbles pollen'),
  pilot:words('spring orbit blaster glide hop pulse'),
  physics:words('feather sharp elastic'),
  ability:words('freeze guard magnet nova twin boost'),
  charge:integer(2,4),
  scoring:words('combo rush close perfect'),
  sound:words('bell bubble laser timber'),
  lives:integer(3,6),
  stages:{type:'array', minItems:2, maxItems:3, items:act}
}))

function read(spec,value,path) {
  const fail=()=>{throw new TypeError('Invalid studio design at '+path)}
  const field=key=>{
    const descriptor=Object.getOwnPropertyDescriptor(value,key)
    if(!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor,'value'))fail()
    return descriptor.value
  }
  switch(spec.type) {
    case 'object': {
      if(!value || typeof value!=='object' || Array.isArray(value))fail()
      const proto=Object.getPrototypeOf(value)
      if((proto!==Object.prototype && proto!==null) || Reflect.ownKeys(value).length!==spec.required.length)fail()
      const clean={}
      for(const key of spec.required) clean[key]=read(spec.properties[key],field(key),path+'.'+key)
      return clean
    }
    case 'array': {
      if(!Array.isArray(value) || value.length<spec.minItems || value.length>spec.maxItems ||
        Reflect.ownKeys(value).length!==value.length+1)fail()
      const clean=[]
      for(let n=0;n<value.length;n++)clean.push(read(spec.items,field(String(n)),path+'['+n+']'))
      return clean
    }
    case 'string':
      if(typeof value!=='string' || !spec.enum.includes(value))fail()
      return value
    case 'integer':
      if(!Number.isInteger(value) || value<spec.minimum || value>spec.maximum)fail()
      return value
    default:fail()
  }
}

export function validateDesign(raw) { return read(schema,raw,'design') }

const gestures = {
  spring:['Tap to dash','point','Tap anywhere to spring toward it. Chain dashes through prizes and dodge red enemies.'],
  orbit:['Tap to switch rings','tap','Tap or press Space to hop between the two orbits. Catch prizes and dodge red enemies.'],
  blaster:['Tap to fire','point','Tap to launch a shot toward a prize. Avoid hitting red enemies.'],
  glide:['Drag to steer','arrows','Drag sideways, tap a lane or use the arrow keys to catch prizes and dodge red enemies.'],
  hop:['Tap to fly','tap','Tap or press Space to flap upward. Glide down between taps and dodge red enemies.'],
  pulse:['Tap to burst','point','Tap to cast a ring. Sweep up prizes without touching red enemies.']
}
const plurals={cherry:'cherries',pearl:'pearls',acorn:'acorns',star:'stars',blossom:'blossoms',bell:'bells',gem:'gems',lantern:'lanterns'}
export function describeDesign(raw) {
  const d=validateDesign(raw)
  const [action,input,controls]=gestures[d.pilot]
  const {quota:q,goal,treasure}=d.stages[0]
  const what={
    gather:'Collect '+q+' '+plurals[treasure],
    rescue:'Rescue '+q+' little friends',
    survive:'Survive for '+(q+7)+' seconds',
    boss:'Collect '+q+' '+plurals[treasure]+' to blast the boss',
    relay:'Alternate '+plurals[treasure]+' and hearts for '+q+' catches'
  }[goal]
  const cover=schema.properties.world.enum.indexOf(d.world)
  const title=[d.word,d.hero,d.event].join(' ')
  const description=what+' in the first of '+d.stages.length+' stages. Dodge red enemies.'
  return {title,description,controls,category:['blaster','spring','pulse'].includes(d.pilot)?'Action':'Arcade',
    color:['#FFAE38','#31DABC','#AD82FF'][cover],action,input,cover}
}

function seedNumber(seed) {
  if(typeof seed==='number')return seed>>>0
  const text=String(seed)
  let h=2166136261
  for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619)
  return h>>>0
}
function generator(seed) {
  let n=seed
  return length=>{
    n=(n+0x9e3779b9)>>>0
    let y=Math.imul(n^(n>>>16),0x21f0aaad)
    y=Math.imul(y^(y>>>15),0x735a2d97)
    return Math.floor(((y^(y>>>15))>>>0)/4294967296*length)
  }
}
// Deterministic offline fixtures and creative directions for the real studio.
export function example(seed=0) {
  const n=seedNumber(seed)
  const choose=generator(n)
  const sample=(spec,skip)=>{
    const set=spec.enum.filter(v=>v!==skip)
    return set[choose(set.length)]
  }
  const p=schema.properties,f=act.properties
  const total=2+choose(2)
  const stages=[]
  for(let i=0;i<total;i++) {
    const prev=stages[i-1]
    stages.push({
      goal:sample(f.goal,prev?.goal),
      quota:4+i+choose(3),
      treasure:sample(f.treasure,prev?.treasure),
      enemy:sample(f.enemy,prev?.enemy),
      formation:sample(f.formation,prev?.formation),
      flight:sample(f.flight,prev?.flight),
      field:sample(f.field,prev?.field),
      speed:1+i+choose(3),
      danger:1+Math.min(i,choose(3))
    })
  }
  return validateDesign({
    word:sample(p.word),hero:sample(p.hero),event:sample(p.event),
    world:n<6?p.world.enum[n%3]:sample(p.world),light:sample(p.light),weather:sample(p.weather),
    pilot:p.pilot.enum[n%6],physics:sample(p.physics),ability:sample(p.ability),
    charge:2+choose(3),scoring:sample(p.scoring),sound:sample(p.sound),lives:3+choose(4),stages
  })
}
export function brief(seed=0,previous=null) {
  const d=example(seed), first=d.stages[0],last=d.stages.at(-1)
  if(previous) {
    // Choose from local vocabulary before making the single model request.
    // Keep the previous design and its title out of the request.
    const prior=validateDesign(previous)
    const choose=generator(seedNumber(seed)^0xf32ca19)
    for(const key of ['hero','world','pilot','ability']) {
      if(d[key]!==prior[key])continue
      const choices=schema.properties[key].enum.filter(value=>value!==prior[key])
      d[key]=choices[choose(choices.length)]
    }
    if(first.goal===prior.stages[0].goal) {
      const choices=act.properties.goal.enum.filter(value=>value!==first.goal && value!==d.stages[1].goal && value!==last.goal)
      first.goal=choices[choose(choices.length)]
    }
  }
  return 'Design a fresh, winnable portrait arcade game. Use the title tokens '+d.word+' / '+d.hero+' / '+d.event+
    ' with pilot '+d.pilot+' ('+gestures[d.pilot][0]+') and '+d.physics+' physics. Build a '+d.world+
    ' at '+d.light+' with '+d.weather+'. Give it '+d.ability+' every 2–4 catches. Create '+d.stages.length+
    ' short stages. Open with '+first.goal+', '+first.treasure+', '+first.formation+' and danger 1. End with '+
    last.goal+' and '+last.flight+' enemies. Vary fields, patterns, sounds and speed to fit the theme. '+
    'Start easy, keep at least 4 lives. Relay alternates treasure and hearts. Boss uses treasure as ammunition. '+
    'Survive lasts quota plus 7 seconds. Rescue builds a convoy. Avoid pairing maximum speed and danger.'
}
