import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commentRequest } from '../server/community.mjs';
import { createArcade } from '../server/index.mjs';
import { openStore } from '../server/store.mjs';
import catalog from '../public/catalog.json' with { type:'json' };

const game = 'rush';
const thread = '/api/games/' + game + '/comments';

test('a claimed name owns its comments across devices and cannot be spoofed in a post', async t => {
  const app = createArcade({ port: 0, dataDir: ':memory:' });
  t.after(() => app.close());
  const { port } = await app.listen();
  const home = 'http://127.0.0.1:' + port;
  function browser() {
    const cookies = new Map();
    return async (path, data, expected, method = data ? 'POST' : 'GET') => {
      const res = await fetch(home + path, {
        method, redirect: 'error',
        headers: {
          Origin: home, Cookie: [...cookies].map(([k,v]) => k + '=' + v).join('; '),
          ...(data && { 'Content-Type': 'application/json' }),
        },
        body: data && JSON.stringify(data),
      });
      for (const header of res.headers.getSetCookie()) {
        const [name, value] = header.split(';')[0].split('=');
        if (value) cookies.set(name, value);
        else cookies.delete(name);
      }
      if (expected) assert.equal(res.status, expected, method + ' ' + path);
      else assert.ok(res.ok, method + ' ' + path + ' returned ' + res.status);
      return res.json();
    };
  }
  const author = browser(), reader = browser(), secondDevice = browser();
  const username = 'turningcorner';
  const content = { text: 'Brake before you turn!' };
  const refused = await author(thread, { ...content, author: '@' + username }, 401);
  assert.equal(refused.code, 'PROFILE_REQUIRED');
  assert.equal((await reader(thread)).commentCount, 0);
  const { code } = await author('/api/profile/claim', { username });
  await author(thread, { ...content, author: '@impostor' }, 400);
  await author(thread, { text: 'My code ' + code }, 400);
  await author(thread, { text: code.replace(/[- ]/g, '').toLowerCase() }, 400);
  const { comment } = await author(thread, content, 201);
  assert.deepEqual(Object.keys(comment).sort(), ['author','createdAt','id','mine','text']);
  assert.equal(comment.author, '@' + username);
  assert.equal(comment.mine, true);
  const path = thread + '/' + comment.id;
  assert.deepEqual((await reader(thread)).comments, [{ ...comment, mine: false }]);
  await reader(path, {}, 403, 'DELETE');
  await secondDevice('/api/profile/login', { username, code });
  assert.deepEqual((await secondDevice(thread)).comments, [comment]);
  await secondDevice(thread, content, 409);
  await secondDevice(path + '/report', {}, 403);
  await author('/api/profile/logout', {});
  assert.equal((await author(thread)).comments[0].mine, false);
  await author(path, {}, 403, 'DELETE');
  await author(thread, { text: 'Someone else' }, 401);
  assert.equal((await secondDevice(path, {}, 200, 'DELETE')).commentCount, 0);
  assert.deepEqual((await reader(thread)).comments, []);
});

test('legacy aliases remain manageable and restored comments retain reporter history', async t => {
  const store = openStore(':memory:', catalog);
  t.after(() => store.close());
  const old = await store.postComment(game, 'old-browser', 'A message before profiles');
  const id = old.comment.id;
  const profile = { username: 'maple', key: 'profile-a' };
  const other = { username: 'sunrise', key: 'profile-b' };
  const invoke = async (method, path, cookie, owner = null) => {
    const [data] = await commentRequest(method, path, new URL(path,'http://localhost'),
      () => cookie, async () => ({}), () => {}, store, owner);
    return data;
  };
  const row = thread + '/' + id;
  const mine = await invoke('GET', thread, 'old-browser', profile);
  assert.deepEqual(mine.comments, [old.comment]);
  assert.ok(!mine.comments[0].author.startsWith('@'));
  assert.equal((await invoke('GET', thread, 'another-browser', profile)).comments[0].mine, false);
  await assert.rejects(invoke('POST', row + '/report', 'old-browser', profile), { status: 403 });
  assert.equal((await invoke('POST', row + '/report', 'reporter', other)).commentCount, 0);
  await store.moderateComment(id, 'restore');
  assert.equal((await invoke('POST', row + '/report', 'reporter')).commentCount, 1);
  assert.equal((await invoke('POST', row + '/report', 'phone', other)).commentCount, 1);
  assert.equal((await invoke('GET', thread, 'guest')).comments[0].author, old.comment.author);
  assert.equal((await invoke('POST', row + '/report', 'new-guest')).commentCount, 0);
  await store.moderateComment(id, 'restore');
  assert.equal((await invoke('DELETE', row, 'old-browser', profile)).commentCount, 0);
});
