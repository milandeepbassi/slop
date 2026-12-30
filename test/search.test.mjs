import assert from 'node:assert/strict';
import test from 'node:test';
import { matchRequest } from '../server/matches.mjs';
import { digest, openStore } from '../server/store.mjs';

const game = {
  start: () => ({ state: { moves: 0 }, turn: 1, winner: null }),
  play: (state, seat) => ({ state: { moves: state.moves + 1 }, turn: 3 - seat, winner: null }),
};

function fixture(t) {
  const store = openStore(':memory:', []);
  t.after(() => store.close());
  const db = store.generationDb, rules = { golf: game, pool: game };
  let clock = Date.UTC(2027, 0, 1);
  const charged = [];
  async function send(who, body, suffix = '') {
    const [data] = await matchRequest({
      db, rules, now: () => clock, path: '/api/matches' + suffix, method: body ? 'POST' : 'GET',
      browser: () => digest(who), readBody: () => body, charge: group => { charged.push(group); },
    });
    return data;
  }
  return {
    db, rules, charged, send, advance: ms => { clock += ms; },
    here: who => send(who, { here: true }),
    search: async (who, gameId = 'golf') => (await send(who, { gameId, search: true })).match,
    read: async (who, id) => (await send(who, null, '/' + id)).match,
  };
}

test('two searches share a match, and the first player hears about it once', async t => {
  const { search, here, read } = fixture(t);
  const host = await search('ann');
  assert.deepEqual([host.seat, host.joined, host.searching], [1, false, true]);
  assert.equal((await read('ann', host.id)).searching, true);
  assert.equal((await here('ann')).found, null);
  const guest = await search('bob');
  assert.deepEqual([guest.id, guest.seat, guest.joined, guest.searching], [host.id, 2, true, undefined]);
  assert.equal((await read('ann', host.id)).searching, undefined);
  assert.deepEqual((await here('ann')).found, { gameId: 'golf', id: host.id });
  assert.equal((await here('ann')).found, null);
  assert.equal((await search('cat')).seat, 1);
});

test('searching together never leaves two people waiting for the same game', async t => {
  const { search, db } = fixture(t);
  const matches = await Promise.all(Array.from({ length: 12 }, (_, i) => search('player' + i)));
  assert.equal(new Set(matches.map(m => m.id)).size, 6);
  assert.equal(matches.filter(m => m.seat === 2).length, 6);
  assert.equal(await db.prepare('SELECT count(*) AS n FROM matches WHERE guest_hash IS NULL').first('n'), 0);
});

test('a player is never matched with themselves and repeat searches keep one match', async t => {
  const { search, here } = fixture(t);
  const first = await search('ann');
  assert.equal((await search('ann')).id, first.id);
  assert.deepEqual((await here('ann')).waiting, []);
  // Moving to another game withdraws the first offer.
  const second = await search('ann', 'pool');
  assert.notEqual(second.id, first.id);
  assert.deepEqual((await here('bob')).waiting.map(w => w.gameId), ['pool']);
  assert.equal((await search('bob')).seat, 1);
});

test('a waiting player is offered to others only while they stay on Slop', async t => {
  const { search, here, send, advance } = fixture(t);
  const match = await search('ann');
  await send('ann', { revision: 0, move: {} }, '/' + match.id + '/move');
  for (let i = 0; i < 6; i++) { advance(30_000); await here('ann'); }
  assert.deepEqual((await here('bob')).waiting.map(w => w.gameId), ['golf']);
  advance(91_000);
  assert.deepEqual((await here('bob')).waiting, []);
  assert.equal((await search('bob')).seat, 1);
  // Coming back resumes the old search, but the waiting player goes first.
  assert.equal((await search('ann')).seat, 2);
});

test('a friend can still take the seat by link, and private matches are never offered', async t => {
  const { search, here, send } = fixture(t);
  await send('zoe', { gameId: 'golf' });
  assert.deepEqual((await here('bob')).waiting, []);
  const match = await search('ann');
  assert.equal((await send('friend', {}, '/' + match.id + '/join')).match.seat, 2);
  assert.deepEqual((await here('bob')).waiting, []);
  assert.equal((await search('bob')).seat, 1);
});

test('the live count holds each browser once and drops the ones that left', async t => {
  const { here, advance, charged, db } = fixture(t);
  await here('ann');
  await here('ann');
  assert.equal((await here('bob')).online, 2);
  advance(60_000);
  await here('ann');
  advance(61_000);
  assert.deepEqual(await here('ann'), { online: 1, waiting: [], found: null });
  assert.ok(charged.every(group => group === 'checkIn'));
  const { browser } = await db.prepare('SELECT browser FROM players_here').first();
  assert.ok(browser !== 'ann' && browser !== digest('ann'));
});

test('games without rules, stray fields and removed games are refused', async t => {
  const { send, search, here, rules } = fixture(t);
  for (const body of [{ here: 1 }, { here: true, gameId: 'golf' }, { gameId: 'golf', search: 'yes' },
    { gameId: 'golf', search: true, seed: 1 }, { gameId: 'toString', search: true }, { search: true }]) {
    await assert.rejects(send('ann', body), { status: 400 });
  }
  await search('ann');
  delete rules.golf;
  assert.deepEqual((await here('bob')).waiting, []);
});
