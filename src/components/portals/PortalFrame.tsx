import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { WorldConfig } from '../../data/worlds.ts'
import {
  PORTAL_HALO_FRAGMENT_SHADER,
  PORTAL_HALO_VERTEX_SHADER,
} from './portalShaders.ts'

interface PortalFrameProps {
  world: WorldConfig
  isHoveredRef: { current: boolean }
}

export function PortalFrame({ world, isHoveredRef }: PortalFrameProps) {
  const innerFiligreeRef = useRef<THREE.Mesh>(null)
  const outerArcRef = useRef<THREE.Group>(null)
  const mainMatRef = useRef<THREE.MeshStandardMaterial>(null)
  const hoverMixRef = useRef(0)

  const {
    mainTorusGeo,
    innerTorusGeo,
    arcGeo1,
    arcGeo2,
    haloMat,
    beads,
  } = useMemo(() => {
    const main = new THREE.TorusGeometry(1.02, 0.032, 24, 96)
    const inner = new THREE.TorusGeometry(0.955, 0.011, 12, 84)
    const a1 = new THREE.TorusGeometry(1.16, 0.0085, 10, 64, Math.PI * 0.65)
    const a2 = new THREE.TorusGeometry(1.21, 0.0065, 10, 64, Math.PI * 0.48)

    const hMat = new THREE.ShaderMaterial({
      vertexShader: PORTAL_HALO_VERTEX_SHADER,
      fragmentShader: PORTAL_HALO_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: {
        uGlow: { value: new THREE.Color(world.palette.glow) },
        uAccent: { value: new THREE.Color(world.palette.accent) },
        uHover: { value: 0 },
        uTime: { value: world.floatOffset },
      },
    })

    const count = world.id === 'christmas' ? 6 : world.id === 'nature' ? 5 : 4
    const beadList: Array<{ angle: number; radius: number; size: number }> = []
    for (let i = 0; i < count; i++) {
      beadList.push({
        angle: (i / count) * Math.PI * 2 + world.floatOffset * 0.25,
        radius: 1.17 + (i % 2 === 0 ? 0.02 : -0.02),
        size: i % 2 === 0 ? 0.034 : 0.024,
      })
    }

    return {
      mainTorusGeo: main,
      innerTorusGeo: inner,
      arcGeo1: a1,
      arcGeo2: a2,
      haloMat: hMat,
      beads: beadList,
    }
  }, [world])

  useEffect(() => {
    return () => {
      mainTorusGeo.dispose()
      innerTorusGeo.dispose()
      arcGeo1.dispose()
      arcGeo2.dispose()
      haloMat.dispose()
    }
  }, [mainTorusGeo, innerTorusGeo, arcGeo1, arcGeo2, haloMat])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const target = isHoveredRef.current ? 1 : 0
    hoverMixRef.current = THREE.MathUtils.lerp(hoverMixRef.current, target, dt * 5.2)

    haloMat.uniforms.uTime.value = t + world.floatOffset
    haloMat.uniforms.uHover.value = hoverMixRef.current

    if (mainMatRef.current) {
      mainMatRef.current.emissiveIntensity = 0.65 + hoverMixRef.current * 0.95
    }

    if (innerFiligreeRef.current) {
      innerFiligreeRef.current.rotation.z = t * (0.14 + hoverMixRef.current * 0.16)
    }

    if (outerArcRef.current) {
      outerArcRef.current.rotation.z =
        -t * (0.09 + hoverMixRef.current * 0.14) + world.floatOffset
    }
  })

  return (
    <group>
      {/* Volumetric outer glow halo */}
      <mesh position={[0, 0, -0.08]} material={haloMat}>
        <planeGeometry args={[3.55, 3.55]} />
      </mesh>

      {/* Primary sculpted metallic-light ring */}
      <mesh geometry={mainTorusGeo}>
        <meshStandardMaterial
          ref={mainMatRef}
          color={world.palette.accent}
          emissive={world.palette.glow}
          emissiveIntensity={0.65}
          metalness={0.86}
          roughness={0.22}
          toneMapped={false}
        />
      </mesh>

      {/* Delicate inner ring */}
      <mesh ref={innerFiligreeRef} geometry={innerTorusGeo} position={[0, 0, 0.03]}>
        <meshStandardMaterial
          color="#f8fafc"
          emissive={world.palette.primary}
          emissiveIntensity={0.55}
          metalness={0.9}
          roughness={0.18}
          transparent
          opacity={0.78}
        />
      </mesh>

      {/* Counter-rotating broken celestial arcs & floating pearl beads */}
      <group ref={outerArcRef} position={[0, 0, -0.02]}>
        <mesh geometry={arcGeo1}>
          <meshBasicMaterial
            color={world.palette.primary}
            transparent
            opacity={0.62}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
        <mesh geometry={arcGeo2} rotation={[0, 0, Math.PI * 1.08]}>
          <meshBasicMaterial
            color={world.palette.accent}
            transparent
            opacity={0.48}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
        {beads.map((bead, idx) => (
          <mesh
            key={idx}
            position={[
              Math.cos(bead.angle) * bead.radius,
              Math.sin(bead.angle) * bead.radius,
              0.04,
            ]}
          >
            {world.id === 'christmas' ? (
              <octahedronGeometry args={[bead.size * 1.35, 0]} />
            ) : (
              <sphereGeometry args={[bead.size, 10, 10]} />
            )}
            <meshBasicMaterial
              color={idx % 2 === 0 ? world.palette.accent : world.palette.primary}
              transparent
              opacity={0.88}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>

      {/* Subtle signature sculptural accents */}
      {world.id === 'galaxy' && (
        <mesh rotation={[Math.PI * 0.42, -0.25, 0.22]}>
          <torusGeometry args={[1.32, 0.008, 8, 72]} />
          <meshBasicMaterial
            color="#c4b5fd"
            transparent
            opacity={0.38}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {world.id === 'emotions' && (
        <mesh position={[0, 0, 0.04]}>
          <torusGeometry args={[1.1, 0.005, 8, 72]} />
          <meshBasicMaterial
            color="#fbcfe8"
            transparent
            opacity={0.44}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  )
}
