import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createArcade } from '../server/index.mjs';

const key = 'fixture-key-available-only-in-tests';
const auth = { authorization: 'Bearer ' + key };
const seed = {
  id: 'jump', title: 'Jump!', creator: 'Test Studio', controls: 'Tap to jump',
  description: 'Jump over the river.', category: 'Arcade', color: '#28ec81',
  url: '/games/jump/index.html', art: '/games/jump/art.png', custom: { loop: true },
};
const entry = {
  title: 'Drift', controls: 'Drag to turn', category: 'Racing',
  url: 'https://play.example.com/a?portrait=1#level', description: 'Get to the finish.',
  contact: 'creator@example.invalid', rights: true,
};
const sessionId = 'anonymous-session-for-test';
const claim = username => ({ method: 'POST', body: { username }, expected: 201 });
const status = receipt => ({ method: 'POST', body: { receipt } });
const submit = (game = entry) => ({ method: 'POST', body: game, expected: 201 });
const play = id => ({ method: 'POST', body: { sessionId: id || sessionId } });
const state = body => ({ method: 'PUT', body });
const review = (next, more = {}) => ({ method: 'PATCH', headers: auth, body: { status: next, ...more } });
const queue = { headers: auth };

// Every test has its own origin, data directory and static files. No external
// service is contacted, including for URL validation or moderation.
async function fixture(t, { distOnly = false, ...config } = {}) {
  const root = mkdtempSync(join(fileURLToPath(new URL('../server/', import.meta.url)), 'temp-api-'));
  let base, app;
  function put(path, content) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  const source = distOnly ? 'dist' : 'public';
  put(source + '/catalog.json', JSON.stringify([seed]));
  put(source + '/games/jump/index.html', '<html>Jump</html>');
  put(source + '/games/bridge.js', 'window.bridge = true');
  put('dist/index.html', '<html>Arcade</html>');
  put('dist/assets/view-bBBB39jK.js', 'const example = 1');
  put('dist/.data/private.txt', 'Do not serve.');

  async function start() {
    app = createArcade({ root, port: 0, adminKey: key, ...config });
    const { address, port } = await app.listen();
    base = `http://${address}:${port}`;
  }
  function browser() {
    const cookies = new Map();
    return async (path, { method = 'GET', headers = {}, body, expected = 200, raw } = {}) => {
      const cookie = [...cookies.values()].join('; ');
      const res = await fetch(base + path, {
        method, headers: {
          ...(cookie && { cookie }), ...(body !== undefined && { 'content-type': 'application/json' }),
          ...headers,
        },
        body: raw ?? JSON.stringify(body),
      });
      const data = await res.json();
      for (const header of res.headers.getSetCookie()) {
        const pair = header.split(';')[0];
        const name = pair.slice(0, pair.indexOf('='));
        if (/;\s*Max-Age=0\b/i.test(header)) cookies.delete(name);
        else cookies.set(name, pair);
      }
      assert.equal(res.status, expected, `${method} ${path} returned ${res.status}: ${data.error ?? 'unexpected success'}`);
      if (expected >= 400) {
        assert.equal(typeof data.error, 'string');
        assert.equal(typeof data.code, 'string');
      }
      return data;
    };
  }
  async function member(username = 'game_maker') {
    const client = browser();
    const { profile } = await client('/api/profile/claim', claim(username));
    assert.deepEqual(profile, { username });
    return client;
  }
  t.after(async () => {
    await app?.close();
    rmSync(root, { recursive: true, force: true });
  });
  await start();
  return {
    root, put, browser, member, close: () => app.close(), start,
    key: app.temporaryKey, fetch: (path, init) => fetch(base + path, init),
  };
}

test('SPA deep links, cache validation, byte ranges and game frame boundaries', async t => {
  const f = await fixture(t);
  for (const path of ['/', '/admin', '/g/jump', '/g/jump?invite=1', '/saved']) {
    const res = await f.fetch(path);
    assert.equal(res.status, 200);
    assert.equal(await res.text(), '<html>Arcade</html>');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('referrer-policy'), 'same-origin');
    assert.match(res.headers.get('content-security-policy'), /frame-src 'self' https:/);
    assert.match(res.headers.get('content-security-policy'), /script-src 'self';/);
    assert.match(res.headers.get('permissions-policy'), /microphone=\(self\)/);
  }
  const game = await f.fetch(seed.url);
  assert.equal(await game.text(), '<html>Jump</html>');
  assert.equal(game.headers.get('access-control-allow-origin'), '*');
  assert.equal(game.headers.get('referrer-policy'), 'no-referrer');
  assert.match(game.headers.get('permissions-policy'), /microphone=\(\)/);
  assert.match(game.headers.get('content-security-policy'), /sandbox allow-scripts/);
  assert.match(game.headers.get('content-security-policy'), /connect-src http:\/\/127\.0\.0\.1:\d+\/games\//);
  assert.equal((await f.fetch('/games/jump/')).status, 200);
  assert.equal((await f.fetch('/games/bridge.js')).status, 200);
  const path = '/assets/view-bBBB39jK.js';
  const all = await f.fetch(path, { method: 'HEAD' });
  assert.match(all.headers.get('cache-control'), /immutable/);
  assert.equal(await all.text(), '');
  assert.equal((await f.fetch(path, { headers: { 'if-none-match': all.headers.get('etag') } })).status, 304);
  const chunk = await f.fetch(path, { headers: { range: 'bytes=1-3' } });
  assert.equal(chunk.status, 206);
  assert.equal(await chunk.text(), 'ons');
  assert.equal((await f.fetch(path, { headers: { range: 'bytes=500-' } })).status, 416);
  const api = await f.fetch('/api/games');
  assert.equal(api.headers.get('access-control-allow-origin'), null);
  assert.match(api.headers.get('cache-control'), /no-store/);
  assert.match(api.headers.get('set-cookie'), /Path=\/api; HttpOnly; SameSite=Lax/);
  for (const bad of [
    '/games/missing/index.html', '/games/%2E%2E%2Findex.html', '/games/%2e%2e%5cindex.html',
    '/.data/arcade.sqlite', '/.data/private.txt', '/index.html%00', '/server/index.mjs', '/foo.js',
  ]) assert.equal((await f.fetch(bad)).status, 404, bad);
  assert.equal((await f.fetch('/bad%zz')).status, 400);
  assert.equal((await f.fetch('/api/not-found')).status, 404);
});

