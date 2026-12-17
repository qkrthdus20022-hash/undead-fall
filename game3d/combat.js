// 언데드 폴 - 유닛, 전투, 스킬, AI, 구조물, 증강
import { THREE, V, flat, R, PAL, scene, fx, labelsEl, toScreen, PORTAL, BASE_X, GATE_HALF, GEO } from './core.js';
import { buildModel, setUndead, setFlash, makeGhost, G as GLOW, M, siegeTankModel } from './models.js';
import { animate, getClip } from './anim.js';
import { HEROES, MONSTERS, RULES, heroStats, SK, PREP, ELEMENTS, waveHpMul, liveSkills } from './data.js';
import { updatePrep, updateSummon, prepTick, makeSiege, updateSiege, updateBunker } from './prep.js';

// 공유 게임 상태 (main.js가 단계 전환을 담당)
export const G = {
  units: [], time: 0, wave: 0, waveT: 0, phase: 'select', aug: {}, leaks: 0, baseHp: RULES.baseHp,
  player: null, heroes: [], core: null, gate: null, onEvent: () => {}, warStacks: 0, augPicks: 0,
};
const evt = (type, data) => G.onEvent(type, data);

// ───────────── 유닛 ─────────────
const hitGeo = new THREE.CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0);
const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
export const hitboxes = [];

export function baseUnit(m, team, role, x, z, extra) {
  scene.add(m.root);
  const u = {
    kind: m.kind, team, role, m, pos: V(x, 0, z), face: team === 'S' ? -Math.PI / 2 : Math.PI / 2, faceT: 0, vel: V(), vy: 0, yOff: 0,
    alive: true, atkT: R(0, 1), walk: 0, busy: 0, lock: 0, flash: 0, status: {}, cds: {}, scale: 1, scaleT: 1, squash: 1,
    dmgDealt: 0, kills: 0, clip: null, ...extra,
  };
  u.faceT = u.face;
  const hb = new THREE.Mesh(hitGeo, hitMat);
  hb.scale.set(m.radius * 1.15, m.height, m.radius * 1.15);
  hb.userData.unit = u;
  m.root.add(hb);
  u.hitbox = hb;
  hitboxes.push(hb);
  m.root.position.copy(u.pos);
  G.units.push(u);
  return u;
}
export function addLabel(u, text, cls) {
  const el = document.createElement('div');
  el.className = 'lbl ' + cls;
  el.innerHTML = `<b>${text}</b><i><s></s></i>`;
  labelsEl.appendChild(el);
  u.label = el; u.labelName = el.querySelector('b'); u.labelBar = el.querySelector('s');
}
export function removeUnit(u) {
  scene.remove(u.m.root);
  const i = G.units.indexOf(u); if (i >= 0) G.units.splice(i, 1);
  const j = hitboxes.indexOf(u.hitbox); if (j >= 0) hitboxes.splice(j, 1);
  if (u.label) u.label.remove();
}

export function makeHero(def, isPlayer, element) {
  const m = buildModel(def.id);
  const h = baseUnit(m, 'S', 'hero', def.home[0], def.home[1], {
    def, isPlayer, element: def.id === 'ninja' ? element || 'fire' : null, home: V(def.home[0], 0, def.home[1]),
    base: heroStats(def), growth: 1, undeadMul: 1, respawnT: 0, preps: {},
  });
  h.maxHp = h.base.maxHp; h.hp = h.maxHp;
  addLabel(h, (isPlayer ? '▶ ' : '') + heroName(h), isPlayer ? 'hero me' : 'hero');
  return h;
}
export function heroName(h) {
  let n = h.def.name;
  if (h.element) n += ' · ' + ELEMENTS[h.element].name;
  return (h.team === 'U' ? '언데드 ' : '') + n;
}
export function makeMonster(kind, wave, pos) {
  const d = MONSTERS[kind];
  const m = buildModel(kind);
  const mul = waveHpMul(wave);
  const u = baseUnit(m, 'U', 'monster', pos.x, pos.z, { def: d, hp: d.hp * mul, maxHp: d.hp * mul, dmgMul: 1 + (wave - 1) * 0.06, speed: d.speed * R(0.9, 1.1), age: 0 });
  u.scale = u.scaleT = d.size || 1;
  if (d.tier >= 3) addLabel(u, `${d.tier}급 ${d.name}`, 'enemy');
  else addLabel(u, '', 'enemy small');
  return u;
}

// 능력치 (증강·성장·언데드 보정 포함)
export function atkMul(u) {
  if (u.role !== 'hero') return u.dmgMul || 1;
  let m = u.base.atk * u.growth * u.undeadMul;
  if (u.team === 'S' && G.aug.human && u.def.type === 'human') m *= 1 + 0.2 * G.aug.human;
  if (u.crown) m *= 2;
  if (u.lastStand && u.team === 'S') m *= 1.5;
  if (u.limitBreak > 0) m *= 1.6;
  if (u.team === 'S') { m *= 1 + 0.02 * G.warStacks; if (u.riding) m *= 2; }
  return m;
}
function speedOf(u) {
  if (u.role !== 'hero') return u.speed;
  let s = u.base.speed * (u.team === 'U' ? 1.05 : 1);
  if (u.team === 'S' && G.aug.beastly && u.def.type === 'beast') s *= 1 + 0.2 * G.aug.beastly;
  if (u.scaleT > 1) s *= 0.75;
  if (u.limitBreak > 0) s *= 1.3;
  if (u.team === 'S') s *= 1 + 0.015 * G.warStacks;
  if (u.rushT > 0) s *= 2.2;
  if (u.blazeT > 0) s *= 1.3;
  if (u.carrying) s *= 2;
  return s;
}
export function refreshMaxHp(h) {
  let hp = h.base.maxHp * h.growth * h.undeadMul;
  if (h.team === 'S' && G.aug.human && h.def.type === 'human') hp *= 1 + 0.2 * G.aug.human;
  if (h.lastStand && h.team === 'S') hp *= 2.2;
  const r = h.hp / (h.maxHp || hp);
  h.maxHp = hp; h.hp = Math.min(hp, hp * r);
}
const armorOf = (u) => (u.role === 'hero' ? u.base.armor + (u.scaleT > 1 ? 0.15 : 0) : u.def.armor || 0);

// ───────────── 전투 유틸 ─────────────
export const foes = (u) => G.units.filter((o) => o.alive && o.team !== u.team && o.targetable !== false);
export function nearestFoe(u, range, from = u.pos) {
  let best = null, bd = range * range;
  for (const o of G.units) {
    if (!o.alive || o.team === u.team || o.targetable === false) continue;
    const r = o.m.radius * (o.role === 'structure' ? 1 : 0.5);
    const d = (o.pos.x - from.x) ** 2 + (o.pos.z - from.z) ** 2 - r * r;
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}
export function radial(src, center, radius, fn) {
  for (const o of G.units) {
    if (!o.alive || o.team === src.team || o.targetable === false) continue;
    const dx = o.pos.x - center.x, dz = o.pos.z - center.z, d = Math.hypot(dx, dz);
    if (d < radius + o.m.radius * 0.4) fn(o, V(dx / (d || 1), 0, dz / (d || 1)), d);
  }
}
export function faceTo(u, p) { u.faceT = Math.atan2(p.x - u.pos.x, p.z - u.pos.z); }
export const headPos = (u, up = 0.15) => V(u.pos.x, u.yOff + u.m.height * u.scale + up, u.pos.z);
export function atkOf(u) { return atkMul(u); }
export function anchor(u) { const p = V(); (u.m.parts.mouth || u.m.upper).getWorldPosition(p); return p; }
export function palOf(h) {
  if (h.team === 'U') return PAL.undead;
  if (h.element) return PAL[ELEMENTS[h.element].pal];
  return PAL.fire;
}
export function play(u, name, speed = 1) {
  const c = getClip(u.kind, name);
  if (!c) return 0;
  u.clip = { c, t: 0, speed, name };
  return c.dur / speed;
}

const dmgPool = [];
export function dmgText(p, text, color, big) {
  const el = document.createElement('div');
  el.className = 'dmg' + (big ? ' big' : '');
  el.textContent = text;
  el.style.color = color;
  labelsEl.appendChild(el);
  dmgPool.push({ el, p: p.clone(), t: 0, vx: R(-0.6, 0.6) });
}

export function hurt(t, dmg, o = {}) {
  if (!t.alive || (o.src && o.src.team === t.team)) return;
  if (t.invuln > 0) return;
  // 벙커 안의 사령관: 피해는 벙커가 받음
  if (t.inBunker && t.bunker && t.bunker.alive) t = t.bunker;
  const src = o.src;
  if (src && !o.raw) dmg *= atkMul(src);
  dmg *= 1 - armorOf(t);
  if (t.crown) dmg *= 0.7;
  if (t.lastStand && t.team === 'S') dmg *= 0.6;
  dmg = Math.max(1, Math.round(dmg * R(0.9, 1.1)));
  t.hp -= dmg;
  t.flash = Math.max(t.flash || 0, o.quiet ? 0.2 : 0.55);
  if (src) { src.dmgDealt += dmg; t.lastHitBy = src; }
  const kbRes = t.role === 'structure' ? 0 : t.def && t.def.boss ? 0.2 : t.scaleT > 1 ? 0.4 : 1;
  if (o.kb && kbRes > 0) {
    const kb = o.kb.clone().multiplyScalar(kbRes * (src && src.team === 'S' && G.aug.beastly && src.def.type === 'beast' ? 1 + 0.3 * G.aug.beastly : 1));
    t.vel.add(kb);
    const k = kb.length();
    if (k > 4.5 && t.yOff <= 0.01 && t.role === 'monster') t.vy = Math.min(8, k * 0.8);
  }
  for (const k of ['stun', 'burn', 'bleed', 'slow']) if (o[k]) t.status[k] = Math.max(t.status[k] || 0, o[k] * (t.def && t.def.boss && k === 'stun' ? 0.3 : 1));
  if (o.burn && G.aug.embers && Math.random() < 0.25 * G.aug.embers && embers.length < 25) emberZone(V(t.pos.x, 0, t.pos.z), src);
  if (t.role !== 'structure' && (!t.clip || t.clip.name === 'hit') && t.busy <= 0) play(t, 'hit');
  const toHero = t.team === 'S' && t.role !== 'monster';
  if (!o.quiet) dmgText(headPos(t, 0.4), dmg, toHero ? '#ff6060' : o.burn ? '#ffb347' : o.bleed ? '#ff8a9a' : '#ffffff', dmg >= 60);
  if (t.hp <= 0) kill(t, src);
}
// 아군 태우기 해제 (beast = 태운 야수)
export function dismount(beast) {
  const r = beast.carrying;
  if (!r) return;
  beast.carrying = null; r.riding = null; r.yOff = 0;
  r.pos.copy(beast.pos).add(V(0, 0, 1.2));
  fx.sprite('poof', V(r.pos.x, 0, r.pos.z), { size: 1.8, dur: 0.6 });
}
export function heal(t, amt) {
  if (!t.alive) return;
  t.hp = Math.min(t.maxHp, t.hp + amt);
}
function kill(t, src) {
  t.alive = false;
  t.hp = 0;
  t.deadT = 0;
  if (src) src.kills++;
  play(t, 'die', R(0.9, 1.2));
  const p = V(t.pos.x, 0.8, t.pos.z);
  const P = t.team === 'U' ? PAL.soul : PAL.fire;
  fx.burst(p, 26, { speed: [1, 3], up: 1.2, life: [0.7, 1.4], s: [0.4, 1.1], c0: P.core, c1: P.end, g: 2.5 });
  if (t.role === 'hero') {
    // 생존자 부활은 웨이브당 1회. 두 번째로 쓰러지면 웨이브가 끝날 때까지 대기
    if (t.team === 'S') { t.deaths = (t.deaths || 0) + 1; t.respawnT = t.deaths >= 2 ? Infinity : RULES.heroRespawn; }
    else t.respawnT = RULES.undeadRespawn;
    t.inBunker = false;
    if (t.riding) dismount(t.riding);
    if (t.carrying) dismount(t);
    evt('heroDown', t);
  }
  if (t.role === 'monster' && t.def.tier >= 3) fx.sprite('poof', V(t.pos.x, 0, t.pos.z), { size: 2.2 * t.scale, dur: 0.8, color: '#9dffcf' });
  if (t.role === 'structure') evt('structureDown', t);
  if (t.onDeath) t.onDeath();
}

// ───────────── 투사체 ─────────────
const projectiles = [];
const shurikenGeo = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? 0.08 : 0.32; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  return new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false }).rotateX(Math.PI / 2);
})();
const shurikenMat = new THREE.MeshStandardMaterial({ color: '#d9dde8', metalness: 0.8, roughness: 0.25, emissive: '#6a6f88', emissiveIntensity: 0.5, flatShading: true });
export function shootArc(from, to, dur, arc, { onStep, onHit, mesh }) {
  if (mesh) scene.add(mesh);
  projectiles.push({ type: 'arc', from: from.clone(), to: to.clone(), dur, arc, t: 0, onStep, onHit, mesh, pos: from.clone(), prev: from.clone() });
}
function shootLine(src, from, dir, speed, range, hitR, { onStep, onEnemy, onEnd, mesh, spin }) {
  if (mesh) { mesh.position.copy(from); scene.add(mesh); }
  projectiles.push({ type: 'line', src, pos: from.clone(), vel: dir.clone().setY(0).normalize().multiplyScalar(speed), left: range, hitR, hit: new Set(), onStep, onEnemy, onEnd, mesh, spin });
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
      for (const o of G.units) {
        if (!o.alive || o.team === p.src.team || p.hit.has(o) || o.targetable === false) continue;
        if (Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < p.hitR + o.m.radius * 0.6) {
          p.hit.add(o);
          if (p.onEnemy && p.onEnemy(o, p) === 'stop') { p.left = 0; break; }
        }
      }
      if (p.left <= 0) { done = true; p.onEnd && p.onEnd(p.pos); }
    }
    if (done) { if (p.mesh) scene.remove(p.mesh); projectiles.splice(i, 1); }
  }
}
export function clearProjectiles() { for (const p of projectiles) if (p.mesh) scene.remove(p.mesh); projectiles.length = 0; }

