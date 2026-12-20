import { AlertCircle, Camera, Loader2, X } from 'lucide-react'
import type { CameraStatus } from '../../engine/gestureTypes.ts'

interface CameraActivationProps {
  status: CameraStatus
  errorMessage: string | null
  onActivate: () => void
  onDismissError: () => void
}

export function CameraActivation({
  status,
  errorMessage,
  onActivate,
  onDismissError,
}: CameraActivationProps) {
  const isBusy =
    status === 'requesting-permission' || status === 'loading-model'
  const isError =
    status === 'permission-denied' ||
    status === 'unavailable' ||
    status === 'error'

  if (status === 'active') return null

  return (
    <div className="aura-cam-activate-wrap">
      <button
        type="button"
        className={`aura-cam-btn ${isBusy ? 'aura-cam-btn--loading' : ''}`}
        onClick={onActivate}
        disabled={isBusy}
        aria-busy={isBusy}
      >
        {isBusy ? (
          <Loader2
            size={13}
            strokeWidth={1.6}
            className="aura-cam-btn__spinner"
            aria-hidden="true"
          />
        ) : (
          <Camera size={13} strokeWidth={1.5} aria-hidden="true" />
        )}
        <span>
          {status === 'requesting-permission'
            ? 'Awaiting Permission…'
            : status === 'loading-model'
              ? 'Loading Vision Model…'
              : 'Activate Hand Tracking'}
        </span>
      </button>

      {isBusy && (
        <div className="aura-cam-toast aura-cam-toast--info" role="status">
          <span className="aura-cam-toast__text">
            {status === 'requesting-permission'
              ? 'Please allow local webcam access. Video never leaves your browser.'
              : 'Preparing MediaPipe HandLandmarker locally…'}
          </span>
        </div>
      )}

      {isError && errorMessage && (
        <div className="aura-cam-toast aura-cam-toast--error" role="alert">
          <AlertCircle
            size={14}
            strokeWidth={1.6}
            className="aura-cam-toast__icon"
            aria-hidden="true"
          />
          <div className="aura-cam-toast__body">
            <span className="aura-cam-toast__title">
              {status === 'permission-denied'
                ? 'Permission Denied'
                : status === 'unavailable'
                  ? 'Camera Unavailable'
                  : 'Tracking Error'}
            </span>
            <span className="aura-cam-toast__text">{errorMessage}</span>
            <button
              type="button"
              className="aura-cam-toast__retry"
              onClick={onActivate}
            >
              Try Again
            </button>
          </div>
          <button
            type="button"
            className="aura-cam-toast__close"
            onClick={onDismissError}
            aria-label="Dismiss camera error"
          >
            <X size={13} strokeWidth={1.5} />
          </button>
        </div>
      )}
    </div>
  )
}
