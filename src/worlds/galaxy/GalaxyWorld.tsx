import { WorldHUD } from '../../components/navigation/WorldHUD.tsx'
import { GALAXY_GUIDE } from './galaxyGestures.ts'

export function GalaxyWorld() {
  return (
    <WorldHUD
      worldId="galaxy"
      guideItems={GALAXY_GUIDE}
      subtitleNote="Expand, sculpt, and draw constellations"
    />
  )
}
