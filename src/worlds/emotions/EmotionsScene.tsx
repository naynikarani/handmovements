import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { trackingBridge } from '../../engine/trackingBridge.ts'
import { ambientAudio } from '../../engine/ambientAudio.ts'
import { useAuraStore } from '../../store/useAuraStore.ts'
import { EmotionEffects } from './EmotionEffects.tsx'
import {
  EMOTION_CONFIGS,
  resolveEmotionMode,
  type EmotionMode,
} from './emotionsGestures.ts'

export function EmotionsScene() {
  const modeRef = useRef<EmotionMode>('ambient')
  const bgRef = useRef<THREE.Color>(null)
  const fogRef = useRef<THREE.FogExp2>(null)
  const setWorldWhisper = useAuraStore((s) => s.setWorldWhisper)

  const targetBg = useMemo(() => new THREE.Color(EMOTION_CONFIGS.ambient.bg), [])
  const targetFog = useMemo(() => new THREE.Color(EMOTION_CONFIGS.ambient.fog), [])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const signals = trackingBridge.signals
    const nextMode = resolveEmotionMode(signals, modeRef.current)

    if (nextMode !== modeRef.current) {
      modeRef.current = nextMode
      setWorldWhisper(EMOTION_CONFIGS[nextMode].label)
      ambientAudio.triggerSparkle(
        nextMode === 'love'
          ? 659
          : nextMode === 'joy'
            ? 880
            : nextMode === 'hope'
              ? 784
              : nextMode === 'sadness'
                ? 392
                : 523,
      )
    }

    const cfg = EMOTION_CONFIGS[modeRef.current]
    targetBg.set(cfg.bg)
    targetFog.set(cfg.fog)

    const damp = 1 - Math.exp(-1.8 * dt)
    if (bgRef.current) bgRef.current.lerp(targetBg, damp)
    if (fogRef.current) fogRef.current.color.lerp(targetFog, damp)

    // Smooth camera drift reacting to hand/mouse
    const px = signals.hasHands
      ? (signals.palmX - 0.5) * 1.15
      : state.pointer.x * 0.65
    const py = signals.hasHands
      ? (0.5 - signals.palmY) * 0.65
      : state.pointer.y * 0.35

    state.camera.position.x = THREE.MathUtils.lerp(state.camera.position.x, px, dt * 2.0)
    state.camera.position.y = THREE.MathUtils.lerp(state.camera.position.y, 0.25 + py, dt * 2.0)
    state.camera.position.z = THREE.MathUtils.lerp(state.camera.position.z, 9.6, dt * 2.2)
    state.camera.lookAt(0, 0, -1.0)
  })

  return (
    <>
      <color ref={bgRef} attach="background" args={[EMOTION_CONFIGS.ambient.bg]} />
      <fogExp2 ref={fogRef} attach="fog" args={[EMOTION_CONFIGS.ambient.fog, 0.032]} />
      <ambientLight intensity={0.62} color="#f5d0fe" />
      <pointLight position={[0, 1.5, 2]} intensity={1.8} color="#f9a8d4" distance={18} decay={2} />
      <EmotionEffects modeRef={modeRef} />
    </>
  )
}
