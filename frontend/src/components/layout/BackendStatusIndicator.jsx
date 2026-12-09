import { useBackendStatus } from '../../hooks/useBackendStatus'
import { StatusBadge } from '../ui/StatusBadge'

const LABELS = {
  checking: { tone: 'neutral', label: 'Connecting…' },
  online: { tone: 'success', label: 'API online' },
  offline: { tone: 'danger', label: 'API offline' },
}

export function BackendStatusIndicator() {
  const { status, error, checkedAt, refresh } = useBackendStatus()
  const { tone, label } = LABELS[status]
  const title =
    status === 'offline'
      ? `${error} — click to retry`
      : checkedAt
        ? `Last checked ${checkedAt.toLocaleTimeString()} — click to recheck`
        : 'Checking backend…'

  return (
    <button type="button" onClick={refresh} title={title} className="rounded-full" aria-live="polite">
      <StatusBadge tone={tone} pulse={status === 'online'}>
        {label}
      </StatusBadge>
    </button>
  )
}
