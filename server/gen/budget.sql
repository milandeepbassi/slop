CREATE TABLE IF NOT EXISTS generation_budget (
  seq INTEGER PRIMARY KEY,
  job_id TEXT NOT NULL UNIQUE,
  started_ms INTEGER NOT NULL CHECK (started_ms >= 0),
  reserved_micros INTEGER NOT NULL CHECK (reserved_micros > 0),
  outcome TEXT NOT NULL DEFAULT 'held' CHECK (outcome IN ('held', 'success', 'failed', 'expired')),
  finished_ms INTEGER,
  charged_micros INTEGER,
  day_used INTEGER NOT NULL CHECK (day_used >= 0),
  month_used INTEGER NOT NULL CHECK (month_used >= day_used),
  day_games INTEGER NOT NULL CHECK (day_games >= 0),
  month_games INTEGER NOT NULL CHECK (month_games >= day_games),
  total_games INTEGER NOT NULL CHECK (total_games >= month_games),
  day_failures INTEGER NOT NULL CHECK (day_failures >= 0),
  month_failures INTEGER NOT NULL CHECK (month_failures >= day_failures),
  total_failures INTEGER NOT NULL CHECK (total_failures >= month_failures),
  CHECK (
    (outcome = 'held' AND finished_ms IS NULL AND charged_micros IS NULL AND day_used >= reserved_micros)
    OR (outcome <> 'held' AND finished_ms IS NOT NULL AND finished_ms >= started_ms
        AND charged_micros IS NOT NULL AND charged_micros BETWEEN 0 AND reserved_micros
        AND charged_micros <= day_used)
  )
) STRICT;

CREATE INDEX IF NOT EXISTS generation_holds ON generation_budget(seq) WHERE outcome = 'held';

CREATE TABLE IF NOT EXISTS generation_players (
  job_id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  kind TEXT NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS generation_by_player ON generation_players(username);

CREATE TABLE IF NOT EXISTS generation_activity (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  last_play_ms INTEGER NOT NULL
) STRICT;
