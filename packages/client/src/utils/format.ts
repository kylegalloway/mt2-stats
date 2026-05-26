const KEEP_UPPER = new Set(['hp', 'id', 'mt2', 'ui']);

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .split(' ')
    .map((w) => (KEEP_UPPER.has(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

export function formatName(raw: string | null | undefined): string {
  if (!raw) return '—';
  return titleCase(raw.replace(/_/g, ' '));
}

/** Format seconds → "m:ss" */
export function fmtTime(s: number | null | undefined): string {
  if (!s) return '—';
  const m = Math.floor(s / 60);
  const sec = Math.round(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
}

/** Format seconds → "Xm" (short) */
export function fmtTimeShort(s: number | null | undefined): string {
  if (!s) return '—';
  return `${Math.floor(s / 60)}m`;
}

/** Format percentage (0–100 range as returned by the server) */
export function pct(v: number | null | undefined): string {
  if (v == null) return '—';
  return `${v.toFixed(1)}%`;
}

/** Format a date string or timestamp */
export function fmtDate(raw: string | null | undefined): string {
  if (!raw) return '—';
  // Could be ISO string or numeric timestamp string
  const d = new Date(raw);
  if (isNaN(d.getTime())) return raw;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' });
}

/** Format class combo as "Main (ChampName) / Sub (ChampName)" */
export function fmtCombo(
  main: string | null | undefined,
  mainChamp: string | null | undefined,
  sub: string | null | undefined,
  subChamp: string | null | undefined,
): string {
  if (!main && !sub) return '—';
  const mc = mainChamp ? ` (${mainChamp})` : '';
  const sc = subChamp  ? ` (${subChamp})`  : '';
  return `${main ?? '?'}${mc} / ${sub ?? '?'}${sc}`;
}
