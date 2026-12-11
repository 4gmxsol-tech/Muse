// Full-screen loadout: every owned weapon as a card with a real 3D render of the
// weapon, tap a card for a full-screen live preview of the actual model, equip from there.
import * as THREE from './lib/three.module.js';

const W = () => window.__game;

const IC = {
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M4 12.5l5.5 5.5L20 6.5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9M9 10h6M9 14h6"/>',
  bolt: '<path d="M13.5 2.5L4.5 14h5.5l-1 7.5 9-11.5h-5.5l1-7.5z"/>',
  rate: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5.2l3.2 2"/>',
  mag: '<rect x="8" y="7" width="8" height="13" rx="2"/><path d="M9.5 4h5v3h-5z"/>',
  grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.6"/>',
  lock: '<rect x="4" y="10" width="16" height="10.5" rx="2.4"/><path d="M8 10V7.2a4 4 0 018 0V10"/>'
};
const svg = (n, sz) => `<svg viewBox="0 0 24 24" width="${sz || 18}" height="${sz || 18}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IC[n] || ''}</svg>`;
// the game already ships a distinct silhouette per weapon in SVGP; use it for the
// moment before the 3D render lands, tinted with that weapon's own colour
const KICON = { scav: 'gun', anvil: 'rifle', cascade: 'rifle', pulse: 'smg', carom: 'bolt', harpoon: 'bolt', sunder: 'target', tremor: 'wave', echo: 'bolt', rush: 'gun', flak: 'bomb', grinder: 'smg', sapper: 'bomb', bruiser: 'shotgun', prospector: 'star', shiver: 'bolt', longshot: 'sniper', spotter: 'star', cinder: 'flame', havoc: 'gun', reaper: 'sniper', tempest: 'bolt', breaker: 'gun', siphon: 'star', cryo: 'bolt', lmg: 'smg', asg: 'shotgun', wasp: 'bolt', dmr: 'rifle', shred: 'shotgun', glaive: 'swap', nova: 'star', vortex: 'bomb', horn: 'bolt', rico: 'gun', xbow: 'bow', baton: 'blade', burst: 'rifle', minigun: 'smg', magnum: 'gun', rail: 'sniper', bow: 'bow', blade: 'blade', turret: 'turret', mine: 'mine', pistol: 'gun', smg: 'smg', rifle: 'rifle', shotgun: 'shotgun', sniper: 'sniper', gl: 'bomb', flame: 'flame', arc: 'bow' };
function glyph(k, sz) {
  const P = (window.SVGP || {});
  const own = P[k], named = P[KICON[k] || 'gun'];
  const path = own || named || '';
  return '<svg viewBox="0 0 24 24" width="' + (sz || 40) + '" height="' + (sz || 40) + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + path + '</svg>';
}

