# Developer Guide

This guide explains how the app is built, how all the pieces connect, and how to make changes using a test-driven workflow. It's written for developers who are comfortable with JavaScript/TypeScript but may not have worked with this particular stack before.

## What the app does

MT2 Stats reads Monster Train 2 save data (`RunHistory.json` that the game maintains on disk), stores run contents in a local SQLite database, and displays an analytics dashboard in the browser.

There is no cloud, no auth, no deployment. It runs entirely on your machine.

---

## Architecture overview

```
MT2 game ──writes──▶ RunHistory.json on disk
                             │
                             ▼
                    [chokidar file watcher]
                             │ detects file change
                             ▼
                    [ingestion pipeline]
                      parse JSON → normalize → upsert to SQLite
                             │
                             ▼
                        [SQLite DB]
                             │
                             ▼
                    [analytics queries]
                             │
                             ▼
                     [Hono HTTP routes]   ◀── browser requests
                             │
                             ▼
                    [React + TanStack Query]
                             │
                             ▼
                       charts in browser
```

The server and client are two separate Node processes that run at the same time during development:

| Process | Port | Started by |
|---------|------|------------|
| Hono server | 3000 | `npm run dev -w packages/server` |
| Vite dev server | 5173 | `npm run dev -w packages/client` |

Running `npm run dev` at the repo root starts both concurrently.

The Vite dev server proxies `/api/*` → `http://localhost:3000/*`, stripping the `/api` prefix. So the client always calls `/api/runs` and the server sees `/runs`.

---

## The parts, explained

### Server (`packages/server/src/`)

The server has four distinct layers. Each has a clear job and only talks to adjacent layers.

#### 1. Database layer (`db/`)

**`db/index.ts`** opens the SQLite file (`mt2.db` at the repo root, or the path in `$MT2_DB_PATH`), applies WAL mode and foreign-key pragmas, runs the schema DDL, then runs any pending migrations. This file exports a single `db` instance that every other module imports.

```
db/
  index.ts      ← opens the file, applies pragmas, runs DDL + migrations
  schema.ts     ← raw SQL string: CREATE TABLE ... for every table
  migrations.ts ← ALTER TABLE and backfill statements for schema changes
```

SQLite "WAL mode" (`journal_mode = WAL`) means readers and writers don't block each other — the watcher can insert a row while the browser is fetching analytics without either waiting.

