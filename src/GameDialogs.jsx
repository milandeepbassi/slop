import React, { useEffect, useState } from 'react'
import { Copy, Flag, Gamepad2, GitFork, Share2, Check, Trophy, Globe2, ChevronRight, Play } from 'lucide-react'
import { Cover, Creator, Dialog, ErrorNote, SiteCredit, Spinner } from './ui.jsx'
import { api, gameLink, copyText, post } from './api.js'
import { simpleNumber } from './model.js'
import { ChangeButtons, GenerationButton } from './Generation.jsx'
import {twoPlayer} from './matches.js'

// The original may be older than the feed, or hidden since the remix was made.
function RemixCredit({id,games,play}) {
  const listed=games.find(g=>g.id===id)
  const [found,setFound]=useState()
  const original=listed ?? found
  useEffect(()=>{
    if(listed)return
    let disposed=false
    api('/games/'+id).then(({game})=>{if(!disposed)setFound(game)},error=>{if(!disposed && error.status===404)setFound(null)})
    return ()=>{disposed=true}
  },[id,listed])
  if(original===undefined)return null
  if(!original)return <p className="subtle">Remixed from a game that’s no longer available.</p>
  return <button className="row-action" onClick={()=>play(original)}><GitFork size={17}/><span>Remixed from <b>{original.title}</b> by {original.creator}</span><ChevronRight size={16}/></button>
}

export default function GameDialogs({game,games,play,modal,close,open,best,notify,unavailable,budget}) {
  const [reason, setReason] = useState('Game won’t load')
  const [details, setDetails] = useState('')
  const [message, setMessage] = useState('')
  const [waiting, setWaiting] = useState(false)
  const [copied, setCopied] = useState(false)
  const [challenge, setChallenge] = useState(best > 0)
  const url = gameLink(game.id,challenge && best ? best : 0)
  const local = ['127.0.0.1','localhost','[::1]'].includes(location.hostname)
  const copyForX = challenge && best ? 'Can you beat ' + simpleNumber(best) + ' in ' + game.title + '?' : 'Play ' + game.title + ' on Slop'
  const compose = 'https://x.com/intent/tweet?' + new URLSearchParams({text:copyForX,url})
  const card = <div className="mini-game"><Cover game={game}/><div><strong>{game.title}</strong><Creator game={game}/></div></div>
  async function report(e) {
    e.preventDefault()
    setWaiting(true)
    setMessage('')
    try {
      const result = await post('/games/' + game.id + '/report',{reason,details})
      close()
      if (result.quarantined) unavailable(game.id,'Report sent. Game hidden for review.')
      else notify('Report sent for review')
    } catch (error) { setMessage(error.message) }
    finally { setWaiting(false) }
  }
  async function copy() {
    setMessage('')
    if (await copyText(url)) setCopied(true)
    else setMessage('Select the link and copy it manually.')
  }
  async function nativeShare() {
    try {
      await navigator.share({title:game.title + ' · Slop',text:challenge ? 'Can you beat ' + simpleNumber(best) + ' in ' + game.title + '?' : 'Play ' + game.title + ' on Slop',url})
    } catch (error) { if (error.name !== 'AbortError') await copy() }
  }
  if (modal === 'share') return <Dialog title="Share game" close={close}>
    <div className="sheet-body">
      {card}
      {best > 0 && <label className="challenge-choice">
        <Trophy size={20}/><span>Challenge a friend to beat <b>{simpleNumber(best)}</b></span>
        <input type="checkbox" checked={challenge} onChange={e => {setChallenge(e.target.checked);setCopied(false)}}/>
      </label>}
      <label className="field"><span>{challenge ? 'Challenge link' : 'Game link'}</span>
        <input value={url} readOnly onFocus={e => e.target.select()} onClick={e => e.target.select()}/>
      </label>
      {local && <p className="subtle">This link works on this computer while the local server is running.</p>}
      <ErrorNote message={message}/>
      <div className="footer-actions">
        {!local && <a className="secondary" href={compose} target="_blank" rel="noopener noreferrer" aria-label="Share on X" title="Share on X">
          <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M3 2.5h5.4L21 21.5h-5.4zM20.6 2.5l-7.2 8.2M3.4 21.6l7.2-8.2"/>
          </svg>Post</a>}
        {navigator.share && !local && <button className="secondary" onClick={nativeShare}><Share2 size={17}/> Share</button>}
        <button className="primary grow" onClick={copy}>{copied ? <><Check size={17}/>Copied</> : <><Copy size={17}/>Copy link</>}</button>
      </div>
    </div>
  </Dialog>
  if (modal === 'report') return <Dialog title="Report a game" close={close} back={() => open('info')} busy={waiting}>
    <form className="sheet-body" onSubmit={report}>
      {card}
      <label className="field"><span>What happened?</span>
        <select value={reason} onChange={e => setReason(e.target.value)}>
          {['Game won’t load','Broken controls','Doesn’t fit in portrait','Inappropriate content','Unsafe site or scam','Misleading link or spam','Rights or attribution','Other'].map(r => <option key={r}>{r}</option>)}
        </select>
      </label>
      <label className="field"><span>Details <em>Optional</em></span>
        <textarea value={details} onChange={e => setDetails(e.target.value)} placeholder="What should the reviewer know?" rows={3} maxLength={500}/>
      </label>
      <ErrorNote message={message}/>
      <button className="primary" disabled={waiting}>{waiting ? <Spinner/> : <Flag size={17}/>}Send report</button>
    </form>
  </Dialog>
  return <Dialog title="Game details" close={close}>
    <div className="sheet-body">
      {card}
      <p className="body-copy">{game.description}</p>
      <div className="instruction"><Gamepad2 size={20}/><div><strong>How to play</strong><p>{game.controls}</p></div></div>
      {game.source==='mix' && <p className="subtle">Generated on your device. Save or share it to play this exact challenge again.</p>}
      {game.source==='ai' && <p className="subtle">AI made this game. Save or share it to find it again.</p>}
      <div className="facts">{game.source!=='mix' && <span><Play size={15}/>{simpleNumber(game.playCount)} {game.playCount === 1 ? 'play' : 'plays'}</span>}
        {best != null && <span><Trophy size={15}/>Best {simpleNumber(best)}</span>}
      </div>
      {game.source === 'community' && <>
        <div className="instruction"><Globe2 size={20}/><div><strong>Creator’s website</strong>
          <p>{new URL(game.url).hostname}</p>
          <p>Swipe on the strip below the game. If it stays blank, asks for a password or offers a download, leave and report it.</p>
        </div></div>
      </>}
      {twoPlayer(game) && <button className="primary" onClick={()=>open('invite')}>Play with a friend</button>}
      <ChangeButtons {...{game,budget,open}}/>
      {game.remixOf && <RemixCredit key={game.remixOf} id={game.remixOf} {...{games,play}}/>}
      <button className="row-action" onClick={() => open('report')}><Flag size={17}/><span>Report game</span><ChevronRight size={16}/></button>
      <GenerationButton {...{budget,open}}/>
      <SiteCredit/>
    </div>
  </Dialog>
}
