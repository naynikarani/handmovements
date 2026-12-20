import { WorldHUD } from '../../components/navigation/WorldHUD.tsx'
import { EMOTIONS_GUIDE } from './emotionsGestures.ts'

export function EmotionsWorld() {
  return (
    <WorldHUD
      worldId="emotions"
      guideItems={EMOTIONS_GUIDE}
      subtitleNote="Creative gesture-driven emotional art"
    />
  )
}
