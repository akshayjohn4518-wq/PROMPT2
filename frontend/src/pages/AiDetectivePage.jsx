import { AlertTriangle, CheckCircle2, CircleDashed, GitCompareArrows, ImageOff, Loader2, Play, ScanSearch, Search, XCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, LinkButton } from '../components/ui/Button'
import { Card, CardBody, CardHeader } from '../components/ui/Card'
import { PageHeader } from '../components/ui/PageHeader'
import { getErrorMessage } from '../services/apiClient'
import { matchService } from '../services/matchService'
import { formatDateTime } from '../utils/format'
import { InvestigationScanner } from '../components/immersive/InvestigationScanner'

const POLL_MS = 1500
const PHASES = [
  { key: 'analysis', label: 'Photo analysis' },
  { key: 'matching', label: 'Candidate scoring' },
  { key: 'explanations', label: 'Gemini comparisons' },
  { key: 'saving', label: 'Saving matches' },
]

function Tile({ label, value, icon: Icon, tone = 'text-fg', testId }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between text-fg-muted">
        <span className="text-[13px]">{label}</span>
        <Icon className="size-4" aria-hidden="true" />
      </div>
      <p className={`mt-3 font-mono text-3xl font-medium tracking-tight ${tone}`} data-testid={testId}>
        {value ?? <span className="inline-block h-8 w-10 animate-pulse rounded bg-surface-2" />}
      </p>
    </div>
  )
}

