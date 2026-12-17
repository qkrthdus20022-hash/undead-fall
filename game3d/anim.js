// 언데드 폴 - 키프레임 애니메이션 (모션 시트 참고)
// 각 클립은 기본 대기 동작 위에 더해지는 관절 회전 오프셋(라디안)이다.
// 채널: body.rx/ry/rz/y (발 기준 전신), upper.* (허리), head.*, armL.*, armR.*, legL.*, legR.*, jaw.rx, gun.rx, wings.rz
// 팔: rx 음수 = 앞/위로 듦, armR은 -x 쪽(오른손). rz는 armL +면 바깥, armR -면 바깥.

const K = (t, ch) => ({ t, ch });
const both = (rx, out = 0, extra = {}) => ({ 'armL.rx': rx, 'armR.rx': rx, 'armL.rz': out, 'armR.rz': -out, ...extra });

const COMMON = {
  hit: { dur: 0.28, keys: [K(0.06, { 'upper.rx': -0.35, 'head.rx': -0.3, 'body.y': 0.04, ...both(-0.4, 0.3) })] },
  die: { dur: 0.55, hold: true, keys: [
    K(0.12, { 'upper.rx': -0.35, 'head.rx': -0.4, ...both(-1.4, 0.5) }),
    K(0.55, { 'body.rx': -1.45, 'body.y': 0.12, 'upper.rx': -0.2, 'head.rx': -0.3, ...both(-2.4, 0.9), 'legL.rx': -0.5, 'legR.rx': -0.2 }),
  ] },
  cheer: { dur: 0.9, keys: [K(0.2, { 'body.y': 0.18, ...both(-2.8, 0.4), 'head.rx': -0.3 }), K(0.45, { 'body.y': 0, ...both(-2.6, 0.5) }), K(0.6, { 'body.y': 0.15, ...both(-2.9, 0.3) })] },
};

