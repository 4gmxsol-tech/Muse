import * as THREE from './lib/three.module.js';

const $ = (id) => document.getElementById(id);
const DEMO = location.hash.includes('demo');
const SCENE_KIND = (location.hash.match(/demo=(\w+)/) || [])[1] || 'combat';
const IS_TOUCH = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x2b2033, 22, 95);
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 260);
camera.rotation.order = 'YXZ';
scene.add(camera);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// dusk sky with sun and clouds
{
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#1c2a52'); gr.addColorStop(0.42, '#4a3960'); gr.addColorStop(0.62, '#a8543f'); gr.addColorStop(0.74, '#ff9a4a'); gr.addColorStop(0.78, '#3a2c33'); gr.addColorStop(1, '#241c22');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
  // sun glow low on horizon
  const sx = 300, sy = 355;
  const sg = g.createRadialGradient(sx, sy, 4, sx, sy, 150);
  sg.addColorStop(0, 'rgba(255,240,200,1)'); sg.addColorStop(0.12, 'rgba(255,210,130,.95)'); sg.addColorStop(1, 'rgba(255,150,60,0)');
  g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, 150, 0, 7); g.fill();
  // clouds: soft dark puffs lit from below
  for (let i = 0; i < 46; i++) {
    const cx = Math.random() * 1024, cy = 40 + Math.random() * 240, cw = 60 + Math.random() * 160, ch = 8 + Math.random() * 18;
    const cg = g.createLinearGradient(0, cy - ch, 0, cy + ch);
    cg.addColorStop(0, 'rgba(30,26,48,.55)'); cg.addColorStop(1, 'rgba(255,150,90,.28)');
    g.fillStyle = cg; g.beginPath(); g.ellipse(cx, cy, cw, ch, 0, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(220, 32, 20), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false }));
  scene.add(sky);
}
scene.add(new THREE.HemisphereLight(0x6a76b8, 0x4a3626, 0.85));
const sun = new THREE.DirectionalLight(0xffc084, 2.2);
sun.position.set(-26, 26, -30); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 1, far: 120 });
sun.shadow.bias = -0.0004;
scene.add(sun);
const fill = new THREE.DirectionalLight(0x8090c0, 0.35); fill.position.set(20, 30, 25); scene.add(fill);

// ---------- textures ----------
function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (rep) t.repeat.set(rep[0], rep[1]); return t;
}
function noiseCanvas(w, h, base, amp) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w * h / 6; i++) { const v = Math.random(); g.fillStyle = `rgba(${v > 0.5 ? 255 : 0},${v > 0.5 ? 255 : 0},${v > 0.5 ? 255 : 0},${Math.random() * amp})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); }
  return c;
}
// asphalt floor with cracks, stains and faded paint
const floorCanvas = noiseCanvas(512, 512, '#3d3a38', 0.10);
{
  const g = floorCanvas.getContext('2d'), w = 512, h = 512;
  for (let i = 0; i < 26; i++) { // stains
    g.fillStyle = `rgba(20,18,16,${0.08 + Math.random() * 0.14})`;
    g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 20 + Math.random() * 70, 14 + Math.random() * 40, Math.random() * 3, 0, 7); g.fill();
  }
  g.strokeStyle = 'rgba(15,14,13,.5)'; g.lineWidth = 1.5; // cracks
  for (let i = 0; i < 14; i++) {
    g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y);
    for (let k = 0; k < 8; k++) { x += (Math.random() - 0.5) * 60; y += (Math.random() - 0.5) * 60; g.lineTo(x, y); }
    g.stroke();
  }
  g.strokeStyle = 'rgba(230,200,90,.30)'; g.lineWidth = 7; // faded paint line
  g.beginPath(); g.moveTo(0, 128); g.lineTo(w, 128); g.stroke();
  g.strokeStyle = 'rgba(220,220,220,.14)'; g.lineWidth = 5; g.strokeRect(2, 2, w - 4, h - 4);
}
const floorTex = new THREE.CanvasTexture(floorCanvas); floorTex.colorSpace = THREE.SRGBColorSpace; floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(10, 10); floorTex.anisotropy = 8;
const floorBump = new THREE.CanvasTexture(noiseCanvas(256, 256, '#808080', 0.5)); floorBump.wrapS = floorBump.wrapT = THREE.RepeatWrapping; floorBump.repeat.set(10, 10);
// concrete wall panels
const wallTex = canvasTex(512, 256, (g, w, h) => {
  g.fillStyle = '#6b6560'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 3200; i++) { g.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 240 : 10},${Math.random() * 0.06})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  g.strokeStyle = 'rgba(40,36,32,.7)'; g.lineWidth = 3;
  for (let x = 0; x <= w; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  g.beginPath(); g.moveTo(0, h - 40); g.lineTo(w, h - 40); g.stroke();
  const gr = g.createLinearGradient(0, h - 90, 0, h); gr.addColorStop(0, 'rgba(25,20,15,0)'); gr.addColorStop(1, 'rgba(25,20,15,.55)'); g.fillStyle = gr; g.fillRect(0, h - 90, w, 90);
  g.fillStyle = 'rgba(255,140,50,.85)'; g.font = 'bold 26px sans-serif'; g.fillText('SECTOR 7', 30, 60);
  g.fillStyle = 'rgba(255,140,50,.5)'; g.fillRect(30, 70, 120, 4);
}, [6, 1]);
const crateTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#8a6234'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) { g.fillStyle = `rgba(60,38,16,${Math.random() * 0.25})`; g.fillRect(0, y, w, 2); }
  g.strokeStyle = '#4f3216'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
  g.lineWidth = 5; g.beginPath(); g.moveTo(8, 8); g.lineTo(w - 8, h - 8); g.moveTo(w - 8, 8); g.lineTo(8, h - 8); g.stroke();
});
const metalTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#5d6675'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 8) { g.fillStyle = `rgba(255,255,255,${0.04 + Math.random() * 0.05})`; g.fillRect(x, 0, 3, h); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x + 5, 0, 2, h); }
  g.fillStyle = 'rgba(0,0,0,.3)'; for (const [x, y] of [[8, 8], [w - 12, 8], [8, h - 12], [w - 12, h - 12]]) g.fillRect(x, y, 4, 4);
});
const containerTex = canvasTex(256, 128, (g, w, h) => {
  g.fillStyle = '#7a3b2e'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, 0, 4, h); g.fillStyle = 'rgba(255,255,255,.09)'; g.fillRect(x + 8, 0, 3, h); }
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(40,20,10,${Math.random() * 0.3})`; g.fillRect(Math.random() * w, Math.random() * h, 3, 2); }
  g.fillStyle = 'rgba(230,230,220,.5)'; g.font = 'bold 20px sans-serif'; g.fillText('NB-02 CARGO', 60, 66);
});
const sandTex = canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = '#9a8455'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(60,45,20,${Math.random() * 0.3})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
  g.strokeStyle = 'rgba(70,55,30,.6)'; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
});

