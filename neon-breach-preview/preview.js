// Neon Breach - the Lantern: first original enemy, designed, animated and voiced in code.
// Standalone preview build. Nothing here is imported by the live game.
import * as THREE from './lib/three.module.js';
import { EffectComposer } from './lib/postprocessing/EffectComposer.js';
import { RenderPass } from './lib/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './lib/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './lib/postprocessing/OutputPass.js';

const qs = new URLSearchParams(location.search);
const FORCE_TOUCH = qs.get('touch') === '1';
const FORCE_SHOWCASE = qs.get('showcase') === '1';
const LOW = qs.get('q') === 'low';

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/* ------------------------------------------------------------------ audio */
class AudioKit {
  constructor() { this.ctx = null; this.ready = false; }
  start() {
    if (this.ready) return;
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.gain.value = 0.55; this.master.connect(ctx.destination);
    // one second of white noise, reused by every noisy sound
    const n = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = n;
    // ambient drone: two detuned saws under a slow lowpass
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240; lp.Q.value = 3;
    const dg = ctx.createGain(); dg.gain.value = 0.055;
    [55, 55.4, 82.5].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = i === 2 ? 'triangle' : 'sawtooth'; o.frequency.value = f;
      o.connect(lp); o.start();
    });
    lp.connect(dg); dg.connect(this.master);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.06;
    const lfoG = ctx.createGain(); lfoG.gain.value = 120;
    lfo.connect(lfoG); lfoG.connect(lp.frequency); lfo.start();
    // the Lantern's own hum, gain driven by distance in the loop
    const h = this.humOsc = ctx.createOscillator(); h.type = 'sine'; h.frequency.value = 176;
    const hv = ctx.createOscillator(); hv.frequency.value = 5.2;
    const hvg = ctx.createGain(); hvg.gain.value = 11; hv.connect(hvg); hvg.connect(h.frequency); hv.start();
    this.humGain = ctx.createGain(); this.humGain.gain.value = 0;
    const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 420; hp.Q.value = 1.2;
    h.connect(hp); hp.connect(this.humGain); this.humGain.connect(this.master); h.start();
    this.ready = true;
  }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  humLevel(v) { if (this.humGain) this.humGain.gain.value = clamp(v, 0, 0.11); }
  _noise(dur, gain, type, freq, q) {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = type || 'highpass'; f.frequency.value = freq || 900; f.Q.value = q || 0.8;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(); s.stop(ctx.currentTime + dur);
    return g;
  }
  _tone(type, f0, f1, dur, gain, delay) {
    const ctx = this.ctx, t = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.03, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
    return o;
  }
  charge(dur) { if (!this.ready) return; this._tone('sine', 260, 1500, dur, 0.10); this._noise(dur, 0.05, 'bandpass', 1800, 1.4); }
  fire() {
    if (!this.ready) return;
    this._noise(0.22, 0.30, 'highpass', 1400, 0.7);
    this._tone('sawtooth', 900, 90, 0.26, 0.18);
    this._tone('sine', 70, 45, 0.3, 0.16);
  }
  blink() { if (!this.ready) return; this._tone('square', 700, 1500, 0.09, 0.07); this._noise(0.1, 0.05, 'bandpass', 2600, 2); }
  death() {
    if (!this.ready) return;
    this._noise(0.7, 0.22, 'highpass', 900, 0.6);
    [720, 1130, 1620, 2380].forEach((f, i) => this._tone('sine', f, f * 0.72, 0.9 - i * 0.12, 0.09, i * 0.03));
    this._tone('sine', 120, 40, 0.6, 0.14);
  }
  shot() {
    if (!this.ready) return;
    this._noise(0.07, 0.20, 'highpass', 1800, 0.8);
    this._tone('square', 320, 90, 0.09, 0.08);
  }
  hurt() { if (!this.ready) return; this._tone('sine', 140, 55, 0.35, 0.20); this._noise(0.2, 0.12, 'lowpass', 500, 1); }
  hitmark() { if (!this.ready) return; this._tone('triangle', 1500, 900, 0.07, 0.05); }
  wave() { if (!this.ready) return; this._tone('triangle', 300, 620, 0.5, 0.09); this._tone('triangle', 450, 930, 0.6, 0.06, 0.12); }
}
const audio = new AudioKit();

