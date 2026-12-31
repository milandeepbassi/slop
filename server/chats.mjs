import {ApiError,invalid,isGeneratedId,text} from './validation.mjs'
import {awakeFor,orderTables} from './orders.mjs'

/*
 * Slop Maker's conversations, on the phone of the same player. The app sends
 * the names of its games, and a whole conversation only once the player opens
 * it on a phone. What the player says there waits here until the app fetches it.
 *
 * The app asks again as soon as it has an answer. While nobody looks, the
 * answer takes up to 20 seconds, but comes at once when there is something to do.
 */
// The app may talk before it has said that it is awake.
const tables=[orderTables[0],`CREATE TABLE IF NOT EXISTS maker_chats (
  id TEXT NOT NULL, username TEXT NOT NULL, computer TEXT NOT NULL, brief TEXT NOT NULL, body TEXT NOT NULL DEFAULT '',
  stamp INTEGER NOT NULL DEFAULT 0, seen_ms INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(username,id)) STRICT`,
`CREATE TABLE IF NOT EXISTS maker_looks (username TEXT PRIMARY KEY, seen_ms INTEGER NOT NULL) STRICT`,
`CREATE TABLE IF NOT EXISTS maker_asks (
  id TEXT PRIMARY KEY, username TEXT NOT NULL, chat TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL,
  error TEXT, made_ms INTEGER NOT NULL) STRICT`]
const listFor=45_000,chatFor=15_000
const askFor=7*24*3600_000,soonFor=2*60_000,computerFor=30*24*3600_000
const mostWaiting=10,mostChats=40,mostBody=14_000
const isKey=id=>typeof id==='string' && /^[0-9a-f-]{36}$/.test(id)
const cut=(value,most)=>typeof value==='string' ? value.slice(0,most) : ''
const time=value=>Number.isSafeInteger(value) && value>0 ? value : null
const states=['waiting','working','ready','paused']
const kinds=['say','stop','resume','publish']

function briefOf(chat) {
  if(!isKey(chat?.id) || !states.includes(chat.state))throw invalid('Unexpected chat.')
  return {title:cut(chat.title,60).trim() || 'New game',state:chat.state,problem:chat.problem===true,changed:time(chat.changed) ?? 0,...isKey(chat.order) ? {order:chat.order} : {}}
}
function bodyOf(body) {
  if(!body || typeof body!=='object' || !states.includes(body.state) || !Array.isArray(body.lines) || !Array.isArray(body.requests))throw invalid('Unexpected chat.')
  const {plan,problem}=body
  const kept=JSON.stringify({
    title:cut(body.title,60),state:body.state,doing:cut(body.doing,120),screens:body.screens==='desktop' ? 'desktop' : body.screens==='both' ? 'both' : '',
    lines:body.lines.slice(-300).map(line=>({kind:cut(line?.kind,20),text:cut(line?.text,2000),at:time(line?.at),...Array.isArray(line?.files) && line.files.length ? {files:line.files.slice(0,10).map(name=>cut(name,80))} : {}})),
    requests:body.requests.slice(0,20).map(wish=>cut(wish,2000)),earlier:body.earlier===true,
    plan:Array.isArray(plan?.steps) ? {steps:plan.steps.slice(0,12).map(name=>cut(name,120)),done:Number.isInteger(plan.done) ? plan.done : 0} : null,
    problem:problem ? {message:cut(problem.message,300),until:time(problem.until)} : null,
    waits:body.waits===true,unfinished:body.unfinished===true,made:body.made===true,published:body.published===true,game:isGeneratedId(body.game) ? body.game : null
  })
  if(Buffer.byteLength(kept)>mostBody+2000)throw invalid('That chat is too long.')
  return kept
}

