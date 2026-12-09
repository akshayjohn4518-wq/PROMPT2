import { Search, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { NAV_ITEMS } from '../../config/navigation'

function NavItem({ item, onNavigate }) {
  const { label, path, icon: Icon } = item
  const base = 'group flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors'

  if (!path) {
    return (
      <span
        className={`${base} cursor-not-allowed text-fg-subtle`}
        aria-disabled="true"
        title={`${label} is not available yet`}
      >
        <Icon className="size-4" aria-hidden="true" />
        <span className="flex-1">{label}</span>
        <span className="rounded border border-line px-1.5 py-px font-mono text-[10px] uppercase tracking-wider">
          Soon
        </span>
      </span>
    )
  }

  return (
    <NavLink
      to={path}
      end={path === '/'}
      onClick={onNavigate}
      className={({ isActive }) =>
        `${base} ${isActive ? 'bg-surface-2 text-fg shadow-[inset_2px_0_0_var(--color-accent)]' : 'text-fg-muted hover:bg-surface-2/60 hover:text-fg'}`
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={`size-4 ${isActive ? 'text-accent' : ''}`} aria-hidden="true" />
          <span>{label}</span>
        </>
      )}
    </NavLink>
  )
}

export function Sidebar({ open, onClose }) {
  return (
    <>
      {/* Mobile backdrop */}
      <div
        className={`fixed inset-0 z-30 bg-black/60 transition-opacity lg:hidden ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line bg-surface transition-transform duration-200 lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}
        aria-label="Primary"
      >
        <div className="flex h-16 items-center justify-between gap-3 border-b border-line px-5">
          <div className="flex items-center gap-3">
            <span className="flex size-8 items-center justify-center rounded-lg border border-accent/30 bg-accent-soft text-accent">
              <Search className="size-4" strokeWidth={2.5} aria-hidden="true" />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-semibold text-fg">Lost &amp; Found</p>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-fg-muted">Detective</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-fg-muted hover:bg-surface-2 hover:text-fg lg:hidden"
            aria-label="Close navigation"
          >
            <X className="size-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5">
          <p className="px-3 pb-2 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-fg-subtle">
            Workspace
          </p>
          <ul className="space-y-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.label}>
                <NavItem item={item} onNavigate={onClose} />
              </li>
            ))}
          </ul>
        </nav>

        <div className="border-t border-line px-5 py-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-fg-subtle">Build</p>
          <p className="mt-1 text-xs text-fg-muted">Foundation · v0.1.0</p>
        </div>
      </aside>
    </>
  )
}
