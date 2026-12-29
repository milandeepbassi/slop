import {validateDesign} from './design.mjs'
import {paintPoster} from './illustrations.mjs'
import {vectorContext} from './vector.mjs'

// A validated recipe fixes the character, scenery, first collectible and
// movement. The same recipe always draws the same illustration.
export function studioPoster(design,wide=false) {
  const checked=validateDesign(design)
  if (typeof wide!=='boolean') throw TypeError('Invalid poster format')
  const context=vectorContext(wide?1200:720,wide?630:1080)
  paintPoster(context,checked,wide)
  return context.svg()
}
