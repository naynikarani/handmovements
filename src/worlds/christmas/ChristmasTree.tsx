import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { ChristmasState, UserOrnament } from './christmasGestures.ts'

const TREE_PARTICLE_VERT = /* glsl */ `
  attribute vec3 aTreePos;
  attribute float aHeightNorm;
  attribute float aPhase;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uProgress;
  uniform float uBrightness;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;

    // 1. Swirling golden vortex before locking into cone silhouette
    float swirlAngle = uTime * 1.55 + aPhase + (1.0 - uProgress) * 4.5;
    float swirlRadius = 3.2 - uProgress * 2.1 + sin(uTime + aPhase) * 0.35;
    vec3 swirlPos = vec3(
      cos(swirlAngle) * swirlRadius,
      -1.6 + aHeightNorm * 4.6 + sin(uTime * 1.1 + aPhase) * 0.3,
      sin(swirlAngle) * swirlRadius
    );

    // Progressive bottom-to-top locking into the tree silhouette
    float localLock = smoothstep(aHeightNorm * 0.65, aHeightNorm * 0.65 + 0.34, uProgress);
    vec3 pos = mix(swirlPos, aTreePos, localLock);

    // Subtle idle ambient shimmer before ritual starts
    float visibleMask = smoothstep(0.0, 0.14, uProgress);
    float twinkle = 0.72 + 0.28 * sin(uTime * 2.8 + aPhase * 8.0);
    vAlpha = visibleMask * twinkle * clamp(uBrightness, 0.25, 1.65);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(-mvPos.z, 1.0);
    gl_PointSize = clamp((1.2 + localLock * 1.1) * uPixelRatio * (92.0 / dist), 1.4, 16.0);
    gl_Position = projectionMatrix * mvPos;
  }
`

const TREE_PARTICLE_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float glow = exp(-d * d * 20.0);
    gl_FragColor = vec4(vColor, glow * vAlpha);
  }
