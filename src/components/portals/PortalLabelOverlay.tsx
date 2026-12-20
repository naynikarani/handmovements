import { useEffect, useRef, type CSSProperties } from 'react'
import { WORLD_LIST, type WorldId } from '../../data/worlds.ts'
import { useAuraStore } from '../../store/useAuraStore.ts'
import { portalLabelBridge } from './portalLabelBridge.ts'

/**
 * Renders all four portal captions (Roman numeral, majestic title, italic
 * subtitle) in crisp 2D screen space inside .aura-ui-layer (z-index: 12),
 * cleanly above the vignette and film grain with zero CSS 3D matrix distortion.
 */
export function PortalLabelOverlay() {
  const phase = useAuraStore((s) => s.phase)
  const hoveredWorld = useAuraStore((s) => s.hoveredWorld)
  const anchorRefs = useRef<Partial<Record<WorldId, HTMLDivElement | null>>>({})

  const isUniverse = phase === 'universe'

  useEffect(() => {
    if (!isUniverse) return
    let rafId = 0

    const sync = () => {
      const vw = window.innerWidth || 1
      const vh = window.innerHeight || 1
      const padX = Math.max(76, Math.min(115, vw * 0.085))
      const minY = 72
      const maxY = vh - 122

      for (let i = 0; i < WORLD_LIST.length; i++) {
        const id = WORLD_LIST[i].id
        const el = anchorRefs.current[id]
        if (!el) continue
        const coord = portalLabelBridge[id]
        if (!coord.visible) {
          el.classList.remove('aura-portal-label-anchor--visible')
          continue
        }
        const x = Math.max(padX, Math.min(vw - padX, coord.x))
        const y = Math.max(minY, Math.min(maxY, coord.y))
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, 0)`
        el.classList.add('aura-portal-label-anchor--visible')
      }

      rafId = requestAnimationFrame(sync)
    }

    rafId = requestAnimationFrame(sync)
    return () => cancelAnimationFrame(rafId)
  }, [isUniverse])

  if (!isUniverse) return null

  return (
    <div className="aura-portal-labels-layer" aria-hidden="true">
      {WORLD_LIST.map((world) => {
        const isHovered = hoveredWorld === world.id
        const style = {
          '--label-glow': world.palette.glow,
          '--label-accent': world.palette.accent,
        } as CSSProperties

        return (
          <div
            key={world.id}
            ref={(el) => {
              anchorRefs.current[world.id] = el
            }}
            className="aura-portal-label-anchor"
          >
            <div
              className={`aura-portal-label ${
                isHovered ? 'aura-portal-label--hovered' : ''
              }`}
              style={style}
            >
              <span className="aura-portal-label__roman">{world.roman}</span>
              <span className="aura-portal-label__name">{world.name}</span>
              <span className="aura-portal-label__subtitle">
                {world.subtitle}
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}
