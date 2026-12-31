import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { ApiError, generatedMetadata, invalid, isGeneratedId } from './validation.mjs';

export const matchMinutes = { readMatch: 180, writeMatch: 90, checkIn: 300 };
export const matchHours = { createMatch: 48 };
export const matchBodyBytes = 7168;
const moveBytes = 512, relayBytes = 6144;

const lifetime = 14 * 24 * 60 * 60 * 1000;
const route = /^\/api\/matches(?:\/([a-f0-9]{32})(?:\/(join|move))?)?$/;
const missing = () => new ApiError(404, 'NOT_FOUND', 'This match is unavailable or has expired.');
const conflict = () => new ApiError(409, 'TURN_CHANGED', 'This turn has changed. Refresh the match.');
const unsafe = new Set(['__proto__', 'constructor', 'prototype']);
const registered = (rules, id) => typeof id === 'string' && /^[\w-]{1,80}$/.test(id) &&
  !unsafe.has(id) && Object.hasOwn(rules, id);
const exact = (body, ...keys) => Object.keys(body).length === keys.length && keys.every(k => Object.hasOwn(body, k));

// Scope the existing anonymous browser identity to this invitation. The same
// browser gets a different stored value for every match, even in one game.
function player(id, browser) {
  return createHash('sha256').update('match:' + id + ':' + browser).digest('hex');
}

function view(row, key) {
  return {
    id: row.id, gameId: row.game_id, revision: row.revision,
    seat: row.host_hash === key ? 1 : row.guest_hash === key ? 2 : 0,
    joined: row.guest_hash !== null, turn: row.turn, winner: row.winner,
    state: JSON.parse(row.state_json), updatedAt: row.updated_ms, expiresAt: row.updated_ms + lifetime,
  };
}

// A valid JSON number can overflow to Infinity during parsing. Reject it
// before executing any rules, along with keys unsafe to copy into objects.
function safeJSON(value, depth = 0) {
  if (depth > 24) return false;
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'string') return value.isWellFormed();
  if (Array.isArray(value)) return value.every(item => safeJSON(item, depth + 1));
  if (typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return (proto === Object.prototype || proto === null) &&
    Object.keys(value).every(k => !unsafe.has(k) && k.isWellFormed() && safeJSON(value[k], depth + 1));
}

function encode({ state, turn, winner }, initial = false) {
  const ongoing = winner === null && (turn === 1 || turn === 2);
  const ended = turn === 0 && [0, 1, 2].includes(winner);
  if ((!ongoing && !ended) || (initial && turn !== 1) ||
      !state || typeof state !== 'object' || Array.isArray(state) || !safeJSON(state)) {
    throw new Error('Invalid match result.');
  }
  const json = JSON.stringify(state);
  if (Buffer.byteLength(json) >= 8192) throw new Error('Match state is too large.');
  return [json, turn, winner];
}

// AI games bring no rules of their own, because the server never runs code that
// a model wrote. The player whose turn it is sends the new position, and the
// server only decides who may send it, when, and how large it can be. So the
// two players trust each other with the rules, and nothing here counts as a score.
const relay = version => ({
  version, bytes: relayBytes,
  start: seed => ({ state: { version, seed, data: null }, turn: 1, winner: null }),
  play(state, seat, move) {
    if (!move || typeof move !== 'object' || !exact(move, 'data', 'turn', 'winner')) return null;
    const { data, turn, winner } = move;
    if (!data || typeof data !== 'object' || Array.isArray(data) ||
        !(winner === null ? turn === 1 || turn === 2 : turn === 0 && [0, 1, 2].includes(winner))) return null;
    return { state: { ...state, data }, turn, winner };
  },
});
// Hosts name their table of published games differently.
const listings = new WeakMap();
async function relays(db, ids) {
  const wanted = [...new Set(ids.filter(isGeneratedId))];
  if (!wanted.length) return {};
  if (!listings.has(db)) {
    listings.set(db, await db.prepare(`SELECT name FROM sqlite_master
      WHERE type='table' AND name IN ('submissions','games') ORDER BY name DESC LIMIT 1`).first('name'));
  }
  const { results } = await db.prepare(`SELECT * FROM ${listings.get(db)}
    WHERE status='approved' AND id IN (${wanted.map(() => '?')})`).bind(...wanted).all();
  return Object.fromEntries(results.map(row => {
    try { return generatedMetadata(row); } catch { return null; }
  }).filter(game => game?.turns).map(game => [game.id, relay(game.version ?? game.id)]));
}

