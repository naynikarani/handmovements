import { WORLD_LIST } from '../../data/worlds.ts'
import { useResponsiveLayout } from '../../hooks/useResponsiveLayout.ts'
import { WorldPortal } from './WorldPortal.tsx'

export function PortalRing() {
  const { isCompact, portalScale } = useResponsiveLayout()

  return (
    <group>
      {WORLD_LIST.map((world) => (
        <WorldPortal
          key={world.id}
          world={world}
          isCompact={isCompact}
          baseScale={portalScale}
        />
      ))}
    </group>
  )
}
