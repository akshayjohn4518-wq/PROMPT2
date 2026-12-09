import { ArrowRight, FilePlus2, Orbit, Search } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Universe, toUniverseObjects } from '../universe/Universe'

/**
 * Mode A: full-bleed entrance. Shows real recent reports as floating objects (passed in by the
 * page) and hands search off to the existing Reports page via its URL parameters.
 */
export function CinematicEntrance({ reports }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const objects = toUniverseObjects(reports ?? [])

  function search(e) {
    e.preventDefault()
    const params = new URLSearchParams({ view: 'space' })
    if (q.trim()) params.set('q', q.trim().slice(0, 100))
    navigate(`/reports?${params}`)
  }

  return (
    <section
      className="relative -mx-4 -mt-8 flex min-h-[calc(100dvh-4rem)] items-center justify-center overflow-hidden sm:-mx-6 lg:-mx-8"
      aria-labelledby="entrance-title"
    >
      <Universe objects={objects} mode="entrance" className="animate-fade" />
      {/* vignette keeps the headline readable over the scene */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgb(8_10_15/0.72)_0%,rgb(8_10_15/0.25)_45%,transparent_70%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-canvas to-transparent" />

      <div className="relative z-10 mx-auto flex w-full max-w-2xl flex-col items-center px-5 text-center">
        <p className="animate-reveal font-mono text-[11px] uppercase tracking-[0.3em] text-accent [animation-delay:150ms]">
          The Object Universe
        </p>
        <h1 id="entrance-title" className="mt-4 animate-reveal text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl [animation-delay:300ms]">
          <span className="text-gradient">Lost something?</span>
          <br />
          <span className="text-fg">Let&apos;s find it.</span>
        </h1>
        <p className="mt-5 max-w-lg animate-reveal text-[15px] leading-7 text-fg-muted [animation-delay:450ms]">
          Discover lost objects, connect with your community, and help bring things back home.
        </p>

        <form onSubmit={search} role="search" className="glass mt-8 flex w-full animate-reveal items-center gap-2 rounded-2xl p-2 [animation-delay:600ms]">
          <Search className="ml-3 size-5 shrink-0 text-fg-subtle" aria-hidden="true" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            maxLength={100}
            placeholder="Search by item name: backpack, keys, wallet…"
            aria-label="Search reports by item name"
            className="min-w-0 flex-1 bg-transparent px-1 py-2.5 text-[15px] text-fg placeholder:text-fg-subtle focus:outline-none"
          />
          <button type="submit" className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-accent px-4 text-sm font-medium text-canvas hover:bg-accent-strong">
            Search <ArrowRight className="size-4" aria-hidden="true" />
          </button>
        </form>

        <div className="mt-5 flex animate-reveal flex-wrap items-center justify-center gap-3 [animation-delay:750ms]">
          <button type="button" onClick={() => navigate('/reports?view=space')} className="glass inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-medium text-fg hover:border-accent/40">
            <Orbit className="size-4 text-accent" aria-hidden="true" /> Explore Objects
          </button>
          <button type="button" onClick={() => navigate('/report')} className="glass inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-medium text-fg hover:border-violet/40">
            <FilePlus2 className="size-4 text-violet" aria-hidden="true" /> Report an Item
          </button>
        </div>
      </div>
    </section>
  )
}
