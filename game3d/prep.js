// 언데드 폴 - 준비 능력, 소환수, 벙커/공성 탱크, 탑승, 새 실시간 스킬
// combat.js와 서로 import 하므로 최상위에서는 combat의 값을 쓰지 않는다 (installSkills는 main에서 호출)
import { THREE, V, flat, R, PAL, scene, fx, GEO } from './core.js';
import { buildModel, setUndead, siegeTankModel, bunkerModel, M, G as GLOW } from './models.js';
import {
  G, CAST, hurt, hitstop, radial, nearestFoe, faceTo, play, anchor, headPos, dmgText, zone, slash, impact, structure,
  removeUnit, shootArc, steer, slowMul, palOf, baseUnit, addLabel, dismount, heroName,
} from './combat.js';
import { PREP, SUMMONS, SK, ELEMENTS } from './data.js';

const ALIVE_PHASE = () => G.phase === 'wave';

// ───────────── 드래곤 형태 (용 / 용인) ─────────────
export function setDragonForm(h, form) {
  if (h.def.id !== 'dragon') return;
  const kind = form === 'kin' ? 'dragon' : 'wyrm';
  h.form = form;
  if (h.m.kind === kind) return;
  const old = h.m;
  const m = buildModel(kind);
  old.root.remove(h.hitbox);
  scene.remove(old.root);
  m.root.add(h.hitbox);
  h.hitbox.scale.set(m.radius * 1.15, m.height, m.radius * 1.15);
  m.root.position.copy(old.root.position);
  m.root.rotation.y = h.face;
  scene.add(m.root);
  m.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  h.m = m; h.kind = kind; h.clip = null;
  if (h.team === 'U') setUndead(m, true);
  const P = palOf(h);
  fx.burst(V(h.pos.x, 1, h.pos.z), 40, { speed: [1, 4], up: 0.8, life: [0.5, 1.0], s: [0.5, 1.4], c0: P.core, c1: P.end, g: 2 });
  fx.sprite('poof', V(h.pos.x, 0, h.pos.z), { size: 3, dur: 0.7, color: h.team === 'U' ? '#9dffcf' : '#ffb070', anchor: 0.2 });
}

// ───────────── 준비 능력 표시 ─────────────
const markers = [];
const mkMat = (c, o = 0.22) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide });
function ghostify(obj, color) {
  obj.traverse((o) => {
    if (o.isMesh) { o.material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, transparent: true, opacity: 0.45, depthWrite: false, flatShading: true }); o.castShadow = false; }
  });
}
export function clearPrepMarkers() { for (const m of markers) scene.remove(m); markers.length = 0; }
// 준비 능력은 영웅마다 전부 사용: h.preps = { 능력id: 선택 }
export const prepList = (h) => Object.values(h.preps || {});
export function showPrepMarker(h) {
  if (h.team !== 'S' || !h.isPlayer) return; // 다른 생존자의 준비 능력 위치는 표시하지 않음
  for (const c of prepList(h)) if (!c.done) markOne(h, c);
}
function markOne(h, c) {
  const d = PREP[c.id];
  const col = h.isPlayer ? '#57ff7a' : '#8fd0ff';
  const g = new THREE.Group();
  const from = c.from || flat(h.pos);
  const dir = flat(c.p).sub(from); if (dir.lengthSq() < 1e-4) dir.set(-1, 0, 0); dir.normalize();
  const ang = Math.atan2(-dir.z, dir.x);
  if (d.kind === 'circle') {
    const disc = new THREE.Mesh(GEO.disc, mkMat(col, 0.18)); disc.scale.setScalar(d.r); g.add(disc);
    const ring = new THREE.Mesh(GEO.ring, mkMat(col, 0.8)); ring.scale.setScalar(d.r); g.add(ring);
    g.position.set(c.p.x, 0.09, c.p.z);
    if (c.id === 'prepBunker' || c.id === 'prepTank') {
      const mdl = c.id === 'prepBunker' ? bunkerModel().group : siegeTankModel().group;
      ghostify(mdl, col);
      mdl.rotation.y = c.id === 'prepBunker' ? -Math.PI / 2 : Math.PI;
      mdl.position.y = -0.09;
      g.add(mdl);
    }
  } else if (d.kind === 'cone') {
    const cone = new THREE.Mesh(new THREE.CircleGeometry(1, 32, -d.angle / 2, d.angle).rotateX(-Math.PI / 2), mkMat(col, 0.18));
    cone.scale.setScalar(d.range); cone.rotation.y = ang; g.add(cone);
    g.position.set(from.x, 0.09, from.z);
  } else if (d.kind === 'line') {
    const rect = new THREE.Mesh(GEO.line, mkMat(col, 0.2)); rect.rotation.y = ang; rect.scale.set(d.range, 1, d.w); g.add(rect);
    g.position.set(from.x, 0.09, from.z);
  } else if (d.kind === 'wall') {
    const w = new THREE.Mesh(GEO.plane, mkMat(col, 0.3)); w.rotation.y = ang; w.scale.set(0.9, 1, d.len); g.add(w);
    g.position.set(c.p.x, 0.09, c.p.z);
  } else if (d.kind === 'ally' && c.ally) {
    const ring = new THREE.Mesh(GEO.ring, mkMat(col, 0.9)); ring.scale.setScalar(1.2); g.add(ring);
    g.position.set(c.ally.pos.x, 0.09, c.ally.pos.z);
  } else return;
  g.renderOrder = 4;
  scene.add(g);
  markers.push(g);
  c.marker = g;
}

