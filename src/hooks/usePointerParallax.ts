import { useEffect, useRef } from 'react'

export interface PointerState {
  /** Normalized device coordinate x in [-1, 1] */
  x: number
  /** Normalized device coordinate y in [-1, 1] */
  y: number
}

/**
 * Tracks normalized pointer coordinates in a mutable ref so Three.js
 * useFrame loops can consume smooth parallax without triggering React re-renders.
 */
export function usePointerParallax() {
  const pointerRef = useRef<PointerState>({ x: 0, y: 0 })

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const width = window.innerWidth || 1
      const height = window.innerHeight || 1
      pointerRef.current.x = (event.clientX / width) * 2 - 1
      pointerRef.current.y = -(event.clientY / height) * 2 + 1
    }

    const handlePointerLeave = () => {
      pointerRef.current.x = 0
      pointerRef.current.y = 0
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    document.addEventListener('pointerleave', handlePointerLeave)

    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      document.removeEventListener('pointerleave', handlePointerLeave)
    }
  }, [])

  return pointerRef
}
