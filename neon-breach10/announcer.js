// v12e127: announcer voice. Headshot, multi kills, killing sprees and other players' names, spoken with the phone's own voice.
(function () {
  const K = 'nb10ann'; let on = true; try { on = localStorage.getItem(K) !== '0'; } catch (e) {}
  const hasTTS = () => !!window.speechSynthesis && !!window.SpeechSynthesisUtterance;
  let lastSay = 0, multi = 0, multiT = 0;
  const speak = (t, pri) => {
    if (!hasTTS() || !on) return; const n = performance.now(); if (!pri && n - lastSay < 1800) return; lastSay = n;
    try { if (pri) speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; u.rate = 1.12; u.pitch = 0.8; u.volume = 0.9; speechSynthesis.speak(u); } catch (e) {}
  };
  const MULTI = { 2: 'Double kill', 3: 'Triple kill', 4: 'Multi kill', 5: 'Mega kill', 6: 'Monster kill' };
  const hook = () => {
    if (!window.__kfShow || window.__kfShow.__ann) return false;
    const orig = window.__kfShow;
    window.__kfShow = function (m) {
      try {
        const me = m && m.n === 'You', nm = String((m && m.n) || '').replace(/[^\w \-]/g, '').slice(0, 14);
        const t = performance.now(); if (t - multiT > 3200) multi = 0; multiT = t;
        if (me) { multi++; const S = window.__game && window.__game.state, c = S ? S.combo : 0;
          if (m.b) speak('Boss down', 1); else if (c === 5) speak('Killing spree', 1); else if (c === 10) speak('Unstoppable', 1); else if (c === 20) speak('Godlike', 1); else if (MULTI[multi]) speak(MULTI[multi], 1); else if (m.h) speak('Headshot'); }
        else if (nm && window.__game && window.__game.net && window.__game.net.mode !== 'solo') speak(nm + (m.h ? ' headshot' : ' scores'));
      } catch (e) {}
      return orig.apply(this, arguments);
    };
    window.__kfShow.__ann = 1; return true;
  };
  const w = setInterval(() => { if (hook()) clearInterval(w); }, 500);
  const w2 = setInterval(() => {
    const sel = document.querySelector('#nbHome .sel'); if (!sel || !hasTTS()) return; clearInterval(w2);
    const h = document.createElement('div'); h.className = 'sc'; h.id = 'nbhAnn';
    h.innerHTML = '<div class="ic" style="width:46px;height:46px;border-radius:12px;display:grid;place-items:center;background:rgba(255,138,61,.16);flex:0 0 auto"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/></svg></div><div class="tx"><small>Announcer</small><b></b></div><button type="button" style="min-width:64px;height:40px;border-radius:12px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:#fff;font:800 12px system-ui;letter-spacing:.12em;white-space:nowrap;width:auto"></button>';
    sel.appendChild(h);
    const d = () => { h.querySelector('b').textContent = on ? 'On' : 'Off'; h.querySelector('button').textContent = on ? 'OFF' : 'ON'; };
    h.addEventListener('click', () => { on = !on; try { localStorage.setItem(K, on ? '1' : '0'); } catch (e) {} d(); if (on) speak('Announcer on', 1); }); d();
  }, 500);
})();
