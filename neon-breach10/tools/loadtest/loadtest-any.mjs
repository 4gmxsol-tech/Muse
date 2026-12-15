// Load test for the Neon Breach host: N real MQTT protocol clients against a headless host.
// Usage: node loadtest.mjs --clients 10 --seconds 40 --tag before --render 0 --wave 8 --extra 20 --idle 0 --diag 0
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer, createWebSocketStream } from 'ws';
import { Aedes } from 'aedes';
import mqtt from 'mqtt';
import puppeteer from 'puppeteer-core';

const argv = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => { if (v.startsWith('--')) a.push([v.slice(2), arr[i + 1]]); return a; }, []));
const NCLIENT = +(argv.clients ?? 10);
const SECONDS = +(argv.seconds ?? 40);
const TAG = argv.tag || 'run';
const RENDER = argv.render === '1';
const DIAG = argv.diag === '1';
const IDLE = argv.idle === '1';
const ROOT = argv.root || '/tmp/load/neon-breach10';
const OUT = argv.out || `/home/sandbox/harness/${TAG}.json`;
const HTTP_PORT = 8099;
const IS_LIVE = true;
const WARMUP = +(argv.warmup ?? 12);

const LOCAL = argv.local === '1';
const LIVE = argv.live || (LOCAL ? 'http://127.0.0.1:8099/' : 'https://4gmxsol-tech.github.io/Muse/neon-breach10/');
const PUB = ['wss://broker.emqx.io:8084/mqtt', 'wss://test.mosquitto.org:8081/', 'wss://broker.hivemq.com:8884/mqtt'];
// --brokers picks which relay servers the protocol clients connect to, so the shipped
// configuration (private relay first) can be measured as well as the public fallback:
//   public (default) = the three free brokers, i.e. a phone that cannot reach our relay
//   all              = our relay plus the free brokers, i.e. a phone that reaches all four
//   private          = our relay only
const PRIV_URL = 'wss://pa5e1acf.aka.eu-central-1.emqxsl.com:8084/mqtt';
const PRIV_OPT = { username: 'neonbreach', password: 'kFtwCLfiilrnzxjU1E7QV0CEg_xacwus' };
const BSEL = argv.brokers || 'public';
const CONN = BSEL === 'all' ? [PRIV_URL, ...PUB] : BSEL === 'private' ? [PRIV_URL] : PUB;
const bopt = (u) => (u === PRIV_URL ? PRIV_OPT : {});
const broker = null;
const httpSrv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const p = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.glb': 'model/gltf-binary', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});


if (LOCAL) await new Promise((r) => httpSrv.listen(HTTP_PORT, r));
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--window-size=480,270', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage();
await page.setViewport({ width: 480, height: 270 });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 300)));
await page.goto(LIVE + '?cb=' + Math.random().toString(36).slice(2), { waitUntil: 'load' });
await page.waitForFunction(() => window.__nbNet && window.__game, { timeout: 60000 });
await new Promise((r) => setTimeout(r, 3000));
await page.evaluate(() => { [...document.querySelectorAll('button')].filter((b) => /CLAIM/i.test(b.textContent)).forEach((b) => b.click()); });

if (DIAG) await page.evaluate(() => {
  const z = () => ({ inMs: 0, inN: 0, sendMs: 0, sendN: 0, strMs: 0, strN: 0, strBytes: 0 });
  window.__T = z();
  window.__Tz = z;
  const d = Object.getOwnPropertyDescriptor(WebSocket.prototype, 'onmessage');
  Object.defineProperty(WebSocket.prototype, 'onmessage', {
    configurable: true, get() { return d.get.call(this); },
    set(f) { const self = this; d.set.call(this, function (ev) { const t0 = performance.now(); try { f.call(self, ev); } finally { const dt = performance.now() - t0; window.__T.inMs += dt; window.__T.inN++; } }); },
  });
  const os = WebSocket.prototype.send;
  WebSocket.prototype.send = function (x) { const t0 = performance.now(); const r = os.call(this, x); window.__T.sendMs += performance.now() - t0; window.__T.sendN++; return r; };
  const js = JSON.stringify;
  JSON.stringify = function (...a) { const t0 = performance.now(); const r = js.apply(this, a); const dt = performance.now() - t0; if (r && r.length > 300) { window.__T.strMs += dt; window.__T.strN++; window.__T.strBytes += r.length; } return r; };
});

await page.evaluate(() => window.__nbNet.hostCreate());
await page.waitForFunction(() => window.__nbNet.NET.mode === 'host' && window.__nbNet.NET.room, { timeout: 30000 });
const CODE = await page.evaluate(() => window.__nbNet.NET.room);

