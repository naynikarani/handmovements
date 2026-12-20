import { useThree } from '@react-three/fiber'

export interface ResponsiveMetrics {
  /** True on portrait / narrow viewports */
  isCompact: boolean
  /** Scale factor applied to portal frames */
  portalScale: number
  /** Resting camera Z during the opening intro screen */
  introCameraZ: number
  /** Resting camera Z in the central four-portal universe */
  universeCameraZ: number
}

/**
 * Computes responsive 3D staging metrics derived from R3F viewport size.
 */
export function useResponsiveLayout(): ResponsiveMetrics {
  const aspect = useThree((state) => state.size.width / Math.max(state.size.height, 1))

  if (aspect < 0.78) {
    return {
      isCompact: true,
      portalScale: 0.7,
      introCameraZ: 15.6,
      universeCameraZ: 13.8,
    }
  }

  if (aspect < 1.15) {
    return {
      isCompact: true,
      portalScale: 0.82,
      introCameraZ: 14.2,
      universeCameraZ: 12.2,
    }
  }

  if (aspect < 1.45) {
    return {
      isCompact: false,
      portalScale: 0.9,
      introCameraZ: 14.0,
      universeCameraZ: 12.0,
    }
  }

  return {
    isCompact: false,
    portalScale: 0.98,
    introCameraZ: 13.6,
    universeCameraZ: 11.2,
  }
}
