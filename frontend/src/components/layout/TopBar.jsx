import { Menu } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { NAV_ITEMS } from '../../config/navigation'
import { BackendStatusIndicator } from './BackendStatusIndicator'

export function TopBar({ onMenuClick }) {
  const { pathname } = useLocation()
  // Longest matching section prefix, so /reports/:id still shows "Reports".
  // `aliases` lets detail routes outside a section's path (e.g. /claims/:id) show that section.
  const matches = (p) => p === pathname || (p !== '/' && pathname.startsWith(`${p}/`))
  const current = NAV_ITEMS.filter((item) => item.path && [item.path, ...(item.aliases ?? [])].some(matches)).sort(
    (a, b) => b.path.length - a.path.length,
  )[0]

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-canvas/90 px-4 backdrop-blur sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onMenuClick}
        className="-ml-1 rounded-md p-2 text-fg-muted hover:bg-surface-2 hover:text-fg lg:hidden"
        aria-label="Open navigation"
      >
        <Menu className="size-5" />
      </button>

      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
        <span className="hidden text-fg-subtle sm:inline">Investigation Console</span>
        <span className="hidden text-fg-subtle sm:inline">/</span>
        <span className="truncate font-medium text-fg">{current?.label ?? 'Not found'}</span>
      </nav>

      <div className="ml-auto flex items-center gap-3">
        <BackendStatusIndicator />
      </div>
    </header>
  )
}
