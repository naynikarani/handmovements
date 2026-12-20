import { useEffect, useState, type CSSProperties } from 'react'
import { ArrowLeft, Hand, Volume2, VolumeX, X } from 'lucide-react'
import { WORLDS, type WorldId } from '../../data/worlds.ts'
import { ambientAudio } from '../../engine/ambientAudio.ts'
import { useAuraStore } from '../../store/useAuraStore.ts'

export interface GestureGuideItem {
  gesture: string
  effect: string
}

interface WorldHUDProps {
  worldId: WorldId
  guideItems: readonly GestureGuideItem[]
  subtitleNote?: string
}

export function WorldHUD({ worldId, guideItems, subtitleNote }: WorldHUDProps) {
  const exitWorld = useAuraStore((s) => s.exitWorld)
  const worldWhisper = useAuraStore((s) => s.worldWhisper)
  const [isMuted, setIsMuted] = useState(ambientAudio.isMuted)
  const [guideOpen, setGuideOpen] = useState(false)

  const world = WORLDS[worldId]

  useEffect(() => {
    ambientAudio.enterWorld(worldId)
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') exitWorld()
    }
    window.addEventListener('keydown', handleKey)
    return () => {
      window.removeEventListener('keydown', handleKey)
      ambientAudio.exitWorld()
    }
  }, [worldId, exitWorld])

  const handleToggleSound = () => {
    const nextMuted = ambientAudio.toggleMute()
    setIsMuted(nextMuted)
  }

  const style = {
    '--world-primary': world.palette.primary,
    '--world-accent': world.palette.accent,
    '--world-glow': world.palette.glow,
  } as CSSProperties

  return (
    <div className="aura-world-hud" style={style}>
      {/* Top-left minimal return control */}
      <button
        type="button"
        className="aura-world-hud__back"
        onClick={exitWorld}
        aria-label="Back to the four portals"
      >
        <ArrowLeft size={14} strokeWidth={1.5} />
        <span>Universe</span>
      </button>

      {/* Top-center whisper-light world title + live state */}
      <div className="aura-world-hud__header" aria-live="polite">
        <span className="aura-world-hud__eyebrow">World {world.roman}</span>
        <h1 className="aura-world-hud__title">{world.name.toUpperCase()}</h1>
        <span className="aura-world-hud__whisper">
          {worldWhisper || subtitleNote || world.subtitle}
        </span>
      </div>

      {/* Bottom-left minimal sound & gesture guide controls */}
      <div className="aura-world-hud__controls">
        <button
          type="button"
          className={`aura-world-hud__pill ${!isMuted ? 'aura-world-hud__pill--on' : ''}`}
          onClick={handleToggleSound}
          aria-label={isMuted ? 'Enable ambient sound' : 'Mute ambient sound'}
          aria-pressed={!isMuted}
        >
          {isMuted ? (
            <VolumeX size={13} strokeWidth={1.5} />
          ) : (
            <Volume2 size={13} strokeWidth={1.5} />
          )}
          <span>{isMuted ? 'Sound Off' : 'Sound On'}</span>
        </button>

        <button
          type="button"
          className={`aura-world-hud__pill ${guideOpen ? 'aura-world-hud__pill--on' : ''}`}
          onClick={() => setGuideOpen((o) => !o)}
          aria-expanded={guideOpen}
          aria-label="Toggle gesture guide"
        >
          <Hand size={13} strokeWidth={1.5} />
          <span>{guideOpen ? 'Hide Guide' : 'Gestures'}</span>
        </button>
      </div>

      {/* Collapsible airy gesture guide overlay */}
      {guideOpen && (
        <aside
          className="aura-world-guide"
          aria-label={`${world.name} gesture guide`}
        >
          <div className="aura-world-guide__head">
            <span>{world.name} Gestures</span>
            <button
              type="button"
              className="aura-world-guide__close"
              onClick={() => setGuideOpen(false)}
              aria-label="Close gesture guide"
            >
              <X size={13} strokeWidth={1.5} />
            </button>
          </div>
          <ul className="aura-world-guide__list">
            {guideItems.map((item) => (
              <li key={item.gesture} className="aura-world-guide__item">
                <span className="aura-world-guide__gesture">{item.gesture}</span>
                <span className="aura-world-guide__effect">{item.effect}</span>
              </li>
            ))}
          </ul>
          <p className="aura-world-guide__note">
            Enable hand tracking in the top-right corner to control this realm.
          </p>
        </aside>
      )}
    </div>
  )
}
