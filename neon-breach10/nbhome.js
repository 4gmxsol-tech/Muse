// v12e104: console-style home screen
(function () {
  const $ = (id) => document.getElementById(id);
  const menu = $('menu'); if (!menu) return;
  const css = document.createElement('style');
  css.textContent = `
#nbHome{position:fixed;inset:0;z-index:9;display:none;color:#fff;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:linear-gradient(90deg,rgba(6,4,12,.92) 0%,rgba(10,6,20,.7) 45%,rgba(10,6,20,.25) 100%),radial-gradient(ellipse at 80% 20%,rgba(255,60,160,.18),transparent 60%);padding:max(18px,env(safe-area-inset-top)) max(26px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(26px,env(safe-area-inset-left));box-sizing:border-box;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);grid-template-rows:minmax(min-content,1fr) auto;gap:18px 34px;overflow-x:hidden;overflow-y:auto;-webkit-overflow-scrolling:touch;align-content:stretch}
body.nbh #nbHome{display:grid}
body.nbh #menu .card,body.nbh #shellNav{display:none!important}
body.nbh #nbParty,body.nbh #pwaBtn{display:none!important}
body.nbh #menu{background:transparent!important;backdrop-filter:none!important}
#nbHome .hero{display:flex;flex-direction:column;justify-content:center;gap:14px;padding-top:70px;min-height:min-content}
#nbHome .ttl{margin:0;font-size:clamp(40px,7.2vw,96px);line-height:.92;font-weight:900;letter-spacing:.06em;color:#ff9a5a;text-shadow:0 0 30px rgba(255,120,60,.5),0 0 90px rgba(255,60,160,.25)}
#nbHome .ttl b{display:block;color:#7ce8ff;text-shadow:0 0 30px rgba(80,200,255,.55)}
#nbHome .sub{letter-spacing:.38em;font-size:11px;color:#b3a6cc;font-weight:700}
#nbHome .stats{font-size:12px;color:#8fb8ff;letter-spacing:.12em;font-weight:700}
#nbHome .cta{display:flex;gap:12px;flex-wrap:wrap;margin-top:6px}
#nbHome .play{font:900 clamp(20px,3.4vw,30px) system-ui,sans-serif;letter-spacing:.16em;color:#1a0f08;background:linear-gradient(180deg,#ffb25a,#ff7a2a);border:0;border-radius:16px;padding:18px clamp(34px,6vw,70px);min-height:60px;cursor:pointer;box-shadow:0 6px 0 #a8501a,0 14px 40px rgba(255,120,50,.45);animation:nbpulse 2.4s ease-in-out infinite}
#nbHome .play:active{transform:translateY(5px);box-shadow:0 1px 0 #a8501a}
#nbRdy{display:none;flex-direction:column;gap:6px;max-width:460px}
body.nbnet #nbRdy{display:flex}
#nbRdy .rw{display:flex;align-items:center;gap:10px;padding:7px 12px;border-radius:12px;background:rgba(18,14,32,.8);border:1px solid rgba(255,255,255,.12);font:700 13px system-ui,sans-serif;letter-spacing:.06em}
#nbRdy .rw i{width:12px;height:12px;border-radius:50%;background:#555;flex:0 0 auto}
#nbRdy .rw.on i{background:#40ff80;box-shadow:0 0 10px #40ff80}
#nbRdy .rw b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#nbRdy .rw em{font-style:normal;font-size:11px;color:#9a8fb8}
#nbRdy .rw.on em{color:#40ff80}
#nbRdy .rw.me{border-color:rgba(255,178,90,.7)}
#nbHome .play.rd{animation:none;background:linear-gradient(180deg,#5aff9a,#1fbf5a);box-shadow:0 6px 0 #0e7a35,0 14px 40px rgba(40,255,120,.35)}
#nbRes{display:none;flex-direction:column;gap:8px;max-width:520px;padding:14px 16px;border-radius:18px;background:linear-gradient(180deg,rgba(40,30,62,.88),rgba(18,14,32,.92));border:1px solid rgba(255,178,90,.5);box-shadow:0 8px 30px rgba(0,0,0,.5)}
body.nbres #nbRes{display:flex}
#nbRes .rt{font:900 clamp(20px,3vw,30px) system-ui,sans-serif;letter-spacing:.12em;color:#ffb25a}
#nbRes .rb{font:600 13px/1.5 system-ui,sans-serif;color:#d9ceef}#nbRes .rb b{color:#fff}
#nbRes .aw{display:flex;gap:6px;flex-wrap:wrap}
#nbRes .aw span{font:800 11px system-ui,sans-serif;letter-spacing:.1em;padding:5px 10px;border-radius:20px;background:rgba(124,232,255,.14);border:1px solid rgba(124,232,255,.5);color:#7ce8ff}
#nbRes .aw span.mvp{background:rgba(255,210,63,.16);border-color:#ffd23f;color:#ffd23f}
body.nbres #nbHome .ttl,body.nbres #nbHome .sub,body.nbres #nbHome .stats,body.nbres #nbDaily,body.nbres #nbLvl{display:none}
#nbHome .party{font:800 15px system-ui,sans-serif;letter-spacing:.12em;color:#e8f4ff;background:linear-gradient(180deg,#2c4a6e,#1b2f4a);border:1px solid rgba(124,232,255,.45);border-radius:16px;padding:0 24px;min-height:60px;cursor:pointer;box-shadow:0 5px 0 #0e1a2c,0 0 22px rgba(80,200,255,.2)}
#nbHome .party:active{transform:translateY(4px);box-shadow:0 1px 0 #0e1a2c}
@keyframes nbpulse{50%{box-shadow:0 6px 0 #a8501a,0 14px 56px rgba(255,140,60,.75)}}
#nbHome .sel{display:flex;flex-direction:column;justify-content:center;gap:12px;padding-top:70px;min-height:min-content}
:is(#nbHome,#nbMore) .sc{display:flex;align-items:center;gap:10px;background:linear-gradient(180deg,rgba(40,30,62,.82),rgba(18,14,32,.86));border:1px solid rgba(255,255,255,.12);border-radius:18px;padding:12px 14px;box-shadow:0 8px 28px rgba(0,0,0,.4)}
:is(#nbHome,#nbMore) .sc .th{width:84px;height:56px;border-radius:12px;flex:0 0 auto;background:#333;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)}
:is(#nbHome,#nbMore) .sc .ic{width:56px;height:56px;border-radius:12px;display:grid;place-items:center;font-size:26px;background:rgba(255,138,61,.16);flex:0 0 auto}
:is(#nbHome,#nbMore) .sc .tx{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
:is(#nbHome,#nbMore) .sc .tx small{font-size:10px;letter-spacing:.2em;color:#9a8fb8;font-weight:800;text-transform:uppercase}
:is(#nbHome,#nbMore) .sc .tx b{font-size:clamp(16px,2.2vw,22px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
:is(#nbHome,#nbMore) .sc button{width:46px;height:46px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.07);color:#fff;font-size:20px;cursor:pointer;flex:0 0 auto}
:is(#nbHome,#nbMore) .sc button:active{background:rgba(255,138,61,.35);transform:scale(.94)}
#nbHome .hero,#nbHome .sel{padding-bottom:4px}#nbHome .dock{grid-column:1/-1;align-self:end;display:flex;gap:12px;justify-content:center;position:sticky;bottom:calc(-1 * max(16px,env(safe-area-inset-bottom)));z-index:3;padding:10px 0 max(6px,env(safe-area-inset-bottom));background:linear-gradient(180deg,rgba(8,5,16,0),rgba(8,5,16,.94) 28%)}
body.nbres #nbHome .cta{order:-1}
body.nbres #nbHome .hero{padding-top:56px}
#nbHome .hero>*{flex:0 0 auto}
#nbHome .dock button{flex:1;max-width:210px;display:flex;flex-direction:column;align-items:center;gap:4px;min-height:64px;padding:8px 6px;font:800 11px system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#d9ceef;background:linear-gradient(180deg,rgba(40,30,62,.8),rgba(18,14,32,.9));border:1px solid rgba(255,255,255,.14);border-radius:16px;cursor:pointer}
#nbHome .dock button:active{transform:scale(.95);border-color:#ff8a3d}
#nbHome .dock .sv{font-size:22px}
#nbBack{position:fixed;right:max(70px,env(safe-area-inset-right));top:max(12px,env(safe-area-inset-top));z-index:10;display:none;font:800 13px system-ui,sans-serif;letter-spacing:.12em;color:#fff;background:rgba(18,14,32,.92);border:1px solid rgba(255,138,61,.6);border-radius:12px;padding:0 16px;min-height:44px;cursor:pointer}
body.menuopen:not(.nbh).nbleg #nbBack{display:block}
@media (max-width:760px),(max-aspect-ratio:1/1){body.nbh #nbHome{display:flex;flex-direction:column;overflow:auto;gap:12px}#nbHome .hero,#nbHome .sel{flex:0 0 auto}#nbHome .dock{margin-top:auto}#nbHome .dock button{min-width:0;padding:6px 4px;font-size:10px;letter-spacing:.08em}#nbHome .hero,#nbHome .sel{padding-top:60px;gap:10px}#nbHome .sel{padding-top:0}#nbHome .ttl{font-size:clamp(36px,13vw,64px)}}
@media (max-height:760px),(max-width:760px){#nbHome .dock{position:fixed;left:0;right:0;bottom:0;margin:0;padding:6px max(8px,env(safe-area-inset-right)) calc(6px + env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));background:linear-gradient(180deg,rgba(8,5,16,0),rgba(8,5,16,.96) 30%);flex-wrap:wrap;gap:6px;z-index:6}#nbHome .dock button{flex:1 1 28%;min-width:0;min-height:46px;padding:5px 3px;font-size:10px;letter-spacing:.04em}body.nbh #nbHome{padding-bottom:calc(148px + env(safe-area-inset-bottom))}}
@media (max-height:760px){#nbHome .sel{gap:7px}#nbHome .sc{padding:7px 12px}#nbHome .sc .th,#nbHome .sc .ic,#nbhXh .pv{width:46px!important;height:46px!important}#nbHome .sc button{width:40px;height:40px}}
@media (max-height:480px) and (min-aspect-ratio:1/1){#nbHome{gap:8px 24px}#nbHome .hero,#nbHome .sel{padding-top:10px;gap:8px}#nbHome .hero{justify-content:flex-start}#nbHome .ttl{font-size:clamp(30px,8vh,48px)}#nbHome .sub,#nbHome .stats{display:none}#nbHome .play{padding:10px 36px;min-height:48px;font-size:18px}#nbHome .party{min-height:48px}#nbHome .sc{padding:6px 10px}#nbHome .sc .th,#nbHome .sc .ic{width:46px;height:36px}#nbHome .dock button{min-height:42px;padding:4px}#nbHome .dock .sv{font-size:16px}#nbHome .dock{flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;gap:6px;-webkit-overflow-scrolling:touch}#nbHome .dock button{flex:0 0 auto;min-width:78px}body.nbh #nbHome{padding-bottom:calc(74px + env(safe-area-inset-bottom))}}
`;
  document.head.appendChild(css);
  const more = document.createElement('style');
  more.textContent = `
#nbMore{position:fixed;inset:0;z-index:12;display:none;flex-direction:column;gap:10px;padding:max(12px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));background:linear-gradient(180deg,rgba(8,5,16,.97),rgba(12,8,22,.99));overflow-y:auto;-webkit-overflow-scrolling:touch;box-sizing:border-box}
body.nbmore #nbMore{display:flex}
#nbMore .hd{display:flex;align-items:center;gap:12px;position:sticky;top:0;background:linear-gradient(180deg,rgba(8,5,16,.99),rgba(8,5,16,.86));padding-bottom:8px;z-index:2}
#nbMore .hd h2{margin:0;font:900 clamp(16px,2.4vw,22px) system-ui,sans-serif;letter-spacing:.16em;color:#ffb25a;flex:1}
#nbMore .hd button{font:800 12px system-ui,sans-serif;letter-spacing:.1em;color:#fff;background:rgba(18,14,32,.92);border:1px solid rgba(255,138,61,.6);border-radius:12px;padding:0 14px;min-height:40px;cursor:pointer}
#nbMore .bd{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;align-content:start}
#nbMore .bd .sc{background:linear-gradient(180deg,rgba(40,30,62,.82),rgba(18,14,32,.86))}
#nbMore .bd .sc{padding:10px 12px;border-radius:14px}
#nbMore .bd .sc .th{width:54px;height:44px;border-radius:10px}
#nbMore .bd .sc .ic{width:44px;height:44px;font-size:21px;border-radius:10px}
#nbMore .bd .sc .tx b{font-size:15px}
#nbMore .bd .sc .tx small{font-size:9px}
#nbMore .bd .sc button{width:38px;height:38px;font-size:16px;border-radius:10px}
body.nbmore #fsBtn{display:none!important}
#nbHome .sel{overflow:hidden!important}
@media (max-width:560px){#nbHome .dock{grid-template-columns:repeat(4,minmax(0,1fr))!important}body.nbh #nbHome{padding-bottom:calc(96px + env(safe-area-inset-bottom))!important}}
@media (max-height:620px){body.nbh #nbHome{grid-template-columns:minmax(0,1fr)!important;grid-template-rows:auto minmax(0,1fr) auto!important;gap:5px!important}#nbHome .hero{padding-top:0!important;min-width:0!important;overflow:visible!important;justify-content:flex-start!important;gap:4px!important}#nbHome .ttl{font-size:clamp(18px,3.6vh,26px)!important;line-height:.9!important}#nbHome .cta{flex-wrap:nowrap!important;gap:5px!important}#nbHome .play,#nbHome .party{min-height:32px!important;font-size:11px!important;padding:3px 10px!important;letter-spacing:.08em!important;box-shadow:none!important}#nbHome .sel{justify-content:flex-start!important;min-width:0!important;gap:4px!important}#nbHome .sc{padding:4px 8px!important}#nbHome .sc .tx b{font-size:12px!important}}
#nbHome .sel > *{flex:0 0 auto!important}
@media (max-width:760px),(max-aspect-ratio:1/1){body.nbh #nbHome{display:grid!important;flex-direction:row!important;grid-template-columns:minmax(0,1fr)!important;grid-template-rows:auto minmax(0,1fr) auto!important;gap:6px!important;overflow:hidden!important;padding-bottom:calc(96px + env(safe-area-inset-bottom))!important}#nbHome .dock button{min-height:40px!important;font-size:9px!important}#nbHome .ttl{font-size:clamp(24px,7vw,34px)!important}#nbHome .stats,#nbLvl{display:none!important}#nbHome .cta{flex-wrap:nowrap!important;gap:6px!important}#nbHome .play{min-height:46px!important;font-size:15px!important;padding:6px 14px!important}#nbHome .party{min-height:46px!important;font-size:9px!important;padding:0 8px!important}#nbHome .hero{padding-top:44px!important;gap:8px!important;justify-content:flex-start!important;min-height:0!important}#nbHome .ttl{font-size:clamp(26px,8vw,40px)!important}#nbDaily{display:none!important}#nbHome .sel{padding-top:0!important;min-height:0!important}}
`;
  document.head.appendChild(more);
  const fit2 = document.createElement('style');
  fit2.textContent = [
    '@media (max-height:620px){',
    'body.nbh #nbHome{grid-template-columns:minmax(0,1fr)!important;grid-template-rows:auto minmax(0,1fr) auto!important;gap:5px!important;overflow:hidden!important;padding-bottom:calc(58px + env(safe-area-inset-bottom))!important}',
    '#nbHome .hero{padding-top:0!important;min-width:0!important;justify-content:flex-start!important;gap:4px!important}',
    '#nbHome .ttl{font-size:clamp(18px,3.6vh,26px)!important;line-height:.9!important}',
    '#nbHome .sub,#nbHome .stats,#nbDaily,#nbLvl{display:none!important}',
    '#nbHome .cta{flex-wrap:nowrap!important;gap:5px!important;flex:0 0 auto!important}',
    '#nbHome .cta>*{height:34px!important;min-height:34px!important;max-height:34px!important;font-size:11px!important;line-height:1!important;padding:0 10px!important;border-radius:10px!important;letter-spacing:.06em!important;box-shadow:none!important}',
    '#nbHome .sel{display:flex!important;flex-direction:column!important;justify-content:flex-start!important;gap:4px!important;min-width:0!important;padding-top:2px!important}',
    '#nbHome .sel>*{height:34px!important;min-height:34px!important;max-height:34px!important;padding:0 8px!important;border-radius:10px!important;overflow:hidden!important;box-shadow:none!important}',
    '#nbHome .sel [class*=th],#nbHome .sel [class*=ic]{width:24px!important;height:24px!important;font-size:11px!important;border-radius:7px!important}',
    '#nbHome .sel button{width:20px!important;height:20px!important;min-width:20px!important;font-size:10px!important}',
    '#nbHome .sel b{font-size:12px!important;line-height:1.15!important}',
    '#nbHome .sel small,#nbHome .sel em,#nbHome .sel i{font-size:7.5px!important;line-height:1!important}',
    '#nbHome .dock{display:grid!important;grid-template-columns:repeat(7,minmax(0,1fr))!important;gap:4px!important;padding:4px max(8px,env(safe-area-inset-right)) calc(4px + env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left))!important}',
    '#nbHome .dock button{min-height:34px!important;padding:2px 1px!important;font-size:8px!important;letter-spacing:.02em!important}',
    '#nbHome .dock .sv{font-size:14px!important}',
    '}',
    '@media (max-width:560px){#nbHome .dock{grid-template-columns:repeat(3,minmax(0,1fr))!important}body.nbh #nbHome{padding-bottom:calc(96px + env(safe-area-inset-bottom))!important}}',
    '@media (max-width:560px){#nbHome .dock button:last-child{grid-column:1/-1}}',
    // v12e262: the dock grows a row on narrow screens (3 buttons per row, then a full-width one),
    // so a hardcoded bottom padding left the Difficulty card underneath it. Pad by the measured height.
    'body.nbh #nbHome{padding-bottom:calc(var(--dockH,96px) + 14px + env(safe-area-inset-bottom))!important}'
  ].join('\n');
  document.head.appendChild(fit2);
  { const setDock = () => { const d = document.querySelector('#nbHome .dock'); if (d) { const hh = Math.round(d.getBoundingClientRect().height); if (hh > 0) document.documentElement.style.setProperty('--dockH', hh + 'px'); } };
    setDock(); setTimeout(setDock, 300); setTimeout(setDock, 900); addEventListener('resize', setDock); addEventListener('orientationchange', () => setTimeout(setDock, 260)); }
  const SV = (p) => '<svg class="sv" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  const I = {
    load: SV('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'),
    guide: SV('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    set: SV('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>'),
    coop: SV('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>')
  };
  const h = document.createElement('div'); h.id = 'nbHome';
  h.innerHTML = '<div class="hero"><div class="sub">3D WAVE SHOOTER</div><h1 class="ttl">NEON<b>BREACH</b></h1><div class="hook" style="margin:7px auto 0;max-width:520px;font:800 13px/1.5 system-ui;letter-spacing:.08em;color:#9ae0ff;text-transform:uppercase;text-shadow:0 0 16px rgba(154,224,255,.45)">New arena: Beacon Point. Stand in the lighthouse sweep and hit 35% harder.</div><div id="nbRes"></div><div class="stats" id="nbhStats"></div><div id="nbLvl"></div><div id="nbDaily"></div><div id="nbRdy"></div><div class="cta"><button class="play" id="nbhPlay" type="button">PLAY</button><button class="party" id="nbhParty" type="button">PLAY WITH FRIENDS</button></div><div class="coopnote" style="margin:10px auto 0;max-width:460px;font:600 11px/1.45 system-ui;letter-spacing:.06em;color:#8f8aa8;text-align:center">Two phones on the same Wi-Fi join in a few seconds. On different networks the join goes through the relay and can take 20-40 seconds. If it cannot connect it says so and drops you into solo.</div></div>' +
    '<div class="sel"><div class="sc" id="nbhMode"><div class="ic">' + SV('<path d="M5 21V4h12l-2 4 2 4H5"/>') + '</div><div class="tx"><small>Mode</small><b></b></div><button type="button" data-d="-1">&#8249;</button><button type="button" data-d="1">&#8250;</button></div>' +
    '<div class="sc" id="nbhMap"><div class="th"></div><div class="tx"><small>Arena</small><b></b></div><button type="button" data-d="-1">&#8249;</button><button type="button" data-d="1">&#8250;</button></div>' +
    '<div class="sc" id="nbhDiff"><div class="ic">' + SV('<path d="M12 3c3 4 5 6 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>') + '</div><div class="tx"><small>Difficulty</small><b></b></div><button type="button" data-d="-1">&#8249;</button><button type="button" data-d="1">&#8250;</button></div></div>' +
    '<div class="dock">' + [['load', 'Loadout'], ['coop', 'Co-op'], ['guide', 'Guide'], ['set', 'Settings']].map((t) => '<button type="button" data-tab="' + t[0] + '">' + I[t[0]] + '<span>' + t[1] + '</span></button>').join('') + '</div>';
  document.body.appendChild(h);
  const moreBox = document.createElement('div'); moreBox.id = 'nbMore';
  moreBox.innerHTML = '<div class="hd"><h2>MORE SETTINGS</h2><button type="button" id="nbMoreClose">CLOSE</button></div><div class="bd" id="nbMoreBody"></div>';
  document.body.appendChild(moreBox);
  const moreBtn = document.createElement('button'); moreBtn.type = 'button'; moreBtn.dataset.tab = 'more';
  moreBtn.innerHTML = SV('<circle cx="6" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18" cy="12" r="2"/>') + '<span>More</span>';
  h.querySelector('.dock').appendChild(moreBtn);
  const moveExtras = () => { const body = moreBox.querySelector('#nbMoreBody'); if (!body) return 0; const keep = ['nbhMode', 'nbhMap', 'nbhDiff']; let n = 0; for (const el of [...h.querySelectorAll('.sel > *')]) { if (keep.indexOf(el.id) > -1) continue; body.appendChild(el); n++; } return n; };
  const back = document.createElement('button'); back.id = 'nbBack'; back.type = 'button'; back.textContent = '\u2039 HOME'; document.body.appendChild(back);


  const NETG = () => (window.__game && window.__game.net) || null;
  let rdy = {}, myReady = false;
  const roster = () => { const n = NETG(); if (!n || n.mode === 'solo') return []; const out = [], seen = new Set(); const add = (pid, name) => { if (seen.has(pid)) return; seen.add(pid); out.push({ pid, name }); }; add(0, n.mode === 'host' ? (n.name || 'Host') : 'Host'); if (n.mode === 'client') add(n.pid, (n.name || 'You') + ' (you)'); n.players.forEach((p) => add(p.pid, p.pid === n.pid ? (p.name || 'You') + ' (you)' : p.name)); return out.sort((a, b) => a.pid - b.pid); };
  const rdyRender = () => {
    const n = NETG(), net = n && n.mode !== 'solo' && !!(n.room || ($('roomCode') && $('roomCode').textContent.trim()));
    rdy[0] = 1; document.body.classList.toggle('nbnet', !!net);
    const box = h.querySelector('#nbRdy'), pb = h.querySelector('#nbhPlay');
    if (!net) { pb.textContent = 'PLAY'; pb.classList.remove('rd'); return; }
    const L = roster(), isHost = n.mode === 'host', cnt = L.filter((p) => rdy[p.pid]).length;
    box.innerHTML = L.map((p) => '<div class="rw' + (rdy[p.pid] ? ' on' : '') + (p.pid === (n.pid || 0) ? ' me' : '') + '"><i></i><b>' + String(p.name || 'Player').replace(/[<>&]/g, '') + '</b><em>' + (p.pid === 0 ? 'HOST · ' : '') + (rdy[p.pid] ? 'READY' : 'WAITING') + '</em></div>').join('');
    if (isHost) { pb.textContent = 'START ' + cnt + '/' + L.length; pb.classList.toggle('rd', cnt === L.length && L.length > 1); }
    else { pb.textContent = myReady ? 'READY \u2713' : 'READY UP'; pb.classList.toggle('rd', myReady); }
  };
  window.__rdyUpdate = (s) => { rdy = s || {}; const n = NETG(); myReady = !!(n && rdy[n.mode === 'host' ? 0 : n.pid]); rdyRender(); };
  h.querySelector('#nbhPlay').addEventListener('click', (e) => {
    const n = NETG(); if (!n || n.mode === 'solo') return;
    e.stopImmediatePropagation();
    if (n.mode === 'client') { myReady = !myReady; window.__rdySet(myReady); rdyRender(); return; }
    const L = roster(), cnt = L.filter((p) => p.pid === 0 || rdy[p.pid]).length;
    if (cnt < L.length && L.length > 1 && !confirm((L.length - cnt) + ' player(s) not ready. Start anyway?')) return;
    window.__rdyReset && window.__rdyReset(); $('play').click();
  }, true);
  ['roomCode', 'plist'].forEach((id) => { const e = $(id); if (e) new MutationObserver(rdyRender).observe(e, { childList: true, subtree: true, characterData: true }); });
  setInterval(rdyRender, 1500); setInterval(() => { if (document.body.classList.contains('nbh')) resRender(); }, 1000);
  const resRender = () => {
    const t = $('mTitle') ? $('mTitle').textContent.trim() : '', box = h.querySelector('#nbRes');
    const isRes = !!t && !/^NEON BREACH/i.test(t);
    document.body.classList.toggle('nbres', isRes);
    const pl = $('play'), lbl = pl ? pl.textContent.trim() : 'PLAY';
    const net = document.body.classList.contains('nbnet');
    if (!net && lbl) h.querySelector('#nbhPlay').textContent = /^TAP TO PLAY/i.test(lbl) ? 'PLAY' : lbl.toUpperCase();
    if (!isRes) { box.innerHTML = ''; return; }
    const aw = [], g = window.__game, s = g && g.state;
    if (s) {
      const acc = s.shots ? s.hits / s.shots : 0;
      if (acc >= 0.5 && s.shots >= 20) aw.push('SHARPSHOOTER ' + Math.round(acc * 100) + '%');
      if (s.headshots >= 10) aw.push('HEADHUNTER ' + s.headshots);
      if (s.bestCombo >= 10) aw.push('COMBO MASTER x' + s.bestCombo);
      if (s.kills >= 50) aw.push('DEMOLISHER ' + s.kills + ' KILLS');
      const n = g.net;
      if (n && n.mode === 'host' && g.STATS && g.STATS.size > 1) {
        let best = null; g.STATS.forEach((v, pid) => { if (!best || v.k > best.k) best = { k: v.k, pid }; });
        const nm = (pid) => pid === 0 ? (n.name || 'Host') : ((n.players.get(pid) || {}).name || 'Player');
        if (best && best.k > 0) aw.unshift('MVP ' + nm(best.pid).replace(/[<>&]/g, '') + ' \u00b7 ' + best.k + ' kills');
      }
    }
    box.innerHTML = '<div class="rt">' + t.replace(/[<>&]/g, '') + '</div><div class="rb">' + ($('mText') ? $('mText').innerHTML : '') + '</div>' + (aw.length ? '<div class="aw">' + aw.map((a, i) => '<span' + (/^MVP/.test(a) ? ' class="mvp"' : '') + '>' + a + '</span>').join('') + '</div>' : '');
  };
  const rowsOf = () => ({ m: [...document.querySelectorAll('#modeRow .chip')], a: [...document.querySelectorAll('#mapRow .mapc')], d: [...document.querySelectorAll('#diffRow .chip')] });
  const activeIdx = (arr) => Math.max(0, arr.findIndex((e) => e.classList.contains('on')));
  const txt = (e) => (e.querySelector('b') ? e.querySelector('b').textContent : (e.dataset.mo || e.dataset.d || e.textContent)).trim();
  const modeName = (e) => (e.querySelector('.t') ? e.querySelector('.t').textContent : e.textContent).trim().replace(/\s*\(.*\)\s*$/, '');
  window.__nbLvlRefresh = () => { const dq = h.querySelector('#nbDaily'); if (dq && window.__nbDaily) { dq.innerHTML = '<h4>DAILY CHALLENGES ' + window.__nbDaily().c.filter((c) => c.done).length + '/3</h4>' + window.__nbDaily().c.map((c) => '<div class="dq' + (c.done ? ' ok' : '') + '"><i style="width:' + Math.round(c.p / c.n * 100) + '%"></i><span>' + c.t + '</span><span>' + (c.done ? 'DONE' : c.p + '/' + c.n + ' \u00b7 +' + c.r + ' XP') + '</span></div>').join(''); } const el = h.querySelector('#nbLvl'); if (!el || !window.__nbLevel) return; const v = window.__nbLevel(); el.innerHTML = 'LV ' + v.l + '<span class="bar"><i style="width:' + Math.round(v.r / v.n * 100) + '%"></i></span><small>' + v.r + ' / ' + v.n + ' XP</small>'; };
  const refresh = () => { resRender(); window.__nbLvlRefresh();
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
  h.querySelector('.dock').addEventListener('click', (e) => { const b = e.target.closest('button[data-tab]'); if (!b) return; if (b.dataset.tab === 'more') { document.body.classList.toggle('nbmore'); return; } openTab(b.dataset.tab); });
  moreBox.querySelector('#nbMoreClose').addEventListener('click', () => document.body.classList.remove('nbmore'));
  setTimeout(moveExtras, 600); setTimeout(moveExtras, 2500); setTimeout(moveExtras, 5000);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.body.classList.remove('nbmore'); });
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

// ---- v12e203: standalone pause button for the touch HUD ----
// shell.js hides #btnPause on touch, which left the phone HUD with no pause control at all.
// This is its own fixed button with its own tap target: it calls the game's pauseGame directly
// and never opens a menu. Sits below the hamburger, out of the HUD cards and the arena banner.
(() => {
  if (document.getElementById('nbPauseBtn')) return;
  const st = document.createElement('style');
  st.textContent = [
    '#nbPauseBtn{position:fixed;left:14px;top:158px;width:46px;height:46px;border-radius:14px;display:none;place-items:center;padding:0;margin:0;background:rgba(14,11,24,.62);border:1px solid rgba(255,255,255,.22);color:#fff;font:800 17px/1 system-ui,sans-serif;letter-spacing:1px;z-index:72;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);box-shadow:0 4px 14px rgba(0,0,0,.35);cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}',
    '#nbPauseBtn .pb{display:flex;gap:5px}',
    '#nbPauseBtn .pb i{display:block;width:5px;height:17px;border-radius:2px;background:#fff}',
    'body.touch.playing #nbPauseBtn{display:grid}',
    'body.menuopen #nbPauseBtn,body.nbmore #nbPauseBtn,body.nbh #nbPauseBtn{display:none!important}',
    '#nbPauseBtn:active{transform:scale(.92);background:rgba(255,138,61,.4)}'
  ].join('\n');
  document.head.appendChild(st);
  const b = document.createElement('button');
  b.id = 'nbPauseBtn'; b.type = 'button'; b.setAttribute('aria-label', 'Pause');
  b.innerHTML = '<span class="pb"><i></i><i></i></span>';
  b.addEventListener('click', (e) => {
    e.stopPropagation(); e.preventDefault();
    const G = window.__game;
    if (G && typeof G.pauseGame === 'function') { G.pauseGame(); return; }
    const old = document.getElementById('btnPause');
    if (old) old.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  });
  document.body.appendChild(b);
})();

// ---- v12e204: design pass - paused screen spacing, dock balance, stray SCORE chip ----
(() => {
  const st = document.createElement('style');
  st.textContent = [
    /* the scoreboard chip is a play-time control; it was floating over the arena card while paused */
    'body.nbh #nbSbBtn{display:none!important}',
    /* the three rows sat centred in a 1fr row, leaving a big hole under the PAUSED card */
    'body.nbres #nbHome .sel{justify-content:flex-start!important;padding-top:6px!important}',
    'body.nbres #nbHome .hero{padding-top:18px!important}',
    /* 7 dock buttons in 3 columns left FPS alone and narrow: make the last one span the row */
    '@media (max-width:760px){#nbHome .dock button:last-child{flex:1 1 100%!important;max-width:none!important}}'
  ].join('\n');
  document.head.appendChild(st);
})();
