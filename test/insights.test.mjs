import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createArcade } from '../server/index.mjs';
import { insightStore } from '../server/insights.mjs';

const all = '/api/games/all/comments';
const adminKey = 'k'.repeat(40);

test('makers see visits to their published games, without their own', async t => {
  const app = createArcade({ port: 0, dataDir: ':memory:', adminKey });
  t.after(() => app.close());
  const home = 'http://127.0.0.1:' + (await app.listen()).port;
  const visitor = () => {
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
  const [maker, fan, guest, other] = [visitor(), visitor(), visitor(), visitor()];
  await maker('/api/profile/claim', { username: 'space_fox' }, 201);
  await other('/api/profile/claim', { username: 'turbo_otter' }, 201);
  const { submission } = await maker('/api/submissions', { title: 'Fox Run', description: 'Run through the woods.', controls: 'Tap to jump.',
    category: 'Arcade', url: 'https://games.example.com/fox', contact: 'ann@example.com', rights: true }, 201);
  const { id } = submission;
  const path = `/api/games/${id}/comments`;
  const visit = (played, seconds) => ({ visit: { played, seconds } });
  await fan(path, visit(true, 30)); // Waiting for review, so it isn't counted.
  await guest('/api/admin/submissions/' + id, { status: 'approved', note: '', expectedUpdatedAt: submission.updatedAt }, 200, 'PATCH');

  await fan(path, visit(true, 40));
  await fan(path, visit(false, 20)); // The same visit, after a break.
  await fan(path, visit(true, 30));
  await guest(path, visit(false, 0));
  await maker(path, visit(true, 500));
  await fan('/api/games/rush/comments', visit(true, 9)); // Slop's own games have no player as maker.
  await fan(`/api/games/${id}/state`, { saved: true }, 200, 'PUT');

  const stats = await maker(all + '?insights=1');
  const totals = { seen: 2, players: 1, plays: 2, seconds: 90 };
  assert.deepEqual(stats.total, totals);
  assert.deepEqual(stats.games, [{ id, ...totals }]);
  assert.equal(stats.days.length, 28);
  assert.deepEqual(stats.daily, [{ id, day: stats.days.at(-1), plays: 2 }]);
  assert.deepEqual(stats.saves, [{ id, saves: 1 }]);
  // Only the maker can see them.
  assert.deepEqual((await other(all + '?insights=1')).games, []);
  assert.equal((await guest(all + '?insights=1', null, 401)).code, 'PROFILE_REQUIRED');
  for (const bad of [{ played: 1, seconds: 1 }, { played: true, seconds: -1 }, { played: true, seconds: 3601 },
    { played: true, seconds: 1.5 }, { played: true, seconds: 1, day: '2020-01-01' }, null]) await fan(path, { visit: bad }, 400);
});

test('a database without the table gains it, and old visits and floods are limited', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE game_owners(game_id TEXT PRIMARY KEY, username TEXT);
    CREATE TABLE browser_states(game_id TEXT, saved INTEGER); INSERT INTO game_owners VALUES('g','fox')`);
  const store = insightStore(async list => list.map(([sql, ...args]) => db.prepare(sql).all(...args)), () => ({ visible: '1', args: [] }));
  const now = Date.parse('2026-12-31T12:00:00Z'), ago = days => now - days * 86_400_000;
  assert.deepEqual({ ...(await store.insights('fox', now)).total }, { seen: 0, players: 0, plays: 0, seconds: 0 });
  await store.visit('g', 'a', 1, 60, null, ago(95));
  await store.visit('g', 'a', 1, 60, null, ago(28));
  await store.visit('g', 'a', 1, 60, null, ago(27));
  for (let i = 0; i < 60; i++) await store.visit('g', 'b', 1, 3600, null, now);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM game_visits').get().n, 3);
  const { total, days } = await store.insights('fox', now);
  assert.deepEqual({ ...total }, { seen: 2, players: 2, plays: 51, seconds: 14460 });
  assert.deepEqual([days[0], days[27]], ['2026-12-04', '2026-12-31']);
});