// ---------- protocol clients ----------
const clients = [];
function mkClient(i) {
  const cid = 'lt' + i + Math.random().toString(36).slice(2, 6);
  const topic = `nb7/${CODE}/c/${cid}`;
  const c = { i, cid, snaps: 0, snapBytes: 0, snapMax: 0, pongs: 0, rtts: [], wel: false, enemies: 0, err: null };
  const conns = CONN.map((u) => mqtt.connect(u, { ...bopt(u), clientId: cid + '-' + Math.random().toString(36).slice(2, 5), protocolVersion: 4, clean: true, keepalive: 30, reconnectPeriod: 4000, connectTimeout: 15000 }));
  const mc = conns[0];
  c.mc = mc; c.conns = conns;
  const send = (m) => { try { mc.publish(`nb7/${CODE}/h`, JSON.stringify({ c: cid, m }), { qos: 0 }); } catch (e) {} };
  c.send = send;
  for (const cx of conns) cx.on('connect', () => { try { cx.subscribe([topic, `nb7/${CODE}/b`], { qos: 0 }); } catch (e) {} });
  mc.on('connect', () => {
    send({ t: 'hi', name: 'LT' + i, cls: 'assault', col: 0x66ccff, tk: 'lttk' + i + TAG });
    c.hiT = setInterval(() => { if (!c.wel) send({ t: 'hi', name: 'LT' + i, cls: 'assault', col: 0x66ccff, tk: 'lttk' + i + TAG }); }, 1500);
    if (!IDLE) c.posT = setInterval(() => {
      const a = (i / 10) * 6.28 + Date.now() / 4000;
      send({ t: 'p', x: +(Math.cos(a) * 6).toFixed(2), y: 1.7, z: +(Math.sin(a) * 6 + 12).toFixed(2), yaw: +(a % 6.28).toFixed(2), pitch: 0, hp: 100, al: 1, mv: 1, cur: 'rifle', dr: 0 });
    }, 50);
    c.pingT = setInterval(() => { c.pingSent = Date.now(); send({ t: 'ping' }); }, 2000);
  });
  for (const cx of conns) cx.on('message', (t, payload) => {
    const n = payload.length;
    let m; try { m = JSON.parse(payload.toString()); } catch (e) { return; }
    if (!m) return;
    if (m.t === 'wel') { c.wel = true; clearInterval(c.hiT); }
    else if (m.t === 'pong') { c.pongs++; if (c.pingSent) c.rtts.push(Date.now() - c.pingSent); }
    else if (m.t === 's') { c.snaps++; if (m.sq) { if (m.sq > (c.lastSq || 0)) { c.lastSq = m.sq; c.uniq = (c.uniq || 0) + 1; } } else c.uniq = (c.uniq || 0) + 1; c.snapBytes += n; if (n > c.snapMax) c.snapMax = n; c.enemies = (m.en || []).length; c.snapObj = { en: (m.en || []).length, bo: (m.bo || []).length, pk: (m.pk || []).length, dp: (m.dp || []).length, pl: (m.pl || []).length }; }
  });
  for (const cx of conns) cx.on('error', (e) => { c.err = String(e).slice(0, 120); });
  clients.push(c);
  return c;
}
for (let i = 0; i < NCLIENT; i++) { mkClient(i + 1); await new Promise((r) => setTimeout(r, 300)); }
const t0 = Date.now();
while (Date.now() - t0 < 45000 && clients.some((c) => !c.wel)) await new Promise((r) => setTimeout(r, 250));
const welcomed = clients.filter((c) => c.wel).length;