// ---------- sprite sheets (all generated) ----------
function makeSheet(cols, rows, size, drawFrame) {
  const c = document.createElement('canvas'); c.width = cols * size; c.height = rows * size;
  const g = c.getContext('2d');
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) { g.save(); g.translate(q * size, r * size); drawFrame(g, r * cols + q, size); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { tex: t, cols, rows, frames: cols * rows };
}
const flashSheet = makeSheet(4, 1, 64, (g, f, s) => {
  const cx = s / 2, arms = 5 + f;
  const gr = g.createRadialGradient(cx, cx, 2, cx, cx, s / 2);
  gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.25, 'rgba(255,205,110,.95)'); gr.addColorStop(0.6, 'rgba(255,120,30,.55)'); gr.addColorStop(1, 'rgba(255,80,0,0)');
  g.fillStyle = gr;
  g.beginPath();
  for (let i = 0; i < arms * 2; i++) { const a = (i / (arms * 2)) * 6.283 + f; const r = i % 2 ? s * 0.14 : s * (0.42 + 0.06 * Math.sin(f + i)); g.lineTo(cx + Math.cos(a) * r, cx + Math.sin(a) * r); }
  g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(cx, cx, s * 0.09, 0, 7); g.fill();
});
const boomSheet = makeSheet(4, 4, 96, (g, f, s) => {
  const cx = s / 2, k = f / 15; // 0..1
  if (k < 0.55) { // fireball grows
    const r = s * (0.12 + k * 0.75);
    const gr = g.createRadialGradient(cx, cx, 1, cx, cx, r);
    gr.addColorStop(0, 'rgba(255,255,220,1)'); gr.addColorStop(0.35, `rgba(255,${190 - k * 120},60,${1 - k * 0.4})`); gr.addColorStop(0.75, `rgba(200,60,20,${0.8 - k * 0.6})`); gr.addColorStop(1, 'rgba(120,30,10,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cx, r, 0, 7); g.fill();
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + f; g.fillStyle = `rgba(255,160,60,${0.5 - k * 0.4})`; g.beginPath(); g.arc(cx + Math.cos(a) * r * 0.8, cx + Math.sin(a) * r * 0.8, s * 0.08, 0, 7); g.fill(); }
  } else { // smoke fades
    const kk = (k - 0.55) / 0.45, r = s * (0.5 + kk * 0.42);
    const gr = g.createRadialGradient(cx, cx, 2, cx, cx, r);
    gr.addColorStop(0, `rgba(90,80,75,${0.85 * (1 - kk)})`); gr.addColorStop(0.7, `rgba(60,55,52,${0.6 * (1 - kk)})`); gr.addColorStop(1, 'rgba(50,45,42,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cx - kk * s * 0.2, r, 0, 7); g.fill();
  }
});
const puffSheet = makeSheet(2, 2, 48, (g, f, s) => {
  const cx = s / 2, k = f / 3, r = s * (0.2 + k * 0.3);
  const gr = g.createRadialGradient(cx, cx, 1, cx, cx, r);
  gr.addColorStop(0, `rgba(200,190,175,${0.7 - k * 0.5})`); gr.addColorStop(1, 'rgba(160,150,140,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cx, r, 0, 7); g.fill();
});
const sheetAnims = []; // {m, tex, sheet, fps, life, t, grow}
function playSheet(sheet, pos, scale, fps, blending, hold) {
  const tex = sheet.tex.clone(); tex.needsUpdate = true;
  tex.repeat.set(1 / sheet.cols, 1 / sheet.rows);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(scale, scale), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: blending || THREE.NormalBlending, fog: false }));
  m.position.copy(pos); scene.add(m);
  const a = { m, tex, sheet, fps, t: 0, hold }; sheetAnims.push(a); return a;
}
function stepSheets(dt) {
  for (let i = sheetAnims.length - 1; i >= 0; i--) {
    const a = sheetAnims[i]; a.t += dt;
    let f = Math.floor(a.t * a.fps);
    if (a.hold != null && f > a.hold) f = a.hold;
    if (a.hold == null && f >= a.sheet.frames) { scene.remove(a.m); a.tex.dispose(); sheetAnims.splice(i, 1); continue; }
    a.tex.offset.set((f % a.sheet.cols) / a.sheet.cols, 1 - 1 / a.sheet.rows - Math.floor(f / a.sheet.cols) / a.sheet.rows);
    a.m.quaternion.copy(camera.quaternion);
  }
}

// ---------- arena ----------
const R = 30;
const colliders = []; const solids = [];
function addBox(x, z, w, d, h, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, h / 2, z); m.castShadow = true; m.receiveShadow = true; scene.add(m);
  colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, h }); solids.push(m); return m;
}
const floor = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, R * 2), new THREE.MeshStandardMaterial({ map: floorTex, bumpMap: floorBump, bumpScale: 0.6, roughness: 0.92, metalness: 0.04 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85, metalness: 0.05 });
const wallH = 8;
addBox(0, -R - 1, R * 2 + 4, 2, wallH, wallMat); addBox(0, R + 1, R * 2 + 4, 2, wallH, wallMat);
addBox(-R - 1, 0, 2, R * 2, wallH, wallMat); addBox(R + 1, 0, 2, R * 2, wallH, wallMat);
// wall-top neon strips (identity)
const neon = [0xff8a3d, 0xff5e62, 0xffb25a, 0xff8a3d];
[[0, -R, R * 2, 0.18], [0, R, R * 2, 0.18]].forEach(([x, z, w, d], i) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), new THREE.MeshBasicMaterial({ color: neon[i] })); m.position.set(x, wallH - 0.4, z > 0 ? z - 0.15 : z + 0.15); scene.add(m);
});
const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.9 });
const metalMat = new THREE.MeshStandardMaterial({ map: metalTex, roughness: 0.45, metalness: 0.7 });
const contMat = new THREE.MeshStandardMaterial({ map: containerTex, roughness: 0.7, metalness: 0.35 });
const sandMat = new THREE.MeshStandardMaterial({ map: sandTex, roughness: 1 });
[[-8, -6, 2.4], [-6, -3.6, 1.4], [12, -6.5, 1.6], [-12, 8, 2.6], [4, 11, 2], [-3, 16, 3], [16, 10, 2.4], [-18, -14, 2.2], [0, -16, 1.8], [-20, 18, 2]]
  .forEach(([x, z, w]) => addBox(x, z, w, w, w, crateMat));
// containers
addBox(9, -9, 6, 2.5, 2.6, contMat); addBox(18, -18, 2.5, 6, 2.6, contMat);
// pillars
[[-14, 0], [14, 2], [0, 0], [-5, 20], [7, -22]].forEach(([x, z]) => addBox(x, z, 1.6, 1.6, 6.5, metalMat));
// sandbag lines
function sandbags(x, z, n, rot) {
  for (let i = 0; i < n; i++) for (let r = 0; r < 2; r++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), sandMat);
    b.scale.set(1.25, 0.55, 0.8);
    const dx = Math.cos(rot) * i * 0.85, dz = Math.sin(rot) * i * 0.85;
    b.position.set(x + dx + (r ? 0.2 : 0), 0.24 + r * 0.42, z + dz); b.castShadow = true; scene.add(b);
  }
  colliders.push({ minX: Math.min(x, x + Math.cos(rot) * n * 0.85) - 0.5, maxX: Math.max(x, x + Math.cos(rot) * n * 0.85) + 0.5, minZ: Math.min(z, z + Math.sin(rot) * n * 0.85) - 0.5, maxZ: Math.max(z, z + Math.sin(rot) * n * 0.85) + 0.5, h: 1 });
}
sandbags(-24, 6, 6, 0.5); sandbags(20, 8, 5, -0.6); sandbags(-2, -24, 7, 0.1);
// light poles with warm lamps
const lights = [];
[[-18, -18], [18, -18], [-18, 18], [18, 18]].forEach(([x, z], i) => {
  const pl = new THREE.PointLight(0xffb060, 30, 26, 1.7); pl.position.set(x, 5, z); scene.add(pl); lights.push(pl);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); bulb.position.copy(pl.position); scene.add(bulb);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1), metalMat); arm.position.set(x, 5, z); scene.add(arm);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 5.4, 8), metalMat); post.position.set(x, 2.7, z + 0.5); post.castShadow = true; scene.add(post);
});
// scattered debris
for (let i = 0; i < 24; i++) {
  const d = new THREE.Mesh(new THREE.BoxGeometry(0.2 + Math.random() * 0.4, 0.1 + Math.random() * 0.2, 0.2 + Math.random() * 0.4), Math.random() < 0.5 ? metalMat : crateMat);
  const a = Math.random() * 6.283, r = 4 + Math.random() * 24;
  d.position.set(Math.cos(a) * r, 0.1, Math.sin(a) * r); d.rotation.y = Math.random() * 3; d.castShadow = true; scene.add(d);
}
// explosive barrels
const barrels = [];
const barrelMat = new THREE.MeshStandardMaterial({ color: 0xb03028, roughness: 0.5, metalness: 0.5 });
[[-10, 12], [10, 16], [20, -4], [-22, -4], [6, -3], [-16, -20]].forEach(([x, z]) => {
  const grp = new THREE.Group(); grp.position.set(x, 0, z);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.4, 12), barrelMat); b.position.y = 0.7; b.castShadow = true; grp.add(b);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.615, 0.615, 0.1, 12), new THREE.MeshBasicMaterial({ color: 0xffd23f })); band.position.y = 0.95; grp.add(band);
  const band2 = band.clone(); band2.position.y = 0.45; grp.add(band2);
  scene.add(grp);
  const bar = { grp, mesh: b, pos: new THREE.Vector3(x, 0.7, z), hp: 30, dead: false };
  b.userData.barrel = bar; barrels.push(bar);
  colliders.push({ minX: x - 0.6, maxX: x + 0.6, minZ: z - 0.6, maxZ: z + 0.6, h: 1.4 }); solids.push(b);
});

