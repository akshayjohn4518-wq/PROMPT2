export const inputClass =
  'w-full rounded-lg border bg-surface-2 px-3 py-2.5 text-sm text-fg placeholder:text-fg-subtle transition-colors focus:outline-none disabled:opacity-60'

export function inputStateClass(error) {
  return error ? 'border-danger/60 focus:border-danger' : 'border-line focus:border-accent/60'
}

export function FormField({ id, label, hint, error, optional = false, className = '', children }) {
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-medium text-fg">
          {label}
        </label>
        {optional && <span className="text-[11px] text-fg-subtle">Optional</span>}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-xs text-danger" role="alert">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-fg-subtle">{hint}</p>
      )}
    </div>
  )
}

export function TextInput({ id, error, className = '', ...props }) {
  return (
    <input
      id={id}
      aria-invalid={Boolean(error)}
      aria-describedby={error ? `${id}-error` : undefined}
      className={`${inputClass} ${inputStateClass(error)} ${className}`}
      {...props}
    />
  )
}

export function TextArea({ id, error, className = '', ...props }) {
  return (
    <textarea
      id={id}
      aria-invalid={Boolean(error)}
      aria-describedby={error ? `${id}-error` : undefined}
      className={`${inputClass} ${inputStateClass(error)} resize-y ${className}`}
      {...props}
    />
  )
}

export function Select({ id, error, className = '', children, ...props }) {
  return (
    <select
      id={id}
      aria-invalid={Boolean(error)}
      aria-describedby={error ? `${id}-error` : undefined}
      className={`${inputClass} ${inputStateClass(error)} appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%23929AA8' stroke-width='2' viewBox='0 0 24 24'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")] bg-[position:right_0.75rem_center] bg-no-repeat pr-9 ${className}`}
      {...props}
    >
      {children}
    </select>
  )
}

/** A titled block inside the report form. */
export function FormSection({ step, title, description, icon: Icon, badge, children }) {
  return (
    <section className="rounded-xl border border-line bg-surface">
      <header className="flex items-start gap-3 border-b border-line px-5 py-4">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-2 font-mono text-[11px] text-fg-muted">
          {Icon ? <Icon className="size-4" aria-hidden="true" /> : step}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-fg">{title}</h2>
            {badge}
          </div>
          {description && <p className="mt-0.5 text-[13px] leading-5 text-fg-muted">{description}</p>}
        </div>
      </header>
      <div className="px-5 py-5">{children}</div>
    </section>
  )
}
