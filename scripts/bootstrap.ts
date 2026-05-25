/**
 * One-shot import of all existing runs from RunHistory.json into the DB.
 * Run with: npm run bootstrap
 *
 * Safe to re-run — already-ingested runs are skipped.
 */
import { resolve } from 'node:path';
import { ingestFile } from '../packages/server/src/ingest/ingest.js';

const DEFAULT_PATH = `${process.env.HOME}/Library/Application Support/Shiny Shoe/MonsterTrain2/run-history/RunHistory.json`;
const historyPath = process.env.MT2_RUN_HISTORY_PATH ?? DEFAULT_PATH;

console.log(`Ingesting from: ${historyPath}`);
const result = ingestFile(resolve(historyPath));
console.log(`Done — ok: ${result.ok}, skip: ${result.skip}, error: ${result.error}`);