test('a built-only deployment serves its own catalog and handles readiness probes', async t => {
  const f = await fixture(t, { distOnly: true });
  const api = f.browser();
  assert.deepEqual(await api('/api/health'), { ok: true });
  const probe = await f.fetch('/api/health', { method: 'HEAD' });
  assert.equal(probe.status, 200);
  assert.equal(await probe.text(), '');
  assert.equal((await api('/api/games')).games[0].id, seed.id);
  assert.equal(await (await f.fetch(seed.url)).text(), '<html>Jump</html>');
});

test('generated reports retain an exact run link without creating a game or play row', async t => {
  const f = await fixture(t);
  const api = f.browser();
  await api('/api/games');
  const report = { method: 'POST', body: { reason: 'Broken', details: 'Missed controls.' } };
  const id = 'mix-glide-33aa00ff';
  const path = '/api/games/' + id;
  assert.deepEqual(await api(path + '/report', report), { ok: true });
  await api(path + '/report', report);
  assert.equal((await api(path)).game.source, 'mix');
  await api(path + '/play', { ...play(), expected: 404 });
  assert.equal((await api(path + '/state', state({ liked: true }))).game.vote, 1);
  for (const invalidId of ['mix-nothing-33aa00ff', 'mix-glide-33AA00FF', 'mix-glide-1']) {
    await api('/api/games/' + invalidId + '/report', { ...report, expected: 404 });
  }
  assert.deepEqual((await api('/api/games')).games.map(g => g.id), [seed.id]);
  await f.close();
  await f.start();
  const { reports } = await api('/api/admin/queue', queue);
  assert.equal(reports.length, 1);
  assert.equal(reports[0].gameId, id);
  assert.equal(reports[0].title, 'Slop Mix • ' + id);
  await api('/api/admin/reports/' + reports[0].id + '/resolve', { ...queue, method: 'POST' });
  assert.deepEqual((await api('/api/admin/queue', queue)).reports, []);
});

test('a seeded share card takes priority over portrait art without changing the feed', async t => {
  const f = await fixture(t);
  await f.close();
  const card = '/games/jump/share.jpg';
  f.put('public/catalog.json', JSON.stringify([{ ...seed, shareArt: card }]));
  f.put('dist/index.html', shell(true));
  await f.start();
  const response = await f.fetch('/g/jump');
  const html = await response.text();
  assert.ok(html.includes('property="og:image" content="' + new URL(response.url).origin + card + '"'));
  assert.ok(html.includes('property="og:image:type" content="image/jpeg"'));
  assert.ok(html.includes('property="og:image:width" content="1200"'));
  assert.ok(html.includes('property="og:image:height" content="630"'));
  assert.equal((await f.browser()('/api/games')).games[0].art, seed.art);
});

test('likes and saves are independent, durable and idempotent under repeated taps', async t => {
  const f = await fixture(t);
  const a = f.browser(), b = f.browser();
  const { games } = await a('/api/games');
  assert.equal(games.length, 1);
  assert.deepEqual(games[0], {
    ...seed, source: 'seed', createdAt: games[0].createdAt,
    liked: false, saved: false, vote: 0, likeCount: 0, dislikeCount: 0, commentCount: 0, playCount: 0,
  });
  await b('/api/games');
  const path = '/api/games/jump';
  await Promise.all([
    a(path + '/state', state({ saved: true })),
    a(path + '/state', state({ liked: true })),
    a(path + '/state', state({ liked: true })),
    b(path + '/state', state({ liked: true })),
  ]);
  const { game } = await a(path);
  assert.equal(game.liked, true);
  assert.equal(game.saved, true);
  assert.equal(game.likeCount, 2);
  assert.equal((await b(path)).game.saved, false);
  assert.equal((await a(path + '/state', state({ liked: false }))).game.likeCount, 1);
  await f.close();
  f.put('public/catalog.json', JSON.stringify([{ ...seed, title: 'Updated game' }]));
  await f.start();
  const after = (await a(path)).game;
  assert.equal(after.saved, true);
  assert.equal(after.liked, false);
  assert.equal(after.likeCount, 1);
  assert.equal(after.title, 'Updated game');
  await f.close();
  f.put('public/catalog.json', '[]');
  await f.start();
  assert.deepEqual((await a('/api/games')).games, []);
  await a(path, { expected: 404 });
  await a(path + '/state', { ...state({ liked: true }), expected: 404 });
});

test('one play per game, browser and session survives concurrent requests and restarts', async t => {
  const f = await fixture(t);
  const a = f.browser(), b = f.browser();
  const path = '/api/games/jump/play';
  await Promise.all([a('/api/games'), b('/api/games')]);
  await Promise.all(Array.from({ length: 12 }, () => a(path, play())));
  assert.equal((await a(path, play())).game.playCount, 1);
  assert.equal((await b(path, play())).game.playCount, 2);
  assert.equal((await a(path, play(sessionId + '-2'))).game.playCount, 3);
  await f.close();
  const file = readFileSync(join(f.root, '.data/arcade.sqlite'));
  assert.equal(file.includes(sessionId), false);
  await f.start();
  assert.equal((await a(path, play())).game.playCount, 3);
});

