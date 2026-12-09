import { ObjectStage } from './ObjectStage'

const STYLE = {
  strong: { stroke: '#36d8f2', label: 'Strong candidate' },
  possible: { stroke: '#9b8afb', label: 'Possible match' },
}

/**
 * Split-object comparison with an animated link. The link reflects the saved match only:
 * its colour comes from the backend classification and its label from the stored score/status.
 */
export function MatchConnection({ match }) {
  const s = STYLE[match.classification] ?? { stroke: '#66738a', label: 'Weak signal' }
  const verified = match.status === 'verified'
  return (
    <div className="relative grid items-center gap-6 md:grid-cols-[1fr_auto_1fr]">
      <figure className="animate-reveal">
        <ObjectStage imageUrl={match.lost_report.image_url} alt={match.lost_report.item_name} type="lost" />
        <figcaption className="mt-3 text-center text-xs text-fg-muted"><span className="font-mono uppercase tracking-[0.14em] text-violet">Lost</span> · {match.lost_report.item_name}</figcaption>
      </figure>

      <div className="flex flex-col items-center gap-2 py-2 md:w-40" aria-label={`${s.label}, compatibility ${match.compatibility_score.toFixed(1)}`}>
        <svg viewBox="0 0 160 24" className="hidden w-40 md:block" aria-hidden="true">
          <line x1="4" y1="12" x2="156" y2="12" stroke={s.stroke} strokeOpacity="0.25" strokeWidth="2" />
          <line x1="4" y1="12" x2="156" y2="12" stroke={s.stroke} strokeWidth="2" strokeDasharray={verified ? '0' : '6 6'} className={verified ? '' : 'animate-link-flow'} />
          <circle cx="4" cy="12" r="4" fill="#9b8afb" />
          <circle cx="156" cy="12" r="4" fill="#36d8f2" />
        </svg>
        <div className="h-10 w-px bg-gradient-to-b from-violet to-accent md:hidden" aria-hidden="true" />
        <span className="font-mono text-2xl font-semibold text-fg">{match.compatibility_score.toFixed(1)}</span>
        <span className="text-[11px] font-medium" style={{ color: s.stroke }}>{verified ? 'Ownership verified' : s.label}</span>
        <span className="text-[10px] text-fg-subtle">compatibility, not a probability</span>
      </div>

      <figure className="animate-reveal [animation-delay:150ms]">
        <ObjectStage imageUrl={match.found_report.image_url} alt={match.found_report.item_name} type="found" />
        <figcaption className="mt-3 text-center text-xs text-fg-muted"><span className="font-mono uppercase tracking-[0.14em] text-accent">Found</span> · {match.found_report.item_name}</figcaption>
      </figure>
    </div>
  )
}
