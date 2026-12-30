import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createArcade } from '../server/index.mjs';
import { scoreSchema, scoreStore } from '../server/scores.mjs';

const path = '/api/games/rush/comments';

async function arcade(t) {
  const app = createArcade({ port: 0, dataDir: ':memory:' });
  t.after(() => app.close());
  const home = 'http://127.0.0.1:' + (await app.listen()).port;
  return () => {
    const cookies = new Map();
    return async (url, data, expected = 200) => {
      const res = await fetch(home + url, {
        method: data ? 'POST' : 'GET',
        headers: { Origin: home, Cookie: [...cookies].map(([k, v]) => k + '=' + v).join('; '),
          ...(data && { 'Content-Type': 'application/json' }) },
        body: data && JSON.stringify(data),
      });
      for (const header of res.headers.getSetCookie()) {
        const [name, value] = header.split(';')[0].split('=');
        if (value) cookies.set(name, value); else cookies.delete(name);
      }
      const body = await res.json();
      assert.equal(res.status, expected, url + ' ' + JSON.stringify(body));
      return body;
    };
  };
}

test('players keep one best score each, in order, and guests get a name', async t => {
  const browser = await arcade(t);
  const [ann, bob, reader] = [browser(), browser(), browser()];
  assert.deepEqual(await reader(path + '?scores=1'), { scores: [], mine: null, players: 0 });
  await ann(path, { score: 50 });
  const first = await bob(path, { score: 80 });
  assert.equal(first.mine.rank, 1);
  assert.match(first.mine.author, /^[A-Z][a-z]+ [A-Z][a-z]+ \d{3}$/);
  // A worse run changes nothing. A tie goes to whoever got there first.
  assert.equal((await bob(path, { score: 10 })).mine.score, 80);
  const tied = await ann(path, { score: 80 });
  assert.equal(tied.mine.rank, 2);
  assert.deepEqual(tied.scores.map(s => [s.rank, s.score, s.mine]), [[1, 80, false], [2, 80, true]]);
  const board = await reader(path + '?scores=1');
  assert.equal(board.mine, null);
  assert.equal(board.players, 2);
  assert.deepEqual(Object.keys(board.scores[0]).sort(), ['author', 'mine', 'rank', 'score']);
  assert.equal((await reader(path)).commentCount, 0);
  assert.equal((await reader('/api/games/stack/comments?scores=1')).players, 0);
});

test('a guest score moves to the username its player claims', async t => {
  const browser = await arcade(t);
  const ann = browser();
  await ann(path, { score: 90 });
  await ann('/api/profile/claim', { username: 'space_fox' }, 201);
  const board = await ann(path, { score: 40 });
  assert.equal(board.players, 1);
  assert.deepEqual(board.mine, { rank: 1, author: '@space_fox', score: 90 });
  assert.equal((await ann(path, { score: 95 })).mine.score, 95);
});

test('invalid scores, unknown games and other fields are refused', async t => {
  const ann = (await arcade(t))();
  for (const score of [0, -1, 1.5, '9', null, 1e12]) await ann(path, { score }, 400);
  await ann(path, { score: 5, author: '@space_fox' }, 400);
  await ann(path, { score: 5, version: 'ai-' + '0'.repeat(24) }, 400);
  await ann('/api/games/nothing/comments', { score: 5 }, 404);
  await ann('/api/games/nothing/comments?scores=1', null, 404);
  assert.equal((await ann(path + '?scores=1')).players, 0);
  assert.equal((await ann(path, { text: 'Hello' }, 401)).code, 'PROFILE_REQUIRED');
});

test('a database without the table gains it on first use', async () => {
  const ran = [];
  let ready = false;
  const store = scoreStore(async statements => {
    if (statements[0][0] === scoreSchema[0]) { ready = true; ran.push('create'); return []; }
    ran.push('read');
    if (!ready) throw new Error('D1_ERROR: no such table: game_scores: SQLITE_ERROR');
    return [[{ title: 'Rush' }], [], [], [{ players: 0 }]];
  }, () => ({ lookup: ['SELECT 1'] }), () => ({ key: 'a', guest: 'a' }));
  assert.equal((await store.scores('rush', '', 'x')).players, 0);
  assert.deepEqual(ran, ['read', 'create', 'read']);
});
