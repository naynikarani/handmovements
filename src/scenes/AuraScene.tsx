import type { RefObject } from 'react'
import { PortalRing } from '../components/portals/PortalRing.tsx'
import { CameraRig } from '../components/universe/CameraRig.tsx'
import { CelestialCore } from '../components/universe/CelestialCore.tsx'
import { ConstellationThreads } from '../components/universe/ConstellationThreads.tsx'
import { CosmicAtmosphere } from '../components/universe/CosmicAtmosphere.tsx'
import { Starfield } from '../components/universe/Starfield.tsx'
import type { PointerState } from '../hooks/usePointerParallax.ts'

interface AuraSceneProps {
  pointerRef: RefObject<PointerState>
}

export function AuraScene({ pointerRef }: AuraSceneProps) {
  return (
    <>
      <color attach="background" args={['#03040c']} />
      <fogExp2 attach="fog" args={['#050617', 0.022]} />

      {/* Subtle atmospheric lighting for sculptural rings & crystal core */}
      <ambientLight intensity={0.42} color="#c4b5fd" />
      <directionalLight position={[6, 8, 6]} intensity={0.85} color="#f5f0ff" />
      <directionalLight
        position={[-7, -5, -4]}
        intensity={0.42}
        color="#6366f1"
      />

      <CameraRig pointerRef={pointerRef} />
      <CosmicAtmosphere />
      <Starfield count={2800} />
      <CelestialCore />
      <ConstellationThreads />
      <PortalRing />
    </>
  )
}
