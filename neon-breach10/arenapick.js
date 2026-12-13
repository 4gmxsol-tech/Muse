// Arena picker: picking an arena opens a full-screen preview of the actual scene.
// Every still in arenas/ is a real render of that arena, baked from this build by
// tools/bake-arena-stills.mjs (the live game page, its own camera, one frame out).
// Nothing here draws an arena: the picker only shows the baked still and the copy.
(function () {
  const DIR = 'arenas/';
  // how each arena changes the match - written from the arena data, not guessed
  const PLAY = {
    depot: 'Open freight yard. Low cover, straight medium-range fights.',
    dunes: 'Bright desert ruins. Long sight lines across broken columns.',
    foundry: 'Lava pits cut the hall in two: you can jump them, drones cannot.',
    neon: 'Tight cover, long avenues, rain. Short duels around wall blocks.',
    glacier: 'Wide frozen field. Open ice, cold light, long shots.',
    skyline: 'Rooftop terraces and jump pads. Hold high ground for bonus damage.',
    tide: 'The tide rises and falls: water slows you. Climb the temple steps to stay dry.',
    storm: 'Lightning rings telegraph a strike: clear the ring or take the hit.',
    ember: 'Lava vents erupt into geysers that launch you, and burn if you stay.',
    relay: 'Hold a beacon ring to light it for armor and ammo. All three buffs damage.',
    frost: 'Glassy ice sheets: you slide, and a fast hit becomes an ice ram.',
    orbit: 'Low gravity deck. Huge jumps and long air dashes over stepped platforms.',
    spore: 'Spore clouds drift across the marsh: they damage and slow, drones too.',
    conveyor: 'Conveyor belts drag you and the drones along fixed lanes.',
    wells: 'Gravity wells pull you in, then shove you out.',
    lava: 'The lava floor rises each cycle. Stone platforms are the only safe ground.',
    mesa: 'Lightning strikes the open ground at random. Cover is the only shelter.',
    quake: 'Shockwave rings roll out from the basin centre: jump them.',
    nexus: 'EMP surges cut abilities across the core.',
    sun: 'A solar beam sweeps the arena. Keep moving or get burned.',
    plains: 'Widest arena: long sight lines, thin cover, mesas and pads for high ground.',
    crystal: 'Violet crystal desert at the widest scale. Sparse cover, long rotations.',
    titan: 'Biggest arena, fortress walls. Fights break into separate lanes.',
    meteor: 'Meteors fall on marked ground. Watch the floor, not just the drones.',
    cyclone: 'Dust devils wander the flats and shove whatever they catch.',
    breach: 'Teleport gates link opposite sides of the widest field.',
    slip: 'Speed lanes run the length of the deck and multiply your speed.',
    jade: 'Green hillside of stepped terraces: climb the garden for high ground.',
    colonnade: 'Marble hall of columns. Cover everywhere, clean lines between them.',
    citadel: 'Walled courtyard with a raised dais and crystal obelisks. Hold the centre.',
    horizon: 'Violet void ringed by pylons around a central dais.',
    station: 'Narrow corridors and offset doorways. Close quarters, hold a door.',
    maze: 'Four wall arms make a pinwheel of tight corners.',
    gale: 'Gales shove everyone between warning streaks. A canyon pass splits the map.',
    reactor: 'The core fires a shockwave ring every few seconds: jump it.',
    grid: 'Charge plates discharge across the floor. Step off before they fire.',
    voidbloom: 'Alien garden adrift in the void: stepped terraces for high ground, an open middle, broken islands drifting past the walls.'
  };

  const CSS = [
    '#arenaFull{position:fixed;inset:0;z-index:9000;display:none;background:#05040a;overflow:hidden;touch-action:pan-y}',
    '#arenaFull.on{display:block}',
    '#arenaFull .afImg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .18s ease}',
    '#arenaFull .afImg.rd{opacity:1}',
    '#arenaFull .afFall{position:absolute;inset:0}',
    '#arenaFull .afTop{position:absolute;top:0;left:0;right:0;height:120px;background:linear-gradient(rgba(4,3,10,.75),transparent);pointer-events:none}',
    '#arenaFull .afShade{position:absolute;left:0;right:0;bottom:0;height:58%;background:linear-gradient(transparent,rgba(4,3,10,.86) 46%,rgba(4,3,10,.97));pointer-events:none}',
    '#arenaFull .afClose{position:absolute;top:calc(10px + env(safe-area-inset-top));right:10px;width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:rgba(10,8,18,.6);color:#fff;font:400 26px/1 system-ui;display:grid;place-items:center;cursor:pointer;backdrop-filter:blur(6px)}',
    '#arenaFull .afInfo{position:absolute;left:0;right:0;bottom:0;padding:0 16px calc(16px + env(safe-area-inset-bottom));text-align:center}',
    '#arenaFull .afKick{font:700 10px/1 system-ui;letter-spacing:.22em;color:#9f94bd;text-transform:uppercase}',
    '#arenaFull .afName{margin:6px 0 0;font:900 clamp(22px,6.6vw,40px)/1.05 system-ui;letter-spacing:.02em;color:#fff;text-transform:uppercase}',
    '#arenaFull .afDesc{margin:8px auto 0;max-width:620px;font:400 13px/1.45 system-ui;color:#c9c1de}',
    '#arenaFull .afPlay{margin:8px auto 0;max-width:620px;font:600 13px/1.45 system-ui;color:#ffb27a}',
    '#arenaFull .afRow{display:flex;align-items:center;gap:10px;margin:16px auto 0;max-width:560px}',
    '#arenaFull .afNav{flex:0 0 auto;width:52px;height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.18);background:rgba(20,16,32,.72);color:#fff;font:400 24px/1 system-ui;display:grid;place-items:center;cursor:pointer}',
    '#arenaFull .afGo{flex:1 1 auto;height:52px;border-radius:14px;border:0;background:linear-gradient(180deg,#ff9a4a,#ff6a2a);color:#1a0d06;font:900 14px/1 system-ui;letter-spacing:.16em;text-transform:uppercase;cursor:pointer}',
    '#arenaFull .afGo:disabled{background:#2a2438;color:#7d7594}',
    '#arenaFull .afDot{margin:10px 0 0;font:600 10px/1 system-ui;letter-spacing:.18em;color:#7d7594;text-transform:uppercase}',
    '@media (max-height:520px){#arenaFull .afDesc{display:none}#arenaFull .afName{font-size:22px}#arenaFull .afRow{margin-top:10px}}',
    '@media (prefers-reduced-motion:reduce){#arenaFull .afImg{transition:none}}'
  ].join('');

  let box = null, img = null, els = null, list = [], idx = 0, open = false, picking = false;

  const tiles = () => [...document.querySelectorAll('#mapRow .mapc')];
  const curMap = () => { const t = document.querySelector('#mapRow .mapc.on'); return t ? t.dataset.m : ((window.__game && window.__game.save && window.__game.save.map) || 'depot'); };

  function build() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    box = document.createElement('div');
    box.id = 'arenaFull'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Arena preview');
    box.innerHTML = '<div class="afFall"></div><img class="afImg" alt=""><div class="afTop"></div><div class="afShade"></div>' +
      '<button class="afClose" type="button" aria-label="Close">&times;</button>' +
      '<div class="afInfo"><div class="afKick"></div><h2 class="afName"></h2><p class="afDesc"></p><p class="afPlay"></p>' +
      '<div class="afRow"><button class="afNav" type="button" data-d="-1" aria-label="Previous arena">&#8249;</button>' +
      '<button class="afGo" type="button">Choose arena</button>' +
      '<button class="afNav" type="button" data-d="1" aria-label="Next arena">&#8250;</button></div>' +
      '<div class="afDot">Swipe or use the arrows</div></div>';
    document.body.appendChild(box);
    img = box.querySelector('.afImg');
    els = { kick: box.querySelector('.afKick'), name: box.querySelector('.afName'), desc: box.querySelector('.afDesc'), play: box.querySelector('.afPlay'), go: box.querySelector('.afGo'), fall: box.querySelector('.afFall') };

    box.addEventListener('click', (e) => {
      if (e.target.closest('.afClose')) { close(); return; }
      const nav = e.target.closest('.afNav'); if (nav) { go(+nav.dataset.d); return; }
      if (e.target.closest('.afGo')) { choose(); }
    });
    let tx = 0, ty = 0, tt = 0;
    box.addEventListener('touchstart', (e) => { const t = e.touches[0]; tx = t.clientX; ty = t.clientY; tt = Date.now(); }, { passive: true });
    box.addEventListener('touchend', (e) => {
      const t = e.changedTouches[0], dx = t.clientX - tx, dy = t.clientY - ty;
      if (Date.now() - tt > 700 || Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy)) return;
      go(dx < 0 ? 1 : -1);
    }, { passive: true });
    document.addEventListener('keydown', (e) => {
      if (!open) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    });
    // a match start always closes the preview
    ['play', 'nbhPlay'].forEach((id) => { const b = document.getElementById(id); if (b) b.addEventListener('click', () => close(), true); });
  }

  function paint() {
    const t = list[idx]; if (!t) return;
    const id = t.dataset.m, name = (t.querySelector('b') || {}).textContent || id;
    const tag = (t.querySelector('span') || {}).textContent || '';
    els.kick.textContent = 'Arena ' + (idx + 1) + ' / ' + list.length;
    els.name.textContent = name;
    els.play.textContent = PLAY[id] || '';
    els.play.style.display = PLAY[id] ? '' : 'none';
    els.desc.textContent = PLAY[id] ? '' : tag;          // the tagline would only repeat the play line
    els.desc.style.display = PLAY[id] ? 'none' : '';
    const th = t.querySelector('i');
    els.fall.style.background = th ? (th.style.background || '') : '';
    const sel = id === curMap();
    els.go.textContent = sel ? 'Currently selected' : 'Choose arena';
    els.go.disabled = sel;
    img.classList.remove('rd');
    img.alt = name + ' arena';
    img.onload = () => { if (open && list[idx] && list[idx].dataset.m === id) img.classList.add('rd'); };
    img.src = DIR + id + '.webp';
    if (img.complete && img.naturalWidth) img.classList.add('rd');
    [idx - 1, idx + 1].forEach((k) => { const n = list[(k + list.length) % list.length]; if (n) { const p = new Image(); p.src = DIR + n.dataset.m + '.webp'; } });
  }

  function go(d) { idx = (idx + d + list.length) % list.length; paint(); }

  function show(i) {
    if (!box) build();
    list = tiles(); if (!list.length) return;
    idx = Math.max(0, Math.min(i, list.length - 1));
    open = true; box.classList.add('on');
    document.documentElement.style.overflow = 'hidden';
    paint();
    const c = box.querySelector('.afClose'); if (c && c.focus) try { c.focus({ preventScroll: true }); } catch (e) {}
  }
  function close() {
    if (!box || !open) return;
    open = false; box.classList.remove('on');
    document.documentElement.style.overflow = '';
  }
  function choose() {
    const t = list[idx]; if (!t) return;
    if (t.dataset.m !== curMap()) { picking = true; try { t.click(); } finally { picking = false; } }   // the game's own picker handler applies it
    close();
  }

  function wire() {
    const row = document.querySelector('#mapRow .maps');
    if (row) {
      row.addEventListener('click', (e) => {
        if (picking) return;                     // our own Choose button is replaying the tap for the game
        const t = e.target.closest('.mapc'); if (!t) return;
        e.preventDefault(); e.stopImmediatePropagation();
        const all = tiles(); show(all.indexOf(t));
      }, true);
    }
    // home screen arena card: the thumbnail opens the full preview, the arrows still cycle
    const card = document.getElementById('nbhMap');
    if (card) card.addEventListener('click', (e) => {
      if (e.target.closest('button[data-d]')) return;
      e.preventDefault(); e.stopImmediatePropagation();
      const all = tiles(); const i = all.findIndex((t) => t.dataset.m === curMap());
      show(i < 0 ? 0 : i);
    }, true);
  }

  const boot = () => { if (document.querySelector('#mapRow .mapc')) wire(); else setTimeout(boot, 500); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 300));
  else setTimeout(boot, 300);
})();
