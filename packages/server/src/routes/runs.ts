import { Hono } from 'hono';
import db from '../db/index.js';

const app = new Hono();

// ─── GET /runs ─────────────────────────────────────────────────────────────────
// Query params: limit, offset, run_type, victory, main_class_id, sub_class_id,
//               ascension_level, is_endless, is_modded
app.get('/', (c) => {
  const limit  = Math.min(Number(c.req.query('limit')  ?? 50),  200);
  const offset = Number(c.req.query('offset') ?? 0);

  const filters: string[] = [];
  const params: (string | number)[] = [];

  const add = (col: string, val: string | undefined) => {
    if (val !== undefined) { filters.push(`${col} = ?`); params.push(val); }
  };

  add('run_type',        c.req.query('run_type'));
  add('main_class_id',   c.req.query('main_class_id'));
  add('sub_class_id',    c.req.query('sub_class_id'));
  add('pyre_character_id', c.req.query('pyre_character_id'));
  add('ascension_level', c.req.query('ascension_level'));
  add('is_endless',      c.req.query('is_endless'));
  add('is_modded',       c.req.query('is_modded'));

  const v = c.req.query('victory');
  if (v !== undefined) { filters.push('victory = ?'); params.push(v === '1' || v === 'true' ? 1 : 0); }

  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = (db.prepare(`
    SELECT
      r.id, r.run_type, r.ascension_level, r.victory, r.score,
      r.num_battles_won, r.num_battles_total, r.run_time, r.save_date,
      r.is_endless, r.is_modded, r.is_ftue,
      mc.name AS main_class_name,
      sc.name AS sub_class_name,
      pc.name AS pyre_character_name
    FROM runs r
    LEFT JOIN reference_classes mc ON r.main_class_id  = mc.class_id
    LEFT JOIN reference_classes sc ON r.sub_class_id   = sc.class_id
    LEFT JOIN reference_classes pc ON r.pyre_character_id = pc.class_id
    ${where}
    ORDER BY r.save_date DESC
    LIMIT ? OFFSET ?
  `) as any).all(...params, limit, offset) as unknown[];

  const total = ((db.prepare(
    `SELECT COUNT(*) AS count FROM runs ${where}`
  ) as any).get(...params) as { count: number }).count;

  return c.json({ total, limit, offset, runs: rows });
});

// ─── GET /runs/:id ─────────────────────────────────────────────────────────────
app.get('/:id', (c) => {
  const id = c.req.param('id');

  const run = db.prepare(`
    SELECT
      r.*,
      mc.name AS main_class_name,
      sc.name AS sub_class_name,
      pc.name AS pyre_character_name
    FROM runs r
    LEFT JOIN reference_classes mc ON r.main_class_id  = mc.class_id
    LEFT JOIN reference_classes sc ON r.sub_class_id   = sc.class_id
    LEFT JOIN reference_classes pc ON r.pyre_character_id = pc.class_id
    WHERE r.id = ?
  `).get(id);

  if (!run) return c.json({ error: 'Not found' }, 404);

  const cards    = db.prepare('SELECT card_data_id, purified FROM run_cards    WHERE run_id = ?').all(id);
  const blessings= db.prepare('SELECT relic_data_id          FROM run_blessings WHERE run_id = ?').all(id);
  const battles  = db.prepare(`
    SELECT loop_index, battle_index, turns_lasted, total_turns,
           health_lost, boss_hp_remaining, titan_trial
    FROM battle_results WHERE run_id = ? ORDER BY loop_index, battle_index
  `).all(id);
  const hp   = db.prepare('SELECT battle_index, hp   FROM hp_over_time   WHERE run_id = ? ORDER BY battle_index').all(id);
  const gold = db.prepare('SELECT battle_index, gold FROM gold_over_time WHERE run_id = ? ORDER BY battle_index').all(id);

  return c.json({ ...run as object, cards, blessings, battles, hp_over_time: hp, gold_over_time: gold });
});

export default app;
