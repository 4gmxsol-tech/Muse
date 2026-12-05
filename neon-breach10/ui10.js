// Round 10b: HUD layout editor + cosmetic/UI customization. Stored in localStorage 'nb10ui'.
const KEY = 'nb10ui';
const DEF = { lay: {}, xh: 'cross', xc: '#ffffff', xs: 26, hudA: 100, hudS: 100, dmg: true, accent: '#00f0ff', btnA: 100, labels: true, grade: true };
let U; try { U = Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { U = Object.assign({}, DEF); }
if (!U.lay) U.lay = {};
// v2: the old default accent (orange) migrates to the fixed cyan identity; an explicit custom colour is kept.
if (U.accent === '#ff8a3d') U.accent = '#00f0ff';
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(U)); } catch (e) {} };
const $ = (id) => document.getElementById(id);
const TARGETS = [['tl', '.tl'], ['tr', '.tr'], ['bl', '.bl'], ['br', '.br'], ['wl', '#wl'], ['abBtn', '#abBtn'], ['emoBar', '#emoBar'], ['btnFire', '#btnFire'], ['btnJump', '#btnJump'], ['btnRel', '#btnRel'], ['btnZoom', '#btnZoom'], ['btnSwap', '#btnSwap'], ['btnPause', '#btnPause'], ['btnPing', '#btnPing'], ['btnLight', '#btnLight'], ['joy', '#joy'], ['micWrap', '#micWrap'], ['bossbar', '#bossbar']];
const els = {}; TARGETS.forEach(([k, s]) => { els[k] = document.querySelector(s); });
function applyLayout() {
  for (const [k, el] of Object.entries(els)) { if (!el) continue; const l = U.lay[k]; if (l) { el.style.translate = (l.x || 0) + 'px ' + (l.y || 0) + 'px'; el.style.scale = l.s || 1; } else { el.style.translate = ''; el.style.scale = ''; } }
}
function applyStyle() {
  const r = document.documentElement.style;
  r.setProperty('--accent', U.accent); r.setProperty('--xc', U.xc); r.setProperty('--xs', U.xs + 'px');
  const hud = $('hud'); if (hud) hud.style.opacity = U.hudA / 100;
  const tc = $('tc'); if (tc) tc.style.opacity = U.btnA / 100;
  document.body.classList.toggle('nodmg', !U.dmg); document.body.classList.toggle('labels', U.labels !== false);
  const gr = $('grade'); if (gr) gr.style.display = U.grade === false ? 'none' : '';
  document.body.dataset.xh = U.xh;
  document.body.style.setProperty('--hs', U.hudS / 100);
}
const css = document.createElement('style');
css.textContent = `
#cross{width:var(--xs,26px)!important;height:var(--xs,26px)!important;margin:calc(var(--xs,26px)/-2) 0 0 calc(var(--xs,26px)/-2)!important}
#cross i{background:var(--xc,#fff)!important}
#cross .h{left:0!important;top:calc(50% - 1px)!important;width:100%!important}#cross .v{top:0!important;left:calc(50% - 1px)!important;height:100%!important}
body[data-xh=dot] #cross i{display:none}body[data-xh=dot] #cross:after{content:"";position:absolute;left:calc(50% - 3px);top:calc(50% - 3px);width:6px;height:6px;border-radius:50%;background:var(--xc,#fff);box-shadow:0 0 3px #000}
body[data-xh=ring] #cross i{display:none}body[data-xh=ring] #cross:after{content:"";position:absolute;inset:15%;border-radius:50%;border:2px solid var(--xc,#fff);box-shadow:0 0 3px #000}
body[data-xh=gap] #cross .h{background:linear-gradient(90deg,var(--xc) 38%,transparent 38%,transparent 62%,var(--xc) 62%)!important}body[data-xh=gap] #cross .v{background:linear-gradient(180deg,var(--xc) 38%,transparent 38%,transparent 62%,var(--xc) 62%)!important}
body.nodmg .fl{display:none}
#edBtn{margin-left:6px}
#edBar{position:fixed;left:50%;bottom:calc(10px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:300;display:none;gap:8px;background:rgba(15,12,24,.92);border:2px solid var(--accent);border-radius:30px;padding:6px 12px;align-items:center;color:#fff;font:700 14px system-ui}
#edBar button{width:44px;height:44px;border-radius:50%;border:2px solid #00f0ff;background:linear-gradient(180deg,#0b2a33,#06121a);color:#eaffff;font-size:22px;cursor:pointer;display:grid;place-items:center;touch-action:manipulation;box-shadow:0 0 12px rgba(0,240,255,.4),inset 0 1px 0 rgba(255,255,255,.22),inset 0 -3px 0 rgba(0,0,0,.5);text-shadow:0 0 10px rgba(0,240,255,.7)}
#edBar button:active{transform:translateY(2px) scale(.94)}#edBar .ok{border-color:#5dff9a;color:#5dff9a;box-shadow:0 0 12px rgba(93,255,154,.5),inset 0 1px 0 rgba(255,255,255,.22),inset 0 -3px 0 rgba(0,0,0,.5)}#edBar .rs{border-color:#ff5e62;color:#ff8a8a;box-shadow:0 0 12px rgba(255,94,98,.5),inset 0 1px 0 rgba(255,255,255,.22),inset 0 -3px 0 rgba(0,0,0,.5)}
body.editing{touch-action:none}
body.editing .ov{display:none!important}
body.editing #hud,body.editing #tc{visibility:visible!important;opacity:1!important}
body.editing #tc{display:block!important}
body.editing #abBtn,body.editing #emoBar,body.editing #micWrap,body.editing #bossbar{display:flex!important}
body.editing #micBtn{display:flex!important}body.editing #wl{display:flex!important}
body.editing #wl:empty:before{content:"1 2 3 4 5 6 7";padding:6px 10px;color:#fff}
body.editing [data-edit]{pointer-events:auto!important;outline:2px dashed rgba(255,255,255,.6);outline-offset:3px;cursor:grab;z-index:200}
body.editing [data-edit].sel{outline:3px solid var(--accent);box-shadow:0 0 18px var(--accent)}
body.editing #fsBtn,body.editing #pwaBtn,body.editing #toast{display:none!important}
body.editing #cross{opacity:1}
`;
document.head.appendChild(css);