// ---------- audio (all synthesized) ----------
let AC = null, master = null;
function audioInit() {
  if (AC) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = 0.5; master.connect(AC.destination);
    const o = AC.createOscillator(), o2 = AC.createOscillator(), g = AC.createGain(); o.type = 'sawtooth'; o.frequency.value = 55; o2.type = 'sine'; o2.frequency.value = 82.5; g.gain.value = 0.022;
    const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 240; o.connect(f); o2.connect(f); f.connect(g); g.connect(master); o.start(); o2.start();
  } catch (e) { AC = null; }
}
function noiseBuf(dur) { const n = Math.floor(AC.sampleRate * dur), b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; }
function sfx(kind, vol = 1) {
  if (!AC) return; const t0 = AC.currentTime; const out = AC.createGain(); out.gain.value = vol; out.connect(master);
  const noise = (dur, f0, f1, gain) => { const s = AC.createBufferSource(); s.buffer = noiseBuf(dur); const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(f1, t0 + dur); const g = AC.createGain(); g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur); s.connect(f); f.connect(g); g.connect(out); s.start(t0); };
  const tone = (f0, f1, dur, gain, type = 'sine', delay = 0) => { const o = AC.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t0 + delay); o.frequency.exponentialRampToValueAtTime(f1, t0 + delay + dur); const g = AC.createGain(); g.gain.setValueAtTime(gain, t0 + delay); g.gain.exponentialRampToValueAtTime(0.001, t0 + delay + dur); o.connect(g); g.connect(out); o.start(t0 + delay); o.stop(t0 + delay + dur); };
  if (kind === 'rifle') { noise(0.16, 5000, 400, 0.9); tone(160, 45, 0.12, 0.8); }
  else if (kind === 'shotgun') { noise(0.35, 3500, 200, 1.2); tone(110, 30, 0.28, 1.0); }
  else if (kind === 'pistol') { noise(0.12, 4200, 500, 0.8); tone(220, 70, 0.09, 0.7); }
  else if (kind === 'smg') { noise(0.1, 5200, 600, 0.7); tone(200, 60, 0.07, 0.6); }
  else if (kind === 'sniper') { noise(0.5, 2800, 120, 1.3); tone(90, 28, 0.4, 1.1); }
  else if (kind === 'boom') { noise(1.1, 1500, 60, 1.6); tone(70, 22, 0.9, 1.2, 'sine'); }
  else if (kind === 'reload') { tone(900, 700, 0.05, 0.25, 'square'); tone(500, 420, 0.07, 0.25, 'square', 0.65); }
  else if (kind === 'empty') tone(300, 200, 0.05, 0.3, 'square');
  else if (kind === 'hit') tone(1200, 800, 0.06, 0.35, 'triangle');
  else if (kind === 'headshot') tone(1800, 1100, 0.1, 0.45, 'triangle');
  else if (kind === 'die') { noise(0.5, 2000, 100, 0.8); tone(300, 40, 0.45, 0.7, 'sawtooth'); }
  else if (kind === 'hurt') { tone(160, 70, 0.22, 0.9, 'square'); noise(0.15, 800, 200, 0.5); }
  else if (kind === 'enemyshot') tone(700, 180, 0.2, 0.5, 'sawtooth');
  else if (kind === 'pickup') tone(600, 1200, 0.15, 0.4);
  else if (kind === 'wave') { tone(220, 440, 0.4, 0.5, 'sawtooth'); tone(600, 1200, 0.15, 0.4, 'sine', 0.3); }
  else if (kind === 'step') noise(0.06, 500, 200, 0.18);
  else if (kind === 'zoom') tone(800, 1000, 0.05, 0.15, 'square');
}

// ---------- weapons ----------
const WEAPONS = {
  pistol: { name: 'Pistol', mag: 12, rate: 0.24, dmg: 26, pellets: 1, spread: 0.008, recoil: 0.05, reload: 1.1, auto: false, res: 72, zoom: 0 },
  smg: { name: 'SMG', mag: 36, rate: 0.068, dmg: 14, pellets: 1, spread: 0.02, recoil: 0.026, reload: 1.6, auto: true, res: 180, zoom: 0 },
  rifle: { name: 'Rifle', mag: 30, rate: 0.095, dmg: 22, pellets: 1, spread: 0.006, recoil: 0.035, reload: 1.5, auto: true, res: 150, zoom: 0 },
  shotgun: { name: 'Shotgun', mag: 6, rate: 0.85, dmg: 13, pellets: 9, spread: 0.055, recoil: 0.11, reload: 2.1, auto: false, res: 42, zoom: 0 },
  sniper: { name: 'Sniper', mag: 5, rate: 1.35, dmg: 120, pellets: 1, spread: 0.001, recoil: 0.16, reload: 2.4, auto: false, res: 25, zoom: 3.2 }
};
const ORDER = ['pistol', 'smg', 'rifle', 'shotgun', 'sniper'];
const state = { hp: 100, score: 0, wave: 0, alive: false, cur: 'rifle', ammo: {}, fireT: 0, reloadT: 0, switchT: 0, kills: 0, over: false, betweenT: 0, toSpawn: 0, zoomed: false };
ORDER.forEach((k) => { state.ammo[k] = { mag: WEAPONS[k].mag, res: WEAPONS[k].res }; });

const mats = {
  dark: new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.45, metalness: 0.75, flatShading: true }),
  gun: new THREE.MeshStandardMaterial({ color: 0x3f4654, roughness: 0.38, metalness: 0.85, flatShading: true }),
  accent: new THREE.MeshBasicMaterial({ color: 0xff8a3d }),
  sleeve: new THREE.MeshStandardMaterial({ color: 0x4a4436, roughness: 0.9, flatShading: true }),
  glove: new THREE.MeshStandardMaterial({ color: 0x2c2620, roughness: 0.9, flatShading: true }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6a4325, roughness: 0.8, flatShading: true }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc8a038, roughness: 0.3, metalness: 0.9, flatShading: true })
};
function box(w, h, d, m, x, y, z, parent) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); if (parent) parent.add(b); return b; }
function cyl(r, l, m, x, y, z, parent, seg = 10) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, seg), m); c.rotation.x = Math.PI / 2; c.position.set(x, y, z); if (parent) parent.add(c); return c; }
function addFlash(g, s, x, y, z) {
  const tex = flashSheet.tex.clone(); tex.needsUpdate = true;
  tex.repeat.set(1 / flashSheet.cols, 1);
  const grp = new THREE.Group();
  for (let i = 0; i < 2; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.4 * s, 0.4 * s), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    p.rotation.z = i * 0.9; grp.add(p);
  }
  const l = new THREE.PointLight(0xffb060, 0, 10, 1.8); grp.add(l); grp.userData.light = l; grp.userData.tex = tex;
  grp.position.set(x, y, z); grp.visible = false; g.add(grp); g.userData.flash = grp;
}
function hands(g, fx, fz, rx, rz) {
  const lh = new THREE.Group(); box(0.09, 0.09, 0.22, mats.sleeve, 0, -0.05, 0.12, lh); box(0.08, 0.07, 0.12, mats.glove, 0, 0, 0, lh); lh.position.set(fx, -0.06, fz); g.add(lh);
  const rh = new THREE.Group(); box(0.09, 0.1, 0.3, mats.sleeve, 0.01, -0.06, 0.14, rh); box(0.08, 0.09, 0.1, mats.glove, 0, 0, 0, rh); rh.position.set(rx, -0.13, rz); g.add(rh);
}
function buildPistol() {
  const g = new THREE.Group();
  box(0.055, 0.08, 0.28, mats.gun, 0, 0, 0, g);
  cyl(0.02, 0.12, mats.dark, 0, 0.01, -0.19, g);
  const slide = box(0.06, 0.045, 0.24, mats.dark, 0, 0.055, 0, g); g.userData.slide = slide;
  box(0.05, 0.14, 0.07, mats.dark, 0, -0.1, 0.08, g).rotation.x = 0.18;
  box(0.012, 0.012, 0.03, mats.accent, 0, 0.085, -0.1, g);
  const mag = box(0.04, 0.1, 0.05, mats.gun, 0, -0.15, 0.09, g); g.userData.mag = mag;
  hands(g, 0, 0.1, 0, 0.06);
  addFlash(g, 0.7, 0, 0.01, -0.27);
  g.userData.muzzle = new THREE.Vector3(0, 0.01, -0.27);
  return g;
}
function buildSmg() {
  const g = new THREE.Group();
  box(0.07, 0.1, 0.42, mats.gun, 0, 0, 0, g);
  cyl(0.024, 0.3, mats.dark, 0, 0.01, -0.34, g);
  box(0.05, 0.05, 0.1, mats.dark, 0, 0.01, -0.52, g);
  const mag = box(0.045, 0.22, 0.07, mats.dark, 0, -0.15, -0.02, g); mag.rotation.x = 0.12; g.userData.mag = mag;
  box(0.06, 0.06, 0.16, mats.dark, 0, -0.02, 0.26, g); // stock
  box(0.05, 0.12, 0.07, mats.dark, 0, -0.1, 0.14, g).rotation.x = 0.2;
  box(0.014, 0.02, 0.2, mats.accent, 0, 0.06, -0.1, g);
  hands(g, -0.02, -0.22, 0, 0.14);
  addFlash(g, 0.8, 0, 0.01, -0.58);
  g.userData.muzzle = new THREE.Vector3(0, 0.01, -0.58);
  return g;
}
function buildRifle() {
  const g = new THREE.Group();
  box(0.07, 0.1, 0.55, mats.gun, 0, 0, 0, g);
  cyl(0.022, 0.5, mats.dark, 0, 0.02, -0.5, g);
  box(0.05, 0.05, 0.14, mats.dark, 0, 0.02, -0.76, g);
  box(0.075, 0.13, 0.25, mats.wood, 0, -0.03, 0.4, g);
  box(0.05, 0.2, 0.08, mats.dark, 0, -0.14, 0.02, g).rotation.x = 0.25;
  const mag = box(0.045, 0.16, 0.06, mats.dark, 0, -0.13, 0.18, g); mag.rotation.x = -0.3; g.userData.mag = mag;
  box(0.04, 0.05, 0.12, mats.dark, 0, 0.09, -0.05, g);
  box(0.012, 0.012, 0.1, mats.accent, 0, 0.12, -0.05, g);
  box(0.09, 0.09, 0.28, mats.dark, 0, -0.01, -0.3, g);
  hands(g, -0.03, -0.3, 0.02, 0.2);
  addFlash(g, 1, 0, 0.02, -0.86);
  g.userData.muzzle = new THREE.Vector3(0, 0.02, -0.86);
  return g;
}
function buildShotgun() {
  const g = new THREE.Group();
  box(0.08, 0.11, 0.42, mats.gun, 0, 0, 0.05, g);
  cyl(0.03, 0.75, mats.dark, 0, 0.03, -0.45, g); cyl(0.03, 0.75, mats.dark, 0, -0.03, -0.45, g);
  const pump = box(0.1, 0.08, 0.22, mats.wood, 0, -0.09, -0.35, g); g.userData.pump = pump;
  box(0.08, 0.13, 0.3, mats.wood, 0, -0.04, 0.42, g);
  box(0.02, 0.025, 0.04, mats.accent, 0, 0.08, -0.82, g);
  hands(g, 0, -0.35, 0.02, 0.2);
  addFlash(g, 1.6, 0, 0, -0.9);
  g.userData.muzzle = new THREE.Vector3(0, 0, -0.9);
  return g;
}
function buildSniper() {
  const g = new THREE.Group();
  box(0.07, 0.1, 0.6, mats.gun, 0, 0, 0.05, g);
  cyl(0.024, 0.85, mats.dark, 0, 0.02, -0.6, g);
  box(0.05, 0.06, 0.12, mats.dark, 0, 0.02, -1.04, g); // muzzle brake
  const scope = cyl(0.035, 0.3, mats.dark, 0, 0.115, -0.05, g, 12); scope.rotation.x = Math.PI / 2;
  box(0.02, 0.05, 0.03, mats.dark, 0, 0.075, -0.12, g); box(0.02, 0.05, 0.03, mats.dark, 0, 0.075, 0.03, g);
  const lensT = new THREE.MeshBasicMaterial({ color: 0x77e0ff });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.03, 12), lensT); lens.position.set(0, 0.115, 0.11); g.add(lens);
  box(0.08, 0.13, 0.3, mats.wood, 0, -0.04, 0.48, g); // stock
  box(0.05, 0.16, 0.08, mats.dark, 0, -0.14, 0.16, g).rotation.x = 0.25;
  const mag = box(0.05, 0.12, 0.09, mats.dark, 0, -0.12, -0.05, g); g.userData.mag = mag;
  const bolt = box(0.1, 0.025, 0.025, mats.brass, 0.06, 0.03, 0.1, g); g.userData.bolt = bolt;
  hands(g, -0.02, -0.42, 0.02, 0.18);
  addFlash(g, 1.8, 0, 0.02, -1.12);
  g.userData.muzzle = new THREE.Vector3(0, 0.02, -1.12);
  return g;
}
const weapons = { pistol: buildPistol(), smg: buildSmg(), rifle: buildRifle(), shotgun: buildShotgun(), sniper: buildSniper() };
const weaponRoot = new THREE.Group(); camera.add(weaponRoot);
const BASE = new THREE.Vector3(0.21, -0.21, -0.45);
weaponRoot.position.copy(BASE);
Object.values(weapons).forEach((w) => { w.visible = false; weaponRoot.add(w); });
function showWeapon() { for (const k in weapons) weapons[k].visible = k === state.cur; }
showWeapon();

