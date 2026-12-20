import {
  FilesetResolver,
  HandLandmarker,
  type HandLandmarkerResult,
} from '@mediapipe/tasks-vision'
import {
  classifyStaticPose,
  computeMirroredPalmCenter,
  computePalmSize,
  detectBothHandsSpread,
  detectCircularMotion,
  detectSwipeGesture,
  dist2D,
} from './gestureClassifier.ts'
import { gestureEventBus } from './gestureEvents.ts'
import {
  GestureStabilizer,
  LandmarkSmoother,
  MotionHistoryBuffer,
} from './gestureSmoothing.ts'
import type {
  CameraStatus,
  GestureDetection,
  HandednessLabel,
  HandLandmarkFrame,
  TrackedHand,
} from './gestureTypes.ts'

/** Pinned to the installed @mediapipe/tasks-vision version (1.5.0) */
const MEDIAPIPE_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm'

const HAND_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

export interface HandTrackingEngineError {
  status: Extract<CameraStatus, 'permission-denied' | 'unavailable' | 'error'>
  message: string
}

export interface ProcessFrameResult {
  frame: HandLandmarkFrame
  detection: GestureDetection
}

function classifyMediaError(error: unknown): HandTrackingEngineError {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
      return {
        status: 'permission-denied',
        message:
          'Camera permission was denied. Please allow webcam access in your browser settings and try again.',
      }
    }
    if (
      error.name === 'NotFoundError' ||
      error.name === 'DevicesNotFoundError' ||
      error.name === 'OverconstrainedError'
    ) {
      return {
        status: 'unavailable',
        message:
          'No compatible webcam was detected on this device. Connect a camera and try again.',
      }
    }
    if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
      return {
        status: 'unavailable',
        message:
          'Your camera is currently in use by another application. Close it and retry.',
      }
    }
  }
  return {
    status: 'error',
    message:
      error instanceof Error && error.message
        ? `Unable to initialize hand tracking: ${error.message}`
        : 'Unable to initialize hand tracking. Check your connection and try again.',
  }
}

/**
 * Self-contained MediaPipe HandLandmarker + webcam + gesture engine.
 * All camera frames are processed strictly locally in the browser.
 */
export class HandTrackingEngine {
  private landmarker: HandLandmarker | null = null
  private stream: MediaStream | null = null
  private lastVideoTime = -1
  private lastTimestampMs = 0
  private activeDelegate: 'GPU' | 'CPU' | null = null

  private readonly smoother = new LandmarkSmoother()
  private readonly history = new MotionHistoryBuffer()
  private readonly stabilizer = new GestureStabilizer()

  get delegate(): 'GPU' | 'CPU' | null {
    return this.activeDelegate
  }