// ───────────── 지속 구역 (불길, 잔불, 모래늪) ─────────────
const embers = [];
export function zone(center, { r = 1, dur = 5, tick = 0.5, dmg = 6, src, P = PAL.fire, burn = 0, slow = 0, density = 0.7, list }) {
  const z = { center: center.clone(), alive: true };
  if (list) list.push(z);
  let tk = 0;
  fx.glowDecal(center, r * 0.85, P.mid, dur, 0.12);
  fx.task(dur, (dt, t) => {
    const fade = Math.min(1, (dur - t) * 2);
    if (Math.random() < density * fade) fx.add.spawn(center.x + R(-r, r) * 0.7, 0.1, center.z + R(-r, r) * 0.7, 0, R(1, 2.8), 0, R(0.4, 0.8), R(0.4, 0.8), 0.15, P.core, P.end, 1, 1);
    tk -= dt;
    if (tk <= 0 && src) { tk = tick; radial(src, center, r, (o) => hurt(o, dmg, { src, burn, slow, quiet: true, raw: false })); }
  }, () => { z.alive = false; if (list) list.splice(list.indexOf(z), 1); });
}
export function emberZone(p, src) { if (src) zone(p, { r: 0.8, dur: 3, dmg: 3, src, burn: 1, density: 0.4, list: embers }); }

// ───────────── 기본 공격 ─────────────
// 근접 타격: 선명한 칼자국 한 줄 + 짧은 불꽃
export function slash(p, u, P) {
  fx.cross(p, { size: 1.6, color: P.core, life: 0.2, y: p.y, n: 1, tilt: (Math.random() < 0.5 ? 1 : -1) * R(0.1, 0.6), w: 0.22 });
  fx.cross(p, { size: 1.9, color: P.mid, life: 0.16, y: p.y, n: 1, tilt: R(-0.6, 0.6), w: 0.5 });
  for (let k = 0; k < 5; k++) fx.add.spawn(p.x, p.y, p.z, R(-5, 5), R(1, 5), R(-5, 5), 0.18, 0.22, 0.04, P.core, P.mid, -14, 2);
}
// 히트스톱: 맞은 순간 잠깐 멈춤 (멈춘 동안 하얗게 번쩍이고 미세하게 떨림)
export function hitstop(u, dur) {
  if (!u || !u.alive || u.role === 'structure') return;
  u.freeze = Math.max(u.freeze || 0, dur);
  u.flash = Math.max(u.flash || 0, 0.3);
}
function fireBolt(h, t, dmg = 16) {
  const P = palOf(h);
  const from = anchor(h);
  shootArc(from, V(t.pos.x, 0.8, t.pos.z), Math.max(0.15, from.distanceTo(t.pos) / 16), 0.6, {
    onStep: (p) => { for (let k = 0; k < 5; k++) fx.add.spawn(p.x, p.y, p.z, R(-1, 1), R(0, 1.5), R(-1, 1), R(0.2, 0.4), 0.8, 0.2, P.core, P.end, 1, 1); },
    onHit: (p) => { fx.explosion(p, 0.3, P); if (t.alive) hurt(t, dmg, { burn: 2, src: h }); },
  });
}
function throwShuriken(h, dir, dmg, ghost, from) {
  const mesh = new THREE.Mesh(shurikenGeo, ghost ? new THREE.MeshBasicMaterial({ color: '#8a5cff', transparent: true, opacity: 0.8 }) : shurikenMat);
  const start = from || anchor(h);
  start.y = Math.max(start.y, 0.9);
  shootLine(h, start, dir, 20, 12, 0.35, {
    mesh, spin: true,
    onStep: (p) => { if (Math.random() < 0.7) fx.add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.18, 0.25, 0.05, ghost ? PAL.shadow.core : PAL.fire.core, ghost ? PAL.shadow.mid : PAL.water.mid); },
    onEnemy: (o, pr) => {
      fx.burst(pr.pos, 8, { speed: [2, 5], life: [0.1, 0.25], s: [0.25, 0.05], c0: PAL.fire.core, c1: PAL.water.mid, g: -8 });
      hurt(o, dmg, { src: h, bleed: ghost ? 0 : 1 });
      return 'stop';
    },
  });
}
export function basicAttack(h, t) {
  const P = palOf(h);
  faceTo(h, t.pos);
  const dist = Math.hypot(t.pos.x - h.pos.x, t.pos.z - h.pos.z) - t.m.radius * 0.5;
  switch (h.kind) {
    case 'wyrm':
    case 'dragon':
      if (dist < 2.8 || h.form === 'kin') {
        play(h, 'claw');
        fx.after(0.22, () => { if (!t.alive) return; slash(V(t.pos.x, 1.0, t.pos.z), h, P); fx.sprite('slash', V(t.pos.x, 0.2, t.pos.z), { size: 1.8, dur: 0.45, from: 16, to: 40, color: h.team === 'U' ? '#7dffb0' : '#ffffff' }); hurt(t, 22, { burn: 2, kb: flat(t.pos).sub(flat(h.pos)).setLength(3), src: h }); hitstop(t, 0.08); hitstop(h, 0.05); });
      } else { play(h, 'spit'); fx.after(0.19, () => t.alive && fireBolt(h, t, 18)); }
      break;
    case 'commander':
      play(h, 'shoot');
      for (let n = 0; n < 3; n++) fx.after(0.03 + n * 0.09, () => {
        if (!t.alive || !h.alive) return;
        const a = anchor(h), b = V(t.pos.x + R(-0.2, 0.2), 0.7, t.pos.z + R(-0.2, 0.2));
        for (let k = 0; k <= 10; k++) { const p = a.clone().lerp(b, k / 10); fx.add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.09, 0.22, 0.12, P.core, P.mid); }
        fx.burst(a, 6, { speed: [1, 3], life: [0.05, 0.12], s: [0.6, 0.2], c0: P.core, c1: P.mid });
        fx.burst(b, 6, { speed: [2, 5], life: [0.15, 0.3], s: [0.2, 0.05], c0: P.core, c1: P.mid, g: -10 });
        hurt(t, 8, { src: h, quiet: n > 0 });
      });
      break;
    case 'giant':
      play(h, 'punch');
      fx.after(0.33, () => {
        if (!t.alive || !h.alive) return;
        const dir = flat(t.pos).sub(flat(h.pos)).normalize();
        fx.burst(V(t.pos.x, 0.3, t.pos.z), 14, { speed: [1, 3], life: [0.5, 0.9], s: [0.6, 1.6], c0: PAL.dust.smoke, c1: PAL.dust.smoke, smoke: true, a0: 0.7 });
        fx.ring(t.pos, { r0: 0.2, r1: 1.4, life: 0.3, color: '#ffe6b0' });
        fx.sprite('smash', V(t.pos.x, 0.3, t.pos.z), { size: 1.6, dur: 0.4, from: 8 });
        fx.shake += 0.08;
        hurt(t, 30, { kb: dir.multiplyScalar(5), src: h });
        hitstop(t, 0.12); hitstop(h, 0.07);
        radial(h, t.pos, 1.2, (o) => o !== t && hurt(o, 12, { src: h, quiet: true }));
      });
      break;
    case 'ninja':
      if (h.element === 'body') {
        play(h, 'throw');
        fx.after(0.15, () => { if (!t.alive) return; slash(V(t.pos.x, 0.9, t.pos.z), h, PAL.dust); hurt(t, 14, { src: h }); hitstop(t, 0.06); });
      } else { play(h, 'throw'); fx.after(0.16, () => t.alive && throwShuriken(h, flat(t.pos).sub(flat(h.pos)), 11, false)); }
      break;
    case 'beast':
      play(h, 'maul');
      fx.after(0.22, () => { if (!t.alive) return; slash(V(t.pos.x, 0.9, t.pos.z), h, PAL.blood); fx.sprite('slash', V(t.pos.x, 0.2, t.pos.z), { size: 1.6, dur: 0.4, from: 16, to: 40 }); hurt(t, 18, { bleed: 2.5, src: h }); hitstop(t, 0.07); hitstop(h, 0.04); });
      break;
  }
}