// 준비 능력 자동 배치: 아직 배치 안 한 능력을 전부 채움
export function autoPrep(h, keepForm) {
  if (h.team !== 'S') return;
  if (h.def.id === 'dragon' && !h.isPlayer && !keepForm) setDragonForm(h, Math.random() < 0.5 ? 'wyrm' : 'kin');
  h.preps = h.preps || {};
  for (const id of h.def.prep) if (!h.preps[id] && !(h.prepsOff && h.prepsOff[id])) { const c = autoPrepOne(h, id); if (c) h.preps[id] = c; }
}
export function autoPrepOne(h, id) {
  const d = PREP[id];
  const from = flat(h.pos);
  // 기본 목표: 입구 앞 (괴물이 몰리는 곳)
  let p = V(R(-7, -3), 0, R(-2.5, 2.5));
  if (id === 'prepBunker' || id === 'prepTank') p = V(R(3, 6), 0, (h.pos.z >= 0 ? 1 : -1) * (id === 'prepTank' ? -1 : 1) * R(2.5, 5));
  if (id === 'prepSummon') p = V(R(-2, 1), 0, R(-1.5, 1.5));
  if (id === 'prepShunpo') p = V(R(-10, -5), 0, R(-2, 2));
  if (d.range) { const v = p.clone().sub(from); if (v.length() > d.range) v.setLength(d.range); p = from.clone().add(v); }
  const c = { id, p, from, done: false };
  if (d.kind === 'ally') {
    const pool = G.heroes.filter((o) => o !== h && o.team === 'S' && !o.isPlayer);
    const any = G.heroes.filter((o) => o !== h && o.team === 'S');
    c.ally = pool[(Math.random() * pool.length) | 0] || any[(Math.random() * any.length) | 0] || null;
    if (!c.ally) return null;
    c.p = flat(c.ally.pos);
  }
  return c;
}

// ───────────── 웨이브 중 준비 능력 발동 ─────────────
export function updatePrep(h, dt) {
  if (h.team !== 'S' || !ALIVE_PHASE()) return;
  for (const c of prepList(h)) prepOne(h, c, dt);
}
function prepOne(h, c, dt) {
  if (c.done) return;
  const d = PREP[c.id];
  const t = G.waveT;
  if (c.id === 'prepBoss') return bossTick(h, c);
  if (!h.alive) return;
  // 모으는 중 연출
  if ((c.id === 'prepBreath' || c.id === 'prepLeap') && t < d.at) {
    c.fxT = (c.fxT || 0) - dt;
    if (c.fxT <= 0) {
      c.fxT = 0.9;
      const P = palOf(h);
      if (c.id === 'prepBreath') fx.sprite('charge', anchor(h), { size: 1.2 + (t / d.at) * 1.6, dur: 0.9, color: '#ffb060', anchor: 0.5, follow: () => anchor(h) });
      else fx.sprite('charge', V(h.pos.x, 0, h.pos.z), { size: 2.2 + (t / d.at) * 2.5, dur: 0.9, color: '#ffd28a', anchor: 0.12, follow: () => V(h.pos.x, 0, h.pos.z) });
      if (t > d.at - 3) dmgText(headPos(h, 0.6), Math.ceil(d.at - t) + '', c.id === 'prepBreath' ? '#ffb060' : '#ffd28a', true);
      fx.add.spawn(h.pos.x, 0.2, h.pos.z, 0, 2, 0, 0.6, 0.8, 0.2, P.core, P.end);
    }
  }
  const fireAt = c.id === 'prepNapalm' ? d.at - 3 : d.at || 0;
  if (t >= fireAt) { c.done = true; activate(h, c); }
}

function activate(h, c) {
  if (c.marker) scene.remove(c.marker);
  const d = PREP[c.id];
  const from = c.from || flat(h.pos);
  const dir = flat(c.p).sub(from); if (dir.lengthSq() < 1e-4) dir.set(-1, 0, 0); dir.normalize();
  const P = palOf(h);
  const keep = [h.busy, h.lock];
  switch (c.id) {
    case 'prepBreath': {
      // 강화 브레스: 사거리 2배
      const aim = flat(c.p);
      CAST.breath(h, aim.clone().setY(0.4), { power: 2, dur: 2.6, range: d.range });
      dmgText(headPos(h, 0.6), '강화 브레스!', '#ff8a3a', true);
      break;
    }
    case 'prepWall': prepWall(h, c.p, dir, d.len, P); break;
    case 'prepNapalm':
      CAST.napalm(h, c.p, { r: d.r, bombs: 16, big: true, silent: true });
      h.busy = keep[0]; h.lock = keep[1];
      break;
    case 'prepBunker': buildBunker(h, c.p); break;
    case 'prepTank': makeSiege(c.p, 1200, '공성 탱크', { dmg: 95, cd: 3.5, minRange: 4, range: 16, splash: 2.8, owner: h }); break;
    case 'prepLeap': CAST.leap(h, c.p, { charge: 0.8, power: true }); dmgText(headPos(h, 0.6), '대지 강습!', '#ffd28a', true); break;
    case 'prepQuake': quake(h, c.p, d.r); break;
    case 'prepWarcry':
      h.warcry = true;
      dmgText(headPos(h, 0.6), '4번: 전장함성', '#ffd23a', true);
      if (h.isPlayer) G.onEvent('skillsChanged', h);
      break;
    case 'prepTrap': trap(h, c.p, d.r); break;
    case 'prepShunpo': shunpo(h, c.p); break;
    case 'prepSummon': summon(h, c.p); break;
    case 'prepElephants': elephants(h, from, dir, d); break;
    case 'prepRush':
      h.rushT = 20;
      dmgText(headPos(h, 0.6), '맹수 돌격!', '#ffb060', true);
      fx.ring(h.pos, { r0: 0.5, r1: 4, life: 0.5, color: '#ffb060', torus: true });
      break;
    case 'prepRide': ride(h, c.ally); break;
  }
}

// 화염 장막 (준비): 20초, 길고 뜨거운 불벽
function prepWall(h, p, dir, len, P) {
  const side = V(-dir.z, 0, dir.x);
  const n = 12;
  for (let i = 0; i < n; i++) {
    const q = flat(p).add(side.clone().multiplyScalar((i / (n - 1) - 0.5) * len));
    fx.after(i * 0.06, () => {
      fx.sprite('explosion', q, { size: 3.4, dur: 1.1, anchor: 0.15, color: h.team === 'U' ? '#9dffcf' : '#ffffff' });
      fx.decal(q, 0.9, '#140c08', 22);
      zone(q, { r: 0.85, dur: 20, tick: 0.4, dmg: 14, src: h, P, burn: 3, density: 0.6 });
      fx.sprite('firespin', q, { size: i % 2 ? 3.0 : 3.8, dur: 1.0, loop: 20, anchor: 0.06, color: h.team === 'U' ? '#7dffb0' : '#ffffff' });
    });
  }
  fx.shake += 0.5;
  // 불기둥이 주기적으로 솟음
  fx.task(20, () => {
    if (Math.random() < 0.012) {
      const q = flat(p).add(side.clone().multiplyScalar(R(-0.5, 0.5) * len));
      fx.sprite('explosion', q, { size: R(2, 3), dur: 0.9, from: 30, anchor: 0.12, opacity: 0.8 });
    }
  });
}