test('guests can play and read threads but cannot submit games or comment under a supplied name', async t => {
  const f = await fixture(t);
  const guest = f.browser();
  const path = '/api/games/jump';
  assert.equal((await guest(path + '/play', play())).game.playCount, 1);
  const forged = { ...entry, creator: '@sky_driver', owner: 'sky_driver' };
  const result = await guest('/api/submissions', { ...submit(forged), expected: 401 });
  assert.equal(result.code, 'PROFILE_REQUIRED');
  for (const body of [{ text: 'Nice!' }, { text: 'Nice!', author: '@sky_driver' }]) {
    const response = await guest(path + '/comments', { method: 'POST', body, expected: 401 });
    assert.equal(response.code, 'PROFILE_REQUIRED');
  }
  assert.deepEqual(await guest(path + '/comments'), { comments: [], nextCursor: null, commentCount: 0 });
  assert.deepEqual((await guest('/api/admin/queue', queue)).submissions, []);
});

test('submission, receipt, private review, approval, report, removal and republication', async t => {
  const f = await fixture(t);
  const creator = await f.member('sky_driver'), viewer = f.browser(), moderator = f.browser();
  const { receipt, submission } = await creator('/api/submissions', submit({
    ...entry, creator: '@other_player', owner: 'other_player',
    contact: '  ' + entry.contact + ' ', status: 'approved', likeCount: 500,
  }));
  const check = '/api/submissions/status';
  const inbox = '/api/admin/queue';
  const edit = '/api/admin/submissions/' + submission.id;
  const path = '/api/games/' + submission.id;
  assert.equal(submission.status, 'pending');
  assert.equal(submission.creator, '@sky_driver');
  assert.equal(submission.contact, undefined);
  assert.deepEqual((await creator(check, status(receipt))).submission, submission);
  assert.deepEqual((await viewer(check, status(receipt))).submission, submission);
  await viewer(check, { ...status('not-a-valid-receipt'), expected: 404 });
  await viewer(path, { expected: 404 });
  assert.equal((await viewer('/api/games')).games.length, 1);
  await viewer(path + '/play', { ...play(), expected: 404 });
  await viewer(path + '/report', { method: 'POST', body: { reason: 'Test' }, expected: 404 });
  await viewer(inbox, { expected: 401 });
  await viewer(edit, { ...review('approved'), headers: {}, expected: 401 });
  const initial = await moderator(inbox, queue);
  assert.equal(initial.submissions[0].contact, entry.contact);
  assert.equal(JSON.stringify(initial).includes(receipt), false);
  assert.equal(JSON.stringify(initial).includes('receipt_hash'), false);

  const approve = review('approved', { expectedUpdatedAt: submission.updatedAt, note: 'First review.' });
  const approved = (await moderator(edit, approve)).submission;
  assert.equal(approved.status, 'approved');
  const stale = await moderator(edit, { ...approve, expected: 409 });
  assert.equal(stale.code, 'STALE_REVIEW');
  assert.equal((await creator(check, status(receipt))).submission.note, 'First review.');
  const publicFeed = await viewer('/api/games');
  assert.equal(publicFeed.games[0].id, submission.id);
  assert.equal(publicFeed.games[0].source, 'community');
  assert.equal(publicFeed.games[0].creator, '@sky_driver');
  assert.equal(publicFeed.games[0].owner, 'sky_driver');
  assert.equal(publicFeed.games[0].likeCount, 0);
  assert.equal(publicFeed.games[0].url, entry.url);
  for (const privateValue of [entry.contact, 'First review.', receipt]) {
    assert.equal(JSON.stringify(publicFeed).includes(privateValue), false);
  }
  await viewer(path + '/report', { method: 'POST', body: { reason: '' }, expected: 400 });
  for (let i = 0; i < 3; i++) assert.equal((await viewer(path)).game.playCount, 0);
  await viewer(path + '/play', play());
  await viewer(path + '/state', state({ liked: true }));
  const report = { method: 'POST', body: { reason: 'Broken', details: 'Black screen.' } };
  assert.deepEqual(await viewer(path + '/report', report), { ok: true, quarantined: true });
  assert.deepEqual(await viewer(path + '/report', report), { ok: true });
  await creator(path + '/report', { ...report, expected: 404 });
  await creator(path + '/play', { ...play(), expected: 404 });
  await viewer(path + '/state', { ...state({ liked: false }), expected: 404 });
  await viewer(path, { expected: 404 });
  assert.deepEqual((await viewer('/api/games')).games.map(g => g.id), [seed.id]);
  const current = await moderator(inbox, queue);
  const hidden = current.submissions[0];
  assert.equal(hidden.status, 'hidden');
  assert.ok(hidden.updatedAt > approved.updatedAt);
  assert.match(hidden.note, /reported.*temporarily hidden/);
  assert.equal((await creator(check, status(receipt))).submission.note, hidden.note);
  for (const expectedUpdatedAt of [approved.updatedAt, undefined]) {
    const conflict = await moderator(edit, { ...review('approved', { expectedUpdatedAt }), expected: 409 });
    assert.equal(conflict.code, 'STALE_REVIEW');
  }
  assert.equal(current.submissions[0].playCount, 1);
  assert.equal(current.submissions[0].likeCount, 1);
  assert.equal(current.reports.length, 1);
  assert.equal(current.reports[0].gameId, submission.id);
  assert.equal(current.reports[0].details, report.body.details);
  const resolve = '/api/admin/reports/' + current.reports[0].id + '/resolve';
  await viewer(resolve, { method: 'POST', expected: 401 });
  await moderator(resolve, { ...queue, method: 'POST' });
  assert.deepEqual((await moderator(inbox, queue)).reports, []);
  await viewer(path, { expected: 404 });
  assert.equal((await creator(check, status(receipt))).submission.status, 'hidden');
  await f.close();
  const db = readFileSync(join(f.root, '.data/arcade.sqlite'));
  assert.equal(db.includes(receipt), false);
  assert.equal(db.includes(key), false);
  await f.start();
  const restored = (await moderator(edit, review('approved', { expectedUpdatedAt: hidden.updatedAt }))).submission;
  const changedReason = { method: 'POST', body: { reason: 'Unsafe content' } };
  assert.deepEqual(await viewer(path + '/report', changedReason), { ok: true });
  assert.deepEqual((await moderator(inbox, queue)).reports, []);
  assert.equal((await viewer(path)).game.liked, true);
  assert.equal((await viewer(path)).game.owner, 'sky_driver');
  assert.deepEqual((await creator(check, status(receipt))).submission, restored);
  assert.deepEqual(await creator(path + '/report', report), { ok: true, quarantined: true });
  await moderator(resolve, { ...queue, method: 'POST' });
  assert.equal((await moderator(inbox, queue)).reports.length, 1);
  assert.equal((await creator(check, status(receipt))).submission.status, 'hidden');
});