function Summary({ run }) {
  const rows = [
    ['Reports processed', run.reports_processed],
    ['Photos analysed', `${run.images_analyzed} of ${run.images_to_analyze}`],
    ['Photos failed / unsupported', `${run.images_failed} / ${run.images_unsupported}`],
    ['Candidate pairs evaluated', run.candidates_evaluated],
    ['Pairs skipped (incompatible categories)', run.pairs_filtered_by_category],
    ['Gemini comparisons', `${run.ai_comparisons}${run.ai_comparisons_failed ? ` (${run.ai_comparisons_failed} failed)` : ''}`],
    ['Comparisons deferred to next run', run.ai_comparisons_deferred],
    ['Matches created / updated', `${run.matches_created} / ${run.matches_updated}`],
  ]
  return (
    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2" data-testid="run-summary">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-3 border-b border-line/60 py-1.5 text-[13px]">
          <dt className="text-fg-muted">{k}</dt>
          <dd className="font-mono text-fg">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

export function AiDetectivePage() {
  const [stats, setStats] = useState(null)
  const [statsError, setStatsError] = useState(null)
  const [run, setRun] = useState(null)
  const [startError, setStartError] = useState(null)
  const [starting, setStarting] = useState(false)
  const startingRef = useRef(false)
  const running = run?.state === 'running'

  const loadStats = useCallback(async () => {
    try {
      setStats(await matchService.stats())
      setStatsError(null)
    } catch (err) {
      setStatsError(getErrorMessage(err))
    }
  }, [])

  // Initial load: stats plus any run already in progress (e.g. started in another tab).
  useEffect(() => {
    loadStats()
    matchService.latestRun().then(setRun).catch(() => {})
  }, [loadStats])

  // Poll while a run is in progress; refresh stats when it ends.
  useEffect(() => {
    if (!running) return undefined
    const timer = setInterval(async () => {
      try {
        const latest = await matchService.latestRun()
        if (latest) {
          setRun(latest)
          if (latest.state !== 'running') loadStats()
        }
      } catch {
        /* transient; keep polling */
      }
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [running, loadStats])

  async function start() {
    if (startingRef.current || running) return
    startingRef.current = true
    setStarting(true)
    setStartError(null)
    try {
      const { run: started } = await matchService.startRun()
      setRun(started)
    } catch (err) {
      setStartError(getErrorMessage(err))
    } finally {
      startingRef.current = false
      setStarting(false)
    }
  }

  const phaseIndex = run ? PHASES.findIndex((p) => p.key === run.phase) : -1
  const analysisPct = run?.images_to_analyze
    ? Math.round(((run.images_analyzed + run.images_failed + run.images_unsupported) / run.images_to_analyze) * 100)
    : null

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Investigation Console"
        title="AI Detective"
        description="Gemini examines new report photos, then the matching engine compares every lost report with compatible found reports and records the evidence."
        actions={
          <Button variant="primary" icon={Play} loading={starting || running} disabled={starting || running} onClick={start} data-testid="run-investigation">
            {running ? 'Investigating…' : 'Run investigation'}
          </Button>
        }
      />

      <InvestigationScanner
        running={running}
        phaseLabel={running ? PHASES[phaseIndex]?.label : null}
        summary={stats ? `${stats.reports_total} reports on file · ${stats.matches_total} potential matches saved` : null}
      />

      <section aria-label="Investigation statistics" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile label="Reports investigated" value={stats?.reports_investigated} icon={Search} testId="det-investigated" />
        <Tile label="Photos analysed" value={stats?.images_analyzed} icon={ScanSearch} testId="det-analyzed" />
        <Tile label="Potential matches" value={stats?.matches_total} icon={GitCompareArrows} tone="text-accent" testId="det-matches" />
        <Tile label="Awaiting analysis" value={stats?.awaiting_analysis} icon={CircleDashed} testId="det-awaiting" />
        <Tile
          label="Failed analyses"
          value={stats ? stats.analysis_failed : undefined}
          icon={XCircle}
          tone={stats?.analysis_failed ? 'text-danger' : 'text-fg'}
          testId="det-failed"
        />
      </section>
      {statsError && <p className="-mt-5 text-xs text-danger">Statistics unavailable: {statsError}</p>}
      {stats && (
        <p className="-mt-5 text-xs text-fg-subtle">
          {stats.reports_total} reports in total · {stats.without_photo} without a photo
          {stats.analysis_unsupported ? ` · ${stats.analysis_unsupported} photo(s) in an unsupported format` : ''} ·
          {' '}{stats.strong_candidates} strong and {stats.possible_candidates} possible candidates
        </p>
      )}

      {startError && (
        <p className="flex items-center gap-2 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2.5 text-sm text-danger" role="alert">
          <AlertTriangle className="size-4" aria-hidden="true" /> {startError}
        </p>
      )}

      <Card>
        <CardHeader
          icon={ScanSearch}
          title="Investigation run"
          description={
            run
              ? `Started ${formatDateTime(run.started_at)}${run.finished_at ? ` · finished ${formatDateTime(run.finished_at)}` : ''}`
              : 'No investigation has run since the server started.'
          }
          action={
            run && (
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  run.state === 'running' ? 'text-accent' : run.state === 'completed' ? 'text-success' : 'text-danger'
                }`}
                data-testid="run-state"
              >
                {run.state === 'running' ? <Loader2 className="size-3.5 animate-spin" /> : run.state === 'completed' ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />}
                {run.state === 'running' ? 'Running' : run.state === 'completed' ? 'Completed' : 'Failed'}
              </span>
            )
          }
        />
        <CardBody className="space-y-5">
          {!run ? (
            <p className="text-sm text-fg-muted">
              Press <span className="text-fg">Run investigation</span> to analyse new photos and look for matches. Photos already analysed are not sent to Gemini again.
            </p>
          ) : (
            <>
              <ol className="grid gap-2 sm:grid-cols-4" aria-label="Run phases">
                {PHASES.map((p, i) => {
                  const done = run.state !== 'running' ? run.state === 'completed' || i < phaseIndex : i < phaseIndex
                  const active = run.state === 'running' && i === phaseIndex
                  return (
                    <li
                      key={p.key}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                        active ? 'border-accent/40 bg-accent-soft text-fg' : done ? 'border-line text-fg-muted' : 'border-line text-fg-subtle'
                      }`}
                    >
                      {active ? <Loader2 className="size-3.5 animate-spin text-accent" /> : done ? <CheckCircle2 className="size-3.5 text-success" /> : <CircleDashed className="size-3.5" />}
                      {p.label}
                    </li>
                  )
                })}
              </ol>
              {running && (
                <div className="space-y-2" aria-live="polite">
                  <p className="text-sm text-fg" data-testid="run-current">{run.current ?? 'Working…'}</p>
                  {run.phase === 'analysis' && analysisPct != null && (
                    <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                      <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${analysisPct}%` }} />
                    </div>
                  )}
                </div>
              )}
              <Summary run={run} />
              {run.failures.length > 0 && (
                <div className="rounded-lg border border-danger/30 bg-danger-soft p-3" role="alert">
                  <p className="text-xs font-medium text-danger">Problems during this run ({run.failures.length})</p>
                  <ul className="mt-1.5 space-y-1 text-xs text-fg-muted">
                    {run.failures.slice(0, 8).map((f, i) => <li key={i}>· [{f.stage}] {f.message}</li>)}
                  </ul>
                </div>
              )}
              <details className="group">
                <summary className="cursor-pointer text-xs text-fg-subtle hover:text-fg">Activity log ({run.log.length})</summary>
                <pre className="mt-2 max-h-56 overflow-auto rounded-lg border border-line bg-canvas p-3 font-mono text-[11px] leading-5 whitespace-pre-wrap text-fg-muted">
                  {run.log.join('\n')}
                </pre>
              </details>
              {run.state === 'completed' && (
                <LinkButton to="/matches" size="sm" icon={GitCompareArrows}>View matches</LinkButton>
              )}
            </>
          )}
        </CardBody>
      </Card>

      <p className="flex items-start gap-2 text-xs text-fg-subtle">
        <ImageOff className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        HEIC/HEIF photos are stored but marked as unsupported for analysis until that format is verified; reports without
        an analysed photo are still compared on description, location and time.
      </p>
    </div>
  )
}
