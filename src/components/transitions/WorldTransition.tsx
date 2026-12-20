import { WORLDS } from '../../data/worlds.ts'
import { useAuraStore } from '../../store/useAuraStore.ts'

export function WorldTransition() {
  const phase = useAuraStore((s) => s.phase)
  const activeWorld = useAuraStore((s) => s.activeWorld)

  const veilActive = phase === 'transitioning'
  const veilColor = activeWorld ? WORLDS[activeWorld].palette.deep : '#050614'
  const veilGlow = activeWorld ? WORLDS[activeWorld].palette.glow : '#8b5cf6'

  return (
    <div
      className={`aura-transition-veil ${
        veilActive ? 'aura-transition-veil--active' : ''
      }`}
      style={{
        background: `radial-gradient(circle at 50% 48%, ${veilGlow}55 0%, ${veilColor}ea 68%, #02030a 100%)`,
      }}
      aria-hidden="true"
    />
  )
}
