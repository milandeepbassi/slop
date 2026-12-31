import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createArcade } from '../server/index.mjs';
import { openStore } from '../server/store.mjs';
import { budgetConfig, studioFor } from '../server/gen/studio.mjs';
import { describeDesign, example, schema } from '../server/gen/design.mjs';
import { studioPoster } from '../server/gen/poster.mjs';

const minute = 60_000;
const january = Date.UTC(2028, 0, 1, 12);
const diagnostic = 'private fixture diagnostic';
const gameId = /^ai-[0-9a-f]{24}$/;
const file = id => 'games/' + id + '/v1/game.json';
const bytes = value => new TextEncoder().encode(JSON.stringify(value));

// Nothing in these tests reads deployment settings or contacts a provider.
// The single-use fake charges only an in-memory counter. The clock can move
// across an entire month without waiting for the background timer.
function simulation() {
  const sim = {
    clock: january, max: 25_000, cost: 15_000, runs: 0, reads: 0, writes: 0,
    objects: new Map(), inputs: [],
    env: { SLOP_AI_ENABLED: '1', SLOP_AI_SCHEDULED: '2d', SLOP_MONTHLY_USD: '3.10', SLOP_WEEKLY_USD: '0.10', SLOP_AI_INTERVAL_SECONDS: '60' },
    now: () => sim.clock,
    async generate() { return { costMicros: sim.cost, data: example(sim.runs) }; },
    makeProvider() {
      return {
        prepare(input) {
          if (sim.missing) throw new Error(diagnostic);
          sim.inputs.push(input);
          let used = false;
          return {
            maxMicros: sim.max,
            async run() {
              if (used) throw new Error('Attempt replayed');
              used = true;
              sim.runs++;
              return sim.generate();
            },
          };
        },
      };
    },
    assets: {
      async put(key, text, type) {
        sim.writes++;
        if (type !== 'application/json') throw new Error('Incorrect file type');
        sim.objects.set(key, new TextEncoder().encode(text));
      },
      async get(key) {
        sim.reads++;
        return sim.objects.get(key) ?? null;
      },
    },
  };
  return sim;
}

async function fixture(t, options = {}) {
  const sim = simulation();
  Object.assign(sim.env, options.env);
  const app = createArcade({
    dataDir: ':memory:', port: 0,
    generation: {
      env: sim.env, assets: options.noAssets ? null : sim.assets,
      now: sim.now, makeProvider: sim.makeProvider, schedule: false,
    },
  });
  t.after(() => app.close());
  const { port } = await app.listen();
  const base = 'http://127.0.0.1:' + port + '/api/';
  let cookie = '';
  async function api(path, { body, method = body ? 'POST' : 'GET', owner, expected = 200 } = {}) {
    const res = await fetch(base + path, {
      method, redirect: 'error',
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(cookie && { cookie }),
        ...(owner && { Authorization: 'Bearer ' + app.temporaryKey }),
      },
      body: body && JSON.stringify(body),
    });
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    assert.equal(res.status, expected, method + ' ' + path);
    assert.match(res.headers.get('cache-control'), /no-store/);
    const data = await res.json();
    assert.ok(!JSON.stringify(data).includes(diagnostic));
    return data;
  }
  return {
    sim, api, base, tick: app.studio.tick, status: () => api('generation'),
    games: async () => (await api('games')).games.filter(g => g.source === 'ai'),
    queue: () => api('admin/queue', { owner: true }),
    play: async (id, sessionId, expected) => api('games/' + id + '/play', { body: { sessionId }, expected }),
  };
}

test('a second job draws on the previous published recipe without an extra model call',async t=>{
  const {sim,tick}=await fixture(t)
  assert.equal((await tick()).state,'published')
  const prior=example(1)
  const reads=sim.reads
  sim.clock+=2*minute
  assert.equal((await tick()).state,'published')
  assert.equal(sim.runs,2)
  assert.equal(sim.reads,reads+2)
  const text=sim.inputs.at(-1).brief
  assert.ok(!text.includes(' / '+prior.hero+' / '))
  assert.ok(!text.includes('Build a '+prior.world+' at'))
  assert.ok(!text.includes('with pilot '+prior.pilot+' ('))
})

