import { AuraInkView } from '../../features/auraInk/AuraInkView.tsx'
import { useHandTracking } from '../../hooks/useHandTracking.ts'
import { useAuraStore } from '../../store/useAuraStore.ts'
import { ChristmasWorld } from '../../worlds/christmas/ChristmasWorld.tsx'
import { EmotionsWorld } from '../../worlds/emotions/EmotionsWorld.tsx'
import { GalaxyWorld } from '../../worlds/galaxy/GalaxyWorld.tsx'
import { NatureWorld } from '../../worlds/nature/NatureWorld.tsx'
import { TrackingStatus } from '../camera/TrackingStatus.tsx'
import { PortalLabelOverlay } from '../portals/PortalLabelOverlay.tsx'
import { WorldTransition } from '../transitions/WorldTransition.tsx'
import { OpeningScreen } from './OpeningScreen.tsx'
import { UniverseHint } from './UniverseHint.tsx'

export function OverlayHUD() {
  const phase = useAuraStore((s) => s.phase)
  const activeWorld = useAuraStore((s) => s.activeWorld)

  const {
    snapshot,
    latestFrameRef,
    bindVideoElement,
    startTracking,
    stopTracking,
    togglePreview,
    toggleLandmarks,
    dismissError,
  } = useHandTracking()

  const inWorld = phase === 'world' && activeWorld !== null
  const inInk = phase === 'ink'

  return (
    <>
      {!inWorld && !inInk && (
        <div
          className={`aura-vignette ${phase === 'intro' ? 'aura-vignette--intro' : ''}`}
        />
      )}
      <div className="aura-grain" />
      <WorldTransition />

      <div className="aura-ui-layer">
        <OpeningScreen />
        <UniverseHint />
        <PortalLabelOverlay />

        {inWorld && activeWorld === 'galaxy' && <GalaxyWorld />}
        {inWorld && activeWorld === 'emotions' && <EmotionsWorld />}
        {inWorld && activeWorld === 'nature' && <NatureWorld />}
        {inWorld && activeWorld === 'christmas' && <ChristmasWorld />}
        {inInk && <AuraInkView />}

        <TrackingStatus
          snapshot={snapshot}
          frameRef={latestFrameRef}
          bindVideoElement={bindVideoElement}
          onActivate={startTracking}
          onStop={stopTracking}
          onTogglePreview={togglePreview}
          onToggleLandmarks={toggleLandmarks}
          onDismissError={dismissError}
        />
      </div>
    </>
  )
}
