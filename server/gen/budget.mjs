// Integer microdollars only. Each attempt carries forward the running balances
// and counts from its predecessor, so a public snapshot reads just one row.
// Only one row can be open, and only that row can ever be settled.
const leaseMs = 5 * 60_000;
const dayMs = 24 * 3600_000;
const latest = 'SELECT * FROM generation_budget ORDER BY seq DESC LIMIT 1';

// Both costs and results belong to the UTC period in which the job started.
// The newest row's used amounts include the full reservation until settlement.
// One limit covers each week, from Monday. It used to be a month, so the week's
// running balance is kept in the columns that are still named month_*.
const reserveSQL = `
  INSERT INTO generation_budget (
    job_id, started_ms, reserved_micros, day_used, month_used,
    day_games, month_games, total_games, day_failures, month_failures, total_failures
  )
  SELECT r.id, r.clock, r.cost,
    r.cost + CASE WHEN p.started_ms >= r.day_start THEN p.day_used ELSE 0 END,
    r.cost + CASE WHEN p.started_ms >= r.week_start THEN p.month_used ELSE 0 END,
    CASE WHEN p.started_ms >= r.day_start THEN p.day_games ELSE 0 END,
    CASE WHEN p.started_ms >= r.week_start THEN p.month_games ELSE 0 END,
    COALESCE(p.total_games, 0),
    CASE WHEN p.started_ms >= r.day_start THEN p.day_failures ELSE 0 END,
    CASE WHEN p.started_ms >= r.week_start THEN p.month_failures ELSE 0 END,
    COALESCE(p.total_failures, 0)
  FROM (SELECT ? AS id, ? AS clock, ? AS cost, ? AS day_start, ? AS week_start,
               ? AS week_limit, ? AS cooldown) r
  LEFT JOIN (${latest}) p ON 1
  WHERE (p.seq IS NULL OR p.finished_ms <= r.clock - r.cooldown)
    AND r.cost <= r.week_limit - CASE WHEN p.started_ms >= r.week_start THEN p.month_used ELSE 0 END
  ON CONFLICT(job_id) DO NOTHING
  RETURNING job_id`;

// Expired jobs retain the entire hold, including after a process restart.
const expireSQL = `
  UPDATE generation_budget SET outcome = 'expired',
    finished_ms = started_ms + ?, charged_micros = reserved_micros,
    day_failures = day_failures + 1, month_failures = month_failures + 1, total_failures = total_failures + 1
  WHERE outcome = 'held' AND started_ms <= `;

const settleSQL = `
  UPDATE generation_budget SET outcome = ?, finished_ms = MAX(started_ms, ?),
    charged_micros = MIN(reserved_micros, COALESCE(?, reserved_micros)),
    day_used = day_used - reserved_micros + MIN(reserved_micros, COALESCE(?, reserved_micros)),
    month_used = month_used - reserved_micros + MIN(reserved_micros, COALESCE(?, reserved_micros)),
    day_games = day_games + ?, month_games = month_games + ?, total_games = total_games + ?,
    day_failures = day_failures + ?, month_failures = month_failures + ?, total_failures = total_failures + ?
  WHERE job_id = ? AND outcome = 'held'`;

// Also check wall time inside the write transaction for production jobs.
// A request can spend the last part of its lease waiting for the database.
// Hosts using an injected clock have a single authoritative test timeline.
const databaseClock = "(strftime('%s','now') * 1000 + CAST(substr(strftime('%f','now'),4,3) AS INTEGER))";
const liveJob = "EXISTS (SELECT 1 FROM generation_budget WHERE job_id=? AND outcome='held')";

function integer(value, name, min = 0) {
  if (!Number.isSafeInteger(value) || value < min) throw new RangeError(name + ' is outside the supported integer range.');
  return value;
}

function validateId(id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_.:-]{1,128}$/.test(id)) throw new TypeError('Invalid generation job ID.');
}

function period(clock, weeklyMicros, cooldownMs) {
  const dayStart = Math.floor(integer(clock, 'clock') / dayMs) * dayMs;
  // The epoch fell on a Thursday.
  const weekStart = dayStart - (dayStart / dayMs + 3) % 7 * dayMs;
  if (!Number.isFinite(new Date(weekStart + 7 * dayMs).getTime()) || !Number.isFinite(new Date(clock + leaseMs + cooldownMs).getTime())) {
    throw new RangeError('The generation time or cooldown is outside the supported date range.');
  }
  return { clock, weeklyMicros, dayStart, dayEnd: dayStart + dayMs, weekStart, weekEnd: weekStart + 7 * dayMs };
}

function snapshotFor(row, span, cooldownMs) {
  const open = row?.outcome === 'held';
  const finish = open ? row.started_ms + leaseMs : row?.finished_ms;
  const busy = open && span.clock < finish;
  // Reads never need to write. Reflect a timed-out job as a charged failure
  // immediately, even before the next mutation persists that transition.
  const expired = Number(open && !busy);
  const retry = finish == null ? 0 : finish + cooldownMs;
  function credits(key, start, end) {
    const limitMicros = span.weeklyMicros;
    const current = row && row.started_ms >= start && row.started_ms < end;
    const used = current ? row[key + '_used'] : 0;
    const heldMicros = current && busy ? row.reserved_micros : 0;
    return {
      limitMicros, spentMicros: used - heldMicros, heldMicros,
      remainingMicros: Math.max(0, limitMicros - used),
      games: current ? row[key + '_games'] : 0,
      failures: current ? row[key + '_failures'] + expired : 0,
      resetAt: new Date(end).toISOString(),
    };
  }
  return {
    // A day has no limit of its own. It counts failures and today's games.
    day: credits('day', span.dayStart, span.dayEnd),
    week: credits('month', span.weekStart, span.weekEnd),
    totalGames: row?.total_games ?? 0, totalFailures: (row?.total_failures ?? 0) + expired,
    busy, nextAttemptAt: retry > span.clock ? new Date(retry).toISOString() : null,
  };
}