test('studio configuration accepts whole cents and rejects invalid limits and unbounded cadence', () => {
  assert.deepEqual(budgetConfig({}), { monthlyMicros: 250_000_000, cooldownMs: 3_600_000 });
  assert.deepEqual(budgetConfig({ SLOP_MONTHLY_USD: ' 0.29 ', SLOP_AI_INTERVAL_SECONDS: '60' }),
    { monthlyMicros: 290_000, cooldownMs: minute });
  assert.deepEqual(budgetConfig({ SLOP_MONTHLY_USD: '', SLOP_WEEKLY_USD: '60' }),
    { monthlyMicros: 250_000_000, weeklyMicros: 60_000_000, cooldownMs: 3_600_000 });
  for (const value of ['-1', '12.345', '1e2', 'n/a', '1000000', 'Infinity']) {
    assert.throws(() => budgetConfig({ SLOP_WEEKLY_USD: value }));
    assert.throws(() => budgetConfig({ SLOP_MONTHLY_USD: value }));
  }
  for (const value of ['0', '59', '-5', '60.5', '86401', '1e3', '']) {
    assert.throws(() => budgetConfig({ SLOP_AI_INTERVAL_SECONDS: value }));
  }
});

test('disabled, paused and unconfigured instances cannot spend', async t => {
  for (const options of [
    { env: { SLOP_AI_ENABLED: '0' } },
    { env: { SLOP_AI_ENABLED: '0', SLOP_SHOW_BUDGET: '1' } },
    { env: { SLOP_MONTHLY_USD: '0' } },
    { env: { SLOP_WEEKLY_USD: '0' } },
    { env: { SLOP_WEEKLY_USD: 'invalid' } },
    { env: { SLOP_MONTHLY_USD: 'invalid' } },
    { noAssets: true },
  ]) {
    const { status, tick, sim } = await fixture(t, options);
    const counter = await status();
    if (counter.visible) assert.equal(counter.state, 'paused');
    else assert.deepEqual(counter, { visible: false });
    assert.deepEqual(await tick(), { state: 'disabled' });
    assert.equal(sim.inputs.length, 0);
    assert.equal(sim.runs, 0);
  }
  const { status, tick, sim } = await fixture(t);
  sim.missing = true;
  assert.equal((await status()).state, 'paused');
  assert.deepEqual(await tick(), { state: 'unconfigured' });
  sim.missing = false;
  assert.equal((await status()).day.remainingMicros, 100_000);
  assert.equal(sim.runs, 0);
});

test('public reads never generate work, concurrent ticks reserve once and expose only safe counters', async t => {
  const { status, tick, api, games, sim } = await fixture(t);
  const initial = await status();
  assert.equal(initial.state, 'ready');
  assert.deepEqual(Object.keys(initial).sort(), ['day', 'month', 'state', 'totalGames', 'visible', 'week']);
  assert.deepEqual(initial.day, {
    limitMicros: 100_000, heldMicros: 0, remainingMicros: 100_000, games: 0,
    resetAt: '2028-01-02T00:00:00.000Z',
  });
  assert.equal(initial.week.limitMicros, 100_000);
  assert.equal(initial.week.resetAt, '2028-01-03T00:00:00.000Z');
  assert.equal(initial.month.limitMicros, 3_100_000);
  assert.equal(initial.month.resetAt, '2028-02-01T00:00:00.000Z');
  await api('generation', { body: { prompt: diagnostic }, expected: 401 });
  await api('generation?prompt=arbitrary-input&monthlyMicros=1');
  await api('games/ai-000000000000000000000000/recipe', { expected: 404 });
  assert.equal(sim.runs, 0);
  assert.equal(sim.reads, 0);
  const gate = Promise.withResolvers();
  const entered = Promise.withResolvers();
  sim.generate = async () => {
    entered.resolve();
    await gate.promise;
    return { data: example(1), costMicros: sim.cost };
  };
  const all = Promise.all(Array.from({ length: 16 }, () => tick()));
  await Promise.race([entered.promise, all]);
  try {
    const during = await status();
    assert.equal(during.state, 'building');
    assert.equal(during.day.heldMicros, sim.max);
    assert.equal(during.month.heldMicros, sim.max);
    assert.equal(during.day.remainingMicros, 100_000 - sim.max);
    assert.equal(during.totalGames, 0);
    assert.equal(sim.runs, 1);
    assert.deepEqual(await games(), []);
    assert.deepEqual(await tick(), { state: 'waiting' });
  } finally { gate.resolve(); }
  const results = await all;
  const added = results.filter(x => x.state === 'published');
  assert.equal(added.length, 1);
  assert.match(added[0].id, gameId);
  assert.ok(results.every(x => ['published', 'BUSY', 'waiting'].includes(x.state)));
  assert.equal(sim.runs, 1);
  assert.equal(sim.writes, 1);
  assert.equal(sim.reads, 1);
  assert.ok(sim.inputs.every(i => i.schema === schema && !i.brief.includes('arbitrary-input')));
  assert.equal((await games()).length, 1);
  const paid = await status();
  assert.equal(paid.day.heldMicros, 0);
  assert.equal(paid.day.remainingMicros, 100_000 - sim.cost);
  assert.equal(paid.month.remainingMicros, 3_100_000 - sim.cost);
  assert.deepEqual([paid.totalGames, paid.month.games, paid.day.games], [1, 1, 1]);
});

