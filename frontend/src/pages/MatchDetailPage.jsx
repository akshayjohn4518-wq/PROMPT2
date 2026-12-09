import { ArrowLeft, Info, Lock, RefreshCw } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { StartClaimPanel } from '../components/claims/StartClaimPanel'
import { MatchConnection } from '../components/immersive/MatchConnection'
import { MatchCard } from '../components/matches/MatchCard'
import { SCORE_DISCLAIMER } from '../components/matches/MatchParts'
import { Button, LinkButton } from '../components/ui/Button'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateMessage'
import { useAsync } from '../hooks/useAsync'
import { matchService } from '../services/matchService'
import { formatDateTime } from '../utils/format'

function Notes({ title, notes }) {
  if (!notes?.length) return null
  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-fg-subtle">{title}</p>
      <ul className="mt-1.5 space-y-1 text-xs text-fg-muted">
        {notes.map((n, i) => <li key={i}>· {n}</li>)}
      </ul>
    </div>
  )
}

export function MatchDetailPage() {
  const { matchId } = useParams()
  const { data: match, loading, error, status, reload } = useAsync(() => matchService.get(matchId), [matchId])

  const back = (
    <LinkButton to="/matches" variant="ghost" size="sm" icon={ArrowLeft} className="-ml-3">
      All matches
    </LinkButton>
  )
  if (loading) return <div className="space-y-6">{back}<LoadingState label="Loading match…" /></div>
  if (status === 404 || status === 422)
    return <div className="space-y-6">{back}<EmptyState title="Match not found" text="No match exists with this ID." /></div>
  if (error)
    return <div className="space-y-6">{back}<ErrorState message={error} action={<Button size="sm" icon={RefreshCw} onClick={reload}>Try again</Button>} /></div>

  const d = match.details ?? {}
  return (
    <div className="space-y-6">
      {back}
      <div>
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-accent">Match comparison</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-fg">
          {match.lost_report.item_name} <span className="text-fg-subtle">↔</span> {match.found_report.item_name}
        </h1>
      </div>
      <section className="relative overflow-hidden rounded-2xl border border-line bg-[radial-gradient(ellipse_at_top,rgb(54_216_242/0.07),transparent_60%)] p-6">
        <MatchConnection match={match} />
      </section>
      <MatchCard match={match} full hidePhotos />
      <StartClaimPanel matchId={match.id} matchStatus={match.status} />
      <section className="rounded-xl border border-line bg-surface p-5">
        <h2 className="text-sm font-semibold text-fg">How the score was calculated</h2>
        <p className="mt-1 font-mono text-xs text-fg-muted">
          {match.scores.visual.toFixed(1)}×0.35 + {match.scores.description.toFixed(1)}×0.30 +{' '}
          {match.scores.location.toFixed(1)}×0.20 + {match.scores.time.toFixed(1)}×0.15 = {match.compatibility_score.toFixed(1)}
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Notes title={`Visual (${d.visual?.mode?.replaceAll('_', ' ') ?? '—'})`} notes={d.visual?.notes} />
          <Notes
            title={`Description (${d.description?.method ?? '—'})`}
            notes={[
              ...(d.description?.ai_semantic_score != null
                ? [`Deterministic ${d.description.deterministic_score} blended with Gemini semantic ${d.description.ai_semantic_score}.`]
                : []),
              ...(d.description?.notes ?? []),
            ]}
          />
          <Notes
            title={`Location (${d.location?.method ?? '—'})`}
            notes={[...(d.location?.distance_km != null ? [`Distance ${d.location.distance_km} km.`] : []), ...(d.location?.notes ?? [])]}
          />
          <Notes
            title="Time"
            notes={[
              ...(d.time?.hours_found_after_lost != null ? [`Found ${d.time.hours_found_after_lost} h after the reported loss.`] : []),
              ...(d.time?.notes ?? []),
            ]}
          />
        </div>
        <p className="mt-4 text-xs text-fg-subtle">
          Category relation: {d.category_relation ?? '—'} · Algorithm {match.algorithm_version} · Scored {formatDateTime(d.scored_at)} · Status {match.status}
        </p>
      </section>
      <div className="space-y-2">
        <p className="flex items-start gap-2 text-xs text-fg-muted">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> {SCORE_DISCLAIMER}
        </p>
        <p className="flex items-start gap-2 text-xs text-fg-muted">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Private ownership clues were not used for matching. They are used only by the backend for ownership verification and are never shown.
        </p>
      </div>
    </div>
  )
}
