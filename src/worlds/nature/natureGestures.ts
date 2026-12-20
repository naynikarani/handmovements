import type { GestureGuideItem } from '../../components/navigation/WorldHUD.tsx'
import { ambientAudio } from '../../engine/ambientAudio.ts'
import type { GestureEventPayload } from '../../engine/gestureTypes.ts'
import type { ContinuousHandSignals } from '../../engine/worldGestureSignals.ts'
import * as THREE from 'three'

export type FlowerSpecies = 'lotus' | 'sakura' | 'lily' | 'daisy'

export interface PersistentFlower {
  id: number
  x: number
  z: number
  species: FlowerSpecies
  scale: number
  bornAt: number
  phase: number
  petalColor: string
  coreColor: string
}

export interface ButterflyInstance {
  id: number
  origin: THREE.Vector3
  phase: number
  speed: number
  radius: number
  color: string
}

export interface NatureState {
  flowers: PersistentFlower[]
  butterflies: ButterflyInstance[]
  windStrength: number
  vineGrowth: number
  forestExpansionTarget: number
  forestExpansion: number
  swirlStrength: number
  nextId: number
  lastBloomAt: number
  lastButterflyAt: number
  wasClosedHand: boolean
}

const SPECIES_LIST: readonly FlowerSpecies[] = ['lotus', 'sakura', 'lily', 'daisy']

const SPECIES_PALETTES: Record<
  FlowerSpecies,
  { petals: string[]; core: string }
> = {
  lotus: { petals: ['#fbcfe8', '#f5d0fe', '#fdf2f8'], core: '#fde047' },
  sakura: { petals: ['#fda4af', '#fecdd3', '#ffe4e6'], core: '#fbbf24' },
  lily: { petals: ['#fef9c3', '#e0f2fe', '#f5f3ff'], core: '#f59e0b' },
  daisy: { petals: ['#f8fafc', '#fef08a', '#dcfce7'], core: '#f59e0b' },
}

const BUTTERFLY_COLORS = ['#fde68a', '#fbcfe8', '#a7f3d0', '#bae6fd', '#ddd6fe']

export function createNatureState(nowSec: number): NatureState {
  return {
    flowers: [
      {
        id: 1,
        x: -1.65,
        z: -0.6,
        species: 'lotus',
        scale: 1.05,
        bornAt: nowSec - 8,
        phase: 0.4,
        petalColor: '#fbcfe8',
        coreColor: '#fde047',
      },
      {
        id: 2,
        x: 0.9,
        z: -1.25,
        species: 'sakura',
        scale: 0.92,
        bornAt: nowSec - 7,
        phase: 1.9,
        petalColor: '#fda4af',
        coreColor: '#fbbf24',
      },
      {
        id: 3,
        x: 1.85,
        z: -0.25,
        species: 'lily',
        scale: 1.0,
        bornAt: nowSec - 6,
        phase: 3.1,
        petalColor: '#fef9c3',
        coreColor: '#f59e0b',
      },
    ],
    butterflies: [
      {
        id: 100,
        origin: new THREE.Vector3(-0.6, 1.25, -0.5),
        phase: 0.5,
        speed: 0.48,
        radius: 1.35,
        color: '#fde68a',
      },
    ],
    windStrength: 0.12,
    vineGrowth: 0.35,
    forestExpansionTarget: 0.28,
    forestExpansion: 0.28,
    swirlStrength: 0,
    nextId: 10,
    lastBloomAt: -10,
    lastButterflyAt: -10,
    wasClosedHand: false,
  }
}

export function spawnFlower(
  state: NatureState,
  x: number,
  z: number,
  nowSec: number,
): PersistentFlower {
  const species = SPECIES_LIST[state.nextId % SPECIES_LIST.length]
  const palette = SPECIES_PALETTES[species]
  const flower: PersistentFlower = {
    id: state.nextId++,
    x: THREE.MathUtils.clamp(x, -4.4, 4.4),
    z: THREE.MathUtils.clamp(z, -3.4, 1.6),
    species,
    scale: 0.8 + (state.nextId % 4) * 0.12,
    bornAt: nowSec,
    phase: (state.nextId * 1.37) % (Math.PI * 2),
    petalColor: palette.petals[state.nextId % palette.petals.length],
    coreColor: palette.core,
  }
  state.flowers.push(flower)
  if (state.flowers.length > 18) {
    state.flowers.shift()
  }
  return flower
}

export function spawnButterfly(
  state: NatureState,
  origin: THREE.Vector3,
): void {
  state.butterflies.push({
    id: state.nextId++,
    origin: origin.clone(),
    phase: Math.random() * Math.PI * 2,
    speed: 0.42 + Math.random() * 0.22,
    radius: 1.1 + Math.random() * 0.9,
    color: BUTTERFLY_COLORS[state.nextId % BUTTERFLY_COLORS.length],
  })
  if (state.butterflies.length > 12) {
    state.butterflies.shift()
  }
}

