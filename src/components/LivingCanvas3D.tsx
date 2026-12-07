import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  Component,
  type ErrorInfo,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import type { AppView } from './Navbar';

interface LivingCanvas3DProps {
  isDark: boolean;
  activeView: AppView;
  onWebGLStatusChange?: (status: { active: boolean; reducedMotion: boolean }) => void;
}

class CanvasErrorBoundary extends Component<
  { children: ReactNode; onError: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(_error: Error, _info: ErrorInfo) {
    this.props.onError();
  }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function detectWebGLProfile(): { supported: boolean; isSoftware: boolean } {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { supported: false, isSoftware: false };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftware = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
      rendererStr,
    );
    return { supported: true, isSoftware };
  } catch {
    return { supported: false, isSoftware: false };
  }
}

function createSeededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

interface ChoreographyTarget {
  x: number;
  y: number;
  scale: number;
  opacity: number;
}

function computeChoreography(
  activeView: AppView,
  scrollY: number,
  viewportWidth: number,
  viewportHeight: number,
): ChoreographyTarget {
  const isDesktop = viewportWidth >= 1024;
  const h = Math.max(viewportHeight, 680);

  if (activeView !== 'home') {
    if (
      activeView === 'discover' ||
      activeView === 'messages' ||
      activeView === 'profile'
    ) {
      return { x: isDesktop ? 2.2 : 0, y: 0.35, scale: 0.72, opacity: 0 };
    }
    return {
      x: isDesktop ? 2.15 : 0.45,
      y: 0.28,
      scale: isDesktop ? 0.76 : 0.58,
      opacity: 0.1,
    };
  }

  const heroEnd = h * 0.78;
  const galleryEnd = h * 2.05;

  if (scrollY < heroEnd) {
    // Prominent in the Hero right stage
    const t = Math.min(1, Math.max(0, scrollY / heroEnd));
    return {
      x: isDesktop ? 1.46 + t * 0.32 : 0,
      y: isDesktop ? 0.06 - t * 0.14 : -0.52,
      scale: isDesktop ? 1.04 - t * 0.16 : 0.72 - t * 0.1,
      opacity: isDesktop ? 1 - t * 0.72 : 0.34 - t * 0.22,
    };
  }

  if (scrollY < galleryEnd) {
    // Calmly recede behind Curated Works & Artists so artwork remains primary
    return {
      x: isDesktop ? 1.92 : 0,
      y: -0.14,
      scale: 0.84,
      opacity: 0.04,
    };
  }

  // Gently reappear in lower editorial margins without competing with text
  const afterGallery = Math.min(1, (scrollY - galleryEnd) / (h * 0.65));
  return {
    x: isDesktop ? -1.88 : 0.4,
    y: -0.06,
    scale: isDesktop ? 0.86 : 0.64,
    opacity: afterGallery * (isDesktop ? 0.28 : 0.14),
  };
}

// Shared GPU wave + interactive attraction/repulsion + soft ripple displacement
const SHARED_DISPLACEMENT_GLSL = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uHoverStrength;
  uniform vec2 uRippleOrigin;
  uniform float uRippleClock;
  uniform float uRippleEnergy;

  attribute float aStrand;
  attribute float aPhase;
  attribute float aSize;
  attribute float aTone;
  attribute float aEdgeFade;

  vec3 computeLivingCanvasPosition(
    vec3 basePos,
    float strand,
    float phase,
    float edgeFade
  ) {
    vec3 p = basePos;

    // 1. Slow, continuous organic breathing along the wave strands
    float t = uTime * 0.42;
    float waveA = sin(basePos.x * 1.45 + t + strand * 1.15 + phase * 0.6);
    float waveB = cos(basePos.x * 0.9 - t * 0.72 + strand * 0.85);
    float drift = sin(phase * 6.2831 + t * 0.55);

    p.y += (waveA * 0.09 + waveB * 0.045) * edgeFade;
    p.z += (waveB * 0.11 + drift * 0.035) * edgeFade;
    p.x += sin(basePos.y * 1.8 + t * 0.65 + phase * 3.1415) * 0.03 * edgeFade;

    // 2. Natural pointer attraction (outer halo) & gentle parting/curl (inner core)
    vec2 toPoint = p.xy - uPointer;
    float dist = length(toPoint);
    vec2 dir = dist > 0.0001 ? toPoint / dist : vec2(0.0, 1.0);
    vec2 tangent = vec2(-dir.y, dir.x);

    float halo = exp(-dist * dist * 1.45) * smoothstep(0.08, 0.75, dist);
    float coreRepel = smoothstep(0.56, 0.0, dist);
    float swirl = exp(-dist * dist * 2.1) * sin(phase * 6.2831 + uTime * 0.9) * 0.35;

    vec2 pointerDelta =
      (-dir * halo * 0.16 + dir * coreRepel * 0.24 + tangent * (coreRepel * 0.11 + swirl * 0.05)) *
      uHoverStrength;

    p.xy += pointerDelta * mix(0.45, 1.0, edgeFade);
    p.z += (halo * 0.14 - coreRepel * 0.08) * uHoverStrength;

    // 3. Soft outward ripple waves that decay smoothly back to equilibrium
    vec2 fromRipple = p.xy - uRippleOrigin;
    float rDist = length(fromRipple);
    vec2 rDir = rDist > 0.0001 ? fromRipple / rDist : vec2(0.0, 1.0);
    float rippleEnvelope = exp(-rDist * 1.2) * uRippleEnergy;
    float rippleWave = sin(rDist * 7.2 - uRippleClock * 3.1);

    p.xy += rDir * (rippleWave * 0.042 * rippleEnvelope);
    p.z += rippleWave * 0.12 * rippleEnvelope;

    return p;
  }
