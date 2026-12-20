import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { WORLD_LIST, type WorldConfig } from '../../data/worlds.ts'
import { useResponsiveLayout } from '../../hooks/useResponsiveLayout.ts'
import { useAuraStore } from '../../store/useAuraStore.ts'

const THREAD_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const THREAD_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uOffset;
  uniform float uStrength;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    float x = vUv.x;
    float edgeFade = smoothstep(0.0, 0.22, x) * (1.0 - smoothstep(0.84, 1.0, x));
    float pulseDist = (fract(x * 1.15 - uTime * 0.24 + uOffset) - 0.5) * 6.5;
    float pulse = exp(-(pulseDist * pulseDist));
    float base = 0.22 + pulse * 0.85;
    float alpha = base * edgeFade * uStrength;
    vec3 col = mix(uColor, vec3(1.0, 0.98, 0.95), pulse * 0.5);
    gl_FragColor = vec4(col, alpha);
  }
`

interface ThreadItemProps {
  world: WorldConfig
  isCompact: boolean
}

function ConstellationThread({ world, isCompact }: ThreadItemProps) {
  const matRef = useRef<THREE.ShaderMaterial | null>(null)

  const { geometry, material } = useMemo(() => {
    const end = isCompact ? world.compactPosition : world.position
    const endVec = new THREE.Vector3(end[0], end[1], end[2])
    const startVec = new THREE.Vector3(0, 0.08, 0)
    const dir = endVec.clone().normalize()
    startVec.addScaledVector(dir, 1.05)

    const mid = startVec.clone().lerp(endVec, 0.5)
    mid.y += world.position[1] > 0 ? 0.55 : -0.45
    mid.z += 0.35

    const curve = new THREE.QuadraticBezierCurve3(startVec, mid, endVec)
    const geo = new THREE.TubeGeometry(curve, 36, 0.0085, 6, false)

    const mat = new THREE.ShaderMaterial({
      vertexShader: THREAD_VERTEX_SHADER,
      fragmentShader: THREAD_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOffset: { value: world.floatOffset * 0.17 },
        uStrength: { value: 0.28 },
        uColor: { value: new THREE.Color(world.palette.primary) },
      },
    })

    return { geometry: geo, material: mat }
  }, [world, isCompact])

  useEffect(() => {
    matRef.current = material
    return () => {
      geometry.dispose()
      material.dispose()
    }
  }, [geometry, material])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const mat = matRef.current
    if (!mat) return
    mat.uniforms.uTime.value = state.clock.elapsedTime
    const { phase, hoveredWorld } = useAuraStore.getState()
    const target =
      phase === 'intro'
        ? 0.16
        : phase === 'universe'
          ? hoveredWorld === world.id
            ? 0.9
            : hoveredWorld
              ? 0.12
              : 0.3
          : 0.04
    mat.uniforms.uStrength.value = THREE.MathUtils.lerp(
      mat.uniforms.uStrength.value,
      target,
      dt * 4.0,
    )
  })

  return <mesh geometry={geometry} material={material} />
}

export function ConstellationThreads() {
  const { isCompact } = useResponsiveLayout()
  return (
    <group>
      {WORLD_LIST.map((world) => (
        <ConstellationThread key={world.id} world={world} isCompact={isCompact} />
      ))}
    </group>
  )
}