test('per-address community limit survives cookie changes and leaves seed reporting available', async t => {
  const f = await fixture(t);
  const owner = await f.member();
  const report = { method: 'POST', body: { reason: 'Unexpected external prompt' } };
  for (let i = 0; i < 4; i++) {
    const { submission } = await owner('/api/submissions', submit({ ...entry, url: 'https://play.example.com/' + i }));
    const api = f.browser();
    const path = '/api/games/' + submission.id;
    await owner('/api/admin/submissions/' + submission.id, review('approved'));
    if (i === 3) {
      assert.equal((await api(path + '/report', { ...report, expected: 429 })).code, 'RATE_LIMIT');
      assert.equal((await api(path)).game.id, submission.id);
    } else {
      assert.deepEqual(await api(path + '/report', report), { ok: true, quarantined: true });
      assert.deepEqual(await api(path + '/report', report), { ok: true });
    }
  }
  assert.deepEqual(await owner('/api/games/jump/report', report), { ok: true });
  assert.equal((await owner('/api/games/jump')).game.playCount, 0);
  assert.equal((await owner('/api/admin/queue', queue)).reports.length, 4);
});

test('duplicate URLs are normalized, a rejection allows revision and reapproval stays unique', async t => {
  const f = await fixture(t);
  const api = await f.member();
  const first = await api('/api/submissions', submit());
  const sameURL = { ...entry, url: 'HTTPS://PLAY.EXAMPLE.com:443/a?portrait=1#level' };
  const duplicate = await api('/api/submissions', { ...submit(sameURL), expected: 409 });
  assert.equal(duplicate.code, 'DUPLICATE_URL');
  const path = '/api/admin/submissions/' + first.submission.id;
  await api(path, review('rejected', { note: 'Update your controls.' }));
  const next = await api('/api/submissions', submit({ ...sameURL, controls: 'Tap to turn.' }));
  assert.notEqual(next.receipt, first.receipt);
  assert.equal(next.submission.url, entry.url);
  assert.equal((await api(path, { ...review('approved'), expected: 409 })).code, 'DUPLICATE_URL');
});

test('an approval publishes to the top while a private note edit keeps feed order across upgrades', async t => {
  const f = await fixture(t);
  const api = await f.member();
  const { submission: a } = await api('/api/submissions', submit());
  const { submission: b } = await api('/api/submissions', submit({ ...entry, url: 'https://play.example.com/b' }));
  const path = '/api/admin/submissions/';
  await api(path + a.id, review('approved'));
  await api(path + b.id, review('approved'));
  // Reopen a v1 layout, which derived publishing order from last review time.
  await f.close();
  const db = new DatabaseSync(join(f.root, '.data/arcade.sqlite'));
  try {
    db.exec('ALTER TABLE games DROP COLUMN published_at; PRAGMA user_version=1;');
  } finally {
    db.close();
  }
  await f.start();
  await api(path + a.id, review('approved', { note: 'A private review message.' }));
  assert.deepEqual((await api('/api/games')).games.map(g => g.id), [b.id, a.id, seed.id]);
});

test('a preview only normalizes public HTTPS URLs. Submissions apply the same checks', async t => {
  const f = await fixture(t);
  const api = f.browser(), writer = await f.member();
  const urlPath = '/api/validate-url';
  const blocked = [
    'https://localhost/', 'https://127.0.0.1', 'https://[::1]', 'http://demo.example.com/',
    'https://intranet/', 'https://demo.local/', 'https://demo.internal', 'https://bad.test',
    'https://172.17.4.12', 'https://10.0.0.2', 'https://169.254.169.254', 'https://[fc00::1]',
    'https://[::ffff:127.0.0.1]', 'https://127.1', 'https://127.0.0.1.nip.io', 'https://user@demo.com/',
    'https://user:password@demo.com/', 'https://@demo.com/', 'https://127.0.0.1.sslip.io/', 'javascript:alert(0)',
    '/games/jump/', 'file:///index.html', 'data:text/html,foo', 'https:///bad.invalid',
    'https://example.com/' + 'a'.repeat(2030), 'https://play.example.com/path with spaces',
    'https://play.example.com/?access_token=private', 'https://play.example.com/#id_token=private',
    'https://play.example.com/?x-vercel-protection-bypass=private',
  ];
  for (const url of blocked) {
    const result = await api(urlPath, { method: 'POST', body: { url }, expected: 400 });
    assert.equal(result.code, 'INVALID_INPUT');
    await writer('/api/submissions', { ...submit({ ...entry, url }), expected: 400 });
  }
  const valid = await api(urlPath, { method: 'POST', body: { url: ' https://PLAY.Example.com:443 ' } });
  assert.deepEqual(valid, { url: 'https://play.example.com/' });
});

test('reject malformed bodies, wrong types, oversized fields and cross-origin calls', async t => {
  const f = await fixture(t);
  const api = await f.member();
  const path = '/api/submissions';
  await api(path, { method: 'POST', raw: 'anything', expected: 415 });
  for (const raw of ['{', '[]', 'null', 'true', '0']) {
    await api(path, { method: 'POST', raw, headers: { 'content-type': 'application/json' }, expected: 400 });
  }
  await api(path, { ...submit({ ...entry, extra: 'x'.repeat(18000) }), expected: 413 });
  for (const bad of [
    { title: '' }, { title: 'x'.repeat(61) }, { category: 9 }, { controls: false }, { contact: {} },
    { description: 'x'.repeat(281) }, { rights: 1 }, { rights: false }, { title: 'a\u0000b' },
  ]) await api(path, { ...submit({ ...entry, ...bad }), expected: 400 });
  for (const patch of [{}, { liked: 1 }, { saved: null }]) {
    await api('/api/games/jump/state', { ...state(patch), expected: 400 });
  }
  await api('/api/games/jump/play', { ...play('short'), expected: 400 });
  for (const headers of [{ origin: 'null' }, { origin: 'https://host.invalid' }, { 'sec-fetch-site': 'cross-site' }]) {
    await api(path, { ...submit(), headers, expected: 403 });
  }
  assert.equal((await api('/api/admin/queue', queue)).submissions.length, 0);
});

