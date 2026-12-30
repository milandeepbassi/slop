import {Buffer} from 'node:buffer'
import {createHash, timingSafeEqual} from 'node:crypto'
import {ApiError, invalid} from './validation.mjs'

const alphabet='0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const cookieName='slop_profile'
const lifetime=90*24*60*60
const random=length=>crypto.getRandomValues(new Uint8Array(length))
const token=()=>Buffer.from(random(32)).toString('base64url')
const digest=(purpose,value)=>createHash('sha256').update('slop-profile-v1\0'+purpose+'\0'+value).digest('hex')
const sessionHash=value=>digest('session',value)
const codeHash=(username,value)=>digest('code',username+'\0'+value)
const incorrect=()=>new ApiError(401,'BAD_LOGIN','Check your username and sign-in code.')
const signedOut=()=>new ApiError(401,'PROFILE_REQUIRED','Sign in to your profile first.')

// These are server-issued credentials with 150 independent random bits.
// A player cannot choose a low-entropy password or supply a code at sign-up.
function issueCode() {
  return Array.from(random(30),byte=>alphabet[byte & 31]).join('')
}
const display=code=>code.match(/.{5}/g).join('-')
function parseCode(value) {
  if(typeof value!=='string'||value.length>100||/[^0-9a-zA-Z \t\r\n-]/.test(value))throw incorrect()
  const code=value.replace(/[\s-]/g,'').toUpperCase().replaceAll('O','0').replace(/[IL]/g,'1')
  if(code.length!==30 || [...code].some(c=>!alphabet.includes(c)))throw incorrect()
  return code
}

function usernameOf(input) {
  if(typeof input!=='string'||input.length>64)return null
  const name=input.trim()
  return /^[A-Za-z0-9_]{3,20}$/.test(name) && /[A-Za-z0-9]/.test(name) ? name.toLowerCase() : null
}

function availableName(input) {
  const username=usernameOf(input)
  if(!username)throw invalid('Use 3–20 letters, numbers or underscores, including a letter or number.')
  // Check common lookalikes as well as the original spelling. Comparisons
  // for sign-in and uniqueness always use the actual lowercase username.
  const plain=username.replaceAll('_','')
  const folded=plain.replace(/\d/g,c=>'oizeasgtbg'[c])
  const names=[plain,plain.replaceAll('1','l'),folded,folded.replaceAll('i','l')]
  const reserved=/^(?:the|real|official)?(?:slop(?:arcade|ai|mix|studio|bot)?|admin(?:istrator)?|moderator|moderation|mods?|support|owner|root|staff|team|official|helpdesk|system|anonymous|guest|deleted|milanbassi|milandeepbassi)$/
  for(const name of names) {
    const core=name.replace(/^\d+|\d+$/g,'')
    if(reserved.test(core) || /(?:admin|moderator|support|staff|official|owner|helpdesk)/.test(core) ||
       /(?:slop(?:arcade|ai|mix|studio|team|help|mods?|dev)|(?:team|mod|help|dev)slop)/.test(core) ||
       /(?:f+u+c+k|s+h+i+t|b+i+t+c+h|n+i+g+g+(?:a|e+r)|f+a+g+g+o+t|c+u+n+t|p+o+r+n|n+a+z+i|r+a+p+i+s+t)/.test(name)){
      throw invalid('Please choose a different username.')
    }
  }
  return username
}

function cookie(value,secure) {
  return cookieName+'='+value+'; Path=/api; Max-Age='+(value?lifetime:0)+'; HttpOnly; SameSite=Lax'+(secure?'; Secure':'')
}
function session(header) {
  if(typeof header!=='string')return null
  const fields=header.split(';').map(v=>v.trim()).filter(v=>v.startsWith(cookieName+'='))
  if(fields.length!==1)return null
  const value=fields[0].slice(cookieName.length+1)
  return /^[\w-]{43}$/.test(value)?sessionHash(value):null
}

