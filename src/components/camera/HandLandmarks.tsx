import { useEffect, useRef, type RefObject } from 'react'
import { HandLandmarker } from '../../engine/handTracking.ts'
import type { HandLandmarkFrame } from '../../engine/gestureTypes.ts'

interface HandLandmarksProps {
  frameRef: RefObject<HandLandmarkFrame | null>
  visible: boolean
}

const FINGERTIP_INDICES = new Set([4, 8, 12, 16, 20])

/**
 * Renders the mirrored 21-point hand skeleton onto a lightweight 2D canvas
 * directly from the shared ref so landmark visualization stays silky smooth
 * without triggering React re-renders.
 */
export function HandLandmarks({ frameRef, visible }: HandLandmarksProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let rafId = 0

    const draw = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const targetW = Math.max(1, Math.round(rect.width * dpr))
      const targetH = Math.max(1, Math.round(rect.height * dpr))

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW
        canvas.height = targetH
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, rect.width, rect.height)

      const frame = frameRef.current
      if (visible && frame && frame.hands.length > 0) {
        const w = rect.width
        const h = rect.height
        const connections = HandLandmarker.HAND_CONNECTIONS

        for (let hi = 0; hi < frame.hands.length; hi++) {
          const hand = frame.hands[hi]
          const lm = hand.landmarks
          const isLeft = hand.handedness === 'Left'
          const boneColor = isLeft
            ? 'rgba(186, 230, 253, 0.72)'
            : 'rgba(196, 181, 253, 0.78)'
          const glowColor = isLeft ? '#7dd3fc' : '#a78bfa'

          // Connecting skeleton filaments (mirrored X to match video preview)
          ctx.save()
          ctx.strokeStyle = boneColor
          ctx.lineWidth = 1.35
          ctx.shadowColor = glowColor
          ctx.shadowBlur = 7
          ctx.beginPath()
          for (let ci = 0; ci < connections.length; ci++) {
            const conn = connections[ci]
            const a = lm[conn.start]
            const b = lm[conn.end]
            if (!a || !b) continue
            ctx.moveTo((1 - a.x) * w, a.y * h)
            ctx.lineTo((1 - b.x) * w, b.y * h)
          }
          ctx.stroke()
          ctx.restore()

          // 21 landmark nodes (brighter pearl tips on fingertips)
          for (let li = 0; li < lm.length; li++) {
            const p = lm[li]
            const x = (1 - p.x) * w
            const y = p.y * h
            const isTip = FINGERTIP_INDICES.has(li)
            ctx.beginPath()
            ctx.arc(x, y, isTip ? 2.8 : 1.7, 0, Math.PI * 2)
            ctx.fillStyle = isTip ? '#fffaf2' : boneColor
            ctx.fill()
          }

          // Subtle handedness glyph near wrist
          const wrist = lm[0]
          if (wrist && hand.handedness !== 'Unknown') {
            ctx.font = '300 9px Inter, sans-serif'
            ctx.textAlign = 'center'
            ctx.fillStyle = 'rgba(244, 239, 230, 0.85)'
            ctx.fillText(
              hand.handedness === 'Left' ? 'L' : 'R',
              (1 - wrist.x) * w,
              Math.min(h - 6, wrist.y * h + 13),
            )
          }
        }
      }

      rafId = requestAnimationFrame(draw)
    }

    rafId = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(rafId)
    }
  }, [frameRef, visible])

  return (
    <canvas
      ref={canvasRef}
      className="aura-cam-landmarks"
      aria-hidden="true"
    />
  )
}
