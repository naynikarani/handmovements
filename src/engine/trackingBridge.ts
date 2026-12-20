import type { HandLandmarkFrame } from './gestureTypes.ts'
import {
  createEmptySignals,
  WorldSignalProcessor,
  type ContinuousHandSignals,
} from './worldGestureSignals.ts'

const signalProcessor = new WorldSignalProcessor()

/**
 * Shared mutable bridge fed by the single MediaPipe HandTrackingEngine instance.
 * Every 3D world reads `trackingBridge.signals` directly inside useFrame
 * with zero React re-renders and zero duplicate camera instances.
 */
export const trackingBridge = {
  frame: null as HandLandmarkFrame | null,
  signals: createEmptySignals() as ContinuousHandSignals,
  isCameraActive: false,

  publishFrame(frame: HandLandmarkFrame | null): void {
    this.frame = frame
    this.signals = signalProcessor.update(frame)
  },

  setCameraActive(active: boolean): void {
    this.isCameraActive = active
    if (!active) {
      this.frame = null
      signalProcessor.reset()
      this.signals = createEmptySignals()
    }
  },
}
