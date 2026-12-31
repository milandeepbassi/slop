import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { followHours, followMinutes, followRequest, followStore } from './follows.mjs';
import { insightHours, insightMinutes, insightRequest, insightStore, visitRequest } from './insights.mjs';
import { usernameOf } from './profiles.mjs';
import { scoreHours, scoreMinutes, scoreRequest, scoreStore } from './scores.mjs';
import { ApiError, invalid, text } from './validation.mjs';

export const commentMinutes = { readComments: 120, postComment: 12, deleteComment: 36, readPlayer: 60, ...scoreMinutes, ...followMinutes, ...insightMinutes };
export const commentHours = { writeComments: 60, flagComment: 12, ...scoreHours, ...followHours, ...insightHours };
export const commentReviewPath = /^\/api\/admin\/comments\/([a-f0-9]{24})\/(restore|remove)$/;
export const flaggedComments = `SELECT id, game_id AS gameId, title, author, text,
  created_at AS createdAt, reported_at AS reportedAt FROM game_comments
  WHERE reported_at IS NOT NULL ORDER BY reported_at DESC, id DESC`;
const commentsPath = /^\/api\/games\/([\w-]{1,80})\/comments(?:\/([a-f0-9]{24})(\/report)?)?$/;
const pageSize = 20;
const missingGame = () => new ApiError(404, 'NOT_FOUND', 'Game not found.');
const missingComment = () => new ApiError(404, 'NOT_FOUND', 'Comment not found.');
const staleComment = () => new ApiError(409, 'STALE_REVIEW', 'This comment changed. Refresh the queue.');
const randomId = () => Buffer.from(crypto.getRandomValues(new Uint8Array(12))).toString('hex');
const hash = value => createHash('sha256').update(value).digest('hex');
const identity = (gameId, browser) => hash('comment:' + gameId + ':' + browser);
const accountIdentity = (gameId, profile) => hash('profile-comment:' + gameId + ':' + profile.key);
// Keep old browser-owned comments manageable after a player claims a name.
// New comments belong only to the account, including on a shared computer.
function viewerKeys(id, browser, profile) {
  const legacy = identity(id, browser);
  return [profile ? accountIdentity(id, profile) : legacy, legacy];
}

export function reactions(totals, state) {
  const vote = state?.liked ? 1 : state?.disliked ? -1 : 0;
  return {
    vote, liked: vote === 1, saved: !!state?.saved,
    likeCount: totals?.like_count ?? 0, dislikeCount: totals?.dislike_count ?? 0,
    playCount: totals?.play_count ?? 0, commentCount: totals?.comment_count ?? 0,
  };
}

// Guests on a leaderboard get one of these names. Public comments use the
// account attached to the session and never accept a supplied name.
const adjectives = 'Amber Aqua Arctic Bold Bright Calm Clever Cloudy Coral Cosmic Daring Dusky Emerald Frosty Gentle Golden Happy Jolly Lucky Lunar Merry Mint Misty Neon Noble Red Silver Solar Starry Sunny Swift Velvet'.split(' ');
const animals = 'Badger Bat Bear Bee Bird Cat Crab Deer Dolphin Duck Falcon Finch Fox Frog Gecko Hare Hawk Koala Lynx Moth Otter Owl Panda Penguin Puffin Rabbit Raven Ray Seal Tiger Turtle Whale'.split(' ');
function alias(key) {
  const bytes = Buffer.from(key, 'hex');
  return adjectives[bytes[0] % adjectives.length] + ' ' + animals[bytes[1] % animals.length] +
    ' ' + (100 + bytes.readUInt16BE(2) % 900);
}

