import { ArrowLeft, CalendarDays, Clock, Lock, MapPin, RefreshCw, Tag } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { ReportStatusBadge, ReportTypeBadge } from '../components/reports/ReportBadges'
import { ObjectStage } from '../components/immersive/ObjectStage'
import { RelatedObjects } from '../components/immersive/RelatedObjects'
import { ReportAnalysisCard, ReportMatchesCard } from '../components/reports/ReportInvestigation'
import { Button, LinkButton } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateMessage'
import { useAsync } from '../hooks/useAsync'
import { reportService } from '../services/reportService'
import { formatDateTime } from '../utils/format'

function Fact({ icon: Icon, label, children }) {
  return (
    <div className="flex gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-fg-subtle" aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-fg-subtle">{label}</p>
        <p className="mt-0.5 text-sm break-words text-fg">{children}</p>
      </div>
    </div>
  )
}

export function ReportDetailPage() {
  const { reportId } = useParams()
  const { data: report, loading, error, status, reload } = useAsync(() => reportService.get(reportId), [reportId])

  const back = (
    <LinkButton to="/reports" variant="ghost" size="sm" icon={ArrowLeft} className="-ml-3">
      All reports
    </LinkButton>
  )

  if (loading) return <div className="space-y-6">{back}<LoadingState label="Loading report…" /></div>
  if (status === 404 || status === 422)
    return <div className="space-y-6">{back}<EmptyState title="Report not found" text="No report exists with this ID." /></div>
  if (error)
    return <div className="space-y-6">{back}<ErrorState message={error} action={<Button size="sm" icon={RefreshCw} onClick={reload}>Try again</Button>} /></div>

  return (
    <div className="space-y-6">
      {back}
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <ObjectStage imageUrl={report.image_url} alt={report.item_name} type={report.report_type} className="animate-reveal" />
          <ReportAnalysisCard reportId={report.id} />
        </div>

        <div className="animate-reveal space-y-6 lg:col-span-2 [animation-delay:120ms]">
        <Card className="glass">
          <div className="space-y-5 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <ReportTypeBadge type={report.report_type} />
              <ReportStatusBadge status={report.status} />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-fg">{report.item_name}</h1>
            <p className="text-sm leading-6 whitespace-pre-line text-fg-muted">{report.description}</p>
            <div className="space-y-4 border-t border-line pt-5">
              <Fact icon={Tag} label="Category">{report.category}</Fact>
              <Fact icon={MapPin} label="Location">
                {report.location_name}
                {report.latitude != null && (
                  <span className="mt-0.5 block font-mono text-xs text-fg-subtle">
                    {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
                  </span>
                )}
              </Fact>
              <Fact icon={CalendarDays} label={report.report_type === 'lost' ? 'Date lost' : 'Date found'}>
                {formatDateTime(report.incident_date)}
              </Fact>
              <Fact icon={Clock} label="Reported">{formatDateTime(report.created_at)}</Fact>
            </div>
            <div className="border-t border-line pt-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-fg-subtle">Report ID</p>
              <code className="mt-1 block font-mono text-xs break-all text-fg-muted">{report.id}</code>
            </div>
            <p className="flex items-start gap-2 rounded-lg border border-line bg-canvas px-3 py-2.5 text-xs text-fg-muted">
              <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              Ownership clues and contact details are private and are not shown here.
            </p>
          </div>
        </Card>
        <ReportMatchesCard reportId={report.id} reportType={report.report_type} />
        </div>
      </div>
      <RelatedObjects reportId={report.id} category={report.category} />
    </div>
  )
}
