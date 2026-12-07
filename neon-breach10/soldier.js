// v12e152: soldier appearance option (outfit color variants for the third-person character)
(function () {
  const MODES = [
    ['default', 'Desert', 'STANDARD ISSUE', null],
    ['olive', 'Olive', 'WOODLAND', 0x9fb474],
    ['urban', 'Urban', 'CITY GREY', 0x9aa6bd],
    ['night', 'Night Ops', 'LOW LIGHT', 0x666d80],
    ['crimson', 'Crimson', 'RED SQUAD', 0xd08a74],
    ['arctic', 'Arctic', 'SNOW UNIT', 0xdfe8f2]
  ];
  const KEY = 'nb10soldier';
  let m = 'default';
  try { m = JSON.parse(localStorage.getItem(KEY) || '"default"'); } catch (e) {}
  const apply = () => {
    const t = window.__tpc; if (!t || !t.av) return;
    const M = MODES.find((x) => x[0] === m) || MODES[0];
    t.av.traverse((o) => {
      if (!o.isMesh && !o.isSkinnedMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((mat) => {
        if (!mat || !mat.map) return;
        if (mat.userData.nbOrig === undefined) mat.userData.nbOrig = mat.color.getHex();
        mat.color.setHex(M[3] === null ? mat.userData.nbOrig : M[3]);
      });
    });
  };
  setInterval(apply, 700); setTimeout(apply, 900);
  const wait = setInterval(() => {
    const sel = document.querySelector('#nbHome .sel'); if (!sel) return; clearInterval(wait);
    const css = document.createElement('style');
    css.textContent = '#nbhSoldier .pv{width:56px;height:56px;border-radius:12px;background:rgba(0,0,0,.45);position:relative;flex:0 0 auto;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2);display:grid;place-items:center;font:900 26px system-ui}#nbhSoldier .tx em{font-style:normal;font-size:11px;color:#9a8fb8;letter-spacing:.08em}';
    document.head.appendChild(css);
    const c = document.createElement('div'); c.className = 'sc'; c.id = 'nbhSoldier';
    c.innerHTML = '<div class="pv">&#128699;</div><div class="tx"><small>Soldier</small><b></b><em></em></div><button type="button" data-k="m" title="Outfit">&#8635;</button>';
    sel.appendChild(c);
    const draw = () => { const i = MODES.findIndex((x) => x[0] === m); const M = MODES[i < 0 ? 0 : i]; c.querySelector('b').textContent = M[1]; c.querySelector('em').textContent = M[2]; };
    c.addEventListener('click', (e) => { const b = e.target.closest('button[data-k]'); if (!b) return; const i = MODES.findIndex((x) => x[0] === m); m = MODES[(i + 1) % MODES.length][0]; try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e2) {} apply(); draw(); });
    draw();
  }, 400);
})();