const CSS = `
#ldRoot{position:fixed;inset:0;z-index:640;display:none;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#fff;
  background:radial-gradient(120% 90% at 50% 0%,rgba(58,32,86,.92),rgba(9,7,16,.97) 62%),#090710;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);overflow:hidden}
#ldRoot.on{display:block}
#ldRoot *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
.ld-panel{position:absolute;inset:0;display:flex;flex-direction:column;padding:calc(8px + env(safe-area-inset-top)) 10px calc(8px + env(safe-area-inset-bottom));transition:transform .28s cubic-bezier(.3,.9,.3,1),opacity .22s}
.ld-panel.out{transform:scale(.96) translateY(-8px);opacity:0;pointer-events:none}
.ld-top{display:flex;align-items:center;gap:8px;padding:2px 4px 10px}
.ld-ic{display:grid;place-items:center;width:42px;height:42px;border-radius:13px;border:1px solid #ffffff26;background:rgba(28,22,44,.8);color:#fff;cursor:pointer;padding:0;flex:0 0 auto}
.ld-ic:active{transform:scale(.94)}
.ld-mid{display:flex;align-items:center;gap:8px;flex:1;justify-content:center;color:#cbb8ff}
.ld-mid b{font:800 15px system-ui;color:#fff;letter-spacing:.02em}
.ld-coins{display:flex;align-items:center;gap:6px;padding:8px 13px;border-radius:13px;border:1px solid #ffd23f44;background:rgba(40,30,10,.65);color:#ffd23f;font:800 14px system-ui}
.ld-grid{flex:1;overflow-y:auto;overflow-x:hidden;display:grid;grid-template-columns:repeat(auto-fill,minmax(158px,1fr));gap:10px;padding:2px 2px 16px;align-content:start;-webkit-overflow-scrolling:touch}
.ld-card{position:relative;border-radius:16px;border:1px solid #ffffff1f;background:linear-gradient(160deg,rgba(52,40,78,.9),rgba(16,13,26,.95));overflow:hidden;cursor:pointer;display:flex;flex-direction:column;min-height:132px;transition:transform .12s,border-color .18s,box-shadow .18s}
.ld-card:active{transform:scale(.975)}
.ld-card.on{border-color:var(--c,#7ce8ff);box-shadow:0 0 0 1px var(--c,#7ce8ff) inset,0 6px 22px -8px var(--c,#7ce8ff)}
.ld-shot{position:relative;height:86px;display:grid;place-items:center;overflow:hidden;background:radial-gradient(85% 75% at 50% 42%,rgba(158,146,200,.20),transparent 72%)}
.ld-shot:after{content:"";position:absolute;inset:auto 0 0 0;height:46%;background:linear-gradient(to top,rgba(10,8,18,.75),transparent);pointer-events:none}
.ld-shot img,.ld-shot canvas.thumb{width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 8px 10px rgba(0,0,0,.55))}
.ld-shot .ph svg{filter:drop-shadow(0 0 10px currentColor)}
.ld-shot .ph{font-size:34px;color:var(--c,#7ce8ff);opacity:.5}
.ld-meta{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 9px 8px}
.ld-nm{font:700 11.5px system-ui;color:#e8e0f4;letter-spacing:.03em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ld-am{display:flex;align-items:center;gap:3px;font:800 12px system-ui;color:#fff;opacity:.92}
.ld-am span{opacity:.45;font-weight:600}
.ld-bars{display:flex;gap:4px;padding:0 9px 9px}
.ld-bars .b{flex:1;height:4px;border-radius:3px;background:#ffffff1c;overflow:hidden}
.ld-bars .b i{display:block;height:100%;border-radius:3px;background:var(--c,#7ce8ff)}
.ld-eq{position:absolute;top:6px;right:6px;width:22px;height:22px;border-radius:8px;background:var(--c,#7ce8ff);color:#0b0713;display:grid;place-items:center;box-shadow:0 0 12px -2px var(--c,#7ce8ff)}
.ld-stage{position:absolute;inset:0;display:none;flex-direction:column;background:radial-gradient(90% 70% at 50% 34%,rgba(70,44,110,.55),rgba(8,6,14,.98) 70%)}
.ld-stage.on{display:flex}
.ld-back{position:absolute;top:calc(10px + env(safe-area-inset-top));left:12px;z-index:3}
.ld-cv{position:relative;flex:1;min-height:0}
.ld-cv canvas{width:100%!important;height:100%!important;display:block}
.ld-glow{position:absolute;left:50%;top:58%;width:min(70vw,520px);height:min(28vw,190px);transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(closest-side,var(--c,#7ce8ff),transparent 72%);opacity:.20;filter:blur(18px);pointer-events:none}
.ld-info{padding:6px 16px calc(12px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:10px;background:linear-gradient(to top,rgba(9,7,16,.96),rgba(9,7,16,.55) 70%,transparent)}
.ld-hd{display:flex;align-items:flex-end;justify-content:space-between;gap:12px}
.ld-nm2{font:800 22px system-ui;letter-spacing:.01em;line-height:1}
.ld-am2{display:flex;align-items:baseline;gap:5px;font:800 26px system-ui;color:#fff}
.ld-am2 span{font-size:17px;opacity:.45}
.ld-rows{display:flex;flex-direction:column;gap:7px}
.ld-row{display:flex;align-items:center;gap:9px;color:#cbb8ff}
.ld-row svg{flex:0 0 auto;opacity:.85}
.ld-row .b{flex:1;height:8px;border-radius:5px;background:#ffffff1a;overflow:hidden}
.ld-row .b i{display:block;height:100%;border-radius:5px;background:linear-gradient(90deg,var(--c,#7ce8ff),#fff6)}
.ld-row b{font:800 12px system-ui;color:#fff;min-width:34px;text-align:right}
.ld-equip{width:100%;height:56px;border-radius:18px;border:1px solid #ffffff2e;background:linear-gradient(180deg,var(--c,#7ce8ff),#ffffff00 240%),rgba(24,20,38,.9);color:#0b0713;font:900 15px system-ui;letter-spacing:.16em;text-transform:uppercase;display:flex;align-items:center;justify-content:center;gap:10px;cursor:pointer}
.ld-equip svg{stroke-width:3}
.ld-equip.done{background:rgba(24,20,38,.9);color:var(--c,#7ce8ff);border-color:var(--c,#7ce8ff)}
#ldBtn{position:absolute;top:5px;right:5px;width:26px;height:26px;border-radius:9px;border:1px solid #ffffff33;background:rgba(20,16,32,.72);color:#e8e0f4;display:grid;place-items:center;padding:0;pointer-events:auto;cursor:pointer;z-index:2;opacity:.85}
#ldBtn:active{transform:scale(.92)}
body.menuopen #ldBtn{display:none}
@media (min-aspect-ratio:1/1){
  .ld-panel{padding:14px 22px 18px}
  .ld-grid{grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px}
  .ld-shot{height:104px}
  .ld-stage .ld-cv{flex:1}
  .ld-info{flex-direction:row;align-items:center;gap:18px;padding:10px 28px calc(16px + env(safe-area-inset-bottom))}
  .ld-info .ld-hd{flex-direction:column;align-items:flex-start;gap:4px;min-width:180px}
  .ld-info .ld-rows{flex:1;flex-direction:row;gap:14px}
  .ld-row .b{min-width:60px}
  .ld-equip{width:220px;height:54px;flex:0 0 auto}
  .ld-nm2{font-size:26px}
}
`;

