// v12e153: character + skin picker with live 3D preview
(function () {
  const SKINS = [
    ['default', 'Standard', null],
    ['olive', 'Olive', 0x9fb474],
    ['urban', 'Urban', 0x9aa6bd],
    ['night', 'Night Ops', 0x666d80],
    ['crimson', 'Crimson', 0xd08a74],
    ['arctic', 'Arctic', 0xdfe8f2]
  ];
  let chars = [];
  let ci = 0, si = 0;
  try { const sc = JSON.parse(localStorage.getItem('nb10char') || '"soldier"'); const i = (window.__nbChars || []).findIndex(c => c.id === sc); if (i >= 0) ci = i; } catch (e) {}
  try { const sh = JSON.parse(localStorage.getItem('nb10skin') || 'null'); const i = SKINS.findIndex(s => s[2] === sh); if (i >= 0) si = i; } catch (e) {}
  const cur = () => chars[ci % Math.max(1, chars.length)] || { id: 'soldier', name: 'Vanguard' };
  const skin = () => SKINS[si];
  const persist = () => {
    if (window.__nbSetChar) window.__nbSetChar(cur().id);
    if (window.__nbSetSkin) window.__nbSetSkin(skin()[2]);
  };
  const refreshPreview = () => {
    if (!window.__nbPreview) return;
    if (ld) ld.style.display = 'block';
    Promise.resolve(window.__nbPreview.show(cur().id, skin()[2])).then(() => { if (ld) ld.style.display = 'none'; });
  };

  let ov = null, cv = null, nameEl = null, skinEl = null, ld = null;
  const close = () => { if (window.__nbPreview) window.__nbPreview.unmount(); if (ov) ov.style.display = 'none'; };
  const open = () => {
    if (!ov) build();
    ov.style.display = 'flex';
    draw();
    requestAnimationFrame(() => {
      if (window.__nbPreview) { window.__nbPreview.mount(cv); refreshPreview(); }
    });
  };
  const draw = () => { if (nameEl) nameEl.textContent = cur().name; if (skinEl) skinEl.textContent = skin()[1]; };
  const build = () => {
    const css = document.createElement('style');
    css.textContent = '#nbCharOv{position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;background:rgba(8,5,18,.78);backdrop-filter:blur(6px);font-family:system-ui}#nbCharOv .pn{position:relative;width:min(92vw,340px);background:linear-gradient(180deg,#221a38,#151024);border:1px solid rgba(255,255,255,.14);border-radius:20px;padding:16px;color:#fff;text-align:center}#nbCharOv canvas{width:100%;height:260px;border-radius:14px;background:radial-gradient(circle at 50% 35%,rgba(124,232,255,.12),rgba(0,0,0,.35))}#nbCharOv .nm{font:900 24px system-ui;margin:10px 0 2px}#nbCharOv .rw{display:flex;align-items:center;justify-content:space-between;margin-top:8px}#nbCharOv .rw button{width:52px;height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#7ce8ff;font:900 20px system-ui}#nbCharOv .rw span{font:700 15px system-ui;color:#cbbfff}#nbCharOv .ld{position:absolute;top:150px;left:0;right:0;text-align:center;color:#7ce8ff;font:700 13px system-ui;display:none;pointer-events:none}#nbCharOv .done{margin-top:14px;width:100%;height:48px;border:none;border-radius:14px;background:linear-gradient(90deg,#ff8a3d,#ff5e62);color:#fff;font:900 17px system-ui}';
    document.head.appendChild(css);
    ov = document.createElement('div'); ov.id = 'nbCharOv';
    ov.innerHTML = '<div class="pn"><canvas></canvas><div class="ld">loading&#8230;</div><div class="nm"></div><div class="rw"><button type="button" data-a="cp">&#8249;</button><span>Character</span><button type="button" data-a="cn">&#8250;</button></div><div class="rw"><button type="button" data-a="sp">&#8249;</button><span class="sk"></span><button type="button" data-a="sn">&#8250;</button></div><button type="button" class="done">DONE</button></div>';
    document.body.appendChild(ov);
    cv = ov.querySelector('canvas'); nameEl = ov.querySelector('.nm'); skinEl = ov.querySelector('.sk'); ld = ov.querySelector('.ld');
    ov.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) { if (e.target === ov) close(); return; }
      const a = b.dataset.a;
      if (a === 'cp') { ci = (ci - 1 + chars.length) % chars.length; }
      else if (a === 'cn') { ci = (ci + 1) % chars.length; }
      else if (a === 'sp') { si = (si - 1 + SKINS.length) % SKINS.length; }
      else if (a === 'sn') { si = (si + 1) % SKINS.length; }
      else { close(); return; }
      draw(); persist(); refreshPreview();
    });
  };
  const boot = setInterval(() => {
    if (!window.__nbChars || !document.querySelector('#nbHome .sel')) return;
    chars = window.__nbChars;
    clearInterval(boot);
    try { const sc = JSON.parse(localStorage.getItem('nb10char') || '"soldier"'); const i = chars.findIndex(c => c.id === sc); if (i >= 0) ci = i; } catch (e) {}
    try { const sh = JSON.parse(localStorage.getItem('nb10skin') || 'null'); const i = SKINS.findIndex(s => s[2] === sh); if (i >= 0) si = i; } catch (e) {}
    const css = document.createElement('style');
    css.textContent = '#nbhChar .pv{width:56px;height:56px;border-radius:12px;background:rgba(0,0,0,.45);flex:0 0 auto;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2);display:grid;place-items:center;font:900 24px system-ui}#nbhChar .tx em{font-style:normal;font-size:11px;color:#9a8fb8;letter-spacing:.08em}';
    document.head.appendChild(css);
    const c = document.createElement('div'); c.className = 'sc'; c.id = 'nbhChar';
    c.innerHTML = '<div class="pv">&#128100;</div><div class="tx"><small>Character</small><b></b><em>tap to change</em></div><button type="button" title="Choose">&#9998;</button>';
    document.querySelector('#nbHome .sel').appendChild(c);
    const syncLabel = () => { c.querySelector('b').textContent = cur().name; };
    c.addEventListener('click', open);
    syncLabel();
    setInterval(syncLabel, 800);
  }, 400);
})();
