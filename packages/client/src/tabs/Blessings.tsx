import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, type BlessingStat } from '../api/client.js';
import SortableTable, { type Column } from '../components/shared/SortableTable.js';
import HBarChart from '../components/charts/HBarChart.js';
import { pct } from '../utils/format.js';

const MIN_SEEN_OPTIONS = [1, 2, 3, 5, 10];

export default function Blessings() {
  const [search, setSearch] = useState('');
  const [minSeen, setMinSeen] = useState(1);
  const [mainChampion, setMainChampion] = useState('');
  const [subChampion, setSubChampion] = useState('');

  const { data: champions } = useQuery({
    queryKey: ['champions'],
    queryFn: () => api.getChampions(),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['blessings', mainChampion, subChampion],
    queryFn: () => api.getBlessings(200, mainChampion || null, subChampion || null),
  });

  if (isLoading) return <div className="loading">Loading…</div>;
  if (!data) return null;

  const filtered = data.filter((b) => b.appearances >= minSeen);

  // Score delta chart: top 20 positive deltas (≥2 appearances)
  const topByDelta = [...filtered]
    .filter((b) => b.appearances >= 2)
    .sort((a, b) => b.score_delta - a.score_delta)
    .slice(0, 20);

  const topByAppearances = [...filtered]
    .sort((a, b) => b.appearances - a.appearances)
    .slice(0, 20);

  const cols: Column<BlessingStat>[] = [
    {
      key: 'name', label: 'Blessing',
      render: (v) => <span>{v as string}</span>,
    },
    { key: 'appearances', label: 'Seen', render: (v) => <span className="num">{String(v)}</span> },
    { key: 'wins',        label: 'Wins',  render: (v) => <span className="num win">{String(v)}</span> },
    {
      key: 'win_rate_pct', label: 'Win %',
      render: (v) => <span className="pct">{pct(v as number | null)}</span>,
    },
    { key: 'avg_score',   label: 'Avg Score',    render: (v) => <span className="num">{Math.round(v as number).toLocaleString()}</span> },
    {
      key: 'score_delta', label: 'Score Δ',
      render: (v) => {
        const n = v as number;
        const color = n > 0 ? 'var(--c-win)' : n < 0 ? 'var(--c-loss, #e05252)' : undefined;
        return <span className="num" style={{ color }}>{n > 0 ? '+' : ''}{Math.round(n).toLocaleString()}</span>;
      },
    },
  ];

  return (
    <div className="content">
      <div className="controls">
        <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
          <span className="ctrl-label">Min Seen</span>
          <select value={minSeen} onChange={(e) => setMinSeen(Number(e.target.value))}>
            {MIN_SEEN_OPTIONS.map((n) => (
              <option key={n} value={n}>{n}+</option>
            ))}
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
          <span className="ctrl-label">Main Champ</span>
          <select value={mainChampion} onChange={(e) => setMainChampion(e.target.value)}>
            <option value="">All</option>
            {(champions ?? []).map((ch) => (
              <option key={ch.id} value={ch.id}>{ch.name} ({ch.class_name})</option>
            ))}
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
          <span className="ctrl-label">Sub Champ</span>
          <select value={subChampion} onChange={(e) => setSubChampion(e.target.value)}>
            <option value="">All</option>
            {(champions ?? []).map((ch) => (
              <option key={ch.id} value={ch.id}>{ch.name} ({ch.class_name})</option>
            ))}
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
          <span className="ctrl-label">Search</span>
          <input
            className="search-input"
            placeholder="Filter blessings…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>

      <div className="charts-row eq2">
        <div className="chart-card">
          <h3>Top 20 by Score Δ (≥2 appearances)</h3>
          <HBarChart
            data={topByDelta.map((b) => ({
              label: b.name,
              value: Math.round(b.score_delta),
            }))}
            color="#c9903c"
            valueFormatter={(v) => (v > 0 ? `+${v}` : String(v))}
            height={Math.max(180, topByDelta.length * 32)}
          />
        </div>
        <div className="chart-card">
          <h3>Top 20 Most Seen</h3>
          <HBarChart
            data={topByAppearances.map((b) => ({
              label: b.name,
              value: b.appearances,
            }))}
            color="#b56cff"
            height={Math.max(180, topByAppearances.length * 32)}
          />
        </div>
      </div>

      <div className="tcard">
        <div className="tcard-head">
          <span className="tcard-title">All Blessings</span>
          <span className="dim" style={{ fontSize: '.75rem' }}>{filtered.length} blessings</span>
        </div>
        <SortableTable
          columns={cols}
          rows={filtered}
          defaultSortKey="appearances"
          filterText={search}
          filterKeys={['name', 'relic_data_id']}
        />
      </div>
    </div>
  );
}
