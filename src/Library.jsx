import React, { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Bookmark, ChevronDown, ChevronLeft, ChevronRight, Copy, Box, Users, Zap, History, Inbox, LayoutGrid, Monitor, Play, Plus, RefreshCw, Search, Shuffle, Sparkles, ThumbsUp, Trophy, X } from 'lucide-react'
import { ProfilePanel, useProfile } from './Profile.jsx'
import { Avatar, Cover, Dialog, Empty, FollowContext, ErrorNote, Spinner } from './ui.jsx'
import { copyText, post, read, write } from './api.js'
import { searchGames, simpleNumber } from './model.js'
import {twoPlayer} from './matches.js'
import {FollowingList} from './Following.jsx'
import {MatchList} from './Match.jsx'
import {MakingCard} from './Generation.jsx'
import {ComputerGames, useComputer} from './Computer.jsx'
import {StatsButton} from './GameStats.jsx'
import {onComputer} from './FullGame.jsx'

export function storeReceipt(receipt, submission) {
  const others = read('receipts',[]).filter(r => r.receipt !== receipt)
  return write('receipts',[{receipt,submission},...others].slice(0,30))
}
function SubmissionList({submit,move,load,notify}) {
  const [items, setItems] = useState(() => read('receipts',[]))
  const [receipt, setReceipt] = useState('')
  const [busy, setBusy] = useState(items.length > 0)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState('')
  async function refresh(event) {
    event?.preventDefault()
    if (event && busy) return
    setBusy(true)
    setError('')
    try {
      const code = event?.type === 'submit' && receipt.trim()
      const published = item=>item.submission.status==='approved'
      let changed = false
      if (code) {
        const {submission} = await post('/submissions/status',{receipt:code})
        changed = submission.status==='approved' || items.some(item=>item.receipt===code && published(item))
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
        changed = next.some((entry,i)=>published(entry)!==published(items[i]))
        setItems(next)
        write('receipts',next)
      }
      // Pending or rejected submissions are private. Only a change in
      // publication status can affect the public catalogue.
      if (changed) await load(true)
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

// The API puts releases in batches. Give the opening row a few different
// genres, then spread originals and recent publications throughout Explore.
function exploreOrder(games) {
  const highlights = new Set(['Horror','Adventure','Shooter'])
  const front=games.filter(g=>g.spotlight).sort((a,b)=>a.spotlight-b.spotlight)
  const first = [], festival = [], originals = [], community = [], generated = []
  for (const game of games) {
    if(game.spotlight)continue
    if (game.source === 'ai') generated.push(game)
    else if (game.source !== 'seed') community.push(game)
    else if (!game.id.startsWith('fest-')) originals.push(game)
    else if (highlights.delete(game.category) || game.turns) first.push(game)
    else festival.push(game)
  }
  if (!first.length && !festival.length && !front.length) return games
  const order = [...front.slice(0,6),...first,...front.slice(6)]
  for (let i = 0; order.length < games.length; i++) {
    if (originals[i]) order.push(originals[i])
    if (community[i]) order.push(community[i])
    if (generated[i]) order.push(generated[i])
    order.push(...festival.slice(i * 9,i * 9 + 9))
  }
  return order
}

const forComputers=g=>g.screens==='desktop'
const collections=[
  {name:'Made for PC',match:g=>forComputers(g) && onComputer(),icon:Monitor},
  {name:'3D',match:g=>g.render==='webgl' && !g.liteMode,icon:Box},
  {name:'2 players',match:twoPlayer,icon:Users},
  {name:'Quick play',match:g=>g.quick,icon:Zap},
]
function inGroup(game,genre){
  const group=collections.find(item=>item.name===genre)
  return group ? group.match(game) : game.category===genre
}
function Categories({games,matches,genre,choose}) {
  const [open,setOpen] = useState(false)
  const active = useRef(null)
  const samples = useMemo(() => {
    const byCategory = new Map()
    for(const group of collections){
      const example=games.find(group.match)
      if(example)byCategory.set(group.name,example)
    }
    for (const game of games) if (!byCategory.has(game.category)) byCategory.set(game.category,game)
    return byCategory
  },[games])
  const counts = new Map([['',matches.length]])
  for (const g of matches) counts.set(g.category,(counts.get(g.category) || 0) + 1)
  const tags = Array.from(samples.keys()).sort((a,b) => a.localeCompare(b,'en'))
  for(const group of collections)counts.set(group.name,matches.filter(group.match).length)
  const quick = new Set([...collections.map(group=>group.name),'Horror','Adventure','Shooter','Sports','Racing','Puzzle','Arcade','Action','Strategy',...tags])
  const choices = ['',...Array.from(quick).filter(tag => samples.has(tag))]
  function changeWithKeys(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const current = choices.indexOf(genre)
    const next = {ArrowLeft:current - 1,ArrowRight:current + 1,Home:0,End:choices.length - 1}[event.key]
    if (next === undefined) return
    event.preventDefault()
    const index = (next + choices.length) % choices.length
    event.currentTarget.children[index].focus({preventScroll:true})
    choose(choices[index])
  }
  useLayoutEffect(() => {
    const chip = active.current
    if (!chip) return
    const strip = chip.parentElement
    // Keep the current filter in view after a rotation without disturbing
    // the vertical position of the game the player is looking at.
    const reveal = () => {
      const button = chip.getBoundingClientRect()
      const bar = strip.getBoundingClientRect()
      if (button.left < bar.left + 10 || button.right > bar.right - 22)
        strip.scrollLeft += button.left - bar.left - (bar.width - button.width) / 2
    }
    reveal()
    if (!window.ResizeObserver) return
    const observer = new ResizeObserver(reveal)
    observer.observe(strip)
    return () => observer.disconnect()
  },[genre])
  return <div className="category-bar">
    <button className="secondary category-open" aria-label="Categories" title="Categories" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
      <LayoutGrid size={17}/><span>Categories</span><ChevronDown size={15}/>
    </button>
    <div className="filters" role="toolbar" aria-label="Categories" onKeyDown={changeWithKeys}>
      {choices.map(tag =>
        <button key={tag} ref={tag === genre ? active : null} tabIndex={tag === genre ? 0 : -1}
          onClick={() => choose(tag === genre ? '' : tag)} aria-pressed={genre === tag}>
          {collections.map(({name,icon:Glyph})=>tag===name && <Glyph key={name} size={15}/>)}{tag || 'All games'}{tag && tag === genre && <X size={14}/>}
        </button>)}
    </div>
    {open && <Dialog title="Categories" className="category-sheet" close={() => setOpen(false)}>
      <div className="category-grid">
        {['',...tags].map(tag => {
          const count = counts.get(tag) || 0
          const label = tag || 'All games'
          return <button key={tag} aria-pressed={genre === tag} aria-label={label} aria-description={gameCount(count)}
            onClick={() => {setOpen(false);choose(tag)}}>
            {tag ? <Cover game={samples.get(tag)}/> : <span className="category-all"><LayoutGrid size={19}/></span>}
            <span>{label}<small>{gameCount(count)}</small></span>
          </button>
        })}
      </div>
    </Dialog>}
  </div>
}

// A multiple of the 2, 3 and 4 column layouts. All filters and random play
// use the full result set, only the current page mounts cards and lazy images.
const PAGE_SIZE = 60
const gameCount = count => simpleNumber(count) + (count === 1 ? ' game' : ' games')

function Pager({index,pages,jump}) {
  return <nav className="library-pager" aria-label="Game pages">
    <span className="assist" aria-live="polite">Page {index + 1} of {pages}</span>
    <button aria-label="Previous page" disabled={!index} onClick={() => jump(index - 1)}><ChevronLeft size={19}/></button>
    <label>
      <span aria-hidden="true">{index + 1} <span>/</span> {pages}</span><ChevronDown size={14}/>
      <select aria-label="Go to page" value={index} onChange={e => jump(Number(e.target.value))}>
        {Array.from({length:pages},(_,i) => <option value={i} key={i}>Page {i + 1} of {pages}</option>)}
      </select>
    </label>
    <button aria-label="Next page" disabled={index + 1 === pages} onClick={() => jump(index + 1)}><ChevronRight size={19}/></button>
  </nav>
}

const Tile = React.memo(function Tile({game:g,best,ready,move,toggle}) {
  return <article className="tile" data-game={g.id}>
    <button className="open-tile" aria-label={'Play ' + g.title} onClick={() => move(g.id)}>
      {ready && <Cover game={g}>
        <span className="tile-shade"/>
        <span className="tile-copy"><span>{g.category}{twoPlayer(g)?' · 2 players':g.render==='webgl' && !g.liteMode?' · 3D':''}</span><strong>{g.title}</strong><small>{g.creator}</small></span>
        <Play className="play-pop" fill="currentColor"/>
        {best > 0 && <span className="tile-best"><Trophy size={14}/>{simpleNumber(best)}</span>}
      </Cover>}
    </button>
    <button className="tile-bookmark" onClick={() => toggle('saved',g)} aria-pressed={g.saved} aria-label={(g.saved ? 'Unsave ' : 'Save ') + g.title}>
      {ready && <Bookmark size={18} fill={g.saved ? 'currentColor' : 'none'}/>}
    </button>
  </article>
})

// Only on computers, and only once there are such games.
function ComputerShelf({games,move}) {
  return <section className="pc-shelf" aria-labelledby="pc-shelf">
    <h2 id="pc-shelf"><Monitor size={20}/>Made for your computer</h2>
    <div>{games.map(g=><button key={g.id} data-game={g.id} aria-label={'Play '+g.title} onClick={()=>move(g.id)}>
      <Cover game={g}/><span className="one-line"><strong>{g.title}</strong> <small>{g.creator}</small></span>
    </button>)}</div>
  </section>
}

export function Tiles({games,bests,move,toggle}) {
  // Keep the entire page keyboard-accessible at a stable size. Mount cover
  // art and badges only near the viewport, including on large scroll jumps.
  const grid = useRef(null)
  const [near,setNear] = useState(() => new Set())
  useEffect(() => {
    if (!window.IntersectionObserver || games.length <= 8) return
    const visible = new Set()
    const observer = new IntersectionObserver(entries => {
      for (const {target,isIntersecting} of entries) {
        if (isIntersecting) visible.add(target.dataset.game)
        else visible.delete(target.dataset.game)
      }
      setNear(new Set(visible))
    },{root:grid.current.closest('.library'),rootMargin:'500px 0px'})
    for (const tile of grid.current.children) observer.observe(tile)
    return () => observer.disconnect()
  },[games])
  return <div className="tiles" ref={grid}>
    {games.map((g,i) => <Tile key={g.id} game={g} best={bests[g.id]}
      ready={i < 8 || !window.IntersectionObserver || near.has(g.id)} {...{move,toggle}}/>)}
  </div>
}

export default function Library({page,games,bests,recents,move,toggle,navigate,initialMode,prompt,visitMatch,hydrated,creating,keep,...rest}) {
  const scroll = useRef(null)
  const search = useRef(null)
  const {profile}=useProfile()
  const [previous] = useState(() => history.state?.library?.page === page ? history.state.library : null)
  const [term, setTerm] = useState(previous?.term || '')
  const [genre, setGenre] = useState(previous?.genre || '')
  const [tab, setMode] = useState(previous?.mode || initialMode)
  const {fresh} = useContext(FollowContext)
  const mode = ['created','following'].includes(tab) && !profile ? 'recent' : tab
  const [position,setPosition] = useState(previous?.position || 0)
  const mine = page === 'me'
  const saved = page === 'saved'
  const home = useComputer(mine && mode==='created',()=>rest.load(true))
  const explore = page === 'explore'
  const ordered = useMemo(() => explore ? exploreOrder(games) : games,[explore,games])
  const matches = useMemo(() => term.trim() ? searchGames(ordered,term,'') : ordered,[ordered,term])
  const list = useMemo(() => {
    if (saved) return games.filter(g => g.saved)
    if (mine) {
      if (mode === 'created' && profile) return games.filter(g=>g.owner===profile.username)
        .sort((a,b)=>(b.createdAt || '').localeCompare(a.createdAt || ''))
      if (mode === 'liked') return games.filter(g => g.liked)
      const byId = new Map(games.map(g => [g.id,g]))
      return recents.map(id => byId.get(id)).filter(Boolean)
    }
    return genre ? matches.filter(g => inGroup(g,genre)) : matches
  },[games,matches,genre,mine,mode,recents,saved,profile])
  const shelf = useMemo(() => explore && onComputer() ? games.filter(forComputers).sort((a,b)=>(b.playCount||0)-(a.playCount||0)).slice(0,12) : [],[explore,games])
  const pages = Math.max(1,Math.ceil(list.length / PAGE_SIZE))
  const index = Math.min(position,pages - 1)
  const visible = useMemo(() => list.slice(index * PAGE_SIZE,(index + 1) * PAGE_SIZE),[list,index])
  useLayoutEffect(() => {
    if (!previous) return
    scroll.current.scrollTop = previous.top
    if (previous.focus) scroll.current.querySelector('[data-game="' + CSS.escape(previous.focus) + '"] .open-tile')?.focus({preventScroll:true})
  },[previous])
  useEffect(() => {
    if (position !== index) setPosition(index)
  },[position,index])
  function play(id) {
    // Restore the exact view on Back without pushing a history entry for
    // every keystroke or retaining searches across unrelated visits.
    const focus = document.activeElement?.matches('.open-tile:focus-visible') ? id : null
    const library = {page,term,genre,mode,position:index,top:scroll.current.scrollTop,focus}
    history.replaceState({...history.state,library},'')
    move(id)
  }
  function jump(next = 0) {
    setPosition(next)
    scroll.current.scrollTop = 0
    if (document.activeElement?.closest('.library-more')) scroll.current.querySelector('.library-pager select')?.focus({preventScroll:true})
  }
  function filter(text,tag) {
    setTerm(text)
    setGenre(tag)
    jump()
  }
  const empty = saved ? [Bookmark,'Save a game for later','Tap the bookmark on a game to find it here.'] :
    mode === 'created' ? [Sparkles,'No games yet','Games you create with AI will appear here.'] :
    mode === 'liked' ? [ThumbsUp,'No upvotes yet','Give a game a thumbs up to find it here.'] :
    [History,'Your first game is waiting','Jump into the feed and play something.']
  const receiptMode = mine && mode === 'submissions'
  const ownView = receiptMode || (mine && mode === 'following')
  const tabs=[['recent','Recently played'],['liked','Upvoted'],['submissions','Submissions']]
  if(profile)tabs.splice(1,0,['following','Following'],['created','My games'])
  return <main className="library" ref={scroll}>
    <div className="library-content">
      <header className="library-head">
        {mine && <Avatar/>}
        <h1>{mine ? 'You' : saved ? 'Saved' : 'Explore'}</h1>
        {explore && prompt && <div className="game-actions">
          <button className="secondary generate-btn" aria-label="Generate a game" aria-haspopup="dialog" onClick={prompt}>
            <Sparkles size={17}/><span>Generate<span className="game-label"> a game</span></span>
          </button>
        </div>}
        {explore && <div className="search-box" role="search"><Search size={20}/>
          <input aria-label="Search games or creators" placeholder="Search games or creators" type="text" ref={search} enterKeyHint="search"
            value={term} onChange={e => filter(e.target.value,genre)} onKeyDown={e => {
              if (e.key === 'Escape') filter('',genre)
              if (e.key === 'Enter') e.currentTarget.blur()
            }}/>
          {term && <button aria-label="Clear search" onClick={() => {filter('',genre);search.current.focus()}}><X size={18}/></button>}
        </div>}
        {mine && <button onClick={rest.submit} className="secondary"><Plus size={17}/>Submit a game</button>}
      </header>
      {mine && <><ProfilePanel/><MatchList {...{games,visitMatch,hydrated}}/></>}
      {mine && <div className="filters" aria-label="Profile sections">
        {tabs.map(([key,label]) => <button key={key} onClick={() => {setMode(key);jump()}} aria-pressed={mode === key}>{label}{key==='following' && fresh > 0 && <span className="fresh-count" aria-label={fresh+' new'}>{fresh}</span>}{key==='created' && creating.length>0 && <Spinner label={` (${creating.length} being made)`}/>}</button>)}
      </div>}
      {mine && mode==='created' && list.length>0 && <StatsButton games={list}/>}
      {mine && mode==='created' && creating.map(job=><MakingCard key={job.key} job={job}/>)}
      {mine && mode==='created' && <ComputerGames {...home}/>}
      {mine && mode==='following' && <FollowingList games={games} explore={()=>navigate('explore')}>{made=>
        <Tiles games={made} bests={bests} move={id=>{keep(made.find(g=>g.id===id));play(id)}} toggle={(field,entry)=>{keep(entry);toggle(field,entry)}}/>}
      </FollowingList>}
      {!!shelf.length && !term && !genre && !index && <ComputerShelf games={shelf} move={play}/>}
      {!ownView && (explore || pages > 1) && <div className="library-tools">
        {explore && <Categories games={ordered} matches={matches} genre={genre} choose={tag => filter(term,tag)}/>}
        <div className="library-results">
          <span className="library-count" role="status">{gameCount(list.length)}</span>
          {explore && list.length > 1 && <button className="text-link library-random" aria-label="Play a random game"
            onClick={() => play(list[Math.floor(Math.random()*list.length)].id)}>
            <Shuffle size={17}/><span>Play random</span>
          </button>}
          {pages > 1 && <Pager {...{index,pages,jump}}/>}
        </div>
      </div>}
      {mine && mode==='following' ? null : receiptMode ? <SubmissionList {...rest} move={move}/> : list.length ? <Tiles games={visible} move={play} {...{bests,toggle}}/> :
        mine && mode==='created' && (creating.length || home.orders.length) ? null :
        mine && mode==='created' && prompt ? <Empty icon={empty[0]} title={empty[1]} copy={empty[2]} action="Generate a game" onAction={prompt}/> :
        mine || saved ? <Empty icon={empty[0]} title={empty[1]} copy={empty[2]} action="Explore games" onAction={() => navigate('explore')}/> :
        <Empty icon={Search} title="No games found" copy="Try a different title or category." action="Show all games" onAction={() => filter('','')}/>}
      {!ownView && pages > 1 && <div className="library-more">
        <button className="secondary" disabled={!index} onClick={() => jump(index - 1)}><ChevronLeft size={17}/>Previous</button>
        <span>{index + 1} / {pages}</span>
        <button className="secondary" disabled={index + 1 === pages} onClick={() => jump(index + 1)}>Next<ChevronRight size={17}/></button>
      </div>}
    </div>
  </main>
}