  async requestCameraStream(): Promise<MediaStream> {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      const err: HandTrackingEngineError = {
        status: 'unavailable',
        message:
          'This browser does not support webcam access (requires HTTPS or localhost).',
      }
      throw err
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30, max: 60 },
        },
        audio: false,
      })
      this.stream = stream
      return stream
    } catch (error) {
      throw classifyMediaError(error)
    }
  }

  async loadModel(): Promise<'GPU' | 'CPU'> {
    if (this.landmarker && this.activeDelegate) {
      return this.activeDelegate
    }

    try {
      const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL)

      try {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: HAND_LANDMARKER_MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.5,
        })
        this.activeDelegate = 'GPU'
      } catch {
        // Graceful fallback to CPU WASM when GPU delegate is unsupported
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: HAND_LANDMARKER_MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.5,
        })
        this.activeDelegate = 'CPU'
      }

      return this.activeDelegate
    } catch (error) {
      throw classifyMediaError(error)
    }
  }

  /**
   * Processes one video frame if it has advanced since the previous call.
   * Returns null when the video element isn't ready or has the same frame.
   */
  processVideoFrame(video: HTMLVideoElement, nowMs: number): ProcessFrameResult | null {
    if (!this.landmarker) return null
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null
    if (video.videoWidth === 0 || video.videoHeight === 0) return null
    if (video.currentTime === this.lastVideoTime) return null

    this.lastVideoTime = video.currentTime
    // MediaPipe requires strictly increasing timestamps in VIDEO mode
    const timestamp = nowMs <= this.lastTimestampMs ? this.lastTimestampMs + 1 : nowMs
    this.lastTimestampMs = timestamp

    const rawResult: HandLandmarkerResult = this.landmarker.detectForVideo(
      video,
      timestamp,
    )

    const trackedHands: TrackedHand[] = []
    const handSamplesList: Array<{
      key: string
      hand: TrackedHand
      samples: ReturnType<MotionHistoryBuffer['pushHand']>
    }> = []
    const activeKeys = new Set<string>()
    const usedKeyCount = new Map<string, number>()

    for (let i = 0; i < rawResult.landmarks.length; i++) {
      const rawLandmarks = rawResult.landmarks[i]
      if (!rawLandmarks || rawLandmarks.length < 21) continue

      const handCategory = rawResult.handedness?.[i]?.[0]
      const rawLabel = handCategory?.categoryName
      const handedness: HandednessLabel =
        rawLabel === 'Left' || rawLabel === 'Right' ? rawLabel : 'Unknown'
      const handednessScore = handCategory?.score ?? 0

      // Build stable smoothing key per hand label (disambiguating duplicate labels)
      const count = usedKeyCount.get(handedness) ?? 0
      usedKeyCount.set(handedness, count + 1)
      const smoothKey = count === 0 ? handedness : `${handedness}_${count}`
      activeKeys.add(smoothKey)

      const smoothed = this.smoother.smooth(smoothKey, rawLandmarks)
      const palmSize = computePalmSize(smoothed)
      const mirroredPalmCenter = computeMirroredPalmCenter(smoothed)
      const pose = classifyStaticPose(smoothed, palmSize)

      const hand: TrackedHand = {
        index: i,
        handedness,
        handednessScore,
        landmarks: smoothed,
        mirroredPalmCenter,
        palmSize,
        pose: pose.gesture,
        poseConfidence: pose.confidence,
      }
      trackedHands.push(hand)

      const samples = this.history.pushHand(
        smoothKey,
        mirroredPalmCenter.x,
        mirroredPalmCenter.y,
        timestamp,
      )
      handSamplesList.push({ key: smoothKey, hand, samples })
    }

    this.smoother.prune(activeKeys)
    this.history.prune(activeKeys)

    // 1. Dynamic two-hand spread check
    let emittedDynamic: GestureDetection | null = null
    if (trackedHands.length >= 2) {
      const spreadDist = dist2D(
        trackedHands[0].mirroredPalmCenter,
        trackedHands[1].mirroredPalmCenter,
      )
      const twoHandSamples = this.history.pushTwoHandDistance(spreadDist, timestamp)
      const spread = detectBothHandsSpread(trackedHands, twoHandSamples, timestamp)
      if (spread) {
        emittedDynamic = this.stabilizer.triggerDynamic(spread, timestamp)
        if (emittedDynamic && emittedDynamic.gesture !== 'NONE') {
          this.history.clearTwoHandHistory()
          gestureEventBus.emit({
            gesture: emittedDynamic.gesture,
            confidence: emittedDynamic.confidence,
            source: 'dynamic',
            handCount: trackedHands.length,
            timestamp,
          })
        }
      }
    } else {
      this.history.clearTwoHandHistory()
    }

    // 2. Dynamic single-hand trajectory checks (swipe & circular motion)
    if (!emittedDynamic) {
      for (let i = 0; i < handSamplesList.length; i++) {
        const { key, hand, samples } = handSamplesList[i]

        const circle = detectCircularMotion(samples, timestamp, hand.handedness)
        if (circle) {
          emittedDynamic = this.stabilizer.triggerDynamic(circle, timestamp)
          if (emittedDynamic && emittedDynamic.gesture !== 'NONE') {
            this.history.clearHandTrajectory(key)
            gestureEventBus.emit({
              gesture: emittedDynamic.gesture,
              confidence: emittedDynamic.confidence,
              source: 'dynamic',
              handedness: emittedDynamic.handedness,
              handCount: trackedHands.length,
              timestamp,
            })
            break
          }
        }

        const swipe = detectSwipeGesture(samples, timestamp, hand.handedness)
        if (swipe) {
          emittedDynamic = this.stabilizer.triggerDynamic(swipe, timestamp)
          if (emittedDynamic && emittedDynamic.gesture !== 'NONE') {
            this.history.clearHandTrajectory(key)
            gestureEventBus.emit({
              gesture: emittedDynamic.gesture,
              confidence: emittedDynamic.confidence,
              source: 'dynamic',
              handedness: emittedDynamic.handedness,
              handCount: trackedHands.length,
              timestamp,
            })
            break
          }
        }
      }
    }

    // 3. Static pose smoothing & consensus (pick highest-confidence hand)
    let bestPose = { gesture: 'NONE' as TrackedHand['pose'], confidence: 0 }
    let bestHandLabel: HandednessLabel = 'Unknown'
    for (let i = 0; i < trackedHands.length; i++) {
      const h = trackedHands[i]
      if (h.pose !== 'NONE' && h.poseConfidence > bestPose.confidence) {
        bestPose = { gesture: h.pose, confidence: h.poseConfidence }
        bestHandLabel = h.handedness
      }
    }

    const { detection, changed } = this.stabilizer.pushPose(
      bestPose,
      bestHandLabel,
      timestamp,
    )

    if (changed && detection.gesture !== 'NONE' && detection.source === 'static') {
      gestureEventBus.emit({
        gesture: detection.gesture,
        confidence: detection.confidence,
        source: 'static',
        handedness: detection.handedness,
        handCount: trackedHands.length,
        timestamp,
      })
    }

    return {
      frame: {
        hands: trackedHands,
        timestamp,
        videoWidth: video.videoWidth,
        videoHeight: video.videoHeight,
      },
      detection: emittedDynamic ?? detection,
    }
  }

  stopStream(): void {
    if (this.stream) {
      this.stream.getTracks().forEach((track) => {
        track.stop()
      })
      this.stream = null
    }
    this.lastVideoTime = -1
    this.smoother.reset()
    this.history.reset()
    this.stabilizer.reset()
  }

  dispose(): void {
    this.stopStream()
    if (this.landmarker) {
      this.landmarker.close()
      this.landmarker = null
    }
    this.activeDelegate = null
  }
}

export { HandLandmarker }
