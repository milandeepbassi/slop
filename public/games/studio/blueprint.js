const StudioPolicy = (()=>{
'use strict'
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
const schema = immutable(record({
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

function validateDesign(raw) { return read(schema,raw,'design') }

const gestures = {
  spring:['Tap to dash','point','Tap anywhere to spring toward it. Chain dashes through prizes and dodge red enemies.'],
  orbit:['Tap to switch rings','tap','Tap or press Space to hop between the two orbits. Catch prizes and dodge red enemies.'],
  blaster:['Tap to fire','point','Tap to launch a shot toward a prize. Avoid hitting red enemies.'],
  glide:['Drag to steer','arrows','Drag sideways, tap a lane or use the arrow keys to catch prizes and dodge red enemies.'],
  hop:['Tap to fly','tap','Tap or press Space to flap upward. Glide down between taps and dodge red enemies.'],
  pulse:['Tap to burst','point','Tap to cast a ring. Sweep up prizes without touching red enemies.']
}
const plurals={cherry:'cherries',pearl:'pearls',acorn:'acorns',star:'stars',blossom:'blossoms',bell:'bells',gem:'gems',lantern:'lanterns'}
function describeDesign(raw) {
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

return {validateDesign,describeDesign}
})()
