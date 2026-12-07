// v12e118: 1v1 duel shortcut + winner bonus XP (uses the existing PvP arena, first to 10 kills)
(function () {
  const DK = 'nb10duel', BONUS = 100;
  let rec = { w: 0, l: 0 }; try { Object.assign(rec, JSON.parse(localStorage.getItem(DK) || '{}')); } catch (e) {}
  const css = document.createElement('style');
  css.textContent = '#nbHome .duel{font:800 15px system-ui,sans-serif;letter-spacing:.12em;color:#fff1e0;background:linear-gradient(180deg,#7a2a3a,#4a1624);border:1px solid rgba(255,120,140,.55);border-radius:16px;padding:0 24px;min-height:56px;cursor:pointer;box-shadow:0 5px 0 #240a12}#nbHome .duel:active{transform:translateY(4px);box-shadow:0 1px 0 #240a12}#nbDuelBan{position:fixed;left:50%;top:18%;transform:translateX(-50%);z-index:30;padding:14px 26px;border-radius:18px;font:900 clamp(18px,3vw,28px) system-ui,sans-serif;letter-spacing:.12em;text-align:center;pointer-events:none;background:rgba(18,14,32,.92);border:2px solid #ffd23f;color:#ffd23f;box-shadow:0 0 40px rgba(255,210,63,.35);display:none}#nbDuelBan small{display:block;font-size:12px;letter-spacing:.14em;color:#d9ceef;margin-top:4px}#nbDuelBan.lose{border-color:#ff6a7a;color:#ff6a7a;box-shadow:0 0 40px rgba(255,80,100,.3)}';
  document.head.appendChild(css);
  const ban = document.createElement('div'); ban.id = 'nbDuelBan'; document.body.appendChild(ban);
  const wire = () => {
    const cta = document.querySelector('#nbHome .cta'); if (!cta || document.getElementById('nbDuel')) return;
    const b = document.createElement('button'); b.type = 'button'; b.id = 'nbDuel'; b.className = 'duel'; b.textContent = '1V1 DUEL';
    b.addEventListener('click', () => {
      const chip = document.querySelector('#modeRow .chip[data-mo="pvp"]'); if (chip) chip.click();
      const p = document.getElementById('nbhParty'); if (p) p.click();
    });
    cta.appendChild(b);
    const pb = document.getElementById('nbhParty');
    if (pb) pb.addEventListener('click', () => { const on = document.querySelector('#modeRow .chip.on[data-mo], #modeRow .chip.active[data-mo], #modeRow .chip.sel[data-mo]'); const m = on && on.dataset.mo; if (m === 'pvp' || m === 'teams') return; const chip = document.querySelector('#modeRow .chip[data-mo="pvp"]'); if (chip) chip.click(); }, true);
  };
  const me = () => { const g = window.__game, n = g && g.net; if (!n) return ''; if (n.mode === 'host') return String(n.name || '').toUpperCase(); const p = n.players && n.players.get(n.pid); return String((p && p.name) || n.name || '').toUpperCase(); };
  let lastT = '';
  const check = () => {
    wire();
    const el = document.getElementById('mTitle'), t = el ? el.textContent.trim() : '';
    if (t === lastT) return; lastT = t;
    const g = window.__game; if (!g || !g.net || g.net.mode === 'solo') return;
    if (!/ WINS$/.test(t) || /^TEAM /.test(t)) return;
    if (document.querySelectorAll('#mText tr').length > 3) return;
    const nm = me(); if (!nm) return;
    const won = t.toUpperCase().indexOf(nm) === 0;
    if (won) { rec.w++; try { localStorage.setItem('nb10xp', String((parseInt(localStorage.getItem('nb10xp') || '0', 10) || 0) + BONUS)); } catch (e) {} window.__nbLvlRefresh && window.__nbLvlRefresh(); }
    else rec.l++;
    try { localStorage.setItem(DK, JSON.stringify(rec)); } catch (e) {}
    ban.className = won ? '' : 'lose';
    ban.innerHTML = (won ? 'DUEL WON' : 'DUEL LOST') + '<small>' + (won ? '+' + BONUS + ' XP BONUS &middot; ' : '') + 'RECORD ' + rec.w + 'W ' + rec.l + 'L</small>';
    ban.style.display = 'block'; setTimeout(() => { ban.style.display = 'none'; }, 7000);
  };
  setInterval(check, 700);
  window.__nbDuel = () => rec;
})();
