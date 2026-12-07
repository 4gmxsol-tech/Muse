// v12e105: killfeed + player level (XP)
(function () {
  const css = document.createElement('style');
  css.textContent = `
#kfeed{position:fixed;right:max(70px,env(safe-area-inset-right));top:max(176px,env(safe-area-inset-top));z-index:7;display:flex;flex-direction:column;align-items:flex-end;gap:4px;pointer-events:none;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
#kfeed div{display:flex;align-items:center;gap:7px;padding:5px 10px;border-radius:9px;background:rgba(10,8,18,.72);border:1px solid rgba(255,255,255,.12);color:#fff;font-size:12px;font-weight:700;letter-spacing:.04em;animation:kfin .2s ease-out;transition:opacity .5s}
#kfeed div.me{border-color:rgba(255,178,90,.8);box-shadow:0 0 12px rgba(255,138,61,.35)}
#kfeed div.out{opacity:0}
#kfeed b{color:#ffb25a}#kfeed i{font-style:normal;color:#ffd23f}#kfeed em{font-style:normal;color:#8fb8ff;font-size:11px}
#kfeed div.lv{border-color:#7ce8ff;color:#7ce8ff;box-shadow:0 0 16px rgba(80,200,255,.5)}
@keyframes kfin{from{transform:translateX(30px);opacity:0}}
@media (max-height:480px){#kfeed{top:max(120px,env(safe-area-inset-top));transform:scale(.85);transform-origin:100% 0}}
#nbDaily{display:flex;flex-direction:column;gap:5px;max-width:430px;font:700 12px system-ui,sans-serif;letter-spacing:.04em}#nbDaily .dq{position:relative;padding:6px 10px;border-radius:10px;background:rgba(18,14,32,.72);border:1px solid rgba(255,255,255,.12);overflow:hidden;display:flex;justify-content:space-between;gap:10px}#nbDaily .dq i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,rgba(255,138,61,.35),rgba(255,63,180,.25));z-index:0}#nbDaily .dq span{position:relative;z-index:1}#nbDaily .dq.ok{border-color:#40ff80}#nbDaily .dq.ok span:last-child{color:#40ff80}#nbDaily h4{margin:0;font-size:10px;letter-spacing:.24em;color:#9a8fb8}@media (max-height:700px){#nbDaily .dq{display:none}}@media (max-height:520px){#nbDaily{display:none}}
#nbLvl{display:flex;align-items:center;gap:10px;font:800 12px system-ui,sans-serif;letter-spacing:.14em;color:#ffb25a}
#nbLvl .bar{flex:0 1 180px;height:8px;border-radius:6px;background:rgba(255,255,255,.14);overflow:hidden}
#nbLvl .bar i{display:block;height:100%;background:linear-gradient(90deg,#7ce8ff,#ff3fb4)}
#nbLvl small{color:#9a8fb8;letter-spacing:.1em;font-weight:700}
`;
  document.head.appendChild(css);
  const feed = document.createElement('div'); feed.id = 'kfeed'; document.body.appendChild(feed);
  const KEY = 'nb10xp';
  const get = () => { try { return Math.max(0, parseInt(localStorage.getItem(KEY) || '0', 10) || 0); } catch (e) { return 0; } };
  const need = (l) => 100 + 50 * (l - 1);
  const info = (xp) => { let l = 1, r = xp; while (r >= need(l)) { r -= need(l); l++; } return { l, r, n: need(l) }; };
  const row = (html, cls, ttl) => { const d = document.createElement('div'); if (cls) d.className = cls; d.innerHTML = html; feed.appendChild(d); while (feed.children.length > 5) feed.firstChild.remove(); setTimeout(() => d.classList.add('out'), ttl || 4000); setTimeout(() => d.remove(), (ttl || 4000) + 600); };
  const esc = (s) => String(s || '').replace(/[<>&"]/g, '');
  
  // ---- daily challenges (v12e108) ----
  const DK = 'nb10daily';
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const seed = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
  const POOL = [
    { k: 'kills', t: (n) => 'Defeat ' + n + ' enemies', v: [30, 50, 80], r: 60 },
    { k: 'heads', t: (n) => 'Land ' + n + ' headshots', v: [8, 15, 25], r: 80 },
    { k: 'boss', t: (n) => 'Defeat ' + n + ' boss' + (n > 1 ? 'es' : ''), v: [1, 1, 2], r: 150 },
    { k: 'team', t: (n) => 'Get ' + n + ' kills in a party', v: [15, 25, 40], r: 100 }
  ];
  const load = () => {
    let d = null; try { d = JSON.parse(localStorage.getItem(DK) || 'null'); } catch (e) {}
    if (d && d.day === today()) return d;
    const s = seed(today()), pick = [0, 1, 2, 3].sort((a, b) => ((s >> a) & 7) - ((s >> b) & 7) || a - b).slice(0, 3);
    d = { day: today(), c: pick.map((i, j) => { const n = POOL[i].v[(s >> (j * 3)) % 3]; return { k: POOL[i].k, n, p: 0, done: 0, r: POOL[i].r, t: POOL[i].t(n) }; }) };
    try { localStorage.setItem(DK, JSON.stringify(d)); } catch (e) {}
    return d;
  };
  const dsave = (d) => { try { localStorage.setItem(DK, JSON.stringify(d)); } catch (e) {} };
  const dprog = (m, party) => {
    const d = load(); let bonus = 0;
    d.c.forEach((c) => { if (c.done) return; if (c.k === 'kills') c.p++; else if (c.k === 'heads' && m.h) c.p++; else if (c.k === 'boss' && m.b) c.p++; else if (c.k === 'team' && party) c.p++; if (c.p >= c.n) { c.done = 1; c.p = c.n; bonus += c.r; row('DAILY DONE &middot; ' + c.t + ' &middot; +' + c.r + ' XP', 'lv', 6000); } });
    dsave(d); return bonus;
  };
  window.__nbDaily = load;
  const NAMES = { boss: 'BOSS' };
  window.__kfShow = (m) => {
    const w = m.w && window.__game && window.__game.WEAPONS[m.w] ? window.__game.WEAPONS[m.w].name : '';
    const me = m.n === 'You';
    row('<b>' + esc(m.n) + '</b>' + (w ? '<em>' + esc(w) + '</em>' : '') + (m.h ? '<i>HEADSHOT</i>' : '') + '<span>' + (m.b ? 'BOSS' : esc(m.t || 'drone')) + '</span>', me ? 'me' : '');
    const party = !!(window.__game && window.__game.net && window.__game.net.mode !== 'solo');
    const add = (m.b ? 150 : m.h ? 25 : 10) + dprog(m, party), before = info(get());
    try { localStorage.setItem(KEY, String(get() + add)); } catch (e) {}
    const after = info(get());
    if (after.l > before.l) row('LEVEL UP &middot; ' + after.l, 'lv', 5000);
    window.__nbLvlRefresh && window.__nbLvlRefresh();
  };
  window.__nbLevel = () => info(get());
})();