let root, panel, grid, stage, cvBox, glow, nm2, mag2, res2, rows, eqBtn, coinsEl, nameTop;
let open = false, curKey = null;
const thumbs = new Map(); const accents = new Map();

// ---------- 3D ----------
let tr = null, tscene = null, tcam = null;   // thumbnail renderer
let sr = null, sscene = null, scam = null, sgroup = null, sYaw = 0, sPitch = 0, sSpin = true, sRaf = 0, sDrag = null;

function stage3d(kind) {
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xc8d8ff, 0x2a2038, 1.35));
  const key = new THREE.DirectionalLight(0xffffff, 3.1); key.position.set(1.8, 2.6, 2.4); sc.add(key);
  const rim = new THREE.DirectionalLight(0x7ce8ff, 2.2); rim.position.set(-2.4, 1.0, -2.0); sc.add(rim);
  const fill = new THREE.DirectionalLight(0xff9a5a, 1.0); fill.position.set(-1.0, -1.8, 1.6); sc.add(fill);
  if (kind === 'stage') { const p = new THREE.PointLight(0xffffff, 3, 6, 2); p.position.set(0, 0.9, 1.6); sc.add(p); }
  return sc;
}

function cloneWeapon(kind) {
  const src = W() && W().weapons && W().weapons[kind];
  if (!src) return null;
  const m = src.clone(true);
  m.visible = true;
  m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1);
  if (m.userData) { if (m.userData.flash) m.userData.flash.visible = false; }
  m.traverse((o) => {
    if (o.isSprite) o.visible = false;
    if (o.isMesh && o.material) {
      const arr = Array.isArray(o.material) ? o.material : [o.material];
      if (arr.some((x) => x && x.blending === THREE.AdditiveBlending)) o.visible = false;
      // the view-model hands are the only rough, non-metal parts; drop them for the preview
      if (arr.every((x) => x && x.roughness >= 0.88 && !x.metalness)) o.visible = false;
    }
  });
  return m;
}

