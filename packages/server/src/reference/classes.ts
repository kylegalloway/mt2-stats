import type Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

interface ClassEntry {
  class_id: string;
  name: string;
  type: 'class' | 'pyre';
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLASSES_JSON = resolve(__dirname, 'classes.json');

export function seedReferenceClasses(db: Database.Database): void {
  const entries: ClassEntry[] = JSON.parse(readFileSync(CLASSES_JSON, 'utf8'));

  const upsert = db.prepare<ClassEntry>(`
    INSERT INTO reference_classes (class_id, name, type)
    VALUES (@class_id, @name, @type)
    ON CONFLICT (class_id) DO UPDATE
      SET name = excluded.name,
          type = excluded.type
    WHERE excluded.name != '???'
  `);

  const seedAll = db.transaction((rows: ClassEntry[]) => {
    for (const row of rows) upsert.run(row);
  });

  seedAll(entries);
}