/* ------------------------------------------------------------- renderer */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, LOW ? 1 : 1.75));
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.4;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07040f);
scene.fog = new THREE.FogExp2(0x0b0618, 0.011);

const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 400);
camera.position.set(0, 1.7, 18);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), LOW ? 0.42 : 0.55, 0.48, 0.76);
composer.addPass(bloom);
composer.addPass(new OutputPass());
composer.setSize(innerWidth, innerHeight);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setSize(innerWidth, innerHeight);
});

/* ---------------------------------------------------------------- arena */
const R = 26;                       // playable radius
const WALL = R + 1.4;
const ARENA = new THREE.Group();
scene.add(ARENA);

function glowTex() {
  const s = 128, cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const g = cv.getContext('2d');
  const rg = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  rg.addColorStop(0, 'rgba(255,255,255,1)');
  rg.addColorStop(0.28, 'rgba(255,255,255,.62)');
  rg.addColorStop(0.65, 'rgba(255,255,255,.12)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg; g.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const GLOW = glowTex();

(function buildArena() {
  // floor
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x1b1530, metalness: 0.6, roughness: 0.38 });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(WALL, 72), floorMat);
  floor.rotation.x = -Math.PI / 2; ARENA.add(floor);
  // radial neon inlay
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x6a3cff, transparent: true, opacity: 0.5 });
  [6, 12, 18, 24].forEach((r) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.045, r + 0.045, 96), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.012; ARENA.add(ring);
  });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 23), ringMat);
    spoke.position.set(Math.cos(a) * 12, 0.012, Math.sin(a) * 12); spoke.rotation.y = -a; ARENA.add(spoke);
  }
  // centre dais, the Lantern's stage
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 0.18, 40),
    new THREE.MeshStandardMaterial({ color: 0x161022, metalness: 0.7, roughness: 0.35 }));
  dais.position.y = 0.09; ARENA.add(dais);
  const daisRing = new THREE.Mesh(new THREE.RingGeometry(2.64, 2.74, 64), new THREE.MeshBasicMaterial({ color: 0xffb45a, transparent: true, opacity: 0.55 }));
  daisRing.rotation.x = -Math.PI / 2; daisRing.position.y = 0.19; ARENA.add(daisRing);
  // perimeter wall + pillars
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x221a36, metalness: 0.6, roughness: 0.45, side: THREE.DoubleSide });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(WALL, WALL, 3.2, 72, 1, true), wallMat);
  wall.position.y = 1.6; ARENA.add(wall);
  const strip = new THREE.Mesh(new THREE.CylinderGeometry(WALL - 0.02, WALL - 0.02, 0.1, 72, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xff7ad0, transparent: true, opacity: 0.75 }));
  strip.position.y = 3.1; ARENA.add(strip);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7.5, 1.1), wallMat);
    p.position.set(Math.cos(a) * (WALL + 2.4), 3.75, Math.sin(a) * (WALL + 2.4));
    p.rotation.y = -a; ARENA.add(p);
    const cap = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: i % 2 ? 0x7ff0ff : 0xb070ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    cap.scale.set(3.4, 3.4, 1); cap.position.set(p.position.x, 7.7, p.position.z); ARENA.add(cap);
  }
  // lights: cold key from above, violet fill, amber bounce from the dais
  scene.add(new THREE.HemisphereLight(0x8a9cff, 0x1a0f2a, 1.15));
  scene.add(new THREE.AmbientLight(0x5a4a86, 1.05));
  const key = new THREE.DirectionalLight(0xbfd0ff, 2.7); key.position.set(8, 18, 10); scene.add(key);
  const rim = new THREE.DirectionalLight(0xff8ad0, 1.1); rim.position.set(-10, 9, -14); scene.add(rim);
  const fill = new THREE.PointLight(0xb070ff, 260, 80, 2); fill.position.set(-14, 7, -10); scene.add(fill);
  const fill2 = new THREE.PointLight(0x7ff0ff, 200, 70, 2); fill2.position.set(16, 6, 8); scene.add(fill2);
  const warm = new THREE.PointLight(0xffb45a, 55, 34, 2); warm.position.set(0, 3.4, 0); scene.add(warm);
})();

