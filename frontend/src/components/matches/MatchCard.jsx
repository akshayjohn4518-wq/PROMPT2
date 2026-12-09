import { ArrowRight, CalendarDays, MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatDateTime } from '../../utils/format'
import { ReportTypeBadge } from '../reports/ReportBadges'
import { ReportImage } from '../reports/ReportImage'
import { AIExplanation, CLASSIFICATION, EvidenceList, ScoreBlock, ScoreBreakdown } from './MatchParts'

function ReportSide({ report, hidePhoto = false }) {
  return (
    <div className="min-w-0 space-y-2.5">
      {!hidePhoto && <Link to={`/reports/${report.id}`} className="group block overflow-hidden rounded-lg border border-line">
        <div className="relative">
          <ReportImage imageUrl={report.image_url} alt={report.item_name} className="aspect-[4/3] w-full" />
          <div className="absolute left-2 top-2">
            <ReportTypeBadge type={report.report_type} />
          </div>
        </div>
      </Link>}
      <div className="min-w-0">
        <Link to={`/reports/${report.id}`} className="line-clamp-1 text-sm font-semibold text-fg hover:text-accent">
          {report.item_name}
        </Link>
        <p className="text-xs text-fg-subtle">{report.category}</p>
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-fg-muted">
          <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{report.location_name}</span>
        </p>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-fg-muted">
          <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
          {report.report_type === 'lost' ? 'Lost' : 'Found'} {formatDateTime(report.incident_date)}
        </p>
      </div>
    </div>
  )
}

/** One saved match. `full` shows every piece of evidence (detail page). */
export function MatchCard({ match, full = false, hidePhotos = false }) {
  const c = CLASSIFICATION[match.classification] ?? CLASSIFICATION.low
  return (
    <article className={`rounded-xl border bg-surface ${c.ring}`} data-testid="match-card">
      <div className="grid gap-5 p-5 md:grid-cols-[1fr_auto_1fr] md:items-start">
        <ReportSide report={match.lost_report} hidePhoto={hidePhotos} />
        <div className="order-first flex flex-col items-center gap-4 md:order-none md:w-48 md:pt-6">
          <ScoreBlock score={match.compatibility_score} classification={match.classification} size={full ? 'lg' : 'md'} />
          <div className="w-full">
            <ScoreBreakdown scores={match.scores} />
          </div>
        </div>
        <ReportSide report={match.found_report} hidePhoto={hidePhotos} />
      </div>
      <div className="space-y-4 border-t border-line p-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <EvidenceList title="Matching evidence" items={match.match_reasons} empty="No shared evidence recorded." limit={full ? undefined : 4} />
          <EvidenceList
            title="Conflicting evidence"
            items={match.conflicting_evidence}
            tone="conflict"
            empty="No contradictions detected."
            limit={full ? undefined : 4}
          />
        </div>
        <AIExplanation explanation={match.ai_explanation} status={match.explanation_status} full={full} />
        {!full && (
          <div className="flex justify-end">
            <Link to={`/matches/${match.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
              Full comparison <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </article>
  )
}