`;

const PARTICLE_VERTEX_SHADER = /* glsl */ `
  uniform float uPixelRatio;
  uniform float uThemeMix;
  uniform vec3 uLightPalette[4];
  uniform vec3 uDarkPalette[4];

  varying float vTone;
  varying float vAlpha;
  varying vec3 vColor;

  ${SHARED_DISPLACEMENT_GLSL}

  vec3 samplePalette(float tone, float themeMix) {
    vec3 lightCol;
    vec3 darkCol;
    if (tone < 0.5) {
      lightCol = uLightPalette[0];
      darkCol = uDarkPalette[0];
    } else if (tone < 1.5) {
      lightCol = uLightPalette[1];
      darkCol = uDarkPalette[1];
    } else if (tone < 2.5) {
      lightCol = uLightPalette[2];
      darkCol = uDarkPalette[2];
    } else {
      lightCol = uLightPalette[3];
      darkCol = uDarkPalette[3];
    }
    return mix(lightCol, darkCol, themeMix);
  }

  void main() {
    vec3 displaced = computeLivingCanvasPosition(position, aStrand, aPhase, aEdgeFade);
    vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float depthNorm = clamp((displaced.z + 1.1) / 2.2, 0.0, 1.0);
    float depthScale = mix(0.68, 1.32, depthNorm);

    float rawPointSize = aSize * uPixelRatio * depthScale * (18.5 / max(-mvPosition.z, 1.6));
    gl_PointSize = clamp(rawPointSize, 1.35, 15.5);

    vTone = aTone;
    vColor = samplePalette(aTone, uThemeMix);

    // Subtle ivory highlight attenuation in light mode vs dark mode
    float toneOpacity = aTone > 1.5 && aTone < 2.5
      ? mix(0.68, 0.88, uThemeMix)
      : (aTone > 2.5 ? mix(0.72, 0.58, uThemeMix) : 0.92);

    vAlpha = mix(0.26, 0.94, depthNorm) * aEdgeFade * toneOpacity;
  }
`;

const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  varying float vTone;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float dist = length(centered);
    if (dist > 0.5) discard;

    float softEdge = smoothstep(0.5, 0.14, dist);
    float coreGlow = smoothstep(0.32, 0.0, dist);
    vec3 col = mix(vColor, vColor * 1.14, coreGlow * 0.45);

    gl_FragColor = vec4(col, softEdge * vAlpha);
  }
`;

const LINE_VERTEX_SHADER = /* glsl */ `
  uniform float uThemeMix;
  uniform vec3 uLightLineColor;
  uniform vec3 uDarkLineColor;
  uniform vec3 uLightAccentLine;
  uniform vec3 uDarkAccentLine;

  varying float vLineAlpha;
  varying vec3 vLineColor;

  ${SHARED_DISPLACEMENT_GLSL}

  void main() {
    vec3 displaced = computeLivingCanvasPosition(position, aStrand, aPhase, aEdgeFade);
    vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float depthNorm = clamp((displaced.z + 1.1) / 2.2, 0.0, 1.0);
    float isVermilion = aTone < 0.5 ? 1.0 : 0.0;

    vec3 baseCol = mix(uLightLineColor, uDarkLineColor, uThemeMix);
    vec3 accentCol = mix(uLightAccentLine, uDarkAccentLine, uThemeMix);

    vLineColor = mix(baseCol, accentCol, isVermilion * 0.65);
    vLineAlpha = mix(0.05, 0.19, depthNorm) * aEdgeFade;
  }
`;

