import {
  GESTURE_THRESHOLDS,
  type DynamicGestureType,
  type HandednessLabel,
  type LandmarkPoint,
  type Point2D,
  type StaticGestureType,
  type TrackedHand,
  type TrajectorySample,
} from './gestureTypes.ts'

/** MediaPipe 21-landmark indices */
export const LM = {
  WRIST: 0,
  THUMB_CMC: 1,
  THUMB_MCP: 2,
  THUMB_IP: 3,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_DIP: 7,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_DIP: 11,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_PIP: 14,
  RING_DIP: 15,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_PIP: 18,
  PINKY_DIP: 19,
  PINKY_TIP: 20,
} as const

export interface PoseResult {
  gesture: StaticGestureType
  confidence: number
}

export interface DynamicResult {
  gesture: DynamicGestureType
  confidence: number
  handedness?: HandednessLabel
}

export interface TwoHandSample {
  distance: number
  timestamp: number
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value
}

export function dist2D(a: LandmarkPoint | Point2D, b: LandmarkPoint | Point2D): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return Math.hypot(dx, dy)
}

export function dist3D(a: LandmarkPoint, b: LandmarkPoint): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  const dz = (a.z - b.z) * 0.6
  return Math.hypot(dx, dy, dz)
}

/**
 * Computes a scale reference from wrist to middle-finger MCP so all gesture
 * thresholds stay invariant to hand distance from the camera.
 */
export function computePalmSize(landmarks: readonly LandmarkPoint[]): number {
  const size = dist2D(landmarks[LM.WRIST], landmarks[LM.MIDDLE_MCP])
  return Math.max(size, 0.04)
}

/**
 * Computes palm center in mirrored viewer space (x = 1 - rawX) so left/right
 * gestures align with the mirrored camera preview.
 */
export function computeMirroredPalmCenter(landmarks: readonly LandmarkPoint[]): Point2D {
  const indices = [LM.WRIST, LM.INDEX_MCP, LM.MIDDLE_MCP, LM.RING_MCP, LM.PINKY_MCP]
  let sx = 0
  let sy = 0
  for (let i = 0; i < indices.length; i++) {
    const p = landmarks[indices[i]]
    sx += p.x
    sy += p.y
  }
  const n = indices.length
  return {
    x: 1 - sx / n,
    y: sy / n,
  }
}

/**
 * Returns a normalized extension score in [0, 1] for index/middle/ring/pinky.
 * Works across arbitrary hand rotations by comparing wrist-relative tip vs PIP
 * distances and MCP-relative reach.
 */
function fingerExtensionScore(
  landmarks: readonly LandmarkPoint[],
  mcpIdx: number,
  pipIdx: number,
  tipIdx: number,
  palmSize: number,
): number {
  const wrist = landmarks[LM.WRIST]
  const mcp = landmarks[mcpIdx]
  const pip = landmarks[pipIdx]
  const tip = landmarks[tipIdx]

  const tipToWrist = dist2D(tip, wrist)
  const pipToWrist = Math.max(dist2D(pip, wrist), 0.01)
  const ratioWrist = (tipToWrist / pipToWrist - 0.88) / 0.36

  const tipToMcp = dist2D(tip, mcp) / palmSize
  const reachScore = (tipToMcp - 0.42) / 0.56

  return clamp01(ratioWrist * 0.58 + reachScore * 0.42)
}

/**
 * Computes thumb extension in [0, 1] using distance across the palm rather than
 * axis-aligned X comparisons, so it works for left, right, and tilted hands.
 */
function thumbExtensionScore(
  landmarks: readonly LandmarkPoint[],
  palmSize: number,
): number {
  const thumbTip = landmarks[LM.THUMB_TIP]
  const pinkyMcp = landmarks[LM.PINKY_MCP]
  const indexMcp = landmarks[LM.INDEX_MCP]

  const acrossPalm = dist2D(thumbTip, pinkyMcp) / palmSize
  const awayFromIndex = dist2D(thumbTip, indexMcp) / palmSize

  const s1 = (acrossPalm - 0.82) / 0.58
  const s2 = (awayFromIndex - 0.46) / 0.48
  return clamp01(s1 * 0.55 + s2 * 0.45)
}

