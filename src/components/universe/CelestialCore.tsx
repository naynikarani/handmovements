import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { WORLDS } from '../../data/worlds.ts'
import { useAuraStore } from '../../store/useAuraStore.ts'

const CORE_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vPos;

  void main() {
    vPos = position;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`

const CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uPrimary;
  uniform vec3 uAccent;

  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vPos;

  void main() {
    float ndv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.35);

    float ripple =
      sin(vPos.x * 5.2 + uTime * 0.9) *
      cos(vPos.y * 4.8 - uTime * 0.72) *
      sin(vPos.z * 5.6 + uTime * 0.65);

    vec3 inner = mix(uPrimary * 0.62, uAccent, 0.45 + 0.35 * ripple);
    vec3 coreWhite = vec3(1.0, 0.97, 0.93);
    vec3 col = mix(inner, coreWhite, pow(ndv, 1.9) * 0.78);
    col += uPrimary * fresnel * 1.35;

    float alpha = 0.56 + fresnel * 0.42;
    gl_FragColor = vec4(col, alpha);
  }
`

const HALO_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const HALO_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec2 vUv;

  void main() {
    vec2 centered = vUv - vec2(0.5);
    float d = length(centered) * 2.0;
    float pulse = 0.92 + 0.08 * sin(uTime * 0.9);
    float outer = exp(-d * d * 4.2) * 0.62;
    float inner = exp(-d * d * 14.0) * 0.58;
    float alpha = (outer + inner) * pulse * uIntensity;
    alpha *= 1.0 - smoothstep(0.55, 1.0, d);

    vec3 col = mix(uColor, vec3(0.98, 0.95, 1.0), inner * 0.65);
    gl_FragColor = vec4(col, alpha);
  }
`

const DEFAULT_PRIMARY = new THREE.Color('#9f7aea')
const DEFAULT_ACCENT = new THREE.Color('#e9d5ff')

export function CelestialCore() {
  const rootRef = useRef<THREE.Group>(null)
  const haloRef = useRef<THREE.Mesh>(null)
  const ring1Ref = useRef<THREE.Mesh>(null)
  const ring2Ref = useRef<THREE.Mesh>(null)
  const ring3Ref = useRef<THREE.Mesh>(null)
  const crystalRef = useRef<THREE.Mesh>(null)
  const nodesRef = useRef<THREE.Group>(null)

  const targetPrimary = useMemo(() => new THREE.Color('#9f7aea'), [])
  const targetAccent = useMemo(() => new THREE.Color('#e9d5ff'), [])

  const { coreMaterial, haloMaterial, ringGeo1, ringGeo2, ringGeo3, orbitDots } =
    useMemo(() => {
      const cMat = new THREE.ShaderMaterial({
        vertexShader: CORE_VERTEX_SHADER,
        fragmentShader: CORE_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uPrimary: { value: DEFAULT_PRIMARY.clone() },
          uAccent: { value: DEFAULT_ACCENT.clone() },
        },
      })

      const hMat = new THREE.ShaderMaterial({
        vertexShader: HALO_VERTEX_SHADER,
        fragmentShader: HALO_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: DEFAULT_PRIMARY.clone() },
          uIntensity: { value: 0.72 },
        },
      })

      const g1 = new THREE.TorusGeometry(1.12, 0.012, 16, 128)
      const g2 = new THREE.TorusGeometry(1.38, 0.009, 16, 128)
      const g3 = new THREE.TorusGeometry(1.62, 0.007, 16, 128)

      const dots: Array<{ angle: number; radius: number; y: number; size: number }> = []
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2
        const radius = i % 2 === 0 ? 1.38 : 1.62
        const y = Math.sin(angle * 2) * 0.25
        dots.push({ angle, radius, y, size: i % 3 === 0 ? 0.036 : 0.022 })
      }

      return {
        coreMaterial: cMat,
        haloMaterial: hMat,
        ringGeo1: g1,
        ringGeo2: g2,
        ringGeo3: g3,
        orbitDots: dots,
      }
    }, [])

  useEffect(() => {
    return () => {
      coreMaterial.dispose()
      haloMaterial.dispose()
      ringGeo1.dispose()
      ringGeo2.dispose()
      ringGeo3.dispose()
    }
  }, [coreMaterial, haloMaterial, ringGeo1, ringGeo2, ringGeo3])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const hoveredWorld = useAuraStore.getState().hoveredWorld

    if (hoveredWorld) {
      targetPrimary.set(WORLDS[hoveredWorld].palette.glow)
      targetAccent.set(WORLDS[hoveredWorld].palette.accent)
    } else {
      targetPrimary.copy(DEFAULT_PRIMARY)
      targetAccent.copy(DEFAULT_ACCENT)
    }

    coreMaterial.uniforms.uTime.value = t
    coreMaterial.uniforms.uPrimary.value.lerp(targetPrimary, dt * 2.5)
    coreMaterial.uniforms.uAccent.value.lerp(targetAccent, dt * 2.5)

    haloMaterial.uniforms.uTime.value = t
    haloMaterial.uniforms.uColor.value.lerp(targetPrimary, dt * 2.5)
    haloMaterial.uniforms.uIntensity.value = THREE.MathUtils.lerp(
      haloMaterial.uniforms.uIntensity.value,
      hoveredWorld ? 0.86 : 0.72,
      dt * 3.0,
    )

    if (rootRef.current) {
      rootRef.current.position.y = 0.08 + Math.sin(t * 0.55) * 0.14
    }

    if (haloRef.current) {
      haloRef.current.quaternion.copy(state.camera.quaternion)
    }

    if (ring1Ref.current) {
      ring1Ref.current.rotation.x = 0.62 + t * 0.085
      ring1Ref.current.rotation.y = t * 0.11
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.x = -0.48 - t * 0.068
      ring2Ref.current.rotation.z = t * 0.09
    }
    if (ring3Ref.current) {
      ring3Ref.current.rotation.y = -t * 0.055
      ring3Ref.current.rotation.x = 1.05 + Math.sin(t * 0.12) * 0.18
    }
    if (crystalRef.current) {
      crystalRef.current.rotation.y = t * 0.2
      crystalRef.current.rotation.x = Math.sin(t * 0.18) * 0.2
      const breathe = 1 + Math.sin(t * 0.72) * 0.04
      crystalRef.current.scale.setScalar(breathe)
    }
    if (nodesRef.current) {
      nodesRef.current.rotation.y = -t * 0.1
      nodesRef.current.rotation.z = Math.sin(t * 0.11) * 0.1
    }
  })

  return (
    <group ref={rootRef} position={[0, 0.08, 0]}>
      {/* Volumetric radial backlight billboard */}
      <mesh ref={haloRef} material={haloMaterial} renderOrder={-1}>
        <planeGeometry args={[5.4, 5.4]} />
      </mesh>

      {/* Luminous plasma core shell */}
      <mesh material={coreMaterial}>
        <sphereGeometry args={[0.62, 48, 48]} />
      </mesh>

      {/* Solid inner pearl star */}
      <mesh>
        <sphereGeometry args={[0.21, 32, 32]} />
        <meshBasicMaterial color="#fffaf2" toneMapped={false} />
      </mesh>

      {/* Inner sacred-geometry octahedron crystal */}
      <mesh ref={crystalRef}>
        <octahedronGeometry args={[0.42, 0]} />
        <meshStandardMaterial
          color="#f5f0ff"
          emissive="#c4b5fd"
          emissiveIntensity={1.1}
          metalness={0.8}
          roughness={0.14}
          transparent
          opacity={0.48}
          wireframe
        />
      </mesh>

      {/* Delicate celestial armillary rings */}
      <mesh ref={ring1Ref} geometry={ringGeo1}>
        <meshStandardMaterial
          color="#efe9ff"
          emissive="#b794f4"
          emissiveIntensity={0.9}
          metalness={0.92}
          roughness={0.2}
          transparent
          opacity={0.78}
        />
      </mesh>

      <mesh ref={ring2Ref} geometry={ringGeo2}>
        <meshStandardMaterial
          color="#e2e8f0"
          emissive="#93c5fd"
          emissiveIntensity={0.75}
          metalness={0.88}
          roughness={0.25}
          transparent
          opacity={0.6}
        />
      </mesh>

      <mesh ref={ring3Ref} geometry={ringGeo3}>
        <meshStandardMaterial
          color="#fef3c7"
          emissive="#c4b5fd"
          emissiveIntensity={0.6}
          metalness={0.92}
          roughness={0.22}
          transparent
          opacity={0.44}
        />
      </mesh>

      {/* Orbiting celestial pearl nodes */}
      <group ref={nodesRef}>
        {orbitDots.map((dot, idx) => (
          <mesh
            key={idx}
            position={[
              Math.cos(dot.angle) * dot.radius,
              dot.y,
              Math.sin(dot.angle) * dot.radius,
            ]}
          >
            <sphereGeometry args={[dot.size, 12, 12]} />
            <meshBasicMaterial
              color={idx % 2 === 0 ? '#f7f3eb' : '#ddd6fe'}
              transparent
              opacity={0.85}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>

      {/* Soft local core light */}
      <pointLight color="#d8b4fe" intensity={1.9} distance={9} decay={2} />
    </group>
  )
}
