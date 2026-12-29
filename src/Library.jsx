import React, { useEffect, useMemo, useState } from 'react'
import { Bookmark, ChevronRight, Copy, ThumbsUp, History, Inbox, Play, Plus, RefreshCw, Search, Trophy, X } from 'lucide-react'
import { Avatar, Cover, Empty, ErrorNote, SiteCredit, Spinner } from './ui.jsx'
import { copyText, post, read, write } from './api.js'
import { searchGames, simpleNumber } from './model.js'
import { newMix, canMix } from '../mix/index.mjs'
import { Dices } from 'lucide-react'

export function storeReceipt(receipt, submission) {
  const others = read('receipts',[]).filter(r => r.receipt !== receipt)
  return write('receipts',[{receipt,submission},...others].slice(0,30))
}
function SubmissionList({submit,move,load,notify}) {
  const [items, setItems] = useState(() => read('receipts',[]))
  const [receipt, setReceipt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState('')
  async function refresh(event) {
    event?.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const code = event?.type === 'submit' && receipt.trim()
      if (code) {
        const {submission} = await post('/submissions/status',{receipt:code})
        storeReceipt(code,submission)
        setSelected(code)
        setReceipt('')
        setItems(old => [{receipt:code,submission},...old.filter(i => i.receipt !== code)])
      } else {
        const next = await Promise.all(items.map(async item => {
          try {
            const result = await post('/submissions/status',{receipt:item.receipt})
            return {receipt:item.receipt, submission:result.submission}
          } catch { return {...item,stale:true} }
        }))
        setItems(next)
        write('receipts',next)
      }
      await load(true)
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  useEffect(() => { if (items.length) refresh() },[])
  return <div className="submissions">
    <form onSubmit={refresh} className="receipt-form">
      <input placeholder="Paste a private receipt code" aria-label="Receipt code" maxLength={80} value={receipt} onChange={e => setReceipt(e.target.value)}/>
      <button disabled={busy || !receipt.trim()} className="secondary">Check status</button>
    </form>
    <ErrorNote message={error}/>
    {!!items.length && <div className="receipt-tools">
      <span>On this device</span><button disabled={busy} className="text-link" onClick={refresh}>{busy ? <Spinner/> : <RefreshCw size={15}/>} Refresh</button>
    </div>}
    {!items.length && <Empty icon={Inbox} title="No games submitted yet" copy="Have a portrait game online? Add your link and try it in the player." action="Submit a game" onAction={submit}/>}
    {items.map(({receipt:code,submission:s,stale}) => <div key={code} className="receipt-row">
      <button className="receipt-heading" onClick={() => setSelected(selected === code ? '' : code)} aria-expanded={selected===code}>
        <span><strong>{s.title}</strong><small>{new Date(s.createdAt).toLocaleDateString()}</small></span>
        <span className={'status ' + s.status}>{stale ? 'Last known · ' : ''}{s.status === 'pending' ? 'In review' : s.status}</span>
        <ChevronRight size={18}/>
      </button>
      {selected === code && <div className="receipt-detail">
        <p>{s.url}</p>
        {stale && <p>We couldn’t refresh this receipt. Try again later.</p>}
        {s.note && <p><b>Review note</b> {s.note}</p>}
        <p className="private-code">{code}</p>
        <div className="footer-actions">
          <button className="secondary" onClick={async () => notify(await copyText(code) ? 'Private receipt copied' : 'Select the receipt to copy it')}><Copy size={16}/> Copy receipt</button>
          {s.status === 'approved' && !stale && <button className="primary" onClick={async () => {
            const all = await load(true)
            if (all?.some(g => g.id === s.id)) move(s.id)
            else notify('This game isn’t available right now')
          }}><Play size={15} fill="currentColor"/> Play game</button>}
          {s.status === 'rejected' && <button className="primary" onClick={() => submit(s)}>Revise game</button>}
        </div>
      </div>}
    </div>)}
  </div>
}

function Tiles({games,bests,move,toggle}) {
  return <div className="tiles">
    {games.map(g => <article className="tile" key={g.id}>
      <button className="open-tile" aria-label={'Play ' + g.title} onClick={() => move(g.id)}>
        <Cover game={g}>
          <span className="tile-shade"/>
          <span className="tile-copy"><span>{g.category}</span><strong>{g.title}</strong><small>{g.creator}</small></span>
          <span className="play-pop"><Play size={20} fill="currentColor"/></span>
          {bests[g.id] > 0 && <span className="tile-best"><Trophy size={14}/>{simpleNumber(bests[g.id])}</span>}
        </Cover>
      </button>
      <button className="tile-bookmark" onClick={() => toggle('saved',g)} aria-pressed={g.saved} aria-label={(g.saved ? 'Unsave ' : 'Save ') + g.title}>
        <Bookmark size={18} fill={g.saved ? 'currentColor' : 'none'}/>
      </button>
    </article>)}
  </div>
}

export default function Library({page,games,bests,recents,move,toggle,navigate,initialMode,...rest}) {
  const [term, setTerm] = useState('')
  const [genre, setGenre] = useState('')
  const [mode, setMode] = useState(initialMode)
  const mine = page === 'me'
  const saved = page === 'saved'
  const tags = useMemo(() => [...new Set(games.map(g => g.category))], [games])
  let list = games
  if (mine) list = mode === 'liked' ? games.filter(g => g.liked)
      : recents.map(id => games.find(g => g.id === id)).filter(Boolean)
  else if (saved) list = games.filter(g => g.saved)
  else list = searchGames(games,term,genre)
  const empty = saved ? [Bookmark,'Save a game for later','Tap the bookmark on a game to find it here.'] :
    mode === 'liked' ? [ThumbsUp,'No upvotes yet','Give a game a thumbs up to find it here.'] :
    [History,'Your first game is waiting','Jump into the feed and play something.']
  const receiptMode = mine && mode === 'submissions'
  return <main className="library">
    <div className="library-content">
      <header className="library-head">
        {mine && <Avatar/>}
        <h1>{mine ? 'You' : saved ? 'Saved' : 'Explore'}</h1>
        {canMix && !mine && !saved && <button className="secondary mix-btn" onClick={()=>move(newMix())}><Dices size={19}/>Generate a game</button>}
        {!mine && !saved && <label className="search-box"><Search size={20}/>
          <input aria-label="Search games or creators" placeholder="Search games or creators" type="text"
            value={term} onChange={e => setTerm(e.target.value)}/>
          {term && <button aria-label="Clear search" onClick={() => setTerm('')}><X size={18}/></button>}
        </label>}
        {mine && <button onClick={rest.submit} className="secondary"><Plus size={17}/>Submit a game</button>}
      </header>
      {mine && <SiteCredit/>}
      {mine && <div className="filters" aria-label="Profile sections">
        {[['recent','Recently played'],['liked','Upvoted'],['submissions','Submissions']].map(([key,label]) => <button key={key} onClick={() => setMode(key)} aria-pressed={mode === key}>{label}</button>)}
      </div>}
      {!mine && !saved && <div className="filters" aria-label="Categories">
        {['',...tags].map(tag => <button key={tag} onClick={() => setGenre(tag)} aria-pressed={genre === tag}>{tag || 'All games'}</button>)}
      </div>}
      {receiptMode ? <SubmissionList {...rest} move={move}/> : list.length ? <Tiles games={list} {...{move,bests,toggle}}/> :
        mine || saved ? <Empty icon={empty[0]} title={empty[1]} copy={empty[2]} action="Explore games" onAction={() => navigate('explore')}/> :
        <Empty icon={Search} title="No games found" copy="Try a different title or category." action="Show all games" onAction={() => {setTerm('');setGenre('')}}/>}
    </div>
  </main>
}