export function chatStore(db,{now=Date.now,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}) {
  const query=(sql,...values)=>db.prepare(sql).bind(...values)
  const all=async statement=>(await statement.all()).results
  const prepare=async()=>{for(const table of tables)await db.prepare(table).run()}
  // Pressing Stop is about now. A computer that wakes up tomorrow should not hear it.
  const waiting=`error IS NULL AND made_ms>CASE kind WHEN 'say' THEN ? ELSE ? END`
  const since=()=>[now()-askFor,now()-soonFor]

  async function shown(username,id,known) {
    const chat=await query(`SELECT c.brief,c.body,c.stamp,p.seen_ms FROM maker_chats c JOIN maker_computers p ON p.id=c.computer AND p.username=c.username
      WHERE c.username=? AND c.id=?`,username,id).first()
    if(!chat)throw new ApiError(404,'CHAT_GONE','That game is no longer on your computer.')
    const asks=await all(query(`SELECT id,kind,text,error FROM maker_asks WHERE username=? AND chat=? AND (error IS NOT NULL OR ${waiting}) ORDER BY made_ms,rowid`,username,id,...since()))
    return {...JSON.parse(chat.brief),id,awake:chat.seen_ms>now()-awakeFor,stamp:chat.stamp,asks,...known===chat.stamp ? {} : {body:chat.body ? JSON.parse(chat.body) : null}}
  }
  // What the app should send, and do.
  async function wanted(username,computer) {
    const [[look],watching,asks]=(await db.batch([
      query('SELECT 1 AS yes FROM maker_looks WHERE username=? AND seen_ms>?',username,now()-listFor),
      query('SELECT id FROM maker_chats WHERE username=? AND computer=? AND seen_ms>? ORDER BY id LIMIT 5',username,computer,now()-chatFor),
      query(`SELECT a.id,a.chat,a.kind,a.text FROM maker_asks a JOIN maker_chats c ON c.username=a.username AND c.id=a.chat
        WHERE a.username=? AND c.computer=? AND ${waiting.replace('error','a.error').replace('made_ms','a.made_ms').replace('CASE kind','CASE a.kind')} ORDER BY a.made_ms,a.rowid LIMIT 10`,username,computer,...since())
    ])).map(({results})=>results)
    return {look:!!look,watching:watching.map(({id})=>id),asks}
  }
  return {
    // The names of the games, for the list on the phone. Looking also tells the app to keep them fresh.
    async list(username) {
      await prepare()
      await query(`INSERT INTO maker_looks(username,seen_ms) VALUES(?,?) ON CONFLICT(username) DO UPDATE SET seen_ms=excluded.seen_ms WHERE excluded.seen_ms>maker_looks.seen_ms+5000`,username,now()).run()
      const rows=await all(query(`SELECT c.id,c.brief FROM maker_chats c JOIN maker_computers p ON p.id=c.computer AND p.username=c.username WHERE c.username=? AND p.seen_ms>?`,username,now()-computerFor))
      return rows.map(({id,brief})=>({id,...JSON.parse(brief)})).sort((a,b)=>b.changed-a.changed).slice(0,mostChats)
    },
    // One conversation on the phone, and what the player asks for in it.
    async chat(username,input) {
      const {id,stamp,ask,drop,...rest}=input && typeof input==='object' ? input : {}
      if(!isKey(id) || Object.keys(rest).length || (ask!==undefined && drop!==undefined))throw invalid('Choose one chat.')
      await prepare()
      const watch=()=>query('UPDATE maker_chats SET seen_ms=? WHERE username=? AND id=? AND seen_ms<?',now(),username,id,now()-3000).run()
      if(drop!==undefined) {
        if(!isKey(drop))throw invalid('Choose one message.')
        await query('DELETE FROM maker_asks WHERE id=? AND username=? AND chat=?',drop,username,id).run()
      }
      if(ask!==undefined) {
        const {id:key,kind,text:words,...more}=ask && typeof ask==='object' ? ask : {}
        if(!isKey(key) || !kinds.includes(kind) || Object.keys(more).length || (kind!=='say' && words!==undefined))throw invalid('Choose one thing to do.')
        const wish=kind==='say' ? text(words,'Message',2000) : ''
        const known=await query('SELECT 1 AS yes FROM maker_asks WHERE id=?',key).first()
        if(!known) {
          await shown(username,id)
          // An older problem is over once the player tries something else.
          const [,made]=await db.batch([
            query('DELETE FROM maker_asks WHERE username=? AND ((chat=? AND error IS NOT NULL) OR made_ms<=?)',username,id,now()-askFor),
            query('INSERT INTO maker_asks(id,username,chat,kind,text,made_ms) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM maker_asks WHERE username=? AND error IS NULL)<? ON CONFLICT(id) DO NOTHING',
              key,username,id,kind,wish,now(),username,mostWaiting)])
          if(!made.meta.changes)throw new ApiError(429,'ASKS_WAITING','Your computer has '+mostWaiting+' messages waiting. Try again when it has read some.')
        }
      }
      await watch()
      return shown(username,id,stamp)
    },
    // The app brings what is new, and hears what the phone looks at and asks for.
    async desk(username,input) {
      const {id,chats,chat,done=[],told,...rest}=input && typeof input==='object' ? input : {}
      if(!isKey(id) || Object.keys(rest).length || !Array.isArray(done) || done.length>20 || (chats!==undefined && (!Array.isArray(chats) || chats.length>mostChats)))throw invalid('Unexpected report.')
      await prepare()
      await query('UPDATE maker_computers SET seen_ms=? WHERE id=? AND username=? AND seen_ms<?',now(),id,username,now()-15_000).run()
      const changes=[]
      for(const one of done) {
        if(!isKey(one?.id))throw invalid('Unexpected report.')
        changes.push(one.error ? query('UPDATE maker_asks SET error=? WHERE id=? AND username=?',cut(one.error,300),one.id,username) : query('DELETE FROM maker_asks WHERE id=? AND username=?',one.id,username))
      }
      if(chats) {
        const keys=JSON.stringify(chats.map(({id})=>id))
        changes.push(query('DELETE FROM maker_chats WHERE username=? AND computer=? AND id NOT IN (SELECT value FROM json_each(?))',username,id,keys))
        changes.push(query('DELETE FROM maker_asks WHERE username=? AND chat NOT IN (SELECT id FROM maker_chats WHERE username=?)',username,username))
        for(const one of chats)changes.push(query(`INSERT INTO maker_chats(id,username,computer,brief) VALUES(?,?,?,?)
          ON CONFLICT(username,id) DO UPDATE SET computer=excluded.computer,brief=excluded.brief WHERE brief<>excluded.brief OR computer<>excluded.computer`,one?.id ?? '',username,id,JSON.stringify(briefOf(one))))
      }
      if(chat) {
        const body=bodyOf(chat.body)
        changes.push(query('UPDATE maker_chats SET body=?,stamp=stamp+1 WHERE username=? AND id=? AND computer=? AND body<>?',body,username,chat.id ?? '',id,body))
      }
      if(changes.length)await db.batch(changes)
      // `told` is what the app already knows. Without it, the app wants an answer now.
      let next=await wanted(username,id)
      const same=()=>next.look===(told.look===true) && next.watching.join()===[told.watching].flat().join() && next.asks.every(ask=>told.asks?.includes?.(ask.id))
      if(told && typeof told==='object')for(let left=next.look || next.watching.length ? 2 : 13;left>0 && same();left--) {
        await pause(1500)
        next=await wanted(username,id)
      }
      return next
    },
    async forget(username,computer) {
      await prepare()
      await db.batch([
        query('DELETE FROM maker_asks WHERE username=? AND chat IN (SELECT id FROM maker_chats WHERE username=? AND computer=?)',username,username,computer),
        query('DELETE FROM maker_chats WHERE username=? AND computer=?',username,computer)])
    }
  }
}