// Searches and the live player count. A row lasts only while its browser keeps
// checking in. Created on first use, so a host needs no separate migration.
const hereFor = 120_000, searchFor = 90_000;
const tables = [
  `CREATE TABLE IF NOT EXISTS players_here (
    browser TEXT PRIMARY KEY, seen_ms INTEGER NOT NULL
  ) STRICT, WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS match_searches (
    browser TEXT PRIMARY KEY, match_id TEXT NOT NULL, game_id TEXT NOT NULL,
    started_ms INTEGER NOT NULL, seen_ms INTEGER NOT NULL,
    claimed_by TEXT, claimed_ms INTEGER NOT NULL DEFAULT 0
  ) STRICT, WITHOUT ROWID`,
];
const prepared = new WeakMap();
function prepareTables(db) {
  if (!prepared.has(db)) prepared.set(db, db.batch(tables.map(sql => db.prepare(sql)))
    .catch(error => { prepared.delete(db); throw error; }));
  return prepared.get(db);
}
const visitor = browser => createHash('sha256').update('here:' + browser).digest('hex');
const openSearch = `FROM match_searches s JOIN matches m ON m.id = s.match_id
  WHERE s.browser <> ? AND s.seen_ms > ? AND m.updated_ms > ? AND m.guest_hash IS NULL AND m.winner IS NULL`;

// A browser with Slop open checks in to be counted. The reply carries any
// player waiting for an opponent, and news about this browser's own search.
async function checkIn({ query, db, rules, browser, ms }) {
  await prepareTables(db);
  const me = visitor(browser);
  const [, , here, , found, waiting] = await db.batch([
    query(`INSERT INTO players_here (browser, seen_ms) VALUES (?, ?)
      ON CONFLICT(browser) DO UPDATE SET seen_ms = excluded.seen_ms
      WHERE excluded.seen_ms > players_here.seen_ms + 50000`, me, ms),
    query('DELETE FROM players_here WHERE seen_ms <= ?', ms - hereFor),
    query('SELECT count(*) AS online FROM players_here'),
    query('UPDATE match_searches SET seen_ms = ? WHERE browser = ? AND seen_ms < ?', ms, me, ms - 20_000),
    query(`DELETE FROM match_searches WHERE browser = ? AND match_id IN
      (SELECT id FROM matches WHERE guest_hash IS NOT NULL) RETURNING game_id, match_id`, me),
    query(`SELECT s.game_id, s.started_ms ${openSearch} ORDER BY s.started_ms LIMIT 8`,
      me, ms - searchFor, ms - lifetime),
  ]);
  rules = { ...rules, ...await relays(db, [...found.results, ...waiting.results].map(row => row.game_id)) };
  const joined = found.results.find(row => registered(rules, row.game_id));
  return {
    online: here.results[0].online,
    waiting: waiting.results.filter(row => registered(rules, row.game_id))
      .map(row => ({ gameId: row.game_id, since: row.started_ms })),
    found: joined ? { gameId: joined.game_id, id: joined.match_id } : null,
  };
}

