import { ArrowRight, FolderOpen, HandHelping, Layers, SearchX } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAsync } from '../../hooks/useAsync'
import { reportService } from '../../services/reportService'

const TILES = [
  { key: 'total', label: 'Total reports', icon: Layers, to: '/reports' },
  { key: 'lost', label: 'Lost reports', icon: SearchX, to: '/reports?type=lost' },
  { key: 'found', label: 'Found reports', icon: HandHelping, to: '/reports?type=found' },
  { key: 'open', label: 'Open cases', icon: FolderOpen, to: '/reports' },
]

export function ReportStatsPanel() {
  const { data, loading, error, reload } = useAsync(() => reportService.stats(), [])

  return (
    <section aria-label="Report statistics">
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {TILES.map(({ key, label, icon: Icon, to }) => (
          <li key={key}>
            <Link to={to} className="group block rounded-xl border border-line bg-surface p-4 transition-colors hover:border-line-strong">
              <div className="flex items-center justify-between text-fg-muted">
                <span className="text-[13px]">{label}</span>
                <Icon className="size-4" aria-hidden="true" />
              </div>
              <p className="mt-3 font-mono text-3xl font-medium tracking-tight text-fg" data-testid={`stat-${key}`}>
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
          Statistics unavailable: {error}{' '}
          <button type="button" onClick={reload} className="underline">Retry</button>
        </p>
      )}
    </section>
  )
}
