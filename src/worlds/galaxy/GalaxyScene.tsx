import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { gestureEventBus } from '../../engine/gestureEvents.ts'
import { trackingBridge } from '../../engine/trackingBridge.ts'
import { useAuraStore } from '../../store/useAuraStore.ts'
import {
  applyGalaxyContinuousSignals,
  applyGalaxyDiscreteEvent,
} from './galaxyGestures.ts'
import { createGalaxyState, type GalaxyState } from './GalaxyInteractions.ts'
import { GalaxyParticles } from './GalaxyParticles.tsx'
import { Starfield } from '../../components/universe/Starfield.tsx'

const PLANETS = [
  { orbit: 3.15, speed: 0.105, spin: 0.09, size: 0.28, color: '#60a5fa', emissive: '#1e3a8a', tilt: 0.22, ring: false, offset: 0.4 },
  { orbit: 4.55, speed: 0.072, spin: 0.055, size: 0.42, color: '#c4b5fd', emissive: '#4c1d95', tilt: -0.26, ring: true, offset: 2.1 },
  { orbit: 5.95, speed: 0.052, spin: 0.08, size: 0.34, color: '#38bdf8', emissive: '#1e40af', tilt: 0.38, ring: false, offset: 3.9 },
  { orbit: 7.15, speed: 0.036, spin: 0.065, size: 0.24, color: '#f5d0fe', emissive: '#701a75', tilt: -0.18, ring: false, offset: 5.2 },
] as const

const SCRATCH_DIR = new THREE.Vector3()

