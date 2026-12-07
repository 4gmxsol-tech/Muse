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
  const NAMES = { boss: 'BOSS' };
  window.__kfShow = (m) => {
    const w = m.w && window.__game && window.__game.WEAPONS[m.w] ? window.__game.WEAPONS[m.w].name : '';
    const me = m.n === 'You';
    row('<b>' + esc(m.n) + '</b>' + (w ? '<em>' + esc(w) + '</em>' : '') + (m.h ? '<i>HEADSHOT</i>' : '') + '<span>' + (m.b ? 'BOSS' : esc(m.t || 'drone')) + '</span>', me ? 'me' : '');
    const add = m.b ? 150 : m.h ? 25 : 10, before = info(get());
    try { localStorage.setItem(KEY, String(get() + add)); } catch (e) {}
    const after = info(get());
    if (after.l > before.l) row('LEVEL UP &middot; ' + after.l, 'lv', 5000);
    window.__nbLvlRefresh && window.__nbLvlRefresh();
  };
  window.__nbLevel = () => info(get());
})();
