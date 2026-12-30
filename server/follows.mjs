import { usernameOf } from './profiles.mjs';
import { ApiError, invalid } from './validation.mjs';

export const followMinutes = { readFollowing: 60, follow: 30 };
export const followHours = { writeFollows: 240 };
const mostFollowed = 500;
const newestGames = 30;
const noPlayer = () => new ApiError(404, 'NO_PLAYER', 'There’s no player with that name.');

// Following belongs to a claimed username, so it carries over to any device
// and one browser can't pose as many followers.
export const followSchema = [
  `CREATE TABLE IF NOT EXISTS follows (
    follower_key TEXT NOT NULL REFERENCES profiles(profile_key) ON DELETE CASCADE,
    username TEXT NOT NULL REFERENCES profiles(username) ON DELETE CASCADE,
    followed_ms INTEGER NOT NULL,
    PRIMARY KEY(follower_key,username)
  ) STRICT, WITHOUT ROWID`,
  'CREATE INDEX IF NOT EXISTS followers ON follows(username)',
];

export async function followRequest(input, charge, store, profile) {
  await charge(input ? 'follow' : 'readFollowing');
  if (!profile?.key || !profile.username) {
    throw new ApiError(401, 'PROFILE_REQUIRED', 'Claim a username or sign in to follow players.');
  }
  if (!input) return [await store.following(profile), 200];
  if (Object.keys(input).some(key => !['follow', 'on'].includes(key)) || typeof input.on !== 'boolean') {
    throw invalid('Choose one player to follow.');
  }
  const username = usernameOf(input.follow);
  if (!username) throw noPlayer();
  if (username === profile.username) throw invalid('You can’t follow yourself.');
  await charge('writeFollows');
  return [await store.follow(profile, username, input.on), 200];
}

// context(id) gives the public lookup for a game in this storage layout.
export function followStore(run, context) {
  // The hosted database gains this table the first time somebody needs it.
  async function batch(statements) {
    try { return await run(statements); }
    catch (error) {
      if (!/no such table: (?:main\.)?follows/.test(error?.message)) throw error;
      await run(followSchema.map(sql => [sql]));
      return run(statements);
    }
  }
  async function following({ key }) {
    const [players, owned] = await batch([
      ['SELECT username FROM follows WHERE follower_key=? ORDER BY followed_ms DESC,username', key],
      [`SELECT o.game_id AS id, o.username AS maker FROM follows f JOIN game_owners o ON o.username=f.username
        WHERE f.follower_key=? ORDER BY o.rowid DESC LIMIT ?`, key, newestGames],
    ]);
    let games = [];
    if (owned.length) {
      // Owners are recorded before a game is published. Leave out drafts and
      // games that are hidden or waiting for review.
      const checks = owned.map(game => context(game.id));
      const [[listed]] = await batch([[
        'SELECT ' + checks.map((check, i) => `${check.visible} AS g${i}`).join(','), ...checks.flatMap(check => check.args)]]);
      games = owned.filter((game, i) => listed['g' + i]).map(({ id, maker }) => ({ id, maker }));
    }
    return { following: players.map(row => row.username), games };
  }
  return {
    following,
    async followers(username, profile = null) {
      const [[row]] = await batch([[`SELECT COUNT(*) AS followers,
        COALESCE(MAX(follower_key=?),0) AS following FROM follows WHERE username=?`, profile?.key ?? '', username]]);
      return { followers: row.followers, following: !!row.following };
    },
    async follow(profile, username, on) {
      const { key } = profile;
      const [, found, kept] = await batch([
        on ? [`INSERT OR IGNORE INTO follows(follower_key,username,followed_ms) SELECT ?,username,? FROM profiles
            WHERE username=? AND (SELECT COUNT(*) FROM follows WHERE follower_key=?) < ?`, key, Date.now(), username, key, mostFollowed]
          : ['DELETE FROM follows WHERE follower_key=? AND username=?', key, username],
        ['SELECT 1 FROM profiles WHERE username=?', username],
        ['SELECT 1 FROM follows WHERE follower_key=? AND username=?', key, username],
      ]);
      if (!found.length) throw noPlayer();
      if (on && !kept.length) {
        throw new ApiError(409, 'FOLLOW_LIMIT', `You can follow up to ${mostFollowed} players. Unfollow someone first.`);
      }
      return following(profile);
    },
  };
}
