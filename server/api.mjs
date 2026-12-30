import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { accountHourly, accountSession, requestGame } from './accounts.mjs';
import { maxCoverField, parseCover } from './cover.mjs';
import { matchesETag } from './static.mjs';
import { posterPath, posterResponse } from './gen/poster-response.mjs';
import { digest, randomToken } from './store.mjs';
import { commentHours, commentMinutes, commentRequest, commentReviewPath } from './community.mjs';
import { matchBodyBytes, matchHours, matchMinutes, matchRequest } from './matches.mjs';
import * as putt from '../public/games/putt/rules.mjs';
import { ApiError, communityReportLimit, invalid, decision, gameURL, report, stateChanges, submission, token } from './validation.mjs';

const MAX_BODY = 16 * 1024;
const MINUTE = 60_000;
const decoder = new TextDecoder('utf-8', { fatal: true });
const matchRules = { putt };

function rateLimiter() {
  const counters = new Map();
  let sweepAt = 0;
  return (ip, group, limit, period = MINUTE) => {
    const time = Date.now();
    if (time >= sweepAt) {
      for (const [key, bucket] of counters) if (time >= bucket.until) counters.delete(key);
      sweepAt = time + MINUTE;
    }
    const key = group + ':' + ip;
    let bucket = counters.get(key);
    if (!bucket || time >= bucket.until) {
      if (counters.size >= 50_000) counters.delete(counters.keys().next().value);
      bucket = { count: 0, until: time + period };
      counters.set(key, bucket);
    }
    if (++bucket.count > limit) {
      const error = new ApiError(429, 'RATE_LIMIT', 'Too many requests. Please try again later.');
      error.retryAfter = Math.ceil((bucket.until - time) / 1000);
      throw error;
    }
  };
}

async function jsonBody(req, allowCover = false, maxBody = MAX_BODY) {
  const limit = maxBody + (allowCover ? maxCoverField : 0);
  const tooLarge = () => new ApiError(413, 'BODY_TOO_LARGE', 'Request body is too large.');
  if (Number(req.headers['content-length']) > limit) throw tooLarge();
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new ApiError(415, 'JSON_REQUIRED', 'Send an application/json body.');
  }
  let length = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > limit) throw tooLarge();
    chunks.push(chunk);
  }
  let parsed;
  try {
    parsed = JSON.parse(decoder.decode(Buffer.concat(chunks)));
  } catch {
    throw invalid('Send valid JSON.');
  }
  if (parsed === null || Array.isArray(parsed) || typeof parsed !== 'object') throw invalid('Send a JSON object.');
  if (allowCover && length > maxBody &&
      (typeof parsed.coverData !== 'string' || length - Buffer.byteLength(parsed.coverData) > maxBody)) throw tooLarge();
  return parsed;
}

function sendCover(req, res, { jpeg, etag }, admin = false) {
  res.setHeader('Content-Type', 'image/jpeg');
  if (!admin) {
    const tag = '"' + etag + '"';
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, no-cache');
    res.setHeader('ETag', tag);
    if (matchesETag(req, tag)) return res.writeHead(304).end();
  }
  res.setHeader('Content-Length', jpeg.byteLength);
  res.end(req.method === 'HEAD' ? undefined : jpeg);
}

export function sendJSON(res, body, status = 200) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(data),
  });
  res.end(data);
}

function browserHash(req, res, secure) {
  const cookie = req.headers.cookie?.match(/(?:^|;\s*)arcade_browser=([\w-]{43})(?:;|$)/);
  const browser = cookie?.[1] || randomToken();
  if (!cookie) {
    const flags = '; Path=/api; HttpOnly; SameSite=Lax; Max-Age=31536000' + (secure ? '; Secure' : '');
    res.setHeader('Set-Cookie', 'arcade_browser=' + browser + flags);
  }
  return digest(browser);
}

