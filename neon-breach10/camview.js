// v12e149: camera view option (Normal first person / Near third person / Far third person)
(function () {
  const MODES = [['fp', 'Normal', 'FIRST PERSON'], ['near', 'Near', 'THIRD PERSON - CLOSE'], ['far', 'Far', 'THIRD PERSON - FAR']];
  const KEY = 'nb10cam';
  let m = 'fp';
  try { m = JSON.parse(localStorage.getItem(KEY) || '"fp"'); } catch (e) {}
  const G = () => window.__game;
  const apply = () => { const g = G(); if (g && g.settings) g.settings.cam = m; };
  setInterval(apply, 400); setTimeout(apply, 800);
  setInterval(() => { const g = G(); if (g && g.state && g.state.phase !== 'play' && window.__tpcHide) window.__tpcHide(); }, 600);
  const wait = setInterval(() => {
    const sel = document.querySelector('#nbHome .sel'); if (!sel) return; clearInterval(wait);
    const css = document.createElement('style');
    css.textContent = '#nbhCam .pv{width:56px;height:56px;border-radius:12px;background:rgba(0,0,0,.45);position:relative;flex:0 0 auto;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2);display:grid;place-items:center;font:900 22px system-ui;color:#7ce8ff}#nbhCam .tx em{font-style:normal;font-size:11px;color:#9a8fb8;letter-spacing:.08em}';
    document.head.appendChild(css);
    const c = document.createElement('div'); c.className = 'sc'; c.id = 'nbhCam';
    c.innerHTML = '<div class="pv">&#9096;</div><div class="tx"><small>Camera</small><b></b><em></em></div><button type="button" data-k="m" title="View">&#8635;</button>';
    sel.appendChild(c);
    const draw = () => { const i = MODES.findIndex((x) => x[0] === m); const M = MODES[i < 0 ? 0 : i]; c.querySelector('b').textContent = M[1]; c.querySelector('em').textContent = M[2]; };
    c.addEventListener('click', (e) => { const b = e.target.closest('button[data-k]'); if (!b) return; const i = MODES.findIndex((x) => x[0] === m); m = MODES[(i + 1) % MODES.length][0]; try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e2) {} apply(); draw(); });
    draw();
  }, 400);
})();
