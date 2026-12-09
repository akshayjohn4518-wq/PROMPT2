import { Loader2 } from 'lucide-react'
import { Link } from 'react-router-dom'

const VARIANTS = {
  primary: 'bg-accent text-canvas shadow-[0_0_24px_-6px_rgb(54_216_242/0.55)] hover:bg-accent-strong disabled:bg-accent/40 disabled:shadow-none',
  secondary: 'border border-line-strong bg-surface-2 text-fg hover:bg-surface-3 disabled:text-fg-subtle',
  ghost: 'text-fg-muted hover:bg-surface-2 hover:text-fg disabled:text-fg-subtle',
}

const SIZES = {
  sm: 'h-8 gap-1.5 px-3 text-[13px]',
  md: 'h-9 gap-2 px-4 text-sm',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  loading = false,
  className = '',
  children,
  disabled,
  ...props
}) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center whitespace-nowrap rounded-lg font-medium transition-colors disabled:cursor-not-allowed ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    >
      {loading ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        Icon && <Icon className="size-4" aria-hidden="true" />
      )}
      {children}
    </button>
  )
}

/** A router link styled as a button (avoids nesting a <button> inside an <a>). */
export function LinkButton({ to, variant = 'secondary', size = 'md', icon: Icon, className = '', children, ...props }) {
  return (
    <Link
      to={to}
      className={`inline-flex items-center justify-center whitespace-nowrap rounded-lg font-medium transition-colors ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    >
      {Icon && <Icon className="size-4" aria-hidden="true" />}
      {children}
    </Link>
  )
}
