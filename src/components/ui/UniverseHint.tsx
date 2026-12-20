import type { CSSProperties } from 'react'
import { PenTool } from 'lucide-react'
import { WORLD_LIST, WORLDS } from '../../data/worlds.ts'
import { useAuraStore } from '../../store/useAuraStore.ts'

export function UniverseHint() {
  const phase = useAuraStore((s) => s.phase)
  const hoveredWorld = useAuraStore((s) => s.hoveredWorld)
  const setHoveredWorld = useAuraStore((s) => s.setHoveredWorld)
  const selectWorld = useAuraStore((s) => s.selectWorld)
  const returnToIntro = useAuraStore((s) => s.returnToIntro)
  const openInk = useAuraStore((s) => s.openInk)

  const visible = phase === 'universe'
  const activeHint = hoveredWorld
    ? `Enter ${WORLDS[hoveredWorld].name} — ${WORLDS[hoveredWorld].poeticLine}`
    : 'Choose a portal to cross into its world'

  return (
    <div
      className={`aura-universe-hud ${visible ? 'aura-universe-hud--visible' : ''}`}
      aria-hidden={!visible}
    >
      <button
        type="button"
        className="aura-universe-hud__ink-btn"
        onClick={openInk}
        tabIndex={visible ? 0 : -1}
        aria-label="Open Aura Ink air-writing notes"
      >
        <PenTool size={12} strokeWidth={1.5} aria-hidden="true" />
        <span>My Ink</span>
      </button>

      <button
        type="button"
        className="aura-universe-hud__brand"
        onClick={returnToIntro}
        tabIndex={visible ? 0 : -1}
        aria-label="Return to Project Aura title"
      >
        <span className="aura-universe-hud__wordmark">PROJECT AURA</span>
        <span className="aura-universe-hud__sub">Central Nexus</span>
      </button>

      <div className="aura-universe-hud__bottom">
        <div className="aura-universe-hud__hint">{activeHint}</div>

        <nav className="aura-universe-hud__nav" aria-label="Worlds">
          {WORLD_LIST.map((world) => {
            const isActive = hoveredWorld === world.id
            const style = { '--world-color': world.palette.primary } as CSSProperties
            return (
              <button
                key={world.id}
                type="button"
                className={`aura-universe-hud__link ${
                  isActive ? 'aura-universe-hud__link--active' : ''
                }`}
                style={style}
                tabIndex={visible ? 0 : -1}
                onMouseEnter={() => setHoveredWorld(world.id)}
                onMouseLeave={() => setHoveredWorld(null)}
                onFocus={() => setHoveredWorld(world.id)}
                onBlur={() => setHoveredWorld(null)}
                onClick={() => selectWorld(world.id)}
              >
                <span className="aura-universe-hud__dot" aria-hidden="true" />
                {world.name}
              </button>
            )
          })}
        </nav>
      </div>
    </div>
  )
}
