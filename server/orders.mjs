import {ApiError,invalid,isGeneratedId,text} from './validation.mjs'

/*
 * Games that a player starts on a phone and Slop Maker makes at home, with the
 * player's own AI plan. The two never talk directly: the app asks here every
 * half a minute, with a session of the same profile.
 *
 * An order is "waiting" until a computer takes it, then "making", "paused" or
 * "ready" as the app reports. "publish" is the player's wish to publish it,
 * and "published" means that it is on Slop.
 */
const tables=[`CREATE TABLE IF NOT EXISTS maker_computers (
  id TEXT PRIMARY KEY, username TEXT NOT NULL, seen_ms INTEGER NOT NULL, able INTEGER NOT NULL) STRICT`,
`CREATE TABLE IF NOT EXISTS maker_orders (
  id TEXT PRIMARY KEY, username TEXT NOT NULL, idea TEXT NOT NULL, size TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'waiting',
  title TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', game TEXT, computer TEXT, made_ms INTEGER NOT NULL, changed_ms INTEGER NOT NULL) STRICT`]
export const awakeFor=90_000
const keptFor=30*24*3600_000
const mostWaiting=5
const sizes=['quick','big','full'],reported=['making','paused','ready','published']
const isComputer=id=>typeof id==='string' && /^[0-9a-f-]{36}$/.test(id)
const isOrder=isComputer
const short=(value,most)=>typeof value==='string' ? value.replace(/\s+/g,' ').trim().slice(0,most) : ''

export function orderStore(db,{now=Date.now}={}) {
  const query=(sql,...values)=>db.prepare(sql).bind(...values)
  const all=async statement=>(await statement.all()).results
  const prepare=async()=>{for(const table of tables)await db.prepare(table).run()}
  async function shown(username) {
    const computer=await query('SELECT seen_ms,able FROM maker_computers WHERE username=? AND seen_ms>? ORDER BY seen_ms DESC LIMIT 1',username,now()-keptFor).first()
    const orders=await all(query("SELECT id,idea,size,state,title,note,game FROM maker_orders WHERE username=? AND changed_ms>? ORDER BY made_ms DESC LIMIT 30",username,now()-keptFor))
    return {computer:computer ? {awake:computer.seen_ms>now()-awakeFor,able:!!computer.able} : null,orders}
  }
  return {
    async look(username) {
      await prepare()
      return shown(username)
    },
    // What the player asks for on the phone.
    async order(username,input) {
      if(!input || typeof input!=='object' || !isOrder(input.id))throw invalid('Choose one game.')
      const {id,idea,size,publish,drop,...rest}=input,asked=[idea,publish,drop].filter(value=>value!==undefined)
      if(Object.keys(rest).length || asked.length!==1 || (idea===undefined && (asked[0]!==true || size!==undefined)))throw invalid('Choose one thing to do.')
      await prepare()
      const mine=[id,username]
      if(drop)await query('DELETE FROM maker_orders WHERE id=? AND username=?',...mine).run()
      else if(publish) {
        const done=await query("UPDATE maker_orders SET state='publish',note='',changed_ms=? WHERE id=? AND username=? AND state IN ('ready','publish')",now(),...mine).run()
        if(!done.meta.changes)throw new ApiError(409,'NOT_READY','That game isn’t ready to publish.')
      } else {
        if(!sizes.includes(size))throw invalid('Choose a size.')
        const wish=text(idea,'Idea',1000)
        // Sending it again, after losing the connection, changes nothing.
        const done=await query(`INSERT INTO maker_orders(id,username,idea,size,made_ms,changed_ms) SELECT ?,?,?,?,?,?
          WHERE (SELECT COUNT(*) FROM maker_orders WHERE username=? AND state='waiting')<? ON CONFLICT(id) DO NOTHING`,
        id,username,wish,size,now(),now(),username,mostWaiting).run()
        if(!done.meta.changes && !await query('SELECT 1 AS one FROM maker_orders WHERE id=? AND username=?',...mine).first())
          throw new ApiError(429,'ORDERS_WAITING','Your computer already has '+mostWaiting+' games waiting. Try again when it has started one.')
      }
      return shown(username)
    },
    // The app says it is awake and how its games are going, and hears what to do.
    async report(username,input) {
      const {id,able,take,games=[],gone=[],off,...rest}=input && typeof input==='object' ? input : {}
      if(Object.keys(rest).length || !isComputer(id) || !Array.isArray(games) || games.length>50 || !Array.isArray(gone) || gone.length>50 || !gone.every(isOrder))throw invalid('Unexpected report.')
      await prepare()
      const time=now()
      if(off===true) {
        await query('DELETE FROM maker_computers WHERE id=? AND username=?',id,username).run()
        return {orders:[]}
      }
      await query(`INSERT INTO maker_computers(id,username,seen_ms,able) VALUES(?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET username=excluded.username,seen_ms=excluded.seen_ms,able=excluded.able`,id,username,time,able ? 1 : 0).run()
      const changes=gone.map(order=>query('DELETE FROM maker_orders WHERE id=? AND username=? AND computer=?',order,username,id))
      for(const {id:order,state,title,note,game,tried} of games) {
        if(!isOrder(order) || !reported.includes(state) || (game!=null && !isGeneratedId(game)))throw invalid('Unexpected report.')
        // The app may not have heard yet that the player pressed Publish.
        changes.push(query(`UPDATE maker_orders SET state=?,title=?,note=?,game=?,changed_ms=? WHERE id=? AND username=? AND computer=?
          AND (state<>'publish' OR ?) AND (state<>? OR title<>? OR note<>? OR game IS NOT ?)`,
        state,short(title,60),short(note,200),game ?? null,time,order,username,id,tried===true || state!=='ready' ? 1 : 0,state,short(title,60),short(note,200),game ?? null))
      }
      changes.push(query('DELETE FROM maker_orders WHERE username=? AND changed_ms<=?',username,time-keptFor))
      const free=Number.isInteger(take) ? Math.max(0,Math.min(take,2)) : 0
      // One statement takes an order, so two computers never make the same game.
      if(able && free)changes.push(query(`UPDATE maker_orders SET state='making',computer=?,changed_ms=? WHERE state='waiting' AND id IN
        (SELECT id FROM maker_orders WHERE username=? AND state='waiting' ORDER BY made_ms LIMIT ?)`,id,time,username,free))
      await db.batch(changes)
      return {orders:await all(query('SELECT id,idea,size,state FROM maker_orders WHERE username=? AND computer=? ORDER BY made_ms DESC LIMIT 50',username,id))}
    }
  }
}
