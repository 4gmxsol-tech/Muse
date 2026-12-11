#!/usr/bin/env node
/* render-demo.mjs - offline renderer for the Neon Breach audio layer.
 *
 * Renders the same buffers, bus levels and limiter settings the game uses, so a
 * recording of this output is a fair preview of what plays in the arena.
 *
 *   node audio/tools/render-demo.mjs [outDir]
 *
 * Writes stage1-weapons.wav, stage2-mix.wav and mix-stats.json.
 */
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const S = require(join(here, '..', 'nb-synth.js'));
const MIX = S.MIX, BUS_OF = S.BUS_OF, TRIM = S.TRIM;
const SR = 44100;
const outDir = process.argv[2] || '/tmp/nbdemo';
mkdirSync(outDir, { recursive: true });

const cache = new Map();
function buf(name, variant) {
  const key = name + (variant ? '#' + variant : '');
  if (!cache.has(key)) cache.set(key, S.make(name, SR, (variant ? 977 * (variant + 1) : 1) + name.length * 131));
  return cache.get(key);
}

class Mix {
  constructor(secs) {
    this.n = Math.ceil(secs * SR);
    this.L = new Float32Array(this.n);
    this.R = new Float32Array(this.n);
    this.duck = []; // [time, ...] weapon-fire duck triggers
  }
  add(name, t, gain, rate, variant, pan) {
    const b = buf(name, variant);
    if (!b) return;
    rate = rate || 1;
    const g = (gain === undefined ? 1 : gain) * (TRIM[name] || 1) * (MIX.bus[BUS_OF[name] || 'ui']);
    const p = pan === undefined ? 0 : pan;
    const a = (p + 1) * Math.PI / 4;
    const gl = Math.cos(a) * g, gr = Math.sin(a) * g;
    const i0 = Math.round(t * SR);
    const len = Math.floor(b.L.length / rate);
    for (let i = 0; i < len; i++) {
      const j = i0 + i;
      if (j < 0 || j >= this.n) continue;
      const k = Math.min(b.L.length - 1, Math.floor(i * rate));
      this.L[j] += b.L[k] * gl;
      this.R[j] += b.R[k] * gr;
    }
    if (BUS_OF[name] === 'weapons') this.duck.push(t);
  }
  addAmbient(map, t0, secs, level) {
    const a = S.ambient(24000, map, map.length * 7919 + 13);
    const g = (level === undefined ? 1 : level) * MIX.bus.ambience;
    const loopLen = a.L.length / 24000;
    for (let i = 0; i < Math.ceil(secs * SR); i++) {
      const j = Math.round(t0 * SR) + i;
      if (j < 0 || j >= this.n) continue;
      const t = i / SR;
      const src = ((t % loopLen) / loopLen) * a.L.length;
      const k = Math.floor(src);
      const f = src - k;
      const k2 = (k + 1) % a.L.length;
      // sidechain: ambience dips under gunfire then recovers
      let d = 1;
      for (let q = this.duck.length - 1; q >= 0; q--) {
        const dt = t + t0 - this.duck[q];
        if (dt < 0) continue;
        if (dt > 2) break;
        const dip = MIX.duck.amount + (1 - MIX.duck.amount) * (1 - Math.exp(-(dt - MIX.duck.hold > 0 ? dt - MIX.duck.hold : 0) / (MIX.duck.release / 3)));
        d = Math.min(d, dt < MIX.duck.hold ? MIX.duck.amount : dip);
      }
      this.L[j] += (a.L[k] * (1 - f) + a.L[k2] * f) * g * d;
      this.R[j] += (a.R[k] * (1 - f) + a.R[k2] * f) * g * d;
    }
  }
}