// ---------- effects ----------
const fx = []; const sparkGeo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
function spark(pos, color = 0xffd27a, n = 6, speed = 4) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color })); m.position.copy(pos);
    fx.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed * 0.8, (Math.random() - 0.5) * speed), life: 0.35 + Math.random() * 0.25, grav: 12 }); scene.add(m);
  }
}
const tracerGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 5); tracerGeo.rotateX(Math.PI / 2); tracerGeo.translate(0, 0, -0.5);
function tracer(from, to, color = 0xfff0b0) {
  const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 })); m.position.copy(from); m.lookAt(to); m.scale.z = from.distanceTo(to); scene.add(m);
  fx.push({ m, v: new THREE.Vector3(), life: 0.07, grav: 0, tracer: true });
}
function decal(pos, normal) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.09, 8), new THREE.MeshBasicMaterial({ color: 0x0a0a0a, transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.copy(pos).addScaledVector(normal, 0.02); m.lookAt(pos.clone().add(normal)); scene.add(m); fx.push({ m, v: new THREE.Vector3(), life: 6, grav: 0, still: true });
}
// shell casings
const casingGeo = new THREE.BoxGeometry(0.02, 0.02, 0.05);
function ejectCasing() {
  const wp = weapons[state.cur];
  const p = wp.localToWorld(new THREE.Vector3(0.06, -0.02, 0));
  const m = new THREE.Mesh(casingGeo, mats.brass); m.position.copy(p); scene.add(m);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  fx.push({ m, v: right.multiplyScalar(1.4 + Math.random()).add(new THREE.Vector3(0, 2 + Math.random(), 0)), life: 1.6, grav: 12, spin: true, still: false });
}
// explosion
function explode(bar) {
  if (bar.dead) return; bar.dead = true;
  scene.remove(bar.grp); bar.mesh.userData.barrel = null;
  const k = solids.indexOf(bar.mesh); if (k >= 0) solids.splice(k, 1);
  playSheet(boomSheet, bar.pos.clone(), 5.5, 19, THREE.NormalBlending, DEMO ? 5 : null);
  playSheet(boomSheet, bar.pos.clone().add(new THREE.Vector3(0.8, 0.6, 0.3)), 4, 19, THREE.NormalBlending);
  const l = new THREE.PointLight(0xff9040, 160, 22, 1.6); l.position.copy(bar.pos).add(new THREE.Vector3(0, 1, 0)); scene.add(l);
  fx.push({ m: l, v: new THREE.Vector3(), life: 0.4, grav: 0, light: true, still: true });
  spark(bar.pos, 0xffa14a, 26, 9); spark(bar.pos, 0x555555, 14, 6);
  sfx('boom'); player.shake = Math.max(player.shake, 0.5);
  const pd = player.pos.distanceTo(bar.pos);
  if (pd < 6) hurt(Math.round(30 * (1 - pd / 6)));
  for (const e of enemies) {
    if (e.dead) continue; const d = e.root.position.distanceTo(bar.pos);
    if (d < 7) damageEnemy(e, 140 * (1 - d / 7), false, e.root.position.clone().setY(1.2));
  }
  for (const o of barrels) { if (!o.dead && o !== bar && o.pos.distanceTo(bar.pos) < 5) setTimeout(() => explode(o), 180 + Math.random() * 250); }
}
function damageBarrel(bar, dmg, point) {
  if (bar.dead) return; bar.hp -= dmg; spark(point, 0xffd27a, 4, 3);
  if (bar.hp <= 0) explode(bar);
}

// ---------- enemies ----------
const enemies = []; const enemyMeshes = [];
const eMat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.6, flatShading: true, emissive: 0x000000 });
function makeEnemy(type, x, z, wave) {
  const scout = type === 'scout'; const heavy = type === 'heavy'; const s = heavy ? 1.5 : scout ? 0.85 : 1.1;
  const root = new THREE.Group(); root.position.set(x, 0, z);
  const body = heavy ? 0x5c2c2c : scout ? 0x2d6a4f : 0x34405c, visor = heavy ? 0xff3d3d : scout ? 0x7cff6b : 0xff7a3d;
  const bm = eMat(body), dm = eMat(0x1a1f2e), vm = new THREE.MeshBasicMaterial({ color: visor });
  const legL = new THREE.Group(), legR = new THREE.Group(); legL.position.set(-0.22 * s, 0.85 * s, 0); legR.position.set(0.22 * s, 0.85 * s, 0);
  [legL, legR].forEach((l) => { box(0.22 * s, 0.85 * s, 0.25 * s, dm, 0, -0.42 * s, 0, l); box(0.26 * s, 0.12 * s, 0.4 * s, bm, 0, -0.85 * s, 0.06 * s, l); root.add(l); });
  box(0.7 * s, 0.8 * s, 0.4 * s, bm, 0, 1.25 * s, 0, root);
  box(0.3 * s, 0.3 * s, 0.05 * s, vm, 0, 1.3 * s, 0.22 * s, root);
  if (heavy) { box(0.85 * s, 0.2 * s, 0.5 * s, dm, 0, 1.62 * s, 0, root); }
  const head = box(0.4 * s, 0.34 * s, 0.38 * s, bm, 0, 1.9 * s, 0, root); head.userData.head = true;
  box(0.32 * s, 0.1 * s, 0.05 * s, vm, 0, 1.93 * s, 0.2 * s, root);
  box(0.04 * s, 0.25 * s, 0.04 * s, dm, 0.15 * s, 2.15 * s, 0, root);
  const armL = new THREE.Group(), armR = new THREE.Group(); armL.position.set(-0.46 * s, 1.6 * s, 0); armR.position.set(0.46 * s, 1.6 * s, 0);
  [armL, armR].forEach((a) => { box(0.18 * s, 0.7 * s, 0.2 * s, dm, 0, -0.3 * s, 0, a); root.add(a); });
  box(0.12 * s, 0.14 * s, 0.6 * s, eMat(0x111111), 0, -0.62 * s, 0.25 * s, armR);
  const hp = (heavy ? 200 : scout ? 40 : 70) + wave * (heavy ? 14 : 6);
  const e = { root, type, hp, legL, legR, armL, armR, speed: (heavy ? 1.6 : scout ? 4.2 : 2.6) + wave * 0.12, t: Math.random() * 6, shootT: 1.5 + Math.random() * 2, dead: false, deadT: 0, flash: 0, flinch: 0, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: 0, mat: bm, radius: 0.5 * s, scale: s };
  root.traverse((o) => { if (o.isMesh) { o.userData.enemy = e; o.castShadow = true; enemyMeshes.push(o); } });
  scene.add(root); enemies.push(e); return e;
}
const bolts = []; const boltGeo = new THREE.SphereGeometry(0.14, 8, 6); const boltMat = new THREE.MeshBasicMaterial({ color: 0xff8a3d });
const player = { pos: new THREE.Vector3(0, 1.7, 22), vel: new THREE.Vector3(), yaw: 0, pitch: 0, onGround: true, bob: 0, stepT: 0, shake: 0, kick: 0, lookDX: 0, lookDY: 0 };
camera.position.copy(player.pos);
function enemyShoot(e) {
  const from = e.root.position.clone(); from.y = 1.5 * e.scale; const to = camera.position.clone(); to.y -= 0.2;
  const dir = to.sub(from).normalize(); dir.x += (Math.random() - 0.5) * 0.06; dir.y += (Math.random() - 0.5) * 0.04; dir.z += (Math.random() - 0.5) * 0.06; dir.normalize();
  const m = new THREE.Mesh(boltGeo, boltMat); m.position.copy(from); scene.add(m);
  bolts.push({ m, v: dir.multiplyScalar(17), life: 3 }); sfx('enemyshot', 0.5);
}
function collide(p, r, y) {
  for (const c of colliders) {
    if (y > c.h) continue;
    const nx = Math.max(c.minX, Math.min(p.x, c.maxX)), nz = Math.max(c.minZ, Math.min(p.z, c.maxZ));
    const dx = p.x - nx, dz = p.z - nz; const d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      if (d2 > 1e-6) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
      else { const ex = Math.min(p.x - c.minX, c.maxX - p.x), ez = Math.min(p.z - c.minZ, c.maxZ - p.z); if (ex < ez) p.x += (p.x < (c.minX + c.maxX) / 2 ? -ex - r : ex + r); else p.z += (p.z < (c.minZ + c.maxZ) / 2 ? -ez - r : ez + r); }
    }
  }
  p.x = Math.max(-R + r, Math.min(R - r, p.x)); p.z = Math.max(-R + r, Math.min(R - r, p.z));
}

