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
// Win rates by main/sub class + champion combination.
app.get('/classes', (c) => {
  const rows = db.prepare(`
    SELECT
      r.main_class_id,
      mc.name                                                       AS main_class_name,
      r.main_champion_index,
      COALESCE(mchamp.name, 'Champ ' || (r.main_champion_index + 1)) AS main_champion_name,
      r.sub_class_id,
      sc.name                                                       AS sub_class_name,
      r.sub_champion_index,
      COALESCE(schamp.name, 'Champ ' || (r.sub_champion_index + 1)) AS sub_champion_name,
      COUNT(*)                                                      AS total,
      SUM(r.victory)                                                AS wins,
      ROUND(100.0 * SUM(r.victory) / COUNT(*), 1)                  AS win_rate_pct,
      ROUND(AVG(r.score), 0)                                        AS avg_score,
      MAX(r.score)                                                  AS best_score,
      ROUND(AVG(r.ascension_level), 1)                              AS avg_ascension
    FROM runs r
    LEFT JOIN reference_classes mc     ON mc.class_id    = r.main_class_id
    LEFT JOIN reference_classes sc     ON sc.class_id    = r.sub_class_id
    LEFT JOIN reference_champions mchamp ON mchamp.class_id = r.main_class_id
                                        AND mchamp.champion_index = r.main_champion_index
    LEFT JOIN reference_champions schamp ON schamp.class_id = r.sub_class_id
                                        AND schamp.champion_index = r.sub_champion_index
    WHERE r.is_ftue = 0
    GROUP BY r.main_class_id, r.main_champion_index, r.sub_class_id, r.sub_champion_index
    ORDER BY total DESC, win_rate_pct DESC
  `).all();

  return c.json(rows);
});

// ─── GET /stats/champions ─────────────────────────────────────────────────────
// List all known champions with their class names, for populating filter dropdowns.
app.get('/champions', (c) => {
  const rows = db.prepare(`
    SELECT
      ch.champion_card_id AS id,
      ch.name,
      ch.champion_index,
      mc.name AS class_name
    FROM reference_champions ch
    LEFT JOIN reference_classes mc ON mc.class_id = ch.class_id
    ORDER BY mc.name, ch.champion_index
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
// Merged equipment is split by its source pair (grouped by card_data_id + merged_from).
// Default: starter/champion cards excluded. Pass ?include_starters=1 to include.
// Optional: ?main_champion=<champion_card_id>  ?sub_champion=<champion_card_id>
app.get('/cards', (c) => {
  const limit = Math.min(Number(c.req.query('limit') ?? 50), 200);
  const includeStarters  = c.req.query('include_starters') === '1';
  const mainChampion     = c.req.query('main_champion') ?? null;
  const subChampion      = c.req.query('sub_champion')  ?? null;

  const rows = db.prepare(`
    SELECT
      rc.card_data_id,
      CASE
        WHEN rc.merged_from IS NOT NULL
        THEN COALESCE(ref1.name, SUBSTR(rc.merged_from, 1, INSTR(rc.merged_from, ',')-1))
             || ' + '
             || COALESCE(ref2.name, SUBSTR(rc.merged_from, INSTR(rc.merged_from, ',')+1))
        ELSE COALESCE(ref.name, rc.card_data_id)
      END AS name,
      COUNT(DISTINCT rc.run_id)                                                         AS appearances,
      COUNT(DISTINCT CASE WHEN r.victory = 1 THEN rc.run_id END)                       AS wins,
      ROUND(100.0 * COUNT(DISTINCT CASE WHEN r.victory = 1 THEN rc.run_id END)
            / COUNT(DISTINCT rc.run_id), 1)                                             AS win_rate_pct,
      ROUND(AVG(r.score), 0)                                                            AS avg_score,
      ROUND(AVG(r.score) - (SELECT AVG(score) FROM runs WHERE is_ftue = 0), 0)         AS score_delta
    FROM run_cards rc
    JOIN runs r ON r.id = rc.run_id
    LEFT JOIN reference_cards ref  ON ref.id  = rc.card_data_id
    LEFT JOIN reference_cards ref1 ON rc.merged_from IS NOT NULL
                                   AND ref1.id = SUBSTR(rc.merged_from, 1, INSTR(rc.merged_from, ',')-1)
    LEFT JOIN reference_cards ref2 ON rc.merged_from IS NOT NULL
                                   AND ref2.id = SUBSTR(rc.merged_from, INSTR(rc.merged_from, ',')+1)
    LEFT JOIN reference_champions mchamp ON mchamp.class_id       = r.main_class_id
                                         AND mchamp.champion_index = r.main_champion_index
    LEFT JOIN reference_champions schamp ON schamp.class_id       = r.sub_class_id
                                         AND schamp.champion_index = r.sub_champion_index
    WHERE r.is_ftue = 0
      AND (${includeStarters ? '1' : 'COALESCE(ref.is_starter, 0) = 0'})
      AND (? IS NULL OR mchamp.champion_card_id = ?)
      AND (? IS NULL OR schamp.champion_card_id = ?)
    GROUP BY rc.card_data_id, rc.merged_from
    ORDER BY appearances DESC
    LIMIT ?
  `).all(mainChampion, mainChampion, subChampion, subChampion, limit);

  return c.json(rows);
});

// ─── GET /stats/blessings ─────────────────────────────────────────────────────
// Optional: ?main_champion=<champion_card_id>  ?sub_champion=<champion_card_id>
app.get('/blessings', (c) => {
  const limit = Math.min(Number(c.req.query('limit') ?? 50), 200);
  const mainChampion = c.req.query('main_champion') ?? null;
  const subChampion  = c.req.query('sub_champion')  ?? null;

  const rows = db.prepare(`
    SELECT
      rb.relic_data_id,
      COALESCE(ref.name, rb.relic_data_id)                                             AS name,
      COUNT(DISTINCT rb.run_id)                                                         AS appearances,
      COUNT(DISTINCT CASE WHEN r.victory = 1 THEN rb.run_id END)                       AS wins,
      ROUND(100.0 * COUNT(DISTINCT CASE WHEN r.victory = 1 THEN rb.run_id END)
            / COUNT(DISTINCT rb.run_id), 1)                                             AS win_rate_pct,
      ROUND(AVG(r.score), 0)                                                            AS avg_score,
      ROUND(AVG(r.score) - (SELECT AVG(score) FROM runs WHERE is_ftue = 0), 0)         AS score_delta
    FROM run_blessings rb
    JOIN runs r ON r.id = rb.run_id
    LEFT JOIN reference_blessings ref ON ref.id = rb.relic_data_id
    LEFT JOIN reference_champions mchamp ON mchamp.class_id       = r.main_class_id
                                         AND mchamp.champion_index = r.main_champion_index
    LEFT JOIN reference_champions schamp ON schamp.class_id       = r.sub_class_id
                                         AND schamp.champion_index = r.sub_champion_index
    WHERE r.is_ftue = 0
      AND (? IS NULL OR mchamp.champion_card_id = ?)
      AND (? IS NULL OR schamp.champion_card_id = ?)
    GROUP BY rb.relic_data_id
    ORDER BY appearances DESC
    LIMIT ?
  `).all(mainChampion, mainChampion, subChampion, subChampion, limit);

  return c.json(rows);
});

export default app;
