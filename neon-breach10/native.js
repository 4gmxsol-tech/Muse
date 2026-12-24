// v12e103: native-app feel + friends-first party dock
(function () {
  const $ = (id) => document.getElementById(id);
  const st = document.createElement('style');
  st.textContent = `
html,body{overscroll-behavior:none;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none}
body{user-select:none;-webkit-user-select:none}
input,textarea{user-select:text;-webkit-user-select:text}
canvas{touch-action:none}
#nbSplash{position:fixed;inset:0;z-index:99;background:radial-gradient(ellipse at 50% 40%,#2a1838,#07050c 70%);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;transition:opacity .6s ease;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
#nbSplash.out{opacity:0;pointer-events:none}
#nbSplash h1{margin:0;font-size:clamp(34px,8vw,72px);letter-spacing:.14em;font-weight:900;color:#ff9a5a;text-shadow:0 0 28px rgba(255,120,60,.55),0 0 80px rgba(255,60,160,.3)}
#nbSplash h1 b{color:#7ce8ff;text-shadow:0 0 28px rgba(80,200,255,.6)}
#nbSplash .bar{width:min(320px,60vw);height:4px;border-radius:4px;background:rgba(255,255,255,.12);overflow:hidden}
#nbSplash .bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#ff8a3d,#ff3fb4);animation:nbload 1.6s ease-out forwards}
#nbSplash small{letter-spacing:.3em;font-size:11px;color:#a89cc0}
@keyframes nbload{to{width:100%}}
#nbParty{position:fixed;left:max(14px,env(safe-area-inset-left));top:max(14px,env(safe-area-inset-top));z-index:9;display:none;align-items:center;gap:10px;padding:10px 14px;border-radius:16px;background:linear-gradient(180deg,rgba(40,30,60,.9),rgba(18,14,30,.92));border:1px solid rgba(124,232,255,.35);box-shadow:0 8px 30px rgba(0,0,0,.5),0 0 18px rgba(80,200,255,.18);color:#fff;font:600 13px system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
body.menuopen #nbParty{display:flex}
#nbParty button{font:inherit;color:#1a0f08;background:linear-gradient(180deg,#ffb25a,#ff7a2a);border:0;border-radius:11px;padding:10px 14px;min-height:44px;font-weight:800;letter-spacing:.04em;cursor:pointer;box-shadow:0 3px 0 #a84a10}
#nbParty button:active{transform:translateY(2px);box-shadow:0 1px 0 #a84a10}
#nbParty .sec{background:linear-gradient(180deg,#3a4a6a,#26324c);color:#e8f4ff;box-shadow:0 3px 0 #141c2e}
#nbParty .code{font-size:22px;letter-spacing:.25em;color:#ffb25a;font-weight:900}
#nbParty .lbl{display:flex;flex-direction:column;gap:2px;line-height:1.1}
#nbParty .lbl small{font-weight:600;color:#9db2d0;letter-spacing:.12em;font-size:10px;text-transform:uppercase}
#nbParty .dots{display:flex;gap:4px}#nbParty .dots i{width:12px;height:12px;border-radius:50%;background:#40ff80;box-shadow:0 0 8px #40ff80}
@media (max-height:480px){#nbParty{padding:4px 8px;gap:6px;transform:scale(.7);transform-origin:0 0;top:max(4px,env(safe-area-inset-top));left:max(4px,env(safe-area-inset-left))}}
@media (max-width:1100px){#nbParty .lbl:nth-of-type(2){display:none}}
@media (display-mode:standalone),(display-mode:fullscreen){body{padding:0}}
`;
  document.head.appendChild(st);
  const sp = document.createElement('div'); sp.id = 'nbSplash';
  sp.innerHTML = '<h1>NEON <b>BREACH</b></h1><div class="bar"><i></i></div><small>LOADING</small>';
  document.body.appendChild(sp);
  const hide = () => { sp.classList.add('out'); setTimeout(() => sp.remove(), 700); };
  window.addEventListener('load', () => setTimeout(hide, 1700));
  setTimeout(hide, 5000);
  document.addEventListener('contextmenu', (e) => { if (!/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault(); });

  const pd = document.createElement('div'); pd.id = 'nbParty';
  document.body.appendChild(pd);
  const render = () => {
    const code = ($('roomCode') && $('roomCode').textContent.trim()) || '';
    const n = $('plist') ? $('plist').children.length : 0;
    if (!code) {
      pd.innerHTML = '<div class="lbl"><small>Co-op</small><span>Play with friends</span></div><button type="button" id="nbHost">CREATE PARTY</button>';
      $('nbHost').onclick = () => {
        const nk = $('nick'); if (nk && !nk.value.trim()) nk.value = 'Player' + Math.floor(Math.random() * 90 + 10);
        $('mpHost').click();
      };
    } else {
      pd.innerHTML = '<div class="lbl"><small>Party code</small><span class="code">' + code + '</span></div><div class="lbl"><small>Players</small><span class="dots">' + '<i></i>'.repeat(Math.max(1, Math.min(n || 1, 8))) + '</span></div><button type="button" id="nbInv">INVITE</button><button type="button" class="sec" id="nbJoin">JOIN</button>';
      $('nbInv').onclick = async () => {
        const link = ($('roomLink') && $('roomLink').value) || location.href;
        try { if (navigator.share) await navigator.share({ title: 'Neon Breach co-op', text: 'Join my Neon Breach party, code ' + code, url: link }); else { await navigator.clipboard.writeText(link); $('nbInv').textContent = 'COPIED'; setTimeout(() => { if ($('nbInv')) $('nbInv').textContent = 'INVITE'; }, 1500); } } catch (e) {}
      };
      $('nbJoin').onclick = () => { const c = prompt('Friend party code'); if (c && $('roomIn')) { $('roomIn').value = c.trim().toUpperCase(); $('mpJoin').click(); } };
    }
  };
  render();
  ['roomCode', 'plist'].forEach((id) => { const e = $(id); if (e) new MutationObserver(render).observe(e, { childList: true, subtree: true, characterData: true }); });

  // keep screen awake during play
  let wl = null;
  const lock = async () => { try { if (navigator.wakeLock && document.visibilityState === 'visible') wl = await navigator.wakeLock.request('screen'); } catch (e) {} };
  document.addEventListener('visibilitychange', lock);
  const pb = $('play'); if (pb) pb.addEventListener('click', lock);
})();

// v12e239: the party sheet. One tap from the home screen puts the room code, the QR, the join link
// and the player list on one screen, instead of making the host read a code out of the co-op panel.
(function () {
  const $ = (id) => document.getElementById(id);
  const st = document.createElement('style');
  st.textContent = `
#nbSheet{position:fixed;inset:0;z-index:30;display:none;flex-direction:column;align-items:center;gap:10px;padding:max(16px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));background:linear-gradient(180deg,rgba(8,5,16,.98),rgba(14,8,26,.99));color:#fff;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;overflow-y:auto;-webkit-overflow-scrolling:touch}
#nbSheet.on{display:flex}
#nbSheet h2{margin:2px 0 0;font-size:19px;letter-spacing:.14em;font-weight:900;color:#7ce8ff}
#nbSheet .x{position:absolute;top:max(10px,env(safe-area-inset-top));right:12px;width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:rgba(10,8,18,.7);color:#fff;font:400 24px/1 system-ui;cursor:pointer}
#nbSheet .code{font:900 40px/1 system-ui;letter-spacing:.22em;color:#ffb25a;margin:2px 0 0}
#nbSheet .sub{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#9db2d0;font-weight:700}
#nbSheet canvas{background:#fff;border-radius:10px;padding:8px;width:200px;height:200px;image-rendering:pixelated}
#nbSheet .row{display:flex;gap:8px;width:100%;max-width:420px}
#nbSheet .row input{flex:1 1 auto;min-width:0;font:600 12px system-ui;padding:10px;border-radius:10px;border:1px solid rgba(124,232,255,.3);background:rgba(255,255,255,.06);color:#dff2ff}
#nbSheet button.act{flex:0 0 auto;font:800 12px system-ui;letter-spacing:.08em;color:#1a0f08;background:linear-gradient(180deg,#ffb25a,#ff7a2a);border:0;border-radius:11px;padding:10px 14px;min-height:44px;box-shadow:0 3px 0 #a84a10;cursor:pointer}
#nbSheet button.act.sec{background:linear-gradient(180deg,#3a4a6a,#26324c);color:#e8f4ff;box-shadow:0 3px 0 #141c2e}
#nbSheet .players{width:100%;max-width:420px;display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:2px}
#nbSheet .players b{font:700 12px system-ui;padding:7px 10px;border-radius:10px;background:rgba(124,232,255,.12);border:1px solid rgba(124,232,255,.28);color:#dff2ff;max-width:46vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#nbSheet .players b.host{background:rgba(255,178,90,.16);border-color:rgba(255,178,90,.4);color:#ffd9a0}
#nbSheet .players{flex-direction:column;align-items:stretch;gap:5px}
#nbSheet .pl{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.05);border:1px solid rgba(124,232,255,.18)}
#nbSheet .pl .nm{font:700 13px system-ui;color:#e8f4ff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#nbSheet .pl .rt{font:700 11px system-ui;color:#8fb8d0;margin-left:auto;margin-right:8px;font-variant-numeric:tabular-nums}
#nbSheet .pl .rt.low{color:#ff9a8a}
#nbSheet .pl .rt.ping{color:#a9d8ff;min-width:52px;text-align:right}
#nbSheet .pl .bd{flex:0 0 auto;font:800 10px system-ui;letter-spacing:.1em;padding:3px 7px;border-radius:7px;background:rgba(124,232,255,.14);color:#9fe8ff;border:1px solid rgba(124,232,255,.3)}
#nbSheet .pl .bd.host{background:rgba(255,178,90,.18);color:#ffd9a0;border-color:rgba(255,178,90,.42)}
#nbSheet .pl .bd.relay{background:rgba(255,178,90,.12);color:#ffc98a;border-color:rgba(255,178,90,.3)}
#nbSheet .pl .bd.you{background:rgba(125,255,176,.14);color:#a9ffcb;border-color:rgba(125,255,176,.35)}
#nbSheet .pl .bd.bad{background:rgba(255,90,70,.18);color:#ffb3a6;border-color:rgba(255,90,70,.5)}
#nbSheet .hint{font:600 12px system-ui;color:#9db2d0;text-align:center;max-width:420px;line-height:1.35}
#nbSheet .stat{font:600 12px system-ui;color:#9db2d0;text-align:center;max-width:420px;min-height:16px}
#nbSheet .start{width:100%;max-width:420px;font:900 15px system-ui;letter-spacing:.1em;color:#0b1a0f;background:linear-gradient(180deg,#7dffb0,#35d97a);border:0;border-radius:14px;padding:14px;min-height:54px;box-shadow:0 4px 0 #1c7a44;cursor:pointer}
#nbSheet .start[disabled]{opacity:.45;box-shadow:none}
#nbSheet .join{display:flex;gap:8px;width:100%;max-width:420px}
#nbSheet .join input{flex:1 1 auto;min-width:0;font:800 16px system-ui;letter-spacing:.2em;text-transform:uppercase;padding:12px;border-radius:10px;border:1px solid rgba(124,232,255,.3);background:rgba(255,255,255,.06);color:#fff}
`;
  document.head.appendChild(st);

  const sh = document.createElement('div');
  sh.id = 'nbSheet';
  sh.innerHTML = '<button class="x" type="button" id="nbShut">&times;</button><h2>YOUR PARTY</h2>' +
    '<div class="sub">Room code</div><div class="code" id="nbShCode">----</div>' +
    '<div class="hint" id="nbShHint">Send this link to your friends. Each one shows up below when they are in.</div>' +
    // v12e280: say on the sheet itself what a join costs on each path, so nobody reads a slow relay
    // join as a broken button.
    '<div class="hint" style="margin-top:4px;color:#9aa8c4">Same Wi-Fi joins in a few seconds. Different networks go through the relay: allow 20-40 seconds, and the join panel shows each path as it is tried.</div>' +
    '<canvas id="nbShQr" width="200" height="200"></canvas>' +
    '<div class="row"><input id="nbShLink" readonly><button class="act" type="button" id="nbShCopy">COPY</button><button class="act sec" type="button" id="nbShShare">SHARE</button></div>' +
    '<div class="sub">Players</div><div class="players" id="nbShPlayers"></div>' +
    '<div class="stat" id="nbShStat"></div>' +
    '<button class="start" type="button" id="nbShStart">START GAME</button>' +
    '<div class="sub" style="margin-top:6px">Or join someone else</div>' +
    '<div class="join"><input id="nbShJoin" maxlength="5" placeholder="CODE"><button class="act" type="button" id="nbShGo">JOIN</button></div>';
  document.body.appendChild(sh);

  let qrText = '';
  const drawQr = async (text) => {
    const cv = $('nbShQr'); if (!cv || !text || text === qrText) return;
    try {
      if (!window.qrcode) await new Promise((res, rej) => { const el = document.createElement('script'); el.src = 'lib/qrgen.js'; el.onload = res; el.onerror = rej; document.head.appendChild(el); });
      const q = window.qrcode(0, 'M'); q.addData(text); q.make();
      const n = q.getModuleCount(), px = Math.max(2, Math.floor(200 / (n + 8))), sz = (n + 8) * px;
      cv.width = cv.height = sz; const x = cv.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, sz, sz); x.fillStyle = '#000';
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect((c + 4) * px, (r + 4) * px, px, px);
      cv.style.display = 'block'; qrText = text;
    } catch (e) { cv.style.display = 'none'; }
  };

  const net = () => (window.__nbNet && window.__nbNet.NET) || null;
  const code = () => ($('roomCode') && $('roomCode').textContent.trim()) || (net() && net().room) || '';
  const link = () => ($('roomLink') && $('roomLink').value) || '';

  const render = () => {
    if (!sh.classList.contains('on')) return;
    const c = code();
    $('nbShCode').textContent = c || '----';
    const l = link();
    if (l) { $('nbShLink').value = l; drawQr(l); }
    const n = net();
    const host = n ? n.mode === 'host' : true;
    // Each player with the state that actually matters before a game: are they in, are they on the
    // direct link or the relay, and has anything arrived from them lately. A name alone cannot tell
    // a host whether the tenth phone is really connected.
    const esc = (t) => String(t || '').replace(/[<>&]/g, '');
    const row = (name, badge, cls, rate, rtt) => '<div class="pl"><span class="nm">' + esc(name) + '</span>' + (rtt != null ? '<span class="rt ping' + (rtt > 700 ? ' low' : '') + '">' + rtt + ' ms</span>' : '') + (rate != null ? '<span class="rt' + (rate < 8 ? ' low' : '') + '">' + rate + '/s</span>' : '') + (badge ? '<span class="bd ' + (cls || '') + '">' + esc(badge) + '</span>' : '') + '</div>';
    let html = '', here = 0, nRelay = 0, nDirect = 0, nSilent = 0;
    if (!n || (!n.room && !code())) {
      html = '<div class="pl"><span class="nm">No room yet</span></div>';
    } else if (n.mode === 'host') {
      here = 1; html += row(n.name || 'You', 'HOST', 'host');
      for (const [pid, pl2] of n.players) {
        const cn = n.conns.get(pid);
        const quiet = cn ? Math.round((performance.now() - (cn.__seen || 0)) / 1000) : -1;
        here++;
        if (cn && cn.relay) nRelay++; else if (cn) nDirect++;
        if (quiet > 4) { nSilent++; html += row(pl2.name, 'NO DATA ' + quiet + 's', 'bad', cn ? (cn.__rate || 0) : null, null); }
        else html += row(pl2.name, cn ? (cn.relay ? 'RELAY' : 'DIRECT') : 'JOINING', cn ? (cn.relay ? 'relay' : '') : 'relay', cn ? (cn.__rate || 0) : null, cn && cn.__rtt != null ? cn.__rtt : null);
      }
      if (here === 1) html += '<div class="pl"><span class="nm">Waiting for the first player to join</span></div>';
    } else {
      const ps = [...n.players.values()].sort((a, b) => a.pid - b.pid);
      for (const pl2 of ps) html += row(pl2.name + (pl2.pid === 0 ? ' (host)' : ''), pl2.pid === 0 ? 'HOST' : '', 'host');
      here = ps.length + 1;
      html += row(n.name || 'You', 'YOU' + (n.via ? ' · ' + String(n.via).toUpperCase() : ''), 'you');
    }
    $('nbShPlayers').innerHTML = html;
    const bits = [here + ' here'];
    if (nDirect) bits.push(nDirect + ' direct');
    if (nRelay) bits.push(nRelay + ' relay');
    if (nSilent) bits.push(nSilent + ' silent');
    $('nbShStat').textContent = bits.join(' · ') + (nSilent ? ' - check those players before you start' : '');
    const st2 = $('nbShStart');
    st2.style.display = host ? 'block' : 'none';
    st2.disabled = here < 1;
    st2.textContent = 'START GAME' + (here ? ' (' + here + ')' : '');
  };

  const open = () => { sh.classList.add('on'); render(); };
  const shut = () => { sh.classList.remove('on'); };
  $('nbShut').onclick = shut;
  $('nbShCopy').onclick = async () => {
    const l = link(); if (!l) return;
    try { await navigator.clipboard.writeText(l); } catch (e) { const i = $('nbShLink'); i.select(); try { document.execCommand('copy'); } catch (x) {} }
    $('nbShCopy').textContent = 'COPIED'; setTimeout(() => { $('nbShCopy').textContent = 'COPY'; }, 1500);
  };
  $('nbShShare').onclick = async () => {
    const l = link(); if (!l) return;
    const c = code();
    try { if (navigator.share) await navigator.share({ title: 'Neon Breach', text: 'Join my Neon Breach party, code ' + c, url: l }); else { await navigator.clipboard.writeText(l); $('nbShShare').textContent = 'COPIED'; setTimeout(() => { $('nbShShare').textContent = 'SHARE'; }, 1500); } } catch (e) {}
  };
  $('nbShStart').onclick = () => { const p = $('play'); if (p) { shut(); p.click(); } };
  $('nbShGo').onclick = () => {
    const v = ($('nbShJoin').value || '').trim().toUpperCase(); if (v.length < 4) return;
    const ri = $('roomIn'); if (ri) ri.value = v;
    const nj = $('mpJoin'); if (nj) nj.click();
    $('nbShStat').textContent = 'Joining room ' + v + '...';
    setTimeout(render, 800);
  };

  // One tap from the home screen. The home screen is re-rendered by nbhome, so the handler is
  // delegated from the document: a click on PLAY WITH FRIENDS makes the room if there is not one
  // yet and opens the sheet. It stops the old handler, which opened the co-op panel instead.
  const ensureRoom = () => {
    const n = net(); if (!n) return;
    if (n.mode === 'host' || n.room) return;
    const nk = $('nick'); if (nk && !nk.value.trim()) nk.value = 'Player' + Math.floor(Math.random() * 90 + 10);
    try { window.__nbNet.hostCreate(); } catch (e) {}
  };
  document.addEventListener('click', (e) => {
    const t = e.target && e.target.closest ? e.target.closest('#nbhParty') : null;
    if (!t) return;
    e.preventDefault(); e.stopPropagation();
    ensureRoom(); open(); setTimeout(render, 700); setTimeout(render, 2500);
  }, true);

  // A guest who opened an invite link lands in the room on its own; show them the same sheet.
  if (new URLSearchParams(location.search).get('room')) setTimeout(() => { open(); setTimeout(render, 1200); }, 2500);

  setInterval(render, 700);
  window.__nbSheetOpen = open;
})();
