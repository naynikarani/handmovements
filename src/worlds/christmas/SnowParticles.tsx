import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { ChristmasState } from './christmasGestures.ts'

const SNOW_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uIntensity;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float fallSpeed = 0.55 + uIntensity * 0.68;
    p.y = mod(p.y - uTime * fallSpeed - aPhase * 2.0, 11.0) - 3.2;
    p.x += sin(uTime * 0.6 + aPhase * 4.0) * (0.28 + uIntensity * 0.2);
    p.z += cos(uTime * 0.48 + aPhase * 3.0) * 0.22;

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    float dist = max(-mvPos.z, 1.0);
    vAlpha = clamp(0.45 + 0.35 * sin(uTime * 1.8 + aPhase * 6.0), 0.15, 0.95) * clamp(uIntensity * 0.85, 0.35, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (88.0 / dist), 1.4, 14.0);
    gl_Position = projectionMatrix * mvPos;
  }
`

const SNOW_FRAG = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float flake = exp(-d * d * 16.0);
    gl_FragColor = vec4(0.92, 0.96, 1.0, flake * vAlpha);
  }
`

interface SnowParticlesProps {
  christmasStateRef: { current: ChristmasState }
}

export function SnowParticles({ christmasStateRef }: SnowParticlesProps) {
  const { geometry, material } = useMemo(() => {
    const count = 1500
    const positions = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    const phases = new Float32Array(count)

    let seed = 12252026
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rand() - 0.5) * 20
      positions[i * 3 + 1] = rand() * 11 - 3.2
      positions[i * 3 + 2] = (rand() - 0.5) * 16 - 1.5
      sizes[i] = rand() < 0.15 ? 2.1 + rand() * 1.4 : 0.7 + rand() * 1.25
      phases[i] = rand() * Math.PI * 2
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))

    const mat = new THREE.ShaderMaterial({
      vertexShader: SNOW_VERT,
      fragmentShader: SNOW_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uIntensity: { value: 0.52 },
      },
    })

    return { geometry: geo, material: mat }
  }, [])

  useEffect(() => {
    return () => {
      geometry.dispose()
      material.dispose()
    }
  }, [geometry, material])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const cs = christmasStateRef.current
    cs.snowIntensity = THREE.MathUtils.lerp(cs.snowIntensity, cs.snowTarget, dt * 1.6)
    material.uniforms.uTime.value = state.clock.elapsedTime
    material.uniforms.uIntensity.value = cs.snowIntensity
  })

  return <points geometry={geometry} material={material} frustumCulled={false} />
}
