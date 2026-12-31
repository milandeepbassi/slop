// Integer microdollars only. Each attempt carries forward the running balances
// and counts from its predecessor, so the newest row holds the current totals.
// Several attempts can be open at once. Settling one also corrects every row
// after it, because those rows carried its full reservation forward.
const leaseMs = 5 * 60_000;
const dayMs = 24 * 3600_000;
const latest = 'SELECT * FROM generation_budget ORDER BY seq DESC LIMIT 1';
// Money used by attempts that started since a time, with open holds in full.
const usedSince = since => `(SELECT COALESCE(SUM(COALESCE(charged_micros, reserved_micros)), 0) FROM generation_budget WHERE started_ms >= ${since})`;
const countBefore = key => `COALESCE((SELECT ${key} FROM generation_budget WHERE started_ms < w.start ORDER BY seq DESC LIMIT 1), 0)`;
// The newest row and any that are still open, with the last time one finished.
// Totals only grow, so a week's counts are what was added since it began.
const current = `SELECT b.*, (SELECT MAX(finished_ms) FROM (SELECT finished_ms FROM generation_budget ORDER BY seq DESC LIMIT 50)) AS last_finish,
  ${usedSince('w.start')} AS week_used, b.total_games - ${countBefore('total_games')} AS week_games,
  b.total_failures - ${countBefore('total_failures')} AS week_failures
  FROM generation_budget b, (SELECT ? AS start) w
  WHERE b.seq IN (SELECT seq FROM generation_budget WHERE outcome = 'held' UNION ALL SELECT MAX(seq) FROM generation_budget)
  ORDER BY b.seq DESC`;

// The first version allowed one open attempt, and an index enforced it. Hosts
// that already have that index lose it here, before the first new attempt.
const upgrades = [
  'DROP INDEX IF EXISTS generation_single_hold',
  "CREATE INDEX IF NOT EXISTS generation_holds ON generation_budget(seq) WHERE outcome = 'held'",
  'CREATE TABLE IF NOT EXISTS generation_players (job_id TEXT PRIMARY KEY, username TEXT NOT NULL, kind TEXT NOT NULL) STRICT',
  'CREATE INDEX IF NOT EXISTS generation_by_player ON generation_players(username)',
];

// Both costs and results belong to the UTC period in which the job started.
// A month is always limited. Within it, either every day has a share, or each
// week from Monday has a limit of its own and any day can use what is left.
const reserveSQL = `
  INSERT INTO generation_budget (
    job_id, started_ms, reserved_micros, day_used, month_used,
    day_games, month_games, total_games, day_failures, month_failures, total_failures
  )
  SELECT r.id, MAX(r.clock, COALESCE(p.started_ms, 0)), r.cost,
    r.cost + CASE WHEN p.started_ms >= r.day_start THEN p.day_used ELSE 0 END,
    r.cost + CASE WHEN p.started_ms >= r.month_start THEN p.month_used ELSE 0 END,
    CASE WHEN p.started_ms >= r.day_start THEN p.day_games ELSE 0 END,
    CASE WHEN p.started_ms >= r.month_start THEN p.month_games ELSE 0 END,
    COALESCE(p.total_games, 0),
    CASE WHEN p.started_ms >= r.day_start THEN p.day_failures ELSE 0 END,
    CASE WHEN p.started_ms >= r.month_start THEN p.month_failures ELSE 0 END,
    COALESCE(p.total_failures, 0)
  FROM (SELECT ? AS id, ? AS clock, ? AS cost, ? AS day_start, ? AS week_start, ? AS month_start,
               ? AS day_limit, ? AS week_limit, ? AS month_limit, ? AS most, ? AS cooldown) r
  LEFT JOIN (${latest}) p ON 1
  WHERE (SELECT COUNT(*) FROM generation_budget WHERE outcome = 'held') < r.most
    AND (r.cooldown = 0 OR NOT EXISTS (SELECT 1 FROM generation_budget
      WHERE seq > p.seq - 50 AND finished_ms > r.clock - r.cooldown))
    AND r.cost <= r.day_limit - CASE WHEN p.started_ms >= r.day_start THEN p.day_used ELSE 0 END
    AND r.cost <= r.month_limit - CASE WHEN p.started_ms >= r.month_start THEN p.month_used ELSE 0 END
    AND (r.week_limit IS NULL OR r.cost <= r.week_limit - ${usedSince('r.week_start')})`;
