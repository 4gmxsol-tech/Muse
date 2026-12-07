// v12e109: crosshair customisation (colour, size, style)
(function () {
  const COL = [['White', '#ffffff'], ['Cyan', '#40e8ff'], ['Green', '#40ff80'], ['Pink', '#ff3fb4'], ['Yellow', '#ffd23f'], ['Orange', '#ff8a3d']];
  const SZ = [['Small', 0.75], ['Medium', 1], ['Large', 1.4]];
  const STY = [['Cross', 'cross'], ['Dot', 'dot'], ['Gap cross', 'gap']];
  const KEY = 'nb10xh';
  let s = { c: 0, z: 1, y: 0 };
  try { Object.assign(s, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const st = document.createElement('style'); st.id = 'xhCss'; document.head.appendChild(st);
  const apply = () => {
    const col = COL[s.c][1], z = SZ[s.z][1], sty = STY[s.y][1];
    const h = 2, L = 26;
    let css = '#cross{transform-origin:50% 50%;scale:' + z + '}#cross i{background:' + col + '!important}';
    if (sty === 'dot') css += '#cross .h,#cross .v{display:none}#cross:after{content:"";position:absolute;left:10px;top:10px;width:6px;height:6px;border-radius:50%;background:' + col + ';box-shadow:0 0 0 1px rgba(0,0,0,.6)}';
    if (sty === 'gap') css += '#cross .h{left:0;width:26px;background:linear-gradient(90deg,' + col + ' 0 9px,transparent 9px 17px,' + col + ' 17px)!important;height:' + h + 'px}#cross .v{top:0;height:' + L + 'px;background:linear-gradient(180deg,' + col + ' 0 9px,transparent 9px 17px,' + col + ' 17px)!important}';
    st.textContent = css;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
  };
  apply();
  const wait = setInterval(() => {
    const sel = document.querySelector('#nbHome .sel'); if (!sel) return; clearInterval(wait);
    const css = document.createElement('style');
    css.textContent = '#nbhXh .pv{width:56px;height:56px;border-radius:12px;background:rgba(0,0,0,.45);position:relative;flex:0 0 auto;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)}#nbhXh .pv i{position:absolute;left:50%;top:50%}#nbhXh .tx em{font-style:normal;font-size:11px;color:#9a8fb8;letter-spacing:.08em}';
    document.head.appendChild(css);
    const c = document.createElement('div'); c.className = 'sc'; c.id = 'nbhXh';
    c.innerHTML = '<div class="pv"></div><div class="tx"><small>Crosshair</small><b></b><em></em></div><button type="button" data-k="c" title="Colour">&#9679;</button><button type="button" data-k="z" title="Size">&#8597;</button><button type="button" data-k="y" title="Style">&#10010;</button>';
    sel.appendChild(c);
    const draw = () => {
      const col = COL[s.c][1], z = SZ[s.z][1], sty = STY[s.y][1], pv = c.querySelector('.pv');
      const bar = (w, h, x, y) => '<i style="width:' + w * z + 'px;height:' + h * z + 'px;margin:' + (-h * z / 2 + y) + 'px 0 0 ' + (-w * z / 2 + x) + 'px;background:' + col + '"></i>';
      pv.innerHTML = sty === 'dot' ? '<i style="width:' + 6 * z + 'px;height:' + 6 * z + 'px;margin:' + (-3 * z) + 'px 0 0 ' + (-3 * z) + 'px;border-radius:50%;background:' + col + '"></i>' : (sty === 'gap' ? bar(8, 2, -9 * z, 0) + bar(8, 2, 9 * z, 0) + bar(2, 8, 0, -9 * z) + bar(2, 8, 0, 9 * z) : bar(26, 2, 0, 0) + bar(2, 26, 0, 0));
      c.querySelector('b').textContent = STY[s.y][0] + ' \u00b7 ' + COL[s.c][0];
      c.querySelector('em').textContent = SZ[s.z][0].toUpperCase() + ' \u00b7 TAP BUTTONS TO CHANGE';
    };
    c.addEventListener('click', (e) => { const b = e.target.closest('button[data-k]'); if (!b) return; const k = b.dataset.k; s[k] = (s[k] + 1) % (k === 'c' ? COL.length : k === 'z' ? SZ.length : STY.length); apply(); draw(); });
    draw();
  }, 400);
})();
