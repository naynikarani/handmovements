import type { GestureGuideItem } from '../../components/navigation/WorldHUD.tsx'
import type { GestureEventPayload } from '../../engine/gestureTypes.ts'
import type { ContinuousHandSignals } from '../../engine/worldGestureSignals.ts'
import { ambientAudio } from '../../engine/ambientAudio.ts'
import {
  appendConstellationPoint,
  spawnShootingStarVolley,
  spawnStarBurst,
  type GalaxyState,
} from './GalaxyInteractions.ts'
import * as THREE from 'three'

export const GALAXY_GUIDE: readonly GestureGuideItem[] = [
  { gesture: 'Open Palm', effect: 'Expand stars outward across the cosmos' },
  { gesture: 'Fist', effect: 'Contract galaxy into a luminous core sphere' },
  { gesture: 'Pinch', effect: 'Birth a new star burst between your fingertips' },
  { gesture: 'Circular Motion', effect: 'Steer planet & spiral orbit speed' },
  { gesture: 'Swipe Left / Right', effect: 'Summon shooting stars across the sky' },
  { gesture: 'Both Hands Spread', effect: 'Expand the glowing nebula clouds' },
  { gesture: 'Point (Move Index)', effect: 'Draw constellations through space' },
]

export function screenToWorld(nx: number, ny: number, z = 0): THREE.Vector3 {
  return new THREE.Vector3((nx - 0.5) * 11.5, (0.5 - ny) * 6.8, z)
}

export function applyGalaxyDiscreteEvent(
  event: GestureEventPayload,
  state: GalaxyState,
  signals: ContinuousHandSignals,
  nowSec: number,
  setWhisper: (text: string) => void,
): void {
  if (event.gesture === 'SWIPE_LEFT') {
    spawnShootingStarVolley(state, -1, nowSec)
    ambientAudio.triggerSparkle(988)
    setWhisper('Shooting Stars — Sweeping West')
    return
  }
  if (event.gesture === 'SWIPE_RIGHT') {
    spawnShootingStarVolley(state, 1, nowSec)
    ambientAudio.triggerSparkle(1046)
    setWhisper('Shooting Stars — Sweeping East')
    return
  }
  if (event.gesture === 'BOTH_HANDS_SPREAD') {
    state.nebulaScaleTarget = 2.15
    ambientAudio.triggerSparkle(659)
    setWhisper('Nebula Expanding Across the Void')
    return
  }
  if (event.gesture === 'PINCH' && nowSec - state.lastPinchAt > 0.45) {
    state.lastPinchAt = nowSec
    const pos = screenToWorld(signals.pinchX, signals.pinchY, 0.5)
    spawnStarBurst(state, pos, nowSec)
    ambientAudio.triggerSparkle(1174)
    setWhisper('New Star Born')
  }
}

export function applyGalaxyContinuousSignals(
  state: GalaxyState,
  signals: ContinuousHandSignals,
  nowSec: number,
  dt: number,
  setWhisper: (text: string) => void,
): void {
  const settle = 1 - Math.exp(-1.1 * dt)
  const gentle = 1 - Math.exp(-1.8 * dt)

  if (!signals.hasHands) {
    state.morphTarget = THREE.MathUtils.lerp(state.morphTarget, 0, settle)
    state.nebulaScaleTarget = THREE.MathUtils.lerp(
      state.nebulaScaleTarget,
      1.0,
      1 - Math.exp(-0.5 * dt),
    )
    state.orbitSpeed = THREE.MathUtils.lerp(state.orbitSpeed, 1.0, settle)
    return
  }

  // Smooth expansion / contraction with calm thresholds
  if (signals.isOpenPalm && !signals.isPointing) {
    state.morphTarget = THREE.MathUtils.lerp(state.morphTarget, 0.92, gentle)
    setWhisper('Galaxy Expanding Outward')
  } else if (signals.isFist) {
    state.morphTarget = THREE.MathUtils.lerp(state.morphTarget, -0.92, gentle)
    setWhisper('Stars Gathering into Core Sphere')
  } else {
    state.morphTarget = THREE.MathUtils.lerp(state.morphTarget, 0, settle)
  }

  // Two-hand nebula spread (comfortable threshold & damped)
  if (signals.handCount >= 2 && signals.twoHandDistance > 0.4) {
    const spread = THREE.MathUtils.clamp(
      1.0 + (signals.twoHandDistance - 0.34) * 1.65,
      1.0,
      2.1,
    )
    state.nebulaScaleTarget = THREE.MathUtils.lerp(
      state.nebulaScaleTarget,
      spread,
      gentle,
    )
    if (spread > 1.48) {
      setWhisper('Nebula Expanding Across the Void')
    }
  } else {
    state.nebulaScaleTarget = THREE.MathUtils.lerp(
      state.nebulaScaleTarget,
      1.0,
      1 - Math.exp(-0.65 * dt),
    )
  }

  // Circular motion drives smooth, bounded orbit velocity (deadzone prevents jitter)
  if (Math.abs(signals.angularSpeed) > 1.05) {
    const desiredDir = signals.angularSpeed >= 0 ? 1 : -1
    state.orbitDirection = desiredDir
    const targetSpeed = THREE.MathUtils.clamp(
      1.0 + (Math.abs(signals.angularSpeed) - 0.9) * 0.42,
      1.0,
      2.15,
    )
    state.orbitSpeed = THREE.MathUtils.lerp(state.orbitSpeed, targetSpeed, gentle)
    setWhisper(
      state.orbitDirection > 0
        ? 'Orbits Drifting Clockwise'
        : 'Orbits Drifting Counter-Clockwise',
    )
  } else {
    state.orbitSpeed = THREE.MathUtils.lerp(state.orbitSpeed, 1.0, settle)
  }

  // Continuous index-finger constellation drawing
  if (signals.isPointing) {
    const tipWorld = screenToWorld(signals.indexX, signals.indexY, 1.1)
    if (appendConstellationPoint(state, tipWorld, nowSec)) {
      setWhisper('Drawing Constellation')
    }
  }
}
