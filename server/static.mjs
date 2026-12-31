import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { extname, isAbsolute, join, relative, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { ApiError } from './validation.mjs';
import { insertPreview } from './social.mjs';

// A host for full games on this computer has no https.
const appPolicy = () => [
  "default-src 'self'", "base-uri 'none'", "form-action 'self'", "object-src 'none'",
  "frame-ancestors 'none'", "frame-src 'self' https: " + (globalThis.process?.env?.SLOP_FULL_HOST ?? ''), "script-src 'self'",
  "style-src 'self' 'unsafe-inline'", "font-src 'self' data:", "img-src 'self' data: blob:",
  "connect-src 'self'", "media-src 'self' blob:", "worker-src 'self' blob:",
].join('; ');

function gamePolicy(origin) {
  // WebKit treats 'self' as opaque for fetch inside a sandbox. Use an exact
  // source path so a game can load assets without granting it API access.
  const assets = origin.origin + '/games/';
  return [
    "default-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'self'",
    `script-src ${assets} 'unsafe-inline' blob:`, `style-src ${assets} 'unsafe-inline'`,
    `font-src ${assets} data: blob:`, `img-src ${assets} data: blob:`, `media-src ${assets} data: blob:`,
    `connect-src ${assets} data: blob:`, `worker-src ${assets} blob:`, 'sandbox allow-scripts',
  ].join('; ');
}

const permissions = microphone =>
  `camera=(), microphone=${microphone}, geolocation=(), payment=(), usb=(), serial=(), midi=()`;

export function setHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', appPolicy());
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  // WebKit may send Origin: null for same-origin fetches under no-referrer.
  // This policy still suppresses the referrer on all cross-origin requests.
  res.setHeader('Referrer-Policy', 'same-origin');
  // iOS ignores audioSession.type, which App.jsx sets, on pages barred from
  // the microphone. Slop never records, and games stay barred from it.
  res.setHeader('Permissions-Policy', permissions('(self)'));
  res.setHeader('Cache-Control', 'private, no-store');
}

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.wasm': 'application/wasm',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.avif': 'image/avif', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4',
  '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.flac': 'audio/flac', '.aac': 'audio/aac',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream',
};

const missing = () => new ApiError(404, 'NOT_FOUND', 'File not found.');

export function matchesETag(req, tag) {
  const value = req.headers['if-none-match'];
  if (!value) return false;
  const plain = tag.replace(/^W\//, '');
  return value.split(',').some(part => part.trim() === '*' || part.trim().replace(/^W\//, '') === plain);
}

async function fileWithin(root, name) {
  try {
    const file = await realpath(join(root, name));
    const rel = relative(root, file);
    if (isAbsolute(rel) || rel.startsWith('..' + sep) || rel === '..' || !rel) throw missing();
    const info = await stat(file);
    if (info.isFile() && types[extname(file).toLowerCase()]) return { file, info };
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
  }
}

function byteRange(header, size) {
  if (!header || !size) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return { start, end };
}

// Only serve files under dist and public/games. If the SPA has not been
// built yet, /api and the bundled game documents still work in development.
export async function staticResponse(req, res, path, root, origin, preview) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    throw new ApiError(405, 'METHOD_NOT_ALLOWED', 'Use GET or HEAD.');
  }
  const isGame = path.startsWith('/games/');
  const name = path.slice(1);
  const segments = name.split('/');
  if (segments.some(part => part.startsWith('.') || /[. ]$/.test(part) || /[:\\\u0000-\u001F\u007F]/.test(part))) {
    throw missing();
  }
  const dist = join(root, 'dist');
  let item;
  if (isGame) {
    const gamePath = path.slice('/games/'.length) + (path.endsWith('/') ? 'index.html' : '');
    item = await fileWithin(join(dist, 'games'), gamePath) ||
      await fileWithin(join(root, 'public', 'games'), gamePath);
  } else if (!extname(name)) {
    item = await fileWithin(dist, 'index.html');
    if (!item) throw new ApiError(503, 'BUILD_REQUIRED', 'Build the frontend or open the development server.');
  } else {
    item = await fileWithin(dist, name);
  }
  if (!item) throw missing();

  const { file, info } = item;
  const mime = types[extname(file).toLowerCase()];
  if (preview) {
    const html = Buffer.from(insertPreview(await readFile(file, 'utf8'), preview));
    const tag = '"' + createHash('sha256').update(html).digest('base64url') + '"';
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, no-cache');
    res.setHeader('ETag', tag);
    if (matchesETag(req, tag)) return res.writeHead(304).end();
    res.setHeader('Content-Length', html.byteLength);
    return res.end(req.method === 'HEAD' ? undefined : html);
  }
  if (path === '/social.png') res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  if (isGame) {
    res.setHeader('Permissions-Policy', permissions('()'));
    // Bundled frames have opaque origins. Permit loading only their public
    // assets across that boundary. Never set CORS headers on /api.
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Content-Security-Policy', gamePolicy(origin));
  }

  const tag = `W/"${info.size}-${Math.trunc(info.mtimeMs)}"`;
  const hashed = /^assets\/[^/]+-[\w-]{8,}\.[a-z0-9]+$/i.test(name);
  res.setHeader('ETag', tag);
  res.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
  res.setHeader('Content-Type', mime);
  res.setHeader('Accept-Ranges', 'bytes');
  if (matchesETag(req, tag)) {
    res.writeHead(304).end();
    return;
  }
  const range = req.headers['if-range'] ? null : byteRange(req.headers.range, info.size);
  if (range) {
    if (range.start > range.end) {
      res.writeHead(416, { 'Content-Range': `bytes */${info.size}` }).end();
      return;
    }
    res.statusCode = 206;
    res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${info.size}`);
  }
  res.setHeader('Content-Length', range ? range.end - range.start + 1 : info.size);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  await pipeline(createReadStream(file, range || undefined), res);
}
