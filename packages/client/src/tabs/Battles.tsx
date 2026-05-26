import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, type Run, type RunDetail } from '../api/client.js';
import SortableTable, { type Column } from '../components/shared/SortableTable.js';
import LineChart from '../components/charts/LineChart.js';
import HBarChart from '../components/charts/HBarChart.js';
import { fmtDate, fmtCombo, pct } from '../utils/format.js';
import { classColor } from '../constants.js';

export default function Battles() {
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const LIMIT = 50;

  const { data: runsData, isLoading: runsLoading } = useQuery({
    queryKey: ['runs-battles', page],
    queryFn: () => api.getRuns({ limit: String(LIMIT), offset: String((page - 1) * LIMIT), is_ftue: '0' }),
  });

  const { data: runDetail, isLoading: detailLoading } = useQuery({
    queryKey: ['run-detail', selectedRunId],
    queryFn: () => api.getRun(selectedRunId!),
    enabled: selectedRunId != null,
  });

  const totalPages = runsData ? Math.ceil(runsData.total / LIMIT) : 1;

  const runCols: Column<Run>[] = [
    {
      key: 'id', label: 'Run',
      render: (_v, row) => (
        <button
          onClick={() => setSelectedRunId(row.id === selectedRunId ? null : row.id)}
          style={{
            background: row.id === selectedRunId ? 'rgba(181,108,255,.15)' : 'none',
            border: `1px solid ${row.id === selectedRunId ? 'var(--gold)' : 'var(--border2)'}`,
            color: row.id === selectedRunId ? 'var(--gold2)' : 'var(--text)',
            padding: '.2rem .6rem', borderRadius: 4, cursor: 'pointer', fontSize: '.78rem',
          }}
        >
          {row.id === selectedRunId ? '▼ Selected' : '▶ View'}
        </button>
      ),
    },
    {
      key: 'main_class_name', label: 'Main / Sub',
      render: (_v, row) => (
        <span style={{ color: classColor(row.main_class_name) }}>
          {fmtCombo(row.main_class_name, null, row.sub_class_name, null)}
        </span>
      ),
    },
    {
      key: 'victory', label: 'Result',
      render: (v) => v ? <span className="badge-win">Win</span> : <span className="badge-loss">Loss</span>,
    },
    { key: 'ascension_level', label: 'Asc',  render: (v) => <span className="num">{String(v)}</span> },
    { key: 'score',           label: 'Score', render: (v) => <span className="num">{(v as number).toLocaleString()}</span> },
    {
      key: 'num_battles_won', label: 'Battles',
      render: (_v, row) => <span className="num">{row.num_battles_won}/{row.num_battles_total}</span>,
    },
    { key: 'save_date', label: 'Date', render: (v) => <span className="dim">{fmtDate(v as string | null)}</span> },
  ];

  return (
    <div className="content">
      <div className="section-label">Select a Run</div>
      {runsLoading && <div className="loading">Loading…</div>}

      {runsData && (
        <>
          <div className="tcard">
            <div className="tcard-head">
              <span className="tcard-title">Runs</span>
              <span className="dim" style={{ fontSize: '.75rem' }}>{runsData.total} total — click ▶ View to inspect battles</span>
            </div>
            <SortableTable
              columns={runCols}
              rows={runsData.runs}
              defaultSortKey="save_date"
              defaultSortDir="desc"
              maxHeight="320px"
            />
          </div>

          {totalPages > 1 && (
            <div className="pagination">
              <button className="page-btn" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>← Prev</button>
              <span className="dim">Page {page} of {totalPages}</span>
              <button className="page-btn" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}>Next →</button>
            </div>
          )}
        </>
      )}

      {selectedRunId && (
        <>
          <div className="section-label">Run Detail</div>
          {detailLoading && <div className="loading">Loading detail…</div>}
          {runDetail && <RunDetailPanel run={runDetail} />}
        </>
      )}
    </div>
  );
}

// ─── Run detail panel ─────────────────────────────────────────────────────────

