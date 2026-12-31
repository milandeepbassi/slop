import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createBudget } from '../server/gen/budget.mjs';

const schema = readFileSync(new URL('../server/gen/budget.sql', import.meta.url), 'utf8');
const dayMs = 86_400_000;
const start = Date.UTC(2028, 0, 1);
const iso = ms => new Date(ms).toISOString();

// Independent clients share only the database. Yield at the batch boundary
// so all competing callers can see the same prior state before any writes.
function fixture(t) {
  const sql = new DatabaseSync(':memory:');
  t.after(() => sql.close());
  function migrate() {
    for (const s of schema.split(';').map(s => s.trim()).filter(Boolean)) {
      assert.match(s, /^CREATE (?:TABLE|INDEX) IF NOT EXISTS /i);
      sql.exec(s);
    }
  }
  migrate();
  let clock = start;
  let abort = false;
  function prepare(text, params = []) {
    return {
      bind: (...values) => prepare(text, values),
      first: async () => sql.prepare(text).get(...params) ?? null,
      all: async () => ({ results: sql.prepare(text).all(...params) }),
      execute: () => ({ success: true, results: sql.prepare(text).all(...params) }),
    };
  }
  const db = {
    prepare,
    async batch(statements) {
      await Promise.resolve();
      sql.exec('BEGIN IMMEDIATE');
      try {
        const results = statements.map(s => s.execute());
        if (abort) {
          abort = false;
          throw new Error('Storage unavailable');
        }
        sql.exec('COMMIT');
        return results;
      } catch (e) {
        sql.exec('ROLLBACK');
        throw e;
      }
    },
  };
  return {
    sql,
    ledger: options => createBudget(db, { now: () => clock, ...options }),
    at: ms => { clock = ms; },
    tick: ms => { clock += ms; },
    abortNext: () => { abort = true; },
    attempts: () => sql.prepare('SELECT * FROM generation_budget ORDER BY seq').all(),
    migrate,
  };
}

test('exact UTC split in short, long, leap and non-leap months, down to a single microdollar', async t => {
  const f = fixture(t);
  const defaults = await f.ledger().snapshot();
  assert.deepEqual(defaults.month, {
    limitMicros: 250_000_000, spentMicros: 0, heldMicros: 0, remainingMicros: 250_000_000,
    games: 0, failures: 0, resetAt: '2028-02-01T00:00:00.000Z',
  });
  assert.equal(defaults.day.limitMicros, 8_070_000);
  f.at(start + 13 * dayMs);
  assert.equal((await f.ledger().snapshot()).day.limitMicros, 8_070_000);
  f.at(start + 14 * dayMs);
  assert.equal((await f.ledger().snapshot()).day.limitMicros, 8_060_000);
  assert.equal(defaults.nextAttemptAt, null);
  assert.equal(defaults.busy, false);
  for (const [year, month, length] of [[2027, 1, 28], [2028, 1, 29], [2100, 1, 28], [2028, 3, 30], [2028, 11, 31]]) {
    for (const monthlyMicros of [0, 1, 30, 300_000, 310_000, 310_001, 250_000_000, 481_983_221, Number.MAX_SAFE_INTEGER]) {
      const ledger = f.ledger({ monthlyMicros });
      let total = 0;
      for (let d = 1; d <= length; d++) {
        const midnight = Date.UTC(year, month, d);
        f.at(midnight + dayMs - 1);
        const { day, month: current } = await ledger.snapshot();
        const unit = [310_000, 250_000_000].includes(monthlyMicros) ? 10_000 : 1;
        const allocation = (Math.floor(monthlyMicros / unit / length) + Number(d <= monthlyMicros / unit % length)) * unit;
        assert.equal(day.limitMicros, allocation);
        assert.equal(day.remainingMicros, allocation);
        assert.equal(day.resetAt, iso(midnight + dayMs));
        assert.equal(current.resetAt, iso(Date.UTC(year, month + 1, 1)));
        total += day.limitMicros;
      }
      assert.equal(total, monthlyMicros);
    }
  }
});

