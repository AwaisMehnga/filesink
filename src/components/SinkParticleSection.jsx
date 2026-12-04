import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import gsap from 'gsap';
import { Sparkles } from 'lucide-react';

const PARTICLE_COUNT = 5200;
const STAR_COUNT = 260;

const SHAPES = [
  {
    id: 0,
    code: '01',
    name: 'DROP',
    tag: 'ORIGINAL QUALITY',
    eyebrow: 'STEP 01',
    line1: 'DROP',
    line2: 'ANY',
    line3: 'FILE.',
    description:
      'Photos, videos, documents, or links. Drop them into filesink in full original quality with no compression.',
  },
  {
    id: 1,
    code: '02',
    name: 'PAIR',
    tag: 'WIFI OR HOTSPOT',
    eyebrow: 'STEP 02',
    line1: 'SCAN',
    line2: 'OR',
    line3: 'TYPE.',
    description:
      'Connect your phone and laptop on the same Wi-Fi or mobile hotspot in seconds with a QR or 6-character code.',
  },
  {
    id: 2,
    code: '03',
    name: 'SINK',
    tag: 'NOTHING SAVED',
    eyebrow: 'STEP 03',
    line1: 'ZERO',
    line2: 'TRACE',
    line3: 'LEFT.',
    description:
      'Private, encrypted, and open source. Your files are never saved online and rooms expire automatically.',
  },
];

// Shape 1: 3D Volumetric Sink Funnel / Vortex Drain
function generateSinkVortex(count) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const t = Math.pow(Math.random(), 0.72); // denser near drain neck
    const y = (t - 0.5) * 3.1;
    const radius = 0.24 + Math.pow(t, 1.85) * 1.95;
    const spiralArms = 6;
    const baseAngle = Math.random() * Math.PI * 2;
    const spiralTwist = t * 5.2 + (i % spiralArms) * ((Math.PI * 2) / spiralArms) * 0.15;
    const angle = baseAngle + spiralTwist;
    const jitter = (Math.random() - 0.5) * 0.12;

    positions[i * 3] = Math.cos(angle) * (radius + jitter);
    positions[i * 3 + 1] = y + (Math.random() - 0.5) * 0.08;
    positions[i * 3 + 2] = Math.sin(angle) * (radius + jitter);
  }
  return positions;
}

// Shape 2: 3D Isometric Encrypted File Cube + Inner Core Sphere
function generateFilePacket(count) {
  const positions = new Float32Array(count * 3);
  const half = 1.28;
  const edgeCount = Math.floor(count * 0.42);
  const faceCount = Math.floor(count * 0.36);

  for (let i = 0; i < count; i += 1) {
    let x;
    let y;
    let z;

    if (i < edgeCount) {
      // Crisp high-density cube edges
      const axis = i % 3;
      const a = (Math.random() - 0.5) * 2 * half;
      const s1 = Math.random() > 0.5 ? half : -half;
      const s2 = Math.random() > 0.5 ? half : -half;
      const n = (Math.random() - 0.5) * 0.06;
      if (axis === 0) {
        x = a;
        y = s1 + n;
        z = s2 + n;
      } else if (axis === 1) {
        x = s1 + n;
        y = a;
        z = s2 + n;
      } else {
        x = s1 + n;
        y = s2 + n;
        z = a;
      }
    } else if (i < edgeCount + faceCount) {
      // Cube faces
      const face = i % 6;
      const u = (Math.random() - 0.5) * 2 * half;
      const v = (Math.random() - 0.5) * 2 * half;
      const n = (Math.random() - 0.5) * 0.04;
      if (face === 0) [x, y, z] = [half + n, u, v];
      else if (face === 1) [x, y, z] = [-half + n, u, v];
      else if (face === 2) [x, y, z] = [u, half + n, v];
      else if (face === 3) [x, y, z] = [u, -half + n, v];
      else if (face === 4) [x, y, z] = [u, v, half + n];
      else [x, y, z] = [u, v, -half + n];
    } else {
      // Dense encrypted inner sphere core
      const r = 0.62 * Math.cbrt(Math.random());
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      x = r * Math.sin(phi) * Math.cos(theta);
      y = r * Math.sin(phi) * Math.sin(theta);
      z = r * Math.cos(phi);
    }

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
  }
  return positions;
}

