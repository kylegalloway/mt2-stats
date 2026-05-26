# mt2-stats

A local analytics dashboard for [Monster Train 2](https://store.steampowered.com/app/1102190/Monster_Train_2/) run history. Watches your `RunHistory.json` for new runs and updates the dashboard in real time.

## Features

- **Live ingestion** — chokidar watches your MT2 `RunHistory.json`; new runs are ingested automatically when the file changes
- **Run log** — sortable, filterable table of all runs with outcome, class combo, champion, score, and battle results
- **Overview** — win rate, average score, best score, and max ascension KPIs
- **Classes** — win rates and score stats broken down by main class + champion / sub class + champion combination
- **Cards** — most-picked cards with appearances, win rate, average score, and score delta vs. baseline
- **Blessings** — relic/blessing usage and win-rate impact
- **Battles** — per-battle breakdown: turns lasted, health lost, boss HP remaining

## Tech stack

| Layer | Tech |
|---|---|
| Server | [Hono](https://hono.dev/) + Node.js, [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) |
| Client | React 19, [TanStack Query](https://tanstack.com/query), [Recharts](https://recharts.org/), [Zustand](https://zustand-demo.pmnd.rs/) |
| Build | Vite (client), tsx (server dev), TypeScript throughout |

## Getting started

### Prerequisites

- Node.js 20+
- A local Monster Train 2 installation with at least one completed run

### Install

```bash
npm install
```

### Bootstrap existing runs

Import all runs already in `RunHistory.json` into SQLite:

```bash
npm run bootstrap
```

The script auto-detects your MT2 history file on macOS. Pass an environment variable to override:

```bash
MT2_RUN_HISTORY_PATH=~/path/to/RunHistory.json npm run bootstrap
```

### Run in development

```bash
npm run dev
```

This starts both the API server (`http://localhost:3000`) and the Vite dev server (`http://localhost:5173`) concurrently. Open the latter in your browser.

### Build for production

```bash
npm run build
```

### Run with Docker

The Docker image builds both the server and client, serves everything from a single container on port 3000, and watches a mounted `RunHistory.json` for changes.

**Build the image:**

```bash
docker build -t mt2-stats .
```

**Run the container:**

```bash
docker run -d \
  --name mt2-stats \
  -p 3000:3000 \
  -v mt2-data:/data \
  -v "/path/to/your/MT2/run-history:/saves:ro" \
  mt2-stats
```

Then open `http://localhost:3000` in your browser.

**Volume mounts:**

| Mount | Purpose |
|---|---|
| `/data` | SQLite database (`mt2.db`). Use a named volume so data persists across container restarts. |
| `/saves` | Directory containing your MT2 `RunHistory.json` (read-only). |

**Finding your history file:**

| OS | Default path |
|---|---|
| macOS | `~/Library/Application Support/Shiny Shoe/MonsterTrain2/run-history/RunHistory.json` |

**macOS example:**

```bash
HISTORY_DIR="$HOME/Library/Application Support/Shiny Shoe/MonsterTrain2/run-history"
docker run -d \
  --name mt2-stats \
  -p 3000:3000 \
  -v mt2-data:/data \
  -v "$HISTORY_DIR:/saves:ro" \
  mt2-stats
```

**Environment variables:**

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Port the server listens on |
| `MT2_DB_PATH` | `/data/mt2.db` | Absolute path to the SQLite database file |
| `MT2_RUN_HISTORY_PATH` | `/saves/RunHistory.json` | Path to the MT2 `RunHistory.json` file |

## Project structure

```
packages/
  server/         Hono API + SQLite ingestion
    src/
      db/         Schema, migrations, DB singleton
      ingest/     RunHistory.json parser, idempotent upsert, chokidar watcher
      reference/  Static reference data (classes, cards, blessings, champions)
      routes/     API route handlers (runs, stats)
  client/         React SPA
    src/
      tabs/       One component per dashboard tab
      components/ Shared charts and UI primitives
      api/        Typed fetch wrappers
      hooks/      Query invalidation helpers
scripts/
  bootstrap.ts          One-time bulk importer
  extract-reference.py  Extracts card/blessing names from game assets
```

## macOS note

On macOS, grant **Full Disk Access** to Terminal in **System Settings → Privacy & Security → Full Disk Access** if you see a permission error when the server tries to watch the MT2 save directory.

## API endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Server health check |
| GET | `/runs` | Paginated run log (filterable by class, champion, victory, ascension, etc.) |
| GET | `/runs/:id` | Full detail for a single run including cards, blessings, battles, HP/gold |
| GET | `/stats/overview` | Aggregate KPIs (win rate, avg score, best score, max ascension) |
| GET | `/stats/classes` | Win/score stats grouped by main+sub class and champion combo |
| GET | `/stats/champions` | List of all known champions for filter dropdowns |
| GET | `/stats/ascension` | Win/score stats grouped by ascension level |
| GET | `/stats/cards` | Card appearances, win rate, and score delta |
| GET | `/stats/blessings` | Blessing appearances, win rate, and score delta |

> **Note:** The Vite dev server proxies `/api/*` → `http://localhost:3000/*` (stripping the `/api` prefix), so client code calls `/api/runs` and the server handles it as `/runs`.