`

interface ChristmasTreeProps {
  christmasStateRef: { current: ChristmasState }
  userOrnaments: UserOrnament[]
}

const BRANCH_TIERS = [
  { y: -0.95, r: 1.72, h: 1.05 },
  { y: -0.15, r: 1.42, h: 0.98 },
  { y: 0.62, r: 1.12, h: 0.92 },
  { y: 1.32, r: 0.84, h: 0.86 },
  { y: 1.98, r: 0.56, h: 0.78 },
] as const

export function ChristmasTree({
  christmasStateRef,
  userOrnaments,
}: ChristmasTreeProps) {
  const tierRefs = useRef<Array<THREE.Mesh | null>>([])
  const starGroupRef = useRef<THREE.Group>(null)
  const lightsRef = useRef<THREE.Group>(null)
  const treeLightRef = useRef<THREE.PointLight>(null)

  const { particleGeo, particleMat, builtinLights, builtinOrnaments } = useMemo(() => {
    const count = 1900
    const startPos = new Float32Array(count * 3)
    const treePos = new Float32Array(count * 3)
    const heightNorm = new Float32Array(count)
    const phases = new Float32Array(count)
    const colors = new Float32Array(count * 3)

    let seed = 25122026
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }

    const cGold = new THREE.Color('#fcd34d')
    const cWarm = new THREE.Color('#fff7ed')
    const cIce = new THREE.Color('#bae6fd')
    const cEmerald = new THREE.Color('#34d399')

    for (let i = 0; i < count; i++) {
      const h = rand()
      const y = -1.45 + h * 4.35
      const maxR = (1 - h) * 1.78 + 0.06
      const spiral = h * Math.PI * 16 + rand() * 0.55
      const r = maxR * (0.72 + rand() * 0.34)

      treePos[i * 3] = Math.cos(spiral) * r
      treePos[i * 3 + 1] = y
      treePos[i * 3 + 2] = Math.sin(spiral) * r

      startPos[i * 3] = (rand() - 0.5) * 6
      startPos[i * 3 + 1] = -1.6 + rand() * 0.6
      startPos[i * 3 + 2] = (rand() - 0.5) * 6

      heightNorm[i] = h
      phases[i] = rand() * Math.PI * 2

      const roll = rand()
      const chosen =
        roll < 0.48 ? cGold : roll < 0.7 ? cWarm : roll < 0.88 ? cEmerald : cIce
      colors[i * 3] = chosen.r
      colors[i * 3 + 1] = chosen.g
      colors[i * 3 + 2] = chosen.b
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(startPos, 3))
    geo.setAttribute('aTreePos', new THREE.BufferAttribute(treePos, 3))
    geo.setAttribute('aHeightNorm', new THREE.BufferAttribute(heightNorm, 1))
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3))

    const mat = new THREE.ShaderMaterial({
      vertexShader: TREE_PARTICLE_VERT,
      fragmentShader: TREE_PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uBrightness: { value: 1 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
    })

    // Built-in fairy light spiral
    const lights: Array<{ pos: [number, number, number]; color: string }> = []
    for (let i = 0; i < 42; i++) {
      const h = i / 42
      const angle = h * Math.PI * 10
      const r = (1 - h) * 1.62 + 0.14
      lights.push({
        pos: [Math.cos(angle) * r, -1.25 + h * 3.85, Math.sin(angle) * r],
        color: i % 3 === 0 ? '#fde68a' : i % 3 === 1 ? '#bae6fd' : '#fda4af',
      })
    }

    // Built-in ornaments revealed at stage 5
    const orns: Array<{ pos: [number, number, number]; color: string }> = []
    const ornPalette = ['#ef4444', '#fcd34d', '#e2e8f0', '#38bdf8']
    for (let i = 0; i < 16; i++) {
      const h = 0.1 + (i / 16) * 0.72
      const angle = i * 2.399
      const r = (1 - h) * 1.56 + 0.16
      orns.push({
        pos: [Math.cos(angle) * r, -1.2 + h * 3.7, Math.sin(angle) * r],
        color: ornPalette[i % ornPalette.length],
      })
    }

    return {
      particleGeo: geo,
      particleMat: mat,
      builtinLights: lights,
      builtinOrnaments: orns,
    }
  }, [])

  useEffect(() => {
    return () => {
      particleGeo.dispose()
      particleMat.dispose()
    }
  }, [particleGeo, particleMat])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const cs = christmasStateRef.current

    // Gently advance tree ritual formation progress
    cs.treeProgress = THREE.MathUtils.lerp(cs.treeProgress, cs.treeTarget, dt * 1.15)
    cs.lightBrightness = THREE.MathUtils.lerp(
      cs.lightBrightness,
      cs.lightDimTarget,
      dt * 2.2,
    )

    particleMat.uniforms.uTime.value = t
    particleMat.uniforms.uProgress.value = cs.treeProgress
    particleMat.uniforms.uBrightness.value = cs.lightBrightness

    // Stage 3 & 4: Progressive evergreen branch tiers expand bottom-to-top
    BRANCH_TIERS.forEach((_, idx) => {
      const mesh = tierRefs.current[idx]
      if (!mesh) return
      const start = 0.28 + idx * 0.09
      const tierT = THREE.MathUtils.smoothstep(cs.treeProgress, start, start + 0.26)
      mesh.scale.set(
        Math.max(0.001, tierT),
        Math.max(0.001, tierT),
        Math.max(0.001, tierT),
      )
      mesh.visible = tierT > 0.02
    })

    // Stage 5 & 6: Lights and ornaments illuminate with gentle warm twinkle
    if (lightsRef.current) {
      const lightT = THREE.MathUtils.smoothstep(cs.treeProgress, 0.56, 0.88)
      lightsRef.current.visible = lightT > 0.02
      lightsRef.current.scale.setScalar(Math.max(0.001, lightT))
      lightsRef.current.children.forEach((child, idx) => {
        const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial
        if (mat && 'opacity' in mat) {
          mat.opacity =
            lightT *
            Math.min(1, cs.lightBrightness) *
            (0.76 + 0.24 * Math.sin(t * 1.35 + idx))
        }
      })
    }

    // Stage 7: Radiant golden crown star descends & turns majestically
    if (starGroupRef.current) {
      const starT = THREE.MathUtils.smoothstep(cs.treeProgress, 0.78, 0.99)
      starGroupRef.current.visible = starT > 0.02
      const pulse = 1 + Math.sin(t * 1.25) * 0.055 + cs.starBoost * 0.48
      starGroupRef.current.scale.setScalar(Math.max(0.001, starT * pulse))
      starGroupRef.current.position.y = THREE.MathUtils.lerp(4.0, 2.75, starT)
      starGroupRef.current.rotation.y = t * 0.22
    }

    if (treeLightRef.current) {
      treeLightRef.current.intensity =
        THREE.MathUtils.smoothstep(cs.treeProgress, 0.35, 1.0) *
        3.1 *
        cs.lightBrightness
    }
  })

  return (
    <group position={[0, 0, -1.6]}>
      {/* Progressive 1,900 golden swirling ritual particles forming the tree */}
      <points
        geometry={particleGeo}
        material={particleMat}
        frustumCulled={false}
      />

      {/* Frosted evergreen branch tiers appearing after silhouette locks */}
      {BRANCH_TIERS.map((tier, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            tierRefs.current[idx] = el
          }}
          position={[0, tier.y, 0]}
          visible={false}
        >
          <coneGeometry args={[tier.r, tier.h, 12]} />
          <meshStandardMaterial
            color={idx % 2 === 0 ? '#0c3b2e' : '#11513d'}
            roughness={0.82}
            metalness={0.08}
          />
        </mesh>
      ))}

      {/* Built-in ornaments & twinkling fairy lights */}
      <group ref={lightsRef} visible={false}>
        {builtinLights.map((light, idx) => (
          <mesh key={`l-${idx}`} position={light.pos}>
            <sphereGeometry args={[0.045, 8, 8]} />
            <meshBasicMaterial
              color={light.color}
              transparent
              opacity={0.85}
              toneMapped={false}
            />
          </mesh>
        ))}
        {builtinOrnaments.map((orn, idx) => (
          <mesh key={`o-${idx}`} position={orn.pos}>
            <sphereGeometry args={[0.085, 14, 14]} />
            <meshStandardMaterial
              color={orn.color}
              emissive={orn.color}
              emissiveIntensity={0.55}
              metalness={0.85}
              roughness={0.18}
            />
          </mesh>
        ))}
      </group>

      {/* User-pinched ornaments */}
      {userOrnaments.map((orn) => (
        <mesh key={orn.id} position={orn.position}>
          <sphereGeometry args={[0.1, 16, 16]} />
          <meshStandardMaterial
            color={orn.color}
            emissive={orn.color}
            emissiveIntensity={0.85}
            metalness={0.88}
            roughness={0.14}
            toneMapped={false}
          />
        </mesh>
      ))}

      {/* Stage 7: Crowning golden star */}
      <group ref={starGroupRef} position={[0, 2.75, 0]} visible={false}>
        <mesh>
          <octahedronGeometry args={[0.32, 0]} />
          <meshBasicMaterial color="#fde68a" toneMapped={false} />
        </mesh>
        <mesh rotation={[0, Math.PI / 4, Math.PI / 4]}>
          <octahedronGeometry args={[0.24, 0]} />
          <meshBasicMaterial color="#fffbeb" toneMapped={false} />
        </mesh>
      </group>

      <pointLight
        ref={treeLightRef}
        position={[0, 1.2, 1.2]}
        color="#fcd34d"
        intensity={0}
        distance={14}
        decay={2}
      />
    </group>
  )
}
