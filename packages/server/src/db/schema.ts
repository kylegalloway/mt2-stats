export const DDL = `
CREATE TABLE IF NOT EXISTS runs (
  id                 TEXT PRIMARY KEY,
  run_type           TEXT NOT NULL DEFAULT 'Class',
  main_class_id           TEXT,
  main_champion_index     INTEGER,   -- 0 or 1, which of the two class champions was chosen
  sub_class_id            TEXT,
  sub_champion_index      INTEGER,
  pyre_character_id       TEXT,
  ascension_level    INTEGER NOT NULL DEFAULT 0,
  victory            INTEGER NOT NULL DEFAULT 0,
  score              INTEGER NOT NULL DEFAULT 0,
  num_battles_won    INTEGER NOT NULL DEFAULT 0,
  num_battles_total  INTEGER NOT NULL DEFAULT 0,
  run_time           REAL,
  save_date          TEXT,
  is_endless         INTEGER NOT NULL DEFAULT 0,
  is_modded          INTEGER NOT NULL DEFAULT 0,
  is_ftue            INTEGER NOT NULL DEFAULT 0,
  raw_json           TEXT NOT NULL,
  ingested_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS run_cards (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id        TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  card_data_id  TEXT NOT NULL,
  purified      INTEGER NOT NULL DEFAULT 0,
  merged_from   TEXT             -- "uuid1,uuid2" sorted, for merged equipment; NULL otherwise
);

CREATE TABLE IF NOT EXISTS run_blessings (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id        TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  relic_data_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS battle_results (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id             TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  loop_index         INTEGER NOT NULL DEFAULT 0,
  battle_index       INTEGER NOT NULL,
  turns_lasted       INTEGER,
  total_turns        INTEGER,
  health_lost        INTEGER NOT NULL DEFAULT 0,
  boss_hp_remaining  REAL NOT NULL DEFAULT 0.0,
  titan_trial        INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS hp_over_time (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id        TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  battle_index  INTEGER NOT NULL,
  hp            INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS gold_over_time (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id        TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  battle_index  INTEGER NOT NULL,
  gold          INTEGER NOT NULL
);

-- Manually-curated UUID → human name mappings.
-- Seed with reference/classes.json on startup; update as new classes are discovered.
CREATE TABLE IF NOT EXISTS reference_classes (
  class_id  TEXT PRIMARY KEY,
  name      TEXT NOT NULL,
  type      TEXT NOT NULL DEFAULT 'class'  -- 'class' | 'pyre'
);

-- Auto-extracted from game assets via scripts/extract-reference.py
CREATE TABLE IF NOT EXISTS reference_cards (
  id            TEXT PRIMARY KEY,  -- cardDataID
  name          TEXT NOT NULL DEFAULT '???',
  description   TEXT NOT NULL DEFAULT '',
  internal_name TEXT NOT NULL DEFAULT '',
  is_starter    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS reference_blessings (
  id            TEXT PRIMARY KEY,  -- relicDataID (CollectableRelicData)
  name          TEXT NOT NULL DEFAULT '???',
  description   TEXT NOT NULL DEFAULT '',
  internal_name TEXT NOT NULL DEFAULT ''
);

-- Auto-detected champion for each (class, champion_index) pair.
-- Populated at server startup from run history by detectChampions().
CREATE TABLE IF NOT EXISTS reference_champions (
  class_id         TEXT    NOT NULL,
  champion_index   INTEGER NOT NULL,
  champion_card_id TEXT    NOT NULL,
  name             TEXT    NOT NULL,
  PRIMARY KEY (class_id, champion_index)
);

-- Per-run covenant and mutator rows (same relicDataID pattern as blessings)
CREATE TABLE IF NOT EXISTS run_covenants (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id        TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  relic_data_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS run_mutators (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id        TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  relic_data_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ingestion_log (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id        TEXT,
  status        TEXT NOT NULL,  -- 'ok' | 'skip' | 'error'
  error_message TEXT,
  logged_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
`;