test('public posters use the approved recipe, support embeds and recheck reports before caching', async t => {
  const { base, api, tick, games, sim } = await fixture(t);
  const { id } = await tick();
  const [game] = await games();
  const embed = { Origin: 'https://example.org', 'Sec-Fetch-Site': 'cross-site' };
  const tags = new Map();
  for (const path of [game.art, game.shareArt]) {
    const url = new URL(path, base);
    const image = await fetch(url, { headers: embed });
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('content-type'), 'image/svg+xml');
    assert.equal(image.headers.get('cross-origin-resource-policy'), 'cross-origin');
    assert.equal(image.headers.get('access-control-allow-origin'), '*');
    assert.equal(image.headers.get('cache-control'), 'public, no-cache');
    assert.equal(image.headers.has('set-cookie'), false);
    assert.match(image.headers.get('content-security-policy'), /script-src 'none'.*sandbox/);
    const svg = await image.text();
    assert.ok(svg === studioPoster(example(1), path === game.shareArt));
    const tag = image.headers.get('etag');
    assert.ok(tag);
    tags.set(url, tag);
    const head = await fetch(url, { method: 'HEAD', headers: embed });
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('etag'), tag);
    assert.equal(Number(head.headers.get('content-length')), Buffer.byteLength(svg));
    assert.equal(await head.text(), '');
    const cached = await fetch(url, { headers: { ...embed, 'If-None-Match': '"older", W/' + tag } });
    assert.equal(cached.status, 304);
    assert.equal(await cached.text(), '');
  }
  assert.equal(new Set(tags.values()).size, 2);
  const path = 'games/' + id;
  assert.equal((await fetch(base + path + '/recipe', { headers: embed })).status, 403);
  assert.equal((await fetch(base + path + '/poster.svg', { method: 'POST', headers: embed })).status, 403);
  await api(path + '/report', { body: { reason: 'Unplayable' } });
  for (const [url, tag] of tags) {
    const hidden = await fetch(url, { headers: { ...embed, 'If-None-Match': tag } });
    assert.equal(hidden.status, 404);
    assert.match(hidden.headers.get('cache-control'), /no-store/);
  }
  assert.equal(sim.runs, 1);
});

