export const schema = `

CREATE TABLE IF NOT EXISTS campaigns (
  id                TEXT PRIMARY KEY,
  module_id         TEXT NOT NULL,          
  name              TEXT NOT NULL,
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL,
  rng_seed          INTEGER NOT NULL,
  rng_counter       INTEGER NOT NULL,
  current_turn      INTEGER NOT NULL DEFAULT 0,
  world_day         INTEGER NOT NULL DEFAULT 1,
  world_minute      INTEGER NOT NULL DEFAULT 480, 
  state_json        TEXT NOT NULL,          
  realism_json      TEXT NOT NULL           
);


CREATE TABLE IF NOT EXISTS characters (
  id                TEXT PRIMARY KEY,
  campaign_id       TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  name              TEXT NOT NULL,
  is_protagonist    INTEGER NOT NULL DEFAULT 0,
  sheet_json        TEXT NOT NULL
);


CREATE TABLE IF NOT EXISTS narrative_turns (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id       TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  turn_number       INTEGER NOT NULL,
  role              TEXT NOT NULL,          
  actor_name        TEXT,
  content_ru        TEXT NOT NULL,
  payload_json      TEXT,                   
  created_at        TEXT NOT NULL
);


CREATE TABLE IF NOT EXISTS domain_events (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id       TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  turn_number       INTEGER NOT NULL,
  event_type        TEXT NOT NULL,
  summary_ru        TEXT NOT NULL,
  event_json        TEXT NOT NULL,
  created_at        TEXT NOT NULL
);


CREATE TABLE IF NOT EXISTS memory_summaries (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id       TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  scope             TEXT NOT NULL,          
  from_turn         INTEGER NOT NULL,
  to_turn           INTEGER NOT NULL,
  summary_ru        TEXT NOT NULL,
  created_at        TEXT NOT NULL
);


CREATE TABLE IF NOT EXISTS save_snapshots (
  id                TEXT PRIMARY KEY,
  campaign_id       TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  label_ru          TEXT NOT NULL,
  is_auto           INTEGER NOT NULL DEFAULT 1,
  turn_number       INTEGER NOT NULL,
  snapshot_json     TEXT NOT NULL,
  created_at        TEXT NOT NULL
);


CREATE TABLE IF NOT EXISTS app_settings (
  key               TEXT PRIMARY KEY,
  value_json        TEXT NOT NULL,
  updated_at        TEXT NOT NULL
);
`;
