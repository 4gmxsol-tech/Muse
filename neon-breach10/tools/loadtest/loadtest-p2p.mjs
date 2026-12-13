// P2P load test: one headless host page + N headless client pages that join the room the way a
// phone does (PeerJS/WebRTC first, TURN stages, then the MQTT relay). Reports how many clients
// ended up peer to peer vs on the relay, plus snapshots per client, bytes and RTT.
// Usage: node loadtest-p2p.mjs --clients 10 --seconds 20 --wave 8 --extra 20 --tag p2p-before
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer, createWebSocketStream } from 'ws';
import { Aedes } from 'aedes';
import puppeteer from 'puppeteer-core';

const argv = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => { if (v.startsWith('--')) a.push([v.slice(2), arr[i + 1]]); return a; }, []));
const NCLIENT = +(argv.clients ?? 10);
const SECONDS = +(argv.seconds ?? 20);
const TAG = argv.tag || 'p2p';
const ROOT = argv.root || '/tmp/load/neon-breach10';
const OUT = `/home/sandbox/harness/${TAG}.json`;
const PORT = 8099;
const WARMUP = +(argv.warmup ?? 8);

const broker = await Aedes.createBroker();
const httpSrv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const p = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.glb': 'model/gltf-binary', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
const wss = new WebSocketServer({ server: httpSrv, path: '/mqtt' });
wss.on('connection', (s) => { broker.handle(createWebSocketStream(s)); });
await new Promise((r) => httpSrv.listen(PORT, r));

const ARGS = ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
  '--disable-features=CalculateNativeWinOcclusion', '--window-size=320,180', '--mute-audio', '--autoplay-policy=no-user-gesture-required'];
const browsers = [];
async function launchOne() { const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ARGS }); browsers.push(b); return b; }
const browser = await launchOne();
const errs = [];

async function newPage(tag) {
  const page = await browser.newPage();
  await page.setViewport({ width: 240, height: 135 });
  page.on('pageerror', (e) => errs.push(tag + ': ' + String(e).slice(0, 160)));

  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__nbNet && window.__game, { timeout: 120000 });
  await page.evaluate(() => { try { window.__game.renderer.render = () => {}; } catch (e) {} });
  return page;
}

const host = await newPage('host');
await new Promise((r) => setTimeout(r, 2500));
await host.evaluate(() => { [...document.querySelectorAll('button')].filter((b) => /CLAIM/i.test(b.textContent)).forEach((b) => b.click()); });
await host.evaluate(() => window.__nbNet.hostCreate());
await host.waitForFunction(() => window.__nbNet.NET.mode === 'host' && window.__nbNet.NET.room, { timeout: 40000 });
const CODE = await host.evaluate(() => window.__nbNet.NET.room);

// client pages join the real way (booted in parallel: one CPU core here)
const clients = [];
const boot = async (i) => {
  const p = await newPage('c' + i);
  await p.evaluate((n, code) => {
    document.getElementById('nick').value = 'C' + n;
    window.__C = { snaps: 0, bytes: 0, nbytes: 0, rtts: [], pi: 0 };
    setInterval(() => {
      const c = window.__nbNet.NET.hostConn; if (!c || c.__inst) return; c.__inst = 1;
      c.on('data', (m) => {
        if (!m) return;
        if (m.t === 's') { window.__C.snaps++; if (window.__C.nbytes < 4) { try { window.__C.bytes += JSON.stringify(m).length; window.__C.nbytes++; } catch (e) {} } }
        else if (m.t === 'po') { const r = performance.now() - (window.__C.pi || 0); if (r > 0 && r < 60000) window.__C.rtts.push(Math.round(r)); }
      });
    }, 400);
    setInterval(() => { try { window.__nbNet.NET.hostConn && window.__nbNet.NET.hostConn.send({ t: 'pi' }); window.__C.pi = performance.now(); } catch (e) {} }, 2000);
    window.__nbNet.joinRoom(code);
  }, i + 1, CODE);
  return p;
};
const pending = [];
for (let i = 0; i < NCLIENT; i++) { pending.push(boot(i)); await new Promise((r) => setTimeout(r, 1500)); }
for (const p of await Promise.all(pending)) clients.push(p);
// wait for connections
const t0 = Date.now();
while (Date.now() - t0 < 90000) {
  const n = await host.evaluate(() => window.__nbNet.NET.conns.size);
  if (n >= NCLIENT) break;
  await new Promise((r) => setTimeout(r, 1000));
}
await host.bringToFront();
const connsInfo = await host.evaluate(() => {
  const out = { direct: 0, relay: 0, total: 0 };
  for (const c of window.__nbNet.NET.conns.values()) { out.total++; if (c.relay) out.relay++; else out.direct++; }
  return out;
});

