import { useCallback, useEffect, useRef } from 'react'
import { read, write } from './api.js'
import { learn, voteChange, worth } from './order.js'

const lookedAt = new Set()

// Learns which kinds of game somebody enjoys. It stays on their device: only a
// score for each category is kept, and none of it is sent anywhere.
export function useTaste(game, watching) {
  const visit = useRef(null)
  const teach = useCallback((category, amount) => {
    if (amount) write('taste',learn(read('taste',{}),category,amount))
  },[])
  const settle = useCallback(leaving => {
    const v = visit.current
    if (!v) return
    const now = performance.now()
    if (v.since != null) { v.ms += now-v.since;v.since = now }
    const value = worth({...v,seconds:v.ms/1000})
    // Closing Slop isn't a skip, and neither is swiping back past a game.
    if (value < 0 && (!leaving || lookedAt.has(v.id))) return
    teach(v.category,value-v.given)
    v.given = value
  },[teach])
  useEffect(() => {
    visit.current = {id:game?.id,category:game?.category,ms:0,since:null,played:false,rounds:0,given:0}
    return () => { settle(true);lookedAt.add(visit.current.id);visit.current = null }
  },[game?.id,settle])
  useEffect(() => {
    const change = () => {
      settle(false)
      if (visit.current) visit.current.since = watching && !document.hidden ? performance.now() : null
    }
    change()
    document.addEventListener('visibilitychange',change)
    window.addEventListener('pagehide',change)
    return () => {
      document.removeEventListener('visibilitychange',change)
      window.removeEventListener('pagehide',change)
    }
  },[game?.id,watching,settle])
  const played = useCallback(id => { if (visit.current?.id === id) visit.current.played = true },[])
  const finished = useCallback(id => { if (visit.current?.id === id) visit.current.rounds++ },[])
  const voted = useCallback((field, entry) => teach(entry?.category,voteChange(field,entry)),[teach])
  return {played,finished,voted}
}
