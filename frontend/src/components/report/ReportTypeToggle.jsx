import { HandHelping, SearchX } from 'lucide-react'

const OPTIONS = [
  { value: 'lost', title: 'I lost an item', text: 'Report something you are looking for.', icon: SearchX },
  { value: 'found', title: 'I found an item', text: 'Report something you are holding for its owner.', icon: HandHelping },
]

export function ReportTypeToggle({ value, onChange, error }) {
  return (
    <div>
      <div role="radiogroup" aria-label="Report type" className="grid gap-3 sm:grid-cols-2">
        {OPTIONS.map(({ value: v, title, text, icon: Icon }) => {
          const selected = value === v
          return (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(v)}
              className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
                selected
                  ? 'border-accent/60 bg-accent-soft'
                  : `bg-surface-2 hover:border-line-strong ${error ? 'border-danger/50' : 'border-line'}`
              }`}
            >
              <span
                className={`flex size-9 shrink-0 items-center justify-center rounded-lg border ${
                  selected ? 'border-accent/40 text-accent' : 'border-line text-fg-muted'
                }`}
              >
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block font-mono text-xs font-semibold uppercase tracking-[0.12em] text-fg">{title}</span>
                <span className="mt-1 block text-[13px] text-fg-muted">{text}</span>
              </span>
            </button>
          )
        })}
      </div>
      {error && (
        <p className="mt-2 text-xs text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
