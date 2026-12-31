/*
 * 2027 · Celestial Atelier — real-time 3D particle sky for the 2027 countdown.
 * Three.js + custom GLSL. Everything is local; no external network requests.
 */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const TAU = Math.PI * 2;
const STORAGE_KEY = "charlesfu-2027-sky-v2";
const LAYER_KEYS = ["aurora", "snow", "meteors", "fireworks"];
const MODE_KEYS = ["2027", "tree"];
const TEXT_WORLD_WIDTH = 4.7;
const TREE_HEIGHT = 3.85;
const TREE_RADIUS = 1.58;
const TREE_DISPLAY_SCALE = 0.82;
const TREE_TOP_Y = TREE_HEIGHT * 0.42;
const TREE_STAR_Y = (TREE_TOP_Y + 0.3) * TREE_DISPLAY_SCALE;
const CAMERA_Z = 10;
const FIREWORK_PALETTE = [
  [1.0, 0.74, 0.4],
  [0.96, 0.88, 0.78],
  [0.68, 0.56, 1.0],
  [0.46, 0.7, 1.0],
  [1.0, 0.58, 0.62],
  [0.55, 0.9, 0.8],
];
const METEOR_COLORS = [
  [1.0, 0.96, 0.88],
  [0.72, 0.84, 1.0],
  [0.82, 0.74, 1.0],
];

const GLOW_FRAGMENT = `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c) * 2.0;
    if (d > 1.0) discard;
    float core = exp(-d * d * 6.4);
    float body = smoothstep(1.0, 0.0, d);
    float alpha = (core * 0.9 + body * body * 0.17) * vAlpha;
    if (alpha < 0.003) discard;
    gl_FragColor = vec4(vColor * (0.7 + core * 0.74), alpha);
  }
`;

const SCULPTURE_VERTEX = `
  uniform float uTime;
  uniform float uForm;
  uniform float uMorph;
  uniform float uPointScale;
  uniform float uPixelRatio;
  uniform float uCelebrate;
  attribute vec3 aTree;
  attribute vec3 aScatter;
  attribute vec3 aColorA;
  attribute vec3 aColorB;
  attribute float aSizeA;
  attribute float aSizeB;
  attribute float aSeed;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float form = smoothstep(0.0, 1.0, uForm);
    float morph = smoothstep(0.0, 1.0, uMorph);
    vec3 textPos = mix(aScatter, position, form);

    float entry = sin(form * 3.14159265) * (1.0 - form * 0.35);
    textPos.x += sin(aSeed * 37.0 + uTime * 0.42) * entry * 0.85;
    textPos.y += cos(aSeed * 29.0 + uTime * 0.36) * entry * 0.65;
    textPos.z += sin(aSeed * 23.0 + uTime * 0.31) * entry * 1.0;

    vec3 p = mix(textPos, aTree * 0.82, morph);
    float arc = sin(morph * 3.14159265);
    p.x += sin(aSeed * 41.0 + 0.7) * arc * 0.34;
    p.y += cos(aSeed * 33.0 + 1.9) * arc * 0.34;
    p.z += sin(aSeed * 27.0) * arc * 0.6;

    p.x += sin(uTime * 0.32 + aSeed * 6.2831) * 0.018;
    p.y += cos(uTime * 0.27 + aSeed * 4.13) * 0.018;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float twinkle = 0.74 + 0.26 * sin(uTime * (0.55 + aSeed * 1.5) + aSeed * 41.0);
    float size = mix(aSizeA, aSizeB, morph) * uPointScale * (9.5 / max(3.5, -mv.z));
    size *= (0.84 + 0.26 * twinkle) * (1.0 + 0.1 * uCelebrate) * (1.0 - 0.24 * arc);
    gl_PointSize = clamp(size, 1.0, 38.0 * uPixelRatio);

    float depthLight = mix(0.68, 1.0, smoothstep(-0.5, 0.55, p.z));
    vAlpha = form * twinkle * depthLight * (1.0 - 0.26 * arc) * mix(0.86, 1.0, morph) * 0.88;
    vColor = mix(aColorA, aColorB, morph) * (0.68 + 0.38 * twinkle) * (1.0 + 0.16 * uCelebrate);
  }
`;

const DUST_VERTEX = `
  uniform float uTime;
  uniform float uPointScale;
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aSeed;
  attribute float aSpeed;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    p.x += sin(uTime * 0.11 * aSpeed + aSeed * 13.0) * 0.38;
    p.y += cos(uTime * 0.09 * aSpeed + aSeed * 9.0) * 0.28;
    p.z += sin(uTime * 0.07 * aSpeed + aSeed * 17.0) * 0.42;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float twinkle = 0.64 + 0.36 * sin(uTime * (0.35 + aSeed * 1.4) + aSeed * 31.0);
    float depth = clamp(1.0 - (-mv.z - 5.0) / 19.0, 0.22, 1.0);
    gl_PointSize = clamp(aSize * uPointScale * (9.5 / max(4.0, -mv.z)) * (0.72 + 0.35 * twinkle), 1.0, 18.0 * uPixelRatio);
    vAlpha = twinkle * depth * 0.7;
    vColor = aColor * (0.42 + 0.36 * twinkle);
  }
`;

const RING_VERTEX = `
  uniform float uTime;
  uniform float uPointScale;
  uniform float uPixelRatio;
  uniform float uMorph;
  attribute float aAngle;
  attribute float aRadius;
  attribute float aY;
  attribute float aSpeed;
  attribute float aSize;
  attribute float aSeed;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float ang = aAngle + uTime * aSpeed;
    vec3 p = vec3(cos(ang) * aRadius, aY + sin(ang * 2.0 + aSeed * 6.0 + uTime * 0.25) * 0.055, sin(ang) * aRadius * 0.92);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float twinkle = 0.64 + 0.36 * sin(uTime * (0.45 + aSeed * 1.35) + aSeed * 17.0);
    float distance = max(2.0, -mv.z);
    gl_PointSize = clamp(aSize * uPointScale * (9.5 / distance) * (0.78 + 0.28 * twinkle), 1.0, 26.0 * uPixelRatio);
    float depth = clamp(1.0 - (distance - 5.0) / 12.5, 0.34, 1.0);
    vAlpha = twinkle * depth * (1.0 - uMorph * 0.64) * 0.9;
    vColor = aColor * (0.62 + 0.44 * twinkle) * (1.0 - uMorph * 0.26);
  }
`;

const AURORA_VERTEX = `
  uniform float uTime;
  uniform float uAmp;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 p = position;
    p.z += (sin(uv.x * 5.2 + uTime * 0.16) * 0.75 + sin(uv.x * 11.0 - uTime * 0.11 + uv.y * 1.5) * 0.35) * uAmp;
    p.y += sin(uv.x * 4.0 + uTime * 0.13) * 0.34 * uAmp;
    p.x += sin(uv.y * 3.0 + uTime * 0.1) * 0.24 * uAmp;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const AURORA_FRAGMENT = `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uFocus;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  varying vec2 vUv;

  void main() {
    float x = vUv.x;
    float y = vUv.y;
    float edge = smoothstep(0.0, 0.2, x) * smoothstep(1.0, 0.8, x);
    float verticalEdge = smoothstep(0.015, 0.26, y);
    float focus = mix(1.0, smoothstep(0.1, 0.7, x), uFocus);
    float baseline = 0.61 + 0.085 * sin(x * 7.0 + uTime * 0.22) + 0.032 * sin(x * 15.0 - uTime * 0.17);
    float d = baseline - y;
    float body = smoothstep(-0.055, 0.09, d) * exp(-max(d, 0.0) * 3.1);
    float rays = 0.5 + 0.24 * sin(x * 74.0 + sin(x * 15.0 - uTime * 0.24) * 3.1 + uTime * 0.2)
      + 0.2 * sin(x * 33.0 - uTime * 0.13 + y * 3.0);
    rays = max(rays, 0.08);
    float layers = 0.8 + 0.2 * sin(x * 17.0 + y * 7.0 + uTime * 0.18);
    vec3 col = mix(uColorA, uColorB, smoothstep(0.0, 0.55, d));
    col = mix(col, uColorC, smoothstep(0.12, 0.9, x) * 0.52 + y * 0.12);
    float alpha = body * rays * edge * focus * layers * verticalEdge * uOpacity;
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(col * (0.62 + 0.38 * rays), alpha);
  }
