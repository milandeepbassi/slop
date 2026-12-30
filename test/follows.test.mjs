import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createArcade } from '../server/index.mjs';
import { followStore } from '../server/follows.mjs';

const path = '/api/games/all/comments';
const adminKey = 'k'.repeat(40);

async function arcade(t) {
  const app = createArcade({ port: 0, dataDir: ':memory:', adminKey });
  t.after(() => app.close());
  const home = 'http://127.0.0.1:' + (await app.listen()).port;
  return () => {
    let cookie = '';
    return async (url, data, expected = 200, method = data ? 'POST' : 'GET') => {
      const res = await fetch(home + url, { method, body: data && JSON.stringify(data), headers: { Origin: home, Cookie: cookie,
        ...(url.includes('/admin/') && { Authorization: 'Bearer ' + adminKey }), ...(data && { 'Content-Type': 'application/json' }) } });
      cookie = [cookie, ...res.headers.getSetCookie().map(c => c.split(';')[0])].filter(Boolean).join('; ');
      const body = await res.json();
      assert.equal(res.status, expected, url + ' ' + JSON.stringify(body));
      return body;
    };
  };
}

test('a follower sees published games only, and profiles count followers', async t => {
  const visitor = await arcade(t);
  const [maker, fan, guest] = [visitor(), visitor(), visitor()];
  await maker('/api/profile/claim', { username: 'space_fox' }, 201);
  await fan('/api/profile/claim', { username: 'turbo_otter' }, 201);
  const { submission } = await maker('/api/submissions', { title: 'Fox Run', description: 'Run through the woods.', controls: 'Tap to jump.',
    category: 'Arcade', url: 'https://games.example.com/fox', contact: 'ann@example.com', rights: true }, 201);
  assert.deepEqual(await fan(path + '?following=1'), { following: [], games: [] });
  // A game waiting for review stays private, even its ID.
  assert.deepEqual(await fan(path, { follow: 'Space_Fox', on: true }), { following: ['space_fox'], games: [] });
  await fan(path, { follow: 'space_fox', on: true });
  await guest('/api/admin/submissions/' + submission.id, { status: 'approved', note: '', expectedUpdatedAt: submission.updatedAt }, 200, 'PATCH');
  assert.deepEqual((await fan(path + '?following=1')).games, [{ id: submission.id, maker: 'space_fox' }]);
  const profile = async who => { const { player } = await who(path + '?player=space_fox'); return [player.followers, player.following]; };
  assert.deepEqual(await profile(fan), [1, true]);
  assert.deepEqual(await profile(maker), [1, false]);
  assert.deepEqual(await profile(guest), [1, false]);
  assert.deepEqual(await fan(path, { follow: 'space_fox', on: false }), { following: [], games: [] });
  assert.deepEqual(await profile(fan), [0, false]);
});

test('following needs a username, a real player and a plain request', async t => {
  const visitor = await arcade(t);
  const [fan, guest] = [visitor(), visitor()];
  await fan('/api/profile/claim', { username: 'turbo_otter' }, 201);
  assert.equal((await guest(path + '?following=1', null, 401)).code, 'PROFILE_REQUIRED');
  await guest(path, { follow: 'turbo_otter', on: true }, 401);
  await fan(path, { follow: 'turbo_otter', on: true }, 400);
  await fan(path, { follow: 'nobody_here', on: true }, 404);
  await fan(path, { follow: "x'--", on: true }, 404);
  for (const extra of [{}, { on: 1 }, { on: true, follower: 'space_fox' }]) await fan(path, { follow: 'space_fox', ...extra }, 400);
});

test('a database without the table gains it, and one player can follow up to 500', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE profiles(username TEXT PRIMARY KEY, profile_key TEXT UNIQUE);
    CREATE TABLE game_owners(game_id TEXT PRIMARY KEY, username TEXT)`);
  const add = db.prepare('INSERT INTO profiles VALUES(?,?)');
  for (let i = 0; i <= 501; i++) add.run('player' + i, 'key' + i);
  const store = followStore(async list => list.map(([sql, ...args]) => db.prepare(sql).all(...args)));
  const fan = { key: 'key0', username: 'player0' };
  assert.deepEqual(await store.followers('player1', fan), { followers: 0, following: false });
  for (let i = 1; i <= 500; i++) await store.follow(fan, 'player' + i, true);
  await assert.rejects(store.follow(fan, 'player501', true), { code: 'FOLLOW_LIMIT' });
  assert.equal((await store.follow(fan, 'player500', true)).following.length, 500);
});
