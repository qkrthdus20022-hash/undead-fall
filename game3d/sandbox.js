// 언데드 폴 - 3D 렌더 테스트 (쿼터뷰 입구 방어 장면)
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildModel, setUndead, setFlash, makeGhost } from './models.js';
import { animate, getClip } from './anim.js';
import { FX, PAL, R } from './fx.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const IMG = '../UndeadFall-Character-Motions1/';

// ───────────── 데이터 ─────────────
const HEROES = [
  { id: 'dragon', name: '드래곤', role: '중거리 광역 공격', img: 'hero-dragon-idle.png', home: [5.4, -1.6], range: 6.5, atkCd: 1.4,
    stats: { 공격력: 4, 방어력: 3.5, 속도: 2, 사거리: 3, 쿨타임: 2, 체력: 4 },
    prep: ['용인화', '브레스 조준', '화염 장막'], live: ['직선 화염 브레스', '날개 돌진', '화염 폭발'],
    undead: '브레스가 약해지는 대신 지나간 자리에 저주 화염을 남김', skills: ['breath', 'firewall'] },
  { id: 'commander', name: '사령관', role: '원거리 화력 지원', img: 'hero-commander-idle.png', home: [6.8, 1.5], range: 11, atkCd: 1.3,
    stats: { 공격력: 3, 방어력: 2, 속도: 2, 사거리: 5, 쿨타임: 3, 체력: 2 },
    prep: ['네이팜 예약', '병력 자동 사격', '지뢰 배치'], live: ['포격 지점 지정', '병력 재배치', '연막탄'],
    undead: '포격이 더 강해지지만 발사 위치가 미리 표시됨', skills: ['napalm', 'artillery'] },
  { id: 'giant', name: '거인', role: '근접 방어·제압', img: 'hero-giant-idle.png', home: [2.5, 0.2], range: 2.6, atkCd: 1.5,
    stats: { 공격력: 5, 방어력: 4, 속도: 1, 사거리: 2, 쿨타임: 2, 체력: 5 },
    prep: ['방패 진지', '도약 강습', '거대화'], live: ['땅울림', '붙잡아 던지기', '몸으로 막기'],
    undead: '더 거대해지고 넉백에 강해지지만 느려짐', skills: ['leap', 'stomp', 'grow'] },
  { id: 'ninja', name: '닌자 · 불', role: '원거리 술법 공격', img: 'hero-ninja-idle.png', home: [4.4, 2.9], range: 9, atkCd: 0.9,
    stats: { 공격력: 3.5, 방어력: 2, 속도: 4, 사거리: 4, 쿨타임: 4, 체력: 2 },
    prep: ['그림자 분신', '함정술', '술법 준비'], live: ['표창 연사', '그림자 이동', '속성 술법'],
    undead: '순간이동 대신 짧은 거리를 여러 번 이동', skills: ['fireball', 'shuriken', 'blink'] },
  { id: 'beast', name: '야수', role: '근접 추격·호위', img: 'hero-beast-idle.png', home: [3.3, -2.5], range: 2.7, atkCd: 1.1,
    stats: { 공격력: 4, 방어력: 3.5, 속도: 4, 사거리: 2, 쿨타임: 3, 체력: 4 },
    prep: ['아군 태우기', '맹수 돌격', '코끼리 떼', '뜯어먹기'], live: ['포효', '깨물어 부수기', '맹수 질주'],
    undead: '함성이 강해지는 대신 잠시 조작이 흔들리는 광란 상태', skills: ['roar', 'dash'] },
];
const OFFICERS = [
  { id: 'ogre', name: '오우거', tier: 3, img: 'undead-ogre.png', home: [-9.5, -5.2], desc: '느리지만 강한 근접 공격' },
  { id: 'dullahan', name: '듀라한', tier: 4, img: 'undead-flame-wraith.png', home: [-8.8, -2.2], desc: '돌진과 출혈 공격' },
  { id: 'deathknight', name: '데스나이트', tier: 5, img: 'undead-death-knight.png', home: [-8.6, 2.2], desc: '높은 방어력과 강한 제압력' },
  { id: 'lich', name: '리치', tier: 6, img: 'undead-lich.png', home: [-9.6, 5.0], desc: '원거리 저주와 소환 능력' },
  { id: 'deathdragon', name: '데스드래곤', tier: 7, img: 'undead-death-dragon.png', home: [-13.5, 0.2], desc: '공중 공격과 지속 화염' },
];
const SK = {
  breath: { name: '브레스 조준', kind: 'cone', range: 10, angle: 0.95, cd: 7, note: '원래 10초 준비 → 데모 0.7초' },
  firewall: { name: '화염 장막', kind: 'wall', range: 11, len: 6.5, cd: 8 },
  napalm: { name: '네이팜 예약', kind: 'circle', range: 24, r: 3.6, cd: 9, note: '원래 20초 후 → 데모 3초' },
  artillery: { name: '포격 지점 지정', kind: 'circle', range: 22, r: 2, cd: 2.5 },
  leap: { name: '도약 강습', kind: 'circle', range: 13, r: 3.2, cd: 7, note: '원래 10초 준비 → 데모 1초' },
  stomp: { name: '땅울림', kind: 'self', r: 3, cd: 4 },
  grow: { name: '거대화', kind: 'self', r: 1.5, cd: 1 },
  fireball: { name: '화룡구', kind: 'line', range: 13, w: 2, cd: 3.5 },
  shuriken: { name: '표창 연사 + 그림자 분신', kind: 'cone', range: 12, angle: 0.7, cd: 4 },
  blink: { name: '그림자 이동', kind: 'circle', range: 9, r: 0.8, cd: 3 },
  roar: { name: '포효', kind: 'self', r: 7.5, cd: 6 },
  dash: { name: '맹수 질주', kind: 'line', range: 9, w: 2.2, cd: 4 },
};
const KEYS = ['Q', 'W', 'E'];

// ───────────── 렌더러 / 씬 ─────────────
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#1a2031');
scene.fog = new THREE.Fog('#1a2031', 48, 95);

const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.5, 200);
camera.position.set(3, 19, 16);
const controls = new MapControls(camera, renderer.domElement);
controls.target.set(-1.5, 0, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.12;
controls.screenSpacePanning = false;
controls.minDistance = 10;
controls.maxDistance = 60;
controls.minPolarAngle = 0.35;
controls.maxPolarAngle = 1.1;
controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN };
controls.update();

scene.add(new THREE.HemisphereLight('#c4d6ff', '#4a3b2a', 1.0));
const sun = new THREE.DirectionalLight('#ffe2bd', 2.6);
sun.position.set(14, 24, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 24, bottom: -24, near: 1, far: 80 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun);
const rim = new THREE.DirectionalLight('#7a6cff', 0.7);
rim.position.set(-20, 10, -14);
scene.add(rim);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.45, 0.5, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const fx = new FX(scene);
function onResize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  const px = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  fx.setScale(px);
}
addEventListener('resize', onResize);
onResize();

// ───────────── 지형 ─────────────
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
{
  const geo = new THREE.PlaneGeometry(100, 70, 100, 70).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const cols = [];
  const grass = new THREE.Color('#5d8a48'), grass2 = new THREE.Color('#6f9a52'), blight = new THREE.Color('#3b3346'), blight2 = new THREE.Color('#4a3d55'), dirt = new THREE.Color('#8a6a48'), dirtB = new THREE.Color('#4e3f42');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const n = noise(x * 0.25, z * 0.25);
    const edge = Math.max(0, Math.abs(z) - 18) * 0.12 + Math.max(0, Math.abs(x) - 30) * 0.08;
    pos.setY(i, (n - 0.5) * 0.12 + edge * edge * 0.8);
    const k = THREE.MathUtils.smoothstep(x, -3, 2);
    const c = blight.clone().lerp(blight2, n).lerp(grass.clone().lerp(grass2, n), k);
    const road = 1 - THREE.MathUtils.smoothstep(Math.abs(z + Math.sin(x * 0.2) * 0.8), 1.8, 3.2);
    if (x < 8) c.lerp(dirtB.clone().lerp(dirt, k), road * 0.85);
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
  ground.receiveShadow = true;
  scene.add(ground);
}
const groundPlane = new THREE.Plane(V(0, 1, 0), 0);

