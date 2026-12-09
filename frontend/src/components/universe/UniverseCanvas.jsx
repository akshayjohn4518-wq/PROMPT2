import { Canvas } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import { UniverseScene } from './UniverseScene'

/**
 * The WebGL layer. Loaded lazily (see Universe.jsx). It renders only data passed in via props
 * and reports interactions through callbacks; it never fetches data itself.
 */
export default function UniverseCanvas({ objects, mode = 'entrance', animate = true, particleCount = 1200, selectedId, onSelect, onHover, interactive = false, onReady }) {
  const wrap = useRef(null)
  const [visible, setVisible] = useState(true)
  const [pageVisible, setPageVisible] = useState(() => !document.hidden)

  // Pause rendering when scrolled out of view or the tab is hidden.
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.01 })
    if (wrap.current) io.observe(wrap.current)
    const vis = () => setPageVisible(!document.hidden)
    document.addEventListener('visibilitychange', vis)
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', vis) }
  }, [])

  const running = visible && pageVisible
  return (
    <div ref={wrap} className="absolute inset-0">
      <Canvas
        frameloop={running ? (animate ? 'always' : 'demand') : 'never'}
        dpr={[1, 1.75]}
        camera={{ position: [0, 0, 8], fov: 50, near: 0.1, far: 60 }}
        gl={{ antialias: true, powerPreference: 'high-performance', alpha: false }}
        onCreated={() => onReady?.()}
        aria-hidden="true"
      >
        <UniverseScene
          objects={objects}
          mode={mode}
          animate={animate}
          particleCount={particleCount}
          selectedId={selectedId}
          onSelect={onSelect}
          onHover={onHover}
          interactive={interactive}
        />
      </Canvas>
    </div>
  )
}
