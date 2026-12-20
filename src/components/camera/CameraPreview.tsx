import type { RefObject } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import type { HandLandmarkFrame } from '../../engine/gestureTypes.ts'
import { HandLandmarks } from './HandLandmarks.tsx'

interface CameraPreviewProps {
  bindVideoElement: (node: HTMLVideoElement | null) => void
  frameRef: RefObject<HandLandmarkFrame | null>
  isVisible: boolean
  showLandmarks: boolean
  handsDetected: boolean
  onToggleLandmarks: () => void
}

/**
 * Small mirrored webcam preview with optional real-time 21-landmark overlay.
 * Keeps the <video> mounted even when collapsed so tracking continues smoothly.
 */
export function CameraPreview({
  bindVideoElement,
  frameRef,
  isVisible,
  showLandmarks,
  handsDetected,
  onToggleLandmarks,
}: CameraPreviewProps) {
  return (
    <div
      className={`aura-cam-preview ${
        isVisible ? '' : 'aura-cam-preview--collapsed'
      }`}
    >
      <video
        ref={bindVideoElement}
        className="aura-cam-preview__video"
        autoPlay
        muted
        playsInline
      />
      <HandLandmarks frameRef={frameRef} visible={isVisible && showLandmarks} />

      {isVisible && (
        <>
          <div className="aura-cam-preview__badge" aria-hidden="true">
            <span
              className={`aura-cam-preview__dot ${
                handsDetected ? 'aura-cam-preview__dot--live' : ''
              }`}
            />
            <span>Local · Mirrored</span>
          </div>
          <button
            type="button"
            className="aura-cam-preview__toggle"
            onClick={onToggleLandmarks}
            title={showLandmarks ? 'Hide hand landmarks' : 'Show hand landmarks'}
            aria-label={
              showLandmarks ? 'Hide hand landmarks' : 'Show hand landmarks'
            }
          >
            {showLandmarks ? (
              <Eye size={12} strokeWidth={1.6} />
            ) : (
              <EyeOff size={12} strokeWidth={1.6} />
            )}
          </button>
        </>
      )}
    </div>
  )
}