function accentOf(obj, fallback) {
  let best = null, bestI = 0;
  obj.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const arr = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of arr) {
      if (m && m.emissive && m.emissiveIntensity > bestI && m.emissive.getHex() !== 0) { bestI = m.emissiveIntensity; best = m.emissive.getHex(); }
    }
  });
  return best ? '#' + best.toString(16).padStart(6, '0') : (fallback || '#7ce8ff');
}

// centre a model inside a holder and frame it so its real bounds fill the view
function holderFor(kind, yaw, pitch) {
  const m = cloneWeapon(kind);
  if (!m) return null;
  const holder = new THREE.Group(); holder.add(m);
  const bb = new THREE.Box3().setFromObject(m);
  const size = bb.getSize(new THREE.Vector3());
  const ctr = bb.getCenter(new THREE.Vector3());
  m.position.sub(ctr);
  const upright = size.y > size.x * 1.15;
  holder.rotation.set(pitch || 0, upright ? -1.5 : yaw, 0);
  return holder;
}
const _v = new THREE.Vector3();
// real projected extent of the geometry (an axis-aligned box around a rotated,
// thin object is mostly empty air, which would leave the weapon tiny on screen)
function ndcExtent(cam, root) {
  let e = 0.0001;
  root.updateWorldMatrix(true, true);
  root.traverse((o) => {
    if (!o.isMesh || !o.visible || !o.geometry) return;
    const pos = o.geometry.attributes && o.geometry.attributes.position;
    if (!pos) return;
    const step = Math.max(1, Math.floor(pos.count / 24));
    for (let i = 0; i < pos.count; i += step) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).project(cam);
      const a = Math.abs(_v.x), b = Math.abs(_v.y);
      if (a > e) e = a;
      if (b > e) e = b;
    }
  });
  return e;
}
// fit by measuring the real projected extent and correcting the distance, so it
// lands the same whatever the aspect ratio, camera roll or model proportions are
function frameFit(holder, cam, pad, roll) {
  holder.updateWorldMatrix(true, true);
  const bb = new THREE.Box3().setFromObject(holder);
  const c = bb.getCenter(new THREE.Vector3());
  const len = Math.max(0.4, bb.getSize(new THREE.Vector3()).length());
  let dist = len * 1.6;
  for (let i = 0; i < 5; i++) {
    cam.position.set(0, 0, dist); cam.lookAt(c);
    cam.rotation.z = roll || 0;
    cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
    const e = ndcExtent(cam, holder);
    dist = Math.max(0.2, dist * e * (pad || 1));
  }
  cam.position.set(0, 0, dist); cam.lookAt(c);
  cam.rotation.z = roll || 0;
  cam.near = Math.max(0.01, dist - len * 1.2);
  cam.far = dist + len * 3 + 8;
  cam.updateProjectionMatrix();
  return dist;
}

function ensureThumb() {
  if (tr) return;
  tr = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  tr.setPixelRatio(1);
  tr.setSize(340, 200, false);
  tr.toneMapping = THREE.ACESFilmicToneMapping; tr.toneMappingExposure = 1.22;
  tscene = stage3d('thumb');
  tcam = new THREE.PerspectiveCamera(30, 340 / 200, 0.05, 40);
}

