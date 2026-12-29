import { ApiError } from './validation.mjs';

const prefix = 'data:image/jpeg;base64,';
const maxBytes = 300 * 1024;
export const maxCoverField = prefix.length + 4 * Math.ceil(maxBytes / 3);
const jfif = Buffer.from('ffd8ffe000104a46494600010100000100010000', 'hex');

function bad(message = 'Choose a valid JPEG cover and crop it again.') {
  throw new ApiError(400, 'INVALID_COVER', message);
}

function large() {
  throw new ApiError(413, 'COVER_TOO_LARGE', 'Use a JPEG cover of 300 KB or less.');
}

// Only accept the narrow baseline JPEG format produced by a canvas export.
// Never trust an extension, a MIME label or a header with no image behind it.
export function parseCover(value) {
  if (value == null) return null;
  if (typeof value !== 'string' || !value.startsWith(prefix)) bad();
  if (value.length > maxCoverField) large();
  const encoded = value.slice(prefix.length);
  const image = Buffer.from(encoded, 'base64');
  if (image.toString('base64') !== encoded || image.length < 64) bad();
  if (image.readUInt16BE(0) !== 0xffd8 || image.readUInt16BE(image.length - 2) !== 0xffd9) bad();

  // Rebuild with a minimal JFIF header. Discard EXIF, embedded thumbnails,
  // comments, application-specific metadata and color profiles.
  const chunks = [jfif];
  const quant = new Set();
  const tables = new Map();
  let frame, restart = 0, offset = 2;
  for (let count = 0; count < 64 && offset + 4 < image.length; count++) {
    const start = offset;
    if (image[offset++] !== 0xff) bad();
    const marker = image[offset++];
    const size = image.readUInt16BE(offset);
    if (size < 3 || offset + size > image.length - 2) bad();
    const segment = image.subarray(offset + 2, offset + size);
    offset += size;
    if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe) continue;
    chunks.push(image.subarray(start, offset));
    if (marker === 0xdb) {
      if (segment.length % 65) bad();
      for (let pos = 0; pos < segment.length; pos += 65) {
        if (segment[pos] > 3 || segment.subarray(pos + 1, pos + 65).includes(0)) bad();
        quant.add(segment[pos]);
      }
    } else if (marker === 0xc0 && !frame) {
      frame = readFrame(segment);
    } else if (marker === 0xc4) {
      readHuffmanTables(segment, tables);
    } else if (marker === 0xdd && segment.length === 2) {
      restart = segment.readUInt16BE(0);
    } else if (marker === 0xda && frame) {
      const blocks = scanOrder(segment, frame, quant, tables);
      validateScan(image, offset, frame.mcus, blocks, restart);
      chunks.push(image.subarray(offset));
      const jpeg = Buffer.concat(chunks);
      if (jpeg.length > maxBytes) large();
      return { jpeg, width: frame.width, height: frame.height };
    } else {
      bad();
    }
  }
  bad();
}

function readFrame(segment) {
  const n = segment[5];
  if (segment[0] !== 8 || (n !== 1 && n !== 3) || segment.length !== 6 + 3 * n) bad();
  const height = segment.readUInt16BE(1);
  const width = segment.readUInt16BE(3);
  if (width < 180 || height < 240 || width > 1440 || height > 2560 || height <= width) {
    bad('Choose a portrait cover 180–1440 pixels wide and 240–2560 pixels tall.');
  }

  const components = new Map();
  let maxH = 1, maxV = 1;
  for (let pos = 6; pos < segment.length; pos += 3) {
    const id = segment[pos];
    const h = segment[pos + 1] >> 4;
    const v = segment[pos + 1] & 15;
    if (components.has(id) || !h || !v || h > 4 || v > 4 || (n === 1 && h * v !== 1)) bad();
    components.set(id, { count: h * v, quant: segment[pos + 2] });
    maxH = Math.max(maxH, h);
    maxV = Math.max(maxV, v);
  }
  const mcus = Math.ceil(width / (8 * maxH)) * Math.ceil(height / (8 * maxV));
  return { width, height, components, mcus };
}

