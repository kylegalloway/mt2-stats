import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client.js';

export default function Header() {
  const { data } = useQuery({
    queryKey: ['overview-header'],
    queryFn: () => api.getOverview(),
    refetchInterval: 15_000,
  });

  return (
    <header className="header">
      <div className="header-brand">
        <span className="header-skull">🔥</span>
        <div>
          <div className="header-title">Pyre Codex</div>
          <div className="header-sub">Monster Train 2 — Run Analytics</div>
        </div>
      </div>
      <div className="header-meta">
        {data && (
          <>
            <span>{data.total_runs} runs</span>
            <span className="dim">·</span>
            <span>{data.win_rate_pct.toFixed(1)}% win rate</span>
          </>
        )}
      </div>
    </header>
  );
}
