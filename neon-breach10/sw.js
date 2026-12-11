const CACHE = 'neon-breach10-v340';
const FILES = ['./', 'index.html', 'game.js', 'ui10.js', 'shell.js', 'loadout.js', 'native.js', 'nbhome.js', 'killfeed.js', 'skins.js', 'crosshair.js', 'camview.js', 'chars.js', 'scoreboard.js', 'career.js', 'mastery.js', 'duel.js', 'perf.js', 'arena.js', 'login.js', 'link.js', 'rules.js', 'kit.js', 'edit.js', 'board.js', 'announcer.js', 'clean.js', 'assets/kay_knight.glb', 'assets/kay_rogue.glb', 'assets/kay_mage.glb', 'assets/kay_barbarian.glb', 'assets/KAYKIT-LICENSE.txt', 'models/RobotExpressive.glb', 'ASSETS.md', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'models/RobotExpressive.glb', 'lib/three.module.js', 'lib/three.core.js', 'lib/GLTFLoader.js', 'lib/SkeletonUtils.js', 'lib/BufferGeometryUtils.js', 'lib/peerjs.min.js', 'lib/qrgen.js', 'lib/jsqr.js', 'lib/mqttlite.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map((f) => c.add(f).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k.startsWith('neon-breach10')).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  const u = new URL(r.url);
  const fresh = r.mode === 'navigate' || /\.(html|js|webmanifest)$/.test(u.pathname) || u.pathname.endsWith('/');
  const put = (res) => { if (res && res.ok) { const cp = res.clone(); caches.open(CACHE).then((c) => c.put(r, cp)); } return res; };
  if (fresh) {
    e.respondWith(fetch(r).then(put).catch(() => caches.match(r, { ignoreSearch: true })));
    return;
  }
  e.respondWith(caches.match(r, { ignoreSearch: true }).then((hit) => { const net = fetch(r).then(put).catch(() => hit); return hit || net; }));
});