function stats(mix, from, to) {
  let pk = 0, sum = 0, cnt = 0;
  const a = Math.round((from || 0) * SR), b = Math.min(mix.n, Math.round((to || mix.n / SR) * SR));
  for (let i = a; i < b; i++) {
    const l = Math.abs(mix.L[i]), r = Math.abs(mix.R[i]);
    if (l > pk) pk = l; if (r > pk) pk = r;
    sum += mix.L[i] * mix.L[i] + mix.R[i] * mix.R[i]; cnt += 2;
  }
  return { peakDb: +(20 * Math.log10(pk + 1e-12)).toFixed(2), rmsDb: +(20 * Math.log10(Math.sqrt(sum / cnt) + 1e-12)).toFixed(2) };
}

/* peak limiter: fast attack, slow release, soft knee above threshold */
function limit(mix, cfg) {
  const th = Math.pow(10, cfg.threshold / 20);
  let env = 0, g = 1;
  const atk = 1 - Math.exp(-1 / (cfg.attack * SR));
  const rel = 1 - Math.exp(-1 / (cfg.release * SR));
  let maxGr = 0;
  for (let i = 0; i < mix.n; i++) {
    const a = Math.max(Math.abs(mix.L[i]), Math.abs(mix.R[i]));
    env = a > env ? env + (a - env) * atk : env + (a - env) * rel;
    const want = env > th ? Math.pow(th / env, 1 / cfg.ratio) : 1;
    g += (want - g) * (want < g ? atk : rel);
    if (g < maxGr || maxGr === 0) maxGr = g;
    mix.L[i] *= g; mix.R[i] *= g;
    // gentle clip guard for inter-sample overs
    if (mix.L[i] > 0.999) mix.L[i] = 0.999; else if (mix.L[i] < -0.999) mix.L[i] = -0.999;
    if (mix.R[i] > 0.999) mix.R[i] = 0.999; else if (mix.R[i] < -0.999) mix.R[i] = -0.999;
  }
  return 20 * Math.log10(maxGr + 1e-9);
}

function wav(mix, path) {
  const n = mix.n, bytes = 44 + n * 4;
  const b = Buffer.alloc(bytes);
  b.write('RIFF', 0); b.writeUInt32LE(bytes - 8, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  let o = 44;
  for (let i = 0; i < n; i++) {
    b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(mix.L[i] * 32767))), o); o += 2;
    b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(mix.R[i] * 32767))), o); o += 2;
  }
  writeFileSync(path, b);
}

const rnd = (() => { let s = 12345; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; })();
const v = () => 0.965 + rnd() * 0.07;

/* ---------------- stage 1: weapon classes + impacts ---------------- */
const m1 = new Mix(15.0);
const gun = (name, t, gain, pan) => m1.add(name, t, gain, v(), rnd() < 0.5 ? 0 : 1, pan === undefined ? (rnd() * 0.5 - 0.25) : pan);
gun('pistol', 0.35, 1); gun('pistol', 0.95, 1); gun('pistol', 1.45, 0.9);
for (let i = 0; i < 5; i++) gun('smg', 2.05 + i * 0.085, 1);
for (let i = 0; i < 3; i++) gun('rifle', 3.05 + i * 0.16, 1);
for (let i = 0; i < 10; i++) gun('minigun', 4.05 + i * 0.062, 1);
gun('shotgun', 5.25, 1); gun('shotgun', 6.35, 1);
gun('magnum', 7.45, 1);
gun('sniper', 8.55, 1);
gun('rail', 9.95, 1); gun('rail', 11.25, 0.95);
// impacts / enemy feedback over the tails
m1.add('hit', 10.55, 1, v(), 0, 0.1); m1.add('hit', 10.72, 0.9, v(), 0, -0.2); m1.add('hit', 10.9, 0.85, v(), 0, 0.25);
m1.add('headshot', 12.05, 1, v(), 0, 0);
m1.add('enemyshot', 12.5, 1, v(), 0, -0.35); m1.add('enemyshot', 12.95, 1, v(), 0, 0.3);
m1.add('die', 13.35, 1, v(), 0, -0.1);
m1.add('shieldbreak', 14.15, 1, v(), 0, 0.15);
const s1 = stats(m1);
const gr1 = limit(m1, MIX.limiter);
wav(m1, join(outDir, 'stage1-weapons.wav'));
const s1b = stats(m1);

