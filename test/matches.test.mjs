import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import * as putt from '../public/games/putt/rules.mjs';
import { socialPreviewForGame } from '../server/social.mjs';
import { createArcade } from '../server/index.mjs';
import { matchBodyBytes, matchHours, matchMinutes, matchRequest } from '../server/matches.mjs';
import { digest, openStore } from '../server/store.mjs';

test('a shared match unfurls without publishing its seat link or score',()=>{
  const path='/g/putt';
  const key='d'.repeat(32);
  const game={id:'putt',source:'seed',title:'Pocket Putt',description:'Golf',turns:true};
  const card=socialPreviewForGame(path,path+'?match='+key+'&beat=400','https://example.org',game);
  assert.equal(card.title,'Play Pocket Putt · Slop');
  assert.match(card.description,/invited/);
  assert.equal(card.url,'https://example.org/g/putt');
  assert.ok(!JSON.stringify(card).includes(key));
  for(const suffix of ['?match=bad','?match='+key+'&match='+key]) {
    assert.equal(socialPreviewForGame(path,path+suffix,'https://example.org',game).description,'Golf');
  }
});

const lifetime = 14 * 86400000;
const root = '/api/matches';
const shot = { angle: 1.5, power: 4 };
const move = (revision, move = shot) => ({ revision, move });

// A bonus turn on the first move makes the revision check independently
// observable. A turn check alone would incorrectly allow a replay.
const demo = {
  start(seed) {
    assert.equal(seed, seed >>> 0);
    return { state: { seats: [] }, turn: 1, winner: null };
  },
  play(state, seat, action) {
    if (action?.tap !== true || Object.keys(action).length !== 1) return null;
    const seats = [...state.seats, seat];
    return { state: { seats }, turn: [1, 1, 2, 0][seats.length], winner: seats.length === 3 ? 0 : null };
  },
};
const tap = revision => move(revision, { tap: true });

function fixture(t, rules = { demo }) {
  const store = openStore(':memory:', []);
  t.after(() => store.close());
  const db = store.generationDb;
  let clock = Date.UTC(2026, 0, 1);
  async function request(who, suffix, body) {
    const [{ match }, status] = await matchRequest({
      db, rules, now: () => clock, path: root + suffix, method: body === undefined ? 'GET' : 'POST',
      browser: () => digest(who), readBody: () => body, charge: () => {},
    });
    assert.equal(status, suffix ? 200 : 201);
    return match;
  }
  return {
    db, request, advance: ms => { clock += ms; },
    create: () => request('host', '', { gameId: 'demo' }),
    count: () => db.prepare('SELECT count(*) AS n FROM matches').first('n'),
  };
}

test('schema is additive, repeatable and enforces seat, outcome and state constraints', t => {
  const schema = readFileSync(new URL('../server/matches.sql', import.meta.url), 'utf8');
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(schema);
  const row = {
    id: 'a'.repeat(32), game_id: 'demo', host_hash: 'b'.repeat(64), guest_hash: null, revision: 0,
    state_json: '{}', turn: 1, winner: null, updated_ms: 1,
  };
  const insert = db.prepare(`INSERT INTO matches (${Object.keys(row)}) VALUES (${Object.keys(row).map(() => '?')})`);
  for (const patch of [
    { id: 'A'.repeat(32) }, { id: 'bad' }, { game_id: '../demo' }, { game_id: '' }, { host_hash: 'bad' },
    { guest_hash: row.host_hash }, { guest_hash: 'bad' }, { revision: -1 }, { revision: 1.2 }, { turn: 0 },
    { turn: 3 }, { winner: 1 }, { turn: 0, winner: 3 }, { updated_ms: -1 }, { state_json: 'null' },
    { state_json: '[]' }, { state_json: '{bad' }, { state_json: JSON.stringify({ s: 'é'.repeat(4092) }) },
  ]) assert.throws(() => insert.run(...Object.values({ ...row, ...patch })), /constraint|cannot store/);
  insert.run(...Object.values(row));
  db.exec(schema);
  assert.equal(db.prepare('SELECT count(*) AS n FROM matches').get().n, 1);
  assert.throws(() => insert.run(...Object.values(row)), /UNIQUE/);
});

