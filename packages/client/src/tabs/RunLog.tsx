import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, type Run } from '../api/client.js';
import SortableTable, { type Column } from '../components/shared/SortableTable.js';
import { fmtTime, fmtDate, fmtCombo } from '../utils/format.js';
import { classColor, PLAYABLE_CLASSES } from '../constants.js';

const LIMIT = 50;

export default function RunLog() {
  const [page, setPage]           = useState(1);
  const [result, setResult]       = useState('');
  const [mainClass, setMainClass] = useState('');
  const [endless, setEndless]     = useState('');
  const [search, setSearch]       = useState('');

  // Build query params for the API
  const params: Record<string, string> = {
    limit:  String(LIMIT),
    offset: String((page - 1) * LIMIT),
    is_ftue: '0',
  };
  if (result === 'win')  params.victory = '1';
  if (result === 'loss') params.victory = '0';
  if (mainClass) {
    const cls = PLAYABLE_CLASSES.find((c) => c.name === mainClass);
    if (cls) params.main_class_id = cls.class_id;
  }
  if (endless === '1') params.is_endless = '1';
  if (endless === '0') params.is_endless = '0';

  const { data, isLoading } = useQuery({
    queryKey: ['runs', page, result, mainClass, endless],
    queryFn: () => api.getRuns(params),
  });

  const totalPages = data ? Math.ceil(data.total / LIMIT) : 1;

  // Client-side search filter (on already-fetched page)
  const rows = (data?.runs ?? []).filter((r) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (r.main_class_name ?? '').toLowerCase().includes(q) ||
      (r.sub_class_name  ?? '').toLowerCase().includes(q) ||
      (r.pyre_character_name ?? '').toLowerCase().includes(q)
    );
  });

  const cols: Column<Run>[] = [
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
      render: (v) => <span className="dim" style={{ fontSize: '.78rem' }}>{String(v ?? '—')}</span>,
    },
    {
      key: 'victory', label: 'Result',
      render: (v) => v
        ? <span className="badge-win">Win</span>
        : <span className="badge-loss">Loss</span>,
    },
    { key: 'ascension_level', label: 'Asc',   render: (v) => <span className="num">{String(v)}</span> },
    { key: 'score',           label: 'Score',  render: (v) => <span className="num">{(v as number).toLocaleString()}</span> },
    {
      key: 'num_battles_won', label: 'Battles',
      render: (_v, row) => (
        <span className="num">{row.num_battles_won}/{row.num_battles_total}</span>
      ),
    },
    {
      key: 'is_endless', label: 'Type',
      render: (v) => v
        ? <span className="badge-endless">Endless</span>
        : <span className="dim">—</span>,
    },
    { key: 'run_time',  label: 'Time', render: (v) => <span className="num">{fmtTime(v as number | null)}</span> },
    { key: 'save_date', label: 'Date', render: (v) => <span className="dim">{fmtDate(v as string | null)}</span> },
  ];

  return (
    <div className="content">
      <div className="controls">
        <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
          <span className="ctrl-label">Result</span>
          <select value={result} onChange={(e) => { setResult(e.target.value); setPage(1); }}>
            <option value="">All</option>
            <option value="win">Wins</option>
            <option value="loss">Losses</option>
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
          <span className="ctrl-label">Main Class</span>
          <select value={mainClass} onChange={(e) => { setMainClass(e.target.value); setPage(1); }}>
            <option value="">All</option>
            {PLAYABLE_CLASSES.map((c) => (
              <option key={c.class_id} value={c.name}>{c.name}</option>
            ))}
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
          <span className="ctrl-label">Mode</span>
          <select value={endless} onChange={(e) => { setEndless(e.target.value); setPage(1); }}>
            <option value="">All</option>
            <option value="0">Normal</option>
            <option value="1">Endless</option>
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
          <span className="ctrl-label">Search</span>
          <input
            className="search-input"
            placeholder="Class, pyre…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>

      {isLoading && <div className="loading">Loading…</div>}

      {data && (
        <>
          <div className="tcard">
            <div className="tcard-head">
              <span className="tcard-title">Run Log</span>
              <span className="dim" style={{ fontSize: '.75rem' }}>{data.total} runs</span>
            </div>
            <SortableTable
              columns={cols}
              rows={rows}
              defaultSortKey="save_date"
              defaultSortDir="desc"
            />
          </div>

          {totalPages > 1 && (
            <div className="pagination">
              <button
                className="page-btn"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
              >
                ← Prev
              </button>
              <span className="dim">Page {page} of {totalPages}</span>
              <button
                className="page-btn"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
              >
                Next →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
