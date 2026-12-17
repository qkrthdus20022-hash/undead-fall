// 언데드 폴 - 렌더러, 카메라, 지형, 환경
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FX, PAL, R } from './fx.js';

export { THREE, PAL, R };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const flat = (v) => V(v.x, 0, v.z);
export const PORTAL = V(-36, 0, 0);
export const BASE_X = 16;         // 이 선을 넘으면 본진 침투
export const GATE_HALF = 2.4;     // 입구 폭의 절반

export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('app').appendChild(renderer.domElement);

export const scene = new THREE.Scene();
scene.background = new THREE.Color('#1a2031');
scene.fog = new THREE.Fog('#1a2031', 60, 130);

export const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.5, 200);
camera.position.set(3, 24, 20);
export const controls = new MapControls(camera, renderer.domElement);
controls.target.set(-1, 0, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.12;
controls.screenSpacePanning = false;
controls.minDistance = 10;
controls.maxDistance = 75;
controls.minPolarAngle = 0.35;
controls.maxPolarAngle = 1.1;
controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN };
controls.update();

scene.add(new THREE.HemisphereLight('#c4d6ff', '#4a3b2a', 1.0));
const sun = new THREE.DirectionalLight('#ffe2bd', 2.6);
sun.position.set(14, 24, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(3072, 3072);
Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 32, bottom: -32, near: 1, far: 110 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun);
const rim = new THREE.DirectionalLight('#7a6cff', 0.7);
rim.position.set(-20, 10, -14);
scene.add(rim);

export const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.26, 0.22, 0.92));
composer.addPass(new OutputPass());

export const fx = new FX(scene);
function onResize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  fx.setScale(renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))));
}
addEventListener('resize', onResize);
onResize();

export const groundPlane = new THREE.Plane(V(0, 1, 0), 0);
export const labelsEl = document.getElementById('labels');
const tmpV = V();
export function toScreen(p) {
  tmpV.copy(p).project(camera);
  return { x: (tmpV.x * 0.5 + 0.5) * innerWidth, y: (-tmpV.y * 0.5 + 0.5) * innerHeight, vis: tmpV.z < 1 };
}
export function focusOn(p) {
  const off = camera.position.clone().sub(controls.target);
  controls.target.copy(flat(p));
  camera.position.copy(controls.target).add(off);
}

// ───────────── 지형 ─────────────
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
{
  const geo = new THREE.PlaneGeometry(150, 100, 120, 80).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const cols = [];
  const grass = new THREE.Color('#5d8a48'), grass2 = new THREE.Color('#6f9a52'), blight = new THREE.Color('#3b3346'), blight2 = new THREE.Color('#4a3d55'), dirt = new THREE.Color('#8a6a48'), dirtB = new THREE.Color('#4e3f42');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const n = noise(x * 0.25, z * 0.25);
    const edge = Math.max(0, Math.abs(z) - 25) * 0.12 + Math.max(0, Math.abs(x) - 44) * 0.08;
    pos.setY(i, (n - 0.5) * 0.12 + edge * edge * 0.8);
    const k = THREE.MathUtils.smoothstep(x, -3, 2);
    const c = blight.clone().lerp(blight2, n).lerp(grass.clone().lerp(grass2, n), k);
    const road = 1 - THREE.MathUtils.smoothstep(Math.abs(z + Math.sin(x * 0.2) * 0.8), 1.8, 3.2);
    if (x < BASE_X - 3) c.lerp(dirtB.clone().lerp(dirt, k), road * 0.85);
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
  ground.receiveShadow = true;
  scene.add(ground);
  // 본진 경계선
  const line = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 44).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.35, depthWrite: false }));
  line.position.set(BASE_X, 0.05, 0);
  scene.add(line);
}

// 소환 포탈 (적 본진)
export const portalGroup = new THREE.Group();
{
  const g = portalGroup;
  g.position.copy(PORTAL);
  const ringM = new THREE.Mesh(new THREE.TorusGeometry(3, 0.35, 6, 24), new THREE.MeshStandardMaterial({ color: '#2a2433', flatShading: true }));
  ringM.rotation.y = Math.PI / 2; ringM.position.y = 3; ringM.castShadow = true;
  g.add(ringM);
  const inner = new THREE.Mesh(new THREE.CircleGeometry(2.7, 24), new THREE.MeshBasicMaterial({ color: '#3dff8a', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
  inner.rotation.y = Math.PI / 2; inner.position.y = 3;
  g.add(inner);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), new THREE.MeshStandardMaterial({ color: '#8a5cff', emissive: '#8a5cff', emissiveIntensity: 2.2, flatShading: true }));
    c.position.set(Math.cos(a) * 1.2, 3 + Math.sin(a) * 3.6, Math.sin(a) * 3.6);
    g.add(c);
  }
  scene.add(g);
}

