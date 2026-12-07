// v12e104: console-style home screen
(function () {
  const $ = (id) => document.getElementById(id);
  const menu = $('menu'); if (!menu) return;
  const css = document.createElement('style');
  css.textContent = `
#nbHome{position:fixed;inset:0;z-index:9;display:none;color:#fff;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:linear-gradient(90deg,rgba(6,4,12,.92) 0%,rgba(10,6,20,.7) 45%,rgba(10,6,20,.25) 100%),radial-gradient(ellipse at 80% 20%,rgba(255,60,160,.18),transparent 60%);padding:max(18px,env(safe-area-inset-top)) max(26px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(26px,env(safe-area-inset-left));box-sizing:border-box;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);grid-template-rows:1fr auto;gap:18px 34px}
body.nbh #nbHome{display:grid}
body.nbh #menu .card,body.nbh #shellNav{display:none!important}
body.nbh #nbParty{display:none!important}
body.nbh #menu{background:transparent!important;backdrop-filter:none!important}
#nbHome .hero{display:flex;flex-direction:column;justify-content:center;gap:14px;padding-top:70px;min-height:0}
#nbHome .ttl{margin:0;font-size:clamp(40px,7.2vw,96px);line-height:.92;font-weight:900;letter-spacing:.06em;color:#ff9a5a;text-shadow:0 0 30px rgba(255,120,60,.5),0 0 90px rgba(255,60,160,.25)}
#nbHome .ttl b{display:block;color:#7ce8ff;text-shadow:0 0 30px rgba(80,200,255,.55)}
#nbHome .sub{letter-spacing:.38em;font-size:11px;color:#b3a6cc;font-weight:700}
#nbHome .stats{font-size:12px;color:#8fb8ff;letter-spacing:.12em;font-weight:700}
#nbHome .cta{display:flex;gap:12px;flex-wrap:wrap;margin-top:6px}
#nbHome .play{font:900 clamp(20px,3.4vw,30px) system-ui,sans-serif;letter-spacing:.16em;color:#1a0f08;background:linear-gradient(180deg,#ffb25a,#ff7a2a);border:0;border-radius:16px;padding:18px clamp(34px,6vw,70px);min-height:60px;cursor:pointer;box-shadow:0 6px 0 #a8501a,0 14px 40px rgba(255,120,50,.45);animation:nbpulse 2.4s ease-in-out infinite}
#nbHome .play:active{transform:translateY(5px);box-shadow:0 1px 0 #a8501a}
#nbHome .party{font:800 15px system-ui,sans-serif;letter-spacing:.12em;color:#e8f4ff;background:linear-gradient(180deg,#2c4a6e,#1b2f4a);border:1px solid rgba(124,232,255,.45);border-radius:16px;padding:0 24px;min-height:60px;cursor:pointer;box-shadow:0 5px 0 #0e1a2c,0 0 22px rgba(80,200,255,.2)}
#nbHome .party:active{transform:translateY(4px);box-shadow:0 1px 0 #0e1a2c}
@keyframes nbpulse{50%{box-shadow:0 6px 0 #a8501a,0 14px 56px rgba(255,140,60,.75)}}
#nbHome .sel{display:flex;flex-direction:column;justify-content:center;gap:12px;padding-top:70px;min-height:0}
#nbHome .sc{display:flex;align-items:center;gap:10px;background:linear-gradient(180deg,rgba(40,30,62,.82),rgba(18,14,32,.86));border:1px solid rgba(255,255,255,.12);border-radius:18px;padding:12px 14px;box-shadow:0 8px 28px rgba(0,0,0,.4)}
#nbHome .sc .th{width:84px;height:56px;border-radius:12px;flex:0 0 auto;background:#333;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)}
#nbHome .sc .ic{width:56px;height:56px;border-radius:12px;display:grid;place-items:center;font-size:26px;background:rgba(255,138,61,.16);flex:0 0 auto}
#nbHome .sc .tx{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
#nbHome .sc .tx small{font-size:10px;letter-spacing:.2em;color:#9a8fb8;font-weight:800;text-transform:uppercase}
#nbHome .sc .tx b{font-size:clamp(16px,2.2vw,22px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#nbHome .sc button{width:46px;height:46px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.07);color:#fff;font-size:20px;cursor:pointer;flex:0 0 auto}
#nbHome .sc button:active{background:rgba(255,138,61,.35);transform:scale(.94)}
#nbHome .dock{grid-column:1/-1;align-self:end;display:flex;gap:12px;justify-content:center}
#nbHome .dock button{flex:1;max-width:210px;display:flex;flex-direction:column;align-items:center;gap:4px;min-height:64px;padding:8px 6px;font:800 11px system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#d9ceef;background:linear-gradient(180deg,rgba(40,30,62,.8),rgba(18,14,32,.9));border:1px solid rgba(255,255,255,.14);border-radius:16px;cursor:pointer}
#nbHome .dock button:active{transform:scale(.95);border-color:#ff8a3d}
#nbHome .dock .sv{font-size:22px}
#nbBack{position:fixed;right:max(70px,env(safe-area-inset-right));top:max(12px,env(safe-area-inset-top));z-index:10;display:none;font:800 13px system-ui,sans-serif;letter-spacing:.12em;color:#fff;background:rgba(18,14,32,.92);border:1px solid rgba(255,138,61,.6);border-radius:12px;padding:0 16px;min-height:44px;cursor:pointer}
body.menuopen:not(.nbh).nbleg #nbBack{display:block}
@media (max-width:760px),(max-aspect-ratio:1/1){#nbHome{grid-template-columns:1fr;grid-template-rows:auto auto 1fr auto;overflow:auto;gap:12px}#nbHome .hero,#nbHome .sel{padding-top:60px;gap:10px}#nbHome .sel{padding-top:0}#nbHome .ttl{font-size:clamp(36px,13vw,64px)}}
@media (max-height:480px) and (min-aspect-ratio:1/1){#nbHome{gap:8px 24px}#nbHome .hero,#nbHome .sel{padding-top:34px;gap:8px}#nbHome .ttl{font-size:clamp(30px,8vh,48px)}#nbHome .sub,#nbHome .stats{display:none}#nbHome .play{padding:10px 36px;min-height:48px;font-size:18px}#nbHome .party{min-height:48px}#nbHome .sc{padding:6px 10px}#nbHome .sc .th,#nbHome .sc .ic{width:46px;height:36px}#nbHome .dock button{min-height:44px;padding:4px}#nbHome .dock .sv{font-size:16px}}
`;
  document.head.appendChild(css);
  const SV = (p) => '<svg class="sv" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  const I = {
    load: SV('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'),
    guide: SV('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    set: SV('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>'),
    coop: SV('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>')
  };
  const h = document.createElement('div'); h.id = 'nbHome';
  h.innerHTML = '<div class="hero"><div class="sub">3D WAVE SHOOTER</div><h1 class="ttl">NEON<b>BREACH</b></h1><div class="stats" id="nbhStats"></div><div id="nbLvl"></div><div class="cta"><button class="play" id="nbhPlay" type="button">PLAY</button><button class="party" id="nbhParty" type="button">PLAY WITH FRIENDS</button></div></div>' +
    '<div class="sel"><div class="sc" id="nbhMode"><div class="ic">' + SV('<path d="M5 21V4h12l-2 4 2 4H5"/>') + '</div><div class="tx"><small>Mode</small><b></b></div><button type="button" data-d="-1">&#8249;</button><button type="button" data-d="1">&#8250;</button></div>' +
    '<div class="sc" id="nbhMap"><div class="th"></div><div class="tx"><small>Arena</small><b></b></div><button type="button" data-d="-1">&#8249;</button><button type="button" data-d="1">&#8250;</button></div>' +
    '<div class="sc" id="nbhDiff"><div class="ic">' + SV('<path d="M12 3c3 4 5 6 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>') + '</div><div class="tx"><small>Difficulty</small><b></b></div><button type="button" data-d="-1">&#8249;</button><button type="button" data-d="1">&#8250;</button></div></div>' +
    '<div class="dock">' + [['load', 'Loadout'], ['coop', 'Co-op'], ['guide', 'Guide'], ['set', 'Settings']].map((t) => '<button type="button" data-tab="' + t[0] + '">' + I[t[0]] + '<span>' + t[1] + '</span></button>').join('') + '</div>';
  document.body.appendChild(h);
  const back = document.createElement('button'); back.id = 'nbBack'; back.type = 'button'; back.textContent = '\u2039 HOME'; document.body.appendChild(back);

  const rowsOf = () => ({ m: [...document.querySelectorAll('#modeRow .chip')], a: [...document.querySelectorAll('#mapRow .mapc')], d: [...document.querySelectorAll('#diffRow .chip')] });
  const activeIdx = (arr) => Math.max(0, arr.findIndex((e) => e.classList.contains('on')));
  const txt = (e) => (e.querySelector('b') ? e.querySelector('b').textContent : (e.dataset.mo || e.dataset.d || e.textContent)).trim();
  const modeName = (e) => (e.querySelector('.t') ? e.querySelector('.t').textContent : e.textContent).trim();
  window.__nbLvlRefresh = () => { const el = h.querySelector('#nbLvl'); if (!el || !window.__nbLevel) return; const v = window.__nbLevel(); el.innerHTML = 'LV ' + v.l + '<span class="bar"><i style="width:' + Math.round(v.r / v.n * 100) + '%"></i></span><small>' + v.r + ' / ' + v.n + ' XP</small>'; };
  const refresh = () => { window.__nbLvlRefresh();
    const r = rowsOf(); if (!r.m.length) return;
    const m = r.m[activeIdx(r.m)], a = r.a[activeIdx(r.a)], d = r.d[activeIdx(r.d)];
    h.querySelector('#nbhMode b').textContent = modeName(m);
    h.querySelector('#nbhMap b').textContent = txt(a);
    const i = a.querySelector('i'); if (i) h.querySelector('#nbhMap .th').style.background = i.style.background || getComputedStyle(i).background;
    h.querySelector('#nbhDiff b').textContent = d ? (d.dataset.d || '').toUpperCase() : '';
    const ms = $('mStats'); h.querySelector('#nbhStats').textContent = ms ? ms.textContent.trim() : '';
    const code = ($('roomCode') && $('roomCode').textContent.trim()) || '';
    h.querySelector('#nbhParty').textContent = code ? 'PARTY ' + code : 'PLAY WITH FRIENDS';
  };
  const cyc = (key) => (e) => { const b = e.target.closest('button[data-d]'); if (!b) return; const arr = rowsOf()[key]; if (!arr.length) return; const n = (activeIdx(arr) + Number(b.dataset.d) + arr.length) % arr.length; arr[n].click(); setTimeout(refresh, 30); };
  h.querySelector('#nbhMode').addEventListener('click', cyc('m'));
  h.querySelector('#nbhMap').addEventListener('click', cyc('a'));
  h.querySelector('#nbhDiff').addEventListener('click', cyc('d'));
  h.querySelector('#nbhPlay').addEventListener('click', () => $('play').click());
  const openTab = (t) => { document.body.classList.remove('nbh'); document.body.classList.add('nbleg'); if (window.__setTab) window.__setTab(t); };
  h.querySelector('#nbhParty').addEventListener('click', () => { const nk = $('nick'); if (nk && !nk.value.trim()) nk.value = 'Player' + Math.floor(Math.random() * 90 + 10); if (!($('roomCode') && $('roomCode').textContent.trim())) $('mpHost').click(); openTab('coop'); });
  h.querySelector('.dock').addEventListener('click', (e) => { const b = e.target.closest('button[data-tab]'); if (b) openTab(b.dataset.tab); });
  back.addEventListener('click', () => { document.body.classList.remove('nbleg'); sync(true); });
  const shown = () => menu.style.display !== 'none' && getComputedStyle(menu).display !== 'none';
  let wasOpen = false;
  const sync = (force) => {
    const open = shown();
    if (open && (!wasOpen || force)) { document.body.classList.remove('nbleg'); document.body.classList.add('nbh'); refresh(); }
    if (!open) { document.body.classList.remove('nbh', 'nbleg'); }
    wasOpen = open;
  };
  new MutationObserver(() => sync(false)).observe(menu, { attributes: true, attributeFilter: ['style', 'class'] });
  ['roomCode', 'mStats'].forEach((id) => { const e = $(id); if (e) new MutationObserver(refresh).observe(e, { childList: true, subtree: true, characterData: true }); });
  setTimeout(() => sync(true), 300); setTimeout(() => sync(false), 2200);
  if (new URLSearchParams(location.search).get('room')) setTimeout(() => { document.body.classList.remove('nbh'); document.body.classList.add('nbleg'); }, 400);
})();
