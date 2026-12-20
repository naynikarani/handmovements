import { useEffect, type CSSProperties } from 'react'
import { ArrowLeft } from 'lucide-react'
import { WORLDS } from '../../data/worlds.ts'
import { useAuraStore } from '../../store/useAuraStore.ts'

export function WorldIntroScreen() {
  const phase = useAuraStore((s) => s.phase)
  const activeWorld = useAuraStore((s) => s.activeWorld)
  const exitWorld = useAuraStore((s) => s.exitWorld)

  useEffect(() => {
    if (phase !== 'world') return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') exitWorld()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [phase, exitWorld])

  if (phase !== 'world' || !activeWorld) return null

  const world = WORLDS[activeWorld]
  const style = {
    '--world-primary': world.palette.primary,
    '--world-accent': world.palette.accent,
    '--world-glow': world.palette.glow,
  } as CSSProperties

  return (
    <section
      className="aura-world-screen"
      style={style}
      aria-label={`${world.name} world preview`}
    >
      <div
        className="aura-world-screen__backdrop"
        style={{ background: world.introBackdrop }}
      />
      <div className="aura-world-screen__orb" aria-hidden="true" />

      <button
        type="button"
        className="aura-world-screen__back"
        onClick={exitWorld}
        aria-label="Back to the universe"
      >
        <ArrowLeft size={14} strokeWidth={1.5} />
        <span>Back to Universe</span>
      </button>

      <div className="aura-world-screen__content">
        <div className="aura-world-screen__eyebrow">
          <span>World {world.roman}</span>
          <span aria-hidden="true">·</span>
          <span>{world.subtitle}</span>
        </div>

        <h1 className="aura-world-screen__title">{world.name.toUpperCase()}</h1>

        <p className="aura-world-screen__poetic">“{world.poeticLine}”</p>

        <div className="aura-world-screen__divider" aria-hidden="true" />

        <p className="aura-world-screen__description">{world.description}</p>

        <div className="aura-world-screen__status">
          <span className="aura-world-screen__pulse" aria-hidden="true" />
          <span>Realm Awakening in Next Chapter</span>
        </div>
        <p className="aura-world-screen__teaser">{world.gestureTeaser}</p>

        <button
          type="button"
          className="aura-world-screen__return-cta"
          onClick={exitWorld}
        >
          Return to the Four Portals
        </button>
      </div>
    </section>
  )
}
