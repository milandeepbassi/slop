import {FRAME_ATTRS,toFrame} from './Player.jsx'

const clean=value=>String(value).replace(/[^\S\n]+/g,' ').replace(/[^\P{C}\n]/gu,'').trim().slice(0,900)

// Plays a new game in a hidden frame, with the same limits as in the feed.
// Resolves with how it went. `score` is 3 for a clean run, 1 if errors were
// skipped and 0 if it stopped or showed nothing. Resolves with null when the test itself could not
// run here, for example without WebGL. That says nothing about the game.
export function playtest(recipe,{timeout=45000,signal}={}) {
  return new Promise(resolve=>{
    const frame=document.createElement('iframe')
    frame.title='Testing a new game'
    frame.tabIndex=-1
    frame.setAttribute('aria-hidden','true')
    frame.setAttribute('sandbox',FRAME_ATTRS.sandbox)
    frame.setAttribute('allow',FRAME_ATTRS.allow)
    frame.referrerPolicy=FRAME_ATTRS.referrerPolicy
    // It needs a real size to lay out and draw, but nobody should see it.
    frame.style.cssText='position:fixed;left:0;top:0;width:390px;height:760px;border:0;opacity:0;pointer-events:none;z-index:-1'
    const timer=setTimeout(()=>finish(null),timeout)
    function finish(result) {
      clearTimeout(timer)
      window.removeEventListener('message',hear)
      signal?.removeEventListener('abort',stop)
      frame.remove()
      resolve(result)
    }
    const stop=()=>finish(null)
    function hear({source,data}) {
      if(source!==frame.contentWindow || !data)return
      if(data.type==='slop:recipe')toFrame(frame,'build',{recipe})
      else if(data.type==='slop:ready')toFrame(frame,'test')
      else if(data.type==='slop:failed') {
        const error=clean(data.error)
        finish(/webgl|3D library/i.test(error) ? null : {score:0,report:'The game stopped before it could start: '+error})
      } else if(data.type==='slop:tested')
        finish({score:data.stopped || data.blank ? 0 : data.errors ? 1 : 3,report:clean(data.report) || 'No errors.'})
    }
    window.addEventListener('message',hear)
    signal?.addEventListener('abort',stop)
    frame.src='/games/studio/index.html'
    document.body.append(frame)
  })
}
