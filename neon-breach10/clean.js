// v12e111: clean HUD (less text). Default ON. Toggle on home screen or press H.
(function () {
  const KEY = 'nb10clean2';
  let on = false; try { const v = localStorage.getItem(KEY); if (v !== null) on = v === '1'; } catch (e) {}
  const css = document.createElement('style');
  css.textContent = `
body.nbclean #hud .tr,body.nbclean #kfeed,body.nbclean #verTag,body.nbclean #hudGear,body.nbclean #hudSet,body.nbclean #sub,body.nbclean #dashI,body.nbclean #goalL,body.nbclean #goalP,body.nbclean #abCd,body.nbclean #toast{display:none!important}
body.nbclean #hud .tl .sm,body.nbclean #hud .bl .sm .t,body.nbclean #hud .br .sm,body.nbclean #wl small,body.nbclean #wl kbd,body.nbclean #left{display:none!important}
body.nbclean #wl span.lock{display:none!important}
body.nbclean #wl{opacity:.8}
body.nbclean #wl span:not(.on){opacity:.55}
body.nbclean #msg{font-size:min(7vw,34px)!important}
body.nbclean #nbDaily .dq,body.nbclean #nbHome .sub,body.nbclean #nbHome .stats{display:none!important}
body.nbclean #nbHome .sc .tx em,body.nbclean #nbhXh .tx em{display:none}
body.nbclean #tut .st small,body.nbclean #tut .st span:not([data-i]):not(.ic){opacity:.8}
body.nbclean #tut .tc .st b+*{display:none}
#nbhClean .tx b{font-size:clamp(15px,2vw,20px)}
`;
  document.head.appendChild(css);
  const apply = () => { document.body.classList.toggle('nbclean', on); try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {} };
  apply();
  window.__nbClean = () => on;
  const fl = document.getElementById('fl');
  if (fl) new MutationObserver((ms) => { if (!on) return; ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1 && !/^[0-9]+!?$/.test((n.textContent || '').trim())) n.remove(); })); }).observe(fl, { childList: true });
  document.addEventListener('keydown', (e) => { if ((e.key === 'h' || e.key === 'H') && !/INPUT|TEXTAREA/.test((e.target || {}).tagName || '')) { on = !on; apply(); const c = document.getElementById('nbhClean'); if (c) c.dispatchEvent(new Event('nbdraw')); } });
  const wait = setInterval(() => {
    const sel = document.querySelector('#nbHome .sel'); if (!sel) return; clearInterval(wait);
    const c = document.createElement('div'); c.className = 'sc'; c.id = 'nbhClean';
    c.innerHTML = '<div class="ic">' + '<svg class="sv" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M4 12h10M4 17h6"/></svg>' + '</div><div class="tx"><small>On-screen text</small><b></b></div><button type="button" style="width:auto;padding:0 16px;font:800 12px system-ui,sans-serif;letter-spacing:.1em">SWITCH</button>';
    sel.appendChild(c);
    const draw = () => { c.querySelector('b').textContent = on ? 'Clean (minimal)' : 'Full HUD'; };
    c.addEventListener('click', (e) => { if (e.target.closest('button')) { on = !on; apply(); draw(); } });
    c.addEventListener('nbdraw', draw); draw();
  }, 400);
})();