test('a report hides the game and its recipe until explicit restoration, without changing credits', async t => {
  const { status, tick, api, games, queue, sim } = await fixture(t);
  const { id } = await tick();
  const path = 'games/' + id;
  const metadata = describeDesign(example(1));
  const counter = await status();
  const [game] = await games();
  assert.equal(game.id, id);
  assert.equal(game.title, metadata.title);
  assert.equal(game.source, 'ai');
  assert.equal(game.url, '/games/studio/index.html');
  assert.equal(game.playCount, 0);
  assert.deepEqual(await api(path + '/recipe'), { recipe: example(1), version: path.split('/').at(-1) });
  assert.ok(!JSON.stringify(game).includes(file(id)));
  assert.deepEqual(await api(path + '/report', { body: { reason: 'Unplayable' } }), { ok: true, quarantined: true });
  const reads = sim.reads;
  assert.deepEqual(await games(), []);
  await api(path, { expected: 404 });
  await api(path + '/recipe', { expected: 404 });
  assert.equal(sim.reads, reads);
  const blocked = await queue();
  assert.equal(blocked.submissions[0].status, 'hidden');
  assert.equal(blocked.reports[0].gameId, id);
  await api('admin/reports/' + blocked.reports[0].id + '/resolve', { body: {}, owner: true });
  await api(path + '/recipe', { expected: 404 });
  await api('admin/submissions/' + id, {
    method: 'PATCH', owner: true,
    body: { status: 'approved', expectedUpdatedAt: blocked.submissions[0].updatedAt },
  });
  assert.deepEqual(await api(path + '/recipe'), { recipe: example(1), version: path.split('/').at(-1) });
  assert.deepEqual(await api(path + '/report', { body: { reason: 'Duplicate' } }), { ok: true });
  assert.equal((await games())[0].id, id);
  assert.deepEqual(await status(), counter);
  assert.equal(sim.runs, 1);
});

test('a missing, invalid, oversized or mismatched recipe fails closed', async t => {
  const { tick, api, sim } = await fixture(t);
  const { id } = await tick();
  const route = 'games/' + id + '/recipe';
  const key = file(id);
  const saved = sim.objects.get(key);
  assert.ok(saved);
  sim.objects.delete(key);
  await api(route, { expected: 404 });
  for (const data of [
    new Uint8Array([123]), new Uint8Array(16385),
    bytes({ v: 2, id, design: example(1) }),
    bytes({ v: 1, id: 'ai-' + 'f'.repeat(24), design: example(1) }),
    bytes({ v: 1, id, design: { ...example(1), extra: diagnostic } }),
  ]) {
    sim.objects.set(key, data);
    await api(route, { expected: 404 });
  }
  sim.objects.set(key, saved);
  assert.deepEqual(await api(route), { recipe: example(1), version: id });
  assert.equal(sim.runs, 1);
});

test('two prime games, then only a fresh, valid play wakes production', async t => {
  const { tick, api, games, play, sim } = await fixture(t);
  const { id } = await tick();
  sim.clock += minute - 1;
  assert.equal((await tick()).state, 'waiting');
  sim.clock++;
  assert.equal((await tick()).state, 'published');
  sim.clock += minute;
  assert.equal((await tick()).state, 'quiet');
  await api('games/' + id + '/recipe');
  await games();
  await play(id, 'short', 400);
  await play('ai-' + '0'.repeat(24), 'nonexistent-game-session', 404);
  assert.equal((await tick()).state, 'quiet');
  assert.equal((await play(id, 'test-play-session-one')).game.playCount, 1);
  assert.equal(sim.runs, 2);
  assert.equal((await tick()).state, 'published');
  sim.clock += 60 * minute + 1;
  assert.equal((await tick()).state, 'quiet');
  assert.equal((await play(id, 'test-play-session-one')).game.playCount, 1);
  assert.equal((await tick()).state, 'quiet', 'A retry must not impersonate new activity');
  assert.equal((await play(id, 'test-play-session-two')).game.playCount, 2);
  assert.equal((await tick()).state, 'published');
  assert.equal(sim.runs, 4);
});

test('weekly and monthly ceilings block the provider, including when the actual cost might be lower', async t => {
  const { tick, status, sim } = await fixture(t);
  sim.max = 3_100_001;
  assert.equal((await status()).state, 'month');
  assert.equal((await tick()).state, 'MONTH_LIMIT');
  sim.max = 100_001;
  assert.equal((await status()).state, 'week');
  assert.equal((await tick()).state, 'WEEK_LIMIT');
  assert.equal(sim.runs, 0);
  sim.max = sim.cost = 100_000;
  assert.equal((await tick()).state, 'published');
  sim.clock += minute;
  assert.equal((await status()).day.remainingMicros, 0);
  assert.equal((await tick()).state, 'WEEK_LIMIT');
  assert.equal(sim.runs, 1);
});

