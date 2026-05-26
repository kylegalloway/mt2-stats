import { readFileSync } from 'node:fs';
import db from '../db/index.js';
import { parseRunHistory, parseRunEntry } from './parse.js';
import type { RawRunEntry } from './parse.js';

export interface IngestResult {
  ok: number;
  skip: number;
  error: number;
}

// ─── Single-entry ingestion ────────────────────────────────────────────────────

export function ingestEntry(entry: RawRunEntry): 'ok' | 'skip' | 'error' {
  // Only ingest complete runs
  if (!entry.isFull) {
    return 'skip';
  }

  // Idempotency check
  const existing = db.prepare('SELECT id FROM runs WHERE id = ?').get(entry.runId);
  if (existing) {
    return 'skip';
  }

  const rd = parseRunEntry(entry);
  if (!rd) {
    logIngestion(entry.runId, 'error', 'Failed to parse runDataJson');
    return 'error';
  }

  const sc = rd.startingConditions;

  try {
    db.transaction(() => {
      db.prepare<{
        id: string; run_type: string;
        main_class_id: string | null; main_champion_index: number | null;
        sub_class_id: string | null;  sub_champion_index: number | null;
        pyre_character_id: string | null;
        ascension_level: number; victory: number; score: number;
        num_battles_won: number; num_battles_total: number;
        run_time: number | null; save_date: string;
        is_endless: number; is_modded: number; is_ftue: number; raw_json: string;
      }>(`
        INSERT INTO runs (
          id, run_type,
          main_class_id, main_champion_index,
          sub_class_id,  sub_champion_index,
          pyre_character_id,
          ascension_level, victory, score,
          num_battles_won, num_battles_total, run_time, save_date,
          is_endless, is_modded, is_ftue, raw_json
        ) VALUES (
          @id, @run_type,
          @main_class_id, @main_champion_index,
          @sub_class_id,  @sub_champion_index,
          @pyre_character_id,
          @ascension_level, @victory, @score,
          @num_battles_won, @num_battles_total, @run_time, @save_date,
          @is_endless, @is_modded, @is_ftue, @raw_json
        )
      `).run({
        id: rd.id,
        run_type: rd.runType,
        main_class_id: sc.mainClassInfo?.classId ?? null,
        main_champion_index: sc.mainClassInfo?.championIndex ?? null,
        sub_class_id: sc.subclassInfo?.classId ?? null,
        sub_champion_index: sc.subclassInfo?.championIndex ?? null,
        pyre_character_id: sc.pyreCharacterId ?? null,
        ascension_level: sc.ascensionLevel,
        victory: rd.victory ? 1 : 0,
        score: rd.score,
        num_battles_won: rd.numBattlesWon,
        num_battles_total: rd.completedBattles.length,
        run_time: rd.runTime ?? null,
        save_date: entry.saveDate,
        is_endless: rd.endless ? 1 : 0,
        is_modded: rd.isModded ? 1 : 0,
        is_ftue: sc.isFtueRun ? 1 : 0,
        raw_json: entry.runDataJson,
      });

      const insertCard = db.prepare<[string, string, number, string | null]>(
        'INSERT INTO run_cards (run_id, card_data_id, purified, merged_from) VALUES (?, ?, ?, ?)'
      );
      for (const card of rd.cards ?? []) {
        let mergedFrom: string | null = null;
        const mergedIds = card.cardModifiers?.mergedCardStateIDs;
        if (mergedIds && mergedIds.length >= 2 && rd.mergedCards) {
          const src1 = rd.mergedCards[mergedIds[0]]?.cardDataID;
          const src2 = rd.mergedCards[mergedIds[1]]?.cardDataID;
          if (src1 && src2) {
            mergedFrom = [src1, src2].sort().join(',');
          }
        }
        insertCard.run(rd.id, card.cardDataID, card.purified ? 1 : 0, mergedFrom);
      }

      const insertBlessing = db.prepare<[string, string]>(
        'INSERT INTO run_blessings (run_id, relic_data_id) VALUES (?, ?)'
      );
      for (const b of rd.blessings ?? []) {
        insertBlessing.run(rd.id, b.relicDataID);
      }

      const insertCovenant = db.prepare<[string, string]>(
        'INSERT INTO run_covenants (run_id, relic_data_id) VALUES (?, ?)'
      );
      for (const b of rd.covenants ?? []) {
        insertCovenant.run(rd.id, b.relicDataID);
      }

      const insertMutator = db.prepare<[string, string]>(
        'INSERT INTO run_mutators (run_id, relic_data_id) VALUES (?, ?)'
      );
      for (const b of rd.mutators ?? []) {
        insertMutator.run(rd.id, b.relicDataID);
      }

      const insertBattle = db.prepare<[string, number, number, number, number, number, number, number]>(`
        INSERT INTO battle_results (
          run_id, loop_index, battle_index, turns_lasted, total_turns,
          health_lost, boss_hp_remaining, titan_trial
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const b of rd.completedBattles ?? []) {
        insertBattle.run(
          rd.id, b.loopIndex, b.battleIndex, b.turnsLasted, b.totalTurns,
          b.healthLost, b.bossHPRemaining, b.titanTrial ? 1 : 0
        );
      }

      const insertHp = db.prepare<[string, number, number]>(
        'INSERT INTO hp_over_time (run_id, battle_index, hp) VALUES (?, ?, ?)'
      );
      for (let i = 0; i < (rd.hpOverTime?.length ?? 0); i++) {
        insertHp.run(rd.id, i, rd.hpOverTime[i]!);
      }

      const insertGold = db.prepare<[string, number, number]>(
        'INSERT INTO gold_over_time (run_id, battle_index, gold) VALUES (?, ?, ?)'
      );
      for (let i = 0; i < (rd.goldOverTime?.length ?? 0); i++) {
        insertGold.run(rd.id, i, rd.goldOverTime[i]!);
      }
    })();

    logIngestion(rd.id, 'ok', null);
    return 'ok';
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logIngestion(entry.runId, 'error', msg);
    return 'error';
  }
}

// ─── Bulk ingestion from RunHistory.json ──────────────────────────────────────

export function ingestFile(historyPath: string): IngestResult {
  const raw = readFileSync(historyPath, 'utf8');
  const history = parseRunHistory(raw);
  const result: IngestResult = { ok: 0, skip: 0, error: 0 };

  for (const entry of history._runEntries) {
    const status = ingestEntry(entry);
    result[status]++;
  }

  return result;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function logIngestion(runId: string | null, status: 'ok' | 'skip' | 'error', error: string | null): void {
  db.prepare<[string | null, string, string | null]>(
    'INSERT INTO ingestion_log (run_id, status, error_message) VALUES (?, ?, ?)'
  ).run(runId, status, error);
}