export function GalaxyScene() {
  const galaxyStateRef = useRef<GalaxyState>(createGalaxyState())
  const planetRefs = useRef<Array<THREE.Group | null>>([])
  const orbitAnglesRef = useRef<number[]>(PLANETS.map((p) => p.offset))
  const smoothDirRef = useRef(1)
  const burstGroupRef = useRef<THREE.Group>(null)
  const cometGroupRef = useRef<THREE.Group>(null)
  const lineRef = useRef<THREE.Line>(null)
  const setWorldWhisper = useAuraStore((s) => s.setWorldWhisper)
  const [spawnedStars, setSpawnedStars] = useState<GalaxyState['spawnedStars']>([])
  const [shootingStars, setShootingStars] = useState<GalaxyState['shootingStars']>([])

  const constellationGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    const positions = new Float32Array(42 * 3)
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setDrawRange(0, 0)
    return geo
  }, [])

  const constellationLine = useMemo(() => {
    const mat = new THREE.LineBasicMaterial({
      color: '#fde68a',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
    })
    return new THREE.Line(constellationGeo, mat)
  }, [constellationGeo])

  useEffect(() => {
    const unsubscribe = gestureEventBus.subscribe((event) => {
      const nowSec = performance.now() / 1000
      applyGalaxyDiscreteEvent(
        event,
        galaxyStateRef.current,
        trackingBridge.signals,
        nowSec,
        setWorldWhisper,
      )
      if (event.gesture === 'PINCH') {
        setSpawnedStars([...galaxyStateRef.current.spawnedStars])
      } else if (event.gesture === 'SWIPE_LEFT' || event.gesture === 'SWIPE_RIGHT') {
        setShootingStars([...galaxyStateRef.current.shootingStars])
      }
    })
    return () => {
      unsubscribe()
      constellationGeo.dispose()
      ;(constellationLine.material as THREE.Material).dispose()
    }
  }, [constellationGeo, constellationLine, setWorldWhisper])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const nowSec = performance.now() / 1000
    const t = state.clock.elapsedTime
    const gs = galaxyStateRef.current

    applyGalaxyContinuousSignals(
      gs,
      trackingBridge.signals,
      nowSec,
      dt,
      setWorldWhisper,
    )

    // Subtle, serene camera breathing & damped pointer parallax
    const px = trackingBridge.signals.hasHands
      ? (trackingBridge.signals.palmX - 0.5) * 1.1
      : state.pointer.x * 0.65
    const py = trackingBridge.signals.hasHands
      ? (0.5 - trackingBridge.signals.palmY) * 0.72
      : state.pointer.y * 0.42

    const camDamp = 1 - Math.exp(-1.55 * dt)
    state.camera.position.x = THREE.MathUtils.lerp(state.camera.position.x, px, camDamp)
    state.camera.position.y = THREE.MathUtils.lerp(
      state.camera.position.y,
      3.15 + py,
      camDamp,
    )
    state.camera.position.z = THREE.MathUtils.lerp(state.camera.position.z, 11.6, camDamp)
    state.camera.lookAt(0, 0, 0)

    // Smoothly blend orbital direction so reversing never jumps planet positions
    smoothDirRef.current = THREE.MathUtils.lerp(
      smoothDirRef.current,
      gs.orbitDirection,
      1 - Math.exp(-1.2 * dt),
    )

    // Integrate planet angles continuously (physically smooth, ~72% slower)
    for (let i = 0; i < PLANETS.length; i++) {
      const p = PLANETS[i]
      const g = planetRefs.current[i]
      if (!g) continue
      orbitAnglesRef.current[i] += dt * p.speed * gs.orbitSpeed * smoothDirRef.current
      const angle = orbitAnglesRef.current[i]
      const rScale = 1 + gs.morphValue * 0.34
      g.position.set(
        Math.cos(angle) * p.orbit * rScale,
        Math.sin(angle * 0.65) * 0.58 * Math.sin(p.tilt * 2),
        Math.sin(angle) * p.orbit * rScale * 0.78,
      )
      g.rotation.y += dt * p.spin
    }

    // Animate persistent pinch-born star bursts with calm breathing pulse
    if (burstGroupRef.current) {
      const children = burstGroupRef.current.children
      for (let i = 0; i < children.length; i++) {
        const star = gs.spawnedStars[i]
        if (!star) continue
        const age = Math.max(0, nowSec - star.bornAt)
        const pulse = 1 + Math.sin(t * 1.15 + star.id) * 0.07
        const ringScale = age < 1.8 ? 1 + age * 2.1 : 0.001
        children[i].scale.setScalar(pulse)
        const ring = children[i].children[1]
        if (ring) {
          ring.scale.setScalar(ringScale)
          const rMat = (ring as THREE.Mesh).material as THREE.MeshBasicMaterial
          rMat.opacity = Math.max(0, 0.72 - age * 0.42)
        }
      }
    }

    // Animate shooting stars without allocating vectors per frame
    if (cometGroupRef.current) {
      const children = cometGroupRef.current.children
      for (let i = 0; i < children.length; i++) {
        const comet = gs.shootingStars[i]
        if (!comet) continue
        const age = nowSec - comet.bornAt
        if (age < 0 || age > comet.duration) {
          children[i].visible = false
          continue
        }
        children[i].visible = true
        children[i].position.copy(comet.start).addScaledVector(comet.velocity, age)
        SCRATCH_DIR.copy(comet.velocity).normalize()
        children[i].rotation.z = Math.atan2(SCRATCH_DIR.y, SCRATCH_DIR.x)
      }
    }

    // Update drawn constellation line
    const pts = gs.constellationPoints
    const attr = constellationGeo.getAttribute('position') as THREE.BufferAttribute
    const arr = attr.array as Float32Array
    for (let i = 0; i < pts.length; i++) {
      arr[i * 3] = pts[i].x
      arr[i * 3 + 1] = pts[i].y
      arr[i * 3 + 2] = pts[i].z
    }
    attr.needsUpdate = true
    constellationGeo.setDrawRange(0, pts.length)
  })

  return (
    <>
      <color attach="background" args={['#020412']} />
      <fogExp2 attach="fog" args={['#05071e', 0.018]} />
      <ambientLight intensity={0.35} color="#a5b4fc" />
      <pointLight position={[0, 0.5, 0]} intensity={3.2} color="#c4b5fd" distance={22} decay={2} />
      <directionalLight position={[8, 6, 4]} intensity={1.1} color="#93c5fd" />

      <Starfield count={2600} />
      <GalaxyParticles galaxyStateRef={galaxyStateRef} />

      {/* Orbiting sculpted planets */}
      {PLANETS.map((planet, idx) => (
        <group
          key={idx}
          ref={(el) => {
            planetRefs.current[idx] = el
          }}
        >
          <mesh>
            <sphereGeometry args={[planet.size, 32, 32]} />
            <meshStandardMaterial
              color={planet.color}
              emissive={planet.emissive}
              emissiveIntensity={0.65}
              metalness={0.35}
              roughness={0.45}
            />
          </mesh>
          {planet.ring && (
            <mesh rotation={[Math.PI * 0.42, 0.2, 0]}>
              <ringGeometry args={[planet.size * 1.45, planet.size * 2.15, 48]} />
              <meshBasicMaterial
                color="#ddd6fe"
                side={THREE.DoubleSide}
                transparent
                opacity={0.48}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
          )}
        </group>
      ))}

      {/* User pinch-spawned stars */}
      <group ref={burstGroupRef}>
        {spawnedStars.map((star) => (
          <group key={star.id} position={star.position}>
            <mesh>
              <sphereGeometry args={[0.14, 16, 16]} />
              <meshBasicMaterial color={star.color} toneMapped={false} />
            </mesh>
            <mesh>
              <ringGeometry args={[0.2, 0.27, 28]} />
              <meshBasicMaterial
                color={star.color}
                transparent
                opacity={0.75}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Shooting stars from SWIPE */}
      <group ref={cometGroupRef}>
        {shootingStars.map((comet) => (
          <group key={comet.id} visible={false}>
            <mesh>
              <sphereGeometry args={[0.09, 10, 10]} />
              <meshBasicMaterial color="#fffaf2" toneMapped={false} />
            </mesh>
            <mesh position={[-1.05, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <coneGeometry args={[0.055, 2.2, 8]} />
              <meshBasicMaterial
                color="#93c5fd"
                transparent
                opacity={0.62}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Index-finger drawn constellation */}
      <primitive object={constellationLine} ref={lineRef} />
    </>
  )
}
