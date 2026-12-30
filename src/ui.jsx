import React, { createContext, useContext, useEffect, useRef } from 'react'
import { ArrowLeft, ArrowUpRight, Bookmark, Compass, Gamepad2, History, MoreHorizontal, Plus, Share2, X, Sparkles, Check, LoaderCircle, ChevronRight, CircleAlert, ThumbsUp, ThumbsDown, MessageCircle, Trophy, UserPlus } from 'lucide-react'
import './following.css'

export function SiteCredit({compact=false}) {
  return <div className={'site-credit'+(compact?' compact':'')}>
    {!compact && <span>Slop by</span>}
    <a href="https://x.com/milanbassi" target="_blank" rel="noopener noreferrer" aria-label="Slop by @milanbassi on X">@milanbassi<ArrowUpRight size={13}/></a>
    <span aria-hidden="true">·</span>
    <a href="https://github.com/milandeepbassi/slop" target="_blank" rel="noopener noreferrer" aria-label="Slop on GitHub">GitHub<ArrowUpRight size={13}/></a>
  </div>
}

export function Brand({ onClick }) {
  return <a className="brand" href="/" aria-label="Slop home" onClick={e => {
    if (!e.ctrlKey && !e.metaKey && !e.shiftKey && onClick) { e.preventDefault(); onClick() }
  }}><img src="/mark.svg" width="44" height="39" alt=""/><span>slop</span></a>
}

export function Avatar({ kind = 'player', color, className = '' }) {
  if (kind === 'slop') return <span className={'avatar official ' + className}><img src="/mark.svg" alt=""/></span>
  return <svg aria-hidden="true" className={'avatar ' + className} viewBox="0 0 32 32" fill="none">
    <rect width="32" height="32" fill={color || '#b7a4ff'}/>
    <g shapeRendering="crispEdges">
      <path fill="#211935" d="M5 32v-6h2v-3h2v-3h-1V8h3V5h3V3h7v2h4v3h2v12h-2v2h-3v3h4v3h2v4Z"/>
      <path fill="#554385" d="M9 14V9h3V7h3V5h5v2h4v3h2v4Z"/>
      <path fill="#9682f3" d="M13 7h3V5h4v2h-4v2h-3Z"/>
      <path fill="#ffe2b2" d="M12 14h5v-2h2v2h4v-1h3v7h-2v1H14v-2h-2Z"/>
      <path fill="#e89972" d="M12 14h2v4h2v2h5v1h-7v-2h-2Z"/>
      <path fill="#211935" d="M17 15h2v3h-2Zm6 0h2v3h-2Zm-3 4h2v1h-2Z"/>
      <path fill="#7954dc" d="M10 24h4v2h7v-1h3v3h2v4H7v-5h3Z"/>
      <path fill="#d7ff60" d="M12 23h3v2h6v-2h2v3h-2v2h-6v-2h-3Z"/>
    </g>
  </svg>
}

// One person is only you, so the count starts at two.
export function Swiping({ online }) {
  return online > 1 ? <span className="swiping"><i/>{online.toLocaleString('en')} people swiping</span> : null
}

