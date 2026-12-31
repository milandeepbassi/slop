import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { ApiError, checkReview, duplicateTitle, fields, gameURL, generatedMetadata, generatedRecord,
  isGeneratedId, mixTitle, publishedGenerated, quarantineNote, titleKey } from './validation.mjs';
import { commentStore, flaggedComments, mixState, mixThread, reactions } from './community.mjs';
import { followSchema } from './follows.mjs';
import { insightSchema } from './insights.mjs';
import { scoreSchema } from './scores.mjs';
import { mixGame } from '../mix/index.mjs';

const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
const budgetSchema = new URL('./gen/budget.sql', import.meta.url);
const profileSchema = readFileSync(new URL('./profiles.sql', import.meta.url), 'utf8');
const matchSchema = readFileSync(new URL('./matches.sql', import.meta.url), 'utf8');
const now = () => new Date().toISOString();
const unavailable = () => new ApiError(404, 'NOT_FOUND', 'Game not found.');
const duplicate = () => new ApiError(409, 'DUPLICATE_URL', 'This game URL is already listed or awaiting review.');
const colors = ['#9ae778', '#fc957b', '#94b2ff', '#fbc761', '#c998f6', '#67e5cb'];

export const randomToken = () => randomBytes(32).toString('base64url');
export const digest = input => createHash('sha256').update(input).digest('hex');

const coverFlag = 'EXISTS(SELECT 1 FROM covers c WHERE c.game_id=g.id) AS has_cover';
const publicQuery = `
  SELECT g.*, s.liked, s.disliked, s.saved, o.username AS verified_owner, ${coverFlag}
  FROM games g
  LEFT JOIN game_owners o ON o.game_id = g.id
  LEFT JOIN browser_states s ON s.game_id = g.id AND s.browser_hash = ?
  WHERE g.status = 'approved' AND (g.source = 'community' OR g.seed_rank IS NOT NULL)`;

function metadata(row) {
  return {
    id: row.id, title: row.title, creator: row.creator, description: row.description,
    ...(row.verified_owner && {owner:row.verified_owner,creator:'@'+row.verified_owner}),
    controls: row.controls, category: row.category, url: row.url, createdAt: row.created_at,
  };
}

function game(row) {
  if (!row) throw unavailable();
  if (isGeneratedId(row.id)) return { ...generatedMetadata(row), ...reactions(row, row) };
  return {
    ...JSON.parse(row.extra_json),
    ...metadata(row),
    ...(row.has_cover && { art: `/api/games/${row.id}/cover` }),
    source: row.source, color: row.color,
    ...reactions(row, row),
  };
}

function submission(row) {
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'Submission not found.');
  return { ...(generatedMetadata(row) || metadata(row)), status: row.status,
    updatedAt: row.updated_at, note: row.note, hasCover: !!row.has_cover };
}

function validateCatalog(catalog) {
  if (!Array.isArray(catalog)) throw new Error('catalog.json must contain a game array.');
  const seen = new Set();
  return catalog.map(entry => {
    const { id, url, color } = entry;
    if (typeof id !== 'string' || !/^[\w-]{1,80}$/.test(id) || seen.has(id) || isGeneratedId(id)) {
      throw new Error('Each seed game needs a unique alphanumeric, underscore or hyphen ID.');
    }
    seen.add(id);
    if (url !== `/games/${id}/index.html`) throw new Error('Invalid local game URL for ' + id);
    const extra = { ...entry };
    const main = fields(entry);
    for (const key of [...Object.keys(main), 'id', 'url', 'color', 'contact', 'receipt', 'rights', 'status', 'note']) {
      delete extra[key];
    }
    return { ...main, id, url, color: color || colors[0], extra: JSON.stringify(extra) };
  });
}

