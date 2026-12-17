// 언데드 폴 - 게임 데이터 (밸런스 수치는 플레이 테스트에서 조정)
export const IMG = '../UndeadFall-Character-Motions1/';

export const RULES = {
  baseHp: 3,            // 본진 내구도
  leakLimit: 8,         // 웨이브당 허용 침투 수 (넘으면 웨이브 실패)
  wavesPerVote: 3,
  maxWaves: 9,
  prepTime: 30,         // 준비 단계 (초)
  heroRespawn: 10,      // 생존자 부활: 웨이브당 1회, 10초
  undeadRespawn: 15,    // 언데드 플레이어 부활
  assaultTime: 180,     // 최종 공격 제한 시간
  assaultTries: 3,
  coreHp: 2600,
  undeadBonus: 0.1,     // 전향 직후 능력치 보너스
  undeadPerWave: 0.06,  // 언데드 웨이브당 성장
};

// 능력치 1~5 단계 → 실제 수치
export function heroStats(d) {
  const s = d.stats;
  return {
    maxHp: 300 + s.체력 * 130,
    atk: 0.6 + s.공격력 * 0.15,
    armor: s.방어력 * 0.06,
    speed: 2 + s.속도 * 0.7,
    cdMul: 1.3 - s.쿨타임 * 0.1,
  };
}

// live: 실시간 스킬 (1/2/3 키). 드래곤은 준비 단계에서 고른 모드에 따라 바뀜
export const HEROES = [
  { id: 'dragon', name: '드래곤', role: '중거리 광역 공격', img: 'hero-dragon-idle.png', home: [5.4, -1.6], range: 6.5, atkCd: 1.4, type: 'beast',
    stats: { 공격력: 4, 방어력: 3.5, 속도: 2, 사거리: 3, 쿨타임: 2, 체력: 4 },
    live: ['breath', 'firewall'], liveKin: ['claw', 'blazestep'], prep: ['prepBreath', 'prepWall'],
    undead: '브레스가 초록 저주불이 되고, 지나간 자리에 저주 화염을 남김' },
  { id: 'commander', name: '사령관', role: '원거리 화력 지원', img: 'hero-commander-idle.png', home: [6.8, 1.5], range: 11, atkCd: 1.3, type: 'human',
    stats: { 공격력: 3, 방어력: 2, 속도: 2, 사거리: 5, 쿨타임: 3, 체력: 2 },
    live: ['artillery', 'napalm', 'flashbang'], prep: ['prepNapalm', 'prepBunker', 'prepTank'],
    undead: '포격이 더 강해지지만 착탄 지점이 미리 표시됨' },
  { id: 'giant', name: '거인', role: '근접 방어·제압', img: 'hero-giant-idle.png', home: [2.5, 0.2], range: 2.6, atkCd: 1.5, type: 'human',
    stats: { 공격력: 5, 방어력: 4, 속도: 1, 사거리: 2, 쿨타임: 2, 체력: 5 },
    live: ['stomp', 'leap', 'grow'], prep: ['prepLeap', 'prepQuake', 'prepWarcry'],
    undead: '더 거대해지고 넉백에 강해지지만 느려짐' },
  { id: 'ninja', name: '닌자', role: '원거리 술법 공격', img: 'hero-ninja-idle.png', home: [4.4, 2.9], range: 9, atkCd: 0.9, type: 'human',
    stats: { 공격력: 3.5, 방어력: 2, 속도: 4, 사거리: 4, 쿨타임: 4, 체력: 2 },
    live: ['fireball', 'shuriken', 'blink'], prep: ['prepTrap', 'prepShunpo', 'prepSummon', 'prepBoss'],
    undead: '그림자 이동이 짧은 거리를 여러 번 이동하는 방식으로 바뀜' },
  { id: 'beast', name: '야수', role: '근접 추격·호위', img: 'hero-beast-idle.png', home: [3.3, -2.5], range: 2.7, atkCd: 1.1, type: 'beast',
    stats: { 공격력: 4, 방어력: 3.5, 속도: 4, 사거리: 2, 쿨타임: 3, 체력: 4 },
    live: ['bite', 'roar', 'dash'], prep: ['prepElephants', 'prepRush', 'prepRide'],
    undead: '포효가 강해지는 대신 잠시 광란 상태가 됨' },
];
export const liveSkills = (h) => (h.def.id === 'dragon' && h.form === 'kin' ? h.def.liveKin : h.def.live).concat(h.warcry ? ['warcry'] : []);

// 닌자 속성 (이름은 원작 술법명과 겹치지 않게 변경)
export const ELEMENTS = {
  fire: { name: '불', jutsu: '화룡구', pal: 'fire', desc: '직선으로 불을 뿜어 화상' },
  water: { name: '물', jutsu: '수룡포', pal: 'water', desc: '물의 용이 터지며 주변으로 넉백' },
  sand: { name: '모래', jutsu: '유사폭류', pal: 'dust', desc: '지나간 자리에 모래늪, 언데드 둔화' },
  body: { name: '체술', jutsu: '연속 체술', pal: 'dust', desc: '웨이브마다 강해지고 최후의 2인에서 한계 해방' },
};