// 괴물 공격
const MON_HIT = { grunt: 0.26, ogre: 0.44, deathknight: 0.4, dullahan: 0.3, lich: 0.45, deathdragon: 0.5 };
function monsterAttack(u, t) {
  const d = u.def;
  faceTo(u, t.pos);
  play(u, u.kind === 'grunt' ? (Math.random() < 0.5 ? 'swipe' : 'swipe2') : 'attack');
  u.busy = 0.6;
  fx.after(MON_HIT[u.kind] || 0.3, () => {
    if (!u.alive || !t.alive) return;
    const dist = Math.hypot(t.pos.x - u.pos.x, t.pos.z - u.pos.z) - t.m.radius * 0.6;
    if (d.ranged) {
      const from = V(); (u.m.parts.flame || u.m.upper).getWorldPosition(from);
      shootArc(from, V(t.pos.x, 0.9, t.pos.z), 0.6, 1.2, {
        onStep: (s) => { for (let k = 0; k < 5; k++) fx.add.spawn(s.x, s.y, s.z, R(-1, 1), R(-1, 1), R(-1, 1), 0.35, 0.6, 0.1, PAL.undead.core, PAL.shadow.mid); },
        onHit: (q) => { fx.ring(q, { r0: 0.3, r1: 1.6, life: 0.4, color: '#b98cff' }); radial(u, q, 1.4, (o) => hurt(o, d.dmg, { src: u, slow: 1.5 })); },
      });
      return;
    }
    if (d.breath) {
      // 거대한 데스드래곤: 높은 곳의 입에서 목표 지점으로 내리꽂는 저주 화염
      const fwd = flat(t.pos).sub(flat(u.pos)).normalize();
      const goal = flat(t.pos);
      const sc = u.scale;
      let tick = 0;
      fx.task(1.0, (dt) => {
        if (!u.alive) return;
        const mp = anchor(u);
        const aim = goal.clone().sub(mp).normalize();
        for (let k = 0; k < 22; k++) { const dd = aim.clone().applyAxisAngle(V(0, 1, 0), R(-0.25, 0.25)).add(V(0, R(-0.08, 0.08), 0)).normalize(); const sp = R(14, 20); fx.add.spawn(mp.x, mp.y, mp.z, dd.x * sp, dd.y * sp, dd.z * sp, R(0.6, 0.9), 0.5 * sc, 2.4 * Math.sqrt(sc), PAL.undead.core, PAL.undead.end, 1, 0.8, 0.45); }
        fx.light(goal.clone().setY(1.5), PAL.undead.mid, 40, 0.12);
        tick -= dt;
        if (tick <= 0) { tick = 0.2; radial(u, u.pos, d.range + 1, (o, dir) => { if (dir.dot(fwd) > 0.8) hurt(o, d.dmg, { src: u, burn: 2, quiet: Math.random() < 0.6 }); }); }
      }, () => { fx.sprite('explosion', goal, { size: 5, dur: 1.4, color: '#7dffb0' }); fx.shake += 0.4; });
      return;
    }
    if (dist > d.range + 0.6) return;
    const dir = flat(t.pos).sub(flat(u.pos)).normalize();
    hurt(t, d.dmg, { src: u, kb: d.kb ? dir.clone().multiplyScalar(d.kb) : null, stun: d.stun, bleed: u.kind === 'dullahan' ? 3 : 0 });
    if (u.kind === 'ogre') { fx.ring(t.pos, { r0: 0.2, r1: 2, life: 0.35, color: '#ffe0a0' }); fx.shake += 0.08; }
    if (u.kind === 'deathknight') slash(V(t.pos.x, 1.1, t.pos.z), u, PAL.undead);
  });
}

// ───────────── 실시간 스킬 ─────────────
export function impact(h, p, r, dmg, kb, stun, s) {
  const q = V(p.x, 0.2, p.z);
  fx.shake += 0.9 * s;
  fx.light(V(p.x, 1.5, p.z), '#ffcf8a', 60 * s, 0.3);
  fx.ring(q, { r0: 0.5, r1: r * 1.4, life: 0.55, color: h.team === 'U' ? '#6dffb0' : '#ffe0a0', torus: true, y: 0.3 });
  fx.ring(q, { r0: 0.3, r1: r, life: 0.35, color: '#ffffff', opacity: 0.8 });
  fx.burst(q, 55 * s, { speed: [3, 8], up: 0.05, spread: 0.3, life: [0.7, 1.3], s: [0.9, 2.6], c0: PAL.dust.smoke, c1: PAL.dust.end, smoke: true, drag: 2.5, a0: 0.8 });
  fx.burst(q, 30 * s, { speed: [4, 9], up: 1.2, life: [0.8, 1.2], s: [0.3, 0.25], c0: new THREE.Color('#7a5a40'), c1: new THREE.Color('#4a3424'), smoke: true, g: -18, drag: 0.3 });
  fx.decal(q, r * 0.7, '#2a1c12', 10, 0.75);
  fx.sprite('groundslam', V(p.x, 0, p.z), { size: r * 1.6, dur: 1.2, anchor: 0.25, from: 18, color: h.team === 'U' ? '#9dffcf' : '#ffffff' });
  fx.sprite('smash', V(p.x, 0.4, p.z), { size: r * 0.9, dur: 0.5, from: 8 });
  radial(h, p, r, (o, dir) => { hurt(o, dmg, { kb: dir.multiplyScalar(kb).setY(0), stun, src: h }); hitstop(o, Math.min(0.22, 0.08 + 0.08 * s)); });
  if (s >= 1) G.slowmo = 0.06;
}

