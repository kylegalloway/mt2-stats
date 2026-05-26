import Database from 'better-sqlite3';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DDL } from './schema.js';
import { runMigrations } from './migrations.js';
import { seedReferenceClasses }   from '../reference/classes.js';
import { seedReferenceCards }     from '../reference/cards.js';
import { seedReferenceBlessings } from '../reference/blessings.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.MT2_DB_PATH ?? resolve(__dirname, '../../../../mt2.db');

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(DDL);
runMigrations(db);
seedReferenceClasses(db);
seedReferenceCards(db);
seedReferenceBlessings(db);
detectStarterCards(db);
detectChampions(db);

export default db;

/**
 * Auto-detect class-specific starter cards from run history and mark them.
 *
 * Starter cards are given to you in bulk at run start (4+ copies per run)
 * and always in the same quantity regardless of how the run goes.
 * Rule: a card that appears with ≥4 copies in ≥2 different runs AND whose
 * copy count is consistent (max − min ≤ 2) is a starter.
 *
 * This catches starters like Witchweave / Just Cause that have no "Starter"
 * prefix in their internal name, while leaving acquired multi-copy cards
 * (e.g. Dante's Candle accumulated through gameplay) unmarked.
 */
/**
 * Detect which card is the champion for each (class, champion_index) combination
 * and populate reference_champions. Also marks champion cards as is_starter = 1
 * so they're filtered from the general cards stats.
 *
 * Two-pass detection:
 * Pass 1 (confident): card whose internal_name contains "Champ"/"Champion" that
 *   appears in 100% of runs for the combo.
 * Pass 2 (fallback): for combos still unresolved, find the card that appears in
 *   exactly 1 copy in 100% of runs and isn't already a starter. This catches
 *   champions whose card names don't follow the "Champ" naming convention.
 */
function detectChampions(db: Database.Database): void {
  const totalRunsSubquery = `(
    SELECT COUNT(*) FROM runs r2
    WHERE r2.main_class_id      = r.main_class_id
      AND r2.main_champion_index = r.main_champion_index
      AND r2.is_ftue = 0
  )`;

  // Pass 1: card with "Champ"/"Champion" in internal_name present in 100% of runs
  db.prepare(`
    INSERT OR REPLACE INTO reference_champions (class_id, champion_index, champion_card_id, name)
    SELECT r.main_class_id,
           r.main_champion_index,
           rc.card_data_id,
           COALESCE(ref.name, rc.card_data_id)
    FROM run_cards rc
    JOIN runs r ON r.id = rc.run_id AND r.is_ftue = 0
    LEFT JOIN reference_cards ref ON ref.id = rc.card_data_id
    WHERE rc.merged_from IS NULL
      AND r.main_champion_index IS NOT NULL
      AND (ref.internal_name LIKE '%Champ%' OR ref.internal_name LIKE '%Champion%')
    GROUP BY r.main_class_id, r.main_champion_index, rc.card_data_id
    HAVING COUNT(DISTINCT r.id) = ${totalRunsSubquery}
  `).run();

  // Pass 2: fallback for combos not resolved above — exactly 1 copy per run
  // in 100% of runs. We rely on the copy-count signal alone (1 per run) rather
  // than the is_starter flag because champion cards can sometimes be incorrectly
  // flagged as starters. Genuine starter cards have 4+ copies so they are
  // naturally excluded by the COUNT(*) = COUNT(DISTINCT r.id) condition.
  // INSERT OR IGNORE skips combos already inserted by pass 1.
  db.prepare(`
    INSERT OR IGNORE INTO reference_champions (class_id, champion_index, champion_card_id, name)
    SELECT r.main_class_id,
           r.main_champion_index,
           rc.card_data_id,
           COALESCE(ref.name, rc.card_data_id)
    FROM run_cards rc
    JOIN runs r ON r.id = rc.run_id AND r.is_ftue = 0
    LEFT JOIN reference_cards ref ON ref.id = rc.card_data_id
    WHERE rc.merged_from IS NULL
      AND r.main_champion_index IS NOT NULL
    GROUP BY r.main_class_id, r.main_champion_index, rc.card_data_id
    HAVING COUNT(DISTINCT r.id) = ${totalRunsSubquery}
      AND COUNT(*) = COUNT(DISTINCT r.id)
  `).run();

  // Mark all detected champion cards as starters so they're excluded from the
  // general cards tab by default (they're a run-start choice, not a draft pick).
  db.prepare(`
    UPDATE reference_cards
    SET is_starter = 1
    WHERE id IN (SELECT champion_card_id FROM reference_champions)
  `).run();
}

function detectStarterCards(db: Database.Database): void {
  db.prepare(`
    UPDATE reference_cards
    SET is_starter = 1
    WHERE id IN (
      SELECT card_data_id
      FROM (
        SELECT run_id, card_data_id, COUNT(*) AS copies
        FROM run_cards
        WHERE merged_from IS NULL
        GROUP BY run_id, card_data_id
        HAVING copies >= 4
      )
      GROUP BY card_data_id
      HAVING COUNT(DISTINCT run_id) >= 2
        AND MAX(copies) - MIN(copies) <= 2
    )
  `).run();
}