// 실시간 스킬
export const SK = {
  breath: { name: '직선 화염 브레스', kind: 'cone', range: 10, angle: 0.95, cd: 9 },
  firewall: { name: '화염 장막', kind: 'wall', range: 11, len: 6.5, cd: 12 },
  claw: { name: '드래곤 클로', kind: 'line', range: 8, w: 1.4, cd: 3 },
  blazestep: { name: '블레이즈 스텝', kind: 'self', r: 1.2, cd: 14 },
  artillery: { name: '포격 지점 지정', kind: 'circle', range: 22, r: 2, cd: 4 },
  napalm: { name: '긴급 네이팜', kind: 'circle', range: 24, r: 3.6, cd: 16 },
  flashbang: { name: '섬광탄', kind: 'circle', range: 14, r: 2.8, cd: 12 },
  stomp: { name: '땅울림', kind: 'self', r: 3, cd: 6 },
  leap: { name: '도약 강습', kind: 'circle', range: 13, r: 3.2, cd: 12 },
  grow: { name: '거대화', kind: 'self', r: 1.5, cd: 20 },
  warcry: { name: '전장함성', kind: 'self', r: 12, cd: 1 },
  fireball: { name: '속성 술법', kind: 'line', range: 13, w: 2, cd: 5 },
  shuriken: { name: '표창 연사 + 분신', kind: 'cone', range: 12, angle: 0.7, cd: 6 },
  blink: { name: '그림자 이동', kind: 'circle', range: 9, r: 0.8, cd: 5 },
  bite: { name: '깨물어 부수기', kind: 'self', r: 3, cd: 5 },
  roar: { name: '포효', kind: 'self', r: 7.5, cd: 9 },
  dash: { name: '맹수 질주', kind: 'line', range: 9, w: 2.2, cd: 6 },
};

// 준비 능력: 준비 단계에 미리 사용(배치)하고 웨이브 시작 전까지 다시 옮길 수 있음. 실시간 스킬보다 강력함
// kind: circle/cone/wall/line = 지면 지정, ally = 아군 선택, none = 지정 없음
export const PREP = {
  prepBreath: { name: '브레스 조준', kind: 'cone', range: 20, angle: 0.95, at: 10, desc: '10초간 숨을 모은 뒤 사거리 2배의 강화 브레스' },
  prepWall: { name: '화염 장막', kind: 'wall', range: 11, len: 8, at: 0, desc: '시작과 동시에 지정 구역에 20초간 거대한 불길' },
  prepNapalm: { name: '네이팜 예약', kind: 'circle', range: 30, r: 4.2, at: 20, desc: '시작 20초 뒤 지정 지점에 대규모 네이팜 폭격' },
  prepBunker: { name: '벙커 생성', kind: 'circle', range: 12, r: 1.4, at: 0, desc: '지정 위치에 기관총 벙커 건설. 벙커가 스스로 연사하고, 사령관이 들어가면 더 빠르고 강하게 사격 (벙커 체력 = 사령관 체력의 1/2)' },
  prepTank: { name: '탱크 설치', kind: 'circle', range: 12, r: 1.4, at: 0, desc: '원거리 전용 공성 탱크. 느리지만 강력한 범위 포격 (가까운 적은 못 쏨)' },
  prepLeap: { name: '도약 강습', kind: 'circle', range: 14, r: 4, at: 10, desc: '10초간 힘을 모은 뒤 하늘 높이 뛰어올라 대지를 박살냄' },
  prepQuake: { name: '땅 부수기', kind: 'circle', range: 14, r: 3.5, at: 0, desc: '시작과 함께 땅을 부숴 20초간 지나가는 적을 크게 둔화' },
  prepWarcry: { name: '전장함성', kind: 'none', at: 0, desc: '이번 웨이브 동안 4번 스킬 전장함성(쿨타임 1초) 사용 가능. 쓸 때마다 아군 공격력·속도 중첩 상승' },
  prepTrap: { name: '함정술', kind: 'circle', range: 16, r: 2, at: 0, desc: '지정 위치에 속성 술법 함정. 적이 밟으면 대폭발' },
  prepShunpo: { name: '축지의 술', kind: 'circle', range: 30, r: 1, at: 10, desc: '시작 10초 뒤, 어디에 있든 지정 위치로 순간이동하며 충격파' },
  prepSummon: { name: '소환술', kind: 'circle', range: 14, r: 1.5, at: 0, desc: '증강을 고를수록 강해짐. 1단계 늑대개 3마리 → 2단계 칼 든 거대 두꺼비 → 3단계 구미호' },
  prepBoss: { name: '보스 습격', kind: 'none', at: 0, desc: '가장 급수가 높은 언데드가 나타나면 곁으로 이동해 벼락을 내리꽂음' },
  prepElephants: { name: '코끼리 떼', kind: 'line', range: 30, w: 3, at: 15, desc: '시작 15초 뒤 코끼리 떼가 지정 방향으로 돌진' },
  prepRush: { name: '맹수 돌격', kind: 'none', at: 0, desc: '시작 후 20초 동안 이동 속도가 크게 상승하고 부딪힌 적을 튕겨냄' },
  prepRide: { name: '아군 태우기', kind: 'ally', at: 0, desc: '고른 아군을 등에 태우고 20초간 달림. 탑승 아군 공격력 2배, 야수 이동 속도 2배' },
};