export function TopBar({ page, change, submit, create, online, fresh = 0 }) {
  const you = fresh > 0 ? 'Your profile, new games from players you follow' : 'Your profile'
  const tabs = [['feed', 'Feed', Gamepad2], ['explore','Explore',Compass], ['saved','Saved',Bookmark]]
  return <>
    <header className="top">
      <Brand onClick={() => change('feed')}/>
      <nav aria-label="Main navigation">{tabs.map(([id,label,Icon]) =>
        <button key={id} onClick={() => change(id)} aria-current={page === id ? 'page' : undefined}><Icon size={20}/>{label}</button>
      )}</nav>
      <div className="top-end">
        <Swiping online={online}/>
        <button onClick={create || submit} className="primary submit"><Plus size={19} strokeWidth={2.6}/>{create ? 'Make a game' : 'Submit game'}</button>
        <button onClick={() => change('me')} className="account" aria-label={you} aria-current={page === 'me' ? 'page' : undefined}><Avatar/>{fresh > 0 && <i className="fresh-dot"/>}</button>
      </div>
    </header>
    <nav className="bottom-nav" aria-label="Mobile navigation">
      {[...tabs.slice(0,2), ['create','Create',Plus],tabs[2],['me','You']].map(([id,label,Icon]) =>
        <button key={id} onClick={() => id === 'create' ? (create || submit)() : change(id)} aria-current={page === id ? 'page' : undefined}
          aria-label={id === 'create' ? create ? 'Make a game' : 'Submit game' : id === 'me' ? you : label} className={id === 'create' ? 'plus' : ''}>
          {id === 'me' ? <span className="avatar-wrap"><Avatar/>{fresh > 0 && <i className="fresh-dot"/>}</span> : id === 'create' ? <span><Icon size={23} strokeWidth={2.5}/></span> : <Icon size={22}/>}
          {id !== 'create' && <span>{label}</span>}
        </button>
      )}
    </nav>
  </>
}

export function IconBtn({ label, children, className = '', placement = '', ...props }) {
  return <button type="button" aria-label={label} data-hint={label} className={['icon-btn',placement,className].join(' ')} {...props}>{children}</button>
}

// Opens a public profile. Guests' names have no '@' and nothing to open.
export const OpenPlayer = createContext(null)
export function PlayerLink({ name, children = name }) {
  const openPlayer = useContext(OpenPlayer)
  if (!openPlayer || !name.startsWith('@')) return children
  return <button type="button" data-swipe className="player-link" aria-label={'View ' + name + '’s profile'} onClick={() => openPlayer(name.slice(1))}>{children}</button>
}

// Null until the app provides it, for example in moderation.
export const FollowContext = createContext(null)
// Guests can press Follow too. It asks them to claim a username first.
export function FollowButton({name,small=false,following}) {
  const follow=useContext(FollowContext)
  if(!follow || follow.user===name)return null
  const on=follow.ready && follow.user ? follow.names.has(name) : !!following
  return <button type="button" data-swipe className={'follow '+(small ? 'follow-small' : on ? 'secondary' : 'primary')+(on ? ' on' : '')}
    aria-label={(on ? 'Unfollow @' : 'Follow @')+name} onClick={()=>follow.toggle(name,!on)}>
    {on ? <Check size={small ? 13 : 17} strokeWidth={3}/> : !small && <UserPlus size={17}/>}{on ? !small && 'Following' : 'Follow'}
  </button>
}

export function Creator({ game, full = false }) {
  const by = <>
    {full && <Avatar kind={game.owner || game.source === 'community' ? 'player' : 'slop'} color={game.color}/>}
    <span className="one-line">{game.owner && full ? game.remixOf ? 'Remixed by ' : 'Made by ' : ''}{game.creator}</span>
  </>
  return <span className="creator">
    {game.owner ? <PlayerLink name={'@' + game.owner}>{by}</PlayerLink> : by}
    {game.source === 'seed' && full && <span className="verified" aria-label="Slop original"><Check size={10} strokeWidth={4}/></span>}
    {game.source === 'mix' && full && <Sparkles size={15} color="#ccff38" aria-label="Generated on this device"/>}
    {game.source === 'ai' && full && <Sparkles size={15} color="#ccff38" aria-label="AI design"/>}
    {game.owner && full && <FollowButton name={game.owner} small/>}
  </span>
}