// Share a small database interface across the server modules. Statement
// binding is immutable. Synchronous batch execution holds one SQLite write
// transaction, including any conditional writes and their RETURNING rows.
function generationDatabase(db, write) {
  const totals = db.prepare('SELECT total_changes() AS n, last_insert_rowid() AS last');
  const bound = new WeakMap();
  function execute(prepared) {
    const { statement, values } = bound.get(prepared);
    const before = totals.get().n;
    const results = statement.all(...values).map(row => ({ ...row }));
    const { n, last } = totals.get();
    return { success: true, results, meta: { changes: n - before, last_row_id: last } };
  }
  function prepare(statement, values = []) {
    const prepared = {
      bind: (...args) => prepare(statement, args),
      async first(column) {
        const row = statement.get(...values);
        if (!row) return null;
        if (column === undefined) return { ...row };
        if (!Object.hasOwn(row, column)) throw new Error('Unknown result column.');
        return row[column];
      },
      async all() { return execute(prepared); },
      async run() { return execute(prepared); },
    };
    bound.set(prepared, { statement, values });
    return prepared;
  }
  return {
    prepare: query => prepare(db.prepare(query)),
    async batch(statements) { return write(() => statements.map(execute)); },
  };
}

export function openStore(file, catalog) {
  const seeds = validateCatalog(catalog);
  const seedTitles = new Set(seeds.map(seed => titleKey(seed.title)));
  const db = new DatabaseSync(file);
  const queries = new Map();
  function sql(statement) {
    if (!queries.has(statement)) queries.set(statement, db.prepare(statement));
    return queries.get(statement);
  }
  // All writes are synchronous and commit counts and deduplication rows together.
  function write(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  try {
    db.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
    const version = sql('PRAGMA user_version').get().user_version;
    if (version > 5) throw new Error('Unsupported newer database schema.');
    write(() => {
      if (version === 1) {
        db.exec(`ALTER TABLE games ADD COLUMN published_at TEXT;
          UPDATE games SET published_at = updated_at WHERE source='community' AND status='approved';`);
      }
      db.exec(schema);
      db.exec(profileSchema);
      db.exec(matchSchema);
      for (const statement of [...scoreSchema, ...followSchema, ...insightSchema]) db.exec(statement);
      if (existsSync(budgetSchema)) db.exec(readFileSync(budgetSchema, 'utf8'));
      if (version > 0 && version < 5) {
        const has = (table, column) => sql('PRAGMA table_info(' + table + ')').all().some(c => c.name === column);
        if (!has('browser_states', 'disliked')) {
          db.exec(`ALTER TABLE browser_states ADD COLUMN disliked INTEGER NOT NULL DEFAULT 0
            CHECK(disliked IN (0,1) AND liked + disliked <= 1)`);
        }
        for (const name of ['dislike_count', 'comment_count']) {
          if (!has('games', name)) db.exec(`ALTER TABLE games ADD COLUMN ${name} INTEGER NOT NULL DEFAULT 0 CHECK(${name}>=0)`);
        }
      }
      db.exec("UPDATE games SET seed_rank = NULL WHERE source = 'seed'");
      const seed = sql(`
        INSERT INTO games (id, source, seed_rank, status, title, creator, description, controls,
                           category, url, color, extra_json, created_at, updated_at)
        VALUES (?, 'seed', ?, 'approved', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET seed_rank=excluded.seed_rank, title=excluded.title,
          creator=excluded.creator, description=excluded.description, controls=excluded.controls,
          category=excluded.category, url=excluded.url, color=excluded.color, extra_json=excluded.extra_json
        WHERE games.source='seed'`);
      const started = now();
      seeds.forEach((s, i) => {
        const row = seed.run(s.id, i, s.title, s.creator, s.description, s.controls,
          s.category, s.url, s.color, s.extra, started, started);
        if (!row.changes) throw new Error('Community game ID collision with ' + s.id);
      });
    });
  } catch (error) {
    db.close();
    throw error;
  }

  function getGame(id, browser = null) {
    const mix = mixGame(id);
    if (mix) {
      const row = sql(mixState).get(id, browser);
      return { ...mix, ...reactions(row, row) };
    }
    return game(sql(publicQuery + ' AND g.id = ?').get(browser, id));
  }

  function checkURL(url, except = '') {
    if (sql("SELECT 1 FROM games WHERE url = ? AND status != 'rejected' AND id != ?").get(url, except)) {
      throw duplicate();
    }
  }

  function byId(id) {
    return sql(`SELECT g.*, r.note, o.username AS verified_owner, ${coverFlag} FROM games g
      JOIN reviews r ON r.game_id=g.id LEFT JOIN game_owners o ON o.game_id=g.id WHERE g.id = ?`).get(id);
  }

  return {
    close: () => db.close(),
    generationDb: generationDatabase(db, write),
    publishGenerated(meta, commit) {
      const record = generatedRecord(meta);
      const { id, title, creator, description, controls, category, url, color } = record;
      const normalized = titleKey(title);
      // The system has no creator receipt. Reserve its unique slot for an
      // indexed title key that can never match a submitted receipt's digest.
      const marker = 'ai:' + digest(normalized);
      const time = now();
      const conflict = [`?=1 OR EXISTS (SELECT 1 FROM reviews WHERE receipt_hash=?)
        OR EXISTS (SELECT 1 FROM games WHERE id=?)
        OR EXISTS (SELECT 1 FROM games WHERE id GLOB 'g-*' AND status='approved' AND title=? COLLATE NOCASE)`,
      Number(seedTitles.has(normalized)), marker, id, title];
      const game = [`INSERT INTO games (id, source, status, title, creator, description, controls, category, url, color,
        created_at, updated_at, published_at) SELECT ?, 'community', 'approved', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?`,
      id, title, creator, description, controls, category, url, color, time, time, time];
      const review = ["INSERT INTO reviews(game_id, contact, receipt_hash, rights_at) SELECT ?, '', ?, ?", id, marker, time];
      // A metered job must commit both rows in the same transaction as its
      // lease and charge. Direct, idempotent imports have no budget job.
      if (commit) return commit({ id, conflict, game, review });
      return write(() => {
        const previous = byId(id);
        if (previous) return publishedGenerated(previous, record);
        if (sql('SELECT 1 WHERE ' + conflict[0]).get(...conflict.slice(1))) throw duplicateTitle();
        sql(game[0]).run(...game.slice(1));
        sql(review[0]).run(...review.slice(1));
        return publishedGenerated(byId(id), record);
      });
    },
    generated(id) {
      if (!isGeneratedId(id)) return null;
      return generatedMetadata(sql(publicQuery + " AND g.source='community' AND g.id=?").get(null, id));
    },
    ...commentStore(statements => write(() =>
      statements.map(([statement, ...values]) => sql(statement).all(...values))), id => {
      const mix = mixGame(id);
      if (mix) return mixThread(id, mix.title);
      return {
        lookup: [`SELECT title,comment_count FROM games WHERE id=? AND status='approved'
          AND (source='community' OR seed_rank IS NOT NULL)`, id],
        adjust: (delta, [guard, ...args]) => [
          `UPDATE games SET comment_count=comment_count+? WHERE id=? AND ${guard}`, delta, id, ...args],
      };
    }),
    games(browser = null, compact = false, username = null) {
      // Most games have no activity yet. Their metadata is served once in a
      // cacheable catalog. Send overrides only when there is something to show.
      const active = compact ? ` AND (g.id NOT GLOB 'fest-*' OR s.game_id IS NOT NULL OR
        g.like_count>0 OR g.dislike_count>0 OR g.comment_count>0 OR g.play_count>0)` : '';
      return sql(publicQuery + active + `
        AND (g.source='seed' OR g.id NOT GLOB 'ai-*' OR o.username=? OR s.saved=1 OR s.liked=1 OR g.id IN (
          SELECT id FROM games WHERE status='approved' AND source='community' AND id GLOB 'ai-*'
          ORDER BY published_at DESC, rowid DESC LIMIT 48
        ))
          ORDER BY g.source, g.published_at DESC, g.seed_rank, g.rowid DESC`).all(browser, username)
        .map(row => compact && row.id.startsWith('fest-') ? {id:row.id,...reactions(row,row)} : game(row));
    },
    getGame,
    preview(id) {
      const row = sql(publicQuery + ' AND g.id = ?').get(null, id);
      if (!row) return null;
      const dimensions = row.has_cover && sql('SELECT width, height FROM covers WHERE game_id = ?').get(id);
      return { ...game(row), ...(dimensions && { dimensions }) };
    },
    cover(id, admin = false) {
      const row = sql(`SELECT c.jpeg, c.etag FROM covers c JOIN games g ON g.id=c.game_id
        WHERE c.game_id=? AND (g.status='approved' OR ?=1)`).get(id, Number(admin));
      if (!row) throw new ApiError(404, 'NOT_FOUND', 'Cover not found.');
      return row;
    },
    state(id, browser, patch) {
      return write(() => {
        const previous = getGame(id, browser);
        const mix = previous.source === 'mix';
        const table = mix ? 'mix_states' : 'browser_states';
        const vote = patch.vote ?? previous.vote;
        const liked = Number(vote === 1);
        const disliked = Number(vote === -1);
        const saved = Number(patch.saved ?? previous.saved);
        if (vote === previous.vote && saved === Number(previous.saved)) return previous;
        if (vote || saved) {
          sql(`INSERT INTO ${table} (game_id,browser_hash,liked,disliked,saved) VALUES (?,?,?,?,?)
            ON CONFLICT(game_id,browser_hash) DO UPDATE SET liked=excluded.liked,
              disliked=excluded.disliked,saved=excluded.saved`)
            .run(id, browser, liked, disliked, saved);
        } else {
          sql(`DELETE FROM ${table} WHERE game_id=? AND browser_hash=?`).run(id, browser);
        }
        if (vote !== previous.vote) {
          const up = liked - Number(previous.vote === 1);
          const down = disliked - Number(previous.vote === -1);
          if (mix) {
            sql(`INSERT INTO mix_totals(game_id,like_count,dislike_count) VALUES (?,?,?)
              ON CONFLICT(game_id) DO UPDATE SET like_count=like_count+?,dislike_count=dislike_count+?`)
              .run(id, liked, disliked, up, down);
          } else {
            sql('UPDATE games SET like_count=like_count+?,dislike_count=dislike_count+? WHERE id=?').run(up, down, id);
          }
        }
        return getGame(id, browser);
      });
    },
    play(id, browser, sessionId, receipt = {}) {
      if (mixTitle(id)) throw unavailable();
      return write(() => {
        getGame(id, browser);
        const key = digest(`${id}:${browser}:${sessionId}`);
        const event = sql('INSERT OR IGNORE INTO plays (game_id, fingerprint) VALUES (?,?)').run(id, key);
        if (event.changes) sql('UPDATE games SET play_count = play_count + 1 WHERE id = ?').run(id);
        receipt.fresh = !!event.changes;
        return getGame(id, browser);
      });
    },
    report(id, browser, data, chargeCommunity = () => {}) {
      return write(() => {
        const table = mixTitle(id) ? 'mix_reports' : 'reports';
        const current = table === 'reports' && sql('SELECT source, status, seed_rank, updated_at FROM games WHERE id=?').get(id);
        const community = current?.source === 'community';
        // A previous reporter cannot take the game offline again, even by
        // changing reason after the owner resolved the report or restored it.
        if (community && sql('SELECT 1 FROM reports WHERE game_id=? AND browser_hash=? LIMIT 1').get(id, browser)) {
          return false;
        }
        if (table === 'reports' && (current?.status !== 'approved' || (!community && current.seed_rank === null))) {
          throw unavailable();
        }
        if (community) chargeCommunity();
        const created = community ? new Date(Math.max(Date.now(), Date.parse(current.updated_at) + 1)).toISOString() : now();
        sql(`INSERT INTO ${table} (id, game_id, browser_hash, reason, details, created_at)
          VALUES (?,?,?,?,?,?) ON CONFLICT(game_id, browser_hash, reason) WHERE resolved_at IS NULL DO NOTHING`)
          .run(randomBytes(12).toString('hex'), id, browser, data.reason, data.details, created);
        if (!community) return false;
        sql("UPDATE games SET status='hidden', updated_at=? WHERE id=?").run(created, id);
        sql('UPDATE reviews SET note=? WHERE game_id=?').run(quarantineNote, id);
        return true;
      });
    },
    submit(data, cover = null, username = null) {
      return write(() => {
        gameURL(data.url);
        checkURL(data.url);
        const id = 'g-' + randomBytes(10).toString('hex');
        const receipt = randomToken();
        const time = now();
        const color = colors[Number.parseInt(id.slice(-2), 16) % colors.length];
        sql(`INSERT INTO games (id, source, status, title, creator, description, controls,
          category, url, color, created_at, updated_at)
          VALUES (?, 'community', 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(id, data.title, data.creator, data.description, data.controls,
            data.category, data.url, color, time, time);
        sql('INSERT INTO reviews (game_id, contact, receipt_hash, rights_at) VALUES (?,?,?,?)')
          .run(id, data.contact, digest(receipt), time);
        if (username) sql('INSERT INTO game_owners(game_id,username) VALUES (?,?)').run(id,username);
        if (cover) {
          sql('INSERT INTO covers (game_id, jpeg, width, height, etag) VALUES (?,?,?,?,?)')
            .run(id, cover.jpeg, cover.width, cover.height, digest(cover.jpeg));
        }
        return { receipt, submission: submission(byId(id)) };
      });
    },
    status(receipt) {
      return submission(sql(`SELECT g.*, r.note, o.username AS verified_owner, ${coverFlag} FROM games g JOIN reviews r ON r.game_id=g.id
        LEFT JOIN game_owners o ON o.game_id=g.id
        WHERE r.receipt_hash = ?`).get(digest(receipt)));
    },
    queue() {
      const submissions = sql(`SELECT g.*, r.note, r.contact, ${coverFlag} FROM games g JOIN reviews r ON r.game_id=g.id
        ORDER BY g.created_at DESC, g.rowid DESC`).all().map(row => ({
          ...submission(row), contact: row.contact, playCount: row.play_count, likeCount: row.like_count,
        }));
      const reports = sql(`SELECT r.id, r.game_id AS gameId, g.title, r.reason, r.details, r.created_at AS createdAt
        FROM reports r JOIN games g ON g.id=r.game_id
        WHERE r.resolved_at IS NULL
        UNION ALL
        SELECT id, game_id AS gameId, 'Slop Mix • ' || game_id AS title, reason, details, created_at AS createdAt
        FROM mix_reports WHERE resolved_at IS NULL ORDER BY createdAt DESC`).all();
      return { submissions, reports, comments: sql(flaggedComments).all() };
    },
    moderate(id, { status, note, expectedUpdatedAt }, appHostname) {
      return write(() => {
        const row = byId(id);
        const previous = submission(row);
        checkReview(previous.status, previous.updatedAt, status, expectedUpdatedAt);
        if (status !== 'rejected') checkURL(row.url, id);
        if (status === 'approved' && previous.source !== 'ai') gameURL(row.url, appHostname);
        const updated = new Date(Math.max(Date.now(), Date.parse(previous.updatedAt) + 1)).toISOString();
        // Editing a note must not move an already approved game to the top.
        const published = status === 'approved' && previous.status !== 'approved' ? updated : null;
        sql('UPDATE games SET status=?, updated_at=?, published_at=COALESCE(?, published_at) WHERE id=?')
          .run(status, updated, published, id);
        sql('UPDATE reviews SET note=? WHERE game_id=?').run(note, id);
        return submission(byId(id));
      });
    },
    resolveReport(id) {
      for (const table of ['reports', 'mix_reports']) {
        const result = sql(`UPDATE ${table} SET resolved_at=COALESCE(resolved_at,?) WHERE id=?`).run(now(), id);
        if (result.changes) return;
      }
      throw new ApiError(404, 'NOT_FOUND', 'Report not found.');
    },
  };
}
