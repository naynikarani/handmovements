import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const NEBULA_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`

const NEBULA_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);

    return mix(
      mix(
        mix(hash(i + vec3(0, 0, 0)), hash(i + vec3(1, 0, 0)), f.x),
        mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x),
        f.y
      ),
      mix(
        mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x),
        mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x),
        f.y
      ),
      f.z
    );
  }

  float fbm(vec3 p) {
    float value = 0.0;
    float amp = 0.52;
    for (int i = 0; i < 4; i++) {
      value += amp * noise(p);
      p = p * 2.03 + vec3(1.7, 9.2, 4.3);
      amp *= 0.5;
    }
    return value;
  }

  void main() {
    vec3 d = normalize(vWorldDir);
    float t = uTime * 0.022;

    // Deep midnight navy & violet sky gradient
    vec3 abyss = vec3(0.012, 0.016, 0.047);
    vec3 midnight = vec3(0.036, 0.048, 0.145);
    vec3 violet = vec3(0.145, 0.068, 0.285);
    vec3 indigoGlow = vec3(0.16, 0.11, 0.38);
    vec3 blushMist = vec3(0.28, 0.10, 0.26);

    float vertical = smoothstep(-0.65, 0.72, d.y);
    vec3 col = mix(abyss, midnight, vertical * 0.78);

    // Subtle volumetric cosmic cloud layers
    vec3 q = d * 2.6 + vec3(t * 0.7, -t * 0.3, t * 0.5);
    float n1 = fbm(q);
    float n2 = fbm(q * 1.45 - vec3(n1 * 1.15, t * 0.4, -t * 0.35));

    // Diagonal galactic veil behind the portals
    float bandDist = (d.y + d.x * 0.26 + 0.08) * 2.6;
    float band = exp(-(bandDist * bandDist));
    float forwardFocus = 1.0 - smoothstep(-0.95, 0.6, d.z);

    float nebulaViolet = smoothstep(0.36, 0.78, n2) * (0.45 + 0.55 * band);
    float nebulaIndigo = smoothstep(0.32, 0.72, n1) * (0.4 + 0.6 * forwardFocus);
    float nebulaRose = smoothstep(0.54, 0.88, n1 * n2 * 1.55) * band * forwardFocus;

    col += violet * nebulaViolet * 0.88;
    col += indigoGlow * nebulaIndigo * 0.42;
    col += blushMist * nebulaRose * 0.45;

    // Very soft luminous horizon bloom directly behind the celestial core
    float coreBacklight = pow(max(0.0, dot(d, normalize(vec3(0.0, 0.04, -1.0)))), 5.0);
    col += vec3(0.18, 0.11, 0.36) * coreBacklight * 0.48;

    gl_FragColor = vec4(col, 1.0);
  }
`

const DUST_VERTEX_SHADER = /* glsl */ `
  attribute float aPhase;
  attribute float aSize;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    vec3 pos = position;
    pos.y += sin(uTime * 0.24 + aPhase) * 0.55;
    pos.x += cos(uTime * 0.18 + aPhase * 1.3) * 0.38;
    pos.z += sin(uTime * 0.14 + aPhase * 0.7) * 0.3;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(-mvPos.z, 1.5);
    vAlpha = (0.28 + 0.24 * sin(uTime * 0.65 + aPhase * 2.1)) * (1.0 - smoothstep(5.0, 26.0, dist));

    gl_PointSize = clamp(aSize * uPixelRatio * (110.0 / dist), 1.5, 22.0);
    gl_Position = projectionMatrix * mvPos;
  }
`

const DUST_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float glow = pow(max(0.0, 1.0 - d * 2.0), 2.4);
    gl_FragColor = vec4(vColor, glow * vAlpha);
  }
`

export function CosmicAtmosphere() {
  const dustRef = useRef<THREE.Points>(null)

  const domeMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: NEBULA_VERTEX_SHADER,
        fragmentShader: NEBULA_FRAGMENT_SHADER,
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
        },
      }),
    [],
  )

  const { dustGeometry, dustMaterial } = useMemo(() => {
    const count = 170
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const phases = new Float32Array(count)
    const sizes = new Float32Array(count)

    const tints = [
      new THREE.Color('#c4b5fd'),
      new THREE.Color('#93c5fd'),
      new THREE.Color('#f5d0fe'),
      new THREE.Color('#fde68a'),
      new THREE.Color('#a7f3d0'),
    ]

    let seed = 918273
    const rand = () => {
      seed = (seed * 48271) % 2147483647
      return seed / 2147483647
    }

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rand() - 0.5) * 18
      positions[i * 3 + 1] = (rand() - 0.5) * 10
      positions[i * 3 + 2] = (rand() - 0.5) * 11 - 1.5

      const tint = tints[Math.floor(rand() * tints.length)]
      colors[i * 3] = tint.r
      colors[i * 3 + 1] = tint.g
      colors[i * 3 + 2] = tint.b

      phases[i] = rand() * Math.PI * 2
      sizes[i] = 0.9 + rand() * 1.9
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3))
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))

    const mat = new THREE.ShaderMaterial({
      vertexShader: DUST_VERTEX_SHADER,
      fragmentShader: DUST_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
    })

    return { dustGeometry: geo, dustMaterial: mat }
  }, [])

  useEffect(() => {
    const handleResize = () => {
      dustMaterial.uniforms.uPixelRatio.value = Math.min(
        window.devicePixelRatio || 1,
        2,
      )
    }
    window.addEventListener('resize', handleResize, { passive: true })
    return () => {
      window.removeEventListener('resize', handleResize)
      domeMaterial.dispose()
      dustGeometry.dispose()
      dustMaterial.dispose()
    }
  }, [domeMaterial, dustGeometry, dustMaterial])

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    domeMaterial.uniforms.uTime.value = t
    dustMaterial.uniforms.uTime.value = t
    if (dustRef.current) {
      dustRef.current.rotation.y += Math.min(delta, 0.05) * 0.012
    }
  })

  return (
    <group>
      <mesh material={domeMaterial} scale={[68, 68, 68]}>
        <sphereGeometry args={[1, 48, 32]} />
      </mesh>
      <points
        ref={dustRef}
        geometry={dustGeometry}
        material={dustMaterial}
        frustumCulled={false}
      />
    </group>
  )
}
