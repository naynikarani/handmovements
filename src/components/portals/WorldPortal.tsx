import { useEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import type { WorldConfig } from '../../data/worlds.ts'
import { useAuraStore } from '../../store/useAuraStore.ts'
import { PortalFrame } from './PortalFrame.tsx'
import { portalLabelBridge } from './portalLabelBridge.ts'
import {
  getPortalFragmentShader,
  PORTAL_DISC_VERTEX_SHADER,
} from './portalShaders.ts'

const PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute float aPhase;
  attribute float aSize;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uHover;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float dist = max(-mvPos.z, 1.0);
    vAlpha = (0.55 + 0.45 * sin(uTime * 1.9 + aPhase)) * (0.78 + uHover * 0.25);
    gl_PointSize = clamp(aSize * uPixelRatio * (52.0 / dist) * (1.0 + uHover * 0.25), 1.4, 15.0);
    gl_Position = projectionMatrix * mvPos;
  }
`

const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float glow = exp(-d * d * 18.0);
    gl_FragColor = vec4(vColor, glow * vAlpha);
  }
`

function seeded(seed: number): () => number {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

const SCRATCH_LABEL_POS = new THREE.Vector3()

interface WorldPortalProps {
  world: WorldConfig
  isCompact: boolean
  baseScale: number
}

export function WorldPortal({ world, isCompact, baseScale }: WorldPortalProps) {
  const rootRef = useRef<THREE.Group>(null)
  const particlesRef = useRef<THREE.Points>(null)
  const isHoveredRef = useRef(false)
  const hoverMixRef = useRef(0)

  const setHoveredWorld = useAuraStore((s) => s.setHoveredWorld)
  const selectWorld = useAuraStore((s) => s.selectWorld)

  const basePos = isCompact ? world.compactPosition : world.position

  const { discMaterial, particleGeo, particleMat, particleMeta } = useMemo(() => {
    const dMat = new THREE.ShaderMaterial({
      vertexShader: PORTAL_DISC_VERTEX_SHADER,
      fragmentShader: getPortalFragmentShader(world.id),
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: world.floatOffset },
        uHover: { value: 0 },
        uPrimary: { value: new THREE.Color(world.palette.primary) },
        uSecondary: { value: new THREE.Color(world.palette.secondary) },
        uAccent: { value: new THREE.Color(world.palette.accent) },
      },
    })

    const rand = seeded(
      world.id.charCodeAt(0) * 1000 + world.id.charCodeAt(1) * 71 + 33,
    )
    const count = world.particleCount
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const phases = new Float32Array(count)
    const sizes = new Float32Array(count)
    const radii = new Float32Array(count)
    const angles = new Float32Array(count)
    const speeds = new Float32Array(count)
    const baseY = new Float32Array(count)

    const cPrimary = new THREE.Color(world.palette.primary)
    const cSecondary = new THREE.Color(world.palette.secondary)
    const cAccent = new THREE.Color(world.palette.accent)

    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2
      const r =
        world.id === 'galaxy'
          ? 0.25 + rand() * 1.18
          : world.id === 'christmas'
            ? 0.15 + rand() * 1.25
            : 0.45 + rand() * 0.96

      const z = (rand() - 0.5) * 0.65
      const y =
        world.id === 'christmas' || world.id === 'emotions' || world.id === 'nature'
          ? (rand() - 0.5) * 2.1
          : Math.sin(a) * r

      positions[i * 3] = Math.cos(a) * r
      positions[i * 3 + 1] =
        world.id === 'christmas' ? y : Math.sin(a) * r * (world.id === 'galaxy' ? 0.95 : 1)
      positions[i * 3 + 2] = z

      const mixRoll = rand()
      const chosen =
        mixRoll < 0.45 ? cPrimary : mixRoll < 0.75 ? cAccent : cSecondary
      colors[i * 3] = chosen.r
      colors[i * 3 + 1] = chosen.g
      colors[i * 3 + 2] = chosen.b

      phases[i] = rand() * Math.PI * 2
      sizes[i] =
        world.id === 'christmas' ? 0.75 + rand() * 1.35 : 0.6 + rand() * 1.25
      radii[i] = r
      angles[i] = a
      speeds[i] = 0.18 + rand() * 0.36
      baseY[i] = positions[i * 3 + 1]
    }

    const pGeo = new THREE.BufferGeometry()
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    pGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3))
    pGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
    pGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))

    const pMat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uHover: { value: 0 },
      },
    })

    return {
      discMaterial: dMat,
      particleGeo: pGeo,
      particleMat: pMat,
      particleMeta: { count, radii, angles, speeds, baseY, phases },
    }
  }, [world])

  useEffect(() => {
    const handleResize = () => {
      particleMat.uniforms.uPixelRatio.value = Math.min(
        window.devicePixelRatio || 1,
        2,
      )
    }
    window.addEventListener('resize', handleResize, { passive: true })
    return () => {
      window.removeEventListener('resize', handleResize)
      portalLabelBridge[world.id].visible = false
      discMaterial.dispose()
      particleGeo.dispose()
      particleMat.dispose()
    }
  }, [discMaterial, particleGeo, particleMat, world.id])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const storeState = useAuraStore.getState()
    const canInteract = storeState.phase === 'universe'

    isHoveredRef.current = canInteract && storeState.hoveredWorld === world.id
    const targetHover = isHoveredRef.current ? 1 : 0
    hoverMixRef.current = THREE.MathUtils.lerp(hoverMixRef.current, targetHover, dt * 5.0)

    discMaterial.uniforms.uTime.value = t + world.floatOffset
    discMaterial.uniforms.uHover.value = hoverMixRef.current
    particleMat.uniforms.uTime.value = t
    particleMat.uniforms.uHover.value = hoverMixRef.current

    if (rootRef.current) {
      // Gentle independent floating
      const bobY = Math.sin(t * world.floatSpeed + world.floatOffset) * 0.16
      const driftX = Math.cos(t * (world.floatSpeed * 0.65) + world.floatOffset) * 0.06
      const introPullBack = storeState.phase === 'intro' ? -0.95 : 0

      rootRef.current.position.x = THREE.MathUtils.lerp(
        rootRef.current.position.x,
        basePos[0] + driftX,
        dt * 3.2,
      )
      rootRef.current.position.y = THREE.MathUtils.lerp(
        rootRef.current.position.y,
        basePos[1] + bobY,
        dt * 3.2,
      )
      rootRef.current.position.z = THREE.MathUtils.lerp(
        rootRef.current.position.z,
        basePos[2] + introPullBack + hoverMixRef.current * 0.35,
        dt * 3.2,
      )

      // Subtle tilt reacting to global mouse & independent sway
      const targetRotY =
        world.rotationY +
        state.pointer.x * (isHoveredRef.current ? 0.2 : 0.08) +
        Math.sin(t * 0.32 + world.floatOffset) * 0.04
      const targetRotX =
        -state.pointer.y * (isHoveredRef.current ? 0.14 : 0.05) +
        Math.cos(t * 0.28 + world.floatOffset) * 0.03

      rootRef.current.rotation.y = THREE.MathUtils.lerp(
        rootRef.current.rotation.y,
        targetRotY,
        dt * 3.5,
      )
      rootRef.current.rotation.x = THREE.MathUtils.lerp(
        rootRef.current.rotation.x,
        targetRotX,
        dt * 3.5,
      )

      const otherHovered =
        canInteract &&
        storeState.hoveredWorld !== null &&
        storeState.hoveredWorld !== world.id
      const introScale = storeState.phase === 'intro' ? 0.86 : 1.0
      const targetScale =
        baseScale *
        introScale *
        (1 + hoverMixRef.current * 0.12 - (otherHovered ? 0.03 : 0))
      const curScale = rootRef.current.scale.x
      rootRef.current.scale.setScalar(
        THREE.MathUtils.lerp(curScale, targetScale, 1 - Math.exp(-4.5 * dt)),
      )

      // Project crisp 2D caption anchor directly below the circular portal frame
      const labelEntry = portalLabelBridge[world.id]
      if (canInteract) {
        SCRATCH_LABEL_POS.set(
          rootRef.current.position.x,
          rootRef.current.position.y - 1.36 * curScale,
          rootRef.current.position.z,
        )
        SCRATCH_LABEL_POS.project(state.camera)
        const inFront = SCRATCH_LABEL_POS.z >= -1 && SCRATCH_LABEL_POS.z <= 1
        labelEntry.x = (SCRATCH_LABEL_POS.x * 0.5 + 0.5) * state.size.width
        labelEntry.y = (-SCRATCH_LABEL_POS.y * 0.5 + 0.5) * state.size.height
        labelEntry.visible = inFront
      } else {
        labelEntry.visible = false
      }
    }

    // Animate each world's signature floating particles calmly
    if (particlesRef.current) {
      const attr = particleGeo.getAttribute('position') as THREE.BufferAttribute
      const arr = attr.array as Float32Array
      const { count, radii, angles, speeds, baseY, phases } = particleMeta
      const speedBoost = 1 + hoverMixRef.current * 0.35

      for (let i = 0; i < count; i++) {
        const idx = i * 3
        const spd = speeds[i] * speedBoost
        if (world.id === 'christmas') {
          // Delicate slow falling snow drifting sideways
          const fall = ((t * spd * 0.38 + phases[i]) % 2.4) - 1.2
          arr[idx] = Math.cos(angles[i]) * radii[i] * 0.92 + Math.sin(t * 0.48 + phases[i]) * 0.1
          arr[idx + 1] = -fall
        } else if (world.id === 'emotions') {
          // Soft rising luminous droplets in sine ribbons
          const rise = ((t * spd * 0.3 + phases[i]) % 2.2) - 1.1
          arr[idx] =
            Math.cos(angles[i] + t * 0.1) * radii[i] * 0.82 +
            Math.sin(t * 0.55 + phases[i]) * 0.08
          arr[idx + 1] = rise
        } else if (world.id === 'nature') {
          // Gently bobbing golden pollen motes
          const a = angles[i] + t * spd * 0.14
          arr[idx] = Math.cos(a) * radii[i]
          arr[idx + 1] = baseY[i] * 0.85 + Math.sin(t * spd * 0.55 + phases[i]) * 0.14
        } else {
          // Galaxy: serene slow orbital swirl
          const a = angles[i] + t * spd * 0.28
          arr[idx] = Math.cos(a) * radii[i]
          arr[idx + 1] = Math.sin(a) * radii[i]
        }
      }
      attr.needsUpdate = true
    }
  })

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (useAuraStore.getState().phase !== 'universe') return
    setHoveredWorld(world.id)
    document.body.style.cursor = 'pointer'
  }

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (useAuraStore.getState().hoveredWorld === world.id) {
      setHoveredWorld(null)
    }
    document.body.style.cursor = 'auto'
  }

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (useAuraStore.getState().phase !== 'universe') return
    document.body.style.cursor = 'auto'
    selectWorld(world.id)
  }

  return (
    <group ref={rootRef} position={basePos} rotation={[0, world.rotationY, 0]}>
      {/* Invisible expanded hit sphere for forgiving, crisp interaction */}
      <mesh
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        <circleGeometry args={[1.18, 40]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Living procedural portal interior */}
      <mesh material={discMaterial} position={[0, 0, -0.01]}>
        <circleGeometry args={[0.99, 64]} />
      </mesh>

      {/* Sculpted metallic/light circular frame */}
      <PortalFrame world={world} isHoveredRef={isHoveredRef} />

      {/* World-specific particle aura */}
      <points
        ref={particlesRef}
        geometry={particleGeo}
        material={particleMat}
        frustumCulled={false}
      />
    </group>
  )
}