function RunDetailPanel({ run }: { run: RunDetail }) {
  const hpData    = run.hp_over_time.map((p) => ({ x: p.battle_index, hp: p.hp }));
  const goldData  = run.gold_over_time.map((p) => ({ x: p.battle_index, gold: p.gold }));
  const healthLostData = run.battles.map((b) => ({
    label: `B${b.loop_index + 1}-${b.battle_index + 1}`,
    value: b.health_lost,
  }));

  type BattleRow = typeof run.battles[number];

  const battleCols: Column<BattleRow>[] = [
    {
      key: 'loop_index', label: 'Loop',
      render: (v) => <span className="num">{(v as number) + 1}</span>,
    },
    {
      key: 'battle_index', label: 'Battle',
      render: (v) => <span className="num">{(v as number) + 1}</span>,
    },
    { key: 'turns_lasted',      label: 'Turns Lasted', render: (v) => <span className="num">{v == null ? '—' : String(v)}</span> },
    { key: 'total_turns',       label: 'Total Turns',  render: (v) => <span className="num">{v == null ? '—' : String(v)}</span> },
    {
      key: 'health_lost', label: 'HP Lost',
      render: (v) => <span className={`num ${(v as number) > 0 ? 'loss' : 'win'}`}>{String(v)}</span>,
    },
    {
      key: 'boss_hp_remaining', label: 'Boss HP%',
      render: (v) => {
        const hp = v as number;
        return <span className={`pct ${hp > 0 ? 'loss' : 'win'}`}>{pct(hp * 100)}</span>;
      },
    },
    {
      key: 'titan_trial', label: 'Titan Trial',
      render: (v) => v ? <span className="badge-win">Yes</span> : <span className="dim">—</span>,
    },
  ];

  type CardRow = { card_data_id: string; purified: number };
  type BlessingRow = { relic_data_id: string };

  return (
    <div>
      {/* Run header */}
      <div className="tcard" style={{ marginBottom: '1rem' }}>
        <div className="run-detail-header">
          <span className="class-combo" style={{ color: classColor(run.main_class_name) }}>
            {fmtCombo(run.main_class_name, null, run.sub_class_name, null)}
          </span>
          {run.pyre_character_name && (
            <span className="class-sub">Pyre: {run.pyre_character_name}</span>
          )}
          <span className="class-sub">Asc {run.ascension_level}</span>
          {run.victory
            ? <span className="badge-win">Win</span>
            : <span className="badge-loss">Loss</span>}
          {run.is_endless ? <span className="badge-endless">Endless</span> : null}
          <span className="num" style={{ marginLeft: 'auto' }}>
            Score: {run.score.toLocaleString()}
          </span>
          <span className="dim">{fmtDate(run.save_date)}</span>
        </div>
      </div>

      {/* Charts */}
      <div className="charts-row eq2">
        {hpData.length > 0 && (
          <div className="chart-card">
            <h3>HP Over Time</h3>
            <LineChart
              data={hpData as Record<string, unknown>[]}
              xKey="x"
              series={[{ dataKey: 'hp', label: 'HP', color: '#52c87a' }]}
              xTickFormatter={(v) => `B${v}`}
              height={220}
            />
          </div>
        )}
        {goldData.length > 0 && (
          <div className="chart-card">
            <h3>Gold Over Time</h3>
            <LineChart
              data={goldData as Record<string, unknown>[]}
              xKey="x"
              series={[{ dataKey: 'gold', label: 'Gold', color: '#c9903c' }]}
              xTickFormatter={(v) => `B${v}`}
              height={220}
            />
          </div>
        )}
      </div>

      {healthLostData.length > 0 && (
        <div className="charts-row col1">
          <div className="chart-card">
            <h3>HP Lost per Battle</h3>
            <HBarChart
              data={healthLostData}
              color="#e0605c"
              height={Math.max(120, healthLostData.length * 36)}
            />
          </div>
        </div>
      )}

      {/* Battle table */}
      {run.battles.length > 0 && (
        <div className="tcard">
          <div className="tcard-head">
            <span className="tcard-title">Battle Results</span>
            <span className="dim" style={{ fontSize: '.75rem' }}>{run.battles.length} battles</span>
          </div>
          <SortableTable
            columns={battleCols}
            rows={run.battles}
            defaultSortKey="battle_index"
            defaultSortDir="asc"
            maxHeight="360px"
          />
        </div>
      )}

      {/* Cards & Blessings */}
      <div className="charts-row eq2">
        {run.cards.length > 0 && (
          <div className="tcard" style={{ margin: 0 }}>
            <div className="tcard-head">
              <span className="tcard-title">Final Deck ({run.cards.length} cards)</span>
            </div>
            <SortableTable
              columns={[
                {
                  key: 'card_data_id', label: 'Card',
                  render: (v) => <span style={{ fontSize: '.8rem' }}>{formatCardName(v as string)}</span>,
                },
                {
                  key: 'purified', label: 'Purified',
                  render: (v) => v ? <span className="badge-win" style={{ fontSize: '.7rem' }}>✓</span> : <span className="dim">—</span>,
                },
              ] as Column<CardRow>[]}
              rows={run.cards}
              defaultSortKey="card_data_id"
              defaultSortDir="asc"
              maxHeight="320px"
            />
          </div>
        )}
        {run.blessings.length > 0 && (
          <div className="tcard" style={{ margin: 0 }}>
            <div className="tcard-head">
              <span className="tcard-title">Blessings ({run.blessings.length})</span>
            </div>
            <SortableTable
              columns={[
                {
                  key: 'relic_data_id', label: 'Blessing',
                  render: (v) => <span style={{ fontSize: '.8rem' }}>{formatCardName(v as string)}</span>,
                },
              ] as Column<BlessingRow>[]}
              rows={run.blessings}
              defaultSortKey="relic_data_id"
              defaultSortDir="asc"
              maxHeight="320px"
            />
          </div>
        )}
      </div>
    </div>
  );
}

function formatCardName(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