const CLIPS = {
  dragon: {
    // 근접: 발톱 할퀴기 (공격 시트 1행)
    claw: { dur: 0.48, keys: [
      K(0.13, { 'upper.ry': 0.55, 'upper.rx': -0.1, 'armR.rx': -1.9, 'armR.rz': -0.9, 'jaw.rx': 0.3, 'wings.rz': 0.3 }),
      K(0.24, { 'upper.ry': -0.65, 'upper.rx': 0.3, 'armR.rx': -1.1, 'armR.rz': 0.9, 'jaw.rx': 0.5, 'body.y': 0.04 }),
      K(0.34, { 'upper.ry': -0.5, 'upper.rx': 0.2, 'armR.rx': -0.8, 'armR.rz': 0.7 }),
    ] },
    // 원거리: 고개를 젖혔다 내밀며 불덩이
    spit: { dur: 0.42, keys: [
      K(0.12, { 'upper.rx': -0.2, 'head.rx': -0.45, 'jaw.rx': 0.2 }),
      K(0.2, { 'upper.rx': 0.25, 'head.rx': 0.35, 'jaw.rx': 0.7, 'wings.rz': 0.25 }),
    ] },
    // 브레스: 0.7초 숨 들이쉬기 → 1.6초 분사
    breath: { dur: 2.45, keys: [
      K(0.25, { 'upper.rx': -0.2, 'head.rx': -0.3, 'wings.rz': 0.5, ...both(-0.5, 0.4) }),
      K(0.68, { 'upper.rx': -0.42, 'head.rx': -0.6, 'jaw.rx': 0.25, 'wings.rz': 0.75, 'body.y': 0.06, ...both(-0.7, 0.7) }),
      K(0.82, { 'upper.rx': 0.32, 'head.rx': 0.25, 'jaw.rx': 0.75, 'wings.rz': -0.2, 'legL.rx': -0.35, 'legR.rx': 0.3, ...both(0.3, 0.5) }),
      K(2.2, { 'upper.rx': 0.28, 'head.rx': 0.2, 'jaw.rx': 0.7, 'wings.rz': -0.1, 'legL.rx': -0.35, 'legR.rx': 0.3, ...both(0.25, 0.5) }),
    ] },
    // 화염 장막: 고개를 좌우로 훑으며 뿜기
    spray: { dur: 1.0, keys: [
      K(0.12, { 'upper.rx': -0.15, 'head.rx': -0.3, 'head.ry': 0.6, 'jaw.rx': 0.3 }),
      K(0.25, { 'upper.rx': 0.2, 'head.rx': 0.2, 'head.ry': 0.5, 'upper.ry': 0.3, 'jaw.rx': 0.7 }),
      K(0.65, { 'upper.rx': 0.2, 'head.rx': 0.2, 'head.ry': -0.5, 'upper.ry': -0.3, 'jaw.rx': 0.7 }),
    ] },
  },
  commander: {
    shoot: { dur: 0.36, keys: [
      K(0.03, { 'upper.rx': -0.12, 'gun.rx': -0.18, 'head.rx': -0.05 }), K(0.09, {}),
      K(0.12, { 'upper.rx': -0.12, 'gun.rx': -0.18 }), K(0.18, {}),
      K(0.21, { 'upper.rx': -0.12, 'gun.rx': -0.18 }),
    ] },
    // 네이팜 예약: 무전기 → 목표 지점 가리키기
    radio: { dur: 1.1, keys: [
      K(0.18, { 'armL.rx': -1.4, 'armL.rz': -0.55, 'head.rz': 0.25, 'head.ry': 0.3, 'upper.ry': 0.2 }),
      K(0.55, { 'armL.rx': -1.45, 'armL.rz': -0.55, 'head.rz': 0.25, 'head.ry': 0.3, 'upper.ry': 0.2 }),
      K(0.72, { 'armL.rx': -0.9, 'armL.rz': 0.5, 'head.rx': -0.1, 'upper.ry': -0.3 }),
      K(0.95, { 'armL.rx': -0.9, 'armL.rz': 0.5, 'upper.ry': -0.3 }),
    ] },
    cannon: { dur: 0.55, keys: [
      K(0.05, { 'upper.rx': -0.4, 'gun.rx': -0.55, 'body.rx': -0.12, 'legR.rx': 0.45, 'legL.rx': -0.2, 'head.rx': -0.2 }),
      K(0.25, { 'upper.rx': -0.1, 'gun.rx': -0.1, 'legR.rx': 0.2 }),
    ] },
  },
  giant: {
    punch: { dur: 0.62, keys: [
      K(0.24, { 'upper.ry': 0.5, 'upper.rx': -0.15, 'armR.rx': -2.4, 'armR.rz': -0.3 }),
      K(0.34, { 'upper.ry': -0.35, 'upper.rx': 0.45, 'armR.rx': -0.8, 'armR.rz': 0.2, 'body.y': -0.05 }),
      K(0.45, { 'upper.ry': -0.3, 'upper.rx': 0.4, 'armR.rx': -0.7 }),
    ] },
    // 땅울림: 두 주먹을 치켜들고 → 내려찍기 (스킬 시트 2행)
    pound: { dur: 0.95, keys: [
      K(0.25, { 'upper.rx': -0.3, 'head.rx': -0.35, 'body.y': 0.15, ...both(-3.0, 0.35) }),
      K(0.38, { 'upper.rx': 0.75, 'head.rx': 0.2, 'body.y': -0.25, ...both(-0.9, 0.15), 'legL.rx': -0.3, 'legR.rx': 0.3 }),
      K(0.7, { 'upper.rx': 0.7, 'body.y': -0.22, ...both(-0.85, 0.15), 'legL.rx': -0.3, 'legR.rx': 0.3 }),
    ] },
    // 도약 강습: 1.0초 웅크림 → 점프(팔 머리 위) → 1.75초 착지 내려찍기
    leap: { dur: 2.4, keys: [
      K(0.9, { 'upper.rx': 0.45, 'body.y': -0.25, 'head.rx': -0.2, ...both(0.7, 0.2), 'legL.rx': -0.35, 'legR.rx': 0.35 }),
      K(1.08, { 'upper.rx': -0.35, 'head.rx': -0.3, ...both(-3.0, 0.3), 'legL.rx': 0.5, 'legR.rx': -0.45 }),
      K(1.62, { 'upper.rx': -0.45, 'head.rx': -0.2, ...both(-3.1, 0.25), 'legL.rx': 0.3, 'legR.rx': 0.3 }),
      K(1.78, { 'upper.rx': 0.8, 'head.rx': 0.2, 'body.y': -0.28, ...both(-0.8, 0.15), 'legL.rx': -0.4, 'legR.rx': 0.4 }),
      K(2.1, { 'upper.rx': 0.7, 'body.y': -0.22, ...both(-0.8, 0.15), 'legL.rx': -0.4, 'legR.rx': 0.4 }),
    ] },
    flex: { dur: 0.9, keys: [
      K(0.2, { 'upper.rx': -0.25, 'head.rx': -0.35, ...both(-1.5, 1.1) }),
      K(0.6, { 'upper.rx': -0.25, 'head.rx': -0.35, ...both(-1.7, 1.2), 'body.y': 0.05 }),
    ] },
  },
  ninja: {
    throw: { dur: 0.36, keys: [
      K(0.09, { 'armR.rx': 0.7, 'upper.ry': 0.45, 'armL.rx': -0.6 }),
      K(0.17, { 'armR.rx': -1.7, 'armR.rz': 0.4, 'upper.ry': -0.45, 'upper.rx': 0.15, 'armL.rx': 0.4 }),
    ] },
    // 술법: 인 맺기 → 양손 내밀기 (스킬 시트 1행)
    seal: { dur: 1.0, keys: [
      K(0.12, { 'armL.rx': -1.35, 'armL.rz': -0.75, 'armR.rx': -0.9, 'armR.rz': 0.75, 'head.rx': 0.1, 'body.y': -0.05 }),
      K(0.38, { 'armL.rx': -1.4, 'armL.rz': -0.8, 'armR.rx': -0.95, 'armR.rz': 0.8, 'head.rx': 0.15, 'body.y': -0.06 }),
      K(0.47, { ...both(-1.55, 0), 'armR.rx': -1.05, 'upper.rx': 0.25, 'legL.rx': -0.45, 'legR.rx': 0.35, 'body.y': -0.08 }),
      K(0.8, { ...both(-1.5, 0), 'armR.rx': -1.0, 'upper.rx': 0.2, 'legL.rx': -0.45, 'legR.rx': 0.35, 'body.y': -0.08 }),
    ] },
    // 표창 연사: 양손 번갈아 던지기
    fan: { dur: 0.62, keys: [
      K(0.05, { 'armR.rx': 0.6, 'upper.ry': 0.4 }), K(0.1, { 'armR.rx': -1.7, 'upper.ry': -0.3, 'armL.rx': 0.5 }),
      K(0.17, { 'armL.rx': -1.7, 'upper.ry': 0.35, 'armR.rx': 0.4 }), K(0.24, { 'armR.rx': -1.7, 'upper.ry': -0.35, 'armL.rx': 0.4 }),
      K(0.31, { 'armL.rx': -1.7, 'upper.ry': 0.3 }), K(0.4, { 'armR.rx': -1.6, 'upper.ry': -0.2 }),
    ] },
    vanish: { dur: 0.5, keys: [
      K(0.1, { 'body.y': -0.2, 'upper.rx': 0.5, 'armL.rx': 0.5, 'armR.rx': -0.6, 'legL.rx': -0.5, 'legR.rx': 0.4 }),
      K(0.3, { 'body.y': -0.2, 'upper.rx': 0.5, 'armL.rx': 0.5, 'armR.rx': -0.6, 'legL.rx': -0.5, 'legR.rx': 0.4 }),
    ] },
  },
  beast: {
    // 할퀴고 물어뜯기
    maul: { dur: 0.44, keys: [
      K(0.12, { 'upper.rx': -0.3, 'head.rx': -0.2, ...both(-2.3, 0.25), 'jaw.rx': 0.3 }),
      K(0.22, { 'upper.rx': 0.55, 'head.rx': 0.3, ...both(-0.7, 0.1), 'jaw.rx': 0.75, 'body.y': -0.05 }),
    ] },
    // 포효: 가슴을 펴고 팔을 벌려 울부짖기 (스킬 시트 1행)
    roar: { dur: 1.15, keys: [
      K(0.1, { 'upper.rx': 0.2, 'head.rx': 0.2, ...both(-0.3, -0.1) }),
      K(0.22, { 'upper.rx': -0.45, 'body.rx': -0.12, 'head.rx': -0.55, 'jaw.rx': 0.85, ...both(-0.7, 0.95) }),
      K(0.9, { 'upper.rx': -0.4, 'body.rx': -0.1, 'head.rx': -0.5, 'jaw.rx': 0.8, ...both(-0.75, 1.0) }),
    ] },
    // 맹수 질주: 웅크림 → 앞으로 몸을 던지며 돌진 → 물기 (스킬 시트 2·3행)
    pounce: { dur: 0.62, keys: [
      K(0.06, { 'body.y': -0.15, 'upper.rx': 0.6, ...both(0.8, 0.2), 'legL.rx': -0.4, 'legR.rx': 0.4 }),
      K(0.14, { 'body.rx': 0.3, 'upper.rx': 0.65, 'armL.rx': -1.2, 'armR.rx': 0.6, 'legL.rx': 0.6, 'legR.rx': -0.6, 'head.rx': -0.2 }),
      K(0.24, { 'body.rx': 0.3, 'upper.rx': 0.65, 'armL.rx': 0.6, 'armR.rx': -1.2, 'legL.rx': -0.6, 'legR.rx': 0.6, 'head.rx': -0.2 }),
      K(0.34, { 'body.rx': 0.25, 'upper.rx': 0.5, 'head.rx': 0.35, 'jaw.rx': 0.85, ...both(-1.4, 0.3) }),
    ] },
  },
  grunt: {
    swipe: { dur: 0.5, keys: [
      K(0.16, { 'armR.rx': -1.1, 'upper.rx': -0.2, 'upper.ry': 0.3 }),
      K(0.26, { 'armR.rx': 1.1, 'upper.rx': 0.35, 'upper.ry': -0.3 }),
    ] },
    swipe2: { dur: 0.5, keys: [
      K(0.16, { 'armL.rx': -1.1, 'upper.rx': -0.2, 'upper.ry': -0.3 }),
      K(0.26, { 'armL.rx': 1.1, 'upper.rx': 0.35, 'upper.ry': 0.3 }),
    ] },
  },
  deathknight: {
    attack: { dur: 0.8, keys: [
      K(0.28, { 'armR.rx': -2.4, 'upper.ry': 0.45, 'upper.rx': -0.15 }),
      K(0.4, { 'armR.rx': 0.5, 'upper.ry': -0.45, 'upper.rx': 0.35, 'body.y': -0.05 }),
      K(0.55, { 'armR.rx': 0.45, 'upper.ry': -0.4, 'upper.rx': 0.3 }),
    ] },
  },
  ogre: {
    attack: { dur: 0.9, keys: [
      K(0.32, { 'armR.rx': -2.7, 'upper.rx': -0.25, 'upper.ry': 0.3, 'head.rx': -0.2 }),
      K(0.44, { 'armR.rx': 0.25, 'upper.rx': 0.55, 'upper.ry': -0.2, 'body.y': -0.12 }),
      K(0.65, { 'armR.rx': 0.2, 'upper.rx': 0.5, 'body.y': -0.1 }),
    ] },
  },
  lich: {
    attack: { dur: 0.9, keys: [
      K(0.3, { 'armL.rx': -1.2, 'armL.rz': 0.2, 'head.rx': -0.25, 'body.y': 0.12, 'upper.rx': -0.1 }),
      K(0.45, { 'armL.rx': 0.4, 'upper.rx': 0.25, 'head.rx': 0.1 }),
      K(0.65, { 'armL.rx': 0.35, 'upper.rx': 0.2 }),
    ] },
  },
  dullahan: {
    attack: { dur: 0.9, keys: [
      K(0.3, { 'armL.rx': -1.4, 'armL.rz': 0.3, 'upper.rx': -0.1 }),
      K(0.65, { 'armL.rx': -1.5, 'armL.rz': 0.3, 'upper.rx': -0.1 }),
    ] },
  },
  deathdragon: {
    attack: { dur: 1.4, keys: [
      K(0.35, { 'head.rx': -0.45, 'body.rx': -0.12, 'wings.rz': 0.5 }),
      K(0.5, { 'head.rx': 0.35, 'body.rx': 0.06, 'jaw.rx': 0.7, 'wings.rz': -0.2 }),
      K(1.15, { 'head.rx': 0.3, 'body.rx': 0.05, 'jaw.rx': 0.7, 'wings.rz': -0.1 }),
    ] },
  },
};

