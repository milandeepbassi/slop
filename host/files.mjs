// What a full game may hold. Slop Maker has the same list in maker/src/project.rs.
export const most={bytes:50<<20,files:500,one:20<<20,cover:200_000}
export const kinds={
  html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json',
  txt:'text/plain; charset=utf-8',glsl:'text/plain; charset=utf-8',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',
  webp:'image/webp',hdr:'application/octet-stream',mp3:'audio/mpeg',ogg:'audio/ogg',wav:'audio/wav',m4a:'audio/mp4',woff2:'font/woff2',
  ttf:'font/ttf',glb:'model/gltf-binary',gltf:'model/gltf+json',bin:'application/octet-stream',wasm:'application/wasm',ktx2:'image/ktx2'
}
export const kindOf=path=>kinds[path.slice(path.lastIndexOf('.')+1)]

export function validPath(path) {
  return typeof path==='string' && path.length<=120 && path.split('/').length<=5 && !!kindOf(path) &&
    path.split('/').every(part=>/^[a-z0-9_-][a-z0-9_.-]*$/.test(part) && !part.endsWith('.')) && path!=='slop.js' && !path.startsWith('new/')
}
