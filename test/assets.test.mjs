import assert from 'node:assert/strict';
import { link, mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { nodeAssets } from '../server/gen/assets.mjs';

const key = 'games/ai-0123456789abcdef01234567/v1/game.json';
const s3 = { SLOP_ASSET_STORE: 's3', SLOP_S3_BUCKET: 'asset-fixture' };

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'slop-assets-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const folder = join(root, 'private', 'assets');
  return { root, folder, store: nodeAssets({}, folder) };
}

test('local asset bytes survive a restart, including UTF-8, subarrays and empty objects', async t => {
  const { folder, store } = await fixture(t);
  assert.equal(await store.get(key), null);
  const text = '{"title":"Café café 🥐"}';
  const type = 'application/json; charset=utf-8';
  await store.put(key, text, type);
  const restarted = nodeAssets({ SLOP_ASSET_STORE: 'local' }, folder);
  assert.deepEqual(await restarted.get(key), new TextEncoder().encode(text));
  assert.equal(await readFile(join(folder, key), 'utf8'), text);
  if (process.platform !== 'win32') {
    assert.equal((await stat(join(folder, key))).mode & 0o077, 0);
    assert.equal((await stat(dirname(join(folder, key)))).mode & 0o077, 0);
  }
  const bytes = new Uint8Array([12, 0, 254, 255, 78]);
  const upload = store.put('cover.webp', bytes.subarray(1, 4), 'image/webp');
  bytes.fill(0);
  await upload;
  assert.deepEqual(await restarted.get('cover.webp'), new Uint8Array([0, 254, 255]));
  await store.put(key, '', type);
  assert.deepEqual(await restarted.get(key), new Uint8Array());
});

test('simultaneous local writes expose complete files and leave no pending siblings', async t => {
  const { folder, store } = await fixture(t);
  const payloads = Array.from({ length: 6 }, (_, i) => Buffer.alloc(110_000, 12 + i));
  await store.put(key, payloads[0]);
  const reads = [];
  await Promise.all(payloads.map(async data => {
    await store.put(key, data);
    reads.push(await store.get(key));
  }));
  for (const data of reads) assert.ok(payloads.some(complete => complete.equals(data)));
  assert.deepEqual(await readdir(dirname(join(folder, key))), ['game.json']);
});

test('untrusted keys and invalid uploads fail before either store is touched', async t => {
  const { store, root } = await fixture(t);
  for (const assets of [store, nodeAssets(s3)]) {
    for (const bad of [
      null, 7, {}, '', '.', '..', '.private', 'a/../b', '/root', 'path/', 'path//file',
      'a/./b', '..\\hidden', 'a\\b', 'Z:drive', 'abc:stream', 'a%2fb', 'a%00', 'a\0b',
      'folder./b', 'trailing ', 'a\nb', 'file?url', 'NUL', 'data/COM1.json', 'x'.repeat(256),
      'abc/'.repeat(260) + 'x',
    ]) {
      await assert.rejects(assets.put(bad, 'no'), /Invalid asset key/);
      await assert.rejects(assets.get(bad), /Invalid asset key/);
    }
    await assert.rejects(assets.put(key, {}), /asset body/);
    await assert.rejects(assets.put(key, 'x', 'text/plain\r\nOther: y'), /asset content type/);
  }
  assert.deepEqual(await readdir(root), []);
});

test('local writes and reads reject directory links, hard links and non-files without disclosing paths', async t => {
  const { store, root, folder } = await fixture(t);
  const outside = join(root, 'outside');
  await mkdir(outside);
  await mkdir(folder, { recursive: true });
  await writeFile(join(outside, 'data'), 'unchanged');
  await symlink(outside, join(folder, 'jump'), process.platform === 'win32' ? 'junction' : 'dir');
  await link(join(outside, 'data'), join(folder, 'alias'));
  await mkdir(join(folder, 'directory'));
  for (const name of ['jump/data', 'jump/more/files', 'alias', 'directory']) {
    await assert.rejects(store.put(name, 'replacement'), { message: 'Asset write failed.' });
    await assert.rejects(store.get(name), { message: 'Asset read failed.' });
  }
  assert.equal(await readFile(join(outside, 'data'), 'utf8'), 'unchanged');
  assert.deepEqual(await readdir(outside), ['data']);
});

