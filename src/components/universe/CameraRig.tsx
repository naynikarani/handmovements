import { useEffect, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import gsap from 'gsap'
import * as THREE from 'three'
import { WORLDS } from '../../data/worlds.ts'
import type { PointerState } from '../../hooks/usePointerParallax.ts'
import { useResponsiveLayout } from '../../hooks/useResponsiveLayout.ts'
import { useAuraStore } from '../../store/useAuraStore.ts'

interface CameraRigProps {
  pointerRef: RefObject<PointerState>
}

export function CameraRig({ pointerRef }: CameraRigProps) {
  const { camera } = useThree()
  const { isCompact, introCameraZ, universeCameraZ } = useResponsiveLayout()

  const phase = useAuraStore((s) => s.phase)
  const activeWorld = useAuraStore((s) => s.activeWorld)
  const completeWorldTransition = useAuraStore((s) => s.completeWorldTransition)
  const completeExitToUniverse = useAuraStore((s) => s.completeExitToUniverse)

  const basePosRef = useRef(new THREE.Vector3(0, 0.72, introCameraZ))
  const lookTargetRef = useRef(new THREE.Vector3(0, 0.1, 0))
  const currentLookRef = useRef(new THREE.Vector3(0, 0.1, 0))
  const tweenRef = useRef<gsap.core.Tween | null>(null)
  const lookTweenRef = useRef<gsap.core.Tween | null>(null)

  // Keep camera framed cleanly on initial mount and viewport resizes
  useEffect(() => {
    if (phase === 'intro') {
      basePosRef.current.set(0, 0.72, introCameraZ)
      lookTargetRef.current.set(0, 0.12, 0)
    } else if (phase === 'universe') {
      basePosRef.current.set(0, 0.18, universeCameraZ)
      lookTargetRef.current.set(0, 0.02, 0)
    }
  }, [introCameraZ, universeCameraZ, phase])

  useEffect(() => {
    tweenRef.current?.kill()
    lookTweenRef.current?.kill()

    if (phase === 'intro') {
      tweenRef.current = gsap.to(basePosRef.current, {
        x: 0,
        y: 0.72,
        z: introCameraZ,
        duration: 1.8,
        ease: 'power3.inOut',
      })
      lookTweenRef.current = gsap.to(lookTargetRef.current, {
        x: 0,
        y: 0.12,
        z: 0,
        duration: 1.8,
        ease: 'power3.inOut',
      })
      return
    }

    if (phase === 'universe') {
      tweenRef.current = gsap.to(basePosRef.current, {
        x: 0,
        y: 0.18,
        z: universeCameraZ,
        duration: 1.9,
        ease: 'power3.inOut',
      })
      lookTweenRef.current = gsap.to(lookTargetRef.current, {
        x: 0,
        y: 0.02,
        z: 0,
        duration: 1.9,
        ease: 'power3.inOut',
      })
      return
    }

    if (phase === 'transitioning' && activeWorld) {
      const world = WORLDS[activeWorld]
      const pos = isCompact ? world.compactPosition : world.position
      tweenRef.current = gsap.to(basePosRef.current, {
        x: pos[0],
        y: pos[1],
        z: pos[2] + 0.95,
        duration: 1.45,
        ease: 'power3.inOut',
        onComplete: () => {
          completeWorldTransition()
        },
      })
      lookTweenRef.current = gsap.to(lookTargetRef.current, {
        x: pos[0],
        y: pos[1],
        z: pos[2] - 2.2,
        duration: 1.45,
        ease: 'power3.inOut',
      })
      return
    }

    if (phase === 'transitioning' && !activeWorld) {
      tweenRef.current = gsap.to(basePosRef.current, {
        x: 0,
        y: 0.18,
        z: universeCameraZ,
        duration: 0.85,
        ease: 'power3.out',
        onComplete: () => {
          completeExitToUniverse()
        },
      })
      lookTweenRef.current = gsap.to(lookTargetRef.current, {
        x: 0,
        y: 0.02,
        z: 0,
        duration: 0.85,
        ease: 'power3.out',
      })
    }

    return () => {
      tweenRef.current?.kill()
      lookTweenRef.current?.kill()
    }
  }, [
    phase,
    activeWorld,
    isCompact,
    introCameraZ,
    universeCameraZ,
    completeWorldTransition,
    completeExitToUniverse,
  ])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const currentPhase = useAuraStore.getState().phase

    const parallaxAmp =
      currentPhase === 'intro' ? 0.55 : currentPhase === 'universe' ? 0.85 : 0.12

    const driftX = Math.sin(t * 0.22) * 0.12
    const driftY = Math.cos(t * 0.17) * 0.09

    const desiredX =
      basePosRef.current.x + pointerRef.current.x * parallaxAmp + driftX
    const desiredY =
      basePosRef.current.y + pointerRef.current.y * (parallaxAmp * 0.55) + driftY
    const desiredZ = basePosRef.current.z

    const damp = 1 - Math.exp(-3.4 * dt)
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, desiredX, damp)
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, desiredY, damp)
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, desiredZ, damp)

    currentLookRef.current.lerp(lookTargetRef.current, damp)
    camera.lookAt(currentLookRef.current)
  })

  return null
}
