import { useEffect, useRef, type RefObject } from 'react'
import { trackingBridge } from '../../engine/trackingBridge.ts'
import { InkGestureDetector } from './inkGestureDetector.ts'
import {
  drawNotebookLines,
  drawPenCursor,
  drawSmoothStroke,
  drawSparks,
  hitTestStroke,
  type InkSpark,
} from './inkRenderer.ts'
import {
  getColorPreset,
  type InkCalibration,
  type InkLiveHudState,
  type InkPenMode,
  type InkStroke,
  type InkToolOverride,
} from './inkTypes.ts'

export interface AuraInkCanvasHandle {
  undo: () => void
  clear: () => void
  getStrokes: () => InkStroke[]
  loadStrokes: (strokes: InkStroke[]) => void
}

interface AuraInkCanvasProps {
  handleRef: RefObject<AuraInkCanvasHandle | null>
  calibrationRef: RefObject<InkCalibration>
  isWritingSessionRef: RefObject<boolean>
  toolOverrideRef: RefObject<InkToolOverride>
  onHudUpdate: (update: InkLiveHudState) => void
}

/**
 * Full-screen real-time air-writing canvas driven directly by the existing
 * MediaPipe `trackingBridge.frame` inside a single RAF loop.
 * Produces zero React re-renders per fingertip movement.
 */
