// 언데드 폴 - 게임 흐름, 입력, UI
import { THREE, V, flat, R, scene, camera, controls, composer, renderer, fx, groundPlane, focusOn, buildWorld, PORTAL, GEO, toScreen } from './core.js';
import { G, makeHero, makeMonster, updateUnits, updateLabels, castSkill, cdOf, CAST, removeUnit, respawnHero, convertToUndead, refreshMaxHp, heroName, buildGate, buildMedic, buildTank, setBarrier, buildCore, clearProjectiles, bestCluster, nearestFoe, faceTo, dmgText, headPos } from './combat.js';
import { HEROES, ELEMENTS, SK, PREP, RULES, AUGMENTS, waveList, IMG, MONSTERS, liveSkills } from './data.js';
import { autoPrep, autoPrepOne, showPrepMarker, clearPrepMarkers, installSkills, cleanupWave, setDragonForm } from './prep.js';
import { loadSheets } from './fx.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const isTouch = /[?&]touch=1/.test(location.search) || matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
document.body.classList.toggle('touch', isTouch);

// ───────────── 상태 ─────────────
const S = {
  speed: 1, follow: true, phaseT: 0, spawnQ: [], spawnT: 0, waveFailed: false, tries: RULES.assaultTries,
  augTaken: {}, structures: {}, assaultSpawnT: 0, over: false, picked: null, element: 'fire', paused: true,
};
G.input = { x: 0, z: 0 };
const timers = [];
function later(fn, ms) { timers.push({ fn, t: (ms || 0) / 1000 }); }
function runTimers(dt) { for (let i = timers.length - 1; i >= 0; i--) { const t = timers[i]; t.t -= dt; if (t.t <= 0) { timers.splice(i, 1); t.fn(); } } }
const survivors = () => G.heroes.filter((h) => h.team === 'S');
const undeads = () => G.heroes.filter((h) => h.team === 'U');
const monstersAlive = () => G.units.filter((u) => u.role === 'monster' && u.alive).length;

// ───────────── 배너, 모달 ─────────────
function banner(big, small = '', color = '#e2a44c', dur = 2.6) {
  const b = $('#banner');
  b.innerHTML = `<h2 style="color:${color}">${big}</h2>${small ? `<p>${small}</p>` : ''}`;
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  clearTimeout(banner.t); banner.t = setTimeout(() => b.classList.remove('show'), dur * 1000);
}
function modal(html) {
  const m = $('#modal');
  m.innerHTML = `<div class="box">${html}</div>`;
  m.classList.add('show');
  S.paused = true;
  return m.firstChild;
}
function closeModal() { $('#modal').classList.remove('show'); S.paused = false; }

// ───────────── 타이틀 · 영웅 선택 ─────────────
function titleScreen() {
  const box = modal(`
    <h1 class="logo">UNDEAD FALL</h1>
    <p class="sub">5명의 생존자가 길목을 지킨다. 3웨이브마다 한 명을 추방하고, 추방된 자는 언데드가 된다.</p>
    <div class="cards"></div>
    <div class="elems" hidden><span>닌자 속성</span></div>
    <div class="controls">${isTouch
      ? '왼쪽 조이스틱 이동 · 공격은 자동 · 오른쪽 1 2 3 버튼: 탭하면 자동 조준, 드래그하면 직접 조준'
      : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 이동 · 공격은 가까운 적 자동 · <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> 누른 채 마우스로 조준, 떼면 시전 · <kbd>Space</kbd> 카메라 · 휠 줌 · 우클릭 드래그 화면 이동'}</div>
    <button class="btn big" id="startBtn" disabled>영웅을 고르세요</button>`);
  box.classList.add('title');
  const cards = box.querySelector('.cards');
  for (const d of HEROES) {
    const c = el('button', 'card', `<img src="${IMG + d.img}" alt=""><b>${d.name}</b><small>${d.role}</small>
      <div class="mini">${Object.entries(d.stats).map(([k, v]) => `<span>${k}<i><s style="width:${v * 20}%"></s></i></span>`).join('')}</div>`);
    c.onclick = () => {
      S.picked = d.id;
      cards.querySelectorAll('.card').forEach((x) => x.classList.toggle('on', x === c));
      box.querySelector('.elems').hidden = d.id !== 'ninja';
      const sb = box.querySelector('#startBtn'); sb.disabled = false; sb.textContent = `${d.name}(으)로 시작`;
    };
    cards.appendChild(c);
  }
  const elems = box.querySelector('.elems');
  for (const [k, e] of Object.entries(ELEMENTS)) {
    const b = el('button', 'el' + (k === S.element ? ' on' : ''), `<b>${e.name}</b><small>${e.jutsu} — ${e.desc}</small>`);
    b.onclick = () => { S.element = k; elems.querySelectorAll('.el').forEach((x) => x.classList.toggle('on', x === b)); };
    elems.appendChild(b);
  }
  box.querySelector('#startBtn').onclick = () => { closeModal(); startGame(); };
}

function startGame() {
  const els = Object.keys(ELEMENTS);
  for (const d of HEROES) {
    const me = d.id === S.picked;
    const h = makeHero(d, me, me ? S.element : els[(Math.random() * 3) | 0]);
    G.heroes.push(h);
    if (me) G.player = h;
    if (d.id === 'dragon') setDragonForm(h, 'wyrm');
  }
  buildRoster();
  buildSkillBar();
  focusOn(G.player.pos);
  if (isTouch) tryLandscape();
  enterPrep();
}

// ───────────── 단계 전환 ─────────────
function setPhase(p) { G.phase = p; S.phaseT = 0; }