test('everyone shares $60 a week unless the host says otherwise', async t => {
  const { status } = await fixture(t, { env: { SLOP_MONTHLY_USD: '250', SLOP_WEEKLY_USD: '' } });
  const { day, week, month } = await status();
  assert.deepEqual([day.limitMicros, week.limitMicros, month.limitMicros], [60_000_000, 60_000_000, 250_000_000]);
});

test('a day has no share of its own and the month still has its limit', async t => {
  const { tick, status, sim } = await fixture(t, { env: { SLOP_WEEKLY_USD: '1' } });
  const { day, week, month } = await status();
  assert.deepEqual([day.limitMicros, week.limitMicros, month.limitMicros], [1_000_000, 1_000_000, 3_100_000]);
  assert.equal(week.resetAt, '2028-01-03T00:00:00.000Z');
  sim.max = 1_000_001;
  assert.equal((await status()).state, 'week');
  assert.equal((await tick()).state, 'WEEK_LIMIT');
  sim.max = 3_100_001;
  assert.equal((await status()).state, 'month');
  assert.equal((await tick()).state, 'MONTH_LIMIT');
  assert.equal(sim.runs, 0);
  sim.max = 1_000_000;
  sim.clock = Date.UTC(2028, 0, 1, 23, 58); // A Saturday, so the week goes on.
  assert.equal((await tick()).state, 'published');
  sim.clock = Date.UTC(2028, 0, 2, 23, 58);
  assert.equal((await tick()).state, 'rollover');
});

test('no job starts close to the end of the month, and a new month keeps historical games only', async t => {
  const { tick, status, sim } = await fixture(t);
  sim.clock = Date.UTC(2028, 1, 29, 23, 50);
  assert.equal((await tick()).state, 'published');
  sim.clock = Date.UTC(2028, 1, 29, 23, 55, 1);
  assert.equal((await tick()).state, 'rollover');
  assert.equal(sim.runs, 1);
  sim.clock = Date.UTC(2028, 2, 1);
  const next = await status();
  assert.deepEqual([next.day.games, next.month.games, next.totalGames], [0, 0, 1]);
  assert.equal(next.month.remainingMicros, 3_100_000);
  assert.equal((await tick()).state, 'published');
  assert.equal((await status()).totalGames, 2);
});

test('uncertain billing consumes the maximum, invalid designs pay exact usage and three failures stop the day', async t => {
  const { tick, status, games, sim } = await fixture(t);
  sim.generate = async () => { throw new Error(diagnostic); };
  assert.deepEqual(await tick(), { state: 'failed', reason: 'provider' });
  assert.equal((await status()).day.remainingMicros, 75_000);
  sim.clock += minute;
  sim.generate = async () => ({ costMicros: sim.max + 1, data: example(1) });
  assert.deepEqual(await tick(), { state: 'failed', reason: 'provider' });
  assert.equal((await status()).day.remainingMicros, 50_000);
  sim.clock += minute;
  sim.generate = async () => ({ costMicros: 1234, data: { ...example(2), untrusted: diagnostic } });
  assert.deepEqual(await tick(), { state: 'failed', reason: 'design' });
  assert.equal((await status()).day.remainingMicros, 48_766);
  sim.clock += minute;
  assert.equal((await tick()).state, 'paused');
  assert.equal((await status()).state, 'paused');
  assert.deepEqual(await games(), []);
  assert.equal(sim.writes, 0);
  assert.equal(sim.runs, 3);
  sim.clock += 24 * 60 * minute;
  sim.generate = async () => ({ costMicros: 0, data: example(4) });
  assert.equal((await tick()).state, 'published');
  assert.equal((await status()).day.remainingMicros, 100_000);
});

