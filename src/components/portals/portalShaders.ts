import type { WorldId } from '../../data/worlds.ts'

export const PORTAL_DISC_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const SHARED_NOISE_GLSL = /* glsl */ `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm2(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p = rot * p * 2.04 + vec2(1.7, 3.1);
      a *= 0.5;
    }
    return v;
  }
`

const GALAXY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uHover;
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform vec3 uAccent;
  varying vec2 vUv;

  ${SHARED_NOISE_GLSL}

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float angle = atan(p.y, p.x);

    // Swirling logarithmic galaxy arms
    float swirl = angle + r * 3.8 - uTime * (0.34 + uHover * 0.22);
    vec2 sp = vec2(cos(swirl), sin(swirl)) * r;

    float n1 = fbm2(sp * 2.4 + vec2(uTime * 0.08, -uTime * 0.05));
    float n2 = fbm2(p * 3.2 - sp * 1.4 + vec2(-uTime * 0.06, uTime * 0.07));
    float arms = 0.5 + 0.5 * sin(swirl * 2.0 + n1 * 3.2);
    arms = pow(arms, 1.65) * (1.0 - smoothstep(0.1, 1.05, r));

    vec3 deep = vec3(0.032, 0.02, 0.11);
    vec3 col = mix(deep, uSecondary, smoothstep(0.18, 0.85, n1) * 0.92);
    col = mix(col, uPrimary, arms * (0.68 + 0.32 * n2));
    col += uAccent * pow(max(0.0, 1.0 - r * 1.35), 2.8) * (0.85 + 0.35 * uHover);

    // Pinpoint inner stars
    vec2 starGrid = floor((sp + 2.0) * 18.0);
    float starSeed = hash21(starGrid);
    vec2 starCell = fract((sp + 2.0) * 18.0) - 0.5;
    float starDist = length(starCell);
    float starTwinkle = 0.55 + 0.45 * sin(uTime * 2.4 + starSeed * 35.0);
    float stars = step(0.92, starSeed) * exp(-starDist * starDist * 65.0) * starTwinkle * (1.0 - r * 0.65);
    col += vec3(0.97, 0.95, 1.0) * stars * 1.8;

    // Luminous inner Fresnel ring edge
    float rim = smoothstep(0.72, 0.98, r) * (0.75 + uHover * 0.55);
    col += mix(uPrimary, uAccent, 0.45) * rim * 0.72;

    float alpha = 1.0 - smoothstep(0.89, 1.0, r);
    gl_FragColor = vec4(col * (1.0 + uHover * 0.24), alpha * 0.96);
  }
`

const EMOTIONS_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uHover;
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform vec3 uAccent;
  varying vec2 vUv;

  ${SHARED_NOISE_GLSL}

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float t = uTime * (0.28 + uHover * 0.16);

    // Flowing silk-like iridescent waves
    float wave1 = sin(p.x * 2.6 + p.y * 1.8 + fbm2(p * 1.9 + vec2(t * 0.6, -t * 0.4)) * 3.8);
    float wave2 = cos(p.y * 3.1 - p.x * 1.6 + fbm2(p * 2.3 - vec2(t * 0.45, t * 0.5)) * 3.4);
    float silk = 0.5 + 0.5 * (wave1 * 0.58 + wave2 * 0.42);
    float ribbon = exp(-pow(abs(wave1 * 0.5 + sin(t + p.y * 2.0) * 0.25), 1.6) * 4.5);

    vec3 deep = vec3(0.11, 0.04, 0.14);
    vec3 col = mix(deep, uSecondary * 0.92, smoothstep(0.15, 0.85, silk));
    col = mix(col, uPrimary, smoothstep(0.32, 0.95, 0.5 + 0.5 * wave2) * 0.78);
    col += mix(uPrimary, uAccent, 0.65) * ribbon * (0.48 + 0.28 * uHover);

    // Warm breathing pearl heart
    float breathe = 0.88 + 0.12 * sin(uTime * 1.15);
    float centerGlow = exp(-r * r * 3.1) * breathe;
    col += uAccent * centerGlow * (0.58 + 0.22 * uHover);

    // Soft opalescent rim
    float rim = smoothstep(0.68, 0.99, r);
    col += mix(uPrimary, uSecondary, 0.5) * rim * (0.68 + uHover * 0.48);

    float alpha = 1.0 - smoothstep(0.88, 1.0, r);
    gl_FragColor = vec4(col * (1.0 + uHover * 0.22), alpha * 0.94);
  }
`