function enterPrep() {
  G.wave++;
  setPhase('prep');
  G.leaks = 0; S.waveFailed = false;
  clearPrepMarkers();
  cleanupWave();
  for (const h of G.heroes) {
    if (h.team === 'S') {
      if (!h.alive) respawnHero(h, h.home.clone());
      h.pos.copy(h.home); h.hp = h.maxHp; h.status = {};
      h.preps = {}; h.deaths = 0;
      autoPrep(h, h.isPlayer && !G.autoPlay); showPrepMarker(h);
    } else {
      h.undeadMul += RULES.undeadPerWave;
      refreshMaxHp(h);
      respawnHero(h, h.home.clone());
    }
    h.cds = {};
  }
  // 증강 구조물 재배치
  if (G.aug.gate && !(G.gate && G.gate.alive)) buildGate();
  if (G.aug.crown) {
    for (const h of G.heroes) h.crown = false;
    const s = survivors();
    const c = s[(Math.random() * s.length) | 0];
    c.crown = true;
    later(() => banner('👑 왕관', `${heroName(c)}${c.isPlayer ? '(나)' : ''}이(가) 왕관을 썼습니다. 쓰러지면 웨이브 실패!`, '#ffd23a'), 900);
  }
  S.spawnQ = waveList(G.wave);
  banner(`WAVE ${G.wave}`, G.player.team === 'S' ? '준비 단계: 준비 능력을 배치하세요' : '언데드 진영: 생존자들을 무너뜨리세요', '#e2a44c');
  showPrepPanel();
}

function startWave() {
  if (G.phase !== 'prep') return;
  hidePrepPanel();
  if (G.player.team === 'S') autoPrep(G.player, true);
  clearPrepMarkers(); // 웨이브 중엔 배치 표시를 숨겨 화면을 깔끔하게 (발동 직전 경고는 각 능력이 따로 표시)
  setPhase('wave');
  G.waveT = 0;
  G.waveMaxTier = Math.max(1, ...S.spawnQ.map((k) => MONSTERS[k].tier));
  buildSkillBar();
  S.spawnT = 0.5;
  for (const h of G.heroes) h.prepLabel = false;
  banner(`WAVE ${G.wave} 시작`, `괴물 ${S.spawnQ.length}마리 접근 중`, '#ff6a4a', 1.8);
}

function failWave(reason) {
  if (S.waveFailed) return;
  S.waveFailed = true;
  G.baseHp--;
  fx.shake += 1.2;
  banner('방어 실패!', `${reason} · 본진 내구도 ${G.baseHp}/${RULES.baseHp}`, '#ff4040', 3);
  // 남은 괴물은 본진을 돌파하고 사라짐
  S.spawnQ.length = 0;
  for (const u of [...G.units]) if (u.role === 'monster') { u.alive = false; u.leaked = true; }
  if (G.baseHp <= 0) later(() => endGame(false, '본진이 함락되었습니다'), 1800);
}

function endWave() {
  setPhase('between');
  clearPrepMarkers();
  cleanupWave();
  buildSkillBar();
  if (!S.waveFailed) banner(`WAVE ${G.wave} 방어 성공`, `침투 ${G.leaks}/${RULES.leakLimit}`, '#57ff7a');
  if (G.aug.training) for (const h of survivors()) { h.growth *= 1 + 0.06 * G.aug.training; refreshMaxHp(h); }
  for (const h of survivors()) if (h.element === 'body') { h.growth *= 1.05; refreshMaxHp(h); }
  if (G.baseHp <= 0) return;
  later(() => {
    if (S.over) return;
    if (G.wave % RULES.wavesPerVote === 0) augmentScreen();
    else enterPrep();
  }, 2200);
}

// ───────────── 증강 ─────────────
function augmentScreen() {
  setPhase('augment');
  const pool = AUGMENTS.filter((a) => !(a.once && S.augTaken[a.id]) && !(a.id === 'tank' && S.augTaken.tank) && !(a.id === 'barrier' && S.augTaken.barrier));
  const offer = pool.sort(() => Math.random() - 0.5).slice(0, 3);
  if (G.player.team !== 'S' || G.autoPlay) {
    const a = offer[(Math.random() * offer.length) | 0];
    applyAugment(a);
    banner(`${a.icon} 증강: ${a.name}`, G.player.team === 'S' ? a.desc : '생존자들이 증강을 선택했습니다', '#8fe6ff');
    later(voteScreen, G.autoPlay ? 300 : 2200);
    return;
  }
  const box = modal(`<h2>증강 선택</h2><p class="sub">생존자 전원에게 적용됩니다</p><div class="augs"></div>`);
  const wrap = box.querySelector('.augs');
  for (const a of offer) {
    const b = el('button', 'aug', `<span class="ic">${a.icon}</span><b>${a.name}</b><small>${a.desc}</small>`);
    b.onclick = () => { closeModal(); applyAugment(a); banner(`${a.icon} ${a.name}`, a.desc, '#8fe6ff'); later(voteScreen, 1500); };
    wrap.appendChild(b);
  }
}
function applyAugment(a) {
  S.augTaken[a.id] = true;
  G.aug[a.id] = (G.aug[a.id] || 0) + 1;
  G.augPicks = (G.augPicks || 0) + 1;
  if (a.id === 'human') G.heroes.forEach(refreshMaxHp);
  if (a.id === 'tank') buildTank();
  if (a.id === 'barrier') setBarrier(true);
  if (a.id === 'medic') buildMedic();
  if (a.id === 'gate') buildGate();
  renderAugList();
}
function renderAugList() {
  $('#augList').innerHTML = Object.keys(G.aug).map((id) => { const a = AUGMENTS.find((x) => x.id === id); return `<span title="${a.name}: ${a.desc}">${a.icon}</span>`; }).join('');
}