// 소환 포탈 (적 본진 방향)
const PORTAL = V(-25, 0, 0);
{
  const g = new THREE.Group();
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
function loadGLB(path) {
  if (!glbCache.has(path)) glbCache.set(path, loader.loadAsync(encodeURI(path)).then((g) => g.scene).catch((e) => { console.warn('GLB 실패', path, e); return null; }));
  return glbCache.get(path);
}
function prep(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}
async function place(path, { x = 0, z = 0, y = 0, ry = 0, size, height, tint, maxH }) {
  const src = await loadGLB(path);
  if (!src) return null;
  const o = prep(src.clone(true));
  const box = new THREE.Box3().setFromObject(o);
  const sz = box.getSize(V());
  let s = height ? height / sz.y : size / Math.max(sz.x, sz.z);
  if (maxH) s = Math.min(s, maxH / sz.y);
  o.scale.setScalar(s);
  o.rotation.y = ry;
  o.position.set(x, y - box.min.y * s, z);
  if (tint) o.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.color.lerp(new THREE.Color(tint), 0.55); } });
  scene.add(o);
  return { o, h: sz.y * s, w: Math.max(sz.x, sz.z) * s, along: sz.x >= sz.z ? 'x' : 'z' };
}
const CASTLE = '../kenney_castle-kit/Models/GLB format/';
const FOREST = '../kenney_mini-forest_1.0/Models/GLB format/';
async function buildWorld() {
  const probe = await loadGLB(CASTLE + 'wall.glb');
  let wallRot = Math.PI / 2;
  if (probe) { const s = new THREE.Box3().setFromObject(probe).getSize(V()); wallRot = s.x >= s.z ? Math.PI / 2 : 0; }
  const jobs = [];
  for (const sgn of [-1, 1]) {
    for (let i = 0; i < 7; i++) jobs.push(place(CASTLE + 'wall.glb', { x: 0, z: sgn * (4.7 + i * 2), ry: wallRot, size: 2.02, maxH: 1.9 }));
    // 입구 양쪽 탑
    jobs.push((async () => {
      let y = 0;
      for (const part of ['tower-square-base.glb', 'tower-square-mid.glb', 'tower-square-top-roof-high.glb']) {
        const r = await place(CASTLE + part, { x: 0, z: sgn * 2.9, y, size: 1.7, maxH: part.includes('top') ? 1.6 : 1.3 });
        if (r) y += r.h * (part.includes('top') ? 1 : 0.98);
      }
      await place(CASTLE + 'flag.glb', { x: 0.3, z: sgn * 2.9, y, height: 1.2 });
    })());
  }
  // 생존자 진영: 숲, 천막
  const trees = [[12, -9], [14, -5], [16, 3], [13, 8], [10, 12], [18, -12], [20, 7], [9, -13], [22, -2], [15, 14], [7, 15], [11, -16]];
  trees.forEach(([x, z], i) => jobs.push(place(FOREST + (i % 2 ? 'tree.glb' : 'tree-high.glb'), { x, z, height: R(2.6, 3.6), ry: R(0, 6) })));
  jobs.push(place(FOREST + 'rocks-high.glb', { x: 6, z: -9, height: 1.4 }));
  jobs.push(place(FOREST + 'rocks-low.glb', { x: 8, z: 7, height: 0.8 }));
  // 언데드 진영: 고사목, 바위
  const dead = [[-14, -9], [-18, 7], [-21, -12], [-11, 11], [-24, 9], [-16, -14], [-28, -5], [-26, 13]];
  dead.forEach(([x, z], i) => jobs.push(place(FOREST + (i % 2 ? 'tree.glb' : 'tree-high.glb'), { x, z, height: R(2.4, 3.4), ry: R(0, 6), tint: '#3a3044' })));
  jobs.push(place(CASTLE + 'rocks-large.glb', { x: -17, z: -4.5, height: 1.3 }));
  jobs.push(place(CASTLE + 'rocks-small.glb', { x: -6, z: 7.5, height: 0.6 }));
  jobs.push(place(CASTLE + 'siege-ram-demolished.glb', { x: -5, z: -7, size: 2.5, ry: 0.6 }));
  await Promise.all(jobs);
  document.getElementById('loading').classList.add('done');
}
// 묘비, 수정 (절차 생성)
{
  const stoneM = new THREE.MeshStandardMaterial({ color: '#6c6878', flatShading: true });
  for (let i = 0; i < 16; i++) {
    const x = R(-30, -6), z = R(-15, 15);
    if (Math.abs(z) < 3.5 && x > -22) continue;
    const g = new THREE.Mesh(new THREE.BoxGeometry(0.6, R(0.7, 1.1), 0.18), stoneM);
    g.position.set(x, 0.4, z); g.rotation.set(R(-0.2, 0.2), R(0, 3), R(-0.2, 0.2)); g.castShadow = true;
    scene.add(g);
  }
  for (let i = 0; i < 10; i++) {
    const x = R(-30, -8), z = R(-14, 14);
    if (Math.abs(z) < 4) continue;
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(R(0.3, 0.6), 0), new THREE.MeshStandardMaterial({ color: '#8a5cff', emissive: '#7a4cff', emissiveIntensity: 1.6, flatShading: true }));
    c.scale.y = 2; c.position.set(x, 0.6, z); c.rotation.y = R(0, 3);
    scene.add(c);
  }
}

// ───────────── 유닛 ─────────────
const units = [], heroes = [], grunts = [], officers = [];
const hitboxes = [];
const labelsEl = document.getElementById('labels');
const hitGeo = new THREE.CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0);
const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

function makeUnit(kind, side, x, z, face, extra = {}) {
  const m = buildModel(kind);
  scene.add(m.root);
  const u = { kind, side, m, pos: V(x, 0, z), face, faceT: face, vel: V(), yOff: 0, hp: 100, maxHp: 100, alive: true, atk: 0, atkT: R(0, 1), walk: 0, busy: 0, flash: 0,
    status: {}, cds: {}, scale: 1, scaleT: 1, squash: 1, undead: false, ...extra };
  const hb = new THREE.Mesh(hitGeo, hitMat);
  hb.scale.set(m.radius * 1.15, m.height, m.radius * 1.15);
  hb.userData.unit = u;
  m.root.add(hb);
  hitboxes.push(hb);
  units.push(u);
  return u;
}
function addLabel(u, text, cls) {
  const el = document.createElement('div');
  el.className = 'lbl ' + cls;
  el.innerHTML = `<b>${text}</b><i><s></s></i>`;
  labelsEl.appendChild(el);
  u.label = el;
  u.labelName = el.querySelector('b');
  u.labelBar = el.querySelector('s');
}

HEROES.forEach((d, i) => {
  const h = makeUnit(d.id, 'hero', d.home[0], d.home[1], -Math.PI / 2 + 0.35, { def: d, home: V(d.home[0], 0, d.home[1]), index: i });
  addLabel(h, d.name, 'hero');
  heroes.push(h);
});
OFFICERS.forEach((d) => {
  const o = makeUnit(d.id, 'officer', d.home[0], d.home[1], Math.PI / 2 + 0.3, { def: d, home: V(d.home[0], 0, d.home[1]) });
  addLabel(o, `${d.tier}급 ${d.name}`, 'enemy');
  officers.push(o);
});
const GRUNT_DEF = { id: 'grunt', name: '일반 언데드', tier: 1, desc: '기본 근접 보병', img: null };
function spawnGrunt(stagger = 0) {
  const g = makeUnit('grunt', 'enemy', PORTAL.x - R(0, 3) + stagger, R(-6, 6), Math.PI / 2, { def: GRUNT_DEF, speed: R(1.5, 2.1), maxHp: 60, hp: 60 });
  g.m.root.position.copy(g.pos);
  grunts.push(g);
  return g;
}
for (let i = 0; i < 18; i++) spawnGrunt(i * 1.3);

function respawn(g) {
  g.pos.set(PORTAL.x - R(0, 3), 0, R(-6, 6));
  g.hp = g.maxHp; g.alive = true; g.status = {}; g.vel.set(0, 0, 0); g.aggro = null; g.vy = 0;
  g.clip = null;
  g.yOff = 0;
  g.m.root.visible = true;
  fx.burst(V(g.pos.x, 1, g.pos.z), 20, { speed: [1, 3], life: [0.5, 1], s: [0.5, 1.2], c0: PAL.soul.core, c1: PAL.soul.end });
}

// ───────────── 전투 유틸 ─────────────
let kills = 0;
const killsEl = document.getElementById('kills');
const flat = (v) => V(v.x, 0, v.z);
function play(u, name, speed = 1) {
  const c = getClip(u.kind, name);
  if (!c) return 0;
  u.clip = { c, t: 0, speed, name };
  return c.dur / speed;
}
function faceTo(u, p) { u.faceT = Math.atan2(p.x - u.pos.x, p.z - u.pos.z); }
function headPos(u, up = 0.15) { return V(u.pos.x, u.yOff + u.m.height * u.scale + up, u.pos.z); }
function anchor(u) { const p = V(); (u.m.parts.mouth || u.m.upper).getWorldPosition(p); return p; }
function palOf(h) { return h.undead ? PAL.undead : PAL.fire; }
function aliveGrunts() { return grunts.filter((g) => g.alive); }
function nearestGrunt(p, range) {
  let best = null, bd = range * range;
  for (const g of grunts) {
    if (!g.alive) continue;
    const d = (g.pos.x - p.x) ** 2 + (g.pos.z - p.z) ** 2;
    if (d < bd) { bd = d; best = g; }
  }
  return best;
}
const dmgPool = [];
function dmgText(p, text, color) {
  const el = document.createElement('div');
  el.className = 'dmg';
  el.textContent = text;
  el.style.color = color;
  labelsEl.appendChild(el);
  dmgPool.push({ el, p: p.clone(), t: 0, vx: R(-0.6, 0.6) });
}
function hurt(g, dmg, o = {}) {
  if (!g.alive || g.side !== 'enemy') return;
  const mult = o.src && o.src.crown ? 2 : 1;
  dmg = Math.round(dmg * mult * R(0.9, 1.1));
  g.hp -= dmg;
  g.flash = 1;
  if (o.kb) {
    g.vel.add(o.kb);
    const k = o.kb.length();
    if (k > 4.5 && g.yOff <= 0.01) g.vy = Math.min(8, k * 0.8);
  }
  if (!g.clip || g.clip.name === 'hit') play(g, 'hit');
  for (const k of ['stun', 'burn', 'bleed', 'slow']) if (o[k]) g.status[k] = Math.max(g.status[k] || 0, o[k]);
  if (!o.quiet) dmgText(headPos(g, 0.4), dmg, o.burn ? '#ffb347' : o.bleed ? '#ff6b7a' : '#ffffff');
  if (g.hp <= 0) kill(g);
}
function kill(g) {
  g.alive = false;
  g.deadT = 0;
  play(g, 'die', R(0.9, 1.2));
  kills++;
  killsEl.textContent = kills;
  const p = V(g.pos.x, 0.8, g.pos.z);
  fx.burst(p, 26, { speed: [1, 3], up: 1.2, life: [0.7, 1.4], s: [0.4, 1.1], c0: PAL.soul.core, c1: PAL.soul.end, g: 2.5 });
  fx.burst(p, 10, { speed: [0.5, 1.5], life: [0.8, 1.4], s: [0.6, 1.6], c0: PAL.soul.smoke, c1: PAL.soul.smoke, smoke: true, a0: 0.6 });
}
function radial(center, radius, fn) {
  for (const g of grunts) {
    if (!g.alive) continue;
    const dx = g.pos.x - center.x, dz = g.pos.z - center.z, d = Math.hypot(dx, dz);
    if (d < radius) fn(g, V(dx / (d || 1), 0, dz / (d || 1)), d);
  }
}

