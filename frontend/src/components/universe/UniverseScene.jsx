import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AdditiveBlending, CanvasTexture, Color, MathUtils, Object3D, Spherical, Vector3 } from 'three'
import { createCardTexture } from './cardTexture'

const CYAN = new Color('#36d8f2')
const VIOLET = new Color('#9b8afb')

// Deterministic pseudo-random so layouts are stable between renders.
function rand(seed) {
  const x = Math.sin(seed * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

/* ------------------------------------------------------------------ particles */
function ParticleField({ count, animate }) {
  const ref = useRef()
  const { positions, colors } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const c = new Color()
    for (let i = 0; i < count; i++) {
      const r = 6 + rand(i + 1) * 22
      const t = rand(i + 7) * Math.PI * 2
      const p = Math.acos(2 * rand(i + 13) - 1)
      positions.set([r * Math.sin(p) * Math.cos(t), (r * Math.cos(p)) * 0.55, r * Math.sin(p) * Math.sin(t) - 4], i * 3)
      c.copy(CYAN).lerp(VIOLET, rand(i + 21)).multiplyScalar(0.55 + rand(i + 3) * 0.45)
      colors.set([c.r, c.g, c.b], i * 3)
    }
    return { positions, colors }
  }, [count])

  useFrame((_, dt) => {
    if (animate && ref.current) ref.current.rotation.y += dt * 0.012
  })

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.06} vertexColors transparent opacity={0.85} depthWrite={false} blending={AdditiveBlending} sizeAttenuation />
    </points>
  )
}

/* ------------------------------------------------------------------ decorative geometry (instanced: one draw call) */
function DecorField({ count, animate }) {
  const ref = useRef()
  const dummy = useMemo(() => new Object3D(), [])
  const seeds = useMemo(
    () => Array.from({ length: count }, (_, i) => ({
      x: (rand(i + 31) - 0.5) * 26,
      y: (rand(i + 37) - 0.5) * 12,
      z: -6 - rand(i + 41) * 14,
      s: 0.12 + rand(i + 43) * 0.35,
      sp: 0.2 + rand(i + 47) * 0.5,
    })),
    [count],
  )

  useLayoutEffect(() => {
    seeds.forEach((d, i) => {
      dummy.position.set(d.x, d.y, d.z)
      dummy.scale.setScalar(d.s)
      dummy.updateMatrix()
      ref.current.setMatrixAt(i, dummy.matrix)
    })
    ref.current.instanceMatrix.needsUpdate = true
  }, [seeds, dummy])

  useFrame(({ clock }) => {
    if (!animate || !ref.current) return
    const t = clock.elapsedTime
    seeds.forEach((d, i) => {
      dummy.position.set(d.x, d.y + Math.sin(t * d.sp + i) * 0.25, d.z)
      dummy.rotation.set(t * d.sp * 0.3, t * d.sp * 0.4, 0)
      dummy.scale.setScalar(d.s)
      dummy.updateMatrix()
      ref.current.setMatrixAt(i, dummy.matrix)
    })
    ref.current.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]}>
      <octahedronGeometry args={[1, 0]} />
      <meshStandardMaterial color="#1b2635" emissive="#36d8f2" emissiveIntensity={0.12} wireframe transparent opacity={0.35} />
    </instancedMesh>
  )
}

