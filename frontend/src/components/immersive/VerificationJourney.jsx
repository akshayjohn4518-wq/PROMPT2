import { Check, Gavel, KeyRound, MessageSquareText, Orbit } from 'lucide-react'

const OUTCOME_TONE = {
  verified: { ring: 'border-success/60 bg-success/15 text-success', glow: 'shadow-[0_0_18px_rgba(79,174,127,0.45)]', label: 'Verified' },
  rejected: { ring: 'border-danger/60 bg-danger/15 text-danger', glow: '', label: 'Rejected' },
  manual_review: { ring: 'border-warning/60 bg-warning/15 text-warning', glow: '', label: 'Manual review' },
}

/**
 * Presentational track of a claim's progress. Every step is derived from the
 * claim's real `status`; nothing here decides or predicts an outcome.
 */
export function VerificationJourney({ status, attemptsUsed = 0 }) {
  const order = { pending: 1, questions_generated: 1, submitted: 2, verified: 3, rejected: 3, manual_review: 3 }
  const reached = order[status] ?? 0
  const outcome = OUTCOME_TONE[status]
  const steps = [
    { label: 'Match found', icon: Orbit },
    { label: 'Private questions', icon: KeyRound },
    { label: attemptsUsed > 0 && status === 'questions_generated' ? 'Retry answers' : 'Answers evaluated', icon: MessageSquareText },
    { label: outcome ? outcome.label : 'Decision', icon: Gavel },
  ]

  return (
    <ol className="glass relative grid grid-cols-4 gap-2 rounded-xl border border-line p-4 animate-reveal" aria-label="Verification progress">
      {steps.map(({ label, icon: Icon }, i) => {
        const done = i < reached || (i === 3 && outcome)
        const current = i === reached && !outcome
        const tone =
          i === 3 && outcome
            ? `${outcome.ring} ${outcome.glow}`
            : done
              ? 'border-accent/50 bg-accent/15 text-accent'
              : current
                ? 'border-accent/70 bg-accent/10 text-accent shadow-[0_0_18px_rgba(54,216,242,0.4)]'
                : 'border-line text-fg-subtle'
        return (
          <li key={label} className="relative flex flex-col items-center gap-2 text-center" aria-current={current ? 'step' : undefined}>
            {i > 0 && (
              <span
                className={`absolute right-1/2 top-4 -z-0 h-px w-full -translate-y-1/2 ${i <= reached ? 'bg-gradient-to-r from-accent/60 to-accent/30' : 'bg-line'}`}
                aria-hidden="true"
              />
            )}
            <span className={`relative z-10 grid size-8 place-items-center rounded-full border bg-canvas ${tone}`}>
              {done && !(i === 3 && outcome) ? <Check className="size-4" aria-hidden="true" /> : <Icon className="size-4" aria-hidden="true" />}
            </span>
            <span className={`text-[11px] leading-tight ${current || (i === 3 && outcome) ? 'text-fg' : 'text-fg-muted'}`}>{label}</span>
          </li>
        )
      })}
    </ol>
  )
}