// ---------- pickups ----------
const pickups = [];
function dropPickup(pos) {
  if (Math.random() > 0.45) return; const hp = Math.random() < 0.5; const col = hp ? 0x7be0a4 : 0xffd23f;
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.9, flatShading: true }));
  m.position.set(pos.x, 0.8, pos.z); const l = new THREE.PointLight(col, 2.5, 5); m.add(l); scene.add(m); pickups.push({ m, hp, t: 0 });
}

// ---------- HUD ----------
let msgT = 0, hitT = 0, vigT = 0;
function say(t, sec = 2) { const m = $('msg'); m.textContent = t; m.style.opacity = 1; msgT = sec; }
function updateHud() {
  $('hp').textContent = Math.max(0, Math.ceil(state.hp)); const bar = $('hpbar').firstElementChild; bar.style.width = Math.max(0, state.hp) + '%';
  bar.style.background = state.hp < 35 ? 'linear-gradient(90deg,#ff5757,#ff9a5a)' : 'linear-gradient(90deg,#22d3a6,#7be0a4)';
  $('score').textContent = state.score; $('wave').textContent = Math.max(1, state.wave);
  const a = state.ammo[state.cur]; $('ammo').textContent = a.mag; $('res').textContent = a.res; $('wname').textContent = WEAPONS[state.cur].name + (state.reloadT > 0 ? ' - reloading' : '');
  $('wl').innerHTML = ORDER.map((k, i) => `<span class="${k === state.cur ? 'on' : ''}"><kbd>${i + 1}</kbd> ${WEAPONS[k].name}</span>`).join(' &nbsp; ');
}
function hitMarker(head) { const h = $('hit'); h.style.opacity = 1; h.style.borderColor = head ? '#ffd23f' : '#ff4d4d'; hitT = 0.15; }
function hurt(n) { if (state.over || n <= 0) return; state.hp -= n; vigT = 0.5; $('vig').style.opacity = 1; player.shake = Math.max(player.shake, 0.25); sfx('hurt'); if (state.hp <= 0) gameOver(); updateHud(); }

// ---------- shooting ----------
const ray = new THREE.Raycaster();
let pendingWeapon = null, weaponKick = 0, flashT = 0;
function fire() {
  const W = WEAPONS[state.cur], a = state.ammo[state.cur];
  if (state.reloadT > 0 || state.switchT > 0 || state.fireT > 0 || state.over) return;
  if (a.mag <= 0) { sfx('empty'); state.fireT = 0.25; if (a.res > 0) reload(); return; }
  a.mag--; state.fireT = W.rate; sfx(state.cur); player.kick += W.recoil; player.pitch += W.recoil * 0.35; weaponKick = 1;
  const wp = weapons[state.cur]; flashT = DEMO ? 0.3 : 0.06;
  const fl = wp.userData.flash; fl.visible = true; fl.userData.light.intensity = 9;
  fl.userData.tex.offset.set(Math.floor(Math.random() * 4) / 4, 0); fl.rotation.z = Math.random() * 6;
  if (state.cur !== 'shotgun') ejectCasing();
  camera.updateMatrixWorld(true); const origin = new THREE.Vector3(); camera.getWorldPosition(origin);
  const muzzle = wp.localToWorld(wp.userData.muzzle.clone());
  for (let i = 0; i < W.pellets; i++) {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); dir.x += (Math.random() - 0.5) * W.spread * 2; dir.y += (Math.random() - 0.5) * W.spread * 2; dir.z += (Math.random() - 0.5) * W.spread * 2; dir.normalize();
    ray.set(origin, dir); ray.far = 160;
    const hitsE = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    const hitsS = ray.intersectObjects(solids, false); const hitsF = ray.intersectObject(floor, false);
    const dS = Math.min(hitsS.length ? hitsS[0].distance : 1e9, hitsF.length ? hitsF[0].distance : 1e9);
    if (hitsE.length && hitsE[0].distance < dS) {
      const h = hitsE[0], e = h.object.userData.enemy, head = !!h.object.userData.head; const dmg = W.dmg * (head ? 2 : 1) * (W.pellets > 1 ? Math.max(0.35, 1 - h.distance / 28) : 1);
      damageEnemy(e, dmg, head, h.point); tracer(muzzle, h.point);
    } else if (dS < 1e8) {
      const p = origin.clone().addScaledVector(dir, dS); tracer(muzzle, p);
      const hs = (hitsS.length && hitsS[0].distance <= dS) ? hitsS[0] : null;
      if (hs && hs.object.userData.barrel) { damageBarrel(hs.object.userData.barrel, W.dmg, p); continue; }
      spark(p, 0xffd27a, 4, 3);
      playSheet(puffSheet, p.clone().addScaledVector(dir, -0.1), 0.5, 14, THREE.NormalBlending);
      const n = (hs && hs.face) ? hs.face.normal.clone().transformDirection(hs.object.matrixWorld) : new THREE.Vector3(0, 1, 0); decal(p, n);
    } else tracer(muzzle, origin.clone().addScaledVector(dir, 80));
  }
  updateHud(); if (a.mag === 0 && a.res > 0 && !DEMO) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250);
}
function damageEnemy(e, dmg, head, point) {
  e.hp -= dmg; e.flash = 0.12; e.flinch = 0.18; spark(point, 0xff7a3d, head ? 9 : 5, 4); hitMarker(head); sfx(head ? 'headshot' : 'hit', 0.6);
  if (e.hp <= 0 && !e.dead) {
    e.dead = true; e.deadT = 0; state.score += head ? 150 : 100; state.kills++; sfx('die', 0.8); spark(e.root.position.clone().setY(1.2), 0xffa14a, 18, 6); dropPickup(e.root.position); updateHud();
    e.root.traverse((o) => { if (o.isMesh) { const k = enemyMeshes.indexOf(o); if (k >= 0) enemyMeshes.splice(k, 1); } });
  }
}
function reload() { const a = state.ammo[state.cur], W = WEAPONS[state.cur]; if (state.reloadT > 0 || a.mag === W.mag || a.res <= 0) return; state.reloadT = W.reload; sfx('reload'); updateHud(); }
function finishReload() { const a = state.ammo[state.cur], W = WEAPONS[state.cur]; const take = Math.min(W.mag - a.mag, a.res); a.mag += take; a.res -= take; updateHud(); }
function switchTo(k) { if (k === state.cur || state.switchT > 0) return; state.reloadT = 0; setZoom(false); pendingWeapon = k; state.switchT = 0.35; }
function cycleWeapon() { switchTo(ORDER[(ORDER.indexOf(state.cur) + 1) % ORDER.length]); }
function setZoom(on) {
  const W = WEAPONS[state.cur]; if (on && !W.zoom) return;
  if (state.zoomed !== on) { state.zoomed = on; sfx('zoom', 0.5); $('scope').style.display = on ? 'block' : 'none'; $('cross').style.display = on ? 'none' : 'block'; $('btnZoom').classList.toggle('on', on); }
}

