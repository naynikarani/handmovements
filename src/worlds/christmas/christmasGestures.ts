import type { GestureGuideItem } from '../../components/navigation/WorldHUD.tsx'
import { ambientAudio } from '../../engine/ambientAudio.ts'
import type { GestureEventPayload } from '../../engine/gestureTypes.ts'
import type { ContinuousHandSignals } from '../../engine/worldGestureSignals.ts'
import * as THREE from 'three'

export interface UserOrnament {
  id: number
  position: THREE.Vector3
  color: string
  bornAt: number
}

export interface ChristmasState {
  /** Progressive 7-stage tree ritual progress [0.0 = empty snowfield -> 1.0 = full lit tree + star] */
  treeTarget: number
  treeProgress: number
  /** True once circular ritual has been initiated */
  ritualStarted: boolean
  /** Snowfall intensity multiplier (0.45 gentle -> 2.1 magical blizzard on OPEN_PALM) */
  snowTarget: number
  snowIntensity: number
  /** Light brightness multiplier (dims softly on FIST, glows brightly on BOTH_HANDS_RAISED) */
  lightDimTarget: number
  lightBrightness: number
  /** Aurora sweep horizontal offset & direction (driven by SWIPE) */
  auroraOffset: number
  auroraVelocity: number
  auroraBoost: number
  /** Radiant star crown flare when both hands raised */
  starBoost: number
  /** User-pinched ornaments */
  ornaments: UserOrnament[]
  nextId: number
  lastOrnamentAt: number
}

const ORNAMENT_COLORS = ['#ef4444', '#fcd34d', '#e2e8f0', '#7dd3fc', '#f472b6']

export function createChristmasState(): ChristmasState {
  return {
    treeTarget: 0,
    treeProgress: 0,
    ritualStarted: false,
    snowTarget: 0.52,
    snowIntensity: 0.52,
    lightDimTarget: 1.0,
    lightBrightness: 1.0,
    auroraOffset: 0,
    auroraVelocity: 0.12,
    auroraBoost: 0.42,
    starBoost: 0,
    ornaments: [],
    nextId: 1,
    lastOrnamentAt: -10,
  }
}

export function spawnOrnament(
  state: ChristmasState,
  nowSec: number,
): void {
  const heightNorm = 0.18 + Math.random() * 0.68
  const y = -1.25 + heightNorm * 4.1
  const coneRadius = (1 - heightNorm) * 1.48 + 0.14
  const angle = Math.random() * Math.PI * 2
  const pos = new THREE.Vector3(
    Math.cos(angle) * coneRadius,
    y,
    Math.sin(angle) * coneRadius,
  )
  state.ornaments.push({
    id: state.nextId++,
    position: pos,
    color: ORNAMENT_COLORS[state.nextId % ORNAMENT_COLORS.length],
    bornAt: nowSec,
  })
  if (state.ornaments.length > 26) {
    state.ornaments.shift()
  }
}

export const CHRISTMAS_GUIDE: readonly GestureGuideItem[] = [
  { gesture: 'Circular Motion', effect: 'Tree ritual — golden dust weaves the tree' },
  { gesture: 'Open Palm', effect: 'Summon magical snowfall across the night' },
  { gesture: 'Pinch', effect: 'Create a glowing ornament on the tree' },
  { gesture: 'Both Hands Raised', effect: 'Illuminate the tree & ignite the star' },
  { gesture: 'Swipe Left / Right', effect: 'Sweep Northern Lights across the sky' },
  { gesture: 'Fist', effect: 'Gently dim the festive lights' },
]

export function applyChristmasDiscreteEvent(
  event: GestureEventPayload,
  state: ChristmasState,
  nowSec: number,
  setWhisper: (text: string) => void,
  onMutate: () => void,
): void {
  if (event.gesture === 'CIRCULAR_MOTION') {
    state.ritualStarted = true
    state.treeTarget = Math.min(1.0, Math.max(state.treeTarget + 0.34, 0.38))
    ambientAudio.triggerSparkle(784)
    setWhisper(
      state.treeTarget >= 0.92
        ? 'Tree Ritual Complete — Radiant Star Ascending'
        : 'Golden Particles Weaving the Tree…',
    )
    return
  }

  if (event.gesture === 'PINCH' && nowSec - state.lastOrnamentAt > 0.5) {
    state.lastOrnamentAt = nowSec
    spawnOrnament(state, nowSec)
    ambientAudio.triggerSparkle(1174)
    setWhisper('Glowing Ornament Appeared')
    onMutate()
    return
  }

  if (event.gesture === 'SWIPE_LEFT') {
    state.auroraVelocity = -1.65
    state.auroraBoost = 1.0
    ambientAudio.triggerSparkle(659)
    setWhisper('Northern Lights Drifting West')
    return
  }

  if (event.gesture === 'SWIPE_RIGHT') {
    state.auroraVelocity = 1.65
    state.auroraBoost = 1.0
    ambientAudio.triggerSparkle(740)
    setWhisper('Northern Lights Drifting East')
  }
}

export function applyChristmasContinuousSignals(
  state: ChristmasState,
  signals: ContinuousHandSignals,
  dt: number,
  setWhisper: (text: string) => void,
): void {
  // Decay aurora surge back to calm northern shimmer
  state.auroraVelocity = THREE.MathUtils.lerp(state.auroraVelocity, 0.12, dt * 0.6)
  state.auroraBoost = THREE.MathUtils.lerp(state.auroraBoost, 0.42, dt * 0.4)
  state.auroraOffset += state.auroraVelocity * dt

  if (!signals.hasHands) {
    state.snowTarget = THREE.MathUtils.lerp(state.snowTarget, 0.52, dt * 0.6)
    state.lightDimTarget = THREE.MathUtils.lerp(state.lightDimTarget, 1.0, dt * 0.6)
    state.starBoost = THREE.MathUtils.lerp(state.starBoost, 0, dt * 0.8)
    return
  }

  // Continuous circular motion gently keeps building the tree ritual
  if (Math.abs(signals.angularSpeed) > 0.72) {
    state.ritualStarted = true
    state.treeTarget = Math.min(1.0, state.treeTarget + dt * 0.24)
    setWhisper(
      state.treeTarget > 0.85
        ? 'Tree Forming — Illuminating Star'
        : 'Golden Particles Weaving the Tree…',
    )
  }

  // Open palm intensifies magical snowfall
  if (signals.isOpenPalm) {
    state.snowTarget = 2.1
    setWhisper('Magical Snowfall Descending')
  } else {
    state.snowTarget = THREE.MathUtils.lerp(state.snowTarget, 0.52, dt * 0.8)
  }

  // Fist gently dims festive lights
  if (signals.isFist) {
    state.lightDimTarget = 0.22
    setWhisper('Festive Lights Softly Dimming')
  } else if (signals.bothHandsRaised) {
    state.ritualStarted = true
    state.treeTarget = Math.max(state.treeTarget, 1.0)
    state.lightDimTarget = 1.65
    state.starBoost = THREE.MathUtils.lerp(state.starBoost, 1.0, dt * 2.5)
    setWhisper('Tree Illuminated — Golden Star Shining')
  } else {
    state.lightDimTarget = THREE.MathUtils.lerp(state.lightDimTarget, 1.0, dt * 1.4)
    state.starBoost = THREE.MathUtils.lerp(state.starBoost, 0, dt * 1.2)
  }
}
