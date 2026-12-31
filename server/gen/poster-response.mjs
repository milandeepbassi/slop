import { createHash } from 'node:crypto';
import { studioPoster } from './poster.mjs';

export const posterPath = /^\/api\/games\/(ai-[0-9a-f]{24})\/(poster|share)\.svg$/;

export async function posterResponse(studio, [, id, kind], method, ifNoneMatch) {
  // Recheck moderation and the stored recipe even for conditional requests.
  // A full game has a photo of itself instead of a drawn poster.
  const photo = await studio.fullCover(id);
  const bytes = photo ?? new TextEncoder().encode(studioPoster((await studio.recipe(id)).recipe, kind === 'share'));
  const etag = '"' + createHash('sha256').update(bytes).digest('hex') + '"';
  const headers = {
    'Content-Type': photo ? 'image/jpeg' : 'image/svg+xml',
    'Cache-Control': 'public, no-cache',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Access-Control-Allow-Origin': '*',
    'Content-Security-Policy': "default-src 'none'; script-src 'none'; base-uri 'none'; frame-ancestors 'none'; sandbox",
    ETag: etag,
  };
  const tags = (ifNoneMatch || '').split(',').map(tag => tag.trim().replace(/^W\//, ''));
  if (tags.includes(etag) || tags.includes('*')) return { status: 304, headers, body: null };
  headers['Content-Length'] = String(bytes.byteLength);
  return { status: 200, headers, body: method === 'HEAD' ? null : bytes };
}
