// v12e119: adaptive performance. Weak phones start on low quality, and quality drops further if FPS stays low.
(function () {
  const LV = ['ultra', 'high', 'med', 'low'];
  const cores = navigator.hardwareConcurrency || 8, mem = navigator.deviceMemory || 8;
  const weak = cores <= 4 || mem <= 3;
  let k = 'nb10perf', done = false; try { done = localStorage.getItem(k) === '1'; } catch (e) {}
  const chip = (q) => document.querySelector('#qRow .chip[data-q="' + q + '"]');
  if (weak && !done) { try { localStorage.setItem(k, '1'); } catch (e) {} const c = chip('low'); if (c) c.click(); }
  let frames = 0, t0 = performance.now(), bad = 0, note = null;
  function raf() { frames++; requestAnimationFrame(raf); } requestAnimationFrame(raf);
  setInterval(() => {
    const n = performance.now(), dt = n - t0, f = frames * 1000 / dt; frames = 0; t0 = n;
    const g = window.__game; if (!g || !g.state || g.state.phase !== 'play' || document.hidden || navigator.webdriver) { bad = 0; return; }
    bad = f < 28 ? bad + 1 : 0;
    if (bad >= 3) {
      bad = 0; const cur = (g.settings && g.settings.quality) || 'low'; const i = LV.indexOf(cur);
      if (i >= 0 && i < LV.length - 1) { const c = chip(LV[i + 1]); if (c) { c.click(); } }
      else if (cur === 'low') { const r = document.getElementById('renderer'); }
    }
  }, 2000);
})();
