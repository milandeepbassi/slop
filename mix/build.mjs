import {build as arc} from './arc.mjs'
import {build as castle} from './castle.mjs'
import {build as flora} from './flora.mjs'
import {build as glide} from './glide.mjs'
import {build as orbit} from './orbit.mjs'
import {build as pixel} from './pixel.mjs'
import {build as tide} from './tide.mjs'
import {build as vault} from './vault.mjs'
import {parseMix} from './index.mjs'
const builders = {glide, vault, pixel, tide, castle, arc, flora, orbit}
export function buildRecipe(id) {
  const spec = parseMix(id)
  if(!spec) throw new Error('Unknown mix')
  return builders[spec.family](spec.seed)
}