// Shape 3: 3D Dual-Node P2P Bridge (Node A <=== Particle Beam ===> Node B)
function generateLanBridge(count) {
  const positions = new Float32Array(count * 3);
  const nodeACount = Math.floor(count * 0.34);
  const nodeBCount = Math.floor(count * 0.34);

  for (let i = 0; i < count; i += 1) {
    let x;
    let y;
    let z;

    if (i < nodeACount) {
      // Left 3D sphere node
      const r = 0.72 + (Math.random() - 0.5) * 0.14;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      x = -1.55 + r * Math.sin(phi) * Math.cos(theta);
      y = r * Math.sin(phi) * Math.sin(theta);
      z = r * Math.cos(phi);
    } else if (i < nodeACount + nodeBCount) {
      // Right 3D sphere node
      const r = 0.72 + (Math.random() - 0.5) * 0.14;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      x = 1.55 + r * Math.sin(phi) * Math.cos(theta);
      y = r * Math.sin(phi) * Math.sin(theta);
      z = r * Math.cos(phi);
    } else {
      // Swirling cylindrical data pipe connecting Node A and Node B
      const t = Math.random();
      x = (t - 0.5) * 3.1;
      const pinch = 0.16 + Math.abs(t - 0.5) * 0.55;
      const angle = t * 14 + Math.random() * Math.PI * 2;
      y = Math.cos(angle) * pinch + (Math.random() - 0.5) * 0.08;
      z = Math.sin(angle) * pinch + (Math.random() - 0.5) * 0.08;
    }

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
  }
  return positions;
}

const VERTEX_SHADER = `
  uniform float uTime;
  uniform float uMorph;
  uniform float uExplode;
  uniform float uPixelRatio;
  uniform vec2 uMouse;

  attribute vec3 aTarget;
  attribute vec3 aExplodeDir;
  attribute float aSeed;
  attribute float aTone;

  varying float vTone;
  varying float vAlpha;

  void main() {
    // Interpolate between current shape and target shape
    vec3 pos = mix(position, aTarget, uMorph);

    // Explode outward into swirling 3D starfield during morph transition
    float swirl = uExplode * (2.4 + aSeed * 1.6);
    float cs = cos(swirl);
    float sn = sin(swirl);
    vec3 dispersed = pos + aExplodeDir * uExplode * (2.6 + aSeed * 2.2);
    pos = vec3(
      dispersed.x * cs - dispersed.z * sn,
      dispersed.y + sin(uTime * 1.5 + aSeed * 6.28) * 0.04,
      dispersed.x * sn + dispersed.z * cs
    );

    // Subtle breathing + mouse repulsion in view-aligned XY
    pos.x += sin(uTime * 0.9 + aSeed * 12.0) * 0.025;
    pos.y += cos(uTime * 0.8 + aSeed * 9.0) * 0.025;

    vec2 toMouse = pos.xy - uMouse * 2.2;
    float mDist = length(toMouse);
    if (mDist < 0.95 && mDist > 0.001) {
      float push = (1.0 - mDist / 0.95) * 0.32;
      pos.xy += normalize(toMouse) * push;
      pos.z += push * 0.6;
    }

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float depthScale = 1.0 / max(0.8, -mvPosition.z);
    gl_PointSize = (13.0 + aSeed * 12.0) * depthScale * uPixelRatio;

    vTone = aTone;
    vAlpha = clamp(0.45 + depthScale * 2.1 - uExplode * 0.2, 0.18, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  varying float vTone;
  varying float vAlpha;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float dist = length(centered);
    if (dist > 0.5) discard;

    // Crisp luminous core with soft metallic edge
    float strength = smoothstep(0.5, 0.08, dist);

    // Pure monochrome titanium/silver/white palette (matches boxy Swiss identity)
    vec3 silver = vec3(0.72, 0.74, 0.78);
    vec3 pureWhite = vec3(1.0, 1.0, 1.0);
    vec3 warmGraphite = vec3(0.88, 0.86, 0.82);

    vec3 color = vTone > 0.66
      ? pureWhite
      : (vTone > 0.33 ? warmGraphite : silver);

    gl_FragColor = vec4(color, strength * vAlpha);
  }
`;