test('only registered rules can run, including after a game is removed', async t => {
  const rules = Object.assign(Object.create({ inherited: demo }), { demo });
  const { request, create, db, count } = fixture(t, rules);
  for (const gameId of ['constructor', 'toString', '__proto__', 'inherited', 'unknown', '../demo', ['demo'], 42]) {
    await assert.rejects(request('host', '', { gameId }), { status: 400 });
  }
  assert.equal(await count(), 0);
  const a = await create(), b = await create();
  assert.match(a.id, /^[0-9a-f]{32}$/);
  assert.notEqual(a.id, b.id);
  const rows = (await db.prepare('SELECT host_hash FROM matches').all()).results;
  assert.notEqual(rows[0].host_hash, rows[1].host_hash);
  assert.ok(rows.every(row => row.host_hash !== digest('host')));
  delete rules.demo;
  const path = '/' + a.id;
  await assert.rejects(request('host', path), { status: 404 });
  await assert.rejects(request('friend', path + '/join', {}), { status: 404 });
  await assert.rejects(request('host', path + '/move', tap(0)), { status: 404 });
});

test('only one guest wins competing joins, even while the host moves', async t => {
  const { create, request } = fixture(t);
  for (const moveFirst of [true, false]) {
    const path = '/' + (await create()).id;
    const play = () => request('host', path + '/move', tap(0));
    const pending = moveFirst && play();
    const guests = Array.from({ length: 16 }, (_, i) => 'guest' + i);
    const joins = Promise.allSettled(guests.map(who => request(who, path + '/join', {})));
    const [outcomes, moved] = await Promise.all([joins, pending || play()]);
    assert.equal(moved.revision, 1);
    assert.equal(outcomes.filter(r => r.reason?.status === 409).length, guests.length - 1);
    const winner = outcomes.findIndex(r => r.status === 'fulfilled');
    assert.equal(outcomes[winner].value.seat, 2);
    const friend = guests[winner];
    const latest = await request(friend, path);
    assert.equal(latest.seat, 2);
    assert.equal(latest.joined, true);
    assert.equal(latest.revision, 1);
    assert.deepEqual(latest.state, { seats: [1] });
    assert.deepEqual(await request(friend, path + '/join', {}), latest);
    assert.equal((await request('host', path)).seat, 1);
    assert.equal((await request('visitor', path)).seat, 0);
  }
});

test('only one competing move commits, including on a bonus turn and at a draw', async t => {
  const { create, request } = fixture(t);
  const path = '/' + (await create()).id;
  const closed = await Promise.all(Array.from({ length: 4 }, () => request('friend', path + '/join', {})));
  assert.ok(closed.every(m => m.seat === 2 && m.revision === 0));
  for (const [n, who] of ['host', 'host', 'friend'].entries()) {
    const attempts = await Promise.allSettled(Array.from({ length: 10 }, () => request(who, path + '/move', tap(n))));
    assert.equal(attempts.filter(r => r.reason?.status === 409).length, attempts.length - 1);
    assert.equal(attempts.find(r => r.status === 'fulfilled').value.revision, n + 1);
    await assert.rejects(request(who, path + '/move', tap(n)), { status: 409 });
  }
  const final = await request('host', path);
  assert.equal(final.turn, 0);
  assert.equal(final.winner, 0);
  assert.deepEqual(final.state, { seats: [1, 1, 2] });
  await assert.rejects(request('friend', path + '/move', tap(3)), { status: 409 });
});

test('idle expiry advances only on a new seat or a legal move and precedes physical cleanup', async t => {
  const { create, request, advance, count } = fixture(t);
  const match = await create(), path = '/' + match.id;
  assert.equal(match.expiresAt - match.updatedAt, lifetime);
  advance(lifetime - 1);
  assert.deepEqual(await request('host', path + '/join', {}), match);
  assert.deepEqual(await request('host', path), match);
  const guest = await request('friend', path + '/join', {});
  assert.equal(guest.updatedAt, match.expiresAt - 1);
  advance(lifetime - 1);
  assert.deepEqual(await request('friend', path + '/join', {}), guest);
  const moved = await request('host', path + '/move', tap(0));
  assert.equal(moved.updatedAt, guest.expiresAt - 1);
  advance(lifetime - 1);
  await assert.rejects(request('host', path + '/move', move(1, {})), { status: 400 });
  assert.deepEqual(await request('host', path), moved);
  advance(1);
  await assert.rejects(request('friend', path), { status: 404 });
  await assert.rejects(request('friend', path + '/join', {}), { status: 404 });
  await assert.rejects(request('host', path + '/move', tap(1)), { status: 404 });
  assert.equal(await count(), 1);
  await create();
  assert.equal(await count(), 1);
});