// ---------- waves ----------
let spawnT = 0;
function startWave() { state.wave++; state.toSpawn = 4 + state.wave * 2; state.betweenT = 0; say('WAVE ' + state.wave, 2.2); sfx('wave'); updateHud(); spawnT = 0.5; }
function spawnEnemy() {
  let x, z, tries = 0;
  do { const a = Math.random() * 6.283; x = Math.max(-27, Math.min(27, Math.cos(a) * 24)); z = Math.max(-27, Math.min(27, Math.sin(a) * 24)); tries++; } while (Math.hypot(x - player.pos.x, z - player.pos.z) < 14 && tries < 20);
  const roll = Math.random();
  const type = state.wave >= 3 && roll < 0.14 ? 'heavy' : roll < Math.min(0.15 + state.wave * 0.08, 0.5) ? 'scout' : 'grunt';
  makeEnemy(type, x, z, state.wave);
}
function gameOver() {
  state.over = true; state.alive = false; setZoom(false); if (document.exitPointerLock) document.exitPointerLock();
  $('menu').style.display = 'grid'; $('menu').querySelector('h1').textContent = 'YOU FELL';
  $('menu').querySelector('p').innerHTML = 'Score <b>' + state.score + '</b> &middot; Wave <b>' + state.wave + '</b> &middot; Kills <b>' + state.kills + '</b>'; $('play').textContent = 'PLAY AGAIN';
}
function resetGame() {
  enemies.splice(0).forEach((e) => scene.remove(e.root)); enemyMeshes.length = 0; bolts.splice(0).forEach((b) => scene.remove(b.m)); pickups.splice(0).forEach((p) => scene.remove(p.m));
  for (const b of barrels) { if (b.dead) { b.dead = false; b.hp = 30; scene.add(b.grp); solids.push(b.mesh); } }
  Object.assign(state, { hp: 100, score: 0, wave: 0, cur: 'rifle', kills: 0, over: false, fireT: 0, reloadT: 0, switchT: 0 });
  ORDER.forEach((k) => { state.ammo[k] = { mag: WEAPONS[k].mag, res: WEAPONS[k].res }; });
  player.pos.set(0, 1.7, 22); player.yaw = 0; player.pitch = 0; showWeapon(); updateHud(); startWave();
}

// ---------- input (keyboard / mouse) ----------
const keys = {}; let mouseDown = false, locked = false, mouseLatch = false;
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'KeyR') reload();
  const di = 'Digit1 Digit2 Digit3 Digit4 Digit5'.split(' ').indexOf(e.code);
  if (di >= 0) switchTo(ORDER[di]);
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('mousedown', (e) => { if (e.button === 0) mouseDown = true; if (e.button === 2 && locked) setZoom(true); });
addEventListener('mouseup', (e) => { if (e.button === 0) mouseDown = false; if (e.button === 2) setZoom(false); });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (!locked) return;
  const sens = state.zoomed ? 0.0007 : 0.0022;
  player.yaw -= e.movementX * sens; player.pitch -= e.movementY * sens; player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch));
  player.lookDX = e.movementX; player.lookDY = e.movementY;
});
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === renderer.domElement; if (!locked && state.alive && !state.over && !IS_TOUCH) { $('menu').style.display = 'grid'; $('play').textContent = 'RESUME'; state.alive = false; } });
$('play').addEventListener('click', () => {
  audioInit(); if (AC && AC.state === 'suspended') AC.resume();
  const fresh = state.over || state.wave === 0; $('menu').style.display = 'none';
  if (fresh) resetGame();
  state.alive = true; if (!IS_TOUCH && renderer.domElement.requestPointerLock) renderer.domElement.requestPointerLock();
});

// ---------- touch controls ----------
const tc = { joyId: null, joyCX: 0, joyCY: 0, mx: 0, mz: 0, lookId: null, lookX: 0, lookY: 0, fire: false };
if (IS_TOUCH) document.body.classList.add('touch');
function bindHold(el, down, up) {
  el.addEventListener('touchstart', (e) => { e.preventDefault(); down(); }, { passive: false });
  el.addEventListener('touchend', (e) => { e.preventDefault(); up && up(); }, { passive: false });
}
bindHold($('btnFire'), () => { tc.fire = true; }, () => { tc.fire = false; });
bindHold($('btnJump'), () => { if (player.onGround) { player.vel.y = 6.4; player.onGround = false; } });
bindHold($('btnRel'), () => reload());
bindHold($('btnSwap'), () => cycleWeapon());
bindHold($('btnZoom'), () => setZoom(!state.zoomed));
addEventListener('touchstart', (e) => {
  if (!state.alive) return;
  for (const t of e.changedTouches) {
    if (t.target && t.target.classList && t.target.classList.contains('tbtn')) continue;
    if (t.clientX < innerWidth * 0.45 && tc.joyId === null) { tc.joyId = t.identifier; tc.joyCX = t.clientX; tc.joyCY = t.clientY; positionJoy(t.clientX, t.clientY, 0, 0); }
    else if (tc.lookId === null) { tc.lookId = t.identifier; tc.lookX = t.clientX; tc.lookY = t.clientY; }
  }
}, { passive: false });
addEventListener('touchmove', (e) => {
  if (!state.alive) return;
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === tc.joyId) {
      let dx = (t.clientX - tc.joyCX) / 46, dy = (t.clientY - tc.joyCY) / 46;
      const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      tc.mx = dx; tc.mz = dy; positionJoy(tc.joyCX, tc.joyCY, dx, dy);
    } else if (t.identifier === tc.lookId) {
      const sens = state.zoomed ? 0.002 : 0.005;
      player.yaw -= (t.clientX - tc.lookX) * sens; player.pitch -= (t.clientY - tc.lookY) * sens;
      player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch));
      tc.lookX = t.clientX; tc.lookY = t.clientY;
    }
  }
}, { passive: false });
addEventListener('touchend', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === tc.joyId) { tc.joyId = null; tc.mx = 0; tc.mz = 0; resetJoy(); }
    if (t.identifier === tc.lookId) tc.lookId = null;
  }
});
function positionJoy(cx, cy, dx, dy) {
  const j = $('joy'); j.style.left = (cx - 66) + 'px'; j.style.top = (cy - 66) + 'px'; j.style.bottom = 'auto';
  $('knob').style.left = (41 + dx * 36) + 'px'; $('knob').style.top = (41 + dy * 36) + 'px';
}
function resetJoy() { const j = $('joy'); j.style.left = '34px'; j.style.top = 'auto'; j.style.bottom = '110px'; $('knob').style.left = '41px'; $('knob').style.top = '41px'; }
if (IS_TOUCH) $('ctl').innerHTML = '<b>Left thumb</b> move &nbsp; <b>right thumb</b> aim &nbsp; <b>FIRE</b> hold to shoot &nbsp; buttons for jump, reload, scope and weapon.';

