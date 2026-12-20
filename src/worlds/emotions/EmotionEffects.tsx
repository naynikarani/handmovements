import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import {
  EMOTION_CONFIGS,
  type EmotionMode,
} from './emotionsGestures.ts'

const PARTICLE_VERT = /* glsl */ `
  attribute vec3 aHeartPos;
  attribute vec3 aJoyPos;
  attribute float aPhase;
  attribute float aSize;

  uniform float uTime;
  uniform float uHeartMix;
  uniform float uJoyMix;
  uniform float uHopeMix;
  uniform float uSpeed;
  uniform float uPixelRatio;

  varying float vPhase;
  varying float vMix;

  void main() {
    vPhase = aPhase;

    // Dreamy ambient swirl base
    float angle = uTime * 0.14 * uSpeed + aPhase;
    vec3 ambientPos = position;
    ambientPos.x += sin(angle) * 0.65;
    ambientPos.y += cos(angle * 0.8 + aPhase) * 0.45 + uHopeMix * (mod(uTime * 0.65 + aPhase, 6.0) - 2.0) * 0.35;
    ambientPos.z += sin(angle * 0.6 - aPhase) * 0.42;

    // Gentle heart-beat pulse when Love heart is formed
    float beat = 1.0 + sin(uTime * 3.1) * 0.045 + sin(uTime * 6.2) * 0.018;
    vec3 heart = aHeartPos * beat;

    vec3 pos = mix(ambientPos, aJoyPos + ambientPos * 0.25, uJoyMix * 0.7);
    pos = mix(pos, heart, uHeartMix);

    vMix = max(uHeartMix, uJoyMix);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(-mvPos.z, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (96.0 / dist) * (1.0 + uJoyMix * 0.35), 1.6, 18.0);
    gl_Position = projectionMatrix * mvPos;
  }
`

const PARTICLE_FRAG = /* glsl */ `
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform vec3 uAccent;
  varying float vPhase;
  varying float vMix;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float glow = exp(-d * d * 18.0);
    float tint = 0.5 + 0.5 * sin(vPhase * 2.1);
    vec3 col = mix(uPrimary, uSecondary, tint);
    col = mix(col, uAccent, glow * (0.45 + vMix * 0.35));
    gl_FragColor = vec4(col, glow * (0.68 + vMix * 0.3));
  }
`

const SILK_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    p.z += sin(p.x * 0.9 + uTime * uSpeed * 1.1) * 0.55;
    p.y += cos(p.x * 0.65 - uTime * uSpeed * 0.8) * 0.32;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`

const SILK_FRAG = /* glsl */ `
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  varying vec2 vUv;
  void main() {
    float edgeY = sin(vUv.y * 3.14159265);
    float edgeX = smoothstep(0.0, 0.25, vUv.x) * (1.0 - smoothstep(0.75, 1.0, vUv.x));
    vec3 col = mix(uPrimary, uSecondary, vUv.x);
    gl_FragColor = vec4(col, edgeY * edgeY * edgeX * 0.24);
  }
`

const SUN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const SUN_FRAG = /* glsl */ `
  uniform float uOpacity;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    float d = length((vUv - 0.5) * 2.0);
    float core = exp(-d * d * 8.5);
    float corona = exp(-d * d * 2.6) * 0.55;
    float mask = 1.0 - smoothstep(0.65, 1.0, d);
    vec3 col = mix(uColor, vec3(1.0, 0.97, 0.9), core * 0.72);
    gl_FragColor = vec4(col, (core + corona) * mask * uOpacity);
  }
