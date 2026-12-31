import { existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createAPI, sendJSON } from './api.mjs';
import { socialPreview } from './social.mjs';
import { setHeaders, staticResponse } from './static.mjs';
import { openStore, randomToken } from './store.mjs';
import { ApiError, invalid } from './validation.mjs';
import { studioFor } from './gen/studio.mjs';
import { nodeAssets } from './gen/assets.mjs';

const defaultRoot = fileURLToPath(new URL('../', import.meta.url));
const isLoopback = host => ['127.0.0.1', '::1', '[::1]', 'localhost'].includes(host);

function parseOrigin(value) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.href !== url.origin + '/') {
    throw new Error('PUBLIC_ORIGIN must be an HTTP(S) origin without a path, query or credentials.');
  }
  return url;
}

function requestOrigin(req, local, publicOrigin, trustProxy) {
  if (publicOrigin) return publicOrigin;
  const host = req.headers.host;
  if (!host || !/^[a-z0-9.:[\]-]+$/i.test(host)) throw invalid('Invalid request host.');
  const secure = req.socket.encrypted || (trustProxy && req.headers['x-forwarded-proto'] === 'https');
  let url;
  try {
    url = new URL((secure ? 'https://' : 'http://') + host);
  } catch {
    throw invalid('Invalid request host.');
  }
  if (local && !isLoopback(url.hostname)) {
    throw new ApiError(403, 'INVALID_HOST', 'Only loopback hosts are accepted on the local server.');
  }
  return url;
}

function requestPath(target) {
  if (!target?.startsWith('/') || target.startsWith('//')) throw invalid('Invalid path.');
  try {
    return decodeURIComponent(target.split('?')[0]);
  } catch {
    throw invalid('Invalid URL encoding.');
  }
}

function databasePath(root, dataDir) {
  if (dataDir === ':memory:') return dataDir;
  const dir = resolve(root, dataDir);
  const rel = relative(root, dir).split(sep)[0].toLowerCase();
  if (['dist', 'public'].includes(rel)) throw new Error('Choose a DATA_DIR outside public/ and dist/.');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return join(dir, 'arcade.sqlite');
}

export function createArcade({
  root = defaultRoot, host = '127.0.0.1', port = 8787, dataDir = '.data',
  adminKey, publicOrigin, trustProxy = false, generation = {},
} = {}) {
  root = realpathSync(root);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid PORT.');
  const local = isLoopback(host);
  const origin = publicOrigin ? parseOrigin(publicOrigin) : null;
  const localOnly = local && !trustProxy && (!origin || isLoopback(origin.hostname));
  const temporaryKey = !adminKey && localOnly ? randomToken() : null;
  if (adminKey && /[^\x21-\x7e]/.test(adminKey)) {
    throw new Error('Use an ADMIN_KEY with printable ASCII characters and no spaces.');
  }
  if (!localOnly && adminKey && adminKey.length < 24) {
    throw new Error('Use a random ADMIN_KEY of at least 24 characters when serving publicly.');
  }
  const filename = [join(root, 'public', 'catalog.json'), join(root, 'dist', 'catalog.json')].find(existsSync);
  const seeds = filename ? JSON.parse(readFileSync(filename, 'utf8').replace(/^\uFEFF/, '')) : [];
  const store = openStore(databasePath(root, dataDir), seeds);
  const env = generation.env || {};
  const assets = generation.assets || (dataDir === ':memory:' ? null : nodeAssets(env, resolve(root, dataDir, 'games-store')));
  const studio = studioFor({store, assets, env, makeProvider:generation.makeProvider, now:generation.now});
  const api = createAPI(store, { adminKey: adminKey || temporaryKey, trustProxy, studio });

  const server = createServer({
    requestTimeout: 20_000, headersTimeout: 10_000, keepAliveTimeout: 5_000,
  }, async (req, res) => {
    setHeaders(res);
    let isAPI = false;
    try {
      const expected = requestOrigin(req, local, origin, trustProxy);
      const path = requestPath(req.url);
      isAPI = path === '/api' || path.startsWith('/api/');
      if (isAPI) await api(req, res, path, expected);
      else await staticResponse(req, res, path, root, expected, socialPreview(req, path, origin, store));
    } catch (error) {
      if (res.destroyed || req.aborted) return;
      if (res.headersSent) return res.destroy();
      const known = error instanceof ApiError;
      if (!known) console.error('Request failed:', error.code || error.name);
      const status = known ? error.status : 500;
      const message = known ? error.message : 'An internal error occurred.';
      if (error.retryAfter) res.setHeader('Retry-After', error.retryAfter);
      if (!req.complete) res.setHeader('Connection', 'close');
      if (isAPI || req.url?.startsWith('/api/')) {
        sendJSON(res, { code: known ? error.code : 'INTERNAL', error: message }, status);
      } else {
        res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(message);
      }
    } finally {
      req.resume();
    }
  });

  let timer, running;
  async function generate() {
    if (!server.listening) return;
    try {
      running = studio.tick();
      const result = await running;
      if (['failed','unconfigured','unconfirmed'].includes(result.state)) console.warn('Game generation', result.state, result.reason || '');
    } catch {console.warn('Game generation temporarily unavailable.');}
    finally {
      running=undefined;
      if(server.listening) timer=setTimeout(generate,60_000).unref();
    }
  }
  server.once('close', () => {
    clearTimeout(timer);
    if(running) running.catch(()=>{}).finally(()=>store.close());
    else store.close();
  });
  let closing;
  return {
    temporaryKey,
    studio,
    store,
    async listen() {
      return new Promise((accept, reject) => {
        const failed = error => { server.close(); reject(error); };
        server.once('error', failed);
        server.listen(port, host, () => {
          server.off('error', failed);
          if (env.SLOP_AI_ENABLED==='1' && generation.schedule!==false) timer=setTimeout(generate,5000).unref();
          accept(server.address());
        });
      });
    },
    close() {
      return closing ??= new Promise(resolveClose => {
        // A file stream may finish just after close() checks for idle sockets.
        // Drain those sockets promptly without interrupting in-flight replies.
        const idle = setInterval(() => server.closeIdleConnections(), 50);
        idle.unref();
        const timer = setTimeout(() => server.closeAllConnections(), 5000);
        timer.unref();
        server.close(() => {
          clearInterval(idle);
          clearTimeout(timer);
          resolveClose();
        });
      });
    },
  };
}

async function main() {
  const env = process.env;
  const app = createArcade({
    host: env.HOST || '127.0.0.1', port: Number(env.PORT || 8787),
    dataDir: env.DATA_DIR || '.data', adminKey: env.ADMIN_KEY?.trim(),
    publicOrigin: env.PUBLIC_ORIGIN, trustProxy: env.TRUST_PROXY === '1', generation:{env},
  });
  const { address, port, family } = await app.listen();
  const host = family === 'IPv6' ? '[' + address + ']' : address;
  console.log(`Arcade server listening on http://${host}:${port}`);
  if (app.temporaryKey) console.log('Local moderator key for /admin (resets on restart):', app.temporaryKey);
  else if (!env.ADMIN_KEY?.trim()) console.warn('Moderator access disabled. Set ADMIN_KEY to enable it.');
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => app.close());
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => {
    console.error('Unable to start arcade:', error.message);
    process.exitCode = 1;
  });
}
