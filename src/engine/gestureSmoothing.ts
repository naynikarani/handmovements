import {
  dist2D,
  type DynamicResult,
  type PoseResult,
  type TwoHandSample,
} from './gestureClassifier.ts'
import {
  GESTURE_THRESHOLDS,
  type DynamicGestureType,
  type GestureDetection,
  type HandednessLabel,
  type LandmarkPoint,
  type StaticGestureType,
  type TrajectorySample,
} from './gestureTypes.ts'

interface PoseVote {
  gesture: StaticGestureType
  confidence: number
  handedness: HandednessLabel
}

/**
 * Adaptive exponential moving average smoother for 21 hand landmarks.
 * Smooths micro-jitter when hands are still while staying responsive during
 * quick swipes and circular motions.
 */
export class LandmarkSmoother {
  private prevByKey = new Map<string, LandmarkPoint[]>()

  smooth(key: string, raw: readonly LandmarkPoint[]): LandmarkPoint[] {
    const prev = this.prevByKey.get(key)
    if (!prev || prev.length !== raw.length) {
      const cloned = raw.map((p) => ({ x: p.x, y: p.y, z: p.z }))
      this.prevByKey.set(key, cloned)
      return cloned
    }

    const smoothed: LandmarkPoint[] = new Array(raw.length)
    for (let i = 0; i < raw.length; i++) {
      const cur = raw[i]
      const old = prev[i]
      const movement = dist2D(cur, old)
      // Faster motion -> higher alpha (less lag); still hand -> lower alpha (less jitter)
      const alpha = Math.min(0.86, Math.max(0.32, 0.34 + movement * 9.5))
      smoothed[i] = {
        x: old.x + (cur.x - old.x) * alpha,
        y: old.y + (cur.y - old.y) * alpha,
        z: old.z + (cur.z - old.z) * alpha,
      }
    }

    this.prevByKey.set(key, smoothed)
    return smoothed
  }

  prune(activeKeys: ReadonlySet<string>): void {
    for (const key of this.prevByKey.keys()) {
      if (!activeKeys.has(key)) {
        this.prevByKey.delete(key)
      }
    }
  }

  reset(): void {
    this.prevByKey.clear()
  }
}

/**
 * Temporal trajectory ring buffer per hand key for swipe and circular motion
 * detection, plus two-hand separation history.
 */
export class MotionHistoryBuffer {
  private handTrajectories = new Map<string, TrajectorySample[]>()
  private twoHandHistory: TwoHandSample[] = []
  private readonly maxAgeMs = 1650

  pushHand(key: string, x: number, y: number, timestamp: number): TrajectorySample[] {
    let list = this.handTrajectories.get(key)
    if (!list) {
      list = []
      this.handTrajectories.set(key, list)
    }
    list.push({ x, y, timestamp })

    const cutoff = timestamp - this.maxAgeMs
    while (list.length > 0 && list[0].timestamp < cutoff) {
      list.shift()
    }
    return list
  }

  clearHandTrajectory(key: string): void {
    this.handTrajectories.delete(key)
  }

  pushTwoHandDistance(distance: number, timestamp: number): TwoHandSample[] {
    this.twoHandHistory.push({ distance, timestamp })
    const cutoff = timestamp - 900
    while (this.twoHandHistory.length > 0 && this.twoHandHistory[0].timestamp < cutoff) {
      this.twoHandHistory.shift()
    }
    return this.twoHandHistory
  }

  clearTwoHandHistory(): void {
    this.twoHandHistory = []
  }

  prune(activeKeys: ReadonlySet<string>): void {
    for (const key of this.handTrajectories.keys()) {
      if (!activeKeys.has(key)) {
        this.handTrajectories.delete(key)
      }
    }
  }

  reset(): void {
    this.handTrajectories.clear()
    this.twoHandHistory = []
  }
}

/**
 * Combines rolling majority consensus for static poses with cooldown-gated
 * display holds for transient dynamic gestures.
 */
export class GestureStabilizer {
  private poseWindow: PoseVote[] = []
  private currentStatic: GestureDetection = {
    gesture: 'NONE',
    confidence: 0,
    source: 'none',
    timestamp: 0,
  }
  private activeDynamic: (GestureDetection & { expiresAt: number }) | null = null
  private lastStaticChangeAt = 0
  private lastDynamicAt = new Map<DynamicGestureType, number>()

  canTriggerDynamic(gesture: DynamicGestureType, now: number): boolean {
    const last = this.lastDynamicAt.get(gesture) ?? -Infinity
    return now - last >= GESTURE_THRESHOLDS.cooldowns[gesture]
  }

