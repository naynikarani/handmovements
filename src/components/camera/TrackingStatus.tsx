import type { RefObject } from 'react'
import {
  CameraOff,
  ChevronDown,
  ChevronUp,
  Hand,
  Sparkles,
} from 'lucide-react'
import {
  GESTURE_LABELS,
  type HandLandmarkFrame,
  type TrackingSnapshot,
} from '../../engine/gestureTypes.ts'
import { CameraActivation } from './CameraActivation.tsx'
import { CameraPreview } from './CameraPreview.tsx'

interface TrackingStatusProps {
  snapshot: TrackingSnapshot
  frameRef: RefObject<HandLandmarkFrame | null>
  bindVideoElement: (node: HTMLVideoElement | null) => void
  onActivate: () => void
  onStop: () => void
  onTogglePreview: () => void
  onToggleLandmarks: () => void
  onDismissError: () => void
}

export function TrackingStatus({
  snapshot,
  frameRef,
  bindVideoElement,
  onActivate,
  onStop,
  onTogglePreview,
  onToggleLandmarks,
  onDismissError,
}: TrackingStatusProps) {
  const isActive = snapshot.cameraStatus === 'active'
  const confidencePct = Math.round(snapshot.confidence * 100)
  const gestureLabel = GESTURE_LABELS[snapshot.gesture]
  const hasGesture = snapshot.gesture !== 'NONE'

  if (!isActive) {
    return (
      <div className="aura-tracking-dock">
        <CameraActivation
          status={snapshot.cameraStatus}
          errorMessage={snapshot.errorMessage}
          onActivate={onActivate}
          onDismissError={onDismissError}
        />
      </div>
    )
  }

  return (
    <aside
      className="aura-tracking-dock aura-tracking-panel"
      aria-label="Hand tracking status"
    >
      <div className="aura-tracking-panel__header">
        <div className="aura-tracking-panel__title-group">
          <span className="aura-tracking-panel__live-dot" aria-hidden="true" />
          <span className="aura-tracking-panel__heading">Hand Tracking</span>
          {snapshot.delegate && (
            <span className="aura-tracking-panel__chip">
              {snapshot.delegate}
            </span>
          )}
        </div>

        <div className="aura-tracking-panel__actions">
          <button
            type="button"
            className="aura-tracking-icon-btn"
            onClick={onTogglePreview}
            title={snapshot.isPreviewVisible ? 'Hide preview' : 'Show preview'}
            aria-label={
              snapshot.isPreviewVisible ? 'Hide preview' : 'Show preview'
            }
          >
            {snapshot.isPreviewVisible ? (
              <ChevronUp size={13} strokeWidth={1.6} />
            ) : (
              <ChevronDown size={13} strokeWidth={1.6} />
            )}
          </button>
          <button
            type="button"
            className="aura-tracking-icon-btn aura-tracking-icon-btn--danger"
            onClick={onStop}
            title="Turn off camera"
            aria-label="Turn off camera"
          >
            <CameraOff size={12} strokeWidth={1.6} />
          </button>
        </div>
      </div>

      <CameraPreview
        bindVideoElement={bindVideoElement}
        frameRef={frameRef}
        isVisible={snapshot.isPreviewVisible}
        showLandmarks={snapshot.showLandmarks}
        handsDetected={snapshot.handsDetected}
        onToggleLandmarks={onToggleLandmarks}
      />

      <div className="aura-tracking-panel__gesture">
        <div className="aura-tracking-panel__gesture-meta">
          <Sparkles size={11} strokeWidth={1.5} aria-hidden="true" />
          <span>
            {snapshot.gestureSource === 'dynamic'
              ? 'Motion Gesture'
              : snapshot.gestureSource === 'static'
                ? 'Static Pose'
                : 'Gesture'}
          </span>
        </div>
        <div
          className={`aura-tracking-panel__gesture-name ${
            hasGesture ? 'aura-tracking-panel__gesture-name--active' : ''
          }`}
        >
          {gestureLabel}
        </div>
        <div className="aura-tracking-panel__confidence">
          <div className="aura-tracking-panel__bar">
            <div
              className="aura-tracking-panel__bar-fill"
              style={{ width: `${confidencePct}%` }}
            />
          </div>
          <span className="aura-tracking-panel__pct">
            {hasGesture ? `${confidencePct}%` : '—'}
          </span>
        </div>
      </div>

      <div className="aura-tracking-panel__stats">
        <div className="aura-tracking-panel__stat">
          <span className="aura-tracking-panel__stat-label">Camera</span>
          <span className="aura-tracking-panel__stat-value aura-tracking-panel__stat-value--ok">
            Active
          </span>
        </div>
        <div className="aura-tracking-panel__stat">
          <span className="aura-tracking-panel__stat-label">Detection</span>
          <span
            className={`aura-tracking-panel__stat-value ${
              snapshot.handsDetected ? 'aura-tracking-panel__stat-value--ok' : ''
            }`}
          >
            {snapshot.handsDetected ? 'Detected' : 'Searching'}
          </span>
        </div>
        <div className="aura-tracking-panel__stat">
          <span className="aura-tracking-panel__stat-label">Hands</span>
          <span className="aura-tracking-panel__stat-value aura-tracking-panel__hands-val">
            <Hand size={11} strokeWidth={1.5} aria-hidden="true" />
            <span>{snapshot.handCount} / 2</span>
            {snapshot.handednessList.length > 0 && (
              <span className="aura-tracking-panel__lr">
                {snapshot.handednessList
                  .map((h) => (h === 'Unknown' ? '?' : h[0]))
                  .join('·')}
              </span>
            )}
          </span>
        </div>
      </div>

      {snapshot.fps > 0 && (
        <div className="aura-tracking-panel__foot">
          <span>{snapshot.fps} fps</span>
          <span>Processed locally</span>
        </div>
      )}
    </aside>
  )
}
