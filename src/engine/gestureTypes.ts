export type HandednessLabel = 'Left' | 'Right' | 'Unknown'

export type GestureType =
  | 'NONE'
  | 'OPEN_PALM'
  | 'FIST'
  | 'PINCH'
  | 'POINTING'
  | 'PEACE'
  | 'CIRCULAR_MOTION'
  | 'SWIPE_LEFT'
  | 'SWIPE_RIGHT'
  | 'BOTH_HANDS_SPREAD'

export type StaticGestureType =
  | 'NONE'
  | 'OPEN_PALM'
  | 'FIST'
  | 'PINCH'
  | 'POINTING'
  | 'PEACE'

export type DynamicGestureType =
  | 'CIRCULAR_MOTION'
  | 'SWIPE_LEFT'
  | 'SWIPE_RIGHT'
  | 'BOTH_HANDS_SPREAD'

export type CameraStatus =
  | 'idle'
  | 'requesting-permission'
  | 'loading-model'
  | 'active'
  | 'permission-denied'
  | 'unavailable'
  | 'error'

export interface LandmarkPoint {
  x: number
  y: number
  z: number
}

export interface Point2D {
  x: number
  y: number
}

export interface TrajectorySample {
  x: number
  y: number
  timestamp: number
}

export interface TrackedHand {
  /** Stable slot index within the current frame (0 or 1) */
  index: number
  /** Anatomical handedness reported by MediaPipe on the unmirrored video frame */
  handedness: HandednessLabel
  /** MediaPipe handedness confidence [0, 1] */
  handednessScore: number
  /** 21 smoothed normalized landmarks in unmirrored image space [0, 1] */
  landmarks: LandmarkPoint[]
  /** Palm center in mirrored viewer space [0, 1] where +x is viewer-right */
  mirroredPalmCenter: Point2D
  /** Scale metric (wrist to middle MCP) used for distance normalization */
  palmSize: number
  /** Instantaneous pose classification for this hand */
  pose: StaticGestureType
  /** Confidence of this hand's pose classification [0, 1] */
  poseConfidence: number
}

export interface GestureDetection {
  gesture: GestureType
  confidence: number
  source: 'static' | 'dynamic' | 'none'
  handedness?: HandednessLabel
  timestamp: number
}

export interface GestureEventPayload {
  gesture: Exclude<GestureType, 'NONE'>
  confidence: number
  source: 'static' | 'dynamic'
  handedness?: HandednessLabel
  handCount: number
  timestamp: number
}

export interface TrackingSnapshot {
  cameraStatus: CameraStatus
  errorMessage: string | null
  delegate: 'GPU' | 'CPU' | null
  handCount: number
  handsDetected: boolean
  handednessList: HandednessLabel[]
  gesture: GestureType
  gestureSource: 'static' | 'dynamic' | 'none'
  confidence: number
  fps: number
  isPreviewVisible: boolean
  showLandmarks: boolean
}

export const GESTURE_LABELS: Record<GestureType, string> = {
  NONE: 'Awaiting Gesture',
  OPEN_PALM: 'Open Palm',
  FIST: 'Fist',
  PINCH: 'Pinch',
  POINTING: 'Pointing',
  PEACE: 'Peace',
  CIRCULAR_MOTION: 'Circular Motion',
  SWIPE_LEFT: 'Swipe Left',
  SWIPE_RIGHT: 'Swipe Right',
  BOTH_HANDS_SPREAD: 'Both Hands Spread',
}

export interface HandLandmarkFrame {
  hands: TrackedHand[]
  timestamp: number
  videoWidth: number
  videoHeight: number
}

export const GESTURE_THRESHOLDS = {
  /** Minimum smoothed confidence required to emit a static gesture */
  staticMinConfidence: 0.58,
  /** Rolling frame count for static pose majority consensus */
  poseWindowSize: 8,
  /** Minimum matching frames in rolling window before switching pose */
  poseMinConsensus: 4,
  /** Minimum normalized horizontal displacement for swipe (fraction of frame width) */
  swipeMinDisplacement: 0.2,
  /** Minimum horizontal speed (frame widths / second) */
  swipeMinVelocity: 0.65,
  /** Minimum ratio |dx| / |dy| to reject diagonal drift */
  swipeAxisRatio: 1.45,
  /** Minimum fraction of movement steps matching swipe direction */
  swipeDirectionPurity: 0.68,
  /** Lookback window for swipe detection (ms) */
  swipeWindowMs: 360,
  /** Lookback window for circular motion (ms) */
  circleWindowMs: 1350,
  /** Minimum trajectory samples required for circular motion */
  circleMinSamples: 14,
  /** Allowed mean radius bounds (fraction of frame dimension) */
  circleMinRadius: 0.045,
  circleMaxRadius: 0.3,
  /** Maximum radial stdDev / meanR so straight lines/wobbles are rejected */
  circleMaxRadialVariance: 0.42,
  /** Minimum continuous angular sweep in radians (~315°) */
  circleMinAngleRad: Math.PI * 1.75,
  /** Minimum net / total absolute angle ratio so back-and-forth rejects */
  circleDirectionPurity: 0.78,
  /** Minimum outward growth in normalized two-hand distance */
  spreadMinExpansion: 0.14,
  /** Sustained wide distance threshold when both palms are open */
  spreadSustainedDistance: 0.56,
  /** Display hold duration for transient dynamic gestures (ms) */
  dynamicHoldMs: 1150,
  /** Per-gesture cooldown durations (ms) */
  cooldowns: {
    SWIPE_LEFT: 720,
    SWIPE_RIGHT: 720,
    CIRCULAR_MOTION: 1150,
    BOTH_HANDS_SPREAD: 1000,
    staticChange: 180,
  },
} as const
