import type { GestureEventPayload, GestureType } from './gestureTypes.ts'

export type GestureListener = (event: GestureEventPayload) => void

/**
 * Lightweight typed event emitter for gesture recognition events.
 * Allows future 3D worlds and interactions to subscribe without coupling
 * to React component renders.
 */
export class GestureEventBus {
  private listeners = new Set<GestureListener>()
  private gestureListeners = new Map<
    Exclude<GestureType, 'NONE'>,
    Set<GestureListener>
  >()

  subscribe(listener: GestureListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  on(gesture: Exclude<GestureType, 'NONE'>, listener: GestureListener): () => void {
    let set = this.gestureListeners.get(gesture)
    if (!set) {
      set = new Set()
      this.gestureListeners.set(gesture, set)
    }
    set.add(listener)
    return () => {
      set?.delete(listener)
    }
  }

  emit(payload: GestureEventPayload): void {
    this.listeners.forEach((listener) => listener(payload))
    const specific = this.gestureListeners.get(payload.gesture)
    if (specific) {
      specific.forEach((listener) => listener(payload))
    }
  }

  clear(): void {
    this.listeners.clear()
    this.gestureListeners.clear()
  }
}

export const gestureEventBus = new GestureEventBus()
