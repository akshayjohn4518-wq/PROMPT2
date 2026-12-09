import { CheckCircle2, Clock, Hourglass, RefreshCw, ShieldCheck, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CLAIM_STATUS_LABEL, ClaimStatusBadge } from '../components/claims/ClaimStatusBadge'
import { ReviewerPanel } from '../components/claims/ReviewerPanel'
import { Button } from '../components/ui/Button'
import { Card, CardBody, CardHeader } from '../components/ui/Card'
import { Select } from '../components/ui/FormField'
import { PageHeader } from '../components/ui/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateMessage'
import { useAsync } from '../hooks/useAsync'
import { claimService } from '../services/claimService'
import { formatDateTime } from '../utils/format'

const TILES = [
  { key: 'pending', label: 'Pending', icon: Hourglass, cls: 'text-accent' },
  { key: 'verified', label: 'Verified', icon: CheckCircle2, cls: 'text-success' },
  { key: 'rejected', label: 'Rejected', icon: XCircle, cls: 'text-danger' },
  { key: 'manual_review', label: 'Needs review', icon: Clock, cls: 'text-warning' },
]

export function VerificationPage() {
  const [filter, setFilter] = useState('')
  const stats = useAsync(() => claimService.stats(), [])
  const list = useAsync(() => claimService.list({ limit: 50, ...(filter ? { status: filter } : {}) }), [filter])
  const refresh = () => { stats.reload(); list.reload() }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Ownership verification" title="Verification"
        description="A match is not proof of ownership. Claimants answer questions about private details recorded by the owner; the backend decides. Handover is always a separate step."
        actions={<Button size="sm" icon={RefreshCw} onClick={refresh}>Refresh</Button>} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {TILES.map(({ key, label, icon: Icon, cls }) => (
          <div key={key} className="glass group relative overflow-hidden rounded-xl border border-line p-4 transition-colors hover:border-accent/30" data-testid={`tile-${key}`}>
            <span className="pointer-events-none absolute -right-6 -top-6 size-20 rounded-full bg-accent/10 blur-2xl transition-opacity group-hover:opacity-100 opacity-60" aria-hidden="true" />
            <div className="flex items-center gap-2 text-xs text-fg-muted"><Icon className={`size-4 ${cls}`} aria-hidden="true" />{label}</div>
            <p className="mt-2 text-2xl font-semibold text-fg">{stats.data ? stats.data[key] : '—'}</p>
          </div>
        ))}
      </div>
      {stats.error && <p className="text-sm text-danger">{stats.error}</p>}

      <Card className="glass">
        <CardHeader icon={ShieldCheck} title="Claims" description="Start a claim from a match page."
          action={
            <Select id="claim-filter" aria-label="Filter by status" value={filter} onChange={(e) => setFilter(e.target.value)} className="py-1.5 text-xs">
              <option value="">All statuses</option>
              {Object.entries(CLAIM_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          } />
        <CardBody>
          {list.loading && !list.data ? <LoadingState label="Loading claims…" />
            : list.error ? <ErrorState message={list.error} />
            : list.data.items.length === 0 ? <EmptyState icon={ShieldCheck} title="No claims yet" text="Open a potential match and choose “Start verification”." />
            : (
              <ul className="divide-y divide-line">
                {list.data.items.map((c) => (
                  <li key={c.id} className="-mx-2 flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-3 transition-colors hover:bg-surface-2/60">
                    <div className="min-w-0">
                      <Link to={`/claims/${c.id}`} className="text-sm font-medium text-fg hover:text-accent">
                        {c.match.lost_item_name} ↔ {c.match.found_item_name}
                      </Link>
                      <p className="text-xs text-fg-muted">{c.match.category} · match {c.match.compatibility_score.toFixed(1)} · {c.attempts_used} attempt(s) · {formatDateTime(c.updated_at)}</p>
                    </div>
                    <ClaimStatusBadge status={c.status} />
                  </li>
                ))}
              </ul>
            )}
        </CardBody>
      </Card>

      <ReviewerPanel onChange={refresh} />
    </div>
  )
}