const LINE_FRAGMENT_SHADER = /* glsl */ `
  varying float vLineAlpha;
  varying vec3 vLineColor;

  void main() {
    gl_FragColor = vec4(vLineColor, vLineAlpha);
  }
`;

function buildLivingCanvasGeometries(isSoftware: boolean) {
  const rand = createSeededRandom(20260417);

  const strandConfigs = [
    // Primary sweeping vermilion currents
    {
      yOffset: 0.14,
      zOffset: 0.16,
      ampY: 0.56,
      freqY: 1.95,
      phaseY: 0.25,
      ampZ: 0.46,
      freqZ: 1.45,
      spreadY: 0.24,
      spreadZ: 0.22,
      weight: 1.25,
      toneBias: [0.46, 0.28, 0.14, 0.12] as const,
    },
    // Luminous counter-wave (ivory & muted orange)
    {
      yOffset: -0.22,
      zOffset: -0.18,
      ampY: 0.48,
      freqY: 2.25,
      phaseY: 1.75,
      ampZ: 0.52,
      freqZ: 1.25,
      spreadY: 0.28,
      spreadZ: 0.26,
      weight: 1.15,
      toneBias: [0.24, 0.28, 0.32, 0.16] as const,
    },
    // Upper fine ink & vermilion crest
    {
      yOffset: 0.58,
      zOffset: -0.05,
      ampY: 0.34,
      freqY: 2.6,
      phaseY: 2.9,
      ampZ: 0.36,
      freqZ: 1.8,
      spreadY: 0.18,
      spreadZ: 0.18,
      weight: 0.9,
      toneBias: [0.34, 0.2, 0.16, 0.3] as const,
    },
    // Deep lower ink & warm orange fold
    {
      yOffset: -0.6,
      zOffset: 0.08,
      ampY: 0.36,
      freqY: 1.75,
      phaseY: 4.1,
      ampZ: 0.4,
      freqZ: 1.65,
      spreadY: 0.21,
      spreadZ: 0.2,
      weight: 0.9,
      toneBias: [0.28, 0.28, 0.14, 0.3] as const,
    },
    // Inner harmonic filament ribbon
    {
      yOffset: 0.02,
      zOffset: 0.34,
      ampY: 0.68,
      freqY: 1.45,
      phaseY: 0.95,
      ampZ: 0.28,
      freqZ: 2.15,
      spreadY: 0.14,
      spreadZ: 0.16,
      weight: 1.0,
      toneBias: [0.48, 0.22, 0.22, 0.08] as const,
    },
    // Atmospheric background mist ribbon
    {
      yOffset: 0.26,
      zOffset: -0.45,
      ampY: 0.44,
      freqY: 1.6,
      phaseY: 3.4,
      ampZ: 0.32,
      freqZ: 1.1,
      spreadY: 0.38,
      spreadZ: 0.32,
      weight: 0.85,
      toneBias: [0.2, 0.25, 0.3, 0.25] as const,
    },
    // Accent outer curl ribbon
    {
      yOffset: -0.34,
      zOffset: 0.26,
      ampY: 0.5,
      freqY: 2.4,
      phaseY: 5.05,
      ampZ: 0.38,
      freqZ: 1.9,
      spreadY: 0.17,
      spreadZ: 0.18,
      weight: 0.85,
      toneBias: [0.42, 0.3, 0.16, 0.12] as const,
    },
  ];

  const totalParticles = isSoftware ? 1650 : 4100;
  const totalWeight = strandConfigs.reduce((acc, s) => acc + s.weight, 0);

  const positions = new Float32Array(totalParticles * 3);
  const strands = new Float32Array(totalParticles);
  const phases = new Float32Array(totalParticles);
  const sizes = new Float32Array(totalParticles);
  const tones = new Float32Array(totalParticles);
  const edgeFades = new Float32Array(totalParticles);

  const spineAnchors: number[][] = strandConfigs.map(() => []);

  let cursor = 0;
  strandConfigs.forEach((cfg, strandIdx) => {
    const isLast = strandIdx === strandConfigs.length - 1;
    const count = isLast
      ? totalParticles - cursor
      : Math.round((cfg.weight / totalWeight) * totalParticles);

    const anchorStep = Math.max(12, Math.floor(count / (isSoftware ? 18 : 28)));

    for (let i = 0; i < count && cursor < totalParticles; i++) {
      // Ordered u along [-1, 1] with delicate longitudinal organic jitter
      const baseT = count > 1 ? i / (count - 1) : 0.5;
      const u = (baseT * 2 - 1) + (rand() - 0.5) * 0.025;
      const x = u * 2.25;

      // Tapered Gaussian-like ribbon thickness (denser near center, feathered at tips)
      const envelope = Math.sin(Math.min(1, Math.max(0, baseT)) * Math.PI);
      const ribbonBreath = 0.45 + 0.55 * envelope;

      // Box-Muller-like soft radial spread (sum of two centered uniforms)
      const rY = ((rand() + rand()) - 1) * cfg.spreadY * ribbonBreath;
      const rZ = ((rand() + rand()) - 1) * cfg.spreadZ * ribbonBreath;

      const yCurve =
        cfg.yOffset +
        Math.sin(x * cfg.freqY + cfg.phaseY) * cfg.ampY * (0.65 + 0.35 * Math.cos(u * 1.4)) +
        Math.cos(x * 0.85 - cfg.phaseY * 0.5) * 0.18;

      const zCurve =
        cfg.zOffset +
        Math.cos(x * cfg.freqZ + cfg.phaseY * 0.7) * cfg.ampZ +
        Math.sin(x * 1.1) * 0.14;

      const pIdx3 = cursor * 3;
      positions[pIdx3] = x;
      positions[pIdx3 + 1] = yCurve + rY;
      positions[pIdx3 + 2] = zCurve + rZ;

      strands[cursor] = strandIdx;
      phases[cursor] = rand();

      // Varied particle sizes: mostly fine grains with intentional focal droplets
      const sizeRoll = rand();
      const baseSize =
        sizeRoll > 0.92
          ? 1.55 + rand() * 0.65
          : sizeRoll > 0.55
            ? 0.85 + rand() * 0.55
            : 0.45 + rand() * 0.42;
      sizes[cursor] = baseSize * (0.75 + 0.25 * envelope);

      // Select pigment tone from strand-specific distribution
      const toneRoll = rand();
      const [p0, p1, p2] = cfg.toneBias;
      let tone = 3;
      if (toneRoll < p0) tone = 0; // Vermilion
      else if (toneRoll < p0 + p1) tone = 1; // Muted orange
      else if (toneRoll < p0 + p1 + p2) tone = 2; // Warm ivory
      else tone = 3; // Subtle dark ink / umber
      tones[cursor] = tone;

      edgeFades[cursor] = 0.28 + 0.72 * Math.pow(envelope, 0.55);

      // Record near-spine particles for subtle connecting filaments
      if (i % anchorStep === 0 && Math.abs(rY) < cfg.spreadY * 0.55 && envelope > 0.25) {
        spineAnchors[strandIdx].push(cursor);
      }

      cursor++;
    }
  });

  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  particleGeometry.setAttribute('aStrand', new THREE.BufferAttribute(strands, 1));
  particleGeometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  particleGeometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  particleGeometry.setAttribute('aTone', new THREE.BufferAttribute(tones, 1));
  particleGeometry.setAttribute('aEdgeFade', new THREE.BufferAttribute(edgeFades, 1));
  particleGeometry.computeBoundingSphere();

  // Build subtle connecting line segments referencing exact particle attributes
  const segmentPairs: Array<[number, number]> = [];
  for (let s = 0; s < spineAnchors.length; s++) {
    const anchors = spineAnchors[s];
    for (let k = 0; k < anchors.length - 1; k++) {
      // Skip roughly half of consecutive links so lines read as poetic fragments, not wireframes
      if (rand() < 0.62) {
        segmentPairs.push([anchors[k], anchors[k + 1]]);
      }
      // Occasional delicate cross-filament bridge to neighboring wave strand
      if (s + 1 < spineAnchors.length && k < spineAnchors[s + 1].length && rand() < 0.22) {
        segmentPairs.push([anchors[k], spineAnchors[s + 1][k]]);
      }
    }
  }

  const lineVertexCount = segmentPairs.length * 2;
  const linePositions = new Float32Array(lineVertexCount * 3);
  const lineStrands = new Float32Array(lineVertexCount);
  const linePhases = new Float32Array(lineVertexCount);
  const lineSizes = new Float32Array(lineVertexCount);
  const lineTones = new Float32Array(lineVertexCount);
  const lineEdgeFades = new Float32Array(lineVertexCount);

  segmentPairs.forEach(([idxA, idxB], segIdx) => {
    const outA = segIdx * 2;
    const outB = outA + 1;

    linePositions[outA * 3] = positions[idxA * 3];
    linePositions[outA * 3 + 1] = positions[idxA * 3 + 1];
    linePositions[outA * 3 + 2] = positions[idxA * 3 + 2];

    linePositions[outB * 3] = positions[idxB * 3];
    linePositions[outB * 3 + 1] = positions[idxB * 3 + 1];
    linePositions[outB * 3 + 2] = positions[idxB * 3 + 2];

    lineStrands[outA] = strands[idxA];
    lineStrands[outB] = strands[idxB];
    linePhases[outA] = phases[idxA];
    linePhases[outB] = phases[idxB];
    lineSizes[outA] = sizes[idxA];
    lineSizes[outB] = sizes[idxB];
    lineTones[outA] = tones[idxA];
    lineTones[outB] = tones[idxB];
    lineEdgeFades[outA] = edgeFades[idxA];
    lineEdgeFades[outB] = edgeFades[idxB];
  });

  const lineGeometry = new THREE.BufferGeometry();
  lineGeometry.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  lineGeometry.setAttribute('aStrand', new THREE.BufferAttribute(lineStrands, 1));
  lineGeometry.setAttribute('aPhase', new THREE.BufferAttribute(linePhases, 1));
  lineGeometry.setAttribute('aSize', new THREE.BufferAttribute(lineSizes, 1));
  lineGeometry.setAttribute('aTone', new THREE.BufferAttribute(lineTones, 1));
  lineGeometry.setAttribute('aEdgeFade', new THREE.BufferAttribute(lineEdgeFades, 1));
  lineGeometry.computeBoundingSphere();

  return { particleGeometry, lineGeometry };
}

