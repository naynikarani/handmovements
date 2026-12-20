import { useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { gestureEventBus } from '../../engine/gestureEvents.ts'
import { trackingBridge } from '../../engine/trackingBridge.ts'
import { useAuraStore } from '../../store/useAuraStore.ts'
import { FlowerGrowth } from './FlowerGrowth.tsx'
import { NatureEffects } from './NatureEffects.tsx'
import {
  applyNatureContinuousSignals,
  applyNatureDiscreteEvent,
  createNatureState,
  type NatureState,
} from './natureGestures.ts'

export function NatureScene() {
  const natureStateRef = useRef<NatureState>(createNatureState(0))
  const windStrengthRef = useRef(0.25)
  const clockSecRef = useRef(0)
  const setWorldWhisper = useAuraStore((s) => s.setWorldWhisper)
  const [flowers, setFlowers] = useState<NatureState['flowers']>(
    () => createNatureState(0).flowers,
  )
  const [butterflies, setButterflies] = useState<NatureState['butterflies']>(
    () => createNatureState(0).butterflies,
  )

  useEffect(() => {
    const syncLists = () => {
      setFlowers([...natureStateRef.current.flowers])
      setButterflies([...natureStateRef.current.butterflies])
    }
    const unsubscribe = gestureEventBus.subscribe((event) => {
      applyNatureDiscreteEvent(
        event,
        natureStateRef.current,
        trackingBridge.signals,
        clockSecRef.current,
        setWorldWhisper,
        syncLists,
      )
    })
    return () => {
      unsubscribe()
    }
  }, [setWorldWhisper])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const nowSec = state.clock.elapsedTime
    clockSecRef.current = nowSec
    const ns = natureStateRef.current

    applyNatureContinuousSignals(
      ns,
      trackingBridge.signals,
      nowSec,
      dt,
      setWorldWhisper,
      () => {
        setFlowers([...ns.flowers])
        setButterflies([...ns.butterflies])
      },
    )
    windStrengthRef.current = ns.windStrength

    // Gentle, frame-rate-independent parallax camera
    const px = trackingBridge.signals.hasHands
      ? (trackingBridge.signals.palmX - 0.5) * 0.92
      : state.pointer.x * 0.55
    const py = trackingBridge.signals.hasHands
      ? (0.5 - trackingBridge.signals.palmY) * 0.42
      : state.pointer.y * 0.26

    const camDamp = 1 - Math.exp(-1.5 * dt)
    state.camera.position.x = THREE.MathUtils.lerp(state.camera.position.x, px, camDamp)
    state.camera.position.y = THREE.MathUtils.lerp(state.camera.position.y, 0.65 + py, camDamp)
    state.camera.position.z = THREE.MathUtils.lerp(state.camera.position.z, 7.6, camDamp)
    state.camera.lookAt(0, -0.35, -1.2)
  })

  return (
    <>
      <color attach="background" args={['#081b15']} />
      <fogExp2 attach="fog" args={['#0b261d', 0.044]} />
      <hemisphereLight args={['#d9f99d', '#062118', 0.62]} />
      <directionalLight position={[5, 8, 4]} intensity={1.45} color="#fef3c7" />
      <directionalLight position={[-6, 3, -3]} intensity={0.58} color="#34d399" />
      <pointLight position={[0, 1.4, -0.8]} intensity={1.1} color="#fde68a" distance={10} decay={2} />

      <NatureEffects natureStateRef={natureStateRef} butterflies={butterflies} />

      {flowers.map((flower) => (
        <FlowerGrowth
          key={flower.id}
          flower={flower}
          windStrengthRef={windStrengthRef}
        />
      ))}
    </>
  )
}