test('storage configuration rejects ambiguous credentials, unsupported modes and malformed endpoints', () => {
  assert.throws(() => nodeAssets({}, './relative'), /absolute asset directory/);
  assert.throws(() => nodeAssets({ SLOP_ASSET_STORE: 'other' }), /SLOP_ASSET_STORE/);
  for (const env of [
    { SLOP_S3_BUCKET: '' }, { SLOP_S3_BUCKET: 'wrong/path' },
    { SLOP_S3_REGION: 'bad region' }, { SLOP_S3_FORCE_PATH_STYLE: 'sometimes' },
    { SLOP_S3_ENDPOINT: 'file:///var/local' }, { SLOP_S3_ENDPOINT: 'https://bad.example/?token=sensitive' },
    { SLOP_S3_ENDPOINT: 'https://user:sensitive@bad.example' }, { SLOP_S3_ENDPOINT: 'invalid-sensitive' },
    { AWS_SECRET_ACCESS_KEY: 'sensitive' }, { AWS_ACCESS_KEY_ID: 'sensitive' }, { AWS_SESSION_TOKEN: 'sensitive' },
  ]) {
    assert.throws(() => nodeAssets({ ...s3, ...env }), e => !e.message.includes('sensitive'));
  }
});

test('S3 sends content type and bytes through one private SDK client, preserving session credentials', async t => {
  const { S3Client, PutObjectCommand, GetObjectCommand } = await import('@aws-sdk/client-s3');
  const calls = [];
  // Intercept before the SDK resolves network endpoints or looks for a role.
  t.mock.method(S3Client.prototype, 'send', async function (command, options) {
    calls.push({ client: this, command, options });
    return { Body: { transformToByteArray: async () => new Uint8Array([0, 255, 1]) } };
  });
  const store = nodeAssets({
    ...s3, SLOP_S3_ENDPOINT: 'http://localhost:8333', SLOP_S3_REGION: 'local-1',
    AWS_ACCESS_KEY_ID: 'fixture-id', AWS_SECRET_ACCESS_KEY: 'fixture-secret', AWS_SESSION_TOKEN: 'fixture-session',
  });
  const [, data] = await Promise.all([store.put(key, 'hé', 'application/json'), store.get(key)]);
  assert.deepEqual(data, new Uint8Array([0, 255, 1]));
  assert.equal(calls.length, 2);
  assert.ok(calls.every(c => c.options.abortSignal instanceof AbortSignal));
  const client = calls[0].client;
  assert.equal(client, calls[1].client);
  assert.equal(await client.config.region(), 'local-1');
  assert.equal(client.config.forcePathStyle, true);
  assert.equal((await client.config.endpoint()).hostname, 'localhost');
  const credentials = await client.config.credentials();
  assert.equal(credentials.accessKeyId, 'fixture-id');
  assert.equal(credentials.secretAccessKey, 'fixture-secret');
  assert.equal(credentials.sessionToken, 'fixture-session');
  const put = calls.find(c => c.command instanceof PutObjectCommand).command;
  const get = calls.find(c => c.command instanceof GetObjectCommand).command;
  assert.deepEqual(put.input, { Bucket: s3.SLOP_S3_BUCKET, Key: key, Body: Buffer.from('hé'), ContentType: 'application/json' });
  assert.deepEqual(get.input, { Bucket: s3.SLOP_S3_BUCKET, Key: key });
});

test('S3 maps missing objects to null without treating permission or bucket errors as misses', async t => {
  const { S3Client } = await import('@aws-sdk/client-s3');
  const calls = [];
  let failure;
  t.mock.method(S3Client.prototype, 'send', async function () {
    calls.push(this.config);
    throw failure;
  });
  const store = nodeAssets(s3);
  for (const [name, status] of [['NoSuchKey', 404], ['NotFound', 404], ['Error', 404], ['NoSuchBucket', 404], ['AccessDenied', 403], ['InternalError', 500]]) {
    failure = Object.assign(new Error('sensitive provider response'), { name, $metadata: { httpStatusCode: status } });
    if (status === 404 && name !== 'NoSuchBucket') assert.equal(await store.get(key), null);
    else await assert.rejects(store.get(key), { message: 'Asset read failed.' });
    await assert.rejects(store.put(key, 'x'), { message: 'Asset write failed.' });
  }
  assert.equal(await calls[0].region(), 'us-east-1');
  assert.equal(calls[0].forcePathStyle, false);
  for (const [style, expected] of [['1', true], ['true', true], ['false', false], ['0', false]]) {
    const custom = nodeAssets({ ...s3, SLOP_S3_ENDPOINT: 'https://objects.invalid', SLOP_S3_FORCE_PATH_STYLE: style });
    await assert.rejects(custom.get(key));
    assert.equal(calls.at(-1).forcePathStyle, expected);
  }
});

test('the S3 deadline also closes a stalled response after its headers arrive', async t => {
  const { S3Client } = await import('@aws-sdk/client-s3');
  const body = new PassThrough();
  const controller = new AbortController();
  t.mock.method(AbortSignal, 'timeout', () => controller.signal);
  t.mock.method(S3Client.prototype, 'send', async () => ({ Body: body }));
  body.transformToByteArray = async () => {
    const chunks = [];
    setImmediate(() => controller.abort());
    for await (const chunk of body) chunks.push(chunk);
    return Buffer.concat(chunks);
  };
  await assert.rejects(nodeAssets(s3).get(key), { message: 'Asset read failed.' });
  assert.ok(body.destroyed);
});