/* --------------------------------------------------------------- lantern */
const CAGE_MAT = new THREE.MeshStandardMaterial({ color: 0x241c32, metalness: 0.92, roughness: 0.3 });
const CORE_MAT = new THREE.MeshBasicMaterial({ color: 0xffa552 });
const SHARD_MAT = new THREE.MeshBasicMaterial({ color: 0x9ff8ff });

function makeLanternBody() {
  const g = new THREE.Group();
  const cage = new THREE.Group(); g.add(cage);
  // rings
  const ringBot = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.085, 8, 26), CAGE_MAT);
  ringBot.rotation.x = Math.PI / 2; ringBot.position.y = -0.62; cage.add(ringBot);
  const ringTop = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.075, 8, 24), CAGE_MAT);
  ringTop.rotation.x = Math.PI / 2; ringTop.position.y = 0.7; cage.add(ringTop);
  // struts
  const struts = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1.34, 0.085), CAGE_MAT);
    s.position.set(Math.cos(a) * 0.47, 0.04, Math.sin(a) * 0.47);
    s.rotation.z = Math.cos(a) * 0.07; s.rotation.x = -Math.sin(a) * 0.07;
    cage.add(s); struts.push(s);
  }
  // cap and finial
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.34, 8), CAGE_MAT);
  cap.position.y = 0.94; cage.add(cap);
  // the brim: what makes its outline recognisable at range
  const brim = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.16, 16), CAGE_MAT);
  brim.position.y = 1.02; brim.rotation.z = 0.06; cage.add(brim);
  const brimLip = new THREE.Mesh(new THREE.TorusGeometry(0.93, 0.035, 6, 24), new THREE.MeshBasicMaterial({ color: 0xffb45a }));
  brimLip.rotation.x = Math.PI / 2; brimLip.position.y = 1.0; brimLip.rotation.z = 0.06; cage.add(brimLip);
  // two antennae with lit tips
  [-0.5, 0.5].forEach((x, i) => {
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 5), CAGE_MAT);
    a.position.set(x * 0.8, 1.28, 0); a.rotation.z = -x * 0.5; cage.add(a);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), new THREE.MeshBasicMaterial({ color: i ? 0x9ff8ff : 0xffb45a }));
    tip.position.set(x * 1.02, 1.5, 0); cage.add(tip);
  });
  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), CORE_MAT);
  finial.position.y = 1.16; cage.add(finial);
  // the core and its halo
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), CORE_MAT);
  g.add(core);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xffd9a0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  halo.scale.set(2.0, 2.0, 1); halo.material.opacity = 0.5; g.add(halo);
  // lens: the eye it aims with
  const lens = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 20), new THREE.MeshBasicMaterial({ color: 0x9ff6ff }));
  lens.position.z = 0.34; g.add(lens);
  const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  pupil.position.z = 0.34; g.add(pupil);
  // three orbiting shards
  const shards = [];
  for (let i = 0; i < 3; i++) {
    const sh = new THREE.Mesh(new THREE.TetrahedronGeometry(0.22, 0), SHARD_MAT);
    const holder = new THREE.Group();
    const a = (i / 3) * Math.PI * 2;
    holder.position.set(Math.cos(a) * 1.25, Math.sin(a * 1.7) * 0.26, Math.sin(a) * 1.25);
    holder.add(sh); g.add(holder); shards.push(holder);
  }
  return { g, cage, struts, core, halo, lens, pupil, shards, finial };
}

const BEAM_MAT = () => new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });

