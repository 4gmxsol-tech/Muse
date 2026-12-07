// v12e111: live in-game scoreboard (hold Tab, or tap SCORE on touch)
(function () {
  const css = document.createElement('style');
  css.textContent = `
#nbSb{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:60;min-width:min(520px,92vw);max-width:94vw;padding:14px 16px;border-radius:18px;background:linear-gradient(180deg,rgba(30,22,50,.94),rgba(10,8,20,.96));border:1px solid rgba(124,232,255,.4);box-shadow:0 14px 50px rgba(0,0,0,.7);color:#fff;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;display:none;pointer-events:none}
body.nbsb #nbSb{display:block}
#nbSb h3{margin:0 0 8px;font-size:12px;letter-spacing:.3em;color:#7ce8ff;font-weight:800}
#nbSb table{width:100%;border-collapse:collapse;font-size:14px;font-weight:700}
#nbSb th{font-size:10px;letter-spacing:.18em;color:#9a8fb8;text-align:right;padding:4px 8px;font-weight:800}
#nbSb th:first-child,#nbSb td:first-child{text-align:left}
#nbSb td{padding:7px 8px;text-align:right;border-top:1px solid rgba(255,255,255,.08)}
#nbSb tr.me td{color:#ffb25a}
#nbSb tr.top td:first-child:before{content:"\\2605 ";color:#ffd23f}
#nbSb .cl{font-size:10px;color:#9a8fb8;letter-spacing:.1em;margin-left:6px}
#nbSbBtn{position:fixed;z-index:70;right:8px;top:216px;width:38px;height:38px;border-radius:12px;border:1px solid #fff4;background:rgba(15,12,24,.6);color:#fff;font:800 9px system-ui,sans-serif;letter-spacing:.04em;cursor:pointer;padding:0;display:none}
body.touch.playing #nbSbBtn{display:block}
html body.touch #nbSbBtn{top:auto;bottom:calc(168px + 150px);right:14px}
@media (orientation:landscape) and (max-height:520px){html body.touch #nbSbBtn{top:100px!important;bottom:auto!important;right:auto!important;left:172px!important}}
`;
  document.head.appendChild(css);
  const box = document.createElement('div'); box.id = 'nbSb'; document.body.appendChild(box);
  const btn = document.createElement('button'); btn.id = 'nbSbBtn'; btn.type = 'button'; btn.textContent = 'SCORE'; document.body.appendChild(btn);
  const G = () => window.__game;
  const esc = (s) => String(s || '').replace(/[<>&"]/g, '');
  const rows = () => {
    const g = G(), n = g && g.net, s = g && g.state;
    if (!n || n.mode === 'solo') return null;
    const data = window.__sbData || (n.mode === 'host' && window.__sbRows ? window.__sbRows() : []);
    return data;
  };
  const render = () => {
    const g = G(), s = g && g.state, n = g && g.net; if (!s) return;
    let html = '<h3>' + (n && n.mode !== 'solo' ? 'PARTY SCOREBOARD' : 'RUN STATS') + '</h3>';
    const d = rows();
    if (d && d.length) {
      const best = Math.max(0, ...d.map((r) => r[2] || 0));
      html += '<table><tr><th>PLAYER</th><th>KILLS</th><th>DAMAGE</th><th>REVIVES</th></tr>' + d.map((r, i) => '<tr class="' + ((r[2] || 0) === best && best > 0 ? 'top ' : '') + (i === 0 && n.mode === 'host' ? 'me' : '') + '"><td>' + esc(r[0]) + '<span class="cl">' + esc(r[1]) + '</span></td><td>' + (r[2] || 0) + '</td><td>' + (r[3] || 0) + '</td><td>' + (r[4] || 0) + '</td></tr>').join('') + '</table>';
    } else {
      const acc = s.shots ? Math.round(s.hits / s.shots * 100) : 0;
      html += '<table><tr><th>STAT</th><th>VALUE</th></tr>' + [['Wave', s.wave], ['Score', s.score], ['Kills', s.kills], ['Headshots', s.headshots], ['Accuracy', acc + '%'], ['Best combo', s.bestCombo || 0], ['Time', Math.floor(s.time / 60) + ':' + String(Math.floor(s.time % 60)).padStart(2, '0')]].map((r) => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>').join('') + '</table>';
    }
    box.innerHTML = html;
  };
  let iv = 0;
  const show = (on) => { document.body.classList.toggle('nbsb', on); clearInterval(iv); if (on) { render(); iv = setInterval(render, 400); } };
  document.addEventListener('keydown', (e) => { if (e.key === 'Tab' && G() && G().state.phase === 'play') { e.preventDefault(); if (!e.repeat) show(true); } });
  document.addEventListener('keyup', (e) => { if (e.key === 'Tab') show(false); });
  btn.addEventListener('click', (e) => { e.stopPropagation(); show(!document.body.classList.contains('nbsb')); });
  setInterval(() => { const g = G(); const playing = !!(g && g.state.phase === 'play' && g.state.alive); document.body.classList.toggle('playing', playing); if (!playing && document.body.classList.contains('nbsb') && g && g.state.phase !== 'play') show(false); if (g && g.net.mode === 'host' && window.__sbRows && window.__netBc && g.net.started) { const r = window.__sbRows(); window.__sbData = r; window.__netBc({ t: 'sbl', rows: r }); } }, 2000);
})();
