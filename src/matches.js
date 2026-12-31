import {read, write} from './api.js'

export const matchId = /^[a-f0-9]{32}$/
export const twoPlayer = g => g?.turns===true && !g.liteMode && (g.source==='ai'
  ? /^ai-[a-f0-9]{24}$/.test(g.id) && g.url==='/games/studio/index.html'
  : g.source==='seed' && /^[a-z][a-z0-9-]{0,79}$/.test(g.id) && g.url==='/games/'+g.id+'/index.html')
export const matchPath = (gameId,id) => '/g/'+gameId+'?match='+id
export const canMove = m => !!m?.seat && m.turn===m.seat && m.winner===null

// A browser has its own seat, even when a profile is logged in. Keep just
// the invitation and a summary here. The server owns the actual board.
export function recentMatches() {
  const list=read('matches',[])
  return Array.isArray(list) ? list.filter(m=>m && matchId.test(m.id) &&
    typeof m.gameId==='string' && m.expiresAt>Date.now()).slice(0,16) : []
}
export function rememberMatch(m) {
  if(!m?.seat || !matchId.test(m.id)) return
  const {id,gameId,expiresAt,updatedAt,turn,winner,seat,joined,searching}=m
  const rest=recentMatches().filter(last=>last.id!==id)
  write('matches',[{id,gameId,expiresAt,updatedAt,turn,winner,seat,joined,searching},...rest].slice(0,16))
}
export function matchLabel(m) {
  if(m.winner===0) return 'Draw'
  if(m.winner) return m.seat ? (m.winner===m.seat?'You won':'They won') : 'Player '+m.winner+' won'
  if(!m.seat)return m.joined?'Spectating':'You’re invited'
  if(canMove(m))return 'Your turn'
  return m.joined?'Their turn':m.searching?'Looking for an opponent':'Waiting for a friend'
}