/**
 * Classifies a single hand frame into a static pose using scale-invariant
 * landmark geometry.
 */
export function classifyStaticPose(
  landmarks: readonly LandmarkPoint[],
  palmSize: number,
): PoseResult {
  if (landmarks.length < 21) {
    return { gesture: 'NONE', confidence: 0 }
  }

  const thumbExt = thumbExtensionScore(landmarks, palmSize)
  const indexExt = fingerExtensionScore(
    landmarks,
    LM.INDEX_MCP,
    LM.INDEX_PIP,
    LM.INDEX_TIP,
    palmSize,
  )
  const middleExt = fingerExtensionScore(
    landmarks,
    LM.MIDDLE_MCP,
    LM.MIDDLE_PIP,
    LM.MIDDLE_TIP,
    palmSize,
  )
  const ringExt = fingerExtensionScore(
    landmarks,
    LM.RING_MCP,
    LM.RING_PIP,
    LM.RING_TIP,
    palmSize,
  )
  const pinkyExt = fingerExtensionScore(
    landmarks,
    LM.PINKY_MCP,
    LM.PINKY_PIP,
    LM.PINKY_TIP,
    palmSize,
  )

  const avgFourExt = (indexExt + middleExt + ringExt + pinkyExt) * 0.25

  // 1. PINCH — thumb tip and index tip brought close together
  const pinchDist = dist3D(landmarks[LM.THUMB_TIP], landmarks[LM.INDEX_TIP]) / palmSize
  const otherFingersRelaxed = (middleExt + ringExt + pinkyExt) / 3
  if (pinchDist < 0.39 && (otherFingersRelaxed > 0.24 || pinchDist < 0.27)) {
    const tightness = clamp01((0.41 - pinchDist) / 0.24)
    const confidence = clamp01(0.56 + tightness * 0.42)
    return { gesture: 'PINCH', confidence }
  }

  // 2. FIST — all four fingers curled close to the palm
  const rawPalmCenter = {
    x:
      (landmarks[LM.WRIST].x +
        landmarks[LM.INDEX_MCP].x +
        landmarks[LM.MIDDLE_MCP].x +
        landmarks[LM.RING_MCP].x +
        landmarks[LM.PINKY_MCP].x) /
      5,
    y:
      (landmarks[LM.WRIST].y +
        landmarks[LM.INDEX_MCP].y +
        landmarks[LM.MIDDLE_MCP].y +
        landmarks[LM.RING_MCP].y +
        landmarks[LM.PINKY_MCP].y) /
      5,
  }
  const avgTipDist =
    (dist2D(landmarks[LM.INDEX_TIP], rawPalmCenter) +
      dist2D(landmarks[LM.MIDDLE_TIP], rawPalmCenter) +
      dist2D(landmarks[LM.RING_TIP], rawPalmCenter) +
      dist2D(landmarks[LM.PINKY_TIP], rawPalmCenter)) /
    (4 * palmSize)

  if (
    indexExt < 0.44 &&
    middleExt < 0.42 &&
    ringExt < 0.42 &&
    pinkyExt < 0.44 &&
    avgFourExt < 0.34 &&
    avgTipDist < 0.96
  ) {
    const curlQuality = clamp01((0.46 - avgFourExt) / 0.36)
    const compactQuality = clamp01((1.0 - avgTipDist) / 0.38)
    const thumbPenalty = thumbExt > 0.72 ? 0.14 : 0
    const confidence = clamp01(0.55 + curlQuality * 0.27 + compactQuality * 0.18 - thumbPenalty)
    return { gesture: 'FIST', confidence }
  }

  // 3. PEACE — index & middle extended and separated, ring & pinky curled
  const vSpread = dist2D(landmarks[LM.INDEX_TIP], landmarks[LM.MIDDLE_TIP]) / palmSize
  if (
    indexExt > 0.66 &&
    middleExt > 0.66 &&
    ringExt < 0.46 &&
    pinkyExt < 0.46 &&
    vSpread > 0.29
  ) {
    const extScore = (indexExt + middleExt) * 0.5
    const curlScore = 1 - (ringExt + pinkyExt) * 0.5
    const spreadScore = clamp01((vSpread - 0.24) / 0.32)
    const confidence = clamp01(0.5 + extScore * 0.22 + curlScore * 0.18 + spreadScore * 0.1)
    return { gesture: 'PEACE', confidence }
  }

  // 4. POINTING — only index extended clearly, middle/ring/pinky curled
  if (
    indexExt > 0.68 &&
    middleExt < 0.46 &&
    ringExt < 0.44 &&
    pinkyExt < 0.46
  ) {
    const curlScore = 1 - (middleExt + ringExt + pinkyExt) / 3
    const confidence = clamp01(0.5 + indexExt * 0.26 + curlScore * 0.24)
    return { gesture: 'POINTING', confidence }
  }

  // 5. OPEN_PALM — all four fingers extended plus thumb open & fingers fanned
  const palmSpan = dist2D(landmarks[LM.INDEX_TIP], landmarks[LM.PINKY_TIP]) / palmSize
  if (
    indexExt > 0.64 &&
    middleExt > 0.64 &&
    ringExt > 0.6 &&
    pinkyExt > 0.58 &&
    thumbExt > 0.44 &&
    palmSpan > 0.66
  ) {
    const spanScore = clamp01((palmSpan - 0.58) / 0.55)
    const confidence = clamp01(0.52 + avgFourExt * 0.28 + thumbExt * 0.1 + spanScore * 0.1)
    return { gesture: 'OPEN_PALM', confidence }
  }

  return { gesture: 'NONE', confidence: 0 }
}