export const CAST = {
  breath(h, p, o = {}) {
    const P = palOf(h);
    const power = o.power || 1, dur = o.dur || 1.6, range = o.range || 10.5, rs = range / 10.5;
    h.busy = 0.8 + dur; h.lock = 0.8 + dur;
    fx.sprite('charge', anchor(h), { size: 2.2 * Math.sqrt(power), dur: 0.7, color: h.team === 'U' ? '#7dffb0' : '#ffb060', follow: () => anchor(h), anchor: 0.5 });
    faceTo(h, p);
    play(h, 'breath');
    fx.task(0.7, () => {
      const mp = anchor(h);
      for (let k = 0; k < 5; k++) {
        const q = V(R(-1, 1), R(-0.5, 1), R(-1, 1)).normalize().multiplyScalar(1.4);
        fx.add.spawn(mp.x + q.x, mp.y + q.y, mp.z + q.z, -q.x * 2.2, -q.y * 2.2, -q.z * 2.2, 0.4, 0.15, 0.6, P.mid, P.core);
      }
    }, () => {
      let tick = 0;
      const dir0 = flat(p).sub(flat(h.pos)).normalize();
      if (h.clip && h.clip.name === 'breath') h.clip.speed = 1.6 / dur;
      // 바닥에 깔리는 브레스 시트 (이펙트 폴더 '브레스')
      const yaw0 = Math.atan2(-dir0.z, dir0.x);
      const bw = range * 0.42;
      const loops = Math.max(1, Math.round(dur / 0.75));
      for (const [o, c] of [[0, h.team === 'U' ? '#7dffb0' : '#ffffff'], [0.12, h.team === 'U' ? '#3dff8a' : '#ffb060']]) fx.sprite('breath', flat(h.pos).addScaledVector(dir0, range * (0.52 + o)), { ground: true, size: bw * (1 + o * 2), stretch: (range * 1.05) / (bw * 1.38), rot: yaw0, dur: dur / loops, loop: loops, color: c, opacity: o ? 0.6 : 1 });
      fx.task(dur, (dt) => {
        if (!h.alive) return;
        const mp = anchor(h);
        const aim = p.clone().sub(mp).normalize();
        for (let k = 0; k < 11 * Math.min(1.5, power); k++) {
          const d = aim.clone().applyAxisAngle(V(0, 1, 0), R(-0.42, 0.42)).add(V(0, R(-0.12, 0.12), 0)).normalize();
          const sp = R(11, 17) * rs;
          fx.add.spawn(mp.x, mp.y, mp.z, d.x * sp, d.y * sp, d.z * sp, R(0.45, 0.75), 0.25, R(1.0, 1.6) * Math.sqrt(power), k % 3 ? P.mid : P.core, P.end, 1.8, 0.7, 0.35);
        }
        if (Math.random() < 0.3) { const d = aim.clone().applyAxisAngle(V(0, 1, 0), R(-0.4, 0.4)); fx.smoke.spawn(mp.x + d.x * 5, 0.8, mp.z + d.z * 5, d.x * 4, R(1, 2.5), d.z * 4, R(1.2, 2), 1.4, 3.5, P.smoke, P.smoke, 0.5, 1, 0.5); }
        fx.light(mp.clone().add(aim.clone().multiplyScalar(4)), P.mid, 25 + Math.random() * 12, 0.12);
        fx.shake = Math.max(fx.shake, 0.15);
        tick -= dt;
        if (tick <= 0) {
          tick = 0.15;
          if (power > 1 && Math.random() < 0.5) fx.sprite('explosion', flat(h.pos).add(dir0.clone().applyAxisAngle(V(0, 1, 0), R(-0.4, 0.4)).multiplyScalar(R(3, range))), { size: R(2.5, 4), dur: 1.0, from: 20, color: h.team === 'U' ? '#7dffb0' : '#ffffff' });
          radial(h, h.pos, range, (t, dirTo) => { if (dirTo.dot(dir0) > Math.cos(0.5)) hurt(t, 10 * power, { burn: 3, kb: dir0.clone().multiplyScalar(0.8), src: h, quiet: Math.random() < 0.7 }); });
        }
      }, () => {
        for (let k = 0; k < 7; k++) {
          const q = flat(h.pos).add(dir0.clone().multiplyScalar((2.5 + k * 1.1) * rs)).add(V(R(-1, 1), 0, R(-1, 1)).multiplyScalar(0.3 + k * 0.15));
          fx.decal(q, 0.9 + k * 0.18, h.team === 'U' ? '#0e2418' : '#140c08', 10, 0.6);
          if (h.team === 'U' && k % 2) zone(q, { r: 1, dur: 5, dmg: 6, src: h, P: PAL.undead, density: 0.5 });
        }
      });
    });
  },
  firewall(h, p, o = {}) {
    const P = palOf(h);
    const dur = o.dur || 7;
    h.busy = 1;
    faceTo(h, p);
    play(h, 'spray');
    const dir = flat(p).sub(flat(h.pos)).normalize();
    const side = V(-dir.z, 0, dir.x);
    const len = o.len || SK.firewall.len;
    const pts = [];
    for (let i = 0; i < 9; i++) pts.push(flat(p).add(side.clone().multiplyScalar((i / 8 - 0.5) * len)));
    pts.forEach((q, i) => fx.after(0.25 + i * 0.05, () => {
      shootArc(anchor(h), q, 0.45, 2.2, {
        onStep: (s) => { for (let k = 0; k < 4; k++) fx.add.spawn(s.x, s.y, s.z, R(-0.5, 0.5), R(0, 1), R(-0.5, 0.5), 0.3, 0.8, 0.2, P.core, P.end); },
        onHit: (q2) => { fx.burst(V(q2.x, 0.3, q2.z), 16, { speed: [1, 4], life: [0.3, 0.6], s: [0.5, 1.4], c0: P.core, c1: P.end, g: 2 }); fx.decal(q2, 0.8, '#140c08', dur + 3); },
      });
    }));
    fx.after(0.9, () => pts.forEach((q, i) => {
      zone(q, { r: 0.95, dur, tick: 0.4, dmg: 9, src: h, P, burn: 3, density: 0.5 });
      // 불기둥 (이펙트 폴더 '회오리불')
      if (i % 2 === 0) fx.sprite('firespin', q, { size: 2.6, dur: 1.0, loop: Math.round(dur), anchor: 0.06, color: h.team === 'U' ? '#7dffb0' : '#ffffff' });
    }));
  },
  napalm(h, p, o = {}) {
    const P = palOf(h);
    h.busy = 1.0; h.lock = 0.6;
    if (!o.silent) play(h, 'radio');
    faceTo(h, p);
    const r = o.r || SK.napalm.r, bombs = o.bombs || 8;
    const warn = new THREE.Group();
    const wr = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: h.team === 'U' ? '#3dff8a' : '#ff3a2a', transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    const wf = new THREE.Mesh(GEO.disc, new THREE.MeshBasicMaterial({ color: h.team === 'U' ? '#3dff8a' : '#ff2a1a', transparent: true, opacity: 0.15, depthWrite: false }));
    const wi = new THREE.Mesh(GEO.ring, wr.material);
    warn.add(wr, wf, wi);
    warn.position.set(p.x, 0.07, p.z);
    wr.scale.setScalar(r); wf.scale.setScalar(r);
    const wait = 3;
    fx.sprite('count', V(p.x, 1.2, p.z), { size: 3.2, dur: wait + 0.3, to: 80, anchor: 0.5 });
    fx.anim(warn, wait, (k) => {
      wi.scale.setScalar(r * (1 - ((k * wait * 1.5) % 1)));
      wf.material.opacity = 0.12 + Math.sin(k * 40) * 0.06;
    });
    const pw = h.team === 'U' ? 1.25 : 1;
    fx.after(wait - 0.7, () => {
      if (o.big) fx.after(0.9, () => { fx.sprite('bigexplosion', V(p.x, 0, p.z), { size: r * 3, dur: 2.6, anchor: 0.12, color: h.team === 'U' ? '#9dffcf' : '#ffffff' }); fx.shake += 1.2; });
      for (let i = 0; i < bombs; i++) fx.after(i * 0.1, () => {
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r * 0.85;
        const q = V(p.x + Math.cos(a) * d, 0, p.z + Math.sin(a) * d);
        const bomb = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.4, 2, 6), new THREE.MeshStandardMaterial({ color: '#3d3f4e', flatShading: true }));
        shootArc(V(q.x + 9, 22, q.z - 3), q, 0.6, 0, {
          mesh: bomb,
          onStep: (s) => { fx.add.spawn(s.x, s.y, s.z, 0, 0, 0, 0.2, 0.6, 0.2, P.core, P.mid); fx.smoke.spawn(s.x, s.y, s.z, R(-0.3, 0.3), 0.5, R(-0.3, 0.3), 0.8, 0.4, 1.2, P.smoke, P.smoke, 0, 1, 0.5); },
          onHit: (q2) => { fx.explosion(q2, 0.8, P); fx.sprite('explosion', q2, { size: 3.4, dur: 1.3, anchor: 0.15, color: h.team === 'U' ? '#9dffcf' : '#ffffff' }); radial(h, q2, 2, (t, dir) => hurt(t, 45 * pw * (o.big ? 1.5 : 1), { kb: dir.multiplyScalar(7), burn: 4, src: h })); },
        });
      });
    });
    fx.after(wait + 0.3, () => {
      for (let i = 0; i < (o.big ? 10 : 6); i++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r * 0.8; zone(V(p.x + Math.cos(a) * d, 0, p.z + Math.sin(a) * d), { r: 1.2, dur: 4.5, dmg: 6, src: h, P, burn: 3 }); }
    });
  },
  artillery(h, p) {
    const P = palOf(h);
    h.busy = 0.5;
    play(h, 'cannon');
    faceTo(h, p);
    const a = anchor(h);
    fx.burst(a, 20, { speed: [2, 6], life: [0.08, 0.2], s: [0.8, 0.2], c0: P.core, c1: P.mid });
    fx.light(a, '#ffc070', 25, 0.12);
    if (h.team === 'U') fx.ring(p, { r0: 2, r1: 2, life: 0.8, color: '#3dff8a' });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffd080' }));
    shootArc(a, p, Math.max(0.5, a.distanceTo(p) / 18), 4, {
      mesh: shell,
      onStep: (s) => fx.add.spawn(s.x, s.y, s.z, 0, 0, 0, 0.3, 0.5, 0.1, P.core, P.mid),
      onHit: (q) => { fx.explosion(q, 0.6, P); fx.sprite('explosion', q, { size: 3, dur: 1.2, anchor: 0.15, color: h.team === 'U' ? '#9dffcf' : '#ffffff' }); radial(h, q, 2, (t, dir) => hurt(t, h.team === 'U' ? 55 : 42, { kb: dir.multiplyScalar(6), src: h })); },
    });
  },
  leap(h, p, o = {}) {
    const charge = o.charge || 1.0;
    h.busy = charge + 1.4; h.lock = charge + 1.0;
    faceTo(h, p);
    play(h, 'leap', 1 / Math.max(1, charge));
    const mk = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: '#ffcf6a', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    mk.position.set(p.x, 0.08, p.z);
    fx.anim(mk, charge + 0.75, (k) => { mk.scale.setScalar(SK.leap.r * (1.6 - k * 0.6)); mk.material.opacity = 0.4 + 0.5 * k; });
    fx.task(charge, () => { if (Math.random() < 0.4) fx.smoke.spawn(h.pos.x + R(-0.8, 0.8), 0.1, h.pos.z + R(-0.8, 0.8), R(-1, 1), 0.5, R(-1, 1), 0.6, 0.5, 1, PAL.dust.smoke, PAL.dust.smoke, 0, 1, 0.5); }, () => {
      if (!h.alive) return;
      if (h.clip && h.clip.name === 'leap') { h.clip.t = 1.0; h.clip.speed = 1; }
      const start = h.pos.clone();
      fx.burst(V(start.x, 0.2, start.z), 22, { speed: [1, 4], up: 0.1, life: [0.6, 1.1], s: [0.6, 1.8], c0: PAL.dust.smoke, c1: PAL.dust.smoke, smoke: true, a0: 0.7 });
      h.invuln = 0.8;
      fx.task(0.75, (dt, t) => {
        const k = t / 0.75;
        h.pos.lerpVectors(start, flat(p), k);
        h.yOff = Math.sin(Math.PI * k) * (o.power ? 9 : 5.5);
      }, () => {
        h.yOff = 0; h.squash = 0.8;
        fx.after(0.12, () => (h.squash = 1));
        impact(h, p, o.power ? 4.2 : 3.4, o.power ? 110 : 50, 9, 1.6, o.power ? 1.4 : 1.0);
        if (o.power) { fx.sprite('meteor', V(p.x, 0, p.z), { size: 7, dur: 1.4, from: 90, anchor: 0.2 }); fx.sprite('bigexplosion', V(p.x, 0, p.z), { size: 6, dur: 1.8, from: 10, to: 150, anchor: 0.12, color: '#ffe0b0' }); }
      });
    });
  },
  stomp(h) {
    h.busy = 0.95; h.lock = 0.6;
    play(h, 'pound');
    fx.after(0.38, () => { if (!h.alive) return; h.squash = 0.88; impact(h, h.pos, SK.stomp.r, 28, 6, 1.2, 0.55); });
    fx.after(0.5, () => (h.squash = 1));
  },
  grow(h) {
    h.scaleT = 1.4;
    h.growT = 12;
    play(h, 'flex');
    heal(h, h.maxHp * 0.15);
    fx.ring(h.pos, { r0: 0.5, r1: 3.5, life: 0.5, color: '#ffd28a', torus: true });
    fx.sprite('charge', V(h.pos.x, 0, h.pos.z), { size: 5, dur: 1.0, color: '#ffc070', follow: () => V(h.pos.x, 0, h.pos.z), anchor: 0.15 });
    fx.burst(V(h.pos.x, 0.3, h.pos.z), 30, { speed: [1, 4], up: 0.2, life: [0.6, 1.2], s: [0.6, 1.8], c0: PAL.dust.smoke, c1: PAL.dust.smoke, smoke: true, a0: 0.6 });
    fx.shake += 0.45;
    dmgText(headPos(h, 0.6), '거대화!', '#ffd28a', true);
  },
  fireball(h, p) {
    const el = h.element || 'fire';
    const P = palOf(h);
    if (el === 'body') return CAST.combo(h, p);
    h.busy = 0.9; h.lock = 0.5;
    faceTo(h, p);
    play(h, 'seal');
    const dir = flat(p).sub(flat(h.pos)).normalize();
    fx.task(0.45, () => { const a = anchor(h); fx.add.spawn(a.x + R(-0.3, 0.3), a.y + R(-0.3, 0.3), a.z + R(-0.3, 0.3), 0, 0, 0, 0.2, 0.3, 0.6, P.core, P.mid); }, () => {
      if (!h.alive) return;
      const start = anchor(h); start.y = 1.0;
      const L = fx.light(start, P.mid, 0, 0.1);
      shootLine(h, start, dir, el === 'water' ? 12 : 14, SK.fireball.range, 1.0, {
        onStep: (s) => {
          for (let k = 0; k < 18; k++) { const q = V(R(-1, 1), R(-1, 1), R(-1, 1)).multiplyScalar(0.35); fx.add.spawn(s.x + q.x, s.y + q.y, s.z + q.z, q.x * 2 - dir.x * 3, q.y * 2 + 0.5, q.z * 2 - dir.z * 3, R(0.25, 0.5), R(1.0, 1.6), 0.3, P.core, P.end, el === 'water' ? -1 : 1, 2); }
          L.l.position.copy(s); L.peak = 30; L.t = 0; L.dur = 0.15;
          if (el === 'sand' && Math.random() < 0.15) zone(flat(s), { r: 1.1, dur: 6, dmg: 4, src: h, P: PAL.dust, slow: 2, density: 0.3 });
        },
        onEnemy: (t) => hurt(t, el === 'water' ? 30 : 38, { burn: el === 'fire' ? 4 : 0, slow: el === 'sand' ? 3 : 0, kb: dir.clone().multiplyScalar(el === 'water' ? 7 : 3), src: h }),
        onEnd: (s) => {
          fx.explosion(s, 0.5, P);
          if (el === 'fire') fx.sprite('explosion', flat(s), { size: 3.2, dur: 1.2, anchor: 0.15 });
          if (el === 'water') { fx.sprite('watersmash', flat(s), { size: 3, dur: 1.1, anchor: 0.25 }); fx.sprite('waterspin', flat(s), { size: 3, dur: 1.2, ground: true }); }
          if (el === 'sand') fx.sprite('groundslam', flat(s), { size: 4, dur: 1.2, from: 18, anchor: 0.25, color: '#ffd8a0' });
          if (el === 'water') radial(h, s, 2.5, (t, d) => hurt(t, 20, { kb: d.multiplyScalar(6), src: h })); },
      });
    });
  },
  combo(h, p) {
    // 체술 닌자: 연속 체술 돌진. 최후의 2인(최종 공격)에서는 한계 해방
    h.busy = 0.7;
    if (G.phase === 'assault' && h.team === 'S' && !(h.lbCd > G.time)) {
      h.lbCd = G.time + 30; h.limitBreak = 8;
      dmgText(headPos(h, 0.7), '한계 해방!', '#ff5a3a', true);
      fx.ring(h.pos, { r0: 0.5, r1: 4, life: 0.6, color: '#ff5a3a', torus: true });
      fx.task(8, () => { if (h.alive && Math.random() < 0.6) fx.add.spawn(h.pos.x + R(-0.4, 0.4), R(0.2, 1.4), h.pos.z + R(-0.4, 0.4), 0, R(1, 3), 0, 0.5, 0.6, 0.1, PAL.fire.core, PAL.blood.mid); });
    }
    // 뇌광일섬: 잠깐 멈춰 자세 → 번쩍 하고 직선으로 관통 → 베인 적들이 0.35초 멈췄다가 한꺼번에 쓰러짐
    const start = flat(h.pos);
    const dir = flat(p).sub(start);
    if (dir.lengthSq() < 1e-4) dir.set(-1, 0, 0);
    const L = THREE.MathUtils.clamp(dir.length(), 5, SK.fireball.range);
    dir.normalize();
    const end = start.clone().addScaledVector(dir, L);
    const mid = start.clone().addScaledVector(dir, L / 2);
    const white = new THREE.Color('#ffffff'), blue = new THREE.Color('#6aa0ff');
    h.busy = 1.0; h.lock = 0.9;
    faceTo(h, end);
    play(h, 'seal');
    fx.streak(mid, dir, { len: L, w: 0.1, color: '#8fb8ff', life: 0.4, y: 0.07, grow: 0.3 });
    fx.sprite('charge', V(start.x, 0, start.z), { size: 1.8, dur: 0.4, color: '#bcd8ff', anchor: 0.15 });
    fx.task(0.35, () => { if (Math.random() < 0.6) fx.add.spawn(h.pos.x + R(-0.4, 0.4), R(0.2, 1.4), h.pos.z + R(-0.4, 0.4), R(-2, 2), R(-2, 2), R(-2, 2), 0.1, 0.25, 0.05, white, blue); }, () => {
      if (!h.alive) return;
      const hits = [];
      for (const o of G.units) {
        if (!o.alive || o.team === h.team || o.targetable === false) continue;
        const v = flat(o.pos).sub(start), along = v.dot(dir), perp = Math.abs(v.x * dir.z - v.z * dir.x);
        if (along > -0.3 && along < L + 0.6 && perp < 1.1 + o.m.radius * 0.5 * o.scale) hits.push(o);
      }
      h.pos.copy(end);
      h.invuln = 0.6;
      play(h, 'fan', 1.6);
      G.slowmo = 0.1;
      fx.light(V(mid.x, 1.5, mid.z), '#cfe0ff', 50, 0.2);
      fx.streak(mid, dir, { len: L + 1.5, w: 1.0, color: '#ffffff', life: 0.45, y: 0.9, grow: 0.02, vertical: true });
      fx.streak(mid, dir, { len: L + 2.5, w: 2.6, color: '#3d6cff', life: 0.35, y: 0.9, grow: 0.02, vertical: true });
      fx.streak(mid, dir, { len: L, w: 0.6, color: '#bcd4ff', life: 0.8, y: 0.05, grow: 0.02 });
      for (let k = 0; k < 3; k++) fx.sprite('lightning', start.clone().addScaledVector(dir, (L * (k + 0.5)) / 3), { size: 2.4, dur: 0.3, anchor: 0.04, color: '#cfe0ff', from: 24, to: 60 });
      fx.sprite('poof', V(start.x, 0, start.z), { size: 1.6, dur: 0.4, color: '#bcd4ff', anchor: 0.2 });
      fx.shake += 0.3;
      dmgText(headPos(h, 0.7), '뇌광일섬!', '#cfe0ff', true);
      const STOP = 0.35;
      for (const o of hits) {
        hitstop(o, STOP);
        fx.cross(V(o.pos.x, 0, o.pos.z), { size: 1.6 * o.scale, color: '#dfe8ff', life: STOP + 0.05, y: o.yOff + 0.9 * o.scale, n: 1, tilt: 0.35, w: 0.16 });
      }
      fx.after(STOP, () => {
        fx.shake += 0.45 + 0.05 * Math.min(8, hits.length);
        fx.streak(mid, dir, { len: L + 1, w: 0.45, color: '#ffffff', life: 0.18, y: 0.9, grow: 0.01, vertical: true });
        for (const o of hits) {
          if (!o.alive) continue;
          const q = V(o.pos.x, o.yOff + 0.9 * o.scale, o.pos.z);
          fx.cross(V(q.x, 0, q.z), { size: 2.4 * o.scale, color: '#ffffff', life: 0.3, y: q.y, n: 2, w: 0.3 });
          fx.burst(q, 14, { speed: [4, 8], life: [0.15, 0.3], s: [0.25, 0.05], c0: white, c1: blue, g: -8 });
          hurt(o, 55, { src: h, stun: 0.8, kb: dir.clone().multiplyScalar(3) });
        }
      });
      h.returnDelay = 2;
    });
  },
  shuriken(h, p) {
    h.busy = 0.7;
    faceTo(h, p);
    play(h, 'fan');
    const dir = flat(p).sub(flat(h.pos)).normalize();
    for (let i = 0; i < 5; i++) fx.after(0.1 + i * 0.07, () => h.alive && throwShuriken(h, dir.clone().applyAxisAngle(V(0, 1, 0), (i - 2) * 0.16), 15, false));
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
      animate(ghost, t0, { clip: { c: getClip('ninja', 'fan'), t: Math.max(0, t0 - 0.1) } });
      ghost.root.traverse((o) => o.isMesh && (o.material.opacity = 0.55 * Math.min(1, (1 - k) * 4)));
    });
    for (let i = 0; i < 5; i++) fx.after(0.2 + i * 0.07, () => throwShuriken(h, dir.clone().applyAxisAngle(V(0, 1, 0), (i - 2) * 0.16), 7, true, V(gp.x, 1, gp.z)));
  },
  blink(h, p) {
    h.busy = 0.5;
    play(h, 'vanish');
    const puff = (q) => {
      fx.burst(V(q.x, 0.7, q.z), 40, { speed: [1, 4], up: 0.2, life: [0.6, 1.1], s: [1, 2.2], c0: PAL.shadow.smoke, c1: PAL.shadow.smoke, smoke: true, a0: 0.85 });
      fx.ring(q, { r0: 0.3, r1: 2, life: 0.35, color: '#b98cff' });
      fx.sprite('poof', V(q.x, 0, q.z), { size: 2.4, dur: 0.7, color: '#c8b0ff', anchor: 0.2 });
    };
    fx.after(0.12, () => puff(h.pos));
    const steps = h.team === 'U' ? 3 : 1;
    const from = h.pos.clone();
    for (let s = 1; s <= steps; s++) fx.after(0.14 + 0.12 * s, () => { h.pos.lerpVectors(from, flat(p), s / steps); puff(h.pos); });
    h.invuln = 0.5;
    h.returnDelay = 4;
  },
  roar(h) {
    h.busy = 1.15; h.lock = 0.9;
    play(h, 'roar');
    const ringC = h.team === 'U' ? '#6dffb0' : '#ffb060';
    const r = SK.roar.r * (h.team === 'U' ? 1.25 : 1);
    for (let i = 0; i < 4; i++) fx.after(0.22 + i * 0.13, () => fx.ring(h.pos, { r0: 0.8, r1: r, life: 0.7, color: ringC, torus: true, y: 1.0 - i * 0.15, opacity: 0.9 }));
    fx.after(0.22, () => {
      fx.shake += 0.5;
      radial(h, h.pos, r, (t) => { t.aggro = h; t.aggroT = 4; t.status.slow = Math.max(t.status.slow || 0, 1.5); if (t.role === 'monster') dmgText(headPos(t, 0.4), '!', '#ff5050'); });
      h.invuln = 0; h.roarArmor = 4;
    });
    if (h.team === 'U') fx.after(1.2, () => { h.status.frenzy = 3; });
  },
  dash(h, p) {
    h.busy = 0.6; h.lock = 0.5;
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
      radial(h, h.pos, 1.5, (t2) => {
        if (hit.has(t2)) return;
        hit.add(t2);
        const s2 = Math.sign(side.dot(flat(t2.pos).sub(h.pos))) || 1;
        // 할퀸 자국 3줄 → 잠깐 멈췄다 튕겨 나감
        const q = V(t2.pos.x, t2.yOff + 0.9 * t2.scale, t2.pos.z);
        fx.cross(V(q.x, 0, q.z), { size: 1.8 * t2.scale, color: '#ffd0c0', life: 0.3, y: q.y, n: 3, tilt: R(0.2, 0.6), w: 0.2 });
        if (hit.size === 1) G.slowmo = 0.05;
        hitstop(t2, 0.2);
        fx.after(0.2, () => {
          if (!t2.alive) return;
          fx.sprite('slash', V(t2.pos.x, 0.2, t2.pos.z), { size: 2, dur: 0.4, from: 16, to: 40, color: '#ffb0a0' });
          fx.burst(q, 10, { speed: [3, 6], life: [0.2, 0.4], s: [0.25, 0.06], c0: PAL.blood.core, c1: PAL.blood.mid, g: -10 });
          hurt(t2, 32, { kb: side.clone().multiplyScalar(s2 * 7).add(dir.clone().multiplyScalar(2)), bleed: 4, slow: 3, src: h });
        });
      });
    }, () => { fx.shake += 0.2; h.returnDelay = 2; }));
  },
};