export function AuraInkCanvas({
  handleRef,
  calibrationRef,
  isWritingSessionRef,
  toolOverrideRef,
  onHudUpdate,
}: AuraInkCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const strokesRef = useRef<InkStroke[]>([])
  const undoStackRef = useRef<InkStroke[][]>([])
  const activeStrokeRef = useRef<InkStroke | null>(null)
  const sparksRef = useRef<InkSpark[]>([])
  const detectorRef = useRef(new InkGestureDetector())
  const lastHudSyncRef = useRef(0)
  const lastFrameTimeRef = useRef(0)
  const lastEraseAtRef = useRef(0)
  const hoveredEraseIdxRef = useRef(-1)
  const zoomRef = useRef(1)
  const baseSpreadRef = useRef<number | null>(null)

  useEffect(() => {
    const pushUndoSnapshot = () => {
      const copy = strokesRef.current.map((s) => ({
        ...s,
        points: s.points.slice(),
      }))
      undoStackRef.current.push(copy)
      if (undoStackRef.current.length > 40) {
        undoStackRef.current.shift()
      }
    }

    const handle: AuraInkCanvasHandle = {
      undo: () => {
        activeStrokeRef.current = null
        const prev = undoStackRef.current.pop()
        if (prev) {
          strokesRef.current = prev
        } else if (strokesRef.current.length > 0) {
          strokesRef.current.pop()
        }
      },
      clear: () => {
        if (strokesRef.current.length > 0 || activeStrokeRef.current) {
          pushUndoSnapshot()
        }
        activeStrokeRef.current = null
        strokesRef.current = []
        sparksRef.current = []
      },
      getStrokes: () =>
        strokesRef.current.map((s) => ({
          ...s,
          points: s.points.slice(),
        })),
      loadStrokes: (next) => {
        activeStrokeRef.current = null
        undoStackRef.current = []
        strokesRef.current = next.map((s) => ({
          ...s,
          points: s.points.slice(),
        }))
        zoomRef.current = 1
        baseSpreadRef.current = null
      },
    }

    handleRef.current = handle
    return () => {
      handleRef.current = null
    }
  }, [handleRef])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let rafId = 0
    const detector = detectorRef.current

    const finalizeActiveStroke = () => {
      const cur = activeStrokeRef.current
      if (cur && cur.points.length > 0) {
        strokesRef.current.push(cur)
      }
      activeStrokeRef.current = null
    }

    const renderFrame = (nowMs: number) => {
      const dt =
        lastFrameTimeRef.current > 0
          ? Math.min(0.05, Math.max(0.004, (nowMs - lastFrameTimeRef.current) / 1000))
          : 0.016
      lastFrameTimeRef.current = nowMs

      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const targetW = Math.max(1, Math.round(rect.width * dpr))
      const targetH = Math.max(1, Math.round(rect.height * dpr))
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW
        canvas.height = targetH
      }

      const w = rect.width
      const h = rect.height
      const cal = calibrationRef.current
      const preset = getColorPreset(cal.colorId)
      const isWritingSession = isWritingSessionRef.current
      const camActive = trackingBridge.isCameraActive

      // Process real MediaPipe hand landmarks from the shared bridge
      const sample = camActive
        ? detector.process(trackingBridge.frame, nowMs, cal)
        : {
            mode: 'lost' as InkPenMode,
            x: 0.5,
            y: 0.5,
            handDetected: false,
            twoHandSpread: null,
            hadGap: true,
          }

      let effectiveMode: InkPenMode = sample.mode
      if (!isWritingSession && sample.handDetected) {
        effectiveMode = 'pause'
      } else if (toolOverrideRef.current === 'erase' && sample.handDetected) {
        effectiveMode = 'erase'
      }

      // Optional reliable two-hand canvas zoom
      if (sample.twoHandSpread !== null && isWritingSession) {
        if (baseSpreadRef.current === null) {
          baseSpreadRef.current = sample.twoHandSpread
        } else {
          const delta = sample.twoHandSpread - baseSpreadRef.current
          const targetZoom = Math.min(1.5, Math.max(0.8, 1 + delta * 1.4))
          zoomRef.current += (targetZoom - zoomRef.current) * 0.14
        }
      } else {
        baseSpreadRef.current = null
        zoomRef.current += (1 - zoomRef.current) * 0.04
      }

      hoveredEraseIdxRef.current = -1

      // Stroke state machine (drawing / lifting / erasing / jump guard)
      if (!sample.handDetected || effectiveMode !== 'draw') {
        if (activeStrokeRef.current) {
          finalizeActiveStroke()
        }
      }

      if (sample.handDetected && isWritingSession) {
        if (effectiveMode === 'draw') {
          const cur = activeStrokeRef.current
          if (sample.hadGap) {
            finalizeActiveStroke()
          } else if (!cur) {
            // Save undo snapshot before starting a brand new stroke
            const copy = strokesRef.current.map((s) => ({
              ...s,
              points: s.points.slice(),
            }))
            undoStackRef.current.push(copy)
            if (undoStackRef.current.length > 40) undoStackRef.current.shift()

            activeStrokeRef.current = {
              id: `st-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
              color: preset.color,
              width: cal.strokeWidth,
              points: [{ x: sample.x, y: sample.y, t: nowMs }],
            }
          } else {
            const lastPt = cur.points[cur.points.length - 1]
            const stepDist = Math.hypot(sample.x - lastPt.x, sample.y - lastPt.y)
            // Jump guard: break cleanly if hand jumped sharply across frame
            if (stepDist > 0.22) {
              finalizeActiveStroke()
            } else if (stepDist > 0.0022) {
              cur.points.push({ x: sample.x, y: sample.y, t: nowMs })
              // Delicate sparkle particle trail around active nib
              if (sparksRef.current.length < 70 && Math.random() < 0.65) {
                sparksRef.current.push({
                  x: sample.x * w,
                  y: sample.y * h,
                  vx: (Math.random() - 0.5) * 32,
                  vy: -14 - Math.random() * 26,
                  life: 0.45 + Math.random() * 0.35,
                  maxLife: 0.8,
                  size: 1.4 + Math.random() * 1.9,
                  color: preset.glow,
                })
              }
            }
          }
        } else if (effectiveMode === 'erase') {
          const hitIdx = hitTestStroke(strokesRef.current, sample.x, sample.y, 0.036)
          hoveredEraseIdxRef.current = hitIdx
          if (hitIdx >= 0 && nowMs - lastEraseAtRef.current > 180) {
            const copy = strokesRef.current.map((s) => ({
              ...s,
              points: s.points.slice(),
            }))
            undoStackRef.current.push(copy)
            if (undoStackRef.current.length > 40) undoStackRef.current.shift()
            strokesRef.current.splice(hitIdx, 1)
            lastEraseAtRef.current = nowMs
          }
        }
      }

      // ===== Render =====
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      // Apply optional subtle two-hand zoom centered on canvas
      const zoom = zoomRef.current
      if (Math.abs(zoom - 1) > 0.003) {
        ctx.translate(w * 0.5, h * 0.5)
        ctx.scale(zoom, zoom)
        ctx.translate(-w * 0.5, -h * 0.5)
      }

      if (cal.showLines) {
        drawNotebookLines(ctx, w, h)
      }

      // Faint calibration writing-zone frame while hand is searching/calibrating
      if (camActive && !sample.handDetected && isWritingSession) {
        ctx.save()
        ctx.strokeStyle = 'rgba(196, 181, 253, 0.14)'
        ctx.setLineDash([6, 8])
        ctx.lineWidth = 1
        const padX = Math.max(40, w * 0.08)
        const padY = Math.max(108, h * 0.16)
        ctx.strokeRect(padX, padY, w - padX * 2, h - padY * 1.9)
        ctx.restore()
      }

      // Existing strokes
      const strokes = strokesRef.current
      for (let i = 0; i < strokes.length; i++) {
        drawSmoothStroke(
          ctx,
          strokes[i],
          w,
          h,
          i === hoveredEraseIdxRef.current,
        )
      }

      // Active in-progress stroke
      if (activeStrokeRef.current) {
        drawSmoothStroke(ctx, activeStrokeRef.current, w, h, false)
      }

      // Particle sparks around nib
      drawSparks(ctx, sparksRef.current, dt)

      // Reset transform for screen-space cursor
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (sample.handDetected) {
        const cx = sample.x * w
        const cy = sample.y * h
        drawPenCursor(ctx, cx, cy, effectiveMode, preset.color, preset.glow)
      }

      // Throttled HUD status sync (~8 Hz) — zero per-frame React re-renders
      if (nowMs - lastHudSyncRef.current > 120) {
        lastHudSyncRef.current = nowMs
        onHudUpdate({
          mode: effectiveMode,
          cameraActive: camActive,
          handDetected: sample.handDetected,
          isWritingSession,
          strokeCount:
            strokesRef.current.length + (activeStrokeRef.current ? 1 : 0),
          twoHandZoom: zoom,
        })
      }

      rafId = requestAnimationFrame(renderFrame)
    }

    rafId = requestAnimationFrame(renderFrame)
    return () => {
      cancelAnimationFrame(rafId)
      detector.reset()
    }
  }, [calibrationRef, isWritingSessionRef, toolOverrideRef, onHudUpdate])

  return (
    <canvas
      ref={canvasRef}
      className="aura-ink-canvas"
      aria-label="Aura Ink air-writing canvas"
    />
  )
}
