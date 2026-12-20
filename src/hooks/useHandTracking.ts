import { useCallback, useEffect, useRef, useState } from 'react'
import {
  HandTrackingEngine,
  type HandTrackingEngineError,
} from '../engine/handTracking.ts'
import { trackingBridge } from '../engine/trackingBridge.ts'
import type {
  CameraStatus,
  HandednessLabel,
  HandLandmarkFrame,
  TrackingSnapshot,
} from '../engine/gestureTypes.ts'

const INITIAL_SNAPSHOT: TrackingSnapshot = {
  cameraStatus: 'idle',
  errorMessage: null,
  delegate: null,
  handCount: 0,
  handsDetected: false,
  handednessList: [],
  gesture: 'NONE',
  gestureSource: 'none',
  confidence: 0,
  fps: 0,
  isPreviewVisible: true,
  showLandmarks: true,
}

function isEngineError(err: unknown): err is HandTrackingEngineError {
  return (
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    'message' in err
  )
}

function sameHandedness(a: HandednessLabel[], b: HandednessLabel[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

/**
 * Manages webcam permission, MediaPipe HandLandmarker lifecycle, RAF video
 * inference, and throttled UI snapshot state so landmark frames render smoothly
 * without triggering 60fps React re-renders.
 */
export function useHandTracking() {
  const [snapshot, setSnapshot] = useState<TrackingSnapshot>(INITIAL_SNAPSHOT)

  const engineRef = useRef<HandTrackingEngine | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const latestFrameRef = useRef<HandLandmarkFrame | null>(null)
  const rafRef = useRef<number | null>(null)
  const isActiveRef = useRef(false)
  const isMountedRef = useRef(true)
  const lastUiSyncRef = useRef(0)
  const fpsCounterRef = useRef({ frames: 0, lastAt: 0, value: 0 })

  const getEngine = useCallback(() => {
    if (!engineRef.current) {
      engineRef.current = new HandTrackingEngine()
    }
    return engineRef.current
  }, [])

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const attachStreamToVideo = useCallback(async (stream: MediaStream) => {
    const video = videoRef.current
    if (!video) return
    video.srcObject = stream
    video.muted = true
    video.playsInline = true
    try {
      await video.play()
    } catch {
      // Autoplay might momentarily defer until metadata finishes loading
    }
  }, [])

  const stopTracking = useCallback(() => {
    isActiveRef.current = false
    stopLoop()

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }

    const video = videoRef.current
    if (video) {
      video.pause()
      video.srcObject = null
    }

    engineRef.current?.stopStream()
    latestFrameRef.current = null
    trackingBridge.setCameraActive(false)
    fpsCounterRef.current = { frames: 0, lastAt: 0, value: 0 }

    if (isMountedRef.current) {
      setSnapshot((prev) => ({
        ...prev,
        cameraStatus: 'idle',
        errorMessage: null,
        handCount: 0,
        handsDetected: false,
        handednessList: [],
        gesture: 'NONE',
        gestureSource: 'none',
        confidence: 0,
        fps: 0,
      }))
    }
  }, [stopLoop])

  const startLoop = useCallback(() => {
    stopLoop()
    fpsCounterRef.current = { frames: 0, lastAt: performance.now(), value: 0 }

    const tick = (now: number) => {
      if (!isActiveRef.current) return
      const video = videoRef.current
      const engine = engineRef.current

      if (video && engine) {
        const result = engine.processVideoFrame(video, now)
        if (result) {
          latestFrameRef.current = result.frame
          trackingBridge.publishFrame(result.frame)

          const counter = fpsCounterRef.current
          counter.frames += 1
          const elapsed = now - counter.lastAt
          if (elapsed >= 500) {
            counter.value = Math.round((counter.frames * 1000) / elapsed)
            counter.frames = 0
            counter.lastAt = now
          }

          // Throttle React HUD state updates to ~10 Hz (canvas reads ref directly at 60fps)
          const shouldSync = now - lastUiSyncRef.current >= 95
          if (shouldSync && isMountedRef.current) {
            lastUiSyncRef.current = now
            const handednessList = result.frame.hands.map((h) => h.handedness)
            const roundedConf = Math.round(result.detection.confidence * 100) / 100
            const handCount = result.frame.hands.length

            setSnapshot((prev) => {
              if (
                prev.handCount === handCount &&
                prev.gesture === result.detection.gesture &&
                prev.gestureSource === result.detection.source &&
                Math.abs(prev.confidence - roundedConf) < 0.02 &&
                prev.fps === counter.value &&
                sameHandedness(prev.handednessList, handednessList)
              ) {
                return prev
              }
              return {
                ...prev,
                handCount,
                handsDetected: handCount > 0,
                handednessList,
                gesture: result.detection.gesture,
                gestureSource: result.detection.source,
                confidence: roundedConf,
                fps: counter.value,
              }
            })
          }
        }
      }

      rafRef.current = requestAnimationFrame(tick)
    }

    rafRef.current = requestAnimationFrame(tick)
  }, [stopLoop])

  const startTracking = useCallback(async () => {
    if (isActiveRef.current) return

    const engine = getEngine()
    setSnapshot((prev) => ({
      ...prev,
      cameraStatus: 'requesting-permission',
      errorMessage: null,
    }))

    let stream: MediaStream
    try {
      stream = await engine.requestCameraStream()
    } catch (err) {
      if (!isMountedRef.current) return
      const status: CameraStatus = isEngineError(err) ? err.status : 'error'
      const message = isEngineError(err)
        ? err.message
        : 'Could not access the webcam.'
      setSnapshot((prev) => ({
        ...prev,
        cameraStatus: status,
        errorMessage: message,
      }))
      return
    }

    if (!isMountedRef.current) {
      stream.getTracks().forEach((track) => track.stop())
      return
    }

    streamRef.current = stream
    // Listen if user revokes camera or disconnects hardware mid-session
    stream.getVideoTracks().forEach((track) => {
      track.addEventListener('ended', () => {
        if (isActiveRef.current) {
          stopTracking()
        }
      })
    })

    setSnapshot((prev) => ({
      ...prev,
      cameraStatus: 'loading-model',
      errorMessage: null,
    }))

    let delegate: 'GPU' | 'CPU'
    try {
      delegate = await engine.loadModel()
    } catch (err) {
      stream.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      engine.stopStream()
      if (!isMountedRef.current) return
      const status: CameraStatus = isEngineError(err) ? err.status : 'error'
      const message = isEngineError(err)
        ? err.message
        : 'Failed to load MediaPipe HandLandmarker.'
      setSnapshot((prev) => ({
        ...prev,
        cameraStatus: status,
        errorMessage: message,
      }))
      return
    }

    if (!isMountedRef.current) {
      stream.getTracks().forEach((track) => track.stop())
      engine.dispose()
      return
    }

    isActiveRef.current = true
    trackingBridge.setCameraActive(true)
    setSnapshot((prev) => ({
      ...prev,
      cameraStatus: 'active',
      errorMessage: null,
      delegate,
    }))

    await attachStreamToVideo(stream)
    startLoop()
  }, [attachStreamToVideo, getEngine, startLoop, stopTracking])

  // Re-attach live stream if the video preview element is re-mounted/toggled back on
  const bindVideoElement = useCallback(
    (node: HTMLVideoElement | null) => {
      videoRef.current = node
      if (node && streamRef.current && node.srcObject !== streamRef.current) {
        node.srcObject = streamRef.current
        node.muted = true
        node.playsInline = true
        void node.play().catch(() => {})
      }
    },
    [],
  )

  const togglePreview = useCallback(() => {
    setSnapshot((prev) => ({
      ...prev,
      isPreviewVisible: !prev.isPreviewVisible,
    }))
  }, [])

  const toggleLandmarks = useCallback(() => {
    setSnapshot((prev) => ({
      ...prev,
      showLandmarks: !prev.showLandmarks,
    }))
  }, [])

  const dismissError = useCallback(() => {
    setSnapshot((prev) => ({
      ...prev,
      cameraStatus: 'idle',
      errorMessage: null,
    }))
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    const handlePageHide = () => {
      stopTracking()
    }
    window.addEventListener('pagehide', handlePageHide)

    return () => {
      isMountedRef.current = false
      window.removeEventListener('pagehide', handlePageHide)
      isActiveRef.current = false
      stopLoop()
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
        streamRef.current = null
      }
      engineRef.current?.dispose()
      engineRef.current = null
      latestFrameRef.current = null
    }
  }, [stopLoop, stopTracking])

  return {
    snapshot,
    latestFrameRef,
    bindVideoElement,
    startTracking,
    stopTracking,
    togglePreview,
    toggleLandmarks,
    dismissError,
  }
}
