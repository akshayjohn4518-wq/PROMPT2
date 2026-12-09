import { ArrowRight, Orbit } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAsync } from '../../hooks/useAsync'
import { reportService } from '../../services/reportService'
import { ReportTypeBadge } from '../reports/ReportBadges'
import { ReportImage } from '../reports/ReportImage'

/**
 * A strip of other public reports in the same category, using the existing
 * public list endpoint. It only shows public fields (photo, name, type,
 * location) and never implies the objects are matches.
 */
export function RelatedObjects({ reportId, category }) {
  const { data, loading, error } = useAsync(() => reportService.list({ category, page: 1, page_size: 9 }), [category])
  const items = (data?.items ?? []).filter((r) => r.id !== reportId).slice(0, 8)
  if (error || (!loading && items.length === 0)) return null

  return (
    <section aria-labelledby="related-title" className="animate-reveal [animation-delay:240ms]">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-accent">Nearby in the universe</p>
          <h2 id="related-title" className="mt-1 flex items-center gap-2 text-base font-semibold text-fg">
            <Orbit className="size-4 text-violet" aria-hidden="true" />
            Other {category.toLowerCase()} reports
          </h2>
          <p className="mt-0.5 text-xs text-fg-subtle">Same category only. These are not matches; see Potential matches for scored candidates.</p>
        </div>
        <Link to={`/reports?view=space&category=${encodeURIComponent(category)}`} className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-accent hover:underline">
          Explore in space <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
      <ul className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-3 [perspective:900px]">
        {loading
          ? Array.from({ length: 4 }, (_, i) => <li key={i} className="h-44 w-40 shrink-0 animate-pulse rounded-xl border border-line bg-surface" />)
          : items.map((r, i) => (
              <li key={r.id} className="w-40 shrink-0 snap-start animate-reveal sm:w-44" style={{ animationDelay: `${300 + i * 60}ms` }}>
                <Link
                  to={`/reports/${r.id}`}
                  className="group block overflow-hidden rounded-xl border border-line bg-surface transition-all duration-300 [transform-style:preserve-3d] hover:-translate-y-1 hover:border-accent/40 hover:shadow-[0_14px_30px_-12px_rgba(54,216,242,0.45)] hover:[transform:rotateY(-6deg)_translateY(-4px)]"
                >
                  <div className="relative">
                    <ReportImage imageUrl={r.image_url} alt={r.item_name} className="aspect-[4/3] w-full" />
                    <div className="absolute left-2 top-2"><ReportTypeBadge type={r.report_type} /></div>
                  </div>
                  <div className="p-2.5">
                    <p className="truncate text-sm font-medium text-fg group-hover:text-accent">{r.item_name}</p>
                    <p className="truncate text-[11px] text-fg-subtle">{r.location_name}</p>
                  </div>
                </Link>
              </li>
            ))}
      </ul>
    </section>
  )
}