// ───────────── 추방 투표 ─────────────
function contrib(h) { return h.dmgDealt - (h.dmgAtVote || 0) + (h.kills - (h.killsAtVote || 0)) * 25; }
function botVote(voter, cands) {
  // 기여도가 낮은 쪽을 의심. 정보가 부분적이라 노이즈를 섞음
  let best = null, bs = Infinity;
  for (const c of cands) {
    if (c === voter) continue;
    const s = contrib(c) * R(0.55, 1.45) + (c.isPlayer ? R(-30, 30) : 0);
    if (s < bs) { bs = s; best = c; }
  }
  return best;
}
function voteScreen(tied) {
  setPhase('vote');
  const cands = tied || survivors();
  const voters = survivors();
  const finish = (playerPick) => {
    const tally = new Map(cands.map((c) => [c, 0]));
    for (const v of voters) {
      const pick = v.isPlayer && !G.autoPlay ? playerPick : botVote(v, cands);
      if (pick && tally.has(pick)) tally.set(pick, tally.get(pick) + 1);
    }
    const max = Math.max(...tally.values());
    const top = [...tally].filter(([, n]) => n === max).map(([c]) => c);
    showTally(tally, () => {
      if (top.length === 1) return exile(top[0]);
      if (!tied) { banner('동표!', '동표자끼리 재투표합니다', '#ffd23a'); return later(() => voteScreen(top), 1400); }
      const low = top.sort((a, b) => contrib(a) - contrib(b))[0];
      banner('다시 동표', '기여도가 가장 낮은 생존자가 추방됩니다', '#ffd23a');
      later(() => exile(low), 1400);
    });
  };
  if (G.player.team !== 'S' || G.autoPlay) return later(() => finish(null), G.autoPlay ? 100 : 600);
  const box = modal(`<h2>${tied ? '재투표' : '추방 투표'}</h2><p class="sub">익명 투표 · 자신에게는 투표할 수 없습니다. 추방된 생존자는 언데드가 됩니다.</p><div class="votes"></div>`);
  const wrap = box.querySelector('.votes');
  for (const c of cands) {
    const b = el('button', 'vote' + (c.isPlayer ? ' me' : ''), `<img src="${IMG + c.def.img}"><b>${heroName(c)}${c.isPlayer ? ' (나)' : ''}</b><small>처치 ${c.kills - (c.killsAtVote || 0)}</small>`);
    b.disabled = c.isPlayer;
    b.onclick = () => { closeModal(); finish(c); };
    wrap.appendChild(b);
  }
}
function showTally(tally, next) {
  const box = modal(`<h2>개표 결과</h2><div class="tally">${[...tally].sort((a, b) => b[1] - a[1]).map(([c, n]) => `<div><img src="${IMG + c.def.img}"><b>${heroName(c)}${c.isPlayer ? ' (나)' : ''}</b><span>${'■'.repeat(n) || '-'}</span><em>${n}표</em></div>`).join('')}</div>`);
  later(() => { closeModal(); next(); }, G.autoPlay ? 200 : 2200);
}
function exile(h) {
  for (const s of survivors()) { s.dmgAtVote = s.dmgDealt; s.killsAtVote = s.kills; }
  convertToUndead(h);
  h.home = V(PORTAL.x + 5, 0, R(-3, 3));
  respawnHero(h, h.home.clone());
  fx.burst(V(h.pos.x, 1, h.pos.z), 60, { speed: [1, 4], up: 1, life: [0.8, 1.6], s: [0.5, 1.5], c0: new THREE.Color('#6dffb0'), c1: new THREE.Color('#1a6a3a'), g: 2 });
  buildRoster();
  buildSkillBar();
  if (h.isPlayer) banner('당신은 추방되었습니다', '이제 언데드가 되어 생존자들을 공격합니다. 더 강해진 스킬을 확인하세요', '#3dff8a', 4);
  else banner(`${h.def.name} 추방`, `${heroName(h)}이(가) 괴물 진영에 합류했습니다`, '#3dff8a', 3);
  later(() => {
    if (S.over) return;
    if (survivors().length <= 2) enterAssaultPrep();
    else enterPrep();
  }, 2600);
}

// ───────────── 최종 공격 ─────────────
function enterAssaultPrep() {
  setPhase('assaultPrep');
  G.waveT = 0;
  clearPrepMarkers();
  cleanupWave();
  for (const u of [...G.units]) if (u.role === 'monster') removeUnit(u);
  clearProjectiles();
  if (!G.core) buildCore();
  G.core.hp = G.core.maxHp; G.core.alive = true;
  const zs = [-1.2, 1.2];
  survivors().forEach((h, i) => { if (!h.alive) respawnHero(h); if (!h.lastStand) { h.lastStand = true; refreshMaxHp(h); } h.home = V(2, 0, zs[i]); h.pos.copy(h.home); h.hp = h.maxHp; h.status = {}; h.cds = {}; h.preps = {}; h.deaths = 0; });
  undeads().forEach((h) => { h.home = V(PORTAL.x + 7, 0, R(-3, 3)); respawnHero(h, h.home.clone()); h.undeadMul += RULES.undeadPerWave; refreshMaxHp(h); h.hp = h.maxHp; });
  const n = RULES.assaultTries - S.tries + 1;
  banner(`최종 공격 ${n}/${RULES.assaultTries}`, `최후의 생존자 2명 · ${RULES.assaultTime / 60}분 안에 언데드 코어를 파괴하라`, '#ff9a3a', 3.5);
  S.phaseT = 0;
}
function startAssault() {
  setPhase('assault');
  S.assaultSpawnT = 1;
  G.waveT = 0;
}
function failAssault(reason) {
  if (G.phase !== 'assault') return;
  S.tries--;
  setPhase('between');
  banner('공격 실패', `${reason} · 남은 기회 ${S.tries}`, '#ff4040', 3);
  if (S.tries <= 0) return later(() => endGame(false, '최종 공격 3회 모두 실패'), 2000);
  later(() => !S.over && enterAssaultPrep(), 3000);
}

function endGame(survivorsWin, reason) {
  if (S.over) return;
  S.over = true;
  setPhase('over');
  const me = G.player.team === 'S';
  const win = survivorsWin === me;
  const rows = G.heroes.map((h) => `<div><img src="${IMG + h.def.img}"><b>${heroName(h)}${h.isPlayer ? ' (나)' : ''}</b><span>처치 ${h.kills}</span><em>피해 ${Math.round(h.dmgDealt)}</em></div>`).join('');
  const box = modal(`<h1 class="logo" style="color:${win ? '#57ff7a' : '#ff5050'}">${win ? '승리' : '패배'}</h1>
    <p class="sub">${survivorsWin ? '생존자 승리' : '언데드 승리'} · ${reason}</p><div class="tally">${rows}</div>
    <button class="btn big" onclick="location.reload()">다시 하기</button>`);
  box.classList.add('result');
}

