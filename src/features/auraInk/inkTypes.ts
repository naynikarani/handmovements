export interface InkPoint {
  /** Normalized canvas X coordinate [0, 1] */
  x: number
  /** Normalized canvas Y coordinate [0, 1] */
  y: number
  /** Relative timestamp in ms */
  t: number
}

export interface InkStroke {
  id: string
  color: string
  width: number
  points: InkPoint[]
}

export interface InkNote {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  strokes: InkStroke[]
}

export type InkPenMode = 'draw' | 'lift' | 'pause' | 'erase' | 'lost'

export type InkToolOverride = 'auto' | 'erase'

export interface InkColorPreset {
  id: string
  name: string
  color: string
  glow: string
}

export interface InkCalibration {
  /** Margin trimmed from each webcam edge [0.04, 0.28] so edges are comfortable to reach */
  margin: number
  /** Smoothing factor [0.15 = very smooth, 0.85 = ultra-snappy] */
  sensitivity: number
  /** Stroke base width in CSS px */
  strokeWidth: number
  /** Selected glowing ink color */
  colorId: string
  /** Show delicate lined notebook guide on canvas */
  showLines: boolean
}

export interface InkLiveHudState {
  mode: InkPenMode
  cameraActive: boolean
  handDetected: boolean
  isWritingSession: boolean
  strokeCount: number
  twoHandZoom: number
}

export const INK_COLORS: readonly InkColorPreset[] = [
  { id: 'pearl', name: 'Starlight', color: '#f8f2e8', glow: '#c4b5fd' },
  { id: 'violet', name: 'Amethyst', color: '#c4b5fd', glow: '#8b5cf6' },
  { id: 'gold', name: 'Golden Quill', color: '#fde68a', glow: '#f59e0b' },
  { id: 'rose', name: 'Rose Dust', color: '#fbcfe8', glow: '#f472b6' },
  { id: 'frost', name: 'Frost Cyan', color: '#bae6fd', glow: '#38bdf8' },
] as const

export const DEFAULT_CALIBRATION: InkCalibration = {
  margin: 0.16,
  sensitivity: 0.52,
  strokeWidth: 3.4,
  colorId: 'pearl',
  showLines: true,
}

export const INK_MODE_LABELS: Record<InkPenMode, string> = {
  draw: 'Writing',
  lift: 'Pen Lifted',
  pause: 'Paused — Open Palm',
  erase: 'Eraser Active',
  lost: 'Awaiting Hand',
}

export function getColorPreset(id: string): InkColorPreset {
  return INK_COLORS.find((c) => c.id === id) ?? INK_COLORS[0]
}