const reserved = `
  ON CONFLICT(job_id) DO NOTHING
  RETURNING job_id`;

// What one player has open now, and has finished and paid for since a time.
// Failed attempts never use up an allowance.
const byPlayer = `FROM generation_players g JOIN generation_budget b ON b.job_id = g.job_id
  WHERE g.username = ?`;
const counted = "(b.outcome = 'held' OR (b.outcome = 'success' AND b.charged_micros > 0 AND b.finished_ms > ?))";

// Only rows that started in the same UTC day or month share its balances.
const sameDay = (a, b) => `(${a}.started_ms / ${dayMs} = ${b}.started_ms / ${dayMs})`;
const monthOf = a => `strftime('%Y-%m', ${a}.started_ms / 1000, 'unixepoch')`;
const sameMonth = (a, b) => `(${monthOf(a)} = ${monthOf(b)})`;

// Expired jobs retain the entire hold, including after a process restart.
const expireSQL = (cutoff, extra = '') => `
  UPDATE generation_budget AS b SET
    outcome = CASE WHEN e.own THEN 'expired' ELSE b.outcome END,
    finished_ms = CASE WHEN e.own THEN b.started_ms + ${leaseMs} ELSE b.finished_ms END,
    charged_micros = CASE WHEN e.own THEN b.reserved_micros ELSE b.charged_micros END,
    day_failures = b.day_failures + e.day, month_failures = b.month_failures + e.month, total_failures = b.total_failures + e.n
  FROM (SELECT l.seq, MAX(l.seq = x.seq) AS own, SUM(${sameDay('l', 'x')}) AS day, SUM(${sameMonth('l', 'x')}) AS month, COUNT(*) AS n
    FROM generation_budget x JOIN generation_budget l ON l.seq >= x.seq
    WHERE x.outcome = 'held' AND x.started_ms <= ${cutoff}${extra} GROUP BY l.seq) e
  WHERE b.seq = e.seq`;

const settleSQL = guard => `
  UPDATE generation_budget AS b SET
    outcome = CASE WHEN b.seq = j.seq THEN j.result ELSE b.outcome END,
    finished_ms = CASE WHEN b.seq = j.seq THEN MAX(b.started_ms, j.clock) ELSE b.finished_ms END,
    charged_micros = CASE WHEN b.seq = j.seq THEN j.charge ELSE b.charged_micros END,
    day_used = b.day_used - (j.reserved_micros - j.charge) * ${sameDay('b', 'j')},
    month_used = b.month_used - (j.reserved_micros - j.charge) * ${sameMonth('b', 'j')},
    day_games = b.day_games + j.games * ${sameDay('b', 'j')},
    month_games = b.month_games + j.games * ${sameMonth('b', 'j')},
    total_games = b.total_games + j.games,
    day_failures = b.day_failures + j.bad * ${sameDay('b', 'j')},
    month_failures = b.month_failures + j.bad * ${sameMonth('b', 'j')},
    total_failures = b.total_failures + j.bad
  FROM (SELECT seq, started_ms, reserved_micros, ? AS result, ? AS clock,
      MIN(reserved_micros, COALESCE(?, reserved_micros)) AS charge, ? AS games, ? AS bad
    FROM generation_budget WHERE job_id = ? AND outcome = 'held'${guard}) j
  WHERE b.seq >= j.seq
  RETURNING job_id`;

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

