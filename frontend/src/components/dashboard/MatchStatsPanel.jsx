import { ArrowRight, CircleDashed, GitCompareArrows, ScanSearch, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAsync } from '../../hooks/useAsync'
import { matchService } from '../../services/matchService'

const TILES = [
  { key: 'matches_total', label: 'Potential matches', icon: GitCompareArrows, to: '/matches' },
  { key: 'strong_candidates', label: 'Strong candidates', icon: Sparkles, to: '/matches?level=strong' },
  { key: 'images_analyzed', label: 'Photos analysed', icon: ScanSearch, to: '/detective' },
  { key: 'awaiting_analysis', label: 'Awaiting analysis', icon: CircleDashed, to: '/detective' },
]

/** Matching statistics from the backend, shown on the Overview page. */
export function MatchStatsPanel() {
  const { data, loading, error, reload } = useAsync(() => matchService.stats(), [])

  return (
    <section aria-label="Matching statistics">
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {TILES.map(({ key, label, icon: Icon, to }) => (
          <li key={key}>
            <Link to={to} className="group block rounded-xl border border-line bg-surface p-4 transition-colors hover:border-line-strong">
              <div className="flex items-center justify-between text-fg-muted">
                <span className="text-[13px]">{label}</span>
                <Icon className="size-4 text-accent" aria-hidden="true" />
              </div>
              <p className="mt-3 font-mono text-3xl font-medium tracking-tight text-fg" data-testid={`mstat-${key}`}>
                {loading ? <span className="inline-block h-8 w-10 animate-pulse rounded bg-surface-2" /> : error ? '—' : data[key]}
              </p>
              <p className="mt-1 flex items-center gap-1 text-[11px] text-fg-subtle group-hover:text-accent">
                View <ArrowRight className="size-3" aria-hidden="true" />
              </p>
            </Link>
          </li>
        ))}
      </ul>
      {error && (
        <p className="mt-3 text-xs text-danger">
          Matching statistics unavailable: {error}{' '}
          <button type="button" onClick={reload} className="underline">Retry</button>
        </p>
      )}
    </section>
  )
}
