import { dist2D, dist3D, LM } from '../../engine/gestureClassifier.ts'
import type {
  HandLandmarkFrame,
  LandmarkPoint,
} from '../../engine/gestureTypes.ts'
import type { InkCalibration, InkPenMode } from './inkTypes.ts'

export interface InkCursorSample {
  mode: InkPenMode
  /** Calibrated normalized canvas X [0, 1] */
  x: number
  /** Calibrated normalized canvas Y [0, 1] */
  y: number
  /** Whether a hand is actively tracked in this frame */
  handDetected: boolean
  /** Optional zoom factor derived from two-hand distance when 2 hands visible */
  twoHandSpread: number | null
  /** True when tracking had a gap large enough that strokes must break */
  hadGap: boolean
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function fingerCurlRatio(
  lm: readonly LandmarkPoint[],
  mcpIdx: number,
  pipIdx: number,
  tipIdx: number,
  palmSize: number,
): number {
  const wrist = lm[LM.WRIST]
  const tipToWrist = dist2D(lm[tipIdx], wrist)
  const pipToWrist = Math.max(dist2D(lm[pipIdx], wrist), 0.01)
  const wristRatio = (tipToWrist / pipToWrist - 0.88) / 0.38
  const reachRatio = (dist2D(lm[tipIdx], lm[mcpIdx]) / palmSize - 0.42) / 0.56
  return clamp01(wristRatio * 0.6 + reachRatio * 0.4)
}

/**
 * Dedicated gesture classifier for AURA INK air handwriting.
 * Consumes the existing MediaPipe 21-landmark HandLandmarkFrame without
 * initializing any second webcam or detector.
 *
 * Includes:
 * - Mirror-aligned fingertip mapping with calibration margins
 * - Adaptive velocity smoothing (smooth slow curves, low-latency fast strokes)
 * - Hysteresis frame stability so pen up/down never flickers from noisy frames
 * - Jump/gap protection when the hand disappears or re-enters frame
 */
export class InkGestureDetector {
  private stableMode: InkPenMode = 'lost'
  private candidateMode: InkPenMode = 'lost'
  private candidateCount = 0
  private lastModeSwitchAt = 0

  private hasSmoothPos = false
  private smoothX = 0.5
  private smoothY = 0.5
  private lastSeenTimestamp = 0

  reset(): void {
    this.stableMode = 'lost'
    this.candidateMode = 'lost'
    this.candidateCount = 0
    this.hasSmoothPos = false
    this.lastSeenTimestamp = 0
  }

  private classifyRawMode(
    lm: readonly LandmarkPoint[],
    palmSize: number,
  ): InkPenMode {
    // Pinch gesture (thumb + index close) -> Eraser mode
    const pinchDist = dist3D(lm[LM.THUMB_TIP], lm[LM.INDEX_TIP]) / palmSize
    if (pinchDist < 0.36) {
      return 'erase'
    }

    const indexExt = fingerCurlRatio(lm, LM.INDEX_MCP, LM.INDEX_PIP, LM.INDEX_TIP, palmSize)
    const middleExt = fingerCurlRatio(lm, LM.MIDDLE_MCP, LM.MIDDLE_PIP, LM.MIDDLE_TIP, palmSize)
    const ringExt = fingerCurlRatio(lm, LM.RING_MCP, LM.RING_PIP, LM.RING_TIP, palmSize)
    const pinkyExt = fingerCurlRatio(lm, LM.PINKY_MCP, LM.PINKY_PIP, LM.PINKY_TIP, palmSize)

    // Thumb extension distance across palm (rotation-independent)
    const thumbAcross = dist2D(lm[LM.THUMB_TIP], lm[LM.PINKY_MCP]) / palmSize
    const thumbOpen = thumbAcross > 1.06

    // All 4 fingers + thumb extended -> Open palm (Pause writing)
    if (
      indexExt > 0.65 &&
      middleExt > 0.64 &&
      ringExt > 0.6 &&
      pinkyExt > 0.56 &&
      thumbOpen
    ) {
      return 'pause'
    }

    // Index finger clearly extended while middle/ring/pinky are folded -> Draw!
    if (
      indexExt > 0.66 &&
      middleExt < 0.52 &&
      ringExt < 0.5 &&
      pinkyExt < 0.52
    ) {
      return 'draw'
    }

    // Index finger folded (or relaxed fist) -> Lift pen / stop drawing
    if (indexExt < 0.48) {
      return 'lift'
    }

    // Ambiguous mid-pose: hold previous safe non-drawing state or lift
    return this.stableMode === 'draw' && indexExt > 0.56 ? 'draw' : 'lift'
  }

