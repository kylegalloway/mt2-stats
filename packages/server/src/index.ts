import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { logger } from 'hono/logger';
import { cors } from 'hono/cors';
import runsRouter  from './routes/runs.js';
import statsRouter from './routes/stats.js';
import { startWatcher } from './ingest/watcher.js';

const PORT     = Number(process.env.PORT ?? 3000);
const HOSTNAME = process.env.HOSTNAME ?? 'localhost';

const app = new Hono();

app.use('*', logger());
app.use('*', cors());

app.get('/health', (c) => c.json({ ok: true }));

app.route('/runs',  runsRouter);
app.route('/stats', statsRouter);

// Serve pre-built client assets in production (STATIC_DIR set by Docker entrypoint).
if (process.env.STATIC_DIR) {
  app.use('/*', serveStatic({ root: process.env.STATIC_DIR }));
}

// Start the file watcher (also runs an initial ingest on startup).
startWatcher();

serve({ fetch: app.fetch, port: PORT, hostname: HOSTNAME }, () => {
  console.log(`[server] listening on http://${HOSTNAME}:${PORT}`);
});
