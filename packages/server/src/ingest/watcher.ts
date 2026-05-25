import chokidar from 'chokidar';
import { ingestFile } from './ingest.js';

const DEFAULT_HISTORY_PATH =
  `${process.env.HOME}/Library/Application Support/Shiny Shoe/MonsterTrain2/run-history/RunHistory.json`;

export const RUN_HISTORY_PATH =
  process.env.MT2_RUN_HISTORY_PATH ?? DEFAULT_HISTORY_PATH;

export function startWatcher(): void {
  // Run an immediate pass so any runs added while the server was offline are caught.
  const initial = ingestFile(RUN_HISTORY_PATH);
  console.log(`[watcher] initial ingest: +${initial.ok} new, ${initial.skip} existing, ${initial.error} errors`);

  const watcher = chokidar.watch(RUN_HISTORY_PATH, {
    persistent: true,
    ignoreInitial: true,   // already handled above
    awaitWriteFinish: {
      stabilityThreshold: 500,
      pollInterval: 100,
    },
  });

  watcher.on('change', (path) => {
    console.log(`[watcher] detected change: ${path}`);
    const result = ingestFile(path);
    console.log(`[watcher] ingested: +${result.ok} new, ${result.skip} skip, ${result.error} errors`);
  });

  watcher.on('error', (err) => {
    console.error('[watcher] error:', err);
  });
}
