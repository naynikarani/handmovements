import { WorldHUD } from '../../components/navigation/WorldHUD.tsx'
import { CHRISTMAS_GUIDE } from './christmasGestures.ts'

export function ChristmasWorld() {
  return (
    <WorldHUD
      worldId="christmas"
      guideItems={CHRISTMAS_GUIDE}
      subtitleNote="Move your hand in a circle to weave the tree"
    />
  )
}