/* ------------------------------------------------------------------ soft contact shadow (one shared texture) */
let shadowTexture = null
function getShadowTexture() {
  if (shadowTexture) return shadowTexture
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(0,0,0,0.75)')
  grad.addColorStop(0.55, 'rgba(0,0,0,0.3)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  shadowTexture = new CanvasTexture(c)
  return shadowTexture
}

/* ------------------------------------------------------------------ abstract category glyph (decorative, not the real object) */
function CategoryGeometry({ category }) {
  switch (category) {
    case 'Electronics': return <boxGeometry args={[0.36, 0.22, 0.04]} />
    case 'Bags': return <torusGeometry args={[0.16, 0.035, 8, 20, Math.PI]} />
    case 'Clothing': return <coneGeometry args={[0.16, 0.3, 4]} />
    case 'Accessories': return <torusGeometry args={[0.15, 0.03, 8, 24]} />
    case 'Documents': return <boxGeometry args={[0.26, 0.34, 0.01]} />
    case 'Keys': return <cylinderGeometry args={[0.03, 0.03, 0.36, 8]} />
    case 'Books': return <boxGeometry args={[0.28, 0.34, 0.08]} />
    default: return <icosahedronGeometry args={[0.16, 0]} />
  }
}

/* ------------------------------------------------------------------ one report as a floating card */
function FloatingObject({ obj, position, index, animate, selected, dimmed, onSelect, onHover, interactive, cardHeight = 1.7 }) {
  const group = useRef()
  const mesh = useRef()
  const glyph = useRef()
  const shadow = useRef()
  const shadowMap = useMemo(() => getShadowTexture(), [])
  const [hovered, setHovered] = useState(false)
  const invalidate = useThree((s) => s.invalidate)
  const card = useMemo(() => createCardTexture(obj, invalidate), [obj, invalidate])
  useEffect(() => () => card.dispose(), [card])
  useEffect(() => () => { document.body.style.cursor = '' }, [])

  const height = cardHeight
  const width = height * card.aspect

  useFrame(({ clock }, dt) => {
    if (!group.current) return
    const t = clock.elapsedTime
    const bob = animate ? Math.sin(t * 0.6 + index * 1.7) * 0.12 : 0
    group.current.position.set(position[0], position[1] + bob, position[2])
    if (animate) group.current.rotation.y = Math.sin(t * 0.3 + index) * 0.12
    if (glyph.current && animate) {
      glyph.current.rotation.set(t * 0.5 + index, t * 0.7, 0)
      glyph.current.position.y = height / 2 - 0.05 + Math.sin(t * 1.1 + index) * 0.06
    }
    if (shadow.current) {
      // shadow stays on the 'floor' while the card bobs: lighter and wider as it rises
      shadow.current.position.y = -height / 2 - 0.32 - bob
      shadow.current.material.opacity = (dimmed ? 0.18 : 0.45) - bob * 0.8
    }
    const target = hovered || selected ? 1.12 : 1
    const s = MathUtils.damp(group.current.scale.x, target, 8, dt)
    group.current.scale.setScalar(s)
    if (mesh.current) {
      const o = MathUtils.damp(mesh.current.material.opacity, dimmed ? 0.35 : 1, 6, dt)
      mesh.current.material.opacity = o
    }
  })

  const accent = obj.type === 'lost' ? VIOLET : CYAN
  return (
    <group ref={group} position={position}>
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} position={[0, -height / 2 - 0.32, 0]} scale={[width * 1.1, height * 0.38, 1]} renderOrder={-1}>
        <planeGeometry />
        <meshBasicMaterial map={shadowMap} transparent depthWrite={false} opacity={0.45} />
      </mesh>
      {obj.category && (
        <mesh ref={glyph} position={[width / 2 + 0.22, height / 2 - 0.05, 0.12]}>
          <CategoryGeometry category={obj.category} />
          <meshStandardMaterial color="#1b2635" emissive={accent} emissiveIntensity={hovered || selected ? 0.9 : 0.4} wireframe />
        </mesh>
      )}
      {/* soft glow behind the card */}
      <mesh position={[0, 0, -0.02]} scale={[width * 1.08, height * 1.06, 1]}>
        <planeGeometry />
        <meshBasicMaterial color={accent} transparent opacity={hovered || selected ? 0.22 : 0.06} depthWrite={false} blending={AdditiveBlending} />
      </mesh>
      <mesh
        ref={mesh}
        scale={[width, height, 1]}
        onPointerOver={interactive ? (e) => { e.stopPropagation(); setHovered(true); onHover?.(obj); document.body.style.cursor = 'pointer' } : undefined}
        onPointerOut={interactive ? () => { setHovered(false); onHover?.(null); document.body.style.cursor = '' } : undefined}
        onClick={interactive ? (e) => { e.stopPropagation(); onSelect?.(obj) } : undefined}
      >
        <planeGeometry />
        <meshBasicMaterial map={card.texture} transparent toneMapped={false} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ layouts */
function entranceLayout(n, aspect) {
  // Scattered at several depths towards the screen edges, leaving the centre (headline) clear.
  const camZ = 8
  const halfH = (z) => Math.tan((50 / 2) * (Math.PI / 180)) * (camZ - z)
  return Array.from({ length: n }, (_, i) => {
    const side = i % 2 === 0 ? -1 : 1
    const z = -1.5 - rand(i + 9) * 6
    const hh = halfH(z)
    const hw = hh * aspect
    // Wide screens: left/right bands. Narrow screens: top/bottom bands.
    if (aspect >= 1.15) {
      const x = side * hw * (0.56 + rand(i + 3) * 0.3)
      const y = (rand(i + 5) - 0.5) * hh * 1.3
      return [x, y, z]
    }
    const x = (rand(i + 3) - 0.5) * hw * 1.6
    const y = side * hh * (0.62 + rand(i + 5) * 0.22)
    return [x, y, z]
  })
}

function galleryLayout(n) {
  // A shallow arc of rows facing the camera: spatial, but still easy to scan.
  const perRow = n <= 4 ? n : n <= 8 ? 4 : n <= 12 ? 4 : 5
  const rows = Math.ceil(n / perRow)
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / perRow)
    const col = i % perRow
    const count = Math.min(perRow, n - row * perRow)
    const angle = (col - (count - 1) / 2) * 0.34
    const radius = 9
    const x = Math.sin(angle) * radius
    const z = -Math.cos(angle) * radius + radius - 2
    const y = ((rows - 1) / 2 - row) * 2.95
    return [x, y, z]
  })
}