function renderThumb(kind) {
  ensureThumb();
  const holder = holderFor(kind, -1.12, 0.15);
  if (!holder) return null;
  tscene.add(holder);
  frameFit(holder, tcam, 1.02, 0);
  tr.setClearColor(0x000000, 0);
  tr.render(tscene, tcam);
  // copy the pixels straight into a 2D canvas: cheaper than a PNG round-trip per gun
  const c = document.createElement('canvas');
  c.width = tr.domElement.width; c.height = tr.domElement.height;
  c.getContext('2d').drawImage(tr.domElement, 0, 0);
  tscene.remove(holder);
  return c;
}

function ensureStageR() {
  if (sr) return;
  sr = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  sr.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  sr.toneMapping = THREE.ACESFilmicToneMapping; sr.toneMappingExposure = 1.12;
  sr.setClearColor(0x000000, 0);
  sscene = stage3d('stage');
  scam = new THREE.PerspectiveCamera(30, 1, 0.05, 40);
  sgroup = new THREE.Group(); sscene.add(sgroup);
}

let _sw = 0, _sh = 0, sFit = null;
function stageSize() {
  if (!cvBox || !sr) return;
  const w = Math.max(120, cvBox.clientWidth), h = Math.max(120, cvBox.clientHeight);
  if (w === _sw && h === _sh) return;
  _sw = w; _sh = h;
  sr.setSize(w, h, false);
  scam.aspect = w / h; scam.updateProjectionMatrix();
  if (sFit) frameFit(sFit.h, scam, sFit.pad, sFit.roll);
}

function showModel(kind) {
  ensureStageR();
  while (sgroup.children.length) sgroup.remove(sgroup.children[0]);
  const holder = holderFor(kind, 0, 0.13);
  if (!holder) return;
  sgroup.add(holder);
  sYaw = -1.05; sPitch = 0; sSpin = true;
  sgroup.rotation.set(0, sYaw, 0);
  if (!sr.domElement.parentNode || sr.domElement.parentNode !== cvBox) cvBox.appendChild(sr.domElement);
  _sw = 0; stageSize();
  sFit = { h: sgroup, pad: portrait() ? 0.78 : 1.14, roll: portrait() ? -0.34 : -0.05 };
  frameFit(sgroup, scam, sFit.pad, sFit.roll);
  if (!sRaf) { const loop = () => { sRaf = requestAnimationFrame(loop); tickStage(); }; sRaf = requestAnimationFrame(loop); }
}

function portrait() { return cvBox && cvBox.clientHeight > cvBox.clientWidth * 1.15; }

let lastT = 0;
function tickStage() {
  const t = performance.now(), dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0.016; lastT = t;
  if (!open || !stage.classList.contains('on')) return;
  if (sSpin) sYaw += dt * 0.55;
  sgroup.rotation.set(sPitch, sYaw, 0);
  stageSize();
  sr.render(sscene, scam);
}

// ---------- data ----------
function roster() {
  const g = W(); if (!g || !g.WEAPONS) return [];
  const ord = (g.ORDER && g.ORDER.length ? g.ORDER : Object.keys(g.WEAPONS));
  return ord.filter((k) => g.state.unlocked[k] || k === 'pistol').filter((k) => g.WEAPONS[k]);
}
function stats(k) {
  const Wd = W().WEAPONS[k];
  const dmg = (Wd.dmg || 0) * (Wd.pellets > 1 ? Wd.pellets : 1);
  const rate = 1 / Math.max(0.02, Wd.rate || 0.2);
  return { dmg, rate, mag: Wd.mag || 0, res: Wd.res || 0 };
}
function maxes() {
  const g = W(); let d = 1, r = 1, m = 1;
  for (const k of Object.keys(g.WEAPONS)) { const s = stats(k); d = Math.max(d, s.dmg); r = Math.max(r, s.rate); m = Math.max(m, s.mag); }
  return { d, r, m };
}