`;

const SNOW_VERTEX = `
  uniform float uTime;
  uniform float uPointScale;
  uniform float uPixelRatio;
  uniform float uSnowOpacity;
  attribute float aSpeed;
  attribute float aPhase;
  attribute float aSize;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float range = 16.0;
    p.y = mod(position.y - uTime * aSpeed + range * 0.5, range) - range * 0.5;
    p.x += sin(uTime * 0.19 + aPhase * 6.283 + position.y * 0.22) * 0.55 + sin(uTime * 0.11 + aPhase * 13.0) * 0.2;
    p.z += cos(uTime * 0.15 + aPhase * 6.283 + position.x * 0.18) * 0.4;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float distance = max(2.0, -mv.z);
    float nearFade = smoothstep(3.0, 5.0, distance);
    float farFade = 1.0 - smoothstep(15.0, 24.0, distance);
    float depth = clamp(1.0 - (distance - 6.0) / 17.0, 0.3, 1.0);
    float twinkle = 0.42 + 0.36 * (0.5 + 0.5 * sin(uTime * (0.35 + aPhase * 0.6) + aPhase * 30.0));
    gl_PointSize = clamp(aSize * uPointScale * (9.5 / distance) * (0.88 + 0.2 * twinkle), 1.0, 34.0 * uPixelRatio);
    vAlpha = nearFade * farFade * depth * uSnowOpacity * twinkle;
    vColor = mix(vec3(0.72, 0.86, 1.0), vec3(1.0, 0.96, 0.9), aPhase) * 1.0;
  }
`;

const STREAK_VERTEX = `
  uniform vec3 uHead;
  uniform vec3 uDir;
  uniform float uTailLength;
  uniform float uProgress;
  uniform float uOpacity;
  uniform float uPointScale;
  uniform float uPixelRatio;
  uniform float uHeadSize;
  uniform vec3 uColor;
  attribute float aT;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 p = uHead - uDir * (uTailLength * aT);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float sizeMix = mix(uHeadSize, 0.55, aT);
    gl_PointSize = clamp(sizeMix * uPointScale * (9.5 / max(2.0, -mv.z)) * (0.72 + 0.45 * uProgress), 1.0, 30.0 * uPixelRatio);
    vAlpha = uOpacity * pow(1.0 - aT, 1.58) * (0.64 + 0.36 * uProgress);
    vColor = uColor * (1.0 + (1.0 - aT) * 0.9);
  }
`;

const BURST_VERTEX = `
  uniform vec3 uCenter;
  uniform float uAge;
  uniform float uLife;
  uniform float uPointScale;
  uniform float uPixelRatio;
  uniform float uGravity;
  attribute vec3 aDir;
  attribute vec3 aColor;
  attribute float aSpeed;
  attribute float aSize;
  attribute float aSeed;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float t = uAge;
    vec3 p = uCenter + aDir * aSpeed * t * (1.0 - 0.24 * t) + vec3(0.0, -uGravity * t * t, 0.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float remain = clamp(1.0 - t / uLife, 0.0, 1.0);
    float twinkle = 0.72 + 0.28 * sin(aSeed * 43.0 + t * 24.0);
    gl_PointSize = clamp(aSize * 2.6 * uPointScale * (9.5 / max(2.5, -mv.z)) * (0.5 + remain * 0.8), 1.0, 36.0 * uPixelRatio);
    vAlpha = pow(remain, 1.45) * twinkle;
    vColor = aColor * (0.78 + 0.5 * remain);
  }