// settings panel (icon-first)
const sets = document.createElement('details'); sets.className = 'panel'; sets.id = 'uiPanel';
sets.innerHTML = '<summary><span data-i="gear"></span> Customize</summary>' +
 '<div class="sec">Layout</div><div><button class="chip" id="edBtn" title="Move and resize buttons and HUD" aria-label="Edit layout"><span class="ic" data-i="move"></span></button></div>' +
 '<div class="sec">Crosshair</div><div id="xhRow"><button class="chip" data-xh="cross"><span class="ic" data-i="xh1"></span></button><button class="chip" data-xh="gap"><span class="ic" data-i="xh2"></span></button><button class="chip" data-xh="dot"><span class="ic" data-i="xh3"></span></button><button class="chip" data-xh="ring"><span class="ic" data-i="xh4"></span></button></div>' +
 '<div class="set"><label><span data-i="paint"></span> <input type="color" id="uXc"></label><label><span data-i="zoom"></span> <input type="range" id="uXs" min="12" max="60"></label></div>' +
 '<div class="sec">HUD</div><div class="set"><label><span data-i="eye"></span> HUD <input type="range" id="uHudA" min="20" max="100"></label><label><span data-i="eye"></span> Buttons <input type="range" id="uBtnA" min="20" max="100"></label><label><span data-i="paint"></span> <input type="color" id="uAcc"></label><label><span data-i="dmg"></span> Damage numbers <input type="checkbox" id="uDmg"></label><label><span data-i="tag"></span> Labels <input type="checkbox" id="uLab"></label><label><span data-i="paint"></span> Color grade <input type="checkbox" id="uGrade"></label></div>';
