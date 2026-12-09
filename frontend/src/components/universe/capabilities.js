/** Device checks for the 3D layer. No business logic here. */
let webglCache = null

export function hasWebGL() {
  if (webglCache !== null) return webglCache
  try {
    const c = document.createElement('canvas')
    webglCache = Boolean(window.WebGL2RenderingContext && c.getContext('webgl2')) || Boolean(c.getContext('webgl'))
  } catch {
    webglCache = false
  }
  return webglCache
}

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** "lite" = phones / low-core devices: fewer particles, no orbit gallery by default. */
export function deviceTier() {
  if (typeof window === 'undefined') return 'lite'
  const small = window.matchMedia('(max-width: 767px)').matches
  const cores = navigator.hardwareConcurrency || 4
  return small || cores <= 4 ? 'lite' : 'full'
}