// 땅 부수기: 20초간 강한 둔화 지대
function quake(h, p, r) {
  play(h, 'pound');
  fx.after(0.38, () => {
    impact(h, p, r, 40, 6, 1.0, 1.0);
    fx.sprite('groundslam', V(p.x, 0, p.z), { size: r * 2.4, dur: 1.4, from: 10, anchor: 0.2, color: '#ffd8a0' });
    fx.decal(V(p.x, 0, p.z), r * 1.05, '#24180e', 21, 0.85);
    // 솟은 바위
    const rocks = new THREE.Group();
    const rm = M('#6e5a48');
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + R(-0.2, 0.2), d = r * R(0.5, 1.0);
      const k = new THREE.Mesh(new THREE.ConeGeometry(R(0.2, 0.4), R(0.6, 1.3), 5), rm);
      k.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
      k.rotation.set(R(-0.4, 0.4), R(0, 6), R(-0.4, 0.4));
      k.castShadow = true;
      rocks.add(k);
    }
    rocks.position.set(p.x, 0, p.z);
    fx.anim(rocks, 20, (k) => { rocks.position.y = k < 0.02 ? -1 + k * 50 : k > 0.95 ? -(k - 0.95) * 20 : 0; });
  });
  let tk = 0;
  fx.task(20.4, (dt) => {
    tk -= dt;
    if (tk <= 0) {
      tk = 0.25;
      radial(h, p, r, (o) => { o.status.quake = Math.max(o.status.quake || 0, 0.6); });
    }
    if (Math.random() < dt * 3) fx.smoke.spawn(p.x + R(-r, r) * 0.7, 0.1, p.z + R(-r, r) * 0.7, 0, 0.4, 0, 1.2, 0.8, 2.0, PAL.dust.smoke, PAL.dust.smoke, 0, 1, 0.4);
  });
}

// 함정술: 밟으면 속성 대폭발
function trap(h, p, r) {
  const el = h.element || 'fire';
  const P = palOf(h);
  const rune = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: P.mid, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
  rune.position.set(p.x, 0.08, p.z); rune.scale.setScalar(r);
  scene.add(rune);
  let checkT = 0;
  const task = fx.task(999, (dt, t) => {
    rune.material.opacity = 0.35 + Math.sin(t * 4) * 0.2;
    rune.rotation.y += dt;
    checkT -= dt;
    if (checkT > 0) return;
    checkT = 0.15;
    if (!ALIVE_PHASE()) { task.t = 999; return; }
    let hit = false;
    radial(h, p, r * 0.8, () => (hit = true));
    if (!hit) return;
    task.t = 999;
    const q = V(p.x, 0, p.z);
    fx.shake += 0.9;
    fx.light(V(p.x, 2, p.z), P.mid, 90, 0.4);
    if (el === 'fire') { fx.sprite('bigexplosion', q, { size: 7, dur: 2.0, anchor: 0.12 }); fx.explosion(q, 1.2, P); }
    else if (el === 'water') { fx.sprite('watersmash', q, { size: 6, dur: 1.4, anchor: 0.2 }); fx.sprite('waterspin', q, { size: 6, dur: 1.6, ground: true }); }
    else if (el === 'sand') { fx.sprite('groundslam', q, { size: 7, dur: 1.4, from: 10, anchor: 0.2, color: '#ffd8a0' }); zone(q, { r: 2.6, dur: 8, dmg: 6, src: h, P: PAL.dust, slow: 3, density: 0.8 }); }
    else fx.sprite('smash', q, { size: 5, dur: 0.8, anchor: 0.3 });
    radial(h, q, 3.2, (o, d) => hurt(o, 150, { src: h, kb: d.multiplyScalar(el === 'water' ? 12 : 8), burn: el === 'fire' ? 4 : 0, slow: el === 'sand' ? 4 : 0, stun: el === 'body' ? 2 : 0.6 }));
  }, () => scene.remove(rune));
}

// 축지의 술: 지정 위치로 순간이동 + 충격파
function shunpo(h, p) {
  const P = palOf(h);
  const puff = (q) => {
    fx.sprite('poof', V(q.x, 0, q.z), { size: 3, dur: 0.8, color: '#c8b0ff', anchor: 0.2 });
    fx.burst(V(q.x, 0.8, q.z), 30, { speed: [1, 4], up: 0.3, life: [0.5, 1.0], s: [0.8, 1.8], c0: PAL.shadow.smoke, c1: PAL.shadow.smoke, smoke: true, a0: 0.8 });
  };
  if (h.riding) dismount(h.riding);
  if (h.carrying) dismount(h);
  h.inBunker = false;
  puff(h.pos);
  play(h, 'vanish');
  h.invuln = 1.2;
  fx.after(0.25, () => {
    h.pos.copy(flat(p));
    h.returnDelay = 3;
    puff(h.pos);
    fx.ring(h.pos, { r0: 0.4, r1: 3.5, life: 0.45, color: '#b98cff', torus: true });
    fx.sprite('lightning', V(p.x, 0, p.z), { size: 5, dur: 0.6, anchor: 0.04, color: '#d8c8ff' });
    fx.shake += 0.4;
    radial(h, p, 3, (o, d) => hurt(o, 60, { src: h, kb: d.multiplyScalar(6), stun: 0.8 }));
    dmgText(headPos(h, 0.6), '축지!', '#c8b0ff', true);
  });
}

