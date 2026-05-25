import type Database from 'better-sqlite3';

/**
 * Add ALTER TABLE / backfill statements here when the schema evolves.
 * Each migration must be idempotent (guard with IF NOT EXISTS / column checks).
 */
export function runMigrations(db: Database.Database): void {
  // v0 → v1: initial schema created by DDL; nothing extra needed yet.
  void db; // suppress unused-var lint until first real migration
}
