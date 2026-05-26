import type Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

interface ChampionEntry {
  class_id: string;
  class_name: string;       // human-readable label — not stored, for JSON readability only
  champion_index: number;
  name: string;
  champion_card_id: string | null;
  starter_card_ids?: string[]; // champion-specific starter cards to mark as is_starter
}

const __dirname = dirname(fileURLToPath(import.meta.url));

export function seedReferenceChampions(db: Database.Database): void {
  const entries: ChampionEntry[] = JSON.parse(
    readFileSync(resolve(__dirname, 'champions.json'), 'utf8'),
  );

  const upsert = db.prepare(`
    INSERT INTO reference_champions (class_id, champion_index, champion_card_id, name)
    VALUES (?, ?, ?, ?)
    ON CONFLICT (class_id, champion_index) DO UPDATE
      SET champion_card_id = excluded.champion_card_id,
          name             = excluded.name
  `);

  const allChampionCardIds: string[] = [];
  const allStarterCardIds: string[]  = [];

  db.transaction((rows: ChampionEntry[]) => {
    for (const row of rows) {
      if (row.champion_card_id === null) continue;
      upsert.run(row.class_id, row.champion_index, row.champion_card_id, row.name);
      allChampionCardIds.push(row.champion_card_id);
      if (row.starter_card_ids) allStarterCardIds.push(...row.starter_card_ids);
    }
  })(entries);

  // Mark champion cards as starters so they're excluded from the general cards
  // tab by default (they're a run-start choice, not a draft pick).
  if (allChampionCardIds.length > 0) {
    const ph = allChampionCardIds.map(() => '?').join(',');
    db.prepare(`UPDATE reference_cards SET is_starter = 1 WHERE id IN (${ph})`).run(
      ...allChampionCardIds,
    );
  }

  // Mark champion-specific starter cards (e.g. Torch, Inspire) as starters.
  // This ensures correct filtering even before detectStarterCards has enough
  // run data to auto-detect them.
  if (allStarterCardIds.length > 0) {
    const ph = allStarterCardIds.map(() => '?').join(',');
    db.prepare(`UPDATE reference_cards SET is_starter = 1 WHERE id IN (${ph})`).run(
      ...allStarterCardIds,
    );
  }
}
