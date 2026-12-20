export type WorldId = 'galaxy' | 'emotions' | 'nature' | 'christmas'

export interface WorldConfig {
  id: WorldId
  name: string
  subtitle: string
  roman: string
  poeticLine: string
  description: string
  gestureTeaser: string
  palette: {
    primary: string
    secondary: string
    accent: string
    glow: string
    deep: string
    fog: string
  }
  /** Base desktop orbital coordinates around the central celestial core */
  position: [number, number, number]
  /** Compact/mobile coordinates so all four remain visible */
  compactPosition: [number, number, number]
  /** Base yaw rotation angling each portal subtly toward the viewer */
  rotationY: number
  /** Independent vertical/horizontal bob phase offset */
  floatOffset: number
  /** Independent gentle float speed */
  floatSpeed: number
  /** Particle count tailored to each world's character */
  particleCount: number
  /** CSS gradient background for the temporary introduction screen */
  introBackdrop: string
}

export const WORLD_ORDER: readonly WorldId[] = [
  'galaxy',
  'emotions',
  'nature',
  'christmas',
] as const

export const WORLDS: Record<WorldId, WorldConfig> = {
  galaxy: {
    id: 'galaxy',
    name: 'Galaxy',
    subtitle: 'Infinite Drift',
    roman: 'I',
    poeticLine: 'Where silence bends into starlight and memory becomes orbit.',
    description:
      'A boundless expanse of swirling violet nebulae, nascent constellations, and luminous cosmic dust suspended across deep indigo space. Soon, you will sculpt gravity, spin star clusters, and drift between galaxies with a single motion.',
    gestureTeaser: 'Soon navigable by open-palm drift & pinch orbit.',
    palette: {
      primary: '#9b72ff',
      secondary: '#4338ca',
      accent: '#e0d4ff',
      glow: '#8b5cf6',
      deep: '#0b0620',
      fog: '#140c36',
    },
    position: [-4.45, 1.48, -0.25],
    compactPosition: [-1.72, 1.98, -0.25],
    rotationY: 0.34,
    floatOffset: 0.0,
    floatSpeed: 0.62,
    particleCount: 150,
    introBackdrop:
      'radial-gradient(ellipse 75% 65% at 50% 42%, rgba(124, 58, 237, 0.34) 0%, rgba(49, 46, 129, 0.28) 38%, rgba(7, 5, 22, 0.92) 78%, rgba(3, 3, 12, 0.98) 100%)',
  },
  emotions: {
    id: 'emotions',
    name: 'Emotions',
    subtitle: 'Luminous Currents',
    roman: 'II',
    poeticLine: 'Every feeling carries a color, a pulse, and a gentle tide.',
    description:
      'An intimate sanctuary of blush aurorae, silk-like lavender currents, and breathing luminescence that shifts like living glass. Soon, your stillness and movement will shape harmonic waves reflecting wonder, calm, joy, and solitude.',
    gestureTeaser: 'Soon reactive to soft wave motion & proximity stillness.',
    palette: {
      primary: '#f9a8d4',
      secondary: '#c4b5fd',
      accent: '#fff1f5',
      glow: '#e879f9',
      deep: '#1a0a1e',
      fog: '#2c1230',
    },
    position: [-2.28, -1.62, 0.32],
    compactPosition: [-1.58, -1.28, 0.25],
    rotationY: 0.22,
    floatOffset: 1.7,
    floatSpeed: 0.54,
    particleCount: 120,
    introBackdrop:
      'radial-gradient(ellipse 75% 65% at 50% 45%, rgba(244, 114, 182, 0.28) 0%, rgba(167, 139, 250, 0.24) 40%, rgba(24, 10, 30, 0.92) 80%, rgba(8, 4, 14, 0.98) 100%)',
  },
  nature: {
    id: 'nature',
    name: 'Nature',
    subtitle: 'Living Sanctuary',
    roman: 'III',
    poeticLine: 'Ancient canopy light woven with golden pollen and quiet breath.',
    description:
      'A serene clearing drenched in dappled emerald light, drifting golden spores, and softly breathing botanical silhouettes. Soon, raising your hand will coax blossoms open, stir the wind, and awaken fireflies beneath the boughs.',
    gestureTeaser: 'Soon awakened by rising palm & gentle sweep gestures.',
    palette: {
      primary: '#86efac',
      secondary: '#0f766e',
      accent: '#fde68a',
      glow: '#34d399',
      deep: '#051a14',
      fog: '#092b22',
    },
    position: [2.28, -1.62, 0.32],
    compactPosition: [1.58, -1.28, 0.25],
    rotationY: -0.22,
    floatOffset: 3.1,
    floatSpeed: 0.5,
    particleCount: 130,
    introBackdrop:
      'radial-gradient(ellipse 75% 65% at 50% 45%, rgba(16, 185, 129, 0.26) 0%, rgba(15, 118, 110, 0.24) 40%, rgba(4, 20, 16, 0.92) 80%, rgba(2, 9, 8, 0.98) 100%)',
  },
  christmas: {
    id: 'christmas',
    name: 'Christmas',
    subtitle: 'Winter Reverie',
    roman: 'IV',
    poeticLine: 'Silver snowfall hushed beneath northern light and hearthside gold.',
    description:
      'A suspended midnight winter wonderland glistening with frost-blue twilight, delicate falling snow, silver chimes, and warm candlelight gold. Soon, you will guide swirling snowstorms, kindle distant lanterns, and summon auroras across the sky.',
    gestureTeaser: 'Soon shaped by snowfall swirl & lantern-lift gestures.',
    palette: {
      primary: '#bae6fd',
      secondary: '#94a3b8',
      accent: '#fcd34d',
      glow: '#7dd3fc',
      deep: '#071426',
      fog: '#0f233f',
    },
    position: [4.45, 1.48, -0.25],
    compactPosition: [1.72, 1.98, -0.25],
    rotationY: -0.34,
    floatOffset: 4.6,
    floatSpeed: 0.58,
    particleCount: 145,
    introBackdrop:
      'radial-gradient(ellipse 75% 65% at 50% 42%, rgba(125, 211, 252, 0.26) 0%, rgba(252, 211, 77, 0.14) 36%, rgba(8, 20, 38, 0.92) 78%, rgba(3, 8, 18, 0.98) 100%)',
  },
}

export const WORLD_LIST: readonly WorldConfig[] = WORLD_ORDER.map(
  (id) => WORLDS[id],
)