if (argv.nostart !== '1') {
  await page.evaluate(() => document.getElementById('play').click());
  await page.waitForFunction(() => window.__nbNet.NET.started === true, { timeout: 20000 }).catch(() => {});
}
if (!RENDER) await page.evaluate(() => { try { window.__game.renderer.render = () => {}; } catch (e) {} });
if (argv.tiny === '1') await page.evaluate(() => { try { const g = window.__game; g.renderer.setPixelRatio(1); g.renderer.setSize(8, 8); g.renderer.render = () => {}; if (window.BLOOM) window.BLOOM.on = false; } catch (e) {} });
if (argv.clearconns === '1') await page.evaluate(() => { window.__nbNet.NET.conns.clear(); });
if (argv.nosend === '1') await page.evaluate(() => { for (const c of window.__nbNet.NET.conns.values()) c.send = () => {}; });
if (argv.wave) { await page.evaluate((w) => { try { window.__game.skipToWave(+w); } catch (e) {} }, argv.wave); await new Promise((r) => setTimeout(r, 3000)); }
if (argv.extra) { await page.evaluate((n) => { for (let i = 0; i < +n; i++) { try { window.__game.spawnEnemy(['grunt', 'drone', 'skirmisher', 'charger'][i % 4]); } catch (e) {} } }, argv.extra); await new Promise((r) => setTimeout(r, 1500)); }
const stubTxt = await page.evaluate(() => String(window.__game.renderer.render).slice(0, 30));
if (argv.frame === '1') await page.evaluate(() => {
  window.__F = [];
  const oraf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => oraf((t) => { if (cb.name === 'frame') { const t0 = performance.now(); cb(t); window.__F.push([Math.round(t), +(performance.now() - t0).toFixed(2)]); } else cb(t); });
});
if (argv.trace === '1') await page.evaluate(() => {
  window.__TR = { busy: [], gap: [], lastEnd: 0 };
  const oraf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => oraf((t) => {
    const t0 = performance.now(); cb(t); const t1 = performance.now();
    const TR = window.__TR; if (TR.busy.length < 4000) { TR.busy.push(t1 - t0); if (TR.lastEnd) TR.gap.push(t0 - TR.lastEnd); TR.lastEnd = t1; }
  });
});
await page.evaluate(() => {
  window.__perf = { frames: 0, rows: [], last: performance.now(), t0: performance.now() };
  (function tick() { requestAnimationFrame(tick); const p = window.__perf; p.frames++; const n = performance.now(); if (n - p.last >= 1000) { p.rows.push([Math.round((n - p.t0) / 1000), p.frames, +window.__game.state.time.toFixed(2), window.__game.state.wave, window.__game.enemies.length, window.__nbNet.NET.conns.size]); p.frames = 0; p.last = n; } })();
});

await new Promise((r) => setTimeout(r, WARMUP * 1000));
let cpu = null;
if (argv.cpu === '1') {
  const cdp = await page.createCDPSession();
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
  await cdp.send('Profiler.start');
  await new Promise((r) => setTimeout(r, 10000));
  const { profile } = await cdp.send('Profiler.stop');
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const self = new Map();
  let total = 0;
  for (let i = 0; i < profile.samples.length; i++) {
    const n = byId.get(profile.samples[i]); if (!n) continue;
    const dt = (profile.timeDeltas[i] || 0) / 1000; total += dt;
    const f = n.callFrame;
    const key = (f.functionName || '(anon)') + ' @' + (f.url || '').split('/').pop() + ':' + (f.lineNumber + 1);
    self.set(key, (self.get(key) || 0) + dt);
  }
  cpu = { totalMs: Math.round(total), top: [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, v]) => [k, Math.round(v)]) };
}
// --killsocket N: at N seconds into the run, kill client 1's connection to the first broker it
// joined (our relay when --brokers all). That is the mid-session relay death a real guest hit.
const KILLAT = +(argv.killsocket || 0);
if (KILLAT) setTimeout(() => { try { clients[0].conns[0].end(true); } catch (e) {} console.log('KILLED client1 broker0 at ' + KILLAT + 's'); }, KILLAT * 1000);
const samples = [];
let prev = clients.map((c) => ({ snaps: c.snaps, uniq: c.uniq || 0, bytes: c.snapBytes, pongs: c.pongs, rtt: c.rtts.length }));
for (let s = 0; s < SECONDS; s++) {
  await new Promise((r) => setTimeout(r, 1000));
  const cur = clients.map((c) => ({ snaps: c.snaps, uniq: c.uniq || 0, bytes: c.snapBytes, pongs: c.pongs, rtt: c.rtts.length }));
  const rows = clients.map((c, i) => ({ uniq: cur[i].uniq - prev[i].uniq, snaps: cur[i].snaps - prev[i].snaps, bytes: cur[i].bytes - prev[i].bytes, pongs: cur[i].pongs - prev[i].pongs, rtt: c.rtts.slice(prev[i].rtt).filter((x) => x > 0) }));
  prev = cur;
  const perf = await page.evaluate(() => {
    const p = window.__perf; const out = p.rows.slice(); p.rows.length = 0;
    const st = window.__game.state; st.hp = st.maxHp = 1e9; st.alive = true; st.down = false;
    const T = window.__T; const t = T ? { ...T } : null; if (T) window.__T = window.__Tz();
    return { rows: out, conns: window.__nbNet.NET.conns.size, players: window.__nbNet.NET.players.size, wave: st.wave, enemies: window.__game.enemies.length, phase: st.phase, sim: +st.time.toFixed(2), t };
  });
  const allRtt = rows.flatMap((r) => r.rtt).sort((a, b) => a - b);
  const totSnaps = rows.reduce((a, r) => a + r.snaps, 0);
  const totBytes = rows.reduce((a, r) => a + r.bytes, 0);
  samples.push({
    s: s + 1,
    hostFrames: perf.rows.map((r) => r[1]),
    hostSimSec: perf.sim,
    wave: perf.wave, enemies: perf.enemies, conns: perf.conns, players: perf.players, phase: perf.phase,
    snapPerClient: +(totSnaps / Math.max(1, clients.length)).toFixed(1),
    uniqPerClient: +(rows.reduce((a, r) => a + r.uniq, 0) / Math.max(1, clients.length)).toFixed(1),
    snapBytesAvg: totSnaps ? Math.round(totBytes / totSnaps) : 0,
    outBytesPerSec: totBytes,
    perClientUniq: rows.map((r) => +(+r.uniq).toFixed(1)),
    rttMed: allRtt.length ? allRtt[Math.floor(allRtt.length / 2)] : null,
    rttMax: allRtt.length ? allRtt[allRtt.length - 1] : null,
    rttN: allRtt.length,
    diag: perf.t ? { inMs: Math.round(perf.t.inMs), inN: perf.t.inN, sendMs: Math.round(perf.t.sendMs), sendN: perf.t.sendN, strMs: Math.round(perf.t.strMs), strN: perf.t.strN, strKB: Math.round(perf.t.strBytes / 1024) } : null,
  });
}