class Lantern {
  constructor(pos) {
    const b = makeLanternBody();
    this.b = b; this.g = b.g;
    this.g.position.copy(pos);
    this.baseY = 1.95;
    this.g.position.y = this.baseY;
    this.hp = 100;
    this.state = 'hover';
    this.t = 0; this.cool = rnd(1.2, 2.6);
    this.phaseT = rnd(1.5, 3.2);
    this.spin = rnd(-0.4, 0.4);
    this.dead = false;
    this.hitFlash = 0;
    scene.add(this.g);
  }
  aimAt(p) { this.g.lookAt(p.x, this.g.position.y, p.z); }
  phaseStep(target) {
    const from = this.g.position.clone();
    const dir = new THREE.Vector3(target.x - from.x, 0, target.z - from.z);
    const d = dir.length() || 1; dir.normalize();
    const step = clamp(d - rnd(7, 11), 1.5, 9);
    const np = from.clone().addScaledVector(dir, step);
    const r = Math.hypot(np.x, np.z);
    if (r > R - 3) np.multiplyScalar((R - 3) / r);
    // streak where it left, flash where it lands
    const ghost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.6, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x9ff6ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    ghost.position.copy(from); scene.add(ghost);
    fadeOut(ghost, 0.34, () => scene.remove(ghost));
    this.g.position.x = np.x; this.g.position.z = np.z;
    audio.blink();
  }
  fireAt(p) {
    const from = this.b.core.getWorldPosition(new THREE.Vector3());
    const to = new THREE.Vector3(p.x, p.y - 0.25, p.z);
    const len = from.distanceTo(to);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.03, len, 7, 1, true), BEAM_MAT());
    beam.position.copy(from).lerp(to, 0.5);
    beam.lookAt(to); beam.rotateX(Math.PI / 2);
    scene.add(beam);
    fadeOut(beam, 0.2, () => scene.remove(beam));
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xffe8bc, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    flash.scale.set(2.4, 2.4, 1); flash.position.copy(from); scene.add(flash);
    fadeOut(flash, 0.3, () => scene.remove(flash));
    audio.fire();
    const d = Math.hypot(p.x - this.g.position.x, p.z - this.g.position.z);
    if (d < 34) hurtPlayer(11);
  }
  hit(dmg) {
    if (this.dead) return;
    this.hp -= dmg; this.hitFlash = 1;
    if (this.hp <= 0) this.die();
  }
  die() {
    this.dead = true;
    audio.death();
    // shards fly off, cage falls apart, core implodes
    this.b.shards.forEach((h) => {
      const v = new THREE.Vector3(rnd(-6, 6), rnd(3, 8), rnd(-6, 6));
      const m = h.children[0];
      const world = m.getWorldPosition(new THREE.Vector3());
      scene.add(m); m.position.copy(world);
      m.userData.v = v; m.userData.spin = new THREE.Vector3(rnd(-8, 8), rnd(-8, 8), rnd(-8, 8));
      debris.push(m);
    });
    this.b.struts.forEach((s) => {
      s.userData.v = new THREE.Vector3(rnd(-3, 3), rnd(1, 5), rnd(-3, 3));
      s.userData.spin = new THREE.Vector3(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6));
      const w = s.getWorldPosition(new THREE.Vector3());
      ARENA.add(s); s.position.copy(w); debris.push(s);
    });
    fadeOut(this.b.core, 0.5);
    fadeOut(this.b.halo, 0.5);
    fadeOut(this.b.lens, 0.5);
    fadeOut(this.b.pupil, 0.5);
    fadeOut(this.b.cage, 0.7, () => scene.remove(this.g));
  }
  update(dt, time, player) {
    if (this.dead) return;
    const b = this.b;
    this.g.position.y = this.baseY + Math.sin(time * 1.7 + this.spin * 4) * 0.13;
    b.cage.rotation.y += dt * (0.5 + this.spin);
    b.shards.forEach((h, i) => {
      const a = time * 1.15 + (i / 3) * Math.PI * 2;
      const r = this.state === 'charge' ? 0.62 : 1.25;
      h.position.set(Math.cos(a) * r, Math.sin(a * 1.7 + i) * 0.24, Math.sin(a) * r);
      h.rotation.x += dt * 3; h.rotation.y += dt * 2.2;
    });
    b.core.rotation.y += dt * 1.6; b.core.rotation.x += dt * 0.9;
    const pulse = 1 + Math.sin(time * 4.2) * 0.08;
    b.core.scale.setScalar(pulse);
    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 4);
      b.core.material.color.setRGB(1, 0.75 + this.hitFlash * 0.25, 0.6 + this.hitFlash * 0.4);
    } else b.core.material.color.setRGB(1, 0.647, 0.32);

    this.aimAt(player);
    const dist = Math.hypot(player.x - this.g.position.x, player.z - this.g.position.z);

    if (this.state === 'hover') {
      this.cool -= dt; this.phaseT -= dt;
      // drift
      const dir = new THREE.Vector3(player.x - this.g.position.x, 0, player.z - this.g.position.z).normalize();
      const want = dist > 13 ? 1 : (dist < 8 ? -1 : 0);
      this.g.position.addScaledVector(dir, want * dt * 2.4);
      if (this.phaseT <= 0) { this.phaseStep(player); this.phaseT = rnd(2.0, 3.4); }
      if (this.cool <= 0 && dist < 30) {
        this.state = 'charge'; this.t = 0.95; audio.charge(0.95);
        b.halo.material.color.setHex(0xffe6b0);
      }
    } else if (this.state === 'charge') {
      this.t -= dt;
      const k = 1 - clamp(this.t / 0.95, 0, 1);
      b.halo.scale.setScalar(2.4 + k * 2.2);
      b.lens.scale.setScalar(1 + k * 1.4);
      if (this.t <= 0) {
        this.state = 'fire'; this.t = 0.12;
        this.fireAt(player);
        b.halo.scale.setScalar(2.4); b.lens.scale.setScalar(1);
        b.halo.material.color.setHex(0xffd9a0);
      }
    } else if (this.state === 'fire') {
      this.t -= dt;
      if (this.t <= 0) { this.state = 'hover'; this.cool = rnd(2.4, 3.6); }
    }
  }
}

