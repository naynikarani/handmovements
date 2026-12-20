import { WorldHUD } from '../../components/navigation/WorldHUD.tsx'
import { NATURE_GUIDE } from './natureGestures.ts'

export function NatureWorld() {
  return (
    <WorldHUD
      worldId="nature"
      guideItems={NATURE_GUIDE}
      subtitleNote="Unfold your palm to bloom a flower"
    />
  )
}
