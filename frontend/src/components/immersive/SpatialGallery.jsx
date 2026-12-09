import { MousePointerClick } from 'lucide-react'
import { useState } from 'react'
import { Universe, toUniverseObjects } from '../universe/Universe'
import { ReportStatusBadge, ReportTypeBadge } from '../reports/ReportBadges'

/** Mode B: the current page of real search results as a navigable 3D gallery. */
export function SpatialGallery({ reports, onOpen, busy }) {
  const [hovered, setHovered] = useState(null)
  const report = hovered ? reports.find((r) => r.id === hovered.id) : null
  return (
    <div className={`relative h-[min(72vh,680px)] overflow-hidden rounded-2xl border border-line ${busy ? 'opacity-70' : ''}`}>
      <Universe
        objects={toUniverseObjects(reports)}
        mode="gallery"
        interactive
        onHover={setHovered}
        onSelect={(o) => onOpen(o.id)}
      />
      <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2 rounded-lg px-3 py-1.5 text-[11px] text-fg-muted glass">
        <MousePointerClick className="size-3.5 text-accent" aria-hidden="true" />
        Drag to orbit · scroll to zoom · click an object to inspect
      </div>
      {report && (
        <div className="pointer-events-none absolute bottom-4 left-4 right-4 animate-reveal rounded-xl p-4 glass sm:right-auto sm:w-80" role="status">
          <div className="flex items-center gap-2">
            <ReportTypeBadge type={report.report_type} />
            <ReportStatusBadge status={report.status} />
          </div>
          <p className="mt-2 text-sm font-semibold text-fg">{report.item_name}</p>
          <p className="mt-0.5 text-xs text-fg-muted">{report.category} · {report.location_name}</p>
        </div>
      )}
    </div>
  )
}