// ---------- simulation ----------
const clock = new THREE.Clock(); let t = 0;
function stepPlayer(dt) {
  let f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  if (tc.joyId !== null) { f = -tc.mz; s = tc.mx; }
  const sprint = ((keys.ShiftLeft && f > 0) || Math.hypot(tc.mx, tc.mz) > 0.92) ? 1.55 : 1, sp = 6.2 * sprint * (state.zoomed ? 0.55 : 1);
  player.sprint = sprint > 1 && (f !== 0 || s !== 0);
  const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
  const wish = new THREE.Vector3(-sin * f + cos * s, 0, -cos * f - sin * s); if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(sp);
  player.vel.x += (wish.x - player.vel.x) * Math.min(1, dt * 11); player.vel.z += (wish.z - player.vel.z) * Math.min(1, dt * 11);
  if (keys.Space && player.onGround) { player.vel.y = 6.4; player.onGround = false; }
  player.vel.y -= 18 * dt; player.pos.x += player.vel.x * dt; player.pos.z += player.vel.z * dt; player.pos.y += player.vel.y * dt;
  if (player.pos.y <= 1.7) { player.pos.y = 1.7; player.vel.y = 0; player.onGround = true; }
  collide(player.pos, 0.42, player.pos.y - 1.7);
  const spd = Math.hypot(player.vel.x, player.vel.z);
  if (player.onGround && spd > 1) { player.bob += dt * spd * 1.55; player.stepT -= dt * spd; if (player.stepT <= 0) { sfx('step', 0.5); player.stepT = 4.2; } }
}
function stepEnemies(dt) {
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.dead) {
      e.deadT += dt; const k = Math.min(1, e.deadT / 0.5);
      e.root.rotation.x = -k * 1.5; e.root.rotation.y += dt * (1 - k) * 3; e.root.position.y = -k * 0.25;
      if (e.deadT > 1.6) { e.root.position.y -= (e.deadT - 1.6) * 1.5; if (e.deadT > 3) { scene.remove(e.root); enemies.splice(i, 1); } }
      continue;
    }
    e.t += dt; const p = e.root.position; const dx = player.pos.x - p.x, dz = player.pos.z - p.z, dist = Math.hypot(dx, dz) || 0.001;
    e.root.rotation.y = Math.atan2(dx, dz); const fxn = dx / dist, fzn = dz / dist;
    let mx = 0, mz = 0; const want = e.type === 'scout' ? 1.6 : e.type === 'heavy' ? 12 : 9;
    if (dist > want) { mx = fxn; mz = fzn; } else if (dist < want - 2) { mx = -fxn * 0.6; mz = -fzn * 0.6; }
    e.strafeT -= dt; if (e.strafeT < 0) { e.strafe = -e.strafe; e.strafeT = 1.5 + Math.random() * 2; } if (dist < 14 && e.type === 'grunt') { mx += -fzn * 0.5 * e.strafe; mz += fxn * 0.5 * e.strafe; }
    for (const o of enemies) { if (o === e || o.dead) continue; const ox = p.x - o.root.position.x, oz = p.z - o.root.position.z, od = Math.hypot(ox, oz); if (od < 1.3 && od > 0.001) { mx += (ox / od) * 0.8; mz += (oz / od) * 0.8; } }
    const ml = Math.hypot(mx, mz); const moving = ml > 0.05 && e.speed > 0;
    if (moving) { p.x += (mx / ml) * e.speed * dt; p.z += (mz / ml) * e.speed * dt; collide(p, e.radius, 0); }
    const sw = moving ? Math.sin(e.t * e.speed * 2.3) * 0.7 : 0; e.legL.rotation.x = sw; e.legR.rotation.x = -sw; e.armL.rotation.x = -sw * 0.6; e.armR.rotation.x = -1.35 + Math.sin(e.t * 3) * 0.04;
    if (e.flinch > 0) { e.flinch -= dt; e.root.position.y = Math.sin(e.flinch * 40) * 0.03; } else e.root.position.y = 0;
    if (e.type === 'grunt' || e.type === 'heavy') { e.shootT -= dt; if (e.shootT <= 0 && dist < 34) { enemyShoot(e); if (e.type === 'heavy') setTimeout(() => { if (!e.dead) enemyShoot(e); }, 180); e.shootT = (e.type === 'heavy' ? 1.3 : 1.8) + Math.random() * 1.6; } }
    else if (dist < 1.9) { e.shootT -= dt; if (e.shootT <= 0) { hurt(9); e.shootT = 0.7; } } else e.shootT = Math.min(e.shootT, 0.4);
    if (e.flash > 0) { e.flash -= dt; e.mat.emissive.setHex(0xffffff); e.mat.emissiveIntensity = 0.8; } else e.mat.emissive.setHex(0x000000);
  }
}
function stepBolts(dt) {
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i]; b.m.position.addScaledVector(b.v, dt); b.life -= dt; let kill = b.life <= 0;
    if (!kill && b.m.position.distanceTo(camera.position) < 0.7) { hurt(8); kill = true; spark(b.m.position, 0xff8a3d, 6, 4); }
    if (!kill) {
      if (b.m.position.y < 0.05 || Math.abs(b.m.position.x) > R || Math.abs(b.m.position.z) > R) kill = true;
      for (const c of colliders) if (b.m.position.y < c.h && b.m.position.x > c.minX && b.m.position.x < c.maxX && b.m.position.z > c.minZ && b.m.position.z < c.maxZ) { kill = true; break; }
      if (kill) spark(b.m.position, 0xff8a3d, 4, 3);
    }
    if (kill) { scene.remove(b.m); bolts.splice(i, 1); }
  }
}
function stepFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; f.life -= dt;
    if (f.light) { f.m.intensity = Math.max(0, f.life / 0.4) * 160; }
    else if (!f.tracer && !f.still) {
      f.v.y -= f.grav * dt; f.m.position.addScaledVector(f.v, dt);
      if (f.spin) { f.m.rotation.x += dt * 9; f.m.rotation.y += dt * 7; }
      if (f.m.position.y < 0.03) { f.m.position.y = 0.03; f.v.multiplyScalar(0.3); f.v.y = Math.abs(f.v.y) * 0.3; }
    }
    if (f.tracer) f.m.material.opacity = Math.max(0, f.life / 0.07) * 0.85;
    if (f.life <= 0) { scene.remove(f.m); fx.splice(i, 1); }
  }
}
function stepPickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i]; p.t += dt; p.m.rotation.y += dt * 2.2; p.m.position.y = 0.8 + Math.sin(p.t * 3) * 0.12;
    if (Math.hypot(p.m.position.x - player.pos.x, p.m.position.z - player.pos.z) < 1.3) {
      if (p.hp) state.hp = Math.min(100, state.hp + 30); else ORDER.forEach((k) => { state.ammo[k].res += Math.ceil(WEAPONS[k].mag / 2); });
      sfx('pickup'); scene.remove(p.m); pickups.splice(i, 1); updateHud();
    }
  }
}
function stepWeapon(dt) {
  if (state.fireT > 0) state.fireT -= dt;
  if (flashT > 0) { flashT -= dt; if (flashT <= 0) for (const k in weapons) { weapons[k].userData.flash.visible = false; weapons[k].userData.flash.userData.light.intensity = 0; } }
  if (state.reloadT > 0) { state.reloadT -= dt; if (state.reloadT <= 0) finishReload(); }
  if (state.switchT > 0) { state.switchT -= dt; if (state.switchT <= 0.175 && pendingWeapon) { state.cur = pendingWeapon; pendingWeapon = null; showWeapon(); updateHud(); } }
  weaponKick = Math.max(0, weaponKick - dt * 9); player.kick *= Math.pow(0.0004, dt);
  const W = WEAPONS[state.cur]; const spd = Math.hypot(player.vel.x, player.vel.z);
  const bobX = Math.sin(player.bob) * 0.012 * Math.min(1, spd / 4), bobY = Math.abs(Math.cos(player.bob)) * 0.012 * Math.min(1, spd / 4);
  let rx = 0, ry = 0, rz = 0;
  if (state.reloadT > 0) { const k = 1 - state.reloadT / W.reload, e = Math.sin(k * Math.PI); ry -= 0.18 * e; rx = -0.7 * e; rz = 0.4 * e; }
  if (state.switchT > 0) { const k = 1 - state.switchT / 0.35, e = Math.sin(k * Math.PI); ry -= 0.45 * e; rx = -0.8 * e; }
  // sway from look movement
  player.lookDX *= Math.pow(0.001, dt); player.lookDY *= Math.pow(0.001, dt);
  const swayX = Math.max(-0.02, Math.min(0.02, -player.lookDX * 0.0006)), swayY = Math.max(-0.015, Math.min(0.015, player.lookDY * 0.0006));
  // sprint tilt
  const tilt = player.sprint ? 0.3 : 0;
  weaponRoot.rotation.z += (tilt - weaponRoot.rotation.z) * Math.min(1, dt * 8);
  const zoomK = state.zoomed ? -0.14 : 0;
  weaponRoot.position.set(BASE.x + bobX + swayX, BASE.y + bobY + ry + swayY + Math.sin(t * 1.6) * 0.004, BASE.z + weaponKick * 0.1 + rz * 0.1 + zoomK);
  weaponRoot.rotation.x = rx + weaponKick * 0.1 * (state.cur === 'shotgun' || state.cur === 'sniper' ? 2 : 1);
  weaponRoot.rotation.y = -0.02 + bobX * 2;
  // part anims
  const wp = weapons[state.cur];
  if (wp.userData.pump) { const since = W.rate - state.fireT; wp.userData.pump.position.z = -0.35 + (state.fireT > 0 && since > 0.2 && since < 0.6 ? Math.sin((since - 0.2) / 0.4 * Math.PI) * 0.16 : 0); }
  if (wp.userData.slide) { wp.userData.slide.position.z = weaponKick > 0.4 ? 0.04 : 0; }
  if (wp.userData.bolt) { const since = W.rate - state.fireT; wp.userData.bolt.position.z = 0.1 + (state.fireT > 0 && since > 0.3 && since < 0.9 ? Math.sin((since - 0.3) / 0.6 * Math.PI) * 0.09 : 0); }
  if (wp.userData.mag && state.reloadT > 0) { const k = 1 - state.reloadT / W.reload; wp.userData.mag.position.y = (wp.userData.mag.userData.y0 ?? (wp.userData.mag.userData.y0 = wp.userData.mag.position.y)) - Math.sin(Math.min(1, k * 1.6) * Math.PI) * 0.16; }
  else if (wp.userData.mag && wp.userData.mag.userData.y0 !== undefined) wp.userData.mag.position.y = wp.userData.mag.userData.y0;
  // zoom fov
  const targetFov = state.zoomed ? 75 / W.zoom : 75;
  if (Math.abs(camera.fov - targetFov) > 0.2) { camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 10); camera.updateProjectionMatrix(); }
}