/**
 * Detects SWIPE_LEFT or SWIPE_RIGHT from recent mirrored palm trajectory samples.
 */
export function detectSwipeGesture(
  samples: readonly TrajectorySample[],
  now: number,
  handedness?: HandednessLabel,
): DynamicResult | null {
  const {
    swipeWindowMs,
    swipeMinDisplacement,
    swipeMinVelocity,
    swipeAxisRatio,
    swipeDirectionPurity,
  } = GESTURE_THRESHOLDS

  const cutoff = now - swipeWindowMs
  let startIdx = 0
  while (startIdx < samples.length && samples[startIdx].timestamp < cutoff) {
    startIdx++
  }

  const count = samples.length - startIdx
  if (count < 5) return null

  const first = samples[startIdx]
  const last = samples[samples.length - 1]
  const dtSec = (last.timestamp - first.timestamp) / 1000
  if (dtSec < 0.08) return null

  const dx = last.x - first.x
  const dy = last.y - first.y
  const absDx = Math.abs(dx)
  const absDy = Math.abs(dy)
  const velocity = absDx / dtSec

  if (absDx < swipeMinDisplacement) return null
  if (velocity < swipeMinVelocity) return null
  if (absDx < absDy * swipeAxisRatio) return null

  const sign = Math.sign(dx)
  let matchingSteps = 0
  let totalSteps = 0
  for (let i = startIdx + 1; i < samples.length; i++) {
    const step = samples[i].x - samples[i - 1].x
    if (Math.abs(step) < 0.0025) continue
    totalSteps++
    if (Math.sign(step) === sign) matchingSteps++
  }

  if (totalSteps < 3 || matchingSteps / totalSteps < swipeDirectionPurity) {
    return null
  }

  const dispScore = clamp01((absDx - swipeMinDisplacement) / 0.24)
  const velScore = clamp01((velocity - swipeMinVelocity) / 1.1)
  const confidence = clamp01(0.68 + dispScore * 0.17 + velScore * 0.15)

  return {
    gesture: dx > 0 ? 'SWIPE_RIGHT' : 'SWIPE_LEFT',
    confidence,
    handedness,
  }
}

function wrapAngle(rad: number): number {
  let a = rad
  while (a > Math.PI) a -= Math.PI * 2
  while (a < -Math.PI) a += Math.PI * 2
  return a
}

/**
 * Detects CIRCULAR_MOTION from a temporal sequence of mirrored palm positions.
 * Validates mean radius, radial consistency, total signed sweep (~315°+), and
 * directional purity to avoid false positives from lines or shaking.
 */
