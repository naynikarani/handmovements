import { useEffect, useState, type RefObject } from 'react'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import { SceneErrorBoundary } from '../components/universe/SceneErrorBoundary.tsx'
import type { PointerState } from '../hooks/usePointerParallax.ts'
import { useAuraStore } from '../store/useAuraStore.ts'
import type { WorldId } from '../data/worlds.ts'
import { ChristmasScene } from '../worlds/christmas/ChristmasScene.tsx'
import { EmotionsScene } from '../worlds/emotions/EmotionsScene.tsx'
import { GalaxyScene } from '../worlds/galaxy/GalaxyScene.tsx'
import { NatureScene } from '../worlds/nature/NatureScene.tsx'
import { AuraScene } from './AuraScene.tsx'

interface AuraCanvasProps {
  pointerRef: RefObject<PointerState>
}

export function AuraCanvas({ pointerRef }: AuraCanvasProps) {
  const phase = useAuraStore((s) => s.phase)
  const activeWorld = useAuraStore((s) => s.activeWorld)

  // Keep the outgoing world mounted while exiting during the veiled transition
  // so returning to the Universe never flashes abruptly.
  const [exitingWorld, setExitingWorld] = useState<WorldId | null>(null)

  const currentWorld = phase === 'world' ? activeWorld : null

  useEffect(() => {
    if (phase === 'transitioning' && activeWorld === null && exitingWorld !== null) {
      const timer = window.setTimeout(() => setExitingWorld(null), 420)
      return () => window.clearTimeout(timer)
    }
    return undefined
  }, [phase, activeWorld, exitingWorld])

  // Record last world cleanly via store subscription (avoids synchronous setState in effect)
  useEffect(() => {
    return useAuraStore.subscribe((state, prev) => {
      if (state.phase === 'transitioning' && state.activeWorld === null && prev.phase === 'world' && prev.activeWorld) {
        setExitingWorld(prev.activeWorld)
      } else if (state.phase === 'intro' || state.phase === 'universe') {
        setExitingWorld(null)
      }
    })
  }, [])

  const renderedWorld = currentWorld ?? exitingWorld
  const inWorld = renderedWorld !== null
  const inInk = phase === 'ink'

  // Suspend the 3D scene while inside AURA INK so the MacBook Air allocates
  // full GPU headroom to real-time air handwriting & webcam hand tracking.
  if (inInk) {
    return null
  }

  return (
    <div className="aura-canvas-layer">
      <SceneErrorBoundary>
        <Canvas
          dpr={[1, 2]}
          camera={{ position: [0, 0.72, 13.6], fov: 42, near: 0.1, far: 140 }}
          gl={{
            antialias: true,
            alpha: false,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
          }}
        >
          {inWorld ? (
            renderedWorld === 'galaxy' ? (
              <GalaxyScene />
            ) : renderedWorld === 'emotions' ? (
              <EmotionsScene />
            ) : renderedWorld === 'nature' ? (
              <NatureScene />
            ) : (
              <ChristmasScene />
            )
          ) : (
            <AuraScene pointerRef={pointerRef} />
          )}
        </Canvas>
      </SceneErrorBoundary>
    </div>
  )
}
