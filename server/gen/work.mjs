// Games on their way from an idea to a published game, one row for each. The
// row lets another request, or the scheduled job, carry on when the maker's
// connection ends, because hosts stop a request as soon as its caller leaves.
// `run` is the AI reply being waited for. It never holds the player's idea.
const table=`CREATE TABLE IF NOT EXISTS generation_work (
  key TEXT PRIMARY KEY, username TEXT NOT NULL, draft TEXT, run TEXT, published TEXT,
  failed TEXT, taken INTEGER NOT NULL DEFAULT 0, started_ms INTEGER NOT NULL,
  seen_ms INTEGER NOT NULL, busy_ms INTEGER NOT NULL DEFAULT 0) STRICT`
const open='published IS NULL AND failed IS NULL'

export function workStore(db,now) {
  let ready
  const query=async(sql,...values)=>{
    await (ready ??= db.prepare(table).run().catch(error=>{ready=null;throw error}))
    return db.prepare(sql).bind(...values)
  }
  const first=async(sql,...values)=>(await query(sql,...values)).first()
  const parsed=row=>row && {...row,run:row.run ? JSON.parse(row.run) : null}
  return {
    begin:(key,username)=>first(`INSERT INTO generation_work(key,username,started_ms,seen_ms) VALUES(?,?,?,?)
      ON CONFLICT(key) DO NOTHING RETURNING key`,key,username,now(),now()),
    get:async key=>parsed(await first('SELECT * FROM generation_work WHERE key=?',key)),
    // The maker is still here, or is expected to be for a while.
    seen:(key,extra=0)=>first(`UPDATE generation_work SET seen_ms=MAX(seen_ms,?) WHERE key=? AND taken=0 RETURNING key`,now()+extra,key),
    running:(key,run)=>first(`UPDATE generation_work SET run=?,seen_ms=MAX(seen_ms,?) WHERE key=? AND ${open} RETURNING key`,JSON.stringify(run),now(),key),
    // Only one caller may turn a reply into a draft.
    collect:(key,hold)=>first(`UPDATE generation_work SET run=json_set(run,'$.collected',?) WHERE key=? AND json_extract(run,'$.hold')=?
      AND COALESCE(json_extract(run,'$.collected'),0)<? RETURNING key`,now(),key,hold,now()-60_000),
    ended:(key,hold,draft=null)=>first(`UPDATE generation_work SET run=NULL,draft=COALESCE(?,draft),seen_ms=MAX(seen_ms,?)
      WHERE key=? AND json_extract(run,'$.hold')=? RETURNING key`,draft,now(),key,hold),
    drafted:(key,draft)=>first('UPDATE generation_work SET draft=?,seen_ms=MAX(seen_ms,?) WHERE key=? RETURNING key',draft,now(),key),
    published:(key,id)=>first('UPDATE generation_work SET published=?,run=NULL WHERE key=? RETURNING key',id,key),
    failed:(key,code)=>first(`UPDATE generation_work SET failed=?,run=NULL WHERE key=? AND ${open} RETURNING key`,code,key),
    // Games nobody has asked about for a while. A reply is only kept by the AI
    // for about ten minutes, so those are picked up sooner.
    async left(since,runningSince,oldest) {
      const {results}=await (await query(`SELECT key FROM generation_work WHERE ${open} AND started_ms>? AND busy_ms<?
        AND (taken>0 OR seen_ms<(CASE WHEN run IS NULL THEN ? ELSE ? END)) ORDER BY started_ms LIMIT 4`,oldest,now(),since,runningSince)).all()
      return results.map(row=>row.key)
    },
    // From then on only the server finishes this game, so it can't be made twice.
    take:async(key,seen,runningSeen,lease)=>parsed(await first(`UPDATE generation_work SET taken=1,busy_ms=? WHERE key=? AND ${open} AND busy_ms<?
      AND (taken>0 OR seen_ms<(CASE WHEN run IS NULL THEN ? ELSE ? END)) RETURNING *`,now()+lease,key,now(),seen,runningSeen)),
    release:key=>first('UPDATE generation_work SET busy_ms=0 WHERE key=? RETURNING key',key)
  }
}
