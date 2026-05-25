import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, type BlessingStat } from '../api/client.js';
import SortableTable, { type Column } from '../components/shared/SortableTable.js';
import HBarChart from '../components/charts/HBarChart.js';
import { formatName, pct } from '../utils/format.js';

const MIN_SEEN_OPTIONS = [1, 2, 3, 5, 10];

export default function Blessings() {
  const [search, setSearch] = useState('');
  const [minSeen, setMinSeen] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['blessings'],
    queryFn: () => api.getBlessings(200),
  });

  if (isLoading) return <div className="loading">Loading…</div>;
  if (!data) return null;

  const filtered = data.filter((b) => b.appearances >= minSeen);

  const topByWinRate = [...filtered]
    .filter((b) => b.win_rate_pct != null && b.appearances >= 3)
    .sort((a, b) => b.win_rate_pct - a.win_rate_pct)
    .slice(0, 20);

  const topByAppearances = [...filtered]
    .sort((a, b) => b.appearances - a.appearances)
    .slice(0, 20);

  const cols: Column<BlessingStat>[] = [
    {
      key: 'relic_data_id', label: 'Blessing',
      render: (v) => <span>{formatName(v as string)}</span>,
    },
    { key: 'appearances', label: 'Appearances', render: (v) => <span className="num">{String(v)}</span> },
    { key: 'wins',        label: 'Wins in Run',  render: (v) => <span className="num win">{String(v)}</span> },
    {
      key: 'win_rate_pct', label: 'Win Rate',
      render: (v) => <span className="pct">{pct(v as number | null)}</span>,
    },
    { key: 'avg_score', label: 'Avg Score', render: (v) => <span className="num">{Math.round(v as number).toLocaleString()}</span> },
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
          <h3>Top 20 by Win Rate (≥3 appearances)</h3>
          <HBarChart
            data={topByWinRate.map((b) => ({
              label: formatName(b.relic_data_id),
              value: Math.round(b.win_rate_pct),
            }))}
            color="#c9903c"
            valueFormatter={(v) => `${v}%`}
            height={Math.max(180, topByWinRate.length * 32)}
          />
        </div>
        <div className="chart-card">
          <h3>Top 20 Most Seen</h3>
          <HBarChart
            data={topByAppearances.map((b) => ({
              label: formatName(b.relic_data_id),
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
          filterKeys={['relic_data_id']}
        />
      </div>
    </div>
  );
}