test('no daily rollover, month cap survives lower limits and zero pauses all new work', async t => {
  const f = fixture(t);
  const original = f.ledger({ monthlyMicros: 3100 });
  const { id } = await original.reserve(100);
  await original.settle(id, { success: true, actualMicros: 55 });
  f.tick(dayMs);
  const second = await original.snapshot();
  assert.equal(second.day.remainingMicros, 100);
  assert.equal(second.month.remainingMicros, 3045);
  assert.equal(second.day.games, 0);
  assert.equal(second.month.games, 1);
  const lower = f.ledger({ monthlyMicros: 56 });
  assert.equal((await lower.reserve(2)).code, 'MONTH_LIMIT');
  const end = await lower.reserve(1);
  assert.equal(end.budget.month.remainingMicros, 0);
  await lower.settle(end.id, { success: false });
  f.tick(dayMs);
  assert.equal((await lower.reserve(1)).code, 'MONTH_LIMIT');
  assert.equal((await f.ledger({ monthlyMicros: 0 }).reserve(1)).code, 'MONTH_LIMIT');
  assert.equal((await f.ledger({ monthlyMicros: 50 }).snapshot()).month.remainingMicros, 0);
  assert.equal((await original.snapshot()).month.remainingMicros, 3044);
  f.at(Date.UTC(2028, 1, 1));
  const reset = await lower.snapshot();
  assert.equal(reset.month.remainingMicros, 56);
  assert.equal(reset.month.games, 0);
  assert.equal(reset.month.failures, 0);
  assert.equal(reset.totalGames, 1);
  assert.equal(reset.totalFailures, 1);
  assert.ok((await lower.reserve(2)).ok);
});

test('active lock spans leap midnight and year boundary, counting jobs against their original periods', async t => {
  const f = fixture(t);
  const ledger = f.ledger();
  f.at(Date.UTC(2028, 1, 29) - 500);
  const first = await ledger.reserve(500);
  f.tick(500);
  const busy = await ledger.snapshot();
  assert.equal(busy.day.heldMicros, 0);
  assert.equal(busy.month.heldMicros, 500);
  assert.equal(busy.day.resetAt, '2028-03-01T00:00:00.000Z');
  assert.equal((await ledger.reserve(1)).code, 'BUSY');
  const paid = await ledger.settle(first.id, { success: true, actualMicros: 7 });
  assert.equal(paid.budget.day.spentMicros, 0);
  assert.equal(paid.budget.month.spentMicros, 7);
  assert.equal(paid.budget.month.games, 1);
  f.at(Date.UTC(2029, 0, 1) - 500);
  const year = await ledger.reserve(80);
  f.tick(500);
  const january = await ledger.snapshot();
  assert.equal(january.month.heldMicros, 0);
  assert.equal(january.busy, true);
  assert.equal((await ledger.reserve(1)).code, 'BUSY');
  const after = await ledger.settle(year.id, { success: true, actualMicros: 6 });
  assert.equal(after.budget.month.spentMicros, 0);
  assert.equal(after.budget.totalGames, 2);
  f.tick(60_000);
  const next = await ledger.reserve(3);
  assert.equal(next.budget.month.games, 0);
  assert.equal(next.budget.totalGames, 2);
  assert.equal(next.budget.month.heldMicros, 3);
});

test('a week runs from Monday to Sunday in UTC, across months and years, and a day has no limit of its own', async t => {
  const f = fixture(t);
  const defaults = await f.ledger({ weeklyMicros: 60_000_000 }).snapshot();
  assert.deepEqual(defaults.week, {
    limitMicros: 60_000_000, spentMicros: 0, heldMicros: 0, remainingMicros: 60_000_000,
    games: 0, failures: 0, resetAt: '2028-01-03T00:00:00.000Z',
  });
  assert.equal(defaults.day.limitMicros, 60_000_000);
  assert.equal(defaults.day.resetAt, '2028-01-02T00:00:00.000Z');
  assert.equal(defaults.nextAttemptAt, null);
  assert.equal(defaults.busy, false);
  for (const monday of [Date.UTC(2026, 11, 28), Date.UTC(2028, 1, 28), Date.UTC(2100, 1, 22), Date.UTC(1970, 0, 5)]) {
    assert.equal(new Date(monday).getUTCDay(), 1);
    for (const clock of [monday, monday + 3 * dayMs + 5, monday + 7 * dayMs - 1]) {
      f.at(clock);
      assert.equal((await f.ledger({ weeklyMicros: 1 }).snapshot()).week.resetAt, iso(monday + 7 * dayMs));
    }
  }
  for (const weeklyMicros of [0, 1, 481_983_221, Number.MAX_SAFE_INTEGER])
    assert.equal((await f.ledger({ weeklyMicros }).snapshot()).week.remainingMicros, weeklyMicros);
});

