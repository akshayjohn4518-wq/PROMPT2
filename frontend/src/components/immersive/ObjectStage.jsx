import { useRef } from 'react'
import { ReportImage } from '../reports/ReportImage'
import { prefersReducedMotion } from '../universe/capabilities'

const GLOW = { lost: 'bg-violet/25', found: 'bg-accent/25' }

/**
 * Mode C object visualisation: the real report photo on a pointer-responsive 3D stage (CSS 3D,
 * no extra WebGL context). Purely presentational.
 */
export function ObjectStage({ imageUrl, alt, type, scanning = false, className = '', children }) {
  const card = useRef(null)
  const glare = useRef(null)
  const reduced = prefersReducedMotion()

  function move(e) {
    if (reduced || !card.current) return
    const r = card.current.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5
    const y = (e.clientY - r.top) / r.height - 0.5
    card.current.style.transform = `rotateY(${x * 10}deg) rotateX(${-y * 8}deg) translateZ(0)`
    if (glare.current) glare.current.style.background = `radial-gradient(circle at ${(x + 0.5) * 100}% ${(y + 0.5) * 100}%, rgb(255 255 255 / 0.14), transparent 55%)`
  }
  function leave() {
    if (card.current) card.current.style.transform = ''
    if (glare.current) glare.current.style.background = ''
  }

  return (
    <div className={`relative [perspective:1100px] ${className}`} onPointerMove={move} onPointerLeave={leave}>
      <div className={`pointer-events-none absolute inset-6 -z-0 rounded-3xl blur-3xl ${GLOW[type] ?? 'bg-accent/20'}`} aria-hidden="true" />
      <div ref={card} className="relative overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-[0_30px_80px_-30px_rgb(0_0_0/0.9)] transition-transform duration-300 ease-out [transform-style:preserve-3d]">
        <ReportImage imageUrl={imageUrl} alt={alt} className="aspect-[4/3] w-full" iconClassName="size-8" />
        {scanning && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <div className="animate-scan absolute inset-x-0 h-1/3 bg-gradient-to-b from-transparent via-accent/20 to-transparent" />
          </div>
        )}
        <div ref={glare} className="pointer-events-none absolute inset-0 transition-[background] duration-300" aria-hidden="true" />
        {children}
      </div>
    </div>
  )
}
