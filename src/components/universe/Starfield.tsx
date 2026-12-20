import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const STAR_VERTEX_SHADER = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;
  attribute float aSpeed;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vTwinkle;
  varying float vDepthFade;

  void main() {
    vColor = aColor;

    float wave = sin(uTime * aSpeed + aPhase);
    float harmonic = sin(uTime * (aSpeed * 0.43) + aPhase * 1.9);
    vTwinkle = 0.62 + 0.38 * (0.65 * wave + 0.35 * harmonic);

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float dist = max(-mvPosition.z, 1.0);
    vDepthFade = 1.0 - smoothstep(12.0, 58.0, dist);

    gl_PointSize = aScale * uPixelRatio * (135.0 / dist) * (0.85 + 0.25 * vTwinkle);
    gl_PointSize = clamp(gl_PointSize, 0.9, 14.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`

const STAR_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vTwinkle;
  varying float vDepthFade;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Soft glowing core with delicate airy falloff
    float core = exp(-d * d * 26.0);
    float halo = (1.0 - smoothstep(0.0, 0.5, d)) * 0.34;
    float alpha = (core + halo) * vTwinkle * vDepthFade;

    vec3 col = mix(vColor, vec3(1.0, 0.99, 0.96), core * 0.58);
    gl_FragColor = vec4(col, alpha);
  }
`

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

interface StarfieldProps {
  count?: number
}

export function Starfield({ count = 2800 }: StarfieldProps) {
  const groupRef = useRef<THREE.Group>(null)

  const { geometry, material } = useMemo(() => {
    const rand = seededRandom(202612)
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const scales = new Float32Array(count)
    const phases = new Float32Array(count)
    const speeds = new Float32Array(count)

    const palette = [
      new THREE.Color('#f7f3eb'), // warm starlight pearl
      new THREE.Color('#dbeafe'), // crisp icy white-blue
      new THREE.Color('#c4b5fd'), // soft lavender star
      new THREE.Color('#a5b4fc'), // indigo glint
      new THREE.Color('#fde68a'), // rare warm gold dust
    ]

    for (let i = 0; i < count; i++) {
      // Spherical shell distribution with slight galactic band preference
      const radius = 12 + Math.pow(rand(), 0.72) * 44
      const theta = rand() * Math.PI * 2
      const isBand = rand() < 0.42
      const phi = isBand
        ? Math.PI / 2 + (rand() - 0.5) * 0.75 + (rand() - 0.5) * 0.35
        : Math.acos(2 * rand() - 1)

      const sinPhi = Math.sin(phi)
      positions[i * 3] = radius * sinPhi * Math.cos(theta)
      positions[i * 3 + 1] = radius * Math.cos(phi)
      positions[i * 3 + 2] = radius * sinPhi * Math.sin(theta) - 6

      const roll = rand()
      let chosen: THREE.Color
      if (roll < 0.46) chosen = palette[0]
      else if (roll < 0.7) chosen = palette[1]
      else if (roll < 0.87) chosen = palette[2]
      else if (roll < 0.96) chosen = palette[3]
      else chosen = palette[4]

      colors[i * 3] = chosen.r
      colors[i * 3 + 1] = chosen.g
      colors[i * 3 + 2] = chosen.b

      const isBright = rand() < 0.06
      scales[i] = isBright ? 1.7 + rand() * 1.65 : 0.45 + rand() * 0.95
      phases[i] = rand() * Math.PI * 2
      speeds[i] = 0.55 + rand() * 1.9
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3))
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1))
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1))

    const mat = new THREE.ShaderMaterial({
      vertexShader: STAR_VERTEX_SHADER,
      fragmentShader: STAR_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
    })

    return { geometry: geo, material: mat }
  }, [count])

  useEffect(() => {
    const handleResize = () => {
      material.uniforms.uPixelRatio.value = Math.min(
        window.devicePixelRatio || 1,
        2,
      )
    }
    window.addEventListener('resize', handleResize, { passive: true })
    return () => {
      window.removeEventListener('resize', handleResize)
      geometry.dispose()
      material.dispose()
    }
  }, [geometry, material])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    material.uniforms.uTime.value = state.clock.elapsedTime
    if (groupRef.current) {
      groupRef.current.rotation.y += dt * 0.0085
      groupRef.current.rotation.x += dt * 0.0018
    }
  })

  return (
    <group ref={groupRef}>
      <points geometry={geometry} material={material} frustumCulled={false} />
    </group>
  )
}