// ---------- demo mode (static scenes for screenshots, no pointer lock) ----------
function demoTracer(from, to) {
  const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.85 })); m.position.copy(from); m.lookAt(to); m.scale.z = from.distanceTo(to); scene.add(m);
  fx.push({ m, v: new THREE.Vector3(), life: 9999, grav: 0, still: true });
}
function demoSetup() {
  $('menu').style.display = 'none'; state.wave = 3; state.score = 1250; state.hp = 78; state.ammo.rifle.mag = 20; player.pos.set(-1, 1.7, 14); player.yaw = 0.15; player.pitch = -0.02;
  const kind = SCENE_KIND;
  if (kind === 'mobile') document.body.classList.add('touch');
  if (kind === 'sniper') { state.cur = 'sniper'; state.ammo.sniper.mag = 3; }
  if (kind === 'shotgun') { state.cur = 'shotgun'; state.ammo.shotgun.mag = 4; }
  if (kind === 'smg') { state.cur = 'smg'; }
  showWeapon();
  const spots = (kind === 'shotgun' || kind === 'smg') ? [[-1.5, 6, 'grunt'], [2.2, 4.5, 'scout'], [0.6, -2, 'grunt']]
    : kind === 'sniper' ? [[-6, -10, 'heavy'], [4, -6, 'grunt'], [-9, -2, 'scout']]
    : [[-3, 3, 'grunt'], [4, -2, 'grunt'], [-9, -2, 'scout'], [9, 0, 'grunt'], [0.5, -9, 'scout'], [2, -13, 'heavy']];
  spots.forEach(([x, z, ty]) => { const e = makeEnemy(ty, x, z, 3); e.shootT = 99; e.speed = 0; });
  // aim at first enemy (or the barrel for boom)
  let aim = null;
  if (kind === 'boom') aim = new THREE.Vector3(6, 0.7, -3);
  else { const tgt = enemies[0]; if (tgt) aim = tgt.root.position.clone().setY(1.3 * tgt.scale); }
  if (aim) { const dx = aim.x - player.pos.x, dz = aim.z - player.pos.z; player.yaw = Math.atan2(-dx, -dz); player.pitch = Math.atan2(aim.y - player.pos.y, Math.hypot(dx, dz)); }
  updateHud();
  if (kind === 'combat' || kind === 'shotgun' || kind === 'smg' || kind === 'mobile') {
    camera.position.copy(player.pos); camera.rotation.set(player.pitch, player.yaw, 0); camera.updateMatrixWorld(true);
    const wp = weapons[state.cur]; const muzzle = wp.localToWorld(wp.userData.muzzle.clone());
    if (aim) { demoTracer(muzzle, aim); demoTracer(muzzle.clone(), aim.clone().add(new THREE.Vector3(0.3, 0.4, 0.2))); spark(aim, 0xff7a3d, 8, 4); }
    const fl = wp.userData.flash; fl.visible = true; fl.userData.light.intensity = 9; fl.userData.tex.offset.set(0.25, 0);
    flashT = 9999; hitMarker(false);
  }
  if (kind === 'boom') {
    const bar = barrels.find((b) => !b.dead && Math.abs(b.pos.x - 6) < 1 && Math.abs(b.pos.z + 3) < 1);
    if (bar) explode(bar);
    const wp = weapons[state.cur]; camera.position.copy(player.pos); camera.rotation.set(player.pitch, player.yaw, 0); camera.updateMatrixWorld(true);
    const fl = wp.userData.flash; fl.visible = true; fl.userData.light.intensity = 9; flashT = 9999;
    player.shake = 0; state.hp = 78; updateHud();
  }
  if (kind === 'sniper') { setZoom(true); camera.fov = 75 / WEAPONS.sniper.zoom; camera.updateProjectionMatrix(); }
  if (kind === 'reload') { state.ammo.rifle.mag = 4; state.reloadT = WEAPONS.rifle.reload * 0.55; updateHud(); }
}
function demoStep(dt) {
  // static scenes; keep the reload pose from finishing in the reload demo
  if (SCENE_KIND === 'reload' && state.reloadT > 0 && state.reloadT < 0.15) state.reloadT = WEAPONS.rifle.reload * 0.55;
}

function frame() {
  requestAnimationFrame(frame); const dt = Math.min(0.05, clock.getDelta()); t += dt;
  if (DEMO) { demoStep(dt); stepEnemies(dt); stepBolts(dt); stepPickups(dt); }
  else if (state.alive) {
    stepPlayer(dt);
    const firing = mouseDown || tc.fire;
    if (firing && WEAPONS[state.cur].auto) fire(); else if (firing && !mouseLatch) { fire(); mouseLatch = true; }
    if (!firing) mouseLatch = false;
    stepEnemies(dt); stepBolts(dt); stepPickups(dt);
    const living = enemies.filter((e) => !e.dead).length;
    if (state.toSpawn > 0) { spawnT -= dt; if (spawnT <= 0 && living < Math.min(6 + state.wave, 12)) { spawnEnemy(); state.toSpawn--; spawnT = 1.1; } }
    else if (living === 0 && state.betweenT === 0 && !state.over) { state.betweenT = 3.2; say('WAVE CLEARED', 2); }
    if (state.betweenT > 0) { state.betweenT -= dt; if (state.betweenT <= 0) { state.betweenT = 0; startWave(); } }
  }
  stepWeapon(dt); stepFx(dt); stepSheets(dt);
  if (hitT > 0) { hitT -= dt; if (hitT <= 0) $('hit').style.opacity = 0; }
  if (vigT > 0) { vigT -= dt; if (vigT <= 0) $('vig').style.opacity = 0; }
  if (msgT > 0) { msgT -= dt; if (msgT <= 0) $('msg').style.opacity = 0; }
  player.shake = Math.max(0, player.shake - dt);
  camera.position.set(player.pos.x, player.pos.y + Math.abs(Math.cos(player.bob)) * 0.035 + (Math.random() - 0.5) * player.shake * 0.12, player.pos.z);
  camera.rotation.set(player.pitch + player.kick, player.yaw + (Math.random() - 0.5) * player.shake * 0.03, Math.sin(player.bob) * 0.004);
  lights.forEach((l, i) => { l.intensity = 28 + Math.sin(t * 1.5 + i) * 4; });
  renderer.render(scene, camera);
}
if (DEMO) demoSetup();
updateHud(); frame();
window.__game = { state, enemies, player, fire, barrels, switchTo, setZoom };