function LivingCanvasParticles({
  isDark,
  isSoftware,
  reducedMotion,
  activeView,
  pointerRef,
  pointerActiveRef,
  pulseRef,
  canvasWrapperRef,
}: {
  isDark: boolean;
  isSoftware: boolean;
  reducedMotion: boolean;
  activeView: AppView;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  pointerActiveRef: React.MutableRefObject<boolean>;
  pulseRef: React.MutableRefObject<number>;
  canvasWrapperRef: React.RefObject<HTMLDivElement | null>;
}) {
  const stageRef = useRef<THREE.Group>(null);
  const currentOpacityRef = useRef(1);
  const dampedPointerRef = useRef({ x: 0, y: 0 });
  const prevTargetPointerRef = useRef({ x: 0, y: 0, initialized: false });
  const hoverStrengthRef = useRef(0);
  const rippleOriginRef = useRef({ x: 0, y: 0 });
  const rippleEnergyRef = useRef(0);
  const rippleClockRef = useRef(0);
  const themeMixRef = useRef(isDark ? 1 : 0);

  const { size, camera, gl } = useThree();

  const { particleGeometry, lineGeometry } = useMemo(
    () => buildLivingCanvasGeometries(isSoftware),
    [isSoftware],
  );

  const particleMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(gl.getPixelRatio(), isSoftware ? 1 : 1.75) },
        uThemeMix: { value: isDark ? 1 : 0 },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uHoverStrength: { value: 0 },
        uRippleOrigin: { value: new THREE.Vector2(0, 0) },
        uRippleClock: { value: 0 },
        uRippleEnergy: { value: 0 },
        uLightPalette: {
          value: [
            new THREE.Color('#F04432'), // Vermilion
            new THREE.Color('#D96A3B'), // Muted orange
            new THREE.Color('#FFFBF5'), // Warm ivory highlight
            new THREE.Color('#2C201D'), // Subtle dark ink
          ],
        },
        uDarkPalette: {
          value: [
            new THREE.Color('#FF624C'), // Vermilion
            new THREE.Color('#E67C49'), // Muted orange
            new THREE.Color('#F7EFE6'), // Warm ivory
            new THREE.Color('#5A4C44'), // Subtle dark umber
          ],
        },
      },
    });
  }, [gl, isSoftware]);

  const lineMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: LINE_VERTEX_SHADER,
      fragmentShader: LINE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uThemeMix: { value: isDark ? 1 : 0 },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uHoverStrength: { value: 0 },
        uRippleOrigin: { value: new THREE.Vector2(0, 0) },
        uRippleClock: { value: 0 },
        uRippleEnergy: { value: 0 },
        uLightLineColor: { value: new THREE.Color('#5B4B44') },
        uDarkLineColor: { value: new THREE.Color('#A6988E') },
        uLightAccentLine: { value: new THREE.Color('#F04432') },
        uDarkAccentLine: { value: new THREE.Color('#FF624C') },
      },
    });
  }, []);

  useEffect(() => {
    return () => {
      particleGeometry.dispose();
      lineGeometry.dispose();
      particleMaterial.dispose();
      lineMaterial.dispose();
    };
  }, [particleGeometry, lineGeometry, particleMaterial, lineMaterial]);

  useFrame((state, rawDelta) => {
    if (reducedMotion) return;

    const delta = Math.min(rawDelta, 0.05);
    const stage = stageRef.current;
    if (!stage) return;

    // Update choreography transform & wrapper opacity cleanly outside React state
    const target = computeChoreography(
      activeView,
      window.scrollY,
      size.width,
      size.height,
    );

    stage.position.x = THREE.MathUtils.damp(stage.position.x, target.x, 4.0, delta);
    stage.position.y = THREE.MathUtils.damp(stage.position.y, target.y, 4.0, delta);
    const nextScale = THREE.MathUtils.damp(stage.scale.x, target.scale, 4.0, delta);
    stage.scale.setScalar(nextScale);

    currentOpacityRef.current = THREE.MathUtils.damp(
      currentOpacityRef.current,
      target.opacity,
      4.6,
      delta,
    );
    if (canvasWrapperRef.current) {
      canvasWrapperRef.current.style.opacity = currentOpacityRef.current.toFixed(3);
    }

    // Subtle organic slow rotation of the entire formation
    stage.rotation.y = Math.sin(state.clock.elapsedTime * 0.16) * 0.12;
    stage.rotation.x = Math.cos(state.clock.elapsedTime * 0.13) * 0.05;

    // Project pointer NDC onto the formation's local XY plane
    const perspCam = camera as THREE.PerspectiveCamera;
    const fovRad = THREE.MathUtils.degToRad(perspCam.fov || 38);
    const halfH = Math.tan(fovRad * 0.5) * Math.abs(perspCam.position.z - stage.position.z);
    const halfW = halfH * (size.width / Math.max(size.height, 1));

    const worldX = pointerRef.current.x * halfW;
    const worldY = pointerRef.current.y * halfH;
    const safeScale = Math.max(stage.scale.x, 0.25);
    const localPointerX = (worldX - stage.position.x) / safeScale;
    const localPointerY = (worldY - stage.position.y) / safeScale;

    if (!prevTargetPointerRef.current.initialized) {
      prevTargetPointerRef.current.x = localPointerX;
      prevTargetPointerRef.current.y = localPointerY;
      prevTargetPointerRef.current.initialized = true;
    }

    const moveDist = Math.hypot(
      localPointerX - prevTargetPointerRef.current.x,
      localPointerY - prevTargetPointerRef.current.y,
    );
    prevTargetPointerRef.current.x = localPointerX;
    prevTargetPointerRef.current.y = localPointerY;

    dampedPointerRef.current.x = THREE.MathUtils.damp(
      dampedPointerRef.current.x,
      localPointerX,
      6.2,
      delta,
    );
    dampedPointerRef.current.y = THREE.MathUtils.damp(
      dampedPointerRef.current.y,
      localPointerY,
      6.2,
      delta,
    );

    const pointerInsideFormation =
      pointerActiveRef.current &&
      Math.abs(localPointerX) < 3.4 &&
      Math.abs(localPointerY) < 2.2;

    const targetHover = pointerInsideFormation ? 1.0 : 0.0;
    hoverStrengthRef.current = THREE.MathUtils.damp(
      hoverStrengthRef.current,
      targetHover,
      pointerInsideFormation ? 4.2 : 1.7,
      delta,
    );

    // Gentle kinetic ripples on pointer travel or click pulse
    if (pulseRef.current > 0) {
      rippleOriginRef.current.x = localPointerX;
      rippleOriginRef.current.y = localPointerY;
      rippleEnergyRef.current = Math.max(rippleEnergyRef.current, pulseRef.current);
      rippleClockRef.current = 0;
      pulseRef.current = 0;
    } else if (pointerInsideFormation && moveDist > 0.014) {
      rippleOriginRef.current.x = THREE.MathUtils.lerp(
        rippleOriginRef.current.x,
        localPointerX,
        0.35,
      );
      rippleOriginRef.current.y = THREE.MathUtils.lerp(
        rippleOriginRef.current.y,
        localPointerY,
        0.35,
      );
      rippleEnergyRef.current = Math.min(
        0.95,
        Math.max(rippleEnergyRef.current, Math.min(0.85, moveDist * 7.5)),
      );
    }

    rippleEnergyRef.current = THREE.MathUtils.damp(
      rippleEnergyRef.current,
      0,
      1.35,
      delta,
    );
    rippleClockRef.current += delta;

    themeMixRef.current = THREE.MathUtils.damp(
      themeMixRef.current,
      isDark ? 1 : 0,
      5.5,
      delta,
    );

    const elapsed = state.clock.elapsedTime;
    const pixelRatio = Math.min(gl.getPixelRatio(), isSoftware ? 1 : 1.75);

    // Sync uniforms to both particle and filament shaders so lines stay locked to points
    particleMaterial.uniforms.uTime.value = elapsed;
    particleMaterial.uniforms.uPixelRatio.value = pixelRatio;
    particleMaterial.uniforms.uThemeMix.value = themeMixRef.current;
    particleMaterial.uniforms.uPointer.value.set(
      dampedPointerRef.current.x,
      dampedPointerRef.current.y,
    );
    particleMaterial.uniforms.uHoverStrength.value = hoverStrengthRef.current;
    particleMaterial.uniforms.uRippleOrigin.value.set(
      rippleOriginRef.current.x,
      rippleOriginRef.current.y,
    );
    particleMaterial.uniforms.uRippleClock.value = rippleClockRef.current;
    particleMaterial.uniforms.uRippleEnergy.value = rippleEnergyRef.current;

    lineMaterial.uniforms.uTime.value = elapsed;
    lineMaterial.uniforms.uThemeMix.value = themeMixRef.current;
    lineMaterial.uniforms.uPointer.value.set(
      dampedPointerRef.current.x,
      dampedPointerRef.current.y,
    );
    lineMaterial.uniforms.uHoverStrength.value = hoverStrengthRef.current;
    lineMaterial.uniforms.uRippleOrigin.value.set(
      rippleOriginRef.current.x,
      rippleOriginRef.current.y,
    );
    lineMaterial.uniforms.uRippleClock.value = rippleClockRef.current;
    lineMaterial.uniforms.uRippleEnergy.value = rippleEnergyRef.current;
  });

  return (
    <group ref={stageRef} position={[1.46, 0.06, 0]}>
      <lineSegments
        geometry={lineGeometry}
        material={lineMaterial}
        frustumCulled={false}
      />
      <points
        geometry={particleGeometry}
        material={particleMaterial}
        frustumCulled={false}
      />
    </group>
  );
}