// The host supplies limits, a clock in epoch milliseconds, and an adapter whose
// batch() runs all statements in order in a single SQLite transaction.
export function createBudget(db, { weeklyMicros = 60_000_000, cooldownMs = 60_000, now = Date.now } = {}) {
  integer(weeklyMicros, 'weeklyMicros');
  integer(cooldownMs, 'cooldownMs', 1);
  const query = (sql, ...values) => db.prepare(sql).bind(...values);
  const time = () => period(now(), weeklyMicros, cooldownMs);
  function settlement(id, span, success, actualMicros, condition = null, games = Number(success)) {
    const bad = Number(!success);
    const guard = condition ? ' AND (' + condition[0] + ')' : '';
    return query(settleSQL + guard + ' RETURNING job_id', success ? 'success' : 'failed', span.clock,
      actualMicros, actualMicros, actualMicros, games, games, games, bad, bad, bad, id,
      ...(condition ? condition.slice(1) : []));
  }

  async function mutate(span, id, statement) {
    const [, changed, lookup, current] = await db.batch([
      query(expireSQL + '?', leaseMs, span.clock - leaseMs),
      statement,
      query('SELECT outcome FROM generation_budget WHERE job_id = ?', id),
      db.prepare(latest),
    ]);
    return {
      changed: changed.results[0]?.job_id === id, outcome: lookup.results[0]?.outcome,
      budget: snapshotFor(current.results[0], span, cooldownMs),
    };
  }

  return {
    async snapshot() {
      const span = time();
      return snapshotFor(await db.prepare(latest).first(), span, cooldownMs);
    },

    async reserve(maxMicros, id = globalThis.crypto.randomUUID()) {
      integer(maxMicros, 'maxMicros', 1);
      validateId(id);
      const span = time();
      // All admission checks live inside the conditional INSERT. Even a stale
      // read elsewhere cannot grant a second caller permission to start work.
      const { changed, outcome, budget } = await mutate(span, id,
        query(reserveSQL, id, span.clock, maxMicros, span.dayStart, span.weekStart,
          weeklyMicros, cooldownMs));
      if (changed) return { ok: true, id, budget };
      const code = outcome ? 'DUPLICATE' : budget.busy ? 'BUSY' : budget.nextAttemptAt ? 'COOLDOWN' : 'WEEK_LIMIT';
      return { ok: false, code, budget };
    },

    // A draft is paid for but is not a game yet, so it can settle with 0 games.
    async settle(id, { success, actualMicros = null, games = Number(success) }) {
      validateId(id);
      if (typeof success !== 'boolean') throw new TypeError('A boolean success flag is required.');
      if (actualMicros !== null) integer(actualMicros, 'actualMicros');
      integer(games, 'games');
      const span = time();
      const { changed, outcome, budget } = await mutate(span, id,
        settlement(id, span, success, actualMicros, null, games));
      if (changed) return { ok: true, budget };
      const code = !outcome ? 'NOT_FOUND' : outcome === 'expired' ? 'EXPIRED' : 'ALREADY_SETTLED';
      return { ok: false, code, budget };
    },

    // The store supplies parameterized INSERT ... SELECT statements and the
    // title/ID conflict predicate. Only this transaction can turn a live
    // lease into an approved game, its moderation record and a settled cost.
    async publish(id, actualMicros, publication, username = null) {
      validateId(id);
      integer(actualMicros, 'actualMicros');
      if (publication.id !== id) throw new TypeError('Mismatched generation job.');
      const span = time();
      const expiry = now === Date.now
        ? query(expireSQL + 'MAX(?, ' + databaseClock + '-?) AND job_id=?',
          leaseMs, span.clock - leaseMs, leaseMs, id)
        : query(expireSQL + '? AND job_id=?', leaseMs, span.clock - leaseMs, id);
      const insert = ([sql, ...values]) => query(sql + ' WHERE ' + liveJob, ...values, id);
      // A duplicate is an ordinary paid failure. Settling it first closes
      // the guard for both inserts and the success counter. Any SQL error
      // aborts the entire batch, leaving the original hold intact.
      const rows = await db.batch([
        expiry,
        settlement(id, span, false, actualMicros, publication.conflict),
        // An improvement changes a published game, so it is not another one.
        ...(publication.update
          ? [query(publication.update[0] + ' AND ' + liveJob, ...publication.update.slice(1), id)]
          : [insert(publication.game), insert(publication.review)]),
        ...(username ? [insert(['INSERT INTO game_owners(game_id,username) SELECT ?,?',id,username])] : []),
        settlement(id, span, true, actualMicros, null, Number(!publication.update)),
      ]);
      const duplicate=rows[1],success=rows.at(-1);
      if (duplicate.results[0]?.job_id === id) return { ok: true, published: false };
      if (success.results[0]?.job_id === id) return { ok: true, published: true };
      return { ok: false };
    },
  };
}
