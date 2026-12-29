import assert from 'node:assert/strict';
import { test } from 'node:test';
import catalog from '../public/catalog.json' with { type: 'json' };
import { describeDesign, example } from '../server/gen/design.mjs';
import { createBudget } from '../server/gen/budget.mjs';
import { studioFor } from '../server/gen/studio.mjs';
import { openStore } from '../server/store.mjs';
import { socialPreviewForGame } from '../server/social.mjs';
import { submission } from '../server/validation.mjs';

const origin = 'https://arcade.example.com';
const hostname = 'arcade.example.com';
const idFor = n => 'ai-' + n.toString(16).padStart(24, '0');
const meta = {
  id: idFor(25), title: 'Cerulean Cartwheel', category: 'Arcade', description: 'Climb four hills.',
  controls: 'Tap near the next flag to steer.', action: 'Aim & tap', input: 'point', color: '#248bd2', cover: 1,
};
const submitted = {
  title: 'Lemon Lights', creator: 'Harbor', description: 'Collect lemons.', controls: 'Tap to jump.',
  category: 'Action', rights: true, url: 'https://play.example.com/fruit', contact: 'private@example.invalid',
};
const failure = (work, code) => assert.rejects(async () => work(), error => error.code === code);

function local(t) {
  const store = openStore(':memory:', catalog);
  t.after(() => store.close());
  return store;
}

