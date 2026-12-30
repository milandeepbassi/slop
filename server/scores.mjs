import { ApiError, invalid, isGeneratedId } from './validation.mjs';

export const scoreMinutes = { readScores: 120, postScore: 30 };
export const scoreHours = { writeScores: 240 };
const topScores = 50;
const playerScores = 60;

// One row per player and game. A changed AI game may score differently, so
// each of its versions has its own board. Other games use an empty version.
export const scoreSchema = [
  `CREATE TABLE IF NOT EXISTS game_scores (
    game_id TEXT NOT NULL,
    version TEXT NOT NULL,
    owner_key TEXT NOT NULL,
    author TEXT NOT NULL,
    score INTEGER NOT NULL CHECK(score > 0 AND score < 1000000000000),
    scored_ms INTEGER NOT NULL,
    PRIMARY KEY(game_id,version,owner_key)
  ) STRICT, WITHOUT ROWID`,
  `CREATE INDEX IF NOT EXISTS ranked_scores
    ON game_scores(game_id,version,score DESC,scored_ms,owner_key)`,
  'CREATE INDEX IF NOT EXISTS scores_by_author ON game_scores(author,scored_ms DESC)',
];

function versionOf(id, value) {
  if (value === undefined || value === null) return '';
  if (!isGeneratedId(id) || !isGeneratedId(value)) throw invalid('Choose one version of an AI game.');
  return value;
}

export async function scoreRequest(method, id, input, browser, charge, store, profile) {
  if (method === 'GET') {
    await charge('readScores');
    return [await store.scores(id, versionOf(id, input.version), browser(), profile), 200];
  }
  await charge('postScore');
  if (Object.keys(input).some(key => !['score', 'version'].includes(key))) throw invalid('Send only the score.');
  if (!Number.isSafeInteger(input.score) || input.score <= 0 || input.score >= 1e12) throw invalid('Send a whole score above zero.');
  const version = versionOf(id, input.version);
  await charge('writeScores');
  return [await store.postScore(id, version, input.score, browser(), profile), 200];
}

// people(id, browser, profile) gives the player's key and public name, and
// the key this browser had before its player claimed a username.
export function scoreStore(run, context, people) {
  // The hosted database gains this table, and any newer index a query names,
  // the first time somebody needs it.
  async function batch(statements) {
    try { return await run(statements); }
    catch (error) {
      if (!/no such (?:table: (?:main\.)?game_scores|index: scores_by_author)/.test(error?.message)) throw error;
      await run(scoreSchema.map(sql => [sql]));
      return run(statements);
    }
  }
  function board(id, version, keys) {
    const { lookup } = context(id);
    const here = 'game_id=? AND version=?';
    return [
      lookup,
      [`SELECT author, score, owner_key IN (?,?) AS mine FROM game_scores WHERE ${here}
        ORDER BY score DESC, scored_ms, owner_key LIMIT ?`, ...keys, id, version, topScores],
      [`SELECT m.author, m.score, 1 + (SELECT COUNT(*) FROM game_scores WHERE ${here}
          AND (score > m.score OR (score = m.score AND (scored_ms,owner_key) < (m.scored_ms,m.owner_key)))) AS rank
        FROM game_scores m WHERE m.game_id=? AND m.version=? AND m.owner_key IN (?,?)
        ORDER BY m.score DESC LIMIT 1`, id, version, id, version, ...keys],
      [`SELECT COUNT(*) AS players FROM game_scores WHERE ${here}`, id, version],
    ];
  }
  function result([game, top, mine, count]) {
    if (!game.length) throw new ApiError(404, 'NOT_FOUND', 'Game not found.');
    return {
      scores: top.map((row, i) => ({ rank: i + 1, author: row.author, score: row.score, mine: !!row.mine })),
      mine: mine[0] ? { rank: mine[0].rank, author: mine[0].author, score: mine[0].score } : null,
      players: count[0].players,
    };
  }
  return {
    // The author of a signed-in player's score is '@' and their username.
    // Guest names never contain '@', so they have no public profile.
    async player(username) {
      const [found, scores] = await batch([
        ['SELECT username FROM profiles WHERE username=?', username],
        [`SELECT m.game_id AS game, m.version, m.score, 1 + (SELECT COUNT(*) FROM game_scores s
            WHERE s.game_id=m.game_id AND s.version=m.version AND (s.score > m.score OR
              (s.score = m.score AND (s.scored_ms,s.owner_key) < (m.scored_ms,m.owner_key)))) AS rank
          FROM (SELECT * FROM game_scores INDEXED BY scores_by_author WHERE author=?
            ORDER BY scored_ms DESC LIMIT ?) m ORDER BY rank, m.scored_ms DESC`, '@' + username, playerScores],
      ]);
      if (!found.length) throw new ApiError(404, 'NO_PLAYER', 'There’s no player with that name.');
      return { username, scores };
    },
    async scores(id, version, browser, profile = null) {
      const { key, guest } = people(id, browser, profile);
      return result(await batch(board(id, version, [key, guest])));
    },
    async postScore(id, version, score, browser, profile = null) {
      const { key, guest, author } = people(id, browser, profile);
      const { visible, args } = context(id);
      const better = `ON CONFLICT(game_id,version,owner_key) DO UPDATE SET
        author=excluded.author, score=excluded.score, scored_ms=excluded.scored_ms WHERE excluded.score > game_scores.score`;
      const insert = 'INSERT INTO game_scores(game_id,version,owner_key,author,score,scored_ms)';
      const writes = [[`${insert} SELECT ?,?,?,?,?,? WHERE ${visible} ${better}`,
        id, version, key, author, score, Date.now(), ...args]];
      // A score set before claiming a username moves to that username.
      if (key !== guest) writes.push(
        [`${insert} SELECT game_id,version,?,?,score,scored_ms FROM game_scores
          WHERE game_id=? AND version=? AND owner_key=? ${better}`, key, author, id, version, guest],
        ['DELETE FROM game_scores WHERE game_id=? AND version=? AND owner_key=?', id, version, guest]);
      return result((await batch([...writes, ...board(id, version, [key, guest])])).slice(writes.length));
    },
  };
}