await host.evaluate(() => document.getElementById('play').click());
await host.waitForFunction(() => window.__nbNet.NET.started === true, { timeout: 20000 }).catch(() => {});
if (argv.wave) { await host.evaluate((w) => { try { window.__game.skipToWave(+w); } catch (e) {} }, argv.wave); await new Promise((r) => setTimeout(r, 3000)); }
if (argv.extra) { await host.evaluate((n) => { for (let i = 0; i < +n; i++) { try { window.__game.spawnEnemy(['grunt', 'drone', 'skirmisher', 'charger'][i % 4]); } catch (e) {} } }, argv.extra); await new Promise((r) => setTimeout(r, 1500)); }
await host.evaluate(() => {
  window.__perf = { frames: 0, rows: [], last: performance.now(), t0: performance.now() };
  (function tick() { requestAnimationFrame(tick); const p = window.__perf; p.frames++; const n = performance.now(); if (n - p.last >= 1000) { p.rows.push([Math.round((n - p.t0) / 1000), p.frames, +window.__game.state.time.toFixed(2)]); p.frames = 0; p.last = n; } })();
});

await new Promise((r) => setTimeout(r, WARMUP * 1000));
const samples = [];
let prev = await Promise.all(clients.map((p) => p.evaluate(() => ({ snaps: __C.snaps, bytes: __C.bytes, rtt: __C.rtts.length }))));
for (let s = 0; s < SECONDS; s++) {
  await new Promise((r) => setTimeout(r, 1000));
  const cur = await Promise.all(clients.map((p) => p.evaluate(() => ({ snaps: __C.snaps, bytes: __C.bytes, nb: __C.nbytes, rtt: __C.rtts.length, rtts: __C.rtts, via: __nbNet.NET.via, mode: __nbNet.NET.mode }))));
  const rows = cur.map((c, i) => ({ snaps: c.snaps - prev[i].snaps, bytes: c.nb ? Math.round(c.bytes / c.nb) : 0, rtt: c.rtts.slice(prev[i].rtt), via: c.via }));
  prev = cur;
  const perf = await host.evaluate(() => { const p = window.__perf; const out = p.rows.slice(); p.rows.length = 0; const st = window.__game.state; st.hp = st.maxHp = 1e9; st.alive = true; st.down = false; const ci = { direct: 0, relay: 0 }; for (const c of window.__nbNet.NET.conns.values()) { if (c.relay) ci.relay++; else ci.direct++; } return { rows: out, conns: window.__nbNet.NET.conns.size, wave: st.wave, enemies: window.__game.enemies.length, sim: +st.time.toFixed(2), ci }; });
  const allRtt = rows.flatMap((r) => r.rtt).sort((a, b) => a - b);
  const totSnaps = rows.reduce((a, r) => a + r.snaps, 0);
  const totBytes = rows.reduce((a, r) => a + r.bytes, 0);
  samples.push({
    s: s + 1, hostFrames: perf.rows.map((r) => r[1]), sim: perf.sim, enemies: perf.enemies, conns: perf.conns, direct: perf.ci.direct, relay: perf.ci.relay,
    snapPerClient: +(totSnaps / Math.max(1, rows.length)).toFixed(1),
    snapBytesAvg: totSnaps ? Math.round(totBytes / rows.length) : 0,
    rttMed: allRtt.length ? allRtt[Math.floor(allRtt.length / 2)] : null,
    rttMax: allRtt.length ? allRtt[allRtt.length - 1] : null,
    vias: [...new Set(rows.map((r) => r.via))].join(','),
  });
}
const med = (a) => { const b = a.filter((x) => x != null).sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };
const summary = {
  tag: TAG, clients: NCLIENT, seconds: SECONDS, code: CODE,
  connected: connsInfo.total, direct: connsInfo.direct, relay: connsInfo.relay,
  framesPerSecMed: med(samples.flatMap((s) => s.hostFrames)),
  snapPerClientMed: med(samples.map((s) => s.snapPerClient)),
  snapBytesAvg: med(samples.map((s) => s.snapBytesAvg)),
  rttMed: med(samples.map((s) => s.rttMed)),
  rttMaxOfMax: Math.max(0, ...samples.map((s) => s.rttMax || 0)),
  enemiesMed: med(samples.map((s) => s.enemies)),
  errors: errs.slice(0, 6),
};
console.log('SUMMARY ' + JSON.stringify(summary));
fs.writeFileSync(OUT, JSON.stringify({ summary, samples }, null, 1));
for (const b of browsers) { try { await b.close(); } catch (e) {} }
httpSrv.close(); broker.close(); process.exit(0);