{
  const runtime='SQLite', fixture=local;
  test(runtime + ' publishes immutable studio metadata and keeps private locators out of shared links', async t => {
    const store = fixture(t);
    const item = await store.publishGenerated(meta);
    assert.deepEqual(item, {
      ...meta, source: 'ai', creator: 'Slop AI', url: '/games/studio/index.html',
      art: '/api/games/' + meta.id + '/poster.svg', shareArt: '/api/games/' + meta.id + '/share.svg', createdAt: item.createdAt,
    });
    assert.ok(Number.isFinite(Date.parse(item.createdAt)));
    assert.deepEqual(await store.generated(meta.id), item);
    assert.deepEqual(await store.publishGenerated({ ...meta }), item);
    assert.equal((await store.queue()).submissions.length, 1);
    await failure(() => store.publishGenerated({ ...meta, color: '#123456' }), 'DUPLICATE_ID');
    await failure(() => store.publishGenerated({ ...meta, id: idFor(26), title: 'CERULEAN  cartwheel' }), 'DUPLICATE_TITLE');
    await failure(() => store.publishGenerated({ ...meta, id: idFor(27), title: catalog[0].title }), 'DUPLICATE_TITLE');
    assert.equal(await store.generated(idFor(26)), null);
    assert.equal(await store.generated(catalog[0].id), null);
    const preview = await store.preview(meta.id);
    const route = '/g/' + meta.id;
    const social = socialPreviewForGame(route, route + '?beat=2000', origin, preview);
    assert.equal(social.image, origin + item.shareArt);
    assert.equal(social.title, 'Beat 2,000 in Cerulean Cartwheel · Slop');
    assert.equal(social.width, 1200);
    assert.equal(social.type, 'image/svg+xml');
    assert.equal(social.height, 630);
    assert.equal(socialPreviewForGame(route, route, origin, { ...preview, shareArt: '//cdn.example.org/evil' }).image,
      origin + '/social.png');
    for (let i = 0; i < 4; i++) {
      const next = { ...meta, id: idFor(80 + i), title: 'Bay ' + i, cover: i % 3,
        input: ['tap', 'point', 'hold', 'arrows'][i], action: 'Use A-D / ← → #' + i };
      await store.publishGenerated(next);
      const game = await store.getGame(next.id, 'reader');
      assert.equal(game.action, next.action);
      assert.equal(game.input, next.input);
      assert.equal(game.cover, next.cover);
      assert.equal(game.art, '/api/games/' + next.id + '/poster.svg');
      assert.equal(game.url, item.url);
    }
  });

  test(runtime + ' keeps the bundled studio out of creator submissions and validates generated data', async t => {
    const store = fixture(t);
    for (const patch of [
      { id: 'ai-12' }, { id: 'ai-' + 'A'.repeat(24) }, { id: catalog[0].id }, { cover: 3 }, { cover: '1' },
      { input: 'script' }, { input: 'point#tap' }, { category: 'Custom' }, { color: 'url(evil)' },
      { description: '<script>run()</script>' }, { action: 'javascript:run()' },
      { url: 'https://play.example.com/other' }, { script: 'alert(1)' }, { art: '../file' },
    ]) await failure(() => store.publishGenerated({ ...meta, ...patch }), 'INVALID_INPUT');
    assert.equal((await store.queue()).submissions.length, 0);
    const locator = '/games/studio/index.html#' + meta.id + '-1-point-tap';
    for (const url of [locator, origin + locator]) {
      assert.throws(() => submission({ ...submitted, url }, hostname), { code: 'INVALID_INPUT' });
    }
    await failure(() => store.submit({ ...submitted, url: locator }), 'INVALID_INPUT');
    const spoof = submission({ ...submitted, id: meta.id, source: 'ai', creator: 'Slop AI',
      url: submitted.url + locator, art: '/games/studio/cover2.webp' }, hostname);
    const { receipt, submission: entry } = await store.submit(spoof);
    assert.match(entry.id, /^g-[\da-f]{20}$/);
    assert.equal(entry.status, 'pending');
    assert.equal((await store.status(receipt)).id, entry.id);
    await store.moderate(entry.id, { status: 'approved', note: '' }, hostname);
    assert.equal(await store.generated(entry.id), null);
    const game = await store.getGame(entry.id, 'reader');
    assert.equal(game.source, 'community');
    assert.equal(game.url, spoof.url);
    assert.equal(game.art, undefined);
    await failure(() => store.publishGenerated({ ...meta, title: submitted.title }), 'DUPLICATE_TITLE');
  });

  test(runtime + ' hides reported games and discussions together until an explicit, current approval', async t => {
    const store = fixture(t);
    const { id } = await store.publishGenerated(meta);
    const first = (await store.queue()).submissions[0];
    assert.equal(first.source, 'ai');
    assert.equal(first.status, 'approved');
    assert.equal(first.cover, 1);
    assert.equal(first.url, '/games/studio/index.html');
    assert.equal((await store.state(id, 'fan', { vote: 1, saved: true })).likeCount, 1);
    assert.equal((await store.state(id, 'other', { vote: -1 })).dislikeCount, 1);
    const receipt = {};
    const firstPlay = await store.play(id, 'fan', 'one', receipt);
    assert.equal(firstPlay.playCount, 1);
    assert.equal(firstPlay.fresh, undefined);
    assert.equal(receipt.fresh, true);
    assert.equal((await store.play(id, 'fan', 'one', receipt)).playCount, 1);
    assert.equal(receipt.fresh, false);
    const posted = await store.postComment(id, 'fan', 'Try the highest hill.');
    assert.equal(posted.commentCount, 1);
    const report = { reason: 'Broken level', details: 'Unable to reach the top.' };
    let charges = 0;
    assert.equal(await store.report(id, 'reader', report, () => { charges++; }), true);
    assert.equal(await store.report(id, 'reader', report, () => { charges++; }), false);
    assert.equal(charges, 1);
    assert.equal(await store.generated(id), null);
    assert.equal(await store.preview(id), null);
    assert.ok(!(await store.games('fan')).some(game => game.id === id));
    for (const call of [
      () => store.getGame(id, 'fan'), () => store.play(id, 'fan', 'two'),
      () => store.state(id, 'fan', { vote: -1 }), () => store.cover(id, false, false),
      () => store.comments(id, 'fan'), () => store.postComment(id, 'fan', 'Still playing.'),
      () => store.deleteComment(id, posted.comment.id, 'fan'),
      () => store.reportComment(id, posted.comment.id, 'other'),
    ]) await failure(call, 'NOT_FOUND');
    await failure(() => store.publishGenerated(meta), 'DUPLICATE_ID');
    const queue = await store.queue();
    const current = queue.submissions[0];
    assert.equal(current.status, 'hidden');
    assert.equal(current.playCount, 1);
    assert.equal(queue.reports.length, 1);
    await store.resolveReport(queue.reports[0].id);
    assert.equal(await store.generated(id), null);
    for (const expectedUpdatedAt of [undefined, first.updatedAt]) {
      await failure(() => store.moderate(id, { status: 'approved', note: '', expectedUpdatedAt }, hostname), 'STALE_REVIEW');
    }
    await store.moderate(id, { status: 'approved', note: 'Reviewed', expectedUpdatedAt: current.updatedAt }, hostname);
    assert.equal((await store.generated(id)).title, meta.title);
    assert.equal(await store.report(id, 'reader', { ...report, reason: 'Same problem' }), false);
    const restored = await store.getGame(id, 'fan');
    assert.equal(restored.vote, 1);
    assert.equal(restored.saved, true);
    assert.equal(restored.playCount, 1);
    assert.equal(restored.commentCount, 1);
    assert.equal((await store.comments(id, 'other')).comments[0].text, posted.comment.text);
    await store.moderate(id, { status: 'rejected', note: 'Retired' }, hostname);
    await failure(() => store.publishGenerated(meta), 'DUPLICATE_ID');
    assert.equal(await store.generated(id), null);
  });

  test(runtime + ' checks moderation before accessing a private studio design', async t => {
    const store = fixture(t);
    const id = idFor(112);
    const design = example(104);
    const record = { id, ...describeDesign(design) };
    let reads = 0;
    const assets = {
      async get(key) {
        assert.equal(key, 'games/' + id + '/v1/game.json');
        reads++;
        return new TextEncoder().encode(JSON.stringify({ v: 1, id, design }));
      },
    };
    const studio = studioFor({ store, assets, env: {} });
    await failure(() => studio.recipe(id), 'NOT_FOUND');
    assert.equal(reads, 0);
    await store.publishGenerated(record);
    assert.deepEqual((await studio.recipe(id)).recipe, design);
    assert.equal(reads, 1);
    await store.report(id, 'flagger', { reason: 'Issue', details: '' });
    await failure(() => studio.recipe(id), 'NOT_FOUND');
    assert.equal(reads, 1);
    const hidden = (await store.queue()).submissions[0];
    await store.moderate(id, { status: 'approved', expectedUpdatedAt: hidden.updatedAt, note: '' }, hostname);
    assert.deepEqual((await studio.recipe(id)).recipe, design);
    assert.equal(reads, 2);
  });

  test(runtime + ' rolls back game and review inserts when the final accounting write fails', async t => {
    const store = fixture(t, true), db = store.generationDb;
    const ledger = createBudget(db);
    const hold = await ledger.reserve(25000, meta.id);
    assert.equal(hold.ok, true);
    await db.batch([db.prepare(`CREATE TRIGGER fail_commit BEFORE UPDATE OF outcome ON generation_budget
      WHEN NEW.outcome='success' BEGIN SELECT RAISE(ABORT, 'forced rollback'); END`)]);
    await assert.rejects(async () => store.publishGenerated(meta,
      plan => ledger.publish(hold.id, 931, plan)), /forced rollback/);
    assert.equal(await store.generated(meta.id), null);
    assert.equal((await store.queue()).submissions.length, 0);
    assert.equal((await store.games()).filter(item => item.source === 'ai').length, 0);
    const pending = await ledger.snapshot();
    assert.equal(pending.totalGames, 0);
    assert.equal(pending.totalFailures, 0);
    assert.equal(pending.busy, true);
    assert.equal(pending.day.heldMicros, 25000);
  });

  test(runtime + ' rechecks the lease in SQLite even if the host clock stopped before a queued write', async t => {
    const store = fixture(t, true), db = store.generationDb;
    const frozen = Date.now() - 300000;
    t.mock.method(Date, 'now', () => frozen);
    const ledger = createBudget(db);
    const hold = await ledger.reserve(25000, meta.id);
    assert.ok(hold.ok);
    assert.equal((await ledger.snapshot()).busy, true);
    const answer = await store.publishGenerated(meta, plan => ledger.publish(meta.id, 1200, plan));
    assert.deepEqual(answer, { ok: false });
    assert.equal(await store.generated(meta.id), null);
    assert.equal((await store.queue()).submissions.length, 0);
    const expired = await ledger.snapshot();
    assert.equal(expired.totalGames, 0);
    assert.equal(expired.totalFailures, 1);
    assert.equal(expired.day.spentMicros, 25000);
  });

  test(runtime + ' stale jobs cannot publish under a newer lease and committed retries never count twice', async t => {
    const store = fixture(t, true), db = store.generationDb;
    let clock = Date.UTC(2028, 5, 12, 8);
    const ledger = createBudget(db, { now: () => clock, cooldownMs: 60000 });
    const publish = record => store.publishGenerated(record, plan => ledger.publish(record.id, 1200, plan));
    assert.ok((await ledger.reserve(25000, meta.id)).ok);
    clock += 240000;
    assert.deepEqual(await publish(meta), { ok: false });
    assert.equal(await store.generated(meta.id), null);
    const expired = await ledger.snapshot();
    assert.equal(expired.totalGames, 0);
    assert.equal(expired.totalFailures, 1);
    assert.equal(expired.day.spentMicros, 25000);
    clock += 60000;
    const next = { ...meta, id: idFor(45) };
    assert.ok((await ledger.reserve(26000, next.id)).ok);
    assert.deepEqual(await publish(meta), { ok: false });
    assert.equal((await ledger.snapshot()).day.heldMicros, 26000);
    const results = await Promise.all([publish(next), publish(next)]);
    assert.equal(results.filter(r => r.published).length, 1);
    const paid = await ledger.snapshot();
    assert.equal(paid.totalGames, 1);
    assert.equal(paid.day.spentMicros, 26200);
    assert.equal(paid.day.heldMicros, 0);
    clock += 60000;
    const duplicate = { ...meta, id: idFor(46) };
    assert.ok((await ledger.reserve(24000, duplicate.id)).ok);
    assert.deepEqual(await publish(duplicate), { ok: true, published: false });
    const failed = await ledger.snapshot();
    assert.equal(failed.day.spentMicros, 27400);
    assert.equal(failed.totalGames, 1);
    assert.equal(failed.totalFailures, 2);
    assert.deepEqual((await store.queue()).submissions.map(row => row.id), [next.id]);
    assert.deepEqual((await store.games()).filter(row => row.source === 'ai').map(row => row.id), [next.id]);
  });

  test(runtime + ' caps recent AI games while retaining personal saves, likes and older direct links', async t => {
    const store = fixture(t);
    for (let i = 0; i < 53; i++) {
      await store.publishGenerated({ ...meta, id: idFor(i), title: 'Blue Hills ' + i });
    }
    const ai = async user => (await store.games(user)).filter(game => game.source === 'ai');
    const fresh = await ai('new');
    assert.equal(fresh.length, 48);
    assert.equal(fresh[0].id, idFor(52));
    assert.equal(fresh.at(-1).id, idFor(5));
    assert.equal((await store.getGame(idFor(0))).id, idFor(0));
    assert.equal((await store.generated(idFor(2))).id, idFor(2));
    await store.state(idFor(0), 'fan', { saved: true });
    await store.state(idFor(1), 'fan', { vote: 1 });
    await store.state(idFor(2), 'fan', { vote: -1 });
    assert.deepEqual((await ai('fan')).slice(48).map(game => game.id), [idFor(1), idFor(0)]);
    assert.equal((await ai('new')).length, 48);
    await store.report(idFor(0), 'other', { reason: 'Issue', details: '' });
    assert.equal((await ai('fan')).length, 49);
    assert.equal((await store.games('new')).filter(game => game.source === 'seed').length, catalog.length);
  });
}

