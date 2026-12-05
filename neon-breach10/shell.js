// App shell: fixed frame, bottom tab nav, glass panels, press animations (v12cv)
const $ = (id) => document.getElementById(id);
const css = document.createElement('style'); css.id = 'shellCss';
css.textContent = `
:root{--glass:rgba(20,16,32,.58);--glass2:rgba(255,255,255,.06);--edge:rgba(255,255,255,.16);--ease:cubic-bezier(.2,.8,.2,1)}
html,body{position:fixed;inset:0;width:100%;height:100%;-webkit-tap-highlight-color:transparent;overscroll-behavior:none;font-family:ui-rounded,"SF Pro Rounded",system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
button,.tbtn,.chip,.mapc,.item{touch-action:manipulation;-webkit-user-select:none;user-select:none}
.big,#coins,#combo,#left,.sm b,#shopCoins{font-variant-numeric:tabular-nums}
/* HUD glass */
body .tl,body .tr,body .bl,body .br{background:linear-gradient(180deg,rgba(20,16,32,.5),rgba(12,10,20,.34));border:1px solid var(--edge);backdrop-filter:blur(10px) saturate(1.3);-webkit-backdrop-filter:blur(10px) saturate(1.3);box-shadow:0 6px 24px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.08);border-radius:16px}
body #wl span{backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border-color:var(--edge);transition:transform .18s var(--ease),background .18s,box-shadow .18s}
body #wl span:active{transform:scale(.92)}
body .tbtn,body #camBtn,body #swapBtn,body #fsBtn,body #hudGear,body #hudSet,body #abBtn,body #revBtn{background:var(--glass);border:1px solid var(--edge);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 4px 16px rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.1);transition:transform .14s var(--ease),background .18s,border-color .18s,box-shadow .18s}
body .tbtn:active,body #camBtn:active,body #swapBtn:active,body #fsBtn:active,body #hudGear:active,body #hudSet:active,body #abBtn:active,body #revBtn:active,body .tbtn.on{transform:scale(.91);background:rgba(255,138,61,.3);border-color:var(--accent)}
body #camBtn,body #swapBtn,body #fsBtn{display:grid;place-items:center;width:40px;height:40px;border-radius:13px}
body #camBtn svg,body #swapBtn svg{width:20px;height:20px}
body #msg{filter:drop-shadow(0 3px 12px rgba(0,0,0,.85))}
/* overlays */
.ov{overflow:hidden!important;animation:ovIn .28s var(--ease);background:radial-gradient(ellipse at 50% 20%,rgba(46,26,60,.8),rgba(5,4,10,.97))}
@keyframes ovIn{from{opacity:0}to{opacity:1}}
#menu,#shop{place-items:center}
#menu .card,#shop .card{box-sizing:border-box;width:min(100vw,720px);height:min(100dvh,800px);max-width:none;margin:0;padding:0;display:flex;flex-direction:column;background:linear-gradient(180deg,rgba(26,20,40,.78),rgba(14,11,22,.82));border:1px solid var(--edge);border-radius:0;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:0 20px 80px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.08);animation:cardIn .4s var(--ease)}
@media (min-width:760px) and (min-height:640px){#menu .card,#shop .card{border-radius:26px;overflow:hidden}}
#menu .logo{flex:0 0 auto;padding:calc(14px + env(safe-area-inset-top)) 20px 10px;border-bottom:1px solid var(--glass2);background:linear-gradient(180deg,rgba(255,255,255,.05),transparent)}
#menu .logo h1{font-size:34px;letter-spacing:-1px}
#menu .logo .tag{font-size:10px;margin-top:0}
#shellBody{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;padding:12px 18px 14px;scrollbar-width:none;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
#shellBody::-webkit-scrollbar{display:none}
#shellBody>*{animation:tabIn .32s var(--ease) both}
@keyframes tabIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
#mStats{min-height:18px}#mapDesc{min-height:32px}
#menu .maps{flex-wrap:nowrap;overflow-x:auto;justify-content:flex-start;scroll-snap-type:x proximity;padding:6px 2px 12px;scrollbar-width:none;margin:0 -18px;padding-left:18px;padding-right:18px}
#menu .maps::-webkit-scrollbar{display:none}
#menu .mapc{flex:0 0 138px;scroll-snap-align:center;background:var(--glass);border-color:var(--edge);border-radius:16px;transition:transform .18s var(--ease),border-color .18s,box-shadow .18s}
#menu .mapc i{height:62px}
#menu .mapc.on{transform:translateY(-3px);box-shadow:0 8px 22px rgba(255,138,61,.35)}
#menu .chip,#shop .chip{background:var(--glass2);border:1px solid var(--edge);border-radius:14px;padding:9px 14px;transition:transform .14s var(--ease),background .18s,border-color .18s,box-shadow .18s}
#menu .chip.on{background:rgba(255,138,61,.22);border-color:var(--accent);box-shadow:0 0 14px rgba(255,138,61,.3)}
#menu .chip:active,#shop .chip:active,#shop .item:active{transform:scale(.94)}
#shop .item{background:var(--glass);border:1px solid var(--edge);border-radius:16px;transition:transform .14s var(--ease),border-color .18s,box-shadow .18s}
#shop .item:hover{border-color:var(--accent);box-shadow:0 6px 18px rgba(255,138,61,.2)}
#shop .card h1,#shop .card p,#shopCoins{flex:0 0 auto}
#shop .card h1{padding:calc(12px + env(safe-area-inset-top)) 16px 0;margin:0}
#shopGrid{flex:1 1 auto;min-height:0;overflow-y:auto;margin:10px 16px;align-content:start;scrollbar-width:none}#shopGrid::-webkit-scrollbar{display:none}
#shop #sbBox,#shop .card>div:not(#shopCoins):not(#shopGrid){flex:0 0 auto}
#shop #nextWave{flex:0 0 auto;margin:6px 16px calc(14px + env(safe-area-inset-bottom));padding:14px}
details.panel{background:transparent!important;border:0!important;padding:0!important;max-width:none!important;margin:0!important;resize:none!important;width:auto!important;height:auto!important;max-height:none!important;min-height:0!important;overflow:visible!important}
details.panel>summary{display:none!important}
details.panel>*:not(summary){display:revert}
#menu[data-tab] details.panel{display:none!important}
#menu[data-tab=load] #progPanel,#menu[data-tab=guide] #guidePanel,#menu[data-tab=set] #setPanel,#menu[data-tab=set] #uiPanel,#menu[data-tab=coop] #mp{display:block!important;animation:tabIn .32s var(--ease) both}
#menu:not([data-tab=home]) #shellBody>*:not(details.panel){display:none!important}
#menu[data-tab=home] #ctl{display:none}
#menu .set{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px;justify-content:stretch}
#menu .set label{display:flex;align-items:center;justify-content:space-between;gap:10px;text-align:left;background:var(--glass2);border:1px solid var(--edge);border-radius:12px;padding:8px 12px;margin:0;box-sizing:border-box}
#menu .set label input[type=range]{flex:1 1 90px;min-width:60px;width:auto}
#menu .set>div{grid-column:1/-1}
#shellNav{flex:0 0 auto;display:flex;align-items:flex-end;justify-content:space-around;gap:2px;padding:8px 8px calc(8px + env(safe-area-inset-bottom));border-top:1px solid var(--edge);background:linear-gradient(180deg,rgba(255,255,255,.04),rgba(0,0,0,.25))}
#shellNav .nv{flex:1 1 0;display:flex;flex-direction:column;align-items:center;gap:3px;padding:7px 2px;border:0;border-radius:14px;background:transparent;color:#a79fbd;font:700 10px/1 system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;cursor:pointer;transition:transform .14s var(--ease),color .18s,background .18s}
#shellNav .nv .sv{font-size:22px}
#shellNav .nv:active{transform:scale(.9)}
#shellNav .nv.on{color:#fff;background:rgba(255,138,61,.18);box-shadow:inset 0 0 0 1px rgba(255,138,61,.5)}
#shellNav #play{flex:0 0 auto;margin:-26px 4px 0;width:76px;height:76px;padding:0;border-radius:50%;display:grid;place-items:center;font-size:12px;box-shadow:0 5px 0 #a8501a,0 12px 28px rgba(255,120,50,.45)}
#shellNav #play .t{display:block!important;font-size:12px!important;margin:0;letter-spacing:.1em}
#shellNav #play .ic{font-size:26px;display:block;margin:0 auto -2px}
#shellNav #play:active{transform:translateY(4px);box-shadow:0 1px 0 #a8501a,0 4px 12px rgba(255,120,50,.35)}
@media (max-width:420px){#shellNav .nv{font-size:9px;letter-spacing:.04em}#shellNav #play{width:64px;height:64px;margin:-22px 2px 0}#menu .logo h1{font-size:28px}}
body.menuopen #verTag{display:none!important}
body.menuopen #toast{display:none!important}
@media (max-width:340px){#menu .logo h1{font-size:23px!important;letter-spacing:-.5px}}
@media (max-width:420px){#menu .logo{padding-left:44px;padding-right:44px}}
#shellNav #play .ic{display:block}
@media (prefers-reduced-motion:reduce){*{animation-duration:.01ms!important;transition-duration:.01ms!important}}
`;
document.head.appendChild(css);
const card = document.querySelector('#menu .card'), logo = card && card.querySelector('.logo');
if (card && logo) {
  const body = document.createElement('div'); body.id = 'shellBody';
  [...card.children].forEach((c) => { if (c !== logo) body.appendChild(c); });
  card.appendChild(body);
  const play = $('play'), nav = document.createElement('div'); nav.id = 'shellNav';
  const T = [['home', 'flag', 'Home'], ['load', 'star', 'Loadout'], ['PLAY'], ['guide', 'eye', 'Guide'], ['set', 'gear', 'Settings'], ['coop', 'shield', 'Co-op']];
  T.forEach((t) => { if (t[0] === 'PLAY') { nav.appendChild(play); return; } const b = document.createElement('button'); b.type = 'button'; b.className = 'nv'; b.dataset.tab = t[0]; b.innerHTML = '<span data-i="' + t[1] + '"></span><span>' + t[2] + '</span>'; nav.appendChild(b); });
  card.appendChild(nav);
  if (window.SVGP) nav.querySelectorAll('[data-i]').forEach((el) => { if (!el.firstChild && window.SVGP[el.dataset.i]) el.innerHTML = '<svg class="sv" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + window.SVGP[el.dataset.i] + '</svg>'; });
  const menu = $('menu');
  const setTab = (t) => { menu.dataset.tab = t; nav.querySelectorAll('.nv').forEach((b) => b.classList.toggle('on', b.dataset.tab === t)); document.querySelectorAll('#shellBody details.panel').forEach((d) => { d.open = true; }); body.scrollTop = 0; [...body.children].forEach((c) => { c.style.animation = 'none'; void c.offsetWidth; c.style.animation = ''; }); };
  nav.addEventListener('click', (e) => { const b = e.target.closest('.nv'); if (b) setTab(b.dataset.tab); });
  const cs = $('custSet'); if (cs) cs.addEventListener('click', () => setTab('set'));
  setTab(new URLSearchParams(location.search).get('room') ? 'coop' : 'home');
  window.__setTab = setTab;
}
// camera and swap buttons: icons instead of emoji
const camSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
const swpSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h14l-3-3M20 16H6l3 3"/></svg>';
if ($('camBtn')) $('camBtn').innerHTML = camSvg; if ($('swapBtn')) $('swapBtn').innerHTML = swpSvg;
// press feedback for all buttons (pointer devices and touch)
document.addEventListener('pointerdown', (e) => { const b = e.target.closest && e.target.closest('button'); if (b) { b.classList.add('prs'); } }, true);
document.addEventListener('pointerup', () => document.querySelectorAll('button.prs').forEach((b) => b.classList.remove('prs')), true);

// ---- v12cw: phone HUD layout (touch only). Offsets from ui10 custom layout (translate/scale) still apply on top. ----
{
  const P = (id, s, cx, cy) => `html body.touch #${id}{left:auto!important;top:auto!important;right:calc(var(--u)*${cx - s / 2}px)!important;bottom:calc(var(--u)*${cy - s / 2}px)!important;width:calc(var(--u)*${s}px)!important;height:calc(var(--u)*${s}px)!important;font-size:calc(var(--u)*11px)!important}`;
  const FX = 96, FY = 168, R = 88, d = Math.round(R * 0.707);
  const st = document.createElement('style'); st.id = 'hudCss';
  st.textContent = `
body.touch{--u:1;--bp:48px}
@media (max-height:520px){body.touch{--u:.78;--bp:40px}}
body.touch #hud{--hs:1}
/* weapon bar: slim, very bottom centre */
html body.touch #wl{display:flex!important;bottom:6px!important;left:50%;gap:4px;max-width:calc(100vw - 20px);overflow:hidden}
html body.touch #wl span{padding:4px 8px;font-size:10px;border-radius:9px}
/* status panels sit just above the weapon bar */
html body.touch .bl,html body.touch .br{bottom:var(--bp)!important;padding:5px 9px}
html body.touch .bl .sm,html body.touch .br .sm{font-size:9px}
html body.touch .bl .big,html body.touch .br .big{font-size:22px}
html body.touch .bl .bar{width:120px;height:7px}
html body.touch #wl:empty{display:none!important}
/* top row: wave left, minimap next to it, score right */
html body.touch .tl,html body.touch .tr{top:8px!important;padding:5px 9px}
html body.touch .tl .big,html body.touch .tr .big{font-size:24px}
html body.touch #radar{position:fixed!important;left:162px!important;top:0!important;width:calc(var(--u)*56px)!important;height:calc(var(--u)*56px)!important;margin:0!important}
html body.touch #verTag{display:none!important}
@media (max-width:430px) and (orientation:portrait){html body.touch #radar{left:auto!important;right:14px!important;top:160px!important;width:46px!important;height:46px!important}}
/* stick bottom-left */
html body.touch #joy{left:calc(var(--u)*20px)!important;bottom:calc(var(--bp) + 84px)!important;width:calc(var(--u)*116px)!important;height:calc(var(--u)*116px)!important}
html body.touch #knob{left:calc(var(--u)*33px)!important;top:calc(var(--u)*33px)!important;width:calc(var(--u)*50px)!important;height:calc(var(--u)*50px)!important}
/* thumb arc around Fire */
${P('btnFire', 96, FX, FY)}
${P('btnJump', 54, FX + R, FY)}
${P('btnRel', 50, FX + d, FY + d)}
${P('btnZoom', 50, FX, FY + R)}
${P('btnSwap', 50, FX - d, FY + d)}
html body.touch #btnSwap{border-radius:50%!important}
html body.touch .tbtn .sv{font-size:calc(var(--u)*22px)!important}html body.touch #btnFire .sv{font-size:calc(var(--u)*40px)!important}
/* Light and Ping: small, above the stick */
html body.touch #btnPing,html body.touch #btnLight{left:calc(var(--u)*24px)!important;right:auto!important;top:auto!important;width:calc(var(--u)*38px)!important;height:calc(var(--u)*38px)!important;bottom:calc(var(--bp) + 84px + var(--u)*124px)!important}
html body.touch #btnLight{left:calc(var(--u)*72px)!important}
@media (orientation:landscape){html body.touch #btnPing,html body.touch #btnLight{left:calc(var(--u)*146px)!important;bottom:calc(var(--bp) + 84px + var(--u)*8px)!important}html body.touch #btnLight{bottom:calc(var(--bp) + 84px + var(--u)*54px)!important}}
html body.touch #btnPing,html body.touch #btnLight{opacity:.8}
html body.touch #btnPing:after,html body.touch #btnLight:after{display:none!important}
html body.touch .tbtn:after{font-size:8px}
/* Frenzy ring above Fire (portrait) */
html body.touch #abBtn{left:auto!important;top:auto!important;right:calc(var(--u)*${FX - 29}px)!important;bottom:calc(var(--u)*${FY + R + 38}px)!important;width:calc(var(--u)*58px);height:calc(var(--u)*58px);padding:0!important;border-radius:50%;justify-content:center;gap:0}
html body.touch #abBtn>span:last-child{display:flex;flex-direction:column;align-items:center}
html body.touch #abBtn b,html body.touch #abBtn small{display:none}html body.touch #abBtn .ak{font-size:18px;padding:5px 10px;border:0;font-weight:800}html body.touch #abBtn:not(.rdy){opacity:.6}
html body.touch #abBtn .ak{margin:0 0 1px}
@media (orientation:landscape){html body.touch #abBtn{right:calc(var(--u)*${FX + R + 27 + 40}px)!important;bottom:calc(var(--u)*${FY - 29}px)!important}}
/* merged menu button, top-left under the wave panel */
html body.touch #btnPause,html body.touch #hudGear,html body.touch #hudSet,html body.touch:not(.menuopen) #fsBtn,html body.touch #swapBtn{display:none!important}
html body.touch #camBtn{right:14px!important;top:auto!important;bottom:calc(var(--u)*${FY + R + 100}px)!important;width:36px;height:36px}
@media (orientation:landscape){html body.touch #camBtn{bottom:auto!important;top:150px!important}}
#menuBtn{display:none;position:fixed;left:14px;top:106px;z-index:71;width:40px;height:40px;border-radius:13px;padding:0;color:#fff;place-items:center;cursor:pointer;background:var(--glass);border:1px solid var(--edge);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 4px 16px rgba(0,0,0,.3);transition:transform .14s var(--ease),background .18s}
#menuBtn:active{transform:scale(.9)}
#menuBtn svg{width:22px;height:22px}
body.touch #menuBtn{display:grid}body.menuopen #menuBtn,body.touch.ed #menuBtn{display:none}
#menuPop{position:fixed;left:62px;top:106px;z-index:71;display:flex;gap:6px;padding:5px;border-radius:15px;background:var(--glass);border:1px solid var(--edge);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);opacity:0;pointer-events:none;transform:translateX(-8px) scale(.96);transform-origin:left center;transition:opacity .16s,transform .2s var(--ease)}
#menuPop.on{opacity:1;pointer-events:auto;transform:none}
#menuPop button{width:40px;height:40px;border-radius:11px;border:1px solid var(--edge);background:var(--glass2);color:#fff;display:grid;place-items:center;padding:0;cursor:pointer;transition:transform .12s var(--ease),background .15s}
#menuPop button:active{transform:scale(.88);background:rgba(255,138,61,.3)}
#menuPop svg{width:20px;height:20px}
body:not(.touch) #menuBtn,body:not(.touch) #menuPop{display:none}
`;
  document.head.appendChild(st);
  // radar sits inside .tl whose backdrop-filter traps fixed positioning; move it to #hud on touch so the rules above are viewport-relative
  const _mvRadar = () => { const rd = document.getElementById('radar'), hd = document.getElementById('hud'); if (rd && hd && document.body.classList.contains('touch') && rd.parentElement !== hd) hd.appendChild(rd); };
  _mvRadar(); new MutationObserver(_mvRadar).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  const ico = (p) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  const mb = document.createElement('button'); mb.id = 'menuBtn'; mb.type = 'button'; mb.setAttribute('aria-label', 'Menu'); mb.innerHTML = ico('<path d="M4 7h16M4 12h16M4 17h16"/>');
  const mp = document.createElement('div'); mp.id = 'menuPop';
  const items = [['Pause', '<path d="M8 5v14M16 5v14"/>', () => { const G = window.__game; if (G && G.pauseGame) G.pauseGame(); else $('btnPause').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }], ['Layout', '<path d="M12 3v18M3 12h18M8 7l4-4 4 4M8 17l4 4 4-4M7 8l-4 4 4 4M17 8l4 4-4 4"/>', () => $('hudGear').click()], ['Settings', '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>', () => $('hudSet').click()], ['Fullscreen', '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', () => $('fsBtn').click()]];
  items.forEach(([n, p, f]) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', n); b.innerHTML = ico(p); b.addEventListener('click', (e) => { e.stopPropagation(); mp.classList.remove('on'); f(); }); mp.appendChild(b); });
  document.body.appendChild(mb); document.body.appendChild(mp);
  mb.addEventListener('click', (e) => { e.stopPropagation(); mp.classList.toggle('on'); });
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#menuPop,#menuBtn')) mp.classList.remove('on'); }, true);
}

// ---- v12cx: wave progress bar under the wave number ----
{
  const tl = document.querySelector('.tl'), lf = $('left'), wv = $('wave');
  if (tl && lf) {
    const st = document.createElement('style'); st.textContent = '#wprog{height:4px;margin-top:5px;border-radius:3px;background:rgba(255,255,255,.14);overflow:hidden}#wprog i{display:block;height:100%;width:0;border-radius:3px;background:linear-gradient(90deg,#ffb25a,#ff5e62);box-shadow:0 0 8px rgba(255,138,61,.6);transition:width .35s cubic-bezier(.2,.8,.2,1)}#wprog.done i{background:linear-gradient(90deg,#7be0a4,#22d3a6)}';
    document.head.appendChild(st);
    const bar = document.createElement('div'); bar.id = 'wprog'; bar.innerHTML = '<i></i>'; tl.appendChild(bar);
    let mx = 0, lw = '';
    const upd = () => { const n = parseInt((lf.textContent || '').replace(/[^0-9]/g, ''), 10); if (isNaN(n)) return; if (wv.textContent !== lw) { lw = wv.textContent; mx = 0; } if (n > mx) mx = n; const f = mx ? 1 - n / mx : 0; bar.firstChild.style.width = Math.round(f * 100) + '%'; bar.classList.toggle('done', n === 0 && mx > 0); };
    new MutationObserver(upd).observe(lf, { childList: true, characterData: true, subtree: true });
    new MutationObserver(upd).observe(wv, { childList: true, characterData: true, subtree: true });
    window.__wprog = upd;
  }
}

// v12da: desktop layout/settings buttons no longer sit on the minimap
{ const st = document.createElement('style'); st.textContent = 'html body:not(.touch) #hudGear,html body:not(.touch) #hudSet{left:14px!important;top:auto!important;height:38px!important;font-size:12px!important;padding:0 12px!important;opacity:.85}html body:not(.touch) #hudGear{bottom:196px!important}html body:not(.touch) #hudSet{bottom:150px!important}html body:not(.touch) #hudGear:hover,html body:not(.touch) #hudSet:hover{opacity:1}'; document.head.appendChild(st); }

// ---- v12dc: reload ring around the crosshair ----
{
  const hud = $('hud');
  if (hud) {
    const st = document.createElement('style'); st.textContent = '#rlRing{position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;opacity:0;transition:opacity .12s;pointer-events:none;-webkit-mask:radial-gradient(circle,transparent 20px,#000 21px,#000 25px,transparent 26px);mask:radial-gradient(circle,transparent 20px,#000 21px,#000 25px,transparent 26px)}#rlRing.on{opacity:.95}#rlMark{position:absolute;left:50%;top:50%;width:2px;height:8px;margin:-29px 0 0 -1px;background:#fff;box-shadow:0 0 6px #ffd23f;transform-origin:50% 29px;pointer-events:none}';
    document.head.appendChild(st);
    const ring = document.createElement('div'); ring.id = 'rlRing'; hud.appendChild(ring);
    const mk = document.createElement('div'); mk.id = 'rlMark'; mk.style.display = 'none'; hud.appendChild(mk);
    const loop = () => {
      requestAnimationFrame(loop);
      const G = window.__game; if (!G) return; const S = G.state;
      const on = S.reloadT > 0 && S.reloadMax > 0.5 && !S.reloadDone && S.phase === 'play';
      ring.classList.toggle('on', on); mk.style.display = on ? 'block' : 'none';
      if (on) { const pr = Math.max(0, Math.min(1, 1 - S.reloadT / S.reloadMax)); const deg = Math.round(pr * 360); const hot = pr >= 0.55 && pr <= 0.75; ring.style.background = 'conic-gradient(' + (hot ? '#ffd23f' : '#ffb25a') + ' ' + deg + 'deg, rgba(255,255,255,.16) 0)'; mk.style.transform = 'rotate(' + Math.round(0.65 * 360) + 'deg)'; }
    };
    loop();
  }
}

// ---- v12e53: organized start flow. Home = 1 Mode, 2 Arena, 3 Difficulty, then PLAY. Co-op tab = 1 Name, 2 Create or Join, 3 Room. ----
{
  const body = $('shellBody'), modeRow = $('modeRow'), mapRow = $('mapRow'), diffRow = $('diffRow');
  if (body && modeRow && mapRow && diffRow && window.__setTab) {
    const ic = (n) => (window.SVGP && window.SVGP[n]) ? '<svg class="sv" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + window.SVGP[n] + '</svg>' : '';
    const M = [
      ['solo', 'campaign', 'Campaign', '15 waves, 3 bosses', 'flag'], ['solo', 'story', 'Story', '5 stages, named bosses', 'star'], ['solo', 'defense', 'Base defense', 'Guard the core, 10 waves', 'shield'],
      ['solo', 'endless', 'Endless', 'Survive as long as you can', 'inf'], ['solo', 'rush', 'Boss rush', '8 waves of bosses', 'boss'], ['solo', 'daily', 'Daily challenge', 'Same arena for everyone', 'cal'],
      ['team', 'coop', 'Co-op room', 'Create or join, up to 16', 'smile'], ['team', 'pvp', 'PvP arena', 'Free-for-all, needs a room', 'skull'], ['team', 'teams', 'Team PvP', 'Team vs team, needs a room', 'flag']
    ];
    const flow = document.createElement('div'); flow.id = 'flow';
    const grp = (g, t) => '<div class="fh">' + t + '</div><div class="fgrid">' + M.filter((m) => m[0] === g).map((m) => '<button type="button" class="fcard" data-fm="' + m[1] + '"><span class="fi">' + ic(m[4]) + '</span><b>' + m[2] + '</b><small>' + m[3] + '</small></button>').join('') + '</div>';
    flow.innerHTML = '<div class="sec fs"><span class="n">1</span> Choose a mode</div>' + grp('solo', 'Solo vs drones') + grp('team', 'With friends') + '<div id="flowSum"></div>';
    const dl = $('dailyInfo'); if (dl) flow.appendChild(dl);
    mapRow.parentNode.insertBefore(flow, mapRow);
    const sec = (el, n, t) => { const s = el.querySelector('.sec'); if (s) s.innerHTML = '<span class="n">' + n + '</span> ' + t; if (s) s.classList.add('fs'); };
    sec(mapRow, 2, 'Pick an arena'); sec(diffRow, 3, 'Pick a difficulty');
    const cur = () => { const on = modeRow.querySelector('.chip.on'); return on ? on.dataset.mo : 'campaign'; };
    const nameOf = (id) => (M.find((m) => m[1] === id) || [0, 0, id])[2];
    const sum = () => {
      const m = cur(), map = mapRow.querySelector('.mapc.on'), d = diffRow.querySelector('.chip.on');
      flow.querySelectorAll('.fcard').forEach((c) => c.classList.toggle('on', c.dataset.fm === m));
      const s = $('flowSum'); if (s) s.textContent = nameOf(m) + '  \u00b7  ' + (map ? map.querySelector('b').textContent : '') + '  \u00b7  ' + (d ? d.dataset.d : '');
      const cm = $('coopMode'); if (cm) cm.textContent = 'Room mode: ' + nameOf(m) + ' (change on Home)';
    };
    flow.addEventListener('click', (e) => {
      const c = e.target.closest('.fcard'); if (!c) return; const id = c.dataset.fm;
      if (id === 'coop') { window.__setTab('coop'); return; }
      const chip = modeRow.querySelector('[data-mo="' + id + '"]'); if (chip) chip.click();
      if (id === 'pvp' || id === 'teams') window.__setTab('coop');
      setTimeout(sum, 50);
    });
    new MutationObserver(sum).observe(modeRow, { attributes: true, subtree: true, attributeFilter: ['class'] });
    new MutationObserver(sum).observe(mapRow, { attributes: true, subtree: true, attributeFilter: ['class'] });
    new MutationObserver(sum).observe(diffRow, { attributes: true, subtree: true, attributeFilter: ['class'] });
    // co-op tab: 3 clear steps, same element ids
    const mp = $('mp'), btns = $('mpBtns'), lobby = $('lobby'), nick = $('nick'), host = $('mpHost'), room = $('roomIn'), join = $('mpJoin');
    if (mp && btns && lobby && nick && host && room && join) {
      const mk = (cls, html) => { const d = document.createElement('div'); d.className = cls; if (html) d.innerHTML = html; return d; };
      const s1 = mk('cstep', '<div class="sec fs"><span class="n">1</span> Your name</div>'); s1.appendChild(nick);
      const cm = mk('sm', ''); cm.id = 'coopMode'; s1.appendChild(cm);
      const s2 = mk('cstep', '<div class="sec fs"><span class="n">2</span> Create a room or join a friend</div>');
      const two = mk('ctwo'); const a = mk('cbox', '<b>Host</b><small>Make a room and share the link</small>'); a.appendChild(host);
      const b = mk('cbox', '<b>Join</b><small>Enter the 5-letter code</small>'); const jr = mk('cjoin'); jr.appendChild(room); jr.appendChild(join); b.appendChild(jr);
      two.appendChild(a); two.appendChild(b); s2.appendChild(two);
      const s3 = mk('cstep', '<div class="sec fs"><span class="n">3</span> Room</div>'); s3.appendChild(lobby); s3.appendChild($('mpStatus'));
      btns.innerHTML = ''; btns.appendChild(s1); btns.appendChild(s2); mp.appendChild(s3);
      sum();
    }
    const st = document.createElement('style'); st.id = 'flowCss';
    st.textContent = `
#modeRow,#progPanel>.sec:first-child{display:none!important}
#flow{margin:2px 0 6px}
.fs{display:flex;align-items:center;gap:8px;font-size:12px!important;letter-spacing:.16em!important;color:#d8cfee!important;margin:14px 0 6px!important}
.fs .n{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;background:rgba(255,138,61,.25);border:1px solid #ff8a3d;color:#fff;font-size:12px;letter-spacing:0}
#flow .fh{font:700 11px/1 system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#8d84a8;margin:8px 2px 6px}
.fgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(clamp(128px,40vw,190px),1fr));gap:8px}
.fcard{display:grid;grid-template-columns:30px 1fr;grid-template-rows:auto auto;column-gap:8px;align-items:center;text-align:left;min-height:56px;padding:8px 10px;border-radius:14px;background:var(--glass2);border:1px solid var(--edge);color:#fff;cursor:pointer;transition:transform .14s var(--ease),border-color .18s,background .18s,box-shadow .18s}
.fcard .fi{grid-row:1/3;font-size:22px;color:#ffb25a;display:grid;place-items:center}
.fcard b{font:800 13px/1.15 system-ui,sans-serif;letter-spacing:.02em;text-transform:none}
.fcard small{font:600 11px/1.2 system-ui,sans-serif;color:#a79fbd;text-transform:none;letter-spacing:0}
.fcard:active{transform:scale(.95)}
.fcard.on{background:rgba(255,138,61,.22);border-color:#ff8a3d;box-shadow:0 0 14px rgba(255,138,61,.3)}
#flowSum{margin:10px 0 0;padding:8px 12px;border-radius:12px;background:rgba(255,255,255,.05);border:1px dashed var(--edge);font:800 13px/1.2 system-ui,sans-serif;text-align:center;color:#ffd9a8;text-transform:capitalize;letter-spacing:.03em}
.cstep{margin:0 0 6px}
#coopMode{font:700 12px/1.2 system-ui,sans-serif;color:#a79fbd;margin:6px 2px 0;text-transform:none;letter-spacing:0}
#mp #mpBtns{display:block!important}
.ctwo{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:8px}
.cbox{display:flex;flex-direction:column;gap:6px;padding:10px;border-radius:14px;background:var(--glass2);border:1px solid var(--edge);text-align:left}
.cbox b{font:800 14px/1 system-ui,sans-serif;text-transform:none}.cbox small{font:600 11px/1.2 system-ui,sans-serif;color:#a79fbd;text-transform:none}
.cjoin{display:flex;gap:6px;align-items:center}
.cbox .inp,#mp #nick{width:100%!important;box-sizing:border-box;margin:0;min-height:44px}
.cjoin .inp{flex:1 1 90px;min-width:0}
.cbox .chip,#mp .cstep .chip{min-height:44px;flex:0 0 auto}
.cbox>.chip{width:100%}
`;
    document.head.appendChild(st);
    sum();
  }
}

// ---- v12e54: one button system. 44px targets, fluid sizing, safe areas, no accidental taps. ----
{
  const st = document.createElement('style'); st.id = 'btnSys';
  st.textContent = `
:root{--tap:44px;--padx:max(clamp(12px,4vw,22px),env(safe-area-inset-left));--padxr:max(clamp(12px,4vw,22px),env(safe-area-inset-right))}
#shellBody[id]{padding:12px var(--padxr) calc(34px + 8px) var(--padx);scroll-padding-bottom:40px}
#shellNav[id]{padding:8px max(8px,env(safe-area-inset-right)) calc(8px + env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));gap:clamp(2px,1vw,8px)}
#shellNav .nv[data-tab]{min-height:var(--tap);min-width:0;justify-content:center;touch-action:manipulation}
#shellNav #play[id]{touch-action:manipulation;width:clamp(64px,18vmin,84px);height:clamp(64px,18vmin,84px);flex:0 0 auto}
#menu .chip,#menu button.chip,#mp .chip,.cbox .chip{min-height:var(--tap);min-width:var(--tap);display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:8px clamp(10px,3vw,16px);box-sizing:border-box;touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none}
#menu .chip:active,.fcard:active,#shellNav .nv:active{transform:scale(.96)}
#menu .chip.on{border-color:#ff8a3d}
#mpHost,#mpJoin{min-height:var(--tap)!important}
#fsBtn[id]{width:var(--tap)!important;height:var(--tap)!important}
body.menuopen #fsBtn[id]{right:max(8px,env(safe-area-inset-right))}
#menu .set label,#menu .set #qRow{display:flex;align-items:center;gap:10px;min-height:var(--tap);flex-wrap:wrap}
#menu .set label input[type=checkbox]{width:26px;height:26px;flex:0 0 auto;accent-color:#00f0ff;margin:0}
#menu .set label input[type=checkbox]{touch-action:manipulation}
#menu input[type=range]{height:30px;padding:11px 0;box-sizing:border-box;background-clip:content-box;box-shadow:none;touch-action:pan-y;margin:0}
#menu .maps{scroll-snap-type:x proximity;overscroll-behavior-x:contain;padding-bottom:6px}
#menu .mapc{scroll-snap-align:start;flex:0 0 auto;touch-action:pan-x pan-y}
.fcard{min-height:var(--tap);touch-action:manipulation}
#menu #diffRow,#menu #qRow,#menu #classRow{display:flex;flex-wrap:wrap;gap:8px}
#menu #qRow .chip{flex:1 1 clamp(84px,24vw,130px)}
#menu #diffRow .chip{flex:1 1 clamp(72px,20vw,120px)}
@media (max-height:480px){#menu .logo h1{font-size:24px}#menu .logo{padding-top:calc(8px + env(safe-area-inset-top));padding-bottom:6px}.fcard small{display:none}.fcard{min-height:var(--tap)}}
@media (hover:none){#menu .chip:hover,.fcard:hover{filter:none;transform:none}}
`;
  document.head.appendChild(st);
}

// ---- v12e55: HUD touch targets never below 44px (centres stay put), safe-area aware corners ----
{
  const st = document.createElement('style'); st.id = 'hudMin';
  st.textContent = `
html body.touch #btnRel[id],html body.touch #btnZoom[id],html body.touch #btnSwap[id]{width:max(44px,calc(var(--u)*50px))!important;height:max(44px,calc(var(--u)*50px))!important;margin:calc((max(44px,var(--u)*50px) - var(--u)*50px)/-2)!important}
html body.touch #btnJump[id]{width:max(46px,calc(var(--u)*54px))!important;height:max(46px,calc(var(--u)*54px))!important}
html body.touch #btnPing[id],html body.touch #btnLight[id]{width:max(44px,calc(var(--u)*38px))!important;height:max(44px,calc(var(--u)*38px))!important}
html body.touch #camBtn[id],html body.touch #menuBtn[id]{width:44px!important;height:44px!important}
html body.touch #menuBtn[id]{left:max(14px,env(safe-area-inset-left))}
html body.touch #camBtn[id]{right:max(14px,env(safe-area-inset-right))!important}
html body.touch #btnFire[id]{margin-right:env(safe-area-inset-right)}
html body.touch #joy[id]{margin-left:env(safe-area-inset-left)}
@media (orientation:landscape){html body.touch #btnPing[id]{left:calc(var(--u)*146px + 4px)!important}html body.touch #btnLight[id]{left:calc(var(--u)*146px + 4px)!important;bottom:calc(var(--bp) + 84px + var(--u)*8px + 52px)!important}}
`;
  document.head.appendChild(st);
}

// ---- v12e56: everything about playing with friends or vs the computer lives inside the Co-op tab. ----
{
  const flow = $('flow'), mp = $('mp'), btns = $('mpBtns'), modeRow = $('modeRow'), mapRow = $('mapRow'), diffRow = $('diffRow'), play = $('play');
  if (flow && mp && btns && modeRow && mapRow && diffRow && play) {
    const MODES = [['campaign', 'Campaign'], ['story', 'Story'], ['defense', 'Base defense'], ['endless', 'Endless'], ['rush', 'Boss rush'], ['daily', 'Daily challenge'], ['pvp', 'PvP arena'], ['teams', 'Team PvP']];
    const old = [...flow.querySelectorAll('.fh,.fgrid')]; // Home keeps solo cards; friends group becomes one door to Co-op
    if (old[2]) { old[2].remove(); old[3].remove(); }
    if (old[3] === undefined && flow.querySelectorAll('.fh').length > 1) { /* already handled */ }
    const door = document.createElement('div');
    door.innerHTML = '<div class="fh">With friends or room games</div><div class="fgrid"><button type="button" class="fcard door" id="coopDoor"><span class="fi">' + ((window.SVGP && window.SVGP.smile) ? '<svg class="sv" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + window.SVGP.smile + '</svg>' : '') + '</span><b>Co-op &amp; rooms</b><small>Friends, PvP, team and room options</small></button></div>';
    flow.insertBefore(door, $('flowSum'));
    $('coopDoor').addEventListener('click', () => window.__setTab('coop'));

    const mk = (c, h) => { const d = document.createElement('div'); d.className = c; if (h) d.innerHTML = h; return d; };
    const hub = mk('chub');
    const who = mk('cwho', '<button type="button" class="fcard wh" data-who="solo"><b>Vs computer</b><small>Play alone against drones</small></button><button type="button" class="fcard wh" data-who="room"><b>With friends</b><small>Create or join a room</small></button>');
    const s0 = mk('cstep', '<div class="sec fs"><span class="n">1</span> Who plays</div>'); s0.appendChild(who);
    const s1 = mk('cstep', '<div class="sec fs"><span class="n">2</span> Game mode</div>');
    const g = mk('fgrid'); g.id = 'coopModes';
    g.innerHTML = MODES.map((m) => '<button type="button" class="fcard cm" data-cm="' + m[0] + '"><b>' + m[1] + '</b></button>').join('');
    s1.appendChild(g);
    const note = mk('sm'); note.id = 'coopNote'; s1.appendChild(note);
    const s2 = mk('cstep', '<div class="sec fs"><span class="n">3</span> Arena and difficulty</div>');
    const row = mk('csel');
    const selA = document.createElement('select'); selA.id = 'coopArena'; selA.className = 'inp'; selA.setAttribute('aria-label', 'Arena');
    const selD = document.createElement('select'); selD.id = 'coopDiff'; selD.className = 'inp'; selD.setAttribute('aria-label', 'Difficulty');
    const fill = () => {
      selA.innerHTML = [...mapRow.querySelectorAll('.mapc')].map((c) => '<option value="' + c.dataset.m + '">' + (c.querySelector('b') ? c.querySelector('b').textContent : c.dataset.m) + '</option>').join('');
      selD.innerHTML = [...diffRow.querySelectorAll('.chip[data-d]')].map((c) => '<option value="' + c.dataset.d + '">' + c.dataset.d + '</option>').join('');
    };
    fill();
    row.appendChild(selA); row.appendChild(selD); s2.appendChild(row);
    const sumEl = mk('flowSumC'); sumEl.id = 'coopSum';
    hub.appendChild(s0); hub.appendChild(s1); hub.appendChild(s2);
    const go = document.createElement('button'); go.type = 'button'; go.id = 'coopGo'; go.className = 'chip'; hub.appendChild(sumEl); hub.appendChild(go);
    mp.insertBefore(hub, mp.firstChild);

    // old coop steps (name, host or join, room) only show for "With friends"; renumber them 4, 5, 6
    const steps = [...btns.querySelectorAll('.cstep')];
    const lobbyStep = $('lobby') && $('lobby').closest('.cstep');
    const room = [...steps, lobbyStep].filter(Boolean);
    room.forEach((s, i) => { const n = s.querySelector('.sec .n'); if (n) n.textContent = 4 + i; });
    const rm = mk('croom'); room.forEach((s) => rm.appendChild(s)); mp.appendChild(rm);

    let w = localStorage.getItem('nb10who') || 'solo'; if (/[?&]room=/.test(location.search)) w = 'room';
    const cur = () => { const on = modeRow.querySelector('.chip.on'); return on ? on.dataset.mo : 'campaign'; };
    const nm = (id) => (MODES.find((m) => m[0] === id) || [0, id])[1];
    const refresh = () => {
      const m = cur();
      if (w === 'solo' && (m === 'pvp' || m === 'teams')) { w = 'room'; localStorage.setItem('nb10who', w); }
      hub.querySelectorAll('.wh').forEach((b) => b.classList.toggle('on', b.dataset.who === w));
      g.querySelectorAll('.cm').forEach((b) => b.classList.toggle('on', b.dataset.cm === m));
      mp.dataset.who = w;
      const a = mapRow.querySelector('.mapc.on'), d = diffRow.querySelector('.chip.on');
      if (a) selA.value = a.dataset.m; if (d) selD.value = d.dataset.d;
      note.textContent = (m === 'pvp' || m === 'teams') ? 'Versus modes need a room with friends.' : (w === 'room' ? 'The host picks the mode, arena and difficulty, then taps PLAY when everyone is in.' : 'Playing alone against the computer.');
      sumEl.textContent = (w === 'room' ? 'Room' : 'Solo') + '  \u00b7  ' + nm(m) + '  \u00b7  ' + (a && a.querySelector('b') ? a.querySelector('b').textContent : '') + '  \u00b7  ' + (d ? d.dataset.d : '');
      go.textContent = w === 'room' ? 'START ROOM GAME' : 'START';
      const cmEl = $('coopMode'); if (cmEl) cmEl.textContent = '';
    };
    who.addEventListener('click', (e) => { const b = e.target.closest('.wh'); if (!b) return; w = b.dataset.who; localStorage.setItem('nb10who', w); if (w === 'solo' && (cur() === 'pvp' || cur() === 'teams')) { const c = modeRow.querySelector('[data-mo="campaign"]'); if (c) c.click(); } setTimeout(refresh, 50); });
    g.addEventListener('click', (e) => { const b = e.target.closest('.cm'); if (!b) return; const id = b.dataset.cm; if ((id === 'pvp' || id === 'teams') && w === 'solo') { w = 'room'; localStorage.setItem('nb10who', w); } const chip = modeRow.querySelector('[data-mo="' + id + '"]'); if (chip) chip.click(); setTimeout(refresh, 50); });
    selA.addEventListener('change', () => { const c = mapRow.querySelector('.mapc[data-m="' + selA.value + '"]'); if (c) c.click(); setTimeout(refresh, 50); });
    selD.addEventListener('change', () => { const c = diffRow.querySelector('.chip[data-d="' + selD.value + '"]'); if (c) c.click(); setTimeout(refresh, 50); });
    go.addEventListener('click', () => play.click());
    [modeRow, mapRow, diffRow].forEach((r) => new MutationObserver(refresh).observe(r, { attributes: true, subtree: true, attributeFilter: ['class'] }));
    const rsum = mk('roomSum'); rsum.id = 'roomSum'; rm.insertBefore(rsum, rm.firstChild);
    const rs = () => {
      const code = ($('roomCode') && $('roomCode').textContent.trim()) || '', pl = $('plist') ? $('plist').children.length : 0, m = nm(cur());
      rsum.textContent = code ? ('Room ' + code + '  \u00b7  ' + pl + (pl === 1 ? ' player' : ' players') + '  \u00b7  ' + m) : ('No room yet  \u00b7  ' + m);
      rsum.classList.toggle('live', !!code);
    };
    ['roomCode', 'plist'].forEach((id) => { const e = $(id); if (e) new MutationObserver(rs).observe(e, { childList: true, subtree: true, characterData: true }); });
    [modeRow].forEach((r) => new MutationObserver(rs).observe(r, { attributes: true, subtree: true, attributeFilter: ['class'] }));
    rs(); refresh();

    const st = document.createElement('style'); st.id = 'hubCss';
    st.textContent = `
.cwho{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.cwho .fcard{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:2px;min-height:58px}
#coopModes .cm{display:flex;align-items:center;justify-content:center;min-height:var(--tap,44px);text-align:center}
#coopModes{grid-template-columns:repeat(auto-fill,minmax(clamp(120px,36vw,170px),1fr))}
#coopNote{margin:6px 2px 0;font:700 12px/1.25 system-ui,sans-serif;color:#a79fbd;text-transform:none;letter-spacing:0}
.csel{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.csel select{width:100%;min-height:44px;box-sizing:border-box;text-transform:capitalize}
#coopSum{margin:12px 0 8px;padding:8px 12px;border-radius:12px;background:rgba(255,255,255,.05);border:1px dashed var(--edge);font:800 13px/1.2 system-ui,sans-serif;text-align:center;color:#ffd9a8;text-transform:capitalize}
#coopGo{display:flex;width:100%;min-height:52px;font-size:15px;letter-spacing:.1em;background:linear-gradient(180deg,#ff9a4d,#e8631f);border-color:#ffb25a;color:#fff}
#mp[data-who=solo] .croom{display:none!important}
#mp[data-who=room] #coopGo{display:none}
.croom{margin-top:6px}
#mp #mpBtns{display:none!important}
body.menuopen #netChip,body.menuopen #micWrap{display:none!important}
#mp #mpStatus{font:600 12px/1.35 system-ui,sans-serif!important;color:#a79fbd;text-transform:none;margin:6px 2px 0!important}
#mp #roomCode{font-size:clamp(26px,8vw,34px)}
#roomSum{margin:0 0 8px;padding:8px 12px;border-radius:12px;background:rgba(255,255,255,.05);border:1px dashed var(--edge);font:800 13px/1.2 system-ui,sans-serif;text-align:center;color:#a79fbd}
#roomSum.live{color:#9dffb8;border-color:#3ddc84;border-style:solid}
.fcard:focus{outline:none}.fcard:focus-visible{outline:2px solid #4fd6ff;outline-offset:2px}
html body .fcard:not(.on):focus{border-color:var(--edge)}

`;
    document.head.appendChild(st);
  }
}

// ---- v12e58: in-game top HUD declutter in co-op: status chip to bottom centre, emotes collapse to one button ----
{
  const bar = $('emoBar');
  if (bar && !$('emoTog')) {
    const t = document.createElement('button'); t.type = 'button'; t.id = 'emoTog'; t.setAttribute('aria-label', 'Emotes'); t.textContent = '\u{1F600}';
    bar.insertBefore(t, bar.firstChild);
    t.addEventListener('click', (e) => { e.stopPropagation(); bar.classList.toggle('open'); });
    bar.addEventListener('click', (e) => { if (e.target !== t && e.target.closest('button')) setTimeout(() => bar.classList.remove('open'), 150); });
    const st = document.createElement('style'); st.id = 'hudTop';
    st.textContent = `
#emoBar[id]{left:auto;right:max(66px,calc(env(safe-area-inset-right) + 66px));top:calc(158px + env(safe-area-inset-top));transform:none;padding:0;border-radius:22px;flex-direction:row-reverse;align-items:center;background:rgba(15,12,24,.7);border:1px solid var(--edge)}
#emoBar[id] #emoTog{width:44px;height:44px;font-size:22px;padding:0}
#emoBar[id] button:not(#emoTog){display:none;width:40px;height:44px}
#emoBar[id].open button:not(#emoTog){display:block}
#emoBar[id].open{max-width:calc(100vw - 80px);overflow-x:auto}
html body.touch #netChip[id]{position:fixed;left:50%;right:auto;top:auto;bottom:calc(var(--bp,48px) + 40px);transform:translateX(-50%);font:700 10px/1.2 system-ui,sans-serif;padding:3px 9px;max-width:min(46vw,260px);text-align:center;white-space:normal;z-index:56;pointer-events:none}
@media (orientation:landscape){html body.touch #emoBar[id]{top:calc(8px + env(safe-area-inset-top));right:calc(max(14px,env(safe-area-inset-right)) + 190px)}}
@media (orientation:landscape){html body.touch #micWrap{top:calc(8px + env(safe-area-inset-top))!important;right:calc(max(14px,env(safe-area-inset-right)) + 256px)!important}}
@media (max-width:430px) and (orientation:portrait){html body.touch #micWrap{top:calc(214px + env(safe-area-inset-top))!important}}
`;
    document.head.appendChild(st);
  }
}

// ---- v12e59: buff chip position ----
{
  const st = document.createElement('style'); st.id = 'buffCss';
  st.textContent = `#buffChip{display:none;position:fixed;left:50%;transform:translateX(-50%);top:calc(64px + env(safe-area-inset-top));z-index:56;pointer-events:none;font:800 11px/1.2 system-ui,sans-serif;letter-spacing:.06em;padding:4px 10px;border-radius:12px;background:rgba(15,12,24,.72);border:1px solid #9aa8ff;color:#e6e9ff;white-space:nowrap}body.menuopen #buffChip{display:none!important}@media (orientation:portrait){#buffChip{top:calc(158px + env(safe-area-inset-top))}}`;
  document.head.appendChild(st);
}

// ---- v12e102: neon real buttons for external menus (approved redesign). ----
// Appended last, so these rules win ties over the shell styles above.
// In-game touch controls (.tbtn, #btnFire, #btnJump, #btnRel, #joy, #abBtn,
// #revBtn, #camBtn, #swapBtn) are NOT touched here.
{
  const st = document.createElement('style'); st.id = 'nbNeon';
  st.textContent = `
#menu .chip,#shop .chip{border:2px solid #00f0ff;background:linear-gradient(180deg,#0b2a33,#06121a);color:#eaffff;box-shadow:0 0 0 1px rgba(0,240,255,.25),0 0 14px rgba(0,240,255,.35),inset 0 1px 0 rgba(255,255,255,.22),inset 0 -3px 0 rgba(0,0,0,.5),0 3px 0 #03222b;text-shadow:0 0 10px rgba(0,240,255,.7)}
#menu .chip:hover,#shop .chip:hover{filter:brightness(1.15)}
#menu .chip:active,#shop .chip:active{transform:translateY(3px) scale(.97);box-shadow:0 0 0 1px rgba(0,240,255,.3),0 0 8px rgba(0,240,255,.45),inset 0 2px 8px rgba(0,0,0,.6),0 1px 0 #03222b}
#menu .chip.on,#shop .chip.on{border-color:#ff2d95;background:linear-gradient(180deg,#ff5cab,#c4005e);color:#fff;box-shadow:0 0 0 1px rgba(255,45,149,.4),0 0 18px rgba(255,45,149,.6),inset 0 1px 0 rgba(255,255,255,.35),inset 0 -3px 0 rgba(0,0,0,.45),0 3px 0 #4d0023;text-shadow:0 0 10px rgba(255,255,255,.7)}
#menu .mapc{border:2px solid #00f0ff;background:linear-gradient(180deg,#0b2a33,#06121a);box-shadow:0 0 0 1px rgba(0,240,255,.2),0 0 14px rgba(0,240,255,.3),inset 0 1px 0 rgba(255,255,255,.15),0 3px 0 #03222b}
#menu .mapc:active{transform:translateY(3px) scale(.97)}
#menu .mapc.on{border-color:#ff2d95;box-shadow:0 0 0 1px rgba(255,45,149,.4),0 0 18px rgba(255,45,149,.55),0 3px 0 #4d0023;transform:translateY(-3px)}
#menuTools button{border-color:#00f0ff}
.fcard{border:2px solid #00f0ff;background:linear-gradient(180deg,#0b2a33,#06121a);box-shadow:0 0 0 1px rgba(0,240,255,.2),0 0 14px rgba(0,240,255,.3),inset 0 1px 0 rgba(255,255,255,.15),0 3px 0 #03222b}
.fcard .fi{color:#00f0ff;text-shadow:0 0 10px rgba(0,240,255,.7)}
.fcard:active{transform:translateY(3px) scale(.97);box-shadow:0 0 8px rgba(0,240,255,.4),0 1px 0 #03222b}
.fcard.on{border-color:#ff2d95;background:linear-gradient(180deg,#3a0a26,#160510);box-shadow:0 0 0 1px rgba(255,45,149,.4),0 0 18px rgba(255,45,149,.55),0 3px 0 #4d0023}
#coopGo{border-color:#ff2d95;background:linear-gradient(180deg,#ff5cab,#c4005e 55%,#7a0038);color:#fff;box-shadow:0 0 0 1px rgba(255,45,149,.35),0 0 18px rgba(255,45,149,.5),inset 0 1px 0 rgba(255,255,255,.35),inset 0 -3px 0 rgba(0,0,0,.45),0 3px 0 #4d0023;text-shadow:0 0 12px rgba(255,255,255,.65)}
#coopGo:active{transform:translateY(3px) scale(.98)}
#shellNav .nv{color:#bfefff}
#shellNav .nv:active{transform:translateY(2px) scale(.94)}
#shellNav .nv.on{color:#fff;background:linear-gradient(180deg,rgba(255,45,149,.38),rgba(196,0,94,.3));box-shadow:inset 0 0 0 1px rgba(255,45,149,.65),0 0 14px rgba(255,45,149,.45)}
#shellNav #play{border:2px solid #ff2d95;background:radial-gradient(circle at 35% 30%,#ff6fb1,#c4005e 55%,#5c002e);color:#fff;box-shadow:0 0 0 1px rgba(255,45,149,.4),0 0 26px rgba(255,45,149,.65),inset 0 2px 0 rgba(255,255,255,.4),inset 0 -6px 0 rgba(0,0,0,.45),0 5px 0 #4d0023;text-shadow:0 0 12px rgba(255,255,255,.7)}
#shellNav #play:active{transform:translateY(4px);box-shadow:0 0 0 1px rgba(255,45,149,.4),0 0 12px rgba(255,45,149,.55),inset 0 2px 8px rgba(0,0,0,.6),0 1px 0 #4d0023}
#menuBtn{border:2px solid #00f0ff;background:linear-gradient(180deg,#0b2a33,#06121a);box-shadow:0 0 14px rgba(0,240,255,.45),inset 0 1px 0 rgba(255,255,255,.25),inset 0 -3px 0 rgba(0,0,0,.5);width:44px;height:44px}
#menuBtn:active{transform:translateY(2px) scale(.94)}
#menuPop button{border:2px solid #00f0ff;background:linear-gradient(180deg,#0b2a33,#06121a);box-shadow:0 0 12px rgba(0,240,255,.4),inset 0 1px 0 rgba(255,255,255,.22),inset 0 -3px 0 rgba(0,0,0,.5);width:44px;height:44px}
#menuPop button:active{transform:translateY(2px) scale(.92)}
body #hudGear,body #hudSet,body #fsBtn{border:2px solid #00f0ff;background:linear-gradient(180deg,#0b2a33,#06121a);color:#eaffff;box-shadow:0 0 14px rgba(0,240,255,.45),inset 0 1px 0 rgba(255,255,255,.25),inset 0 -3px 0 rgba(0,0,0,.5);text-shadow:0 0 10px rgba(0,240,255,.7)}
body #hudGear:active,body #hudSet:active,body #fsBtn:active{transform:translateY(2px) scale(.94)}
body #btnPause{border-color:#00f0ff;background:radial-gradient(circle at 50% 35%,rgba(0,240,255,.45),rgba(6,18,26,.85));box-shadow:inset 0 0 14px rgba(0,240,255,.35),0 0 16px rgba(0,240,255,.55),0 3px 0 #03222b}
body #btnPause:active{transform:translateY(2px) scale(.94);box-shadow:inset 0 0 14px rgba(0,240,255,.5),0 0 8px rgba(0,240,255,.5),0 1px 0 #03222b}
`;
  document.head.appendChild(st);
}

// ---- v12e103 (v2): unified UX/UI identity. One palette, one font, one button system.
// Appended last, so these rules win ties over every shell style above.
// Game logic untouched. In-game control POSITIONS untouched (clarity-only restyle).
{
  const st = document.createElement('style'); st.id = 'nbV2';
  st.textContent = `
:root{--nb-cyan:#00f0ff;--nb-pink:#ff2d95;--nb-dark:#05060f;--nb-green:#00ff9d;--nb-danger:#ff3b30;--nb-gold:#ffd23f;--nb-font:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;--accent:#00f0ff}
html,body{background:#05060f;font-family:var(--nb-font)}
button,.chip,.mapc,.item,.fcard,.nv,input,select{font-family:var(--nb-font)}
/* title: cyan -> pink, no more orange */
#menu .card h1,#shop .card h1{background:linear-gradient(90deg,#00f0ff,#ff2d95);-webkit-background-clip:text;background-clip:text;color:transparent;animation:nbGlow 3s ease-in-out infinite alternate}
@keyframes nbGlow{from{filter:drop-shadow(0 0 10px rgba(0,240,255,.35))}to{filter:drop-shadow(0 0 24px rgba(255,45,149,.6))}}
#menu .logo .tag{color:#00f0ff}
/* section headings, one style; step numbers go cyan too */
.sec{color:#8ef6ff!important;letter-spacing:.18em}
.fs .n{background:rgba(0,240,255,.18);border-color:#00f0ff}
/* PLAY: the biggest first action, gentle pulse so the eye lands on it */
#shellNav #play{animation:nbPlayPulse 2.2s ease-in-out infinite}
@keyframes nbPlayPulse{0%,100%{box-shadow:0 0 0 1px rgba(255,45,149,.4),0 0 22px rgba(255,45,149,.55),inset 0 2px 0 rgba(255,255,255,.4),inset 0 -6px 0 rgba(0,0,0,.45),0 5px 0 #4d0023}50%{box-shadow:0 0 0 1px rgba(255,45,149,.55),0 0 38px rgba(255,45,149,.85),inset 0 2px 0 rgba(255,255,255,.4),inset 0 -6px 0 rgba(0,0,0,.45),0 5px 0 #4d0023}}
/* danger: destructive actions only (reset buttons) */
#kbReset{border-color:#ff3b30!important;color:#ff9a94!important;background:linear-gradient(180deg,rgba(255,59,48,.16),rgba(255,59,48,.05))!important;box-shadow:0 0 12px rgba(255,59,48,.3)!important}
#edReset{border-color:#ff3b30!important}
/* disabled: one clear dimmed state everywhere */
.chip:disabled,.mapc:disabled,.fcard:disabled,button:disabled{opacity:.38!important;filter:grayscale(.6);box-shadow:none!important;cursor:not-allowed}
#shop .item.no{border-style:dashed;opacity:.38}
/* menu panels: one glass card look */
details.panel{background:linear-gradient(180deg,rgba(0,240,255,.05),rgba(0,240,255,.02))!important;border:1px solid rgba(0,240,255,.25)!important;border-radius:14px!important;padding:10px 12px!important}
/* pop menu border */
#menuPop{border:2px solid #00f0ff!important;box-shadow:0 0 18px rgba(0,240,255,.4)!important}
/* room code */
#mp #roomCode{color:#00f0ff;text-shadow:0 0 14px rgba(0,240,255,.7)}
/* HUD panels: cyan-tinted edge */
body .tl,body .tr,body .bl,body .br{border-color:rgba(0,240,255,.28)}
/* low health: number turns red, bar turns red */
body.lowhp #hp{color:#ff5a5a;text-shadow:0 0 14px rgba(255,60,60,.8)}
#hpbar.low i,#hpbar.lowhp i{background:linear-gradient(90deg,#ff3b30,#ff7a5a)}
/* low ammo: amber number, red reserve */
body.lowammo #ammo{color:#ffb04a;text-shadow:0 0 12px rgba(255,176,74,.7)}
body.lowammo #res{color:#ff5a5a}
/* combo goes pink (was orange); overdrive stays gold */
#combo{color:#ff5cab;text-shadow:0 0 12px rgba(255,45,149,.6)}
#combobar i{background:#ff2d95;box-shadow:0 0 10px rgba(255,45,149,.7)}
body.od #combo{color:#fff04a;text-shadow:0 0 12px #ffb000}
body.od #combobar i{background:#fff04a!important;box-shadow:0 0 12px #ffd23f}
/* wave banner + wave progress: cyan -> pink */
#msg{background:linear-gradient(90deg,#00f0ff,#ff2d95);-webkit-background-clip:text;background-clip:text;color:transparent}
#wprog i{background:linear-gradient(90deg,#00f0ff,#ff2d95);box-shadow:0 0 8px rgba(0,240,255,.6)}
/* radar + weapon bar: cyan selection */
#radar{border-color:rgba(0,240,255,.55)}
#wl span.on{color:#fff;border-color:#00f0ff;background:rgba(0,240,255,.25);box-shadow:0 0 12px rgba(0,240,255,.4)}
/* boss label */
#bossbar .sm{color:#ff8fe8;letter-spacing:.14em}
/* joystick: cyan ring, same place and size */
#joy{border-color:rgba(0,240,255,.45)}
#knob{background:rgba(0,240,255,.45)}
/* ability ready: cyan (was orange) */
#abBtn.rdy{border-color:#00f0ff;box-shadow:0 0 14px rgba(0,240,255,.55)}
/* buff + net chips */
#buffChip{border-color:rgba(0,240,255,.6);color:#d6fbff}
#netChip{border-color:rgba(0,240,255,.4)}
`;
  document.head.appendChild(st);
}

// ---- v12e103 (v2): feel. Haptics + click sound for shell-created buttons the
// game.js click listener does not cover (.fcard, #menuBtn, #menuPop, #abBtn,
// #revBtn, camera/swap/fullscreen/gear/set, emotes). Buttons game.js already
// covers (.btn/.chip/.mapc/.item/.nv/...) are excluded so the click never
// plays twice. No new audio assets: uses the game's own sfx('ui').
{
  const COVERED = '.btn,.chip,.mapc,.item,summary,.nv,#menuTools button';
  const EXTRA = '.fcard,#menuBtn,#menuPop button,#abBtn,#revBtn,#camBtn,#swapBtn,#fsBtn,#hudGear,#hudSet,#emoBar button,#emoTog,#tut .tx';
  const buzz = () => { try { if ('ontouchstart' in window && navigator.vibrate) navigator.vibrate(8); } catch (e) {} };
  const click = () => { try { const G = window.__game; if (G && G.sfx && G.getAC && G.getAC()) G.sfx('ui', 0.4); } catch (e) {} };
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest(EXTRA);
    if (!b || b.closest(COVERED)) return;
    buzz();
  }, true);
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest(EXTRA);
    if (!b || b.closest(COVERED)) return;
    click();
  }, true);
}
