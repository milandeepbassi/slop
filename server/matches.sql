-- The invitation is a lookup key. Only the browser that owns a seat can play it.
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY CHECK (length(id) = 32 AND id NOT GLOB '*[^a-f0-9]*'),
  game_id TEXT NOT NULL CHECK (length(game_id) BETWEEN 1 AND 80 AND game_id NOT GLOB '*[^a-zA-Z0-9_-]*'),
  host_hash TEXT NOT NULL CHECK (length(host_hash) = 64 AND host_hash NOT GLOB '*[^a-f0-9]*'),
  guest_hash TEXT CHECK (length(guest_hash) = 64 AND guest_hash NOT GLOB '*[^a-f0-9]*' AND guest_hash <> host_hash),
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision BETWEEN 0 AND 9007199254740991),
  turn INTEGER NOT NULL CHECK (turn IN (0, 1, 2)),
  winner INTEGER CHECK (winner IN (0, 1, 2)),
  state_json TEXT NOT NULL CHECK (
    length(CAST(state_json AS BLOB)) < 8192 AND json_valid(state_json) AND json_type(state_json) = 'object'
  ),
  updated_ms INTEGER NOT NULL CHECK (updated_ms >= 0),
  CHECK ((turn = 0) = (winner IS NOT NULL))
) STRICT;

CREATE INDEX IF NOT EXISTS matches_by_activity ON matches(updated_ms);