test('only one competing caller can reserve or settle the same money', async t => {
  const f = fixture(t);
  const clients = Array.from({ length: 64 }, () => f.ledger({ weeklyMicros: 100 }));
  const prior = await Promise.all(clients.map(c => c.snapshot()));
  assert.ok(prior.every(s => !s.busy && s.day.remainingMicros === 100));
  const requests = await Promise.all(clients.map((c, i) => c.reserve(80, 'job-' + i)));
  const winners = requests.filter(r => r.ok);
  assert.equal(winners.length, 1);
  assert.equal(requests.filter(r => r.code === 'BUSY').length, 63);
  const { id, budget } = winners[0];
  assert.equal(budget.day.heldMicros, 80);
  assert.equal(budget.week.heldMicros, 80);
  assert.equal(budget.day.spentMicros, 0);
  assert.equal(budget.day.remainingMicros, 20);
  assert.equal(budget.nextAttemptAt, iso(start + 360_000));
  assert.equal(JSON.stringify(budget).includes(id), false);
  f.migrate();
  assert.deepEqual(await clients[0].snapshot(), budget);
  f.tick(10_000);
  const settlements = await Promise.all(clients.map(c => c.settle(id, { success: true, actualMicros: 39 })));
  assert.equal(settlements.filter(r => r.ok).length, 1);
  assert.equal(settlements.filter(r => r.code === 'ALREADY_SETTLED').length, 63);
  const s = await clients[0].snapshot();
  assert.equal(s.day.spentMicros, 39);
  assert.equal(s.day.remainingMicros, 61);
  assert.equal(s.week.games, 1);
  assert.equal(s.totalGames, 1);
  assert.equal(s.nextAttemptAt, iso(start + 70_000));
  f.tick(59_999);
  assert.equal((await clients[0].reserve(1)).code, 'COOLDOWN');
  f.tick(1);
  assert.equal((await clients[0].reserve(1, id)).code, 'DUPLICATE');
  assert.equal((await clients[0].reserve(62)).code, 'WEEK_LIMIT');
  assert.equal(f.attempts().length, 1);
  assert.equal((await clients[0].reserve(61)).ok, true);
});

test('unknown outcomes keep the full charge, known failures settle exactly, excess cannot exceed a hold', async t => {
  const f = fixture(t);
  const ledger = f.ledger({ weeklyMicros: 100, cooldownMs: 2000 });
  const samples = [
    [20, { success: false }, 20],
    [20, { success: false, actualMicros: 0 }, 0],
    [20, { success: false, actualMicros: 3 }, 3],
    [20, { success: true, actualMicros: 5000 }, 20],
    [20, { success: true, actualMicros: null }, 20],
    [20, { success: true, actualMicros: 9 }, 9],
    [28, { success: true, actualMicros: 28 }, 28],
  ];
  let used = 0;
  for (const [hold, result, charged] of samples) {
    const attempt = await ledger.reserve(hold);
    assert.ok(attempt.ok);
    assert.equal(attempt.budget.day.remainingMicros, 100 - used - hold);
    const settled = await ledger.settle(attempt.id, result);
    assert.ok(settled.ok);
    used += charged;
    assert.equal(settled.budget.day.spentMicros, used);
    assert.equal(settled.budget.week.heldMicros, 0);
    assert.equal((await ledger.reserve(1)).code, 'COOLDOWN');
    f.tick(2000);
  }
  assert.equal((await ledger.reserve(1)).code, 'WEEK_LIMIT');
  const snapshot = await ledger.snapshot();
  assert.equal(snapshot.totalGames, 4);
  assert.equal(snapshot.totalFailures, 3);
  assert.equal(snapshot.week.remainingMicros, 0);
  assert.deepEqual(f.attempts().map(r => r.charged_micros), samples.map(s => s[2]));
});