test('a move cannot revive a match that expires between reading and writing', async t => {
  const { create, request, advance, db } = fixture(t, { demo: {
    ...demo, play(...args) { advance(lifetime); return demo.play(...args); },
  } });
  const path = '/' + (await create()).id;
  await assert.rejects(request('host', path + '/move', tap(0)), { status: 404 });
  assert.equal(await db.prepare('SELECT revision FROM matches').first('revision'), 0);
});

test('unsafe or oversized input never reaches a rule and invalid output cannot replace the board', async t => {
  let called = 0, result;
  const { request, create } = fixture(t, { demo: { ...demo, play() { called++; return result; } } });
  const start = await create(), path = '/' + start.id;
  const send = body => request('host', path + '/move', body);
  const exact = { s: 'é'.repeat(252) };
  assert.equal(Buffer.byteLength(JSON.stringify(exact)), 512);
  for (const body of [
    ...[-1, 0.5, '0', null, Number.MAX_SAFE_INTEGER + 1].map(tap),
    { revision: 0 }, { move: {} }, { ...tap(0), seat: 2 },
    move(0, { s: exact.s + 'x' }), move(0, { n: Infinity }), move(0, { s: '\ud800' }),
    move(0, JSON.parse('{"a":[{"__proto__":{}}]}')), move(0, { constructor: {} }),
    move(0, { a: { prototype: {} } }), move(0, JSON.parse('['.repeat(30) + '0' + ']'.repeat(30))),
  ]) await assert.rejects(send(body), { status: 400 });
  assert.equal(called, 0);
  result = null;
  await assert.rejects(send(move(0, exact)), { status: 400 });
  assert.equal(called, 1);
  for (const patch of [
    { state: [] }, { state: { n: NaN } }, { state: { s: 'é'.repeat(4092) } },
    { turn: 0 }, { turn: 3 }, { winner: 0 }, { turn: 0, winner: '1' },
  ]) {
    result = { state: {}, turn: 2, winner: null, ...patch };
    await assert.rejects(send(tap(0)), /Invalid match result|too large/);
  }
  assert.deepEqual(await request('host', path), start);
});

async function http(t) {
  const app = createArcade({ port: 0, dataDir: ':memory:' });
  t.after(() => app.close());
  const origin = 'http://127.0.0.1:' + (await app.listen()).port;
  return function client() {
    let cookie;
    return async (path, body, expected = 200, options = {}) => {
      const method = options.method ?? (body === undefined ? 'GET' : 'POST');
      const res = await fetch(origin + path, {
        method,
        headers: {
          origin, 'sec-fetch-site': 'same-origin', ...(cookie && { cookie }),
          ...(body !== undefined && { 'content-type': 'application/json' }), ...options.headers,
        },
        body: options.raw ?? JSON.stringify(body), duplex: 'half',
      });
      const data = await res.json();
      assert.equal(res.status, expected, method + ' ' + path + ' ' + (data.error || ''));
      assert.match(res.headers.get('cache-control'), /private, no-store/);
      assert.equal(res.headers.get('access-control-allow-origin'), null);
      const issued = res.headers.get('set-cookie');
      if (issued) {
        assert.equal(cookie, undefined);
        assert.match(issued, /^arcade_browser=[\w-]{43}; Path=\/api; HttpOnly; SameSite=Lax;/);
        cookie = issued.split(';')[0];
      }
      if (expected >= 400) {
        if (expected === 429) assert.ok(Number(res.headers.get('retry-after')) >= 1);
        assert.deepEqual(Object.keys(data).sort(), ['code', 'error']);
        return data.code;
      }
      if (path === '/api/games') return data.games;
      assert.deepEqual(Object.keys(data), ['match']);
      assert.deepEqual(Object.keys(data.match).sort(), [
        'expiresAt', 'gameId', 'id', 'joined', 'revision', 'seat', 'state', 'turn', 'updatedAt', 'winner',
      ]);
      return data.match;
    };
  };
}