// 용인(직립) 드래곤 전용: 드래곤 클로 (양손 교차 베기), 블레이즈 스텝 (몸을 낮추고 박차기)
CLIPS.dragon.rend = { dur: 0.5, keys: [
  K(0.1, { 'upper.rx': -0.35, 'upper.ry': 0.3, ...both(-2.7, 0.5), 'wings.rz': 0.5, 'jaw.rx': 0.3 }),
  K(0.2, { 'upper.rx': 0.55, 'upper.ry': -0.2, ...both(0.4, -0.2), 'body.y': -0.08, 'legL.rx': -0.4, 'legR.rx': 0.35, 'jaw.rx': 0.6 }),
  K(0.34, { 'upper.rx': 0.45, ...both(0.3, -0.1), 'body.y': -0.06, 'legL.rx': -0.35, 'legR.rx': 0.3 }),
] };
CLIPS.dragon.blaze = { dur: 0.5, keys: [
  K(0.12, { 'body.y': -0.15, 'upper.rx': 0.5, ...both(0.6, 0.4), 'wings.rz': 0.7 }),
  K(0.3, { 'body.y': 0.1, 'upper.rx': 0.3, ...both(0.9, 0.6), 'wings.rz': 0.9, 'head.rx': -0.2 }),
] };
// 네 발 드래곤은 같은 동작 이름을 씀 (앞발 = 팔)
CLIPS.wyrm = CLIPS.dragon;
// 소환수
const BITE = { dur: 0.45, keys: [
  K(0.12, { 'upper.rx': -0.25, 'head.rx': -0.35, 'jaw.rx': 0.6, 'body.y': 0.04 }),
  K(0.22, { 'upper.rx': 0.35, 'head.rx': 0.4, 'jaw.rx': 0, 'armL.rx': -0.8, 'armR.rx': -0.8, 'body.y': -0.04 }),
] };
CLIPS.wolfdog = { attack: BITE };
CLIPS.fox = { attack: BITE, breath: { dur: 1.2, keys: [
  K(0.25, { 'head.rx': -0.5, 'upper.rx': -0.2, 'jaw.rx': 0.2 }),
  K(0.4, { 'head.rx': 0.2, 'upper.rx': 0.2, 'jaw.rx': 0.8 }),
  K(1.0, { 'head.rx': 0.2, 'upper.rx': 0.2, 'jaw.rx': 0.8 }),
] } };
CLIPS.toad = { attack: { dur: 0.95, keys: [
  K(0.35, { 'armR.rx': -2.9, 'armL.rx': -2.7, 'upper.rx': -0.35, 'jaw.rx': 0.5, 'body.y': 0.15 }),
  K(0.48, { 'armR.rx': 0.2, 'armL.rx': 0.3, 'upper.rx': 0.6, 'jaw.rx': 0.1, 'body.y': -0.15 }),
  K(0.7, { 'armR.rx': 0.15, 'armL.rx': 0.25, 'upper.rx': 0.5, 'body.y': -0.12 }),
] } };
CLIPS.beast.bite = BITE;

