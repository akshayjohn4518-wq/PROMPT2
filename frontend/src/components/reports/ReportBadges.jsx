import { STATUS_LABELS } from '../../config/reports'

export function ReportTypeBadge({ type }) {
  const lost = type === 'lost'
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider ${
        lost ? 'bg-warning-soft text-warning' : 'bg-accent-soft text-accent'
      }`}
    >
      {lost ? 'Lost' : 'Found'}
    </span>
  )
}

const STATUS_TONE = {
  open: 'border-success/30 text-success',
  matched: 'border-accent/30 text-accent',
  verified: 'border-accent/30 text-accent',
  recovered: 'border-line-strong text-fg-muted',
  closed: 'border-line-strong text-fg-subtle',
}

export function ReportStatusBadge({ status }) {
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${STATUS_TONE[status] ?? STATUS_TONE.closed}`}>
      {STATUS_LABELS[status] ?? status}
    </span>
  )
}