test('a five-minute crash expires exactly once, cannot be refunded later and never permanently locks the queue', async t => {
  const f = fixture(t);
  const ledger = f.ledger({ weeklyMicros: 60_000_000 });
  const { id } = await ledger.reserve(12345);
  f.tick(299_999);
  assert.equal((await ledger.reserve(1)).code, 'BUSY');
  assert.equal((await ledger.snapshot()).day.heldMicros, 12345);
  f.tick(1);
  const restarted = f.ledger({ weeklyMicros: 60_000_000 });
  const s = await restarted.snapshot();
  assert.equal(s.busy, false);
  assert.equal(s.day.heldMicros, 0);
  assert.equal(s.day.spentMicros, 12345);
  assert.equal(s.week.failures, 1);
  assert.equal(s.totalFailures, 1);
  assert.equal(s.nextAttemptAt, iso(start + 360_000));
  const late = await restarted.settle(id, { success: true, actualMicros: 0 });
  assert.equal(late.code, 'EXPIRED');
  assert.deepEqual(late.budget, s);
  assert.equal((await restarted.reserve(1)).code, 'COOLDOWN');
  f.tick(60_000);
  const next = await restarted.reserve(88);
  assert.ok(next.ok);
  assert.equal((await restarted.settle(id, { success: true, actualMicros: 1 })).code, 'EXPIRED');
  assert.equal((await restarted.settle('missing', { success: false })).code, 'NOT_FOUND');
  assert.deepEqual(await restarted.snapshot(), next.budget);
  assert.equal(next.budget.totalFailures, 1);
  assert.equal(next.budget.day.heldMicros, 88);
});

test('the week can be spent in a day, survives lower limits and refills on Monday', async t => {
  const f = fixture(t);
  const monday = Date.UTC(2028, 0, 3);
  f.at(monday);
  const original = f.ledger({ weeklyMicros: 100 });
  const { id } = await original.reserve(100);
  await original.settle(id, { success: true, actualMicros: 55 });
  f.tick(dayMs);
  const second = await original.snapshot();
  assert.equal(second.week.remainingMicros, 45);
  assert.equal(second.day.games, 0);
  assert.equal(second.week.games, 1);
  assert.equal((await original.reserve(46)).code, 'WEEK_LIMIT');
  const lower = f.ledger({ weeklyMicros: 56 });
  assert.equal((await lower.reserve(2)).code, 'WEEK_LIMIT');
  const end = await lower.reserve(1);
  assert.equal(end.budget.week.remainingMicros, 0);
  await lower.settle(end.id, { success: false });
  f.at(monday + 7 * dayMs - 1);
  assert.equal((await lower.reserve(1)).code, 'WEEK_LIMIT');
  assert.equal((await f.ledger({ weeklyMicros: 0 }).reserve(1)).code, 'WEEK_LIMIT');
  assert.equal((await f.ledger({ weeklyMicros: 50 }).snapshot()).week.remainingMicros, 0);
  assert.equal((await original.snapshot()).week.remainingMicros, 44);
  f.tick(1);
  const reset = await lower.snapshot();
  assert.equal(reset.week.remainingMicros, 56);
  assert.equal(reset.week.games, 0);
  assert.equal(reset.week.failures, 0);
  assert.equal(reset.totalGames, 1);
  assert.equal(reset.totalFailures, 1);
  assert.ok((await lower.reserve(2)).ok);
});

