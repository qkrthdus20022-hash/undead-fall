// 언데드 폴 - 로우폴리 치비 캐릭터 모델 (컨셉 이미지 기반, 기본 도형 조합)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const gcache = new Map();
function rboxGeo(w, h, d) {
  const k = `${w}|${h}|${d}`;
  if (!gcache.has(k)) gcache.set(k, new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.2));
  return gcache.get(k);
}
function cached(key, make) {
  if (!gcache.has(key)) gcache.set(key, make());
  return gcache.get(key);
}

export function M(c, o = {}) {
  return new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.78, metalness: 0, ...o });
}
export function G(c, i = 2.4) {
  return M(c, { emissive: c, emissiveIntensity: i });
}

function mesh(parent, geo, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, c instanceof THREE.Material ? c : M(c));
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
const bx = (p, w, h, d, c, x, y, z, rx, ry, rz) => mesh(p, rboxGeo(w, h, d), c, x, y, z, rx, ry, rz);
const cone = (p, r, h, seg, c, x, y, z, rx, ry, rz) =>
  mesh(p, cached(`c${r}|${h}|${seg}`, () => new THREE.ConeGeometry(r, h, seg)), c, x, y, z, rx, ry, rz);
const cyl = (p, rt, rb, h, seg, c, x, y, z, rx, ry, rz) =>
  mesh(p, cached(`y${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), c, x, y, z, rx, ry, rz);
const ico = (p, r, c, x, y, z) => mesh(p, cached(`i${r}`, () => new THREE.IcosahedronGeometry(r, 0)), c, x, y, z);
function eye(p, w, h, d, c, x, y, z, glow = true) {
  const m = bx(p, w, h, d, glow ? G(c, 3) : M(c), x, y, z);
  m.userData.eye = true;
  return m;
}
function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function limb(parent, x, y, z, baseX = 0, baseZ = 0) {
  const g = group(parent, x, y, z);
  g.userData.bx = baseX;
  g.rotation.set(baseX, 0, baseZ);
  return g;
}
const SIDES = [-1, 1];

function rig(hip, scale = 1) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(scale);
  root.add(body);
  const upper = group(body, 0, hip, 0);
  return { root, body, upper, hip, scale, parts: {}, flames: [], phase: Math.random() * 10, extra: null };
}

// ───────────────────────── 생존자 ─────────────────────────
function dragon() {
  const m = rig(0.45);
  const red = '#c9443a', redD = '#982f2b', armor = '#5c5f7c', armorD = '#45475d', gold = '#e2a44c', tan = '#f2c57e';
  for (const s of SIDES) {
    const leg = limb(m.body, s * 0.2, 0.45, 0);
    bx(leg, 0.3, 0.42, 0.34, red, 0, -0.2, 0);
    bx(leg, 0.34, 0.13, 0.42, redD, 0, -0.39, 0.04);
    m.parts[s < 0 ? 'legR' : 'legL'] = leg;
  }
  const u = m.upper;
  bx(u, 0.78, 0.62, 0.56, red, 0, 0.32, 0);
  bx(u, 0.64, 0.44, 0.14, armor, 0, 0.38, 0.25);
  bx(u, 0.7, 0.08, 0.16, gold, 0, 0.6, 0.25);
  const core = mesh(u, cached('oct', () => new THREE.OctahedronGeometry(0.12, 0)), G('#ff8a2a', 3.2), 0, 0.38, 0.34);
  core.userData.core = true;
  m.flames.push(core);
  bx(u, 0.84, 0.13, 0.6, armorD, 0, 0.05, 0);
  bx(u, 0.18, 0.12, 0.08, gold, 0, 0.05, 0.3);
  for (const s of SIDES) {
    bx(u, 0.36, 0.22, 0.46, armor, s * 0.5, 0.62, 0, 0, 0, s * 0.2);
    bx(u, 0.38, 0.07, 0.48, gold, s * 0.5, 0.5, 0, 0, 0, s * 0.2);
    const arm = limb(u, s * 0.5, 0.52, 0);
    bx(arm, 0.24, 0.42, 0.26, red, 0, -0.22, 0);
    bx(arm, 0.27, 0.18, 0.29, redD, 0, -0.5, 0.02);
    m.parts[s < 0 ? 'armR' : 'armL'] = arm;
  }
  const head = group(u, 0, 0.96, 0.03);
  m.parts.head = head;
  bx(head, 0.66, 0.54, 0.6, red, 0, 0, 0);
  bx(head, 0.44, 0.27, 0.36, red, 0, -0.1, 0.4);
  const jaw = group(head, 0, -0.2, 0.2);
  bx(jaw, 0.38, 0.1, 0.3, redD, 0, -0.05, 0.16);
  for (const s of SIDES) cone(jaw, 0.03, 0.08, 3, '#fff4e0', s * 0.12, 0.03, 0.28);
  m.parts.jaw = jaw;
  m.parts.wings = [];
  for (const s of SIDES) {
    const w = group(u, s * 0.2, 0.62, -0.28);
    const sh = new THREE.Shape();
    sh.moveTo(0, 0); sh.lineTo(0.75, 0.55); sh.lineTo(0.9, 0.05); sh.lineTo(0.6, -0.3); sh.lineTo(0.25, -0.25);
    const memb = mesh(w, cached('dwing', () => new THREE.ShapeGeometry(sh)), M('#ef7a3a', { side: THREE.DoubleSide }), 0, 0, 0);
    memb.scale.x = s;
    bx(w, 0.9, 0.07, 0.07, redD, s * 0.42, 0.3, 0, 0, 0, s * 0.62);
    w.rotation.set(0, -s * 0.5, s * 0.3);
    m.parts.wings.push([w, s]);
  }
  for (const s of SIDES) {
    eye(head, 0.15, 0.08, 0.05, '#ffd23a', s * 0.16, 0.06, 0.31);
    bx(head, 0.2, 0.06, 0.07, redD, s * 0.16, 0.14, 0.31, 0, 0, s * 0.35);
    bx(head, 0.05, 0.05, 0.04, '#3a1410', s * 0.08, -0.02, 0.59);
    cone(head, 0.1, 0.52, 5, tan, s * 0.22, 0.34, -0.1, -0.65, 0, -s * 0.35);
    cone(head, 0.08, 0.3, 4, redD, s * 0.37, 0.04, -0.06, 0, 0, -s * 1.25);
  }
  const mouth = group(head, 0, -0.12, 0.62);
  m.parts.mouth = mouth;
  for (let i = 0; i < 3; i++) cone(u, 0.09, 0.26, 4, redD, 0, 0.66 - i * 0.24, -0.32, -0.7);
  const tail = group(u, 0, 0.08, -0.26);
  tail.rotation.x = 0.35;
  bx(tail, 0.22, 0.2, 0.42, red, 0, 0, -0.2);
  const tail2 = group(tail, 0, 0, -0.38);
  tail2.rotation.x = 0.45;
  bx(tail2, 0.16, 0.15, 0.36, red, 0, 0, -0.17);
  cone(tail2, 0.11, 0.3, 4, tan, 0, 0, -0.45, -Math.PI / 2);
  m.extra = (t) => {
    tail.rotation.y = Math.sin(t * 2) * 0.3;
    tail2.rotation.y = Math.sin(t * 2 - 0.8) * 0.45;
    for (const [w, s] of m.parts.wings) w.rotation.z = s * (0.3 + Math.sin(t * 3) * 0.12);
  };
  m.height = 2.0; m.radius = 0.6;
  return m;
}

function commander() {
  const m = rig(0.42);
  const skin = '#e9b68c', hair = '#a8643a', armor = '#5f6278', armorD = '#46495c', cape = '#b8403a', gold = '#e2a44c';
  for (const s of SIDES) {
    const leg = limb(m.body, s * 0.17, 0.42, 0);
    bx(leg, 0.26, 0.4, 0.3, '#3e3f4e', 0, -0.18, 0);
    bx(leg, 0.3, 0.15, 0.38, '#5a3a30', 0, -0.36, 0.04);
    m.parts[s < 0 ? 'legR' : 'legL'] = leg;
  }
  const u = m.upper;
  bx(u, 0.66, 0.58, 0.46, armor, 0, 0.3, 0);
  bx(u, 0.12, 0.5, 0.05, gold, 0, 0.3, 0.23);
  bx(u, 0.7, 0.1, 0.5, '#6b4a35', 0, 0.04, 0);
  bx(u, -0.42 < 0 ? 0.38 : 0.38, 0.2, 0.48, gold, -0.42, 0.58, 0, 0, 0, -0.2);
  bx(u, 0.3, 0.14, 0.42, cape, -0.42, 0.7, 0, 0, 0, -0.2);
  bx(u, 0.34, 0.18, 0.44, armorD, 0.42, 0.6, 0, 0, 0, 0.2);
  const capeG = group(u, 0, 0.66, -0.25);
  bx(capeG, 0.68, 0.95, 0.06, cape, 0, -0.46, 0);
  const head = group(u, 0, 0.9, 0);
  m.parts.head = head;
  bx(head, 0.56, 0.5, 0.5, skin, 0, 0, 0);
  bx(head, 0.62, 0.2, 0.56, hair, 0, 0.27, -0.02);
  bx(head, 0.3, 0.16, 0.3, hair, 0.1, 0.38, 0.06, 0, 0, -0.3);
  bx(head, 0.6, 0.36, 0.14, hair, 0, 0.05, -0.25);
  bx(head, 0.5, 0.18, 0.14, hair, 0, -0.2, 0.22);
  bx(head, 0.3, 0.07, 0.06, hair, 0, -0.07, 0.27);
  for (const s of SIDES) {
    bx(head, 0.08, 0.26, 0.3, hair, s * 0.29, -0.04, 0.06);
    eye(head, 0.07, 0.1, 0.04, '#24242c', s * 0.12, 0.05, 0.25, false);
    bx(head, 0.14, 0.05, 0.05, hair, s * 0.12, 0.14, 0.25);
  }
  for (const s of SIDES) {
    const arm = limb(u, s * 0.42, 0.5, 0, -1.1, s * -0.25);
    bx(arm, 0.22, 0.42, 0.26, armor, 0, -0.22, 0);
    bx(arm, 0.24, 0.16, 0.28, armorD, 0, -0.46, 0);
    m.parts[s < 0 ? 'armR' : 'armL'] = arm;
  }
  const gun = group(u, -0.04, 0.3, 0.46);
  gun.rotation.y = 0.12;
  m.parts.gun = gun;
  bx(gun, 0.22, 0.24, 0.8, '#6c708a', 0, 0, 0);
  bx(gun, 0.13, 0.09, 0.52, '#4b4e62', 0, 0.15, 0.05);
  cyl(gun, 0.065, 0.065, 0.5, 6, '#4b4e62', 0, 0.02, 0.62, Math.PI / 2);
  bx(gun, 0.05, 0.07, 0.24, G('#ff9a2a', 2), 0.12, 0.02, 0.1);
  bx(gun, 0.18, 0.2, 0.3, '#4b4e62', 0, -0.05, -0.5);
  bx(gun, 0.1, 0.24, 0.14, '#3c3e4e', 0, -0.2, 0.08);
  const muzzle = group(gun, 0, 0.02, 0.9);
  m.parts.mouth = muzzle;
  m.extra = (t) => { capeG.rotation.x = 0.14 + Math.sin(t * 2.4) * 0.07; };
  m.height = 1.75; m.radius = 0.55;
  return m;
}

function giant() {
  const m = rig(0.5, 1.15);
  const skin = '#c98d6e', skinD = '#a8705a', stone = '#7c7f9a', cloth = '#3f5fb0';
  for (const s of SIDES) {
    const leg = limb(m.body, s * 0.3, 0.5, 0);
    bx(leg, 0.4, 0.5, 0.46, skin, 0, -0.22, 0);
    bx(leg, 0.46, 0.17, 0.54, skinD, 0, -0.42, 0.05);
    m.parts[s < 0 ? 'legR' : 'legL'] = leg;
  }
  const u = m.upper;
  bx(u, 1.1, 0.9, 0.8, skin, 0, 0.5, 0);
  bx(u, 0.86, 0.36, 0.2, skin, 0, 0.66, 0.36);
  bx(u, 0.6, 0.3, 0.16, skinD, 0, 0.3, 0.38);
  bx(u, 1.0, 0.16, 0.84, stone, 0, 0.08, 0);
  bx(u, 0.5, 0.48, 0.08, cloth, 0, -0.14, 0.43);
  bx(u, 0.5, 0.4, 0.08, cloth, 0, -0.1, -0.42);
  for (const s of SIDES) {
    const pad = ico(u, 0.42, stone, s * 0.72, 0.96, -0.02);
    pad.scale.set(1, 0.75, 1.1);
    const arm = limb(u, s * 0.72, 0.8, 0);
    bx(arm, 0.42, 0.5, 0.45, skin, 0, -0.24, 0);
    bx(arm, 0.48, 0.14, 0.5, stone, 0, -0.46, 0);
    bx(arm, 0.52, 0.46, 0.52, skinD, 0, -0.7, 0.05);
    m.parts[s < 0 ? 'armR' : 'armL'] = arm;
  }
  const head = group(u, 0, 1.02, 0.24);
  m.parts.head = head;
  bx(head, 0.5, 0.42, 0.45, skin, 0, 0, 0);
  bx(head, 0.54, 0.1, 0.16, skinD, 0, 0.12, 0.2);
  bx(head, 0.36, 0.12, 0.1, skinD, 0, -0.14, 0.21);
  for (const s of SIDES) eye(head, 0.07, 0.07, 0.04, '#2a2430', s * 0.11, 0.04, 0.23, false);
  m.parts.mouth = group(head, 0, -0.1, 0.4);
  m.height = 2.4; m.radius = 0.85;
  return m;
}

function ninja() {
  const m = rig(0.38);
  const navy = '#3b3652', navyD = '#2b2740', red = '#cb423f', skin = '#f0c19c', steel = '#dfe3ec', gold = '#e2a44c';
  for (const s of SIDES) {
    const leg = limb(m.body, s * 0.14, 0.38, 0);
    bx(leg, 0.22, 0.36, 0.26, navy, 0, -0.16, 0);
    bx(leg, 0.26, 0.12, 0.32, navyD, 0, -0.32, 0.03);
    m.parts[s < 0 ? 'legR' : 'legL'] = leg;
  }
  const u = m.upper;
  bx(u, 0.54, 0.5, 0.4, navy, 0, 0.26, 0);
  for (const s of SIDES) bx(u, 0.1, 0.62, 0.05, red, s * 0.02, 0.28, 0.21, 0, 0, s * 0.65);
  bx(u, 0.58, 0.1, 0.44, red, 0, 0.03, 0);
  for (const s of SIDES) {
    const arm = limb(u, s * 0.34, 0.44, 0, s < 0 ? -0.5 : 0);
    bx(arm, 0.18, 0.36, 0.2, navy, 0, -0.18, 0);
    bx(arm, 0.2, 0.14, 0.22, navyD, 0, -0.39, 0);
    m.parts[s < 0 ? 'armR' : 'armL'] = arm;
    if (s < 0) {
      const kat = group(arm, 0, -0.42, 0.04);
      kat.rotation.x = 1.1;
      bx(kat, 0.06, 0.06, 0.22, '#3b2a20', 0, 0, 0.02);
      bx(kat, 0.16, 0.05, 0.1, gold, 0, 0, 0.15);
      bx(kat, 0.035, 0.07, 0.86, M(steel, { metalness: 0.6, roughness: 0.3 }), 0, 0, 0.6);
    }
  }
  const head = group(u, 0, 0.82, 0);
  m.parts.head = head;
  bx(head, 0.62, 0.56, 0.58, navy, 0, 0, 0);
  bx(head, 0.46, 0.16, 0.06, skin, 0, 0, 0.28);
  for (const s of SIDES) {
    eye(head, 0.07, 0.08, 0.03, '#22222a', s * 0.1, 0, 0.32, false);
    bx(head, 0.13, 0.035, 0.03, navyD, s * 0.1, 0.07, 0.32, 0, 0, s * 0.3);
  }
  bx(head, 0.66, 0.1, 0.62, red, 0, 0.17, 0);
  bx(head, 0.14, 0.12, 0.1, red, 0, 0.17, -0.32);
  const tails = group(head, 0, 0.17, -0.35);
  bx(tails, 0.08, 0.05, 0.42, red, 0.06, 0.02, -0.2, 0.2, 0.15);
  bx(tails, 0.08, 0.05, 0.36, red, -0.05, -0.04, -0.17, -0.1, -0.2);
  m.parts.mouth = group(head, 0, 0, 0.5);
  m.extra = (t) => {
    tails.rotation.y = Math.sin(t * 4) * 0.35;
    tails.rotation.x = Math.sin(t * 3) * 0.15;
  };
  m.height = 1.5; m.radius = 0.45;
  return m;
}

function beast() {
  const m = rig(0.45, 1.1);
  const fur = '#8b5a3a', furD = '#6a4029', cream = '#ecd5ae', blue = '#3e6fb8';
  for (const s of SIDES) {
    const leg = limb(m.body, s * 0.26, 0.45, 0);
    bx(leg, 0.32, 0.42, 0.36, fur, 0, -0.2, 0);
    bx(leg, 0.36, 0.12, 0.44, furD, 0, -0.38, 0.05);
    for (const c of [-1, 0, 1]) bx(leg, 0.08, 0.07, 0.1, cream, c * 0.1, -0.4, 0.27);
    m.parts[s < 0 ? 'legR' : 'legL'] = leg;
  }
  const u = m.upper;
  bx(u, 0.95, 0.76, 0.76, fur, 0, 0.38, 0);
  bx(u, 0.6, 0.62, 0.14, cream, 0, 0.3, 0.35);
  cone(u, 0.18, 0.3, 4, cream, 0, 0.0, 0.38, Math.PI);
  bx(u, 0.98, 0.1, 0.8, blue, 0, 0.08, 0);
  bx(u, 0.42, 0.36, 0.08, cream, 0, -0.14, 0.38);
  const spikes = [[0, 0.98, -0.05], [-0.28, 0.9, -0.12], [0.28, 0.9, -0.12], [-0.42, 0.7, -0.2], [0.42, 0.7, -0.2], [0, 0.78, -0.3], [-0.2, 0.55, -0.38], [0.2, 0.55, -0.38]];
  for (const [x, y, z] of spikes) cone(u, 0.14, 0.55, 4, furD, x, y, z, -1.0, 0, -x * 0.9);
  for (const s of SIDES) {
    bx(u, 0.16, 0.05, 0.1, blue, s * 0.4, 0.55, 0.34, 0, 0, s * 0.4);
    const arm = limb(u, s * 0.6, 0.6, 0.05);
    bx(arm, 0.3, 0.5, 0.32, fur, 0, -0.25, 0);
    bx(arm, 0.32, 0.08, 0.34, blue, 0, -0.12, 0);
    bx(arm, 0.34, 0.14, 0.36, cream, 0, -0.42, 0);
    bx(arm, 0.32, 0.16, 0.34, furD, 0, -0.56, 0.02);
    m.parts[s < 0 ? 'armR' : 'armL'] = arm;
  }
  const head = group(u, 0, 0.84, 0.3);
  m.parts.head = head;
  bx(head, 0.58, 0.5, 0.5, fur, 0, 0, 0);
  bx(head, 0.38, 0.26, 0.28, furD, 0, -0.1, 0.3);
  bx(head, 0.16, 0.08, 0.06, '#3a2418', 0, -0.02, 0.45);
  const jaw = group(head, 0, -0.22, 0.2);
  bx(jaw, 0.32, 0.08, 0.26, furD, 0, 0, 0.08);
  m.parts.jaw = jaw;
  for (const s of SIDES) {
    cone(head, 0.07, 0.4, 4, cream, s * 0.2, -0.08, 0.4, 0.35, 0, -s * 0.55);
    cone(head, 0.1, 0.24, 4, fur, s * 0.26, 0.3, -0.02, 0, 0, -s * 0.4);
    eye(head, 0.1, 0.07, 0.04, '#ffd23a', s * 0.14, 0.08, 0.26);
    bx(head, 0.06, 0.18, 0.04, blue, s * 0.08, 0.18, 0.26, 0, 0, s * 0.2);
    bx(head, 0.16, 0.05, 0.04, furD, s * 0.14, 0.14, 0.26, 0, 0, s * 0.3);
  }
  m.parts.mouth = group(head, 0, -0.1, 0.5);
  m.height = 2.0; m.radius = 0.7;
  return m;
}

// ───────────────────────── 언데드 ─────────────────────────
function grunt() {
  const m = rig(0.35, 0.85);
  const skin = '#86a07c', skinD = '#6a8361', cloth = '#5b4a3e', bone = '#e4dcc8';
  for (const s of SIDES) {
    const leg = limb(m.body, s * 0.13, 0.35, 0);
    bx(leg, 0.2, 0.34, 0.24, cloth, 0, -0.15, 0);
    bx(leg, 0.22, 0.1, 0.28, skinD, 0, -0.3, 0.03);
    m.parts[s < 0 ? 'legR' : 'legL'] = leg;
  }
  const u = m.upper;
  bx(u, 0.5, 0.48, 0.36, cloth, 0, 0.24, 0);
  for (let i = 0; i < 3; i++) bx(u, 0.3, 0.04, 0.04, bone, 0, 0.18 + i * 0.1, 0.19);
  bx(u, 0.52, 0.08, 0.38, '#3d3029', 0, 0.02, 0);
  for (const s of SIDES) {
    const arm = limb(u, s * 0.31, 0.4, 0, -1.25);
    bx(arm, 0.16, 0.42, 0.18, skin, 0, -0.2, 0);
    bx(arm, 0.17, 0.12, 0.19, skinD, 0, -0.44, 0);
    m.parts[s < 0 ? 'armR' : 'armL'] = arm;
  }
  const head = group(u, 0.02, 0.72, 0.04);
  head.rotation.z = 0.14;
  m.parts.head = head;
  bx(head, 0.46, 0.42, 0.42, skin, 0, 0, 0);
  bx(head, 0.3, 0.1, 0.2, bone, 0, -0.22, 0.12);
  for (const s of SIDES) eye(head, 0.08, 0.07, 0.04, '#3dff8a', s * 0.1, 0.05, 0.21);
  bx(head, 0.2, 0.12, 0.2, skinD, -0.1, 0.22, -0.05);
  m.height = 1.25; m.radius = 0.4;
  return m;
}

function deathknight() {
  const m = rig(0.45, 1.1);
  const steel = '#6e6c82', steelD = '#4d4b5e', red = '#a83a3a', green = '#3dff9a';
  for (const s of SIDES) {
    const leg = limb(m.body, s * 0.2, 0.45, 0);
    bx(leg, 0.3, 0.42, 0.34, steel, 0, -0.2, 0);
    bx(leg, 0.34, 0.14, 0.42, steelD, 0, -0.39, 0.04);
    m.parts[s < 0 ? 'legR' : 'legL'] = leg;
  }
  const u = m.upper;
  bx(u, 0.8, 0.66, 0.56, steel, 0, 0.34, 0);
  const core = ico(u, 0.1, G(green, 3), 0, 0.38, 0.29);
  core.userData.core = true;
  bx(u, 0.03, 0.3, 0.03, G(green, 2), 0.06, 0.48, 0.28, 0, 0, 0.5);
  bx(u, 0.03, 0.22, 0.03, '#26252e', -0.2, 0.5, 0.29, 0, 0, -0.4);
  bx(u, 0.5, 0.42, 0.06, red, 0, -0.08, 0.3);
  bx(u, 0.6, 0.42, 0.06, red, 0, -0.08, -0.3);
  bx(u, 0.84, 0.12, 0.6, steelD, 0, 0.06, 0);
  for (const s of SIDES) {
    bx(u, 0.42, 0.28, 0.5, steel, s * 0.55, 0.66, 0, 0, 0, s * 0.25);
    const arm = limb(u, s * 0.55, 0.55, 0, s < 0 ? -0.45 : 0);
    bx(arm, 0.26, 0.44, 0.3, steel, 0, -0.24, 0);
    bx(arm, 0.3, 0.2, 0.34, steelD, 0, -0.5, 0);
    m.parts[s < 0 ? 'armR' : 'armL'] = arm;
    if (s < 0) {
      const sw = group(arm, 0, -0.52, 0.05);
      sw.rotation.x = 1.3;
      bx(sw, 0.07, 0.08, 0.28, '#3b2a20', 0, 0, 0);
      bx(sw, 0.36, 0.07, 0.1, steelD, 0, 0, 0.16);
      bx(sw, 0.09, 0.16, 1.2, '#2d2c38', 0, 0, 0.8);
      bx(sw, 0.1, 0.03, 1.1, G(green, 2.2), 0, 0.08, 0.8);
    }
  }
  const head = group(u, 0, 0.98, 0);
  m.parts.head = head;
  bx(head, 0.62, 0.58, 0.58, steel, 0, 0, 0);
  bx(head, 0.46, 0.15, 0.05, '#17161e', 0, 0.02, 0.3);
  for (const s of SIDES) eye(head, 0.1, 0.07, 0.03, green, s * 0.11, 0.02, 0.33);
  bx(head, 0.1, 0.34, 0.42, steelD, 0, 0.4, -0.04);
  bx(head, 0.1, 0.12, 0.3, steelD, 0, 0.56, 0.12, 0.6);
  bx(head, 0.03, 0.24, 0.03, '#26252e', -0.16, 0.12, 0.3, 0, 0, 0.5);
  m.parts.mouth = group(head, 0, 0, 0.5);
  m.height = 2.2; m.radius = 0.65;
  return m;
}

function ogre() {
  const m = rig(0.55, 1.25);
  const green = '#6f9a5c', greenD = '#587d48', stone = '#7c7f9a', cloth = '#8a3a4a', wrap = '#6a4029', stitch = '#4a2f25';
  for (const s of SIDES) {
    const leg = limb(m.body, s * 0.3, 0.55, 0);
    bx(leg, 0.42, 0.55, 0.46, green, 0, -0.25, 0);
    bx(leg, 0.46, 0.15, 0.52, greenD, 0, -0.47, 0.05);
    m.parts[s < 0 ? 'legR' : 'legL'] = leg;
  }
  const u = m.upper;
  bx(u, 1.1, 0.86, 0.8, green, 0, 0.45, 0);
  bx(u, 0.7, 0.4, 0.14, greenD, 0, 0.32, 0.38);
  const st = (x, y, z) => { bx(u, 0.26, 0.035, 0.03, stitch, x, y, z); for (const k of [-1, 0, 1]) bx(u, 0.03, 0.1, 0.03, stitch, x + k * 0.08, y, z); };
  st(0.18, 0.62, 0.41); st(-0.22, 0.4, 0.41);
  bx(u, 1.0, 0.14, 0.84, wrap, 0, 0.06, 0);
  bx(u, 0.6, 0.45, 0.08, cloth, 0, -0.16, 0.42);
  for (const s of SIDES) {
    const pad = ico(u, 0.4, stone, s * 0.7, 0.92, -0.05);
    pad.scale.set(1, 0.7, 1.05);
    const arm = limb(u, s * 0.72, 0.76, 0.05, s < 0 ? -0.5 : 0);
    bx(arm, 0.4, 0.6, 0.42, green, 0, -0.28, 0);
    bx(arm, 0.44, 0.18, 0.46, wrap, 0, -0.56, 0);
    bx(arm, 0.42, 0.3, 0.44, greenD, 0, -0.78, 0.04);
    m.parts[s < 0 ? 'armR' : 'armL'] = arm;
    if (s < 0) {
      const club = group(arm, 0, -0.82, 0.12);
      club.rotation.x = 1.2;
      cyl(club, 0.06, 0.07, 0.7, 6, '#7a4a2a', 0, 0, 0.3, Math.PI / 2);
      cyl(club, 0.2, 0.14, 0.5, 6, '#6a3f24', 0, 0, 0.8, Math.PI / 2);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        cone(club, 0.06, 0.18, 4, stone, Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0.85, 0, 0, a - Math.PI / 2);
      }
    }
  }
  const head = group(u, 0, 0.98, 0.26);
  m.parts.head = head;
  bx(head, 0.55, 0.48, 0.48, green, 0, 0, 0);
  bx(head, 0.58, 0.1, 0.16, greenD, 0, 0.12, 0.2);
  bx(head, 0.46, 0.14, 0.2, greenD, 0, -0.18, 0.18);
  for (const s of SIDES) {
    eye(head, 0.1, 0.07, 0.04, '#3dff8a', s * 0.12, 0.04, 0.25);
    cone(head, 0.05, 0.16, 4, '#f2ecd8', s * 0.14, -0.08, 0.3);
  }
  m.parts.mouth = group(head, 0, -0.1, 0.4);
  m.height = 2.7; m.radius = 0.9;
  return m;
}

function lich() {
  const m = rig(0, 1.05);
  const purple = '#5a3e86', purpleD = '#40295e', gold = '#d9a441', bone = '#ebe4d2', green = '#5dff9d';
  const u = m.upper;
  cyl(u, 0.32, 0.56, 1.0, 6, purple, 0, 0.5, 0);
  cyl(u, 0.58, 0.58, 0.06, 6, gold, 0, 0.04, 0);
  bx(u, 0.1, 0.9, 0.05, gold, 0, 0.5, 0.42, -0.25);
  bx(u, 0.64, 0.42, 0.46, purple, 0, 1.05, 0);
  bx(u, 0.68, 0.1, 0.5, '#6b4a35', 0, 0.86, 0);
  bx(u, 0.16, 0.14, 0.06, gold, 0, 0.86, 0.26);
  bx(u, 0.84, 1.25, 0.06, purpleD, 0, 0.66, -0.3, 0.08);
  for (const s of SIDES) {
    bx(u, 0.32, 0.12, 0.38, gold, s * 0.38, 1.25, 0);
    for (let i = 0; i < 3; i++) bx(u, 0.05, 0.12, 0.05, gold, s * (0.27 + i * 0.09), 1.15, 0.15);
  }
  const head = group(u, 0, 1.5, 0);
  m.parts.head = head;
  bx(head, 0.66, 0.62, 0.62, purple, 0, 0, 0);
  cone(head, 0.22, 0.4, 4, purple, 0, 0.36, -0.12, -0.5, Math.PI / 4);
  bx(head, 0.5, 0.46, 0.05, '#1d1430', 0, -0.02, 0.3);
  bx(head, 0.4, 0.38, 0.3, bone, 0, -0.04, 0.22);
  bx(head, 0.28, 0.1, 0.06, '#c9c0aa', 0, -0.2, 0.37);
  for (const s of SIDES) {
    eye(head, 0.1, 0.09, 0.04, green, s * 0.09, 0.0, 0.37);
    bx(head, 0.06, 0.62, 0.06, gold, s * 0.31, 0, 0.31);
  }
  bx(head, 0.66, 0.06, 0.06, gold, 0, 0.29, 0.31);
  for (const s of SIDES) {
    const arm = limb(u, s * 0.4, 1.18, 0.02, s > 0 ? -1.0 : -0.2, s > 0 ? -0.3 : 0.15);
    bx(arm, 0.22, 0.46, 0.24, purple, 0, -0.22, 0);
    bx(arm, 0.24, 0.08, 0.26, gold, 0, -0.42, 0);
    bx(arm, 0.17, 0.15, 0.18, bone, 0, -0.52, 0);
    m.parts[s < 0 ? 'armR' : 'armL'] = arm;
    if (s > 0) {
      const fl = group(arm, 0, -0.72, 0);
      m.parts.flame = fl;
      m.parts.mouth = fl;
      for (let i = 0; i < 3; i++) {
        const f = cone(fl, 0.13 - i * 0.03, 0.32, 5, G(green, 3), (i - 1) * 0.05, 0.1 + i * 0.05, 0, 0, 0, (i - 1) * 0.3);
        f.castShadow = false;
        m.flames.push(f);
      }
    }
  }
  m.extra = (t) => { m.body.position.y = 0.18 + Math.sin(t * 1.6) * 0.08; };
  m.height = 2.4; m.radius = 0.6;
  return m;
}

function deathdragon() {
  const m = rig(0, 1.3);
  const bone = '#d9d1c3', boneD = '#a9a194', purple = '#5d3b7c', purpleD = '#3e2757', green = '#3dff8a';
  const u = m.upper;
  bx(u, 0.14, 0.12, 1.5, bone, 0, 1.02, 0);
  bx(u, 0.48, 0.34, 0.5, bone, 0, 0.82, -0.6);
  bx(u, 0.36, 0.08, 0.8, boneD, 0, 0.5, 0.08);
  for (let i = 0; i < 4; i++) {
    const z = 0.38 - i * 0.2;
    for (const s of SIDES) bx(u, 0.07, 0.5, 0.08, bone, s * 0.27, 0.76, z, 0, 0, -s * 0.22);
  }
  const core = ico(u, 0.2, G(green, 3), 0, 0.76, 0.08);
  core.userData.core = true;
  m.flames.push(core);
  for (let i = 0; i < 6; i++) cone(u, 0.08, 0.28, 4, purpleD, 0, 1.12, 0.6 - i * 0.26, -0.4);
  const legs = [];
  for (const [s, z] of [[-1, 0.42], [1, 0.42], [-1, -0.55], [1, -0.55]]) {
    const lg = limb(m.body, s * 0.32, 0.78, z);
    bx(lg, 0.15, 0.42, 0.15, bone, 0, -0.2, 0);
    bx(lg, 0.12, 0.38, 0.12, boneD, 0, -0.55, 0.07);
    bx(lg, 0.26, 0.08, 0.3, bone, 0, -0.74, 0.1);
    for (const c of [-1, 0, 1]) cone(lg, 0.035, 0.14, 4, purpleD, c * 0.08, -0.74, 0.28, Math.PI / 2);
    legs.push(lg);
  }
  for (let i = 0; i < 3; i++) bx(u, 0.2, 0.2, 0.24, bone, 0, 1.08 + i * 0.12, 0.72 + i * 0.16, -0.6);
  const head = group(u, 0, 1.45, 1.12);
  m.parts.head = head;
  bx(head, 0.46, 0.36, 0.5, bone, 0, 0, 0);
  bx(head, 0.32, 0.2, 0.42, bone, 0, -0.05, 0.4);
  const jaw = group(head, 0, -0.16, 0.1);
  bx(jaw, 0.3, 0.08, 0.5, boneD, 0, 0, 0.26);
  m.parts.jaw = jaw;
  for (const s of SIDES) {
    eye(head, 0.11, 0.08, 0.05, green, s * 0.14, 0.06, 0.24);
    cone(head, 0.09, 0.55, 5, purpleD, s * 0.17, 0.22, -0.28, -1.15, 0, -s * 0.25);
    for (let k = 0; k < 3; k++) cone(head, 0.025, 0.08, 3, '#f5f0e4', s * 0.1, -0.15, 0.36 + k * 0.1, Math.PI);
  }
  m.parts.mouth = group(head, 0, -0.1, 0.66);
  const wings = [];
  m.parts.wings = wings;
  for (const s of SIDES) {
    const w = group(u, s * 0.18, 1.08, 0.25);
    const sh = new THREE.Shape();
    sh.moveTo(0, 0); sh.lineTo(1.3, 0.9); sh.lineTo(1.55, 0.1); sh.lineTo(1.15, -0.45); sh.lineTo(0.6, -0.55); sh.lineTo(0.15, -0.3);
    const memb = mesh(w, cached('wing', () => new THREE.ShapeGeometry(sh)), M(purple, { side: THREE.DoubleSide, transparent: true, opacity: 0.92 }), 0, 0, 0);
    memb.scale.x = s;
    bx(w, 1.55, 0.08, 0.08, bone, s * 0.72, 0.46, 0, 0, 0, s * 0.6);
    bx(w, 1.1, 0.05, 0.05, bone, s * 1.3, 0.45, 0, 0, 0, -s * 1.3);
    bx(w, 0.9, 0.05, 0.05, bone, s * 1.0, 0.2, 0, 0, 0, -s * 1.7);
    w.rotation.y = s * 0.35;
    wings.push([w, s]);
  }
  const tail = group(u, 0, 0.82, -0.85);
  let seg = tail; const segs = [];
  for (let i = 0; i < 5; i++) {
    const sz = 0.2 - i * 0.03;
    bx(seg, sz, sz, 0.3, bone, 0, 0, -0.15);
    if (i < 4) cone(seg, 0.05, 0.14, 4, purpleD, 0, sz * 0.7, -0.15, -0.4);
    const nx = group(seg, 0, 0, -0.3);
    nx.rotation.x = -0.12;
    segs.push(seg);
    seg = nx;
  }
  cone(seg, 0.1, 0.3, 4, purpleD, 0, 0, -0.1, -Math.PI / 2);
  m.extra = (t, st) => {
    for (const [w, s] of wings) w.rotation.z = s * (0.25 + Math.sin(t * 2.6) * 0.32);
    segs.forEach((g, i) => (g.rotation.y = Math.sin(t * 1.8 - i * 0.5) * 0.18));
    const wk = st.walk || 0;
    legs.forEach((lg, i) => (lg.rotation.x = Math.sin(t * 8 + (i % 3 ? Math.PI : 0)) * 0.5 * wk));
    jaw.rotation.x = 0.15 + Math.max(0, Math.sin(t * 0.9)) * 0.15 + (st.atk || 0) * 0.5;
  };
  m.height = 2.7; m.radius = 1.1;
  return m;
}

function dullahan() {
  const m = rig(0.45, 1.1);
  const armor = '#4e4c60', armorD = '#38364a', gold = '#d9a441', red = '#8e2f3a', belt = '#6b4a35', green = '#5dff9d';
  for (const s of SIDES) {
    const leg = limb(m.body, s * 0.2, 0.45, 0);
    bx(leg, 0.3, 0.42, 0.34, armorD, 0, -0.2, 0);
    bx(leg, 0.34, 0.14, 0.42, armor, 0, -0.39, 0.04);
    m.parts[s < 0 ? 'legR' : 'legL'] = leg;
  }
  const u = m.upper;
  bx(u, 0.82, 0.7, 0.56, armor, 0, 0.36, 0);
  bx(u, 0.6, 0.3, 0.08, armorD, 0, 0.48, 0.27);
  bx(u, 0.86, 0.12, 0.6, belt, 0, 0.06, 0);
  bx(u, 0.18, 0.14, 0.06, gold, 0, 0.06, 0.31);
  bx(u, 0.7, 0.36, 0.5, red, 0, -0.1, -0.02);
  bx(u, 0.84, 1.05, 0.06, red, 0, 0.3, -0.32, 0.1);
  for (const s of SIDES) {
    bx(u, 0.44, 0.3, 0.52, armorD, s * 0.56, 0.7, 0, 0, 0, s * 0.25);
    bx(u, 0.46, 0.06, 0.54, gold, s * 0.56, 0.58, 0, 0, 0, s * 0.25);
  }
  cyl(u, 0.2, 0.22, 0.1, 6, '#111016', 0, 0.74, 0);
  const fl = group(u, 0, 0.8, 0);
  m.parts.flame = fl;
  for (let i = 0; i < 3; i++) {
    const f = cone(fl, 0.16 - i * 0.03, 0.42 - i * 0.05, 5, G(green, 3), (i - 1) * 0.07, 0.2 + i * 0.04, 0, 0, i, (i - 1) * 0.25);
    f.castShadow = false;
    m.flames.push(f);
  }
  for (const s of SIDES) {
    const arm = limb(u, s * 0.56, 0.56, 0, s > 0 ? -0.55 : 0, s > 0 ? -0.15 : 0);
    bx(arm, 0.26, 0.44, 0.3, armor, 0, -0.24, 0);
    bx(arm, 0.3, 0.2, 0.34, armorD, 0, -0.5, 0);
    m.parts[s < 0 ? 'armR' : 'armL'] = arm;
    if (s > 0) {
      const hd = group(arm, 0.05, -0.78, 0.12);
      hd.rotation.x = 0.55;
      m.parts.head = hd;
      bx(hd, 0.42, 0.4, 0.4, M('#7fdca0', { emissive: '#2fae66', emissiveIntensity: 0.6 }), 0, 0, 0);
      bx(hd, 0.2, 0.06, 0.04, '#1c3a28', 0, -0.1, 0.21);
      for (const e of SIDES) eye(hd, 0.08, 0.07, 0.03, '#eaffef', e * 0.09, 0.05, 0.21);
      cone(hd, 0.14, 0.26, 5, G(green, 2.6), 0, 0.3, -0.04);
    }
  }
  m.parts.mouth = group(u, 0, 0.9, 0.4);
  m.height = 2.0; m.radius = 0.65;
  return m;
}

// ───────────────────────── 드래곤 용 모드 (네 발, dragon-human-transform 1번 프레임) ─────────────────────────
function wingPair(m, parent, y, z, size, color, boneC) {
  m.parts.wings = [];
  for (const s of SIDES) {
    const w = group(parent, s * 0.25, y, z);
    const sh = new THREE.Shape();
    sh.moveTo(0, 0); sh.lineTo(0.75, 0.55); sh.lineTo(0.95, 0.05); sh.lineTo(0.65, -0.3); sh.lineTo(0.25, -0.25);
    const memb = mesh(w, cached('dwing', () => new THREE.ShapeGeometry(sh)), M(color, { side: THREE.DoubleSide }), 0, 0, 0);
    memb.scale.set(s * size, size, 1);
    bx(w, 0.9 * size, 0.07, 0.07, boneC, s * 0.42 * size, 0.3 * size, 0, 0, 0, s * 0.62);
    w.rotation.set(0, -s * 0.5, s * 0.3);
    m.parts.wings.push([w, s]);
  }
}
function wyrm() {
  const m = rig(0.55, 1.3);
  const red = '#c9443a', redD = '#982f2b', tan = '#f2c57e';
  for (const s of SIDES) {
    const leg = limb(m.body, s * 0.32, 0.55, -0.38);
    bx(leg, 0.32, 0.5, 0.38, red, 0, -0.22, 0);
    bx(leg, 0.36, 0.12, 0.46, redD, 0, -0.49, 0.05);
    for (const c of [-1, 0, 1]) cone(leg, 0.04, 0.13, 3, tan, c * 0.1, -0.5, 0.3, Math.PI / 2);
    m.parts[s < 0 ? 'legR' : 'legL'] = leg;
  }
  const u = m.upper;
  bx(u, 0.82, 0.62, 1.25, red, 0, 0.25, 0);
  bx(u, 0.58, 0.14, 0.95, G('#ff9a3a', 1.3), 0, -0.07, 0.08);
  for (let i = 0; i < 5; i++) cone(u, 0.1, 0.3, 4, redD, 0, 0.6, 0.45 - i * 0.24, -0.6);
  for (const s of SIDES) {
    const arm = limb(u, s * 0.33, 0.1, 0.45);
    bx(arm, 0.26, 0.5, 0.3, red, 0, -0.22, 0);
    bx(arm, 0.3, 0.12, 0.38, redD, 0, -0.5, 0.05);
    for (const c of [-1, 0, 1]) cone(arm, 0.035, 0.12, 3, tan, c * 0.09, -0.51, 0.26, Math.PI / 2);
    m.parts[s < 0 ? 'armR' : 'armL'] = arm;
  }
  bx(u, 0.38, 0.55, 0.38, red, 0, 0.62, 0.62, -0.55);
  const head = group(u, 0, 0.98, 0.86);
  m.parts.head = head;
  bx(head, 0.58, 0.48, 0.58, red, 0, 0, 0);
  bx(head, 0.4, 0.24, 0.4, red, 0, -0.08, 0.42);
  const jaw = group(head, 0, -0.2, 0.22);
  bx(jaw, 0.36, 0.1, 0.36, redD, 0, -0.04, 0.2);
  for (const s of SIDES) cone(jaw, 0.03, 0.08, 3, '#fff4e0', s * 0.11, 0.03, 0.34);
  m.parts.jaw = jaw;
  for (const s of SIDES) {
    eye(head, 0.14, 0.08, 0.05, '#ffd23a', s * 0.15, 0.06, 0.3);
    cone(head, 0.1, 0.55, 5, tan, s * 0.2, 0.32, -0.12, -0.75, 0, -s * 0.3);
    cone(head, 0.08, 0.28, 4, redD, s * 0.33, 0.02, -0.05, 0, 0, -s * 1.25);
  }
  m.parts.mouth = group(head, 0, -0.1, 0.66);
  wingPair(m, u, 0.55, 0.15, 1.55, '#ef7a3a', redD);
  const tail = group(u, 0, 0.2, -0.62);
  tail.rotation.x = 0.15;
  const segs = [];
  let seg = tail;
  for (let i = 0; i < 4; i++) {
    const sz = 0.26 - i * 0.04;
    bx(seg, sz, sz, 0.36, red, 0, 0, -0.18);
    const nx = group(seg, 0, 0, -0.34);
    nx.rotation.x = 0.12;
    segs.push(seg); seg = nx;
  }
  const tip = cone(seg, 0.14, 0.34, 4, G('#ffb040', 2.2), 0, 0, -0.12, -Math.PI / 2);
  m.flames.push(tip);
  m.extra = (t) => {
    segs.forEach((g, i) => (g.rotation.y = Math.sin(t * 2 - i * 0.6) * 0.22));
    for (const [w, s] of m.parts.wings) w.rotation.z = s * (0.35 + Math.sin(t * 3) * 0.15);
  };
  m.height = 2.3; m.radius = 0.85;
  return m;
}

// ───────────────────────── 닌자 소환수 ─────────────────────────
function quadLegs(m, w, hip, zf, zb, sz, c, cD) {
  for (const [s, z, key] of [[-1, zb, 'legR'], [1, zb, 'legL']]) {
    const leg = limb(m.body, s * w, hip, z);
    bx(leg, sz, hip * 0.95, sz * 1.1, c, 0, -hip * 0.45, 0);
    bx(leg, sz * 1.1, 0.08, sz * 1.3, cD, 0, -hip * 0.92, 0.03);
    m.parts[key] = leg;
  }
  for (const [s, key] of [[-1, 'armR'], [1, 'armL']]) {
    const arm = limb(m.upper, s * w, 0, zf);
    bx(arm, sz, hip * 0.95, sz * 1.1, c, 0, -hip * 0.45, 0);
    bx(arm, sz * 1.1, 0.08, sz * 1.3, cD, 0, -hip * 0.92, 0.03);
    m.parts[key] = arm;
  }
}
function wolfdog() {
  const m = rig(0.38, 0.9);
  const gray = '#4c4c62', grayD = '#38384a', light = '#a8a8b8', blue = '#3ad8ff';
  quadLegs(m, 0.18, 0.38, 0.3, -0.3, 0.14, gray, grayD);
  const u = m.upper;
  bx(u, 0.45, 0.4, 0.85, gray, 0, 0.12, 0);
  bx(u, 0.36, 0.2, 0.6, light, 0, -0.04, 0.05);
  for (let i = 0; i < 4; i++) cone(u, 0.08, 0.22, 4, grayD, 0, 0.34, 0.25 - i * 0.16, -0.7);
  bx(u, 0.5, 0.1, 0.16, G(blue, 1.8), 0, 0.22, 0.42, 0.3);
  const head = group(u, 0, 0.42, 0.52);
  m.parts.head = head;
  bx(head, 0.4, 0.36, 0.38, gray, 0, 0, 0);
  bx(head, 0.24, 0.18, 0.28, light, 0, -0.07, 0.26);
  bx(head, 0.08, 0.06, 0.05, '#111', 0, -0.02, 0.41);
  const jaw = group(head, 0, -0.16, 0.18);
  bx(jaw, 0.2, 0.07, 0.24, grayD, 0, 0, 0.1);
  m.parts.jaw = jaw;
  for (const s of SIDES) {
    cone(head, 0.08, 0.22, 4, gray, s * 0.13, 0.25, -0.05, -0.15, 0, -s * 0.2);
    eye(head, 0.08, 0.05, 0.04, blue, s * 0.1, 0.06, 0.2);
  }
  m.parts.mouth = group(head, 0, -0.1, 0.42);
  const tail = group(u, 0, 0.2, -0.42);
  tail.rotation.x = -0.7;
  bx(tail, 0.16, 0.16, 0.42, gray, 0, 0, -0.2);
  cone(tail, 0.1, 0.22, 4, light, 0, 0, -0.48, -Math.PI / 2);
  m.extra = (t) => (tail.rotation.y = Math.sin(t * 6) * 0.4);
  m.height = 1.1; m.radius = 0.5;
  return m;
}
function toad() {
  const m = rig(0.38, 1.5);
  const green = '#5f8a3a', greenD = '#46692a', belly = '#e8d8a0', bronze = '#b07a3a', leather = '#6b4a35', steel = '#b8bcc8';
  for (const s of SIDES) {
    const leg = limb(m.body, s * 0.36, 0.38, 0);
    bx(leg, 0.34, 0.36, 0.4, green, 0, -0.16, 0, 0, 0, s * 0.3);
    bx(leg, 0.42, 0.1, 0.5, greenD, s * 0.05, -0.34, 0.08);
    m.parts[s < 0 ? 'legR' : 'legL'] = leg;
  }
  const u = m.upper;
  bx(u, 1.0, 0.72, 0.8, green, 0, 0.3, 0);
  bx(u, 0.7, 0.5, 0.1, belly, 0, 0.22, 0.38);
  bx(u, 1.04, 0.1, 0.84, leather, 0, 0.0, 0);
  bx(u, 0.16, 0.12, 0.06, bronze, 0, 0.0, 0.43);
  bx(u, 0.12, 0.72, 0.06, leather, 0, 0.32, 0.41, 0, 0, 0.6);
  for (let i = 0; i < 6; i++) ico(u, 0.06, greenD, (i % 3 - 1) * 0.28, 0.62, -0.1 - (i > 2 ? 0.2 : 0));
  for (const s of SIDES) {
    bx(u, 0.42, 0.3, 0.46, bronze, s * 0.55, 0.62, 0, 0, 0, s * 0.35);
    cone(u, 0.07, 0.2, 4, bronze, s * 0.7, 0.8, 0, 0, 0, -s * 0.6);
    const arm = limb(u, s * 0.6, 0.5, 0.05);
    bx(arm, 0.28, 0.48, 0.3, green, 0, -0.24, 0);
    bx(arm, 0.32, 0.1, 0.34, leather, 0, -0.32, 0);
    bx(arm, 0.3, 0.18, 0.32, greenD, 0, -0.52, 0.02);
    m.parts[s < 0 ? 'armR' : 'armL'] = arm;
    if (s < 0) {
      const sw = group(arm, 0, -0.58, 0.1);
      bx(sw, 0.08, 0.1, 0.24, leather, 0, 0, 0);
      bx(sw, 0.06, 0.32, 1.25, M(steel, { metalness: 0.6, roughness: 0.35 }), 0, 0.02, 0.72);
      bx(sw, 0.22, 0.08, 0.1, bronze, 0, 0, 0.14);
    }
  }
  const head = group(u, 0, 0.72, 0.18);
  m.parts.head = head;
  bx(head, 0.8, 0.36, 0.6, green, 0, 0, 0);
  const jaw = group(head, 0, -0.14, 0.05);
  bx(jaw, 0.78, 0.12, 0.56, belly, 0, -0.03, 0.02);
  m.parts.jaw = jaw;
  for (const s of SIDES) {
    bx(head, 0.2, 0.2, 0.2, green, s * 0.24, 0.2, 0.12);
    eye(head, 0.13, 0.1, 0.05, '#ffcf3a', s * 0.24, 0.22, 0.23);
    bx(head, 0.16, 0.04, 0.05, greenD, s * 0.24, 0.31, 0.23, 0, 0, s * 0.3);
  }
  m.parts.mouth = group(head, 0, -0.08, 0.35);
  m.height = 1.8; m.radius = 0.9;
  return m;
}
function fox() {
  const m = rig(0.5, 1.35);
  const red = '#d0502a', redD = '#9c3a1e', cream = '#f0d8b0', gold = '#d9a441', teal = '#2aa89a';
  quadLegs(m, 0.2, 0.5, 0.34, -0.32, 0.14, red, redD);
  const u = m.upper;
  bx(u, 0.5, 0.45, 0.95, red, 0, 0.18, 0);
  bx(u, 0.4, 0.42, 0.2, cream, 0, 0.22, 0.44);
  for (const s of SIDES) for (let i = 0; i < 2; i++) bx(u, 0.02, 0.06, 0.18, G('#ffcf6a', 1.4), s * 0.26, 0.2, 0.1 - i * 0.3);
  bx(u, 0.12, 0.12, 0.12, G(teal, 1.2), 0, 0.05, 0.56);
  for (const s of SIDES) cone(u, 0.04, 0.22, 4, teal, s * 0.12, -0.05, 0.56, Math.PI);
  bx(u, 0.3, 0.38, 0.3, red, 0, 0.5, 0.45, -0.4);
  const head = group(u, 0, 0.72, 0.6);
  m.parts.head = head;
  bx(head, 0.4, 0.34, 0.38, red, 0, 0, 0);
  bx(head, 0.22, 0.16, 0.3, cream, 0, -0.07, 0.28);
  bx(head, 0.07, 0.05, 0.05, '#221', 0, -0.03, 0.44);
  const jaw = group(head, 0, -0.15, 0.2);
  bx(jaw, 0.18, 0.06, 0.24, redD, 0, 0, 0.1);
  m.parts.jaw = jaw;
  for (const s of SIDES) {
    cone(head, 0.08, 0.24, 4, red, s * 0.13, 0.26, -0.04, -0.1, 0, -s * 0.2);
    eye(head, 0.09, 0.04, 0.04, '#ffd23a', s * 0.1, 0.06, 0.2);
    const ant = group(head, s * 0.1, 0.2, 0.0);
    bx(ant, 0.04, 0.3, 0.04, gold, 0, 0.15, 0, -0.2, 0, -s * 0.4);
    bx(ant, 0.03, 0.14, 0.03, gold, s * 0.07, 0.24, 0.02, 0, 0, s * 0.6);
    bx(ant, 0.03, 0.14, 0.03, gold, -s * 0.02, 0.3, -0.05);
  }
  m.parts.mouth = group(head, 0, -0.1, 0.45);
  const tails = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - 0.5) * 2.2;
    const tg = group(u, 0, 0.3, -0.45);
    tg.rotation.set(-0.9 + Math.abs(a) * 0.15, 0, a);
    const t1 = cone(tg, 0.13, 0.9, 5, red, 0, 0.42, -0.05, 0.35);
    const t2 = cone(tg, 0.09, 0.4, 5, G('#ffb040', 2.0), 0, 0.85, 0.08, 0.35);
    t1.castShadow = false;
    m.flames.push(t2);
    tails.push([tg, a]);
  }
  m.extra = (t) => tails.forEach(([g, a], i) => (g.rotation.z = a + Math.sin(t * 2.5 + i) * 0.08));
  m.height = 2.2; m.radius = 0.85;
  return m;
}

// ───────────────────────── 구조물 (사령관 준비 능력) ─────────────────────────
export function siegeTankModel() {
  const g = new THREE.Group();
  const red = '#a8302a', redD = '#7a2220', dark = '#3a3640', gold = '#d9a441';
  for (const s of SIDES) {
    bx(g, 2.1, 0.5, 0.42, dark, 0, 0.3, s * 0.72);
    for (let i = 0; i < 4; i++) cyl(g, 0.16, 0.16, 0.44, 8, '#555060', -0.75 + i * 0.5, 0.25, s * 0.72, Math.PI / 2);
    for (const x of [-0.8, 0.8]) {
      const leg = group(g, x, 0.4, s * 0.95);
      bx(leg, 0.14, 0.5, 0.14, dark, 0, -0.1, s * 0.15, s * 0.6);
      bx(leg, 0.34, 0.1, 0.34, gold, 0, -0.38, s * 0.32);
    }
  }
  bx(g, 1.9, 0.5, 1.2, red, 0, 0.7, 0);
  bx(g, 0.1, 0.4, 0.8, redD, 1.0, 0.65, 0);
  bx(g, 0.06, 0.22, 0.22, gold, 1.05, 0.7, 0);
  for (const x of [-0.5, 0.5]) bx(g, 0.5, 0.08, 1.24, gold, x, 0.95, 0);
  for (const z of [-0.3, 0.3]) bx(g, 0.1, 0.08, 0.08, G('#ffb040', 2.5), 1.02, 0.45, z);
  const tur = group(g, -0.1, 1.05, 0);
  bx(tur, 1.0, 0.45, 0.9, red, 0, 0.2, 0);
  bx(tur, 1.02, 0.08, 0.92, gold, 0, 0.42, 0);
  for (const z of [-0.25, 0.25]) cyl(tur, 0.07, 0.07, 0.5, 6, gold, 0.1, 0.0, z, 0, 0, 0.6);
  cyl(tur, 0.02, 0.02, 0.6, 4, dark, -0.4, 0.7, 0.3);
  const barrel = group(tur, 0.35, 0.3, 0);
  barrel.rotation.z = 0.35;
  cyl(barrel, 0.12, 0.15, 2.0, 8, dark, 1.0, 0, 0, 0, 0, Math.PI / 2);
  for (const x of [0.4, 1.2]) bx(barrel, 0.12, 0.34, 0.34, red, x, 0, 0);
  bx(barrel, 0.3, 0.3, 0.3, gold, 2.0, 0, 0);
  const muzzle = group(barrel, 2.2, 0, 0);
  return { group: g, turret: tur, barrel, muzzle };
}
export function bunkerModel() {
  const g = new THREE.Group();
  const stone = '#6a6c78', dark = '#4a4c58', red = '#a8302a', gold = '#d9a441';
  bx(g, 2.2, 0.35, 2.2, dark, 0, 0.17, 0);
  bx(g, 2.0, 1.3, 1.9, stone, 0, 0.95, 0);
  bx(g, 1.7, 0.3, 1.6, stone, 0, 1.72, 0);
  bx(g, 1.3, 0.38, 0.1, '#14121a', 0, 1.15, 0.96);
  bx(g, 0.5, 0.14, 0.06, gold, 0, 1.6, 0.98);
  bx(g, 0.7, 0.55, 0.05, red, 0, 0.62, 0.98);
  bx(g, 0.3, 0.2, 0.06, gold, 0, 0.66, 1.0);
  for (const sx of SIDES) for (const sz of SIDES) {
    bx(g, 0.5, 0.9, 0.5, dark, sx * 1.0, 0.45, sz * 0.95, 0, 0, sx * 0.25);
    bx(g, 0.2, 0.6, 0.3, red, sx * 1.02, 1.2, sz * 0.55);
  }
  cyl(g, 0.03, 0.03, 0.8, 4, dark, -0.4, 2.2, -0.3);
  cone(g, 0.3, 0.16, 8, '#8a8c98', 0.5, 2.0, -0.4, -0.5);
  const port = group(g, 0, 1.15, 1.0);
  // 지붕 위 회전 기관총 (+z 방향을 조준)
  const gun = group(g, 0, 1.88, 0);
  bx(gun, 0.62, 0.32, 0.62, dark, 0, 0.12, 0);
  bx(gun, 0.7, 0.36, 0.08, '#3a3c46', 0, 0.36, 0.22);
  cyl(gun, 0.06, 0.07, 1.0, 8, '#25262e', 0.1, 0.22, 0.65, Math.PI / 2);
  cyl(gun, 0.06, 0.07, 1.0, 8, '#25262e', -0.1, 0.22, 0.65, Math.PI / 2);
  const muzzle = group(gun, 0, 0.22, 1.18);
  return { group: g, port, gun, muzzle };
}

const BUILDERS = { dragon, commander, giant, ninja, beast, grunt, deathknight, ogre, lich, deathdragon, dullahan, wyrm, wolfdog, toad, fox };

export function buildModel(kind) {
  const m = BUILDERS[kind]();
  m.kind = kind;
  // 매 프레임 되돌릴 관절의 기본 자세 저장
  m.joints = [m.body, m.upper];
  for (const v of Object.values(m.parts)) {
    if (Array.isArray(v)) v.forEach(([w]) => m.joints.push(w));
    else if (v && v.isObject3D) m.joints.push(v);
  }
  for (const j of m.joints) { j.userData.r0 = j.rotation.clone(); j.userData.y0 = j.position.y; }
  m.mats = [];
  m.root.traverse((o) => {
    if (o.isMesh) {
      const mt = o.material;
      mt.userData.c0 = mt.color.clone();
      mt.userData.e0 = mt.emissive.clone();
      mt.userData.ei0 = mt.emissiveIntensity;
      mt.userData.eye = !!o.userData.eye;
      m.mats.push(mt);
    }
  });
  return m;
}

const UNDEAD_TINT = new THREE.Color('#6f8a76');
const UNDEAD_GLOW = new THREE.Color('#3dff8a');
export function setUndead(m, on) {
  for (const mt of m.mats) {
    const d = mt.userData;
    if (!on) {
      mt.color.copy(d.c0);
      d.eNow = d.e0.clone();
      d.eiNow = d.ei0;
    } else if (d.eye || d.ei0 > 1.5) {
      mt.color.copy(UNDEAD_GLOW);
      d.eNow = UNDEAD_GLOW.clone();
      d.eiNow = 3;
    } else {
      const hsl = {};
      d.c0.getHSL(hsl);
      mt.color.setHSL(hsl.h, hsl.s * 0.35, hsl.l * 0.78).lerp(UNDEAD_TINT, 0.3);
      d.eNow = d.e0.clone();
      d.eiNow = d.ei0;
    }
    mt.emissive.copy(d.eNow);
    mt.emissiveIntensity = d.eiNow;
  }
}

const FLASH = new THREE.Color('#ffffff');
export function setFlash(m, k) {
  for (const mt of m.mats) {
    const d = mt.userData;
    const e0 = d.eNow || d.e0;
    const ei0 = d.eiNow ?? d.ei0;
    if (k <= 0) {
      mt.emissive.copy(e0);
      mt.emissiveIntensity = ei0;
    } else {
      mt.emissive.copy(e0).lerp(FLASH, k);
      mt.emissiveIntensity = Math.max(ei0, 1.4 * k);
    }
  }
}

export function makeGhost(m, color = '#3a2a66') {
  m.root.traverse((o) => {
    if (o.isMesh) {
      o.material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8, transparent: true, opacity: 0.55, flatShading: true, depthWrite: false });
      o.castShadow = false;
    }
  });
}