export function StaticLivingCanvasFallback({ isDark }: { isDark: boolean }) {
  const dots = useMemo(() => {
    const rand = createSeededRandom(94021);
    const palette = isDark
      ? ['#FF624C', '#E67C49', '#F7EFE6', '#6D5D55']
      : ['#F04432', '#D96A3B', '#EFE3D4', '#2C201D'];
    const items: Array<{
      cx: number;
      cy: number;
      r: number;
      fill: string;
      opacity: number;
    }> = [];

    for (let i = 0; i < 190; i++) {
      const t = i / 189;
      const x = 32 + t * 396;
      const strand = i % 3;
      const baseWave =
        strand === 0
          ? 210 + Math.sin(t * Math.PI * 2.2) * 68
          : strand === 1
            ? 185 + Math.cos(t * Math.PI * 2.6 + 0.8) * 58
            : 235 + Math.sin(t * Math.PI * 1.7 + 1.9) * 52;
      const spread = (rand() + rand() - 1) * 26;
      const toneIdx =
        rand() < 0.42 ? 0 : rand() < 0.68 ? 1 : rand() < 0.84 ? 2 : 3;
      items.push({
        cx: Number(x.toFixed(1)),
        cy: Number((baseWave + spread).toFixed(1)),
        r: Number((1.1 + rand() * 2.4).toFixed(2)),
        fill: palette[toneIdx],
        opacity: Number((0.4 + rand() * 0.52).toFixed(2)),
      });
    }
    return items;
  }, [isDark]);

  return (
    <div className="flex h-full w-full items-center justify-center">
      <svg
        viewBox="0 0 460 420"
        className="h-[90%] w-[95%] max-w-[440px]"
        role="img"
        aria-label="The Living Canvas generative wave composition"
      >
        <path
          d="M 32 212 C 110 120, 195 295, 290 198 C 345 142, 392 175, 428 214"
          fill="none"
          stroke={isDark ? '#FF624C' : '#F04432'}
          strokeOpacity="0.24"
          strokeWidth="1.2"
        />
        <path
          d="M 36 184 C 138 258, 232 108, 336 220 C 378 265, 408 218, 428 190"
          fill="none"
          stroke={isDark ? '#A6988E' : '#5B4B44'}
          strokeOpacity="0.22"
          strokeWidth="1"
        />
        {dots.map((dot, idx) => (
          <circle
            key={idx}
            cx={dot.cx}
            cy={dot.cy}
            r={dot.r}
            fill={dot.fill}
            fillOpacity={dot.opacity}
          />
        ))}
      </svg>
    </div>
  );
}

