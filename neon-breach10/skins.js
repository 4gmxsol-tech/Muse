// v12e107: weapon skins unlocked by level
(function () {
  const SK = [
    { id: 'std', n: 'Standard', lv: 1, c: null, e: null },
    { id: 'cyan', n: 'Cyan Pulse', lv: 2, c: 0x2a6f86, e: 0x40e8ff },
    { id: 'pink', n: 'Neon Pink', lv: 3, c: 0x86285f, e: 0xff3fb4 },
    { id: 'lime', n: 'Toxic Lime', lv: 5, c: 0x4a7a22, e: 0x9aff3a },
    { id: 'gold', n: 'Royal Gold', lv: 7, c: 0xb08a22, e: 0xffd23f },
    { id: 'crim', n: 'Crimson', lv: 9, c: 0x7a1a1a, e: 0xff3a3a },
    { id: 'void', n: 'Void', lv: 12, c: 0x2a1a4a, e: 0xb05aff },
    { id: 'ice', n: 'Frostbite', lv: 1, ms: 3, c: 0x6a9ab8, e: 0xbfeaff },
    { id: 'ember', n: 'Ember Forged', lv: 1, ms: 6, c: 0x8a3a10, e: 0xff7a1a },
    { id: 'prism', n: 'Legend Prism', lv: 1, ms: 12, c: 0x5a3a8a, e: 0xff5ae8 }
  ];
  const KEY = 'nb10skin';
  const stars = () => (window.__nbStars ? window.__nbStars() : 0);
  const okS = (s) => s.lv <= lvl() && (!s.ms || stars() >= s.ms);
  const lvl = () => (window.__nbLevel ? window.__nbLevel().l : 1);
  const cur = () => { let id = 'std'; try { id = localStorage.getItem(KEY) || 'std'; } catch (e) {} const s = SK.find((k) => k.id === id) || SK[0]; return okS(s) ? s : SK[0]; };
  const apply = () => {
    const G = window.__game; if (!G || !G.weapons) return;
    const s = cur();
    Object.values(G.weapons).forEach((w) => { if (!w || !w.traverse) return; w.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
        if (!m.color || !(m.metalness > 0.5)) return;
        if (!m.userData.nbOrig) m.userData.nbOrig = { c: m.color.getHex(), e: m.emissive ? m.emissive.getHex() : 0, i: m.emissiveIntensity || 0 };
        const O = m.userData.nbOrig;
        if (!s.c) { m.color.setHex(O.c); if (m.emissive) { m.emissive.setHex(O.e); m.emissiveIntensity = O.i; } }
        else { m.color.setHex(O.c).lerp(m.color.clone().setHex(s.c), 0.65); if (m.emissive) { m.emissive.setHex(s.e); m.emissiveIntensity = 0.45; } }
      });
    }); });
  };
  window.__skinApply = apply;
  const css = document.createElement('style');
  css.textContent = '#nbhSkin .th{width:56px;height:56px;border-radius:12px;flex:0 0 auto;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25)}#nbhSkin.lock b{color:#8a80a8}#nbhSkin .tx em{font-style:normal;font-size:11px;color:#9a8fb8;letter-spacing:.08em}';
  document.head.appendChild(css);
  const wait = setInterval(() => {
    const sel = document.querySelector('#nbHome .sel'), G = window.__game; if (!sel || !G) return; clearInterval(wait);
    const c = document.createElement('div'); c.className = 'sc'; c.id = 'nbhSkin';
    c.innerHTML = '<div class="th"></div><div class="tx"><small>Weapon skin</small><b></b><em></em></div><button type="button" data-d="-1">&#8249;</button><button type="button" data-d="1">&#8250;</button>';
    sel.appendChild(c);
    let idx = SK.indexOf(cur());
    const hex = (n) => '#' + n.toString(16).padStart(6, '0');
    const draw = () => { const s = SK[idx], ok = s.lv <= lvl(); c.classList.toggle('lock', !ok); c.querySelector('b').textContent = s.n; c.querySelector('em').textContent = ok ? (cur() === s ? 'EQUIPPED' : 'TAP TO EQUIP') : (s.ms ? 'NEEDS ' + s.ms + ' MASTERY STARS (' + stars() + ')' : 'UNLOCKS AT LEVEL ' + s.lv); c.querySelector('.th').style.background = s.c ? 'linear-gradient(135deg,' + hex(s.c) + ',' + hex(s.e) + ')' : 'linear-gradient(135deg,#4a5060,#7d879b)'; };
    c.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-d]');
      if (b) { idx = (idx + Number(b.dataset.d) + SK.length) % SK.length; const s = SK[idx]; if (okS(s)) { try { localStorage.setItem(KEY, s.id); } catch (er) {} apply(); } draw(); }
      else { const s = SK[idx]; if (okS(s)) { try { localStorage.setItem(KEY, s.id); } catch (er) {} apply(); draw(); } }
    });
    window.__nbSkinDraw = () => { idx = SK.indexOf(cur()); draw(); };
    draw(); apply();
    const prev = window.__nbLvlRefresh; window.__nbLvlRefresh = () => { prev && prev(); draw(); };
  }, 400);
})();