// 소환수 (닌자 소환술)
export const SUMMONS = {
  wolfdog: { name: '늑대개', hp: 260, dmg: 18, speed: 4.5, range: 1.4, atkCd: 0.9, armor: 0.05, count: 3 },
  toad: { name: '거대 두꺼비', hp: 1400, dmg: 70, speed: 2.4, range: 2.6, atkCd: 1.8, armor: 0.25, count: 1, size: 1.3 },
  fox: { name: '구미호', hp: 1800, dmg: 40, speed: 3.6, range: 7, atkCd: 2.4, armor: 0.2, count: 1, size: 1.4, breath: true },
};

// 괴물 급수. size: 덩치 (이름부터 거대한 괴물은 크게)
export const MONSTERS = {
  grunt: { name: '일반 언데드', tier: 1, hp: 70, dmg: 9, speed: 1.9, range: 1.1, atkCd: 1.2, armor: 0, img: null },
  ogre: { name: '오우거', tier: 3, hp: 480, dmg: 38, speed: 1.3, range: 2.2, atkCd: 2.0, armor: 0.1, img: 'undead-ogre.png', kb: 7, size: 1.8 },
  dullahan: { name: '듀라한', tier: 4, hp: 320, dmg: 22, speed: 2.4, range: 1.5, atkCd: 1.3, armor: 0.15, img: 'undead-flame-wraith.png', charge: true, size: 1.15 },
  deathknight: { name: '데스나이트', tier: 5, hp: 700, dmg: 30, speed: 1.6, range: 2.0, atkCd: 1.5, armor: 0.3, img: 'undead-death-knight.png', stun: 0.8, size: 1.4 },
  lich: { name: '리치', tier: 6, hp: 280, dmg: 24, speed: 1.5, range: 8, atkCd: 2.2, armor: 0.05, img: 'undead-lich.png', ranged: true },
  deathdragon: { name: '데스드래곤', tier: 7, hp: 2000, dmg: 18, speed: 1.5, range: 12, atkCd: 4, armor: 0.25, img: 'undead-death-dragon.png', breath: true, boss: true, size: 4, flying: true },
};

// 웨이브 구성: 진행될수록 수와 급수가 올라감
export function waveList(w) {
  const list = [];
  const add = (k, n) => { for (let i = 0; i < n; i++) list.push(k); };
  add('grunt', 8 + w * 3);
  if (w >= 2) add('ogre', Math.floor(w / 2));
  if (w >= 3) add('dullahan', Math.floor((w - 1) / 2));
  if (w >= 4) add('deathknight', Math.floor((w - 2) / 2));
  if (w >= 5) add('lich', Math.floor((w - 3) / 2));
  if (w === 8) add('deathdragon', 1);
  if (w >= 9) add('deathdragon', 2);
  // 섞되 강한 적은 뒤쪽으로
  return list.sort((a, b) => MONSTERS[a].tier - MONSTERS[b].tier + (Math.random() - 0.5) * 3);
}
export const waveHpMul = (w) => 1 + (w - 1) * 0.11;

// 증강 10종
export const AUGMENTS = [
  { id: 'human', name: '인간형 강화', icon: '🛡️', desc: '인간형 생존자(사령관·거인·닌자)의 체력과 공격력 +20%' },
  { id: 'beastly', name: '짐승형 강화', icon: '🐾', desc: '짐승형 생존자(드래곤·야수)의 이동 속도 +20%, 돌진·넉백 +30%' },
  { id: 'drake', name: '드레이크 공습', icon: '🐉', desc: '12초마다 드레이크 무리가 적 밀집 지역에 불탄을 떨어뜨림' },
  { id: 'tank', name: '전투 탱크', icon: '🚜', desc: '방어선에 자동 사격 탱크 1대 배치' },
  { id: 'barrier', name: '전기 베리어', icon: '⚡', desc: '입구를 지나는 적을 마비시킴' },
  { id: 'training', name: '신체 단련', icon: '💪', desc: '웨이브가 끝날 때마다 모든 생존자 체력·공격력 +6%' },
  { id: 'embers', name: '잔불 확산', icon: '🔥', desc: '모든 화상 공격이 잔불을 남겨 지속 피해' },
  { id: 'crown', name: '왕관의 선택', icon: '👑', desc: '웨이브마다 생존자 1명이 왕관을 쓰고 2배 강해짐. 그가 쓰러지면 웨이브 실패', once: true },
  { id: 'gate', name: '철문 보강', icon: '🚪', desc: '입구에 철문 설치. 부서질 때 주변 적을 밀쳐냄', once: true },
  { id: 'medic', name: '의무병 기지', icon: '⛑️', desc: '방어선 뒤에 회복 장치 설치. 주변 생존자 체력 회복', once: true },
];