// ───────────── 구조물 (증강) ─────────────
export function structure(kind, pos, hp, model, label) {
  const m = { root: model, body: model, upper: model, parts: {}, flames: [], mats: [], joints: [], height: 1.6, radius: 1.0, kind, scale: 1, hip: 0 };
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; m.mats.push(o.material); o.material.userData.e0 = o.material.emissive.clone(); o.material.userData.ei0 = o.material.emissiveIntensity; } });
  const u = baseUnit(m, 'S', 'structure', pos.x, pos.z, { hp, maxHp: hp, def: { name: label } });
  addLabel(u, label, 'struct');
  return u;
}
export function buildGate() {
  const g = new THREE.Group();
  const iron = M('#5a5d6e', { metalness: 0.5, roughness: 0.4 }), wood = M('#6b4a35');
  for (let i = -3; i <= 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.2, 0.55), iron); b.position.set(0, 1.1, i * 0.7); g.add(b); }
  for (const y of [0.5, 1.5]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.25, 4.9), wood); b.position.set(0, y, 0); g.add(b); }
  const u = structure('gate', V(0, 0, 0), 900 + G.wave * 150, g, '철문');
  u.m.radius = 1.1; u.m.height = 2.2;
  u.hitbox.scale.set(1, 2.2, 2.5);
  u.onDeath = () => {
    fx.explosion(V(0, 0.8, 0), 1.2, PAL.dust);
    radial(u, V(0, 0, 0), 4.5, (t, dir) => hurt(t, 60, { kb: dir.multiplyScalar(10), stun: 1.5, raw: true, src: null }));
    fx.after(0.5, () => removeUnit(u));
    G.gate = null;
  };
  G.gate = u;
  return u;
}
export function buildMedic() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 0.5, 6), M('#e9e4d8')); base.position.y = 0.25; g.add(base);
  const crossM = GLOW('#ff4a4a', 1.6);
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.22), crossM); c1.position.y = 1.2; g.add(c1);
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.7, 0.22), crossM); c2.position.y = 1.2; g.add(c2);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.6, 6), M('#9a9aa8')); pole.position.y = 0.7; g.add(pole);
  const u = structure('medic', V(7.5, 0, 0), 700, g, '의무병 기지');
  u.aura = 4.5;
  return u;
}
export function buildTank() {
  return makeSiege(V(4.2, 0, -4.2), 900, '전투 탱크', { dmg: 55, cd: 2.4, minRange: 0, range: 13, splash: 2.2 });
}
export function updateStructure(u, dt) {
  if (!u.alive) return;
  if (u.kind === 'medic' && G.phase === 'wave') {
    for (const h of G.units) if (h.alive && h.team === 'S' && h.role === 'hero' && h.pos.distanceTo(u.pos) < u.aura) { heal(h, 14 * dt); if (Math.random() < dt * 4) fx.add.spawn(h.pos.x + R(-0.4, 0.4), 0.3, h.pos.z + R(-0.4, 0.4), 0, 1.5, 0, 0.8, 0.35, 0.1, new THREE.Color('#d0ffd0'), new THREE.Color('#40ff80')); }
    if (Math.random() < dt * 2) fx.ring(u.pos, { r0: 0.5, r1: u.aura, life: 1.2, color: '#40ff80', opacity: 0.25 });
  }
  if (u.kind === 'siege') updateSiege(u, dt);
  if (u.kind === 'bunker') updateBunker(u, dt);
  setFlash(u.m, (u.flash = Math.max(0, u.flash - dt * 6)));
}
// 전기 베리어: 입구 통과 시 마비
const barrierCd = new WeakMap();
let barrierMesh = null;
export function setBarrier(on) {
  if (on && !barrierMesh) {
    barrierMesh = new THREE.Group();
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 2, 6), GLOW('#5ad2ff', 1.5));
      post.position.set(-0.6, 1, s * GATE_HALF); barrierMesh.add(post);
    }
    scene.add(barrierMesh);
  }
}
function updateBarrier(dt) {
  if (!G.aug.barrier || G.phase !== 'wave') return;
  if (Math.random() < dt * 20) {
    const z = R(-GATE_HALF, GATE_HALF);
    fx.add.spawn(-0.6, R(0.2, 2), z, R(-1, 1), R(-1, 1), R(-3, 3), 0.15, 0.3, 0.05, new THREE.Color('#e0f8ff'), new THREE.Color('#5ad2ff'));
  }
  for (const u of G.units) {
    if (!u.alive || u.team !== 'U' || Math.abs(u.pos.x + 0.6) > 0.6 || Math.abs(u.pos.z) > GATE_HALF) continue;
    const last = barrierCd.get(u) || -99;
    if (G.time - last < 4) continue;
    barrierCd.set(u, G.time);
    for (let k = 0; k < 12; k++) fx.add.spawn(u.pos.x, R(0.3, 1.6), u.pos.z, R(-3, 3), R(-1, 3), R(-3, 3), 0.25, 0.35, 0.05, new THREE.Color('#ffffff'), new THREE.Color('#5ad2ff'));
    hurt(u, 15 * G.aug.barrier, { stun: 0.8, slow: 3, raw: true, src: null, quiet: true });
    dmgText(headPos(u, 0.4), '마비', '#8fe6ff');
  }
}
// 드레이크 공습
let drakeT = 6;
function updateDrakes(dt) {
  if (!G.aug.drake || G.phase !== 'wave') return;
  drakeT -= dt;
  if (drakeT > 0) return;
  drakeT = 12 / G.aug.drake;
  const targets = G.units.filter((u) => u.alive && u.team === 'U' && u.role !== 'structure');
  for (let i = 0; i < 3 && targets.length; i++) {
    const t = targets[(Math.random() * targets.length) | 0];
    const q = flat(t.pos).add(V(R(-1, 1), 0, R(-1, 1)));
    fx.after(i * 0.25, () => {
      for (let k = 0; k < 30; k++) fx.add.spawn(q.x + 14 - k * 0.5, 12 + k * 0.05, q.z - 6 + k * 0.2, -20, 0, 6, 0.3, 0.8, 0.2, PAL.fire.core, PAL.fire.mid);
      shootArc(V(q.x + 8, 12, q.z - 4), q, 0.55, 0, {
        onStep: (s) => fx.add.spawn(s.x, s.y, s.z, 0, 0, 0, 0.3, 0.9, 0.2, PAL.fire.core, PAL.fire.end),
        onHit: (p) => { fx.explosion(p, 0.9); radial({ team: 'S' }, p, 2.2, (o, dir) => hurt(o, 55, { kb: dir.multiplyScalar(5), burn: 3, raw: true, src: G.player && G.player.team === 'S' ? null : null })); },
      });
    });
  }
}