export const CLIP_NAMES =(kind) => [...Object.keys(CLIPS[kind] || {}), 'hit', 'die'];
export function getClip(kind, name) {
  return (CLIPS[kind] && CLIPS[kind][name]) || COMMON[name] || null;
}

const ease = (k) => k * k * (3 - 2 * k);
function sample(clip, t, out) {
  const keys = clip.keys;
  const tt = Math.min(t, clip.dur);
  // 앞뒤에 0 키 (hold 클립은 마지막 자세 유지)
  let a = { t: 0, ch: {} }, b = null;
  for (const k of keys) { if (k.t <= tt) a = k; else { b = k; break; } }
  if (!b) b = clip.hold ? a : { t: clip.dur, ch: {} };
  const k = b.t > a.t ? ease((tt - a.t) / (b.t - a.t)) : 1;
  for (const c in a.ch) out[c] = a.ch[c] * (1 - k) + (b.ch[c] || 0) * k;
  for (const c in b.ch) if (!(c in a.ch)) out[c] = b.ch[c] * k;
  return out;
}

function applyCh(m, ch, v) {
  const dot = ch.indexOf('.');
  const part = ch.slice(0, dot), ax = ch.slice(dot + 1);
  if (part === 'wings') { for (const [w, s] of m.parts.wings || []) w.rotation.z += s * v; return; }
  const obj = part === 'body' ? m.body : part === 'upper' ? m.upper : m.parts[part];
  if (!obj) return;
  if (ax === 'y') obj.position.y += v;
  else obj.rotation[ax[1]] += v;
}

