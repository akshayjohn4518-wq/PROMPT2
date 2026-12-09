import { Bot, Database, RefreshCw, Server, Activity } from 'lucide-react'
import { useBackendStatus } from '../../hooks/useBackendStatus'
import { useIntegrations } from '../../hooks/useIntegrations'
import { Button } from '../ui/Button'
import { Card, CardBody, CardHeader } from '../ui/Card'
import { StatusBadge } from '../ui/StatusBadge'

const INTEGRATION_TONE = {
  connected: { tone: 'success', label: 'Connected' },
  not_configured: { tone: 'warning', label: 'Not configured' },
  error: { tone: 'danger', label: 'Error' },
}

function StatusRow({ icon: Icon, name, badge, detail, meta }) {
  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-2 text-fg-muted">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-fg">{name}</p>
          <p className="mt-0.5 text-[13px] leading-5 break-words text-fg-muted">{detail}</p>
        </div>
      </div>
      <div className="flex items-center gap-3 pl-12 sm:pl-0">
        {meta && <span className="font-mono text-xs text-fg-subtle">{meta}</span>}
        {badge}
      </div>
    </li>
  )
}

function IntegrationRow({ icon, integration, loading }) {
  if (!integration) {
    return (
      <StatusRow
        icon={icon}
        name={icon === Bot ? 'Google Gemini' : 'Supabase'}
        detail={loading ? 'Probing provider…' : 'Status unavailable.'}
        badge={<StatusBadge tone="neutral">{loading ? 'Checking' : 'Unknown'}</StatusBadge>}
      />
    )
  }
  const { tone, label } = INTEGRATION_TONE[integration.status] ?? INTEGRATION_TONE.error
  return (
    <StatusRow
      icon={icon}
      name={integration.name === 'Gemini' ? 'Google Gemini' : integration.name}
      detail={integration.detail}
      meta={integration.latency_ms != null ? `${integration.latency_ms} ms` : null}
      badge={<StatusBadge tone={tone}>{label}</StatusBadge>}
    />
  )
}

export function SystemStatusPanel() {
  const backend = useBackendStatus()
  const online = backend.status === 'online'
  const integrations = useIntegrations({ enabled: online })

  const backendBadge = {
    checking: <StatusBadge tone="neutral">Checking</StatusBadge>,
    online: <StatusBadge tone="success">Online</StatusBadge>,
    offline: <StatusBadge tone="danger">Offline</StatusBadge>,
  }[backend.status]

  const refreshAll = async () => {
    await backend.refresh()
    integrations.refresh()
  }

  return (
    <Card>
      <CardHeader
        icon={Activity}
        title="System status"
        description="Live connectivity of the investigation backend and its providers."
        action={
          <Button size="sm" variant="ghost" icon={RefreshCw} loading={integrations.loading} onClick={refreshAll}>
            Recheck
          </Button>
        }
      />
      <CardBody>
        <ul className="divide-y divide-line">
          <StatusRow
            icon={Server}
            name="FastAPI backend"
            detail={
              online
                ? `${backend.health.service} · ${backend.health.environment}`
                : backend.status === 'offline'
                  ? backend.error
                  : 'Contacting server…'
            }
            meta={online ? `v${backend.health.version}` : null}
            badge={backendBadge}
          />
          {online ? (
            <>
              <IntegrationRow icon={Bot} integration={integrations.data?.gemini} loading={integrations.loading} />
              <IntegrationRow icon={Database} integration={integrations.data?.supabase} loading={integrations.loading} />
            </>
          ) : (
            <li className="py-4 text-[13px] text-fg-subtle last:pb-0">
              Provider checks run once the backend is reachable.
            </li>
          )}
        </ul>
        {integrations.error && online && (
          <p className="mt-4 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-[13px] text-danger">
            {integrations.error}
          </p>
        )}
      </CardBody>
    </Card>
  )
}