// 보스 습격: 가장 급수 높은 언데드 곁으로 이동해 벼락
function bossTick(h, c) {
  if (!h.alive || c.done) return;
  const maxT = G.waveMaxTier || 1;
  let best = null;
  for (const u of G.units) {
    if (!u.alive || u.role !== 'monster') continue;
    if (!best || u.def.tier > best.def.tier) best = u;
  }
  if (!best) return;
  const ready = (best.def.tier >= maxT && best.age > 1.5) || G.waveT > 40;
  if (!ready) return;
  c.done = true;
  if (c.marker) scene.remove(c.marker);
  const t = best;
  const side = V(3.2, 0, R(-1, 1)).normalize().multiplyScalar(2.8 + t.m.radius * t.scale * 0.5);
  if (h.riding) dismount(h.riding);
  if (h.carrying) dismount(h);
  h.inBunker = false;
  fx.sprite('poof', V(h.pos.x, 0, h.pos.z), { size: 3, dur: 0.8, color: '#c8b0ff', anchor: 0.2 });
  h.pos.copy(flat(t.pos).add(side));
  h.invuln = 1.5;
  faceTo(h, t.pos);
  play(h, 'seal');
  fx.sprite('poof', V(h.pos.x, 0, h.pos.z), { size: 3, dur: 0.8, color: '#c8b0ff', anchor: 0.2 });
  dmgText(headPos(h, 0.7), '보스 습격!', '#fff27a', true);
  for (let i = 0; i < 3; i++) fx.after(0.35 + i * 0.4, () => {
    const q = t.alive ? flat(t.pos) : flat(h.pos).add(side.clone().multiplyScalar(-1));
    fx.sprite('lightning', q, { size: 6 + t.scale, dur: 0.7, anchor: 0.04, color: '#e8f0ff' });
    fx.light(V(q.x, 4, q.z), '#bcd4ff', 160, 0.25);
    fx.ring(q, { r0: 0.3, r1: 3, life: 0.35, color: '#bcd4ff' });
    fx.burst(V(q.x, 0.5, q.z), 24, { speed: [3, 8], life: [0.1, 0.3], s: [0.4, 0.1], c0: new THREE.Color('#ffffff'), c1: new THREE.Color('#5a8cff'), g: -6 });
    fx.shake += 0.5;
    flashScreen(0.18, '#dfe8ff');
    radial(h, q, 2.5, (o) => hurt(o, 140, { src: h, stun: 1.5 }));
  });
  // 벼락 후 제자리로 복귀
  const back = h.home.clone();
  fx.after(2.0, () => {
    if (!h.alive || G.phase !== 'wave') return;
    fx.sprite('poof', V(h.pos.x, 0, h.pos.z), { size: 3, dur: 0.8, color: '#c8b0ff', anchor: 0.2 });
    h.pos.copy(back);
    fx.sprite('poof', V(back.x, 0, back.z), { size: 3, dur: 0.8, color: '#c8b0ff', anchor: 0.2 });
  });
}

// 코끼리 떼
function elephantModel() {
  const g = new THREE.Group();
  const grey = M('#8c8f9c'), dark = M('#6c6f7c'), ivory = M('#f2ead8');
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 1.1), grey); body.position.y = 1.2; g.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 0.8), grey); head.position.set(1.1, 1.4, 0); g.add(head);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.0, 6), dark); trunk.position.set(1.5, 0.9, 0); trunk.rotation.z = 0.3; g.add(trunk);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.7, 0.6), dark); ear.position.set(0.95, 1.5, s * 0.55); ear.rotation.x = s * 0.3; g.add(ear);
    const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.6, 5), ivory); tusk.position.set(1.45, 1.05, s * 0.25); tusk.rotation.z = -1.9; g.add(tusk);
    for (const x of [-0.6, 0.6]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.8, 6), dark); leg.position.set(x, 0.4, s * 0.35); leg.userData.ph = x > 0 === s > 0 ? 0 : Math.PI; g.add(leg); }
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
function elephants(h, from, dir, d) {
  const side = V(-dir.z, 0, dir.x);
  const yaw = Math.atan2(-dir.z, dir.x);
  dmgText(headPos(h, 0.6), '코끼리 떼!', '#ffd28a', true);
  for (let i = 0; i < 7; i++) {
    const off = (i / 6 - 0.5) * d.w * 1.6;
    const start = from.clone().add(side.clone().multiplyScalar(off)).add(dir.clone().multiplyScalar(-4 - (i % 2) * 1.5));
    const g = elephantModel();
    g.scale.setScalar(R(0.95, 1.15));
    g.rotation.y = yaw;
    g.position.copy(start);
    const hit = new Set();
    const dist = d.range + 6, speed = 12;
    fx.after(i * 0.12, () => {
      scene.add(g);
      fx.task(dist / speed, (dt, t) => {
        g.position.copy(start).addScaledVector(dir, t * speed);
        g.position.y = Math.abs(Math.sin(t * 14)) * 0.12;
        g.children.forEach((c) => { if (c.userData.ph != null) c.rotation.z = Math.sin(t * 14 + c.userData.ph) * 0.5; });
        if (Math.random() < 0.6) fx.smoke.spawn(g.position.x + R(-0.6, 0.6), 0.2, g.position.z + R(-0.6, 0.6), -dir.x * 2, 0.6, -dir.z * 2, 1.0, 1.0, 2.4, PAL.dust.smoke, PAL.dust.smoke, 0, 1, 0.5);
        fx.shake = Math.max(fx.shake, 0.12);
        radial(h, g.position, 1.6, (o) => {
          if (hit.has(o)) return; hit.add(o);
          const s2 = Math.sign(side.dot(flat(o.pos).sub(g.position))) || 1;
          hurt(o, 110, { src: h, kb: dir.clone().multiplyScalar(10).add(side.clone().multiplyScalar(s2 * 5)), stun: 1.2 });
          fx.sprite('smash', V(o.pos.x, 0.5, o.pos.z), { size: 1.8, dur: 0.4, from: 8 });
        });
      }, () => { fx.sprite('poof', g.position.clone().setY(0), { size: 3, dur: 0.7, anchor: 0.2 }); scene.remove(g); });
    });
  }
}

