import {api,post,read,write} from './api.js'

// The best score this browser has already sent, for each game. A changed AI
// game starts a new leaderboard, so its versions count separately.
const key=game=>game.version ? game.id+'@'+game.version : game.id
const path=game=>'/games/'+game.id+'/comments'
const sent=game=>read('ranked',{})[key(game)] || 0

async function send(game,score) {
  const board=await post(path(game),{score,...(game.version && {version:game.version})})
  const {[key(game)]:previous=0,...others}=read('ranked',{})
  const next=Object.entries({...others,[key(game)]:Math.max(previous,score)})
  write('ranked',Object.fromEntries(next.slice(-1000)))
  return board
}

// Resolves to null when the run can't improve this player's place.
export async function rankRun(game,score,hydrated) {
  if(score<=sent(game))return null
  await hydrated.current
  return send(game,score)
}

// Sending the score again is harmless. It adds a best from before there were
// leaderboards, and moves a guest's score to the username they just claimed.
export async function loadBoard(game,best,hydrated) {
  await hydrated.current
  const mine=Math.max(sent(game),game.source==='ai' ? 0 : best || 0)
  if(mine>0)return send(game,mine)
  return api(path(game)+'?scores=1'+(game.version ? '&version='+game.version : ''))
}