test('a job that crosses midnight or the end of the week counts where it started', async t => {
  const f = fixture(t);
  const ledger = f.ledger({ weeklyMicros: 60_000_000 });
  f.at(Date.UTC(2028, 1, 29) - 500);
  const first = await ledger.reserve(500);
  f.tick(500);
  const busy = await ledger.snapshot();
  assert.equal(busy.day.heldMicros, 0);
  assert.equal(busy.week.heldMicros, 500);
  assert.equal(busy.day.resetAt, '2028-03-01T00:00:00.000Z');
  assert.equal((await ledger.reserve(1)).code, 'BUSY');
  const paid = await ledger.settle(first.id, { success: true, actualMicros: 7 });
  assert.equal(paid.budget.day.spentMicros, 0);
  assert.equal(paid.budget.week.spentMicros, 7);
  assert.equal(paid.budget.week.games, 1);
  f.at(Date.UTC(2029, 0, 1) - 500); // A Monday, so a new week and a new year.
  const year = await ledger.reserve(80);
  f.tick(500);
  const january = await ledger.snapshot();
  assert.equal(january.week.heldMicros, 0);
  assert.equal(january.busy, true);
  assert.equal((await ledger.reserve(1)).code, 'BUSY');
  const after = await ledger.settle(year.id, { success: true, actualMicros: 6 });
  assert.equal(after.budget.week.spentMicros, 0);
  assert.equal(after.budget.totalGames, 2);
  f.tick(60_000);
  const next = await ledger.reserve(3);
  assert.equal(next.budget.week.games, 0);
  assert.equal(next.budget.totalGames, 2);
  assert.equal(next.budget.week.heldMicros, 3);
});

test('transactions roll back atomically and stale recovery admits one caller after a crash', async t => {
  const f = fixture(t);
  const ledger = f.ledger();
  const before = await ledger.snapshot();
  f.abortNext();
  await assert.rejects(ledger.reserve(98, 'retry'), /Storage unavailable/);
  assert.deepEqual(await ledger.snapshot(), before);
  const job = await ledger.reserve(98, 'retry');
  f.abortNext();
  await assert.rejects(ledger.settle(job.id, { success: true, actualMicros: 5 }), /Storage unavailable/);
  assert.deepEqual(await ledger.snapshot(), job.budget);
  f.tick(360_000);
  const claims = await Promise.all(Array.from({ length: 20 }, () => f.ledger().reserve(20)));
  assert.equal(claims.filter(c => c.ok).length, 1);
  assert.equal(claims.filter(c => c.code === 'BUSY').length, 19);
  assert.equal(f.attempts().length, 2);
  const recovered = await ledger.snapshot();
  assert.equal(recovered.day.spentMicros, 98);
  assert.equal(recovered.day.heldMicros, 20);
  assert.equal(recovered.totalFailures, 1);
  assert.equal(recovered.totalGames, 0);
});

test('invalid amounts, identifiers, outcomes, clocks and backward time cannot bypass a reservation', async t => {
  const f = fixture(t);
  const ledger = f.ledger();
  const invalid = [-1, NaN, Infinity, 0.01, 2 ** 53, '1', true, null];
  for (const value of invalid) {
    assert.throws(() => f.ledger({ weeklyMicros: value }), RangeError);
    assert.throws(() => f.ledger({ cooldownMs: value }), RangeError);
    await assert.rejects(ledger.reserve(value), RangeError);
  }
  assert.throws(() => f.ledger({ cooldownMs: 0 }), RangeError);
  await assert.rejects(ledger.reserve(0), RangeError);
  await assert.rejects(ledger.reserve(9, 'bad id'), TypeError);
  await assert.rejects(f.ledger({ now: () => Number.MAX_SAFE_INTEGER }).reserve(9), RangeError);
  assert.equal(f.attempts().length, 0);
  const { id, budget } = await ledger.reserve(190);
  await assert.rejects(ledger.settle(id, { success: 'yes', actualMicros: 1 }), TypeError);
  for (const actualMicros of invalid.filter(v => v !== null)) {
    await assert.rejects(ledger.settle(id, { success: false, actualMicros }), RangeError);
  }
  assert.deepEqual(await ledger.snapshot(), budget);
  await ledger.settle(id, { success: true, actualMicros: 30 });
  f.tick(-dayMs);
  assert.equal((await ledger.reserve(1)).code, 'COOLDOWN');
  f.tick(dayMs + 60_000);
  assert.equal((await ledger.snapshot()).day.spentMicros, 30);
});