test('Node generation database supports reads, reusable bindings, returning rows and atomic rollback', async t => {
  const db = local(t).generationDb;
  assert.equal(await db.prepare('SELECT count(*) AS n FROM generation_budget').first('n'), 0);
  await db.prepare('CREATE TABLE ledger_test(id TEXT PRIMARY KEY, amount INTEGER)').run();
  const insert = db.prepare('INSERT INTO ledger_test(id, amount) VALUES (?, ?) RETURNING id');
  const [one, two] = await db.batch([insert.bind('first', 1), insert.bind('second', 2)]);
  assert.equal(one.success, true);
  assert.equal(one.meta.changes, 1);
  assert.deepEqual(two.results, [{ id: 'second' }]);
  const lookup = db.prepare('SELECT amount FROM ledger_test WHERE id=?');
  assert.deepEqual(await lookup.bind('first').first(), { amount: 1 });
  assert.equal(await lookup.bind('missing').first(), null);
  await assert.rejects(db.batch([insert.bind('third', 3), insert.bind('first', 4)]));
  assert.equal(await lookup.bind('third').first(), null);
  const before = await db.prepare('SELECT * FROM ledger_test ORDER BY id').all();
  assert.equal(before.results.length, 2);
  assert.equal(before.meta.changes, 0);
  const changed = await db.prepare('UPDATE ledger_test SET amount=? WHERE id=?').bind(9, 'second').run();
  assert.equal(changed.meta.changes, 1);
  assert.equal(await lookup.bind('second').first('amount'), 9);
});
