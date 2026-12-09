import { CalendarDays, MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatDate } from '../../utils/format'
import { ReportStatusBadge, ReportTypeBadge } from './ReportBadges'
import { ReportImage } from './ReportImage'

export function ReportCard({ report }) {
  return (
    <Link
      to={`/reports/${report.id}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-line-strong"
    >
      <div className="relative">
        <ReportImage imageUrl={report.image_url} alt={report.item_name} className="aspect-[4/3] w-full" />
        <div className="absolute left-3 top-3">
          <ReportTypeBadge type={report.report_type} />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="line-clamp-1 text-sm font-semibold text-fg group-hover:text-accent">{report.item_name}</h3>
          <ReportStatusBadge status={report.status} />
        </div>
        <p className="text-xs text-fg-subtle">{report.category}</p>
        <div className="mt-auto space-y-1 pt-2 text-xs text-fg-muted">
          <p className="flex items-center gap-1.5">
            <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{report.location_name}</span>
          </p>
          <p className="flex items-center gap-1.5">
            <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
            {report.report_type === 'lost' ? 'Lost' : 'Found'} {formatDate(report.incident_date)}
          </p>
        </div>
      </div>
    </Link>
  )
}
