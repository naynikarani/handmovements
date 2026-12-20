import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { ButterflyInstance, NatureState } from './natureGestures.ts'

function Butterfly({ butterfly }: { butterfly: ButterflyInstance }) {
  const rootRef = useRef<THREE.Group>(null)
  const wingLRef = useRef<THREE.Mesh>(null)
  const wingRRef = useRef<THREE.Mesh>(null)

  useFrame((state) => {
    const t = state.clock.elapsedTime * butterfly.speed + butterfly.phase
    if (rootRef.current) {
      rootRef.current.position.set(
        butterfly.origin.x + Math.sin(t * 0.62) * butterfly.radius,
        butterfly.origin.y + Math.sin(t * 1.1) * 0.32,
        butterfly.origin.z + Math.cos(t * 0.5) * butterfly.radius * 0.62,
      )
      rootRef.current.rotation.y = Math.atan2(
        Math.cos(t * 0.62) * butterfly.radius,
        -Math.sin(t * 0.5) * butterfly.radius * 0.62,
      )
    }
    const flap = Math.sin(t * 7.2) * 0.52
    if (wingLRef.current && wingRRef.current) {
      wingLRef.current.rotation.z = flap + 0.22
      wingRRef.current.rotation.z = -flap - 0.22
    }
  })

  return (
    <group ref={rootRef} scale={0.9}>
      <mesh ref={wingLRef} position={[-0.09, 0, 0]} rotation={[0, 0, 0.3]}>
        <circleGeometry args={[0.11, 12]} />
        <meshBasicMaterial
          color={butterfly.color}
          side={THREE.DoubleSide}
          transparent
          opacity={0.86}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={wingRRef} position={[0.09, 0, 0]} rotation={[0, 0, -0.3]}>
        <circleGeometry args={[0.11, 12]} />
        <meshBasicMaterial
          color={butterfly.color}
          side={THREE.DoubleSide}
          transparent
          opacity={0.86}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

interface NatureEffectsProps {
  natureStateRef: { current: NatureState }
  butterflies: ButterflyInstance[]
}

const TREES = [
  { x: -5.4, z: -3.2, h: 4.8 },
  { x: -3.8, z: -4.1, h: 5.6 },
  { x: -1.8, z: -4.8, h: 4.2 },
  { x: 1.9, z: -4.6, h: 5.1 },
  { x: 4.1, z: -3.8, h: 5.8 },
  { x: 5.6, z: -2.9, h: 4.4 },
  { x: -6.2, z: -1.2, h: 3.9 },
  { x: 6.1, z: -1.4, h: 4.1 },
] as const

const VINES = [
  { x: -4.2, z: -1.8 },
  { x: -2.9, z: -2.2 },
  { x: 2.9, z: -2.1 },
  { x: 4.4, z: -1.6 },
] as const

export function NatureEffects({ natureStateRef, butterflies }: NatureEffectsProps) {
  const firefliesRef = useRef<THREE.Points>(null)
  const grassRef = useRef<THREE.InstancedMesh>(null)
  const forestRef = useRef<THREE.Group>(null)
  const vineRefs = useRef<Array<THREE.Mesh | null>>([])
  const windPhaseRef = useRef(0)

  const dummy = useMemo(() => new THREE.Object3D(), [])

  const { fireflyGeo, grassData } = useMemo(() => {
    const fCount = 260
    const fPos = new Float32Array(fCount * 3)
    let seed = 82734
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }
    for (let i = 0; i < fCount; i++) {
      fPos[i * 3] = (rand() - 0.5) * 14
      fPos[i * 3 + 1] = -1.2 + rand() * 5.4
      fPos[i * 3 + 2] = -4.2 + rand() * 6.5
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(fPos, 3))

    const blades: Array<{ x: number; z: number; h: number; p: number }> = []
    for (let i = 0; i < 140; i++) {
      blades.push({
        x: (rand() - 0.5) * 11,
        z: -3.8 + rand() * 5.5,
        h: 0.25 + rand() * 0.42,
        p: rand() * Math.PI * 2,
      })
    }
    return { fireflyGeo: geo, grassData: blades }
  }, [])

  useEffect(() => {
    return () => {
      fireflyGeo.dispose()
    }
  }, [fireflyGeo])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const ns = natureStateRef.current

    // Accumulate wind phase continuously — prevents direction-flip jitter when wind changes
    windPhaseRef.current += dt * (0.42 + ns.windStrength * 0.32)
    const wp = windPhaseRef.current

    ns.forestExpansion = THREE.MathUtils.lerp(
      ns.forestExpansion,
      ns.forestExpansionTarget,
      1 - Math.exp(-0.65 * dt),
    )

    // Enchanted forest trees stay grounded with whisper-soft crown breathing
    if (forestRef.current) {
      forestRef.current.children.forEach((child, idx) => {
        const s = 0.28 + ns.forestExpansion * 0.88
        child.scale.set(
          Math.max(0.01, s),
          Math.max(0.01, ns.forestExpansion * 1.15),
          Math.max(0.01, s),
        )
        const treeSway =
          Math.sin(wp * 0.65 + idx * 1.4) * (0.005 + ns.windStrength * 0.011)
        child.rotation.z = treeSway
      })
    }

    // Climbing vines sway slowly with organic secondary ripple
    vineRefs.current.forEach((mesh, idx) => {
      if (!mesh) return
      const g = 0.22 + ns.vineGrowth * 1.12
      mesh.scale.set(1, g, 1)
      mesh.rotation.z =
        (Math.sin(wp * 0.85 + idx * 1.7) * 0.7 +
          Math.sin(wp * 0.43 + idx * 2.9) * 0.3) *
        (0.016 + ns.windStrength * 0.026)
    })

    // Peaceful grass breeze with layered individual frequencies (max ~5°)
    if (grassRef.current) {
      for (let i = 0; i < grassData.length; i++) {
        const b = grassData[i]
        const primary = Math.sin(wp * (0.85 + (i % 5) * 0.07) + b.p)
        const secondary = Math.sin(wp * 0.42 + b.x * 0.65 + b.z * 0.4) * 0.35
        const swayAmp = 0.028 + ns.windStrength * 0.068
        dummy.position.set(b.x, -1.65 + b.h * 0.5, b.z)
        dummy.scale.set(1, b.h, 1)
        dummy.rotation.set(0, b.p, (primary * 0.75 + secondary * 0.25) * swayAmp)
        dummy.updateMatrix()
        grassRef.current.setMatrixAt(i, dummy.matrix)
      }
      grassRef.current.instanceMatrix.needsUpdate = true
    }

    // Calm floating fireflies & gentle golden pollen vortex
    if (firefliesRef.current) {
      const attr = fireflyGeo.getAttribute('position') as THREE.BufferAttribute
      const arr = attr.array as Float32Array
      for (let i = 0; i < arr.length; i += 3) {
        if (ns.swirlStrength > 0.06) {
          const x = arr[i]
          const z = arr[i + 2]
          const ang = dt * ns.swirlStrength * 0.48
          arr[i] = x * Math.cos(ang) - z * Math.sin(ang)
          arr[i + 2] = x * Math.sin(ang) + z * Math.cos(ang)
        } else {
          arr[i] += Math.sin(t * 0.35 + i) * dt * 0.065
        }
        arr[i + 1] += Math.cos(t * 0.42 + i * 0.3) * dt * 0.055
      }
      attr.needsUpdate = true
    }
  })

  return (
    <group>
      {/* Mossy forest meadow floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.66, -1]}>
        <circleGeometry args={[14, 48]} />
        <meshStandardMaterial
          color="#0a281d"
          roughness={0.92}
          metalness={0.05}
        />
      </mesh>

      {/* Sunbeam shafts piercing the canopy */}
      <mesh position={[-2.2, 2.2, -3.5]} rotation={[0, 0, -0.28]}>
        <coneGeometry args={[1.4, 8.5, 16, 1, true]} />
        <meshBasicMaterial
          color="#fef08a"
          transparent
          opacity={0.08}
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <mesh position={[2.6, 2.4, -3.8]} rotation={[0, 0, 0.24]}>
        <coneGeometry args={[1.2, 8.8, 16, 1, true]} />
        <meshBasicMaterial
          color="#d9f99d"
          transparent
          opacity={0.07}
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Swaying grass field */}
      <instancedMesh ref={grassRef} args={[undefined, undefined, grassData.length]}>
        <coneGeometry args={[0.025, 1, 4]} />
        <meshStandardMaterial color="#34d399" roughness={0.7} />
      </instancedMesh>

      {/* Rising emerald vines */}
      {VINES.map((v, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            vineRefs.current[idx] = el
          }}
          position={[v.x, -0.3, v.z]}
        >
          <cylinderGeometry args={[0.03, 0.06, 2.8, 6]} />
          <meshStandardMaterial color="#166534" roughness={0.7} />
        </mesh>
      ))}

      {/* Enchanted forest trees awakened by BOTH_HANDS_SPREAD */}
      <group ref={forestRef}>
        {TREES.map((tree, idx) => (
          <group key={idx} position={[tree.x, -1.65, tree.z]}>
            <mesh position={[0, tree.h * 0.24, 0]}>
              <cylinderGeometry args={[0.14, 0.24, tree.h * 0.48, 8]} />
              <meshStandardMaterial color="#2a2118" roughness={0.9} />
            </mesh>
            <mesh position={[0, tree.h * 0.56, 0]}>
              <coneGeometry args={[1.25, tree.h * 0.46, 9]} />
              <meshStandardMaterial color="#0f4c36" roughness={0.8} />
            </mesh>
            <mesh position={[0, tree.h * 0.78, 0]}>
              <coneGeometry args={[0.92, tree.h * 0.36, 9]} />
              <meshStandardMaterial color="#15803d" roughness={0.75} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Fluttering butterflies */}
      {butterflies.map((b) => (
        <Butterfly key={b.id} butterfly={b} />
      ))}

      {/* Ambient fireflies & golden pollen */}
      <points ref={firefliesRef} geometry={fireflyGeo}>
        <pointsMaterial
          color="#fde68a"
          size={0.075}
          transparent
          opacity={0.78}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  )
}
