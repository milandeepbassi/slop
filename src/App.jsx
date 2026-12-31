import React, { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check } from 'lucide-react'
import {addShown, nextOpening, openingGame, savedOpening} from './order.js'
import { api, availableGames, loadCatalog, post, read, sessionId, write } from './api.js'
import { launchRoute, routeFrom, wasAway } from './model.js'
import { mixGame, parseMix } from '../mix/index.mjs'
import { useFeed } from './useFeed.js'
import { useTaste } from './taste.js'
import { Empty, FollowContext, OpenPlayer, Spinner, TopBar } from './ui.jsx'
import Feed from './Feed.jsx'
import Library from './Library.jsx'
import {useProfile} from './Profile.jsx'
import PlayerProfile from './PlayerProfile.jsx'
import GameDialogs from './GameDialogs.jsx'
import {useFollowing} from './useFollowing.js'
import {usePlayers} from './usePlayers.js'
import { useReactions } from './useReactions.js'
import Comments from './Comments.jsx'
import Leaderboard from './Leaderboard.jsx'
import { rankRun } from './scores.js'
import { setSound, startedByTap } from './sound.js'
import Submit from './Submit.jsx'
import {CreateDialog, GameReady, GenerationDialog, PromptDialog, useGeneration} from './Generation.jsx'
import {HomeScreenCard, HomeScreenSteps, standalone, useHomeScreen} from './HomeScreen.jsx'
import Match, {Invite, MatchCard} from './Match.jsx'
import {matchId, matchPath, rememberMatch, twoPlayer} from './matches.js'

const linked = routeFrom(location.pathname, location.search)
const initial = launchRoute(linked, navigator.standalone===true, read('left',0,true))
if(initial!==linked) history.replaceState({},'','/')
if(location.pathname==='/mix') history.replaceState({},'','/')
const initialPage = initial.modal ? 'feed' : initial.page
const getRoute = () => routeFrom(location.pathname, location.search)
const link = (page,id) => page === 'feed' ? (id ? '/g/' + id : '/') : '/' + page
const saved = savedOpening(read('next',null))
const bundled = availableGames({games:[...__SLOP_BUNDLED__,...(saved && !__SLOP_BUNDLED__.some(g=>g.id===saved.id) ? [saved] : [])]}).games.map(g=>({...g,source:'seed',likeCount:0,playCount:0,liked:false,saved:false}))
// Boot local games from the JS bundle. The API request only hydrates
// community entries and counts. It never has to delay the first frame.
const instant = initialPage==='feed' && !initial.missing && !initial.invite && (!initial.id || parseMix(initial.id) || bundled.some(g=>g.id===initial.id))

const visits=read('openings',[])
const home = instant && !initial.id && !initial.modal
const shownBefore = [].concat(read('shown',[]))
const start = home ? bundled.find(g=>g.id===saved?.id)?.id || openingGame(bundled,visits,read('recents',[])) : initial.id || bundled[0]?.id