// db.batch is transactional in both the local SQLite adapter and the hosted
// database. Only the response to a claim or rotation contains a sign-in code.
// External callers must return only the username from an internal profile.
export function profileStore(db,{now=Date.now}={}) {
  const query=(sql,...args)=>db.prepare(sql).bind(...args)
  const clean=ms=>query('DELETE FROM profile_sessions WHERE session_hash IN (SELECT session_hash FROM profile_sessions WHERE expires_ms<=? LIMIT 32)',ms)
  const createSession=(value,ms,key,hash)=>query(
    'INSERT INTO profile_sessions(session_hash,profile_key,created_ms,expires_ms) '+
    'SELECT ?,profile_key,?,? FROM profiles WHERE profile_key=? AND code_hash=? RETURNING profile_key',
    sessionHash(value),ms,ms+lifetime*1000,key,hash)
  async function current(header) {
    const hash=session(header)
    if(!hash)return null
    return query('SELECT p.username,p.profile_key AS key FROM profiles p JOIN profile_sessions s '+
      'ON p.profile_key=s.profile_key WHERE s.session_hash=? AND s.expires_ms>?',hash,now()).first()
  }
  async function requireGuest(header) {
    if(await current(header))throw new ApiError(409,'ALREADY_SIGNED_IN','Sign out before switching profiles.')
  }

  return {
    current,
    async claim(input,header,secure=true) {
      await requireGuest(header)
      const username=availableName(input)
      const code=issueCode(), hash=codeHash(username,code)
      const key=Buffer.from(random(32)).toString('hex')
      const value=token(),ms=now()
      const [inserted,opened]=await db.batch([
        query('INSERT INTO profiles(username,profile_key,code_hash,created_ms,rotated_ms) '+
          'VALUES(?,?,?,?,?) ON CONFLICT(username) DO NOTHING RETURNING profile_key',username,key,hash,ms,ms),
        createSession(value,ms,key,hash),
        clean(ms),
      ])
      if(!inserted.results.length)throw new ApiError(409,'NAME_TAKEN','That username is taken. Try another.')
      if(!opened.results.length)throw new Error('Could not open the new profile.')
      return {profile:{username,key},code:display(code),cookie:cookie(value,secure)}
    },
    async login(input,rawCode,header,secure=true) {
      await requireGuest(header)
      const username=usernameOf(input)
      if(!username)throw incorrect()
      const hash=codeHash(username,parseCode(rawCode))
      const account=await query('SELECT profile_key,code_hash FROM profiles WHERE username=?',username).first()
      const expected=account?Buffer.from(account.code_hash,'hex'):Buffer.alloc(32)
      if(!timingSafeEqual(Buffer.from(hash,'hex'),expected)||!account)throw incorrect()
      // Bind the write to the exact credential read above. A rotation that
      // commits during this login cannot accidentally revive the old code.
      const key=account.profile_key,value=token(),ms=now()
      const [opened]=await db.batch([createSession(value,ms,key,hash),clean(ms)])
      if(!opened.results.length)throw incorrect()
      return {profile:{username,key},cookie:cookie(value,secure)}
    },
    async logout(header,secure=true) {
      const hash=session(header)
      if(hash)await query('DELETE FROM profile_sessions WHERE session_hash=?',hash).run()
      return {cookie:cookie('',secure)}
    },
    // Remove the account and everything published under its name in one
    // transaction. Every statement checks the live session, so a stale or
    // repeated request changes nothing.
    async remove(header,secure=true) {
      const profile=await current(header)
      if(!profile)throw signedOut()
      const {key,username}=profile, ms=now(), author='@'+username
      const live='EXISTS(SELECT 1 FROM profile_sessions WHERE session_hash=? AND profile_key=? AND expires_ms>?)'
      const auth=[session(header),key,ms]
      const visible='FROM game_comments WHERE author=? AND reported_at IS NULL'
      const uncount=(table,id)=>query(`UPDATE ${table} SET comment_count=comment_count-(
        SELECT COUNT(*) ${visible} AND game_id=${table}.${id}) WHERE ${id} IN (SELECT game_id ${visible}) AND ${live}`,
        author,author,...auth)
      const owned='SELECT game_id FROM game_owners WHERE username=?'
      const results=await db.batch([
        uncount('games','id'),
        uncount('mix_totals','game_id'),
        query('DELETE FROM game_comments WHERE author=? AND '+live,author,...auth),
        query(`DELETE FROM covers WHERE game_id IN (${owned}) AND `+live,username,...auth),
        query(`UPDATE reviews SET contact='',note='The creator deleted their account.' WHERE game_id IN (${owned}) AND `+live,username,...auth),
        query(`UPDATE games SET status='rejected',updated_at=?,creator=CASE WHEN id GLOB 'g-*' THEN 'Deleted player' ELSE creator END
          WHERE id IN (${owned}) AND `+live,new Date(ms).toISOString(),username,...auth),
        query('DELETE FROM game_owners WHERE username=? AND '+live,username,...auth),
        query('DELETE FROM profiles WHERE profile_key=? AND '+live+' RETURNING profile_key',key,...auth),
        query('DELETE FROM profile_sessions WHERE profile_key=? AND NOT EXISTS(SELECT 1 FROM profiles WHERE profile_key=?)',key,key),
      ])
      if(!results.at(-2).results.length)throw signedOut()
      return {cookie:cookie('',secure)}
    },
    async rotate(header,secure=true) {
      const profile=await current(header)
      if(!profile)throw signedOut()
      const {key,username}=profile
      const code=issueCode(),value=token(),ms=now(),next=sessionHash(value)
      // Exchange the live session inside the transaction. Only that winning
      // exchange can update the credential and revoke all other sessions.
      const renewed='EXISTS(SELECT 1 FROM profile_sessions WHERE session_hash=? AND profile_key=?)'
      const [changed]=await db.batch([
        query('UPDATE profile_sessions SET session_hash=?,created_ms=?,expires_ms=? '+
          'WHERE session_hash=? AND profile_key=? AND expires_ms>? RETURNING profile_key',
          next,ms,ms+lifetime*1000,session(header),key,ms),
        query('UPDATE profiles SET code_hash=?,rotated_ms=? WHERE profile_key=? AND '+renewed,
          codeHash(username,code),ms,key,next,key),
        query('DELETE FROM profile_sessions WHERE profile_key=? AND session_hash<>? AND '+renewed,key,next,next,key),
      ])
      if(!changed.results.length)throw signedOut()
      return {profile,code:display(code),cookie:cookie(value,secure)}
    },
  }
}
