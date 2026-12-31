import { mixGame, canMix } from '../mix/index.mjs';
import { isGeneratedId } from './validation.mjs';

const site = {
  title: 'Slop · Instant games',
  description: 'Play instant portrait games. Swipe to the next one, save your favourites or submit your own for free.',
};

function challenge(requestTarget) {
  const offset = requestTarget.indexOf('?');
  if (offset === -1) return '';
  const values = new URLSearchParams(requestTarget.slice(offset + 1)).getAll('beat');
  return values.length === 1 && /^[1-9]\d{0,11}$/.test(values[0]) ? values[0] : '';
}

function imageFor(game) {
  if (game?.source === 'ai' && isGeneratedId(game.id) && game.shareArt === `/api/games/${game.id}/share.svg`) {
    return game.screens ? { path: game.shareArt, type: 'image/jpeg', width: 960, height: 540 }
      : { path: game.shareArt, type: 'image/svg+xml', width: 1200, height: 630 };
  }
  if (game?.source === 'mix' && /^\/games\/mix-[a-z]+\/share[012]\.jpg$/.test(game.shareArt)) {
    return { path: game.shareArt, type: 'image/jpeg', width: 1200, height: 630 };
  }
  if (game?.source === 'community' && game.art === `/api/games/${game.id}/cover`) {
    return { path: game.art, type: 'image/jpeg', ...game.dimensions };
  }
  if (game?.source === 'seed' && game.shareArt === `/games/${game.id}/share.jpg`) {
    return { path: game.shareArt, type: 'image/jpeg', width: 1200, height: 630 };
  }
  const seed = game?.source === 'seed' && typeof game.art === 'string' &&
    /^\/games\/([\w-]+)\/[\w-]+\.(png|jpe?g|webp)$/i.exec(game.art);
  if (seed && seed[1] === game.id) {
    const format = seed[2].toLowerCase().replace('jpg', 'jpeg');
    return { path: game.art, type: 'image/' + format };
  }
  return { path: '/social.png', type: 'image/png', width: 1200, height: 630 };
}

export function socialPreview(req, path, configuredOrigin, store) {
  const match = /^\/g\/([\w-]{1,80})\/?$/.exec(path);

  // A visitor cannot select the domain advertised by shared links. Only the
  // configured public origin or this process's loopback port can appear.
  const loopback = req.socket.localAddress === '::1' ? '[::1]' : '127.0.0.1';
  const origin = configuredOrigin?.origin || `http://${loopback}:${req.socket.localPort}`;
  return socialPreviewForGame(path, req.url, origin, match && store.preview(match[1]));
}

export function socialPreviewForGame(path, target, origin, game) {
  const match = /^\/g\/([\w-]{1,80})\/?$/.exec(path);
  if (!match && path !== '/' && path !== '/index.html') return null;
  if (!match || game?.id !== match[1]) game = null;
  if (canMix && match && !game) game = mixGame(match[1]);
  // An invite preview must work for a messenger's link scanner without
  // exposing a private link in the canonical URL or looking up either seat.
  const inviteIds = new URLSearchParams(target.includes('?') ? target.slice(target.indexOf('?') + 1) : '').getAll('match');
  const invite = ['seed', 'ai'].includes(game?.source) && game.turns === true &&
    inviteIds.length === 1 && /^[a-f0-9]{32}$/.test(inviteIds[0]);
  const beat = !invite && game && challenge(target);
  const url = game ? origin + '/g/' + game.id + (beat ? '?beat=' + beat : '') : origin + '/';
  const image = imageFor(game);
  const prefix = invite ? 'Play ' : beat ? `Beat ${Number(beat).toLocaleString('en-US')} in ` : '';
  return {
    title: game ? `${prefix}${game.title} · Slop` : site.title,
    description: invite ? 'You’re invited to a match. Take turns in your browser, no sign-up needed.' : game ? game.description : site.description,
    url, image: origin + image.path, type: image.type,
    width: image.width, height: image.height,
    alt: image.path === '/social.png' ? 'Slop · Instant games' : game.title + ' cover',
  };
}

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = text => text.replace(/\s+/gu, ' ').trim().replace(/[&<>"']/g, c => entities[c]);

export function insertPreview(html, preview) {
  const { title, description, url, image, type, width, height, alt } = preview;
  const tags = [
    `<title>${escape(title)}</title>`,
    `<meta name="description" content="${escape(description)}">`,
    `<link rel="canonical" href="${escape(url)}">`,
    '<meta property="og:site_name" content="Slop">',
    '<meta property="og:type" content="website">',
    `<meta property="og:title" content="${escape(title)}">`,
    `<meta property="og:description" content="${escape(description)}">`,
    `<meta property="og:url" content="${escape(url)}">`,
    `<meta property="og:image" content="${escape(image)}">`,
    `<meta property="og:image:type" content="${type}">`,
    ...(width && height ? [
      `<meta property="og:image:width" content="${width}">`,
      `<meta property="og:image:height" content="${height}">`,
    ] : []),
    `<meta property="og:image:alt" content="${escape(alt)}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${escape(title)}">`,
    `<meta name="twitter:description" content="${escape(description)}">`,
    `<meta name="twitter:image" content="${escape(image)}">`,
    `<meta name="twitter:image:alt" content="${escape(alt)}">`,
  ].join('\n    ');

  // Work on the build's trusted head before adding any creator text. Function
  // replacements preserve literal $ characters in titles and descriptions.
  return html.replace(/<head\b[^>]*>[\s\S]*?<\/head>/i, head => {
    const clean = head
      .replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, '')
      .replace(/<meta\b(?=[^>]*\b(?:name|property)\s*=\s*["'](?:description|(?:og|twitter):[^"']+)["'])[^>]*>/gi, '')
      .replace(/<link\b(?=[^>]*\brel\s*=\s*["']canonical["'])[^>]*>/gi, '');
    if (clean.includes('<!--slop-meta-->')) return clean.replace('<!--slop-meta-->', () => tags);
    return clean.replace(/<\/head>/i, () => tags + '\n  </head>');
  });
}
