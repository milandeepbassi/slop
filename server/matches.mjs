import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { ApiError, invalid } from './validation.mjs';

export const matchMinutes = { readMatch: 180, writeMatch: 90 };
export const matchHours = { createMatch: 48 };
export const matchBodyBytes = 1024;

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

// Both HTTP adapters enforce the same origin and JSON body limits. Only the
// server's explicit rule registry can opt a bundled game into match play.
export async function matchRequest({ method, path, browser, readBody, charge, db, rules, now = Date.now }) {
  const parts = route.exec(path);
  if (!parts) throw missing();
  const [, id, action] = parts;
  const read = id && !action;
  if (method !== (read ? 'GET' : 'POST')) throw new ApiError(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
  await charge(read ? 'readMatch' : 'writeMatch');
  const body = read ? null : await readBody();
  const query = (sql, ...args) => db.prepare(sql).bind(...args);

  if (!id) {
    if (!exact(body, 'gameId') || !registered(rules, body.gameId)) throw invalid('Choose a game with friend turns.');
    await charge('createMatch');
    const matchId = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('hex');
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const key = player(matchId, browser());
    const start = encode(rules[body.gameId].start(seed), true);
    const ms = now();
    const [created] = await db.batch([
      query(`INSERT INTO matches (id, game_id, host_hash, state_json, turn, winner, updated_ms)
        VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *`, matchId, body.gameId, key, ...start, ms),
      // Expiry is enforced even when there have been no new games to run cleanup.
      query(`DELETE FROM matches WHERE id IN
        (SELECT id FROM matches WHERE updated_ms <= ? ORDER BY updated_ms LIMIT 32)`, ms - lifetime),
    ]);
    return [{ match: view(created.results[0], key) }, 201];
  }

  if (action === 'join' && !exact(body)) throw invalid('Send an empty object to join.');
  if (action === 'move' && (!exact(body, 'revision', 'move') || !Number.isSafeInteger(body.revision) ||
      body.revision < 0 || !safeJSON(body.move) || Buffer.byteLength(JSON.stringify(body.move)) > 512)) {
    throw invalid('Send a revision and a valid move.');
  }
  const key = player(id, browser());
  async function current() {
    const row = await query('SELECT * FROM matches WHERE id = ? AND updated_ms > ?', id, now() - lifetime).first();
    if (!row || !registered(rules, row.game_id)) throw missing();
    return view(row, key);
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
  const result = rules[match.gameId].play(match.state, match.seat, body.move);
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
  return [{ match: view(moved, key) }, 200];
}
