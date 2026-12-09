import { Radar } from 'lucide-react'
import { UniverseBackdrop } from '../universe/Universe'

/** Presentation of the real run state only: the sweep animates while the backend reports "running". */
export function InvestigationScanner({ running, phaseLabel, summary }) {
  return (
    <div className="relative h-36 overflow-hidden rounded-2xl border border-line" role="status" aria-live="polite">
      <UniverseBackdrop />
      {running && (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="animate-scan absolute inset-x-0 h-1/2 bg-gradient-to-b from-transparent via-accent/25 to-transparent" />
          <div className="absolute inset-x-0 top-1/2 h-px bg-accent/40" />
        </div>
      )}
      <div className="relative flex h-full items-center gap-4 px-6">
        <span className={`flex size-12 shrink-0 items-center justify-center rounded-2xl glass ${running ? 'text-accent' : 'text-fg-muted'}`}>
          <Radar className={`size-6 ${running ? 'animate-spin [animation-duration:3s]' : ''}`} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-accent">{running ? 'Scanning' : 'Scanner idle'}</p>
          <p className="mt-1 truncate text-lg font-semibold text-fg">{running ? phaseLabel ?? 'Investigation in progress' : 'Ready to investigate'}</p>
          {summary && <p className="mt-0.5 truncate text-xs text-fg-muted">{summary}</p>}
        </div>
      </div>
    </div>
  )
}