// ───────────── 이벤트 ─────────────
G.onEvent = (type, d) => {
  if (type === 'leak' && G.phase === 'wave' && !S.waveFailed) {
    G.leaks++;
    if (G.leaks > RULES.leakLimit) failWave('괴물이 본진을 돌파했습니다');
  }
  if (type === 'heroDown') {
    if (d.crown && G.phase === 'wave') failWave('왕관을 쓴 생존자가 쓰러졌습니다');
    if (d.isPlayer) banner('쓰러졌습니다', G.phase === 'assault' && d.team === 'S' ? '이번 공격에서는 부활할 수 없습니다' : isFinite(d.respawnT) ? `${Math.round(d.respawnT)}초 뒤 부활 (웨이브당 1회)` : '이번 웨이브 부활 기회를 다 썼습니다. 아군이 웨이브를 막으면 부활합니다', '#ff6060', 2.6);
    if (G.phase === 'wave' && d.team === 'S' && survivors().every((h) => !h.alive && !isFinite(h.respawnT))) { setPhase('between'); banner('생존자 전멸', '모든 생존자가 쓰러졌습니다', '#ff4040', 3); later(() => endGame(false, '생존자 전멸'), 2200); }
    if (G.phase === 'assault' && d.team === 'S' && survivors().every((h) => !h.alive)) later(() => failAssault('생존자 전멸'), 1200);
  }
  if (type === 'skillsChanged' && d === G.player) buildSkillBar();
  if (type === 'structureDown' && d === G.core) { setPhase('between'); banner('코어 파괴!', '언데드의 본진이 무너졌습니다', '#57ff7a', 3); later(() => endGame(true, '언데드 코어 파괴'), 2500); }
};

// ───────────── 프레임 단계 로직 ─────────────
function phaseUpdate(dt) {
  S.phaseT += dt;
  if (G.phase === 'prep') {
    if (S.phaseT >= RULES.prepTime || (G.autoPlay && S.phaseT > 2)) startWave();
  } else if (G.phase === 'wave') {
    G.waveT += dt;
    S.spawnT -= dt;
    if (S.spawnQ.length && S.spawnT <= 0) {
      const k = S.spawnQ.shift();
      makeMonster(k, G.wave, V(PORTAL.x + 3, 0, R(-3.5, 3.5)));
      S.spawnT = k === 'grunt' ? R(0.5, 1.0) : 2.2;
      if (k === 'deathdragon') banner('7급 데스드래곤 출현', '', '#3dff8a', 2);
    }
    if (!S.spawnQ.length && monstersAlive() === 0 && !G.units.some((u) => u.role === 'monster')) endWave();
  } else if (G.phase === 'assaultPrep') {
    if (S.phaseT > 4) startAssault();
  } else if (G.phase === 'assault') {
    G.waveT += dt;
    S.assaultSpawnT -= dt;
    if (S.assaultSpawnT <= 0 && monstersAlive() < 14) {
      const n = RULES.assaultTries - S.tries;
      const pool = ['grunt', 'grunt', 'grunt', 'grunt', 'ogre', 'dullahan', 'deathknight', 'lich'];
      const k = Math.random() < 0.02 + n * 0.02 ? 'deathdragon' : pool[(Math.random() * pool.length) | 0];
      makeMonster(k, 9 + n, V(PORTAL.x + 3, 0, R(-4, 4)));
      S.assaultSpawnT = R(2.0, 3.0);
    }
    if (G.waveT >= RULES.assaultTime) failAssault('제한 시간 초과');
  }
}

// ───────────── 입력: 공통 ─────────────
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function groundAt(cx, cy) {
  ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const p = V();
  return ray.ray.intersectPlane(groundPlane, p) ? p : null;
}
// 화면 기준 방향을 지면 방향으로 (카메라가 돌아가도 위쪽 = 화면 위쪽)
function screenToWorldDir(sx, sy) {
  const fwd = V(); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const right = V(-fwd.z, 0, fwd.x);
  return right.multiplyScalar(sx).add(fwd.multiplyScalar(-sy));
}
const mySkill = (i) => { const h = G.player; return h && liveSkills(h)[i]; };
function clampTarget(h, id, p) {
  const s = SK[id];
  if (!s.range) return p;
  const d = flat(p).sub(flat(h.pos));
  if (d.length() > s.range) d.setLength(s.range);
  return flat(h.pos).add(d);
}
function autoTarget(h, id) {
  const s = SK[id];
  if (id === 'blink') { const f = nearestFoe(h, 6); const away = f ? flat(h.pos).sub(flat(f.pos)).setLength(s.range) : screenToWorldDir(0, -1).setLength(s.range); return flat(h.pos).add(away); }
  const c = bestCluster(h, s.range, s.r || 2.5);
  if (c) return c.p;
  const f = nearestFoe(h, 30);
  if (f) return clampTarget(h, id, f.pos);
  return flat(h.pos).add(V(-Math.min(6, s.range), 0, 0));
}
function tryCast(i, p) {
  const h = G.player, id = mySkill(i);
  if (!id || !h.alive || (G.phase !== 'wave' && G.phase !== 'assault')) return;
  if ((h.cds[id] || 0) > 0) { flashSkill(i); return; }
  if (h.busy > 0) return;
  castSkill(h, id, p ? clampTarget(h, id, p) : autoTarget(h, id));
}

