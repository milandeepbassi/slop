CREATE TABLE IF NOT EXISTS profiles (
  username TEXT PRIMARY KEY CHECK (
    length(username) BETWEEN 3 AND 20 AND username NOT GLOB '*[^a-z0-9_]*' AND username GLOB '*[a-z0-9]*'
  ),
  profile_key TEXT NOT NULL UNIQUE CHECK (length(profile_key) = 64),
  code_hash TEXT NOT NULL CHECK (length(code_hash) = 64),
  created_ms INTEGER NOT NULL,
  rotated_ms INTEGER NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS profile_sessions (
  session_hash TEXT PRIMARY KEY CHECK (length(session_hash) = 64),
  profile_key TEXT NOT NULL REFERENCES profiles(profile_key) ON DELETE CASCADE,
  created_ms INTEGER NOT NULL,
  expires_ms INTEGER NOT NULL CHECK (expires_ms > created_ms)
) STRICT;
CREATE INDEX IF NOT EXISTS sessions_by_profile ON profile_sessions(profile_key);
CREATE INDEX IF NOT EXISTS profile_expiry ON profile_sessions(expires_ms);

CREATE TABLE IF NOT EXISTS game_owners (
  game_id TEXT PRIMARY KEY,
  username TEXT NOT NULL REFERENCES profiles(username)
) STRICT;
CREATE INDEX IF NOT EXISTS games_by_owner ON game_owners(username,game_id);
