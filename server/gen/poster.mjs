import {validateDesign} from './design.mjs'
import {paintPoster} from './illustrations.mjs'
import {vectorContext} from './vector.mjs'
import {craftPoster,isCrafted} from './craft.mjs'

// A validated recipe fixes the character, scenery, first collectible and
// movement. The same recipe always draws the same illustration.
export function studioPoster(design,wide=false) {
  if (typeof wide!=='boolean') throw TypeError('Invalid poster format')
  if (isCrafted(design)) return craftPoster(design,wide)
  const checked=validateDesign(design)
  const context=vectorContext(wide?1200:720,wide?630:1080)
  paintPoster(context,checked,wide)
  return context.svg()
}
