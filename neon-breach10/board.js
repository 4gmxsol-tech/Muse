// v12e131: friends leaderboard + weekly tournament. No server: every phone keeps the results of rooms it played in.
(function () {
  const K = 'nb10board2';
  const ls = () => { try { return JSON.parse(localStorage.getItem(K)) || null; } catch (e) { return null; } };
  const sv = () => { try { localStorage.setItem(K, JSON.stringify(B)); } catch (e) {} };
  const wk = () => Math.floor(Date.now() / 6048e5);
  const B = ls() || { all: {}, w: 0, week: {}, last: null };
  if (B.w !== wk()) {
    const names = Object.keys(B.week || {});
    if (names.length) { names.sort((a, b) => B.week[b].dmg - B.week[a].dmg); B.last = { name: names[0], dmg: B.week[names[0]].dmg }; }
    B.w = wk(); B.week = {}; sv();
  }
  const esc = (s) => String(s).replace(/[<>&]/g, '');
  window.__nbBoardRows = function (rows, wave, pvp) {
    if (pvp || !rows || !rows.length) return;
    let ch = false;
    for (const r of rows) {
      const name = String(r[0] || '').slice(0, 18); if (!name) continue;
      const dmg = Math.round(r[3] || 0), kills = Math.round(r[2] || 0);
      for (const o of [B.all, B.week]) {
        const e = o[name] || { dmg: 0, kills: 0, wave: 0, games: 0 };
        e.dmg = Math.max(e.dmg, dmg); e.kills = Math.max(e.kills, kills); e.wave = Math.max(e.wave, wave || 0); e.games++; e.t = Date.now(); o[name] = e;
      }
      ch = true;
    }
    if (ch) sv();
  };
  window.__nbBoardHtml = function () {
    const tab = (o) => '<table class="sb"><tr><th>#</th><th>Player</th><th>Damage</th><th>Kills</th><th>Wave</th><th>Runs</th></tr>' +
      Object.keys(o).sort((a, b) => o[b].dmg - o[a].dmg).slice(0, 10).map((n, i) => '<tr' + (i === 0 ? ' class="mvp"' : '') + '><td>' + (i + 1) + '</td><td>' + esc(n) + '</td><td>' + o[n].dmg + '</td><td>' + o[n].kills + '</td><td>' + o[n].wave + '</td><td>' + o[n].games + '</td></tr>').join('') + '</table>';
    let h = '';
    if (B.last) h += '<div class="st" style="font-size:13px;color:#ffd23f">Last week&#39;s champion: ' + esc(B.last.name) + ' (' + B.last.dmg + ' damage)</div>';
    h += '<h3 style="margin:8px 0 4px;font-size:12px;letter-spacing:.14em;color:#7ce8ff">WEEKLY TOURNAMENT</h3>';
    h += Object.keys(B.week).length ? tab(B.week) : '<div class="st" style="font-size:13px">No results this week yet.</div>';
    h += '<h3 style="margin:14px 0 4px;font-size:12px;letter-spacing:.14em;color:#ffd23f">ALL TIME</h3>';
    h += Object.keys(B.all).length ? tab(B.all) : '<div class="st" style="font-size:13px">Finish a run, solo or with friends, and it lands here.</div>';
    return h;
  };
})();