// ---------- DOM ----------
function build() {
  if (root) return;
  const st = document.createElement('style'); st.id = 'ldCss'; st.textContent = CSS; document.head.appendChild(st);
  root = document.createElement('div'); root.id = 'ldRoot';
  root.innerHTML =
    '<div class="ld-panel" id="ldPanel">' +
      '<div class="ld-top">' +
        '<button class="ld-ic" data-a="close" aria-label="Close loadout">' + svg('close', 20) + '</button>' +
        '<div class="ld-mid">' + svg('grid', 17) + '<b id="ldCount">0</b></div>' +
        '<div class="ld-coins">' + svg('coin', 15) + '<span id="ldCoins">0</span></div>' +
      '</div>' +
      '<div class="ld-grid" id="ldGrid"></div>' +
    '</div>' +
    '<div class="ld-stage" id="ldStage">' +
      '<button class="ld-ic ld-back" data-a="back" aria-label="Back to weapons">' + svg('back', 20) + '</button>' +
      '<div class="ld-cv" id="ldCv"><div class="ld-glow" id="ldGlow"></div></div>' +
      '<div class="ld-info">' +
        '<div class="ld-hd"><div class="ld-nm2" id="ldNm">Rifle</div>' +
          '<div class="ld-am2"><b id="ldMag">30</b><span>/</span><b id="ldRes">260</b></div></div>' +
        '<div class="ld-rows" id="ldRows"></div>' +
        '<button class="ld-equip" id="ldEq">' + svg('check', 18) + '<span id="ldEqT">Equip</span></button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(root);
  panel = root.querySelector('#ldPanel'); grid = root.querySelector('#ldGrid');
  stage = root.querySelector('#ldStage'); cvBox = root.querySelector('#ldCv'); glow = root.querySelector('#ldGlow');
  nm2 = root.querySelector('#ldNm'); mag2 = root.querySelector('#ldMag'); res2 = root.querySelector('#ldRes');
  rows = root.querySelector('#ldRows'); eqBtn = root.querySelector('#ldEq'); coinsEl = root.querySelector('#ldCoins');

  root.addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]');
    if (a) { const v = a.dataset.a; if (v === 'close') closeLoadout(); else if (v === 'back') closePreview(); return; }
    const card = e.target.closest('.ld-card');
    if (card) openPreview(card.dataset.k);
  });
  eqBtn.addEventListener('click', () => equip(curKey));
  // drag to turn the model
  const down = (e) => { if (!curKey) return; sDrag = { x: e.clientX, y: e.clientY, yaw: sYaw, pitch: sPitch }; sSpin = false; };
  const move = (e) => { if (!sDrag) return; sYaw = sDrag.yaw + (e.clientX - sDrag.x) * 0.011; sPitch = Math.max(-0.9, Math.min(0.9, sDrag.pitch + (e.clientY - sDrag.y) * 0.006)); };
  const up = () => { if (sDrag) { sDrag = null; setTimeout(() => { sSpin = true; }, 1400); } };
  cvBox.addEventListener('pointerdown', down); cvBox.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);

  document.addEventListener('keydown', (e) => {
    if (!open) return;
    if (e.code === 'Escape') { if (stage.classList.contains('on')) closePreview(); else closeLoadout(); }
    else if (e.code === 'KeyB') closeLoadout();
    else if (e.code === 'ArrowLeft' && stage.classList.contains('on')) stepPreview(-1);
    else if (e.code === 'ArrowRight' && stage.classList.contains('on')) stepPreview(1);
    e.stopPropagation();
  }, true);
  // keep game input out while the screen is up
  ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchend', 'mousedown', 'wheel', 'contextmenu'].forEach((n) => {
    document.addEventListener(n, (e) => { if (open && root.contains(e.target)) e.stopPropagation(); }, true);
  });

  // entry button inside the weapon readout
  const br = document.querySelector('.br');
  if (br) {
    const b = document.createElement('button'); b.id = 'ldBtn'; b.type = 'button'; b.setAttribute('aria-label', 'Loadout');
    b.innerHTML = svg('grid', 15);
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openLoadout(); });
    br.appendChild(b);
  }
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyB' || open) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (!W() || !W().state || W().state.phase === 'over') return;
    e.preventDefault(); openLoadout();
  });
}