const NATURE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uHover;
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform vec3 uAccent;
  varying vec2 vUv;

  ${SHARED_NOISE_GLSL}

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float t = uTime * (0.2 + uHover * 0.14);

    // Organic dappled canopy light & soft caustics
    float n1 = fbm2(p * 2.4 + vec2(t * 0.35, -t * 0.22));
    float n2 = fbm2(p * 3.6 - vec2(t * 0.25, t * 0.32) + n1 * 0.9);
    float caustic = pow(clamp(1.0 - abs(n1 - n2) * 2.8, 0.0, 1.0), 2.2);

    // Soft sunbeams streaming down from upper right
    float rayAngle = atan(p.y - 0.65, p.x - 0.25);
    float sunbeams = pow(0.5 + 0.5 * sin(rayAngle * 7.0 + n1 * 2.5 + t * 0.4), 3.0);
    sunbeams *= smoothstep(-0.9, 0.85, p.y) * (1.0 - smoothstep(0.2, 1.0, r));

    vec3 forestDeep = vec3(0.02, 0.09, 0.075);
    vec3 col = mix(forestDeep, uSecondary, smoothstep(0.18, 0.82, n1));
    col = mix(col, uPrimary * 0.88, caustic * 0.68);
    col += uAccent * sunbeams * (0.48 + 0.24 * uHover);

    // Subtle organic leaf-vein silhouette near lower rim
    float canopyEdge = smoothstep(0.35, 0.95, r) * (1.0 - smoothstep(-0.8, 0.45, p.y));
    float foliage = smoothstep(0.42, 0.7, fbm2(p * 5.2 + vec2(0.0, 1.2)));
    col *= 1.0 - canopyEdge * foliage * 0.42;

    // Drifting golden pollen motes inside the portal
    float pollen = pow(smoothstep(0.76, 0.96, noise2(p * 11.0 - vec2(t * 0.5, t * 0.9))), 2.0);
    col += uAccent * pollen * (0.7 + 0.4 * uHover);

    // Mossy emerald + warm gold rim
    float rim = smoothstep(0.7, 0.99, r);
    col += mix(uPrimary, uAccent, 0.35) * rim * (0.62 + uHover * 0.45);

    float alpha = 1.0 - smoothstep(0.88, 1.0, r);
    gl_FragColor = vec4(col * (1.0 + uHover * 0.2), alpha * 0.95);
  }
`

const CHRISTMAS_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uHover;
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform vec3 uAccent;
  varying vec2 vUv;

  ${SHARED_NOISE_GLSL}

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float t = uTime * (0.24 + uHover * 0.14);

    // Shimmering winter aurora in upper sky
    float auroraCurve = sin(p.x * 2.5 + t * 0.6) * 0.18 + fbm2(p * 2.2 + vec2(t * 0.25, 0.0)) * 0.32;
    float auroraDist = (p.y - 0.22 - auroraCurve) * 4.2;
    float auroraBand = exp(-(auroraDist * auroraDist));
    float curtain = 0.55 + 0.45 * sin(p.x * 11.0 + n1_placeholder(p.x));

    vec3 winterSky = vec3(0.032, 0.082, 0.165);
    vec3 col = mix(winterSky, vec3(0.08, 0.20, 0.36), smoothstep(-0.85, 0.75, p.y));

    col += uPrimary * auroraBand * curtain * 0.72;
    float upperAuroraDist = (p.y - 0.44 + auroraCurve * 0.6) * 6.0;
    col += vec3(0.72, 0.92, 1.0) * exp(-(upperAuroraDist * upperAuroraDist)) * 0.34;

    // Warm candlelight / hearthside golden glow along lower horizon
    float hearthDist = length(vec2(p.x * 0.85, p.y + 0.58)) * 2.1;
    float hearth = exp(-(hearthDist * hearthDist));
    col += uAccent * hearth * (0.58 + 0.25 * sin(uTime * 1.4) * 0.15 + uHover * 0.25);

    // Delicate falling snow layers inside portal
    vec2 snowUv1 = p * 8.5 + vec2(sin(t * 0.7) * 0.35, t * 1.45);
    vec2 snowUv2 = p * 13.0 + vec2(cos(t * 0.5) * 0.28, t * 2.0);
    float s1 = step(0.93, hash21(floor(snowUv1))) * exp(-length(fract(snowUv1) - 0.5) * 14.0);
    float s2 = step(0.92, hash21(floor(snowUv2))) * exp(-length(fract(snowUv2) - 0.5) * 16.0);
    col += vec3(0.95, 0.98, 1.0) * (s1 * 1.15 + s2 * 0.75);

    // Soft silver-ice rim
    float rim = smoothstep(0.7, 0.99, r);
    col += mix(uPrimary, uAccent, (1.0 - smoothstep(-0.7, 0.2, p.y)) * 0.55) * rim * (0.72 + uHover * 0.5);

    float alpha = 1.0 - smoothstep(0.88, 1.0, r);
    gl_FragColor = vec4(col * (1.0 + uHover * 0.22), alpha * 0.96);
  }
`

// Clean helper replacement for Christmas curtain shimmer
const CHRISTMAS_FRAGMENT_SHADER_FINAL = CHRISTMAS_FRAGMENT_SHADER.replace(
  'n1_placeholder(p.x)',
  't * 1.2 + fbm2(vec2(p.x * 3.0, t * 0.2)) * 4.0',
)

export function getPortalFragmentShader(worldId: WorldId): string {
  switch (worldId) {
    case 'galaxy':
      return GALAXY_FRAGMENT_SHADER
    case 'emotions':
      return EMOTIONS_FRAGMENT_SHADER
    case 'nature':
      return NATURE_FRAGMENT_SHADER
    case 'christmas':
      return CHRISTMAS_FRAGMENT_SHADER_FINAL
  }
}

export const PORTAL_HALO_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

export const PORTAL_HALO_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uGlow;
  uniform vec3 uAccent;
  uniform float uHover;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float d = length(centered);
    float ringDist = abs(d - 0.58);
    float pulse = 0.92 + 0.08 * sin(uTime * 1.1);

    float ringHalo = exp(-ringDist * ringDist * 18.0) * 0.62;
    float outerBloom = exp(-max(0.0, d - 0.42) * 3.6) * (1.0 - smoothstep(0.55, 1.0, d)) * 0.34;
    float alpha = (ringHalo + outerBloom) * pulse * (0.62 + uHover * 0.58);

    vec3 col = mix(uGlow, uAccent, (1.0 - smoothstep(0.0, 0.28, ringDist)) * 0.55);
    gl_FragColor = vec4(col, alpha);
  }
`
