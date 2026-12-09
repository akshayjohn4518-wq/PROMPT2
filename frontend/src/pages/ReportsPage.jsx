import { ChevronLeft, ChevronRight, FilePlus2, FolderSearch, RefreshCw, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ReportCard } from '../components/reports/ReportCard'
import { Button, LinkButton } from '../components/ui/Button'
import { Select, TextInput } from '../components/ui/FormField'
import { PageHeader } from '../components/ui/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateMessage'
import { CATEGORIES } from '../config/reports'
import { useAsync } from '../hooks/useAsync'
import { reportService } from '../services/reportService'

const PAGE_SIZE = 12
const TYPES = [
  { value: '', label: 'All' },
  { value: 'lost', label: 'Lost' },
  { value: 'found', label: 'Found' },
]

export function ReportsPage() {
  const [params, setParams] = useSearchParams()
  const type = params.get('type') ?? ''
  const category = params.get('category') ?? ''
  const q = params.get('q') ?? ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const [search, setSearch] = useState(q)

  // Build from the live URL at call time, never a render-time copy: a debounced search
  // firing after "Clear" would otherwise restore the old filters.
  const update = (patch) => {
    const next = new URLSearchParams(window.location.search)
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    if (!('page' in patch)) next.delete('page')
    setParams(next, { replace: true })
  }

  // Debounce the search box into the URL.
  useEffect(() => {
    if (search.trim() === q) return undefined
    const t = setTimeout(() => update({ q: search.trim() }), 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const { data, loading, error, reload } = useAsync(
    () => reportService.list({ page, page_size: PAGE_SIZE, report_type: type, category, q }),
    [page, type, category, q],
  )

  const filtered = Boolean(type || category || q)

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Case Files"
        title="Reports"
        description="Every lost and found report on file. Private clues and contact details are never shown here."
        actions={
          <LinkButton to="/report" variant="primary" icon={FilePlus2}>
            New report
          </LinkButton>
        }
      />

      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden="true" />
          <TextInput id="report-search" type="search" aria-label="Search by item name" placeholder="Search by item name" value={search} onChange={(e) => setSearch(e.target.value)} maxLength={100} className="pl-9" />
        </div>
        <div role="radiogroup" aria-label="Report type" className="flex rounded-lg border border-line bg-surface-2 p-1">
          {TYPES.map((t) => (
            <button
              key={t.value || 'all'}
              type="button"
              role="radio"
              aria-checked={type === t.value}
              onClick={() => update({ type: t.value })}
              className={`flex-1 rounded-md px-4 py-1.5 text-[13px] font-medium transition-colors ${type === t.value ? 'bg-surface-3 text-fg' : 'text-fg-muted hover:text-fg'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <Select id="category-filter" aria-label="Filter by category" value={category} onChange={(e) => update({ category: e.target.value })} className="lg:w-48">
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
        {filtered && (
          <Button variant="ghost" size="sm" icon={X} onClick={() => { setSearch(''); setParams({}, { replace: true }) }}>
            Clear
          </Button>
        )}
      </div>

      {loading && !data ? (
        <LoadingState label="Loading reports…" />
      ) : error ? (
        <ErrorState message={error} action={<Button size="sm" icon={RefreshCw} onClick={reload}>Try again</Button>} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={FolderSearch}
          title={filtered ? 'No reports match these filters' : 'No reports yet'}
          text={filtered ? 'Try a different search term or clear the filters.' : 'Reports appear here as soon as someone files one.'}
          action={!filtered && <LinkButton to="/report" size="sm" icon={FilePlus2}>File the first report</LinkButton>}
        />
      ) : (
        <>
          <p className="text-xs text-fg-subtle" aria-live="polite">
            {data.total} report{data.total === 1 ? '' : 's'}
            {loading && ' · refreshing…'}
          </p>
          <ul className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-3 ${loading ? 'opacity-60' : ''}`}>
            {data.items.map((r) => (
              <li key={r.id}>
                <ReportCard report={r} />
              </li>
            ))}
          </ul>
          {data.total_pages > 1 && (
            <nav className="flex items-center justify-between gap-3" aria-label="Pagination">
              <Button size="sm" icon={ChevronLeft} disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>
                Previous
              </Button>
              <span className="font-mono text-xs text-fg-muted">
                Page {data.page} of {data.total_pages}
              </span>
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
