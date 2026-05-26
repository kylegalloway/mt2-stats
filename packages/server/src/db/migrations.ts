import type Database from 'better-sqlite3';

/**
 * Add ALTER TABLE / backfill statements here when the schema evolves.
 * Each migration must be idempotent (guard with IF NOT EXISTS / column checks).
 */
export function runMigrations(db: Database.Database): void {
  // v1: add merged_from column to run_cards (tracks source pair for merged equipment)
  const runCardsCols = db.prepare("PRAGMA table_info(run_cards)").all() as { name: string }[];
  if (!runCardsCols.some((c) => c.name === 'merged_from')) {
    db.exec("ALTER TABLE run_cards ADD COLUMN merged_from TEXT");
  }

  // v2: add is_starter column to reference_cards
  const refCardsCols = db.prepare("PRAGMA table_info(reference_cards)").all() as { name: string }[];
  if (!refCardsCols.some((c) => c.name === 'is_starter')) {
    db.exec("ALTER TABLE reference_cards ADD COLUMN is_starter INTEGER NOT NULL DEFAULT 0");
  }

  // v3: store which champion (index 0 or 1) was selected per class on each run
  const runsCols = db.prepare("PRAGMA table_info(runs)").all() as { name: string }[];
  if (!runsCols.some((c) => c.name === 'main_champion_index')) {
    db.exec("ALTER TABLE runs ADD COLUMN main_champion_index INTEGER");
  }
  if (!runsCols.some((c) => c.name === 'sub_champion_index')) {
    db.exec("ALTER TABLE runs ADD COLUMN sub_champion_index INTEGER");
  }
}
