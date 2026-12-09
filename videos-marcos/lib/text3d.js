// Texto 3D real (Three.js): geometria extrudada com chanfro, metal físico,
// reflexo de estúdio (RoomEnvironment) e luzes laranja que passam pela peça.
// Expõe window.T3D.draw(ctx2d, text, x, y, size, variant, lt, opts)
import * as THREE from 'three';
import { TTFLoader } from './TTFLoader.js';
import { Font } from './FontLoader.js';
import { TextGeometry } from './TextGeometry.js';

const W = 1080, H = 1920, FOV = 46;
const glc = document.createElement('canvas'); glc.width = W; glc.height = H;
const renderer = new THREE.WebGLRenderer({ canvas: glc, alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
// ambiente de reflexo "cromo": céu claro, horizonte escuro e nítido, chão quente
function chromeEnv() {
  const k = document.createElement('canvas'); k.width = 1024; k.height = 512; const x = k.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 512);
  [[0, '#ffffff'], [.36, '#eef2f7'], [.452, '#8e98a5'], [.488, '#fbfcfd'], [.5, '#060609'], [.522, '#2c1a10'], [.555, '#c2621f'], [.6, '#3a1c0c'], [1, '#060403']]
    .forEach(([o, col]) => g.addColorStop(o, col));
  x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
  // softboxes no alto (brilhos nas laterais e no chanfro)
  x.fillStyle = 'rgba(255,255,255,.95)';
  [[80, 60, 70, 150], [400, 40, 220, 60], [860, 70, 60, 140]].forEach(r => x.fillRect(...r));
  const t = new THREE.CanvasTexture(k); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
  return pmrem.fromEquirectangular(t).texture;
}
scene.environment = chromeEnv();
// câmera em "pixels": no plano z=0, 1 unidade = 1px
const dist = (H / 2) / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const camera = new THREE.PerspectiveCamera(FOV, W / H, 10, dist * 4);
camera.position.set(0, 0, dist);

const key = new THREE.DirectionalLight(0xffffff, 0.8); key.position.set(-400, 900, 900); scene.add(key);
const rimO = new THREE.PointLight(0xff6a1a, 6, 0, 0); scene.add(rimO);
const rimW = new THREE.PointLight(0xffffff, 3, 0, 0); scene.add(rimW);
scene.add(new THREE.AmbientLight(0xffffff, 0.15));

const MATS = {
  orange: [
    new THREE.MeshPhysicalMaterial({ color: 0xff7a2a, metalness: 1, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.35 }),
    new THREE.MeshPhysicalMaterial({ color: 0xc24a10, metalness: 1, roughness: 0.22, envMapIntensity: 1.2 }),
  ],
  silver: [
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 1, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.3 }),
    new THREE.MeshPhysicalMaterial({ color: 0xb8c0ca, metalness: 1, roughness: 0.2, envMapIntensity: 1.1 }),
  ],
};

let font;
const cache = new Map();
function mesh(text, size, variant) {
  const k = `${text}|${size}|${variant}`;
  if (cache.has(k)) return cache.get(k);
  const g = new TextGeometry(text, {
    font, size, depth: size * 0.2, curveSegments: 10,
    bevelEnabled: true, bevelThickness: size * 0.035, bevelSize: size * 0.018, bevelSegments: 5,
  });
  g.computeBoundingBox(); g.center();
  const m = new THREE.Mesh(g, MATS[variant]);
  const grp = new THREE.Group(); grp.add(m);
  cache.set(k, grp); return grp;
}

const eOutExpo = k => k >= 1 ? 1 : 1 - Math.pow(2, -10 * k);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

window.T3D = {
  ready: (async () => {
    const json = await new Promise((res, rej) => new TTFLoader().load('fonts/anton-latin.ttf', res, undefined, rej));
    font = new Font(json);
    return true;
  })(),
  draw(c, text, x, y, size, variant, lt, o = {}) {
    const t0 = o.t0 || 0;
    const k = o.noIntro ? 1 : eOutExpo(clamp((lt - t0) / 0.8));
    if (k <= 0) return;
    const grp = mesh(text, size, variant);
    scene.add(grp);
    const tl = lt - t0;
    // entrada: gira no eixo Y vindo de trás; depois balança devagar
    grp.rotation.set(
      0.035 * Math.sin(tl * 0.8) + (1 - k) * 0.5,
      (1 - k) * -1.6 + 0.22 * Math.sin(tl * 0.9 + 0.6),
      (1 - k) * 0.12);
    const s = (o.scale || 1);
    grp.scale.set(s, s, s);
    grp.position.set(x - W / 2, -(y - H / 2), -(1 - k) * 1400);
    // luzes que passam pela peça (reflexos vivos)
    rimO.position.set(x - W / 2 + Math.sin(tl * 1.3) * 900, -(y - H / 2) - 300, 500);
    rimW.position.set(x - W / 2 - Math.cos(tl * 1.1) * 800, -(y - H / 2) + 500, 700);
    // horizonte do reflexo passa pelo centro da peça
    const elev = Math.atan2(H / 2 - y, dist);
    scene.environmentRotation.set(-elev * (o.envK ?? 1), 0, 0);
    renderer.render(scene, camera);
    scene.remove(grp);
    c.save();
    c.globalAlpha = clamp(k * 2) * (o.alpha ?? 1);
    if (o.glow) { c.shadowColor = o.glow; c.shadowBlur = 70; }
    c.drawImage(glc, 0, 0);
    c.restore();
  },
};