// 조준 표시
const aimMat = new THREE.MeshBasicMaterial({ color: '#4fd2ff', transparent: true, opacity: 0.25, depthWrite: false });
const aimLine = new THREE.MeshBasicMaterial({ color: '#4fd2ff', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
const aim = { group: new THREE.Group(), range: new THREE.Mesh(GEO.rangeRing, aimLine), disc: new THREE.Mesh(GEO.disc, aimMat), rect: new THREE.Mesh(GEO.line, aimMat), wall: new THREE.Mesh(GEO.plane, aimMat), cone: null, coneA: 0 };
aim.group.add(aim.range, aim.disc, aim.rect, aim.wall);
aim.group.visible = false;
aim.group.renderOrder = 5;
scene.add(aim.group);
function showAim(kind, id, h, p) {
  aim.group.visible = true;
  const s = kind === 'prep' ? PREP[id] : SK[id];
  aim.range.visible = !!s.range; aim.range.scale.setScalar(s.range || 1); aim.range.position.set(h.pos.x, 0.07, h.pos.z);
  const q = flat(h.pos);
  if (s.range) { const d = flat(p).sub(flat(h.pos)); if (d.length() > s.range) d.setLength(s.range); q.add(d); }
  const dir = flat(q).sub(flat(h.pos));
  const ang = Math.atan2(-dir.z, dir.x);
  aim.disc.visible = aim.rect.visible = aim.wall.visible = false;
  if (aim.cone) aim.cone.visible = false;
  if (s.kind === 'circle' || s.kind === 'self') { aim.disc.visible = true; aim.disc.scale.setScalar(s.r); aim.disc.position.set(q.x, 0.08, q.z); }
  else if (s.kind === 'line') { aim.rect.visible = true; aim.rect.position.set(h.pos.x, 0.08, h.pos.z); aim.rect.rotation.y = ang; aim.rect.scale.set(kind === 'prep' ? s.range : Math.max(1, dir.length()), 1, s.w); }
  else if (s.kind === 'wall') { aim.wall.visible = true; aim.wall.position.set(q.x, 0.08, q.z); aim.wall.rotation.y = ang; aim.wall.scale.set(0.9, 1, s.len); }
  else if (s.kind === 'cone') {
    if (!aim.cone || aim.coneA !== s.angle) { if (aim.cone) aim.group.remove(aim.cone); aim.cone = new THREE.Mesh(new THREE.CircleGeometry(1, 32, -s.angle / 2, s.angle).rotateX(-Math.PI / 2), aimMat); aim.coneA = s.angle; aim.group.add(aim.cone); }
    aim.cone.visible = true; aim.cone.scale.setScalar(s.range); aim.cone.position.set(h.pos.x, 0.08, h.pos.z); aim.cone.rotation.y = ang;
  }
  return q;
}
function hideAim() { aim.group.visible = false; }

// ───────────── 입력: PC (방향키 이동 · Q/W/E 누른 채 조준) ─────────────
const keys = new Set();
const mouse = { x: innerWidth / 2, y: innerHeight / 2 };
let aiming = null; // { i, id }
let prepAim = null; // 준비 능력 배치 중
addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys.add(k); e.preventDefault(); S.follow = true; }
  const idx = { 1: 0, 2: 1, 3: 2, 4: 3 }[k];
  if (idx != null && G.player && mySkill(idx)) {
    const id = mySkill(idx);
    if (SK[id].kind === 'self') tryCast(idx);
    else { aiming = { i: idx, id }; document.body.classList.add('aiming'); }
  }
  if (k === 'escape') { aiming = null; prepAim = null; hideAim(); document.body.classList.remove('aiming'); }
  if (k === ' ') { S.follow = true; if (G.player) focusOn(G.player.pos); e.preventDefault(); }
});
addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keys.delete(k);
  const idx = { 1: 0, 2: 1, 3: 2, 4: 3 }[k];
  if (aiming && aiming.i === idx) {
    const p = groundAt(mouse.x, mouse.y);
    tryCast(idx, p);
    aiming = null; hideAim(); document.body.classList.remove('aiming');
  }
});
addEventListener('blur', () => keys.clear());
function keyboardInput() {
  let sx = 0, sy = 0;
  if (keys.has('a') || keys.has('arrowleft')) sx -= 1;
  if (keys.has('d') || keys.has('arrowright')) sx += 1;
  if (keys.has('w') || keys.has('arrowup')) sy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) sy += 1;
  return { sx, sy };
}
// 좌클릭: 조준 중이면 즉시 시전, 준비 단계면 준비 능력 배치
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || e.pointerType === 'touch') return;
  const p = groundAt(e.clientX, e.clientY);
  if (!p) return;
  if (aiming) { tryCast(aiming.i, p); aiming = null; hideAim(); document.body.classList.remove('aiming'); return; }
  if (prepAim) placePrep(p);
  else tapBunker(p);
});
// 화면을 끌면 카메라 추적을 잠시 끔
controls.addEventListener('start', () => (S.follow = false));

// ───────────── 입력: 모바일 (조이스틱 + Q/W/E 드래그) ─────────────
const joy = { id: null, cx: 0, cy: 0, x: 0, y: 0 };
const JOY_R = 56;
function setupTouch() {
  controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE };
  const zone = $('#joyZone'), base = $('#joyBase'), knob = $('#joyKnob');
  const place = () => { const r = base.getBoundingClientRect(); joy.cx = r.left + r.width / 2; joy.cy = r.top + r.height / 2; };
  zone.addEventListener('pointerdown', (e) => {
    if (joy.id != null) return;
    joy.id = e.pointerId; try { zone.setPointerCapture(e.pointerId); } catch (_) { /* 합성 이벤트 */ }
    // 누른 곳으로 조이스틱이 따라옴
    base.style.left = e.clientX - zone.getBoundingClientRect().left + 'px';
    base.style.top = e.clientY - zone.getBoundingClientRect().top + 'px';
    base.classList.add('on');
    place(); move(e);
  });
  const move = (e) => {
    if (e.pointerId !== joy.id) return;
    let dx = e.clientX - joy.cx, dy = e.clientY - joy.cy;
    const d = Math.hypot(dx, dy);
    if (d > JOY_R) { dx *= JOY_R / d; dy *= JOY_R / d; }
    joy.x = dx / JOY_R; joy.y = dy / JOY_R;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    S.follow = true;
  };
  zone.addEventListener('pointermove', move);
  const up = (e) => {
    if (e.pointerId !== joy.id) return;
    joy.id = null; joy.x = joy.y = 0;
    knob.style.transform = '';
    base.classList.remove('on'); base.style.left = base.style.top = '';
  };
  zone.addEventListener('pointerup', up);
  zone.addEventListener('pointercancel', up);
  // 준비 단계 배치: 화면 탭
  let tap = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') tap = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!tap || e.pointerType !== 'touch') return;
    if (Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 12 && performance.now() - tap.t < 400) { const p = groundAt(e.clientX, e.clientY); if (p) { if (prepAim) placePrep(p); else tapBunker(p); } }
    tap = null;
  });
}
// 스킬 버튼: 탭 = 자동 조준, 드래그 = 직접 조준 (버튼 중앙에서 멀수록 멀리), 취소 영역에 놓으면 취소
function bindTouchSkills() {
  const MAXD = 90;
  document.querySelectorAll('#touchSkills .tsk').forEach((b) => {
    const i = +b.dataset.i;
    let st = null;
    b.addEventListener('pointerdown', (e) => {
      const id = mySkill(i);
      if (!id) return;
      try { b.setPointerCapture(e.pointerId); } catch (_) { /* 합성 이벤트 */ }
      const r = b.getBoundingClientRect();
      st = { id: e.pointerId, cx: r.left + r.width / 2, cy: r.top + r.height / 2, dx: 0, dy: 0, sk: id };
      b.classList.add('press');
    });
    b.addEventListener('pointermove', (e) => {
      if (!st || e.pointerId !== st.id) return;
      st.dx = e.clientX - st.cx; st.dy = e.clientY - st.cy;
      const d = Math.hypot(st.dx, st.dy);
      const s = SK[st.sk];
      $('#cancelZone').classList.toggle('show', d > 14);
      $('#cancelZone').classList.toggle('hot', overCancel(e));
      if (d > 14 && s.kind !== 'self') {
        const k = Math.min(1, d / MAXD);
        const dir = screenToWorldDir(st.dx / d, st.dy / d);
        st.p = flat(G.player.pos).add(dir.multiplyScalar(k * s.range));
        showAim('skill', st.sk, G.player, st.p);
      }
    });
    const end = (e) => {
      if (!st || e.pointerId !== st.id) return;
      const d = Math.hypot(st.dx, st.dy);
      const cancel = overCancel(e);
      $('#cancelZone').classList.remove('show', 'hot');
      b.classList.remove('press');
      hideAim();
      if (!cancel && e.type === 'pointerup') tryCast(i, d > 14 && SK[st.sk].kind !== 'self' ? st.p : null);
      st = null;
    };
    b.addEventListener('pointerup', end);
    b.addEventListener('pointercancel', end);
  });
}
function overCancel(e) { const r = $('#cancelZone').getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; }
function tryLandscape() {
  try { if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {}); } catch (e) { /* 지원 안 함 */ }
}