  triggerDynamic(result: DynamicResult, now: number): GestureDetection | null {
    if (!this.canTriggerDynamic(result.gesture, now)) return null
    if (result.confidence < 0.62) return null

    this.lastDynamicAt.set(result.gesture, now)
    this.activeDynamic = {
      gesture: result.gesture,
      confidence: result.confidence,
      source: 'dynamic',
      handedness: result.handedness,
      timestamp: now,
      expiresAt: now + GESTURE_THRESHOLDS.dynamicHoldMs,
    }
    return {
      gesture: this.activeDynamic.gesture,
      confidence: this.activeDynamic.confidence,
      source: 'dynamic',
      handedness: this.activeDynamic.handedness,
      timestamp: now,
    }
  }

  pushPose(
    pose: PoseResult,
    handedness: HandednessLabel,
    now: number,
  ): { detection: GestureDetection; changed: boolean } {
    this.poseWindow.push({
      gesture: pose.gesture,
      confidence: pose.confidence,
      handedness,
    })
    while (this.poseWindow.length > GESTURE_THRESHOLDS.poseWindowSize) {
      this.poseWindow.shift()
    }

    // Vote counts and confidence sums across the rolling window
    const scores = new Map<
      StaticGestureType,
      { count: number; confSum: number; lastHand: HandednessLabel }
    >()
    for (let i = 0; i < this.poseWindow.length; i++) {
      const vote = this.poseWindow[i]
      const entry = scores.get(vote.gesture) ?? {
        count: 0,
        confSum: 0,
        lastHand: vote.handedness,
      }
      entry.count += 1
      entry.confSum += vote.confidence
      entry.lastHand = vote.handedness
      scores.set(vote.gesture, entry)
    }

    let winner: StaticGestureType = 'NONE'
    let winnerCount = 0
    let winnerAvgConf = 0
    let winnerHand: HandednessLabel = 'Unknown'

    for (const [gesture, stats] of scores.entries()) {
      const avgConf = stats.confSum / stats.count
      if (stats.count > winnerCount) {
        winner = gesture
        winnerCount = stats.count
        winnerAvgConf = avgConf
        winnerHand = stats.lastHand
      }
    }

    let changed = false
    const hasConsensus = winnerCount >= GESTURE_THRESHOLDS.poseMinConsensus
    const meetsThreshold =
      winner === 'NONE' || winnerAvgConf >= GESTURE_THRESHOLDS.staticMinConfidence
    const cooledDown =
      now - this.lastStaticChangeAt >= GESTURE_THRESHOLDS.cooldowns.staticChange

    if (hasConsensus && meetsThreshold && winner !== this.currentStatic.gesture) {
      if (cooledDown || winner === 'NONE') {
        this.currentStatic = {
          gesture: winner,
          confidence: winner === 'NONE' ? 0 : winnerAvgConf,
          source: winner === 'NONE' ? 'none' : 'static',
          handedness: winner === 'NONE' ? undefined : winnerHand,
          timestamp: now,
        }
        this.lastStaticChangeAt = now
        changed = true
      }
    } else if (
      hasConsensus &&
      winner === this.currentStatic.gesture &&
      winner !== 'NONE'
    ) {
      this.currentStatic = {
        ...this.currentStatic,
        confidence: winnerAvgConf,
        handedness: winnerHand,
        timestamp: now,
      }
    }

    // Dynamic gesture takes priority during its display hold window
    if (this.activeDynamic && now < this.activeDynamic.expiresAt) {
      return {
        detection: {
          gesture: this.activeDynamic.gesture,
          confidence: this.activeDynamic.confidence,
          source: 'dynamic',
          handedness: this.activeDynamic.handedness,
          timestamp: this.activeDynamic.timestamp,
        },
        changed: false,
      }
    } else if (this.activeDynamic) {
      this.activeDynamic = null
    }

    return { detection: this.currentStatic, changed }
  }

  getActiveDetection(now: number): GestureDetection {
    if (this.activeDynamic && now < this.activeDynamic.expiresAt) {
      return {
        gesture: this.activeDynamic.gesture,
        confidence: this.activeDynamic.confidence,
        source: 'dynamic',
        handedness: this.activeDynamic.handedness,
        timestamp: this.activeDynamic.timestamp,
      }
    }
    return this.currentStatic
  }

  reset(): void {
    this.poseWindow = []
    this.currentStatic = {
      gesture: 'NONE',
      confidence: 0,
      source: 'none',
      timestamp: 0,
    }
    this.activeDynamic = null
    this.lastStaticChangeAt = 0
    this.lastDynamicAt.clear()
  }
}