export function createAPI(store, { adminKey, trustProxy, studio, edition }) {
  const consume = rateLimiter();
  const secret = adminKey && Buffer.from(digest(adminKey), 'hex');

  return async function serveAPI(req, res, path, origin) {
    const method = req.method;
    const headers = req.headers;
    const read = method === 'GET' || method === 'HEAD';
    const publicCover = read && /^\/api\/games\/([\w-]{1,80})\/cover$/.exec(path);
    const poster = read && posterPath.exec(path);
    if (!publicCover && !poster && ((headers.origin && headers.origin !== origin.origin) ||
        (headers['sec-fetch-site'] && !['same-origin', 'none'].includes(headers['sec-fetch-site'])))) {
      throw new ApiError(403, 'CROSS_ORIGIN', 'This API only accepts same-origin requests.');
    }
    if (read && path === '/api/health') return sendJSON(res, { ok: true });

    // Opt in only behind one trusted, non-bypassable proxy that overwrites
    // or appends the real client address to X-Forwarded-For.
    const forwarded = trustProxy && headers['x-forwarded-for']?.split(',').at(-1).trim();
    const ip = forwarded && isIP(forwarded) ? forwarded : req.socket.remoteAddress;
    consume(ip, 'all', 600);
    if (publicCover) return sendCover(req, res, store.cover(publicCover[1]));
    if (poster) {
      const image = await posterResponse(studio, poster, method, headers['if-none-match']);
      return res.writeHead(image.status, image.headers).end(image.body);
    }
    const browser = () => browserHash(req, res, origin.protocol === 'https:');
    if (path.startsWith('/api/matches')) {
      const charge = group => Object.hasOwn(matchMinutes, group)
        ? consume(ip, group, matchMinutes[group])
        : consume(ip, group, matchHours[group], 60 * MINUTE);
      return sendJSON(res, ...await matchRequest({
        method, path, browser, charge, db: store.generationDb, rules: matchRules,
        readBody: () => jsonBody(req, false, matchBodyBytes),
      }));
    }
    const profile=accountSession(store.generationDb,headers.cookie,origin.protocol==='https:');
    const profileLimit=action=>consume(ip,action,accountHourly[action],60*MINUTE);
    if(path.startsWith('/api/profile')){
      const data=await profile.route(method,path,()=>jsonBody(req),profileLimit,cookie=>res.setHeader('Set-Cookie',cookie));
      if(data)return sendJSON(res,...data);
    }
    if(method==='POST' && path==='/api/generation')
      return sendJSON(res,await requestGame(profile,studio,store,()=>jsonBody(req),profileLimit,browser),201);
    if (method === 'GET' && path === '/api/generation') return sendJSON(res,await studio.status());
    const recipe = method === 'GET' && /^\/api\/games\/(ai-[0-9a-f]{24})\/recipe$/.exec(path);
    if (recipe) return sendJSON(res,await studio.recipe(recipe[1]));

    if (path.startsWith('/api/admin/')) {
      const key = headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
      if (!secret || !key || !timingSafeEqual(secret, Buffer.from(digest(key), 'hex'))) {
        consume(ip, 'auth', 12);
        throw new ApiError(401, 'UNAUTHORIZED', 'A valid moderator key is required.');
      }
      if (method === 'GET' && path === '/api/admin/queue') return sendJSON(res, store.queue());
      const comment = commentReviewPath.exec(path);
      if (method === 'POST' && comment) {
        return sendJSON(res, await store.moderateComment(comment[1], comment[2]));
      }
      const image = read && /^\/api\/admin\/submissions\/([\w-]{1,80})\/cover$/.exec(path);
      if (image) return sendCover(req, res, store.cover(image[1], true), true);
      const edit = /^\/api\/admin\/submissions\/([\w-]{1,80})$/.exec(path);
      if (method === 'PATCH' && edit) {
        const input = decision(await jsonBody(req));
        return sendJSON(res, { submission: store.moderate(edit[1], input, origin.hostname) });
      }
      const resolve = /^\/api\/admin\/reports\/([\w-]{1,80})\/resolve$/.exec(path);
      if (method === 'POST' && resolve) {
        store.resolveReport(resolve[1]);
        return sendJSON(res, { ok: true });
      }
    }

    if (method === 'POST' && path === '/api/validate-url') {
      consume(ip, 'preview', 90);
      return sendJSON(res, { url: gameURL((await jsonBody(req)).url, origin.hostname) });
    }
    if (method === 'POST' && path === '/api/submissions') {
      const body = await jsonBody(req, true);
      const {username}=await profile.requireProfile();
      const input = submission({...body,creator:'@'+username}, origin.hostname);
      if (body.coverData != null) consume(ip, 'cover', 36, 60 * MINUTE);
      const cover = parseCover(body.coverData);
      consume(ip, 'submit', 12, 60 * MINUTE);
      return sendJSON(res, store.submit(input, cover,username), 201);
    }
    if (method === 'POST' && path === '/api/submissions/status') {
      consume(ip, 'status', 100);
      const receipt = token((await jsonBody(req)).receipt, 'receipt');
      return sendJSON(res, { submission: store.status(receipt) });
    }

    if (method === 'GET' && path === '/api/games') {
      const compact = !!edition && new URL(req.url,origin).searchParams.get('compact') === '1';
      return sendJSON(res, { games: store.games(browser(), compact,(await profile.current())?.username), ...(compact && {edition}) });
    }
    if (path.includes('/comments')) {
      const charge = group => group in commentMinutes
        ? consume(ip, group, commentMinutes[group])
        : consume(ip, group, commentHours[group], 60 * MINUTE);
      const result = await commentRequest(method, path, new URL(req.url, origin), browser,
        () => jsonBody(req), charge, store,await profile.current());
      if (result) return sendJSON(res, ...result);
    }
    const match = /^\/api\/games\/([\w-]{1,80})(?:\/(state|play|report))?$/.exec(path);
    if (match) {
      const [, id, action] = match;
      if (method === 'GET' && !action) return sendJSON(res, { game: store.getGame(id, browser()) });
      if (method === 'PUT' && action === 'state') {
        consume(ip, 'state', 180);
        const patch = stateChanges(await jsonBody(req));
        return sendJSON(res, { game: store.state(id, browser(), patch) });
      }
      if (method === 'POST' && action === 'play') {
        consume(ip, 'play', 180);
        const sessionId = token((await jsonBody(req)).sessionId, 'session ID');
        const receipt = {};
        const game = store.play(id, browser(), sessionId, receipt);
        if (receipt.fresh) await studio?.notePlay().catch(()=>{});
        return sendJSON(res, { game });
      }
      if (method === 'POST' && action === 'report') {
        consume(ip, 'report', 24, 60 * MINUTE);
        const data = report(await jsonBody(req));
        const quarantined = store.report(id, browser(), data,
          () => consume(ip, 'community', communityReportLimit, 60 * MINUTE));
        return sendJSON(res, quarantined ? { ok: true, quarantined: true } : { ok: true });
      }
    }
    throw new ApiError(404, 'NOT_FOUND', 'API route not found.');
  };
}