export const NATURE_GUIDE: readonly GestureGuideItem[] = [
  { gesture: 'Unfold Fist → Open Palm', effect: 'Bloom ritual — seed sprouts & petals open' },
  { gesture: 'Wave Hand', effect: 'Gentle breeze sways grass & flowers' },
  { gesture: 'Move Hand Upward', effect: 'Grow emerald vines upward' },
  { gesture: 'Pinch', effect: 'Release a fluttering butterfly into the garden' },
  { gesture: 'Circular Motion', effect: 'Swirl golden pollen in a breeze vortex' },
  { gesture: 'Both Hands Spread', effect: 'Awaken a full enchanted forest around you' },
]

export function applyNatureDiscreteEvent(
  event: GestureEventPayload,
  state: NatureState,
  signals: ContinuousHandSignals,
  nowSec: number,
  setWhisper: (text: string) => void,
  onMutate: () => void,
): void {
  if (event.gesture === 'PINCH' && nowSec - state.lastButterflyAt > 1.1) {
    state.lastButterflyAt = nowSec
    const origin = new THREE.Vector3(
      (signals.pinchX - 0.5) * 6.5,
      1.1 + (0.5 - signals.pinchY) * 2.4,
      -0.8 + (Math.random() - 0.5) * 1.6,
    )
    spawnButterfly(state, origin)
    ambientAudio.triggerSparkle(1046)
    setWhisper('A Butterfly Awakens')
    onMutate()
    return
  }

  if (event.gesture === 'BOTH_HANDS_SPREAD') {
    state.forestExpansionTarget = 1.0
    ambientAudio.triggerSparkle(587)
    setWhisper('Enchanted Forest Rising')
    return
  }

  if (event.gesture === 'CIRCULAR_MOTION') {
    state.swirlStrength = 0.72
    ambientAudio.triggerSparkle(740)
    setWhisper('Golden Breeze Swirling Pollen')
    return
  }

  if (
    event.gesture === 'OPEN_PALM' &&
    state.wasClosedHand &&
    nowSec - state.lastBloomAt > 2.2
  ) {
    state.wasClosedHand = false
    state.lastBloomAt = nowSec
    const fx = (signals.palmX - 0.5) * 6.6
    const fz = -0.3 - (1 - signals.palmY) * 2.4
    spawnFlower(state, fx, fz, nowSec)
    ambientAudio.triggerSparkle(880)
    setWhisper('Bloom Ritual — Seed Awakening')
    onMutate()
  }
}

export function applyNatureContinuousSignals(
  state: NatureState,
  signals: ContinuousHandSignals,
  nowSec: number,
  dt: number,
  setWhisper: (text: string) => void,
  onMutate: () => void,
): void {
  const windSettle = 1 - Math.exp(-0.9 * dt)
  state.swirlStrength = Math.max(0, state.swirlStrength - dt * 0.16)

  if (!signals.hasHands) {
    state.windStrength = THREE.MathUtils.lerp(state.windStrength, 0.12, windSettle)
    return
  }

  // Track curled -> unfolding bloom trigger smoothly with cooldown
  if (signals.openness < 0.34 || signals.isFist) {
    state.wasClosedHand = true
  } else if (
    state.wasClosedHand &&
    signals.openness > 0.74 &&
    signals.bloomDelta > 0.28 &&
    nowSec - state.lastBloomAt > 2.2
  ) {
    state.wasClosedHand = false
    state.lastBloomAt = nowSec
    const fx = (signals.palmX - 0.5) * 6.6
    const fz = -0.3 - (1 - signals.palmY) * 2.4
    spawnFlower(state, fx, fz, nowSec)
    ambientAudio.triggerSparkle(880)
    setWhisper('Bloom Ritual — Seed Awakening')
    onMutate()
  }

  // Wave drives gentle, damped wind sway (deadzone ignores micro-tremors)
  const waveContribution =
    signals.waveIntensity > 0.18 ? (signals.waveIntensity - 0.18) * 0.68 : 0
  const targetWind = Math.min(0.68, 0.12 + waveContribution)
  state.windStrength = THREE.MathUtils.lerp(
    state.windStrength,
    targetWind,
    1 - Math.exp(-1.2 * dt),
  )
  if (signals.waveIntensity > 0.58) {
    setWhisper('Gentle Wind Swaying the Garden')
  }

  // Moving hand upward gently grows vines
  if (signals.vy > 0.24) {
    state.vineGrowth = Math.min(1.0, state.vineGrowth + dt * 0.28)
    setWhisper('Vines Climbing Toward the Light')
  }

  // Circular motion softly boosts pollen breeze
  if (Math.abs(signals.angularSpeed) > 1.0) {
    state.swirlStrength = Math.min(0.75, state.swirlStrength + dt * 0.7)
    setWhisper('Golden Breeze Swirling Pollen')
  }

  // Two-hand spread expands forest serenely
  if (signals.handCount >= 2 && signals.twoHandDistance > 0.46) {
    const target = THREE.MathUtils.clamp((signals.twoHandDistance - 0.36) * 1.9, 0.28, 1.0)
    state.forestExpansionTarget = Math.max(state.forestExpansionTarget, target)
    if (target > 0.72) {
      setWhisper('Enchanted Forest Rising')
    }
  }
}
