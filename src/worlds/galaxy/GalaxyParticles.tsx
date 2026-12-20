import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GalaxyState } from './GalaxyInteractions.ts'

const GALAXY_VERT = /* glsl */ `
  attribute vec3 aSpherePos;
  attribute vec3 aExpandPos;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;

  uniform float uTime;
  uniform float uMorph;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    vColor = aColor;
    vec3 pos = position;
    if (uMorph >= 0.0) {
      pos = mix(position, aExpandPos, uMorph);
    } else {
      pos = mix(position, aSpherePos, -uMorph);
    }

    float wave = 0.82 + 0.18 * sin(uTime * 0.78 + aPhase);
    vTwinkle = wave;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(-mvPos.z, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (118.0 / dist) * (0.9 + 0.1 * wave), 1.2, 15.0);
    gl_Position = projectionMatrix * mvPos;
  }
`

const GALAXY_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float core = exp(-d * d * 24.0);
    float halo = (1.0 - smoothstep(0.0, 0.5, d)) * 0.42;
    vec3 col = mix(vColor, vec3(1.0, 0.98, 0.96), core * 0.62);
    gl_FragColor = vec4(col, (core + halo) * vTwinkle);
  }
`

const NEBULA_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const NEBULA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uOpacity;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.05 + vec2(3.1, 1.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float radial = 1.0 - smoothstep(0.15, 1.0, r);
    float n = fbm(p * 2.4 + vec2(uTime * 0.011, -uTime * 0.008));
    float cloud = smoothstep(0.32, 0.85, n) * radial;
    vec3 col = mix(uColorA, uColorB, n);
    gl_FragColor = vec4(col, cloud * uOpacity);
  }
`

