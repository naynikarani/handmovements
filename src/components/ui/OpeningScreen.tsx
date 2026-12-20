import { Sparkles } from 'lucide-react'
import { useAuraStore } from '../../store/useAuraStore.ts'

export function OpeningScreen() {
  const phase = useAuraStore((s) => s.phase)
  const enterUniverse = useAuraStore((s) => s.enterUniverse)
  const isExiting = phase !== 'intro'

  return (
    <section
      className={`aura-opening ${isExiting ? 'aura-opening--exiting' : ''}`}
      aria-label="Project Aura Opening"
      aria-hidden={isExiting}
    >
      <div className="aura-opening__eyebrow" aria-hidden="true">
        <span className="aura-opening__eyebrow-line" />
        <span>An Interactive Dimension</span>
        <span className="aura-opening__eyebrow-line aura-opening__eyebrow-line--right" />
      </div>

      <h1 className="aura-opening__title">PROJECT AURA</h1>

      <div className="aura-opening__ornament" aria-hidden="true">
        <span className="aura-opening__ornament-rule" />
        <span className="aura-opening__diamond" />
        <span className="aura-opening__ornament-rule" />
      </div>

      <p className="aura-opening__tagline">Beyond what you can touch.</p>
      <p className="aura-opening__subline">Four worlds. Infinite possibilities.</p>

      <button
        type="button"
        className="aura-enter-btn"
        onClick={enterUniverse}
        tabIndex={isExiting ? -1 : 0}
      >
        <Sparkles size={13} strokeWidth={1.4} className="aura-enter-btn__star" />
        <span>Enter the Universe</span>
      </button>

      <div className="aura-opening__footer">
        Move slowly · Listen to the light
      </div>
    </section>
  )
}