// 사령관: 내 벙커를 터치하면 들어가고, 안에서 다시 터치하면 나옴
function tapBunker(p) {
  const h = G.player;
  const b = h && h.bunker;
  if (!b || !b.alive || h.team !== 'S' || !h.alive) return;
  if (Math.hypot(p.x - b.pos.x, p.z - b.pos.z) > 2.2) return;
  h.bunkerWant = !h.inBunker;
  if (h.bunkerWant) dmgText(V(b.pos.x, 2.6, b.pos.z), '벙커로 이동', '#ffd27a');
}

// ───────────── 준비 능력 UI ─────────────
function showPrepPanel() {
  const p = $('#prep');
  const h = G.player;
  if (h.team !== 'S') { p.innerHTML = `<b>언데드 대기 중</b><small>웨이브가 시작되면 포탈에서 출격합니다</small><button class="btn" id="readyBtn">바로 시작</button>`; }
  else {
    const forms = h.def.id === 'dragon'
      ? `<div class="prow forms"><span>형태 (이번 웨이브)</span><button class="pbtn" data-form="wyrm"><b>용 모드</b><small>브레스 · 화염 장막</small></button><button class="pbtn" data-form="kin"><b>용인 모드</b><small>드래곤 클로 · 블레이즈 스텝</small></button></div>` : '';
    p.innerHTML = `<b>준비 능력 ${h.def.prep.length}개 모두 발동</b><small>${isTouch ? '능력 버튼을 끌어서 원하는 곳에 놓기' : '능력 버튼을 끌어서 지면에 놓기 (또는 누르고 지면 클릭)'}</small>
      ${forms}
      <div class="preps">${h.def.prep.map((id) => `<button class="pbtn" data-id="${id}"><i class="st"></i><b>${PREP[id].name}</b><em>${PREP[id].at ? `시작 ${PREP[id].at}초 후` : '시작 즉시'}</em><small>${PREP[id].desc}</small></button>`).join('')}</div>
      <div class="prow allies" hidden></div>
      <div class="pnow"></div>
      <button class="btn" id="readyBtn">준비 완료</button>`;
    p.querySelectorAll('[data-form]').forEach((b) => {
      b.classList.toggle('on', (h.form || 'wyrm') === b.dataset.form);
      b.onclick = () => { setDragonForm(h, b.dataset.form); p.querySelectorAll('[data-form]').forEach((x) => x.classList.toggle('on', x === b)); buildSkillBar(); };
    });
    const allies = p.querySelector('.allies');
    const pick = (id, first) => {
      const k = PREP[id].kind;
      h.prepsOff = h.prepsOff || {};
      // 아군 태우기 같은 선택형은 누를 때마다 켜기/끄기
      if (k === 'ally' && !first) {
        if (h.preps[id]) { delete h.preps[id]; h.prepsOff[id] = true; clearPrepMarkers(); showPrepMarker(h); }
        else { h.prepsOff[id] = false; const c = autoPrepOne(h, id); if (c) setPrep(c); }
      }
      prepAim = id;
      allies.hidden = k !== 'ally' || !h.preps[id];
      if (k === 'none' && !h.preps[id]) setPrep({ id, p: flat(h.pos), from: flat(h.pos), done: false });
      prepStatus();
      if (k === 'ally' && h.preps[id]) {
        allies.innerHTML = '<span>태울 아군 선택</span>';
        for (const a of survivors()) {
          if (a === h) continue;
          const b = el('button', 'pbtn' + (h.preps[id] && h.preps[id].ally === a ? ' on' : ''), `<b>${a.def.name}</b>`);
          b.onclick = () => { setPrep({ id, p: flat(a.pos), from: flat(h.pos), ally: a, done: false }); allies.querySelectorAll('.pbtn').forEach((x) => x.classList.toggle('on', x === b)); };
          allies.appendChild(b);
        }
      }
    };
    p.querySelectorAll('.pbtn[data-id]').forEach((b) => {
      b.onclick = () => { if (b.dragged) { b.dragged = false; return; } pick(b.dataset.id); };
      bindPrepDrag(b, p);
    });
    pick(h.def.prep[0], true);
  }
  p.querySelector('#readyBtn').onclick = startWave;
  p.classList.add('show');
}
// 준비 능력 버튼을 끌어서 지면에 놓으면 그 자리에 설치
// 일자형(코끼리 떼·브레스·화염 장막 방향)은 지금 캐릭터 위치에서 손가락을 놓은 지점 방향으로 발동
// 패널 위로 되돌려 놓으면 취소
function bindPrepDrag(b, panel) {
  const id = b.dataset.id, k = PREP[id].kind;
  if (k === 'none' || k === 'ally') return;
  let st = null;
  b.addEventListener('pointerdown', (e) => {
    if (G.phase !== 'prep' || !G.player || G.player.team !== 'S') return;
    try { b.setPointerCapture(e.pointerId); } catch (_) { /* 합성 이벤트 */ }
    st = { id: e.pointerId, x: e.clientX, y: e.clientY, drag: false, p: null };
  });
  b.addEventListener('pointermove', (e) => {
    if (!st || e.pointerId !== st.id) return;
    if (!st.drag && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 14) { st.drag = true; prepAim = id; prepStatus(); document.body.classList.add('aiming'); }
    if (!st.drag) return;
    const r = panel.getBoundingClientRect();
    const over = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
    const g = over ? null : groundAt(e.clientX, e.clientY);
    st.p = g;
    if (g) showAim('prep', id, G.player, g); else hideAim();
  });
  const end = (e) => {
    if (!st || e.pointerId !== st.id) return;
    const s = st; st = null;
    if (!s.drag) return; // 그냥 누른 것: onclick(선택)이 처리
    b.dragged = true; setTimeout(() => (b.dragged = false), 300);
    hideAim(); document.body.classList.remove('aiming');
    if (e.type === 'pointerup' && s.p) { prepAim = id; placePrep(s.p); }
  };
  b.addEventListener('pointerup', end);
  b.addEventListener('pointercancel', end);
}
function hidePrepPanel() { $('#prep').classList.remove('show'); prepAim = null; hideAim(); }
function placePrep(p) {
  const h = G.player;
  if (G.phase !== 'prep' || h.team !== 'S') return;
  const d = PREP[prepAim];
  if (d.kind === 'none' || d.kind === 'ally') return;
  const q = flat(p);
  if (d.range) { const v = q.clone().sub(flat(h.pos)); if (v.length() > d.range) v.setLength(d.range); q.copy(flat(h.pos).add(v)); }
  setPrep({ id: prepAim, p: q, from: flat(h.pos), done: false });
  dmgText(V(q.x, 0.8, q.z), PREP[prepAim].name, '#57ff7a');
}
function setPrep(c) {
  const h = G.player;
  h.preps[c.id] = c;
  clearPrepMarkers();
  for (const x of survivors()) showPrepMarker(x);
  prepStatus();
}
function prepStatus() {
  const h = G.player, n = $('#prep .pnow');
  if (!n) return;
  // 모든 능력이 배치(사용)됨을 표시, 지금 위치를 고치는 능력은 따로 강조
  document.querySelectorAll('#prep .pbtn[data-id]').forEach((b) => {
    const id = b.dataset.id, c = h.preps[id], k = PREP[id].kind;
    b.classList.toggle('set', !!c);
    b.classList.toggle('edit', id === prepAim);
    b.querySelector('.st').textContent = (c ? '✔ 사용' : k === 'ally' ? '✕ 끔' : '· 미배치') + (id === prepAim && k !== 'none' ? (k === 'ally' ? ' · 아군 선택 ▼' : ' · 위치 수정 중') : '');
  });
  const cur = PREP[prepAim];
  n.textContent = cur ? `${cur.name}: ${cur.desc}` : '';
}