test('submission quota is separate from creator receipt checks', async t => {
  const f = await fixture(t);
  const api = await f.member();
  let receipt;
  for (let i = 0; i < 12; i++) {
    const result = await api('/api/submissions', submit({ ...entry, url: 'https://play.example.com/' + i }));
    receipt = result.receipt;
  }
  await api('/api/submissions', { ...submit(), expected: 429 });
  assert.equal((await api('/api/submissions/status', status(receipt))).submission.status, 'pending');
});

test('auth throttling leaves valid moderation and public browsing available', async t => {
  const f = await fixture(t, { adminKey: undefined });
  const api = f.browser();
  const path = '/api/admin/queue';
  for (let i = 0; i < 12; i++) await api(path, { headers: auth, expected: 401 });
  const limited = await f.fetch(path);
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
  await api(path, { headers: { authorization: 'Bearer ' + f.key } });
  await api('/api/games');
});

test('pinned external origin protects the app domain and sets Secure on cookies', async t => {
  const origin = 'https://arcade.example.com';
  const f = await fixture(t, { publicOrigin: origin, adminKey: undefined });
  const api = f.browser();
  assert.equal(f.key, null);
  await api('/api/admin/queue', { headers: auth, expected: 401 });
  await api('/api/validate-url', { method: 'POST', body: { url: origin + '/g/jump' }, expected: 400 });
  await api('/api/games', { headers: { origin: 'https://other.example.com' }, expected: 403 });
  const feed = await f.fetch('/api/games', { headers: { origin } });
  assert.match(feed.headers.get('set-cookie'), /; Secure/);
  const account = await f.fetch('/api/profile/claim', {
    method: 'POST', headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'secure_player' }),
  });
  assert.equal(account.status, 201);
  const profileCookie = account.headers.getSetCookie().find(value => value.startsWith('slop_profile='));
  assert.ok(profileCookie?.includes('; Secure') && profileCookie.includes('; HttpOnly'));
  assert.throws(() => createArcade({ root: f.root, dataDir: 'public/data' }), /DATA_DIR/);
  assert.throws(() => createArcade({ root: f.root, publicOrigin: origin, adminKey: 'short' }), /ADMIN_KEY/);
  assert.throws(() => createArcade({ root: f.root, publicOrigin: origin + '/bad' }), /PUBLIC_ORIGIN/);
});

// A valid, flat gray baseline JPEG. Each 8×8 block uses one zero DC delta
// and one end-of-block code, encoded as a pair of zero bits.
function jpeg(width = 180, height = 320, comment = '') {
  const word = value => [value >> 8, value & 255];
  const segment = (marker, bytes) => Buffer.from([255, marker, ...word(bytes.length + 2), ...bytes]);
  const table = id => [id, 1, ...Array(15).fill(0), 0];
  const bits = 2 * Math.ceil(width / 8) * Math.ceil(height / 8);
  const scan = Buffer.alloc(Math.ceil(bits / 8));
  if (bits % 8) scan[scan.length - 1] = (1 << (8 - bits % 8)) - 1;
  return Buffer.concat([
    Buffer.from([255, 216]),
    ...(comment ? [segment(225, Buffer.from(comment))] : []),
    segment(219, [0, ...Array(64).fill(1)]),
    segment(192, [8, ...word(height), ...word(width), 1, 1, 17, 0]),
    segment(196, [...table(0), ...table(16)]),
    segment(218, [1, 1, 0, 0, 63, 0]),
    scan, Buffer.from([255, 217]),
  ]);
}
const coverURL = bytes => 'data:image/jpeg;base64,' + bytes.toString('base64');
const shell = marker => `<!doctype html><html><head>
  <title>Original title</title><meta name="description" content="Original description">
  <meta name="viewport" content="width=device-width">
  <script type="module" src="/assets/view-bBBB39jK.js"></script>
  ${marker ? '<!--slop-meta-->' : ''}</head><body>Arcade</body></html>`;

