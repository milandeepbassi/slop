import {createHash,randomBytes} from 'node:crypto'
import {ApiError,invalid} from '../validation.mjs'

/*
 * Full games from Slop Maker are folders of files, too big for this site. They
 * live on a host of their own (see host/worker.mjs), which shares this database
 * and bucket. Here an upload gets its ticket, and a finished one its listing.
 */
const table=`CREATE TABLE IF NOT EXISTS full_uploads (
  id TEXT PRIMARY KEY, username TEXT NOT NULL, ticket TEXT NOT NULL, made_ms INTEGER NOT NULL, expires_ms INTEGER NOT NULL,
  bytes INTEGER NOT NULL DEFAULT 0, ready INTEGER NOT NULL DEFAULT 0) STRICT`
const hourMs=3600_000
const lifetime=2*hourMs
// Storage above 10 GB costs money, so the whole site has a limit as well.
export const uploadLimits={hour:25,dayBytes:1024**3,allBytes:50*1024**3}
const busy=()=>new ApiError(429,'MADE_LIMIT','You’ve sent a lot of full games. Please try again later.')

export function fullStore(db,{now=Date.now}={}) {
  const query=(sql,...values)=>db.prepare(sql).bind(...values)
  return {
    // Asking again for the same game, after losing the connection, gives a new ticket.
    async ticket(id,username) {
      const token=randomBytes(32).toString('base64url'),time=now()
      await db.prepare(table).run()
      const old=await query('SELECT username FROM full_uploads WHERE id=?',id).first()
      if(old && old.username!==username)throw invalid('Send one game.')
      const {recent,day}=await query(`SELECT COUNT(CASE WHEN made_ms>? THEN 1 END) AS recent, COALESCE(SUM(bytes),0) AS day
        FROM full_uploads WHERE username=? AND made_ms>? AND id<>?`,time-hourMs,username,time-24*hourMs,id).first()
      if(recent>=uploadLimits.hour || day>=uploadLimits.dayBytes)throw busy()
      if(await db.prepare('SELECT COALESCE(SUM(bytes),0) AS total FROM full_uploads').first('total')>=uploadLimits.allBytes)
        throw new ApiError(503,'FULL','Slop has no room for more full games right now.')
      await query(`INSERT INTO full_uploads(id,username,ticket,made_ms,expires_ms) VALUES(?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET ticket=excluded.ticket,expires_ms=excluded.expires_ms WHERE username=excluded.username`,
      id,username,createHash('sha256').update(token).digest('hex'),time,time+lifetime).run()
      return token
    }
  }
}
