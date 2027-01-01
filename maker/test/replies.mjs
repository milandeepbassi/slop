import {tarot3d} from '../../quality/fixtures/crafted.mjs'

// The first version uses a helper that does not exist, as a model might.
const broken='S.sparkle();'
export const plan={title:'Velvet Tarot',pitch:'A quiet fortune in a candle-lit tent.',first:'Three cards to draw and read.',
  steps:[{name:'A darker sky',goal:'Make the sky darker.'},{name:'A broken step',goal:'This one always fails.'},{name:'Warmer cards',goal:'Give the cards a warmer face.'}]}
const {code,...details}=tarot3d
const change=(edits,said='It is a little different now.')=>({...details,cover:[],edits,code:'',said})
export function replyTo(text,schema) {
  if(text.includes('over the limit'))throw Error('usageLimitExceeded')
  if(schema.properties.steps)return plan
  // What kind of game it will be.
  if(schema.properties.size)return text.includes('quiet room') ? {size:'full',screens:'desktop',said:'I’ll build this for computers, with a mouse and keyboard. Tell me if you want it on phones too.'}
    : {size:text.includes('deep') ? 'big' : 'quick',screens:'both',said:'This suits one hand, so I’ll make it for phones and computers.'}
  if(schema.properties.outgrows && text.split('Do this now:').at(-1).includes('with my mouse'))return {...change([],'That needs more room, so I’m building it again for computers.'),outgrows:true}
  if(!schema.properties.edits)return {...tarot3d,code:code.replace('deck = S.shuffle(DECK);',broken+' deck = S.shuffle(DECK);'),said:'Draw three cards and read them.'}
  if(text.includes('was rejected before anyone') && text.includes(broken))return change([{find:broken+' ',replace:''}])
  if(text.includes('This one always fails') || text.includes('nowhere(')) return change([{find:'function start() {',replace:'function start() { nowhere();'}])
  if(text.includes('darker'))return change([{find:"S.sky('#0e0826'",replace:"S.sky('#07041a'"}])
  if(text.includes('warmer'))return change([{find:"fill: '#f8ecd2'",replace:"fill: '#ffe2b0'"}])
  if(text.includes('gold table'))return change([{find:"'#5c2f8f', { y: -0.27",replace:"'#c79232', { y: -0.27"}],'The table is gold now.')
  return change([{find:'const SPOTS',replace:'\nconst SPOTS'}])
}

// A full game, built with the app's tools as Codex would: a turning shape in a lit room, with a HUD.
const main=(colour,extra='')=>`import * as THREE from '../lib/three.js'
import {speed} from './speed.js'
const renderer=new THREE.WebGLRenderer({antialias:true}),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(60,1,.1,100)
document.body.append(renderer.domElement)
scene.background=new THREE.Color('${colour}')
const sky=await new THREE.TextureLoader().loadAsync('art/panel.jpg')
const shape=new THREE.Mesh(new THREE.TorusKnotGeometry(1,.35,96,16),new THREE.MeshStandardMaterial({map:sky,color:'#ffd27a'}))
scene.add(shape,new THREE.HemisphereLight('#ffffff','#223344',3))
camera.position.z=5
const size=()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()}
addEventListener('resize',size)
size()
const kept=await Slop.load() ?? {turns:0},hud=document.getElementById('hud'),down=new Set()
addEventListener('keydown',event=>down.add(event.code))
addEventListener('keyup',event=>down.delete(event.code))
renderer.domElement.addEventListener('click',()=>{kept.turns++;Slop.save(kept);Slop.score(kept.turns)})
window.test={turns:()=>kept.turns}
let last=0
function frame(now) {
  const step=Math.min(.05,(now-last)/1000)
  last=now
  shape.rotation.y+=step*speed*(down.has('KeyD') ? 4 : 1)
  hud.textContent='Turns '+kept.turns
  renderer.render(scene,camera)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
${extra}
Slop.ready()
`
// A 2 by 2 picture.
export const png='iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAE0lEQVR4nGP4f6GqIcGAAYiBLAAwlgaz3hJlpwAAAABJRU5ErkJggg=='
// `draw` makes a picture. An AI that can't make any leaves it out and asks the other one.
export async function fullWork(text,use,draw) {
  const said=answer=>(answer.contentItems ?? answer.content)[0].text,about={title:'Knot Works',description:'Turn a golden knot in a quiet room.',controls:'Hold D to turn it faster, click to count',category:'Puzzle',accent:'#ffd27a'}
  // A long run gives the player something to play before it is done.
  const long=text.split('Do this now:').at(-1).includes('in one long run')
  if(text.split('Do this now:').at(-1).includes('This one always fails')) {
    await use('edit_file',{path:'src/main.js',find:'Slop.ready()',replace:'nowhere()'})
    return 'Broken.'
  }
  const goal=text.split('Do this now:').at(-1)
  if(goal.includes('why is it'))return 'It is a knot because you asked for one.'
  await use('describe_game',{...about,screens:goal.includes('phones too') ? 'both' : 'desktop'})
  if(!said(await use('list_files',{})).includes('src/main.js')) {
    if(draw)draw(png)
    else await use('delegate',{task:'Make a picture of a warm panel.'})
    await use('place_picture',{from:'new/picture-1.png',to:'art/panel.jpg',width:64})
    const page=said(await use('read_file',{path:'index.html'}))
    await use('write_file',{path:'index.html',text:page.replace('<body>','<body>\n  <p id="hud" style="position:fixed;left:24px;top:8px;font-size:28px">Turns</p>')})
    await use('write_file',{path:'src/speed.js',text:'export const speed=1.5\n'})
    await use('write_file',{path:'src/main.js',text:main('#204060')})
    await use('write_file',{path:'notes.md',text:'A knot that turns.\n'})
  } else await use('edit_file',{path:'src/main.js',find:said(await use('read_file',{path:'src/main.js'})).match(/Color\('#\w+'\)/)[0],replace:"Color('#"+String(Date.now()).slice(-6)+"')"})
  const report=said(await use('play',{steps:[{do:'click'},{do:'key',key:'KeyD',ms:300},{do:'run',code:'test.turns()'},{do:'picture'}]}))
  if(!report.startsWith('No errors') || !report.includes('run gave: 1') || !(report.includes('.jpg') || report.includes('pictures are in order')))console.error('[fake codex] '+report)
  if(text.includes('share it early')) {
    await use('share_version',{said:'You can turn the knot already.'})
    return 'That is the first version.'
  }
  if(long) {
    await use('share_version',{said:'You can turn the knot already.'})
    await use('edit_file',{path:'src/speed.js',find:'1.5',replace:'1.8'})
  }
  return 'The knot turns. Hold **D** to make it faster.'
}