/* ------------------------------------------------------------------ camera */
function CameraRig({ mode, animate }) {
  const { camera, gl, invalidate } = useThree()
  const pointer = useRef({ x: 0, y: 0 })
  const orbit = useRef({ dragging: false, lastX: 0, lastY: 0, theta: 0, phi: Math.PI / 2, radius: mode === 'gallery' ? 8.2 : 8 })
  const target = useMemo(() => new Vector3(0, 0, mode === 'gallery' ? -1 : -2), [mode])
  const sph = useMemo(() => new Spherical(), [])
  const desired = useMemo(() => new Vector3(), [])

  useEffect(() => {
    const el = gl.domElement
    const move = (e) => {
      const r = el.getBoundingClientRect()
      pointer.current.x = ((e.clientX - r.left) / r.width) * 2 - 1
      pointer.current.y = ((e.clientY - r.top) / r.height) * 2 - 1
      const o = orbit.current
      if (o.dragging && mode === 'gallery') {
        o.theta -= (e.clientX - o.lastX) * 0.004
        o.phi = MathUtils.clamp(o.phi - (e.clientY - o.lastY) * 0.003, Math.PI / 2 - 0.45, Math.PI / 2 + 0.35)
        o.theta = MathUtils.clamp(o.theta, -0.8, 0.8)
        o.lastX = e.clientX
        o.lastY = e.clientY
      }
      invalidate()
    }
    const down = (e) => {
      if (mode !== 'gallery') return
      Object.assign(orbit.current, { dragging: true, lastX: e.clientX, lastY: e.clientY })
    }
    const up = () => { orbit.current.dragging = false }
    const wheel = (e) => {
      if (mode !== 'gallery') return
      e.preventDefault()
      orbit.current.radius = MathUtils.clamp(orbit.current.radius + e.deltaY * 0.006, 5, 14)
      invalidate()
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      el.removeEventListener('wheel', wheel)
    }
  }, [gl, mode, invalidate])

  useFrame((_, dt) => {
    const o = orbit.current
    const px = animate ? pointer.current.x * 0.12 : 0
    const py = animate ? pointer.current.y * 0.06 : 0
    sph.set(o.radius, o.phi + py, o.theta + px)
    desired.setFromSpherical(sph).add(target)
    camera.position.x = MathUtils.damp(camera.position.x, desired.x, 4, dt)
    camera.position.y = MathUtils.damp(camera.position.y, desired.y, 4, dt)
    camera.position.z = MathUtils.damp(camera.position.z, desired.z, 4, dt)
    camera.lookAt(target)
  })
  return null
}

/* ------------------------------------------------------------------ scene */
export function UniverseScene({ objects, mode, animate, particleCount, selectedId, onSelect, onHover, interactive }) {
  const { width, height } = useThree((s) => s.size)
  const aspect = width / Math.max(1, height)
  const layout = useMemo(
    () => (mode === 'gallery' ? galleryLayout(objects.length) : entranceLayout(objects.length, aspect)),
    [mode, objects.length, aspect],
  )
  return (
    <>
      <color attach="background" args={['#080a0f']} />
      <fog attach="fog" args={['#080a0f', 10, 30]} />
      <ambientLight intensity={0.35} />
      <pointLight position={[-6, 4, 4]} color="#36d8f2" intensity={30} />
      <pointLight position={[6, -3, 2]} color="#9b8afb" intensity={24} />
      <ParticleField count={particleCount} animate={animate} />
      <DecorField count={mode === 'gallery' ? 14 : 22} animate={animate} />
      {objects.map((obj, i) => (
        <FloatingObject
          key={obj.id}
          obj={obj}
          index={i}
          position={layout[i]}
          animate={animate}
          selected={selectedId === obj.id}
          dimmed={Boolean(selectedId) && selectedId !== obj.id}
          onSelect={onSelect}
          onHover={onHover}
          interactive={interactive}
          cardHeight={mode === 'gallery' ? 2.35 : 1.7}
        />
      ))}
      <CameraRig mode={mode} animate={animate} />
    </>
  )
}
