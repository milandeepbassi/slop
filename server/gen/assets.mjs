import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open, rename, unlink } from 'node:fs/promises';
import { dirname, isAbsolute, join } from 'node:path';
import { addAbortSignal, Readable } from 'node:stream';
import { setTimeout as delay } from 'node:timers/promises';

// The generation lease leaves a minute after the provider deadline for
// uploading, verifying the result and committing the publication.
const storageTimeout = 20_000;

// Keys are portable relative paths, never arbitrary URLs or local filenames.
// Keep the exact same namespace when migrating a directory to a bucket.
function validateKey(key) {
  const part = /^[a-z0-9_-][a-z0-9_.-]{0,254}$/i;
  const device = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i;
  if (typeof key !== 'string' || key.length > 1024 ||
      key.split('/').some(s => !part.test(s) || s.endsWith('.') || device.test(s))) {
    throw new TypeError('Invalid asset key.');
  }
}

// On Windows, a reader can briefly prevent replacing its open file. Retry
// the atomic operation without ever deleting the last good version.
async function publish(temp, file) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await rename(temp, file);
    } catch (error) {
      if (process.platform !== 'win32' || attempt >= 5 ||
          !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error;
      await delay(8 * 2 ** attempt);
    }
  }
}

function localStore(directory) {
  if (typeof directory !== 'string' || !isAbsolute(directory) || directory.includes('\0')) {
    throw new TypeError('An absolute asset directory is required.');
  }

  // The configured directory is private to the server. Inspect each component
  // before descending so an existing symlink or junction cannot redirect us.
  async function locate(key, write) {
    const parts = key.split('/');
    const name = parts.pop();
    let dir = directory;
    if (write) await mkdir(dir, { recursive: true, mode: 0o700 });
    if (!(await lstat(dir)).isDirectory()) throw new Error();
    for (const segment of parts) {
      dir = join(dir, segment);
      if (write) {
        try {
          await mkdir(dir, { mode: 0o700 });
        } catch (error) {
          if (error.code !== 'EEXIST') throw error;
        }
      }
      if (!(await lstat(dir)).isDirectory()) throw new Error();
    }
    const file = join(dir, name);
    const info = await lstat(file).catch(error => {
      if (write && error.code === 'ENOENT') return null;
      throw error;
    });
    if (info && (!info.isFile() || info.nlink > 1)) throw new Error();
    return file;
  }

  return {
    async put(key, bytes) {
      const file = await locate(key, true);
      const temp = join(dirname(file), '.' + randomUUID() + '.tmp');
      // An exclusive sibling and atomic rename keep readers from seeing a
      // partial asset, even when two workers finish the same key together.
      const handle = await open(temp, 'wx', 0o600);
      try {
        try {
          await handle.writeFile(bytes);
          await handle.sync();
        } finally {
          await handle.close();
        }
        await publish(temp, file);
      } catch (error) {
        await unlink(temp).catch(() => {});
        throw error;
      }
    },
    async get(key) {
      try {
        const file = await locate(key, false);
        const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
        try {
          return new Uint8Array(await handle.readFile());
        } finally {
          await handle.close();
        }
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    },
  };
}

function options(env) {
  const region = env.SLOP_S3_REGION || env.AWS_REGION || env.AWS_DEFAULT_REGION || 'us-east-1';
  if (!/^[a-z0-9-]{1,63}$/i.test(region)) throw new Error('Invalid SLOP_S3_REGION.');
  const config = { region };
  if (env.SLOP_S3_ENDPOINT) {
    const raw = env.SLOP_S3_ENDPOINT;
    const url = URL.parse(raw);
    if (!url || !/^https?:\/\//i.test(raw) || url.username || url.password ||
        /[\s\\?#]/.test(raw)) {
      throw new Error('SLOP_S3_ENDPOINT must be an HTTP(S) URL without credentials, query or fragment.');
    }
    config.endpoint = url.href;
  }
  const style = String(env.SLOP_S3_FORCE_PATH_STYLE ?? '').toLowerCase();
  if (!['', 'true', 'false', '1', '0'].includes(style)) throw new Error('Invalid SLOP_S3_FORCE_PATH_STYLE.');
  config.forcePathStyle = style ? style === 'true' || style === '1' : !!config.endpoint;

  const { AWS_ACCESS_KEY_ID: accessKeyId, AWS_SECRET_ACCESS_KEY: secretAccessKey, AWS_SESSION_TOKEN: sessionToken } = env;
  if (accessKeyId || secretAccessKey || sessionToken) {
    if (!accessKeyId || !secretAccessKey) throw new Error('Incomplete S3 credentials.');
    config.credentials = { accessKeyId, secretAccessKey, ...(sessionToken && { sessionToken }) };
  }
  // Otherwise the SDK resolves credentials, including refreshable workload roles.
  return config;
}

function s3Store(env) {
  const bucket = env.SLOP_S3_BUCKET;
  if (typeof bucket !== 'string' || !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket) || bucket.includes('..')) {
    throw new Error('A valid SLOP_S3_BUCKET is required.');
  }
  const config = options(env);
  let pending;
  function connect() {
    return pending ??= import('@aws-sdk/client-s3').then(({ S3Client, PutObjectCommand, GetObjectCommand }) =>
      ({ client: new S3Client(config), PutObjectCommand, GetObjectCommand }));
  }
  return {
    async put(key, bytes, contentType) {
      const { client, PutObjectCommand } = await connect();
      await client.send(new PutObjectCommand({
        Bucket: bucket, Key: key, Body: bytes, ContentType: contentType,
      }), { abortSignal: AbortSignal.timeout(storageTimeout) });
    },
    async get(key) {
      const { client, GetObjectCommand } = await connect();
      try {
        const abortSignal = AbortSignal.timeout(storageTimeout);
        const { Body } = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }), { abortSignal });
        // send() resolves at the headers, before the body has been consumed.
        if (Body instanceof Readable) addAbortSignal(abortSignal, Body);
        return await Body.transformToByteArray();
      } catch (error) {
        // AccessDenied and NoSuchBucket are operational errors, not a cache miss.
        const code = error.Code || error.code || error.name;
        if (code === 'NoSuchKey' || code === 'NotFound' ||
            (error.$metadata?.httpStatusCode === 404 && (!code || code === 'Error' || code === 'Unknown'))) return null;
        throw error;
      }
    },
  };
}

export function nodeAssets(env, directory) {
  const mode = env.SLOP_ASSET_STORE || 'local';
  if (mode !== 'local' && mode !== 's3') throw new Error('SLOP_ASSET_STORE must be local or s3.');
  const store = mode === 's3' ? s3Store(env) : localStore(directory);
  // Neither local paths nor provider diagnostics belong in caller-visible errors.
  return {
    async put(key, body, contentType = 'application/octet-stream') {
      validateKey(key);
      if (typeof body !== 'string' && !(body instanceof Uint8Array)) throw new TypeError('Invalid asset body.');
      if (typeof contentType !== 'string' || !/^[\x20-\x7e]{1,255}$/.test(contentType)) {
        throw new TypeError('Invalid asset content type.');
      }
      try {
        await store.put(key, Buffer.from(body), contentType);
      } catch {
        throw new Error('Asset write failed.');
      }
    },
    async get(key) {
      validateKey(key);
      try {
        return await store.get(key);
      } catch {
        throw new Error('Asset read failed.');
      }
    },
  };
}
