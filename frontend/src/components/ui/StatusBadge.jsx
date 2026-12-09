const TONES = {
  success: { dot: 'bg-success', text: 'text-success', bg: 'bg-success-soft' },
  warning: { dot: 'bg-warning', text: 'text-warning', bg: 'bg-warning-soft' },
  danger: { dot: 'bg-danger', text: 'text-danger', bg: 'bg-danger-soft' },
  neutral: { dot: 'bg-fg-subtle', text: 'text-fg-muted', bg: 'bg-surface-2' },
  accent: { dot: 'bg-accent', text: 'text-accent', bg: 'bg-accent-soft' },
}

export function StatusDot({ tone = 'neutral', pulse = false }) {
  const t = TONES[tone]
  return (
    <span className="relative flex size-2" aria-hidden="true">
      {pulse && <span className={`absolute inline-flex size-full animate-ping rounded-full opacity-60 ${t.dot}`} />}
      <span className={`relative inline-flex size-2 rounded-full ${t.dot}`} />
    </span>
  )
}

export function StatusBadge({ tone = 'neutral', pulse = false, children }) {
  const t = TONES[tone]
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium ${t.bg} ${t.text}`}>
      <StatusDot tone={tone} pulse={pulse} />
      {children}
    </span>
  )
}