// 최종 공격 목표: 괴물 본진의 코어
export function buildCore() {
  const g = new THREE.Group();
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.0, 0.8, 6), M('#3a3346'));
  ped.position.y = 0.4; g.add(ped);
  const crys = [];
  for (let i = 0; i < 5; i++) {
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(i ? 0.5 : 1.0, 0), GLOW(i ? '#8a5cff' : '#3dff8a', i ? 1.6 : 2.2));
    const a = (i / 4) * Math.PI * 2;
    c.position.set(i ? Math.cos(a) * 1.1 : 0, i ? 1.3 : 2.2, i ? Math.sin(a) * 1.1 : 0);
    c.scale.y = 1.8;
    g.add(c); crys.push(c);
  }
  const u = structure('core', PORTAL.clone().add(V(4, 0, 0)), RULES.coreHp, g, '언데드 코어');
  u.team = 'U';
  u.m.radius = 1.8; u.m.height = 3.5;
  u.hitbox.scale.set(1.8, 3.5, 1.8);
  u.label.className = 'lbl core';
  u.crys = crys;
  u.onDeath = () => { fx.explosion(V(u.pos.x, 1.5, u.pos.z), 2.5, PAL.undead); fx.shake += 1.5; };
  G.core = u;
  return u;
}

// ───────────── AI ─────────────
// 입구를 거쳐 목적지로 이동
export function steer(u, target, dt, speed, stopDist = 0.2) {
  let goal = target;
  const crossing = !(u.def && u.def.flying) && ((u.pos.x < -0.7 && target.x > 0.7) || (u.pos.x > 0.7 && target.x < -0.7));
  if (crossing && (Math.abs(u.pos.x) > 0.9 || Math.abs(u.pos.z) > GATE_HALF - 0.3)) goal = V(Math.sign(u.pos.x) * 0.2, 0, THREE.MathUtils.clamp(u.pos.z, -1.3, 1.3));
  const to = flat(goal).sub(flat(u.pos));
  const dist = to.length();
  const sd = goal === target ? stopDist : 0.1;
  if (dist <= sd) return false;
  faceTo(u, goal);
  u.pos.addScaledVector(to.normalize(), Math.min(dist - sd, speed * dt));
  return true;
}
export function slowMul(u) { return (u.status.quake > 0 ? 0.25 : u.status.slow > 0 ? 0.45 : 1) * (u.status.frenzy > 0 ? 1.35 : 1); }

function updateMonster(u, dt) {
  const d = u.def;
  u.age += dt;
  if (u.status.stun > 0 || u.busy > 0) return false;
  u.thinkT = (u.thinkT || 0) - dt;
  if (u.thinkT <= 0) {
    u.thinkT = 0.3;
    let t = null;
    if (u.aggro && u.aggroT > 0 && u.aggro.alive) t = u.aggro;
    else t = nearestFoe(u, G.phase === 'assault' ? 30 : d.ranged ? 9 : d.boss ? Math.max(8, d.range) : 5);
    if (!t && G.gate && G.gate.alive && u.pos.x < 0 && u.pos.x > -6) t = G.gate;
    u.target = t;
  }
  u.aggroT = (u.aggroT || 0) - dt;
  const sp = u.speed * slowMul(u);
  const t = u.target && u.target.alive ? u.target : null;
  if (t) {
    const reach = d.range + t.m.radius * 0.6;
    const dist = Math.hypot(t.pos.x - u.pos.x, t.pos.z - u.pos.z);
    if (d.charge && dist > 3 && dist < 7 && (u.chargeT || 0) <= 0) {
      u.chargeT = 6;
      const dir = flat(t.pos).sub(flat(u.pos)).normalize();
      faceTo(u, t.pos);
      fx.task(0.4, (dt2) => { if (!u.alive) return; u.pos.addScaledVector(dir, 10 * dt2); fx.smoke.spawn(u.pos.x, 0.2, u.pos.z, 0, 0.5, 0, 0.6, 0.6, 1.4, PAL.undead.smoke, PAL.undead.smoke, 0, 1, 0.6); }, () => { if (u.alive && t.alive && t.pos.distanceTo(u.pos) < 2) hurt(t, d.dmg * 1.5, { src: u, bleed: 3, kb: dir.multiplyScalar(4) }); });
      u.busy = 0.5;
      return true;
    }
    u.chargeT = (u.chargeT || 0) - dt;
    if (dist > reach) { steer(u, t.pos, dt, sp, reach - 0.1); return true; }
    if (u.atkT <= 0) { u.atkT = d.atkCd * R(0.9, 1.2); monsterAttack(u, t); }
    else faceTo(u, t.pos);
    return false;
  }
  // 목표 없으면 본진으로 진격
  if (G.phase === 'assault') return false;
  const goal = u.pos.x < -0.8 && !d.flying ? V(0.6, 0, THREE.MathUtils.clamp(u.pos.z, -1.4, 1.4)) : V(BASE_X + 2, 0, THREE.MathUtils.clamp(u.pos.z * 0.7, -6, 6));
  steer(u, goal, dt, sp);
  if (u.pos.x > BASE_X) { u.alive = false; u.leaked = true; evt('leak', u); }
  return true;
}

