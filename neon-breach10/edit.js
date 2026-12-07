// v12e138: arena editor - place crates and walls on a top-down grid, saved as the Custom layout.
(function () {
  const LKEY = 'nb10layout';
  const load = () => { try { return JSON.parse(localStorage.getItem(LKEY) || '[]') || []; } catch (e) { return []; } };
  const save = (l) => { try { localStorage.setItem(LKEY, JSON.stringify(l)); } catch (e) {} };
  window.__nbLayout = load;
  const css = document.createElement('style');
  css.textContent = '#nbEdit{position:fixed;inset:0;z-index:9999;display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:rgba(5,4,10,.96);font-family:system-ui,sans-serif;color:#fff;padding:12px}#nbEdit.open{display:flex}#nbEdit .ttl{font:900 20px system-ui;letter-spacing:.14em;color:#ffb25a}#nbEdit canvas{border-radius:14px;border:1px solid #4a3f5e;background:#12101c;touch-action:none;max-width:92vw;max-height:62vh}#nbEdit .row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}#nbEdit button{font:800 12px system-ui;letter-spacing:.1em;padding:10px 14px;border-radius:12px;border:1px solid #4a3f5e;background:#1c1830;color:#d9ceef;cursor:pointer;min-height:44px}#nbEdit button.on{border-color:#ff8a3d;background:rgba(255,138,61,.25);color:#fff}#nbEdit button:active{transform:scale(.93);border-color:#ff8a3d}#nbEdit .hint{font-size:12px;color:#9a8fb8}';
  document.head.appendChild(css);
  const R = 30;
  let lay = load(), tool = 'crate', el = null, cv = null, cx = null;
  const draw = () => {
    if (!cv) return; const W = cv.width, s = W / (R * 2 + 4);
    const cnt = el && el.querySelector('.cnt'); if (cnt) cnt.textContent = lay.length + ' / 60 placed';
    cx.fillStyle = '#12101c'; cx.fillRect(0, 0, W, W);
    cx.strokeStyle = 'rgba(255,255,255,.07)'; cx.lineWidth = 1;
    for (let i = -R; i <= R; i += 2) { const p = (i + R + 2) * s; cx.beginPath(); cx.moveTo(p, 0); cx.lineTo(p, W); cx.stroke(); cx.beginPath(); cx.moveTo(0, p); cx.lineTo(W, p); cx.stroke(); }
    cx.strokeStyle = '#6a5a88'; cx.lineWidth = 3; cx.strokeRect(2 * s, 2 * s, R * 2 * s, R * 2 * s);
    const px = (x) => (x + R + 2) * s;
    cx.fillStyle = 'rgba(124,232,255,.12)'; cx.beginPath(); cx.arc(px(0), px(22), 7 * s, 0, 7); cx.fill();
    cx.fillStyle = 'rgba(255,178,90,.12)'; cx.beginPath(); cx.arc(px(0), px(0), 3.5 * s, 0, 7); cx.fill();
    for (const c of lay) {
      if (c.t === 'w') { cx.fillStyle = '#8a7ab8'; const w = (c.v ? 0.8 : 6) * s, d = (c.v ? 6 : 0.8) * s; cx.fillRect(px(c.x) - w / 2, px(c.z) - d / 2, w, d); }
      else if (c.t === 'b') { cx.fillStyle = '#ff5a4a'; cx.beginPath(); cx.arc(px(c.x), px(c.z), 1.2 * s, 0, 7); cx.fill(); }
      else { cx.fillStyle = c.b ? '#ffb25a' : '#c8874a'; const w = (c.b ? 2.6 : 1.6) * s; cx.fillRect(px(c.x) - w / 2, px(c.z) - w / 2, w, w); }
    }
  };
  const open = () => {
    if (!el) {
      el = document.createElement('div'); el.id = 'nbEdit';
      el.innerHTML = '<div class="ttl">ARENA EDITOR</div><canvas width="640" height="640"></canvas><div class="row"><button data-t="crate">CRATE</button><button data-t="big">BIG CRATE</button><button data-t="wall">WALL</button><button data-t="barrel">BARREL</button><button data-t="erase">ERASE</button></div><div class="hint">Tap the grid to place, tap an item to pick it up and move it. ROTATE WALL flips the next wall. Blue = spawn, orange = center: keep clear. Barrels explode when shot. <b class="cnt" style="color:#ffb25a"></b></div><div class="row"><button data-a="rotate">ROTATE WALL</button><button data-a="undo">UNDO</button><button data-a="clear">CLEAR ALL</button><button data-a="done">SAVE &amp; USE</button><button data-a="cancel">CANCEL</button></div>';
      document.body.appendChild(el); cv = el.querySelector('canvas'); cx = cv.getContext('2d');
      el.addEventListener('click', (e) => {
        const t = e.target.closest('button'); if (!t) return;
        if (t.dataset.t) { tool = t.dataset.t === 'big' ? 'big' : t.dataset.t; sync(); return; }
        const a = t.dataset.a;
        if (a === 'rotate') { wallV = !wallV; sync(); }
        else if (a === 'undo') { lay.pop(); draw(); }
        else if (a === 'clear') { lay = []; draw(); }
        else if (a === 'done') { if (held) { lay.push(held); held = null; } save(lay); try { localStorage.setItem('nb10kit', 'custom'); } catch (er) {} close(); try { window.__nbKitSync && window.__nbKitSync(); } catch (er) {} try { const n = window.__nbNet; if (n && n.NET.mode === 'solo') window.__pendingMap = window.__pendingMap || 'kit'; } catch (er) {} }
        else if (a === 'cancel') close();
      });
      cv.addEventListener('pointerdown', (e) => {
        const r = cv.getBoundingClientRect(), s = cv.width / (R * 2 + 4);
        const x = Math.round((e.clientX - r.left) * (cv.width / r.width) / s - R - 2), z = Math.round((e.clientY - r.top) * (cv.height / r.height) / s - R - 2);
        if (Math.abs(x) > R - 1 || Math.abs(z) > R - 1) return;
        const blocked = Math.hypot(x, z - 22) < 7 || Math.hypot(x, z) < 3.5;
        if (held) { if (!blocked) { held.x = x; held.z = z; lay.push(held); held = null; } draw(); return; }
        if (blocked) return;
        if (tool === 'erase') { let best = -1, bd = 3; lay.forEach((c, i) => { const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; best = i; } }); if (best >= 0) lay.splice(best, 1); }
        else { let best = -1, bd = 1.6; lay.forEach((c, i) => { const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; best = i; } });
          if (best >= 0) { held = lay.splice(best, 1)[0]; }
          else if (lay.length < 60) { lay.push(tool === 'wall' ? { t: 'w', x, z, v: wallV ? 1 : 0 } : tool === 'barrel' ? { t: 'b', x, z } : { t: 'c', x, z, b: tool === 'big' ? 1 : 0 }); } }
        draw();
      });
    }
    lay = load(); held = null; el.classList.add('open'); sync(); draw();
  };
  let wallV = false, held = null;
  const sync = () => { if (!el) return; el.querySelectorAll('button[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === tool || (b.dataset.t === 'crate' && tool === 'crate'))); const rb = el.querySelector('[data-a=rotate]'); if (rb) rb.textContent = wallV ? 'WALL: VERTICAL' : 'WALL: HORIZONTAL'; };
  const close = () => { el && el.classList.remove('open'); };
  window.__nbEdit = open;
})();
