// v12e121: daily login reward. XP + cores each day you open the game; the streak raises the prize (7 day cycle).
(function () {
  const K = 'nb10login';
  const day = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const prev = (s) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() - 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const prize = (n) => { const i = ((n - 1) % 7) + 1; return { xp: 40 + 20 * i + (i === 7 ? 150 : 0), cores: 15 + 10 * i + (i === 7 ? 100 : 0), i }; };
  const css = document.createElement('style');
  css.textContent = '#nbLogin{position:fixed;inset:0;z-index:40;display:grid;place-items:center;background:rgba(6,4,12,.78);font-family:system-ui,sans-serif;color:#fff}#nbLogin .bx{width:min(440px,92vw);max-height:92vh;overflow:auto;box-sizing:border-box;padding:18px;border-radius:20px;background:linear-gradient(180deg,rgba(44,32,70,.98),rgba(18,14,32,.98));border:1px solid rgba(255,178,90,.6);box-shadow:0 0 60px rgba(255,150,60,.25);text-align:center}#nbLogin h2{margin:0 0 4px;font:900 22px system-ui;letter-spacing:.12em;color:#ffb25a}#nbLogin p{margin:0 0 12px;font:600 13px system-ui;color:#d9ceef}#nbLogin .dy{display:grid;grid-template-columns:repeat(7,1fr);gap:5px;margin-bottom:14px}#nbLogin .dy div{padding:6px 0;border-radius:10px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);font:800 10px system-ui}#nbLogin .dy div b{display:block;font-size:13px;color:#7ce8ff}#nbLogin .dy .d{opacity:.5}#nbLogin .dy .t{background:rgba(255,178,90,.25);border-color:#ffb25a}#nbLogin button{font:900 15px system-ui;letter-spacing:.12em;border:0;border-radius:14px;padding:0 30px;min-height:48px;color:#1a0d00;background:linear-gradient(180deg,#ffb25a,#ff8a3d);cursor:pointer}';
  document.head.appendChild(css);
  const go = () => {
    const g = window.__game; if (!g || !g.save) return false;
    let r = {}; try { r = JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) {}
    const t = day(); if (r.last === t) return true;
    const streak = r.last === prev(t) ? (r.n || 0) + 1 : 1, p = prize(streak);
    try { localStorage.setItem('nb10xp', String((parseInt(localStorage.getItem('nb10xp') || '0', 10) || 0) + p.xp)); } catch (e) {}
    g.save.meta.cores = (g.save.meta.cores || 0) + p.cores;
    try { localStorage.setItem('neonbreach6', JSON.stringify(g.save)); } catch (e) {}
    try { localStorage.setItem(K, JSON.stringify({ last: t, n: streak })); } catch (e) {}
    window.__nbLvlRefresh && window.__nbLvlRefresh();
    const el = document.createElement('div'); el.id = 'nbLogin';
    let row = ''; for (let i = 1; i <= 7; i++) { const q = prize(i); row += '<div class="' + (i < p.i ? 'd' : i === p.i ? 't' : '') + '">DAY ' + i + '<b>+' + q.xp + '</b>+' + q.cores + '</div>'; }
    el.innerHTML = '<div class="bx"><h2>DAILY REWARD</h2><p>Day streak: <b>' + streak + '</b>. Come back tomorrow for a bigger prize. Day 7 is the jackpot.</p><div class="dy">' + row + '</div><p><b>+' + p.xp + ' XP</b> and <b>+' + p.cores + ' cores</b> added</p><button type="button">CLAIMED</button></div>';
    el.querySelector('button').addEventListener('click', () => el.remove()); document.body.appendChild(el);
    return true;
  };
  let n = 0; const t = setInterval(() => { if (go() || ++n > 40) clearInterval(t); }, 500);
})();