const perf = await page.evaluate(() => ({ frames: window.__perf.frames, conns: window.__nbNet.NET.conns.size, players: window.__nbNet.NET.players.size, sim: window.__game.state.time, wave: window.__game.state.wave, enemies: window.__game.enemies.length }));
const med = (a) => { const b = a.filter((x) => x != null).sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };
const summary = {
  tag: TAG, clients: NCLIENT, welcomed, seconds: SECONDS, render: RENDER, idle: IDLE, code: CODE, renderFn: stubTxt,
  framesPerSecMed: med(samples.flatMap((s) => s.hostFrames)),
  snapPerClientMed: med(samples.map((s) => s.snapPerClient)),
  uniqPerClientMed: med(samples.map((s) => s.uniqPerClient)),
  snapBytesAvg: med(samples.map((s) => s.snapBytesAvg)),
  outKBps: med(samples.map((s) => Math.round(s.outBytesPerSec / 1024))),
  rttMed: med(samples.map((s) => s.rttMed)),
  rttMaxOfMax: Math.max(0, ...samples.map((s) => s.rttMax || 0)),
  enemiesMed: med(samples.map((s) => s.enemies)),
  simRate: samples.length > 2 ? +(((samples[samples.length - 1].hostSimSec - samples[1].hostSimSec) / (samples.length - 2)) || 0).toFixed(2) : null,
  waveEnd: perf.wave, cpu,
  frameStats: await page.evaluate(() => { const F = window.__F; if (!F || !F.length) return null; const d = F.map((x) => x[1]).sort((a, b) => a - b); const q = (p) => +d[Math.floor(d.length * p)].toFixed(2); const gaps = F.slice(1).map((x, i) => x[0] - F[i][0]).sort((a, b) => a - b); return { n: F.length, durMed: q(0.5), durP90: q(0.9), durMax: +d[d.length - 1].toFixed(1), gapMed: gaps[Math.floor(gaps.length / 2)], gapP90: gaps[Math.floor(gaps.length * 0.9)] }; }),
  trace: await page.evaluate(() => { const TR = window.__TR; if (!TR) return null; const q = (a, p) => { const b = a.slice().sort((x, y) => x - y); return b.length ? +b[Math.floor(b.length * p)].toFixed(1) : null; }; return { n: TR.busy.length, busyMed: q(TR.busy, 0.5), busyP90: q(TR.busy, 0.9), gapMed: q(TR.gap, 0.5), gapP90: q(TR.gap, 0.9) }; }),
  errors: pageErrors.slice(0, 5),
  clientErrs: clients.filter((c) => c.err).map((c) => c.err).slice(0, 3),
};
try { const w = await page.evaluate(() => { const e = document.getElementById('nbHostWarn'); return e && e.style.display !== 'none' ? e.textContent : '(none)'; }); console.log('HOSTWARN ' + w); } catch (e) {}
console.log('PERCLIENT uniq ' + clients.map((c, i) => 'c' + (i + 1) + '=' + (c.uniq || 0)).join(' '));
if (KILLAT) console.log('PERCLIENT uniq/sec by second ' + JSON.stringify(samples.map((x) => (x.perClientUniq || []).map((v) => +(+v).toFixed(1)))));
console.log('SUMMARY ' + JSON.stringify(summary));
fs.writeFileSync(OUT, JSON.stringify({ summary, samples, snapObj: clients[0] && clients[0].snapObj }, null, 1));

for (const c of clients) { clearInterval(c.hiT); clearInterval(c.posT); clearInterval(c.pingT); for (const cx of (c.conns || [])) { try { cx.end(true); } catch (e) {} } }
await browser.close();
process.exit(0);
