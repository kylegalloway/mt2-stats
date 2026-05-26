import { useQuery } from '@tanstack/react-query';
import { api, type ClassStat, type Run } from '../api/client.js';
import KpiCard from '../components/shared/KpiCard.js';
import SortableTable, { type Column } from '../components/shared/SortableTable.js';
import HBarChart from '../components/charts/HBarChart.js';
import LineChart, { type ReferenceLineSpec } from '../components/charts/LineChart.js';
import { fmtTimeShort, pct, fmtDate, fmtCombo } from '../utils/format.js';
import { classColor } from '../constants.js';

const ROLLING_WINDOW = 10;

export default function Overview() {
  const { data: kpis, isLoading: kLoading } = useQuery({
    queryKey: ['overview'],
    queryFn: () => api.getOverview(),
  });

  const { data: classes } = useQuery({
    queryKey: ['classes'],
    queryFn: () => api.getClasses(),
  });

  const { data: ascension } = useQuery({
    queryKey: ['ascension'],
    queryFn: () => api.getAscension(),
  });

  // Fetch recent runs for timeline
  const { data: runsData } = useQuery({
    queryKey: ['runs-timeline'],
    queryFn: () => api.getRuns({ limit: '200', offset: '0' }),
  });

  if (kLoading || !kpis) return <div className="loading">Loading…</div>;

  // ── Class win rate bar chart ──
  const classBarData = (classes ?? [])
    .filter((c) => c.total >= 2)
    .sort((a, b) => b.win_rate_pct - a.win_rate_pct)
    .slice(0, 20)
    .map((c) => ({
      label: fmtCombo(c.main_class_name, null, c.sub_class_name, null),
      value: Math.round(c.win_rate_pct),
      color: classColor(c.main_class_name),
    }));

  // ── Timeline (runs in ascending date order) ──
  const timeline = [...(runsData?.runs ?? [])].reverse();

  const scoreData = timeline.map((r, i) => ({ x: i + 1, score: r.score }));

  const rollingData = timeline.length >= ROLLING_WINDOW
    ? timeline.slice(ROLLING_WINDOW - 1).map((_, i) => {
        const idx = i + ROLLING_WINDOW - 1;
        const slice = timeline.slice(idx - ROLLING_WINDOW + 1, idx + 1);
        return {
          x: idx + 1,
          rate: Math.round(slice.filter((r) => r.victory).length / ROLLING_WINDOW * 100),
        };
      })
    : [];

  const overallLine: ReferenceLineSpec[] = kpis.win_rate_pct != null
    ? [{ y: Math.round(kpis.win_rate_pct), label: `Overall ${kpis.win_rate_pct.toFixed(1)}%`, color: '#7268a0' }]
    : [];

  // ── Ascension bar ──
  const ascBarData = (ascension ?? [])
    .filter((a) => a.total >= 1)
    .map((a) => ({ label: `Asc ${a.ascension_level}`, value: Math.round(a.win_rate_pct) }));

  // ── Recent runs table ──
  const recentRuns = [...(runsData?.runs ?? [])].slice(0, 20);

  const recentCols: Column<Run>[] = [
    {
      key: 'main_class_name', label: 'Main / Sub',
      render: (_v, row) => (
        <span style={{ color: classColor(row.main_class_name) }}>
          {fmtCombo(row.main_class_name, null, row.sub_class_name, null)}
        </span>
      ),
    },
    {
      key: 'pyre_character_name', label: 'Pyre',
      render: (v) => <span className="dim">{String(v ?? '—')}</span>,
    },
    {
      key: 'victory', label: 'Result',
      render: (v) => v
        ? <span className="badge-win">Win</span>
        : <span className="badge-loss">Loss</span>,
    },
    { key: 'ascension_level', label: 'Asc', render: (v) => <span className="num">{String(v)}</span> },
    { key: 'score', label: 'Score', render: (v) => <span className="num">{String(v)}</span> },
    {
      key: 'num_battles_won', label: 'Battles',
      render: (_v, row) => (
        <span className="num">{row.num_battles_won}/{row.num_battles_total}</span>
      ),
    },
    { key: 'run_time', label: 'Time', render: (v) => <span className="num">{fmtTimeShort(v as number | null)}</span> },
    { key: 'save_date', label: 'Date', render: (v) => <span className="dim">{fmtDate(v as string | null)}</span> },
  ];

  return (
    <div className="content">
      <div className="kpi-row">
        <KpiCard value={kpis.total_runs} label="Total Runs" />
        <KpiCard value={kpis.total_wins} label="Wins" />
        <KpiCard value={`${kpis.win_rate_pct.toFixed(1)}%`} label="Win Rate" />
        <KpiCard value={kpis.avg_score.toLocaleString()} label="Avg Score" />
        <KpiCard value={kpis.best_score.toLocaleString()} label="Best Score" />
        <KpiCard value={kpis.max_ascension} label="Max Ascension" />
        <KpiCard value={fmtTimeShort(kpis.avg_run_time_s)} label="Avg Run Time" />
      </div>

      <div className="charts-row col2">
        <div className="chart-card">
          <h3>Win Rate by Class Combo (top 20, ≥2 runs)</h3>
          <HBarChart
            data={classBarData}
            colorFn={(label) => {
              const main = label.split(' / ')[0];
              return classColor(main);
            }}
            valueFormatter={(v) => `${v}%`}
            height={Math.max(200, classBarData.length * 36)}
          />
        </div>
        <div className="chart-card">
          <h3>Score Over Time</h3>
          <LineChart
            data={scoreData}
            xKey="x"
            series={[{ dataKey: 'score', label: 'Score', color: '#b56cff' }]}
            xTickFormatter={(v) => `#${v}`}
          />
        </div>
      </div>

      <div className="charts-row col2">
        {rollingData.length > 0 && (
          <div className="chart-card">
            <h3>Rolling Win Rate ({ROLLING_WINDOW}-run window)</h3>
            <LineChart
              data={rollingData}
              xKey="x"
              series={[{ dataKey: 'rate', label: 'Win Rate', color: '#52c87a' }]}
              xTickFormatter={(v) => `#${v}`}
              yTickFormatter={(v) => `${v}%`}
              referenceLines={overallLine}
            />
          </div>
        )}
        {ascBarData.length > 0 && (
          <div className="chart-card">
            <h3>Win Rate by Ascension Level</h3>
            <HBarChart
              data={ascBarData}
              color="#9b72cf"
              valueFormatter={(v) => `${v}%`}
              height={Math.max(120, ascBarData.length * 40)}
            />
          </div>
        )}
      </div>

      <div className="section-label">Recent Runs</div>
      <div className="tcard">
        <div className="tcard-head">
          <span className="tcard-title">Last {Math.min(20, recentRuns.length)} Runs</span>
          <span className="dim" style={{ fontSize: '.75rem' }}>{runsData?.total} total</span>
        </div>
        <SortableTable
          columns={recentCols}
          rows={recentRuns}
          defaultSortKey="save_date"
          defaultSortDir="desc"
        />
      </div>
    </div>
  );
}