// ───────────── 투사체 ─────────────
const projectiles = [];
const shurikenGeo = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? 0.08 : 0.32; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  return new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false }).rotateX(Math.PI / 2);
})();
const shurikenMat = new THREE.MeshStandardMaterial({ color: '#d9dde8', metalness: 0.8, roughness: 0.25, emissive: '#6a6f88', emissiveIntensity: 0.5, flatShading: true });
function shootArc(from, to, dur, arc, { onStep, onHit, mesh }) {
  if (mesh) scene.add(mesh);
  projectiles.push({ type: 'arc', from: from.clone(), to: to.clone(), dur, arc, t: 0, onStep, onHit, mesh, pos: from.clone(), prev: from.clone() });
}
function shootLine(from, dir, speed, range, hitR, { onStep, onEnemy, onEnd, mesh, spin }) {
  if (mesh) { mesh.position.copy(from); scene.add(mesh); }
  projectiles.push({ type: 'line', pos: from.clone(), vel: dir.clone().setY(0).normalize().multiplyScalar(speed), left: range, hitR, hit: new Set(), onStep, onEnemy, onEnd, mesh, spin });
}
function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    let done = false;
    if (p.type === 'arc') {
      p.t += dt;
      const k = Math.min(1, p.t / p.dur);
      p.prev.copy(p.pos);
      p.pos.lerpVectors(p.from, p.to, k);
      p.pos.y += Math.sin(Math.PI * k) * p.arc;
      if (p.mesh) { p.mesh.position.copy(p.pos); p.mesh.lookAt(p.pos.clone().add(p.pos.clone().sub(p.prev))); }
      if (p.onStep) p.onStep(p.pos, dt, k);
      if (k >= 1) { done = true; p.onHit && p.onHit(p.to); }
    } else {
      const step = p.vel.clone().multiplyScalar(dt);
      p.pos.add(step);
      p.left -= step.length();
      if (p.mesh) { p.mesh.position.copy(p.pos); if (p.spin) p.mesh.rotation.y += dt * 25; }
      if (p.onStep) p.onStep(p.pos, dt);
      for (const g of grunts) {
        if (!g.alive || p.hit.has(g)) continue;
        if (Math.hypot(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < p.hitR + g.m.radius * 0.6) {
          p.hit.add(g);
          if (p.onEnemy && p.onEnemy(g, p) === 'stop') { p.left = 0; break; }
        }
      }
      if (p.left <= 0) { done = true; p.onEnd && p.onEnd(p.pos); }
    }
    if (done) { if (p.mesh) scene.remove(p.mesh); projectiles.splice(i, 1); }
  }
}

// ───────────── 기본 공격 ─────────────
function fireBolt(h, g, s = 0.5) {
  const P = palOf(h);
  const from = anchor(h);
  shootArc(from, V(g.pos.x, 0.8, g.pos.z), from.distanceTo(g.pos) / 16, 0.6, {
    onStep: (p) => { for (let k = 0; k < 5; k++) fx.add.spawn(p.x, p.y, p.z, R(-1, 1), R(0, 1.5), R(-1, 1), R(0.2, 0.4), 0.9 * s * 1.6, 0.2, P.core, P.end, 1, 1); },
    onHit: (p) => { fx.explosion(p, 0.3, P); hurt(g, 16, { burn: 2, src: h }); },
  });
}
function basicAttack(h, g) {
  const P = palOf(h);
  switch (h.kind) {
    case 'dragon': {
      if (h.pos.distanceTo(g.pos) < 2.8) {
        play(h, 'claw');
        fx.after(0.22, () => { if (!g.alive) return; slash(V(g.pos.x, 1.0, g.pos.z), h, P); hurt(g, 20, { burn: 2, kb: flat(g.pos).sub(flat(h.pos)).setLength(3), src: h }); });
      } else { play(h, 'spit'); fx.after(0.19, () => g.alive && fireBolt(h, g)); }
      break;
    }
    case 'commander': {
      play(h, 'shoot');
      for (let n = 0; n < 3; n++) fx.after(0.03 + n * 0.09, () => {
        if (!g.alive) return;
        const a = anchor(h), b = V(g.pos.x + R(-0.2, 0.2), 0.7, g.pos.z + R(-0.2, 0.2));
        for (let k = 0; k <= 10; k++) { const p = a.clone().lerp(b, k / 10); fx.add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.09, 0.22, 0.12, PAL.fire.core, PAL.fire.mid); }
        fx.burst(a, 6, { speed: [1, 3], life: [0.05, 0.12], s: [0.6, 0.2], c0: PAL.fire.core, c1: PAL.fire.mid });
        fx.burst(b, 6, { speed: [2, 5], life: [0.15, 0.3], s: [0.2, 0.05], c0: PAL.fire.core, c1: PAL.fire.mid, g: -10 });
        fx.light(a, '#ffc070', 12, 0.08);
        hurt(g, 7, { src: h });
      });
      break;
    }
    case 'giant': play(h, 'punch'); fx.after(0.33, () => {
      if (!g.alive) return;
      const dir = flat(g.pos).sub(flat(h.pos)).normalize();
      fx.burst(V(g.pos.x, 0.3, g.pos.z), 14, { speed: [1, 3], life: [0.5, 0.9], s: [0.6, 1.6], c0: PAL.dust.smoke, c1: PAL.dust.smoke, smoke: true, a0: 0.7 });
      fx.ring(g.pos, { r0: 0.2, r1: 1.4, life: 0.3, color: '#ffe6b0' });
      fx.shake += 0.12;
      hurt(g, 26, { kb: dir.multiplyScalar(5), src: h });
    }); break;
    case 'ninja': play(h, 'throw'); fx.after(0.16, () => g.alive && throwShuriken(h, flat(g.pos).sub(flat(h.pos)), 9, false)); break;
    case 'beast': play(h, 'maul'); fx.after(0.22, () => {
      if (!g.alive) return;
      slash(V(g.pos.x, 0.9, g.pos.z), h, PAL.blood);
      hurt(g, 15, { bleed: 2.5, src: h });
    }); break;
  }
}
function slash(p, h, P) {
  const base = h.face + Math.PI / 2;
  for (let k = 0; k < 18; k++) {
    const a = base + (k / 17 - 0.5) * 2.2;
    fx.add.spawn(p.x + Math.sin(a) * 0.7, p.y + (k / 17 - 0.5) * 0.6, p.z + Math.cos(a) * 0.7, Math.sin(a) * 2, 0, Math.cos(a) * 2, 0.22, 0.5, 0.15, PAL.fire.core, P.mid);
  }
}
function throwShuriken(h, dir, dmg, ghost, from) {
  const mesh = new THREE.Mesh(shurikenGeo, ghost ? new THREE.MeshBasicMaterial({ color: '#8a5cff', transparent: true, opacity: 0.8 }) : shurikenMat);
  const start = from || anchor(h);
  start.y = Math.max(start.y, 0.9);
  shootLine(start, dir, 20, 12, 0.35, {
    mesh, spin: true,
    onStep: (p) => { if (Math.random() < 0.7) fx.add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.18, 0.25, 0.05, ghost ? PAL.shadow.core : PAL.fire.core, ghost ? PAL.shadow.mid : PAL.water.mid); },
    onEnemy: (g, pr) => {
      fx.burst(pr.pos, 8, { speed: [2, 5], life: [0.1, 0.25], s: [0.25, 0.05], c0: PAL.fire.core, c1: PAL.water.mid, g: -8 });
      hurt(g, dmg, { src: h, bleed: ghost ? 0 : 1 });
      return 'stop';
    },
  });
}

