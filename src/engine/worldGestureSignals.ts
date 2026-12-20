import { dist2D } from './gestureClassifier.ts'
import type { GestureType, HandLandmarkFrame, TrackedHand } from './gestureTypes.ts'

export interface ContinuousHandSignals {
  timestamp: number
  hasHands: boolean
  handCount: number
  /** Primary hand mirrored palm center [0,1] (x: 0 left -> 1 right, y: 0 top -> 1 bottom) */
  palmX: number
  palmY: number
  /** Primary hand mirrored index fingertip [0,1] (for constellation drawing) */
  indexX: number
  indexY: number
  /** Primary hand mirrored pinch midpoint [0,1] */
  pinchX: number
  pinchY: number
  /** Smoothed height 0 (bottom) -> 1 (top) */
  handHeight: number
  /** Smoothed horizontal velocity in screen widths/sec (+right, -left) */
  vx: number
  /** Smoothed vertical velocity in screen heights/sec (+up, -down) */
  vy: number
  /** Signed angular velocity around recent centroid (rad/sec) */
  angularSpeed: number
  /** Normalized pose openness 0 (fist) -> 1 (open palm) */
  openness: number
  /** Continuous finger-unfolding delta (+ when unfolding from closed to open) */
  bloomDelta: number
  /** Active pose of primary hand */
  primaryPose: GestureType
  /** True when two hands are visible and both are open palms */
  bothHandsOpen: boolean
  /** True when two hands are brought close together (Love gesture) */
  bothHandsClose: boolean
  /** Normalized two-hand separation distance */
  twoHandDistance: number
  /** True when two hands are raised in upper frame (Christmas tree lights + star) */
  bothHandsRaised: boolean
  /** Wave energy [0, 1] from oscillating lateral movement */
  waveIntensity: number
  /** Calm stillness factor [0, 1] from steady open palm */
  calmFactor: number
  /** True when primary hand is actively pointing (index extended) */
  isPointing: boolean
  /** True when primary hand is pinching */
  isPinching: boolean
  /** True when primary hand is an open palm */
  isOpenPalm: boolean
  /** True when primary hand is a fist */
  isFist: boolean
}

export function createEmptySignals(): ContinuousHandSignals {
  return {
    timestamp: 0,
    hasHands: false,
    handCount: 0,
    palmX: 0.5,
    palmY: 0.5,
    indexX: 0.5,
    indexY: 0.5,
    pinchX: 0.5,
    pinchY: 0.5,
    handHeight: 0.5,
    vx: 0,
    vy: 0,
    angularSpeed: 0,
    openness: 0.5,
    bloomDelta: 0,
    primaryPose: 'NONE',
    bothHandsOpen: false,
    bothHandsClose: false,
    twoHandDistance: 0,
    bothHandsRaised: false,
    waveIntensity: 0,
    calmFactor: 0,
    isPointing: false,
    isPinching: false,
    isOpenPalm: false,
    isFist: false,
  }
}

function estimateHandOpenness(hand: TrackedHand): number {
  const lm = hand.landmarks
  if (lm.length < 21) return 0.5
  const wrist = lm[0]
  const tips = [lm[4], lm[8], lm[12], lm[16], lm[20]]
  let sum = 0
  for (let i = 0; i < tips.length; i++) {
    sum += dist2D(tips[i], wrist) / hand.palmSize
  }
  const avg = sum / tips.length
  return Math.max(0, Math.min(1, (avg - 0.85) / 0.95))
}

/**
 * Stateful computer that derives smooth continuous hand metrics and
 * world-specific composite gestures (LOVE hands-together, BOTH_HANDS_RAISED,
 * WAVE, BLOOM finger-unfold, CALM steady open palm) from the existing
 * MediaPipe HandLandmarkFrame stream.
 */
export class WorldSignalProcessor {
  private prevTime = 0
  private prevPalmX = 0.5
  private prevPalmY = 0.5
  private prevOpenness = 0.5
  private smoothedVx = 0
  private smoothedVy = 0
  private waveEnergy = 0
  private lastVxSign = 0
  private calmSeconds = 0
  private recentPoints: Array<{ x: number; y: number; t: number }> = []
  private smoothedAngSpeed = 0

