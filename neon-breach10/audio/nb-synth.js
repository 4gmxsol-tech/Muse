/* nb-synth.js - procedural DSP core for the Neon Breach audio layer.
 * No samples, no network, no third-party audio: every sound is computed from
 * oscillators, noise and filters at runtime. Runs in the browser and in Node
 * (the Node path renders the demo recordings from the exact same code).
 * Original work. See AUDIO-LICENSES.md.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.NBSynth = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ---------- deterministic noise ---------- */
  function makeRand(seed) {
    let s = (seed >>> 0) || 0x9e3779b9;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      return s / 2147483648 - 1; // -1..1 white
    };
  }

  /* ---------- biquad (RBJ cookbook) ---------- */
  function bqCoef(type, f, q, sr) {
    f = clamp(f, 20, sr * 0.45);
    const w0 = TAU * f / sr, cw = Math.cos(w0), sw = Math.sin(w0);
    const alpha = sw / (2 * Math.max(0.35, q || 0.8));
    let b0, b1, b2;
    if (type === 'lp') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; }
    else if (type === 'hp') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; }
    else { b0 = alpha; b1 = 0; b2 = -alpha; } // bandpass, 0 dB peak
    const a0 = 1 + alpha, a1 = -2 * cw, a2 = 1 - alpha;
    return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
  }

  function panG(L, R, p) {
    const a = (clamp(p, -1, 1) + 1) * Math.PI / 4;
    return [Math.cos(a), Math.sin(a)];
  }

  function alloc(dur, sr) {
    const n = Math.max(1, Math.ceil(dur * sr));
    return { L: new Float32Array(n), R: new Float32Array(n), n };
  }

  /* ---------- envelope tables: (1-u)^k and sin(pi u)^k precomputed per call,
     so the hot loops are a table read instead of a pow per sample ---------- */
  const ENV_N = 1024;
  const ENV_A = new Float32Array(ENV_N + 1);
  function buildEnv(curve, swell) {
    for (let i = 0; i <= ENV_N; i++) {
      const u = i / ENV_N;
      ENV_A[i] = swell ? Math.pow(Math.sin(Math.PI * Math.min(1, u)), curve) : Math.pow(1 - u, curve);
    }
  }
  function envAt(u) {
    const x = u * ENV_N, i = x | 0;
    if (i >= ENV_N) return 0;
    const f = x - i;
    return ENV_A[i] + (ENV_A[i + 1] - ENV_A[i]) * f;
  }

  /* ---------- noise layer: filtered noise burst with sweeping filter ---------- */
  function noiseBurst(L, R, sr, rnd, t0, dur, cfg) {
    const n = Math.max(1, Math.ceil(dur * sr));
    const i0 = Math.max(0, Math.round(t0 * sr));
    const [gl, gr] = panG(L, R, cfg.pan || 0);
    const type = cfg.type || 'bp', q = cfg.q || 0.8;
    const f0 = cfg.f0 || 2000, f1 = cfg.f1 === undefined ? f0 : cfg.f1;
    const curve = cfg.curve === undefined ? 2.2 : cfg.curve;
    const atk = cfg.attack === undefined ? 0.0012 : cfg.attack;
    const gain = cfg.gain === undefined ? 1 : cfg.gain;
    buildEnv(curve, !!cfg.swell);
    const upd = 32;
    const fStep = Math.pow(f1 / f0, upd / n);
    let f = f0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
    let pk = 0, dpk = 0;
    const lim = L.length, invN = 1 / n, pink = !!cfg.pink, rum = !!cfg.rumble;
    const atkStep = atk > 0 ? 1 / (atk * sr) : 0;
    let u = 0, atkG = atkStep ? 0 : 1, next = upd;
    for (let i = 0; i < n; i++) {
      if (i >= next) {
        const c = bqCoef(type, f, q, sr);
        b0 = c.b0; b1 = c.b1; b2 = c.b2; a1 = c.a1; a2 = c.a2;
        f *= fStep; next += upd;
      }
      let x = rnd();
      if (pink) { pk = pk * 0.985 + x * 0.015; x = x * 0.35 + pk * 9; }
      if (rum) { dpk = dpk * 0.9995 + x * 0.0005; x = x * 0.6 + dpk * 40; }
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      const ex = u * ENV_N, ei = ex | 0;
      let env = ENV_A[ei] + (ENV_A[ei + 1] - ENV_A[ei]) * (ex - ei);
      u += invN;
      if (atkG < 1) { atkG += atkStep; env *= atkG > 1 ? 1 : atkG; }
      const v = y * env * gain;
      const j = i0 + i;
      if (j >= 0 && j < lim) { L[j] += v * gl; R[j] += v * gr; }
    }
  }

  /* ---------- tone layer: swept oscillator (exponential sweep = one multiply/sample) ---------- */
  function toneBurst(L, R, sr, t0, dur, f0, f1, cfg) {
    const n = Math.max(1, Math.ceil(dur * sr));
    const i0 = Math.max(0, Math.round(t0 * sr));
    const [gl, gr] = panG(L, R, cfg.pan || 0);
    const wave = cfg.wave || 'sine';
    const gain = cfg.gain === undefined ? 1 : cfg.gain;
    const curve = cfg.curve === undefined ? 2.2 : cfg.curve;
    const atk = cfg.attack === undefined ? 0.002 : cfg.attack;
    const drive = cfg.drive || 1;
    const vib = cfg.vibrato || 0, vibF = cfg.vibratoRate || 18;
    const fm = cfg.fm || 0, fmF = cfg.fmRate || 60;
    buildEnv(curve, false);
    const fStep = Math.pow(f1 / f0, 1 / n);
    const kT = drive !== 1 ? Math.tanh(drive) : 1;
    let f = f0, ph = 0, ph2 = 0, lp = 0, t = 0;
    const lim = L.length, invN = 1 / n, dt = 1 / sr;
    const atkStep = atk > 0 ? 1 / (atk * sr) : 0;
    const g2l = gain * gl, g2r = gain * gr;
    let u = 0, atkG = atkStep ? 0 : 1;
    for (let i = 0; i < n; i++) {
      let ff = f;
      if (vib) ff = f * (1 + vib * Math.sin(TAU * vibF * t));
      ph += TAU * ff * dt;
      f *= fStep;
      let v;
      if (wave === 'sine') v = Math.sin(ph);
      else if (wave === 'tri') v = 2 / Math.PI * Math.asin(Math.sin(ph));
      else if (wave === 'saw') { v = 2 * ((ph / TAU) % 1) - 1; lp = lp * 0.72 + v * 0.28; v = lp; }
      else { v = Math.sin(ph) >= 0 ? 1 : -1; lp = lp * 0.6 + v * 0.4; v = lp; }
      if (fm) { ph2 += TAU * fmF * dt; v = Math.sin(ph + fm * Math.sin(ph2)); }
      if (drive !== 1) v = Math.tanh(v * drive) / kT;
      const ex = u * ENV_N, ei = ex | 0;
      let env = ENV_A[ei] + (ENV_A[ei + 1] - ENV_A[ei]) * (ex - ei);
      u += invN; t += dt;
      if (atkG < 1) { atkG += atkStep; env *= atkG > 1 ? 1 : atkG; }
      v *= env;
      const j = i0 + i;
      if (j >= 0 && j < lim) { L[j] += v * g2l; R[j] += v * g2r; }
    }
  }

  /* ---------- mechanical click ---------- */
  function click(L, R, sr, rnd, t0, fc, gain, q, dur, pan) {
    noiseBurst(L, R, sr, rnd, t0, dur || 0.006, { type: 'bp', f0: fc, q: q || 3.2, gain: gain, curve: 2.6, pan: pan || 0, attack: 0.0003 });
    toneBurst(L, R, sr, t0, Math.min(0.03, (dur || 0.006) * 4), fc * 1.6, fc * 0.9, { wave: 'sine', gain: gain * 0.35, curve: 3.4, attack: 0.0002, pan: pan || 0 });
  }

  /* ---------- small room reverb (Schroeder: combs + allpasses) ---------- */
  function revChannel(src, sr, off, fb, damp) {
    const scale = sr / 44100;
    const combD = [1116, 1188, 1277, 1356, 1422].map((d) => Math.max(8, Math.round((d + off) * scale)));
    const apD = [556, 441, 341].map((d) => Math.max(4, Math.round((d + off) * scale)));
    const n = src.length, out = new Float32Array(n);
    const cb = combD.map((d) => ({ b: new Float32Array(d), i: 0, s: 0 }));
    const ab = apD.map((d) => ({ b: new Float32Array(d), i: 0 }));
    for (let k = 0; k < n; k++) {
      const x = src[k] * 0.55;
      let y = 0;
      for (let c = 0; c < cb.length; c++) {
        const f = cb[c], o = f.b[f.i];
        f.s = o * (1 - damp) + f.s * damp;
        f.b[f.i] = x + f.s * fb;
        f.i = f.i + 1 === f.b.length ? 0 : f.i + 1;
        y += o;
      }
      y *= 0.22;
      for (let a = 0; a < ab.length; a++) {
        const f = ab[a], o = f.b[f.i];
        const v = y + o * 0.5;
        f.b[f.i] = v;
        f.i = f.i + 1 === f.b.length ? 0 : f.i + 1;
        y = o - v;
      }
      out[k] = y;
    }
    return out;
  }

  function addReverb(L, R, sr, amt, fb, damp) {
    if (!amt) return;
    const wl = revChannel(L, sr, 0, fb === undefined ? 0.82 : fb, damp === undefined ? 0.32 : damp);
    const wr = revChannel(R, sr, 23, fb === undefined ? 0.82 : fb, damp === undefined ? 0.32 : damp);
    for (let i = 0; i < L.length; i++) { L[i] += wl[i] * amt; R[i] += wr[i] * amt; }
  }

  /* ---------- glue: saturation, DC block, normalise, fade ---------- */
  function saturate(L, R, drive) {
    if (!drive || drive === 1) return;
    const k = Math.tanh(drive);
    for (let i = 0; i < L.length; i++) { L[i] = Math.tanh(L[i] * drive) / k; R[i] = Math.tanh(R[i] * drive) / k; }
  }
  function dcBlock(L, R) {
    let xl = 0, yl = 0, xr = 0, yr = 0;
    for (let i = 0; i < L.length; i++) {
      yl = L[i] - xl + 0.9985 * yl; xl = L[i]; L[i] = yl;
      yr = R[i] - xr + 0.9985 * yr; xr = R[i]; R[i] = yr;
    }
  }
  function fadeOut(L, R, sr, secs) {
    const n = Math.min(L.length, Math.round(secs * sr));
    for (let i = 0; i < n; i++) {
      const g = i / n, j = L.length - n + i;
      L[j] *= g; R[j] *= g;
    }
  }
  function peakOf(L, R) {
    let p = 0;
    for (let i = 0; i < L.length; i++) { const a = Math.abs(L[i]), b = Math.abs(R[i]); if (a > p) p = a; if (b > p) p = b; }
    return p;
  }
  function normalize(L, R, target) {
    const p = peakOf(L, R);
    if (p > 1e-6) { const g = target / p; for (let i = 0; i < L.length; i++) { L[i] *= g; R[i] *= g; } }
    return p;
  }
  function finish(buf, sr, cfg) {
    const L = buf.L, R = buf.R;
    if (cfg.rev) addReverb(L, R, sr, cfg.rev, cfg.revFb, cfg.revDamp);
    if (cfg.drive) saturate(L, R, cfg.drive);
    dcBlock(L, R);
    fadeOut(L, R, sr, cfg.fade === undefined ? 0.012 : cfg.fade);
    normalize(L, R, cfg.peak === undefined ? 0.8 : cfg.peak);
    return { L: L, R: R, sr: sr };
  }
  /* ---------- gunfire: layered crack + swept body + sub + tail + action ---------- */
  const GUN = {
    pistol: { dur: 0.34, peak: 0.80, drive: 1.4,
      crack: { fc: 4600, dur: 0.012, gain: 0.70 },
      snap: { fc: 5400, dur: 0.030, gain: 0.52, k: 1.7 },
      body: { f0: 3200, f1: 780, dur: 0.095, gain: 1.15, q: 0.9, k: 2.6, pan: -0.05 },
      sub: { f0: 215, f1: 70, dur: 0.10, gain: 0.46, k: 2.5, drive: 1.5 },
      tail: { f0: 1600, f1: 260, dur: 0.26, gain: 0.16 },
      mech: [{ t: 0.035, fc: 3100, gain: 0.09 }],
      rev: 0.15, revFb: 0.78 },
    smg: { dur: 0.26, peak: 0.74, drive: 1.5,
      crack: { fc: 5400, dur: 0.009, gain: 0.74 },
      snap: { fc: 6400, dur: 0.024, gain: 0.62, k: 1.6 },
      body: { f0: 4000, f1: 1050, dur: 0.070, gain: 1.10, q: 0.95, k: 2.8, pan: -0.04 },
      sub: { f0: 250, f1: 95, dur: 0.07, gain: 0.34, k: 2.6, drive: 1.4 },
      tail: { f0: 1900, f1: 420, dur: 0.13, gain: 0.11 },
      mech: [{ t: 0.022, fc: 4200, gain: 0.11 }],
      rev: 0.10, revFb: 0.74 },
    rifle: { dur: 0.44, peak: 0.82, drive: 1.5,
      crack: { fc: 3600, dur: 0.014, gain: 0.72 },
      snap: { fc: 4200, dur: 0.036, gain: 0.40, k: 1.9 },
      body: { f0: 2700, f1: 560, dur: 0.13, gain: 1.20, q: 0.85, k: 2.4, pan: -0.06 },
      sub: { f0: 180, f1: 58, dur: 0.15, gain: 0.58, k: 2.4, drive: 1.6 },
      tail: { f0: 1200, f1: 180, dur: 0.40, gain: 0.18 },
      mech: [{ t: 0.055, fc: 2900, gain: 0.08 }],
      rev: 0.20, revFb: 0.80 },
    minigun: { dur: 0.17, peak: 0.70, drive: 1.7,
      crack: { fc: 2800, dur: 0.008, gain: 0.72 },
      snap: { fc: 3400, dur: 0.020, gain: 0.44, k: 1.8 },
      body: { f0: 2200, f1: 760, dur: 0.048, gain: 1.05, q: 1.15, k: 3.1, pan: -0.03 },
      sub: { f0: 155, f1: 60, dur: 0.055, gain: 0.40, k: 2.8, drive: 1.7 },
      tail: { f0: 1500, f1: 620, dur: 0.07, gain: 0.07 },
      mech: [{ t: 0.014, fc: 3600, gain: 0.16 }, { t: 0.028, fc: 2600, gain: 0.10 }],
      ring: { f: 3400, gain: 0.08, dur: 0.055 },
      rev: 0.07, revFb: 0.7 },
    shotgun: { dur: 0.86, peak: 0.92, drive: 1.8,
      crack: { fc: 1700, dur: 0.022, gain: 0.62 },
      snap: { fc: 2400, dur: 0.030, gain: 0.20, k: 2.2 },
      body: { f0: 3600, f1: 175, dur: 0.26, gain: 1.30, q: 0.6, k: 2.1, pan: -0.08 },
      sub: { f0: 120, f1: 33, dur: 0.32, gain: 0.78, k: 2.2, drive: 1.9 },
      tail: { f0: 800, f1: 70, dur: 0.55, gain: 0.24 },
      mech: [{ t: 0.34, fc: 1500, gain: 0.30, dur: 0.03 }, { t: 0.44, fc: 900, gain: 0.34, dur: 0.04 }, { t: 0.56, fc: 1700, gain: 0.26, dur: 0.03 }],
      rev: 0.26, revFb: 0.84 },
    sniper: { dur: 1.15, peak: 0.95, drive: 1.7,
      crack: { fc: 1500, dur: 0.026, gain: 0.78 },
      snap: { fc: 3000, dur: 0.040, gain: 0.34, k: 2.0 },
      body: { f0: 2900, f1: 120, dur: 0.36, gain: 1.25, q: 0.55, k: 2.0, pan: -0.10 },
      sub: { f0: 100, f1: 26, dur: 0.44, gain: 0.72, k: 2.1, drive: 1.8 },
      tail: { f0: 700, f1: 60, dur: 1.00, gain: 0.22 },
      mech: [{ t: 0.62, fc: 1400, gain: 0.22, dur: 0.03 }, { t: 0.78, fc: 700, gain: 0.26, dur: 0.05 }],
      rev: 0.40, revFb: 0.87 },
    magnum: { dur: 0.70, peak: 0.90, drive: 1.8,
      crack: { fc: 2400, dur: 0.018, gain: 0.74 },
      snap: { fc: 3600, dur: 0.032, gain: 0.34, k: 2.0 },
      body: { f0: 3100, f1: 240, dur: 0.21, gain: 1.25, q: 0.65, k: 2.2, pan: -0.07 },
      sub: { f0: 150, f1: 38, dur: 0.25, gain: 0.66, k: 2.3, drive: 1.8 },
      tail: { f0: 900, f1: 90, dur: 0.50, gain: 0.20 },
      mech: [{ t: 0.20, fc: 1900, gain: 0.14, dur: 0.025 }],
      rev: 0.24, revFb: 0.82 }
  };

  function gunShot(sr, cfg, seed) {
    const rnd = makeRand(seed);
    const jit = (f, a) => f * (1 + (rnd() - 0.5) * (a || 0.08));
    const buf = alloc(cfg.dur, sr);
    const { L, R } = buf;
    if (cfg.crack) noiseBurst(L, R, sr, rnd, 0, cfg.crack.dur, { type: 'hp', f0: jit(cfg.crack.fc), q: 0.7, gain: cfg.crack.gain, curve: 2.4, attack: 0.0004 });
    if (cfg.snap) noiseBurst(L, R, sr, rnd, 0.0003, cfg.snap.dur, { type: 'hp', f0: jit(cfg.snap.fc, 0.1), q: 0.8, gain: cfg.snap.gain, curve: cfg.snap.k || 2.0, attack: 0.0004 });
    if (cfg.body) noiseBurst(L, R, sr, rnd, 0.0006, cfg.body.dur, { type: 'bp', f0: jit(cfg.body.f0, 0.12), f1: jit(cfg.body.f1, 0.15), q: cfg.body.q, gain: cfg.body.gain, curve: cfg.body.k, attack: 0.0008, pan: cfg.body.pan });
    if (cfg.body) noiseBurst(L, R, sr, rnd, 0.0016, cfg.body.dur * 0.7, { type: 'bp', f0: jit(cfg.body.f0, 0.2), f1: jit(cfg.body.f1, 0.2), q: cfg.body.q * 1.6, gain: cfg.body.gain * 0.42, curve: cfg.body.k, attack: 0.001, pan: -(cfg.body.pan || 0) });
    if (cfg.sub) toneBurst(L, R, sr, 0, cfg.sub.dur, jit(cfg.sub.f0, 0.1), jit(cfg.sub.f1, 0.12), { wave: 'sine', gain: cfg.sub.gain, curve: cfg.sub.k, attack: 0.0012, drive: cfg.sub.drive });
    if (cfg.tail) noiseBurst(L, R, sr, rnd, 0.012, cfg.tail.dur, { type: 'lp', f0: cfg.tail.f0, f1: cfg.tail.f1, q: 0.6, gain: cfg.tail.gain, curve: 1.5, attack: 0.006 });
    if (cfg.ring) toneBurst(L, R, sr, 0.004, cfg.ring.dur, cfg.ring.f, cfg.ring.f * 0.94, { wave: 'sine', gain: cfg.ring.gain, curve: 3.2, attack: 0.0006 });
    if (cfg.mech) for (const m of cfg.mech) click(L, R, sr, rnd, m.t, m.fc, m.gain, 3.4, m.dur || 0.008);
    return finish(buf, sr, cfg);
  }

  /* ---------- electric / energy weapons ---------- */
  function railShot(sr, seed) {
    const rnd = makeRand(seed), buf = alloc(0.95, sr), { L, R } = buf;
    toneBurst(L, R, sr, 0, 0.30, 2400, 190, { wave: 'saw', gain: 0.42, curve: 2.0, attack: 0.001, vibrato: 0.16, vibratoRate: 33 });
    toneBurst(L, R, sr, 0.01, 0.42, 1200, 140, { wave: 'sine', gain: 0.30, curve: 2.6, attack: 0.002, fm: 1.4, fmRate: 96 });
    noiseBurst(L, R, sr, rnd, 0, 0.16, { type: 'hp', f0: 7200, q: 0.7, gain: 0.40, curve: 2.2, attack: 0.0004 });
    noiseBurst(L, R, sr, rnd, 0.004, 0.30, { type: 'bp', f0: 5200, f1: 900, q: 1.1, gain: 0.30, curve: 2.0, attack: 0.001 });
    toneBurst(L, R, sr, 0.002, 0.13, 3300, 2600, { wave: 'sine', gain: 0.22, curve: 3.4, attack: 0.0005 });
    toneBurst(L, R, sr, 0, 0.46, 92, 26, { wave: 'sine', gain: 0.72, curve: 2.2, attack: 0.002, drive: 1.7 });
    for (let i = 0; i < 7; i++) click(L, R, sr, rnd, 0.02 + i * 0.026 + rnd() * 0.01, 4000 + rnd() * 3000, 0.10, 6, 0.004);
    return finish(buf, sr, { rev: 0.42, revFb: 0.88, drive: 1.35, peak: 0.88 });
  }

  function arcZap(sr, seed) {
    const rnd = makeRand(seed), buf = alloc(0.30, sr), { L, R } = buf;
    toneBurst(L, R, sr, 0, 0.14, 1900, 240, { wave: 'square', gain: 0.40, curve: 2.4, attack: 0.0006, vibrato: 0.3, vibratoRate: 70 });
    noiseBurst(L, R, sr, rnd, 0, 0.09, { type: 'hp', f0: 6000, gain: 0.42, curve: 2.4 });
    for (let i = 0; i < 5; i++) click(L, R, sr, rnd, rnd() * 0.11, 3000 + rnd() * 4000, 0.16, 7, 0.004);
    toneBurst(L, R, sr, 0, 0.12, 95, 40, { wave: 'sine', gain: 0.36, curve: 2.6, drive: 1.5 });
    return finish(buf, sr, { rev: 0.18, drive: 1.4, peak: 0.78 });
  }

  function glThunk(sr, seed) {
    const rnd = makeRand(seed), buf = alloc(0.45, sr), { L, R } = buf;
    noiseBurst(L, R, sr, rnd, 0, 0.10, { type: 'bp', f0: 2200, f1: 260, q: 0.8, gain: 0.55, curve: 2.4 });
    toneBurst(L, R, sr, 0, 0.18, 165, 48, { wave: 'sine', gain: 0.80, curve: 2.4, drive: 1.7 });
    click(L, R, sr, rnd, 0.008, 1500, 0.34, 3.0, 0.012);
    toneBurst(L, R, sr, 0.02, 0.10, 420, 620, { wave: 'tri', gain: 0.16, curve: 2.6, attack: 0.004 });
    return finish(buf, sr, { rev: 0.22, drive: 1.5, peak: 0.80 });
  }

  function flameHiss(sr, seed) {
    const rnd = makeRand(seed), buf = alloc(0.34, sr), { L, R } = buf;
    noiseBurst(L, R, sr, rnd, 0, 0.30, { type: 'lp', f0: 4200, f1: 1800, q: 0.7, gain: 0.62, curve: 1.5, attack: 0.02, pink: true });
    noiseBurst(L, R, sr, rnd, 0.01, 0.24, { type: 'bp', f0: 620, f1: 320, q: 0.9, gain: 0.30, curve: 1.6, attack: 0.03 });
    toneBurst(L, R, sr, 0, 0.28, 76, 58, { wave: 'saw', gain: 0.22, curve: 1.8, attack: 0.02 });
    return finish(buf, sr, { rev: 0.10, peak: 0.62 });
  }

  function bowTwang(sr, seed) {
    const rnd = makeRand(seed), buf = alloc(0.42, sr), { L, R } = buf;
    toneBurst(L, R, sr, 0, 0.20, 1500, 260, { wave: 'saw', gain: 0.34, curve: 2.8, attack: 0.001, vibrato: 0.05, vibratoRate: 40 });
    toneBurst(L, R, sr, 0, 0.26, 320, 120, { wave: 'sine', gain: 0.44, curve: 2.4, attack: 0.002 });
    noiseBurst(L, R, sr, rnd, 0, 0.13, { type: 'hp', f0: 5200, q: 0.7, gain: 0.30, curve: 2.0 });
    noiseBurst(L, R, sr, rnd, 0.02, 0.20, { type: 'bp', f0: 2400, f1: 900, q: 1.2, gain: 0.16, curve: 1.8 });
    return finish(buf, sr, { rev: 0.16, peak: 0.72 });
  }

  function bladeSwing(sr, seed) {
    const rnd = makeRand(seed), buf = alloc(0.34, sr), { L, R } = buf;
    noiseBurst(L, R, sr, rnd, 0, 0.22, { type: 'bp', f0: 900, f1: 5200, q: 1.4, gain: 0.50, curve: 1.2, attack: 0.04, swell: true });
    toneBurst(L, R, sr, 0, 0.12, 520, 1500, { wave: 'saw', gain: 0.16, curve: 1.8, attack: 0.01 });
    return finish(buf, sr, { rev: 0.12, peak: 0.62 });
  }

  /* ---------- explosions ---------- */
  function explosion(sr, seed, big) {
    const rnd = makeRand(seed);
    const dur = big ? 1.5 : 0.95;
    const buf = alloc(dur, sr), { L, R } = buf;
    noiseBurst(L, R, sr, rnd, 0, big ? 1.05 : 0.62, { type: 'lp', f0: 1800, f1: 55, q: 0.6, gain: big ? 0.95 : 0.75, curve: 1.5, attack: 0.002, rumble: true });
    noiseBurst(L, R, sr, rnd, 0, big ? 0.30 : 0.20, { type: 'hp', f0: 2400, gain: big ? 0.55 : 0.40, curve: 2.2, attack: 0.0006 });
    toneBurst(L, R, sr, 0, big ? 1.0 : 0.66, big ? 68 : 82, 20, { wave: 'sine', gain: big ? 1.0 : 0.8, curve: 1.8, attack: 0.003, drive: 1.8 });
    for (let i = 0; i < (big ? 12 : 7); i++) click(L, R, sr, rnd, 0.03 + rnd() * (big ? 0.7 : 0.35), 900 + rnd() * 3200, 0.09 + rnd() * 0.08, 2.2, 0.006 + rnd() * 0.02);
    return finish(buf, sr, { rev: big ? 0.34 : 0.24, revFb: 0.86, drive: 1.5, peak: big ? 0.96 : 0.86, fade: 0.05 });
  }

  /* ---------- impacts ---------- */
  function impact(sr, seed, bright) {
    const rnd = makeRand(seed), buf = alloc(bright ? 0.20 : 0.15, sr), { L, R } = buf;
    click(L, R, sr, rnd, 0, bright ? 4200 : 2600, 0.50, 2.4, 0.006);
    toneBurst(L, R, sr, 0, 0.06, bright ? 3100 : 1900, bright ? 2400 : 1500, { wave: 'tri', gain: 0.34, curve: 3.2, attack: 0.0004 });
    toneBurst(L, R, sr, 0, 0.12, bright ? 5200 : 3300, bright ? 4300 : 2700, { wave: 'sine', gain: 0.16, curve: 2.6, attack: 0.0006 });
    noiseBurst(L, R, sr, rnd, 0, 0.07, { type: 'bp', f0: 1800, f1: 900, q: 1.2, gain: 0.20, curve: 2.4 });
    if (bright) toneBurst(L, R, sr, 0.002, 0.09, 1400, 1900, { wave: 'sine', gain: 0.12, curve: 3.0 });
    return finish(buf, sr, { rev: 0.10, peak: bright ? 0.80 : 0.72 });
  }

  function shieldHit(sr, seed, broken) {
    const rnd = makeRand(seed), buf = alloc(broken ? 0.55 : 0.22, sr), { L, R } = buf;
    click(L, R, sr, rnd, 0, 5200, 0.42, 3.6, 0.005);
    toneBurst(L, R, sr, 0, broken ? 0.42 : 0.16, 2400, broken ? 500 : 1800, { wave: 'sine', gain: 0.34, curve: 2.6, attack: 0.0006, vibrato: broken ? 0.08 : 0 });
    toneBurst(L, R, sr, 0.001, broken ? 0.36 : 0.14, 3700, broken ? 900 : 3100, { wave: 'tri', gain: 0.20, curve: 2.8 });
    if (broken) {
      noiseBurst(L, R, sr, rnd, 0, 0.45, { type: 'hp', f0: 2600, gain: 0.44, curve: 1.9 });
      for (let i = 0; i < 9; i++) click(L, R, sr, rnd, rnd() * 0.3, 2500 + rnd() * 5000, 0.12, 6, 0.005);
    }
    return finish(buf, sr, { rev: broken ? 0.26 : 0.12, peak: 0.80 });
  }

  /* ---------- enemies ---------- */
  function enemyShot(sr, seed) {
    const rnd = makeRand(seed), buf = alloc(0.42, sr), { L, R } = buf;
    noiseBurst(L, R, sr, rnd, 0, 0.09, { type: 'bp', f0: 1500, f1: 420, q: 1.0, gain: 0.52, curve: 2.4, attack: 0.001 });
    toneBurst(L, R, sr, 0, 0.13, 130, 55, { wave: 'sine', gain: 0.56, curve: 2.6, attack: 0.002, drive: 1.6 });
    toneBurst(L, R, sr, 0.005, 0.10, 520, 180, { wave: 'square', gain: 0.20, curve: 2.8, attack: 0.001 });
    noiseBurst(L, R, sr, rnd, 0.02, 0.22, { type: 'lp', f0: 700, f1: 150, q: 0.6, gain: 0.12, curve: 1.6 });
    return finish(buf, sr, { rev: 0.22, drive: 1.3, peak: 0.70 });
  }

  function enemyDie(sr, seed) {
    const rnd = makeRand(seed), buf = alloc(0.70, sr), { L, R } = buf;
    toneBurst(L, R, sr, 0, 0.40, 340, 42, { wave: 'saw', gain: 0.40, curve: 1.9, attack: 0.003, vibrato: 0.12, vibratoRate: 26 });
    toneBurst(L, R, sr, 0.01, 0.34, 1250, 240, { wave: 'sine', gain: 0.18, curve: 2.2, attack: 0.004 });
    noiseBurst(L, R, sr, rnd, 0, 0.42, { type: 'lp', f0: 2600, f1: 180, q: 0.7, gain: 0.44, curve: 1.8 });
    for (let i = 0; i < 8; i++) click(L, R, sr, rnd, 0.05 + rnd() * 0.4, 1200 + rnd() * 3800, 0.07 + rnd() * 0.10, 4, 0.006 + rnd() * 0.012);
    toneBurst(L, R, sr, 0.22, 0.30, 90, 34, { wave: 'sine', gain: 0.30, curve: 2.0, drive: 1.5 });
    return finish(buf, sr, { rev: 0.20, peak: 0.78 });
  }

  function playerHurt(sr, seed) {
    const rnd = makeRand(seed), buf = alloc(0.30, sr), { L, R } = buf;
    toneBurst(L, R, sr, 0, 0.20, 165, 68, { wave: 'square', gain: 0.42, curve: 2.2, attack: 0.001, drive: 1.5 });
    noiseBurst(L, R, sr, rnd, 0, 0.16, { type: 'lp', f0: 900, f1: 220, q: 0.8, gain: 0.36, curve: 2.2 });
    toneBurst(L, R, sr, 0.01, 0.14, 420, 120, { wave: 'tri', gain: 0.20, curve: 2.4 });
    return finish(buf, sr, { rev: 0.12, peak: 0.80 });
  }

  function bossHorn(sr, seed) {
    const rnd = makeRand(seed), buf = alloc(1.6, sr), { L, R } = buf;
    toneBurst(L, R, sr, 0, 1.3, 62, 40, { wave: 'saw', gain: 0.62, curve: 1.4, attack: 0.06, vibrato: 0.02, vibratoRate: 5 });
    toneBurst(L, R, sr, 0.05, 1.2, 93, 60, { wave: 'saw', gain: 0.34, curve: 1.5, attack: 0.08 });
    toneBurst(L, R, sr, 0, 1.4, 31, 22, { wave: 'sine', gain: 0.60, curve: 1.6, attack: 0.05 });
    noiseBurst(L, R, sr, rnd, 0, 1.2, { type: 'lp', f0: 1400, f1: 90, q: 0.6, gain: 0.30, curve: 1.3, attack: 0.08, rumble: true });
    return finish(buf, sr, { rev: 0.40, revFb: 0.88, drive: 1.3, peak: 0.90, fade: 0.2 });
  }

  function phaseShift(sr, seed) {
    const rnd = makeRand(seed), buf = alloc(0.85, sr), { L, R } = buf;
    toneBurst(L, R, sr, 0, 0.7, 620, 95, { wave: 'saw', gain: 0.42, curve: 1.8, attack: 0.01, vibrato: 0.14, vibratoRate: 12 });
    toneBurst(L, R, sr, 0.06, 0.6, 310, 70, { wave: 'square', gain: 0.20, curve: 1.8, attack: 0.02 });
    noiseBurst(L, R, sr, rnd, 0, 0.7, { type: 'bp', f0: 2600, f1: 400, q: 0.9, gain: 0.26, curve: 1.6, attack: 0.02 });
    return finish(buf, sr, { rev: 0.34, peak: 0.82 });
  }

  function pullIn(sr, seed) {
    const rnd = makeRand(seed), buf = alloc(1.5, sr), { L, R } = buf;
    toneBurst(L, R, sr, 0, 1.4, 70, 280, { wave: 'saw', gain: 0.34, curve: 1.2, attack: 0.05 });
    toneBurst(L, R, sr, 0.05, 1.3, 140, 560, { wave: 'sine', gain: 0.20, curve: 1.2, attack: 0.06 });
    noiseBurst(L, R, sr, rnd, 0, 1.35, { type: 'bp', f0: 320, f1: 2600, q: 1.1, gain: 0.26, curve: 1.1, attack: 0.08, swell: true });
    return finish(buf, sr, { rev: 0.26, peak: 0.78, fade: 0.15 });
  }

  /* ---------- mechanical ---------- */
  function mechClank(sr, seed, cfg) {
    const rnd = makeRand(seed), buf = alloc(cfg.dur, sr), { L, R } = buf;
    if (cfg.clicks) for (const c of cfg.clicks) click(L, R, sr, rnd, c[0], c[1], c[2], c[3] || 3.2, c[4] || 0.01);
    if (cfg.thunk) toneBurst(L, R, sr, cfg.thunk[0], cfg.thunk[1], cfg.thunk[2], cfg.thunk[3], { wave: 'sine', gain: cfg.thunk[4], curve: 2.4, attack: 0.001, drive: 1.4 });
    if (cfg.ring) toneBurst(L, R, sr, cfg.ring[0], cfg.ring[1], cfg.ring[2], cfg.ring[2] * 0.92, { wave: 'sine', gain: cfg.ring[3], curve: 3.0, attack: 0.0008 });
    if (cfg.hiss) noiseBurst(L, R, sr, rnd, cfg.hiss[0], cfg.hiss[1], { type: 'hp', f0: cfg.hiss[2], gain: cfg.hiss[3], curve: 1.8, attack: 0.01 });
    if (cfg.tone) toneBurst(L, R, sr, cfg.tone[0], cfg.tone[1], cfg.tone[2], cfg.tone[3], { wave: cfg.tone[4] || 'tri', gain: cfg.tone[5], curve: 2.0, attack: 0.006 });
    return finish(buf, sr, { rev: cfg.rev === undefined ? 0.14 : cfg.rev, peak: cfg.peak || 0.78 });
  }

  function reloadSeq(sr, seed, cls) {
    const rnd = makeRand(seed);
    const shotgun = cls === 'shotgun', heavy = cls === 'magnum' || cls === 'sniper', fast = cls === 'smg' || cls === 'minigun';
    const dur = shotgun ? 1.35 : heavy ? 1.15 : fast ? 0.75 : 0.95;
    const buf = alloc(dur, sr), { L, R } = buf;
    const t = shotgun ? [0, 0.30, 0.62, 1.02] : heavy ? [0, 0.26, 0.55, 0.92] : [0, 0.18, 0.44, 0.74];
    click(L, R, sr, rnd, t[0], 1900, 0.55, 3.0, 0.012);
    noiseBurst(L, R, sr, rnd, t[0] + 0.01, 0.07, { type: 'bp', f0: 1400, f1: 700, q: 1.1, gain: 0.22, curve: 2.0 });
    click(L, R, sr, rnd, t[1], 800, 0.42, 2.6, 0.03);
    toneBurst(L, R, sr, t[1], 0.09, 210, 120, { wave: 'sine', gain: 0.24, curve: 2.6, drive: 1.3 });
    click(L, R, sr, rnd, t[2], 1500, 0.46, 3.4, 0.02);
    click(L, R, sr, rnd, t[2] + 0.05, 620, 0.50, 2.4, 0.045);
    toneBurst(L, R, sr, t[2] + 0.04, 0.10, 150, 90, { wave: 'sine', gain: 0.30, curve: 2.6, drive: 1.4 });
    click(L, R, sr, rnd, t[3], 2300, 0.42, 4.0, 0.018);
    if (shotgun) { click(L, R, sr, rnd, 1.12, 1100, 0.34, 3.0, 0.03); }
    if (cls === 'rail') noiseBurst(L, R, sr, rnd, 0.05, 0.5, { type: 'hp', f0: 4200, gain: 0.12, curve: 1.4, attack: 0.1 });
    return finish(buf, sr, { rev: 0.16, peak: 0.74 });
  }

  /* ---------- UI / feedback ---------- */
  function blip(sr, seed, notes, cfg) {
    const rnd = makeRand(seed);
    const dur = cfg.dur || 0.3;
    const buf = alloc(dur, sr), { L, R } = buf;
    notes.forEach((n, i) => {
      const t0 = n[0], f = n[1], len = n[2] || 0.12, g = n[3] === undefined ? 0.4 : n[3];
      toneBurst(L, R, sr, t0, len, f, f * (cfg.glide || 1.0), { wave: cfg.wave || 'tri', gain: g, curve: cfg.curve || 2.6, attack: cfg.attack || 0.003 });
      if (cfg.spark) noiseBurst(L, R, sr, rnd, t0, 0.02, { type: 'hp', f0: 6000, gain: g * 0.25, curve: 2.4 });
    });
    return finish(buf, sr, { rev: cfg.rev === undefined ? 0.18 : cfg.rev, peak: cfg.peak || 0.7 });
  }

  function uiClick(sr, seed) {
    const rnd = makeRand(seed), buf = alloc(0.09, sr), { L, R } = buf;
    click(L, R, sr, rnd, 0, 3400, 0.34, 3.6, 0.006);
    toneBurst(L, R, sr, 0, 0.04, 1250, 1750, { wave: 'sine', gain: 0.16, curve: 3.0, attack: 0.0006 });
    return finish(buf, sr, { rev: 0.06, peak: 0.55 });
  }

  function stepThud(sr, seed) {
    const rnd = makeRand(seed), buf = alloc(0.14, sr), { L, R } = buf;
    noiseBurst(L, R, sr, rnd, 0, 0.06, { type: 'lp', f0: 900, f1: 240, q: 0.8, gain: 0.30, curve: 2.6 });
    toneBurst(L, R, sr, 0, 0.07, 110, 60, { wave: 'sine', gain: 0.22, curve: 2.8 });
    return finish(buf, sr, { rev: 0.05, peak: 0.5 });
  }

  function heartbeatThump(sr, seed) {
    const rnd = makeRand(seed), buf = alloc(0.42, sr), { L, R } = buf;
    toneBurst(L, R, sr, 0, 0.16, 72, 42, { wave: 'sine', gain: 0.80, curve: 2.4, drive: 1.5 });
    toneBurst(L, R, sr, 0.17, 0.13, 62, 36, { wave: 'sine', gain: 0.55, curve: 2.6, drive: 1.4 });
    noiseBurst(L, R, sr, rnd, 0, 0.1, { type: 'lp', f0: 500, f1: 180, q: 0.8, gain: 0.14, curve: 2.4 });
    return finish(buf, sr, { rev: 0.1, peak: 0.72 });
  }

  function sizzle(sr, seed) {
    const rnd = makeRand(seed), buf = alloc(0.42, sr), { L, R } = buf;
    noiseBurst(L, R, sr, rnd, 0, 0.34, { type: 'hp', f0: 4200, q: 0.7, gain: 0.34, curve: 1.8, attack: 0.004 });
    for (let i = 0; i < 10; i++) click(L, R, sr, rnd, rnd() * 0.3, 3000 + rnd() * 5000, 0.06, 5, 0.004);
    toneBurst(L, R, sr, 0, 0.24, 240, 110, { wave: 'saw', gain: 0.14, curve: 2.0, attack: 0.006 });
    return finish(buf, sr, { rev: 0.1, peak: 0.6 });
  }

  /* ---------- recipe table ---------- */
  const GUN_ALIAS = { pistol: 'pistol', smg: 'smg', rifle: 'rifle', minigun: 'minigun', shotgun: 'shotgun', sniper: 'sniper', magnum: 'magnum' };
  const RECIPES = {
    // weapon fire
    pistol: (sr, s) => gunShot(sr, GUN.pistol, s),
    smg: (sr, s) => gunShot(sr, GUN.smg, s),
    rifle: (sr, s) => gunShot(sr, GUN.rifle, s),
    minigun: (sr, s) => gunShot(sr, GUN.minigun, s),
    shotgun: (sr, s) => gunShot(sr, GUN.shotgun, s),
    sniper: (sr, s) => gunShot(sr, GUN.sniper, s),
    magnum: (sr, s) => gunShot(sr, GUN.magnum, s),
    rail: railShot,
    snipeshot: (sr, s) => railShot(sr, s ^ 0x51ed),
    arc: arcZap,
    gl: glThunk,
    flame: flameHiss,
    bow: bowTwang,
    blade: bladeSwing,
    // explosions / impacts
    boom: (sr, s) => explosion(sr, s, true),
    blast: (sr, s) => explosion(sr, s, false),
    hit: (sr, s) => impact(sr, s, false),
    headshot: (sr, s) => impact(sr, s, true),
    shield: (sr, s) => shieldHit(sr, s, false),
    shieldbreak: (sr, s) => shieldHit(sr, s, true),
    // enemies
    enemyshot: enemyShot,
    die: enemyDie,
    hurt: playerHurt,
    boss: bossHorn,
    phase: phaseShift,
    pull: pullIn,
    acid: sizzle,
    // mechanical
    reload: (sr, s, cls) => reloadSeq(sr, s, cls),
    empty: (sr, s) => mechClank(sr, s, { dur: 0.13, clicks: [[0, 1900, 0.55, 3.4, 0.008], [0.02, 900, 0.36, 2.6, 0.02]], peak: 0.6, rev: 0.06 }),
    latch: (sr, s) => mechClank(sr, s, { dur: 0.2, clicks: [[0, 1500, 0.5, 3.0, 0.012], [0.05, 700, 0.3, 2.6, 0.03]], thunk: [0.02, 0.12, 220, 120, 0.4], peak: 0.7 }),
    lock: (sr, s) => mechClank(sr, s, { dur: 0.4, clicks: [[0.45, 3000, 0.3, 4.0, 0.01]], tone: [0, 0.5, 900, 1600, 'sine', 0.12], peak: 0.55, rev: 0.2 }),
    turret: (sr, s) => mechClank(sr, s, { dur: 0.22, clicks: [[0, 1400, 0.5, 3.0, 0.012]], thunk: [0, 0.12, 260, 150, 0.34], ring: [0.02, 0.1, 2400, 0.10], peak: 0.7 }),
    mine: (sr, s) => mechClank(sr, s, { dur: 0.18, clicks: [[0, 2200, 0.42, 3.4, 0.008]], tone: [0, 0.1, 1400, 2100, 'square', 0.14], peak: 0.62 }),
    overheat: (sr, s) => mechClank(sr, s, { dur: 0.9, hiss: [0, 0.85, 3800, 0.30], tone: [0, 0.6, 900, 180, 'saw', 0.18], clicks: [[0.1, 1600, 0.2, 3, 0.02], [0.35, 1200, 0.16, 3, 0.02]], peak: 0.72, rev: 0.18 }),
    // player feedback / UI
    ui: uiClick,
    buy: (sr, s) => blip(sr, s, [[0, 520, 0.1, 0.4], [0.08, 880, 0.14, 0.38]], { dur: 0.32, wave: 'tri', peak: 0.66 }),
    deny: (sr, s) => blip(sr, s, [[0, 200, 0.13, 0.42], [0.02, 150, 0.14, 0.30]], { dur: 0.22, wave: 'square', peak: 0.6, rev: 0.06 }),
    coin: (sr, s) => blip(sr, s, [[0, 1350, 0.09, 0.34], [0.05, 2000, 0.10, 0.26]], { dur: 0.24, wave: 'tri', spark: true, peak: 0.62 }),
    pickup: (sr, s) => blip(sr, s, [[0, 700, 0.1, 0.34], [0.06, 1050, 0.14, 0.30]], { dur: 0.34, wave: 'sine', peak: 0.66, rev: 0.24 }),
    armor: (sr, s) => blip(sr, s, [[0, 320, 0.22, 0.36], [0.02, 480, 0.20, 0.22]], { dur: 0.34, wave: 'tri', glide: 1.8, peak: 0.66 }),
    powerup: (sr, s) => blip(sr, s, [[0, 440, 0.13, 0.34], [0.07, 554, 0.13, 0.32], [0.14, 659, 0.13, 0.30], [0.21, 880, 0.18, 0.34]], { dur: 0.55, wave: 'tri', peak: 0.72, rev: 0.24 }),
    combo: (sr, s) => blip(sr, s, [[0, 760, 0.06, 0.26], [0.04, 1010, 0.07, 0.2]], { dur: 0.16, wave: 'square', peak: 0.55, rev: 0.08 }),
    zoom: (sr, s) => blip(sr, s, [[0, 820, 0.05, 0.16]], { dur: 0.1, wave: 'square', peak: 0.42, rev: 0.04 }),
    swap: (sr, s) => blip(sr, s, [[0, 300, 0.06, 0.24], [0.04, 520, 0.08, 0.2]], { dur: 0.16, wave: 'tri', peak: 0.5 }),
    surge: (sr, s) => blip(sr, s, [[0, 240, 0.3, 0.3], [0.02, 720, 0.3, 0.2]], { dur: 0.4, wave: 'saw', glide: 2.4, peak: 0.62, rev: 0.2 }),
    killding: (sr, s) => blip(sr, s, [[0, 1550, 0.09, 0.26], [0.02, 2350, 0.12, 0.18]], { dur: 0.24, wave: 'sine', spark: true, peak: 0.58, rev: 0.2 }),
    sting: (sr, s) => blip(sr, s, [[0, 523, 0.2, 0.24], [0.09, 659, 0.2, 0.22], [0.18, 784, 0.2, 0.20], [0.27, 1047, 0.26, 0.22]], { dur: 0.62, wave: 'tri', peak: 0.7, rev: 0.26 }),
    wave: (sr, s) => blip(sr, s, [[0, 220, 0.4, 0.34], [0.24, 660, 0.16, 0.26], [0.34, 990, 0.14, 0.2]], { dur: 0.62, wave: 'saw', peak: 0.74, rev: 0.24 }),
    win: (sr, s) => blip(sr, s, [[0, 523, 0.3, 0.34], [0.15, 659, 0.3, 0.32], [0.30, 784, 0.3, 0.30], [0.45, 1047, 0.5, 0.32]], { dur: 1.0, wave: 'tri', peak: 0.8, rev: 0.3 }),
    lose: (sr, s) => blip(sr, s, [[0, 330, 0.5, 0.34], [0.2, 262, 0.5, 0.30], [0.45, 165, 0.7, 0.32]], { dur: 1.2, wave: 'saw', peak: 0.76, rev: 0.3 }),
    step: stepThud,
    heartbeat: heartbeatThump
  };

  /* ---------- ambient bed: seamless loop, per arena ---------- */
  const ARENA = {
    depot: { base: 46, hum: 0, air: 760, airG: 0.30, rain: 0, rumble: 0.35, clank: 3, crackle: 0.4, gust: 0.45 },
    dunes: { base: 41, hum: 0, air: 1180, airG: 0.40, rain: 0, rumble: 0.15, clank: 1, crackle: 0.2, gust: 0.8 },
    foundry: { base: 36, hum: 62, air: 520, airG: 0.22, rain: 0, rumble: 0.8, clank: 5, crackle: 1.4, gust: 0.2 },
    neon: { base: 55, hum: 100, air: 900, airG: 0.26, rain: 0.42, rumble: 0.2, clank: 2, crackle: 1.0, gust: 0.3 },
    glacier: { base: 42, hum: 0, air: 2400, airG: 0.34, rain: 0, rumble: 0.1, clank: 1, crackle: 0.8, gust: 1.0 },
    skyline: { base: 44, hum: 88, air: 1400, airG: 0.34, rain: 0, rumble: 0.25, clank: 2, crackle: 0.4, gust: 0.7 },
    frost: { base: 40, hum: 0, air: 2600, airG: 0.32, rain: 0, rumble: 0.12, clank: 1, crackle: 0.9, gust: 1.1 },
    storm: { base: 38, hum: 0, air: 1600, airG: 0.30, rain: 0.85, rumble: 0.45, clank: 1, crackle: 0.3, gust: 1.0 },
    lava: { base: 34, hum: 0, air: 420, airG: 0.20, rain: 0, rumble: 1.0, clank: 2, crackle: 1.6, gust: 0.15 },
    tide: { base: 43, hum: 0, air: 1000, airG: 0.30, rain: 0.2, rumble: 0.3, clank: 0, crackle: 0.2, gust: 1.2 },
    nexus: { base: 52, hum: 120, air: 1800, airG: 0.24, rain: 0, rumble: 0.3, clank: 2, crackle: 1.2, gust: 0.35 },
    horizon: { base: 47, hum: 74, air: 1200, airG: 0.28, rain: 0, rumble: 0.25, clank: 1, crackle: 0.5, gust: 0.6 },
    citadel: { base: 39, hum: 58, air: 700, airG: 0.26, rain: 0.1, rumble: 0.5, clank: 4, crackle: 0.8, gust: 0.4 }
  };

  function ambient(sr, map, seed) {
    const cfg = ARENA[map] || ARENA.depot;
    const loop = 6.0, xf = 0.6;
    const n = Math.round(loop * sr), nf = Math.round(xf * sr);
    const total = n + nf;
    const L = new Float32Array(total), R = new Float32Array(total);
    const rnd = makeRand(seed || 0x5eed);

    // sub drone + slow beating detune
    for (let i = 0; i < total; i++) {
      const t = i / sr, u = i / total;
      const drift = 1 + 0.004 * Math.sin(TAU * t / loop * 0.5);
      const v = Math.sin(TAU * cfg.base * drift * t) * 0.5 + Math.sin(TAU * (cfg.base * 1.5) * t + 0.7) * 0.22 + Math.sin(TAU * (cfg.base * 0.5) * t) * 0.3;
      const trem = 0.72 + 0.28 * Math.sin(TAU * t / loop * 2);
      L[i] += v * 0.16 * trem;
      R[i] += v * 0.16 * trem * (0.94 + 0.06 * Math.sin(TAU * t / loop * 3));
    }
    // electrical hum (neon / industrial)
    if (cfg.hum) {
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        const buzz = Math.sin(TAU * cfg.hum * t) * 0.5 + Math.sin(TAU * cfg.hum * 2 * t) * 0.24 + Math.sin(TAU * cfg.hum * 3.02 * t) * 0.1;
        const am = 0.6 + 0.4 * Math.sin(TAU * t / loop * 4);
        L[i] += buzz * 0.028 * am; R[i] += buzz * 0.026 * am;
      }
    }
    // air / wind bed
    noiseBurst(L, R, sr, rnd, 0, loop + xf, { type: 'bp', f0: cfg.air * 0.7, f1: cfg.air * 1.35, q: 0.55, gain: cfg.airG * 0.22, curve: 0.02, attack: 0.35, pink: true, swell: false });
    // slow gusts
    for (let g = 0; g < 2; g++) {
      const t0 = (g / 2) * loop + rnd() * 0.4;
      noiseBurst(L, R, sr, rnd, t0, 2.2, { type: 'bp', f0: 620, f1: 1500, q: 0.7, gain: 0.05 * cfg.gust, curve: 1.2, attack: 0.7, swell: true, pink: true });
    }
    // ground rumble
    if (cfg.rumble) noiseBurst(L, R, sr, rnd, 0, loop + xf, { type: 'lp', f0: 150, f1: 90, q: 0.7, gain: 0.12 * cfg.rumble, curve: 0.02, attack: 0.4 });
    // rain / water hiss
    if (cfg.rain) noiseBurst(L, R, sr, rnd, 0, loop + xf, { type: 'hp', f0: 3800, q: 0.6, gain: 0.035 * cfg.rain, curve: 0.02, attack: 0.3 });
    // sparse distant events (clanks, crackles, drips) - kept out of the gunfire band
    const ev = Math.round(cfg.clank * 2), cr = Math.round(cfg.crackle * 3);
    for (let i = 0; i < ev; i++) {
      const t0 = rnd() * loop, pan = rnd() * 1.6 - 0.8, f = 900 + rnd() * 1400;
      click(L, R, sr, rnd, t0, f, 0.05 + rnd() * 0.05, 5.5, 0.02, pan);
      toneBurst(L, R, sr, t0, 0.35 + rnd() * 0.4, f * 0.5, f * 0.42, { wave: 'sine', gain: 0.02 + rnd() * 0.02, curve: 3.0, attack: 0.004, pan: pan });
    }
    for (let i = 0; i < cr; i++) {
      const t0 = rnd() * loop, pan = rnd() * 1.6 - 0.8;
      click(L, R, sr, rnd, t0, 2600 + rnd() * 4200, 0.02 + rnd() * 0.035, 7, 0.004, pan);
    }
    // fold the tail into the head so the loop is seamless
    for (let i = 0; i < nf; i++) {
      const g = i / nf;
      L[i] = L[i] * g + L[n + i] * (1 - g);
      R[i] = R[i] * g + R[n + i] * (1 - g);
    }
    const outL = L.subarray(0, n), outR = R.subarray(0, n);
    dcBlock(outL, outR);
    const p = peakOf(outL, outR);
    if (p > 0.5) { const g = 0.5 / p; for (let i = 0; i < n; i++) { outL[i] *= g; outR[i] *= g; } }
    return { L: outL, R: outR, sr: sr };
  }

  /* ---------- mix table (shared with the offline renderer so the demo recording
     uses the same bus levels as the live game) ---------- */
  const MIX = {
    bus: { weapons: 0.92, impacts: 0.72, enemies: 0.58, player: 0.80, ui: 0.50, ambience: 0.30, external: 1.0 },
    limiter: { threshold: -2.0, knee: 3, ratio: 12, attack: 0.003, release: 0.18 },
    duck: { amount: 0.55, hold: 0.16, release: 0.5 }
  };
  const BUS_OF = {};
  ['pistol', 'smg', 'rifle', 'minigun', 'shotgun', 'sniper', 'magnum', 'rail', 'arc', 'gl', 'flame', 'bow', 'blade', 'snipeshot', 'reload', 'empty', 'boom', 'blast'].forEach((n) => { BUS_OF[n] = 'weapons'; });
  ['hit', 'headshot', 'shield', 'shieldbreak'].forEach((n) => { BUS_OF[n] = 'impacts'; });
  ['enemyshot', 'die', 'boss', 'phase', 'pull', 'acid'].forEach((n) => { BUS_OF[n] = 'enemies'; });
  ['hurt', 'heartbeat', 'step'].forEach((n) => { BUS_OF[n] = 'player'; });
  const TRIM = { ui: 0.85, zoom: 0.9, step: 0.9, empty: 0.9, coin: 0.9, combo: 0.9 };

  const NAMES = Object.keys(RECIPES);
  function make(name, sr, seed) {
    const fn = RECIPES[name];
    if (!fn) return null;
    return fn(sr || 44100, (seed === undefined ? 1 : seed) * 2654435761 >>> 0, arguments[3]);
  }
  return {
    make: make, ambient: ambient, names: NAMES, RECIPES: RECIPES, gunConfigs: GUN, arenaConfigs: ARENA,
    MIX: MIX, BUS_OF: BUS_OF, TRIM: TRIM, ALIAS: GUN_ALIAS,
    // exposed for tests and the offline renderer
    _internals: { gunShot: gunShot, explosion: explosion, impact: impact, click: click, noiseBurst: noiseBurst, toneBurst: toneBurst, addReverb: addReverb, normalize: normalize, peakOf: peakOf, makeRand: makeRand }
  };
});
