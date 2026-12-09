import { ChevronLeft, ChevronRight, GitCompareArrows, Info, RefreshCw, ScanSearch } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { MatchCard } from '../components/matches/MatchCard'
import { SCORE_DISCLAIMER } from '../components/matches/MatchParts'
import { Button, LinkButton } from '../components/ui/Button'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateMessage'
import { useAsync } from '../hooks/useAsync'
import { matchService } from '../services/matchService'

const LEVELS = [
  { value: '', label: 'All candidates', min: 60 },
  { value: 'strong', label: 'Strong only', min: 80 },
]
const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'score', label: 'Highest score' },
]
const PAGE_SIZE = 10

export function MatchesPage() {
  const [params, setParams] = useSearchParams()
  const level = params.get('level') ?? ''
  const sort = params.get('sort') ?? 'newest'
  const page = Math.max(1, Number(params.get('page')) || 1)
  const minScore = (LEVELS.find((l) => l.value === level) ?? LEVELS[0]).min

  const { data, loading, error, reload } = useAsync(
    () => matchService.list({ page, page_size: PAGE_SIZE, min_score: minScore, sort }),
    [page, minScore, sort],
  )

  const update = (patch) => {
    const next = new URLSearchParams(window.location.search)
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    if (!('page' in patch)) next.delete('page')
    setParams(next, { replace: true })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-accent">Case board</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-fg sm:text-[28px]">Matches</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-fg-muted">
            Lost and found reports the engine considers compatible, with the evidence for and against each pairing.
          </p>
        </div>
        <LinkButton to="/detective" icon={ScanSearch} size="sm">Run investigation</LinkButton>
      </div>

      <p className="flex items-start gap-2 rounded-lg border border-line bg-surface px-3 py-2.5 text-xs text-fg-muted">
        <Info className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden="true" />
        {SCORE_DISCLAIMER}
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <div role="radiogroup" aria-label="Candidate level" className="inline-flex rounded-lg border border-line bg-surface p-0.5">
          {LEVELS.map((l) => (
            <button
              key={l.value || 'all'}
              type="button"
              role="radio"
              aria-checked={level === l.value}
              onClick={() => update({ level: l.value })}
              className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
                level === l.value ? 'bg-surface-3 text-fg' : 'text-fg-muted hover:text-fg'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-[13px] text-fg-muted">
          Sort
          <select
            value={sort}
            onChange={(e) => update({ sort: e.target.value === 'newest' ? '' : e.target.value })}
            className="h-9 rounded-lg border border-line bg-surface px-2.5 text-[13px] text-fg focus:border-accent focus:outline-none"
          >
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        {data && <p className="ml-auto text-xs text-fg-subtle">{data.total} match{data.total === 1 ? '' : 'es'}</p>}
      </div>

      {loading ? (
        <LoadingState label="Loading matches…" />
      ) : error ? (
        <ErrorState message={error} action={<Button size="sm" icon={RefreshCw} onClick={reload}>Try again</Button>} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={GitCompareArrows}
          title={level ? 'No strong candidates' : 'No matches yet'}
          text={
            level
              ? 'No saved match scores 80 or more. Try showing all candidates.'
              : 'Run an investigation to analyse photos and compare lost reports with found reports. Only pairs scoring 60 or more are saved.'
          }
          action={<LinkButton to="/detective" size="sm" icon={ScanSearch}>Open AI Detective</LinkButton>}
        />
      ) : (
        <>
          <div className="space-y-5">
            {data.items.map((m) => <MatchCard key={m.id} match={m} />)}
          </div>
          {data.total_pages > 1 && (
            <nav className="flex items-center justify-center gap-3" aria-label="Pagination">
              <Button size="sm" icon={ChevronLeft} disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>Previous</Button>
              <span className="text-xs text-fg-muted">Page {page} of {data.total_pages}</span>
              <Button size="sm" disabled={page >= data.total_pages} onClick={() => update({ page: String(page + 1) })}>
                Next <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  )
}
