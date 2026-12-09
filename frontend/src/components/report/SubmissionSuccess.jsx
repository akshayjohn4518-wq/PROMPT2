import { Check, CheckCircle2, Copy, FilePlus2, List, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { formatDateTime } from '../../utils/format'
import { ReportImage } from '../reports/ReportImage'
import { ReportStatusBadge, ReportTypeBadge } from '../reports/ReportBadges'
import { Button, LinkButton } from '../ui/Button'
import { Card } from '../ui/Card'

export function SubmissionSuccess({ result, onReset }) {
  const { report, private_clue_count: clueCount } = result
  const [copied, setCopied] = useState(false)

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(report.id)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* clipboard unavailable; the ID is still visible */
    }
  }

  return (
    <Card className="overflow-hidden" aria-live="polite">
      <div className="flex items-start gap-3 border-b border-line bg-success-soft px-5 py-4">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
        <div>
          <h2 className="text-sm font-semibold text-fg">Report submitted</h2>
          <p className="mt-0.5 text-[13px] text-fg-muted">The case file is open and saved. Keep the report ID for reference.</p>
        </div>
      </div>

      <div className="grid gap-5 px-5 py-5 sm:grid-cols-[160px_1fr]">
        <div className="animate-materialize [perspective:800px]">
          <ReportImage imageUrl={report.image_url} alt={report.item_name} className="h-40 w-full rounded-lg shadow-[0_0_40px_-8px_rgb(54_216_242/0.5)] sm:size-40" />
        </div>
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <ReportTypeBadge type={report.report_type} />
            <ReportStatusBadge status={report.status} />
            <span className="text-xs text-fg-subtle">{report.category}</span>
          </div>
          <h3 className="text-lg font-semibold text-fg">{report.item_name}</h3>
          <p className="text-[13px] text-fg-muted">
            {report.location_name} · {formatDateTime(report.incident_date)}
          </p>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-fg-subtle">Report ID</p>
            <div className="mt-1 flex items-center gap-2">
              <code className="min-w-0 truncate rounded-md border border-line bg-canvas px-2 py-1 font-mono text-xs text-fg" data-testid="report-id">
                {report.id}
              </code>
              <button type="button" onClick={copyId} className="rounded-md p-1.5 text-fg-muted hover:bg-surface-2 hover:text-fg" aria-label="Copy report ID">
                {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
              </button>
            </div>
          </div>
          <p className="flex items-center gap-2 text-xs text-fg-muted">
            <ShieldCheck className="size-4 text-success" aria-hidden="true" />
            {clueCount} private clue{clueCount === 1 ? '' : 's'} stored securely; they are never shown publicly.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-t border-line px-5 py-4">
        <LinkButton to={`/reports/${report.id}`} variant="primary" size="sm">
          View report
        </LinkButton>
        <LinkButton to="/reports" size="sm" icon={List}>
          All reports
        </LinkButton>
        <Button size="sm" variant="ghost" icon={FilePlus2} onClick={onReset}>
          Report another item
        </Button>
      </div>
    </Card>
  )
}
