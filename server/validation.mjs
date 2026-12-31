import { isIP } from 'node:net';

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const invalid = message => new ApiError(400, 'INVALID_INPUT', message);
export const quarantineNote = 'A player reported this game. It is temporarily hidden while we review it.';
export const communityReportLimit = 3;

export function text(value, label, max, optional = false, { codePoints = false } = {}) {
  if (optional && value == null) return '';
  if (typeof value !== 'string') throw invalid(label + ' must be text.');
  const clean = value.trim().normalize('NFC');
  if (!optional && !clean) throw invalid(label + ' is required.');
  const length = codePoints ? Array.from(clean).length : clean.length;
  if (length > max) throw invalid(`${label} must be ${max} characters or fewer.`);
  if (!clean.isWellFormed() || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/u.test(clean)) {
    throw invalid(label + ' contains unsupported characters.');
  }
  return clean;
}

// A submission is always a link. The server never requests it, takes screenshots
// or follows redirects. DNS and the behavior of the framed site can change, so
// review the destination before approval even when these checks pass.
const nonpublic = /(?:^|\.)(?:localhost|localdomain|local|lan|internal|intranet|home|private|corp|test|example|alt|invalid|onion|arpa|nip\.io|sslip\.io|xip\.io|lvh\.me|localtest\.me|localhost\.direct|vcap\.me)$/i;
const labelPattern = /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i;
const secretParameter = /^(?:password|passwd|(?:access|refresh|id|auth)[_-]?token|client[_-]?secret|private[_-]?key|api[_-]?key|x-vercel-protection-bypass|x-amz-security-token|x-amz-credential)$/i;

