import React, {useCallback, useEffect, useMemo, useState} from 'react'
import {Bookmark, ChartNoAxesColumn, ChevronRight, MessageCircle, Play, ThumbsDown, ThumbsUp} from 'lucide-react'
import {api} from './api.js'
import {simpleNumber} from './model.js'
import {Cover, Dialog, ErrorNote, Spinner} from './ui.jsx'
import './game-stats.css'

const nobody={seen:0,players:0,plays:0,seconds:0}
const many=(n,one,more)=>simpleNumber(n)+' '+(n===1 ? one : more)
const date=day=>new Date(day+'T12:00:00Z').toLocaleDateString(undefined,{day:'numeric',month:'short',timeZone:'UTC'})
function duration(seconds) {
  const s=Math.round(seconds)
  return s<60 ? s+'s' : s<3600 ? Math.floor(s/60)+'m'+(s%60 ? ' '+s%60+'s' : '') : Math.floor(s/3600)+'h '+Math.floor(s%3600/60)+'m'
}
const average=row=>row.plays ? duration(row.seconds/row.plays) : '–'

function DailyPlays({days,daily}) {
  const [picked,setPicked]=useState(null)
  const values=useMemo(()=>{
    const totals=new Map(days.map(day=>[day,0]))
    for(const row of daily)if(totals.has(row.day))totals.set(row.day,totals.get(row.day)+row.plays)
    return days.map(day=>({day,plays:totals.get(day)}))
  },[days,daily])
  const most=Math.max(...values.map(v=>v.plays))
  const shown=picked===null ? null : values[picked]
  function keys(event) {
    const last=values.length-1,from=picked ?? last+1
    const next={ArrowLeft:from-1,ArrowRight:from+1,Home:0,End:last}[event.key]
    if(next===undefined)return
    event.preventDefault()
    setPicked(Math.max(0,Math.min(last,next)))
  }
  // Browsers also report a resting mouse when the chart appears beneath it,
  // so only real movement picks a day.
  return <figure className="daily-plays">
    <figcaption><h3>Plays each day</h3>
      <span aria-live="polite">{shown ? <><b>{many(shown.plays,'play','plays')}</b> on {date(shown.day)}</> : most>0 && 'Best day: '+simpleNumber(most)}</span></figcaption>
    <div className="daily-bars" role="group" tabIndex={0} aria-label="Plays each day. Use the arrow keys to read each day." onKeyDown={keys}
      onPointerLeave={()=>setPicked(null)} onBlur={()=>setPicked(null)}>
      {values.map((v,i)=><span key={v.day} data-day={v.day} className={picked===i ? 'picked' : ''} onPointerMove={e=>{if(e.movementX || e.movementY)setPicked(i)}} onPointerDown={()=>setPicked(i)}>
        <i style={{height:v.plays ? Math.max(4,v.plays/most*100)+'%' : 0}}/></span>)}
    </div>
    <div className="daily-ends" aria-hidden="true"><span>{date(days[0])}</span><span>Today</span></div>
  </figure>
}

function Tile({label,value,note}) {
  return <div><dt>{label}</dt><dd>{value}</dd>{note && <small>{note}</small>}</div>
}

export default function GameStats({games,close}) {
  const [stats,setStats]=useState(null)
  const [error,setError]=useState('')
  const [chosen,setChosen]=useState(null)
  const load=useCallback(async()=>{
    setError('')
    // The live site serves a fixed list of routes, so stats share this one.
    try { setStats(await api('/games/all/comments?insights=1')) }
    catch(e) { setError(e.message) }
  },[])
  useEffect(()=>{load()},[load])
  const rows=useMemo(()=>{
    const recent=new Map(stats?.games.map(row=>[row.id,row]))
    const saves=new Map(stats?.saves.map(row=>[row.id,row.saves]))
    return games.map(game=>({game,saves:saves.get(game.id) || 0,...nobody,...recent.get(game.id)}))
      .sort((a,b)=>b.plays-a.plays || (b.game.playCount || 0)-(a.game.playCount || 0))
  },[games,stats])
  const one=chosen && rows.find(row=>row.game.id===chosen)
  const now=one || stats?.total
  const listed=one ? [one] : rows
  const sum=value=>listed.reduce((n,row)=>n+(value(row) || 0),0)
  const facts=[[Play,sum(row=>row.game.playCount),'play'],[ThumbsUp,sum(row=>row.game.likeCount),'upvote'],[ThumbsDown,sum(row=>row.game.dislikeCount),'downvote'],
    [Bookmark,sum(row=>row.saves),'save'],[MessageCircle,sum(row=>row.game.commentCount),'comment']]
  return <Dialog title={one ? one.game.title : 'Game stats'} className="game-stats" close={close} back={one ? ()=>setChosen(null) : undefined}>
    <div className="sheet-body">
      {!stats ? <div className="stats-wait">{error ? <><ErrorNote message={error}/><button className="secondary" onClick={load}>Try again</button></> : <Spinner label="Loading your stats"/>}</div> : <>
        <section aria-labelledby="recent-stats">
          <h3 id="recent-stats">Last {stats.days.length} days</h3>
          <dl className="stat-tiles">
            <Tile label="Players" value={simpleNumber(now.players)} note={now.seen>0 && `of ${simpleNumber(now.seen)} who saw ${listed.length===1 ? 'it' : 'them'}`}/>
            <Tile label="Plays" value={simpleNumber(now.plays)} note={now.players>0 && (now.plays/now.players).toFixed(1).replace('.0','')+' per player'}/>
            <Tile label="Average play" value={average(now)}/>
          </dl>
          {now.seen===0 && <p className="stats-none">Nobody new has come across {listed.length===1 ? 'this game' : 'your games'} since counting began.</p>}
        </section>
        {now.plays>0 && <DailyPlays key={chosen} days={stats.days} daily={one ? stats.daily.filter(row=>row.id===chosen) : stats.daily}/>}
        <section aria-labelledby="ever-stats">
          <h3 id="ever-stats">All time</h3>
          <ul className="stat-facts">
            {facts.map(([Icon,n,name])=><li key={name}><Icon size={15}/><b>{simpleNumber(n)}</b> {name+(n===1 ? '' : 's')}</li>)}
          </ul>
        </section>
        {!one && <section aria-labelledby="each-game">
          <h3 id="each-game">Each game</h3>
          <ul className="stat-games">{rows.map(row=><li key={row.game.id}>
            <button onClick={()=>setChosen(row.game.id)}>
              <Cover game={row.game}/>
              <span><strong className="one-line">{row.game.title}</strong>
                <small>{row.plays ? many(row.plays,'play','plays')+' · '+average(row)+' average' : 'No new plays'}</small></span>
              <ChevronRight size={18}/>
            </button></li>)}</ul>
        </section>}
        <p className="subtle">The last {stats.days.length} days leave out your own visits while you’re signed in. All-time plays include them. Days follow UTC.</p>
      </>}
    </div>
  </Dialog>
}

export function StatsButton({games}) {
  const [open,setOpen]=useState(false)
  return <>
    <button className="stats-open" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <ChartNoAxesColumn size={21}/><span><strong>Game stats</strong><small>How many people play your games, and for how long</small></span><ChevronRight size={18}/>
    </button>
    {open && <GameStats games={games} close={()=>setOpen(false)}/>}
  </>
}
