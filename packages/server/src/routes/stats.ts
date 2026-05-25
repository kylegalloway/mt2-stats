import { Hono } from 'hono';
import db from '../db/index.js';

const app = new Hono();

// ─── GET /stats/overview ───────────────────────────────────────────────────────
app.get('/overview', (c) => {
  const row = db.prepare(`
    SELECT
      COUNT(*)                                   AS total_runs,
      SUM(victory)                               AS total_wins,
      ROUND(100.0 * SUM(victory) / COUNT(*), 1) AS win_rate_pct,
      MAX(score)                                 AS best_score,
      ROUND(AVG(score), 0)                       AS avg_score,
      MAX(ascension_level)                       AS max_ascension,
      ROUND(AVG(run_time), 0)                    AS avg_run_time_s
    FROM runs
    WHERE is_ftue = 0
  `).get();

  return c.json(row);
});

// ─── GET /stats/classes ────────────────────────────────────────────────────────
// Win rates by main/sub class combination.
app.get('/classes', (c) => {
  const rows = db.prepare(`
    SELECT
      r.main_class_id,
      mc.name                                          AS main_class_name,
      r.sub_class_id,
      sc.name                                          AS sub_class_name,
      COUNT(*)                                         AS total,
      SUM(r.victory)                                   AS wins,
      ROUND(100.0 * SUM(r.victory) / COUNT(*), 1)     AS win_rate_pct,
      ROUND(AVG(r.score), 0)                           AS avg_score,
      MAX(r.score)                                     AS best_score,
      ROUND(AVG(r.ascension_level), 1)                 AS avg_ascension
    FROM runs r
    LEFT JOIN reference_classes mc ON r.main_class_id = mc.class_id
    LEFT JOIN reference_classes sc ON r.sub_class_id  = sc.class_id
    WHERE r.is_ftue = 0
    GROUP BY r.main_class_id, r.sub_class_id
    ORDER BY total DESC, win_rate_pct DESC
  `).all();

  return c.json(rows);
});

// ─── GET /stats/ascension ──────────────────────────────────────────────────────
app.get('/ascension', (c) => {
  const rows = db.prepare(`
    SELECT
      ascension_level,
      COUNT(*)                                       AS total,
      SUM(victory)                                   AS wins,
      ROUND(100.0 * SUM(victory) / COUNT(*), 1)     AS win_rate_pct,
      ROUND(AVG(score), 0)                           AS avg_score
    FROM runs
    WHERE is_ftue = 0
    GROUP BY ascension_level
    ORDER BY ascension_level
  `).all();

  return c.json(rows);
});

// ─── GET /stats/cards ─────────────────────────────────────────────────────────
// Most commonly picked cards, with win rate in runs that include each card.
app.get('/cards', (c) => {
  const limit = Math.min(Number(c.req.query('limit') ?? 50), 200);

  const rows = db.prepare(`
    SELECT
      rc.card_data_id,
      COUNT(DISTINCT rc.run_id)                                AS appearances,
      SUM(r.victory)                                           AS wins,
      ROUND(100.0 * SUM(r.victory) / COUNT(DISTINCT rc.run_id), 1) AS win_rate_pct,
      ROUND(AVG(r.score), 0)                                   AS avg_score
    FROM run_cards rc
    JOIN runs r ON r.id = rc.run_id
    WHERE r.is_ftue = 0
    GROUP BY rc.card_data_id
    ORDER BY appearances DESC
    LIMIT ?
  `).all(limit);

  return c.json(rows);
});

// ─── GET /stats/blessings ─────────────────────────────────────────────────────
app.get('/blessings', (c) => {
  const limit = Math.min(Number(c.req.query('limit') ?? 50), 200);

  const rows = db.prepare(`
    SELECT
      rb.relic_data_id,
      COUNT(DISTINCT rb.run_id)                                    AS appearances,
      SUM(r.victory)                                               AS wins,
      ROUND(100.0 * SUM(r.victory) / COUNT(DISTINCT rb.run_id), 1) AS win_rate_pct,
      ROUND(AVG(r.score), 0)                                        AS avg_score
    FROM run_blessings rb
    JOIN runs r ON r.id = rb.run_id
    WHERE r.is_ftue = 0
    GROUP BY rb.relic_data_id
    ORDER BY appearances DESC
    LIMIT ?
  `).all(limit);

  return c.json(rows);
});

export default app;