// Take the longest waiting seat, or open a match and wait. One transaction does
// both, so two people searching at once can't both be left waiting. A claim that
// never reached its seat lapses after ten seconds.
async function searchMatch({ query, db, gameId, browser, now, open }) {
  await prepareTables(db);
  const me = visitor(browser);
  const mine = `FROM match_searches s JOIN matches m ON m.id = s.match_id
    WHERE s.browser = ? AND s.game_id = ? AND m.updated_ms > ? AND m.guest_hash IS NULL AND m.winner IS NULL`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const ms = now();
    const { id, key, values } = open(ms);
    const own = [me, gameId, ms - lifetime];
    const [claimed, , waiting, created] = await db.batch([
      query(`UPDATE match_searches SET claimed_by = ?, claimed_ms = ? WHERE browser =
        (SELECT s.browser ${openSearch} AND s.game_id = ? AND s.claimed_ms <= ? ORDER BY s.started_ms LIMIT 1)
        RETURNING match_id`, me, ms, me, ms - searchFor, ms - lifetime, gameId, ms - 10_000),
      query('UPDATE match_searches SET seen_ms = ? WHERE browser = ?', ms, me),
      // Searching again returns to the match already waiting.
      query('SELECT m.* ' + mine, ...own),
      query(`INSERT INTO matches (id, game_id, host_hash, state_json, turn, winner, updated_ms)
        SELECT ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 ${mine})
          AND NOT EXISTS (SELECT 1 FROM match_searches WHERE claimed_by = ? AND claimed_ms = ? AND game_id = ?) RETURNING *`,
      ...values, ...own, me, ms, gameId),
      query(`INSERT OR REPLACE INTO match_searches (browser, match_id, game_id, started_ms, seen_ms)
        SELECT ?, id, game_id, ?, ? FROM matches WHERE id = ?`, me, ms, ms, id),
      query('DELETE FROM match_searches WHERE match_id NOT IN (SELECT id FROM matches)'),
    ]);
    if (claimed.results.length) {
      const seat = claimed.results[0].match_id, guest = player(seat, browser);
      const joined = await query(`UPDATE matches SET guest_hash = ?, updated_ms = max(updated_ms, ?)
        WHERE id = ? AND guest_hash IS NULL AND host_hash <> ? AND winner IS NULL RETURNING *`,
      guest, ms, seat, guest).first();
      if (!joined) continue; // Somebody used the invite link first.
      await query(`DELETE FROM match_searches WHERE browser = ? AND match_id IN
        (SELECT id FROM matches WHERE guest_hash IS NULL)`, me).run();
      return [{ match: view(joined, guest) }, 200];
    }
    if (waiting.results.length) {
      const [row] = waiting.results;
      return [{ match: { ...view(row, player(row.id, browser)), searching: true } }, 200];
    }
    if (created.results.length) return [{ match: { ...view(created.results[0], key), searching: true } }, 201];
  }
  throw new ApiError(503, 'BUSY', 'Lots of players are joining. Try again.');
}

