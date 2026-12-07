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
