const BASE = '/api';

async function get<T>(path: string, params?: Record<string, string>): Promise<T> {
  const url = new URL(BASE + path, window.location.origin);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v) url.searchParams.set(k, v);
    }
  }
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json() as Promise<T>;
}

// ─── Response shapes ──────────────────────────────────────────────────────────

export interface OverviewKpis {
  total_runs: number;
  total_wins: number;
  win_rate_pct: number;
  best_score: number;
  avg_score: number;
  max_ascension: number;
  avg_run_time_s: number | null;
}

export interface ClassStat {
  main_class_id: string | null;
  main_class_name: string | null;
  main_champion_index: number | null;
  main_champion_name: string | null;
  sub_class_id: string | null;
  sub_class_name: string | null;
  sub_champion_index: number | null;
  sub_champion_name: string | null;
  total: number;
  wins: number;
  win_rate_pct: number;
  avg_score: number;
  best_score: number;
  avg_ascension: number;
}

export interface AscensionStat {
  ascension_level: number;
  total: number;
  wins: number;
  win_rate_pct: number;
  avg_score: number;
}

export interface CardStat {
  card_data_id: string;
  name: string;
  appearances: number;
  wins: number;
  win_rate_pct: number;
  avg_score: number;
  score_delta: number;
}

export interface BlessingStat {
  relic_data_id: string;
  name: string;
  appearances: number;
  wins: number;
  win_rate_pct: number;
  avg_score: number;
  score_delta: number;
}

export interface Champion {
  id: string;
  name: string;
  champion_index: number;
  class_name: string;
}

export interface Run {
  id: string;
  run_type: string;
  ascension_level: number;
  victory: number;
  score: number;
  num_battles_won: number;
  num_battles_total: number;
  run_time: number | null;
  save_date: string | null;
  is_endless: number;
  is_modded: number;
  is_ftue: number;
  main_class_name: string | null;
  sub_class_name: string | null;
  pyre_character_name: string | null;
}

export interface RunDetail extends Run {
  cards: { card_data_id: string; purified: number }[];
  blessings: { relic_data_id: string }[];
  battles: {
    loop_index: number;
    battle_index: number;
    turns_lasted: number | null;
    total_turns: number | null;
    health_lost: number;
    boss_hp_remaining: number;
    titan_trial: number;
  }[];
  hp_over_time: { battle_index: number; hp: number }[];
  gold_over_time: { battle_index: number; gold: number }[];
}

export interface RunsResponse {
  total: number;
  limit: number;
  offset: number;
  runs: Run[];
}

// ─── API surface ──────────────────────────────────────────────────────────────

export const api = {
  getOverview: () => get<OverviewKpis>('/stats/overview'),
  getClasses:  () => get<ClassStat[]>('/stats/classes'),
  getAscension:() => get<AscensionStat[]>('/stats/ascension'),
  getChampions: () => get<Champion[]>('/stats/champions'),
  getCards:    (limit = 200, includeStarters = false, mainChampion?: string | null, subChampion?: string | null) =>
    get<CardStat[]>('/stats/cards', {
      limit: String(limit),
      ...(includeStarters && { include_starters: '1' }),
      ...(mainChampion  && { main_champion: mainChampion }),
      ...(subChampion   && { sub_champion:  subChampion  }),
    }),
  getBlessings:(limit = 200, mainChampion?: string | null, subChampion?: string | null) =>
    get<BlessingStat[]>('/stats/blessings', {
      limit: String(limit),
      ...(mainChampion && { main_champion: mainChampion }),
      ...(subChampion  && { sub_champion:  subChampion  }),
    }),
  getRuns:     (params?: Record<string, string>) => get<RunsResponse>('/runs', params),
  getRun:      (id: string) => get<RunDetail>(`/runs/${id}`),
};