`foreign_keys = ON` means SQLite enforces `REFERENCES` constraints (they're off by default). All child tables (`run_cards`, `battle_results`, `hp_over_time`, etc.) cascade-delete when a run row is deleted.

#### 2. Ingestion pipeline (`ingest/`)

```
ingest/
  watcher.ts  ← finds the MT2 RunHistory.json, watches it with chokidar
  ingest.ts   ← reads the file, calls parseRunHistory, upserts to DB
  parse.ts    ← converts raw RunHistory JSON to typed NormalizedRun objects
```

**How runs get in:**

1. `watcher.ts` resolves the path to `RunHistory.json` (from `$MT2_RUN_HISTORY_PATH` or the macOS default). On startup it runs an immediate ingest to catch any runs added while the server was offline.
2. When chokidar fires a `change` event, `ingest.ts` reads the file as JSON and calls `parseRunHistory()`.
3. `parse.ts` extracts each `_runEntries` item: it decodes the inner `runDataJson` string, normalises field names, and builds a typed `RunData` object including starting conditions, completed battles, cards, blessings, covenants, mutators, and HP/gold-over-time arrays.
4. `ingest.ts` upserts each run across all tables in a single SQLite transaction. The `id` column is the game-generated UUID, so re-ingesting the same file is safe (existing rows are skipped).
5. Results are logged to `ingestion_log` with status `ok`, `skip`, or `error`.

#### 3. Reference data (`reference/`)

Monster Train 2 identifies classes, cards, and blessings by opaque UUID strings. The reference layer maps those UUIDs to human-readable names.

```
reference/
  classes.ts    ← seeds reference_classes from a bundled JSON file on startup
  cards.ts      ← seeds reference_cards from a bundled JSON file on startup
  blessings.ts  ← seeds reference_blessings from a bundled JSON file on startup
  champions.ts  ← detectChampions() scans run history to infer champion names
```

Reference tables are populated at server startup. The `scripts/extract-reference.py` script extracts card and blessing data from the MT2 game asset files and writes the JSON files that the server seeds from.

Champions are auto-detected: `detectChampions()` finds the starter card for each `(class_id, champion_index)` pair by inspecting real run data, then names it by looking up the card in `reference_cards`.

#### 4. Routes (`routes/`)

```
routes/
  runs.ts   ← GET /runs (paginated list), GET /runs/:id (full detail)
  stats.ts  ← GET /stats/overview, /classes, /champions, /ascension, /cards, /blessings
```

Each route extracts query params, runs a prepared SQL statement, and returns `c.json(result)`. Stats queries are inline in the route file — there is no separate `analytics/` layer. Queries join against the `reference_*` tables to resolve UUIDs to display names before sending the response.

All routers plus the `/health` endpoint are mounted in `index.ts`.

---

### Client (`packages/client/src/`)

The client is a standard React SPA. TanStack Query handles all data fetching and caching; Zustand manages a small amount of local UI state (active tab, last-N filter).

```
src/
  main.tsx          ← React root + TanStack Query client setup
  App.tsx           ← tab navigation (Overview, Classes, Cards, Blessings, Run Log, Battles)
  tabs/             ← one component per dashboard tab
  components/       ← shared chart primitives used across tabs
  api/
    client.ts       ← typed fetch wrappers for every API endpoint
  hooks/            ← query-invalidation helpers
  store.ts          ← Zustand store (activeTab, lastN filter)
  utils/
    format.ts       ← display formatting helpers
```

#### How `api/` and tabs fit together

`api/client.ts` exports one async function per endpoint. Each function calls `fetch`, parses the JSON, and returns a typed result. All calls go through `/api/*`, which Vite proxies to the server.

A tab component fetches data via `useQuery`:

```ts
const { data } = useQuery({
  queryKey: ['classes'],
  queryFn: () => api.getClasses(),
});
```

TanStack Query caches the result under the `queryKey`. When query keys are invalidated (e.g., after manual refresh), any mounted query re-fetches automatically.

---

## Setting up for development

```bash
git clone <repo>
cd mt2-stats
npm install
npm run dev          # starts server on :3000 and client on :5173
```

On first run the watcher will try to auto-detect your MT2 `RunHistory.json`. If it can't find it, the server logs a warning. Use `npm run bootstrap` to bulk-import existing runs:

```bash
npm run bootstrap                                        # auto-detect MT2 directory
MT2_RUN_HISTORY_PATH=~/path/to/RunHistory.json npm run bootstrap  # explicit path
```

**macOS note:** If you see `Permission denied` in the server logs, go to System Settings → Privacy & Security → Full Disk Access and enable Terminal.

---

## Development workflow

The repo uses a red-green-refactor cycle:

1. **Write a failing test** that describes the behaviour you want.
2. **Write the minimum code** to make it pass.
3. **Refactor** — clean up without changing behaviour (tests stay green).

Run tests at any time with:

```bash
npm test                        # run everything once
npm test -- --watch             # re-run on save (useful while coding)
```

Run the linter with:

```bash
npm run lint
```

---

### Worked example: adding a new stats query

This walkthrough adds a function that returns the average score per ascension level — a useful KPI. It touches the server only (route + SQL). The client side follows the same pattern: add a fetch function in `api/client.ts`, then call `useQuery` in a component.

#### Step 1 — Write a failing test

Create `packages/server/src/routes/stats.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import Database from 'better-sqlite3';
import { DDL } from '../db/schema.js';

let db: Database.Database;
beforeEach(() => {
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  db.exec(DDL);
});

function getAvgScoreByAscension(db: Database.Database) {
  return db.prepare(`
    SELECT ascension_level, ROUND(AVG(score), 0) AS avg_score
    FROM runs WHERE is_ftue = 0
    GROUP BY ascension_level ORDER BY ascension_level
  `).all();
}

describe('getAvgScoreByAscension', () => {
  it('returns empty array when there are no runs', () => {
    expect(getAvgScoreByAscension(db)).toEqual([]);
  });

  it('calculates average score per ascension level', () => {
    db.prepare(`
      INSERT INTO runs (id, victory, score, ascension_level, is_ftue, raw_json, ingested_at)
      VALUES (?, 0, ?, ?, 0, '{}', datetime('now'))
    `).run('a', 100, 0);
    db.prepare(`
      INSERT INTO runs (id, victory, score, ascension_level, is_ftue, raw_json, ingested_at)
      VALUES (?, 0, ?, ?, 0, '{}', datetime('now'))
    `).run('b', 200, 0);

    const result = getAvgScoreByAscension(db) as { ascension_level: number; avg_score: number }[];
    expect(result).toEqual([{ ascension_level: 0, avg_score: 150 }]);
  });
});
```

Run `npm test` — these tests fail because `getAvgScoreByAscension` is not yet exported or routed. That's expected.

#### Step 2 — Write the minimum code to pass

The in-memory test confirms the SQL is correct. Now open `packages/server/src/routes/stats.ts` and add the endpoint:

```ts
app.get('/avg-score', (c) => {
  const rows = db.prepare(`
    SELECT ascension_level, ROUND(AVG(score), 0) AS avg_score
    FROM runs WHERE is_ftue = 0
    GROUP BY ascension_level ORDER BY ascension_level
  `).all();
  return c.json(rows);
});
```

Run `npm test` — all tests pass. This is now live at `GET /stats/avg-score` (accessed from the client as `/api/stats/avg-score`). No server restart needed during dev — `tsx watch` picks up the change.

#### Step 3 — Wire up the client

Add a fetch function in `packages/client/src/api/client.ts`:

```ts
export interface AvgScoreByAscension {
  ascension_level: number;
  avg_score: number;
}

// Inside the api object:
getAvgScoreByAscension: () => get<AvgScoreByAscension[]>('/stats/avg-score'),
```

Then call it in a component:

```ts
const { data } = useQuery({
  queryKey: ['avg-score-ascension'],
  queryFn: () => api.getAvgScoreByAscension(),
});
```

#### Step 4 — Refactor (if needed)

If the INSERT boilerplate repeats across tests, extract a helper:

```ts
function insertRun(db: Database.Database, id: string, score: number, ascension: number) {
  db.prepare(`
    INSERT INTO runs (id, victory, score, ascension_level, is_ftue, raw_json, ingested_at)
    VALUES (?, 0, ?, ?, 0, '{}', datetime('now'))
  `).run(id, score, ascension);
}
```

Run `npm test` again to confirm nothing broke.

---

### Worked example: adding a client-side utility

Client utilities (like those in `utils/format.ts`) are pure functions — no DOM, no fetch. They're the simplest thing to test.

Say you want a function that formats a run time in seconds as `"m:ss"`:

**`packages/client/src/utils/format.test.ts`** (add to existing file):

```ts
describe('formatRunTime', () => {
  it('returns em dash for null', () => {
    expect(formatRunTime(null)).toBe('—');
  });

  it('formats seconds as m:ss', () => {
    expect(formatRunTime(125)).toBe('2:05');
    expect(formatRunTime(60)).toBe('1:00');
    expect(formatRunTime(9)).toBe('0:09');
  });
});
```

Run `npm test` — fails. Now add to `utils/format.ts`:

```ts
export function formatRunTime(seconds: number | null | undefined): string {
  if (seconds == null) return '—';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
```

Green. Done.

---

## Database schema quick reference

| Table | What it stores |
|-------|---------------|
| `runs` | One row per run. Core stats (class IDs, champion indices, ascension, victory, score, run time) + full raw JSON for debugging. |
| `run_cards` | Cards in the deck at run end, with `purified` flag and optional `merged_from` pair for Equipment merges. |
| `run_blessings` | Blessings (relics) picked up during the run. |
| `run_covenants` | Covenant relics active for the run. |
| `run_mutators` | Mutator relics active for the run. |
| `battle_results` | Per-battle stats: turns lasted, health lost, boss HP remaining, Titan Trial flag. |
| `hp_over_time` | Pyre HP at the end of each battle. |
| `gold_over_time` | Gold at the end of each battle. |
| `reference_classes` | UUID → display name for classes and pyre characters. Seeded from bundled JSON at startup. |
| `reference_cards` | UUID → display name for cards. Seeded from `scripts/extract-reference.py` output. |
| `reference_blessings` | UUID → display name for blessings/relics. Seeded from `scripts/extract-reference.py` output. |
| `reference_champions` | Auto-detected champion names for each `(class_id, champion_index)` pair. Populated at startup from run history. |
| `ingestion_log` | Audit log of every ingest attempt, with status (`ok`/`skip`/`error`) and error message. |

All child tables use `ON DELETE CASCADE` from `runs` — deleting a run row cleans up all related rows automatically.

---

## Reference data pipeline

Card and blessing names are not bundled with the game in an easily parseable format. Use the extraction script when game updates add new cards or blessings:

```bash
python3 scripts/extract-reference.py
```

This reads the MT2 game asset files and writes JSON files that the server seeds the `reference_cards` and `reference_blessings` tables from at startup.

Champion names are inferred automatically: `detectChampions()` runs at server startup, scans run history for the starter card associated with each `(class_id, champion_index)` pair, and populates `reference_champions`.

---

## Adding a new analytics tab (end-to-end checklist)

1. Add the SQL query to an existing or new route file in `packages/server/src/routes/`
2. Write tests for the query using an in-memory SQLite database (see example above)
3. If adding a new route file, mount it in `packages/server/src/index.ts`
4. Add a typed fetch function to `packages/client/src/api/client.ts`
5. Create a tab component at `packages/client/src/tabs/<Name>.tsx` using `useQuery`
6. Register the tab name in the `TABS` array and `TAB_COMPONENTS` map in `packages/client/src/App.tsx`