/* ------------------------------------------------------- transient effects */
const fades = [];
function fadeOut(obj, dur, done) {
  const m = obj.material; if (!m) { if (done) done(); return; }
  const o0 = m.opacity === undefined ? 1 : m.opacity;
  fades.push({ m, o0, t: 0, dur, done, obj });
}
const debris = [];
const sparks = [];
function sparkAt(p, color) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: color || 0xffe6b0, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.position.copy(p); s.scale.setScalar(rnd(0.5, 1.1)); scene.add(s);
  sparks.push({ s, t: 0, life: rnd(0.25, 0.5) });
}

/* -------------------------------------------------------------- the player */
const player = {
  pos: new THREE.Vector3(0, 0, 17),
  yaw: 0, pitch: 0,
  hp: 100, kills: 0, wave: 1,
  fireCool: 0, kick: 0, dead: false, respawn: 0,
};
const EYE = 1.68;

function hurtPlayer(n) {
  if (player.dead) return;
  player.hp -= n; audio.hurt();
  const d = document.getElementById('dmg');
  d.style.opacity = 0.9; setTimeout(() => (d.style.opacity = 0), 130);
  if (player.hp <= 0) {
    player.hp = 0; player.dead = true; player.respawn = 1.6;
  }
  updateHud();
}

function updateHud() {
  document.getElementById('healthBar').style.width = clamp(player.hp, 0, 100) + '%';
  document.getElementById('killN').textContent = player.kills;
  document.getElementById('waveN').textContent = player.wave;
}

/* ------------------------------------------------------------ the rifle */
scene.add(camera);
const GUN = new THREE.Group();
(function buildGun() {
  const m = new THREE.MeshStandardMaterial({ color: 0x7c7c9c, metalness: 0.55, roughness: 0.45, emissive: 0x14142a });
  const hot = new THREE.MeshBasicMaterial({ color: 0xffb45a });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.15, 0.62), m);
  body.position.set(0, 0, 0); GUN.add(body);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 10), m);
  barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.01, -0.55); GUN.add(barrel);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.14), m);
  grip.position.set(0, -0.19, 0.16); grip.rotation.x = -0.22; GUN.add(grip);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.34), hot);
  rail.position.set(0, 0.1, -0.14); GUN.add(rail);
  const tip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.04), hot);
  tip.position.set(0, 0.01, -0.86); GUN.add(tip);
  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.08), m);
  sight.position.set(0, 0.14, 0.02); GUN.add(sight);
  GUN.scale.setScalar(0.58);
  GUN.position.set(0.34, -0.3, -0.5);
  camera.add(GUN);
  const gunLight = new THREE.PointLight(0xfff0d0, 9, 4, 2); gunLight.position.set(0.35, 0.25, 0.4); camera.add(gunLight);
})();

