import {createHash} from 'node:crypto'
import {ApiError,invalid} from './validation.mjs'

/*
 * Connects Slop Maker, the desktop app, to a profile. A signed-in player asks
 * for a short code here and types it into the app, which trades it for a
 * session of its own. The private sign-in code never leaves the site.
 */
const table=`CREATE TABLE IF NOT EXISTS maker_links (
  code_hash TEXT PRIMARY KEY, profile_key TEXT NOT NULL UNIQUE, expires_ms INTEGER NOT NULL) STRICT`
const alphabet='23456789ABCDEFGHJKMNPQRSTVWXYZ'
const length=8
const lifetime=10*60_000
const digest=code=>createHash('sha256').update('slop-maker-link-v1\0'+code).digest('hex')

function issue() {
  let code=''
  // Skip the bytes that would make some letters more likely than others.
  while(code.length<length)for(const byte of crypto.getRandomValues(new Uint8Array(16)))
    if(byte<240 && code.length<length)code+=alphabet[byte%alphabet.length]
  return code
}

export function linkStore(db,{now=Date.now}={}) {
  const query=(sql,...values)=>db.prepare(sql).bind(...values)
  const prepare=()=>db.prepare(table).run()
  return {
    // A new code replaces the last one.
    async create(profile) {
      const code=issue(),expires=now()+lifetime
      await prepare()
      await db.batch([
        query('DELETE FROM maker_links WHERE expires_ms<=? OR profile_key=?',now(),profile.key),
        query('INSERT INTO maker_links(code_hash,profile_key,expires_ms) VALUES(?,?,?)',digest(code),profile.key,expires)
      ])
      return {link:code.slice(0,4)+'-'+code.slice(4),expiresAt:new Date(expires).toISOString()}
    },
    // Works once. Returns the key of the profile that asked for the code.
    async take(input) {
      if(typeof input!=='string' || input.length>40)throw invalid('Enter the code from Slop.')
      const code=input.toUpperCase().replace(/[^0-9A-Z]/g,'')
      await prepare()
      const row=code.length===length && await query('DELETE FROM maker_links WHERE code_hash=? AND expires_ms>? RETURNING profile_key',digest(code),now()).first()
      if(!row)throw new ApiError(401,'BAD_LINK','That code is wrong or has expired. Get a new one from Slop.')
      return row.profile_key
    }
  }
}