export function detectCircularMotion(
  samples: readonly TrajectorySample[],
  now: number,
  handedness?: HandednessLabel,
): DynamicResult | null {
  const {
    circleWindowMs,
    circleMinSamples,
    circleMinRadius,
    circleMaxRadius,
    circleMaxRadialVariance,
    circleMinAngleRad,
    circleDirectionPurity,
  } = GESTURE_THRESHOLDS

  const cutoff = now - circleWindowMs
  let startIdx = 0
  while (startIdx < samples.length && samples[startIdx].timestamp < cutoff) {
    startIdx++
  }

  const count = samples.length - startIdx
  if (count < circleMinSamples) return null

  // Compute centroid
  let cx = 0
  let cy = 0
  for (let i = startIdx; i < samples.length; i++) {
    cx += samples[i].x
    cy += samples[i].y
  }
  cx /= count
  cy /= count

  // Compute mean radius & radial variance
  let sumR = 0
  const radii: number[] = []
  for (let i = startIdx; i < samples.length; i++) {
    const r = Math.hypot(samples[i].x - cx, samples[i].y - cy)
    radii.push(r)
    sumR += r
  }
  const meanR = sumR / count
  if (meanR < circleMinRadius || meanR > circleMaxRadius) return null

  let varSum = 0
  for (let i = 0; i < radii.length; i++) {
    const diff = radii[i] - meanR
    varSum += diff * diff
  }
  const radialStdRatio = Math.sqrt(varSum / count) / meanR
  if (radialStdRatio > circleMaxRadialVariance) return null

  // Compute accumulated signed angular sweep around centroid
  let signedAngle = 0
  let totalAbsAngle = 0
  let prevAngle = Math.atan2(samples[startIdx].y - cy, samples[startIdx].x - cx)

  for (let i = startIdx + 1; i < samples.length; i++) {
    const curAngle = Math.atan2(samples[i].y - cy, samples[i].x - cx)
    const delta = wrapAngle(curAngle - prevAngle)
    if (Math.abs(delta) < 1.2) {
      signedAngle += delta
      totalAbsAngle += Math.abs(delta)
    }
    prevAngle = curAngle
  }

  const absSweep = Math.abs(signedAngle)
  if (absSweep < circleMinAngleRad || totalAbsAngle < 0.01) return null

  const purity = absSweep / totalAbsAngle
  if (purity < circleDirectionPurity) return null

  const roundness = clamp01(1 - radialStdRatio / circleMaxRadialVariance)
  const sweepScore = clamp01((absSweep - circleMinAngleRad) / Math.PI)
  const confidence = clamp01(0.66 + roundness * 0.18 + purity * 0.1 + sweepScore * 0.06)

  return {
    gesture: 'CIRCULAR_MOTION',
    confidence,
    handedness,
  }
}

/**
 * Detects BOTH_HANDS_SPREAD when two hands actively move apart or hold wide apart
 * with open palms.
 */
export function detectBothHandsSpread(
  hands: readonly TrackedHand[],
  history: readonly TwoHandSample[],
  now: number,
): DynamicResult | null {
  if (hands.length < 2) return null

  const currentDist = dist2D(
    hands[0].mirroredPalmCenter,
    hands[1].mirroredPalmCenter,
  )

  // Check active outward expansion over the past ~550ms
  const cutoff = now - 550
  let minPastDist = currentDist
  let hasHistory = false
  for (let i = 0; i < history.length; i++) {
    if (history[i].timestamp < cutoff) continue
    hasHistory = true
    if (history[i].distance < minPastDist) {
      minPastDist = history[i].distance
    }
  }

  const expansion = hasHistory ? currentDist - minPastDist : 0
  const bothOpen =
    hands[0].pose === 'OPEN_PALM' && hands[1].pose === 'OPEN_PALM'

  if (
    expansion >= GESTURE_THRESHOLDS.spreadMinExpansion &&
    currentDist >= 0.34
  ) {
    const score = clamp01((expansion - GESTURE_THRESHOLDS.spreadMinExpansion) / 0.22)
    return {
      gesture: 'BOTH_HANDS_SPREAD',
      confidence: clamp01(0.74 + score * 0.24),
    }
  }

  if (bothOpen && currentDist >= GESTURE_THRESHOLDS.spreadSustainedDistance) {
    const distScore = clamp01(
      (currentDist - GESTURE_THRESHOLDS.spreadSustainedDistance) / 0.22,
    )
    return {
      gesture: 'BOTH_HANDS_SPREAD',
      confidence: clamp01(0.7 + distScore * 0.24),
    }
  }

  return null
}
