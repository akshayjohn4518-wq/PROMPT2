import { AlertTriangle, CheckCircle2, HelpCircle, Sparkles } from 'lucide-react'

export const CLASSIFICATION = {
  strong: { label: 'Strong candidate', badge: 'bg-success-soft text-success border-success/30', bar: 'bg-success', ring: 'border-success/40' },
  possible: { label: 'Possible candidate', badge: 'bg-warning-soft text-warning border-warning/30', bar: 'bg-warning', ring: 'border-warning/30' },
  low: { label: 'Low compatibility', badge: 'bg-surface-2 text-fg-muted border-line-strong', bar: 'bg-fg-subtle', ring: 'border-line' },
}

export const SCORE_DISCLAIMER =
  'Compatibility scores are heuristics from 0 to 100, not probabilities. A high score means the reports are worth checking, not that the items are the same.'

export function ClassificationBadge({ classification }) {
  const c = CLASSIFICATION[classification] ?? CLASSIFICATION.low
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${c.badge}`} data-testid="match-classification">
      {c.label}
    </span>
  )
}

/** Overall score: a number out of 100, deliberately not shown as a percentage. */
export function ScoreBlock({ score, classification, size = 'md' }) {
  const c = CLASSIFICATION[classification] ?? CLASSIFICATION.low
  return (
    <div className="flex flex-col items-center gap-1.5 text-center">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-fg-subtle">Compatibility</p>
      <p className={`font-mono font-medium tracking-tight text-fg ${size === 'lg' ? 'text-4xl' : 'text-3xl'}`} data-testid="match-score">
        {Number(score).toFixed(1)}
        <span className="text-sm text-fg-subtle"> / 100</span>
      </p>
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
        <div className={`h-full rounded-full ${c.bar}`} style={{ width: `${Math.min(100, score)}%` }} />
      </div>
      <ClassificationBadge classification={classification} />
    </div>
  )
}

const COMPONENTS = [
  { key: 'visual', label: 'Visual' },
  { key: 'description', label: 'Description' },
  { key: 'location', label: 'Location' },
  { key: 'time', label: 'Time' },
]

export function ScoreBreakdown({ scores }) {
  return (
    <dl className="space-y-2.5" aria-label="Score breakdown">
      {COMPONENTS.map(({ key, label }) => {
        const value = scores[key]
        const weight = Math.round((scores.weights?.[key] ?? 0) * 100)
        return (
          <div key={key}>
            <div className="flex items-baseline justify-between text-xs">
              <dt className="text-fg-muted">
                {label} <span className="text-fg-subtle">· weight {weight}%</span>
              </dt>
              <dd className="font-mono text-fg" data-testid={`score-${key}`}>{value.toFixed(1)}</dd>
            </div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
              <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, value)}%` }} />
            </div>
          </div>
        )
      })}
    </dl>
  )
}

export function EvidenceList({ title, items, tone = 'match', empty, limit }) {
  const shown = limit ? items.slice(0, limit) : items
  const Icon = tone === 'match' ? CheckCircle2 : tone === 'conflict' ? AlertTriangle : HelpCircle
  const color = tone === 'match' ? 'text-success' : tone === 'conflict' ? 'text-warning' : 'text-fg-subtle'
  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-fg-subtle">{title}</p>
      {shown.length ? (
        <ul className="mt-2 space-y-1.5">
          {shown.map((item, i) => (
            <li key={i} className="flex gap-2 text-[13px] leading-5 text-fg-muted">
              <Icon className={`mt-0.5 size-3.5 shrink-0 ${color}`} aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
          {limit && items.length > limit && <li className="pl-5.5 text-xs text-fg-subtle">+{items.length - limit} more</li>}
        </ul>
      ) : (
        <p className="mt-2 text-[13px] text-fg-subtle">{empty}</p>
      )}
    </div>
  )
}

const RECOMMENDATION = {
  worth_verifying: 'Worth verifying',
  needs_more_information: 'Needs more information',
  unlikely_match: 'Unlikely match',
}

export function AIExplanation({ explanation, status, full = false }) {
  if (!explanation) {
    return (
      <div className="rounded-lg border border-line bg-canvas px-3 py-2.5 text-xs text-fg-muted">
        <Sparkles className="mr-1.5 inline size-3.5 text-fg-subtle" aria-hidden="true" />
        {status === 'pending'
          ? 'Gemini explanation queued for the next investigation run.'
          : 'AI explanation unavailable for this pair. The scores above are deterministic and still valid.'}
      </div>
    )
  }
  return (
    <div className="space-y-3 rounded-lg border border-accent/20 bg-accent-soft/40 p-3.5" data-testid="ai-explanation">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="size-3.5 text-accent" aria-hidden="true" />
        <p className="text-xs font-medium text-fg">Gemini comparison</p>
        <span className="rounded border border-line-strong px-1.5 py-0.5 text-[10px] text-fg-muted">
          {RECOMMENDATION[explanation.recommendation] ?? explanation.recommendation}
        </span>
        <span className="text-[10px] text-fg-subtle">explanation confidence: {explanation.explanation_confidence}</span>
      </div>
      <p className="text-[13px] leading-5 text-fg-muted">{explanation.summary}</p>
      {full && (
        <>
          <p className="text-xs text-fg-subtle">{explanation.recommendation_reason}</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <EvidenceList title="AI: matching" items={explanation.matching_evidence} empty="None noted." />
            <EvidenceList title="AI: conflicting" items={explanation.conflicting_evidence} tone="conflict" empty="None noted." />
            <EvidenceList title="AI: missing" items={explanation.missing_information} tone="missing" empty="None noted." />
          </div>
        </>
      )}
    </div>
  )
}
