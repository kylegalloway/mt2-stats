import Database from 'better-sqlite3';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DDL } from './schema.js';
import { runMigrations } from './migrations.js';
import { seedReferenceClasses }    from '../reference/classes.js';
import { seedReferenceCards }      from '../reference/cards.js';
import { seedReferenceBlessings }  from '../reference/blessings.js';
import { seedReferenceChampions }  from '../reference/champions.js';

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
// Champions must be seeded before detectStarterCards so that champion cards
// are already marked is_starter = 1 when the starter-card heuristic runs.
seedReferenceChampions(db);
detectStarterCards(db);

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