const sp = $('setPanel'); sp.parentNode.insertBefore(sets, sp.nextSibling);
$('uXc').value = U.xc; $('uXs').value = U.xs; $('uHudA').value = U.hudA; $('uBtnA').value = U.btnA; $('uAcc').value = U.accent; $('uDmg').checked = U.dmg; $('uLab').checked = U.labels !== false; $('uGrade').checked = U.grade !== false;
const mark = () => document.querySelectorAll('#xhRow .chip').forEach((b) => b.classList.toggle('on', b.dataset.xh === U.xh));
document.querySelectorAll('#xhRow .chip').forEach((b) => b.addEventListener('click', () => { U.xh = b.dataset.xh; save(); applyStyle(); mark(); }));
[['uXc', 'xc', 0], ['uXs', 'xs', 1], ['uHudA', 'hudA', 1], ['uBtnA', 'btnA', 1], ['uAcc', 'accent', 0]].forEach(([id, k, n]) => $(id).addEventListener('input', () => { U[k] = n ? +$(id).value : $(id).value; save(); applyStyle(); }));
$('uLab').addEventListener('change', () => { U.labels = $('uLab').checked; save(); applyStyle(); });
$('uDmg').addEventListener('change', () => { U.dmg = $('uDmg').checked; save(); applyStyle(); });
$('uGrade').addEventListener('change', () => { U.grade = $('uGrade').checked; save(); applyStyle(); });
mark();