test('attempts that overlap add up exactly, whatever order they finish, time out or cross midnight in', async t => {
  const limit = 1000, most = 6;
  for (let seed = 1; seed <= 25; seed++) {
    const f = fixture(t);
    let n = seed;
    const random = max => { n = n * 48271 % 2147483647; return n % max; };
    // Odd seeds have a weekly limit, and the rest share the month between its days.
    const weekly = seed % 2 === 1, monthly = weekly ? 1500 : 29 * 200;
    const ledger = f.ledger({ monthlyMicros: monthly, ...(weekly && { weeklyMicros: limit }), most });
    const jobs = [];
    let clock = (seed % 3 ? Date.UTC(2028, 0, 2, 22) : Date.UTC(2028, 1, 29, 22)) + random(3600_000);
    const day = ms => Math.floor(ms / dayMs), week = ms => Math.floor((day(ms) + 3) / 7), month = ms => new Date(ms).getUTCMonth();
    async function check() {
      for (const job of jobs) if (job.state === 'held' && job.at <= clock - 300_000) { job.state = 'failed'; job.cost = job.hold; }
      const s = await ledger.snapshot();
      for (const [key, same] of [['day', day], ['month', month], ...(weekly ? [['week', week]] : [])]) {
        const now = jobs.filter(job => same(job.at) === same(clock));
        const sum = (state, field) => now.filter(job => job.state === state).reduce((total, job) => total + job[field], 0);
        assert.equal(s[key].heldMicros, sum('held', 'hold'));
        assert.equal(s[key].spentMicros, sum('success', 'cost') + sum('failed', 'cost'));
        assert.equal(s[key].games, now.filter(job => job.state === 'success').length);
        assert.equal(s[key].failures, now.filter(job => job.state === 'failed').length);
      }
      assert.equal(s.active, jobs.filter(job => job.state === 'held').length);
      assert.equal(s.totalGames, jobs.filter(job => job.state === 'success').length);
      assert.equal(s.totalFailures, jobs.filter(job => job.state === 'failed').length);
      for (const period of [s.day, s.month, ...(weekly ? [s.week] : [])]) assert.ok(period.spentMicros + period.heldMicros <= period.limitMicros);
      assert.equal('week' in s, weekly);
      return s;
    }
    for (let step = 0; step < 60; step++) {
      f.at(clock += random(4) ? random(60_000) : random(400_000));
      const before = await check(), open = jobs.filter(job => job.state === 'held');
      if (random(2) && open.length) {
        const job = open[random(open.length)], success = !!random(3), cost = random(job.hold + 1);
        assert.ok((await ledger.settle(job.id, { success, actualMicros: cost })).ok);
        Object.assign(job, { state: success ? 'success' : 'failed', cost });
      } else {
        const hold = 1 + random(120), id = 'job-' + step;
        const result = await ledger.reserve(hold, id);
        assert.equal(result.code, open.length >= most ? 'BUSY' : hold > before.month.remainingMicros ? 'MONTH_LIMIT'
          : weekly && hold > before.week.remainingMicros ? 'WEEK_LIMIT' : !weekly && hold > before.day.remainingMicros ? 'DAY_LIMIT' : undefined);
        if (result.ok) jobs.push({ id, hold, at: clock, state: 'held' });
      }
      await check();
    }
  }
});

test('a host from before several games could run at once loses that limit on its next attempt', async t => {
  const f = fixture(t);
  f.sql.exec("CREATE UNIQUE INDEX generation_single_hold ON generation_budget(outcome) WHERE outcome = 'held'; DROP TABLE generation_players; DROP INDEX generation_holds");
  const ledger = f.ledger({ most: 3 });
  assert.equal((await ledger.snapshot()).active, 0);
  const player = { username: 'fox', kind: 'new', since: start - 1, limit: 2 };
  assert.ok((await ledger.reserve(5, 'one', player)).ok);
  assert.ok((await ledger.reserve(5, 'two', player)).ok);
  assert.equal((await ledger.reserve(5, 'three', player)).code, 'PLAYER_LIMIT');
  assert.ok((await ledger.reserve(5, 'four', { ...player, username: 'frog' })).ok);
  assert.deepEqual({ ...await ledger.player('fox', start - 1) }, { open: 2, made: 2, edited: 0 });
});
