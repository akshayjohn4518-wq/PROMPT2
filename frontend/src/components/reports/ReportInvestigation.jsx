import { GitCompareArrows, ScanSearch } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAsync } from '../../hooks/useAsync'
import { matchService } from '../../services/matchService'
import { Card, CardBody, CardHeader } from '../ui/Card'
import { ClassificationBadge } from '../matches/MatchParts'

const STATUS_TEXT = {
  pending: 'Waiting for the next investigation run.',
  processing: 'Being analysed now.',
  failed: 'Analysis failed; it will be retried on a later run.',
  unsupported: 'This photo cannot be analysed.',
  no_image: 'No photo was provided, so there is nothing to analyse.',
}

function Row({ label, children }) {
  if (children == null || (Array.isArray(children) && !children.length)) return null
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-3 py-1.5 text-[13px]">
      <dt className="text-fg-subtle">{label}</dt>
      <dd className="text-fg">{Array.isArray(children) ? children.join('; ') : children}</dd>
    </div>
  )
}

export function ReportAnalysisCard({ reportId }) {
  const { data, loading, error } = useAsync(() => matchService.reportAnalysis(reportId), [reportId])
  const a = data?.analysis
  return (
    <Card>
      <CardHeader icon={ScanSearch} title="Gemini photo analysis" description="Only what is visible in the photo. Private clues are never sent to the AI." />
      <CardBody>
        {loading ? (
          <p className="text-sm text-fg-muted">Loading…</p>
        ) : error ? (
          <p className="text-sm text-danger">{error}</p>
        ) : !a ? (
          <p className="text-sm text-fg-muted" data-testid="analysis-status">
            {STATUS_TEXT[data.status] ?? data.status}
            {data.error && <span className="mt-1 block text-xs text-fg-subtle">{data.error}</span>}
          </p>
        ) : (
          <div data-testid="analysis-result">
            <p className="text-sm leading-6 text-fg-muted">{a.analysis_summary}</p>
            <dl className="mt-3 divide-y divide-line/60 border-t border-line">
              <Row label="Object">{a.object_type}</Row>
              <Row label="Colors">{[a.primary_color, ...a.secondary_colors].filter(Boolean).join(', ') || null}</Row>
              <Row label="Brand / model">{[a.brand_if_visibly_identifiable, a.model_if_visibly_identifiable].filter(Boolean).join(' ') || 'Not visibly identifiable'}</Row>
              <Row label="Material">{a.material}</Row>
              <Row label="Shape & design">{a.shape_and_design}</Row>
              <Row label="Distinctive">{a.distinctive_visible_features}</Row>
              <Row label="Damage / condition">{a.visible_damage_or_condition}</Row>
              <Row label="Legible text">{a.visible_text}</Row>
              <Row label="Uncertain">{a.uncertain_observations}</Row>
              <Row label="Quality">{`${a.image_quality} image · ${a.confidence} confidence`}</Row>
            </dl>
          </div>
        )}
      </CardBody>
    </Card>
  )
}

export function ReportMatchesCard({ reportId, reportType }) {
  const { data, loading, error } = useAsync(() => matchService.list({ report_id: reportId, sort: 'score', page_size: 5 }), [reportId])
  return (
    <Card>
      <CardHeader icon={GitCompareArrows} title="Potential matches" description="Saved candidates scoring 60 or more." />
      <CardBody>
        {loading ? (
          <p className="text-sm text-fg-muted">Loading…</p>
        ) : error ? (
          <p className="text-sm text-danger">{error}</p>
        ) : !data.items.length ? (
          <p className="text-sm text-fg-muted">No potential matches yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {data.items.map((m) => {
              const other = reportType === 'lost' ? m.found_report : m.lost_report
              return (
                <li key={m.id}>
                  <Link to={`/matches/${m.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:text-accent">
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-fg">{other.item_name}</span>
                      <span className="block truncate text-xs text-fg-subtle">{other.location_name}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-sm text-fg">{m.compatibility_score.toFixed(1)}</span>
                      <ClassificationBadge classification={m.classification} />
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}