// layout editor
const bar = document.createElement('div'); bar.id = 'edBar';
bar.innerHTML = '<button id="edMinus" aria-label="Smaller"><span data-i="minus"></span></button><button id="edPlus" aria-label="Bigger"><span data-i="plus"></span></button><button class="rs" id="edReset" aria-label="Reset"><span data-i="reload"></span></button><button class="ok" id="edDone" aria-label="Done"><span data-i="check"></span></button>';
document.body.appendChild(bar);
let sel = null, drag = null;
function pick(k) { Object.values(els).forEach((e) => e && e.classList.remove('sel')); sel = k; if (k && els[k]) els[k].classList.add('sel'); }
function curL(k) { return U.lay[k] || (U.lay[k] = { x: 0, y: 0, s: 1 }); }
function enter() { document.body.classList.add('editing'); bar.style.display = 'flex'; Object.entries(els).forEach(([k, e]) => { if (e) e.dataset.edit = k; }); if (typeof window.__editEnter === 'function') window.__editEnter(); pick(null); }
function leave() { document.body.classList.remove('editing'); bar.style.display = 'none'; Object.values(els).forEach((e) => { if (e) { delete e.dataset.edit; e.classList.remove('sel'); } }); save(); sets.open = true; }
// keybind remapping
const KB = window.__binds || (window.__binds = {}); const KB_DEF = window.__defaultBinds || { fwd: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', sprint: 'ShiftLeft', reload: 'KeyR', ability: 'KeyQ', ping: 'KeyG', revive: 'KeyE' };
const KB_NAMES = { fwd: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right', jump: 'Jump', sprint: 'Sprint', reload: 'Reload', ability: 'Class ability', ping: 'Ping', revive: 'Revive', light: 'Flashlight' };
const pretty = (c) => c.replace(/^Key/, '').replace(/^Digit/, '').replace('ShiftLeft', 'L Shift').replace('ShiftRight', 'R Shift').replace('ControlLeft', 'L Ctrl').replace('ControlRight', 'R Ctrl').replace('Space', 'Space').replace('Arrow', '');
const kbSec = document.createElement('div'); kbSec.innerHTML = '<div class="sec">Controls</div><div id="kbBox"></div><div style="margin-top:6px"><button class="chip" id="kbReset" type="button">Reset controls</button></div>';
sets.appendChild(kbSec);
function kbRender() {
  const b = $('kbBox'); if (!b) return; b.innerHTML = '';
  Object.keys(KB_NAMES).forEach((a) => {
    const row = document.createElement('div'); row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:4px 2px;gap:8px';
    const lb = document.createElement('span'); lb.className = 't'; lb.textContent = KB_NAMES[a];
    const btn = document.createElement('button'); btn.className = 'chip'; btn.type = 'button'; btn.dataset.act = a; btn.textContent = pretty(KB[a] || KB_DEF[a] || '?');
    btn.addEventListener('click', () => {
      btn.textContent = 'press a key...';
      const cap = (ev) => { ev.preventDefault(); ev.stopPropagation(); if (ev.code === 'Escape') { kbRender(); return; } KB[a] = ev.code; try { localStorage.setItem('nb10keys', JSON.stringify(KB)); } catch (e) {} kbRender(); };
      document.addEventListener('keydown', cap, { capture: true, once: true });
    });
    row.appendChild(lb); row.appendChild(btn); b.appendChild(row);
  });
}
kbRender();
$('kbReset').addEventListener('click', () => { Object.assign(KB, KB_DEF); try { localStorage.removeItem('nb10keys'); } catch (e) {} kbRender(); });
$('edBtn').addEventListener('click', enter);
$('custLayout').addEventListener('click', enter);
{ const PKEY='nb10panels';
  document.querySelectorAll('details.panel').forEach((d) => {
    const id = d.id; if (!id) return;
    try { const sv = JSON.parse(localStorage.getItem(PKEY) || '{}'); if (sv[id] && sv[id].w) { d.style.width = sv[id].w; d.style.height = sv[id].h; } } catch (e) {}
    new ResizeObserver(() => { if (!d.open || !d.style.width) return; try { const sv = JSON.parse(localStorage.getItem(PKEY) || '{}'); sv[id] = { w: d.style.width, h: d.style.height }; localStorage.setItem(PKEY, JSON.stringify(sv)); } catch (e) {} }).observe(d);
  }); }
$('custSet').addEventListener('click', () => { $('setPanel').open = true; sets.open = true; sets.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
$('hudGear').addEventListener('click', () => { const G = window.__game; if (G && G.net.mode === 'solo' && G.state.phase === 'play') G.pauseGame(); enter(); }); $('hudSet').addEventListener('click', () => { const G = window.__game; if (G && G.net.mode === 'solo' && G.state.phase === 'play') G.pauseGame(); $('setPanel').open = true; sets.open = true; sets.scrollIntoView({ block: 'center' }); }); $('edDone').addEventListener('click', leave);
$('edReset').addEventListener('click', () => { if (sel) delete U.lay[sel]; else U.lay = {}; applyLayout(); save(); });
const scale = (d) => { if (!sel) return; const l = curL(sel); l.s = Math.max(.4, Math.min(2.5, +((l.s || 1) + d).toFixed(2))); applyLayout(); };
$('edPlus').addEventListener('click', () => scale(.1)); $('edMinus').addEventListener('click', () => scale(-.1));
document.addEventListener('pointerdown', (ev) => {
  if (!document.body.classList.contains('editing')) return; if (ev.target.closest('#edBar')) return;
  const t = ev.target.closest('[data-edit]'); if (!t) { pick(null); return; }
  ev.preventDefault(); ev.stopPropagation(); const k = t.dataset.edit; pick(k); const l = curL(k); drag = { k, sx: ev.clientX, sy: ev.clientY, ox: l.x || 0, oy: l.y || 0, id: ev.pointerId };
}, true);
document.addEventListener('pointermove', (ev) => { if (!drag) return; const l = curL(drag.k); l.x = Math.round(drag.ox + ev.clientX - drag.sx); l.y = Math.round(drag.oy + ev.clientY - drag.sy); applyLayout(); }, true);
const up = () => { if (drag) { drag = null; save(); } };
document.addEventListener('pointerup', up, true); document.addEventListener('pointercancel', up, true);
// block game inputs while editing
['touchstart', 'mousedown', 'click'].forEach((n) => document.addEventListener(n, (ev) => { if (document.body.classList.contains('editing') && !ev.target.closest('#edBar')) { ev.stopPropagation(); if (ev.cancelable) ev.preventDefault(); } }, true));
// need icons: extend
window.__uiIcons = { gear: '<circle cx="12" cy="12" r="3.500"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>', move: '<path d="M12 2v20M2 12h20M12 2l-3 3M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3"/>', xh1: '<path d="M12 3v18M3 12h18"/>', xh2: '<path d="M12 3v6M12 15v6M3 12h6M15 12h6"/>', xh3: '<circle cx="12" cy="12" r="3" fill="currentColor"/>', xh4: '<circle cx="12" cy="12" r="7"/>', paint: '<path d="M12 3C6 3 3 7 3 11c0 4 3 6 5 6 2 0 1 4 4 4 5 0 9-4 9-9S17 3 12 3z"/><circle cx="8" cy="10" r="1" fill="currentColor"/><circle cx="12" cy="7" r="1" fill="currentColor"/><circle cx="16" cy="10" r="1" fill="currentColor"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.500" cy="8.500" r="1.200" fill="currentColor"/>', ping: '<circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="10"/>', minus: '<path d="M5 12h14" stroke-width="4"/>' };
Object.assign(window.SVGP, window.__uiIcons);
document.querySelectorAll('[data-i]').forEach((el) => { if (!el.firstChild && window.SVGP[el.dataset.i]) el.innerHTML = '<svg class="sv" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + window.SVGP[el.dataset.i] + '</svg>'; });
applyLayout(); applyStyle();
export { U, applyLayout };

document.getElementById('radar').addEventListener('click', (e) => { if (document.body.classList.contains('editing')) return; e.currentTarget.classList.toggle('big'); });

// first-run visual tutorial
(function () {
  let seen = false; try { seen = !!localStorage.getItem('nb10tut'); } catch (e) {}
  const t = document.createElement('div'); t.id = 'tut';
  const touch = document.body.classList.contains('touch') || ('ontouchstart' in window);
  const steps = touch ? [['move', 'Move', 'left thumb'], ['look', 'Look', 'drag right side'], ['flame', 'Fire', 'big button'], ['reload', 'Reload', ''], ['ping', 'Ping', 'tell team']] : [['move', 'Move', 'W A S D'], ['look', 'Aim', 'mouse'], ['flame', 'Fire', 'click'], ['reload', 'Reload', 'R'], ['ping', 'Ping', 'G']];
  t.innerHTML = '<div class="tc">' + steps.map(([i, l, s]) => '<div class="st"><span data-i="' + i + '"></span><b class="t">' + l + '</b><small>' + s + '</small></div>').join('') + '<div class="tx">tap to start</div></div>';
  const st = document.createElement('style');
  st.textContent = '#tut{position:fixed;inset:0;z-index:250;display:none;place-items:center;background:rgba(5,4,10,.82)}#tut.on{display:grid}#tut .tc{display:flex;gap:18px;flex-wrap:wrap;justify-content:center;max-width:90vw}#tut .st{width:92px;text-align:center;color:#fff}#tut .st [data-i]{font-size:44px;color:#00f0ff;display:block;animation:tp 1.2s ease-in-out infinite alternate}#tut .st b{display:block;margin-top:4px}#tut small{color:#a79fbd;font-size:12px}#tut .tx{width:100%;text-align:center;color:#00f0ff;margin-top:14px;font:700 14px system-ui}@keyframes tp{from{transform:scale(1)}to{transform:scale(1.15)}}';
  document.head.appendChild(st); document.body.appendChild(t);
  window.SVGP.look = '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M7 12h10M9 9l-2-2M15 9l2-2"/>'; window.SVGP.move = window.SVGP.move || '';
  const fill = () => t.querySelectorAll('[data-i]').forEach((el) => { if (!el.firstChild && window.SVGP[el.dataset.i]) el.innerHTML = '<svg class="sv" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + window.SVGP[el.dataset.i] + '</svg>'; });
  fill();
  const hide = () => { t.classList.remove('on'); try { localStorage.setItem('nb10tut', '1'); } catch (e) {} };
  t.addEventListener('click', hide); t.addEventListener('touchstart', hide); document.addEventListener('keydown', () => { if (t.classList.contains('on')) hide(); }); document.addEventListener('mousedown', () => { if (t.classList.contains('on')) hide(); }, true);
  document.getElementById('play').addEventListener('click', () => { if (seen) return; seen = true; t.classList.add('on'); setTimeout(hide, 9000); });
  window.__showTut = () => { t.classList.add('on'); };
})();
