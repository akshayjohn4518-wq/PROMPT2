import { Check, CloudUpload, Save } from 'lucide-react'

/**
 * Visual upload/save progress. Purely presentational: `progress` is the real
 * axios upload percentage (null when there is no photo), `active` is the
 * page's own submitting flag.
 */
export function UploadProgress({ active, progress, hasPhoto }) {
  if (!active) return null
  const uploading = hasPhoto && progress != null && progress < 100
  const steps = [
    ...(hasPhoto ? [{ key: 'upload', label: 'Uploading photo', icon: CloudUpload, done: !uploading, current: uploading }] : []),
    { key: 'save', label: 'Saving case file', icon: Save, done: false, current: !uploading },
  ]
  const pct = hasPhoto ? (uploading ? progress : 100) : null

  return (
    <div className="mt-4 rounded-xl border border-accent/25 bg-accent-soft/40 p-4 animate-fade" role="status" aria-live="polite">
      <ol className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {steps.map(({ key, label, icon: Icon, done, current }) => (
          <li key={key} className={`flex items-center gap-2 text-xs ${current ? 'text-fg' : done ? 'text-success' : 'text-fg-subtle'}`}>
            <span
              className={`grid size-6 place-items-center rounded-full border ${
                current ? 'border-accent/60 bg-accent/15 shadow-[0_0_14px_rgba(54,216,242,0.35)]' : done ? 'border-success/50 bg-success/10' : 'border-line'
              }`}
            >
              {done ? <Check className="size-3.5" aria-hidden="true" /> : <Icon className={`size-3.5 ${current ? 'text-accent' : ''}`} aria-hidden="true" />}
            </span>
            {label}
            {key === 'upload' && current && <span className="font-mono text-accent">{progress}%</span>}
          </li>
        ))}
      </ol>
      <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
        {pct != null ? (
          <div
            className="h-full rounded-full bg-gradient-to-r from-violet to-accent shadow-[0_0_12px_rgba(54,216,242,0.6)] transition-[width] duration-300"
            style={{ width: `${pct}%` }}
          />
        ) : (
          <div className="absolute inset-y-0 w-1/3 rounded-full bg-gradient-to-r from-transparent via-accent to-transparent animate-scan-x" />
        )}
      </div>
    </div>
  )
}