// 아군 태우기
function ride(beast, ally) {
  if (!ally || !ally.alive || ally.team !== 'S' || ally === beast) return;
  if (ally.riding || ally.carrying) return;
  ally.inBunker = false;
  beast.carrying = ally; ally.riding = beast;
  beast.rideT = 20;
  fx.sprite('poof', V(beast.pos.x, 0, beast.pos.z), { size: 3, dur: 0.7, anchor: 0.2 });
  dmgText(headPos(beast, 1.2), `${ally.def.name} 탑승!`, '#ffd28a', true);
}

// ───────────── 매 프레임: 지속 효과 ─────────────
export function prepTick(h, dt) {
  if (h.rushT > 0) {
    h.rushT -= dt;
    if (h.walk > 0.3) {
      if (Math.random() < dt * 14) fx.smoke.spawn(h.pos.x + R(-0.4, 0.4), 0.15, h.pos.z + R(-0.4, 0.4), 0, 0.5, 0, 0.6, 0.6, 1.4, PAL.dust.smoke, PAL.dust.smoke, 0, 1, 0.5);
      h.rushHit = h.rushHit || new Map();
      radial(h, h.pos, 1.3 * h.scale, (o, d) => {
        if ((h.rushHit.get(o) || 0) > G.time) return;
        h.rushHit.set(o, G.time + 1);
        hurt(o, 18, { src: h, kb: d.multiplyScalar(7), stun: 0.4 });
      });
    }
  }
  if (h.carrying) {
    h.rideT -= dt;
    const r = h.carrying;
    if (h.rideT <= 0 || !r.alive || !h.alive) dismount(h);
    else if (Math.random() < dt * 6) fx.add.spawn(h.pos.x + R(-0.5, 0.5), 0.3, h.pos.z + R(-0.5, 0.5), 0, 1, 0, 0.5, 0.4, 0.1, PAL.fire.core, PAL.fire.mid);
  }
  if (h.blazeT > 0) {
    h.blazeT -= dt;
    const P = palOf(h);
    if (!h.blazeLast || h.pos.distanceTo(h.blazeLast) > 0.9) {
      h.blazeLast = h.pos.clone();
      zone(flat(h.pos), { r: 1.0, dur: 5, tick: 0.4, dmg: 10, src: h, P, burn: 3, density: 1.4 });
      fx.decal(flat(h.pos), 0.8, h.team === 'U' ? '#0e2418' : '#140c08', 7, 0.6);
    }
    if (Math.random() < dt * 20) fx.add.spawn(h.pos.x + R(-0.4, 0.4), R(0.1, 0.8), h.pos.z + R(-0.4, 0.4), 0, R(1, 2.5), 0, R(0.3, 0.6), 0.7, 0.2, P.core, P.end, 1);
  }
}

// 웨이브 종료/준비 시작 때 정리
export function cleanupWave() {
  for (const u of [...G.units]) {
    if (u.role === 'summon') removeUnit(u);
    if (u.role === 'structure' && (u.kind === 'bunker' || (u.kind === 'siege' && u.temp))) removeUnit(u);
  }
  for (const h of G.heroes) {
    if (h.carrying) dismount(h);
    h.rushT = 0; h.blazeT = 0; h.warcry = false; h.bunker = null; h.inBunker = false; h.bunkerWant = false; h.yOff = 0;
  }
  G.warStacks = 0;
}

// ───────────── 벙커 ─────────────
function buildBunker(h, p) {
  const b = bunkerModel();
  b.group.rotation.y = -Math.PI / 2;
  const u = structure('bunker', flat(p), Math.round(h.maxHp / 2), b.group, '벙커');
  u.m.radius = 1.2; u.m.height = 1.9;
  u.hitbox.scale.set(1.2, 1.9, 1.2);
  u.gun = b.gun; u.muzzle = b.muzzle; u.owner = h; u.atkT = 0.5; u.burst = 0;
  h.bunker = u;
  fx.sprite('groundslam', V(p.x, 0, p.z), { size: 4, dur: 1.0, from: 20, anchor: 0.2 });
  fx.burst(V(p.x, 0.4, p.z), 30, { speed: [1, 4], up: 0.2, life: [0.6, 1.2], s: [0.6, 1.8], c0: PAL.dust.smoke, c1: PAL.dust.smoke, smoke: true, a0: 0.7 });
  u.onDeath = () => {
    fx.sprite('explosion', V(u.pos.x, 0, u.pos.z), { size: 4, dur: 1.2, anchor: 0.15 });
    if (h.inBunker) { h.inBunker = false; h.yOff = 0; h.pos.add(V(1.5, 0, 0)); }
    h.bunker = null;
    fx.after(0.4, () => removeUnit(u));
  };
}

