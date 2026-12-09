import { AlertTriangle, Loader2 } from 'lucide-react'

export function LoadingState({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-xl border border-line bg-surface py-16 text-sm text-fg-muted" role="status">
      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      {label}
    </div>
  )
}

export function ErrorState({ message, action }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-danger/30 bg-danger-soft px-6 py-12 text-center" role="alert">
      <AlertTriangle className="size-5 text-danger" aria-hidden="true" />
      <p className="text-sm text-fg">{message}</p>
      {action}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line-strong px-6 py-16 text-center">
      {Icon && <Icon className="size-6 text-fg-subtle" aria-hidden="true" />}
      <p className="text-sm font-medium text-fg">{title}</p>
      {text && <p className="max-w-sm text-[13px] text-fg-muted">{text}</p>}
      {action}
    </div>
  )
}
