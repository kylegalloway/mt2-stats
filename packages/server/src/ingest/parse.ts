// ─── Raw shapes from RunHistory.json ──────────────────────────────────────────

export interface RawRunEntry {
  starred: boolean;
  runId: string;
  score: number;
  saveDate: string;
  isFull: boolean;
  runDataJson: string;
}

export interface RawRunHistory {
  _version: number;
  _runEntries: RawRunEntry[];
}

// ─── Parsed run data (fields we care about) ───────────────────────────────────

export interface RunData {
  id: string;
  runType: string;
  score: number;
  victory: boolean;
  runTime: number | null;
  saveDate: string;
  isModded: boolean;
  endless: boolean;
  numBattlesWon: number;
  startingConditions: StartingConditions;
  completedBattles: CompletedBattle[];
  cards: RunCard[];
  mergedCards?: RunCard[];   // source cards consumed by merges; indexed by mergedCardStateIDs
  blessings: RunBlessing[];
  covenants: RunBlessing[];   // same shape: { relicDataID }
  mutators: RunBlessing[];    // same shape: { relicDataID }
  hpOverTime: number[];
  goldOverTime: number[];
  // Carried in from outer wrapper
  isFull: boolean;
}

export interface StartingConditions {
  seed: number;
  isFtueRun: boolean;
  mainClassInfo?: { classId: string; classLevel: number; championIndex: number };
  subclassInfo?:  { classId: string; classLevel: number; championIndex: number };
  ascensionLevel: number;
  pyreCharacterId?: string;
}

export interface CompletedBattle {
  loopIndex: number;
  battleIndex: number;
  turnsLasted: number;
  totalTurns: number;
  healthLost: number;
  bossHPRemaining: number;
  titanTrial: boolean;
}

export interface RunCard {
  cardDataID: string;
  purified?: boolean;
  cardModifiers?: {
    mergedCardStateIDs?: number[];
  };
}

export interface RunBlessing {
  relicDataID: string;
}

// ─── Parser ───────────────────────────────────────────────────────────────────

export function parseRunEntry(entry: RawRunEntry): RunData | null {
  try {
    const rd = JSON.parse(entry.runDataJson) as RunData;
    rd.isFull = entry.isFull;
    return rd;
  } catch {
    return null;
  }
}

export function parseRunHistory(raw: string): RawRunHistory {
  return JSON.parse(raw) as RawRunHistory;
}
