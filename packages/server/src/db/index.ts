import Database from 'better-sqlite3';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DDL } from './schema.js';
import { runMigrations } from './migrations.js';
import { seedReferenceClasses } from '../reference/classes.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.MT2_DB_PATH ?? resolve(__dirname, '../../../../mt2.db');

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(DDL);
runMigrations(db);
seedReferenceClasses(db);

export default db;