  update(frame: HandLandmarkFrame | null): ContinuousHandSignals {
    if (!frame || frame.hands.length === 0) {
      this.calmSeconds = Math.max(0, this.calmSeconds - 0.04)
      this.waveEnergy *= 0.88
      this.smoothedVx *= 0.82
      this.smoothedVy *= 0.82
      this.smoothedAngSpeed *= 0.82
      this.recentPoints.length = 0
      return {
        ...createEmptySignals(),
        timestamp: frame?.timestamp ?? performance.now(),
        waveIntensity: this.waveEnergy,
        calmFactor: Math.min(1, this.calmSeconds / 1.4),
      }
    }

    const now = frame.timestamp
    const dt =
      this.prevTime > 0 ? Math.min(0.12, Math.max(0.008, (now - this.prevTime) / 1000)) : 0.033
    this.prevTime = now

    const primary = frame.hands[0]
    const palmX = primary.mirroredPalmCenter.x
    const palmY = primary.mirroredPalmCenter.y

    const indexTip = primary.landmarks[8]
    const thumbTip = primary.landmarks[4]
    const indexX = 1 - indexTip.x
    const indexY = indexTip.y
    const pinchX = 1 - (indexTip.x + thumbTip.x) * 0.5
    const pinchY = (indexTip.y + thumbTip.y) * 0.5

    // Mirrored velocities (+vx right, +vy UP)
    const rawVx = (palmX - this.prevPalmX) / dt
    const rawVy = (this.prevPalmY - palmY) / dt
    this.smoothedVx += (rawVx - this.smoothedVx) * 0.35
    this.smoothedVy += (rawVy - this.smoothedVy) * 0.35
    this.prevPalmX = palmX
    this.prevPalmY = palmY

    // Wave energy (oscillating horizontal direction reversals)
    const absVx = Math.abs(this.smoothedVx)
    if (absVx > 0.22) {
      const sign = Math.sign(this.smoothedVx)
      if (this.lastVxSign !== 0 && sign !== this.lastVxSign) {
        this.waveEnergy = Math.min(1, this.waveEnergy + 0.34)
      }
      this.lastVxSign = sign
      this.waveEnergy = Math.min(1, this.waveEnergy + absVx * dt * 0.45)
    } else {
      this.waveEnergy *= Math.pow(0.28, dt)
    }

    // Openness and finger-unfold bloom delta
    const openness = estimateHandOpenness(primary)
    const bloomDelta = (openness - this.prevOpenness) / dt
    this.prevOpenness += (openness - this.prevOpenness) * 0.32

    // Recent angular speed for continuous Galaxy orbit / wind / tree ritual
    this.recentPoints.push({ x: palmX, y: palmY, t: now })
    const cutoff = now - 750
    while (this.recentPoints.length > 0 && this.recentPoints[0].t < cutoff) {
      this.recentPoints.shift()
    }
    let instAng = 0
    if (this.recentPoints.length >= 6) {
      let cx = 0
      let cy = 0
      for (let i = 0; i < this.recentPoints.length; i++) {
        cx += this.recentPoints[i].x
        cy += this.recentPoints[i].y
      }
      cx /= this.recentPoints.length
      cy /= this.recentPoints.length
      const p0 = this.recentPoints[this.recentPoints.length - 3]
      const p1 = this.recentPoints[this.recentPoints.length - 1]
      const r0 = Math.hypot(p0.x - cx, p0.y - cy)
      const r1 = Math.hypot(p1.x - cx, p1.y - cy)
      if (r0 > 0.035 && r1 > 0.035) {
        const a0 = Math.atan2(p0.y - cy, p0.x - cx)
        const a1 = Math.atan2(p1.y - cy, p1.x - cx)
        let da = a1 - a0
        while (da > Math.PI) da -= Math.PI * 2
        while (da < -Math.PI) da += Math.PI * 2
        const adt = Math.max(0.016, (p1.t - p0.t) / 1000)
        instAng = Math.max(-10, Math.min(10, da / adt))
      }
    }
    this.smoothedAngSpeed += (instAng - this.smoothedAngSpeed) * 0.25

    // Two-hand composite signals
    let twoHandDistance = 0
    let bothHandsOpen = false
    let bothHandsClose = false
    let bothHandsRaised = false

    if (frame.hands.length >= 2) {
      const h0 = frame.hands[0]
      const h1 = frame.hands[1]
      twoHandDistance = dist2D(h0.mirroredPalmCenter, h1.mirroredPalmCenter)
      bothHandsOpen = h0.pose === 'OPEN_PALM' && h1.pose === 'OPEN_PALM'
      bothHandsClose = twoHandDistance < 0.24
      bothHandsRaised =
        h0.mirroredPalmCenter.y < 0.42 && h1.mirroredPalmCenter.y < 0.42
    }

    // Calm stillness detector (one steady open palm)
    const speed = Math.hypot(this.smoothedVx, this.smoothedVy)
    const isSteadyOpen =
      frame.hands.length === 1 && primary.pose === 'OPEN_PALM' && speed < 0.14
    if (isSteadyOpen) {
      this.calmSeconds = Math.min(2.2, this.calmSeconds + dt)
    } else {
      this.calmSeconds = Math.max(0, this.calmSeconds - dt * 0.9)
    }

    return {
      timestamp: now,
      hasHands: true,
      handCount: frame.hands.length,
      palmX,
      palmY,
      indexX,
      indexY,
      pinchX,
      pinchY,
      handHeight: 1 - palmY,
      vx: this.smoothedVx,
      vy: this.smoothedVy,
      angularSpeed: this.smoothedAngSpeed,
      openness,
      bloomDelta,
      primaryPose: primary.pose,
      bothHandsOpen,
      bothHandsClose,
      twoHandDistance,
      bothHandsRaised,
      waveIntensity: this.waveEnergy,
      calmFactor: Math.min(1, this.calmSeconds / 1.15),
      isPointing: primary.pose === 'POINTING',
      isPinching: primary.pose === 'PINCH',
      isOpenPalm: primary.pose === 'OPEN_PALM',
      isFist: primary.pose === 'FIST',
    }
  }

  reset(): void {
    this.prevTime = 0
    this.smoothedVx = 0
    this.smoothedVy = 0
    this.waveEnergy = 0
    this.calmSeconds = 0
    this.recentPoints.length = 0
    this.smoothedAngSpeed = 0
  }
}
