import { create } from 'zustand'
import type { WorldId } from '../data/worlds.ts'

export type AuraPhase = 'intro' | 'universe' | 'transitioning' | 'world' | 'ink'

interface AuraState {
  phase: AuraPhase
  hoveredWorld: WorldId | null
  activeWorld: WorldId | null
  worldWhisper: string
  /** Brief cinematic flash veil intensity controlled during portal dive */
  enterUniverse: () => void
  returnToIntro: () => void
  openInk: () => void
  closeInk: () => void
  setHoveredWorld: (world: WorldId | null) => void
  setWorldWhisper: (whisper: string) => void
  selectWorld: (world: WorldId) => void
  completeWorldTransition: () => void
  exitWorld: () => void
  completeExitToUniverse: () => void
}

export const useAuraStore = create<AuraState>((set) => ({
  phase: 'intro',
  hoveredWorld: null,
  activeWorld: null,
  worldWhisper: '',

  enterUniverse: () =>
    set((state) => (state.phase === 'intro' ? { phase: 'universe' } : state)),

  returnToIntro: () =>
    set({
      phase: 'intro',
      hoveredWorld: null,
      activeWorld: null,
      worldWhisper: '',
    }),

  openInk: () =>
    set({
      phase: 'ink',
      hoveredWorld: null,
      activeWorld: null,
      worldWhisper: '',
    }),

  closeInk: () =>
    set({
      phase: 'universe',
      hoveredWorld: null,
      activeWorld: null,
      worldWhisper: '',
    }),

  setHoveredWorld: (world) =>
    set((state) =>
      state.hoveredWorld === world ? state : { hoveredWorld: world },
    ),

  setWorldWhisper: (whisper) =>
    set((state) =>
      state.worldWhisper === whisper ? state : { worldWhisper: whisper },
    ),

  selectWorld: (world) =>
    set((state) => {
      if (state.phase !== 'universe') return state
      return {
        phase: 'transitioning',
        activeWorld: world,
        hoveredWorld: null,
        worldWhisper: '',
      }
    }),

  completeWorldTransition: () =>
    set((state) =>
      state.phase === 'transitioning' && state.activeWorld !== null
        ? { phase: 'world' }
        : state,
    ),

  exitWorld: () =>
    set((state) => {
      if (state.phase !== 'world' && state.phase !== 'transitioning') {
        return state
      }
      return {
        phase: 'transitioning',
        activeWorld: null,
        hoveredWorld: null,
        worldWhisper: '',
      }
    }),

  completeExitToUniverse: () =>
    set((state) =>
      state.phase === 'transitioning' && state.activeWorld === null
        ? { phase: 'universe' }
        : state,
    ),
}))
