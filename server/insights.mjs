import { createHash } from 'node:crypto';
import { ApiError, invalid } from './validation.mjs';

export const insightMinutes = { readInsights: 30 };
export const insightHours = { visit: 600 };
export const insightDays = 28;
const DAY = 86_400_000;
const keptDays = 90;
const dayOf = time => new Date(time).toISOString().slice(0, 10);

// One row per game, UTC day and browser, kept for 90 days. Only games made by
// a player are counted, and nobody is ever shown who the visitors were.
export const insightSchema = [
  `CREATE TABLE IF NOT EXISTS game_visits (
    game_id TEXT NOT NULL,
    day TEXT NOT NULL CHECK(length(day) = 10),
    visitor TEXT NOT NULL,
    plays INTEGER NOT NULL CHECK(plays >= 0),
    seconds INTEGER NOT NULL CHECK(seconds >= 0),
    PRIMARY KEY(game_id,day,visitor)
  ) STRICT, WITHOUT ROWID`,
];

export async function visitRequest(id, input, browser, charge, store, profile) {
  await charge('visit');
  const { played, seconds, ...rest } = input.visit || {};
  if (Object.keys(input).length !== 1 || Object.keys(rest).length || typeof played !== 'boolean' ||
      !Number.isInteger(seconds) || seconds < 0 || seconds > 3600) throw invalid('Send one visit.');
  await store.visit(id, browser(), Number(played), seconds, profile);
  return [{ ok: true }, 200];
}

export async function insightRequest(charge, store, profile) {
  await charge('readInsights');
  if (!profile?.username) throw new ApiError(401, 'PROFILE_REQUIRED', 'Sign in to see stats for your games.');
  return [await store.insights(profile.username), 200];
}

export function insightStore(run, context) {
  // The hosted database gains this table the first time somebody needs it.
  async function batch(statements) {
    try { return await run(statements); }
    catch (error) {
      if (!/no such table: (?:main\.)?game_visits/.test(error?.message)) throw error;
      await run(insightSchema.map(sql => [sql]));
      return run(statements);
    }
  }
  const people = `COUNT(DISTINCT v.visitor) AS seen,
    COUNT(DISTINCT CASE WHEN v.plays>0 THEN v.visitor END) AS players,
    COALESCE(SUM(v.plays),0) AS plays, COALESCE(SUM(v.seconds),0) AS seconds`;
  const visits = 'FROM game_owners o JOIN game_visits v ON v.game_id=o.game_id WHERE o.username=? AND v.day>=?';
  return {
    async visit(id, browser, plays, seconds, profile = null, time = Date.now()) {
      const { visible, args } = context(id);
      const visitor = createHash('sha256').update('visit:' + browser).digest('hex');
      await batch([
        // Makers try their own games a lot, so their visits don't count. The
        // caps stop one browser from drowning out everybody else.
        [`INSERT INTO game_visits(game_id,day,visitor,plays,seconds)
          SELECT o.game_id,?,?,?,? FROM game_owners o WHERE o.game_id=? AND o.username<>? AND ${visible}
          ON CONFLICT(game_id,day,visitor) DO UPDATE SET
            plays=MIN(50,plays+excluded.plays), seconds=MIN(14400,seconds+excluded.seconds)`,
        dayOf(time), visitor, plays, seconds, id, profile?.username ?? '', ...args],
        ['DELETE FROM game_visits WHERE game_id=? AND day<?', id, dayOf(time - keptDays * DAY)],
      ]);
    },
    async insights(username, time = Date.now()) {
      const from = dayOf(time - (insightDays - 1) * DAY);
      const [[total], games, daily, saves] = await batch([
        [`SELECT ${people} ${visits}`, username, from],
        [`SELECT v.game_id AS id, ${people} ${visits} GROUP BY v.game_id`, username, from],
        [`SELECT v.game_id AS id, v.day, SUM(v.plays) AS plays ${visits}
          GROUP BY v.game_id, v.day HAVING SUM(v.plays)>0 ORDER BY v.day`, username, from],
        [`SELECT o.game_id AS id, COUNT(*) AS saves FROM game_owners o JOIN browser_states b ON b.game_id=o.game_id
          WHERE o.username=? AND b.saved=1 GROUP BY o.game_id`, username],
      ]);
      const days = Array.from({ length: insightDays }, (_, i) => dayOf(time - (insightDays - 1 - i) * DAY));
      return { days, total, games, daily, saves };
    },
  };
}
