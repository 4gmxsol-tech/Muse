// v12e128: arena layout (Standard, Open, More cover, Maze). Same seeded layout on every phone; applies when the next round or room starts.
(function () {
  const K = 'nb10kit', L = [['std', 'Standard', 'ORIGINAL LAYOUT'], ['open', 'Open field', 'NO CRATES, PURE AIM'], ['cover', 'More cover', '+12 CRATES'], ['maze', 'Maze', 'CRATES AND WALLS'], ['fort', 'Fortress', 'A RING OF COVER'], ['pillars', 'Pillars', 'A GRID OF BIG CRATES'], ['custom', 'Custom', 'YOUR OWN ARENA']];
  const cur = () => { try { return localStorage.getItem(K) || 'std'; } catch (e) { return 'std'; } };
  const st = document.createElement('style');
  st.textContent = '@media (max-width:760px){#nbhKit .tx b{font-size:15px}#nbhKit .tx em{font-size:10px!important}#nbhKit .ic{display:none!important}#nbhKit button[data-e]{min-width:46px;font-size:10px;padding:0 8px}}@media (min-width:761px) and (min-aspect-ratio:1/1){#nbHome .sel{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:7px 8px;align-content:center;padding-top:44px}#nbHome .sel>.sc{grid-column:1/-1;min-width:0}#nbHome .sel>.sc:not(#nbhMode):not(#nbhMap):not(#nbhKit):not(#nbhDiff){min-width:0}#nbHome .sel>#nbhSkin,#nbHome .sel>#nbhRule,#nbHome .sel>#nbhHap,#nbHome .sel>#nbhAnn,#nbHome .sel>#nbhClean,#nbHome .sel>#nbhXh{grid-column:auto;padding:6px 8px;gap:7px}#nbHome .sel>#nbhSkin .th,#nbHome .sel>#nbhRule .ic,#nbHome .sel>#nbhHap .ic,#nbHome .sel>#nbhAnn .ic,#nbHome .sel>#nbhClean .ic,#nbHome .sel>#nbhXh .pv,#nbHome .sel>#nbhXh .ic,#nbHome .sel>#nbhAnn .ic{display:none!important}#nbHome .sel>#nbhXh .tx em{display:none}#nbHome .sel>#nbhXh button{width:32px;height:34px}#nbHome .sel>#nbhSkin .tx small,#nbHome .sel>#nbhRule .tx small,#nbHome .sel>#nbhHap .tx small,#nbHome .sel>#nbhAnn .tx small,#nbHome .sel>#nbhClean .tx small,#nbHome .sel>#nbhXh .tx small{letter-spacing:.12em;font-size:9px;white-space:nowrap}#nbHome .sel>#nbhXh .tx b{font-size:16px}#nbHome .sel>#nbhHap .sw,#nbHome .sel>#nbhAnn button:last-child,#nbHome .sel>#nbhClean button{min-width:60px;width:auto;height:34px;font-size:11px;letter-spacing:.1em}#nbHome .sel>#nbhSkin .tx b,#nbHome .sel>#nbhRule .tx b,#nbHome .sel>#nbhHap .tx b,#nbHome .sel>#nbhAnn .tx b,#nbHome .sel>#nbhClean .tx b{font-size:15px}#nbHome .sel>#nbhSkin .tx em,#nbHome .sel>#nbhRule .tx em{display:none}#nbHome .sel>#nbhSkin button,#nbHome .sel>#nbhRule button{width:34px;height:34px}}';
  document.head.appendChild(st);
  let i = Math.max(0, L.findIndex((x) => x[0] === cur()));
  const w = setInterval(() => {
    const sel = document.querySelector('#nbHome .sel'), A = document.querySelector('#nbhMap'); if (!sel || !A) return; clearInterval(w);
    const c = document.createElement('div'); c.className = 'sc'; c.id = 'nbhKit';
    c.innerHTML = '<div class="ic" style="width:46px;height:46px;border-radius:12px;display:grid;place-items:center;background:rgba(255,138,61,.16);flex:0 0 auto"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 17.5h7"/></svg></div><div class="tx"><small>Arena layout</small><b></b><em style="font-style:normal;font-size:11px;color:#9a8fb8;letter-spacing:.08em"></em></div><button type="button" data-d="-1">&#8249;</button><button type="button" data-d="1">&#8250;</button><button type="button" data-e="1" style="display:none;min-width:56px;height:34px;font-size:11px;letter-spacing:.1em">EDIT</button>';
    const mapCard = A.closest('.sc') || A; mapCard.insertAdjacentElement('afterend', c);
    const draw = () => { c.querySelector('b').textContent = L[i][1]; c.querySelector('em').textContent = L[i][2]; c.querySelector('button[data-e]').style.display = L[i][0] === 'custom' ? '' : 'none'; };
    const syncPending = () => { const n = window.__nbNet; if (n && n.NET.mode === 'solo' && L[i][0] !== n.KIT) window.__pendingMap = window.__pendingMap || 'kit';
      else if (L[i][0] === (n && n.KIT) && window.__pendingMap === 'kit') window.__pendingMap = null; };
    c.addEventListener('click', (e) => {
      if (e.target.closest('button[data-e]')) { if (window.__nbEdit) window.__nbEdit(); return; }
      const b = e.target.closest('button[data-d]'); i = (i + (b ? Number(b.dataset.d) : 1) + L.length) % L.length;
      try { localStorage.setItem(K, L[i][0]); } catch (er) {} draw(); syncPending();
    });
    window.__nbKitSync = () => { const v = cur(); const j = L.findIndex((x) => x[0] === v); if (j >= 0) i = j; draw(); syncPending(); };
    draw();
  }, 400);
})();