// 벙커 기관총: 사거리 안의 가장 가까운 적에게 3연발 사격 (사령관이 안에 있으면 더 빠르고 강함)
export function updateBunker(u, dt) {
  if (!u.gun || G.phase !== 'wave') return;
  u.atkT -= dt;
  const manned = u.owner && u.owner.inBunker;
  const range = 12;
  let best = null, bd = Infinity;
  for (const e of G.units) {
    if (!e.alive || e.team === u.team || e.targetable === false) continue;
    const d = Math.hypot(e.pos.x - u.pos.x, e.pos.z - u.pos.z);
    if (d < range && d < bd) { bd = d; best = e; }
  }
  if (!best) return;
  const want = Math.atan2(best.pos.x - u.pos.x, best.pos.z - u.pos.z) + Math.PI / 2;
  let diff = ((want - u.gun.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  u.gun.rotation.y += diff * Math.min(1, dt * 10);
  if (u.atkT > 0 || Math.abs(diff) > 0.3) return;
  u.atkT = manned ? 0.12 : 0.16;
  if (++u.burst >= 3) { u.burst = 0; u.atkT = manned ? 0.5 : 0.8; }
  const from = V(); u.muzzle.getWorldPosition(from);
  const to = V(best.pos.x + R(-0.25, 0.25), best.yOff + 0.8 * best.scale, best.pos.z + R(-0.25, 0.25));
  const dir = to.clone().sub(from);
  const len = dir.length(); dir.normalize();
  fx.streak(from.clone().addScaledVector(dir, len / 2), dir, { len, w: 0.07, color: '#ffe08a', life: 0.07, y: (from.y + to.y) / 2, grow: 0.001, vertical: true });
  fx.burst(from, 4, { speed: [1, 3], life: [0.04, 0.09], s: [0.5, 0.15], c0: PAL.fire.core, c1: PAL.fire.mid });
  fx.burst(to, 3, { speed: [2, 4], life: [0.08, 0.15], s: [0.2, 0.05], c0: PAL.fire.core, c1: PAL.fire.mid, g: -8 });
  fx.light(from, '#ffc070', 12, 0.06);
  const atk = u.owner ? 1 + (u.owner.base.atk - 1) * 0.5 : 1;
  hurt(best, (manned ? 13 : 9) * atk, { raw: true, src: u, quiet: Math.random() < 0.6 });
}

// ───────────── 공성 탱크 (준비 능력 + 증강) ─────────────
export function makeSiege(pos, hp, label, o) {
  const t = siegeTankModel();
  t.group.rotation.y = Math.PI;
  const u = structure('siege', flat(pos), hp, t.group, label);
  u.m.radius = 1.2; u.m.height = 1.6;
  u.hitbox.scale.set(1.2, 1.6, 1.2);
  u.turret = t.turret; u.barrel = t.barrel; u.muzzle = t.muzzle;
  u.o = o; u.atkT = 1; u.temp = !!o.owner;
  if (o.owner) {
    fx.sprite('groundslam', V(pos.x, 0, pos.z), { size: 4, dur: 1.0, from: 20, anchor: 0.2 });
    u.onDeath = () => { fx.sprite('explosion', V(u.pos.x, 0, u.pos.z), { size: 4.5, dur: 1.3, anchor: 0.15 }); fx.after(0.4, () => removeUnit(u)); };
  }
  return u;
}
export function updateSiege(u, dt) {
  const o = u.o;
  u.atkT -= dt;
  let best = null, bd = Infinity;
  for (const e of G.units) {
    if (!e.alive || e.team === u.team || e.targetable === false) continue;
    const d = Math.hypot(e.pos.x - u.pos.x, e.pos.z - u.pos.z);
    if (d > o.range || d < o.minRange) continue;
    const score = d - (e.def && e.def.tier >= 3 ? 4 : 0);
    if (score < bd) { bd = score; best = e; }
  }
  if (u.barrel) u.barrel.position.x += (0.35 - u.barrel.position.x) * Math.min(1, dt * 6);
  if (!best) return;
  const dx = best.pos.x - u.pos.x, dz = best.pos.z - u.pos.z;
  const want = Math.atan2(-dz, dx) - Math.PI;
  let diff = ((want - u.turret.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  u.turret.rotation.y += diff * Math.min(1, dt * 4);
  if (u.atkT > 0 || Math.abs(diff) > 0.25) return;
  u.atkT = o.cd;
  const from = V(); u.muzzle.getWorldPosition(from);
  const goal = V(best.pos.x, 0, best.pos.z);
  u.barrel.position.x = 0.0;
  fx.burst(from, 24, { speed: [2, 6], life: [0.08, 0.25], s: [1.0, 0.3], c0: PAL.fire.core, c1: PAL.fire.mid });
  fx.smoke.spawn(from.x, from.y, from.z, 0, 1, 0, 1.2, 1.0, 2.5, PAL.dust.smoke, PAL.dust.smoke, 0, 1, 0.6);
  fx.light(from, '#ffc070', 50, 0.15);
  fx.shake += 0.15;
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffd080' }));
  shootArc(from, goal, Math.max(0.5, from.distanceTo(goal) / 16), 3.5, {
    mesh: shell,
    onStep: (s) => fx.add.spawn(s.x, s.y, s.z, 0, 0, 0, 0.3, 0.6, 0.15, PAL.fire.core, PAL.fire.mid),
    onHit: (q) => {
      fx.explosion(q, 0.7);
      fx.sprite('explosion', q, { size: o.splash * 1.6, dur: 1.2, anchor: 0.15 });
      fx.decal(q, o.splash * 0.6, '#1a120c', 8, 0.7);
      fx.shake += 0.3;
      radial(u, q, o.splash, (e, d) => hurt(e, o.dmg, { kb: d.multiplyScalar(6), raw: true, src: u }));
    },
  });
}

// ───────────── 소환술 ─────────────
function summon(h, p) {
  const lv = 1 + Math.min(2, G.augPicks || 0);
  const kind = lv === 1 ? 'wolfdog' : lv === 2 ? 'toad' : 'fox';
  const d = SUMMONS[kind];
  play(h, 'seal');
  dmgText(headPos(h, 0.7), `소환술 ${lv}단계!`, '#ffb060', true);
  for (let i = 0; i < d.count; i++) {
    const a = (i / d.count) * Math.PI * 2;
    const q = flat(p).add(d.count > 1 ? V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(1.2) : V());
    fx.after(0.3 + i * 0.15, () => {
      fx.sprite('poof', V(q.x, 0, q.z), { size: 2.5 * (d.size || 1), dur: 0.8, color: '#ffe0c0', anchor: 0.2 });
      fx.burst(V(q.x, 0.8, q.z), 30, { speed: [1, 4], up: 0.5, life: [0.6, 1.1], s: [0.8, 1.8], c0: PAL.dust.smoke, c1: PAL.dust.smoke, smoke: true, a0: 0.8 });
      const m = buildModel(kind);
      const mul = 1 + 0.08 * (G.wave - 1);
      const u = baseUnit(m, 'S', 'summon', q.x, q.z, { def: d, hp: d.hp * mul, maxHp: d.hp * mul, dmgMul: mul, speed: d.speed, owner: h });
      u.scale = u.scaleT = d.size || 1;
      u.face = u.faceT = -Math.PI / 2;
      addLabel(u, d.name, 'hero summon');
    });
  }
}
export function updateSummon(u, dt) {
  const d = u.def;
  if (u.status.stun > 0 || u.busy > 0) return false;
  u.thinkT = (u.thinkT || 0) - dt;
  if (u.thinkT <= 0) { u.thinkT = 0.3; u.target = nearestFoe(u, d.breath ? 10 : 8); }
  const t = u.target && u.target.alive ? u.target : null;
  const sp = u.speed * slowMul(u);
  if (!t) {
    const o = u.owner;
    if (o && o.alive && u.pos.distanceTo(o.pos) > 3.5) return steer(u, o.pos, dt, sp, 2.5);
    return false;
  }
  const reach = d.range + t.m.radius * t.scale * 0.5;
  const dist = Math.hypot(t.pos.x - u.pos.x, t.pos.z - u.pos.z);
  if (dist > reach) return steer(u, t.pos, dt, sp, reach - 0.1);
  faceTo(u, t.pos);
  if (u.atkT > 0) return false;
  u.atkT = d.atkCd * R(0.9, 1.1);
  summonAttack(u, t);
  return false;
}
function summonAttack(u, t) {
  const d = u.def;
  if (u.kind === 'wolfdog') {
    play(u, 'attack');
    u.busy = 0.35;
    fx.after(0.2, () => { if (!t.alive || !u.alive) return; slash(V(t.pos.x, 0.7, t.pos.z), u, PAL.blood); hurt(t, d.dmg, { src: u, bleed: 2 }); });
  } else if (u.kind === 'toad') {
    play(u, 'attack');
    u.busy = 0.9;
    fx.after(0.48, () => {
      if (!u.alive) return;
      const fwd = V(Math.sin(u.face), 0, Math.cos(u.face));
      const q = flat(u.pos).add(fwd.multiplyScalar(1.6 * u.scale));
      fx.sprite('hammer', q, { size: 3.4, dur: 0.7, anchor: 0.2 });
      fx.sprite('groundslam', q, { size: 3.4, dur: 1.0, from: 18, anchor: 0.2 });
      fx.shake += 0.25;
      radial(u, q, 2.2, (o, dd) => hurt(o, d.dmg, { src: u, kb: dd.multiplyScalar(6), stun: 0.6 }));
    });
  } else if (u.kind === 'fox') {
    play(u, 'breath');
    u.busy = 1.2;
    const goal = flat(t.pos);
    let tick = 0;
    fx.after(0.3, () => fx.task(0.8, (dt) => {
      if (!u.alive) return;
      const mp = anchor(u);
      const aim = goal.clone().setY(0.5).sub(mp).normalize();
      for (let k = 0; k < 14; k++) {
        const dd = aim.clone().applyAxisAngle(V(0, 1, 0), R(-0.3, 0.3)).normalize();
        const s = R(9, 13);
        fx.add.spawn(mp.x, mp.y, mp.z, dd.x * s, dd.y * s, dd.z * s, R(0.4, 0.7), 0.3, 1.6, PAL.fire.core, PAL.fire.end, 1.6, 0.7, 0.4);
      }
      tick -= dt;
      if (tick <= 0) { tick = 0.2; const fwd = goal.clone().sub(flat(u.pos)).normalize(); radial(u, u.pos, d.range + 1, (o, dir) => { if (dir.dot(fwd) > 0.8) hurt(o, d.dmg * 0.35, { src: u, burn: 3, quiet: Math.random() < 0.6 }); }); }
    }, () => fx.sprite('explosion', goal, { size: 3, dur: 1.0, anchor: 0.15 })));
  }
}

// ───────────── 화면 섬광 ─────────────
let flashEl = null;
function flashScreen(a, color = '#ffffff') {
  if (!flashEl) {
    flashEl = document.createElement('div');
    flashEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;opacity:0;transition:opacity .35s ease-out';
    document.body.appendChild(flashEl);
  }
  flashEl.style.background = color;
  flashEl.style.transition = 'none';
  flashEl.style.opacity = a;
  void flashEl.offsetWidth;
  flashEl.style.transition = 'opacity .45s ease-out';
  flashEl.style.opacity = 0;
}

// ───────────── 새 실시간 스킬 ─────────────
export function installSkills() {
  Object.assign(CAST, {
    // 용인: 전방 좁고 긴 범위를 갈라버림
    claw(h, p) {
      const P = palOf(h);
      h.busy = 0.5; h.lock = 0.35;
      faceTo(h, p);
      play(h, 'rend');
      const dir = flat(p).sub(flat(h.pos)); if (dir.lengthSq() < 1e-4) dir.set(-1, 0, 0); dir.normalize();
      const L = SK.claw.range, W = SK.claw.w;
      const yaw = Math.atan2(-dir.z, dir.x);
      fx.after(0.2, () => {
        if (!h.alive) return;
        const o0 = flat(h.pos);
        // 세 줄 발톱 궤적이 전방으로 쭉 뻗음 → 맞은 적 잠깐 멈췄다 한꺼번에 피해
        const side = V(-dir.z, 0, dir.x);
        const cc = h.team === 'U' ? '#7dffb0' : '#ffd0a0';
        for (let k = -1; k <= 1; k++) fx.after((k + 1) * 0.03, () => {
          const m = o0.clone().addScaledVector(dir, L / 2 + 0.3).addScaledVector(side, k * 0.38);
          fx.streak(m, dir, { len: L + 0.6, w: 0.32, color: '#ffffff', life: 0.3, y: 0.8, grow: 0.06 });
          fx.streak(m, dir, { len: L + 1.2, w: 0.8, color: cc, life: 0.22, y: 0.8, grow: 0.06 });
        });
        fx.sprite('slash', o0.clone().addScaledVector(dir, L * 0.6), { size: 2.6, dur: 0.35, from: 16, to: 44, ground: true, rot: yaw + Math.PI / 2, color: cc });
        fx.shake += 0.2;
        const hits = [];
        for (const o of G.units) {
          if (!o.alive || o.team === h.team || o.targetable === false) continue;
          const v = flat(o.pos).sub(o0);
          const along = v.dot(dir);
          const perp = Math.abs(v.x * dir.z - v.z * dir.x);
          if (along > -0.5 && along < L + 0.5 && perp < W / 2 + o.m.radius * 0.5) hits.push(o);
        }
        if (hits.length) G.slowmo = 0.05;
        for (const o of hits) { hitstop(o, 0.18); fx.cross(V(o.pos.x, 0, o.pos.z), { size: 1.6 * o.scale, color: cc, life: 0.25, y: o.yOff + 0.9 * o.scale, n: 3, tilt: 0.5 }); }
        fx.after(0.18, () => { for (const o of hits) if (o.alive) { hurt(o, 48, { src: h, bleed: 3, burn: 1, kb: dir.clone().multiplyScalar(2.5) }); fx.burst(V(o.pos.x, 0.9, o.pos.z), 8, { speed: [3, 6], life: [0.15, 0.3], s: [0.25, 0.05], c0: P.core, c1: P.mid, g: -8 }); } });
      });
    },
    // 블레이즈 스텝: 5초간 지나간 자리에 불길
    blazestep(h) {
      h.blazeT = 5; h.blazeLast = null;
      play(h, 'blaze');
      const P = palOf(h);
      fx.ring(h.pos, { r0: 0.4, r1: 2.5, life: 0.4, color: h.team === 'U' ? '#6dffb0' : '#ff9a4a', torus: true });
      fx.sprite('explosion', V(h.pos.x, 0, h.pos.z), { size: 2.6, dur: 0.9, from: 20, anchor: 0.12, color: h.team === 'U' ? '#9dffcf' : '#ffffff' });
      fx.burst(V(h.pos.x, 0.5, h.pos.z), 30, { speed: [1, 4], up: 0.6, life: [0.4, 0.8], s: [0.4, 1.0], c0: P.core, c1: P.end, g: 2 });
      dmgText(headPos(h, 0.6), '블레이즈 스텝!', '#ff9a4a', true);
    },
    // 섬광탄: 맞은 적 3초 기절
    flashbang(h, p) {
      h.busy = 0.5;
      faceTo(h, p);
      play(h, 'shoot');
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.28, 8), new THREE.MeshStandardMaterial({ color: '#cfd3dc', metalness: 0.6, roughness: 0.3, emissive: '#808080', emissiveIntensity: 0.4 }));
      const r = SK.flashbang.r;
      shootArc(anchor(h), flat(p), 0.7, 2.6, {
        mesh: can,
        onStep: (s) => fx.add.spawn(s.x, s.y, s.z, 0, 0, 0, 0.2, 0.25, 0.05, new THREE.Color('#ffffff'), new THREE.Color('#9ab0ff')),
        onHit: (q) => {
          fx.light(V(q.x, 2, q.z), '#ffffff', 220, 0.35);
          fx.ring(q, { r0: 0.3, r1: r * 1.3, life: 0.4, color: '#ffffff', torus: true });
          fx.sprite('poof', V(q.x, 0, q.z), { size: 4, dur: 0.8, color: '#ffffff', anchor: 0.2 });
          fx.burst(V(q.x, 0.6, q.z), 40, { speed: [4, 10], life: [0.1, 0.35], s: [0.5, 0.1], c0: new THREE.Color('#ffffff'), c1: new THREE.Color('#c0d0ff'), g: -4 });
          flashScreen(0.45);
          radial(h, q, r, (o) => { hurt(o, 20, { src: h, stun: 3 }); dmgText(headPos(o, 0.5), '기절', '#fff27a'); });
        },
      });
    },
    // 깨물어 부수기: 출혈 + 뼈 부러뜨려 둔화
    bite(h) {
      const t = nearestFoe(h, SK.bite.r);
      h.busy = 0.5; h.lock = 0.3;
      play(h, 'bite');
      if (!t) return;
      faceTo(h, t.pos);
      fx.after(0.22, () => {
        if (!t.alive || !h.alive) return;
        // 물어뜯음: 위아래 이빨 자국 → 멈췄다가 우두둑
        const y = t.yOff + 0.9 * t.scale;
        fx.cross(V(t.pos.x, 0, t.pos.z), { size: 1.5 * t.scale, color: '#ffd8d8', life: 0.28, y: y + 0.25, n: 1, tilt: 0, w: 0.22 });
        fx.cross(V(t.pos.x, 0, t.pos.z), { size: 1.5 * t.scale, color: '#ffd8d8', life: 0.28, y: y - 0.25, n: 1, tilt: 0, w: 0.22 });
        hitstop(t, 0.22); hitstop(h, 0.12);
        G.slowmo = 0.05;
        fx.after(0.22, () => {
          if (!t.alive) return;
          fx.cross(V(t.pos.x, 0, t.pos.z), { size: 2.2 * t.scale, color: '#ff6070', life: 0.25, y, n: 2, w: 0.3 });
          fx.sprite('smash', V(t.pos.x, 0.4, t.pos.z), { size: 2, dur: 0.4, from: 8, color: '#ffb0b0' });
          fx.burst(V(t.pos.x, y, t.pos.z), 16, { speed: [2, 5], life: [0.3, 0.6], s: [0.25, 0.08], c0: PAL.blood.core, c1: PAL.blood.mid, g: -10 });
          fx.shake += 0.25;
          hurt(t, 55, { src: h, bleed: 6, slow: 5 });
          if (t.alive) dmgText(headPos(t, 0.8), '뼈 부러짐!', '#ff8a9a');
        });
      });
    },
    // 전장함성: 쓸 때마다 아군 공격력·속도 중첩
    warcry(h) {
      h.busy = 0.25;
      G.warStacks = Math.min(30, (G.warStacks || 0) + 1);
      play(h, 'flex', 2);
      fx.ring(h.pos, { r0: 0.6, r1: SK.warcry.r * 0.5, life: 0.5, color: '#ffd23a', torus: true, y: 1.0 });
      fx.sprite('charge', V(h.pos.x, 0, h.pos.z), { size: 3.5, dur: 0.6, color: '#ffd23a', anchor: 0.12 });
      for (const o of G.heroes) if (o.alive && o.team === h.team && o.pos.distanceTo(h.pos) < 30) fx.add.spawn(o.pos.x, 1.6 * o.scale, o.pos.z, 0, 2, 0, 0.6, 0.6, 0.15, new THREE.Color('#fff2a0'), new THREE.Color('#ffb020'));
      fx.shake += 0.08;
      dmgText(headPos(h, 0.6), `함성 ×${G.warStacks}`, '#ffd23a', G.warStacks % 5 === 0);
    },
  });
}
