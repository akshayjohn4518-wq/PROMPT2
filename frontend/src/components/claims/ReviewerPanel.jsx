import { Check, Gavel, KeyRound, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getErrorMessage } from '../../services/apiClient'
import { claimService } from '../../services/claimService'
import { formatDateTime } from '../../utils/format'
import { Button } from '../ui/Button'
import { Card, CardBody, CardHeader } from '../ui/Card'
import { FormField, TextArea, TextInput } from '../ui/FormField'
import { ClaimStatusBadge } from './ClaimStatusBadge'

const RESULT = {
  correct: 'text-success', partially_correct: 'text-warning', incorrect: 'text-danger',
  insufficient: 'text-fg-muted', unavailable: 'text-fg-muted',
}

function ReviewItem({ item, token, reviewer, onDecided }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const c = item.claim
  const open = c.status === 'manual_review'

  async function decide(decision) {
    if (busy) return
    setBusy(decision)
    setError(null)
    try {
      onDecided(await claimService.review(c.id, token, { decision, reason, reviewer_name: reviewer }))
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <li className="rounded-lg border border-line bg-surface-2 p-4" data-testid="review-item">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to={`/claims/${c.id}`} className="text-sm font-medium text-fg hover:text-accent">
          {c.match.lost_item_name} ↔ {c.match.found_item_name}
        </Link>
        <ClaimStatusBadge status={c.status} />
      </div>
      <p className="mt-1 text-xs text-fg-muted">
        {c.claimant_name} · {item.claimant_email} · score {item.verification_score ?? '—'} · {item.usable_clue_count} usable clue(s) · {formatDateTime(c.updated_at)}
      </p>
      {item.question_results.length > 0 && (
        <ul className="mt-3 space-y-2 text-[13px]">
          {item.question_results.map((r, i) => (
            <li key={i}>
              <p className="text-fg-muted">{r.question}</p>
              <p className="text-fg">“{r.answer || '—'}”</p>
              <p className={`text-xs ${RESULT[r.result]}`}>{r.result.replace('_', ' ')} · {r.method} · {r.note}</p>
            </li>
          ))}
        </ul>
      )}
      {item.flags.length > 0 && <ul className="mt-2 text-xs text-warning">{item.flags.map((f, i) => <li key={i}>· {f}</li>)}</ul>}
      {!open && item.decision_reason && (
        <p className="mt-2 text-xs text-fg-muted">Decision: {item.decision_reason}{item.reviewer_name ? ` — ${item.reviewer_name}` : ''}</p>
      )}
      {open && (
        <div className="mt-3 space-y-2">
          <TextArea id={`reason-${c.id}`} rows={2} placeholder="Reason for your decision (recorded)" value={reason}
            onChange={(e) => setReason(e.target.value)} maxLength={500} aria-label="Decision reason" />
          {error && <p className="text-xs text-danger" role="alert">{error}</p>}
          <div className="flex gap-2">
            <Button size="sm" variant="primary" icon={Check} loading={busy === 'approve'} disabled={!!busy || reason.trim().length < 10 || reviewer.trim().length < 2} onClick={() => decide('approve')}>Approve</Button>
            <Button size="sm" icon={X} loading={busy === 'reject'} disabled={!!busy || reason.trim().length < 10 || reviewer.trim().length < 2} onClick={() => decide('reject')}>Reject</Button>
          </div>
        </div>
      )}
    </li>
  )
}

/** Minimal reviewer workflow. The token is kept in component state only and sent as a header. */
export function ReviewerPanel({ onChange }) {
  const [token, setToken] = useState('')
  const [reviewer, setReviewer] = useState('')
  const [items, setItems] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function load(e) {
    e?.preventDefault()
    setBusy(true)
    setError(null)
    try {
      setItems(await claimService.reviewQueue(token))
    } catch (err) {
      setItems(null)
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  function decided(updated) {
    setItems((list) => list.map((i) => (i.claim.id === updated.claim.id ? updated : i)))
    onChange?.()
  }

  const pending = items?.filter((i) => i.claim.status === 'manual_review') ?? []
  const done = items?.filter((i) => i.claim.status !== 'manual_review') ?? []
  return (
    <Card className="glass">
      <CardHeader icon={Gavel} title="Manual review"
        description="For claims that need human judgement. Reviewers see answers and per-question results, never the owner's private clues." />
      <CardBody className="space-y-4">
        <form onSubmit={load} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <FormField id="reviewer-name" label="Reviewer name">
            <TextInput id="reviewer-name" value={reviewer} onChange={(e) => setReviewer(e.target.value)} maxLength={120} autoComplete="off" />
          </FormField>
          <FormField id="reviewer-token" label="Reviewer token">
            <TextInput id="reviewer-token" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" required />
          </FormField>
          <Button type="submit" icon={KeyRound} loading={busy} disabled={busy || !token}>Open queue</Button>
        </form>
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        {items && (
          <>
            <p className="text-xs text-fg-muted">{pending.length} awaiting review · {done.length} recently decided</p>
            {items.length === 0 && <p className="text-sm text-fg-muted">No claims to review.</p>}
            <ul className="space-y-3">
              {[...pending, ...done].map((i) => (
                <ReviewItem key={i.claim.id} item={i} token={token} reviewer={reviewer} onDecided={decided} />
              ))}
            </ul>
          </>
        )}
      </CardBody>
    </Card>
  )
}