function commentText(value) {
  const content = text(value, 'Comment', 280, false, { codePoints: true }).replace(/\s+/gu, ' ');
  const normalized = content.normalize('NFKC').replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/gu, '');
  if (!normalized.trim() || /^[\p{Cf}\p{M}\s]+$/u.test(normalized)) throw invalid('Enter a comment.');
  // The client also renders these strings as text. Avoid clickable destinations,
  // contact solicitations and markup even in clients that auto-link text.
  const markup = /<\s*[!?/\p{L}]|&(?:lt|gt|#0*60|#x0*3c);/iu;
  const link = /(?:https?|javascript|mailto|data|tel|sms|file|ftp)\s*:|\/\/|www\s*\.|[\p{L}\p{N}_-]+(?:\.|\[\.\])[\p{L}]{2,}(?=\b|[^\p{L}]|$)/iu;
  const contact = /\b(?:whatsapp|telegram|signal|discord)\s*[:@]|\w+@\w+|(?:^|\s)\+?\d(?:[- .()]*\d){8,}(?=\s|$)/iu;
  const scam = /\b(?:seed phrase|recovery phrase|free (?:crypto|bitcoin|gift cards?)|connect (?:your )?wallet|send (?:me )?your password)\b/iu;
  if (/\b(?:[0-9A-HJKMNP-TV-Z]{5}[- ]?){5}[0-9A-HJKMNP-TV-Z]{5}\b/iu.test(normalized)) {
    throw invalid('Keep your sign-in code private. Remove it before posting.');
  }
  if (markup.test(normalized) || link.test(normalized) || contact.test(normalized) || scam.test(normalized)) {
    throw invalid('Keep comments about the game. Leave out links, contact details and promotions.');
  }
  return content;
}

function cursorFor(row) {
  return Buffer.from(row.createdAt + '~' + row.id).toString('base64url');
}

function cursorFrom(url) {
  const values = url.searchParams.getAll('cursor');
  if (!values.length) return null;
  if (values.length === 1 && /^[\w-]{66}$/.test(values[0])) {
    const bytes = Buffer.from(values[0], 'base64url');
    const parts = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z)~([a-f0-9]{24})$/.exec(bytes.toString('utf8'));
    if (parts && bytes.toString('base64url') === values[0] && Number.isFinite(Date.parse(parts[1]))) {
      return [parts[1], parts[2]];
    }
  }
  throw invalid('Invalid comment cursor.');
}

export async function commentRequest(method, path, url, browser, readBody, charge, store, profile = null) {
  const route = commentsPath.exec(path);
  if (!route) return;
  const [, id, commentId, report] = route;
  // Leaderboards share this route because the hosted site serves a fixed list
  // of routes. They have their own limits and storage.
  if (method === 'GET' && !commentId && url.searchParams.has('scores')) {
    return scoreRequest(method, id, { version: url.searchParams.get('version') }, browser, charge, store, profile);
  }
  // So do public profiles, which aren't about the game in the path. They hold
  // only what games and leaderboards already show under this username.
  if (method === 'GET' && !commentId && url.searchParams.has('player')) {
    await charge('readPlayer');
    const username = usernameOf(url.searchParams.get('player'));
    if (!username) throw new ApiError(404, 'NO_PLAYER', 'There’s no player with that name.');
    const player = { ...await store.player(username), ...await store.followers(username, profile) };
    const games = (await store.games(browser(), true, username)).filter(game => game.owner === username);
    return [{ player: { ...player, games } }, 200];
  }
  if (method === 'GET' && !commentId && url.searchParams.has('following')) {
    return followRequest(null, charge, store, profile);
  }
  if (method === 'GET' && !commentId && url.searchParams.has('insights')) {
    return insightRequest(charge, store, profile);
  }
  if (method === 'GET' && !commentId) {
    await charge('readComments');
    return [await store.comments(id, browser(), cursorFrom(url), profile), 200];
  }
  if (method === 'POST' && !commentId) {
    const body = await readBody();
    if (Object.hasOwn(body, 'score')) return scoreRequest(method, id, body, browser, charge, store, profile);
    if (Object.hasOwn(body, 'follow')) return followRequest(body, charge, store, profile);
    if (Object.hasOwn(body, 'visit')) return visitRequest(id, body, browser, charge, store, profile);
    await charge('postComment');
    if (!profile?.key || !profile.username) {
      throw new ApiError(401, 'PROFILE_REQUIRED', 'Claim a username or sign in to comment.');
    }
    if (Object.keys(body).some(field => field !== 'text')) throw invalid('Send only the comment text.');
    const content = commentText(body.text);
    await charge('writeComments');
    return [await store.postComment(id, null, content, profile), 201];
  }
  if (method === 'POST' && report) {
    await readBody();
    await charge('flagComment');
    return [await store.reportComment(id, commentId, browser(), profile), 200];
  }
  if (method === 'DELETE' && commentId && !report) {
    await charge('deleteComment');
    return [await store.deleteComment(id, commentId, browser(), profile), 200];
  }
}