export function gameURL(value, appHostname) {
  const input = text(value, 'Game URL', 2048);
  const fail = () => invalid('Enter a public HTTPS game URL with its own domain and no login details.');
  if (!/^https:\/\/[^/\\?#]/i.test(input) || /[\s\\]/u.test(input) ||
      input.slice(8).split(/[/?#]/, 1)[0].includes('@')) throw fail();
  let url;
  try {
    url = new URL(input);
  } catch {
    throw fail();
  }
  const host = url.hostname.toLowerCase();
  const parts = host.split('.');
  if (
    url.protocol !== 'https:' || url.username || url.password || url.port === '0' ||
    host === appHostname || host.length > 253 || parts.length < 2 ||
    isIP(host) || nonpublic.test(host) || !parts.every(part => labelPattern.test(part)) ||
    !/^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/i.test(parts.at(-1)) ||
    url.href.length > 2048
  ) throw fail();
  // Frame URLs are public. Catch common accidental OAuth, API and preview
  // credentials without dropping ordinary query parameters or hash routes.
  const fragment = new URLSearchParams(url.hash.slice(1).split('?').at(-1));
  for (const name of [...url.searchParams.keys(), ...fragment.keys()]) {
    if (secretParameter.test(name)) throw invalid('Remove private credentials from the public game URL.');
  }
  return url.href;
}

export function fields(data) {
  return {
    title: text(data.title, 'Title', 60),
    creator: text(data.creator, 'Creator', 40),
    description: text(data.description, 'Description', 280),
    controls: text(data.controls, 'Controls', 120),
    category: text(data.category, 'Category', 32),
  };
}

export function submission(data, appHostname) {
  if (data.rights !== true) throw invalid('Confirm you have permission to submit this game.');
  return {
    ...fields(data),
    url: gameURL(data.url, appHostname),
    contact: text(data.contact, 'Contact', 160, true),
  };
}

// The studio is a bundled renderer. Only a server-created record with both a
// reserved ID and its matching internal locator can select it. No code, links
// or arbitrary JSON properties from a generated design become game metadata.
const studio = '/games/studio/index.html';
const generatedFields = ['id', 'title', 'category', 'description', 'controls', 'action', 'input', 'color', 'cover'];
// Optional links between generated games. `version` names the stored files of an
// improved game, and `remixOf` the game a remix started from, which can be any
// game Slop made.
const generatedLinks = ['version', 'remixOf'];
export const isGameId = id => typeof id === 'string' && /^[\w-]{1,80}$/.test(id);
// Games drawn with WebGL carry a label, and need a device that supports it.
const generatedRender = 'webgl';
// `turns` marks a game that two people can play from different devices.
// Full games come from Slop Maker and run on a host of their own, which has to
// be an address that shares nothing with the site. `screens` says where a game
// works: 'both' for phones and computers, or 'desktop'.
export const fullHost = () => globalThis.process?.env?.SLOP_FULL_HOST || 'https://slop-games.milandeepbassi.workers.dev';
const generatedScreens = { both: 'full', desktop: 'desktop' };
const categories = ['Arcade', 'Action', 'Racing', 'Puzzle', 'Sports', 'Strategy', 'Simulation', 'Other'];
export const isGeneratedId = id => typeof id === 'string' && /^ai-[0-9a-f]{24}$/.test(id);
export const titleKey = title => title.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
export const duplicateTitle = () => new ApiError(409, 'DUPLICATE_TITLE', 'This game title is already in use.');

export function generatedRecord(meta) {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta) ||
      Object.keys(meta).some(key => !generatedFields.includes(key) && !generatedLinks.includes(key) && key !== 'render' && key !== 'turns' && key !== 'screens') ||
      (meta.turns !== undefined && meta.turns !== true) ||
      (meta.screens !== undefined && !Object.hasOwn(generatedScreens, meta.screens)) ||
      (meta.render !== undefined && meta.render !== generatedRender) ||
      generatedLinks.some(key => meta[key] !== undefined && (!(key === 'version' ? isGeneratedId : isGameId)(meta[key]) || meta[key] === meta.id)) ||
      !isGeneratedId(meta.id) || !categories.includes(meta.category) ||
      !['point', 'tap', 'arrows', 'hold'].includes(meta.input) || ![0, 1, 2].includes(meta.cover) ||
      typeof meta.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(meta.color)) {
    throw invalid('Invalid generated game metadata.');
  }
  const clean = fields({ ...meta, creator: 'Slop AI' });
  const action = text(meta.action, 'Action', 40);
  for (const value of [clean.title, clean.description, clean.controls, action]) {
    if (/[<>]|(?:javascript|https?|data)\s*:/iu.test(value)) throw invalid('Use plain text for generated games.');
  }
  // Existing submission tables have no action, input or cover columns. Store
  // the compact display options in a private, unique, non-routable fragment.
  const url = studio + '#' + [meta.id, meta.cover, meta.input, encodeURIComponent(action)].join('-') +
    (meta.render ? '#' + meta.render : '') + (meta.turns ? '#2p' : '') +
    (meta.screens ? '#' + generatedScreens[meta.screens] : '') +
    (meta.version ? '#v' + meta.version : '') + (meta.remixOf ? '#r' + meta.remixOf : '');
  return { ...clean, id: meta.id, color: meta.color, url };
}

export function generatedMetadata(row) {
  if (!isGeneratedId(row?.id)) return null;
  const prefix = studio + '#' + row.id + '-';
  const match = row.creator === 'Slop AI' && row.url.startsWith(prefix) &&
    /^([012])-(point|tap|arrows|hold)-([^#]+)(?:#(webgl))?(?:#(2p))?(?:#(full|desktop))?(?:#v(ai-[0-9a-f]{24}))?(?:#r([\w-]{1,80}))?$/.exec(row.url.slice(prefix.length));
  if (!match) throw new ApiError(404, 'NOT_FOUND', 'Game not found.');
  let action;
  try {
    action = decodeURIComponent(match[3]);
  } catch {
    throw new ApiError(404, 'NOT_FOUND', 'Game not found.');
  }
  const cover = Number(match[1]);
  const [render, turns, full, version, remixOf] = match.slice(4);
  return {
    id: row.id, title: row.title, creator: 'Slop AI', source: 'ai', category: row.category,
    description: row.description, controls: row.controls, color: row.color, createdAt: row.created_at,
    url: full ? `${fullHost()}/g/${row.id}/${version ?? row.id}/` : studio, cover, input: match[2], action,
    // An improved game keeps its address, so its new cover needs a new URL.
    art: `/api/games/${row.id}/poster.svg` + (version ? '?v=' + version.slice(3, 15) : ''), shareArt: `/api/games/${row.id}/share.svg`,
    ...(row.verified_owner && { owner: row.verified_owner, creator: '@' + row.verified_owner }),
    ...(render && { render }), ...(turns && { turns: true }), ...(full && { screens: full === 'full' ? 'both' : full }), ...(version && { version }), ...(remixOf && { remixOf }),
  };
}

export function publishedGenerated(row, record) {
  if (!row) throw duplicateTitle();
  // A retry is read-only. In particular it must never republish an entry
  // quarantined or rejected by a moderator, even if the contents match.
  if (row.status !== 'approved' || Object.keys(record).some(key => record[key] !== row[key])) {
    throw new ApiError(409, 'DUPLICATE_ID', 'This generated game ID is already in use.');
  }
  return generatedMetadata(row);
}

export function stateChanges(data) {
  if (data.vote === undefined && data.liked === undefined && data.saved === undefined) {
    throw invalid('Supply a vote or a saved preference.');
  }
  for (const field of ['liked', 'saved']) {
    if (data[field] !== undefined && typeof data[field] !== 'boolean') {
      throw invalid(field + ' must be a boolean.');
    }
  }
  if (data.vote !== undefined && ![-1, 0, 1].includes(data.vote)) throw invalid('Vote must be -1, 0 or 1.');
  if (data.vote !== undefined && data.liked !== undefined && data.liked !== (data.vote === 1)) {
    throw invalid('The vote and liked preference must agree.');
  }
  const vote = data.vote ?? (data.liked === undefined ? undefined : Number(data.liked));
  return { vote, saved: data.saved };
}

export function token(value, label) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(value)) {
    throw invalid('Invalid ' + label + '.');
  }
  return value;
}

export function decision(data) {
  if (!['approved', 'rejected', 'hidden'].includes(data.status)) {
    throw invalid('Choose approved, rejected or hidden.');
  }
  const expectedUpdatedAt = data.expectedUpdatedAt === undefined
    ? undefined : text(data.expectedUpdatedAt, 'Review date', 40);
  return { status: data.status, note: text(data.note, 'Review note', 300, true), expectedUpdatedAt };
}

export const staleReview = () => new ApiError(409, 'STALE_REVIEW',
  'This submission changed. Refresh the queue before reviewing it.');

export function checkReview(previousStatus, previousTime, status, expectedUpdatedAt) {
  // An approval action started before a report must never restore an unseen
  // quarantine. Require its exact version even from older review clients.
  const restoring = previousStatus === 'hidden' && status === 'approved';
  if ((restoring || expectedUpdatedAt !== undefined) && expectedUpdatedAt !== previousTime) throw staleReview();
}

export function report(data) {
  return {
    reason: text(data.reason, 'Report reason', 80),
    details: text(data.details, 'Report details', 500, true),
  };
}

// Generated rounds have stable identities without a generated catalog row.
export function mixTitle(id) {
  return /^mix-(glide|vault|arc|tide|pixel|flora|castle|orbit)-[0-9a-f]{8}$/.test(id)
    ? 'Slop Mix • ' + id : null;
}
