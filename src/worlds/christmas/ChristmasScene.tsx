import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Starfield } from '../../components/universe/Starfield.tsx'
import { gestureEventBus } from '../../engine/gestureEvents.ts'
import { trackingBridge } from '../../engine/trackingBridge.ts'
import { useAuraStore } from '../../store/useAuraStore.ts'
import {
  applyChristmasContinuousSignals,
  applyChristmasDiscreteEvent,
  createChristmasState,
  type ChristmasState,
} from './christmasGestures.ts'
import { ChristmasTree } from './ChristmasTree.tsx'
import { SnowParticles } from './SnowParticles.tsx'

const AURORA_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uOffset;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    p.z += sin(p.x * 0.45 + uTime * 0.55 + uOffset) * 1.15;
    p.y += cos(p.x * 0.32 - uTime * 0.35 + uOffset) * 0.38;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`

const AURORA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOffset;
  uniform float uBoost;
  varying vec2 vUv;
  void main() {
    float wave = 0.5 + 0.5 * sin(vUv.x * 16.0 + uOffset * 2.5 + uTime * 0.65);
    float fadeY = smoothstep(0.0, 0.32, vUv.y) * (1.0 - smoothstep(0.68, 1.0, vUv.y));
    float fadeX = smoothstep(0.0, 0.2, vUv.x) * (1.0 - smoothstep(0.8, 1.0, vUv.x));
    vec3 col = mix(vec3(0.35, 0.85, 0.95), vec3(0.62, 0.95, 0.78), wave);
    col = mix(col, vec3(0.76, 0.68, 0.98), smoothstep(0.45, 0.92, vUv.y) * 0.6);
    gl_FragColor = vec4(col, fadeY * fadeX * (0.28 + 0.36 * wave) * uBoost);
  }
`

const BG_TREES = [
  { x: -6.2, z: -5.2, s: 1.1 },
  { x: -4.4, z: -6.0, s: 1.35 },
  { x: -2.8, z: -6.8, s: 0.95 },
  { x: 3.1, z: -6.6, s: 1.2 },
  { x: 4.8, z: -5.6, s: 1.4 },
  { x: 6.4, z: -4.9, s: 1.0 },
] as const