test('failed asset writes or verification never publish a game and settle only the known cost', async t => {
  const { tick, status, api, games, sim } = await fixture(t);
  const put = sim.assets.put;
  sim.assets.put = async () => { throw new Error(diagnostic); };
  assert.deepEqual(await tick(), { state: 'failed', reason: 'storage' });
  sim.clock += minute;
  sim.assets.put = put;
  sim.assets.get = async () => bytes({ broken: true });
  assert.deepEqual(await tick(), { state: 'failed', reason: 'storage' });
  const [orphan] = sim.objects.keys();
  assert.ok(orphan);
  await api('games/' + orphan.split('/')[1] + '/recipe', { expected: 404 });
  assert.deepEqual(await games(), []);
  const s = await status();
  assert.equal(s.totalGames, 0);
  assert.equal(s.day.remainingMicros, 100_000 - 2 * sim.cost);
  assert.equal(s.day.heldMicros, 0);
});

test('a duplicate generated title cannot overwrite the first recipe or double-count successful games', async t => {
  const { tick, status, api, games, sim } = await fixture(t);
  sim.generate = async () => ({ costMicros: sim.cost, data: example(5) });
  const first = await tick();
  sim.clock += minute;
  assert.deepEqual(await tick(), { state: 'failed', reason: 'publish' });
  assert.deepEqual((await games()).map(game => game.id), [first.id]);
  assert.deepEqual(await api('games/' + first.id + '/recipe'), { recipe: example(5), version: first.id });
  const s = await status();
  assert.equal(s.totalGames, 1);
  assert.equal(s.day.games, 1);
  assert.equal(s.day.remainingMicros, 100_000 - 2 * sim.cost);
});

for (const stage of ['provider', 'storage']) {
  test('expiry during ' + stage + ' retains the reservation without publishing a game', async t => {
    const { tick, status, games, queue, sim } = await fixture(t);
    if (stage === 'provider') {
      sim.generate = async () => {
        sim.clock += 5 * minute + 1;
        return { costMicros: sim.cost, data: example(3) };
      };
    } else {
      const get = sim.assets.get;
      sim.assets.get = async key => {
        sim.clock += 5 * minute + 1;
        return get(key);
      };
    }
    assert.equal((await tick()).state, 'unconfirmed');
    const counter = await status();
    assert.equal(counter.totalGames, 0);
    assert.equal(counter.day.remainingMicros, 100_000 - sim.max);
    assert.equal(counter.day.heldMicros, 0);
    assert.deepEqual(await games(), []);
    assert.deepEqual((await queue()).submissions, []);
  });
}

test('a late reply cannot publish after another job has reclaimed the slot', async t => {
  const { tick, status, games, sim } = await fixture(t);
  const entered = Promise.withResolvers();
  const retry = Promise.withResolvers();
  sim.generate = async () => {
    const seed = sim.runs;
    if (seed === 1) {
      entered.resolve();
      await retry.promise;
    }
    return { costMicros: sim.cost, data: example(seed) };
  };
  const late = tick();
  await Promise.race([entered.promise, late]);
  let published;
  try {
    sim.clock += 6 * minute + 1;
    published = await tick();
    assert.equal(published.state, 'published');
  } finally { retry.resolve(); }
  assert.deepEqual(await late, { state: 'unconfirmed' });
  assert.deepEqual((await games()).map(game => game.id), [published.id]);
  const current = await status();
  assert.equal(current.totalGames, 1);
  assert.equal(current.day.remainingMicros, 100_000 - sim.max - sim.cost);
});

for (const committed of [false, true]) {
  const phase = committed ? 'after' : 'before';
  test('losing contact ' + phase + ' publication commits cannot create an uncharged retry', async t => {
    const store = openStore(':memory:', []);
    t.after(() => store.close());
    const sim = simulation();
    const studio = studioFor({
      ...sim, store: {
        ...store,
        async publishGenerated(...args) {
          if (committed) await store.publishGenerated(...args);
          throw new Error(diagnostic);
        },
      },
    });
    assert.deepEqual(await studio.tick(), { state: 'unconfirmed' });
    const counter = await studio.status();
    assert.equal(counter.day.remainingMicros, 100_000 - (committed ? sim.cost : sim.max));
    assert.equal(counter.totalGames, Number(committed));
    assert.equal(store.games().length, Number(committed));
    assert.equal((await studio.tick()).state, 'waiting');
    assert.equal(sim.runs, 1);
  });
}
