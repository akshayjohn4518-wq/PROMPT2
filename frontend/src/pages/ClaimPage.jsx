import { ArrowLeft, CheckCircle2, Clock, Hand, Lock, RefreshCw, Send, ShieldAlert, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { ClaimStatusBadge } from '../components/claims/ClaimStatusBadge'
import { VerificationJourney } from '../components/immersive/VerificationJourney'
import { Button, LinkButton } from '../components/ui/Button'
import { Card, CardBody, CardHeader } from '../components/ui/Card'
import { FormField, TextArea, TextInput } from '../components/ui/FormField'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateMessage'
import { useAsync } from '../hooks/useAsync'
import { getErrorMessage } from '../services/apiClient'
import { claimService } from '../services/claimService'
import { formatDateTime } from '../utils/format'

const OUTCOME = {
  verified: { icon: CheckCircle2, cls: 'border-success/30 bg-success-soft text-success', title: 'Ownership verified' },
  rejected: { icon: XCircle, cls: 'border-danger/30 bg-danger-soft text-danger', title: 'Claim rejected' },
  manual_review: { icon: Clock, cls: 'border-warning/30 bg-warning-soft text-warning', title: 'Requires manual review' },
  retry: { icon: ShieldAlert, cls: 'border-danger/30 bg-danger-soft text-danger', title: 'Answers not accepted' },
}

function Outcome({ decision }) {
  if (!decision) return null
  const o = OUTCOME[decision.outcome]
  const Icon = o.icon
  return (
    <div className={`flex items-start gap-3 rounded-xl border p-4 animate-materialize ${o.cls}`} role="status" data-testid="claim-outcome">
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div>
        <p className="text-sm font-semibold">{o.title}{decision.decided_by === 'reviewer' ? ' (by a reviewer)' : ''}</p>
        <p className="mt-1 text-sm text-fg">{decision.assessment}</p>
        <p className="mt-1 text-[13px] text-fg-muted">{decision.recommendation}</p>
      </div>
    </div>
  )
}

function AnswerForm({ claim, initialEmail, onDone }) {
  const [email, setEmail] = useState(initialEmail ?? '')
  const [answers, setAnswers] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function submit(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const updated = await claimService.submit(claim.match.match_id, {
        claim_id: claim.id,
        claimant_name: claim.claimant_name,
        claimant_email: email,
        answers: claim.questions.map((q) => ({ question_id: q.id, answer: answers[q.id] ?? '' })),
      })
      setAnswers({})
      onDone(updated)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const answered = claim.questions.filter((q) => (answers[q.id] ?? '').trim()).length
  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="flex items-center gap-3" aria-hidden="true">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full bg-gradient-to-r from-violet to-accent transition-[width] duration-500" style={{ width: `${(answered / claim.questions.length) * 100}%` }} />
        </div>
        <span className="font-mono text-[11px] text-fg-muted">{answered}/{claim.questions.length} answered</span>
      </div>
      {claim.questions.map((q, i) => {
        const has = Boolean((answers[q.id] ?? '').trim())
        return (
        <div key={q.id} className={`relative rounded-xl border p-4 pl-14 transition-colors animate-reveal ${has ? 'border-accent/30 bg-accent-soft/30' : 'border-line bg-surface-2/40'}`} style={{ animationDelay: `${i * 90}ms` }}>
        <span className={`absolute left-4 top-4 grid size-7 place-items-center rounded-full border font-mono text-xs ${has ? 'border-accent/60 bg-accent/15 text-accent shadow-[0_0_12px_rgba(54,216,242,0.35)]' : 'border-line-strong text-fg-muted'}`} aria-hidden="true">{i + 1}</span>
        <FormField id={`answer-${q.id}`} label={q.text}
          hint={q.answer_kind === 'identifier' ? 'Type the number or code exactly as it appears.' : 'Describe it in your own words. Wording does not need to match exactly.'}>
          {q.answer_kind === 'identifier' ? (
            <TextInput id={`answer-${q.id}`} value={answers[q.id] ?? ''} maxLength={500} required autoComplete="off"
              onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))} disabled={busy} />
          ) : (
            <TextArea id={`answer-${q.id}`} rows={2} value={answers[q.id] ?? ''} maxLength={500} required
              onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))} disabled={busy} />
          )}
        </FormField>
        </div>
        )
      })}
      <FormField id="confirm-email" label="Confirm your email" hint="Must be the email you used to start this claim.">
        <TextInput id="confirm-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={254} disabled={busy} />
      </FormField>
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" icon={Send} loading={busy} disabled={busy}>
          {busy ? 'Evaluating answers…' : 'Submit answers'}
        </Button>
        <span className="text-xs text-fg-muted">
          {claim.attempts_remaining} attempt{claim.attempts_remaining === 1 ? '' : 's'} remaining. If you don&apos;t know an answer, say so.
        </span>
      </div>
    </form>
  )
}

export function ClaimPage() {
  const { claimId } = useParams()
  const location = useLocation()
  const { data, loading, error, status, reload } = useAsync(() => claimService.get(claimId), [claimId])
  const [override, setOverride] = useState(null)
  const claim = override && override.id === data?.id ? override : data

  const back = (
    <LinkButton to="/verification" variant="ghost" size="sm" icon={ArrowLeft} className="-ml-3">Verification</LinkButton>
  )
  if (loading && !claim) return <div className="space-y-6">{back}<LoadingState label="Loading claim…" /></div>
  if (status === 404 || status === 422)
    return <div className="space-y-6">{back}<EmptyState title="Claim not found" text="No claim exists with this ID." /></div>
  if (error) return <div className="space-y-6">{back}<ErrorState message={error} action={<Button size="sm" icon={RefreshCw} onClick={reload}>Try again</Button>} /></div>

  const canAnswer = claim.status === 'questions_generated' && claim.attempts_remaining > 0 && claim.questions.length > 0
  return (
    <div className="space-y-6">
      {back}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-accent">Ownership claim</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-fg">{claim.match.lost_item_name}</h1>
          <p className="mt-1 text-sm text-fg-muted">
            Claimed by {claim.claimant_name} · started {formatDateTime(claim.created_at)} ·{' '}
            <Link to={`/matches/${claim.match.match_id}`} className="text-accent hover:underline">view match</Link>
          </p>
        </div>
        <ClaimStatusBadge status={claim.status} />
      </div>

      <VerificationJourney status={claim.status} attemptsUsed={claim.attempts_used} />

      <Outcome decision={claim.decision} />

      {canAnswer && (
        <Card className="glass">
          <CardHeader icon={Lock} title="Answer the verification questions"
            description="These questions are about private details the owner recorded when reporting the item. They are not visible in the public report or photo." />
          <CardBody><AnswerForm claim={claim} initialEmail={location.state?.email} onDone={setOverride} /></CardBody>
        </Card>
      )}

      {!canAnswer && claim.questions.length > 0 && (
        <Card>
          <CardHeader title="Questions asked" description="Answers are evaluated by the backend; expected answers are never shown." />
          <CardBody>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-fg-muted">
              {claim.questions.map((q) => <li key={q.id}>{q.text}</li>)}
            </ol>
          </CardBody>
        </Card>
      )}

      <p className="flex items-start gap-2 text-xs text-fg-muted">
        <Hand className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        Verification does not authorise a physical handover. Handover is a separate confirmation step.
        Attempts used: {claim.attempts_used} of {claim.attempts_used + claim.attempts_remaining}.
      </p>
    </div>
  )
}