const compact = Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1})
function Count({ value }) {
  return value > 0 ? <span className="action-count">{compact.format(value)}</span> : null
}
export function Actions({ game, toggle, open, mobile = false }) {
  const voted = game.vote ?? (game.liked ? 1 : 0)
  return <div className={'actions ' + (mobile ? 'mobile-actions' : '')}>
    <div className="voting" role="group" aria-label="Rate this game">
      <IconBtn label="Upvote" className="upvote" aria-description={(game.likeCount||0)+' upvotes'} aria-pressed={voted===1} onClick={()=>toggle('up')}>
        <ThumbsUp size={20} fill={voted===1 ? 'currentColor' : 'none'}/><Count value={game.likeCount}/>
      </IconBtn>
      <IconBtn label="Downvote" className="downvote" aria-description={(game.dislikeCount||0)+' downvotes'} aria-pressed={voted===-1} onClick={()=>toggle('down')}>
        <ThumbsDown size={20} fill={voted===-1 ? 'currentColor' : 'none'}/><Count value={game.dislikeCount}/>
      </IconBtn>
    </div>
    <IconBtn label="Comments" className="comments-btn" aria-description={(game.commentCount||0)+' comments'} onClick={()=>open('comments')}>
      <MessageCircle size={21}/><Count value={game.commentCount}/>
    </IconBtn>
    <IconBtn label="Leaderboard" className="board-btn" onClick={()=>open('leaderboard')}><Trophy size={20}/></IconBtn>
    <IconBtn label={game.saved ? 'Remove from saved' : 'Save game'} aria-pressed={game.saved} className="save" onClick={() => toggle('saved')}>
      <Bookmark size={22} fill={game.saved ? 'currentColor' : 'none'}/>
    </IconBtn>
    <IconBtn label="Share game" onClick={() => open('share')}><Share2 size={21}/></IconBtn>
    <IconBtn label="Game details" onClick={() => open('info')}><MoreHorizontal size={22}/></IconBtn>
  </div>
}

export function Cover({ game, loading = 'lazy', children, className = '' }) {
  return <span className={'cover ' + className} style={{'--game-color':game.color}}>
    {game.art ? <img src={game.art} loading={loading} alt="" draggable={false}/> :
      <span className="community-art"><span/><Gamepad2 size={44} strokeWidth={1.6}/></span>}
    {children}
  </span>
}

export function Dialog({ title, children, close, back, className = '', busy = false }) {
  const ref = useRef(null)
  const down = useRef(false)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    if (matchMedia('(pointer:fine)').matches) dialog.querySelector('input:not([type=hidden]):not([readonly]):not([type=checkbox])')?.focus({preventScroll:true})
    return () => dialog.close()
  }, [])
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0
  },[title])
  const outside = e => {
    const { left, right, top, bottom } = e.currentTarget.getBoundingClientRect()
    return e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom
  }
  return <dialog ref={ref} aria-labelledby="dialog-title" className={'sheet ' + className}
    onPointerDown={e => { down.current = outside(e) }} onClick={e => {
      if (!busy && down.current && outside(e)) close()
      down.current = false
    }}
    onCancel={e => {e.preventDefault(); if (!busy) close()}}>
    <header className="sheet-head">
      {back && <button className="small-icon" onClick={back} aria-label="Back" disabled={busy}><ArrowLeft size={21}/></button>}
      <h2 id="dialog-title">{title}</h2>
      <button className="small-icon close" aria-label="Close" disabled={busy} onClick={close}><X size={20}/></button>
    </header>
    {children}
  </dialog>
}

export function ErrorNote({ message }) {
  return message ? <div className="error-note" role="alert"><CircleAlert size={17}/> <span>{message}</span></div> : null
}
export function Spinner({ label = 'Loading' }) {
  return <LoaderCircle className="spinner" aria-label={label} role="status" size={21}/>
}
export function Empty({ icon:Icon = History, title, copy, action, onAction }) {
  return <div className="empty">
    <span className="empty-mark"><Icon size={30} strokeWidth={1.8}/></span>
    <h2>{title}</h2><p>{copy}</p>
    {action && <button onClick={onAction} className="primary">{action}<ChevronRight size={17}/></button>}
  </div>
}