// ───────────── 스킬 ─────────────
const CAST = {
  breath(h, p) {
    const P = palOf(h);
    h.busy = 2.4;
    faceTo(h, p);
    play(h, 'breath');
    fx.task(0.7, () => {
      const mp = anchor(h);
      for (let k = 0; k < 5; k++) {
        const o = V(R(-1, 1), R(-0.5, 1), R(-1, 1)).normalize().multiplyScalar(1.4);
        fx.add.spawn(mp.x + o.x, mp.y + o.y, mp.z + o.z, -o.x * 2.2, -o.y * 2.2, -o.z * 2.2, 0.4, 0.15, 0.6, P.mid, P.core);
      }
      fx.light(mp, P.mid, 10, 0.1);
    }, () => {
      let tick = 0;
      const dir0 = flat(p).sub(flat(h.pos)).normalize();
      fx.task(1.6, (dt, t) => {
        const mp = anchor(h);
        const aim = p.clone().sub(mp).normalize();
        for (let k = 0; k < 26; k++) {
          const d = aim.clone().applyAxisAngle(V(0, 1, 0), R(-0.42, 0.42)).add(V(0, R(-0.12, 0.12), 0)).normalize();
          const sp = R(11, 17);
          fx.add.spawn(mp.x, mp.y, mp.z, d.x * sp, d.y * sp, d.z * sp, R(0.5, 0.85), 0.3, R(1.6, 2.4), k % 3 ? P.mid : P.core, P.end, 1.8, 0.7, 0.42);
        }
        for (let k = 0; k < 4; k++) {
          const d = aim.clone().applyAxisAngle(V(0, 1, 0), R(-0.4, 0.4));
          fx.smoke.spawn(mp.x + d.x * 5, 0.8, mp.z + d.z * 5, d.x * 4, R(1, 2.5), d.z * 4, R(1.2, 2), 1.4, 3.5, P.smoke, P.smoke, 0.5, 1, 0.5);
        }
        fx.light(mp.clone().add(aim.clone().multiplyScalar(4)), P.mid, 25 + Math.random() * 12, 0.12);
        fx.shake = Math.max(fx.shake, 0.18);
        tick -= dt;
        if (tick <= 0) {
          tick = 0.14;
          radial(h.pos, 10.5, (g, dirTo) => {
            if (dirTo.dot(dir0) > Math.cos(0.5)) hurt(g, 9, { burn: 3, kb: dir0.clone().multiplyScalar(0.8), src: h, quiet: Math.random() < 0.7 });
          });
        }
      }, () => {
        for (let k = 0; k < 7; k++) {
          const q = flat(h.pos).add(dir0.clone().multiplyScalar(2.5 + k * 1.1)).add(V(R(-1, 1), 0, R(-1, 1)).multiplyScalar(0.3 + k * 0.15));
          fx.decal(q, 0.9 + k * 0.18, h.undead ? '#0e2418' : '#140c08', 10, 0.6);
          if (h.undead) cursedFire(q, 5, h);
        }
      });
    });
  },
  firewall(h, p) {
    const P = palOf(h);
    h.busy = 1;
    faceTo(h, p);
    play(h, 'spray');
    const dir = flat(p).sub(flat(h.pos)).normalize();
    const side = V(-dir.z, 0, dir.x);
    const pts = [];
    for (let i = 0; i < 9; i++) pts.push(p.clone().setY(0).add(side.clone().multiplyScalar((i / 8 - 0.5) * SK.firewall.len)));
    pts.forEach((q, i) => fx.after(0.25 + i * 0.05, () => {
      shootArc(anchor(h), q, 0.45, 2.2, {
        onStep: (s) => { for (let k = 0; k < 4; k++) fx.add.spawn(s.x, s.y, s.z, R(-0.5, 0.5), R(0, 1), R(-0.5, 0.5), 0.3, 0.8, 0.2, P.core, P.end); },
        onHit: (q2) => { fx.burst(V(q2.x, 0.3, q2.z), 16, { speed: [1, 4], life: [0.3, 0.6], s: [0.5, 1.4], c0: P.core, c1: P.end, g: 2 }); fx.glowDecal(q2, 1.0, P.mid, 6.5, 0.35); fx.decal(q2, 0.8, '#140c08', 9); },
      });
    }));
    fx.after(0.9, () => {
      let tick = 0;
      fx.task(6, (dt, t) => {
        const fade = Math.min(1, (6 - t) * 2);
        for (const q of pts) for (let k = 0; k < 3; k++) {
          if (Math.random() > fade) continue;
          fx.add.spawn(q.x + R(-0.4, 0.4), 0.15, q.z + R(-0.4, 0.4), R(-0.3, 0.3), R(2, 4.5), R(-0.3, 0.3), R(0.5, 0.9), R(0.6, 1.0), 0.2, P.core, P.end, 1.5, 1);
        }
        if (Math.random() < 0.3) { const q = pts[(Math.random() * pts.length) | 0]; fx.smoke.spawn(q.x, 1.8, q.z, 0, R(1, 2), 0, R(1, 2), 1, 2.5, P.smoke, P.smoke, 0.4, 0.5, 0.45); }
        fx.light(p.clone().setY(1.2), P.mid, 22 + Math.random() * 6, 0.1);
        tick -= dt;
        if (tick <= 0) {
          tick = 0.4;
          for (const g of grunts) if (g.alive && pts.some((q) => Math.hypot(q.x - g.pos.x, q.z - g.pos.z) < 0.95)) hurt(g, 11, { burn: 3, src: h, quiet: true });
        }
      });
    });
  },
  napalm(h, p) {
    h.busy = 1.0; play(h, 'radio');
    faceTo(h, p);
    const r = SK.napalm.r;
    const warn = new THREE.Group();
    const wr = new THREE.Mesh(ringGeoFlat(), new THREE.MeshBasicMaterial({ color: '#ff3a2a', transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    const wf = new THREE.Mesh(discFlat(), new THREE.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0.15, depthWrite: false }));
    const wi = new THREE.Mesh(ringGeoFlat(), wr.material);
    warn.add(wr, wf, wi);
    warn.position.set(p.x, 0.07, p.z);
    wr.scale.setScalar(r); wf.scale.setScalar(r);
    const cd = document.createElement('div');
    cd.className = 'countdown';
    labelsEl.appendChild(cd);
    const wait = 3;
    fx.anim(warn, wait, (k) => {
      wi.scale.setScalar(r * (1 - ((k * wait * 1.5) % 1)));
      wf.material.opacity = 0.12 + Math.sin(k * 40) * 0.06;
      const s = toScreen(V(p.x, 0.5, p.z));
      cd.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%,-50%)`;
      cd.textContent = Math.ceil(wait * (1 - k));
      if (k >= 1) cd.remove();
    });
    fx.after(wait - 0.7, () => {
      for (let i = 0; i < 8; i++) fx.after(i * 0.1, () => {
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r * 0.85;
        const q = V(p.x + Math.cos(a) * d, 0, p.z + Math.sin(a) * d);
        const bomb = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.4, 2, 6), new THREE.MeshStandardMaterial({ color: '#3d3f4e', flatShading: true }));
        shootArc(V(q.x + 9, 22, q.z - 3), q, 0.6, 0, {
          mesh: bomb,
          onStep: (s) => {
            fx.add.spawn(s.x, s.y, s.z, 0, 0, 0, 0.2, 0.6, 0.2, PAL.fire.core, PAL.fire.mid);
            fx.smoke.spawn(s.x, s.y, s.z, R(-0.3, 0.3), 0.5, R(-0.3, 0.3), 0.8, 0.4, 1.2, PAL.fire.smoke, PAL.fire.smoke, 0, 1, 0.5);
          },
          onHit: (q2) => { fx.explosion(q2, 1.05); radial(q2, 2, (g, dir) => hurt(g, 55, { kb: dir.multiplyScalar(7), burn: 4, src: h })); },
        });
      });
    });
    fx.after(wait + 0.3, () => {
      const pts = Array.from({ length: 16 }, () => { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r * 0.9; return V(p.x + Math.cos(a) * d, 0, p.z + Math.sin(a) * d); });
      pts.forEach((q) => fx.glowDecal(q, R(0.6, 1.0), PAL.fire.mid, 4.5, 0.3));
      let tick = 0;
      fx.task(4.5, (dt, t) => {
        for (const q of pts) if (Math.random() < 0.8 * (1 - t / 4.5) + 0.1) fx.add.spawn(q.x + R(-0.3, 0.3), 0.1, q.z + R(-0.3, 0.3), 0, R(1.5, 3.5), 0, R(0.4, 0.8), R(0.5, 0.9), 0.2, PAL.fire.core, PAL.fire.end, 1, 1);
        tick -= dt;
        if (tick <= 0) { tick = 0.5; radial(p, r, (g) => hurt(g, 8, { burn: 3, src: h, quiet: true })); }
      });
    });
  },
  artillery(h, p) {
    h.busy = 0.5; play(h, 'cannon');
    faceTo(h, p);
    const a = anchor(h);
    fx.burst(a, 20, { speed: [2, 6], life: [0.08, 0.2], s: [0.8, 0.2], c0: PAL.fire.core, c1: PAL.fire.mid });
    fx.burst(a, 6, { speed: [0.5, 1.5], life: [0.6, 1], s: [0.4, 1.2], c0: PAL.fire.smoke, c1: PAL.fire.smoke, smoke: true, a0: 0.5 });
    fx.light(a, '#ffc070', 25, 0.12);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffd080' }));
    shootArc(a, p, Math.max(0.5, a.distanceTo(p) / 18), 4, {
      mesh: shell,
      onStep: (s) => fx.add.spawn(s.x, s.y, s.z, 0, 0, 0, 0.3, 0.5, 0.1, PAL.fire.core, PAL.fire.mid),
      onHit: (q) => { fx.explosion(q, 0.85, h.undead ? PAL.undead : PAL.fire); radial(q, 2, (g, dir) => hurt(g, 45, { kb: dir.multiplyScalar(6), src: h })); },
    });
  },
  leap(h, p) {
    h.busy = 2.4;
    faceTo(h, p);
    play(h, 'leap');
    const mk = new THREE.Mesh(ringGeoFlat(), new THREE.MeshBasicMaterial({ color: '#ffcf6a', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    mk.position.set(p.x, 0.08, p.z);
    fx.anim(mk, 1.75, (k) => { mk.scale.setScalar(SK.leap.r * (1.6 - k * 0.6)); mk.material.opacity = 0.4 + 0.5 * k; });
    fx.task(1.0, (dt, t) => { if (Math.random() < 0.4) fx.smoke.spawn(h.pos.x + R(-0.8, 0.8), 0.1, h.pos.z + R(-0.8, 0.8), R(-1, 1), 0.5, R(-1, 1), 0.6, 0.5, 1, PAL.dust.smoke, PAL.dust.smoke, 0, 1, 0.5); }, () => {
      const start = h.pos.clone();
      fx.burst(V(start.x, 0.2, start.z), 22, { speed: [1, 4], up: 0.1, life: [0.6, 1.1], s: [0.6, 1.8], c0: PAL.dust.smoke, c1: PAL.dust.smoke, smoke: true, a0: 0.7 });
      fx.task(0.75, (dt, t) => {
        const k = t / 0.75;
        h.pos.lerpVectors(start, flat(p), k);
        h.yOff = Math.sin(Math.PI * k) * 5.5;
      }, () => {
        h.yOff = 0; h.squash = 0.8; h.returnDelay = 3;
        fx.after(0.12, () => (h.squash = 1));
        impact(h, p, 3.4, 55, 9, 1.6, 1.0);
      });
    });
  },
  stomp(h) {
    h.busy = 0.95;
    play(h, 'pound');
    fx.after(0.38, () => { h.squash = 0.88; impact(h, h.pos, SK.stomp.r, 28, 6, 1.2, 0.55); });
    fx.after(0.5, () => (h.squash = 1));
  },
  grow(h) {
    h.scaleT = h.scaleT > 1 ? 1 : 1.4;
    play(h, 'flex');
    fx.ring(h.pos, { r0: 0.5, r1: 3.5, life: 0.5, color: '#ffd28a', torus: true });
    fx.burst(V(h.pos.x, 0.3, h.pos.z), 30, { speed: [1, 4], up: 0.2, life: [0.6, 1.2], s: [0.6, 1.8], c0: PAL.dust.smoke, c1: PAL.dust.smoke, smoke: true, a0: 0.6 });
    fx.shake += 0.45;
    dmgText(headPos(h, 0.6), h.scaleT > 1 ? '거대화!' : '원래 크기', '#ffd28a');
  },
  fireball(h, p) {
    const P = palOf(h);
    h.busy = 0.9;
    faceTo(h, p);
    const dir = flat(p).sub(flat(h.pos)).normalize();
    play(h, 'seal');
    fx.task(0.45, () => { const a = anchor(h); fx.add.spawn(a.x + R(-0.3, 0.3), a.y + R(-0.3, 0.3), a.z + R(-0.3, 0.3), 0, 0, 0, 0.2, 0.3, 0.6, P.core, P.mid); }, () => {
      const start = anchor(h); start.y = 1.0;
      const L = fx.light(start, P.mid, 0, 0.1);
      shootLine(start, dir, 14, SK.fireball.range, 1.0, {
        onStep: (s) => {
          for (let k = 0; k < 18; k++) { const o = V(R(-1, 1), R(-1, 1), R(-1, 1)).multiplyScalar(0.35); fx.add.spawn(s.x + o.x, s.y + o.y, s.z + o.z, o.x * 2 - dir.x * 3, o.y * 2 + 0.5, o.z * 2 - dir.z * 3, R(0.25, 0.5), R(1.0, 1.6), 0.3, P.core, P.end, 1, 2); }
          fx.smoke.spawn(s.x, s.y + 0.3, s.z, R(-0.5, 0.5), 1, R(-0.5, 0.5), 0.9, 0.6, 1.6, P.smoke, P.smoke, 0.3, 1, 0.4);
          L.l.position.copy(s); L.peak = 30; L.t = 0; L.dur = 0.15;
        },
        onEnemy: (g) => hurt(g, 38, { burn: 4, kb: dir.clone().multiplyScalar(4), src: h }),
        onEnd: (s) => fx.explosion(s, 0.75, P),
      });
    });
  },
  shuriken(h, p) {
    h.busy = 0.7;
    faceTo(h, p);
    play(h, 'fan');
    const dir = flat(p).sub(flat(h.pos)).normalize();
    for (let i = 0; i < 5; i++) fx.after(0.1 + i * 0.07, () => { throwShuriken(h, dir.clone().applyAxisAngle(V(0, 1, 0), (i - 2) * 0.16), 15, false); });
    // 그림자 분신: 본체 표창을 따라 던짐 (피해 감소)
    const side = V(-dir.z, 0, dir.x).multiplyScalar(1.3);
    const ghost = buildModel('ninja');
    makeGhost(ghost);
    const gp = h.pos.clone().add(side);
    ghost.root.position.copy(gp);
    ghost.root.rotation.y = h.faceT;
    fx.burst(V(gp.x, 0.8, gp.z), 24, { speed: [1, 3], life: [0.5, 0.9], s: [0.8, 1.8], c0: PAL.shadow.smoke, c1: PAL.shadow.smoke, smoke: true, a0: 0.8 });
    let t0 = 0;
    fx.anim(ghost.root, 1.8, (k, dt) => {
      t0 += dt;
      animate(ghost, t0 * 1.3, { clip: { c: getClip('ninja', 'fan'), t: Math.max(0, t0 - 0.1) } });
      ghost.root.traverse((o) => o.isMesh && (o.material.opacity = 0.55 * Math.min(1, (1 - k) * 4)));
    });
    for (let i = 0; i < 5; i++) fx.after(0.12 + i * 0.06, () => throwShuriken(h, dir.clone().applyAxisAngle(V(0, 1, 0), (i - 2) * 0.16), 7, true, V(gp.x, 1, gp.z)));
  },
  blink(h, p) {
    h.busy = 0.5;
    play(h, 'vanish');
    const puff = (q) => {
      fx.burst(V(q.x, 0.7, q.z), 40, { speed: [1, 4], up: 0.2, life: [0.6, 1.1], s: [1, 2.2], c0: PAL.shadow.smoke, c1: PAL.shadow.smoke, smoke: true, a0: 0.85 });
      fx.burst(V(q.x, 0.8, q.z), 20, { speed: [2, 5], life: [0.2, 0.5], s: [0.4, 0.1], c0: PAL.shadow.core, c1: PAL.shadow.mid });
      fx.ring(q, { r0: 0.3, r1: 2, life: 0.35, color: '#b9a0ff' });
    };
    fx.after(0.12, () => puff(h.pos));
    const steps = h.undead ? 3 : 1;
    const from = h.pos.clone();
    for (let s = 1; s <= steps; s++) fx.after(0.14 + 0.12 * s, () => { h.pos.lerpVectors(from, flat(p), s / steps); puff(h.pos); faceTo(h, V(h.pos.x - 5, 0, h.pos.z)); });
    h.returnDelay = 3;
  },
  roar(h) {
    h.busy = 1.15;
    play(h, 'roar');
    const P = h.undead ? PAL.undead : { ring: new THREE.Color('#ffb060'), core: new THREE.Color('#fff0d0'), mid: new THREE.Color('#ff7a3a') };
    for (let i = 0; i < 4; i++) fx.after(0.22 + i * 0.13, () => fx.ring(h.pos, { r0: 0.8, r1: SK.roar.r, life: 0.7, color: P.ring, torus: true, y: 1.0 - i * 0.15, opacity: 0.9 }));
    fx.after(0.22, () => {
      fx.shake += 0.5;
      const m = anchor(h);
      for (let k = 0; k < 60; k++) { const a = Math.random() * 6.28; fx.add.spawn(m.x, m.y, m.z, Math.cos(a) * 9, R(-0.5, 0.5), Math.sin(a) * 9, 0.5, 0.4, 0.1, P.core, P.mid, 0, 1.5); }
      radial(h.pos, SK.roar.r, (g) => { g.aggro = h; g.aggroT = 4; g.status.slow = Math.max(g.status.slow || 0, 1.5); dmgText(headPos(g, 0.4), '!', '#ff5050'); });
    });
  },
  dash(h, p) {
    h.busy = 0.6;
    faceTo(h, p);
    const start = h.pos.clone(), end = flat(p);
    const dir = end.clone().sub(start).normalize();
    const side = V(-dir.z, 0, dir.x);
    const hit = new Set();
    play(h, 'pounce');
    fx.after(0.08, () => fx.task(0.26, (dt, t) => {
      h.pos.lerpVectors(start, end, t / 0.26);
      for (let k = 0; k < 6; k++) {
        const o = side.clone().multiplyScalar(R(-0.8, 0.8));
        fx.add.spawn(h.pos.x + o.x, R(0.4, 1.8), h.pos.z + o.z, -dir.x * 18, 0, -dir.z * 18, 0.12, 0.25, 0.1, new THREE.Color('#ffffff'), new THREE.Color('#ffd6a0'));
      }
      fx.smoke.spawn(h.pos.x, 0.2, h.pos.z, R(-1, 1), 0.6, R(-1, 1), 0.8, 0.6, 1.6, PAL.dust.smoke, PAL.dust.smoke, 0, 1, 0.6);
      radial(h.pos, 1.5, (g) => {
        if (hit.has(g)) return;
        hit.add(g);
        const s2 = Math.sign(side.dot(flat(g.pos).sub(h.pos))) || 1;
        slash(V(g.pos.x, 0.9, g.pos.z), h, PAL.blood);
        hurt(g, 32, { kb: side.clone().multiplyScalar(s2 * 7).add(dir.clone().multiplyScalar(2)), bleed: 4, slow: 3, src: h });
      });
    }, () => { fx.shake += 0.2; h.returnDelay = 2; }));
  },
};
function impact(h, p, r, dmg, kb, stun, s) {
  const q = V(p.x, 0.2, p.z);
  fx.shake += 0.9 * s;
  fx.light(V(p.x, 1.5, p.z), '#ffcf8a', 60 * s, 0.3);
  fx.ring(q, { r0: 0.5, r1: r * 1.4, life: 0.55, color: '#ffe0a0', torus: true, y: 0.3 });
  fx.ring(q, { r0: 0.3, r1: r, life: 0.35, color: '#ffffff', opacity: 0.8 });
  fx.burst(q, 55 * s, { speed: [3, 8], up: 0.05, spread: 0.3, life: [0.7, 1.3], s: [0.9, 2.6], c0: PAL.dust.smoke, c1: PAL.dust.end, smoke: true, drag: 2.5, a0: 0.8 });
  fx.burst(q, 30 * s, { speed: [4, 9], up: 1.2, life: [0.8, 1.2], s: [0.3, 0.25], c0: new THREE.Color('#7a5a40'), c1: new THREE.Color('#4a3424'), smoke: true, g: -18, drag: 0.3 });
  fx.burst(q, 25 * s, { speed: [4, 10], up: 0.5, life: [0.2, 0.45], s: [0.35, 0.05], c0: PAL.dust.core, c1: PAL.dust.mid, g: -10 });
  fx.decal(q, r * 0.7, '#2a1c12', 10, 0.75);
  radial(p, r, (g, dir) => hurt(g, dmg, { kb: dir.multiplyScalar(kb).setY(0), stun, src: h }));
}
function cursedFire(q, dur, h) {
  let tick = 0;
  fx.task(dur, (dt) => {
    if (Math.random() < 0.6) fx.add.spawn(q.x + R(-0.4, 0.4), 0.1, q.z + R(-0.4, 0.4), 0, R(1, 2.5), 0, R(0.4, 0.8), 0.6, 0.15, PAL.undead.core, PAL.undead.end, 1, 1);
    tick -= dt;
    if (tick <= 0) { tick = 0.5; radial(q, 1, (g) => hurt(g, 5, { src: h })); }
  });
}
let _ring, _disc;
function ringGeoFlat() { return (_ring ||= new THREE.RingGeometry(0.9, 1, 64).rotateX(-Math.PI / 2)); }
function discFlat() { return (_disc ||= new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2)); }

// ───────────── 스킬 조준 표시 ─────────────
const indMat = new THREE.MeshBasicMaterial({ color: '#4fd2ff', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
const indLineMat = new THREE.MeshBasicMaterial({ color: '#8fe6ff', transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
const ind = {
  circle: new THREE.Group(),
  cone: new THREE.Mesh(new THREE.CircleGeometry(1, 32, -0.5, 1).rotateX(-Math.PI / 2), indMat),
  line: new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0).rotateX(-Math.PI / 2), indMat),
  wall: new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), indMat),
  range: new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#8fe6ff', transparent: true, opacity: 0.35, depthWrite: false })),
};
ind.circle.add(new THREE.Mesh(discFlat(), indMat), new THREE.Mesh(ringGeoFlat(), indLineMat));
for (const k in ind) { ind[k].visible = false; ind[k].position.y = 0.06; ind[k].renderOrder = 5; scene.add(ind[k]); }
const selRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#57ff7a', transparent: true, opacity: 0.9, depthWrite: false }));
selRing.visible = false;
scene.add(selRing);
const crownMesh = (() => {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: '#ffcf3a', emissive: '#ffaa00', emissiveIntensity: 1.4, metalness: 0.6, roughness: 0.3, flatShading: true });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.14, 8, 1, true), m);
  g.add(band);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const c = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 4), m); c.position.set(Math.cos(a) * 0.27, 0.15, Math.sin(a) * 0.27); g.add(c); }
  g.visible = false;
  scene.add(g);
  return g;
})();

// ───────────── 입력 ─────────────
const raycaster = new THREE.Raycaster();
const mouseNDC = new THREE.Vector2();
const mouseGround = V();
let selected = null, targeting = null;
renderer.domElement.addEventListener('pointermove', (e) => {
  mouseNDC.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
});
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
renderer.domElement.addEventListener('pointerdown', (e) => {
  mouseNDC.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(mouseNDC, camera);
  if (e.button === 2) { if (targeting) cancelTarget(); return; }
  if (e.button !== 0) return;
  if (targeting) {
    raycaster.ray.intersectPlane(groundPlane, mouseGround);
    castAt(targeting.hero, targeting.skill, clampTarget(targeting.hero, targeting.skill, mouseGround));
    cancelTarget();
    return;
  }
  const hits = raycaster.intersectObjects(hitboxes, false).filter((h) => h.object.userData.unit.alive);
  select(hits.length ? hits[0].object.userData.unit : null);
});
const keys = {};
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.repeat) return;
  if (e.code.startsWith('Digit')) { const i = +e.code.slice(5) - 1; if (heroes[i]) { select(heroes[i]); if (e.shiftKey) focusOn(heroes[i]); } }
  if (e.code === 'Escape') cancelTarget();
  const ki = { KeyQ: 0, KeyW: 1, KeyE: 2 }[e.code];
  if (ki !== undefined && selected && selected.side === 'hero') startSkill(selected, selected.def.skills[ki]);
  if (e.code === 'KeyU' && selected && selected.side === 'hero') toggleUndead(selected);
  if (e.code === 'KeyC') toggleCrown();
  if (e.code === 'Space') { e.preventDefault(); spawnWave(); }
});
addEventListener('keyup', (e) => (keys[e.code] = false));

function clampTarget(h, id, p) {
  const s = SK[id];
  const d = flat(p).sub(flat(h.pos));
  if (s.range && d.length() > s.range) d.setLength(s.range);
  return flat(h.pos).add(d);
}
function startSkill(h, id) {
  if (!id || h.busy > 0 || (h.cds[id] || 0) > 0) return;
  const s = SK[id];
  if (s.kind === 'self') return castAt(h, id, h.pos.clone());
  targeting = { hero: h, skill: id };
  document.body.classList.add('aiming');
  refreshPanel();
}
function cancelTarget() {
  targeting = null;
  for (const k in ind) ind[k].visible = false;
  document.body.classList.remove('aiming');
  refreshPanel();
}
function castAt(h, id, p) {
  if (h.busy > 0 || (h.cds[id] || 0) > 0) return;
  h.cds[id] = SK[id].cd;
  CAST[id](h, p);
  refreshPanel();
}
function updateIndicator() {
  for (const k in ind) ind[k].visible = false;
  if (!targeting) return;
  const { hero: h, skill: id } = targeting;
  const s = SK[id];
  raycaster.setFromCamera(mouseNDC, camera);
  if (!raycaster.ray.intersectPlane(groundPlane, mouseGround)) return;
  const p = clampTarget(h, id, mouseGround);
  const d = flat(p).sub(flat(h.pos));
  const ang = Math.atan2(-d.z, d.x);
  ind.range.visible = true;
  ind.range.position.set(h.pos.x, 0.05, h.pos.z);
  ind.range.scale.setScalar(s.range);
  if (s.kind === 'circle') { ind.circle.visible = true; ind.circle.position.set(p.x, 0.06, p.z); ind.circle.scale.setScalar(s.r); }
  if (s.kind === 'cone') {
    ind.cone.visible = true;
    ind.cone.geometry.dispose();
    ind.cone.geometry = new THREE.CircleGeometry(1, 32, -s.angle / 2, s.angle).rotateX(-Math.PI / 2);
    ind.cone.position.set(h.pos.x, 0.06, h.pos.z); ind.cone.rotation.y = ang; ind.cone.scale.setScalar(s.range);
  }
  if (s.kind === 'line') { ind.line.visible = true; ind.line.position.set(h.pos.x, 0.06, h.pos.z); ind.line.rotation.y = ang; ind.line.scale.set(id === 'dash' ? d.length() : s.range, 1, s.w); }
  if (s.kind === 'wall') { ind.wall.visible = true; ind.wall.position.set(p.x, 0.06, p.z); ind.wall.rotation.y = ang; ind.wall.scale.set(0.9, 1, s.len); }
}

// ───────────── 특수 기능: 언데드화 / 왕관 / 웨이브 ─────────────
function toggleUndead(h) {
  h.undead = !h.undead;
  setUndead(h.m, h.undead);
  h.labelName.textContent = (h.undead ? '언데드 ' : '') + h.def.name;
  h.label.classList.toggle('undead', h.undead);
  const p = V(h.pos.x, 1, h.pos.z);
  fx.burst(p, 50, { speed: [1, 4], up: 1, life: [0.8, 1.5], s: [0.5, 1.5], c0: PAL.soul.core, c1: PAL.soul.end, g: 2 });
  fx.burst(p, 20, { speed: [0.5, 2], life: [1, 1.6], s: [1, 2.5], c0: PAL.undead.smoke, c1: PAL.undead.smoke, smoke: true, a0: 0.8 });
  fx.ring(h.pos, { r0: 0.4, r1: 3, life: 0.6, color: '#6dffb0', torus: true });
  fx.light(p, '#3dff8a', 30, 0.5);
  refreshPanel();
}
let crownHolder = null;
function toggleCrown() {
  if (crownHolder) { crownHolder.crown = false; crownHolder = null; crownMesh.visible = false; refreshPanel(); return; }
  crownHolder = heroes[(Math.random() * heroes.length) | 0];
  crownHolder.crown = true;
  crownMesh.visible = true;
  fx.burst(headPos(crownHolder, 0.5), 40, { speed: [1, 4], life: [0.5, 1], s: [0.4, 0.1], c0: new THREE.Color('#fff6c0'), c1: new THREE.Color('#ffaa00'), g: -3 });
  dmgText(headPos(crownHolder, 0.8), '왕관! 피해 2배', '#ffd23a');
  refreshPanel();
}
function spawnWave() {
  const n = Math.min(12, 46 - grunts.length);
  for (let i = 0; i < n; i++) spawnGrunt(-i * 0.4);
  fx.ring(PORTAL, { r0: 1, r1: 8, life: 0.8, color: '#6dffb0', torus: true, y: 0.3 });
  fx.burst(V(PORTAL.x, 3, PORTAL.z), 80, { speed: [2, 6], life: [0.6, 1.2], s: [0.5, 1.5], c0: PAL.soul.core, c1: PAL.shadow.mid });
}

// ───────────── UI 패널 ─────────────
const panel = document.getElementById('panel');
const rosterEl = document.getElementById('roster');
heroes.forEach((h, i) => {
  const b = document.createElement('button');
  b.className = 'rost';
  b.innerHTML = `<img src="${IMG + h.def.img}"><span>${i + 1}</span>`;
  b.title = h.def.name;
  b.onclick = () => { select(h); focusOn(h); };
  rosterEl.appendChild(b);
  h.rostEl = b;
});
function focusOn(u) {
  const off = camera.position.clone().sub(controls.target);
  controls.target.copy(flat(u.pos));
  camera.position.copy(controls.target).add(off);
}
function select(u) {
  selected = u;
  if (targeting) cancelTarget();
  heroes.forEach((h) => h.rostEl.classList.toggle('on', h === u));
  refreshPanel();
}
const statBar = (v) => `<span class="bar"><s style="width:${(v / 5) * 100}%"></s></span>`;
function refreshPanel() {
  const u = selected;
  if (!u) { panel.innerHTML = `<div class="empty">유닛을 클릭하거나 <kbd>1</kbd>~<kbd>5</kbd>를 눌러 영웅을 선택하세요</div>`; return; }
  const d = u.def;
  const img = d.img ? `<img class="portrait" src="${IMG + d.img}">` : `<div class="portrait ph">1급</div>`;
  if (u.side !== 'hero') {
    panel.innerHTML = `${img}<div class="info"><h2>${d.tier}급 · ${d.name}</h2><div class="role enemy">언데드 군</div><p>${d.desc}</p>
      <p class="hint">언데드는 웨이브가 진행될수록 수와 급수가 올라갑니다. 생존자에서 퇴출된 플레이어도 이 편에 합류합니다.</p></div>`;
    return;
  }
  const stats = Object.entries(d.stats).map(([k, v]) => `<div class="st"><em>${k}</em>${statBar(v)}</div>`).join('');
  const skills = d.skills.map((id, i) => {
    const s = SK[id], cd = u.cds[id] || 0;
    const on = targeting && targeting.skill === id && targeting.hero === u;
    return `<button class="sk ${on ? 'on' : ''} ${cd > 0 ? 'cd' : ''}" data-i="${i}"><kbd>${KEYS[i]}</kbd><b>${s.name}</b>${s.note ? `<small>${s.note}</small>` : ''}<i style="height:${(cd / s.cd) * 100}%"></i></button>`;
  }).join('');
  panel.innerHTML = `${img}<div class="info"><h2>${u.undead ? '<span class="ud">언데드</span> ' : ''}${d.name}${u.crown ? ' <span class="crown">👑 x2</span>' : ''}</h2><div class="role">${d.role}</div>
    <div class="stats">${stats}</div>
    <div class="lists"><div><em>준비</em>${d.prep.join(' · ')}</div><div><em>실시간</em>${d.live.join(' · ')}</div>${u.undead ? `<div class="ud"><em>언데드</em>${d.undead}</div>` : ''}</div></div>
    <div class="skills">${skills}<button class="sk alt" id="udBtn"><kbd>U</kbd><b>${u.undead ? '생존자로 되돌리기' : '언데드화 미리보기'}</b></button></div>`;
  panel.querySelectorAll('.sk[data-i]').forEach((b) => (b.onclick = () => startSkill(u, d.skills[+b.dataset.i])));
  panel.querySelector('#udBtn').onclick = () => toggleUndead(u);
}
document.getElementById('waveBtn').onclick = spawnWave;
document.getElementById('crownBtn').onclick = toggleCrown;

// ───────────── 업데이트 ─────────────
const tmpV = V();
function toScreen(p) {
  tmpV.copy(p).project(camera);
  return { x: (tmpV.x * 0.5 + 0.5) * innerWidth, y: (-tmpV.y * 0.5 + 0.5) * innerHeight, vis: tmpV.z < 1 };
}
function lerpAngle(a, b, k) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}
function syncUnit(u, dt, t) {
  u.face = lerpAngle(u.face, u.faceT, 1 - Math.exp(-dt * 10));
  u.scale += (u.scaleT - u.scale) * (1 - Math.exp(-dt * 5));
  u.m.root.position.set(u.pos.x, u.yOff, u.pos.z);
  u.m.root.rotation.y = u.face;
  u.m.root.scale.setScalar(u.scale);
  u.atk = Math.max(0, u.atk - dt * 3);
  u.flash = Math.max(0, u.flash - dt * 6);
  setFlash(u.m, u.flash);
  if (u.clip) {
    u.clip.t += dt * u.clip.speed;
    if (u.clip.t >= u.clip.c.dur && !u.clip.c.hold) u.clip = null;
  }
  animate(u.m, t, { walk: Math.min(1, u.walk), atk: u.atk, squash: u.squash, clip: u.clip, stun: u.status.stun || 0 });
}
function updateHero(h, dt, t) {
  for (const k in h.cds) h.cds[k] = Math.max(0, h.cds[k] - dt);
  h.busy -= dt; h.atkT -= dt; h.returnDelay = (h.returnDelay || 0) - dt;
  let moving = false;
  if (h.busy <= 0) {
    const g = nearestGrunt(h.pos, h.def.range);
    if (g) {
      if (h.atkT <= 0) { faceTo(h, g.pos); basicAttack(h, g); h.atkT = h.def.atkCd; }
    } else if (h.returnDelay <= 0 && h.pos.distanceTo(h.home) > 0.25) {
      const d = h.home.clone().sub(h.pos);
      const sp = 2 + h.def.stats.속도 * 0.8;
      h.pos.add(d.clone().setLength(Math.min(d.length(), sp * dt)));
      faceTo(h, h.home);
      moving = true;
    } else if (!g) h.faceT = lerpAngle(h.faceT, -Math.PI / 2 + 0.35, dt * 2);
  }
  if (h.walk <= 1) h.walk += ((moving ? 1 : 0) - h.walk) * Math.min(1, dt * 8);
  if (h.undead && Math.random() < dt * 10) fx.add.spawn(h.pos.x + R(-0.5, 0.5), R(0.1, 1.2), h.pos.z + R(-0.5, 0.5), 0, R(0.6, 1.4), 0, R(0.6, 1.1), 0.35, 0.1, PAL.soul.core, PAL.soul.end);
  syncUnit(h, dt, t);
}
function updateGrunt(g, dt, t) {
  if (!g.alive) {
    g.deadT += dt;
    if (g.vy || g.yOff > 0) { g.vy = (g.vy || 0) - 28 * dt; g.yOff = Math.max(0, g.yOff + g.vy * dt); g.pos.addScaledVector(g.vel, dt); if (g.yOff === 0) g.vy = 0; }
    else if (g.deadT > 1.2) g.yOff = -(g.deadT - 1.2) * 0.8;
    if (g.deadT > 2.2) { g.m.root.visible = false; }
    if (g.deadT > 3.5) respawn(g);
    g.walk = 0;
    syncUnit(g, dt, t);
    return;
  }
  const st = g.status;
  for (const k in st) st[k] = Math.max(0, st[k] - dt);
  if (st.burn > 0) {
    g.burnTick = (g.burnTick || 0) - dt;
    if (g.burnTick <= 0) { g.burnTick = 0.5; g.hp -= 3; if (g.hp <= 0) return kill(g); }
    if (Math.random() < dt * 25) fx.add.spawn(g.pos.x + R(-0.3, 0.3), R(0.3, 1), g.pos.z + R(-0.3, 0.3), 0, R(1, 2), 0, R(0.3, 0.5), 0.5, 0.15, PAL.fire.core, PAL.fire.end, 1);
  }
  if (st.bleed > 0) {
    g.bleedTick = (g.bleedTick || 0) - dt;
    if (g.bleedTick <= 0) { g.bleedTick = 0.5; g.hp -= g.walk > 0.3 ? 4 : 2; if (g.hp <= 0) return kill(g); }
    if (Math.random() < dt * 10) fx.smoke.spawn(g.pos.x + R(-0.2, 0.2), R(0.5, 0.9), g.pos.z + R(-0.2, 0.2), R(-0.3, 0.3), 0.5, R(-0.3, 0.3), 0.6, 0.18, 0.08, PAL.blood.mid, PAL.blood.end, -6, 0.5, 1);
  }
  if (st.stun > 0 && Math.random() < dt * 14) {
    const a = t * 8 + Math.random(), hp = headPos(g, 0.15);
    fx.add.spawn(hp.x + Math.cos(a) * 0.35, hp.y, hp.z + Math.sin(a) * 0.35, 0, 0, 0, 0.3, 0.22, 0.1, new THREE.Color('#fff7a0'), new THREE.Color('#ffc020'));
  }
  // 이동
  if (g.vy || g.yOff > 0) {
    g.vy -= 28 * dt;
    g.yOff += g.vy * dt;
    if (g.yOff <= 0) {
      g.yOff = 0;
      if (g.vy < -4) { fx.burst(V(g.pos.x, 0.15, g.pos.z), 8, { speed: [1, 2.5], up: 0.1, life: [0.4, 0.8], s: [0.5, 1.2], c0: PAL.dust.smoke, c1: PAL.dust.smoke, smoke: true, a0: 0.6 }); g.status.stun = Math.max(g.status.stun || 0, 0.4); }
      g.vy = 0;
    }
  }
  g.vel.multiplyScalar(Math.exp(-dt * (g.yOff > 0 ? 1.5 : 5)));
  g.pos.addScaledVector(g.vel, dt);
  g.atkT -= dt;
  let target = null, stopDist = 0.2;
  if (g.aggro && (g.aggroT -= dt) > 0) { target = g.aggro.pos; stopDist = g.aggro.m.radius + 0.7; }
  else if (g.pos.x < -0.8) target = V(0.6, 0, THREE.MathUtils.clamp(g.pos.z, -1.4, 1.4));
  else {
    let best = null, bd = 1e9;
    for (const h of heroes) { const d = h.pos.distanceToSquared(g.pos); if (d < bd) { bd = d; best = h; } }
    target = best.pos; stopDist = best.m.radius * best.scale + 0.6;
  }
  const to = flat(target).sub(flat(g.pos));
  const dist = to.length();
  let moving = false;
  if (st.stun <= 0) {
    faceTo(g, target);
    if (dist > stopDist) {
      const sp = g.speed * (st.slow > 0 ? 0.45 : 1);
      g.pos.addScaledVector(to.normalize(), Math.min(dist - stopDist, sp * dt));
      moving = true;
    } else if (g.atkT <= 0 && g.pos.x > -0.8) { play(g, Math.random() < 0.5 ? 'swipe' : 'swipe2'); g.atkT = R(0.9, 1.4); }
  }
  for (const o of grunts) {
    if (o === g || !o.alive) continue;
    const dx = g.pos.x - o.pos.x, dz = g.pos.z - o.pos.z, d2 = dx * dx + dz * dz;
    if (d2 < 0.5 && d2 > 1e-6) { const d = Math.sqrt(d2), push = (0.71 - d) * 0.5; g.pos.x += (dx / d) * push; g.pos.z += (dz / d) * push; }
  }
  for (const h of heroes) {
    const dx = g.pos.x - h.pos.x, dz = g.pos.z - h.pos.z, d = Math.hypot(dx, dz), min = h.m.radius * h.scale + 0.35;
    if (d < min && d > 1e-4) { g.pos.x = h.pos.x + (dx / d) * min; g.pos.z = h.pos.z + (dz / d) * min; }
  }
  // 성벽 충돌 (입구 |z|<2.1 만 통과)
  if (Math.abs(g.pos.x) < 0.9 && Math.abs(g.pos.z) > 2.0) g.pos.x = g.pos.x < 0 ? -0.9 : 0.9;
  if (Math.abs(g.pos.x) < 0.9) g.pos.z = THREE.MathUtils.clamp(g.pos.z, -2.0, 2.0);
  g.pos.z = THREE.MathUtils.clamp(g.pos.z, -16, 16);
  g.walk += ((moving ? 1 : 0) - g.walk) * Math.min(1, dt * 8);
  syncUnit(g, dt, t);
}
// 간부 공격 모션 (언데드 쪽 연출)
function officerAttack(o) {
  play(o, 'attack');
  const front = (d) => V(o.pos.x + Math.sin(o.face) * d, 0, o.pos.z + Math.cos(o.face) * d);
  if (o.kind === 'ogre' || o.kind === 'deathknight') fx.after(o.kind === 'ogre' ? 0.44 : 0.4, () => {
    const q = front(o.kind === 'ogre' ? 1.9 : 1.6);
    fx.ring(q, { r0: 0.2, r1: o.kind === 'ogre' ? 2.4 : 1.6, life: 0.35, color: o.kind === 'ogre' ? '#ffe0a0' : '#6dffb0' });
    fx.burst(V(q.x, 0.2, q.z), 16, { speed: [1, 3.5], up: 0.1, life: [0.5, 1], s: [0.6, 1.6], c0: PAL.dust.smoke, c1: PAL.dust.smoke, smoke: true, a0: 0.6 });
    if (o.kind === 'deathknight') slash(V(q.x, 1.1, q.z), o, PAL.undead);
    fx.shake += o.kind === 'ogre' ? 0.15 : 0.05;
  });
  if (o.kind === 'lich') fx.after(0.45, () => {
    const from = V(); o.m.parts.flame.getWorldPosition(from);
    shootArc(from, front(7), 0.6, 1.5, {
      onStep: (s) => { for (let k = 0; k < 6; k++) fx.add.spawn(s.x, s.y, s.z, R(-1, 1), R(-1, 1), R(-1, 1), 0.35, 0.7, 0.1, PAL.undead.core, PAL.shadow.mid); },
      onHit: (q) => { fx.ring(q, { r0: 0.3, r1: 2, life: 0.5, color: '#b98cff', torus: true }); fx.burst(V(q.x, 0.4, q.z), 30, { speed: [1, 4], life: [0.4, 0.8], s: [0.6, 0.1], c0: PAL.undead.core, c1: PAL.shadow.mid }); },
    });
  });
  if (o.kind === 'dullahan') fx.after(0.3, () => {
    const hp = V(); o.m.parts.head.getWorldPosition(hp);
    fx.burst(hp, 30, { speed: [1, 3], up: 0.8, life: [0.5, 1], s: [0.6, 0.1], c0: PAL.undead.core, c1: PAL.undead.end, g: 2 });
    fx.light(hp, '#3dff8a', 15, 0.5);
  });
}
function updateOfficer(o, dt, t) {
  const g = nearestGrunt(o.pos, 30);
  o.atkT -= dt;
  if (o.atkT <= 0) { o.atkT = R(3, 6); officerAttack(o); }
  const m = o.m.parts.mouth;
  if (o.kind === 'lich' || o.kind === 'dullahan') {
    const fp = V(); (o.m.parts.flame || m).getWorldPosition(fp);
    if (Math.random() < dt * 30) fx.add.spawn(fp.x + R(-0.1, 0.1), fp.y + 0.1, fp.z + R(-0.1, 0.1), R(-0.2, 0.2), R(0.8, 1.6), R(-0.2, 0.2), R(0.4, 0.7), 0.35, 0.05, PAL.undead.core, PAL.undead.end);
  }
  if (o.kind === 'deathdragon' && o.clip && o.clip.t > 0.5 && o.clip.t < 1.15) {
    const mp = anchor(o);
    const fwd = V(Math.sin(o.face), -0.25, Math.cos(o.face));
    for (let k = 0; k < 14; k++) { const d = fwd.clone().applyAxisAngle(V(0, 1, 0), R(-0.3, 0.3)); const sp = R(7, 11); fx.add.spawn(mp.x, mp.y, mp.z, d.x * sp, d.y * sp, d.z * sp, R(0.4, 0.7), 0.3, 1.8, PAL.undead.core, PAL.undead.end, 1, 1, 0.5); }
  }
  syncUnit(o, dt, t);
}
function updateLabels() {
  const all = [...heroes, ...officers];
  for (const u of all) {
    const s = toScreen(headPos(u, 0.35));
    u.label.style.display = s.vis ? '' : 'none';
    u.label.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`;
    u.labelBar.style.width = (u.hp / u.maxHp) * 100 + '%';
  }
  for (let i = dmgPool.length - 1; i >= 0; i--) {
    const d = dmgPool[i];
    d.t += 1 / 60;
    d.p.y += 0.03; d.p.x += d.vx * 0.01;
    const s = toScreen(d.p);
    d.el.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%,-50%) scale(${1 + Math.max(0, 0.3 - d.t) * 2})`;
    d.el.style.opacity = Math.min(1, (1 - d.t) * 3);
    if (d.t > 1) { d.el.remove(); dmgPool.splice(i, 1); }
  }
}
const clock = new THREE.Clock();
let time = 0, panelT = 0;
const fpsEl = document.getElementById('fps');
let fpsAcc = 0, fpsN = 0;
function tick() {
  requestAnimationFrame(tick);
  frame(Math.min(clock.getDelta(), 0.05), true);
}
function frame(dt, draw) {
  time += dt;
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 0.5) { fpsEl.textContent = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
  const pan = V();
  if (keys.ArrowUp) pan.z -= 1; if (keys.ArrowDown) pan.z += 1; if (keys.ArrowLeft) pan.x -= 1; if (keys.ArrowRight) pan.x += 1;
  if (pan.lengthSq()) { pan.setLength(dt * 18); camera.position.add(pan); controls.target.add(pan); }
  controls.update();
  heroes.forEach((h) => updateHero(h, dt, time));
  grunts.forEach((g) => updateGrunt(g, dt, time));
  officers.forEach((o) => updateOfficer(o, dt, time));
  updateProjectiles(dt);
  if (Math.random() < dt * 30) fx.add.spawn(PORTAL.x + R(-0.5, 0.5), R(0.5, 5.5), PORTAL.z + R(-2.5, 2.5), R(2, 4), R(-0.3, 0.3), R(-0.5, 0.5), R(0.6, 1.2), 0.4, 0.1, PAL.soul.mid, PAL.shadow.mid);
  if (Math.random() < dt * 6) fx.add.spawn(R(-28, -4), 0.2, R(-14, 14), 0, R(0.4, 0.9), 0, R(2, 3.5), 0.25, 0.05, PAL.shadow.mid, PAL.soul.end);
  fx.update(dt);
  updateIndicator();
  if (selected) {
    selRing.visible = selected.alive;
    selRing.position.set(selected.pos.x, 0.07 + selected.yOff, selected.pos.z);
    selRing.scale.setScalar(selected.m.radius * selected.scale * 1.25 * (1 + Math.sin(time * 6) * 0.04));
    selRing.material.color.set(selected.side === 'hero' ? '#57ff7a' : '#ff5a5a');
  } else selRing.visible = false;
  if (crownHolder) { crownMesh.position.copy(headPos(crownHolder, 0.1)); crownMesh.rotation.y = time * 1.5; }
  panelT -= dt;
  if (panelT <= 0 && selected && selected.side === 'hero') {
    panelT = 0.1;
    panel.querySelectorAll('.sk[data-i]').forEach((b) => {
      const id = selected.def.skills[+b.dataset.i], cd = selected.cds[id] || 0;
      b.classList.toggle('cd', cd > 0);
      b.querySelector('i').style.height = (cd / SK[id].cd) * 100 + '%';
    });
  }
  const sh = fx.shake * fx.shake * 0.35;
  const off = V(R(-sh, sh), R(-sh, sh), R(-sh, sh));
  camera.position.add(off);
  if (draw) composer.render();
  camera.position.sub(off);
  if (draw) updateLabels();
}
select(heroes[0]);
buildWorld();
tick();
// 디버그용: 시뮬레이션을 수동으로 진행
window.__game = { heroes, grunts, officers, fx, CAST, camera, controls, step: (sec) => { for (let i = 0; i < sec * 60; i++) frame(1 / 60, false); frame(0, true); } };