// Both HTTP adapters enforce the same origin and JSON body limits. Only the
// server's explicit rule registry can opt a bundled game into match play.
export async function matchRequest({ method, path, browser, readBody, charge, db, rules, now = Date.now }) {
  const parts = route.exec(path);
  if (!parts) throw missing();
  const [, id, action] = parts;
  const read = id && !action;
  if (method !== (read ? 'GET' : 'POST')) throw new ApiError(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
  // Everything new here shares the create address, because hosts allow a fixed
  // list of API paths.
  let body = id ? null : await readBody();
  const here = !id && body.here === true && exact(body, 'here');
  await charge(here ? 'checkIn' : read ? 'readMatch' : 'writeMatch');
  if (id && !read) body = await readBody();
  const query = (sql, ...args) => db.prepare(sql).bind(...args);
  if (here) return [await checkIn({ query, db, rules, browser: browser(), ms: now() }), 200];

  if (!id) {
    const search = body.search === true && exact(body, 'gameId', 'search');
    rules = { ...rules, ...await relays(db, [body.gameId]) };
    if ((!search && !exact(body, 'gameId')) || !registered(rules, body.gameId)) throw invalid('Choose a game with friend turns.');
    const { gameId } = body, owner = browser();
    function open(ms) {
      const matchId = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('hex');
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      const key = player(matchId, owner);
      return { id: matchId, key, values: [matchId, gameId, key, ...encode(rules[gameId].start(seed), true), ms] };
    }
    const expire = ms => query(`DELETE FROM matches WHERE id IN
        (SELECT id FROM matches WHERE updated_ms <= ? ORDER BY updated_ms LIMIT 32)`, ms - lifetime);
    await charge('createMatch');
    if (search) {
      await expire(now()).run();
      // An open match from before a game was improved would never start.
      if (rules[gameId].version) {
        await query(`DELETE FROM matches WHERE game_id = ? AND guest_hash IS NULL
          AND json_extract(state_json, '$.version') <> ?`, gameId, rules[gameId].version).run();
      }
      return searchMatch({ query, db, gameId, browser: owner, now, open });
    }
    const ms = now();
    const { key, values } = open(ms);
    const [created] = await db.batch([
      query(`INSERT INTO matches (id, game_id, host_hash, state_json, turn, winner, updated_ms)
        VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *`, ...values),
      // Expiry is enforced even when there have been no new games to run cleanup.
      expire(ms),
    ]);
    return [{ match: view(created.results[0], key) }, 201];
  }

  if (action === 'join' && !exact(body)) throw invalid('Send an empty object to join.');
  if (action === 'move' && (!exact(body, 'revision', 'move') || !Number.isSafeInteger(body.revision) ||
      body.revision < 0 || !safeJSON(body.move) || Buffer.byteLength(JSON.stringify(body.move)) > relayBytes)) {
    throw invalid('Send a revision and a valid move.');
  }
  const owner = browser(), key = player(id, owner);
  async function current() {
    const row = await query('SELECT * FROM matches WHERE id = ? AND updated_ms > ?', id, now() - lifetime).first();
    if (row) rules = { ...rules, ...await relays(db, [row.game_id]) };
    if (!row || !registered(rules, row.game_id)) throw missing();
    const match = view(row, key);
    // An improved game may not understand positions from before it changed.
    const { version } = rules[row.game_id];
    if (version && match.state.version !== version) throw missing();
    if (match.seat !== 1 || match.joined || match.winner !== null) return match;
    await prepareTables(db);
    const search = await query('SELECT 1 AS open FROM match_searches WHERE browser = ? AND match_id = ?', visitor(owner), id).first();
    return search ? { ...match, searching: true } : match;
  }
  const match = await current();
  if (read || (action === 'join' && match.seat)) return [{ match }, 200];

  // A join and a host move may commit in either order. A join writes only
  // the vacant seat. A move writes only the board and its revision.
  if (action === 'join') {
    const ms = now();
    const joined = await query(`UPDATE matches SET guest_hash = ?, updated_ms = max(updated_ms, ?)
      WHERE id = ? AND game_id = ? AND updated_ms > ? AND guest_hash IS NULL AND host_hash <> ?
        AND winner IS NULL RETURNING *`, key, ms, id, match.gameId, ms - lifetime, key).first();
    const latest = joined ? view(joined, key) : await current();
    if (!latest.seat) throw new ApiError(409, 'SEAT_TAKEN', 'This match is closed to new players.');
    return [{ match: latest }, 200];
  }

  if (!match.seat) throw new ApiError(403, 'NOT_PLAYER', 'Only the players can take a turn.');
  if (match.seat !== match.turn || body.revision !== match.revision) throw conflict();
  const rule = rules[match.gameId];
  if (Buffer.byteLength(JSON.stringify(body.move)) > (rule.bytes ?? moveBytes)) throw invalid('Send a valid move.');
  const result = rule.play(match.state, match.seat, body.move);
  if (result === null) throw invalid('That move is not allowed.');
  const next = encode(result);
  const ms = now();
  const moved = await query(`UPDATE matches SET state_json = ?, turn = ?, winner = ?,
      revision = revision + 1, updated_ms = max(updated_ms, ?)
    WHERE id = ? AND game_id = ? AND revision = ? AND turn = ? AND winner IS NULL
      AND updated_ms > ? AND (CASE turn WHEN 1 THEN host_hash ELSE guest_hash END) = ?
    RETURNING *`, ...next, ms, id, match.gameId, body.revision, match.seat, ms - lifetime, key).first();
  if (!moved) {
    await current(); // Distinguish an expired match from a competing move.
    throw conflict();
  }
  return [{ match: { ...view(moved, key), ...(match.searching && moved.guest_hash === null && { searching: true }) } }, 200];
}
