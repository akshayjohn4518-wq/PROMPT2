import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="min-h-dvh bg-canvas">
      {/* Ambient light for the whole app (decorative). */}
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(60rem_40rem_at_85%_-10%,rgb(54_216_242/0.06),transparent),radial-gradient(50rem_40rem_at_10%_110%,rgb(155_138_251/0.06),transparent)]" aria-hidden="true" />
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex min-h-dvh flex-col lg:pl-64">
        <TopBar onMenuClick={() => setSidebarOpen(true)} />
        <main className="flex-1 px-4 py-8 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
