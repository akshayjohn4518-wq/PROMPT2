import { lazy, Suspense, useMemo, useState } from 'react'
import { deviceTier, hasWebGL, prefersReducedMotion } from './capabilities'

const UniverseCanvas = lazy(() => import('./UniverseCanvas'))

/** CSS-only backdrop used while the 3D bundle loads and when WebGL is unavailable. */
export function UniverseBackdrop({ className = '' }) {
  return (
    <div className={`absolute inset-0 overflow-hidden bg-canvas ${className}`} aria-hidden="true">
      <div className="absolute -left-1/4 top-[-20%] h-[70%] w-[60%] rounded-full bg-accent/10 blur-[120px]" />
      <div className="absolute -right-1/4 bottom-[-25%] h-[70%] w-[60%] rounded-full bg-violet/10 blur-[120px]" />
      <div
        className="absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage: 'radial-gradient(rgb(233 238 247 / 0.5) 1px, transparent 1px)',
          backgroundSize: '42px 42px',
          maskImage: 'radial-gradient(ellipse at center, black 20%, transparent 75%)',
          WebkitMaskImage: 'radial-gradient(ellipse at center, black 20%, transparent 75%)',
        }}
      />
    </div>
  )
}

/**
 * Public entry to the 3D layer. Decides between WebGL and the CSS fallback and lazy-loads the scene.
 * objects: [{ id, type: 'lost'|'found', label, caption, imageUrl }] — public report fields only.
 */
export function Universe({ objects, mode = 'entrance', interactive = false, selectedId, onSelect, onHover, className = '' }) {
  const [ready, setReady] = useState(false)
  const env = useMemo(() => ({ webgl: hasWebGL(), reduced: prefersReducedMotion(), tier: deviceTier() }), [])
  const particleCount = env.tier === 'lite' ? 450 : 1400
  const shown = env.tier === 'lite' && mode === 'entrance' ? objects.slice(0, 4) : objects

  return (
    <div className={`absolute inset-0 ${className}`}>
      <UniverseBackdrop className={ready ? 'opacity-0 transition-opacity duration-700' : ''} />
      {env.webgl && (
        <Suspense fallback={null}>
          <div className={`absolute inset-0 transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'}`}>
            <UniverseCanvas
              objects={shown}
              mode={mode}
              animate={!env.reduced}
              particleCount={particleCount}
              selectedId={selectedId}
              onSelect={onSelect}
              onHover={onHover}
              interactive={interactive}
              onReady={() => setReady(true)}
            />
          </div>
        </Suspense>
      )}
    </div>
  )
}

/** Map public report objects (from the existing API) to scene objects. Never includes private fields. */
export function toUniverseObjects(reports = []) {
  return reports.map((r) => ({
    id: r.id,
    type: r.report_type,
    label: r.item_name,
    caption: `${r.category} · ${r.location_name}`,
    category: r.category,
    imageUrl: r.image_url,
  }))
}

export { hasWebGL, deviceTier, prefersReducedMotion }
