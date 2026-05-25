import { useStore } from '../../store.js';

const LAST_N_OPTIONS = [
  { label: 'All time', value: '' },
  { label: 'Last 10',  value: '10' },
  { label: 'Last 25',  value: '25' },
  { label: 'Last 50',  value: '50' },
  { label: 'Last 100', value: '100' },
  { label: 'Last 200', value: '200' },
];

export default function GlobalFilters() {
  const { lastN, setLastN } = useStore();

  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
      <span className="ctrl-label">Recency</span>
      <select value={lastN} onChange={(e) => setLastN(e.target.value)}>
        {LAST_N_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}
