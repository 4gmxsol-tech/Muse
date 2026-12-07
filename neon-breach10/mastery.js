// v12e115: weapon mastery (kills per weapon -> levels)
(function () {
  const KEY = 'nb10mast', T = [0, 20, 60, 140, 280, 500], NM = ['NEW', 'ROOKIE', 'SKILLED', 'VETERAN', 'ELITE', 'LEGEND'];
  let m = {}; try { m = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
  const lvl = (k) => { let l = 0; while (l < 5 && k >= T[l + 1]) l++; return l; };
  const css = document.createElement('style');
  css.textContent = '#nbMast{display:flex;flex-direction:column;gap:5px;max-width:460px;padding:10px 14px;border-radius:14px;background:rgba(18,14,32,.72);border:1px solid rgba(255,255,255,.12);font:700 11px system-ui,sans-serif;letter-spacing:.1em;color:#9a8fb8;text-transform:uppercase}#nbMast .tt{color:#ffd23f}#nbMast .w{display:grid;grid-template-columns:86px 1fr auto;align-items:center;gap:8px}#nbMast .w b{color:#fff;font-size:12px}#nbMast .bar{height:6px;border-radius:4px;background:rgba(255,255,255,.14);overflow:hidden}#nbMast .bar i{display:block;height:100%;background:linear-gradient(90deg,#ffd23f,#ff8a3d)}#nbMast .w em{font-style:normal;color:#ffd23f;min-width:70px;text-align:right}body.nbres #nbMast{display:none}@media (max-height:900px) and (min-aspect-ratio:1/1){#nbMast{display:none}}';
  document.head.appendChild(css);
  const render = () => {
    const hero = document.querySelector('#nbHome .hero'); if (!hero) return;
    let d = document.getElementById('nbMast');
    if (!d) { d = document.createElement('div'); d.id = 'nbMast'; const r = document.getElementById('nbCareer') || document.getElementById('nbDaily'); if (!r) return; hero.insertBefore(d, r.nextSibling); }
    const g = window.__game, W = (g && g.WEAPONS) || {};
    const rows = Object.keys(m).filter((k) => m[k] > 0 && W[k]).sort((a, b) => m[b] - m[a]).slice(0, 3);
    d.style.display = rows.length ? '' : 'none';
    d.innerHTML = '<div class="tt">WEAPON MASTERY</div>' + rows.map((k) => {
      const l = lvl(k.length ? m[k] : 0), nx = l < 5 ? T[l + 1] : T[5], pr = l < 5 ? (m[k] - T[l]) / (T[l + 1] - T[l]) : 1;
      return '<div class="w"><b>' + String(W[k].name).replace(/[<>&]/g, '') + '</b><div class="bar"><i style="width:' + Math.round(pr * 100) + '%"></i></div><em>' + '\u2605'.repeat(l) + ' ' + NM[l] + '</em></div>';
    }).join('');
  };
  const wrap = () => {
    const prev = window.__kfShow; if (!prev || prev.__m) return;
    const f = (x) => {
      prev(x);
      if (x && x.n === 'You' && x.w) {
        const b = lvl(m[x.w] || 0); m[x.w] = (m[x.w] || 0) + 1; const a = lvl(m[x.w]);
        try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {}
        if (a > b) { const W = (window.__game && window.__game.WEAPONS) || {}, feed = document.getElementById('kfeed'); if (feed) { const dv = document.createElement('div'); dv.className = 'lv'; dv.textContent = (W[x.w] ? W[x.w].name : x.w) + ' MASTERY \u00b7 ' + NM[a]; feed.appendChild(dv); setTimeout(() => dv.classList.add('out'), 5000); setTimeout(() => dv.remove(), 5600); } }
      }
    };
    f.__m = 1; window.__kfShow = f;
  };
  setInterval(() => { wrap(); render(); }, 1000);
  window.__nbMast = m;
  window.__nbStars = () => Object.keys(m).reduce((a, k) => a + lvl(m[k] || 0), 0);
})();