// ───────────── HUD ─────────────
function buildRoster() {
  const r = $('#roster');
  r.innerHTML = '';
  for (const h of G.heroes) {
    const d = el('div', 'rost' + (h.team === 'U' ? ' ud' : '') + (h.isPlayer ? ' me' : ''), `<img src="${IMG + h.def.img}"><i><s></s></i><span></span><em></em>`);
    h.rost = d;
    r.appendChild(d);
  }
}
function buildSkillBar() {
  const h = G.player;
  const bar = $('#skillbar'), ts = $('#touchSkills');
  bar.innerHTML = ''; ts.innerHTML = '';
  ['1', '2', '3', '4'].forEach((key, i) => {
    const id = liveSkills(h)[i];
    if (!id) return;
    const s = SK[id];
    const label = id === 'fireball' && h.element ? (h.element === 'body' ? '연속 체술' : ELEMENTS[h.element].jutsu) : s.name;
    const b = el('div', 'sk' + (h.team === 'U' ? ' alt' : ''), `<kbd>${key}</kbd><b>${label}</b><small>${s.kind === 'self' ? '즉시 시전' : '조준'}</small><i></i>`);
    bar.appendChild(b);
    const t = el('button', 'tsk' + (h.team === 'U' ? ' alt' : ''), `<b>${key}</b><small>${label}</small><i></i>`);
    t.dataset.i = i;
    ts.appendChild(t);
  });
  bindTouchSkills();
}
function flashSkill(i) {
  const b = $('#skillbar').children[i], t = $('#touchSkills').children[i];
  for (const x of [b, t]) if (x) { x.classList.remove('deny'); void x.offsetWidth; x.classList.add('deny'); }
}
const PHASE_NAME = { prep: '준비', wave: '웨이브', between: '정비', augment: '증강 선택', vote: '추방 투표', assaultPrep: '최종 공격 준비', assault: '최종 공격', over: '종료', select: '선택' };
let hudT = 0;
function updateHud(dt) {
  hudT -= dt;
  if (hudT > 0) return;
  hudT = 0.1;
  const assault = G.phase === 'assault' || G.phase === 'assaultPrep';
  $('#hWave').textContent = assault ? `최종 공격 ${RULES.assaultTries - S.tries + 1}/${RULES.assaultTries}` : `${G.wave}/${RULES.maxWaves}`;
  let timer = '';
  if (G.phase === 'prep') timer = Math.ceil(RULES.prepTime - S.phaseT) + '초';
  else if (G.phase === 'wave') timer = `남은 적 ${S.spawnQ.length + monstersAlive()}`;
  else if (G.phase === 'assault') { const t = Math.max(0, RULES.assaultTime - G.waveT); timer = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')} · 코어 ${Math.ceil(G.core.hp)}`; }
  $('#hPhase').textContent = `${PHASE_NAME[G.phase] || ''} ${timer}`;
  $('#hBase').textContent = '♥'.repeat(Math.max(0, G.baseHp)) + '♡'.repeat(Math.max(0, RULES.baseHp - G.baseHp));
  $('#hLeak').textContent = `${G.leaks}/${RULES.leakLimit}`;
  for (const h of G.heroes) {
    if (!h.rost) continue;
    h.rost.querySelector('s').style.width = (h.alive ? (h.hp / h.maxHp) * 100 : 0) + '%';
    h.rost.querySelector('span').textContent = h.alive ? (h.crown ? '👑' : '') : isFinite(h.respawnT) ? Math.max(0, Math.ceil(h.respawnT)) || '✕' : '✕';
    h.rost.querySelector('em').textContent = h.kills;
    h.rost.classList.toggle('dead', !h.alive);
  }
  const h = G.player;
  if (!h) return;
  $('#myHp s').style.width = (h.alive ? (h.hp / h.maxHp) * 100 : 0) + '%';
  $('#myHp b').textContent = h.alive ? `${Math.ceil(h.hp)} / ${Math.round(h.maxHp)}` : isFinite(h.respawnT) ? `부활 대기 ${Math.max(0, Math.ceil(h.respawnT))}` : '웨이브 종료 시 부활';
  liveSkills(h).forEach((id, i) => {
    const cd = h.cds[id] || 0, full = cdOf(h, id);
    for (const box of [$('#skillbar'), $('#touchSkills')]) {
      const b = box.children[i];
      if (!b) continue;
      b.querySelector('i').style.height = (cd > 0 ? (cd / full) * 100 : 0) + '%';
      b.classList.toggle('cd', cd > 0);
    }
  });
}

// ───────────── 메인 루프 ─────────────
const clock = new THREE.Clock();
const camOff = V();
function frame(dt, draw = true) {
  runTimers(dt);
  if (!S.paused) {
    G.time += dt;
    // 이동 입력 (카메라 기준)
    if (G.player) {
      const k = keyboardInput();
      const sx = k.sx || joy.x, sy = k.sy || joy.y;
      if (sx || sy) { const w = screenToWorldDir(sx, sy); G.input.x = w.x; G.input.z = w.z; }
      else G.input.x = G.input.z = 0;
    }
    phaseUpdate(dt);
    updateUnits(dt);
    fx.update(dt);
  }
  if (!draw) return;
  // 카메라 추적
  if (G.player && S.follow) {
    const p = G.player.pos;
    const off = camera.position.clone().sub(controls.target);
    controls.target.lerp(V(p.x, 0, p.z), 1 - Math.exp(-dt * 5));
    camera.position.copy(controls.target).add(off);
  }
  controls.update();
  if (aiming && G.player) showAim('skill', aiming.id, G.player, groundAt(mouse.x, mouse.y) || G.player.pos);
  else if (prepAim && G.phase === 'prep' && !isTouch && G.player.team === 'S' && PREP[prepAim].kind !== 'none' && PREP[prepAim].kind !== 'ally') showAim('prep', prepAim, G.player, groundAt(mouse.x, mouse.y) || G.player.pos);
  else if (!isTouch) hideAim();
  camOff.set(R(-1, 1), R(-1, 1), R(-1, 1)).multiplyScalar(fx.shake * 0.12);
  camera.position.add(camOff);
  composer.render();
  camera.position.sub(camOff);
  updateLabels(dt);
  updateHud(dt);
}
function tick() {
  requestAnimationFrame(tick);
  const raw = Math.min(clock.getDelta(), 0.05);
  // 근접 대기술 연출: 잠깐 전체 시간이 느려짐 (실시간 기준)
  let slow = 1;
  if (G.slowmo > 0) { G.slowmo -= raw; slow = 0.18; }
  frame(raw * S.speed * slow);
}

// 좌측 상단 메뉴: 열면 일시정지
let menuPaused = false;
function setMenu(open) {
  $('#menu').classList.toggle('show', open);
  if (open && !S.paused) { S.paused = true; menuPaused = true; }
  if (!open && menuPaused) { S.paused = false; menuPaused = false; }
}
$('#menuBtn').onclick = () => setMenu(!$('#menu').classList.contains('show'));
$('#menuResume').onclick = () => setMenu(false);
$('#menuRestart').onclick = () => { if (confirm('처음부터 다시 시작할까요? 진행 상황은 사라집니다.')) location.reload(); };

// 상단 버튼
$('#speedBtn').onclick = () => { S.speed = S.speed === 1 ? 2 : 1; $('#speedBtn').textContent = `속도 ${S.speed}×`; };

// 시작
(async () => {
  await buildWorld();
  await loadSheets('./fx/').catch((e) => console.warn('이펙트 시트 로드 실패', e));
  installSkills();
  $('#loading').classList.add('done');
  if (isTouch) setupTouch();
  G.phase = 'select';
  titleScreen();
  tick();
})();

// 테스트용 핸들
window.__game = {
  G, S, CAST, camera, controls, fx, makeMonster, V,
  step(sec, sub = 1 / 30) { for (let t = 0; t < sec; t += sub) frame(sub * S.speed, false); frame(0.0001, true); },
  quickStart(id = 'dragon', auto = true) { S.picked = id; G.autoPlay = auto; closeModal(); startGame(); },
  jumpAssault() {
    timers.length = 0; closeModal(); hidePrepPanel();
    for (const u of [...G.units]) if (u.role === 'monster') removeUnit(u);
    survivors().filter((h) => !h.isPlayer).slice(0, 3).forEach((h) => { convertToUndead(h); h.home = V(PORTAL.x + 5, 0, R(-3, 3)); });
    buildRoster(); buildSkillBar(); G.wave = 9; enterAssaultPrep();
  },
};