test('a real Pocket Putt match supports a first shot before joining, anonymous resumption and a final result', async t => {
  const client = await http(t);
  const host = client(), guest = client(), visitor = client();
  await host('/api/games'); // Reuse the existing browser cookie, without a profile.
  const start = await host(root, { gameId: 'putt' }, 201);
  const path = root + '/' + start.id;
  assert.equal(start.seat, 1);
  assert.equal(start.joined, false);
  assert.equal(start.revision, 0);
  assert.equal(start.turn, 1);
  assert.equal(start.winner, null);
  assert.equal(start.gameId, 'putt');
  assert.deepEqual(await guest(path), { ...start, seat: 0 });
  assert.deepEqual(await host(path + '/join', {}), start);
  await guest(path + '/move', move(0), 403);
  await host(path + '/move', move(0, { ...shot, points: 99 }), 400);
  const first = await host(path + '/move', move(0));
  assert.deepEqual(first.state.strokes, [1, 0]);
  assert.equal(first.turn, 2);
  assert.equal(first.joined, false);
  await host(path + '/move', move(1), 409);
  let board = await guest(path + '/join', {});
  assert.deepEqual(board, { ...first, seat: 2, joined: true, updatedAt: board.updatedAt, expiresAt: board.expiresAt });
  await guest(path + '/move', move(0), 409);
  await visitor(path + '/join', {}, 409);
  await visitor(path + '/move', move(1), 403);
  while (board.winner === null) {
    assert.ok(board.revision < 36);
    const { turn, winner, state } = putt.play(board.state, board.turn, shot);
    const next = await (board.turn === 1 ? host : guest)(path + '/move', move(board.revision));
    assert.equal(next.revision, board.revision + 1);
    assert.equal(next.seat, board.turn);
    assert.equal(next.turn, turn);
    assert.equal(next.winner, winner);
    assert.deepEqual(next.state, state);
    board = next;
  }
  assert.equal(board.turn, 0);
  assert.ok([0, 1, 2].includes(board.winner));
  await host(path + '/move', move(board.revision), 409);
  assert.deepEqual(await visitor(path), { ...board, seat: 0 });
  assert.deepEqual(await host(path), { ...board, seat: 1 });
  assert.deepEqual(await guest(path), { ...board, seat: 2 });
});

test('match HTTP endpoints reject cross-origin traffic, malformed bodies, data injection and enumeration', async t => {
  const request = (await http(t))();
  const body = { gameId: 'putt' };
  const start = await request(root, body, 201);
  const path = root + '/' + start.id;
  await request(root, undefined, 405);
  await request(path + '/join', undefined, 405);
  await request(path + '/move', move(0), 405, { method: 'PUT' });
  for (const suffix of ['/abc', '/history', '/' + 'F'.repeat(32), '/' + '1'.repeat(32), '/' + start.id + '/state']) {
    await request(root + suffix, undefined, 404);
  }
  for (const headers of [
    { origin: 'null' }, { origin: 'https://other.example' }, { 'sec-fetch-site': 'cross-site' },
    { 'sec-fetch-site': 'same-site' },
  ]) {
    await request(root, body, 403, { headers });
    await request(path, undefined, 403, { headers });
    await request(path + '/join', {}, 403, { headers });
    await request(path + '/move', move(0), 403, { headers });
  }
  await request(root, body, 415, { headers: { 'content-type': 'text/plain' } });
  await request(root, body, 413, { raw: ' '.repeat(matchBodyBytes + 1) });
  const chunks = async function* () { yield ' '.repeat(matchBodyBytes); yield '{}'; };
  await request(root, body, 413, { raw: chunks() });
  for (const raw of ['null', '[]', '42', '{', Buffer.from([0xff]), '{"gameId":"putt","__proto__":{}}']) {
    await request(root, body, 400, { raw });
  }
  for (const input of [{}, { gameId: 'rush' }, { ...body, seed: 1 }, { ...body, state: {} }, { gameId: 'toString' }]) {
    await request(root, input, 400);
  }
  await request(path + '/join', { seat: 2 }, 400);
  await request(path + '/move', move(0), 400, { raw: '{"revision":0,"move":{"angle":1e500,"power":1}}' });
  await request(path + '/move', { ...move(0), winner: 1 }, 400);
  assert.deepEqual(await request(path), start);
});

test('rate limits survive cookie changes and distinguish ordinary polling, mutations and new matches', async t => {
  const client = await http(t);
  const create = { gameId: 'putt' };
  let path;
  for (let i = 0; i < matchHours.createMatch; i++) path = root + '/' + (await client()(root, create, 201)).id;
  await client()(root, create, 429);
  const spoof = { headers: { 'x-forwarded-for': '192.0.2.9' } };
  for (let i = matchHours.createMatch + 1; i < matchMinutes.writeMatch; i++) await client()(path + '/join', { seat: 3 }, 400);
  await client()(path + '/join', {}, 429, spoof);
  const viewer = client();
  for (let i = 0; i < matchMinutes.readMatch; i++) assert.equal((await viewer(path)).joined, false);
  await client()(path, undefined, 429, spoof);
});
