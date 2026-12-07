// v12e114: career stats card on the home screen
(function () {
  const KEY = 'nb10career';
  let c = { runs: 0, kills: 0, hs: 0, shots: 0, hits: 0, time: 0, best: 0, wave: 0, combo: 0 };
  try { Object.assign(c, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const css = document.createElement('style');
  css.textContent = '#nbCareer{display:grid;grid-template-columns:repeat(4,auto);gap:4px 18px;max-width:460px;padding:10px 14px;border-radius:14px;background:rgba(18,14,32,.72);border:1px solid rgba(255,255,255,.12);font:700 11px system-ui,sans-serif;letter-spacing:.12em;color:#9a8fb8;text-transform:uppercase}#nbCareer b{display:block;font-size:18px;letter-spacing:.04em;color:#fff}#nbCareer .tt{grid-column:1/-1;color:#7ce8ff}body.nbres #nbCareer{display:none}@media (max-height:760px) and (min-aspect-ratio:1/1){#nbCareer{display:none}}';
  document.head.appendChild(css);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} };
  const fmtT = (s) => s >= 3600 ? Math.floor(s / 3600) + 'h ' + Math.floor(s % 3600 / 60) + 'm' : Math.floor(s / 60) + 'm';
  const render = () => {
    const hero = document.querySelector('#nbHome .hero'); if (!hero) return;
    let d = document.getElementById('nbCareer');
    if (!d) { d = document.createElement('div'); d.id = 'nbCareer'; const ref = document.getElementById('nbDaily'); hero.insertBefore(d, ref ? ref.nextSibling : null); }
    const acc = c.shots ? Math.round(100 * c.hits / c.shots) + '%' : '-';
    const cell = (l, v) => '<span>' + l + '<b>' + v + '</b></span>';
    d.innerHTML = '<div class="tt">CAREER</div>' + cell('Runs', c.runs) + cell('Kills', c.kills) + cell('Best score', c.best) + cell('Best wave', c.wave) + cell('Accuracy', acc) + cell('Headshots', c.hs) + cell('Best combo', c.combo) + cell('Played', fmtT(c.time));
  };
  let counted = false;
  setInterval(() => {
    const over = document.body.classList.contains('nbres'), g = window.__game, s = g && g.state;
    if (over && !counted && s && (s.kills || s.shots || s.time > 5)) {
      counted = true; c.runs++; c.kills += s.kills | 0; c.hs += s.headshots | 0; c.shots += s.shots | 0; c.hits += s.hits | 0; c.time += Math.round(s.time || 0);
      c.best = Math.max(c.best, s.score | 0); c.wave = Math.max(c.wave, s.wave | 0); c.combo = Math.max(c.combo, s.bestCombo | 0); save();
    }
    if (!over) counted = false;
    render();
  }, 1000);
  window.__nbCareer = c;
})();
