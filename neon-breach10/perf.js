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
    const n = performance.now(), dt = n - t0, f = frames * 1000 / dt; frames = 0; t0 = n; window.__nbFps = f;
    const g = window.__game; if (!g || !g.state || g.state.phase !== 'play' || document.hidden || navigator.webdriver) { bad = 0; return; }
    bad = f < 28 ? bad + 1 : 0;
    if (bad >= 3) {
      bad = 0; const cur = (g.settings && g.settings.quality) || 'low'; const i = LV.indexOf(cur);
      if (i >= 0 && i < LV.length - 1) { const c = chip(LV[i + 1]); if (c) { c.click(); } }
      else if (cur === 'low') { const r = document.getElementById('renderer'); }
    }
  }, 2000);
})();
// v12e122: battery saver. 30 fps cap, low quality, no extra effects. Default on for touch devices, also on automatically when the battery is low and not charging.
(function () {
  const K = 'nb10bat'; let mode = null; try { mode = localStorage.getItem(K); } catch (e) {}
  const touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  let low = false, on = false;
  const apply = () => {
    const want = mode === 'on' || (mode !== 'off' && (touch || low)); on = want;
    window.__fpsCap = want ? 30 : 0;
    if (want) { const c = document.querySelector('#qRow .chip[data-q="low"]'); const cur = window.__game && window.__game.settings && window.__game.settings.quality; if (c && cur && cur !== 'low') c.click(); const fx = document.getElementById('sFx'); if (fx && fx.checked) fx.click(); }
    const b = document.getElementById('nbBat'); if (b) { b.querySelector('span').textContent = want ? 'Saver ON' : 'Saver OFF'; b.style.borderColor = want ? '#6aff9a' : ''; }
  };
  if (navigator.getBattery) navigator.getBattery().then((bt) => { const u = () => { low = bt.level < 0.3 && !bt.charging; apply(); }; bt.addEventListener('levelchange', u); bt.addEventListener('chargingchange', u); u(); }).catch(() => {});
  const wire = () => {
    const d = document.querySelector('#nbHome .dock'); if (!d || document.getElementById('nbBat')) return;
    const b = document.createElement('button'); b.type = 'button'; b.id = 'nbBat'; b.innerHTML = '<span></span>';
    b.addEventListener('click', () => { mode = on ? 'off' : 'on'; try { localStorage.setItem(K, mode); } catch (e) {} apply(); });
    d.appendChild(b); apply();
  };
  setInterval(wire, 700); setTimeout(apply, 1500);
})();
// v12e145: FPS counter toggle. Shows a small live FPS pill, for checking performance on weak phones.
(function () {
  const K = 'nb10fps'; let on = false; try { on = localStorage.getItem(K) === '1'; } catch (e) {}
  let pill = null;
  const draw = () => {
    if (on && !pill) { pill = document.createElement('div'); pill.id = 'nbFpsP'; pill.style.cssText = 'position:fixed;top:64px;left:10px;z-index:40;background:rgba(8,10,20,.8);border:1px solid rgba(124,232,255,.4);color:#7ce8ff;padding:3px 10px;border-radius:10px;font:800 12px system-ui;pointer-events:none'; document.body.appendChild(pill); }
    if (pill) pill.style.display = on ? 'block' : 'none';
  };
  setInterval(() => { if (on && pill) { const f = window.__nbFps || 0; pill.textContent = Math.round(f) + ' FPS'; pill.style.color = f < 28 ? '#ff8a6a' : '#7ce8ff'; } }, 1000);
  const wire = () => {
    const d = document.querySelector('#nbHome .dock'); if (!d || document.getElementById('nbFpsT')) return;
    const b = document.createElement('button'); b.type = 'button'; b.id = 'nbFpsT'; b.innerHTML = '<span>FPS</span>';
    b.style.borderColor = on ? '#7ce8ff' : '';
    b.addEventListener('click', () => { on = !on; try { localStorage.setItem(K, on ? '1' : '0'); } catch (e) {} b.style.borderColor = on ? '#7ce8ff' : ''; draw(); });
    d.appendChild(b); draw();
  };
  setInterval(wire, 700); setTimeout(draw, 1200);
})();