const publicFields = 'id, author, text, created_at AS createdAt';
const publicComment = row => ({
  id: row.id, author: row.author, text: row.text, createdAt: row.createdAt, mine: !!row.mine,
});
function count(rows) {
  if (!rows[0]) throw missingGame();
  return rows[0].comment_count;
}

// Each statement is [SQL, ...boundValues]. A batch runs in one transaction.
// qualify() supplies a public game lookup and an aggregate update for that
// game's storage layout. No mutation or count change is made on a stale read.
export function commentStore(batch, qualify) {
  function context(id) {
    const { lookup, adjust } = qualify(id);
    const [query, ...args] = lookup;
    return { lookup, adjust, visible: `EXISTS (${query})`, args };
  }
  // Guests get the same kind of random name that comments once used.
  function people(id, browser, profile) {
    const [key, guest] = viewerKeys(id, browser, profile);
    return { key, guest, author: profile ? '@' + profile.username : alias(guest) };
  }
  return {
    ...scoreStore(batch, context, people),
    ...followStore(batch, context),
    ...insightStore(batch, context),
    async comments(id, browser, cursor, profile = null) {
      const { lookup, visible, args } = context(id);
      const older = cursor ? 'AND (created_at,id) < (?,?)' : '';
      const [totals, rows] = await batch([
        lookup,
        [`SELECT ${publicFields}, owner_key IN (?,?) AS mine FROM game_comments
          WHERE game_id=? AND reported_at IS NULL ${older} AND ${visible}
          ORDER BY created_at DESC,id DESC LIMIT ?`,
        ...viewerKeys(id, browser, profile), id, ...(cursor || []), ...args, pageSize + 1],
      ]);
      return {
        comments: rows.slice(0, pageSize).map(publicComment),
        nextCursor: rows.length > pageSize ? cursorFor(rows[pageSize - 1]) : null,
        commentCount: count(totals),
      };
    },

    async postComment(id, browser, content, profile = null) {
      const { lookup, adjust } = context(id);
      const [source, ...sourceArgs] = lookup;
      const owner = profile ? accountIdentity(id, profile) : identity(id, browser);
      const author = profile ? '@' + profile.username : alias(owner);
      const body = hash(content.normalize('NFKC').toLowerCase().replace(/\p{Cf}/gu, ''));
      const key = randomId();
      const time = Date.now();
      const recent = new Date(time - 10 * 60_000).toISOString();
      const [inserted, , totals] = await batch([
        [`INSERT INTO game_comments(id, game_id, title, owner_key, author, text, body_key, created_at)
          SELECT ?, ?, g.title, ?, ?, ?, ?, ? FROM (${source}) AS g WHERE NOT EXISTS (
            SELECT 1 FROM game_comments WHERE owner_key=? AND body_key=? AND created_at>=?
          ) RETURNING ${publicFields}, 1 AS mine`,
        key, id, owner, author, content, body, new Date(time).toISOString(), ...sourceArgs, owner, body, recent],
        adjust(1, ['EXISTS (SELECT 1 FROM game_comments WHERE id=?)', key]),
        lookup,
      ]);
      const commentCount = count(totals);
      if (!inserted.length) throw new ApiError(409, 'DUPLICATE_COMMENT', 'You already posted this comment.');
      return { comment: publicComment(inserted[0]), commentCount };
    },

    async reportComment(id, key, browser, profile = null) {
      const { lookup, adjust, visible, args } = context(id);
      const keys = viewerKeys(id, browser, profile);
      const token = randomId();
      const previous = 'EXISTS (SELECT 1 FROM comment_reports WHERE comment_id=? AND reporter_key IN (?,?))';
      // The temporary token links the hide, reporter history and decrement.
      // A retried request cannot hide a restored comment a second time.
      const [before, , , , totals] = await batch([
        [`SELECT owner_key IN (?,?) AS mine, reported_at, ${previous} AS repeated
          FROM game_comments WHERE id=? AND game_id=?`, ...keys, key, ...keys, key, id],
        [`UPDATE game_comments SET reported_at=?, report_token=? WHERE id=? AND game_id=?
          AND owner_key NOT IN (?,?) AND reported_at IS NULL AND NOT ${previous} AND ${visible}`,
        new Date().toISOString(), token, key, id, ...keys, key, ...keys, ...args],
        [`INSERT INTO comment_reports(comment_id,reporter_key)
          SELECT id,? FROM game_comments WHERE id=? AND report_token=? UNION
          SELECT id,? FROM game_comments WHERE id=? AND report_token=?`, keys[0], key, token, keys[1], key, token],
        adjust(-1, ['EXISTS (SELECT 1 FROM game_comments WHERE id=? AND report_token=?)', key, token]),
        lookup,
      ]);
      const commentCount = count(totals);
      const row = before[0];
      if (!row || (row.reported_at && !row.repeated && !row.mine)) throw missingComment();
      if (row.mine) throw new ApiError(403, 'FORBIDDEN', 'You cannot report your own comment.');
      return { ok: true, commentCount };
    },

    async deleteComment(id, key, browser, profile = null) {
      const { lookup, adjust, visible, args } = context(id);
      const keys = viewerKeys(id, browser, profile);
      const [before, , , totals] = await batch([
        ['SELECT owner_key IN (?,?) AS mine, reported_at FROM game_comments WHERE id=? AND game_id=?', ...keys, key, id],
        adjust(-1, [`EXISTS (SELECT 1 FROM game_comments WHERE id=? AND game_id=? AND owner_key IN (?,?)
          AND reported_at IS NULL) AND ${visible}`, key, id, ...keys, ...args]),
        [`DELETE FROM game_comments WHERE id=? AND game_id=? AND owner_key IN (?,?) AND ${visible}`, key, id, ...keys, ...args],
        lookup,
      ]);
      const commentCount = count(totals);
      if (!before.length || (before[0].reported_at && !before[0].mine)) throw missingComment();
      if (!before[0].mine) throw new ApiError(403, 'FORBIDDEN', 'Only the author can delete a comment.');
      return { ok: true, commentCount };
    },

    async moderateComment(key, action) {
      if (!['restore', 'remove'].includes(action)) throw invalid('Choose restore or remove.');
      const [[row]] = await batch([['SELECT game_id, report_token FROM game_comments WHERE id=?', key]]);
      if (!row) throw missingComment();
      if (!row.report_token) throw staleComment();
      const condition = 'id=? AND report_token=?';
      const args = [key, row.report_token];
      const statements = [];
      if (action === 'restore') {
        const { adjust } = context(row.game_id);
        statements.push(adjust(1, [`EXISTS (SELECT 1 FROM game_comments WHERE ${condition})`, ...args]));
        statements.push([`UPDATE game_comments SET reported_at=NULL, report_token=NULL WHERE ${condition} RETURNING id`, ...args]);
      } else {
        statements.push([`DELETE FROM game_comments WHERE ${condition} RETURNING id`, ...args]);
      }
      const changes = await batch(statements);
      if (!changes.at(-1).length) throw staleComment();
      return { ok: true };
    },
  };
}

// Per-game tables start with no row. Add the initial counter only for a
// successful insertion. Decrements always target an existing aggregate.
export function adjustTotals(table, id) {
  return (amount, [guard, ...args]) => amount > 0
    ? [`INSERT INTO ${table}(game_id,comment_count) SELECT ?,1 WHERE ${guard}
      ON CONFLICT(game_id) DO UPDATE SET comment_count=comment_count+1`, id, ...args]
    : [`UPDATE ${table} SET comment_count=comment_count-1 WHERE game_id=? AND ${guard}`, id, ...args];
}

export function mixThread(id, title) {
  return {
    lookup: [`SELECT ? AS title, COALESCE(
      (SELECT comment_count FROM mix_totals WHERE game_id=?),0) AS comment_count`, title, id],
    adjust: adjustTotals('mix_totals', id),
  };
}

export const mixState = `SELECT t.like_count,t.dislike_count,t.comment_count,b.liked,b.disliked,b.saved
  FROM (SELECT ? AS id) m LEFT JOIN mix_totals t ON t.game_id=m.id
  LEFT JOIN mix_states b ON b.game_id=m.id AND b.browser_hash=?`;