/* --------------------------------------------------------------- shooting */
const raycaster = new THREE.Raycaster();
const tracer = { mesh: null, t: 0 };
function playerShoot() {
  if (player.fireCool > 0 || player.dead) return;
  player.fireCool = 0.115;
  player.kick = 0.028;
  audio.shot();
  const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  raycaster.set(camera.getWorldPosition(new THREE.Vector3()), dir);
  raycaster.far = 80;
  let best = null, bestD = Infinity;
  for (const L of lanterns) {
    if (L.dead) continue;
    const c = L.g.position.clone(); c.y += 0;
    const sphere = new THREE.Sphere(c, 1.05);
    const hit = raycaster.ray.intersectSphere(sphere, new THREE.Vector3());
    if (hit) { const d = hit.distanceTo(camera.position); if (d < bestD) { bestD = d; best = { L, point: hit }; } }
  }
  // muzzle flash
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xfff0c0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  const origin = camera.getWorldPosition(new THREE.Vector3()).addScaledVector(dir, 0.7);
  flash.position.copy(origin); flash.scale.setScalar(0.8); scene.add(flash);
  fadeOut(flash, 0.09, () => scene.remove(flash));
  if (best) {
    best.L.hit(34);
    sparkAt(best.point, 0xfff0c8);
    for (let i = 0; i < 3; i++) sparkAt(best.point.clone().add(new THREE.Vector3(rnd(-0.4, 0.4), rnd(-0.4, 0.4), rnd(-0.4, 0.4))), 0x9ff6ff);
    audio.hitmark();
    const h = document.getElementById('hit');
    h.style.opacity = 1; setTimeout(() => (h.style.opacity = 0), 110);
    if (best.L.dead) { player.kills++; updateHud(); }
  }
}

/* ------------------------------------------------------------------ input */
const keys = {};
addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'Escape') releaseLock(); });
addEventListener('keyup', (e) => (keys[e.code] = false));
let locked = false;
function releaseLock() { if (document.pointerLockElement) document.exitPointerLock(); }
addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; });

const touch = { on: FORCE_TOUCH || matchMedia('(pointer:coarse)').matches, move: new THREE.Vector2(), look: null, fire: false };
const stickEl = document.getElementById('stick');
const knob = stickEl.querySelector('i');
function stickFrom(e) {
  const r = stickEl.getBoundingClientRect();
  const t = e.touches ? e.touches[0] : e;
  const dx = clamp((t.clientX - (r.left + r.width / 2)) / (r.width / 2), -1, 1);
  const dy = clamp((t.clientY - (r.top + r.height / 2)) / (r.height / 2), -1, 1);
  touch.move.set(dx, dy);
  knob.style.transform = `translate(${dx * 28}px,${dy * 28}px)`;
}
document.getElementById('stickZone').addEventListener('touchstart', (e) => { e.preventDefault(); stickFrom(e); }, { passive: false });
document.getElementById('stickZone').addEventListener('touchmove', (e) => { e.preventDefault(); stickFrom(e); }, { passive: false });
document.getElementById('stickZone').addEventListener('touchend', (e) => {
  e.preventDefault(); touch.move.set(0, 0); knob.style.transform = 'translate(0,0)';
}, { passive: false });
const lookZone = document.getElementById('lookZone');
lookZone.addEventListener('touchstart', (e) => { e.preventDefault(); const t = e.touches[0]; touch.look = { x: t.clientX, y: t.clientY }; }, { passive: false });
lookZone.addEventListener('touchmove', (e) => {
  e.preventDefault();
  if (!touch.look) return;
  const t = e.touches[0];
  player.yaw -= (t.clientX - touch.look.x) * 0.0045;
  player.pitch = clamp(player.pitch - (t.clientY - touch.look.y) * 0.0035, -1.1, 1.1);
  touch.look = { x: t.clientX, y: t.clientY };
}, { passive: false });
lookZone.addEventListener('touchend', (e) => { e.preventDefault(); touch.look = null; }, { passive: false });
const fireBtn = document.getElementById('fire');
fireBtn.addEventListener('touchstart', (e) => { e.preventDefault(); touch.fire = true; playerShoot(); }, { passive: false });
fireBtn.addEventListener('touchend', (e) => { e.preventDefault(); touch.fire = false; }, { passive: false });

canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  if (!touch.on && !locked) { canvas.requestPointerLock && canvas.requestPointerLock(); return; }
  playerShoot();
});
addEventListener('mousemove', (e) => {
  if (!locked) return;
  player.yaw -= e.movementX * 0.0022;
  player.pitch = clamp(player.pitch - e.movementY * 0.002, -1.2, 1.2);
});

/* ------------------------------------------------------------------ waves */
const lanterns = [];
let spawnQueue = 0, spawnTimer = 0, betweenWaves = false;
function spawnLantern() {
  const facing = Math.atan2(-Math.sin(player.yaw), -Math.cos(player.yaw));
  const a = facing + rnd(-0.9, 0.9), r = rnd(10, 16);
  const L = new Lantern(new THREE.Vector3(player.pos.x + Math.cos(a) * r, 1.95, player.pos.z + Math.sin(a) * r));
  const rr = Math.hypot(L.g.position.x, L.g.position.z);
  if (rr > R - 4) { L.g.position.x *= (R - 4) / rr; L.g.position.z *= (R - 4) / rr; }
  lanterns.push(L);
  if (!seenName) {
    seenName = true;
    const nc = document.getElementById('namecard');
    nc.style.opacity = 1; setTimeout(() => (nc.style.opacity = 0), 2600);
  }
  return L;
}
let seenName = false;
function startWave() {
  betweenWaves = false;
  spawnQueue = Math.min(4, 1 + (player.wave - 1));
  spawnTimer = 0;
  audio.wave();
}
function waveLogic(dt) {
  if (spawnQueue > 0) {
    spawnTimer -= dt;
    if (spawnTimer <= 0) { spawnLantern(); spawnQueue--; spawnTimer = 0.9; }
  } else if (!betweenWaves && lanterns.length && lanterns.every((l) => l.dead)) {
    betweenWaves = true;
    player.wave++; updateHud();
    for (const l of lanterns) if (l.g.parent) scene.remove(l.g);
    lanterns.length = 0;
    setTimeout(startWave, 2000);
  }
}

/* -------------------------------------------------------------- showcase */
let showcase = FORCE_SHOWCASE;
let showcaseL = null;
function enterShowcase() {
  showcase = true;
  if (!showcaseL) showcaseL = new Lantern(new THREE.Vector3(0, 1.95, 0));
  lanterns.length = 0; lanterns.push(showcaseL);
  document.getElementById('hud').classList.add('on');
  document.getElementById('crosshair').style.display = 'none';
  document.getElementById('menu').classList.add('hide');
  document.getElementById('touch').classList.remove('on');
  document.getElementById('namecard').style.opacity = 1;
}