export default function App() {
  const [games, setGames] = useState(instant ? bundled : [])
  const [current, setCurrent] = useState(start)
  const selected = useRef(current)
  selected.current=current
  const [page, setPage] = useState(initialPage)
  const [player, setPlayer] = useState(initial.player)
  const [modal, setModal] = useState(initial.modal)
  const [readyGame,setReadyGame] = useState(null)
  const [change,setChange] = useState(null)
  const promptVisible=useRef(false)
  promptVisible.current=modal==='prompt'
  const [shareScore, setShareScore] = useState(null)
  const [rank, setRank] = useState(null)
  const [target, setTarget] = useState(initial.target)
  const [invite,setInvite]=useState({id:initial.invite,gameId:initial.id})
  const [muted, setMuted] = useState(() => read('muted',true) !== false)
  const [loading, setLoading] = useState(!instant)
  const [failure, setFailure] = useState('')
  const [recents, setRecents] = useState(() => read('recents',[]))
  const [bests, setBests] = useState(() => read('bests',{}))
  const [notice, setNotice] = useState(null)
  const [submitted, setSubmitted] = useState(0)
  const [seedDraft, setSeedDraft] = useState(null)
  const [libraryMode, setLibraryMode] = useState('recent')
  const played = useRef(new Set(read('played',[],true)))
  const pending = useRef(new Set())
  const updated = useRef(new Map())
  const epoch = useRef(0)
  const hydrated = useRef(null)
  const lastLoaded = useRef(0)
  const first = useRef(!instant)
  const noticeTimer = useRef()
  const notify = useCallback((text, icon = Check) => {
    clearTimeout(noticeTimer.current)
    setNotice({ text, icon })
    noticeTimer.current = setTimeout(() => setNotice(null),2500)
  },[])
  const players=usePlayers(hydrated)
  const follow=useFollowing(notify)
  // Already looking at that match, so there's no news to give.
  useEffect(()=>{if(players.found && players.found.id===invite.id)players.clearFound()},[players.found,players.clearFound,invite.id])
  const {mixState,toggle:reactTo,onComments}=useReactions({current,setGames,updated,pending,hydrated,notify})
  const game = mixGame(current,mixState[current]) || games.find(x => x.id === current) || games[0]
  const taste = useTaste(game,page==='feed' && !modal)
  const feed = useFeed(games,game?.id,recents,mixState,shownBefore)
  const extra = page==='me' || page==='saved' ? Array.from(new Set([...Object.keys(mixState),...recents]))
    .map(id=>mixGame(id,mixState[id])).filter(Boolean) : []
  const load = useCallback(async (silent = false) => {
    if (!silent) { setLoading(true); setFailure('') }
    const batch = ++epoch.current
    const revisions = new Map(updated.current)
    try {
      const result = await loadCatalog()
      if (!Array.isArray(result.games)) throw new Error('Couldn’t load this feed.')
      // Older generated games leave the recent feed but keep their permalinks.
      const id=selected.current
      if(/^ai-[a-f0-9]{24}$/.test(id) && !result.games.some(g=>g.id===id)) {
        try {
          const {game}=await api('/games/'+id)
          if(game?.id===id && game.source==='ai') result.games.push(game)
        } catch(error) { if(error.status!==404) throw error }
      }
      if (batch !== epoch.current) return result.games
      lastLoaded.current = Date.now()
      setGames(existing => result.games.map(entry =>
        pending.current.has(entry.id+':saved') || pending.current.has(entry.id+':vote') ||
        revisions.get(entry.id) !== updated.current.get(entry.id)
          ? existing.find(g => g.id === entry.id) || entry : entry))
      if (first.current) {
        const broken = initial.missing || (initial.id && !result.games.some(x => x.id === initial.id))
        if (broken) {
          setInvite({})
          notify(result.unsupported?.includes(initial.id)
            ? 'This game needs WebGL 2. Try the other games in the feed.'
            : 'That game is unavailable. Showing the feed.', AlertTriangle)
          history.replaceState({}, '', '/')
          setTarget(0)
        }
        setCurrent(broken || !initial.id ? result.games[0]?.id : initial.id)
        first.current = false
      }
      return result.games
    } catch (e) {
      if (!silent && !initial.id) {
        setGames(bundled)
        notify('Community games are offline. The arcade is still open.',AlertTriangle)
      } else if (!silent) setFailure(e.message)
      return null
    } finally { if (!silent) setLoading(false) }
  },[notify])
  const generation=useGeneration(load)
  const {budget}=generation
  useEffect(()=>{
    if(generation.error && !promptVisible.current)notify(generation.error,AlertTriangle)
  },[generation.error,notify])
  const unavailable = useCallback((id,message) => {
    epoch.current++
    setGames(items => items.filter(item=>item.id!==id))
    setModal(null)
    notify(message || 'That game is no longer available.', AlertTriangle)
  },[notify])
  useEffect(() => {
    if(home && bundled.some(g=>g.opening && g.id===start)){
      const previous=Array.isArray(visits)?visits:[]
      write('openings',[start,...previous.filter(id=>id!==start)].slice(0,20))
    }
    hydrated.current = load(instant)
    const update = () => {
      if (!document.hidden && Date.now() - lastLoaded.current > 30000) load(true)
    }
    const profileChanged = () => load(true)
    window.addEventListener('slop:profile',profileChanged)
    document.addEventListener('visibilitychange',update)
    window.addEventListener('online',update)
    return () => {
      clearTimeout(noticeTimer.current)
      window.removeEventListener('slop:profile',profileChanged)
      document.removeEventListener('visibilitychange',update)
      window.removeEventListener('online',update)
    }
  },[load])
  useEffect(() => {
    const pop = () => {
      const route = getRoute()
      // Back from a profile returns to the comments or leaderboard it was opened from.
      setModal(route.modal || history.state?.sheet || null)
      setPage(route.page)
      setPlayer(route.player)
      setTarget(route.target)
      setInvite({id:route.invite,gameId:route.id})
      if (route.id) setCurrent(route.id)
    }
    addEventListener('popstate',pop)
    return () => removeEventListener('popstate',pop)
  },[])
  useEffect(() => {
    const title = modal === 'submit' ? 'Submit a game' : page === 'feed' ? game?.title : {explore:'Explore', saved:'Saved', me:'Your profile', player:'@'+player}[page]
    document.title = title ? title + ' · Slop' : 'Slop · Instant games'
  },[game?.title,page,modal,player])
  useEffect(() => {
    if (!current || !games.length || parseMix(current) || games.some(x=>x.id===current)) return
    setCurrent(games[0].id)
    setTarget(0)
    if (page === 'feed' && !modal) history.replaceState({},'', '/')
  },[current, games, page, modal])

  const nextUp = useRef(start===saved?.id ? null : saved?.id)
  useEffect(() => {
    if (page !== 'feed' || !game) return
    const shown = addShown(read('shown',[]),game.id)
    write('shown',shown)
    if (nextUp.current && nextUp.current !== game.id) return
    // The page starts with only a few games. Wait for the rest of them.
    const next = games.some(g=>g.id.startsWith('fest-') && !g.opening) ? nextOpening(games,shown,Math.random,read('taste',null)) : null
    nextUp.current = next?.id
    write('next',next)
  },[game?.id,games,page])

  const move = useCallback(id => {
    if (!id) return
    setReadyGame(ready=>ready?.game.id===id ? null : ready)
    setCurrent(id)
    setInvite({})
    setModal(null)
    setTarget(0)
    setPage('feed')
    setNotice(null)
    if (location.pathname === '/' || location.pathname.startsWith('/g/')) history.replaceState({},'',link('feed',id))
    else history.pushState({},'',link('feed',id))
  },[])
  // Phones keep a Home Screen app asleep instead of closing it, so coming back
  // much later moves on to the next game. The last one is a swipe back.
  const upNext = useRef(null)
  upNext.current = page==='feed' && !modal && !invite.id && !target ? feed[feed.findIndex(g=>g.id===game?.id)+1]?.id : null
  useEffect(() => {
    const leave = () => write('left',Date.now(),true)
    const change = () => {
      if (document.hidden) leave()
      else if (standalone && wasAway(read('left',Date.now(),true))) move(upNext.current)
    }
    document.addEventListener('visibilitychange',change)
    window.addEventListener('pagehide',leave)
    return () => {
      document.removeEventListener('visibilitychange',change)
      window.removeEventListener('pagehide',leave)
    }
  },[move])
  function visitMatch(gameId,id,created) {
    if(!matchId.test(id)||!games.some(g=>g.id===gameId && twoPlayer(g)))return
    if(created)rememberMatch(created)
    history.pushState({friend:true},'',matchPath(gameId,id))
    setPage('feed')
    setModal(null)
    setNotice(null)
    setCurrent(gameId)
    setTarget(0)
    setInvite({id,gameId,created})
  }
  // Somebody else may take the offered seat first. Then this opens a new search.
  async function acceptMatch(gameId) {
    try {
      const {match}=await post('/matches',{gameId,search:true})
      players.accepted(gameId)
      visitMatch(gameId,match.id,match)
    } catch(e) { notify(e.message,AlertTriangle) }
  }
  function leaveMatch(){
    if(history.state?.friend)history.back()
    else move(game.id)
  }
  async function generate(idea,changing,style) {
    const made=await generation.requestGame(idea,changing,style)
    if(made)arrive(made.game,changing,made.watched)
  }
  function arrive(entry,changing,watched) {
    // A catalog request started before publication may still be in flight.
    epoch.current++
    setGames(old=>{
      // A changed game keeps its place in the feed.
      if(changing && changing.kind!=='remix' && old.some(g=>g.id===entry.id))return old.map(g=>g.id===entry.id ? entry : g)
      const next=old.filter(g=>g.id!==entry.id)
      const firstAI=next.findIndex(g=>g.source==='ai')
      next.splice(firstAI<0?next.length:firstAI,0,entry)
      return next
    })
    // Somebody who is typing their next idea should not lose it.
    if(promptVisible.current && watched)move(entry.id)
    else setReadyGame({game:entry,kind:changing?.kind})
  }
  const resuming=useRef(false)
  const {profile}=useProfile(),canMake=!!budget?.prompts
  useEffect(()=>{
    if(!profile || !canMake || loading || resuming.current)return
    resuming.current=true
    generation.resume(made=>arrive(made.game,made,made.watched))
  },[profile,canMake,loading])
  function navigate(next, mode) {
    setModal(null)
    setNotice(null)
    setLibraryMode(mode || 'recent')
    if (next !== page) {
      history.pushState({},'',link(next,game?.id) + (target && next === 'feed' ? '?beat=' + target : ''))
      setPage(next)
      if (next !== 'feed') load(true)
    }
  }
  function openPlayer(name) {
    if (page === 'player' && name === player) return
    if (modal) history.replaceState({...history.state,sheet:modal},'')
    history.pushState({player:true},'','/explore?player='+name)
    setPlayer(name)
    setPage('player')
    setModal(null)
    setNotice(null)
  }
  function leavePlayer() {
    if (history.state?.player) history.back()
    else navigate('explore')
  }
  function submit(draft) {
    setSeedDraft(draft?.url ? draft : null)
    setModal('submit')
    setNotice(null)
    if (location.pathname !== '/submit') history.pushState({ overlay:true },'', '/submit')
  }
  function closeModal() {
    if (location.pathname === '/submit') {
      if (history.state?.overlay) { history.back(); return }
      history.replaceState({},'',link(page,game?.id))
    }
    if (history.state?.sheet) history.replaceState({...history.state,sheet:undefined},'')
    setModal(null)
  }
  function seeSubmissions() {
    setLibraryMode('submissions')
    setSubmitted(n => n+1)
    setPage('me')
    setModal(null)
    history.replaceState({},'','/me')
  }
  useEffect(() => setSound(!muted),[muted])
  function changeSound() {
    if (!muted && startedByTap()) {setSound(true);return}
    write('muted',!muted)
    // Open it during the tap, before the games hear that sound is on.
    setSound(muted)
    setMuted(!muted)
  }
  const recordPlay = useCallback(id => {
    taste.played(id)
    setRecents(old => {
      if (old[0] === id) return old
      const next = [id,...old.filter(i => i !== id)].slice(0,50)
      write('recents', next)
      return next
    })
    if (parseMix(id) || played.current.has(id)) return
    played.current.add(id)
    Promise.resolve(hydrated.current).then(()=>post('/games/' + id + '/play',{sessionId})).then(({ game:playedGame }) => {
      write('played',[...played.current],true)
      updated.current.set(id,(updated.current.get(id)||0)+1)
      setGames(old => old.map(item => item.id === id ? {...item,playCount:playedGame.playCount} : item))
    }).catch(() => { played.current.delete(id) })
  },[])
  const score = useCallback((id, value) => {
    if (!Number.isSafeInteger(value) || value < 0 || value >= 1e12) return
    taste.finished(id)
    setBests(old => {
      if ((old[id] ?? -1) >= value) return old
      const next = {...old}
      delete next[id]
      next[id]=value
      if(Object.keys(next).length>1000) delete next[Object.keys(next).find(key=>parseMix(key))]
      write('bests',next)
      return next
    })
  },[])
  const rankGame = useCallback((entry, value) => {
    if (!(value > 0)) return
    // Playing never waits for the leaderboard. A missed score is sent again
    // with the next better run, or when the player opens the board.
    rankRun(entry,value,hydrated).then(board => {
      if (board?.mine) setRank({id:entry.id,version:entry.version,place:board.mine.rank})
    }).catch(() => {})
  },[])
  const toggle = (field,entry=game) => { taste.voted(field,entry);reactTo(field,entry) }
  const open = (name,run) => {
    setShareScore(name === 'share' && Number.isSafeInteger(run) && run > 0 ? run : null)
    const changing=name==='improve' || name==='remix'
    setChange(changing ? {kind:name,game,idea:typeof run==='string' ? run : ''} : null)
    setModal(changing ? 'prompt' : name)
  }
  // A profile or a remix credit can lead to a game that has left the feed.
  const keep = entry => setGames(old=>old.some(g=>g.id===entry.id) ? old : [...old,entry])
  function play(entry) {
    keep(entry)
    move(entry.id)
  }
  const prompt=budget?.prompts || generation.creating.length ? ()=>open('prompt') : null
  // Without AI generation there's only one way to add a game.
  const create=budget===null ? null : ()=>open('create')
  const homeScreen=useHomeScreen(open)
  const twoPlayers=id=>games.find(g=>g.id===id && twoPlayer(g))
  const foundGame=players.found && players.found.id!==invite.id && twoPlayers(players.found.gameId)
  const waitingGame=!homeScreen.playing && players.waiting.map(w=>twoPlayers(w.gameId)).find(Boolean)
  const matchCard=foundGame ? <MatchCard key={players.found.id} game={foundGame} found dismiss={players.clearFound}
    accept={()=>{players.clearFound();visitMatch(foundGame.id,players.found.id)}}/> :
    waitingGame && !invite.id && page==='feed' ? <MatchCard key={waitingGame.id} game={waitingGame} dismiss={players.decline} accept={()=>acceptMatch(waitingGame.id)}/> : null
  const NoticeIcon = notice?.icon
  const inviteDialog=game && modal==='invite' && twoPlayer(game) &&
    <Invite {...{game,hydrated,visitMatch}} close={closeModal}/>
  if(page==='feed' && !loading && !failure && invite.id && game?.id===invite.gameId && twoPlayer(game))return <>
    <Match key={invite.id} {...{game,hydrated,muted,changeSound,recordPlay}} id={invite.id} created={invite.created}
      back={leaveMatch} again={()=>open('invite')} dialog={!!modal}/>
    {inviteDialog}
    {!modal && matchCard}
  </>
  return <OpenPlayer value={openPlayer}><FollowContext value={follow}>
    <TopBar page={page} change={navigate} submit={() => submit()} create={create} online={players.online} fresh={follow.fresh}/>
    {loading ? <main className="startup"><Spinner label="Loading the feed"/></main>
    : failure ? <main className="startup"><Empty title="The feed didn’t load" copy={failure} action="Try again" onAction={() => load()} icon={AlertTriangle}/></main>
    : <>
      {game && <Feed games={feed} {...{hydrated,game,move,muted,changeSound,score,rankGame,toggle,target,navigate,unavailable,notify,open,budget}} best={bests[game.id]} online={players.online}
        rank={rank?.id===game.id && rank.version===game.version ? rank.place : 0} swiped={homeScreen.swiped} recordPlay={id=>{recordPlay(id);homeScreen.played()}}
        visible={page === 'feed'} blocked={!!modal || page !== 'feed'} />}
      {!game && page === 'feed' && <main className="startup"><Empty title="It’s quiet here" copy="Be the first to submit a game." action="Submit game" onAction={submit}/></main>}
      {page === 'player' && <PlayerProfile key={player} {...{games,bests,play,navigate}} username={player} back={leavePlayer}
        toggle={(field,entry)=>{keep(entry);toggle(field,entry)}}/>}
      {page !== 'feed' && page !== 'player' && <Library key={page + submitted} games={extra.length?[...games,...extra]:games} {...{page,recents,bests,move,toggle,navigate,submit,load,notify,prompt,visitMatch,hydrated,keep}} creating={generation.creating} initialMode={libraryMode}/>}
    </>}
    {modal === 'submit' && <Submit close={closeModal} status={seeSubmissions} draft={seedDraft}/>}
    {game && modal === 'comments' && <Comments key={game.id} {...{game,hydrated,onComments}} close={closeModal}/>}
    {game && modal === 'leaderboard' && <Leaderboard key={game.id} {...{game,hydrated}} best={bests[game.id]} close={closeModal}/>}
    {modal === 'create' && <CreateDialog {...{budget,prompt,open}} submit={()=>submit()} close={closeModal}/>}
    {modal === 'homescreen' && <HomeScreenSteps close={closeModal}/>}
    {modal === 'budget' && <GenerationDialog {...{budget,prompt}} close={closeModal}/>}
    {modal === 'prompt' && <PromptDialog {...{generation,generate,change}} close={closeModal}/>}
    {inviteDialog}
    {game && modal && !['submit','create','leaderboard','homescreen','comments','budget','prompt','invite'].includes(modal) && <GameDialogs key={modal} {...{game,games,play,modal,notify,unavailable,open,budget}} best={modal==='share' && shareScore!=null ? shareScore : bests[game.id]} close={closeModal}/>}
    {readyGame && !modal && !notice && games.some(g=>g.id===readyGame.game.id) &&
      <GameReady {...readyGame} play={move} dismiss={()=>setReadyGame(null)}/>}
    {!modal && !notice && !readyGame && matchCard}
    {homeScreen.asking && game && page==='feed' && !modal && !notice && !readyGame && !matchCard && <HomeScreenCard {...homeScreen}/>}
    {notice && !modal && <div className="toast" role="status"><NoticeIcon size={18}/>{notice.text}</div>}
  </FollowContext></OpenPlayer>
}