// st: { walk 0..1, clip {c, t}, squash, stun, atk }
export function animate(m, t, st) {
  for (const j of m.joints) { j.rotation.copy(j.userData.r0); j.position.y = j.userData.y0; }
  const p = m.parts, ph = m.phase, w = st.walk || 0;
  const s = Math.sin(t * 9 + ph);
  const breathe = Math.sin(t * 2.2 + ph);
  if (p.legL) {
    p.legL.rotation.x = s * 0.7 * w;
    p.legR.rotation.x = -s * 0.7 * w;
  }
  m.upper.position.y = m.hip + breathe * 0.025 + Math.abs(s) * 0.06 * w;
  m.upper.rotation.x += 0.12 * w;
  if (p.armL) {
    p.armL.rotation.x = p.armL.userData.bx - s * 0.6 * w + breathe * 0.05;
    p.armR.rotation.x = p.armR.userData.bx + s * 0.6 * w - breathe * 0.05;
  }
  if (p.head && m.kind !== 'dullahan') p.head.rotation.y += Math.sin(t * 0.7 + ph) * 0.15;
  if (st.stun > 0) {
    if (p.head) p.head.rotation.z += Math.sin(t * 7) * 0.3;
    m.upper.rotation.z += Math.sin(t * 5) * 0.1;
  }
  const sq = st.squash ?? 1;
  m.body.scale.set(m.scale * (2 - sq) ** 0.5, m.scale * sq, m.scale * (2 - sq) ** 0.5);
  for (let i = 0; i < m.flames.length; i++) {
    const f = m.flames[i];
    const k = 1 + Math.sin(t * 13 + i * 2.1) * 0.15;
    f.scale.set(k, 1 + Math.sin(t * 11 + i) * 0.25, k);
  }
  if (m.extra) m.extra(t, st);
  if (st.clip) {
    const off = sample(st.clip.c, st.clip.t, {});
    for (const c in off) applyCh(m, c, off[c]);
  }
}
