/* nb-audio.js - Neon Breach audio layer: mixing graph, ambience, controls.
 *
 * Load order (both plain scripts, deferred):
 *   <script defer src="audio/nb-synth.js"></script>
 *   <script defer src="audio/nb-audio.js"></script>
 *
 * Public surface: window.NeonAudio
 *   sfx(kind, vol)          drop-in replacement for the game's sfx(); returns
 *                           true when this layer played the sound, false when it
 *                           does not know the kind (game falls back to its own).
 *   fire(cls, o) / impact(k) / enemy(k) / reload(cls) / pickup(k) / ui(k)
 *   arena(mapId) / stopAmbient()
 *   setVolume(v) / setMuted(b) / setFxVolume(v) / state()
 *
 * No samples are downloaded. Every sound is computed in nb-synth.js on first
 * use (a few ms), then cached as an AudioBuffer.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined') return;
  const S = window.NBSynth;
  if (!S) { try { console.warn('[neon-audio] nb-synth.js must load first'); } catch (e) {} return; }
  const MIX = S.MIX, BUS_OF = S.BUS_OF, TRIM = S.TRIM;

  const VERSION = '1.0.0';
  const PKEY = 'nb10.audio.v1';
  const FIRE = { pistol: 1, smg: 1, rifle: 1, minigun: 1, shotgun: 1, sniper: 1, magnum: 1, rail: 1, arc: 1, gl: 1, bow: 1, snipeshot: 1 };
  const COOL = { ui: 0.045, hit: 0.018, headshot: 0.02, coin: 0.03, shield: 0.03, combo: 0.05, step: 0.14, boom: 0.05, blast: 0.05, zoom: 0.06, empty: 0.08, pickup: 0.05, killding: 0.06 };
  const ALIAS = {
    baton: 'blade', harpoon: 'bow', sunder: 'rail', tremor: 'blast', lmg: 'rifle', asg: 'shotgun',
    wasp: 'gl', burst: 'rifle', xbow: 'bow', rico: 'magnum', horn: 'gl', vortex: 'gl', rang: 'bow',
    nova: 'gl', dmr: 'rifle', shred: 'shotgun', cryo: 'smg', siphon: 'magnum', breaker: 'rifle',
    arc2: 'magnum', reaper: 'magnum', havoc: 'rifle', cinder: 'rifle', spot: 'smg', long: 'magnum',
    freeze: 'rifle', bounty: 'magnum', shove: 'shotgun', sapper: 'magnum', spin: 'rifle', flak: 'gl',
    rush: 'rifle', echo: 'smg', carom: 'magnum', pulse: 'smg', cascade: 'rifle', anvil: 'rifle', scav: 'rifle'
  };

  let prefs = { vol: 0.8, muted: false, fx: 1, amb: true, seen: false };
  try { const raw = localStorage.getItem(PKEY); if (raw) prefs = Object.assign(prefs, JSON.parse(raw) || {}, { seen: true }); } catch (e) {}
  let saveT = 0;
  function savePrefs() {
    clearTimeout(saveT);
    saveT = setTimeout(() => { try { localStorage.setItem(PKEY, JSON.stringify({ vol: prefs.vol, muted: prefs.muted, fx: prefs.fx, amb: prefs.amb, seen: true })); } catch (e) {} }, 250);
  }

  const AMBSR = 16000;
  const AMBCACHE = new Map();
  const E = { ctx: null, master: null, limiter: null, bus: {}, ambGain: null, ambLow: null, amb: { src: null, gain: null, map: null, buf: null }, cache: new Map(), bytes: 0, voices: 0, last: new Map(), low: false, hidden: false, preloaded: false, fails: 0 };

  function maxVoices() { return E.low ? 14 : 26; }

  function init() {
    if (E.ctx) { resume(); return E.ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { E.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { E.ctx = new AC(); } catch (e2) { return null; } }
    const ctx = E.ctx;
    try {
      E.limiter = ctx.createDynamicsCompressor();
      const L = MIX.limiter;
      E.limiter.threshold.value = L.threshold; E.limiter.knee.value = L.knee;
      E.limiter.ratio.value = L.ratio; E.limiter.attack.value = L.attack; E.limiter.release.value = L.release;
      if (!prefs.seen) adoptSliders();
      E.master = ctx.createGain();
      E.master.gain.value = prefs.muted ? 0 : prefs.vol;
      E.master.connect(E.limiter); E.limiter.connect(ctx.destination);
      for (const k in MIX.bus) {
        const g = ctx.createGain(); g.gain.value = MIX.bus[k]; g.connect(E.master); E.bus[k] = g;
      }
      // ambience sits under the guns and gets its own duck gain + a gentle top roll-off
      E.ambLow = ctx.createBiquadFilter(); E.ambLow.type = 'lowpass'; E.ambLow.frequency.value = 6200; E.ambLow.Q.value = 0.6;
      E.ambGain = ctx.createGain(); E.ambGain.gain.value = 1;
      E.ambLow.connect(E.ambGain); E.ambGain.connect(E.bus.ambience);
      ctx.addEventListener && ctx.addEventListener('statechange', () => { if (ctx.state === 'running') preload(); });
    } catch (e) { E.ctx = null; return null; }
    resume();
    return E.ctx;
  }

  function resume() {
    if (!E.ctx) return;
    if (E.ctx.state === 'suspended') { const p = E.ctx.resume(); if (p && p.catch) p.catch(() => {}); }
    if (E.ctx.state === 'running') preload();
  }

  /* ---------- buffer cache ---------- */
  function getBuffer(name, variant) {
    if (!E.ctx) return null;
    const key = variant ? name + '#' + variant : name;
    const cls = typeof variant === 'string' ? variant : null;
    const hit = E.cache.get(key);
    if (hit) { hit.t = performance.now(); return hit.buf; }
    let made = null;
    try { made = S.make(name, E.ctx.sampleRate, (typeof variant === 'number' ? 977 * (variant + 1) : 1) + (name.length * 131), cls); } catch (e) { made = null; }
    if (!made || !made.L || !made.L.length) { E.lastError = 'bake:' + name; return null; }
    const ab = E.ctx.createBuffer(2, made.L.length, E.ctx.sampleRate);
    ab.getChannelData(0).set(made.L); ab.getChannelData(1).set(made.R);
    E.cache.set(key, { buf: ab, t: performance.now(), bytes: made.L.length * 8 });
    E.bytes += made.L.length * 8;
    if (E.bytes > 12e6) evict();
    return ab;
  }
  function evict() {
    const keep = ['weapons'];
    const list = [...E.cache.entries()].filter(([k]) => BUS_OF[k.split('#')[0]] !== 'weapons').sort((a, b) => a[1].t - b[1].t);
    for (const [k, v] of list) {
      if (E.bytes <= 9e6) break;
      E.cache.delete(k); E.bytes -= v.bytes;
    }
    if (E.bytes > 12e6) { // last resort: drop oldest gun buffers too
      const all = [...E.cache.entries()].sort((a, b) => a[1].t - b[1].t);
      for (const [k, v] of all) { if (E.bytes <= 9e6) break; E.cache.delete(k); E.bytes -= v.bytes; }
    }
  }

  /* ---------- playback ---------- */
  function play(name, o) {
    o = o || {};
    if (!E.ctx) init();
    if (!E.ctx || E.ctx.state !== 'running' || prefs.muted) return false;
    const busName = BUS_OF[name] || 'ui';
    const bus = E.bus[busName];
    if (!bus) return false;
    const now = E.ctx.currentTime;
    const cd = COOL[name] || 0;
    if (cd) { const t = E.last.get(name) || -9; if (now - t < cd) return true; E.last.set(name, now); }
    if (E.voices >= maxVoices() && busName !== 'weapons') return true;
    const buf = getBuffer(name, o.variant);
    if (!buf) return false;
    let src;
    try { src = E.ctx.createBufferSource(); } catch (e) { return false; }
    src.buffer = buf;
    src.playbackRate.value = o.rate === undefined ? 1 : o.rate;
    const g = E.ctx.createGain();
    g.gain.value = (o.gain === undefined ? 1 : o.gain) * (TRIM[name] || 1) * prefs.fx;
    src.connect(g);
    let tail = g;
    if (E.ctx.createStereoPanner) {
      const p = E.ctx.createStereoPanner();
      p.pan.value = o.pan === undefined ? (Math.random() * 2 - 1) * 0.22 : o.pan;
      g.connect(p); tail = p;
    }
    tail.connect(bus);
    E.voices++;
    src.onended = () => { E.voices = Math.max(0, E.voices - 1); try { g.disconnect(); tail.disconnect(); } catch (e) {} };
    try { src.start(now + (o.delay || 0)); } catch (e) { E.voices = Math.max(0, E.voices - 1); return false; }
    if (busName === 'weapons') duck();
    return true;
  }

  function duck() {
    if (!E.ambGain || !E.ctx) return;
    const t = E.ctx.currentTime;
    try {
      E.ambGain.gain.setTargetAtTime(MIX.duck.amount, t, 0.02);
      E.ambGain.gain.setTargetAtTime(1, t + MIX.duck.hold, MIX.duck.release / 3);
    } catch (e) {}
  }

  /* ---------- the game's sfx() entry point ---------- */
  function sfx(kind, vol) {
    if (!kind) return false;
    let k = ALIAS[kind] || kind;
    if (!S.RECIPES[k]) return false; // unknown to this layer: let the game's own synth have it
    const g = vol === undefined || vol === null ? 1 : vol;
    const o = { gain: g, rate: 0.965 + Math.random() * 0.07 };
    if (FIRE[k]) o.variant = Math.random() < 0.5 ? 0 : 1;
    return play(k, o);
  }

  /* ---------- ambience ---------- */
  function currentMap() {
    let m = null;
    try { m = new URLSearchParams(location.search).get('map'); } catch (e) {}
    if (m && S.arenaConfigs[m]) return m;
    return 'depot';
  }

  function arena(mapId) {
    const map = mapId && S.arenaConfigs[mapId] ? mapId : currentMap();
    if (!E.ctx) init();
    if (!E.ctx) return;
    if (E.amb.map === map && E.amb.src) return;
    if (!prefs.amb) return;
    let ab = AMBCACHE.get(map);
    if (!ab) {
      let buf = null;
      try { buf = S.ambient(AMBSR, map, map.length * 7919 + 13); } catch (e) { E.lastError = 'ambient:' + (e && e.message); buf = null; }
      if (!buf) return;
      ab = E.ctx.createBuffer(2, buf.L.length, AMBSR);
      ab.getChannelData(0).set(buf.L); ab.getChannelData(1).set(buf.R);
      AMBCACHE.set(map, ab);
    }
    const src = E.ctx.createBufferSource(); src.buffer = ab; src.loop = true;
    const g = E.ctx.createGain(); g.gain.value = 0;
    src.connect(g); g.connect(E.ambLow);
    try { src.start(); } catch (e) { return; }
    const now = E.ctx.currentTime;
    g.gain.setTargetAtTime(1, now, 0.9);
    const old = E.amb;
    if (old.src) {
      try {
        old.gain.gain.cancelScheduledValues(now);
        old.gain.gain.setTargetAtTime(0, now, 0.5);
        setTimeout(() => { try { old.src.stop(); old.src.disconnect(); } catch (e) {} }, 2200);
      } catch (e) {}
    }
    E.amb = { src: src, gain: g, map: map, buf: ab };
  }

  function stopAmbient(fade) {
    if (!E.amb.src || !E.ctx) { E.amb = { src: null, gain: null, map: null, buf: null }; return; }
    const now = E.ctx.currentTime, old = E.amb;
    try {
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setTargetAtTime(0, now, (fade || 0.8) / 3);
      setTimeout(() => { try { old.src.stop(); old.src.disconnect(); } catch (e) {} }, (fade || 0.8) * 1200 + 400);
    } catch (e) {}
    E.amb = { src: null, gain: null, map: null, buf: null };
  }

  /* ---------- preload: bake in idle slices, never on the first-paint path ---------- */
  function preload() {
    if (E.preloaded || !E.ctx || E.ctx.state !== 'running') return;
    E.preloaded = true;
    const tier1 = ['pistol', 'smg', 'rifle', 'shotgun', 'minigun', 'magnum', 'rail', 'hit', 'headshot', 'enemyshot', 'die', 'reload', 'ui', 'pickup', 'boom'];
    const tier2 = ['sniper', 'gl', 'flame', 'arc', 'bow', 'blade', 'blast', 'shield', 'shieldbreak', 'boss', 'phase', 'pull', 'coin', 'powerup', 'wave', 'empty', 'hurt', 'sting'];
    const idle = window.requestIdleCallback || function (fn) { return setTimeout(() => fn({ timeRemaining: () => 8 }), 90); };
    const run = (list, done) => {
      let i = 0;
      const step = (dl) => {
        while (i < list.length && (!dl || dl.timeRemaining() > 8)) { try { getBuffer(list[i]); } catch (e) {} i++; }
        if (i < list.length) idle(step); else if (done) done();
      };
      idle(step);
    };
    run(tier1, () => run(tier2, () => { try { arena(currentMap()); } catch (e) {} }));
  }

  /* ---------- controls ---------- */
  function setVolume(v, fromUI) {
    v = Math.max(0, Math.min(1, +v || 0));
    prefs.vol = v; if (prefs.muted && v > 0) prefs.muted = false;
    applyGain(); savePrefs();
    if (!fromUI) { const el = document.getElementById('sVol'); if (el) el.value = Math.round(v * 100); }
    syncMuteBox();
  }
  function setMuted(b) {
    prefs.muted = !!b; applyGain(); savePrefs(); syncMuteBox();
  }
  function setFxVolume(v, fromUI) {
    v = Math.max(0, Math.min(1, +v || 0));
    prefs.fx = v; savePrefs();
    if (!fromUI) { const el = document.getElementById('sSfx'); if (el) el.value = Math.round(v * 100); }
  }
  function setAmbientEnabled(b) { prefs.amb = !!b; if (!b) stopAmbient(0.4); else arena(); savePrefs(); }
  function adoptSliders() {
    const v = document.getElementById('sVol'), f = document.getElementById('sSfx');
    if (v) prefs.vol = Math.max(0, Math.min(1, (+v.value || 60) / 100));
    if (f) prefs.fx = Math.max(0, Math.min(1, (+f.value || 100) / 100));
    prefs.seen = true; savePrefs();
  }
  function applyGain() {
    if (!E.master || !E.ctx) return;
    const target = prefs.muted ? 0 : prefs.vol;
    try { E.master.gain.setTargetAtTime(target, E.ctx.currentTime, 0.02); } catch (e) { E.master.gain.value = target; }
  }
  function syncMuteBox() {
    const cb = document.getElementById('nbAudioMute');
    if (cb) cb.checked = !!prefs.muted;
  }

  function bindUI() {
    const v = document.getElementById('sVol');
    if (v && !v.dataset.nbAudio) {
      v.dataset.nbAudio = '1';
      // first run: adopt whatever the game's slider already shows, then own it
      if (prefs.seen) v.value = Math.round(prefs.vol * 100);
      v.addEventListener('input', () => setVolume(v.value / 100, true));
      v.addEventListener('change', () => setVolume(v.value / 100, true));
    }
    const f = document.getElementById('sSfx');
    if (f && !f.dataset.nbAudio) {
      f.dataset.nbAudio = '1';
      if (prefs.seen) f.value = Math.round(prefs.fx * 100);
      f.addEventListener('input', () => setFxVolume(f.value / 100, true));
      f.addEventListener('change', () => setFxVolume(f.value / 100, true));
    }
    const panel = document.querySelector('#setPanel .set');
    if (panel && !panel.querySelector('#nbAudioMute')) {
      const lab = document.createElement('label');
      lab.id = 'nbAudioRow';
      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.id = 'nbAudioMute'; cb.checked = !!prefs.muted;
      cb.addEventListener('change', () => setMuted(cb.checked));
      lab.appendChild(cb);
      lab.appendChild(document.createTextNode(' Mute all sound'));
      panel.appendChild(lab);
    }
  }

  /* ---------- in-arena detection so ambience follows the match ---------- */
  let arenaPoll = 0;
  function pollArena() {
    const hud = document.getElementById('hud');
    if (!hud) return; // not the game page: ambience stays under explicit control
    let inGame = false;
    try { inGame = getComputedStyle(hud).display !== 'none'; } catch (e) {}
    if (inGame && !E.amb.src) arena();
    else if (!inGame && E.amb.src) stopAmbient(1.0);
  }

  function unlock() {
    init();
    if (E.ctx && E.ctx.state === 'running') { bindUI(); preload(); }
  }

  /* ---------- boot ---------- */
  function boot() {
    bindUI();
    ['pointerdown', 'touchstart', 'keydown', 'mousedown'].forEach((ev) => window.addEventListener(ev, unlock, { passive: true }));
    document.addEventListener('visibilitychange', () => {
      E.hidden = document.hidden;
      if (!E.ctx) return;
      if (document.hidden) { try { E.ctx.suspend(); } catch (e) {} }
      else { resume(); }
    });
    window.addEventListener('keydown', (e) => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'm' || e.key === 'M') setMuted(!prefs.muted);
    });
    arenaPoll = setInterval(pollArena, 800);
  }

  const NeonAudio = {
    version: VERSION,
    init: init, resume: resume,
    sfx: sfx,
    fire: (cls, o) => play(ALIAS[cls] || cls, Object.assign({ variant: Math.random() < 0.5 ? 0 : 1, rate: 0.965 + Math.random() * 0.07 }, o || {})),
    impact: (k, o) => play(k === 'head' ? 'headshot' : (k || 'hit'), o || {}),
    enemy: (k, o) => play(k || 'die', o || {}),
    reload: (cls, o) => play('reload', Object.assign({ variant: cls || undefined }, o || {})),
    pickup: (k, o) => play(k || 'pickup', o || {}),
    ui: (k, o) => play(k || 'ui', o || {}),
    arena: arena, stopAmbient: stopAmbient,
    setVolume: setVolume, getVolume: () => prefs.vol,
    setMuted: setMuted, isMuted: () => !!prefs.muted, toggleMute: () => setMuted(!prefs.muted),
    setFxVolume: setFxVolume, setAmbientEnabled: setAmbientEnabled,
    setQuality: (q) => { E.low = q === 'low'; },
    externalBus: () => E.bus.external || null,
    prefs: prefs,
    state: () => ({
      version: VERSION, ready: !!E.ctx, ctx: E.ctx ? E.ctx.state : null, sr: E.ctx ? E.ctx.sampleRate : 0,
      vol: prefs.vol, muted: prefs.muted, fx: prefs.fx, amb: prefs.amb,
      baked: E.cache.size, bytes: E.bytes, voices: E.voices, ambience: E.amb.map,
      buses: Object.keys(E.bus), known: S.names.length, lastError: E.lastError || null
    }),
    _play: play, _getBuffer: getBuffer
  };

  window.NeonAudio = NeonAudio;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : this);