`;

const canvas = document.getElementById("scene-canvas");
const audio = document.getElementById("fireworks-audio");
const soundButton = document.getElementById("sound-toggle");
const soundLabel = document.getElementById("sound-label");
const launchButton = document.getElementById("launch-firework");
const lab = document.getElementById("sky-lab");
const labToggle = document.getElementById("sky-lab-toggle");
const labPanel = document.getElementById("sky-lab-panel");
const labClose = document.getElementById("sky-lab-close");
const layerButtons = lab ? Array.from(lab.querySelectorAll("[data-layer]")) : [];
const modeButtons = lab ? Array.from(lab.querySelectorAll("[data-mode]")) : [];
const motionQuery = typeof window.matchMedia === "function"
  ? window.matchMedia("(prefers-reduced-motion: reduce)")
  : null;

let motionReduced = Boolean(motionQuery && motionQuery.matches);
let celebrating = document.documentElement.dataset.state === "celebration";
let heroInView = true;
let soundOn = false;
let soundPending = false;
let webglAvailable = false;

const state = loadState();
const stage = {
  width: window.innerWidth,
  height: window.innerHeight,
  pixelRatio: 1,
  pointScale: 1,
  stacked: window.innerWidth < 960,
  cx: window.innerWidth * 0.7,
  cy: window.innerHeight * 0.47,
  widthPx: 500,
  reserve: 0,
};

let renderer = null;
let scene = null;
let camera = null;
let composer = null;
let bloomPass = null;
let ambientTime = 0;
let introProgress = 0;
let lastFrameClock = 0;
let frameHandle = 0;
let sculpture = null;
let sculptureMaterial = null;
let rings = null;
let ringsMaterial = null;
let starSprite = null;
let starMaterial = null;
let dust = null;
let dustMaterial = null;
let auroraGroup = null;
let auroraVeils = [];
let auroraStrength = 0;
let snowPoints = null;
let snowMaterial = null;
let snowStrength = 0;
let morphCurrent = state.mode === "tree" ? 1 : 0;
let morphTransition = null;
let celebrateStrength = 0;
let nextFireworkIn = 1.6;
let meteorTimer = 1.5;
let pointerTarget = { x: 0, y: 0 };
let pointerCurrent = { x: 0, y: 0 };
let glowTexture = null;
let starTexture = null;
let rockets = [];
let bursts = [];
let meteorPool = [];
let pointScaleMaterials = [];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function random(min, max) {
  return Math.random() * (max - min) + min;
}

function mulberry32(seed) {
  let value = seed >>> 0;
  return function () {
    value = (value + 0x6d2b79f5) | 0;
    let t = Math.imul(value ^ (value >>> 15), 1 | value);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function loadState() {
  const fallback = {
    mode: "2027",
    layers: { aurora: true, snow: true, meteors: true, fireworks: true },
  };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return fallback;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return fallback;
    }
    if (MODE_KEYS.includes(parsed.mode)) {
      fallback.mode = parsed.mode;
    }
    if (parsed.layers && typeof parsed.layers === "object") {
      LAYER_KEYS.forEach(function (key) {
        if (typeof parsed.layers[key] === "boolean") {
          fallback.layers[key] = parsed.layers[key];
        }
      });
    }
  } catch (error) {
    // localStorage can be unavailable in private or restricted contexts.
  }
  return fallback;
}

function saveState() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    // Preferences stay in memory when storage is unavailable.
  }
}

function cloneLayers() {
  return {
    aurora: Boolean(state.layers.aurora),
    snow: Boolean(state.layers.snow),
    meteors: Boolean(state.layers.meteors),
    fireworks: Boolean(state.layers.fireworks),
  };
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function screenToWorldAtZ(screenX, screenY, z) {
  const tanHalf = Math.tan(THREE.MathUtils.degToRad((camera ? camera.fov : 38) / 2));
  const distance = CAMERA_Z - z;
  const ndcX = (screenX / stage.width) * 2 - 1;
  const ndcY = 1 - (screenY / stage.height) * 2;
  return new THREE.Vector3(
    ndcX * (stage.width / stage.height) * tanHalf * distance,
    ndcY * tanHalf * distance,
    z
  );
}

function makeGlowCanvas(size) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const radius = size / 2;
  const gradient = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.13, "rgba(255,248,236,0.88)");
  gradient.addColorStop(0.38, "rgba(255,238,214,0.26)");
  gradient.addColorStop(1, "rgba(255,238,214,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function makeStarCanvas(size) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const center = size / 2;
  const glow = ctx.createRadialGradient(center, center, 0, center, center, size * 0.36);
  glow.addColorStop(0, "rgba(255,250,235,1)");
  glow.addColorStop(0.18, "rgba(255,233,190,0.85)");
  glow.addColorStop(0.55, "rgba(255,215,150,0.2)");
  glow.addColorStop(1, "rgba(255,215,150,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  ctx.globalCompositeOperation = "lighter";
  ctx.translate(center, center);
  function ray(angle, length, width) {
    ctx.save();
    ctx.rotate(angle);
    const gradient = ctx.createLinearGradient(-length, 0, length, 0);
    gradient.addColorStop(0, "rgba(255,245,225,0)");
    gradient.addColorStop(0.46, "rgba(255,245,225,0.92)");
    gradient.addColorStop(0.5, "rgba(255,255,250,1)");
    gradient.addColorStop(0.54, "rgba(255,245,225,0.92)");
    gradient.addColorStop(1, "rgba(255,245,225,0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(-length, 0);
    ctx.lineTo(0, -width);
    ctx.lineTo(length, 0);
    ctx.lineTo(0, width);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ray(0, size * 0.45, size * 0.026);
  ray(Math.PI / 2, size * 0.45, size * 0.026);
  ray(Math.PI / 4, size * 0.25, size * 0.018);
  ray(-Math.PI / 4, size * 0.25, size * 0.018);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return c;
}

function buildDust(count) {
  const rng = mulberry32(0x5eed2027);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const seeds = new Float32Array(count);
  const speeds = new Float32Array(count);
  const palette = [
    [0.74, 0.85, 1.0],
    [1.0, 0.92, 0.8],
    [0.76, 0.72, 1.0],
  ];
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (rng() - 0.5) * 24;
    positions[i * 3 + 1] = (rng() - 0.5) * 13.5;
    positions[i * 3 + 2] = -15 + rng() * 18;
    const color = palette[Math.floor(rng() * palette.length)];
    colors[i * 3] = color[0];
    colors[i * 3 + 1] = color[1];
    colors[i * 3 + 2] = color[2];
    sizes[i] = 0.55 + Math.pow(rng(), 2) * 1.15;
    seeds[i] = rng();
    speeds[i] = 0.5 + rng() * 1.2;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPointScale: { value: 1 },
      uPixelRatio: { value: 1 },
    },
    vertexShader: DUST_VERTEX,
    fragmentShader: GLOW_FRAGMENT,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 1;
  return { points: points, material: material };
}

function createAuroraVeil(definition, index) {
  const geometry = new THREE.PlaneGeometry(24, 10, 92, 28);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAmp: { value: definition.amp },
      uOpacity: { value: 0 },
      uFocus: { value: stage.stacked ? 0.25 : 0.9 },
      uColorA: { value: new THREE.Color(definition.colors[0][0], definition.colors[0][1], definition.colors[0][2]) },
      uColorB: { value: new THREE.Color(definition.colors[1][0], definition.colors[1][1], definition.colors[1][2]) },
      uColorC: { value: new THREE.Color(definition.colors[2][0], definition.colors[2][1], definition.colors[2][2]) },
    },
    vertexShader: AURORA_VERTEX,
    fragmentShader: AURORA_FRAGMENT,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(definition.position[0], definition.position[1], definition.position[2]);
  mesh.rotation.set(0, definition.rotationY, definition.rotationZ);
  mesh.renderOrder = 0;
  mesh.frustumCulled = false;
  mesh.userData.baseOpacity = definition.opacity;
  mesh.userData.index = index;
  return mesh;
}

function buildAurora() {
  const group = new THREE.Group();
  const definitions = [
    {
      position: [2.0, 2.15, -8.6],
      rotationY: -0.08,
      rotationZ: -0.085,
      amp: 1.0,
      opacity: 0.31,
      colors: [[0.22, 0.9, 0.68], [0.3, 0.37, 0.95], [0.62, 0.4, 0.95]],
    },
    {
      position: [4.0, 3.2, -11.2],
      rotationY: 0.12,
      rotationZ: 0.11,
      amp: 0.9,
      opacity: 0.17,
      colors: [[0.22, 0.62, 0.9], [0.42, 0.32, 0.9], [0.9, 0.52, 0.66]],
    },
    {
      position: [-2.4, 1.8, -13.4],
      rotationY: -0.18,
      rotationZ: 0.06,
      amp: 0.8,
      opacity: 0.1,
      colors: [[0.2, 0.7, 0.68], [0.32, 0.34, 0.72], [0.55, 0.38, 0.8]],
    },
  ];
  auroraVeils = definitions.map(function (definition, index) {
    const veil = createAuroraVeil(definition, index);
    group.add(veil);
    return veil;
  });
  group.renderOrder = 0;
  return group;
}

function buildSnow(count) {
  const rng = mulberry32(0x51f0a2027);
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const phases = new Float32Array(count);
  const sizes = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (rng() - 0.5) * 23;
    positions[i * 3 + 1] = rng() * 16;
    positions[i * 3 + 2] = -12.5 + rng() * 17;
    speeds[i] = 0.9 + rng() * 1.5;
    phases[i] = rng();
    sizes[i] = 0.7 + Math.pow(rng(), 2.2) * 2.0 + (rng() < 0.035 ? 1.3 : 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPointScale: { value: 1 },
      uPixelRatio: { value: 1 },
      uSnowOpacity: { value: 0 },
    },
    vertexShader: SNOW_VERTEX,
    fragmentShader: GLOW_FRAGMENT,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 7;
  return { points: points, material: material, count: count };
}

function buildRings(count) {
  const rng = mulberry32(0x2027c1e1);
  const positions = new Float32Array(count * 3);
  const angles = new Float32Array(count);
  const radii = new Float32Array(count);
  const heights = new Float32Array(count);
  const speeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const seeds = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const ringRadii = [2.1, 2.65, 3.2];
  const ringSpeeds = [0.095, -0.07, 0.048];
  const palette = [
    [0.54, 0.72, 1.0],
    [1.0, 0.72, 0.38],
    [0.6, 0.48, 1.0],
  ];
  for (let i = 0; i < count; i += 1) {
    const roll = rng();
    const ring = roll < 0.38 ? 0 : roll < 0.72 ? 1 : 2;
    angles[i] = rng() * TAU;
    radii[i] = ringRadii[ring] + (rng() + rng() - 1) * (rng() < 0.06 ? 0.22 : 0.045);
    heights[i] = (rng() - 0.5) * 0.085;
    speeds[i] = ringSpeeds[ring] + (rng() - 0.5) * 0.014;
    sizes[i] = 0.68 + Math.pow(rng(), 1.7) * 1.0 + (rng() < 0.06 ? 1.05 : 0);
    seeds[i] = rng();
    const color = palette[Math.floor(rng() * palette.length)];
    const bright = 0.68 + rng() * 0.34;
    colors[i * 3] = color[0] * bright;
    colors[i * 3 + 1] = color[1] * bright;
    colors[i * 3 + 2] = color[2] * bright;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aAngle", new THREE.BufferAttribute(angles, 1));
  geometry.setAttribute("aRadius", new THREE.BufferAttribute(radii, 1));
  geometry.setAttribute("aY", new THREE.BufferAttribute(heights, 1));
  geometry.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPointScale: { value: 1 },
      uPixelRatio: { value: 1 },
      uMorph: { value: morphCurrent },
    },
    vertexShader: RING_VERTEX,
    fragmentShader: GLOW_FRAGMENT,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 5;
  return { points: points, material: material, count: count };
}

function weightedPick(roll, palette, weights) {
  let total = 0;
  for (let i = 0; i < weights.length; i += 1) {
    total += weights[i];
    if (roll <= total) {
      return palette[i];
    }
  }
  return palette[palette.length - 1];
}

function buildTreePoints(count, rng) {
  const points = [];
  const bodyCount = Math.floor(count * 0.58);
  const garlandCount = Math.floor(count * 0.26);
  const lightCount = count - bodyCount - garlandCount;
  const bodyColors = [
    [0.22, 0.85, 0.62],
    [0.15, 0.62, 0.55],
    [0.38, 0.9, 0.76],
    [0.2, 0.55, 0.75],
  ];
  const lightColors = [
    [1.0, 0.76, 0.4],
    [1.0, 0.62, 0.56],
    [0.74, 0.66, 1.0],
    [1.0, 0.9, 0.76],
    [0.6, 0.95, 0.8],
  ];

  for (let i = 0; i < bodyCount; i += 1) {
    const t = Math.sqrt(rng());
    const radial = (rng() < 0.55 ? 0.84 + rng() * 0.16 : Math.sqrt(rng()) * 0.86) * t * TREE_RADIUS;
    const angle = rng() * TAU;
    const color = bodyColors[Math.floor(rng() * bodyColors.length)];
    points.push({
      x: Math.cos(angle) * radial,
      y: TREE_TOP_Y - t * TREE_HEIGHT + (rng() - 0.5) * 0.028,
      z: Math.sin(angle) * radial,
      color: color,
      size: 0.9 + rng() * 0.95,
    });
  }

  for (let i = 0; i < garlandCount; i += 1) {
    const t = (i + 0.5) / garlandCount;
    const angle = t * TAU * 9 + 0.75;
    const radius = t * TREE_RADIUS * (0.975 + rng() * 0.035);
    const color = i % 4 === 0 ? [1.0, 0.78, 0.44] : [0.62, 1.0, 0.84];
    points.push({
      x: Math.cos(angle) * radius,
      y: TREE_TOP_Y - t * TREE_HEIGHT,
      z: Math.sin(angle) * radius,
      color: color,
      size: 1.15 + rng() * 0.88,
    });
  }

  for (let i = 0; i < lightCount; i += 1) {
    const t = Math.sqrt(0.04 + rng() * 0.96);
    const radius = t * TREE_RADIUS * (0.82 + rng() * 0.18);
    const angle = rng() * TAU;
    const color = lightColors[i % lightColors.length];
    points.push({
      x: Math.cos(angle) * radius,
      y: TREE_TOP_Y - t * TREE_HEIGHT,
      z: Math.sin(angle) * radius,
      color: color,
      size: 2.1 + rng() * 1.25,
    });
  }

  return points;
}

async function buildSculpture(count) {
  try {
    await Promise.race([
      document.fonts.load('600 470px "Bodoni Moda"', "2027"),
      new Promise(function (resolve) { window.setTimeout(resolve, 1500); }),
    ]);
  } catch (error) {
    // Fall back to the local serif stack below.
  }

  const textCanvas = document.createElement("canvas");
  textCanvas.width = 1600;
  textCanvas.height = 640;
  const ctx = textCanvas.getContext("2d", { willReadFrequently: true });
  const fontStack = '"Bodoni Moda", "Bodoni 72", "Didot", Georgia, "Times New Roman", serif';
  let fontSize = 470;
  ctx.font = "600 " + fontSize + "px " + fontStack;
  if ("letterSpacing" in ctx) {
    ctx.letterSpacing = "8px";
  }
  let measured = ctx.measureText("2027");
  if (measured.width > 1480) {
    fontSize = Math.floor(fontSize * 1480 / measured.width);
    ctx.font = "600 " + fontSize + "px " + fontStack;
    measured = ctx.measureText("2027");
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.fillText("2027", 800, 328);

  const image = ctx.getImageData(0, 0, textCanvas.width, textCanvas.height).data;
  const candidates = [];
  let minX = textCanvas.width;
  let maxX = 0;
  let minY = textCanvas.height;
  let maxY = 0;
  for (let y = 0; y < textCanvas.height; y += 2) {
    for (let x = 0; x < textCanvas.width; x += 2) {
      if (image[(y * textCanvas.width + x) * 4 + 3] > 110) {
        candidates.push([x, y]);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (!candidates.length) {
    throw new Error("Unable to sample the 2027 particle glyphs.");
  }

  const textRng = mulberry32(0x20270101);
  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = Math.floor(textRng() * (i + 1));
    const swap = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = swap;
  }

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const worldScale = TEXT_WORLD_WIDTH / (maxX - minX);
  const treeRng = mulberry32(0x2027b00b);
  const treePoints = buildTreePoints(count, treeRng);
  const textPalette = [
    [1.0, 0.57, 0.25],
    [1.0, 0.72, 0.4],
    [1.0, 0.86, 0.68],
    [0.5, 0.7, 1.0],
    [0.6, 0.47, 1.0],
    [1.0, 0.54, 0.55],
  ];
  const textWeights = [0.36, 0.24, 0.16, 0.08, 0.08, 0.08];

  const positionsA = new Float32Array(count * 3);
  const positionsB = new Float32Array(count * 3);
  const scatter = new Float32Array(count * 3);
  const colorsA = new Float32Array(count * 3);
  const colorsB = new Float32Array(count * 3);
  const sizesA = new Float32Array(count);
  const sizesB = new Float32Array(count);
  const seeds = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    const candidate = candidates[i % candidates.length];
    const jitterX = (textRng() - 0.5) * 1.8;
    const jitterY = (textRng() - 0.5) * 1.8;
    positionsA[i * 3] = (candidate[0] + jitterX - centerX) * worldScale;
    positionsA[i * 3 + 1] = -(candidate[1] + jitterY - centerY) * worldScale;
    positionsA[i * 3 + 2] = (textRng() + textRng() + textRng() + textRng() - 2) * 0.23
      + (textRng() < 0.08 ? (textRng() - 0.5) * 0.78 : 0);

    const treePoint = treePoints[i];
    positionsB[i * 3] = treePoint.x;
    positionsB[i * 3 + 1] = treePoint.y;
    positionsB[i * 3 + 2] = treePoint.z;

    const radius = 2.3 + textRng() * 4.7;
    const theta = textRng() * TAU;
    const zDirection = textRng() * 2 - 1;
    const ring = Math.sqrt(Math.max(0, 1 - zDirection * zDirection));
    scatter[i * 3] = Math.cos(theta) * ring * radius * 0.9;
    scatter[i * 3 + 1] = Math.sin(theta) * ring * radius * 0.56;
    scatter[i * 3 + 2] = zDirection * radius * 0.7 - 0.35;

    const colorA = weightedPick(textRng(), textPalette, textWeights);
    const brightA = 0.74 + textRng() * 0.24;
    colorsA[i * 3] = colorA[0] * brightA;
    colorsA[i * 3 + 1] = colorA[1] * brightA;
    colorsA[i * 3 + 2] = colorA[2] * brightA;
    const brightB = 0.74 + textRng() * 0.28;
    colorsB[i * 3] = treePoint.color[0] * brightB;
    colorsB[i * 3 + 1] = treePoint.color[1] * brightB;
    colorsB[i * 3 + 2] = treePoint.color[2] * brightB;
    sizesA[i] = i % 13 === 0 ? 2.2 + textRng() * 0.95 : 0.92 + textRng() * 0.92;
    sizesB[i] = treePoint.size;
    seeds[i] = textRng();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positionsA, 3));
  geometry.setAttribute("aTree", new THREE.BufferAttribute(positionsB, 3));
  geometry.setAttribute("aScatter", new THREE.BufferAttribute(scatter, 3));
  geometry.setAttribute("aColorA", new THREE.BufferAttribute(colorsA, 3));
  geometry.setAttribute("aColorB", new THREE.BufferAttribute(colorsB, 3));
  geometry.setAttribute("aSizeA", new THREE.BufferAttribute(sizesA, 1));
  geometry.setAttribute("aSizeB", new THREE.BufferAttribute(sizesB, 1));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uForm: { value: motionReduced || state.mode === "tree" ? 1 : 0 },
      uMorph: { value: morphCurrent },
      uPointScale: { value: 1 },
      uPixelRatio: { value: 1 },
      uCelebrate: { value: 0 },
    },
    vertexShader: SCULPTURE_VERTEX,
    fragmentShader: GLOW_FRAGMENT,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 6;
  return { points: points, material: material, count: count };
}

function makeStreakGeometry(segments) {
  const positions = new Float32Array(segments * 3);
  const tValues = new Float32Array(segments);
  for (let i = 0; i < segments; i += 1) {
    tValues[i] = i / (segments - 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aT", new THREE.BufferAttribute(tValues, 1));
  return geometry;
}

function makeStreakMaterial(color, headSize) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uHead: { value: new THREE.Vector3() },
      uDir: { value: new THREE.Vector3(0, -1, 0) },
      uTailLength: { value: 1 },
      uProgress: { value: 1 },
      uOpacity: { value: 0 },
      uPointScale: { value: stage.pointScale },
      uPixelRatio: { value: stage.pixelRatio },
      uHeadSize: { value: headSize },
      uColor: { value: new THREE.Color(color[0], color[1], color[2]) },
    },
    vertexShader: STREAK_VERTEX,
    fragmentShader: GLOW_FRAGMENT,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

function setupMeteorPool() {
  const segments = 26;
  meteorPool = [];
  for (let i = 0; i < 5; i += 1) {
    const geometry = makeStreakGeometry(segments);
    const material = makeStreakMaterial(METEOR_COLORS[0], 2.6);
    pointScaleMaterials.push(material);
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 3;
    points.visible = false;
    scene.add(points);
    meteorPool.push({
      points: points,
      geometry: geometry,
      material: material,
      active: false,
      delay: 0,
      age: 0,
      life: 0,
      start: new THREE.Vector3(),
      direction: new THREE.Vector3(-1, -0.5, 0),
      distance: 1,
      tailLength: 1,
    });
  }
}

function sparkMeteor(delay) {
  if (!state.layers.meteors || motionReduced) {
    return;
  }
  const slot = meteorPool.find(function (item) { return !item.active; });
  if (!slot) {
    return;
  }
  const z = random(-6.8, -4.8);
  const startX = random(stage.width * 0.56, stage.width * 1.03);
  const startY = random(-stage.height * 0.02, stage.height * 0.27);
  const endX = startX - random(stage.width * 0.27, stage.width * 0.42);
  const endY = startY + random(stage.height * 0.25, stage.height * 0.36);
  const start = screenToWorldAtZ(startX, startY, z);
  const end = screenToWorldAtZ(endX, endY, z);
  const direction = end.clone().sub(start);
  const distance = direction.length();
  direction.normalize();
  const color = METEOR_COLORS[Math.floor(Math.random() * METEOR_COLORS.length)];
  slot.active = true;
  slot.delay = delay || 0;
  slot.age = 0;
  slot.life = random(0.72, 0.96);
  slot.start.copy(start);
  slot.direction.copy(direction);
  slot.distance = distance;
  slot.tailLength = distance * random(0.27, 0.4);
  slot.points.visible = false;
  slot.material.uniforms.uColor.value.setRGB(color[0], color[1], color[2]);
  slot.material.uniforms.uHeadSize.value = random(2.2, 3.0);
}

function updateMeteors(dt) {
  if (state.layers.meteors && !motionReduced) {
    meteorTimer -= dt;
    if (meteorTimer <= 0) {
      if (Math.random() < 0.34) {
        const count = 2 + Math.floor(Math.random() * 2);
        for (let i = 0; i < count; i += 1) {
          sparkMeteor(i * random(0.14, 0.28));
        }
        meteorTimer = random(4.6, 7.8);
      } else {
        sparkMeteor(0);
        meteorTimer = random(1.7, 3.8);
      }
    }
  }

  meteorPool.forEach(function (meteor) {
    if (!meteor.active) {
      return;
    }
    if (meteor.delay > 0) {
      meteor.delay -= dt;
      return;
    }
    meteor.age += dt;
    const progress = clamp(meteor.age / meteor.life, 0, 1);
    if (progress >= 1) {
      meteor.active = false;
      meteor.points.visible = false;
      return;
    }
    const head = meteor.start.clone().addScaledVector(meteor.direction, meteor.distance * progress);
    const uniforms = meteor.material.uniforms;
    uniforms.uHead.value.copy(head);
    uniforms.uDir.value.copy(meteor.direction);
    uniforms.uTailLength.value = meteor.tailLength * (0.32 + 0.68 * Math.min(1, progress * 3.0));
    uniforms.uProgress.value = progress;
    uniforms.uOpacity.value = Math.sin(Math.PI * Math.pow(progress, 0.72)) * 0.95;
    meteor.points.visible = true;
  });
}

function createStarSprite(color, opacity) {
  const material = new THREE.SpriteMaterial({
    map: starTexture,
    color: new THREE.Color(color[0], color[1], color[2]),
    transparent: true,
    opacity: opacity,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sprite = new THREE.Sprite(material);
  sprite.renderOrder = 4;
  return sprite;
}

function createRocket(options) {
  if (!state.layers.fireworks) {
    return false;
  }
  const targetX = clamp(options.x, stage.width * 0.06, stage.width * 0.94);
  const targetY = clamp(options.y, stage.height * 0.06, stage.height * 0.62);
  const z = options.z || -4.4;
  const target = screenToWorldAtZ(targetX, targetY, z);
  const start = screenToWorldAtZ(
    clamp(targetX + random(-stage.width * 0.06, stage.width * 0.06), stage.width * 0.08, stage.width * 0.92),
    stage.height * 0.9,
    -1.7
  );
  const geometry = makeStreakGeometry(18);
  const material = makeStreakMaterial([1.0, 0.86, 0.62], 3.3);
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 4;
  points.visible = false;
  scene.add(points);
  const colors = options.colors || pickFireworkColors();
  rockets.push({
    points: points,
    geometry: geometry,
    material: material,
    start: start,
    end: target,
    age: -(options.delay || 0),
    duration: random(0.55, 0.76),
    curve: random(-0.34, 0.34),
    colors: colors,
    power: options.power || 1,
  });
  return true;
}

function pickFireworkColors() {
  const first = FIREWORK_PALETTE[Math.floor(Math.random() * FIREWORK_PALETTE.length)];
  let second = FIREWORK_PALETTE[Math.floor(Math.random() * FIREWORK_PALETTE.length)];
  if (second === first) {
    second = FIREWORK_PALETTE[(FIREWORK_PALETTE.indexOf(first) + 1) % FIREWORK_PALETTE.length];
  }
  return [first, second];
}

function spawnBurst(center, colors, power) {
  const compact = stage.width < 700;
  const count = Math.round((compact ? 150 : 220) * (power || 1) * (celebrating ? 1.12 : 1));
  const directions = new Float32Array(count * 3);
  const particleColors = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const seeds = new Float32Array(count);
  const positions = new Float32Array(count * 3);
  const maxSpeed = compact ? 2.15 : 2.75;
  for (let i = 0; i < count; i += 1) {
    const theta = Math.random() * TAU;
    const zDirection = Math.random() * 2 - 1;
    const ring = Math.sqrt(Math.max(0, 1 - zDirection * zDirection));
    const dirX = Math.cos(theta) * ring;
    const dirY = Math.sin(theta) * ring;
    const dirZ = zDirection;
    directions[i * 3] = dirX;
    directions[i * 3 + 1] = dirY;
    directions[i * 3 + 2] = dirZ;
    speeds[i] = maxSpeed * (Math.random() < 0.22 ? random(0.12, 0.35) : random(0.55, 1.02));
    sizes[i] = 0.95 + Math.random() * 1.45 + (Math.random() < 0.08 ? 0.9 : 0);
    seeds[i] = Math.random();
    const color = Math.random() < 0.27 ? colors[1] : colors[0];
    const brightness = 0.78 + Math.random() * 0.4;
    particleColors[i * 3] = color[0] * brightness;
    particleColors[i * 3 + 1] = color[1] * brightness;
    particleColors[i * 3 + 2] = color[2] * brightness;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aDir", new THREE.BufferAttribute(directions, 3));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(particleColors, 3));
  geometry.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uCenter: { value: center.clone() },
      uAge: { value: 0 },
      uLife: { value: random(1.9, 2.5) },
      uPointScale: { value: stage.pointScale },
      uPixelRatio: { value: stage.pixelRatio },
      uGravity: { value: random(0.28, 0.4) },
    },
    vertexShader: BURST_VERTEX,
    fragmentShader: GLOW_FRAGMENT,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 4;
  scene.add(points);
  const flash = createStarSprite(colors[0], 0.9);
  flash.position.copy(center);
  flash.scale.setScalar(0.55);
  scene.add(flash);
  bursts.push({
    points: points,
    geometry: geometry,
    material: material,
    flash: flash,
    flashMaterial: flash.material,
    count: count,
    age: 0,
    life: material.uniforms.uLife.value,
  });
}

function launchAutoFirework(delay) {
  if (!state.layers.fireworks) {
    return;
  }
  const x = stage.stacked ? random(stage.width * 0.2, stage.width * 0.84) : random(stage.width * 0.54, stage.width * 0.9);
  const y = stage.stacked ? random(stage.height * 0.08, stage.height * 0.28) : random(stage.height * 0.15, stage.height * 0.42);
  createRocket({ x: x, y: y, delay: delay || 0, power: stage.width < 700 ? 0.92 : 1 });
}

function launchShowcase(enableLayer) {
  if (enableLayer && !state.layers.fireworks) {
    setLayer("fireworks", true);
  }
  if (!state.layers.fireworks || !webglAvailable) {
    return;
  }
  let targets;
  if (stage.stacked) {
    targets = [
      { x: stage.width * 0.3, y: stage.height * 0.15 },
      { x: stage.width * 0.72, y: stage.height * 0.19 },
      { x: stage.width * 0.5, y: stage.height * 0.1 },
    ];
  } else {
    targets = [
      { x: stage.width * 0.58, y: stage.height * 0.25 },
      { x: stage.width * 0.82, y: stage.height * 0.3 },
      { x: stage.width * 0.7, y: stage.height * 0.13 },
    ];
  }
  targets.forEach(function (target, index) {
    createRocket({ x: target.x, y: target.y, delay: index * 0.16, power: index === 2 ? 1.08 : 1 });
  });
  if (celebrating) {
    createRocket({
      x: stage.stacked ? stage.width * 0.5 : stage.width * 0.7,
      y: stage.stacked ? stage.height * 0.25 : stage.height * 0.2,
      delay: 0.48,
      power: 1.12,
    });
  }
}

function launchAt(clientX, clientY) {
  if (!state.layers.fireworks || !webglAvailable) {
    return false;
  }
  return createRocket({ x: clientX, y: clientY, delay: 0, power: 1 });
}

function disposeObject(object) {
  if (!object) {
    return;
  }
  if (object.parent) {
    object.parent.remove(object);
  }
  if (object.geometry) {
    object.geometry.dispose();
  }
  if (object.material) {
    object.material.dispose();
  }
}

function updateFireworks(dt) {
  if (state.layers.fireworks && !motionReduced) {
    nextFireworkIn -= dt;
    if (nextFireworkIn <= 0) {
      launchAutoFirework(0);
      if (celebrating && Math.random() < 0.55) {
        launchAutoFirework(0.2);
      }
      nextFireworkIn = celebrating ? random(0.58, 1.2) : random(2.0, 3.9);
    }
  }

  for (let i = rockets.length - 1; i >= 0; i -= 1) {
    const rocket = rockets[i];
    rocket.age += dt;
    if (rocket.age < 0) {
      rocket.points.visible = false;
      continue;
    }
    rocket.points.visible = true;
    const progress = clamp(rocket.age / rocket.duration, 0, 1);
    const eased = progress * progress * (3 - 2 * progress);
    const side = new THREE.Vector3(-(rocket.end.y - rocket.start.y), rocket.end.x - rocket.start.x, 0).normalize();
    const head = rocket.start.clone().lerp(rocket.end, eased).addScaledVector(side, Math.sin(progress * Math.PI) * rocket.curve);
    const direction = rocket.end.clone().sub(rocket.start).addScaledVector(side, Math.cos(progress * Math.PI) * rocket.curve * 2.1).normalize();
    const uniforms = rocket.material.uniforms;
    uniforms.uHead.value.copy(head);
    uniforms.uDir.value.copy(direction);
    uniforms.uTailLength.value = 0.28 + 0.62 * progress;
    uniforms.uProgress.value = Math.max(0.25, progress);
    uniforms.uOpacity.value = 0.95;
    uniforms.uHeadSize.value = 3.3;
    if (progress >= 1) {
      spawnBurst(rocket.end, rocket.colors, rocket.power);
      disposeObject(rocket.points);
      rockets.splice(i, 1);
    }
  }

  for (let i = bursts.length - 1; i >= 0; i -= 1) {
    const burst = bursts[i];
    burst.age += dt;
    burst.material.uniforms.uAge.value = burst.age;
    const flashProgress = clamp(burst.age / 0.3, 0, 1);
    burst.flashMaterial.opacity = Math.pow(1 - flashProgress, 2.5) * 0.88;
    burst.flash.scale.setScalar(0.55 + flashProgress * 2.2);
    burst.flash.visible = flashProgress < 1;
    if (burst.age >= burst.life) {
      disposeObject(burst.points);
      disposeObject(burst.flash);
      bursts.splice(i, 1);
    }
  }
}

function resizeRenderer() {
  stage.width = Math.max(1, window.innerWidth);
  stage.height = Math.max(1, window.innerHeight);
  const compact = stage.width < 700;
  stage.pixelRatio = Math.min(window.devicePixelRatio || 1, compact ? 1.5 : 1.75);
  stage.stacked = stage.width < 960;

  renderer.setPixelRatio(stage.pixelRatio);
  renderer.setSize(stage.width, stage.height, false);
  composer.setPixelRatio(stage.pixelRatio);
  composer.setSize(stage.width, stage.height);
  camera.aspect = stage.width / stage.height;
  camera.fov = stage.stacked ? 40 : 38;
  camera.updateProjectionMatrix();

  stage.pointScale = stage.pixelRatio * clamp(stage.height / 900, 0.7, 1.35) * 1.62;
  pointScaleMaterials.forEach(function (material) {
    if (material.uniforms.uPointScale) {
      material.uniforms.uPointScale.value = stage.pointScale;
    }
    if (material.uniforms.uPixelRatio) {
      material.uniforms.uPixelRatio.value = stage.pixelRatio;
    }
  });
  rockets.forEach(function (rocket) {
    rocket.material.uniforms.uPointScale.value = stage.pointScale;
    rocket.material.uniforms.uPixelRatio.value = stage.pixelRatio;
  });
  bursts.forEach(function (burst) {
    burst.material.uniforms.uPointScale.value = stage.pointScale;
    burst.material.uniforms.uPixelRatio.value = stage.pixelRatio;
  });
  layoutStage();
}

function layoutStage() {
  const width = stage.width;
  const height = stage.height;
  const stacked = stage.stacked;
  let widthPx;
  let reserve = 0;

  if (stacked) {
    const mobile = width < 600;
    const headerHeight = width <= 720 ? 64 : 76;
    const short = height < 760;
    if (mobile) {
      widthPx = short ? clamp(width * 0.45, 168, 250) : clamp(width * 0.52, 186, 290);
      stage.cx = width / 2;
      stage.cy = headerHeight + clamp(height * (short ? 0.092 : 0.105), short ? 54 : 64, short ? 80 : 112) + (short ? 14 : 20);
      reserve = Math.ceil(stage.cy + 0.39 * widthPx + (short ? 12 : 14));
    } else {
      widthPx = clamp(width * 0.46, 250, 390);
      if (short) {
        widthPx = Math.min(widthPx, 320);
      }
      stage.cx = width / 2;
      stage.cy = headerHeight + clamp(height * 0.105, 64, 112) + 12;
      reserve = Math.ceil(stage.cy + 0.39 * widthPx + 14);
    }
    document.documentElement.style.setProperty("--stage-reserve", reserve + "px");
  } else {
    widthPx = clamp(width * 0.39, 415, 680);
    stage.cx = width * 0.7;
    stage.cy = height * 0.475;
    document.documentElement.style.removeProperty("--stage-reserve");
  }
  stage.widthPx = widthPx;
  stage.reserve = reserve;

  const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const worldPerPixel = (2 * tanHalf * CAMERA_Z) / height;
  const scale = (widthPx * worldPerPixel) / TEXT_WORLD_WIDTH;
  const center = screenToWorldAtZ(stage.cx, stage.cy, 0);
  if (sculpture) {
    sculpture.position.set(center.x, center.y, 0);
    sculpture.scale.setScalar(scale);
  }
  const focus = stacked ? (width < 600 ? 0.12 : 0.26) : 0.92;
  auroraVeils.forEach(function (veil) {
    veil.material.uniforms.uFocus.value = focus;
  });
}

function setupMorph(mode) {
  const next = mode === "tree" ? 1 : 0;
  if (motionReduced) {
    morphCurrent = next;
    morphTransition = null;
    return;
  }
  morphTransition = {
    from: morphCurrent,
    to: next,
    start: ambientTime,
    duration: 1.85,
  };
}

function setMode(mode, persist) {
  if (!MODE_KEYS.includes(mode) || mode === state.mode) {
    return;
  }
  state.mode = mode;
  setupMorph(mode);
  if (persist !== false) {
    saveState();
  }
  syncUi();
}

function setLayer(name, enabled, persist) {
  if (!LAYER_KEYS.includes(name)) {
    return;
  }
  const next = Boolean(enabled);
  const changed = state.layers[name] !== next;
  state.layers[name] = next;
  if (name === "fireworks" && next) {
    nextFireworkIn = Math.min(nextFireworkIn, 0.35);
  }
  if (name === "meteors" && next) {
    meteorTimer = Math.min(meteorTimer, 1.0);
  }
  if (name === "meteors" && !next) {
    meteorPool.forEach(function (meteor) {
      meteor.active = false;
      meteor.points.visible = false;
    });
  }
  if (changed && persist !== false) {
    saveState();
  }
  syncUi();
}

function syncUi() {
  layerButtons.forEach(function (button) {
    button.setAttribute("aria-pressed", state.layers[button.dataset.layer] ? "true" : "false");
  });
  modeButtons.forEach(function (button) {
    button.setAttribute("aria-pressed", state.mode === button.dataset.mode ? "true" : "false");
  });
}

function setCelebration(value) {
  celebrating = Boolean(value);
  if (celebrating && webglAvailable && state.layers.fireworks && !motionReduced) {
    nextFireworkIn = 0.05;
    launchShowcase(false);
  }
}

function getStateSnapshot() {
  return {
    webgl: webglAvailable,
    motionReduced: motionReduced,
    heroInView: heroInView,
    mode: state.mode,
    layers: cloneLayers(),
    rockets: rockets.length,
    particles: bursts.reduce(function (total, burst) { return total + burst.count; }, 0),
    bursts: bursts.length,
    meteors: meteorPool.filter(function (meteor) { return meteor.active; }).length,
    snowflakes: snowPoints ? snowPoints.userData.count || 0 : 0,
    form: introProgress,
    morph: morphCurrent,
    width: stage.width,
    height: stage.height,
    stage: {
      stacked: stage.stacked,
      cx: Math.round(stage.cx),
      cy: Math.round(stage.cy),
      widthPx: Math.round(stage.widthPx),
    },
  };
}

function updateProfile(dt) {
  if (!motionReduced) {
    pointerCurrent.x += (pointerTarget.x - pointerCurrent.x) * Math.min(1, dt * 2.6);
    pointerCurrent.y += (pointerTarget.y - pointerCurrent.y) * Math.min(1, dt * 2.6);
  } else {
    pointerCurrent.x = 0;
    pointerCurrent.y = 0;
  }
  if (camera) {
    camera.position.x = pointerCurrent.x * 0.24;
    camera.position.y = -pointerCurrent.y * 0.14;
    camera.position.z = CAMERA_Z;
    camera.lookAt(0, 0, 0);
  }
  if (sculpture) {
    sculpture.rotation.y = -0.075 + pointerCurrent.x * 0.15 + Math.sin(ambientTime * 0.22) * 0.045;
    sculpture.rotation.x = pointerCurrent.y * 0.08;
  }
}

function updateMorph(dt) {
  if (morphTransition) {
    const progress = clamp((ambientTime - morphTransition.start) / morphTransition.duration, 0, 1);
    morphCurrent = THREE.MathUtils.lerp(morphTransition.from, morphTransition.to, easeInOutCubic(progress));
    if (progress >= 1) {
      morphCurrent = morphTransition.to;
      morphTransition = null;
    }
  }
  if (motionReduced && !morphTransition) {
    morphCurrent = state.mode === "tree" ? 1 : 0;
  }
  if (sculptureMaterial) {
    sculptureMaterial.uniforms.uMorph.value = morphCurrent;
    sculptureMaterial.uniforms.uTime.value = ambientTime;
    sculptureMaterial.uniforms.uCelebrate.value = celebrateStrength;
  }
  if (ringsMaterial) {
    ringsMaterial.uniforms.uTime.value = ambientTime;
    ringsMaterial.uniforms.uMorph.value = morphCurrent;
  }
  if (starMaterial && starSprite) {
    const pulse = motionReduced ? 0.9 : 0.84 + 0.16 * Math.sin(ambientTime * 2.2);
    starMaterial.opacity = clamp(morphCurrent * 0.96 * pulse, 0, 1);
    starSprite.visible = morphCurrent > 0.02;
    starSprite.scale.setScalar(0.92 + morphCurrent * 0.12);
    starSprite.material.rotation = -0.12 + Math.sin(ambientTime * 0.3) * 0.08;
  }
  if (bloomPass) {
    bloomPass.strength = THREE.MathUtils.lerp(bloomPass.strength, celebrating ? 0.42 : 0.28, Math.min(1, dt * 2.2));
  }
}

function updateAtmosphere(dt) {
  const targetAurora = state.layers.aurora ? 1 : 0;
  const targetSnow = state.layers.snow ? 1 : 0;
  const auroraSnap = motionReduced ? targetAurora : auroraStrength + (targetAurora - auroraStrength) * Math.min(1, dt * 3.2);
  const snowSnap = motionReduced ? targetSnow : snowStrength + (targetSnow - snowStrength) * Math.min(1, dt * 3.2);
  auroraStrength = auroraSnap;
  snowStrength = snowSnap;
  celebrateStrength += ((celebrating ? 1 : 0) - celebrateStrength) * Math.min(1, dt * 2.2);

  const time = motionReduced ? 0 : ambientTime;
  if (auroraGroup) {
    auroraGroup.visible = auroraStrength > 0.002;
    auroraVeils.forEach(function (veil) {
      veil.material.uniforms.uTime.value = time;
      veil.material.uniforms.uOpacity.value = veil.userData.baseOpacity * auroraStrength;
      veil.material.uniforms.uFocus.value = stage.stacked ? (stage.width < 600 ? 0.12 : 0.26) : 0.92;
    });
  }
  if (snowMaterial) {
    snowPoints.visible = snowStrength > 0.002;
    snowMaterial.uniforms.uTime.value = time;
    snowMaterial.uniforms.uSnowOpacity.value = snowStrength;
  }
  if (dustMaterial) {
    dustMaterial.uniforms.uTime.value = time;
  }
}

function resizeHandler() {
  if (!renderer) {
    return;
  }
  resizeRenderer();
}

function renderFrame(timestamp) {
  frameHandle = window.requestAnimationFrame(renderFrame);
  const now = timestamp / 1000;
  if (!lastFrameClock) {
    lastFrameClock = now;
  }
  const dt = Math.min(0.05, Math.max(0.001, now - lastFrameClock));
  lastFrameClock = now;
  if (!heroInView || document.hidden || !webglAvailable) {
    return;
  }
  if (!motionReduced) {
    ambientTime += dt;
  }
  const rawIntro = motionReduced ? 1 : clamp((ambientTime - 0.12) / 2.2, 0, 1);
  introProgress = rawIntro * rawIntro * (3 - 2 * rawIntro);
  if (sculptureMaterial) {
    sculptureMaterial.uniforms.uForm.value = introProgress;
  }

  updateProfile(dt);
  updateMorph(dt);
  updateAtmosphere(dt);
  updateMeteors(dt);
  updateFireworks(dt);

  composer.render();
}

function setupLabUi() {
  if (!lab || !labToggle || !labPanel) {
    return;
  }
  syncUi();

  function openPanel(moveFocus) {
    labPanel.hidden = false;
    labToggle.setAttribute("aria-expanded", "true");
    labToggle.setAttribute("aria-label", "关闭场景设置");
    if (moveFocus) {
      const first = modeButtons[0] || layerButtons[0];
      if (first) {
        first.focus({ preventScroll: true });
      }
    }
  }

  function closePanel(returnFocus) {
    if (labPanel.hidden) {
      return;
    }
    labPanel.hidden = true;
    labToggle.setAttribute("aria-expanded", "false");
    labToggle.setAttribute("aria-label", "打开场景设置");
    if (returnFocus) {
      labToggle.focus({ preventScroll: true });
    }
  }

  labToggle.addEventListener("click", function (event) {
    if (labPanel.hidden) {
      openPanel(event.detail === 0);
    } else {
      closePanel(false);
    }
  });

  if (labClose) {
    labClose.addEventListener("click", function () {
      closePanel(true);
    });
  }

  layerButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      setLayer(button.dataset.layer, !state.layers[button.dataset.layer]);
    });
  });

  modeButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      setMode(button.dataset.mode);
    });
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !labPanel.hidden) {
      closePanel(true);
    }
  });

  document.addEventListener("click", function (event) {
    if (!labPanel.hidden && !lab.contains(event.target)) {
      closePanel(false);
    }
  });
}

function updateSoundUi() {
  if (!soundButton || !soundLabel) {
    return;
  }
  soundButton.classList.toggle("is-on", soundOn);
  soundButton.setAttribute("aria-pressed", soundOn ? "true" : "false");
  const action = soundOn ? "关闭烟花声音" : "开启烟花声音";
  soundLabel.textContent = soundOn ? "关闭声音" : "开启声音";
  soundButton.setAttribute("aria-label", action);
  soundButton.setAttribute("title", action);
}

async function toggleSound() {
  if (!audio || !soundButton || soundPending) {
    return;
  }
  if (soundOn) {
    audio.pause();
    soundOn = false;
    updateSoundUi();
    return;
  }
  soundPending = true;
  try {
    audio.volume = 0.34;
    await audio.play();
    soundOn = true;
    updateSoundUi();
  } catch (error) {
    soundOn = false;
    updateSoundUi();
    soundButton.setAttribute("title", "当前浏览器无法播放音频");
  } finally {
    soundPending = false;
  }
}

function setupSoundUi() {
  if (!soundButton || !audio) {
    return;
  }
  updateSoundUi();
  soundButton.addEventListener("click", toggleSound);
  document.addEventListener("visibilitychange", function () {
    if (!soundOn) {
      return;
    }
    if (document.hidden) {
      audio.pause();
    } else {
      audio.play().catch(function () {
        soundOn = false;
        updateSoundUi();
      });
    }
  });
}

function handleMotionChange() {
  motionReduced = Boolean(motionQuery && motionQuery.matches);
  if (motionReduced) {
    morphTransition = null;
    morphCurrent = state.mode === "tree" ? 1 : 0;
    meteorPool.forEach(function (meteor) {
      meteor.active = false;
      meteor.points.visible = false;
    });
  }
}

function enableFallback() {
  webglAvailable = false;
  document.documentElement.classList.add("no-webgl");
  document.documentElement.classList.remove("scene-ready");
  window.Sky2027 = {
    webgl: false,
    launchAt: function () { return false; },
    launchShowcase: function (enableLayer) {
      if (enableLayer && !state.layers.fireworks) {
        setLayer("fireworks", true);
      }
    },
    setLayer: setLayer,
    setMode: setMode,
    getLayers: cloneLayers,
    getMode: function () { return state.mode; },
    getState: function () {
      return {
        webgl: false,
        motionReduced: motionReduced,
        heroInView: true,
        mode: state.mode,
        layers: cloneLayers(),
        rockets: 0,
        particles: 0,
        bursts: 0,
        meteors: 0,
        snowflakes: 0,
        form: 1,
        morph: state.mode === "tree" ? 1 : 0,
      };
    },
    resize: function () {},
  };
}

async function initScene() {
  setupSoundUi();
  setupLabUi();

  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
      stencil: false,
    });
    if (!renderer.getContext()) {
      throw new Error("WebGL context unavailable.");
    }
  } catch (error) {
    console.warn("3D scene unavailable, using the CSS fallback.", error);
    enableFallback();
    return;
  }

  webglAvailable = true;
  document.documentElement.classList.remove("no-webgl");
  document.documentElement.dataset.scene = "webgl";
  renderer.setClearColor(0x04050a, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04050a);
  camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 80);
  camera.position.set(0, 0, CAMERA_Z);
  camera.lookAt(0, 0, 0);

  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.28, 0.52, 0.3);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  glowTexture = new THREE.CanvasTexture(makeGlowCanvas(128));
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  starTexture = new THREE.CanvasTexture(makeStarCanvas(256));
  starTexture.colorSpace = THREE.SRGBColorSpace;

  const compact = window.innerWidth < 700;
  stage.width = window.innerWidth;
  stage.height = window.innerHeight;
  stage.stacked = stage.width < 960;

  dust = buildDust(compact ? 1000 : 2200);
  dustMaterial = dust.points.material;
  scene.add(dust.points);
  pointScaleMaterials.push(dustMaterial);

  auroraGroup = buildAurora();
  scene.add(auroraGroup);
  auroraVeils.forEach(function (veil) {
    veil.material.uniforms.uOpacity.value = 0;
  });

  const snowBuild = buildSnow(compact ? 1900 : 3800);
  snowPoints = snowBuild.points;
  snowMaterial = snowBuild.material;
  snowPoints.userData.count = snowBuild.count;
  scene.add(snowPoints);
  pointScaleMaterials.push(snowMaterial);

  const sculptureBuild = await buildSculpture(compact ? 5500 : 12000);
  sculpture = new THREE.Group();
  sculpture.add(sculptureBuild.points);
  sculptureMaterial = sculptureBuild.material;
  pointScaleMaterials.push(sculptureMaterial);
  scene.add(sculpture);

  const ringsBuild = buildRings(compact ? 1400 : 3000);
  rings = new THREE.Group();
  rings.add(ringsBuild.points);
  rings.rotation.set(1.07, -0.1, -0.24);
  ringsMaterial = ringsBuild.material;
  pointScaleMaterials.push(ringsMaterial);
  sculpture.add(rings);

  starMaterial = new THREE.SpriteMaterial({
    map: starTexture,
    color: new THREE.Color(1.0, 0.83, 0.58),
    transparent: true,
    opacity: 0,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  starSprite = new THREE.Sprite(starMaterial);
  starSprite.position.set(0, TREE_STAR_Y, 0.45 * TREE_DISPLAY_SCALE);
  starSprite.scale.setScalar(0.92);
  starSprite.renderOrder = 8;
  starSprite.visible = false;
  sculpture.add(starSprite);

  setupMeteorPool();
  resizeRenderer();
  resizeHandler();
  window.addEventListener("resize", resizeHandler, { passive: true });

  if (typeof window.IntersectionObserver === "function") {
    const hero = document.querySelector(".hero");
    if (hero) {
      const observer = new IntersectionObserver(function (entries) {
        heroInView = entries.some(function (entry) {
          return entry.isIntersecting && entry.intersectionRatio >= 0.08;
        });
      }, { threshold: [0, 0.08, 0.2] });
      observer.observe(hero);
    }
  }

  window.addEventListener("pointermove", function (event) {
    if (event.pointerType === "touch") {
      return;
    }
    pointerTarget.x = (event.clientX / stage.width) * 2 - 1;
    pointerTarget.y = (event.clientY / stage.height) * 2 - 1;
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", function () {
    pointerTarget.x = 0;
    pointerTarget.y = 0;
  });

  document.addEventListener("click", function (event) {
    if (!heroInView || event.defaultPrevented) {
      return;
    }
    const interactive = event.target.closest(
      "a, button, input, textarea, select, label, #sky-lab, [role='button'], [contenteditable='true']"
    );
    if (interactive) {
      return;
    }
    launchAt(event.clientX, event.clientY);
  });

  if (launchButton) {
    launchButton.addEventListener("click", function () {
      launchShowcase(true);
    });
  }

  document.addEventListener("countdown:statechange", function (event) {
    setCelebration(event.detail && event.detail.celebration);
  });

  if (motionQuery) {
    if (typeof motionQuery.addEventListener === "function") {
      motionQuery.addEventListener("change", handleMotionChange);
    } else if (typeof motionQuery.addListener === "function") {
      motionQuery.addListener(handleMotionChange);
    }
  }

  if (celebrating) {
    nextFireworkIn = 0.05;
  }

  syncUi();
  window.requestAnimationFrame(function () {
    document.documentElement.classList.add("scene-ready");
  });
  frameHandle = window.requestAnimationFrame(renderFrame);

  window.Sky2027 = {
    webgl: true,
    launchAt: launchAt,
    launchShowcase: launchShowcase,
    setCelebration: setCelebration,
    setLayer: setLayer,
    setMode: setMode,
    getLayers: cloneLayers,
    getMode: function () { return state.mode; },
    getState: getStateSnapshot,
    resize: resizeRenderer,
  };
}

initScene().catch(function (error) {
  console.warn("3D scene failed to initialize, using the CSS fallback.", error);
  enableFallback();
});
