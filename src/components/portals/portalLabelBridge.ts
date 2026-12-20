import type { WorldId } from '../../data/worlds.ts'

export interface ProjectedPortalLabel {
  x: number
  y: number
  visible: boolean
}

/**
 * Zero-re-render bridge storing projected 2D viewport coordinates for each of
 * the four portal captions, updated from R3F useFrame and consumed by
 * PortalLabelOverlay inside .aura-ui-layer (cleanly above vignette & grain).
 */
export const portalLabelBridge: Record<WorldId, ProjectedPortalLabel> = {
  galaxy: { x: 0, y: 0, visible: false },
  emotions: { x: 0, y: 0, visible: false },
  nature: { x: 0, y: 0, visible: false },
  christmas: { x: 0, y: 0, visible: false },
}

export function resetPortalLabels(): void {
  portalLabelBridge.galaxy.visible = false
  portalLabelBridge.emotions.visible = false
  portalLabelBridge.nature.visible = false
  portalLabelBridge.christmas.visible = false
}
