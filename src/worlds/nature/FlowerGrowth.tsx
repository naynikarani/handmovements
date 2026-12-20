import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { PersistentFlower } from './natureGestures.ts'

interface FlowerGrowthProps {
  flower: PersistentFlower
  windStrengthRef: { current: number }
}

/**
 * Animates a single flower authentically through all 6 botanical growth stages:
 * 1. Seed appears in soil (0.0 -> 0.14)
 * 2. Stem grows upward (0.14 -> 0.40)
 * 3. Leaves emerge & arch (0.34 -> 0.58)
 * 4. Flower bud swells (0.50 -> 0.68)
 * 5. Layered petals gradually unfold (0.62 -> 0.92)
 * 6. Glowing pollen floats upward from the bloom (0.82 -> 1.0+)
 */
export function FlowerGrowth({ flower, windStrengthRef }: FlowerGrowthProps) {
  const rootRef = useRef<THREE.Group>(null)
  const seedRef = useRef<THREE.Mesh>(null)
  const stemRef = useRef<THREE.Mesh>(null)
  const leafLRef = useRef<THREE.Mesh>(null)
  const leafRRef = useRef<THREE.Mesh>(null)
  const headRef = useRef<THREE.Group>(null)
  const budRef = useRef<THREE.Mesh>(null)
  const petalRefs = useRef<Array<THREE.Group | null>>([])
  const pollenRef = useRef<THREE.Points>(null)
  const swayPhaseRef = useRef(flower.phase)

  const petalCount =
    flower.species === 'daisy'
      ? 10
      : flower.species === 'lotus'
        ? 8
        : flower.species === 'lily'
          ? 6
          : 5

  const pollenGeo = useMemo(() => {
    const count = 18
    const pos = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2
      const r = 0.08 + (i % 3) * 0.08
      pos[i * 3] = Math.cos(a) * r
      pos[i * 3 + 1] = 0.05 + (i % 5) * 0.12
      pos[i * 3 + 2] = Math.sin(a) * r
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return geo
  }, [])

  const stemHeight = flower.species === 'lotus' ? 1.05 : flower.species === 'lily' ? 1.38 : 1.2

  useEffect(() => {
    return () => {
      pollenGeo.dispose()
    }
  }, [pollenGeo])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const age = Math.max(0, t - flower.bornAt)
    // Graceful unhurried 6-stage bloom ritual over ~7.2 seconds
    const p = Math.min(1, age / 7.2)

    // Accumulated smooth wind phase (prevents jitter & rapid direction flips)
    swayPhaseRef.current += dt * (0.42 + windStrengthRef.current * 0.24)
    const sp = swayPhaseRef.current

    // Gentle, independent flower sway
    if (rootRef.current) {
      const harmonic =
        Math.sin(sp) * 0.72 + Math.sin(sp * 0.47 + flower.phase * 1.3) * 0.28
      const amp = (0.018 + windStrengthRef.current * 0.032) * Math.min(1, p * 1.2)
      rootRef.current.rotation.z = harmonic * amp
      rootRef.current.rotation.x = Math.cos(sp * 0.63 + flower.phase) * amp * 0.55
    }

    // Stage 1: Seed glow & fade as stem emerges
    if (seedRef.current) {
      const seedIn = Math.min(1, p / 0.14)
      const seedOut = 1 - THREE.MathUtils.smoothstep(p, 0.25, 0.5)
      seedRef.current.scale.setScalar(Math.max(0.001, seedIn * seedOut * 1.15))
    }

    // Stage 2: Stem growth
    const stemT = THREE.MathUtils.smoothstep(p, 0.12, 0.44)
    if (stemRef.current) {
      stemRef.current.scale.set(1, Math.max(0.001, stemT), 1)
      stemRef.current.position.y = (stemHeight * stemT) * 0.5
    }

    // Stage 3: Arched leaves emerge with delicate slow breath
    const leafT = THREE.MathUtils.smoothstep(p, 0.3, 0.6)
    const leafBreath = Math.sin(sp * 0.75 + flower.phase) * 0.028
    if (leafLRef.current && leafRRef.current) {
      leafLRef.current.scale.setScalar(Math.max(0.001, leafT))
      leafRRef.current.scale.setScalar(Math.max(0.001, leafT))
      leafLRef.current.position.y = stemHeight * 0.38
      leafRRef.current.position.y = stemHeight * 0.48
      leafLRef.current.rotation.z = 0.92 + leafBreath
      leafRRef.current.rotation.z = -0.88 - leafBreath
    }

    // Head follows top of stem
    if (headRef.current) {
      headRef.current.position.y = stemHeight * stemT
      const budScale = THREE.MathUtils.smoothstep(p, 0.4, 0.66)
      headRef.current.scale.setScalar(Math.max(0.001, budScale * flower.scale))
    }

    // Stage 4: Closed bud shrinks slightly as petals take over
    if (budRef.current) {
      const openFade = 1 - THREE.MathUtils.smoothstep(p, 0.68, 0.9)
      budRef.current.scale.setScalar(Math.max(0.001, openFade))
    }

    // Stage 5: Layered petals gradually unfold outward
    const unfoldT = THREE.MathUtils.smoothstep(p, 0.58, 0.94)
    for (let i = 0; i < petalRefs.current.length; i++) {
      const pg = petalRefs.current[i]
      if (!pg) continue
      const targetAngle =
        flower.species === 'daisy'
          ? 1.38
          : flower.species === 'lily'
            ? 1.15
            : 0.95
      pg.rotation.x = THREE.MathUtils.lerp(0.15, targetAngle, unfoldT)
      pg.scale.setScalar(Math.max(0.001, THREE.MathUtils.smoothstep(p, 0.5, 0.78)))
    }

    // Stage 6: Glowing golden pollen drifts softly upward
    if (pollenRef.current) {
      const pollenT = THREE.MathUtils.smoothstep(p, 0.8, 1.0)
      pollenRef.current.visible = pollenT > 0.02
      const mat = pollenRef.current.material as THREE.PointsMaterial
      mat.opacity = pollenT * (0.58 + Math.sin(t * 1.1 + flower.phase) * 0.2)
      const attr = pollenGeo.getAttribute('position') as THREE.BufferAttribute
      const arr = attr.array as Float32Array
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] = ((t * 0.11 + i * 0.15 + flower.phase) % 1.05) + 0.05
      }
      attr.needsUpdate = true
    }
  })

  const petalWidth =
    flower.species === 'lotus' ? 0.18 : flower.species === 'daisy' ? 0.095 : 0.14
  const petalLen =
    flower.species === 'lily' ? 0.42 : flower.species === 'daisy' ? 0.36 : 0.32

  return (
    <group
      ref={rootRef}
      position={[flower.x, -1.65, flower.z]}
      rotation={[0, flower.phase, 0]}
    >
      {/* Stage 1: Glowing seed */}
      <mesh ref={seedRef} position={[0, 0.06, 0]}>
        <sphereGeometry args={[0.09, 12, 12]} />
        <meshStandardMaterial
          color="#fde68a"
          emissive="#f59e0b"
          emissiveIntensity={1.2}
        />
      </mesh>

      {/* Stage 2: Stem */}
      <mesh ref={stemRef}>
        <cylinderGeometry args={[0.026, 0.042, stemHeight, 8]} />
        <meshStandardMaterial color="#15803d" roughness={0.65} />
      </mesh>

      {/* Stage 3: Arched leaves */}
      <mesh
        ref={leafLRef}
        position={[-0.14, 0.45, 0]}
        rotation={[0, 0, 0.92]}
        scale={[0.001, 0.001, 0.001]}
      >
        <sphereGeometry args={[0.16, 10, 8]} />
        <meshStandardMaterial color="#34d399" roughness={0.55} />
      </mesh>
      <mesh
        ref={leafRRef}
        position={[0.14, 0.56, 0]}
        rotation={[0, 0.4, -0.88]}
        scale={[0.001, 0.001, 0.001]}
      >
        <sphereGeometry args={[0.14, 10, 8]} />
        <meshStandardMaterial color="#10b981" roughness={0.55} />
      </mesh>

      {/* Stage 4 & 5: Flower head, bud, and unfolding petals */}
      <group ref={headRef} scale={0.001}>
        <mesh ref={budRef} position={[0, 0.1, 0]}>
          <sphereGeometry args={[0.13, 12, 12]} />
          <meshStandardMaterial
            color={flower.petalColor}
            emissive={flower.petalColor}
            emissiveIntensity={0.28}
            roughness={0.35}
          />
        </mesh>

        {/* Golden stamen core */}
        <mesh position={[0, 0.08, 0]}>
          <sphereGeometry args={[0.09, 14, 14]} />
          <meshStandardMaterial
            color={flower.coreColor}
            emissive={flower.coreColor}
            emissiveIntensity={1.1}
            toneMapped={false}
          />
        </mesh>

        {Array.from({ length: petalCount }).map((_, idx) => {
          const angle = (idx / petalCount) * Math.PI * 2
          return (
            <group key={idx} rotation={[0, angle, 0]}>
              <group
                ref={(el) => {
                  petalRefs.current[idx] = el
                }}
                position={[0, 0.04, 0.06]}
              >
                <mesh position={[0, petalLen * 0.45, 0]} scale={[petalWidth, petalLen, 0.045]}>
                  <sphereGeometry args={[0.5, 10, 10]} />
                  <meshStandardMaterial
                    color={flower.petalColor}
                    emissive={flower.petalColor}
                    emissiveIntensity={0.22}
                    roughness={0.3}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              </group>
            </group>
          )
        })}

        {/* Stage 6: Rising golden pollen */}
        <points ref={pollenRef} geometry={pollenGeo} visible={false}>
          <pointsMaterial
            color="#fde68a"
            size={0.055}
            transparent
            opacity={0}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
      </group>
    </group>
  )
}
