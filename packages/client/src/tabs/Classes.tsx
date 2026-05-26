import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, type ClassStat } from '../api/client.js';
import SortableTable, { type Column } from '../components/shared/SortableTable.js';
import HBarChart from '../components/charts/HBarChart.js';
import { pct, fmtCombo } from '../utils/format.js';
import { classColor, PLAYABLE_CLASSES } from '../constants.js';

const MIN_RUNS_OPTIONS = [1, 2, 3, 5, 10];

export default function Classes() {
  const [selectedMain, setSelectedMain] = useState('');
  const [minRuns, setMinRuns] = useState(1);
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['classes'],
    queryFn: () => api.getClasses(),
  });

  if (isLoading) return <div className="loading">Loading…</div>;
  if (!data) return null;

  const filtered = data.filter((c) => {
    if (selectedMain && c.main_class_name !== selectedMain) return false;
    if (c.total < minRuns) return false;
    return true;
  });

  // Aggregate by main class for summary chart
  const mainClassMap = new Map<string, { total: number; wins: number }>();
  for (const c of data) {
    const name = c.main_class_name ?? '(unknown)';
    const existing = mainClassMap.get(name) ?? { total: 0, wins: 0 };
    mainClassMap.set(name, { total: existing.total + c.total, wins: existing.wins + c.wins });
  }
  const mainBarData = [...mainClassMap.entries()]
    .filter(([, v]) => v.total >= 1)
    .sort((a, b) => (b[1].wins / b[1].total) - (a[1].wins / a[1].total))
    .map(([name, v]) => ({
      label: name,
      value: Math.round((v.wins / v.total) * 100),
    }));

  // Top combos by win rate
  const topCombos = [...filtered]
    .filter((c) => c.total >= 2)
    .sort((a, b) => b.win_rate_pct - a.win_rate_pct)
    .slice(0, 15);

  const combosBarData = topCombos.map((c) => ({
    label: fmtCombo(c.main_class_name, c.main_champion_name, c.sub_class_name, c.sub_champion_name),
    value: Math.round(c.win_rate_pct),
    color: classColor(c.main_class_name),
  }));

  const cols: Column<ClassStat>[] = [
    {
      key: 'main_class_name', label: 'Main Class',
      render: (v, row) => (
        <span style={{ color: classColor(v as string | null), fontWeight: 500 }}>
          {String(v ?? '—')}
          {row.main_champion_name && (
            <span className="dim" style={{ fontWeight: 400, marginLeft: '.4rem' }}>
              {row.main_champion_name}
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'sub_class_name', label: 'Sub Class',
      render: (v, row) => (
        <span>
          {String(v ?? '—')}
          {row.sub_champion_name && (
            <span className="dim" style={{ marginLeft: '.4rem' }}>
              {row.sub_champion_name}
            </span>
          )}
        </span>
      ),
    },
    { key: 'total', label: 'Runs', render: (v) => <span className="num">{String(v)}</span> },
    { key: 'wins',  label: 'Wins', render: (v) => <span className="num win">{String(v)}</span> },
    {
      key: 'win_rate_pct', label: 'Win Rate',
      render: (v) => <span className="pct">{pct(v as number | null)}</span>,
    },
    { key: 'avg_score',  label: 'Avg Score',  render: (v) => <span className="num">{Math.round(v as number).toLocaleString()}</span> },
    { key: 'best_score', label: 'Best Score', render: (v) => <span className="num">{(v as number).toLocaleString()}</span> },
    { key: 'avg_ascension', label: 'Avg Asc', render: (v) => <span className="num">{(v as number).toFixed(1)}</span> },
  ];

  return (
    <div className="content">
      <div className="controls">
        <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
          <span className="ctrl-label">Main Class</span>
          <select value={selectedMain} onChange={(e) => setSelectedMain(e.target.value)}>
            <option value="">All</option>
            {PLAYABLE_CLASSES.map((c) => (
              <option key={c.class_id} value={c.name}>{c.name}</option>
            ))}
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
          <span className="ctrl-label">Min Runs</span>
          <select value={minRuns} onChange={(e) => setMinRuns(Number(e.target.value))}>
            {MIN_RUNS_OPTIONS.map((n) => (
              <option key={n} value={n}>{n}+</option>
            ))}
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
          <span className="ctrl-label">Search</span>
          <input
            className="search-input"
            placeholder="Filter classes…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>

      <div className="charts-row col2">
        <div className="chart-card">
          <h3>Win Rate by Main Class</h3>
          <HBarChart
            data={mainBarData}
            colorFn={(label) => classColor(label)}
            valueFormatter={(v) => `${v}%`}
            height={Math.max(160, mainBarData.length * 40)}
          />
        </div>
        <div className="chart-card">
          <h3>Top 15 Combos by Win Rate (≥2 runs)</h3>
          <HBarChart
            data={combosBarData}
            colorFn={(label) => classColor(label.split(' / ')[0])}
            valueFormatter={(v) => `${v}%`}
            height={Math.max(200, combosBarData.length * 36)}
          />
        </div>
      </div>

      <div className="tcard">
        <div className="tcard-head">
          <span className="tcard-title">Class Combinations</span>
          <span className="dim" style={{ fontSize: '.75rem' }}>{filtered.length} combos</span>
        </div>
        <SortableTable
          columns={cols}
          rows={filtered}
          defaultSortKey="total"
          filterText={search}
          filterKeys={['main_class_name', 'sub_class_name']}
        />
      </div>
    </div>
  );
}
