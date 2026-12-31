import {createHash} from 'node:crypto'
import {ApiError,invalid} from './validation.mjs'

/*
 * Connects Slop Maker, the desktop app, to a profile, as a TV app is signed in.
 * The app asks for a short code and shows it with a QR code. A signed-in player
 * opens that here, on any device, and allows it. The app, which also holds a
 * long secret of its own, then gets a session. The player's private sign-in
 * code never leaves the site, and knowing the short code gives nobody anything.
 */
const table=`CREATE TABLE IF NOT EXISTS maker_connects (
  secret_hash TEXT PRIMARY KEY, code_hash TEXT NOT NULL UNIQUE, profile_key TEXT, expires_ms INTEGER NOT NULL) STRICT`
const alphabet='23456789ABCDEFGHJKMNPQRSTVWXYZ'
const length=8
const lifetime=10*60_000
const digest=(kind,text)=>createHash('sha256').update('slop-maker-'+kind+'-v2\0'+text).digest('hex')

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
    async create() {
      const code=issue(),secret=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url'),expires=now()+lifetime
      await prepare()
      await db.batch([
        query('DELETE FROM maker_connects WHERE expires_ms<=?',now()),
        query('INSERT INTO maker_connects(secret_hash,code_hash,expires_ms) VALUES(?,?,?)',digest('secret',secret),digest('code',code),expires)
      ])
      return {code:code.slice(0,4)+'-'+code.slice(4),secret,expiresAt:new Date(expires).toISOString()}
    },
    // A player says that the computer showing this code is theirs. Works once.
    async allow(input,profile) {
      if(typeof input!=='string' || input.length>40)throw invalid('Enter the code on your computer.')
      const code=input.toUpperCase().replace(/[^0-9A-Z]/g,'')
      await prepare()
      const row=code.length===length && await query('UPDATE maker_connects SET profile_key=? WHERE code_hash=? AND expires_ms>? AND profile_key IS NULL RETURNING code_hash',profile.key,digest('code',code),now()).first()
      if(!row)throw new ApiError(400,'BAD_LINK','That code is wrong or has expired. Use the one on your computer now.')
      return {ok:true}
    },
    // The key of the profile that allowed it, once, or null while nobody has.
    async take(secret) {
      if(typeof secret!=='string' || secret.length>60)throw invalid('Send the secret.')
      await prepare()
      const hash=digest('secret',secret)
      const row=await query('DELETE FROM maker_connects WHERE secret_hash=? AND expires_ms>? AND profile_key IS NOT NULL RETURNING profile_key',hash,now()).first()
      if(row)return row.profile_key
      if(!await query('SELECT 1 AS found FROM maker_connects WHERE secret_hash=? AND expires_ms>?',hash,now()).first())
        throw new ApiError(401,'BAD_LINK','That code has expired. Get a new one.')
      return null
    }
  }
}
