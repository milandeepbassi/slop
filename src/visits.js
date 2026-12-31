import {useEffect,useLayoutEffect,useRef} from 'react'
import {api} from './api.js'

const enough=1000
const longest=3600

// Counts time up to now under the state the visit was last in.
function settle(visit) {
  const now=performance.now()
  if(visit.shown){
    visit.seen+=now-visit.mark
    if(visit.playing)visit.time+=now-visit.mark
  }
  visit.mark=now
}

function send(visit) {
  settle(visit)
  const seconds=Math.min(longest,Math.round(visit.time/1000))
  const played=!!visit.played && !visit.counted
  // A game swiped straight past was hardly seen.
  if(!visit.ready || (visit.sent ? !seconds && !played : visit.seen<enough && !played))return
  visit.sent=true
  visit.counted=visit.played
  visit.time=0
  // Stats are for the game's maker. Playing never waits for them.
  api('/games/'+visit.id+'/comments',{method:'POST',keepalive:true,data:{visit:{played,seconds}}}).catch(()=>{})
}

// Tells a player-made game's stats that it was seen, and how long it was
// played. shown means on screen and running. playing means a round is going.
export function useVisit(game,{shown,playing,hydrated}) {
  const current=useRef(null)
  const latest=useRef()
  latest.current=shown
  const last=useRef(game.id)
  const id=game.owner ? game.id : null
  useLayoutEffect(()=>{
    if(!id)return
    const visit=current.current={id,seen:0,time:0,mark:performance.now(),ready:false}
    // The catalog request sets the anonymous browser cookie.
    Promise.resolve(hydrated.current).then(()=>{visit.ready=true})
    return ()=>{
      send(visit)
      current.current=null
    }
  },[id,hydrated])
  useLayoutEffect(()=>{
    // Right after a swipe, playing still describes the game before.
    const round=playing && last.current===game.id
    last.current=game.id
    const visit=current.current
    if(!visit)return
    settle(visit)
    visit.shown=shown
    visit.playing=round
    if(shown && round)visit.played=true
  },[game.id,id,shown,playing])
  useEffect(()=>{
    // A phone can freeze or close a hidden page before anything else runs.
    const change=()=>{
      const visit=current.current
      if(!visit)return
      if(document.hidden)send(visit)
      else settle(visit)
      visit.shown=!document.hidden && latest.current
    }
    const close=()=>{if(current.current)send(current.current)}
    document.addEventListener('visibilitychange',change)
    window.addEventListener('pagehide',close)
    return ()=>{
      document.removeEventListener('visibilitychange',change)
      window.removeEventListener('pagehide',close)
    }
  },[])
}
