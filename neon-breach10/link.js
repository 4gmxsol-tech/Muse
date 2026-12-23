// v12e123: simple "Play with friends": Bluetooth, Hotspot or Internet. Bluetooth and Hotspot use the Android app's native link (no internet needed).
(function () {
  const N = () => window.__nbNet, NB = () => window.NBLink;
  const $ = (id) => document.getElementById(id);
  const css = document.createElement('style');
  css.textContent = '#nbFr{position:fixed;inset:0;z-index:41;display:none;place-items:center;background:rgba(6,4,12,.86);font-family:system-ui,sans-serif;color:#fff;padding:max(10px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));box-sizing:border-box}#nbFr.on{display:grid}#nbFr .bx{width:min(640px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:16px;border-radius:20px;background:linear-gradient(180deg,rgba(44,32,70,.98),rgba(18,14,32,.98));border:1px solid rgba(124,232,255,.4)}#nbFr h2{margin:0 0 12px;font:900 20px system-ui;letter-spacing:.14em;color:#7ce8ff;text-align:center}#nbFr .g{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}#nbFr .b{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:84px;padding:10px;border-radius:16px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.07);color:#fff;font:900 15px system-ui;letter-spacing:.1em;cursor:pointer;text-transform:uppercase;text-align:center}#nbFr .b small{font:600 11px system-ui;letter-spacing:.02em;color:#c9bfe2;text-transform:none}#nbFr .b:active{transform:scale(.97)}#nbFr .b.p{background:linear-gradient(180deg,#ffb25a,#ff8a3d);color:#1a0d00;border:0}#nbFr .b .i{font-size:26px;line-height:1}#nbFr .st{margin:12px 0 0;text-align:center;font:700 13px system-ui;color:#d9ceef;min-height:18px}#nbFr .big{margin:10px 0;text-align:center;font:900 34px system-ui;letter-spacing:.2em;color:#ffd23f}#nbFr input{width:100%;box-sizing:border-box;min-height:48px;border-radius:14px;border:1px solid rgba(255,255,255,.25);background:rgba(0,0,0,.35);color:#fff;font:800 22px system-ui;letter-spacing:.2em;text-align:center;text-transform:uppercase;margin:6px 0}#nbFr .x{margin-top:12px;display:flex;gap:10px;justify-content:center}#nbFr .x .b{min-height:48px;flex:1;max-width:200px}';
  document.head.appendChild(css);
  const el = document.createElement('div'); el.id = 'nbFr'; document.body.appendChild(el);
  const map = new Map(); let tick = null, view = null;
  const say = (t) => { const s = el.querySelector('.st'); if (s) s.textContent = t; };
  const stopTick = () => { clearInterval(tick); tick = null; };
  const close = () => { stopTick(); el.classList.remove('on'); };
  const page = (title, body, back) => { stopTick(); el.innerHTML = '<div class="bx"><h2>' + title + '</h2>' + body + '<div class="st"></div><div class="x">' + (back ? '<button class="b" data-a="back">BACK</button>' : '') + '<button class="b" data-a="close">CLOSE</button></div></div>'; el.classList.add('on'); };
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b) { if (e.target === el) close(); return; } const a = b.dataset.a; if (a === 'close') close(); else if (a === 'back') root(); else if (act[a]) act[a](b.dataset); });
  const root = () => { view = 'root'; page('PLAY WITH FRIENDS', '<p style="margin:0 0 10px;font:600 12px/1.45 system-ui;color:#9ae0ff">Same Wi-Fi or a hotspot joins in seconds. Internet play goes through the relay: allow 20-40 seconds to get in, and expect the other player to move a little behind.</p><div class="g"><button class="b" data-a="kind" data-k="bt"><svg class="i" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7l10 10-5 5V2l5 5L7 17"/></svg>Bluetooth</button><button class="b" data-a="kind" data-k="wifi"><svg class="i" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/></svg>Hotspot</button><button class="b" data-a="kind" data-k="net"><svg class="i" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>Internet</button><button class="b" data-a="board"><svg class="i" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M6 4h12v4a6 6 0 0 1-12 0V4z"/><path d="M6 6H3v2a3 3 0 0 0 3 3M18 6h3v2a3 3 0 0 1-3 3"/></svg>Leaderboard</button></div>', false); };
  const hasNative = () => !!NB();
  const info = () => { try { return JSON.parse(NB().info()); } catch (e) { return {}; } };
  const kindName = { bt: 'BLUETOOTH', wifi: 'HOTSPOT', net: 'INTERNET' };
  const act = {
    kind(d) {
      const k = d.k;
      if (k !== 'net' && !hasNative()) { page(kindName[k], '<div class="st" style="font-size:15px">Works in the Neon Breach Android app. In the browser use Internet.</div>', true); return; }
      page(kindName[k], '<div class="g"><button class="b p" data-a="host" data-k="' + k + '">Host</button><button class="b p" data-a="join" data-k="' + k + '">Join</button></div>', true);
    },
    host(d) { hostFlow(d.k); },
    join(d) { joinFlow(d.k); },
    sel(d) { doJoin(d.k, d.t, d.l); },
    board() { page('FRIENDS LEADERBOARD', '<div style="max-height:56vh;overflow:auto">' + (window.__nbBoardHtml ? window.__nbBoardHtml() : '') + '</div>', true); },
    share() { const v = $('roomLink') && $('roomLink').value; if (!v) return; if (navigator.share) navigator.share({ text: 'Join my Neon Breach game: ' + v }).catch(() => {}); else { try { navigator.clipboard.writeText(v); say('Link copied'); } catch (e) {} } },
    qr() { const v = $('roomLink') && $('roomLink').value; if (!v) { say('Room link not ready yet, wait a moment'); return; } page('SCAN TO JOIN', '<div style="display:grid;place-items:center;padding:12px;background:#fff;border-radius:16px;width:fit-content;margin:4px auto"><canvas id="nbQrCv"></canvas></div><div style="text-align:center;font:800 20px system-ui;letter-spacing:.2em;color:#ffd23f">' + (($('roomCode') || {}).textContent || '') + '</div>', true); say('Friend scans this with their phone camera'); (async () => { try { if (!window.qrcode) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'lib/qrgen.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); const q = window.qrcode(0, 'L'); q.addData(v); q.make(); const n = q.getModuleCount(), cv = el.querySelector('#nbQrCv'); if (!cv) return; const px = Math.max(2, Math.floor(300 / (n + 8))), sz = (n + 8) * px; cv.width = cv.height = sz; const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, sz, sz); x.fillStyle = '#140a24'; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect((c + 4) * px, (r + 4) * px, px, px); cv.style.width = 'min(240px,60vw)'; cv.style.height = cv.style.width; cv.style.imageRendering = 'pixelated'; } catch (e) { say('QR unavailable, use Share link'); } })(); },
    pairs() { NB().btSettings(); },
    go(d) { const v = el.querySelector('input').value.trim(); if (d.k === 'net') { $('roomIn').value = v.toUpperCase(); const n = $('nick'); if (n && !n.value.trim()) n.value = 'Player' + Math.floor(Math.random() * 90 + 10); say('Joining...'); $('mpJoin').click(); watchJoin(); } else doJoin('wifi', v || info().gw, 'WIFI'); }
  };
  function needNick() { const n = $('nick'); if (n && !n.value.trim()) n.value = 'Player' + Math.floor(Math.random() * 90 + 10); }
  function ensureFriendsMode() { const on = document.querySelector('#modeRow .chip.on[data-mo]'); const m = on && on.dataset.mo; if (m === 'pvp' || m === 'teams') return; const c = document.querySelector('#modeRow .chip[data-mo="pvp"]'); if (c) c.click(); }
  async function btReady() {
    const i = info(); if (!i.bt) { say('This device has no Bluetooth'); return false; }
    if (!i.btPerm) { NB().askBt(); say('Allow Bluetooth access'); for (let n = 0; n < 40; n++) { await new Promise((r) => setTimeout(r, 500)); if (info().btPerm) break; } if (!info().btPerm) { say('Bluetooth permission needed'); return false; } }
    if (!info().btOn) { NB().btOn(); say('Turn Bluetooth on'); for (let n = 0; n < 40; n++) { await new Promise((r) => setTimeout(r, 500)); if (info().btOn) break; } if (!info().btOn) { say('Bluetooth is off'); return false; } }
    return true;
  }
  function roster() { const n = N() && N().NET; return n ? 1 + (n.conns ? n.conns.size : 0) : 1; }
  async function hostFlow(k) {
    if (window.__pendingMap) { try { sessionStorage.setItem('nbfrhost', k); } catch (e) {} location.href = location.pathname; return; }
    needNick(); ensureFriendsMode();
    if (k === 'net') {
      page('INTERNET HOST', '<div class="big" id="nbFrCode">...</div><div class="g"><button class="b" data-a="share">Share link</button><button class="b" data-a="qr">Show QR</button></div>', true);
      say('Making room...'); if (!(N().NET.mode === 'host')) $('mpHost').click();
      tick = setInterval(() => { const n = N().NET; const c = el.querySelector('#nbFrCode'); if (c && n.mode === 'host' && n.room) { c.textContent = n.room; say('Players: ' + roster() + '. Press CLOSE, then PLAY to start.'); } }, 600); return;
    }
    if (k === 'bt' && !(await btReady())) return;
    const n = N(); n.audioInit(); n.NET.name = n.myName();
    if (n.NET.mode !== 'host') { n.NET.mode = 'host'; n.NET.room = n.genCode(); n.NET.pid = 0; n.NET.lan = 1; n.lobbyShow(); n.netUi(); }
    NB().listen(k === 'bt' ? 'bt' : 'tcp'); if (k === 'bt') NB().discoverable();
    const ip = (info().ips || []).join('  ');
    page(kindName[k] + ' HOST', k === 'bt' ? '<div class="big" style="font-size:22px">Waiting for friends</div>' : '<div class="big" style="font-size:24px">' + (ip || 'Turn on hotspot') + '</div>', true);
    say(k === 'bt' ? 'Friends tap your phone name in Join. Players: 1' : 'Friends connect to your hotspot, then press Join. Players: 1');
    tick = setInterval(() => { say('Players: ' + roster() + '. Press CLOSE, then PLAY to start.'); }, 800);
  }
  async function joinFlow(k) {
    needNick();
    if (k === 'net') { page('INTERNET JOIN', '<input maxlength="5" placeholder="CODE" autocomplete="off"><div class="g"><button class="b p" data-a="go" data-k="net">Join</button></div>', true); return; }
    if (k === 'wifi') { const g = info().gw || ''; page('HOTSPOT JOIN', '<input value="' + g + '" placeholder="Host IP" style="font-size:18px;letter-spacing:.06em" inputmode="decimal"><div class="g"><button class="b p" data-a="go" data-k="wifi">Join</button></div>', true); say('Connect to your friend\'s hotspot first'); return; }
    if (!(await btReady())) return;
    const draw = () => { const b = info().bonded || []; const g = b.map((d) => '<button class="b" data-a="sel" data-k="bt" data-t="' + d.a + '" data-l="BT">' + String(d.n).replace(/[<>&"]/g, '') + '</button>').join(''); page('BLUETOOTH JOIN', '<div class="g">' + g + '<button class="b" data-a="pairs"><small>Not listed? Pair first</small>Bluetooth settings</button></div>', true); say(b.length ? 'Tap your friend\'s phone' : 'Pair the phones first'); };
    draw(); let last = ''; tick = setInterval(() => { const s = JSON.stringify((info().bonded || []).map((d) => d.a)); if (s !== last && view !== 'x') { if (last) draw(); last = s; } }, 2000);
  }
  // ---- connections ----
  const mk = (id) => { const c = new (N().RConn)((m) => NB().send(id, JSON.stringify(m))); c.lan = true; map.set(id, c); return c; };
  window.__nbLinkEvt = (id, type, data) => {
    if (id === 0) { if (type === 'error' || type === 'fail') say(type === 'fail' ? 'Could not connect' : 'Could not start (' + data + ')'); return; }
    let c = map.get(id);
    if (type === 'acc') { c = mk(id); N().hostAccept(c); return; }
    if (!c) return;
    if (type === 'data') { let d; try { d = JSON.parse(data); } catch (e) { return; } if (c.cl) { if (d && d.t === 'wel' && !c.done) { c.done = true; N().NET.joining = false; try { sessionStorage.removeItem('nblinkjoin'); } catch (e) {} N().finishOk(c, c.how); close(); } N().clientMsg(d); } else c.emit('data', d); }
    else if (type === 'close') { if (c.open) { c.open = false; c.emit('close'); } map.delete(id); }
  };
  function doJoin(k, target, label) {
    if (!target) { say('Enter the host IP'); return; }
    const n = N(); n.audioInit(); n.NET.name = n.myName(); n.NET.lan = 1; n.NET.room = label; n.NET.joining = true; say('Connecting...');
    try { sessionStorage.setItem('nblinkjoin', JSON.stringify({ k, target, label })); } catch (e) {}
    setTimeout(() => {
      const id = NB().connect(k === 'bt' ? 'bt' : 'tcp', target);
      if (id <= 0) { n.NET.joining = false; try { sessionStorage.removeItem('nblinkjoin'); } catch (e) {} say(k === 'bt' ? 'Could not connect. Is your friend hosting?' : 'Could not connect. Is the host ready and on the same hotspot?'); return; }
      const c = mk(id); c.cl = true; c.how = k === 'bt' ? 'bluetooth' : 'hotspot'; c.on('close', n.onNetClose);
      c.send({ t: 'hi', name: n.NET.name, cls: n.settings.cls, col: n.colHex(n.settings.col), tk: n.NET.token });
      setTimeout(() => { if (!c.done) { say('No answer from host'); n.NET.joining = false; try { NB().close(id); } catch (e) {} } }, 9000);
    }, 50);
  }
  function watchJoin() { stopTick(); tick = setInterval(() => { const n = N().NET; const s = $('mpStatus'); if (n.mode === 'client') { say('Connected'); setTimeout(close, 700); stopTick(); } else if (s) say(s.textContent.slice(0, 90)); }, 600); }
  // ---- entry points ----
  const wire = () => {
    const p = $('nbhParty'); if (p && !p.__fr) { p.__fr = 1; p.addEventListener('click', (e) => { const n = N(); if (n && n.NET.mode === 'solo' && !n.NET.joining) { e.stopImmediatePropagation(); e.preventDefault(); root(); } }, true); }
    const d = document.querySelector('#nbHome .dock'); if (d && !d.__fr) { d.__fr = 1; d.addEventListener('click', (e) => { const b = e.target.closest('button[data-tab="coop"]'); const n = N(); if (b && n && n.NET.mode === 'solo' && !n.NET.joining) { e.stopImmediatePropagation(); e.preventDefault(); root(); } }, true); }
  };
  setInterval(wire, 600);
  setTimeout(() => { let k = null; try { k = sessionStorage.getItem('nbfrhost'); sessionStorage.removeItem('nbfrhost'); } catch (e) {} if (k && N()) { root(); hostFlow(k); } }, 2400);
  // rejoin after a map-sync reload
  setTimeout(() => { let r = null; try { r = JSON.parse(sessionStorage.getItem('nblinkjoin') || 'null'); sessionStorage.removeItem('nblinkjoin'); } catch (e) {} if (r && NB() && N()) { root(); doJoin(r.k, r.target, r.label); } }, 2200);
})();