  process(
    frame: HandLandmarkFrame | null,
    nowMs: number,
    cal: InkCalibration,
  ): InkCursorSample {
    const stale =
      !frame ||
      frame.hands.length === 0 ||
      nowMs - this.lastSeenTimestamp > 280 && this.lastSeenTimestamp > 0 && frame.timestamp === this.lastSeenTimestamp

    if (!frame || frame.hands.length === 0 || stale) {
      this.hasSmoothPos = false
      this.stableMode = 'lost'
      this.candidateMode = 'lost'
      this.candidateCount = 0
      return {
        mode: 'lost',
        x: this.smoothX,
        y: this.smoothY,
        handDetected: false,
        twoHandSpread: null,
        hadGap: true,
      }
    }

    const gapMs = this.lastSeenTimestamp > 0 ? frame.timestamp - this.lastSeenTimestamp : 0
    const hadGap = !this.hasSmoothPos || gapMs > 240
    this.lastSeenTimestamp = frame.timestamp

    const primary = frame.hands[0]
    const lm = primary.landmarks
    const rawMode = this.classifyRawMode(lm, primary.palmSize)

    // Stability hysteresis: require 3 matching frames (faster to lift than to start)
    const neededFrames = rawMode === 'lift' || rawMode === 'lost' ? 2 : 3
    if (rawMode === this.candidateMode) {
      this.candidateCount += 1
    } else {
      this.candidateMode = rawMode
      this.candidateCount = 1
    }

    const cooldownPassed = nowMs - this.lastModeSwitchAt > 75
    if (
      this.candidateMode !== this.stableMode &&
      this.candidateCount >= neededFrames &&
      cooldownPassed
    ) {
      this.stableMode = this.candidateMode
      this.lastModeSwitchAt = nowMs
    }

    // Use mirrored index fingertip (or pinch midpoint while erasing)
    const tip = lm[LM.INDEX_TIP]
    const thumb = lm[LM.THUMB_TIP]
    const rawMirroredX =
      this.stableMode === 'erase'
        ? 1 - (tip.x + thumb.x) * 0.5
        : 1 - tip.x
    const rawY =
      this.stableMode === 'erase'
        ? (tip.y + thumb.y) * 0.5
        : tip.y

    // Apply calibrated active writing region so full canvas is comfortably reachable
    const m = cal.margin
    const span = Math.max(0.3, 1 - m * 2)
    const mappedX = clamp01((rawMirroredX - m) / span)
    const mappedY = clamp01((rawY - m) / span)

    // Velocity-adaptive smoothing (One-Euro style): steady curves + snappy strokes
    if (hadGap || !this.hasSmoothPos) {
      this.smoothX = mappedX
      this.smoothY = mappedY
      this.hasSmoothPos = true
    } else {
      const moveDist = Math.hypot(mappedX - this.smoothX, mappedY - this.smoothY)
      // Base alpha derived from user sensitivity slider, boosted by movement speed
      const baseAlpha = 0.16 + cal.sensitivity * 0.34
      const speedBoost = Math.min(0.45, moveDist * 6.5)
      const alpha = Math.min(0.86, baseAlpha + speedBoost)
      this.smoothX += (mappedX - this.smoothX) * alpha
      this.smoothY += (mappedY - this.smoothY) * alpha
    }

    // Optional reliable two-hand distance signal for canvas zoom
    let twoHandSpread: number | null = null
    if (frame.hands.length >= 2) {
      twoHandSpread = dist2D(
        frame.hands[0].mirroredPalmCenter,
        frame.hands[1].mirroredPalmCenter,
      )
    }

    return {
      mode: this.stableMode,
      x: this.smoothX,
      y: this.smoothY,
      handDetected: true,
      twoHandSpread,
      hadGap,
    }
  }
}
