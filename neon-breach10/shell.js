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
#shellNav .nv{flex:1 1 0;display:flex;flex-direction:column;align-items:center;gap:3px;padding:7px 2px;border:0;border-radius:14px;background:transparent;color:#a79fbd;font:700 10px/1 inherit;letter-spacing:.08em;text-transform:uppercase;cursor:pointer;transition:transform .14s var(--ease),color .18s,background .18s}
#shellNav .nv .sv{font-size:22px}
#shellNav .nv:active{transform:scale(.9)}
#shellNav .nv.on{color:#fff;background:rgba(255,138,61,.18);box-shadow:inset 0 0 0 1px rgba(255,138,61,.5)}
#shellNav #play{flex:0 0 auto;margin:-26px 4px 0;width:76px;height:76px;padding:0;border-radius:50%;display:grid;place-items:center;font-size:12px;box-shadow:0 5px 0 #a8501a,0 12px 28px rgba(255,120,50,.45)}
#shellNav #play .t{display:block!important;font-size:12px!important;margin:0;letter-spacing:.1em}
#shellNav #play .ic{font-size:26px;display:block;margin:0 auto -2px}
#shellNav #play:active{transform:translateY(4px);box-shadow:0 1px 0 #a8501a,0 4px 12px rgba(255,120,50,.35)}
@media (max-width:420px){#shellNav .nv{font-size:9px;letter-spacing:.04em}#menu .logo h1{font-size:28px}}
body.menuopen #verTag{display:none!important}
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
