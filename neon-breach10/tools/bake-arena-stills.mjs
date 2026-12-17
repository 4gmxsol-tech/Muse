// Bake the arena picker stills from the real game.
//
// Every still is a real render of the real arena: this script loads the actual
// game page with ?map=<id>, waits for the live three.js scene, hides the menu DOM
// and the first-person weapon model, points the game's own camera at the arena,
// renders one frame and writes the canvas out as WebP. Nothing is drawn by hand.
//
// Usage (needs Chrome and puppeteer-core; PUPPETEER_PATH may point at an install):
//   npm i puppeteer-core
//   node tools/bake-arena-stills.mjs [--port 8899] [--out arenas] [map ...]
//
// With no map ids it bakes every arena listed in the #mapRow picker in index.html.
import { createServer } from 'http';
import { readFile } from 'fs/promises';
import { mkdirSync, writeFileSync, readFileSync } from 'fs';
import { extname, join, resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : dflt; };
const PORT = Number(opt('port', 8899));
const OUT = resolve(ROOT, opt('out', 'arenas'));
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const puppeteer = (await import(process.env.PUPPETEER_PATH || 'puppeteer-core')).default;

const flagMaps = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')));
const maps = flagMaps.length ? flagMaps
  : [...readFileSync(join(ROOT, 'index.html'), 'utf8').matchAll(/class="mapc" data-m="([a-z0-9]+)"/g)].map((m) => m[1]);

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.ico': 'image/x-icon', '.apk': 'application/octet-stream' };
const server = createServer(async (req, res) => {
  const p = join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': MIME[extname(p)] || 'application/octet-stream' }).end(b); }
  catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--hide-scrollbars', '--mute-audio', '--disable-dev-shm-usage'] });
const JOBS = Math.max(1, Math.min(Number(opt('jobs', 1)), 6));
const failed = [];
const shoot = async (page, map) => {
  try {
    // the arena is built at module eval, well before the page's load event; waiting for the
    // scene beats waiting for every model and icon to finish
    await page.goto('http://127.0.0.1:' + PORT + '/index.html?map=' + map, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction('window.__game && window.__game.renderer && window.__game.scene && window.__game.TH', { timeout: 120000 });
    const data = await page.evaluate((MID) => {
      const G = window.__game, r = G.renderer, sc = G.scene, cam = G.camera;
      document.querySelectorAll('body > *').forEach((el) => { if (el.tagName !== 'CANVAS') el.style.display = 'none'; });
      cam.children.forEach((ch) => { if (!ch.isLight) ch.visible = false; });   // hide the first-person weapon model
      const R = (G.TH && G.TH.R) || 30;
      r.setPixelRatio(1); r.setSize(1280, 720, false);
      cam.aspect = 1280 / 720; cam.fov = 45; cam.near = 0.1; cam.far = 600;   // far past the 220m sky sphere, which the game's 260 far plane would clip from this height
      cam.updateProjectionMatrix();
      const FRAME = { voidbloom: [0.42 * R, 0.26 * R + 3, 0.92 * R, 0, 5.5, 0], depot: [0.5 * R, 0.4 * R + 3, 0.95 * R, 0, 5, 0], dunes: [0.35 * R, 0.42 * R + 3, 0.92 * R, -6, 7, -18], neon: [0.22 * R, 0.34 * R + 3, 0.96 * R, 0, 13, -1.2 * R], glacier: [0.2 * R, 0.3 * R + 3, 0.96 * R, 0, 11, -1.15 * R], beacon: [0.16 * R, 0.3 * R + 3, 0.92 * R, -8, 15, -1.15 * R] };   // this arena is built around its sky
      const f = FRAME[MID] || [0.55 * R, 0.60 * R + 4, 1.0 * R, 0, 1, 0];
      cam.position.set(f[0], f[1], f[2]);   // three-quarter view: layout, cover and a band of sky
      cam.lookAt(f[3], f[4], f[5]);
      r.render(sc, cam);
      return { url: r.domElement.toDataURL('image/webp', 0.82), name: G.TH.name };
    }, map);
    const buf = Buffer.from(data.url.split(',')[1], 'base64');
    writeFileSync(join(OUT, map + '.webp'), buf);
    console.log(map.padEnd(12), (data.name || '').padEnd(18), Math.round(buf.length / 1024) + ' KB');
  } catch (e) { failed.push(map + ': ' + e.message); console.log(map.padEnd(12), 'FAILED', e.message); }
};
const pages = [];
for (let i = 0; i < JOBS; i++) { const pg = await browser.newPage(); await pg.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 }); pages.push(pg); }
let next = 0;
await Promise.all(pages.map(async (pg) => { while (next < maps.length) { const m = maps[next++]; await shoot(pg, m); } }));
await browser.close();
server.close();
console.log(failed.length ? 'FAILED: ' + failed.join('; ') : 'baked ' + maps.length + ' stills into ' + OUT);
process.exit(failed.length ? 1 : 0);
