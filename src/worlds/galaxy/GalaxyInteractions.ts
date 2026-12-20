import * as THREE from 'three'

export interface StarBurst {
  id: number
  position: THREE.Vector3
  bornAt: number
  color: THREE.Color
}

export interface ShootingStar {
  id: number
  start: THREE.Vector3
  velocity: THREE.Vector3
  bornAt: number
  duration: number
}

export interface GalaxyState {
  /** 0 = spiral, +1 = expanded outward (OPEN_PALM), -1 = contracted sphere (FIST) */
  morphTarget: number
  morphValue: number
  /** Nebula expansion factor 1.0 -> 2.3 (BOTH_HANDS_SPREAD) */
  nebulaScaleTarget: number
  nebulaScale: number
  /** Orbit angular speed multiplier driven by CIRCULAR_MOTION */
  orbitSpeed: number
  orbitDirection: number
  /** Persistent user-spawned stars created by PINCH */
  spawnedStars: StarBurst[]
  /** Active streaking comets spawned by SWIPE */
  shootingStars: ShootingStar[]
  /** Drawn constellation segments (index finger tracing) */
  constellationPoints: THREE.Vector3[]
  nextId: number
  lastPinchAt: number
  lastSwipeAt: number
  lastConstellationAt: number
}

const STAR_COLORS = ['#e0d4ff', '#93c5fd', '#c4b5fd', '#fde68a', '#f5d0fe']

export function createGalaxyState(): GalaxyState {
  return {
    morphTarget: 0,
    morphValue: 0,
    nebulaScaleTarget: 1,
    nebulaScale: 1,
    orbitSpeed: 1,
    orbitDirection: 1,
    spawnedStars: [],
    shootingStars: [],
    constellationPoints: [],
    nextId: 1,
    lastPinchAt: 0,
    lastSwipeAt: 0,
    lastConstellationAt: 0,
  }
}

export function spawnStarBurst(
  state: GalaxyState,
  worldPos: THREE.Vector3,
  nowSec: number,
): void {
  const color = new THREE.Color(
    STAR_COLORS[state.nextId % STAR_COLORS.length],
  )
  state.spawnedStars.push({
    id: state.nextId++,
    position: worldPos.clone(),
    bornAt: nowSec,
    color,
  })
  if (state.spawnedStars.length > 28) {
    state.spawnedStars.shift()
  }
}

export function spawnShootingStarVolley(
  state: GalaxyState,
  direction: 1 | -1,
  nowSec: number,
): void {
  for (let i = 0; i < 4; i++) {
    const startX = direction > 0 ? -12 - i * 1.8 : 12 + i * 1.8
    const startY = 4.6 - i * 1.9 + (Math.random() - 0.5) * 2.2
    const startZ = -3.5 - Math.random() * 5
    state.shootingStars.push({
      id: state.nextId++,
      start: new THREE.Vector3(startX, startY, startZ),
      velocity: new THREE.Vector3(
        direction * (16 + Math.random() * 6),
        -3.2 - Math.random() * 2.4,
        0.8,
      ),
      bornAt: nowSec + i * 0.09,
      duration: 1.35 + Math.random() * 0.45,
    })
  }
  if (state.shootingStars.length > 18) {
    state.shootingStars.splice(0, state.shootingStars.length - 18)
  }
}

export function appendConstellationPoint(
  state: GalaxyState,
  worldPos: THREE.Vector3,
  nowSec: number,
): boolean {
  const pts = state.constellationPoints
  if (pts.length > 0) {
    const last = pts[pts.length - 1]
    if (last.distanceTo(worldPos) < 0.36) return false
  }
  if (nowSec - state.lastConstellationAt < 0.08) return false
  state.lastConstellationAt = nowSec
  pts.push(worldPos.clone())
  if (pts.length > 42) {
    pts.shift()
  }
  return true
}