export default function LivingCanvas3D({
  isDark,
  activeView,
  onWebGLStatusChange,
}: LivingCanvas3DProps) {
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );
  const [glInfo, setGlInfo] = useState<{ supported: boolean; isSoftware: boolean }>({
    supported: true,
    isSoftware: false,
  });
  const [contextLost, setContextLost] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(false);
  const pointerRef = useRef({ x: 0, y: 0 });
  const pointerActiveRef = useRef(false);
  const pulseRef = useRef(0);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onMotionChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onMotionChange);
    } else {
      mq.addListener(onMotionChange);
    }

    setGlInfo(detectWebGLProfile());

    const onVisibilityChange = () => {
      setIsTabHidden(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      if (typeof mq.removeEventListener === 'function') {
        mq.removeEventListener('change', onMotionChange);
      } else {
        mq.removeListener(onMotionChange);
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (reducedMotion) return;

    const updatePointer = (clientX: number, clientY: number) => {
      pointerRef.current.x = (clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      pointerRef.current.y = -(clientY / Math.max(window.innerHeight, 1)) * 2 + 1;
      pointerActiveRef.current = true;
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointer(e.clientX, e.clientY);
    };

    const onPointerDown = (e: PointerEvent) => {
      updatePointer(e.clientX, e.clientY);
      pulseRef.current = 0.92;
    };

    const onPointerLeave = () => {
      pointerActiveRef.current = false;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);
    window.addEventListener('blur', onPointerLeave);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('mouseleave', onPointerLeave);
      window.removeEventListener('blur', onPointerLeave);
    };
  }, [reducedMotion]);

  const webglActive = !reducedMotion && glInfo.supported && !contextLost;

  useEffect(() => {
    onWebGLStatusChange?.({ active: webglActive, reducedMotion });
  }, [webglActive, reducedMotion, onWebGLStatusChange]);

  const [delayedPause, setDelayedPause] = useState(false);

  const shouldHideOnView =
    activeView === 'discover' ||
    activeView === 'messages' ||
    activeView === 'profile';

  useEffect(() => {
    if (reducedMotion || isTabHidden) {
      setDelayedPause(true);
      return;
    }
    if (shouldHideOnView) {
      const t = window.setTimeout(() => setDelayedPause(true), 320);
      return () => window.clearTimeout(t);
    }
    setDelayedPause(false);
  }, [reducedMotion, isTabHidden, shouldHideOnView]);

  if (!webglActive) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 transition-opacity duration-300 ${
        shouldHideOnView ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <div ref={wrapperRef} className="h-full w-full transition-opacity duration-300">
        <CanvasErrorBoundary onError={() => setContextLost(true)}>
          <Canvas
            frameloop={reducedMotion || delayedPause ? 'demand' : 'always'}
            dpr={glInfo.isSoftware ? 1 : [1, 1.75]}
            camera={{ position: [0, 0.12, 5.1], fov: 38 }}
            gl={{
              alpha: true,
              antialias: !glInfo.isSoftware,
              powerPreference: 'high-performance',
            }}
            onCreated={({ gl }) => {
              gl.domElement.addEventListener('webglcontextlost', (e) => {
                e.preventDefault();
                setContextLost(true);
              });
              gl.domElement.addEventListener('webglcontextrestored', () => {
                setContextLost(false);
              });
            }}
          >
            <LivingCanvasParticles
              isDark={isDark}
              isSoftware={glInfo.isSoftware}
              reducedMotion={reducedMotion}
              activeView={activeView}
              pointerRef={pointerRef}
              pointerActiveRef={pointerActiveRef}
              pulseRef={pulseRef}
              canvasWrapperRef={wrapperRef}
            />
          </Canvas>
        </CanvasErrorBoundary>
      </div>
    </div>
  );
}
