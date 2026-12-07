// v12e125: haptics (vibration on hit, headshot, kill and damage) and weapon rules (sniper only, pistols only).
(function () {
  const HK = 'nb10hap', RK = 'nb10rule';
  const ls = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  // ---- haptics ----
  let hapOn = ls(HK, '1') === '1', last = 0;
  const PAT = { hit: 8, head: 18, kill: [28, 24, 40], hurt: 55 };
  window.__hap = (t) => {
    if (!hapOn || !navigator.vibrate) return; const n = performance.now(); if (n - last < (t === 'hit' ? 90 : 40)) return; last = n;
    try { navigator.vibrate(PAT[t] || 10); } catch (e) {}
  };
  // ---- weapon rules ----
  const RULES = [{ id: 'std', n: 'Standard', d: 'ALL WEAPONS', w: null }, { id: 'sniper', n: 'Sniper only', d: 'ONE SHOT, ONE KILL', w: ['sniper'] }, { id: 'pistol', n: 'Pistols only', d: 'PISTOL AND MAGNUM', w: ['pistol', 'magnum'] }];
  let ri = Math.max(0, RULES.findIndex((r) => r.id === ls(RK, 'std')));
  const rule = () => RULES[ri];
  setInterval(() => {
    const G = window.__game, r = rule(); if (!G || !G.state || !r.w || G.state.phase !== 'play') return;
    const st = G.state; let ch = false;
    for (const k of Object.keys(st.unlocked || {})) if (st.unlocked[k] && r.w.indexOf(k) < 0) { st.unlocked[k] = false; ch = true; }
    for (const k of r.w) if (!st.unlocked[k]) { st.unlocked[k] = true; ch = true; }
    if (r.w.indexOf(st.cur) < 0 && G.switchTo && !(st.switchT > 0)) G.switchTo(r.w[0]);
  }, 250);
  const css = document.createElement('style');
  css.textContent = '#nbBat{justify-content:center}#nbhRule .ic,#nbhHap .ic{width:56px;height:56px;border-radius:12px;display:grid;place-items:center;font-size:22px;background:rgba(255,138,61,.16);flex:0 0 auto}#nbhHap .sw{min-width:64px;height:40px;white-space:nowrap;border-radius:12px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:#fff;font:800 12px system-ui;letter-spacing:.12em;cursor:pointer}';
  css.textContent += '@media (max-height:840px){#nbHome .sel{gap:6px;padding-top:44px}#nbHome .sc{padding:6px 12px}#nbHome .sc .th,#nbHome .sc .ic,#nbhRule .ic,#nbhHap .ic{width:42px!important;height:42px!important}#nbHome .sc button{width:38px;height:38px}#nbHome .hero{padding-top:44px}}';
  document.head.appendChild(css);
  const wait = setInterval(() => {
    const sel = document.querySelector('#nbHome .sel'); if (!sel) return; clearInterval(wait);
    const c = document.createElement('div'); c.className = 'sc'; c.id = 'nbhRule';
    c.innerHTML = '<div class="ic"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/></svg></div><div class="tx"><small>Weapon rule</small><b></b><em style="font-style:normal;font-size:11px;color:#9a8fb8;letter-spacing:.08em"></em></div><button type="button" data-d="-1">&#8249;</button><button type="button" data-d="1">&#8250;</button>';
    sel.appendChild(c);
    const draw = () => { c.querySelector('b').textContent = rule().n; c.querySelector('em').textContent = rule().d; };
    c.addEventListener('click', (e) => { const b = e.target.closest('button[data-d]'); ri = (ri + (b ? Number(b.dataset.d) : 1) + RULES.length) % RULES.length; set(RK, rule().id); draw(); });
    draw();
    const h = document.createElement('div'); h.className = 'sc'; h.id = 'nbhHap';
    h.innerHTML = '<div class="ic"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="8" y="3" width="8" height="18" rx="2"/><path d="M4 8v8M20 8v8"/></svg></div><div class="tx"><small>Vibration</small><b></b></div><button type="button" class="sw"></button>';
    sel.appendChild(h);
    const dh = () => { h.querySelector('b').textContent = hapOn ? 'On' : 'Off'; h.querySelector('.sw').textContent = hapOn ? 'OFF' : 'ON'; };
    h.addEventListener('click', () => { hapOn = !hapOn; set(HK, hapOn ? '1' : '0'); dh(); if (hapOn && navigator.vibrate) { try { navigator.vibrate(30); } catch (e) {} } });
    dh();
  }, 400);
})();