function period(clock, { monthlyMicros, weeklyMicros }, cooldownMs) {
  const date = new Date(integer(clock, 'clock'));
  const y = date.getUTCFullYear(), m = date.getUTCMonth(), day = date.getUTCDate();
  if (!Number.isFinite(Date.UTC(y, m + 1, 1)) || !Number.isFinite(new Date(clock + leaseMs + cooldownMs).getTime())) {
    throw new RangeError('The generation time or cooldown is outside the supported date range.');
  }
  const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  // Apportion whole cents when every date can receive at least one. Small
  // or fractional-cent limits keep microdollar precision. Earlier dates get
  // the remainder and nothing rolls over to the next day.
  const cent = 10_000;
  const unit = monthlyMicros >= 31 * cent && monthlyMicros % cent === 0 ? cent : 1;
  const units = monthlyMicros / unit;
  const dailyMicros = (Math.floor(units / days) + Number(day <= units % days)) * unit;
  const dayStart = Date.UTC(y, m, day);
  // The epoch fell on a Thursday.
  const weekStart = dayStart - (dayStart / dayMs + 3) % 7 * dayMs;
  return {
    clock, monthlyMicros, weeklyMicros, dailyMicros: weeklyMicros === undefined ? dailyMicros : Math.min(weeklyMicros, monthlyMicros),
    dayStart, dayEnd: dayStart + dayMs, weekStart, weekEnd: weekStart + 7 * dayMs,
    monthStart: Date.UTC(y, m, 1), monthEnd: Date.UTC(y, m + 1, 1),
  };
}

// `rows` are the newest row and any open ones. Reads never need to write, so a
// timed-out job counts as a charged failure even before a write records that.
function snapshotFor(rows, span, cooldownMs, most) {
  const row = rows[0], open = rows.filter(r => r.outcome === 'held');
  const active = open.filter(r => span.clock < r.started_ms + leaseMs);
  const expired = open.filter(r => !active.includes(r));
  function credits(key, start, end, limitMicros) {
    const within = r => r && r.started_ms >= start && r.started_ms < end;
    const used = within(row) ? row[key + '_used'] : 0;
    const heldMicros = within(row) ? active.filter(within).reduce((sum, r) => sum + r.reserved_micros, 0) : 0;
    return {
      limitMicros, spentMicros: used - heldMicros, heldMicros,
      remainingMicros: Math.max(0, limitMicros - used),
      games: within(row) ? row[key + '_games'] : 0,
      failures: within(row) ? row[key + '_failures'] + expired.filter(within).length : 0,
      resetAt: new Date(end).toISOString(),
    };
  }
  const finish = Math.max(row?.last_finish ?? -Infinity, ...open.map(r => r.started_ms + leaseMs));
  const retry = finish + cooldownMs;
  return {
    day: credits('day', span.dayStart, span.dayEnd, span.dailyMicros),
    ...(span.weeklyMicros !== undefined && { week: credits('week', span.weekStart, span.weekEnd, span.weeklyMicros) }),
    month: credits('month', span.monthStart, span.monthEnd, span.monthlyMicros),
    totalGames: row?.total_games ?? 0, totalFailures: (row?.total_failures ?? 0) + expired.length,
    active: active.length, busy: active.length >= most,
    nextAttemptAt: cooldownMs && retry > span.clock ? new Date(retry).toISOString() : null,
  };
}