// ───────────── 환경 (Kenney 에셋 + 절차 생성) ─────────────
const loader = new GLTFLoader();
const glbCache = new Map();
// 링크 배포판은 .glb를 base64 묶음(glbpack.js)에서 읽음
let glbPack = null;
async function fetchGLB(path) {
  if (window.__packGLB) {
    glbPack = glbPack || import('./glbpack.js').then((m) => m.default);
    const b64 = (await glbPack)[path];
    if (b64) {
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      return (await loader.parseAsync(bin.buffer, encodeURI(path.slice(0, path.lastIndexOf('/') + 1)))).scene;
    }
  }
  return (await loader.loadAsync(encodeURI(path))).scene;
}
function loadGLB(path) {
  if (!glbCache.has(path)) glbCache.set(path, fetchGLB(path).catch((e) => { console.warn('GLB 실패', path, e); return null; }));
  return glbCache.get(path);
}
async function place(path, { x = 0, z = 0, y = 0, ry = 0, size, height, tint, maxH }) {
  const src = await loadGLB(path);
  if (!src) return null;
  const o = src.clone(true);
  o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  const box = new THREE.Box3().setFromObject(o);
  const sz = box.getSize(V());
  let s = height ? height / sz.y : size / Math.max(sz.x, sz.z);
  if (maxH) s = Math.min(s, maxH / sz.y);
  o.scale.setScalar(s);
  o.rotation.y = ry;
  o.position.set(x, y - box.min.y * s, z);
  if (tint) o.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.color.lerp(new THREE.Color(tint), 0.55); } });
  scene.add(o);
  return { o, h: sz.y * s };
}
const CASTLE = '../kenney_castle-kit/Models/GLB format/';
const FOREST = '../kenney_mini-forest_1.0/Models/GLB format/';
export async function buildWorld() {
  const probe = await loadGLB(CASTLE + 'wall.glb');
  let wallRot = Math.PI / 2;
  if (probe) { const s = new THREE.Box3().setFromObject(probe).getSize(V()); wallRot = s.x >= s.z ? Math.PI / 2 : 0; }
  const jobs = [];
  for (const sgn of [-1, 1]) {
    for (let i = 0; i < 10; i++) jobs.push(place(CASTLE + 'wall.glb', { x: 0, z: sgn * (GATE_HALF + 2.6 + i * 2), ry: wallRot, size: 2.02, maxH: 1.9 }));
    jobs.push((async () => {
      let y = 0;
      for (const part of ['tower-square-base.glb', 'tower-square-mid.glb', 'tower-square-top-roof-high.glb']) {
        const r = await place(CASTLE + part, { x: 0, z: sgn * (GATE_HALF + 0.8), y, size: 1.7, maxH: part.includes('top') ? 1.6 : 1.3 });
        if (r) y += r.h * 0.98;
      }
    })());
  }
  const trees = [[18, -12], [21, -6], [23, 4], [19, 11], [14, 17], [26, -16], [29, 9], [12, -19], [31, -2], [22, 19], [9, 21], [15, -23], [27, 15], [33, -10]];
  trees.forEach(([x, z], i) => jobs.push(place(FOREST + (i % 2 ? 'tree.glb' : 'tree-high.glb'), { x, z, height: R(2.6, 3.6), ry: R(0, 6) })));
  jobs.push(place(FOREST + 'rocks-high.glb', { x: 8, z: -13, height: 1.6 }));
  jobs.push(place(FOREST + 'rocks-low.glb', { x: 10, z: 10, height: 0.9 }));
  const dead = [[-18, -12], [-25, 10], [-29, -16], [-14, 15], [-33, 12], [-22, -19], [-40, -7], [-37, 18], [-10, -16], [-44, 4]];
  dead.forEach(([x, z], i) => jobs.push(place(FOREST + (i % 2 ? 'tree.glb' : 'tree-high.glb'), { x, z, height: R(2.4, 3.4), ry: R(0, 6), tint: '#3a3044' })));
  jobs.push(place(CASTLE + 'rocks-large.glb', { x: -24, z: -6, height: 1.6 }));
  jobs.push(place(CASTLE + 'rocks-small.glb', { x: -8, z: 10, height: 0.7 }));
  jobs.push(place(CASTLE + 'siege-ram-demolished.glb', { x: -7, z: -10, size: 2.8, ry: 0.6 }));
  // 생존자 본진 깃발
  for (const z of [-8, 8]) jobs.push(place(CASTLE + 'flag-banner-long.glb', { x: BASE_X + 1, z, height: 3 }));
  await Promise.all(jobs);
}
{
  const stoneM = new THREE.MeshStandardMaterial({ color: '#6c6878', flatShading: true });
  for (let i = 0; i < 26; i++) {
    const x = R(-42, -6), z = R(-22, 22);
    if (Math.abs(z) < 4) continue;
    const g = new THREE.Mesh(new THREE.BoxGeometry(0.6, R(0.7, 1.1), 0.18), stoneM);
    g.position.set(x, 0.4, z); g.rotation.set(R(-0.2, 0.2), R(0, 3), R(-0.2, 0.2)); g.castShadow = true;
    scene.add(g);
  }
  for (let i = 0; i < 16; i++) {
    const x = R(-42, -8), z = R(-20, 20);
    if (Math.abs(z) < 4) continue;
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(R(0.3, 0.6), 0), new THREE.MeshStandardMaterial({ color: '#8a5cff', emissive: '#7a4cff', emissiveIntensity: 1.6, flatShading: true }));
    c.scale.y = 2; c.position.set(x, 0.6, z); c.rotation.y = R(0, 3);
    scene.add(c);
  }
}

// 지면 위 원형·부채꼴·직선 표시용 지오메트리
export const GEO = {
  ring: new THREE.RingGeometry(0.9, 1, 64).rotateX(-Math.PI / 2),
  disc: new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2),
  line: new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0).rotateX(-Math.PI / 2),
  plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  rangeRing: new THREE.RingGeometry(0.985, 1, 96).rotateX(-Math.PI / 2),
};
