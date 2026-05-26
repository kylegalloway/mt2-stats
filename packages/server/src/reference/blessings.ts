import type Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

interface BlessingEntry {
  id: string;
  name: string;
  description: string;
  internal_name: string;
}

const __dirname = dirname(fileURLToPath(import.meta.url));

export function seedReferenceBlessings(db: Database.Database): void {
  const raw: { id: string; name: string; description: string; internalName: string }[] =
    JSON.parse(readFileSync(resolve(__dirname, 'blessings.json'), 'utf8'));

  const entries: BlessingEntry[] = raw.map((r) => ({
    id: r.id,
    name: r.name || r.internalName || '???',
    description: r.description ?? '',
    internal_name: r.internalName ?? '',
  }));

  const upsert = db.prepare<BlessingEntry>(`
    INSERT INTO reference_blessings (id, name, description, internal_name)
    VALUES (@id, @name, @description, @internal_name)
    ON CONFLICT (id) DO UPDATE
      SET name          = excluded.name,
          description   = excluded.description,
          internal_name = excluded.internal_name
      WHERE excluded.name != '???'
  `);

  db.transaction((rows: BlessingEntry[]) => {
    for (const row of rows) upsert.run(row);
  })(entries);
}