// 봇 영웅: 스킬 판단
export function bestCluster(h, range, r) {
  let best = null, bc = 0;
  for (const o of G.units) {
    if (!o.alive || o.team === h.team || o.targetable === false) continue;
    if (Math.hypot(o.pos.x - h.pos.x, o.pos.z - h.pos.z) > range) continue;
    let c = 0;
    for (const q of G.units) if (q.alive && q.team === o.team && Math.hypot(q.pos.x - o.pos.x, q.pos.z - o.pos.z) < r) c += q.role === 'monster' ? (q.def.tier >= 3 ? 3 : 1) : 3;
    if (c > bc) { bc = c; best = o; }
  }
  return best ? { p: flat(best.pos), n: bc } : null;
}
export function cdOf(h, id) { return SK[id].cd * h.base.cdMul; }
export function castSkill(h, id, p) {
  if (!h.alive || h.busy > 0 || (h.cds[id] || 0) > 0) return false;
  if (h.status.stun > 0) return false;
  h.cds[id] = cdOf(h, id);
  CAST[id](h, p || h.pos.clone());
  evt('cast', { h, id });
  return true;
}
function botSkills(h) {
  for (const id of liveSkills(h)) {
    if ((h.cds[id] || 0) > 0) continue;
    const s = SK[id];
    if (id === 'warcry') { if (G.phase === 'wave' && nearestFoe(h, 14)) return castSkill(h, id); continue; }
    if (s.kind === 'self') {
      let n = 0;
      radial(h, h.pos, id === 'blazestep' ? 5 : s.r, () => n++);
      const need = id === 'grow' ? 99 : id === 'bite' ? 1 : id === 'blazestep' ? 2 : 3;
      if (id === 'grow' ? h.hp < h.maxHp * 0.55 && n > 0 : n >= need) return castSkill(h, id);
      continue;
    }
    if (id === 'blink') {
      if (h.hp < h.maxHp * 0.35 && nearestFoe(h, 3)) {
        const away = h.team === 'S' ? h.home.clone() : flat(h.pos).add(V(-4, 0, 0));
        return castSkill(h, id, away);
      }
      continue;
    }
    const c = bestCluster(h, s.range * 0.95, s.r || 2.5);
    const need = id === 'napalm' || id === 'breath' ? 5 : id === 'flashbang' ? 4 : id === 'claw' ? 2 : 3;
    if (c && c.n >= need) {
      if (id === 'dash' || id === 'fireball' || id === 'shuriken' || id === 'claw') { const d = c.p.clone().sub(flat(h.pos)); d.setLength(Math.min(s.range, d.length() + 1.5)); c.p = flat(h.pos).add(d); }
      return castSkill(h, id, c.p);
    }
  }
  return false;
}

function updateHero(h, dt) {
  for (const k in h.cds) h.cds[k] = Math.max(0, h.cds[k] - dt);
  h.lock -= dt; h.busy -= dt; h.atkT -= dt; h.returnDelay = (h.returnDelay || 0) - dt; h.invuln = (h.invuln || 0) - dt;
  if (h.growT > 0 && (h.growT -= dt) <= 0) h.scaleT = 1;
  if (h.limitBreak > 0 && (h.limitBreak -= dt) <= 0) { h.hp = Math.max(1, h.hp - h.maxHp * 0.4); dmgText(headPos(h, 0.5), '반동!', '#ff6060', true); }
  if (G.phase === 'wave' || G.phase === 'assault') updatePrep(h, dt);
  prepTick(h, dt);
  // 전투 중이 아니면 천천히 회복
  if (h.team === 'S' && G.phase === 'wave') { h.calmT = (h.calmT || 0) - dt; if (h.calmT <= 0) { h.calmT = 0.5; h.calm = !nearestFoe(h, 6); } if (h.calm) h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.03 * dt); }
  if (h.status.stun > 0) return false;
  // 야수 등에 탄 아군: 이동은 야수가 함
  if (h.riding) {
    const b = h.riding;
    h.pos.copy(b.pos); h.yOff = b.yOff + 1.25 * b.scale; h.faceT = b.faceT;
    if (h.busy <= 0) { const t = nearestFoe(h, h.def.range + 1); if (t && h.atkT <= 0) { basicAttack(h, t); h.atkT = h.def.atkCd; } }
    if (!h.isPlayer || G.autoPlay) { h.thinkT = (h.thinkT || 0) - dt; if (h.thinkT <= 0 && h.busy <= 0) { h.thinkT = 0.5; botSkills(h); } }
    return false;
  }
  // 벙커: 들어가 있으면 피해는 벙커가 받고 사거리 +3
  if (h.bunker && h.bunker.alive && h.team === 'S') {
    const d = Math.hypot(h.pos.x - h.bunker.pos.x, h.pos.z - h.bunker.pos.z);
    // 플레이어: 벙커를 터치하면 들어가고, 다시 터치하면 나옴 (h.bunkerWant). 봇은 가까이 가면 자동으로 들어감
    const me = h.isPlayer && !G.autoPlay;
    if (h.inBunker && me && !h.bunkerWant) { h.inBunker = false; h.yOff = 0; h.pos.add(V(2.0, 0, 0)); dmgText(headPos(h, 0.5), '벙커에서 나옴', '#cfd3dc'); }
    else if (!h.inBunker && d < 2.3 && (!me || h.bunkerWant)) { h.inBunker = true; if (me) dmgText(headPos(h, 1.2), '벙커 진입!', '#ffd27a'); }
    if (h.inBunker) {
      h.pos.set(h.bunker.pos.x, 0, h.bunker.pos.z); h.yOff = 0.95;
      if (h.busy <= 0) { const t = nearestFoe(h, h.def.range + 3); if (t) { if (h.atkT <= 0) { basicAttack(h, t); h.atkT = h.def.atkCd * 0.8; } else faceTo(h, t.pos); } }
      if (!h.isPlayer || G.autoPlay) { h.thinkT = (h.thinkT || 0) - dt; if (h.thinkT <= 0 && h.busy <= 0) { h.thinkT = 0.5; botSkills(h); } }
      return false;
    }
  } else if (h.inBunker) { h.inBunker = false; h.yOff = 0; }
  const frenzy = h.status.frenzy > 0;
  const speed = speedOf(h) * slowMul(h);
  let moving = false;
  // 플레이어 직접 조작
  if (h.isPlayer && G.input && (G.input.x || G.input.z) && h.lock <= 0) {
    const mv = V(G.input.x, 0, G.input.z);
    if (frenzy) mv.applyAxisAngle(V(0, 1, 0), Math.sin(G.time * 3) * 0.6);
    if (mv.lengthSq() > 1) mv.normalize();
    h.pos.addScaledVector(mv, speed * dt);
    h.faceT = Math.atan2(mv.x, mv.z);
    h.home.copy(flat(h.pos));
    moving = true;
    h.bunkerWant = false; // 직접 움직이면 벙커로 가던 것을 취소
  } else if (h.isPlayer && !G.autoPlay && h.bunkerWant && h.bunker && h.bunker.alive && h.lock <= 0) {
    // 벙커를 터치했으면 벙커까지 자동으로 걸어감
    const v = flat(h.bunker.pos).sub(flat(h.pos));
    if (v.length() > 0.3) { h.faceT = Math.atan2(v.x, v.z); h.pos.addScaledVector(v.normalize(), speed * dt); moving = true; }
  }
  // 가장 가까운 적 자동 공격 (원거리는 이동 중에도 사격)
  if (h.busy <= 0 && (!moving || h.def.range >= 4)) {
    const t = nearestFoe(h, h.def.range);
    if (t) { if (h.atkT <= 0) { basicAttack(h, t); h.atkT = h.def.atkCd; } else if (!moving) faceTo(h, t.pos); }
  }
  if (h.isPlayer && !G.autoPlay) return moving;
  // 봇
  h.thinkT = (h.thinkT || 0) - dt;
  if (h.thinkT <= 0 && h.busy <= 0) { h.thinkT = 0.5; if (G.phase === 'wave' || G.phase === 'assault') botSkills(h); }
  if (h.lock > 0 || h.busy > 0.3) return false;
  const melee = h.def.range < 4;
  let goal = null, stop = 0.25;
  if (G.phase === 'assault') {
    if (h.team === 'S') {
      // 코어 우선. 바로 붙은 적만 처리하고 진격
      const nearCore = G.core && G.core.alive && h.pos.distanceTo(G.core.pos) < 14;
      const t = nearCore ? null : nearestFoe(h, 3.5);
      goal = t ? t.pos : G.core && G.core.alive ? G.core.pos : null;
      stop = (t || G.core).m.radius * 0.6 + h.def.range * 0.85;
      if (nearCore && h.busy <= 0 && h.atkT <= 0 && h.pos.distanceTo(G.core.pos) < h.def.range + 1.5) { basicAttack(h, G.core); h.atkT = h.def.atkCd; }
    } else {
      // 언데드는 코어 주변을 지킴 (멀리 쫓아가지 않음)
      const t = nearestFoe(h, 14, G.core ? G.core.pos : h.pos);
      goal = t ? t.pos : h.home;
      stop = t ? h.def.range * 0.85 + 0.4 : 0.5;
    }
  } else if (h.team === 'U' && G.phase !== 'wave') {
    goal = h.home; stop = 0.4;
  } else if (h.team === 'S' && h.bunker && h.bunker.alive && G.phase === 'wave') {
    goal = h.bunker.pos; stop = 0.2;
  } else if (h.team === 'S' && h.hp < h.maxHp * 0.3 && nearestFoe(h, 6)) {
    // 체력이 낮으면 성벽 뒤로 물러남
    goal = V(Math.max(h.home.x, 0) + 4, 0, h.home.z); stop = 0.4;
  } else if (h.team === 'S') {
    const t = nearestFoe(h, melee ? 5.5 : h.def.range + 1.5, h.home);
    if (t && h.returnDelay <= 0) { goal = t.pos; stop = h.def.range * 0.85 + t.m.radius * 0.5; }
    else if (h.returnDelay <= 0) { goal = h.home; stop = 0.3; }
  } else {
    const t = nearestFoe(h, 30);
    goal = t ? t.pos : V(BASE_X - 2, 0, 0);
    stop = h.def.range * 0.85 + (t ? t.m.radius * 0.5 : 0);
  }
  if (goal && Math.hypot(goal.x - h.pos.x, goal.z - h.pos.z) > stop) moving = steer(h, goal, dt, speed, stop);
  return moving;
}