test('portrait covers are private in review, stored as BLOBs, and revoked on hiding', async t => {
  const f = await fixture(t);
  const api = await f.member();
  const secret = 'PRIVATE-METADATA';
  const coverData = coverURL(jpeg(180, 320, secret + 'x'.repeat(18000)));
  const { submission, receipt } = await api('/api/submissions', submit({ ...entry, coverData }));
  assert.equal(submission.hasCover, true);
  assert.equal((await api('/api/submissions/status', status(receipt))).submission.hasCover, true);
  const path = '/api/admin/submissions/' + submission.id;
  const approved = '/api/games/' + submission.id + '/cover';
  const queued = await api('/api/admin/queue', queue);
  assert.equal(queued.submissions[0].hasCover, true);
  assert.equal(JSON.stringify(queued).includes('base64'), false);
  await api(approved, { expected: 404 });
  await api(path + '/cover', { expected: 401 });
  const privateRes = await f.fetch(path + '/cover', queue);
  assert.equal(privateRes.status, 200);
  assert.equal(privateRes.headers.get('content-type'), 'image/jpeg');
  assert.equal(privateRes.headers.get('cache-control'), 'private, no-store');
  assert.equal(privateRes.headers.get('etag'), null);
  const image = Buffer.from(await privateRes.arrayBuffer());
  assert.equal(image.includes(secret), false);
  assert.ok(image.length < 1000);
  assert.equal(image.readUInt16BE(0), 0xffd8);
  assert.equal(image.readUInt16BE(image.length - 2), 0xffd9);
  await f.close();
  const db = new DatabaseSync(join(f.root, '.data/arcade.sqlite'), { readOnly: true });
  try {
    assert.equal(db.prepare('SELECT typeof(jpeg) AS kind FROM covers').get().kind, 'blob');
  } finally {
    db.close();
  }
  await f.start();
  await api(path, review('approved'));
  const feed = await api('/api/games');
  assert.equal(feed.games[0].art, approved);
  assert.equal(JSON.stringify(feed).includes('base64'), false);
  const publicRes = await f.fetch(approved, { headers: { 'sec-fetch-site': 'cross-site' } });
  assert.equal(publicRes.status, 200);
  assert.equal(publicRes.headers.get('content-type'), 'image/jpeg');
  assert.equal(publicRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(publicRes.headers.get('cache-control'), 'public, no-cache');
  assert.equal(publicRes.headers.get('set-cookie'), null);
  assert.deepEqual(Buffer.from(await publicRes.arrayBuffer()), image);
  const headers = { 'if-none-match': publicRes.headers.get('etag') };
  assert.equal((await f.fetch(approved, { headers })).status, 304);
  const head = await f.fetch(approved, { method: 'HEAD' });
  assert.equal(Number(head.headers.get('content-length')), image.length);
  assert.equal(await head.text(), '');
  const result = await api('/api/games/' + submission.id + '/report', { method: 'POST', body: { reason: 'Broken' } });
  assert.deepEqual(result, { ok: true, quarantined: true });
  assert.equal((await f.fetch(approved, { headers })).status, 404);
  assert.equal((await f.fetch(path + '/cover', queue)).status, 200);
});

test('invalid cover types, payloads, dimensions, truncated scans and excess bytes are rejected', async t => {
  const f = await fixture(t);
  const api = await f.member();
  const good = jpeg();
  const invalid = [
    {}, '', 'https://play.example.com/picture.jpg', 'data:image/svg+xml;base64,PHN2Zy8+',
    'data:image/jpeg;base64,!!!', coverURL(Buffer.from('<html>')), coverURL(Buffer.alloc(512)),
    coverURL(good).slice(0, -1), coverURL(Buffer.concat([good, Buffer.from('trailer')])),
    coverURL(Buffer.concat([good.subarray(0, -8), Buffer.from([255, 217])])),
    coverURL(Buffer.concat([good.subarray(0, -2), Buffer.alloc(1), good.subarray(-2)])),
    coverURL(jpeg(181, 181)), coverURL(jpeg(180, 239)), coverURL(jpeg(179, 400)),
    coverURL(jpeg(441, 440)), coverURL(jpeg(1441, 2550)), coverURL(jpeg(360, 2561)),
  ];
  for (const coverData of invalid) {
    const data = await api('/api/submissions', { ...submit({ ...entry, coverData }), expected: 400 });
    assert.equal(data.code, 'INVALID_COVER');
  }
  const tooLarge = coverURL(Buffer.alloc(300 * 1024 + 1));
  await api('/api/submissions', { ...submit({ ...entry, coverData: tooLarge }), expected: 413 });
  assert.equal((await api('/api/admin/queue', queue)).submissions.length, 0);
  const none = await api('/api/submissions', submit({ ...entry, coverData: null }));
  assert.equal(none.submission.hasCover, false);
});

test('home and challenge links render complete social tags with per-representation caching', async t => {
  const origin = 'https://feed.example.com';
  const f = await fixture(t, { publicOrigin: origin });
  f.put('dist/index.html', shell(false));
  const home = await f.fetch('/?campaign=omit', { headers: { 'x-forwarded-host': 'unsafe.example.net' } });
  const homeHTML = await home.text();
  assert.ok(homeHTML.includes('rel="canonical" href="' + origin + '/"'));
  assert.ok(homeHTML.includes('property="og:image" content="' + origin + '/social.png"'));
  assert.ok(homeHTML.includes('name="twitter:card" content="summary_large_image"'));
  assert.ok(homeHTML.includes('property="og:image:width" content="1200"'));
  assert.equal(homeHTML.includes('campaign'), false);
  assert.equal(homeHTML.includes('unsafe.example.net'), false);
  assert.equal(home.headers.get('cache-control'), 'public, no-cache');
  assert.equal(home.headers.get('set-cookie'), null);
  const tag = home.headers.get('etag');
  const changed = await f.fetch('/g/jump?beat=1234&secret=never', { headers: { 'if-none-match': tag } });
  assert.equal(changed.status, 200);
  assert.notEqual(changed.headers.get('etag'), tag);
  const html = await changed.text();
  assert.equal(html.match(/<title>/g).length, 1);
  assert.equal(html.match(/name="description"/g).length, 1);
  assert.ok(html.includes('<title>Beat 1,234 in Jump! · Slop</title>'));
  assert.ok(html.includes('rel="canonical" href="' + origin + '/g/jump?beat=1234"'));
  assert.ok(html.includes('property="og:image" content="' + origin + seed.art + '"'));
  assert.ok(html.includes('name="twitter:description" content="' + seed.description + '"'));
  assert.ok(html.includes('<script type="module" src="/assets/view-bBBB39jK.js"></script>'));
  assert.equal(html.includes('secret'), false);
  assert.equal(html.includes('Original description'), false);
  const same = await f.fetch('/g/jump?beat=1234', {
    headers: { 'if-none-match': '"other", W/' + changed.headers.get('etag') },
  });
  assert.equal(same.status, 304);
  const head = await f.fetch('/g/jump?beat=1234', { method: 'HEAD' });
  assert.equal(head.headers.get('etag'), changed.headers.get('etag'));
  assert.equal(Number(head.headers.get('content-length')), Buffer.byteLength(html));
  assert.equal(await head.text(), '');
  for (const bad of ['0', '-1', '1e2', '1000000000000', '12&beat=7', '12%22abc']) {
    const ignored = await (await f.fetch('/g/jump?beat=' + bad)).text();
    assert.ok(ignored.includes('rel="canonical" href="' + origin + '/g/jump"'));
  }
  assert.equal(await (await f.fetch('/admin')).text(), shell(false));
});

test('share metadata escapes creator text and never discloses pending or hidden submissions', async t => {
  const f = await fixture(t);
  const api = await f.member();
  f.put('dist/index.html', shell(true));
  const { submission, receipt } = await api('/api/submissions', submit({
    ...entry, title: 'A </title><script>bad()</script> $&',
    description: 'Test "score" & <img> $1', coverData: coverURL(jpeg()),
  }));
  const path = '/g/' + submission.id;
  const admin = '/api/admin/submissions/' + submission.id;
  const before = await f.fetch(path);
  const origin = new URL(before.url).origin;
  assert.ok((await before.text()).includes('<title>Slop · Instant games</title>'));
  await api(admin, review('approved', { note: 'private review detail' }));
  const page = await f.fetch(path, { headers: { 'if-none-match': before.headers.get('etag') } });
  const html = await page.text();
  assert.ok(html.includes('A &lt;/title&gt;&lt;script&gt;bad()&lt;/script&gt; $&amp;'));
  assert.ok(html.includes('Test &quot;score&quot; &amp; &lt;img&gt; $1'));
  assert.ok(html.includes('property="og:image" content="' + origin + '/api/games/' + submission.id + '/cover"'));
  assert.ok(html.includes('property="og:image:height" content="320"'));
  for (const value of ['<!--slop-meta-->', 'private review detail', receipt, entry.contact, entry.url, '<script>bad']) {
    assert.equal(html.includes(value), false);
  }
  await api('/api/games/' + submission.id + '/report', { method: 'POST', body: { reason: 'Unsafe page' } });
  const hidden = await f.fetch(path, { headers: { 'if-none-match': page.headers.get('etag') } });
  assert.equal(hidden.status, 200);
  assert.equal((await hidden.text()).includes(submission.id), false);
  const noCover = await api('/api/submissions', submit({ ...entry, url: 'https://play.example.com/second' }));
  await api('/api/admin/submissions/' + noCover.submission.id, review('approved'));
  const fallback = await (await f.fetch('/g/' + noCover.submission.id)).text();
  assert.ok(fallback.includes('property="og:image" content="' + origin + '/social.png"'));
});

const postText = text => ({ method: 'POST', body: { text }, expected: 201 });
const flagText = { method: 'POST', body: {} };
const removeText = { method: 'DELETE' };
const moderateText = { ...flagText, ...queue };

test('upvotes and downvotes replace each other on seeds, approved submissions and generated rounds', async t => {
  const f = await fixture(t);
  const a = f.browser(), b = f.browser(), creator = await f.member();
  const { submission } = await creator('/api/submissions', submit());
  const approval = '/api/admin/submissions/' + submission.id;
  const pending = '/api/games/' + submission.id;
  await a(pending + '/state', { ...state({ vote: -1 }), expected: 404 });
  await a(approval, review('approved'));
  await a('/api/games');
  await b('/api/games');
  for (const id of [seed.id, submission.id, 'mix-arc-00000000']) {
    const path = '/api/games/' + id;
    const cast = async (client, body) => (await client(path + '/state', state(body))).game;
    const values = g => [g.vote, g.liked, g.saved, g.likeCount, g.dislikeCount, g.commentCount];
    assert.deepEqual(values((await a(path)).game), [0, false, false, 0, 0, 0]);
    assert.deepEqual(values(await cast(a, { liked: true, saved: true })), [1, true, true, 1, 0, 0]);
    await Promise.all(Array.from({ length: 4 }, () => cast(a, { vote: -1 })));
    assert.deepEqual(values(await cast(b, { vote: 1 })), [1, true, false, 1, 1, 0]);
    assert.deepEqual(values(await cast(a, { saved: false })), [-1, false, false, 1, 1, 0]);
    assert.deepEqual(values(await cast(a, { vote: 1, saved: true })), [1, true, true, 2, 0, 0]);
    assert.deepEqual(values(await cast(b, { vote: 0 })), [0, false, false, 1, 0, 0]);
    assert.deepEqual(values(await cast(a, { vote: -1 })), [-1, false, true, 0, 1, 0]);
    const item = (await a('/api/games')).games.find(g => g.id === id);
    if (id.startsWith('mix-')) assert.equal(item, undefined);
    else assert.deepEqual(values(item), [-1, false, true, 0, 1, 0]);
  }
  for (const patch of [{ vote: '1' }, { vote: 2 }, { vote: null }, { vote: false }, { vote: 0.5 }, { vote: -1, liked: true }]) {
    await a('/api/games/jump/state', { ...state(patch), expected: 400 });
  }
  for (const invalid of ['mix-arc-0', 'mix-arc-00AB1234', 'mix-missing-12345678']) {
    await a('/api/games/' + invalid, { expected: 404 });
    await a('/api/games/' + invalid + '/state', { ...state({ vote: -1 }), expected: 404 });
  }
  await f.close();
  await f.start();
  for (const id of [seed.id, submission.id, 'mix-arc-00000000']) {
    const { game } = await a('/api/games/' + id);
    assert.equal(game.vote, -1);
    assert.equal(game.dislikeCount, 1);
    assert.equal(game.saved, true);
  }
  assert.equal((await a('/api/games/mix-arc-00000001')).game.dislikeCount, 0);
  await a(approval, review('hidden'));
  await a(pending + '/state', { ...state({ vote: 0 }), expected: 404 });
});

test('local schema upgrade preserves legacy upvotes, saves and counters', async t => {
  const f = await fixture(t);
  const a = f.browser();
  const path = '/api/games/jump';
  await a(path + '/state', state({ liked: true, saved: true }));
  await a(path + '/play', play());
  await f.close();
  const db = new DatabaseSync(join(f.root, '.data/arcade.sqlite'));
  try {
    db.exec(`ALTER TABLE browser_states DROP COLUMN disliked;
      ALTER TABLE games DROP COLUMN dislike_count;
      ALTER TABLE games DROP COLUMN comment_count;
      DROP TABLE comment_reports;
      DROP TABLE game_comments;
      DROP TABLE mix_states;
      DROP TABLE mix_totals;
      DROP TABLE game_owners;
      DROP TABLE profile_sessions;
      DROP TABLE profiles;
      PRAGMA user_version=4;`);
  } finally {
    db.close();
  }
  await f.start();
  const { game } = await a(path);
  assert.deepEqual([game.vote, game.likeCount, game.dislikeCount, game.commentCount, game.playCount, game.saved],
    [1, 1, 0, 0, 1, true]);
  assert.equal((await a(path + '/state', state({ vote: -1 }))).game.likeCount, 0);
  await a('/api/profile/claim', claim('returning_player'));
  assert.equal((await a(path + '/comments', postText('First after upgrade'))).commentCount, 1);
  const afterClaim = (await a(path)).game;
  assert.deepEqual([afterClaim.vote, afterClaim.saved], [-1, true]);
  await a('/api/profile/logout', { method: 'POST', body: {} });
  await a(path + '/comments', { ...postText('Signed out'), expected: 401 });
  const afterLogout = (await a(path)).game;
  assert.deepEqual([afterLogout.vote, afterLogout.saved, afterLogout.commentCount], [-1, true, 1]);
});

test('comments use the claimed username across games, persist and are independently moderated', async t => {
  const f = await fixture(t);
  const author = await f.member('high_jump'), other = f.browser(), third = f.browser(), owner = f.browser();
  const { submission } = await author('/api/submissions', submit());
  const reviewPath = '/api/admin/submissions/' + submission.id;
  const submittedPath = '/api/games/' + submission.id + '/comments';
  await author(submittedPath, { ...postText('Too early'), expected: 404 });
  await author(reviewPath, review('approved'));
  for (const id of [seed.id, submission.id, 'mix-glide-cafebabe']) {
    const path = '/api/games/' + id;
    const thread = path + '/comments';
    assert.deepEqual(await author(thread), { comments: [], nextCursor: null, commentCount: 0 });
    const { comment, commentCount } = await author(thread, postText('  Last jump! <3  '));
    assert.equal(commentCount, 1);
    assert.deepEqual(Object.keys(comment).sort(), ['author', 'createdAt', 'id', 'mine', 'text']);
    assert.equal(comment.text, 'Last jump! <3');
    assert.equal(comment.mine, true);
    assert.match(comment.id, /^[a-f0-9]{24}$/);
    assert.equal(comment.author, '@high_jump');
    assert.equal((await author(thread, { ...postText('last JUMP!    <3'), expected: 409 })).code, 'DUPLICATE_COMMENT');
    const visible = await other(thread);
    assert.deepEqual(visible.comments, [{ ...comment, mine: false }]);
    const row = thread + '/' + comment.id;
    const admin = '/api/admin/comments/' + comment.id;
    if (id === seed.id) await author(row + '/report', { ...flagText, expected: 403 });
    await other(row, { ...removeText, expected: 403 });
    await other(admin + '/remove', { ...flagText, expected: 401 });
    if (id === seed.id) assert.equal((await other(row + '/report', flagText)).commentCount, 0);
    assert.equal((await other(row + '/report', flagText)).commentCount, 0);
    assert.equal((await author(path)).game.commentCount, 0);
    assert.deepEqual((await author(thread)).comments, []);
    const q = await owner('/api/admin/queue', queue);
    assert.equal(q.comments.length, 1);
    assert.equal(q.comments[0].gameId, id);
    assert.equal(q.comments[0].text, comment.text);
    assert.equal(q.comments[0].author, '@high_jump');
    assert.equal(q.reports.length, 0);
    assert.deepEqual(Object.keys(q.comments[0]).sort(), ['author', 'createdAt', 'gameId', 'id', 'reportedAt', 'text', 'title']);
    await owner(admin + '/restore', moderateText);
    await owner(admin + '/restore', { ...moderateText, expected: 409 });
    assert.equal((await other(row + '/report', flagText)).commentCount, 1);
    assert.equal((await third(row + '/report', flagText)).commentCount, 0);
    await owner(admin + '/remove', moderateText);
    await owner(admin + '/restore', { ...moderateText, expected: 404 });
    assert.deepEqual((await owner('/api/admin/queue', queue)).comments, []);
    const next = await author(thread, postText('Round two 🎮'));
    assert.equal(next.comment.author, comment.author);
    assert.equal((await author(path)).game.commentCount, 1);
    if (id !== submission.id) {
      assert.deepEqual(await author(thread + '/' + next.comment.id, removeText), { ok: true, commentCount: 0 });
    }
  }
  assert.equal((await author('/api/games')).games[0].commentCount, 1);
  await f.close();
  await f.start();
  const retained = (await author(submittedPath)).comments[0];
  assert.equal(retained.mine, true);
  assert.equal(retained.author, '@high_jump');
  await owner(reviewPath, review('hidden'));
  await author(submittedPath, { expected: 404 });
  await author(submittedPath, { ...postText('Unlisted'), expected: 404 });
  await other(submittedPath + '/' + retained.id + '/report', { ...flagText, expected: 404 });
  await author(submittedPath + '/' + retained.id, { ...removeText, expected: 404 });
});

test('comment validation, malformed cursors and separate write limits', async t => {
  const f = await fixture(t);
  const client = await f.member(), second = await f.member('next_writer');
  const path = '/api/games/jump/comments';
  for (const bad of ['', ' ', '\u200b', false, '<img src=x>', 'https://bad.invalid', 'winner[.]com', 'free crypto',
    'Hi\u202e', 'x'.repeat(281), 'hello@example.com']) {
    await client(path, { ...postText(bad), expected: 400 });
  }
  assert.equal((await client(path, postText('🏆'.repeat(280)))).commentCount, 1);
  await second(path, { ...postText('Again'), expected: 429 });
  for (const suffix of ['?cursor=', '?cursor=bad', '?cursor=1&cursor=2']) {
    await client(path + suffix, { expected: 400 });
  }
  assert.equal((await client(path)).commentCount, 1);
});