// The host supplies limits, a clock in epoch milliseconds, and an adapter whose
// batch() runs all statements in order in a single SQLite transaction.
// `most` is how many attempts may be open at once. The pause after an attempt
// only applies when they run one at a time.
export function createBudget(db, { monthlyMicros = 250_000_000, weeklyMicros, cooldownMs = 60_000, most = 1, now = Date.now } = {}) {
  integer(monthlyMicros, 'monthlyMicros');
  if (weeklyMicros !== undefined) integer(weeklyMicros, 'weeklyMicros');
  integer(cooldownMs, 'cooldownMs', 1);
  integer(most, 'most', 1);
  if (most > 1) cooldownMs = 0;
  let ready;
  const upgrade = () => ready ??= db.batch(upgrades.map(sql => db.prepare(sql))).catch(error => { ready = null; throw error; });
  const query = (sql, ...values) => db.prepare(sql).bind(...values);
  const time = () => period(now(), { monthlyMicros, weeklyMicros }, cooldownMs);
  function settlement(id, span, success, actualMicros, condition = null, games = Number(success)) {
    const bad = Number(!success);
    const guard = condition ? ' AND (' + condition[0] + ')' : '';
    return query(settleSQL(guard), success ? 'success' : 'failed', span.clock, actualMicros, games, bad, id,
      ...(condition ? condition.slice(1) : []));
  }

  async function mutate(span, id, statement, after = []) {
    const results = await db.batch([
      query(expireSQL('?'), span.clock - leaseMs),
      statement,
      query('SELECT outcome FROM generation_budget WHERE job_id = ?', id),
      query(current, span.weekStart),
      ...after,
    ]);
    const [, changed, lookup, rows] = results;
    return {
      changed: changed.results.some(r => r.job_id === id), outcome: lookup.results[0]?.outcome,
      budget: snapshotFor(rows.results, span, cooldownMs, most),
    };
  }

  return {
    async snapshot() {
      const span = time();
      return snapshotFor((await query(current, span.weekStart).all()).results, span, cooldownMs, most);
    },

    // How many attempts a player has open, and has used since a time by kind.
    async player(username, since) {
      await upgrade();
      return db.prepare(`SELECT COUNT(CASE WHEN b.outcome = 'held' THEN 1 END) AS open,
          COUNT(CASE WHEN g.kind = 'new' THEN 1 END) AS made, COUNT(CASE WHEN g.kind = 'edit' THEN 1 END) AS edited
        ${byPlayer} AND ${counted}`).bind(username, since).first();
    },

    // `player` is who asked, the kind of attempt, and how many of that kind
    // they may have, with `since` as the start of the allowance.
    async reserve(maxMicros, id = globalThis.crypto.randomUUID(), player = null) {
      integer(maxMicros, 'maxMicros', 1);
      validateId(id);
      const span = time();
      await upgrade();
      const limited = player?.limit !== undefined;
      // All admission checks live inside the conditional INSERT. Even a stale
      // read elsewhere cannot grant a second caller permission to start work.
      const { changed, outcome, budget } = await mutate(span, id,
        query(reserveSQL + (limited ? ` AND (SELECT COUNT(*) ${byPlayer} AND g.kind = ? AND ${counted}) < ?` : '') + reserved,
          id, span.clock, maxMicros, span.dayStart, span.weekStart, span.monthStart,
          span.dailyMicros, weeklyMicros ?? null, monthlyMicros, most, cooldownMs,
          ...(limited ? [player.username, player.kind, player.since, player.limit] : [])),
        player ? [query(`INSERT OR IGNORE INTO generation_players(job_id, username, kind)
          SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM generation_budget WHERE job_id = ? AND outcome = 'held')`,
          id, player.username, player.kind, id)] : []);
      if (changed) return { ok: true, id, budget };
      const code = outcome ? 'DUPLICATE' : budget.busy ? 'BUSY' : budget.nextAttemptAt ? 'COOLDOWN'
        : maxMicros > budget.month.remainingMicros ? 'MONTH_LIMIT'
        : budget.week ? maxMicros > budget.week.remainingMicros ? 'WEEK_LIMIT' : 'PLAYER_LIMIT'
        : maxMicros > budget.day.remainingMicros ? 'DAY_LIMIT' : 'PLAYER_LIMIT';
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
        ? query(expireSQL('MAX(?, ' + databaseClock + '-?)', ' AND x.job_id=?'), span.clock - leaseMs, leaseMs, id)
        : query(expireSQL('?', ' AND x.job_id=?'), span.clock - leaseMs, id);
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
      if (duplicate.results.some(r => r.job_id === id)) return { ok: true, published: false };
      if (success.results.some(r => r.job_id === id)) return { ok: true, published: true };
      return { ok: false };
    },
  };
}