function readHuffmanTables(segment, tables) {
  let pos = 0;
  while (pos < segment.length) {
    if (pos + 17 > segment.length) bad();
    const id = segment[pos++];
    if ((id & 15) > 3 || id > 0x13) bad();
    let code = 0, total = 0;
    const rows = [];
    const start = pos + 16;
    for (let bits = 1; bits <= 16; bits++) {
      const count = segment[pos++];
      if (code + count >= (1 << bits)) bad();
      rows.push({ code, values: segment.subarray(start + total, start + total + count) });
      code = (code + count) << 1;
      total += count;
    }
    if (!total || total > 256 || pos + total > segment.length) bad();
    for (const symbol of segment.subarray(pos, pos + total)) {
      if (id < 16) {
        if (symbol > 11) bad();
      } else if ((symbol & 15) > 10 || (!(symbol & 15) && symbol !== 0 && symbol !== 0xf0)) {
        bad();
      }
    }
    tables.set(id, rows);
    pos += total;
  }
}

// Build only tables referenced by the scan. Each entry packs the number
// of coefficient positions to advance and the complete bit length (including
// amplitude bits). Zero advance denotes the end-of-block symbol.
function lookupTable(rows, isAC) {
  const lookup = new Uint16Array(65536);
  for (let i = 0; i < rows.length; i++) {
    const { code, values } = rows[i];
    const bits = i + 1;
    const span = 1 << (16 - bits);
    for (let j = 0; j < values.length; j++) {
      const symbol = values[j];
      const advance = isAC && !symbol ? 0 : 1 + (symbol >> 4);
      const length = bits + (symbol & 15);
      const start = (code + j) * span;
      lookup.fill((advance << 5) | length, start, start + span);
    }
  }
  return lookup;
}

function scanOrder(segment, frame, quant, tables) {
  const n = segment[0];
  if (n !== frame.components.size || segment.length !== 4 + 2 * n ||
      segment.at(-3) !== 0 || segment.at(-2) !== 63 || segment.at(-1) !== 0) bad();
  const lookup = new Map();
  function table(id) {
    if (!tables.has(id)) bad();
    if (!lookup.has(id)) lookup.set(id, lookupTable(tables.get(id), id >= 16));
    return lookup.get(id);
  }
  const blocks = [];
  const used = new Set();
  for (let i = 0; i < n; i++) {
    const id = segment[1 + i * 2];
    const component = frame.components.get(id);
    const selectors = segment[2 + i * 2];
    const dc = table(selectors >> 4);
    const ac = table(0x10 | (selectors & 15));
    if (!component || used.has(id) || !quant.has(component.quant)) bad();
    used.add(id);
    for (let j = 0; j < component.count; j++) blocks.push({ dc, ac });
  }
  if (blocks.length > 10) bad();
  return blocks;
}

// Walk every coded block, checking byte stuffing, run lengths and restart
// markers. A scan (or restart interval) never needs more than the bounded
// compressed input size, independent of the image's pixel dimensions.
function validateScan(image, offset, count, blocks, restart) {
  const end = image.length - 2;
  const data = new Uint8Array(end - offset + 2);
  const stride = restart || count;
  let rst = 0;
  for (let first = 0; first < count; first += stride) {
    if (first && (image[offset++] !== 0xff || image[offset++] !== 0xd0 + (rst++ % 8))) bad();
    let length = 0;
    while (offset < end) {
      const byte = image[offset];
      if (byte === 0xff && image[offset + 1] !== 0) break;
      offset += byte === 0xff ? 2 : 1;
      data[length++] = byte;
    }
    // Two sentinel bytes make the 16-bit lookahead at the end safe.
    // A decoded symbol still has to fit entirely inside the actual data.
    data[length] = data[length + 1] = 0;
    const limit = length * 8;
    const stop = Math.min(first + stride, count);
    let bit = 0;
    for (let mcu = first; mcu < stop; mcu++) {
      for (let i = 0; i < blocks.length; i++) {
        const { dc, ac } = blocks[i];
        let coefficient = 0;
        while (coefficient < 64) {
          if (bit >= limit) bad();
          const pos = bit >>> 3;
          const word = (data[pos] << 16) | (data[pos + 1] << 8) | data[pos + 2];
          const code = (word >>> (8 - (bit & 7))) & 65535;
          const entry = (coefficient === 0 ? dc : ac)[code];
          bit += entry & 31;
          if (!entry || bit > limit) bad();
          const advance = entry >> 5;
          if (!advance) break;
          coefficient += advance;
          if (coefficient > 64) bad();
        }
      }
    }
    const padding = limit - bit;
    if (padding > 7) bad();
    const mask = (1 << padding) - 1;
    if ((data[length - 1] & mask) !== mask) bad();
  }
  if (offset !== end) bad();
}