`

function seeded(seed: number): () => number {
  let s = seed % 2147483647
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

interface EmotionEffectsProps {
  modeRef: { current: EmotionMode }
}

export function EmotionEffects({ modeRef }: EmotionEffectsProps) {
  const rainRef = useRef<THREE.Points>(null)
  const sunMeshRef = useRef<THREE.Mesh>(null)
  const stateRef = useRef({
    heartMix: 0,
    joyMix: 0,
    hopeMix: 0,
    rainMix: 0,
    speed: 0.55,
    sunY: -2.4,
    sunOpacity: 0.14,
  })
  const colPrimary = useMemo(() => new THREE.Color('#f9a8d4'), [])
  const colSecondary = useMemo(() => new THREE.Color('#c4b5fd'), [])
  const colAccent = useMemo(() => new THREE.Color('#fde68a'), [])
  const tgtPrimary = useMemo(() => new THREE.Color('#f9a8d4'), [])
  const tgtSecondary = useMemo(() => new THREE.Color('#c4b5fd'), [])
  const tgtAccent = useMemo(() => new THREE.Color('#fde68a'), [])

  const {
    particleGeo,
    particleMat,
    rainGeo,
    rainMat,
    silkMat1,
    silkMat2,
    sunMat,
  } = useMemo(() => {
    const count = 2400
    const rand = seeded(77123)
    const positions = new Float32Array(count * 3)
    const heartPos = new Float32Array(count * 3)
    const joyPos = new Float32Array(count * 3)
    const phases = new Float32Array(count)
    const sizes = new Float32Array(count)

    for (let i = 0; i < count; i++) {
      // Soft ethereal sphere cloud
      const theta = rand() * Math.PI * 2
      const phi = Math.acos(2 * rand() - 1)
      const r = 1.6 + Math.pow(rand(), 0.7) * 5.2
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      positions[i * 3 + 1] = r * Math.cos(phi) * 0.72
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 1.5

      // 3D parametric glowing heart target (LOVE gesture)
      const ht = rand() * Math.PI * 2
      const shell = 0.78 + rand() * 0.28
      const hx = 16 * Math.pow(Math.sin(ht), 3)
      const hy =
        13 * Math.cos(ht) -
        5 * Math.cos(2 * ht) -
        2 * Math.cos(3 * ht) -
        Math.cos(4 * ht)
      const hz = (rand() - 0.5) * 4.2 * (1 - Math.abs(Math.cos(ht)) * 0.5)
      heartPos[i * 3] = (hx / 6.2) * shell
      heartPos[i * 3 + 1] = (hy / 6.2) * shell + 0.15
      heartPos[i * 3 + 2] = (hz / 6.2) * shell

      // Expansive radiant burst target (JOY gesture)
      const jr = 2.6 + rand() * 6.4
      joyPos[i * 3] = jr * Math.sin(phi) * Math.cos(theta)
      joyPos[i * 3 + 1] = jr * Math.cos(phi) * 0.85
      joyPos[i * 3 + 2] = jr * Math.sin(phi) * Math.sin(theta) - 1.0

      phases[i] = rand() * Math.PI * 2
      sizes[i] = 0.85 + rand() * 1.95
    }

    const pGeo = new THREE.BufferGeometry()
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    pGeo.setAttribute('aHeartPos', new THREE.BufferAttribute(heartPos, 3))
    pGeo.setAttribute('aJoyPos', new THREE.BufferAttribute(joyPos, 3))
    pGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
    pGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))

    const pMat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uHeartMix: { value: 0 },
        uJoyMix: { value: 0 },
        uHopeMix: { value: 0 },
        uSpeed: { value: 0.55 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uPrimary: { value: new THREE.Color('#f9a8d4') },
        uSecondary: { value: new THREE.Color('#c4b5fd') },
        uAccent: { value: new THREE.Color('#fde68a') },
      },
    })

    // Soft blue rain for SADNESS mode
    const rainCount = 850
    const rPos = new Float32Array(rainCount * 3)
    for (let i = 0; i < rainCount; i++) {
      rPos[i * 3] = (rand() - 0.5) * 18
      rPos[i * 3 + 1] = (rand() - 0.5) * 12
      rPos[i * 3 + 2] = (rand() - 0.5) * 10 - 1.5
    }
    const rGeo = new THREE.BufferGeometry()
    rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3))
    const rMat = new THREE.PointsMaterial({
      color: '#93c5fd',
      size: 0.08,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })

    const sMat1 = new THREE.ShaderMaterial({
      vertexShader: SILK_VERT,
      fragmentShader: SILK_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uSpeed: { value: 0.55 },
        uPrimary: { value: new THREE.Color('#f9a8d4') },
        uSecondary: { value: new THREE.Color('#c4b5fd') },
      },
    })

    const sMat2 = new THREE.ShaderMaterial({
      vertexShader: SILK_VERT,
      fragmentShader: SILK_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 6 },
        uSpeed: { value: 0.45 },
        uPrimary: { value: new THREE.Color('#93c5fd') },
        uSecondary: { value: new THREE.Color('#f9a8d4') },
      },
    })

    const suMat = new THREE.ShaderMaterial({
      vertexShader: SUN_VERT,
      fragmentShader: SUN_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: {
        uOpacity: { value: 0.14 },
        uColor: { value: new THREE.Color('#fcd34d') },
      },
    })

    return {
      particleGeo: pGeo,
      particleMat: pMat,
      rainGeo: rGeo,
      rainMat: rMat,
      silkMat1: sMat1,
      silkMat2: sMat2,
      sunMat: suMat,
    }
  }, [])

  useEffect(() => {
    return () => {
      particleGeo.dispose()
      particleMat.dispose()
      rainGeo.dispose()
      rainMat.dispose()
      silkMat1.dispose()
      silkMat2.dispose()
      sunMat.dispose()
    }
  }, [particleGeo, particleMat, rainGeo, rainMat, silkMat1, silkMat2, sunMat])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const cfg = EMOTION_CONFIGS[modeRef.current]
    const st = stateRef.current

    const damp = 1 - Math.exp(-2.2 * dt)
    st.heartMix = THREE.MathUtils.lerp(st.heartMix, cfg.heartMix, damp)
    st.joyMix = THREE.MathUtils.lerp(st.joyMix, cfg.joyBurst, damp)
    st.hopeMix = THREE.MathUtils.lerp(
      st.hopeMix,
      modeRef.current === 'hope' ? 1 : 0,
      damp,
    )
    st.rainMix = THREE.MathUtils.lerp(st.rainMix, cfg.rainIntensity, damp)
    st.speed = THREE.MathUtils.lerp(st.speed, cfg.motionSpeed, damp)
    st.sunY = THREE.MathUtils.lerp(st.sunY, cfg.sunY, damp * 0.7)
    st.sunOpacity = THREE.MathUtils.lerp(st.sunOpacity, cfg.sunOpacity, damp * 0.75)

    tgtPrimary.set(cfg.primary)
    tgtSecondary.set(cfg.secondary)
    tgtAccent.set(cfg.accent)
    colPrimary.lerp(tgtPrimary, damp)
    colSecondary.lerp(tgtSecondary, damp)
    colAccent.lerp(tgtAccent, damp)

    particleMat.uniforms.uTime.value = t
    particleMat.uniforms.uHeartMix.value = st.heartMix
    particleMat.uniforms.uJoyMix.value = st.joyMix
    particleMat.uniforms.uHopeMix.value = st.hopeMix
    particleMat.uniforms.uSpeed.value = st.speed
    particleMat.uniforms.uPrimary.value.copy(colPrimary)
    particleMat.uniforms.uSecondary.value.copy(colSecondary)
    particleMat.uniforms.uAccent.value.copy(colAccent)

    silkMat1.uniforms.uTime.value = t
    silkMat1.uniforms.uSpeed.value = st.speed
    silkMat1.uniforms.uPrimary.value.copy(colPrimary)
    silkMat1.uniforms.uSecondary.value.copy(colSecondary)

    silkMat2.uniforms.uTime.value = t + 4
    silkMat2.uniforms.uSpeed.value = st.speed * 0.85
    silkMat2.uniforms.uPrimary.value.copy(colSecondary)
    silkMat2.uniforms.uSecondary.value.copy(colAccent)

    sunMat.uniforms.uOpacity.value = st.sunOpacity
    sunMat.uniforms.uColor.value.copy(colPrimary)

    if (sunMeshRef.current) {
      sunMeshRef.current.position.y = st.sunY
    }

    // Gentle blue rain descent during SADNESS mode
    rainMat.opacity = st.rainMix * 0.68
    if (rainRef.current && st.rainMix > 0.02) {
      const attr = rainGeo.getAttribute('position') as THREE.BufferAttribute
      const arr = attr.array as Float32Array
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= dt * (4.2 + (i % 5) * 0.55)
        arr[i] += Math.sin(t * 0.5 + i) * dt * 0.15
        if (arr[i + 1] < -6) {
          arr[i + 1] = 6
        }
      }
      attr.needsUpdate = true
    }
  })

  return (
    <group>
      {/* Rising sunrise corona for HOPE */}
      <mesh ref={sunMeshRef} position={[0, -2.4, -7.2]} material={sunMat}>
        <planeGeometry args={[12.5, 12.5]} />
      </mesh>

      {/* Flowing translucent aurora silk ribbons */}
      <mesh position={[0, 0.8, -4.6]} rotation={[0.18, 0, -0.14]} material={silkMat1}>
        <planeGeometry args={[19, 3.6, 48, 8]} />
      </mesh>
      <mesh position={[0, -1.1, -3.8]} rotation={[-0.2, 0.1, 0.16]} material={silkMat2}>
        <planeGeometry args={[17, 2.8, 48, 8]} />
      </mesh>

      {/* Morphable 2,400-particle emotional sculpture (includes beating 3D heart) */}
      <points geometry={particleGeo} material={particleMat} frustumCulled={false} />

      {/* Soft blue rain particles for Sadness */}
      <points ref={rainRef} geometry={rainGeo} material={rainMat} frustumCulled={false} />
    </group>
  )
}