function paintGrid() {
  const g = W(), keys = roster();
  coinsEl.textContent = g.state.coins | 0;
  root.querySelector('#ldCount').textContent = keys.length;
  grid.innerHTML = '';
  keys.forEach((k) => {
    const Wd = g.WEAPONS[k], s = stats(k), a = g.state.ammo[k] || { mag: Wd.mag, res: Wd.res };
    const mx = maxes();
    const c = accents.get(k) || '#7ce8ff';
    const card = document.createElement('div');
    card.className = 'ld-card' + (k === g.state.cur ? ' on' : '');
    card.dataset.k = k; card.style.setProperty('--c', c);
    card.setAttribute('role', 'button'); card.setAttribute('aria-label', Wd.name);
    card.innerHTML =
      '<div class="ld-shot"><span class="ph">' + glyph(k, 40) + '</span>' +
        (k === g.state.cur ? '<div class="ld-eq">' + svg('check', 13) + '</div>' : '') +
      '</div>' +
      '<div class="ld-meta"><span class="ld-nm">' + Wd.name + '</span>' +
        '<span class="ld-am">' + svg('mag', 12) + a.mag + '<span>/</span>' + a.res + '</span></div>' +
      '<div class="ld-bars">' +
        '<div class="b"><i style="width:' + Math.round(100 * s.dmg / mx.d) + '%"></i></div>' +
        '<div class="b"><i style="width:' + Math.round(100 * s.rate / mx.r) + '%"></i></div>' +
        '<div class="b"><i style="width:' + Math.round(100 * s.mag / mx.m) + '%"></i></div>' +
      '</div>';
    grid.appendChild(card);
  });
  // fill in the real renders a couple at a time so the screen paints immediately
  const todo = keys.filter((k) => !thumbs.has(k));
  if (!todo.length) return;
  let i = 0;
  const step = () => {
    if (!open) return;
    for (let n = 0; n < 2 && i < todo.length; n++, i++) {
      const k = todo[i];
      try {
        const cv = renderThumb(k);
        if (!cv) continue;
        thumbs.set(k, cv);
        const m = cloneWeapon(k); if (m) accents.set(k, accentOf(m, '#7ce8ff'));
        const card = grid.querySelector('.ld-card[data-k="' + k + '"]');
        const shot = card && card.querySelector('.ld-shot');
        if (shot) {
          if (accents.get(k)) card.style.setProperty('--c', accents.get(k));
          const ph = shot.querySelector('.ph'); if (ph) ph.remove();
          cv.className = 'thumb'; cv.setAttribute('role', 'img');
          shot.insertBefore(cv, shot.firstChild);
        }
      } catch (err) { }
    }
    if (i < todo.length) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function bars(k) {
  const s = stats(k), mx = maxes();
  const row = (ic, val, max, num) => '<div class="ld-row">' + svg(ic, 15) + '<div class="b"><i style="width:' + Math.round(100 * val / max) + '%"></i></div><b>' + num + '</b></div>';
  rows.innerHTML = row('bolt', s.dmg, mx.d, Math.round(s.dmg)) + row('rate', s.rate, mx.r, s.rate.toFixed(1)) + row('mag', s.mag, mx.m, s.mag);
}

function openPreview(k) {
  const g = W(); const Wd = g.WEAPONS[k]; if (!Wd) return;
  curKey = k;
  const a = g.state.ammo[k] || { mag: Wd.mag, res: Wd.res };
  const c = accents.get(k) || '#7ce8ff';
  stage.style.setProperty('--c', c); glow.style.setProperty('--c', c);
  nm2.textContent = Wd.name; mag2.textContent = a.mag; res2.textContent = a.res;
  bars(k);
  const on = k === g.state.cur;
  eqBtn.classList.toggle('done', on);
  root.querySelector('#ldEqT').textContent = on ? 'Equipped' : 'Equip';
  eqBtn.style.setProperty('--c', c);
  panel.classList.add('out'); stage.classList.add('on');
  showModel(k);
}

function closePreview() {
  stage.classList.remove('on'); panel.classList.remove('out'); curKey = null;
  if (sRaf) { cancelAnimationFrame(sRaf); sRaf = 0; }
  sFit = null;
  if (sgroup) while (sgroup.children.length) sgroup.remove(sgroup.children[0]);
  if (sr && sr.domElement && sr.domElement.parentNode) sr.domElement.parentNode.removeChild(sr.domElement);
}

function stepPreview(d) {
  const keys = roster(); if (!keys.length || !curKey) return;
  const i = keys.indexOf(curKey);
  openPreview(keys[(i + d + keys.length) % keys.length]);
}

function equip(k) {
  const g = W(); if (!k || !g) return;
  if (k !== g.state.cur) {
    try { g.switchTo(k); } catch (e) { }
    if (g.state.phase !== 'play') g.state.cur = k;
    try { if (g.showWeapon) g.showWeapon(); } catch (e) { }
  }
  closePreview(); paintGrid();
  setTimeout(closeLoadout, 120);
}

function openLoadout() {
  build();
  const g = W(); if (!g || !g.WEAPONS) return;
  if (g.state && g.state.phase === 'play' && g.state.alive) { try { g.pauseGame(); } catch (e) { } }
  open = true; root.classList.add('on');
  closePreview();
  paintGrid();
}

function closeLoadout() {
  if (!root) return;
  open = false; root.classList.remove('on'); closePreview();
}

build();
window.__ldCheck = () => new Promise((res) => { const u = [...thumbs.values()][0]; if (!u) return res('nothumbs'); const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0, mx = 0; for (let i = 3; i < d.length; i += 4) { if (d[i] > 8) n++; if (d[i] > mx) mx = d[i]; } res(JSON.stringify({ w: im.width, h: im.height, len: u.length, opaque: n, maxA: mx })); }; im.onerror = (e) => res('img err'); im.src = u; });
window.__ldFit = () => { const b = new THREE.Box3().setFromObject(sgroup); const sz = b.getSize(new THREE.Vector3()); return JSON.stringify({ w: cvBox.clientWidth, h: cvBox.clientHeight, aspect: +scam.aspect.toFixed(3), dist: +scam.position.z.toFixed(2), near: +scam.near.toFixed(2), far: +scam.far.toFixed(2), size: [+sz.x.toFixed(2), +sz.y.toFixed(2), +sz.z.toFixed(2)], kids: sgroup.children.length, canvas: sr.domElement.width + 'x' + sr.domElement.height }); };
window.__ldInfo = () => ({ open, thumbs: thumbs.size, drawn: document.querySelectorAll('.ld-card canvas.thumb').length, cards: document.querySelectorAll('.ld-card').length });
window.__ldReady = () => { const c = document.querySelectorAll('.ld-card').length, d = document.querySelectorAll('.ld-card canvas.thumb').length; return c > 0 && d === c; };
window.__ldDiag = (k) => { try { ensureThumb(); const m = cloneWeapon(k); if (!m) return 'nomodel'; tscene.add(m); const r = fit(m, tcam, 0.92); tcam.position.set(tcam.position.z * 0.62, tcam.position.z * 0.30, tcam.position.z * 0.78); tcam.lookAt(0, 0, 0); tr.render(tscene, tcam); const c = document.createElement('canvas'); c.width = 340; c.height = 200; const x = c.getContext('2d'); x.drawImage(tr.domElement, 0, 0); const d = x.getImageData(0, 0, 340, 200).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++; tscene.remove(m); return JSON.stringify({ pos: tcam.position.toArray().map((v) => +v.toFixed(2)), near: +tcam.near.toFixed(2), far: +tcam.far.toFixed(2), opaque: n }); } catch (e) { return 'ERR:' + e.message; } };
window.__openLoadout = openLoadout;
window.__closeLoadout = closeLoadout;
export { openLoadout, closeLoadout };
