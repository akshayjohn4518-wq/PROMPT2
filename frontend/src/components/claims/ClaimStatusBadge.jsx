const STATUS = {
  pending: { label: 'Pending', cls: 'border-line-strong text-fg-muted' },
  questions_generated: { label: 'Awaiting answers', cls: 'border-accent/30 text-accent' },
  submitted: { label: 'Evaluating', cls: 'border-accent/30 text-accent' },
  verified: { label: 'Verified', cls: 'border-success/30 bg-success-soft text-success' },
  rejected: { label: 'Rejected', cls: 'border-danger/30 bg-danger-soft text-danger' },
  manual_review: { label: 'Requires manual review', cls: 'border-warning/30 bg-warning-soft text-warning' },
}

export const CLAIM_STATUS_LABEL = Object.fromEntries(Object.entries(STATUS).map(([k, v]) => [k, v.label]))

export function ClaimStatusBadge({ status }) {
  const s = STATUS[status] ?? STATUS.pending
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${s.cls}`} data-testid="claim-status">
      {s.label}
    </span>
  )
}
