import type Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

interface CardEntry {
  id: string;
  name: string;
  description: string;
  internal_name: string;
  is_starter: number;
}

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Default units that appear in every run regardless of class choice.
 * Identified by the "TrainSteward" internal-name prefix.
 */
function isStarterCard(internalName: string): boolean {
  return internalName.startsWith('TrainSteward');
}

export function seedReferenceCards(db: Database.Database): void {
  const raw: { id: string; name: string; description: string; internalName: string }[] =
    JSON.parse(readFileSync(resolve(__dirname, 'cards.json'), 'utf8'));

  const entries: CardEntry[] = raw.map((r) => ({
    id: r.id,
    name: r.name || r.internalName || '???',
    description: r.description ?? '',
    internal_name: r.internalName ?? '',
    is_starter: isStarterCard(r.internalName ?? '') ? 1 : 0,
  }));

  const upsert = db.prepare<CardEntry>(`
    INSERT INTO reference_cards (id, name, description, internal_name, is_starter)
    VALUES (@id, @name, @description, @internal_name, @is_starter)
    ON CONFLICT (id) DO UPDATE
      SET name          = CASE WHEN excluded.name != '???' THEN excluded.name          ELSE name          END,
          description   = CASE WHEN excluded.name != '???' THEN excluded.description   ELSE description   END,
          internal_name = CASE WHEN excluded.name != '???' THEN excluded.internal_name ELSE internal_name END,
          is_starter    = excluded.is_starter
  `);

  db.transaction((rows: CardEntry[]) => {
    for (const row of rows) upsert.run(row);
  })(entries);
}
