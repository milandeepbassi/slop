import {describe as arc} from './arc.mjs'
import {describe as castle} from './castle.mjs'
import {describe as flora} from './flora.mjs'
import {describe as glide} from './glide.mjs'
import {describe as orbit} from './orbit.mjs'
import {describe as pixel} from './pixel.mjs'
import {describe as tide} from './tide.mjs'
import {describe as vault} from './vault.mjs'

const descriptions = {glide, vault, pixel, tide, castle, arc, flora, orbit}
export const families = Object.keys(descriptions)
export const canMix = true
const slug = /^mix-([a-z]+)-([0-9a-f]{8})$/
export function parseMix(id) {
  const match = typeof id==='string' && slug.exec(id)
  if(!match || !Object.hasOwn(descriptions,match[1])) return null
  return {family:match[1],seed:parseInt(match[2],16)}
}
export function mixID(family,seed) {
  if(!families.includes(family)) throw Error('Unknown generator')
  return 'mix-'+family+'-'+(seed>>>0).toString(16).padStart(8,'0')
}
export function newMix() {
  const [family,seed] = crypto.getRandomValues(new Uint32Array(2))
  return mixID(families[family%families.length],seed)
}
export function mixGame(id, state) {
  const spec = parseMix(id)
  if(!spec) return null
  const values = descriptions[spec.family](spec.seed)
  const root = '/games/mix-'+spec.family+'/'
  return {...values,id,creator:'Slop Mix',source:'mix',url:root+'index.html',
    art:root+'cover'+values.cover+'.webp',shareArt:root+'share'+values.cover+'.jpg',
    liked:!!state?.liked,saved:!!state?.saved,likeCount:state?.likeCount||0,playCount:0,
    vote:state?.vote ?? (state?.liked ? 1 : 0),dislikeCount:state?.dislikeCount||0,commentCount:state?.commentCount||0}
}