export function ChristmasScene() {
  const christmasStateRef = useRef<ChristmasState>(createChristmasState())
  const clockSecRef = useRef(0)
  const setWorldWhisper = useAuraStore((s) => s.setWorldWhisper)
  const [ornaments, setOrnaments] = useState<ChristmasState['ornaments']>([])

  const auroraMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: AURORA_VERT,
        fragmentShader: AURORA_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uOffset: { value: 0 },
          uBoost: { value: 0.42 },
        },
      }),
    [],
  )

  useEffect(() => {
    const unsubscribe = gestureEventBus.subscribe((event) => {
      applyChristmasDiscreteEvent(
        event,
        christmasStateRef.current,
        clockSecRef.current,
        setWorldWhisper,
        () => setOrnaments([...christmasStateRef.current.ornaments]),
      )
    })
    return () => {
      unsubscribe()
      auroraMat.dispose()
    }
  }, [auroraMat, setWorldWhisper])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    clockSecRef.current = state.clock.elapsedTime
    const cs = christmasStateRef.current

    applyChristmasContinuousSignals(
      cs,
      trackingBridge.signals,
      dt,
      setWorldWhisper,
    )

    auroraMat.uniforms.uTime.value = state.clock.elapsedTime
    auroraMat.uniforms.uOffset.value = cs.auroraOffset
    auroraMat.uniforms.uBoost.value = cs.auroraBoost

    // Gentle frame-rate-independent parallax winter vista
    const px = trackingBridge.signals.hasHands
      ? (trackingBridge.signals.palmX - 0.5) * 0.95
      : state.pointer.x * 0.55
    const py = trackingBridge.signals.hasHands
      ? (0.5 - trackingBridge.signals.palmY) * 0.38
      : state.pointer.y * 0.22

    const camDamp = 1 - Math.exp(-1.5 * dt)
    state.camera.position.x = THREE.MathUtils.lerp(state.camera.position.x, px, camDamp)
    state.camera.position.y = THREE.MathUtils.lerp(state.camera.position.y, 0.9 + py, camDamp)
    state.camera.position.z = THREE.MathUtils.lerp(state.camera.position.z, 9.2, camDamp)
    state.camera.lookAt(0, 0.35, -1.8)
  })

  return (
    <>
      <color attach="background" args={['#061124']} />
      <fogExp2 attach="fog" args={['#0a1b36', 0.028]} />
      <ambientLight intensity={0.48} color="#bfdbfe" />
      <directionalLight position={[-6, 9, 4]} intensity={1.05} color="#dbeafe" />
      <directionalLight position={[6, 4, -2]} intensity={0.45} color="#fde68a" />

      <Starfield count={1800} />

      {/* Northern lights curtain responding to SWIPE */}
      <mesh position={[0, 3.8, -8.5]} rotation={[0.14, 0, -0.05]} material={auroraMat}>
        <planeGeometry args={[24, 4.4, 48, 8]} />
      </mesh>

      {/* Rolling moonlit snow landscape */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.55, -1.8]}>
        <circleGeometry args={[18, 56]} />
        <meshStandardMaterial color="#dce8f5" roughness={0.78} metalness={0.08} />
      </mesh>

      {/* Distant snow-covered alpine cottages with warm glowing windows */}
      <group position={[-4.6, -1.15, -5.8]} rotation={[0, 0.4, 0]}>
        <mesh>
          <boxGeometry args={[0.95, 0.72, 0.85]} />
          <meshStandardMaterial color="#243142" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.52, 0]} rotation={[0, Math.PI / 4, 0]}>
          <coneGeometry args={[0.85, 0.58, 4]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.75} />
        </mesh>
        <mesh position={[0.18, 0.02, 0.44]}>
          <planeGeometry args={[0.24, 0.24]} />
          <meshBasicMaterial color="#fcd34d" toneMapped={false} />
        </mesh>
      </group>

      <group position={[5.1, -1.2, -6.2]} rotation={[0, -0.35, 0]}>
        <mesh>
          <boxGeometry args={[0.82, 0.65, 0.78]} />
          <meshStandardMaterial color="#243142" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.46, 0]} rotation={[0, Math.PI / 4, 0]}>
          <coneGeometry args={[0.76, 0.5, 4]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.75} />
        </mesh>
        <mesh position={[-0.14, 0.02, 0.4]}>
          <planeGeometry args={[0.22, 0.22]} />
          <meshBasicMaterial color="#fbbf24" toneMapped={false} />
        </mesh>
      </group>

      {/* Snow-covered perimeter pines */}
      {BG_TREES.map((t, idx) => (
        <group key={idx} position={[t.x, -1.55, t.z]} scale={t.s}>
          <mesh position={[0, 0.75, 0]}>
            <coneGeometry args={[0.92, 1.5, 8]} />
            <meshStandardMaterial color="#132d35" roughness={0.88} />
          </mesh>
          <mesh position={[0, 1.48, 0]}>
            <coneGeometry args={[0.7, 1.25, 8]} />
            <meshStandardMaterial color="#1e444e" roughness={0.82} />
          </mesh>
          <mesh position={[0, 1.98, 0]}>
            <coneGeometry args={[0.42, 0.7, 8]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.72} />
          </mesh>
        </group>
      ))}

      {/* Progressive 7-stage Christmas Tree Ritual (starts empty!) */}
      <ChristmasTree
        christmasStateRef={christmasStateRef}
        userOrnaments={ornaments}
      />

      {/* Multi-depth magical snowfall */}
      <SnowParticles christmasStateRef={christmasStateRef} />
    </>
  )
}