function seeded(seed: number): () => number {
  let s = seed % 2147483647
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

interface GalaxyParticlesProps {
  galaxyStateRef: { current: GalaxyState }
}

export function GalaxyParticles({ galaxyStateRef }: GalaxyParticlesProps) {
  const spiralRef = useRef<THREE.Group>(null)
  const nebulaRef = useRef<THREE.Group>(null)
  const coreHaloRef = useRef<THREE.Mesh>(null)
  const nebulaAngleRef = useRef(0)
  const smoothOrbitDirRef = useRef(1)

  const { geometry, material, nebulaMat1, nebulaMat2, coreHaloMat } = useMemo(() => {
    const count = 4200
    const rand = seeded(442026)
    const positions = new Float32Array(count * 3)
    const spherePos = new Float32Array(count * 3)
    const expandPos = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    const phases = new Float32Array(count)

    const cCore = new THREE.Color('#fff4e6')
    const cViolet = new THREE.Color('#9b72ff')
    const cIndigo = new THREE.Color('#4f46e5')
    const cElectric = new THREE.Color('#38bdf8')
    const cRose = new THREE.Color('#c084fc')
    const tmpColor = new THREE.Color()

    const arms = 4
    for (let i = 0; i < count; i++) {
      const arm = i % arms
      const radius = Math.pow(rand(), 1.35) * 8.2 + 0.12
      const spinAngle = radius * 0.72
      const branchAngle = (arm / arms) * Math.PI * 2
      const scatter = (0.18 + radius * 0.11) * (rand() - 0.5) * 2

      const x = Math.cos(branchAngle + spinAngle) * radius + scatter
      const z =
        Math.sin(branchAngle + spinAngle) * radius +
        (rand() - 0.5) * (0.28 + radius * 0.2)
      const y = (rand() - 0.5) * (0.9 / (1 + radius * 0.32) + 0.12)

      positions[i * 3] = x
      positions[i * 3 + 1] = y
      positions[i * 3 + 2] = z

      // Contracted glowing sphere target (FIST)
      const u = Math.acos(2 * rand() - 1)
      const v = rand() * Math.PI * 2
      const sr = 0.55 + Math.pow(rand(), 0.7) * 1.45
      spherePos[i * 3] = sr * Math.sin(u) * Math.cos(v)
      spherePos[i * 3 + 1] = sr * Math.cos(u)
      spherePos[i * 3 + 2] = sr * Math.sin(u) * Math.sin(v)

      // Expanded cosmic web target (OPEN_PALM)
      const expandFactor = 1.9 + rand() * 0.75
      expandPos[i * 3] = x * expandFactor
      expandPos[i * 3 + 1] = (y + (rand() - 0.5) * 3.8) * 1.4
      expandPos[i * 3 + 2] = z * expandFactor

      const t = Math.min(1, radius / 7.5)
      if (t < 0.25) {
        tmpColor.copy(cCore).lerp(cRose, t * 4)
      } else if (t < 0.6) {
        tmpColor.copy(cViolet).lerp(cIndigo, (t - 0.25) / 0.35)
      } else {
        tmpColor.copy(cIndigo).lerp(cElectric, (t - 0.6) / 0.4)
      }

      colors[i * 3] = tmpColor.r
      colors[i * 3 + 1] = tmpColor.g
      colors[i * 3 + 2] = tmpColor.b

      sizes[i] = rand() < 0.08 ? 2.1 + rand() * 1.8 : 0.65 + rand() * 1.15
      phases[i] = rand() * Math.PI * 2
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('aSpherePos', new THREE.BufferAttribute(spherePos, 3))
    geo.setAttribute('aExpandPos', new THREE.BufferAttribute(expandPos, 3))
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3))
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))

    const mat = new THREE.ShaderMaterial({
      vertexShader: GALAXY_VERT,
      fragmentShader: GALAXY_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
    })

    const nMat1 = new THREE.ShaderMaterial({
      vertexShader: NEBULA_VERT,
      fragmentShader: NEBULA_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color('#4c1d95') },
        uColorB: { value: new THREE.Color('#2563eb') },
        uOpacity: { value: 0.36 },
      },
    })

    const nMat2 = new THREE.ShaderMaterial({
      vertexShader: NEBULA_VERT,
      fragmentShader: NEBULA_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 12 },
        uColorA: { value: new THREE.Color('#7c3aed') },
        uColorB: { value: new THREE.Color('#c084fc') },
        uOpacity: { value: 0.28 },
      },
    })

    const cHaloMat = new THREE.ShaderMaterial({
      vertexShader: NEBULA_VERT,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float d = length((vUv - 0.5) * 2.0);
          float pulse = 0.94 + 0.06 * sin(uTime * 0.65);
          float core = exp(-d * d * 12.0) * 0.85;
          float aura = exp(-d * d * 3.4) * 0.48;
          float mask = 1.0 - smoothstep(0.65, 1.0, d);
          vec3 col = mix(vec3(0.58, 0.42, 0.98), vec3(1.0, 0.96, 0.9), core * 0.82);
          gl_FragColor = vec4(col, (core + aura) * mask * pulse);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: {
        uTime: { value: 0 },
      },
    })

    return {
      geometry: geo,
      material: mat,
      nebulaMat1: nMat1,
      nebulaMat2: nMat2,
      coreHaloMat: cHaloMat,
    }
  }, [])

  useEffect(() => {
    return () => {
      geometry.dispose()
      material.dispose()
      nebulaMat1.dispose()
      nebulaMat2.dispose()
      coreHaloMat.dispose()
    }
  }, [geometry, material, nebulaMat1, nebulaMat2, coreHaloMat])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const gs = galaxyStateRef.current
    const damp = 1 - Math.exp(-1.55 * dt)

    gs.morphValue = THREE.MathUtils.lerp(gs.morphValue, gs.morphTarget, damp)
    gs.nebulaScale = THREE.MathUtils.lerp(
      gs.nebulaScale,
      gs.nebulaScaleTarget,
      1 - Math.exp(-1.15 * dt),
    )

    // Smoothly blend rotation sign so flipping direction never jumps
    smoothOrbitDirRef.current = THREE.MathUtils.lerp(
      smoothOrbitDirRef.current,
      gs.orbitDirection,
      1 - Math.exp(-1.2 * dt),
    )

    material.uniforms.uTime.value = t
    material.uniforms.uMorph.value = gs.morphValue

    nebulaMat1.uniforms.uTime.value = t
    nebulaMat2.uniforms.uTime.value = t + 8
    nebulaMat1.uniforms.uOpacity.value = 0.36 + (gs.nebulaScale - 1) * 0.2
    nebulaMat2.uniforms.uOpacity.value = 0.28 + (gs.nebulaScale - 1) * 0.18

    coreHaloMat.uniforms.uTime.value = t
    if (coreHaloRef.current) {
      coreHaloRef.current.quaternion.copy(state.camera.quaternion)
    }

    if (spiralRef.current) {
      spiralRef.current.rotation.y +=
        dt * 0.036 * gs.orbitSpeed * smoothOrbitDirRef.current
    }
    if (nebulaRef.current) {
      nebulaRef.current.scale.setScalar(gs.nebulaScale)
      nebulaAngleRef.current += dt * 0.008 * smoothOrbitDirRef.current
      nebulaRef.current.rotation.z = nebulaAngleRef.current
    }
  })

  return (
    <group>
      {/* Dynamic volumetric nebula clouds */}
      <group ref={nebulaRef} position={[0, 0, -4.8]}>
        <mesh material={nebulaMat1}>
          <planeGeometry args={[19, 14]} />
        </mesh>
        <mesh material={nebulaMat2} rotation={[0, 0, 1.1]} position={[1.2, -0.5, -1.2]}>
          <planeGeometry args={[16, 12]} />
        </mesh>
      </group>

      {/* Tilted spiral galaxy particle arms */}
      <group ref={spiralRef} rotation={[0.44, 0, -0.16]}>
        <points geometry={geometry} material={material} frustumCulled={false} />
        {/* Luminous serene galactic nucleus */}
        <mesh>
          <sphereGeometry args={[0.3, 24, 24]} />
          <meshBasicMaterial color="#fff8ef" toneMapped={false} />
        </mesh>
      </group>

      {/* Volumetric radial corona facing camera (gently breathing) */}
      <mesh ref={coreHaloRef} material={coreHaloMat} renderOrder={-1}>
        <planeGeometry args={[4.4, 4.4]} />
      </mesh>
    </group>
  )
}