/* ------------------------------------------------------------------- loop */
let last = performance.now(), time = 0;
let fpsAcc = 0, fpsN = 0;
const fpsEl = document.getElementById('fps');
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now; time += dt;
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 0.5) { fpsEl.textContent = Math.round(fpsN / fpsAcc) + ' fps'; fpsAcc = 0; fpsN = 0; }

  // fades
  for (let i = fades.length - 1; i >= 0; i--) {
    const f = fades[i]; f.t += dt;
    const k = clamp(f.t / f.dur, 0, 1);
    f.m.opacity = f.o0 * (1 - k);
    f.m.transparent = true;
    if (k >= 1) { fades.splice(i, 1); if (f.done) f.done(); }
  }
  // debris
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i];
    d.userData.v.y -= 16 * dt;
    d.position.addScaledVector(d.userData.v, dt);
    d.rotation.x += d.userData.spin.x * dt; d.rotation.y += d.userData.spin.y * dt;
    if (d.position.y < -4) { d.parent && d.parent.remove(d); debris.splice(i, 1); }
  }
  // sparks
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i]; s.t += dt;
    s.s.material.opacity = 1 - s.t / s.life;
    if (s.t >= s.life) { scene.remove(s.s); sparks.splice(i, 1); }
  }

  if (showcase) {
    if (showcaseL) {
      const a = time * 0.35;
      camera.position.set(Math.cos(a) * 4.6, 2.5 + Math.sin(time * 0.5) * 0.3, Math.sin(a) * 4.6);
      camera.lookAt(0, 2.0, 0);
      showcaseL.update(dt, time, new THREE.Vector3(0, 0, 0));
      showcaseL.state = 'hover'; showcaseL.cool = 2.5 + Math.sin(time * 0.4);
    }
  } else if (!player.dead) {
    // movement
    const speed = (keys.ShiftLeft ? 9 : 6) * dt;
    const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
    let mx = 0, mz = 0;
    if (keys.KeyW || keys.ArrowUp) mz += 1;
    if (keys.KeyS || keys.ArrowDown) mz -= 1;
    if (keys.KeyA || keys.ArrowLeft) mx -= 1;
    if (keys.KeyD || keys.ArrowRight) mx += 1;
    mx += touch.move.x; mz -= touch.move.y;
    const mv = fwd.multiplyScalar(mz).add(right.multiplyScalar(mx));
    if (mv.lengthSq() > 1) mv.normalize();
    player.pos.addScaledVector(mv, speed);
    const r = Math.hypot(player.pos.x, player.pos.z);
    if (r > R - 1.2) { player.pos.x *= (R - 1.2) / r; player.pos.z *= (R - 1.2) / r; }
    // camera
    player.kick = lerp(player.kick, 0, dt * 12);
    GUN.position.z = -0.5 + player.kick * 2.6;
    GUN.position.y = -0.3 + Math.sin(time * 1.6) * 0.005;
    GUN.rotation.x = -player.kick * 2.2;
    camera.position.set(player.pos.x, EYE + Math.sin(time * 8) * 0.012, player.pos.z);
    camera.rotation.set(0, 0, 0);
    camera.rotateY(player.yaw);
    camera.rotateX(player.pitch + player.kick);
    // weapon cooldown and autofire
    player.fireCool = Math.max(0, player.fireCool - dt);
    if (touch.fire) playerShoot();
    // enemies
    let nearest = Infinity;
    for (const L of lanterns) {
      if (L.dead) continue;
      L.update(dt, time, player.pos);
      nearest = Math.min(nearest, Math.hypot(L.g.position.x - player.pos.x, L.g.position.z - player.pos.z));
    }
    audio.humLevel(nearest < 40 ? 0.10 * (1 - nearest / 40) : 0);
    waveLogic(dt);
  } else {
    // down, then back up
    player.respawn -= dt;
    camera.position.y = lerp(camera.position.y, 0.6, dt * 3);
    if (player.respawn <= 0) { player.hp = 100; player.dead = false; updateHud(); }
  }

  composer.render();
  requestAnimationFrame(frame);
}

/* ------------------------------------------------------------------- menu */
function startPlay() {
  audio.start(); audio.resume();
  document.getElementById('menu').classList.add('hide');
  document.getElementById('hud').classList.add('on');
  if (touch.on) document.getElementById('touch').classList.add('on');
  if (!touch.on) canvas.requestPointerLock && canvas.requestPointerLock();
  if (!lanterns.length) startWave();
}
document.getElementById('play').addEventListener('click', startPlay);
document.getElementById('watch').addEventListener('click', () => { audio.start(); audio.resume(); enterShowcase(); });
if (FORCE_SHOWCASE) { setTimeout(() => { audio.start(); enterShowcase(); }, 60); }

window.__preview = { player, lanterns, scene, camera, renderer, startPlay, enterShowcase, audio, shoot: playerShoot, spawn: spawnLantern, hurt: hurtPlayer };
updateHud();
requestAnimationFrame(frame);
