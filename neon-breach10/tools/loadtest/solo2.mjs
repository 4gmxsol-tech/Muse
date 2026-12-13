// Solo pacing check: serves a build, plays solo for N seconds, reports simulation seconds per
// wall second and the wave it reached. --throttle pins the page with a busy loop to force a
// slow device. Usage: node solo2.mjs --root /tmp/load/neon-breach10 --port 8111 --throttle 0
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const argv = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => { if (v.startsWith('--')) a.push([v.slice(2), arr[i + 1]]); return a; }, []));
const ROOT = argv.root || '/tmp/load/neon-breach10';
const PORT = +(argv.port || 8111);
const THROTTLE = argv.throttle === '1';
const SECS = +(argv.seconds || 10);
const TAG = argv.tag || 'solo';

const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const p = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.glb': 'model/gltf-binary', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => srv.listen(PORT, r));

const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--window-size=320,180', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage();
await p.setViewport({ width: 320, height: 180 });
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction(() => window.__game, { timeout: 120000 });
await new Promise((r) => setTimeout(r, 2500));
await p.evaluate(() => { [...document.querySelectorAll('button')].filter((x) => /CLAIM/i.test(x.textContent)).forEach((x) => x.click()); });
await p.evaluate(() => { try { window.__game.renderer.render = () => {}; } catch (e) {} });
if (THROTTLE) await p.evaluate(() => { setInterval(() => { const t0 = performance.now(); while (performance.now() - t0 < 45) {} }, 60); });
await p.evaluate(() => document.getElementById('play').click());
await new Promise((r) => setTimeout(r, 2000));
const t0 = await p.evaluate(() => ({ sim: window.__game.state.time, wall: performance.now(), wave: window.__game.state.wave }));
await p.evaluate(() => { window.__perf = { frames: 0, last: performance.now(), rows: [] }; (function tick() { requestAnimationFrame(tick); const q = window.__perf; q.frames++; const n = performance.now(); if (n - q.last >= 1000) { q.rows.push(q.frames); q.frames = 0; q.last = n; } })(); });
await new Promise((r) => setTimeout(r, SECS * 1000));
const t1 = await p.evaluate(() => ({ sim: window.__game.state.time, wall: performance.now(), wave: window.__game.state.wave, fps: window.__perf.rows.slice(1), phase: window.__game.state.phase, ver: (document.getElementById('verTag') || {}).textContent }));
const simRate = +(((t1.sim - t0.sim) / ((t1.wall - t0.wall) / 1000))).toFixed(2);
console.log(JSON.stringify({ tag: TAG, throttle: THROTTLE, simRate, framesMed: t1.fps.sort((a, b) => a - b)[Math.floor(t1.fps.length / 2)] || null, waveStart: t0.wave, waveEnd: t1.wave, phase: t1.phase, ver: t1.ver, errs: errs.slice(0, 3) }));
await b.close(); srv.close(); process.exit(0);
