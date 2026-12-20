import type { GestureGuideItem } from '../../components/navigation/WorldHUD.tsx'
import type { ContinuousHandSignals } from '../../engine/worldGestureSignals.ts'

export type EmotionMode = 'ambient' | 'joy' | 'love' | 'calm' | 'sadness' | 'hope'

export interface EmotionPaletteConfig {
  label: string
  bg: string
  fog: string
  primary: string
  secondary: string
  accent: string
  sunOpacity: number
  sunY: number
  rainIntensity: number
  heartMix: number
  joyBurst: number
  motionSpeed: number
}

export const EMOTION_CONFIGS: Record<EmotionMode, EmotionPaletteConfig> = {
  ambient: {
    label: 'Luminous Sanctuary — Move to shape the light',
    bg: '#12081c',
    fog: '#1c0f2b',
    primary: '#f9a8d4',
    secondary: '#c4b5fd',
    accent: '#fde68a',
    sunOpacity: 0.14,
    sunY: -2.4,
    rainIntensity: 0,
    heartMix: 0,
    joyBurst: 0,
    motionSpeed: 0.55,
  },
  joy: {
    label: 'Joy — Radiant Burst & Floating Light',
    bg: '#23102d',
    fog: '#351742',
    primary: '#fbbf24',
    secondary: '#fb7185',
    accent: '#fef08a',
    sunOpacity: 0.62,
    sunY: 0.5,
    rainIntensity: 0,
    heartMix: 0,
    joyBurst: 1,
    motionSpeed: 1.35,
  },
  love: {
    label: 'Love — Luminous Heart Formed',
    bg: '#1f0818',
    fog: '#331029',
    primary: '#f472b6',
    secondary: '#e879f9',
    accent: '#fff1f5',
    sunOpacity: 0.28,
    sunY: -0.6,
    rainIntensity: 0,
    heartMix: 1,
    joyBurst: 0.2,
    motionSpeed: 0.65,
  },
  calm: {
    label: 'Calm — Still Waters & Soft Breath',
    bg: '#0d1124',
    fog: '#181e3b',
    primary: '#c4b5fd',
    secondary: '#93c5fd',
    accent: '#f5f3ff',
    sunOpacity: 0.22,
    sunY: -1.1,
    rainIntensity: 0,
    heartMix: 0,
    joyBurst: 0,
    motionSpeed: 0.22,
  },
  sadness: {
    label: 'Sadness — Gentle Blue Rain',
    bg: '#060c1d',
    fog: '#0c1833',
    primary: '#60a5fa',
    secondary: '#64748b',
    accent: '#bae6fd',
    sunOpacity: 0.02,
    sunY: -4.2,
    rainIntensity: 1,
    heartMix: 0,
    joyBurst: 0,
    motionSpeed: 0.35,
  },
  hope: {
    label: 'Hope — Warm Sunrise Ascending',
    bg: '#1d1220',
    fog: '#3b1f2c',
    primary: '#fcd34d',
    secondary: '#fda4af',
    accent: '#fff7ed',
    sunOpacity: 0.95,
    sunY: 1.25,
    rainIntensity: 0,
    heartMix: 0,
    joyBurst: 0.35,
    motionSpeed: 0.58,
  },
}

export const EMOTIONS_GUIDE: readonly GestureGuideItem[] = [
  { gesture: 'Open Both Palms', effect: 'Joy — colourful bursts & radiant lights' },
  { gesture: 'Hands Together', effect: 'Love — thousands of particles form a heart' },
  { gesture: 'Steady Open Palm', effect: 'Calm — motion slows into tranquil harmony' },
  { gesture: 'Lower Hand Slowly', effect: 'Sadness — soft blue rain & muted twilight' },
  { gesture: 'Raise Hand Upward', effect: 'Hope — warm golden sunrise illuminates sky' },
]

/**
 * Resolves the active creative emotional expression from continuous hand signals.
 * Note: This does not claim to read real feelings — it responds strictly to pose/motion.
 */
export function resolveEmotionMode(
  signals: ContinuousHandSignals,
  currentMode: EmotionMode,
): EmotionMode {
  if (!signals.hasHands) return currentMode

  // Two-hand priority
  if (signals.handCount >= 2) {
    if (signals.bothHandsClose) return 'love'
    if (signals.bothHandsOpen) return 'joy'
  }

  // Steady open palm -> calm
  if (signals.calmFactor > 0.72) {
    return 'calm'
  }

  // Slow vertical lowering / low hand -> sadness rain
  if (signals.vy < -0.22 || (signals.handHeight < 0.24 && !signals.isFist)) {
    return 'sadness'
  }

  // Raising hand upward / high hand -> hope sunrise
  if (signals.vy > 0.22 || (signals.handHeight > 0.76 && !signals.isFist)) {
    return 'hope'
  }

  return currentMode
}
