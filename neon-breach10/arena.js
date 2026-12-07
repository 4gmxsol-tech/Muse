// v12e120: changing arena after a round no longer reloads at once. It applies when the next round starts.
(function () {
  const K = 'nb10autoplay';
  const start = () => {
    let a = null; try { a = sessionStorage.getItem(K); sessionStorage.removeItem(K); } catch (e) {}
    if (!a) return;
    let n = 0; const t = setInterval(() => { const p = document.getElementById('nbhPlay') || document.getElementById('play'); if (p && ++n > 3) { clearInterval(t); p.click(); } else if (n > 40) clearInterval(t); }, 300);
  };
  const hook = (id) => { const b = document.getElementById(id); if (!b) return; b.addEventListener('click', (e) => {
    const g = window.__nbNet; if (!window.__pendingMap || (g && g.NET.mode !== 'solo')) return; e.stopImmediatePropagation(); e.preventDefault();
    try { sessionStorage.setItem(K, '1'); } catch (x) {} location.href = location.pathname; }, true); };
  const init = () => { hook('play'); hook('nbhPlay'); start(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(init, 800)); else setTimeout(init, 800);
})();