export default function SinkParticleSection() {
  const sectionRef = useRef(null);
  const mountRef = useRef(null);
  const [activeShape, setActiveShape] = useState(0);
  const [isMorphing, setIsMorphing] = useState(false);

  const morphControllerRef = useRef(null);

  const triggerMorph = useCallback((nextIdx) => {
    morphControllerRef.current?.morphTo(nextIdx);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    const section = sectionRef.current;
    if (!container || !section) return undefined;

    let renderer = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      return undefined;
    }

    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pixelRatio);
    renderer.setClearColor(0x0a0a0a, 1);
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      46,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      50,
    );
    camera.position.set(0, 0.15, 5.4);

    // Precompute all 3 sculpted 3D point clouds
    const shapeBuffers = [
      generateSinkVortex(PARTICLE_COUNT),
      generateFilePacket(PARTICLE_COUNT),
      generateLanBridge(PARTICLE_COUNT),
    ];

    const explodeDirs = new Float32Array(PARTICLE_COUNT * 3);
    const seeds = new Float32Array(PARTICLE_COUNT);
    const tones = new Float32Array(PARTICLE_COUNT);

    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      explodeDirs[i * 3] = Math.sin(phi) * Math.cos(theta);
      explodeDirs[i * 3 + 1] = Math.sin(phi) * Math.sin(theta);
      explodeDirs[i * 3 + 2] = Math.cos(phi);
      seeds[i] = Math.random();
      tones[i] = Math.random();
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(shapeBuffers[0]), 3));
    geometry.setAttribute('aTarget', new THREE.BufferAttribute(new Float32Array(shapeBuffers[0]), 3));
    geometry.setAttribute('aExplodeDir', new THREE.BufferAttribute(explodeDirs, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geometry.setAttribute('aTone', new THREE.BufferAttribute(tones, 1));

    const uniforms = {
      uTime: { value: 0 },
      uMorph: { value: 0 },
      uExplode: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uMouse: { value: new THREE.Vector2(99, 99) },
    };

    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geometry, material);
    // Offset slightly right on desktop so left editorial typography has clean breathing room
    const updateSculptureOffset = () => {
      points.position.x = container.clientWidth >= 768 ? 0.95 : 0;
    };
    updateSculptureOffset();
    scene.add(points);

    // Subtle deep background starfield (just like the Reel)
    const starPositions = new Float32Array(STAR_COUNT * 3);
    for (let i = 0; i < STAR_COUNT; i += 1) {
      starPositions[i * 3] = (Math.random() - 0.5) * 14;
      starPositions[i * 3 + 1] = (Math.random() - 0.5) * 9;
      starPositions[i * 3 + 2] = -2 - Math.random() * 6;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.035,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Interactive rotation state smoothed via GSAP quickTo
    const rotState = { x: 0.18, y: 0 };
    const rotXTo = gsap.quickTo(rotState, 'x', { duration: 0.65, ease: 'power3.out' });
    const rotYTo = gsap.quickTo(rotState, 'y', { duration: 0.65, ease: 'power3.out' });

    let currentIdx = 0;
    let morphTl = null;

    const morphTo = (nextIdx) => {
      const targetIdx = ((nextIdx % shapeBuffers.length) + shapeBuffers.length) % shapeBuffers.length;
      if (targetIdx === currentIdx && !morphTl?.isActive()) {
        // Still allow an explode-and-reassemble burst if clicking current shape
        if (morphTl) morphTl.kill();
        setIsMorphing(true);
        morphTl = gsap.timeline({ onComplete: () => setIsMorphing(false) });
        morphTl
          .to(uniforms.uExplode, { value: 0.85, duration: 0.48, ease: 'power2.out' })
          .to(uniforms.uExplode, { value: 0, duration: 0.95, ease: 'power3.inOut' });
        return;
      }

      if (morphTl) morphTl.kill();

      const posAttr = geometry.getAttribute('position');
      const targetAttr = geometry.getAttribute('aTarget');

      // Bake current visual shape into `position`, load next into `aTarget`
      posAttr.array.set(shapeBuffers[currentIdx]);
      posAttr.needsUpdate = true;
      targetAttr.array.set(shapeBuffers[targetIdx]);
      targetAttr.needsUpdate = true;

      uniforms.uMorph.value = 0;
      currentIdx = targetIdx;
      setActiveShape(targetIdx);
      setIsMorphing(true);

      // Reel-accurate choreography: Explode -> Disperse Starfield -> Re-assemble into new 3D shape
      morphTl = gsap.timeline({
        onComplete: () => {
          posAttr.array.set(shapeBuffers[targetIdx]);
          posAttr.needsUpdate = true;
          uniforms.uMorph.value = 0;
          setIsMorphing(false);
        },
      });

      morphTl
        .to(uniforms.uExplode, { value: 1.0, duration: 0.55, ease: 'power2.out' }, 0)
        .to(uniforms.uMorph, { value: 1.0, duration: 1.25, ease: 'power3.inOut' }, 0.25)
        .to(uniforms.uExplode, { value: 0.0, duration: 0.95, ease: 'power3.inOut' }, 0.6);
    };

    morphControllerRef.current = {
      morphTo,
      next: () => morphTo(currentIdx + 1),
    };

    const onPointerMove = (e) => {
      const rect = container.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      rotXTo(0.18 - ny * 0.42);
      rotYTo(nx * 0.58);
      uniforms.uMouse.value.set(nx - (container.clientWidth >= 768 ? 0.35 : 0), ny);
    };

    const onPointerLeave = () => {
      rotXTo(0.18);
      rotYTo(0);
      uniforms.uMouse.value.set(99, 99);
    };

    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerleave', onPointerLeave);

    const onResize = () => {
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      updateSculptureOffset();
    };
    window.addEventListener('resize', onResize);

    // Pause render loop when scrolled out of view
    let isVisible = true;
    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    observer.observe(section);

    let rafId = null;
    let startTime = performance.now();

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      if (!isVisible) return;

      const elapsed = (performance.now() - startTime) * 0.001;
      uniforms.uTime.value = elapsed;

      points.rotation.x = rotState.x;
      points.rotation.y = rotState.y + elapsed * 0.22;
      stars.rotation.y = elapsed * 0.025;
      stars.rotation.x = rotState.x * 0.15;

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      if (morphTl) morphTl.kill();
      observer.disconnect();
      window.removeEventListener('resize', onResize);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);
      geometry.dispose();
      material.dispose();
      starGeo.dispose();
      starMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      morphControllerRef.current = null;
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      id="sandbox"
      className="border-b border-black bg-white px-4 py-16 sm:px-6 sm:py-24"
    >
      <div className="mx-auto max-w-6xl">
        {/* Top Section Header */}
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-zinc-500">
              02 THE FILESINK SOLUTION
            </p>
            <h2 className="font-display mt-2 text-4xl font-bold uppercase tracking-[-0.05em] text-black sm:text-6xl">
              BUILT AROUND YOUR FILES.
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {SHAPES.map((s) => (
              <button
                key={s.id}
                type="button"
                data-cursor="MORPH"
                onClick={() => triggerMorph(s.id)}
                className={`border border-black px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.18em] transition-colors ${
                  activeShape === s.id
                    ? 'bg-black text-white'
                    : 'bg-white text-black hover:bg-zinc-100'
                }`}
              >
                {s.code} {s.name}
              </button>
            ))}
          </div>
        </div>

        {/* Obsidian Boxy 3D Stage */}
        <div className="relative overflow-hidden border-2 border-black bg-[#0a0a0a] text-white box-shadow-hard">
          {/* Top HUD */}
          <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-b border-white/15 bg-black/80 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400 backdrop-blur-xs">
            <span className="inline-flex items-center gap-2 text-white">
              <Sparkles size={12} />
              MOVE TO ORBIT • CLICK TO SWITCH VIEW
            </span>
            <span className="border border-white/30 px-2 py-0.5 text-white">
              {SHAPES[activeShape].code} • {SHAPES[activeShape].tag}
            </span>
          </div>

          {/* 3D WebGL Canvas + Editorial Typography Overlay */}
          <div className="relative h-[430px] w-full sm:h-[520px]">
            <div
              ref={mountRef}
              data-cursor="MORPH"
              onClick={() => morphControllerRef.current?.next()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  morphControllerRef.current?.next();
                }
              }}
              aria-label="Click to switch 3D view"
              className="absolute inset-0 cursor-pointer"
            />

            {/* Left Dynamic Hollow + Solid Typography Overlay (updates per active view) */}
            <div className="pointer-events-none relative z-10 flex h-full max-w-md flex-col justify-between p-6 sm:p-10">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-zinc-400">
                  {SHAPES[activeShape].eyebrow}
                </p>
                <div className="font-display mt-3 text-5xl leading-[0.88] font-bold uppercase tracking-[-0.05em] sm:text-6xl">
                  <span
                    className="block"
                    style={{
                      WebkitTextStroke: '1.5px #ffffff',
                      color: 'transparent',
                    }}
                  >
                    {SHAPES[activeShape].line1}
                  </span>
                  <span className="block text-white">{SHAPES[activeShape].line2}</span>
                  <span className="block text-white">{SHAPES[activeShape].line3}</span>
                </div>
                <p className="mt-4 max-w-xs text-xs leading-6 text-zinc-300">
                  {SHAPES[activeShape].description}
                </p>
              </div>

              <div className="pointer-events-auto flex items-center gap-3">
                <button
                  type="button"
                  data-cursor="MORPH"
                  onClick={() => morphControllerRef.current?.next()}
                  className="border border-white bg-white px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.2em] text-black transition-colors hover:bg-black hover:text-white"
                >
                  {isMorphing ? 'SWITCHING...' : 'NEXT VIEW ->'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