// ───────────── 프레임 업데이트 ─────────────
function syncUnit(u, dt, t) {
  u.face = lerpAngle(u.face, u.faceT, 1 - Math.exp(-dt * 10));
  u.scale += (u.scaleT - u.scale) * (1 - Math.exp(-dt * 5));
  u.m.root.position.set(u.pos.x, u.yOff, u.pos.z);
  if (u.role !== 'structure') {
    u.m.root.rotation.y = u.face;
    u.m.root.scale.setScalar(u.scale);
    if (u.clip) { u.clip.t += dt * u.clip.speed; if (u.clip.t >= u.clip.c.dur && !u.clip.c.hold) u.clip = null; }
    u.flash = Math.max(0, u.flash - dt * 6);
    setFlash(u.m, u.flash);
    animate(u.m, t, { walk: Math.min(1, u.walk), squash: u.squash, clip: u.clip, stun: u.status.stun || 0 });
  }
}
function lerpAngle(a, b, k) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}
function statusFx(u, dt) {
  const st = u.status;
  for (const k in st) st[k] = Math.max(0, st[k] - dt);
  if (st.burn > 0) {
    u.burnTick = (u.burnTick || 0) - dt;
    if (u.burnTick <= 0) { u.burnTick = 0.5; hurt(u, u.role === 'hero' ? 6 : 4, { raw: true, quiet: true, src: u.lastHitBy && u.lastHitBy.alive ? u.lastHitBy : null }); }
    if (Math.random() < dt * 20) fx.add.spawn(u.pos.x + R(-0.3, 0.3), R(0.3, 1), u.pos.z + R(-0.3, 0.3), 0, R(1, 2), 0, R(0.3, 0.5), 0.5, 0.15, PAL.fire.core, PAL.fire.end, 1);
  }
  if (st.bleed > 0) {
    u.bleedTick = (u.bleedTick || 0) - dt;
    if (u.bleedTick <= 0) { u.bleedTick = 0.5; hurt(u, u.walk > 0.3 ? 5 : 3, { raw: true, quiet: true }); }
    if (Math.random() < dt * 10) fx.smoke.spawn(u.pos.x + R(-0.2, 0.2), R(0.5, 0.9), u.pos.z + R(-0.2, 0.2), R(-0.3, 0.3), 0.5, R(-0.3, 0.3), 0.6, 0.18, 0.08, PAL.blood.mid, PAL.blood.end, -6, 0.5, 1);
  }
  if (st.stun > 0 && Math.random() < dt * 14) {
    const a = G.time * 8 + Math.random(), hp = headPos(u, 0.15);
    fx.add.spawn(hp.x + Math.cos(a) * 0.35, hp.y, hp.z + Math.sin(a) * 0.35, 0, 0, 0, 0.3, 0.22, 0.1, new THREE.Color('#fff7a0'), new THREE.Color('#ffc020'));
  }
}
function physics(u, dt) {
  if (u.vy || u.yOff > 0) {
    if (!u.yLock) {
      u.vy -= 28 * dt;
      u.yOff += u.vy * dt;
      if (u.yOff <= 0) {
        u.yOff = 0;
        if (u.vy < -4) { fx.burst(V(u.pos.x, 0.15, u.pos.z), 8, { speed: [1, 2.5], up: 0.1, life: [0.4, 0.8], s: [0.5, 1.2], c0: PAL.dust.smoke, c1: PAL.dust.smoke, smoke: true, a0: 0.6 }); u.status.stun = Math.max(u.status.stun || 0, 0.4); }
        u.vy = 0;
      }
    }
  }
  u.vel.multiplyScalar(Math.exp(-dt * (u.yOff > 0 ? 1.5 : 5)));
  u.pos.addScaledVector(u.vel, dt);
}
function collide(u) {
  if (u.inBunker || u.riding) return;
  const flying = u.def && u.def.flying;
  for (const o of G.units) {
    if (o === u || !o.alive || o.inBunker || o.riding) continue;
    if ((flying && o.role !== 'monster') || (o.def && o.def.flying)) continue;
    const dx = u.pos.x - o.pos.x, dz = u.pos.z - o.pos.z, d2 = dx * dx + dz * dz;
    const min = (u.m.radius * u.scale + o.m.radius * o.scale) * (o.role === 'structure' ? 0.9 : 0.55);
    if (d2 < min * min && d2 > 1e-6) {
      const d = Math.sqrt(d2), push = (min - d) * (o.role === 'structure' || o.role === 'hero' && u.role === 'monster' ? 1 : 0.5);
      u.pos.x += (dx / d) * push; u.pos.z += (dz / d) * push;
    }
  }
  // 성벽: 입구(|z|<GATE_HALF)만 통과
  if (!flying && Math.abs(u.pos.x) < 0.9 && Math.abs(u.pos.z) > GATE_HALF - 0.1) u.pos.x = u.pos.x < 0 ? -0.9 : 0.9;
  if (!flying && Math.abs(u.pos.x) < 0.9) u.pos.z = THREE.MathUtils.clamp(u.pos.z, -GATE_HALF + 0.1, GATE_HALF - 0.1);
  u.pos.z = THREE.MathUtils.clamp(u.pos.z, -23, 23);
  u.pos.x = THREE.MathUtils.clamp(u.pos.x, -44, BASE_X + 6);
}

export function updateUnits(dt) {
  const t = G.time;
  for (const u of [...G.units]) {
    if (u.role === 'structure') { updateStructure(u, dt); syncUnit(u, dt, t); continue; }
    if (!u.alive) {
      u.deadT = (u.deadT || 0) + dt;
      if (u.leaked) {
        fx.burst(V(u.pos.x, 1, u.pos.z), 20, { speed: [1, 3], life: [0.4, 0.8], s: [0.6, 0.1], c0: PAL.blood.core, c1: PAL.blood.mid });
        removeUnit(u);
        continue;
      }
      if (u.vy || u.yOff > 0) { u.vy = (u.vy || 0) - 28 * dt; u.yOff = Math.max(0, u.yOff + u.vy * dt); if (u.yOff === 0) u.vy = 0; }
      else if (u.deadT > 1.2 && (u.role === 'monster' || u.role === 'summon')) u.yOff = -(u.deadT - 1.2) * 0.8;
      if ((u.role === 'monster' || u.role === 'summon') && u.deadT > 2.4) { removeUnit(u); continue; }
      if (u.role === 'hero') {
        u.respawnT -= dt;
        if (u.respawnT <= 0 && (G.phase === 'wave' || G.phase === 'prep' || (G.phase === 'assault' && u.team === 'U'))) respawnHero(u);
      }
      syncUnit(u, dt, t);
      if (u.label) u.label.style.display = 'none';
      continue;
    }
    if (u.freeze > 0) {
      u.freeze -= dt;
      const ox = u.pos.x, oz = u.pos.z;
      u.pos.x += R(-0.05, 0.05); u.pos.z += R(-0.05, 0.05);
      syncUnit(u, 0, t);
      u.pos.x = ox; u.pos.z = oz;
      continue;
    }
    statusFx(u, dt);
    if (!u.alive) continue;
    physics(u, dt);
    let moving = false;
    if (u.role === 'monster') { u.atkT -= dt; u.busy -= dt; moving = updateMonster(u, dt); }
    else if (u.role === 'hero') moving = updateHero(u, dt);
    else if (u.role === 'summon') { u.atkT -= dt; u.busy -= dt; moving = updateSummon(u, dt); }
    if (!u.alive) continue;
    collide(u);
    u.walk += ((moving ? 1 : 0) - u.walk) * Math.min(1, dt * 8);
    if (u.role === 'hero' && u.team === 'U' && Math.random() < dt * 8) fx.add.spawn(u.pos.x + R(-0.5, 0.5), R(0.1, 1.2), u.pos.z + R(-0.5, 0.5), 0, R(0.6, 1.4), 0, R(0.6, 1.1), 0.35, 0.1, PAL.soul.core, PAL.soul.end);
    syncUnit(u, dt, t);
  }
  updateProjectiles(dt);
  updateBarrier(dt);
  updateDrakes(dt);
  if (G.core && G.core.alive) G.core.crys.forEach((c, i) => { c.rotation.y += dt * (i ? 1 : 0.5); c.position.y = (i ? 1.3 : 2.2) + Math.sin(G.time * 2 + i) * 0.1; });
}
export function respawnHero(h, at) {
  h.alive = true;
  h.hp = h.maxHp;
  h.status = {}; h.clip = null; h.yOff = 0; h.vy = 0; h.inBunker = false; h.riding = null; h.carrying = null; h.vel.set(0, 0, 0); h.busy = 0; h.lock = 0;
  const p = at || (h.team === 'S' ? h.home.clone() : V(PORTAL.x + 3, 0, R(-3, 3)));
  h.pos.copy(p);
  h.invuln = 2;
  fx.burst(V(p.x, 1, p.z), 30, { speed: [1, 3], up: 1, life: [0.6, 1.2], s: [0.5, 1.4], c0: (h.team === 'U' ? PAL.soul : PAL.dust).core, c1: (h.team === 'U' ? PAL.soul : PAL.dust).end, g: 2 });
  fx.ring(p, { r0: 0.4, r1: 2.5, life: 0.5, color: h.team === 'U' ? '#6dffb0' : '#ffe6a0', torus: true });
}
export function convertToUndead(h) {
  h.team = 'U';
  h.undeadMul = 1 + RULES.undeadBonus;
  h.crown = false;
  setUndead(h.m, true);
  refreshMaxHp(h);
  h.hp = h.maxHp;
  h.preps = {};
  h.labelName.textContent = heroName(h);
  h.label.className = 'lbl hero undead' + (h.isPlayer ? ' me' : '');
  h.cds = {};
}

export function updateLabels(dt) {
  for (const u of G.units) {
    if (!u.label) continue;
    if (!u.alive) { u.label.style.display = 'none'; continue; }
    const small = u.role === 'monster' && u.def.tier < 3;
    if (small && u.hp >= u.maxHp) { u.label.style.display = 'none'; continue; }
    const s = toScreen(headPos(u, 0.35));
    u.label.style.display = s.vis ? '' : 'none';
    u.label.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`;
    u.labelBar.style.width = Math.max(0, (u.hp / u.maxHp) * 100) + '%';
  }
  for (let i = dmgPool.length - 1; i >= 0; i--) {
    const d = dmgPool[i];
    d.t += dt;
    d.p.y += dt * 1.8; d.p.x += d.vx * dt * 0.6;
    const s = toScreen(d.p);
    d.el.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%,-50%) scale(${1 + Math.max(0, 0.3 - d.t) * 2})`;
    d.el.style.opacity = Math.min(1, (1 - d.t) * 3);
    if (d.t > 1) { d.el.remove(); dmgPool.splice(i, 1); }
  }
}