/* ---------------- stage 2: full mix with ambience and the rest ---------------- */
const m2 = new Mix(24.0);
m2.addAmbient('neon', 0, 24.0, 1);
const e2 = (name, t, gain, pan) => m2.add(name, t, gain === undefined ? 1 : gain, v(), undefined, pan === undefined ? 0 : pan);
// quiet UI + pickups before the fight starts
e2('ui', 0.6, 1, 0); e2('ui', 1.1, 1, 0);
e2('pickup', 1.8, 1, -0.2); e2('coin', 2.1, 1, 0.15); e2('coin', 2.35, 0.9, -0.1);
e2('reload', 2.9, 1, 0);
e2('powerup', 4.0, 1, 0);
// wave sting, then combat over the bed
e2('wave', 5.2, 1, 0);
const g2 = (name, t, gain, pan) => m2.add(name, t, gain, v(), rnd() < 0.5 ? 0 : 1, pan === undefined ? (rnd() * 0.5 - 0.25) : pan);
for (let i = 0; i < 8; i++) g2('rifle', 6.4 + i * 0.155, 1);
g2('hit', 6.55, 1, 0.1); g2('hit', 7.0, 0.9, -0.2); g2('headshot', 7.6, 1, 0.2); g2('die', 7.9, 0.9, 0.1);
for (let i = 0; i < 14; i++) g2('minigun', 8.6 + i * 0.058, 0.95);
g2('enemyshot', 9.1, 1, -0.3); g2('enemyshot', 9.6, 0.9, 0.3); g2('hurt', 9.85, 1, 0);
g2('shotgun', 10.6, 1); g2('shotgun', 11.4, 1);
g2('boom', 12.3, 1, 0.05);
g2('blast', 13.3, 0.9, -0.2);
g2('reload', 14.2, 1, 0);
g2('empty', 15.3, 1, 0);
for (let i = 0; i < 5; i++) g2('smg', 15.7 + i * 0.08, 0.9);
g2('shield', 16.3, 1, 0.1); g2('shieldbreak', 16.9, 1, 0.1);
g2('heartbeat', 17.6, 1, 0);
g2('rail', 18.4, 1);
g2('die', 19.2, 1, -0.2); g2('die', 19.5, 0.8, 0.25);
g2('boss', 20.2, 1, 0);
e2('pickup', 21.9, 1, 0); e2('coin', 22.2, 0.9, 0.2);
e2('win', 22.7, 1, 0);
const s2 = stats(m2);
const gr2 = limit(m2, MIX.limiter);
wav(m2, join(outDir, 'stage2-mix.wav'));
const s2b = stats(m2);

/* bus-level proof: ambience alone vs gunfire alone */
const ambOnly = new Mix(6.0); ambOnly.addAmbient('neon', 0, 6.0, 1);
const gunOnly = new Mix(6.0);
for (let i = 0; i < 8; i++) gunOnly.add('rifle', 0.3 + i * 0.5, 1, 1, 0, 0);
const ambStats = stats(ambOnly), gunStats = stats(gunOnly);

const report = {
  sampleRate: SR,
  stage1: { beforeLimiter: s1, afterLimiter: s1b, maxGainReductionDb: +gr1.toFixed(2) },
  stage2: { beforeLimiter: s2, afterLimiter: s2b, maxGainReductionDb: +gr2.toFixed(2) },
  separation: { ambienceAlone: ambStats, rifleAlone: gunStats, marginDb: +(gunStats.rmsDb - ambStats.rmsDb).toFixed(1) },
  buses: MIX.bus
};
writeFileSync(join(outDir, 'mix-stats.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
