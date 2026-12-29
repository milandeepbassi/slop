-- Keep game identity stable across seed catalog edits and moderation decisions.
CREATE TABLE IF NOT EXISTS games (
  id            TEXT PRIMARY KEY,
  source        TEXT NOT NULL CHECK(source IN ('seed','community')),
  seed_rank     INTEGER,
  status        TEXT NOT NULL CHECK(status IN ('pending','approved','rejected','hidden')),
  title         TEXT NOT NULL,
  creator       TEXT NOT NULL,
  description   TEXT NOT NULL,
  controls      TEXT NOT NULL,
  category      TEXT NOT NULL,
  url           TEXT NOT NULL,
  color         TEXT NOT NULL,
  extra_json    TEXT NOT NULL DEFAULT '{}',
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  published_at  TEXT,
  like_count    INTEGER NOT NULL DEFAULT 0 CHECK(like_count >= 0),
  dislike_count INTEGER NOT NULL DEFAULT 0 CHECK(dislike_count >= 0),
  comment_count INTEGER NOT NULL DEFAULT 0 CHECK(comment_count >= 0),
  play_count    INTEGER NOT NULL DEFAULT 0 CHECK(play_count >= 0)
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS unique_active_url ON games(url) WHERE status != 'rejected';
CREATE INDEX IF NOT EXISTS queue_order ON games(source, created_at DESC);

-- Never include the image payload in games, receipts or moderator queues.
CREATE TABLE IF NOT EXISTS covers (
  game_id       TEXT PRIMARY KEY REFERENCES games(id),
  jpeg          BLOB NOT NULL CHECK(length(jpeg) BETWEEN 64 AND 307200),
  width         INTEGER NOT NULL CHECK(width BETWEEN 180 AND 1440),
  height        INTEGER NOT NULL CHECK(height BETWEEN 240 AND 2560 AND height > width),
  etag          TEXT NOT NULL
) STRICT;

-- Never join this table into queries for the public feed or single-game API.
CREATE TABLE IF NOT EXISTS reviews (
  game_id       TEXT PRIMARY KEY REFERENCES games(id),
  contact       TEXT NOT NULL,
  receipt_hash  TEXT NOT NULL UNIQUE,
  rights_at     TEXT NOT NULL,
  note          TEXT NOT NULL DEFAULT ''
) STRICT;

CREATE TABLE IF NOT EXISTS browser_states (
  game_id       TEXT NOT NULL REFERENCES games(id),
  browser_hash  TEXT NOT NULL,
  liked         INTEGER NOT NULL CHECK(liked IN (0,1)),
  disliked      INTEGER NOT NULL DEFAULT 0 CHECK(disliked IN (0,1) AND liked + disliked <= 1),
  saved         INTEGER NOT NULL CHECK(saved IN (0,1)),
  PRIMARY KEY (game_id, browser_hash)
) STRICT, WITHOUT ROWID;

-- One anonymous fingerprint per (browser, game, session), no IPs or raw tokens.
CREATE TABLE IF NOT EXISTS plays (
  game_id       TEXT NOT NULL REFERENCES games(id),
  fingerprint   TEXT NOT NULL,
  PRIMARY KEY (game_id, fingerprint)
) STRICT, WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS reports (
  id            TEXT PRIMARY KEY,
  game_id       TEXT NOT NULL REFERENCES games(id),
  browser_hash  TEXT NOT NULL,
  reason        TEXT NOT NULL,
  details       TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  resolved_at   TEXT
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS one_open_report
  ON reports(game_id, browser_hash, reason) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS open_reports ON reports(created_at DESC) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS reporter_history ON reports(game_id, browser_hash);
-- Generated runs have no games row. Keep the original report foreign key
-- intact and store only the run ID when somebody reports it.
CREATE TABLE IF NOT EXISTS mix_reports (
  id            TEXT PRIMARY KEY,
  game_id       TEXT NOT NULL,
  browser_hash  TEXT NOT NULL,
  reason        TEXT NOT NULL,
  details       TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  resolved_at   TEXT
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS one_open_mix_report
  ON mix_reports(game_id, browser_hash, reason) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS open_mix_reports ON mix_reports(created_at DESC) WHERE resolved_at IS NULL;

-- Generated rounds have no catalog row. Reads never materialize a round.
CREATE TABLE IF NOT EXISTS mix_states (
  browser_hash TEXT NOT NULL,
  game_id TEXT NOT NULL,
  liked INTEGER NOT NULL CHECK(liked IN (0,1)),
  disliked INTEGER NOT NULL CHECK(disliked IN (0,1) AND liked + disliked <= 1),
  saved INTEGER NOT NULL CHECK(saved IN (0,1)),
  PRIMARY KEY(browser_hash,game_id)
) STRICT, WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS mix_totals (
  game_id TEXT PRIMARY KEY,
  like_count INTEGER NOT NULL DEFAULT 0 CHECK(like_count >= 0),
  dislike_count INTEGER NOT NULL DEFAULT 0 CHECK(dislike_count >= 0),
  comment_count INTEGER NOT NULL DEFAULT 0 CHECK(comment_count >= 0)
) STRICT, WITHOUT ROWID;

-- Threads can belong to a bundled, generated or submitted game. Owner
-- identities are scoped to one game. A removed comment loses its reports.
CREATE TABLE IF NOT EXISTS game_comments (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  title TEXT NOT NULL,
  owner_key TEXT NOT NULL,
  author TEXT NOT NULL,
  text TEXT NOT NULL CHECK(length(text) BETWEEN 1 AND 280),
  body_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  reported_at TEXT,
  report_token TEXT,
  CHECK((reported_at IS NULL) = (report_token IS NULL))
) STRICT;
CREATE INDEX IF NOT EXISTS thread_page ON game_comments(game_id,created_at DESC,id DESC) WHERE reported_at IS NULL;
CREATE INDEX IF NOT EXISTS recent_comment ON game_comments(owner_key,body_key,created_at DESC);
CREATE INDEX IF NOT EXISTS flagged_comments ON game_comments(reported_at DESC) WHERE reported_at IS NOT NULL;
CREATE TABLE IF NOT EXISTS comment_reports (
  comment_id TEXT NOT NULL REFERENCES game_comments(id) ON DELETE CASCADE,
  reporter_key TEXT NOT NULL,
  PRIMARY KEY(comment_id,reporter_key)
) STRICT, WITHOUT ROWID;
PRAGMA user_version = 5;
