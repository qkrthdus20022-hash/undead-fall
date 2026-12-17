// 언데드 폴 - 이펙트 시스템 (GPU 파티클, 충격파, 그을음, 섬광 조명, 화면 흔들림)
import * as THREE from 'three';

const VS = `
uniform float uScale;
attribute float size;
attribute vec4 rgba;
varying vec4 vC;
void main(){
  vC = rgba;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * uScale / max(0.5, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const FS_ADD = `
varying vec4 vC;
void main(){
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  float a = pow(1.0 - r, 1.5);
  gl_FragColor = vec4(vC.rgb * a * vC.a, 1.0);
}`;
const FS_NORM = `
varying vec4 vC;
void main(){
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  float a = smoothstep(1.0, 0.15, r);
  gl_FragColor = vec4(vC.rgb, a * vC.a);
}`;

class PSys {
  constructor(scene, max, additive) {
    this.max = max;
    this.n = 0;
    const f = (k) => new Float32Array(max * k);
    this.p = f(3); this.v = f(3); this.life = f(1); this.tot = f(1); this.s = f(2); this.c = f(6); this.g = f(1); this.dr = f(1); this.a0 = f(1);
    this.list = [[this.p, 3], [this.v, 3], [this.life, 1], [this.tot, 1], [this.s, 2], [this.c, 6], [this.g, 1], [this.dr, 1], [this.a0, 1]];
    this.geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(f(3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(f(1), 1).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(f(4), 4).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.aPos);
    this.geo.setAttribute('size', this.aSize);
    this.geo.setAttribute('rgba', this.aCol);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 500 } }, vertexShader: VS, fragmentShader: additive ? FS_ADD : FS_NORM,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.pts = new THREE.Points(this.geo, this.mat);
    this.pts.frustumCulled = false;
    this.pts.renderOrder = additive ? 3 : 2;
    scene.add(this.pts);
  }
  spawn(x, y, z, vx, vy, vz, life, s0, s1, c0, c1, g = 0, drag = 0, a0 = 1) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z;
    this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    this.life[i] = life; this.tot[i] = life;
    this.s[i * 2] = s0; this.s[i * 2 + 1] = s1;
    this.c[i * 6] = c0.r; this.c[i * 6 + 1] = c0.g; this.c[i * 6 + 2] = c0.b;
    this.c[i * 6 + 3] = c1.r; this.c[i * 6 + 4] = c1.g; this.c[i * 6 + 5] = c1.b;
    this.g[i] = g; this.dr[i] = drag; this.a0[i] = a0;
  }
  copy(src, dst) {
    for (const [a, k] of this.list) for (let j = 0; j < k; j++) a[dst * k + j] = a[src * k + j];
  }
  update(dt) {
    let i = 0;
    const p = this.p, v = this.v;
    while (i < this.n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.copy(this.n - 1, i); this.n--; continue; }
      const d = Math.exp(-this.dr[i] * dt);
      v[i * 3] *= d; v[i * 3 + 1] = v[i * 3 + 1] * d + this.g[i] * dt; v[i * 3 + 2] *= d;
      p[i * 3] += v[i * 3] * dt; p[i * 3 + 1] += v[i * 3 + 1] * dt; p[i * 3 + 2] += v[i * 3 + 2] * dt;
      if (p[i * 3 + 1] < 0.05) { p[i * 3 + 1] = 0.05; if (v[i * 3 + 1] < 0) v[i * 3 + 1] *= -0.2; }
      i++;
    }
    const P = this.aPos.array, S = this.aSize.array, C = this.aCol.array;
    for (let j = 0; j < this.n; j++) {
      const t = 1 - this.life[j] / this.tot[j];
      P[j * 3] = p[j * 3]; P[j * 3 + 1] = p[j * 3 + 1]; P[j * 3 + 2] = p[j * 3 + 2];
      S[j] = this.s[j * 2] + (this.s[j * 2 + 1] - this.s[j * 2]) * t;
      const c = this.c;
      C[j * 4] = c[j * 6] + (c[j * 6 + 3] - c[j * 6]) * t;
      C[j * 4 + 1] = c[j * 6 + 1] + (c[j * 6 + 4] - c[j * 6 + 1]) * t;
      C[j * 4 + 2] = c[j * 6 + 2] + (c[j * 6 + 5] - c[j * 6 + 2]) * t;
      C[j * 4 + 3] = this.a0[j] * Math.min(1, t * 10) * (1 - t);
    }
    this.geo.setDrawRange(0, this.n);
    this.aPos.needsUpdate = this.aSize.needsUpdate = this.aCol.needsUpdate = true;
  }
}

const col = (s) => new THREE.Color(s);
function pal(core, mid, end, smoke, ring) {
  return { core: col(core), mid: col(mid), end: col(end), smoke: col(smoke), smoke2: col('#000000'), ring: col(ring) };
}
export const PAL = {
  fire: pal('#fff1b8', '#ff7a1c', '#7a1600', '#2c2522', '#ffb050'),
  undead: pal('#e6ffe0', '#3dff8a', '#063f22', '#16211b', '#6dffb0'),
  water: pal('#e8fbff', '#3fb4ff', '#0b2f66', '#5b7f99', '#8fd8ff'),
  dust: pal('#fff3d8', '#d9b07a', '#5a4430', '#7a6450', '#ffe0a8'),
  soul: pal('#ffffff', '#62ffb0', '#1a5a3c', '#1c2a22', '#9dffcf'),
  blood: pal('#ffd0d0', '#e0203a', '#400008', '#5a0e16', '#ff6070'),
  shadow: pal('#e8dcff', '#8a5cff', '#1c0a40', '#241a33', '#b9a0ff'),
};

const R = (a, b) => a + Math.random() * (b - a);
const ringGeo = new THREE.RingGeometry(0.86, 1, 64).rotateX(-Math.PI / 2);
const torusGeo = new THREE.TorusGeometry(1, 0.06, 6, 64).rotateX(-Math.PI / 2);
const discGeo = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);

// ───────── 스프라이트 시트 이펙트 (이펙트 폴더 → fx/*.jpg 아틀라스, 검정 배경 = 가산 합성) ─────────
const SHEETS = {};
export async function loadSheets(base) {
  const meta = await (await fetch(base + 'fx.json')).json();
  const loader = new THREE.TextureLoader();
  await Promise.all(Object.entries(meta).map(async ([k, m]) => {
    const tex = await loader.loadAsync(base + k + '.jpg');
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    SHEETS[k] = { ...m, tex };
  }));
}
export const hasSheet = (k) => !!SHEETS[k];
const groundPlaneGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const streakGeo = new THREE.PlaneGeometry(1, 1);
let _streak = null;
function streakTex() {
  if (_streak) return _streak;
  const c = document.createElement('canvas'); c.width = 256; c.height = 32;
  const g = c.getContext('2d'), img = g.createImageData(256, 32);
  for (let x = 0; x < 256; x++) for (let y = 0; y < 32; y++) {
    const u = x / 255, v = Math.abs(y - 15.5) / 16;
    const taper = Math.sin(Math.PI * u) ** 0.6 * (0.4 + 0.6 * u);   // 끝으로 갈수록 굵고 밝음
    const core = Math.max(0, 1 - v / (0.25 + 0.75 * taper)) ** 2;
    const a = Math.round(255 * Math.min(1, core * taper * 1.4));
    const i = (y * 256 + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = a; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  _streak = new THREE.CanvasTexture(c); _streak.colorSpace = THREE.SRGBColorSpace;
  return _streak;
}

export class FX {
  // name: 시트 이름, pos: 위치. size: 높이(월드 단위), dur: 재생 시간, ground: 바닥에 눕힘
  sprite(name, pos, { size = 3, dur = 1, ground = false, rot = 0, color = '#ffffff', anchor = 0.3, from = 0, to, loop = 0, opacity = 1, follow, stretch = 1 } = {}) {
    const S = SHEETS[name];
    if (!S) return null;
    const tex = S.tex.clone();
    tex.repeat.set(1 / S.cols, 1 / S.rows);
    const end = Math.min(to ?? S.frames, S.frames);
    const setFrame = (f) => { const c = f % S.cols, r = Math.floor(f / S.cols); tex.offset.set(c / S.cols, 1 - (r + 1) / S.rows); };
    setFrame(from);
    const matP = { map: tex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity };
    let obj;
    if (ground) {
      obj = new THREE.Mesh(groundPlaneGeo, new THREE.MeshBasicMaterial({ ...matP, side: THREE.DoubleSide }));
      obj.scale.set(size * S.aspect * stretch, 1, size);
      obj.rotation.y = rot;
      obj.position.set(pos.x, (pos.y || 0) + 0.12, pos.z);
    } else {
      obj = new THREE.Sprite(new THREE.SpriteMaterial({ ...matP, rotation: rot }));
      obj.center.set(0.5, anchor);
      obj.scale.set(size * S.aspect, size, 1);
      obj.position.copy(pos);
    }
    obj.renderOrder = 6;
    const n = end - from;
    return this.anim(obj, dur * (loop || 1), (k) => {
      const kk = loop ? (k * loop) % 1 : k;
      setFrame(from + Math.min(n - 1, Math.floor(kk * n)));
      if (follow) obj.position.copy(follow());
      obj.material.opacity = opacity * Math.min(1, (1 - k) * 8);
    });
  }
  constructor(scene) {
    this.scene = scene;
    this.add = new PSys(scene, 12000, true);
    this.smoke = new PSys(scene, 5000, false);
    this.tasks = [];
    this.objs = [];
    this.shake = 0;
    this.lights = [];
    for (let i = 0; i < 6; i++) {
      const l = new THREE.PointLight('#ff8a3a', 0, 16, 1.6);
      scene.add(l);
      this.lights.push({ l, t: 1, dur: 1, peak: 0 });
    }
  }
  setScale(px) { this.add.mat.uniforms.uScale.value = px; this.smoke.mat.uniforms.uScale.value = px; }
  task(dur, fn, done) { const t = { t: 0, dur, fn, done }; this.tasks.push(t); return t; }
  after(delay, fn) { return this.task(delay, null, fn); }

  light(pos, color, peak, dur) {
    let best = this.lights[0];
    for (const L of this.lights) if (L.dur - L.t < best.dur - best.t) best = L;
    best.l.position.copy(pos);
    best.l.color.set(color);
    best.peak = peak; best.t = 0; best.dur = dur;
    return best;
  }
  anim(obj, life, upd) {
    this.scene.add(obj);
    this.objs.push({ obj, t: 0, life, upd });
    return obj;
  }
  ring(pos, { r0 = 0.3, r1 = 4, life = 0.5, color = '#ffffff', y = 0.1, torus = false, opacity = 1 } = {}) {
    const m = new THREE.Mesh(torus ? torusGeo : ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(pos.x, y, pos.z);
    return this.anim(m, life, (k) => {
      const e = 1 - (1 - k) ** 3;
      m.scale.setScalar(r0 + (r1 - r0) * e);
      if (torus) m.scale.y = 1 + 3 * (1 - k);
      m.material.opacity = opacity * (1 - k);
    });
  }
  decal(pos, r, color = '#140c08', life = 9, opacity = 0.7) {
    opacity *= 0.6; // 바닥 그을림을 옅게 (화면이 지저분해지지 않게)
    const m = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(pos.x, 0.03, pos.z);
    m.scale.setScalar(r);
    m.rotation.y = Math.random() * 6;
    m.renderOrder = 1;
    return this.anim(m, life, (k) => (m.material.opacity = opacity * Math.min(1, (1 - k) * 4)));
  }
  glowDecal(pos, r, color, life, opacity = 0.6) {
    const m = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.set(pos.x, 0.06, pos.z);
    m.scale.setScalar(r);
    return this.anim(m, life, (k) => (m.material.opacity = opacity * Math.min(1, (1 - k) * 3) * (0.8 + Math.random() * 0.2)));
  }
  // 칼날 궤적: 얇고 선명한 빛줄기 (번지는 파티클 대신). dir: 진행 방향, y: 높이
  streak(pos, dir, { len = 3, w = 0.25, color = '#ffffff', life = 0.22, y, grow = 0.06, vertical = false } = {}) {
    const m = new THREE.Mesh(streakGeo, new THREE.MeshBasicMaterial({ map: streakTex(), color, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.position.set(pos.x, y ?? pos.y ?? 0.9, pos.z);
    m.rotation.order = 'YXZ';
    m.rotation.y = Math.atan2(-dir.z, dir.x);
    m.rotation.x = vertical ? 0 : -Math.PI / 2;
    m.renderOrder = 8;
    return this.anim(m, life, (k) => {
      const g = Math.min(1, k / Math.max(0.001, grow / life));
      m.scale.set(len * (0.35 + 0.65 * g), w * (1 - k) ** 1.5 + 0.01, 1);
      m.material.opacity = Math.min(1, (1 - k) * 3);
    });
  }
  // X자 타격 표시
  // 화면을 향한 칼자국 (n=1 사선 한 줄, n=2 X자, n=3 할퀸 자국)
  cross(pos, { size = 1.6, color = '#ffffff', life = 0.25, y = 1.0, tilt = R(-0.5, 0.5), n = 2, w = 0.2 } = {}) {
    for (let i = 0; i < n; i++) {
      const ang = n === 2 ? tilt + (i ? 0.75 : -0.75) : tilt + 0.75;
      const off = n === 3 ? (i - 1) * size * 0.22 : 0;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: streakTex(), color, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, rotation: ang }));
      s.position.set(pos.x + off * Math.cos(ang + Math.PI / 2) * 0.6, y + off * Math.sin(ang + Math.PI / 2), pos.z);
      s.renderOrder = 8;
      const delay = n === 3 ? i * 0.03 : 0;
      this.anim(s, life + delay, (k, dt) => {
        const t = k * (life + delay) - delay;
        if (t < 0) { s.visible = false; return; }
        s.visible = true;
        const kk = t / life, g = Math.min(1, kk / 0.25);
        s.scale.set(size * (0.3 + 0.7 * g), w * (1 - kk) ** 1.2 + 0.01, 1);
        s.material.opacity = Math.min(1, (1 - kk) * 3);
      });
    }
  }
  burst(pos, n, { speed = [2, 6], up = 0.5, life = [0.4, 0.8], s = [0.4, 1.4], c0, c1, g = 0, drag = 1.5, smoke = false, spread = 1, a0 = 1 }) {
    const sys = smoke ? this.smoke : this.add;
    // 화면이 뿌옇게 번지지 않도록 파티클 수와 연기 농도를 줄임
    n = Math.max(1, Math.round(n * (smoke ? 0.45 : 0.6)));
    if (smoke) a0 *= 0.7;
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(R(-1, 1) * spread);
      const sp = R(speed[0], speed[1]);
      const dx = Math.sin(ph) * Math.cos(th), dz = Math.sin(ph) * Math.sin(th), dy = Math.abs(Math.cos(ph)) * 0.7 + up;
      sys.spawn(pos.x, pos.y, pos.z, dx * sp, dy * sp, dz * sp, R(life[0], life[1]), s[0], s[1], c0, c1, g, drag, a0);
    }
  }
  explosion(pos, s = 1, P = PAL.fire) {
    const p = pos.clone(); p.y = Math.max(p.y, 0.3);
    this.light(p.clone().setY(1.5), P.mid, 90 * s, 0.35);
    this.burst(p, 55 * s, { speed: [3 * s, 9 * s], up: 0.6, life: [0.45, 0.9], s: [0.9 * s, 2.8 * s], c0: P.core, c1: P.end, g: 2, drag: 3, a0: 0.6 });
    this.burst(p, 30 * s, { speed: [1, 3.5 * s], up: 0.8, life: [1.3, 2.3], s: [1.2 * s, 3.8 * s], c0: P.smoke, c1: P.smoke, g: 1, drag: 1.6, smoke: true, a0: 0.75 });
    this.burst(p, 26 * s, { speed: [7, 13 * s], up: 0.9, life: [0.6, 1.1], s: [0.18, 0.1], c0: P.core, c1: P.mid, g: -16, drag: 0.6 });
    if (s >= 0.6) this.ring(p, { r0: 0.3, r1: 4.2 * s, life: 0.4, color: P.ring, torus: true, y: 0.25, opacity: 0.7 });
    this.ring(p, { r0: 0.2, r1: 2.6 * s, life: 0.25, color: P.core, opacity: 0.6 });
    this.decal(p, 1.7 * s);
    this.shake = Math.min(1.4, this.shake + 0.35 * s);
  }
  update(dt) {
    for (let i = this.tasks.length - 1; i >= 0; i--) {
      const t = this.tasks[i];
      t.t += dt;
      if (t.fn) t.fn(dt, Math.min(t.t, t.dur), t);
      if (t.t >= t.dur) { this.tasks.splice(i, 1); if (t.done) t.done(); }
    }
    for (let i = this.objs.length - 1; i >= 0; i--) {
      const o = this.objs[i];
      o.t += dt;
      const k = Math.min(1, o.t / o.life);
      o.upd(k, dt);
      if (k >= 1) {
        this.scene.remove(o.obj);
        o.obj.traverse((c) => c.material && c.material.dispose());
        this.objs.splice(i, 1);
      }
    }
    for (const L of this.lights) {
      L.t += dt;
      const k = Math.max(0, 1 - L.t / L.dur);
      L.l.intensity = L.peak * k * k;
    }
    this.add.update(dt);
    this.smoke.update(dt);
    this.shake = Math.max(0, this.shake - dt * 2.2);
  }
}
export { R };
