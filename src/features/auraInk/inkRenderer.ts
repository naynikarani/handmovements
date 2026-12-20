import {
  INK_COLORS,
  type InkPenMode,
  type InkPoint,
  type InkStroke,
} from './inkTypes.ts'

export interface InkSpark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
  color: string
}

/**
 * Draws a subtle ruled midnight-parchment notebook surface directly on the
 * canvas so handwriting stays effortlessly readable and grounded.
 */
export function drawNotebookLines(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  const padX = Math.max(40, width * 0.08)
  const topY = Math.max(108, height * 0.16)
  const bottomY = height - Math.max(92, height * 0.14)
  const spacing = Math.max(44, Math.min(62, height * 0.072))

  ctx.save()
  // Soft left margin hairline
  ctx.strokeStyle = 'rgba(196, 181, 253, 0.09)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(padX, topY - 12)
  ctx.lineTo(padX, bottomY)
  ctx.stroke()

  // Horizontal ruled ink guides
  ctx.strokeStyle = 'rgba(244, 239, 230, 0.065)'
  ctx.lineWidth = 1
  for (let y = topY; y <= bottomY; y += spacing) {
    ctx.beginPath()
    ctx.moveTo(padX, Math.round(y) + 0.5)
    ctx.lineTo(width - padX, Math.round(y) + 0.5)
    ctx.stroke()
  }
  ctx.restore()
}

/**
 * Renders a single stroke using smooth quadratic midpoint interpolation and
 * a crisp 3-pass glow so handwriting looks luminous WITHOUT becoming blurry.
 */
export function drawSmoothStroke(
  ctx: CanvasRenderingContext2D,
  stroke: InkStroke,
  width: number,
  height: number,
  highlightErase = false,
): void {
  const pts = stroke.points
  if (pts.length === 0) return

  const matchedPreset =
    INK_COLORS.find((c) => c.color === stroke.color) ?? INK_COLORS[0]
  const strokeColor = highlightErase ? '#fda4af' : stroke.color
  const glowColor = highlightErase ? '#f43f5e' : matchedPreset.glow

  const buildPath = () => {
    ctx.beginPath()
    const x0 = pts[0].x * width
    const y0 = pts[0].y * height
    if (pts.length === 1) {
      ctx.arc(x0, y0, stroke.width * 0.55, 0, Math.PI * 2)
      return
    }
    ctx.moveTo(x0, y0)
    if (pts.length === 2) {
      ctx.lineTo(pts[1].x * width, pts[1].y * height)
      return
    }
    for (let i = 1; i < pts.length - 1; i++) {
      const xc = ((pts[i].x + pts[i + 1].x) * 0.5) * width
      const yc = ((pts[i].y + pts[i + 1].y) * 0.5) * height
      ctx.quadraticCurveTo(pts[i].x * width, pts[i].y * height, xc, yc)
    }
    const last = pts[pts.length - 1]
    ctx.lineTo(last.x * width, last.y * height)
  }

  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (pts.length === 1) {
    ctx.fillStyle = strokeColor
    ctx.shadowColor = glowColor
    ctx.shadowBlur = 10
    buildPath()
    ctx.fill()
    ctx.restore()
    return
  }

  // Pass 1: Delicate outer cosmic halo (kept tight so letters stay sharp)
  ctx.strokeStyle = glowColor
  ctx.globalAlpha = highlightErase ? 0.35 : 0.16
  ctx.lineWidth = stroke.width * 3.0
  buildPath()
  ctx.stroke()

  // Pass 2: Main glowing ink body
  ctx.strokeStyle = strokeColor
  ctx.globalAlpha = highlightErase ? 0.85 : 0.88
  ctx.lineWidth = stroke.width * 1.25
  buildPath()
  ctx.stroke()

  // Pass 3: Crisp luminous filament core for effortless legibility
  ctx.strokeStyle = highlightErase ? '#ffe4e6' : '#fffdf9'
  ctx.globalAlpha = highlightErase ? 0.9 : 0.94
  ctx.lineWidth = Math.max(1.1, stroke.width * 0.52)
  buildPath()
  ctx.stroke()

  ctx.restore()
}

export function drawSparks(
  ctx: CanvasRenderingContext2D,
  sparks: InkSpark[],
  dt: number,
): void {
  if (sparks.length === 0) return
  ctx.save()
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i]
    s.life -= dt
    if (s.life <= 0) {
      sparks.splice(i, 1)
      continue
    }
    s.x += s.vx * dt
    s.y += s.vy * dt
    const ratio = s.life / s.maxLife
    ctx.globalAlpha = ratio * 0.72
    ctx.fillStyle = s.color
    ctx.beginPath()
    ctx.arc(s.x, s.y, s.size * ratio, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

export function drawPenCursor(
  ctx: CanvasRenderingContext2D,
  xPx: number,
  yPx: number,
  mode: InkPenMode,
  inkColor: string,
  inkGlow: string,
): void {
  ctx.save()
  if (mode === 'erase') {
    ctx.strokeStyle = 'rgba(253, 164, 175, 0.9)'
    ctx.fillStyle = 'rgba(244, 63, 94, 0.14)'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.arc(xPx, yPx, 19, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
    return
  }

  if (mode === 'pause') {
    ctx.strokeStyle = 'rgba(226, 218, 248, 0.52)'
    ctx.setLineDash([4, 4])
    ctx.lineWidth = 1.25
    ctx.beginPath()
    ctx.arc(xPx, yPx, 13, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
    return
  }

  if (mode === 'draw') {
    // Active glowing quill nib
    const grad = ctx.createRadialGradient(xPx, yPx, 1, xPx, yPx, 20)
    grad.addColorStop(0, inkColor)
    grad.addColorStop(0.35, inkGlow)
    grad.addColorStop(1, 'rgba(139, 92, 246, 0)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(xPx, yPx, 20, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = '#fffdf9'
    ctx.beginPath()
    ctx.arc(xPx, yPx, 3.6, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    return
  }

  // Lifted pen cursor (subtle guiding ring)
  ctx.strokeStyle = 'rgba(244, 239, 230, 0.52)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.arc(xPx, yPx, 9, 0, Math.PI * 2)
  ctx.stroke()

  ctx.fillStyle = inkColor
  ctx.globalAlpha = 0.72
  ctx.beginPath()
  ctx.arc(xPx, yPx, 2.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/**
 * Returns the index of the first stroke within eraser radius (normalized coords).
 */
export function hitTestStroke(
  strokes: readonly InkStroke[],
  px: number,
  py: number,
  radiusNorm = 0.032,
): number {
  const rSq = radiusNorm * radiusNorm
  for (let s = strokes.length - 1; s >= 0; s--) {
    const pts: readonly InkPoint[] = strokes[s].points
    for (let i = 0; i < pts.length; i++) {
      const dx = pts[i].x - px
      const dy = pts[i].y - py
      if (dx * dx + dy * dy <= rSq) {
        return s
      }
    }
  }
  return -1
}
