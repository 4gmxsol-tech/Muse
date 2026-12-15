# Capture harness notes (neon-breach10)

Everything here is for working on the game. None of it ships to the player.

The workspace box gets rebuilt without warning, and a rebuild wipes `/home/sandbox/harness`
and `/downloads`. The scripts and the recipes live in this folder so a rebuild costs minutes,
not an evening.

## Restore in three commands

    mkdir -p /home/sandbox/harness && cd /home/sandbox/harness
    npm i puppeteer-core
    cp /path/to/clone/neon-breach10/tools/cap2.js /home/sandbox/harness/

Chrome is already installed at `/usr/bin/google-chrome`; `puppeteer-core` drives it, so no
browser download is needed. No internet is needed beyond npm and the live site.

## cap2.js

    node cap2.js <url> <outdir> <w> <h> <tag> <planfile>

A plan is a JSON array of steps: `{"wait": 14000}` pauses, `{"eval": "js", "label": "NAME"}`
evaluates in the page, prints `ev NAME => <result>`, and writes `<outdir>/<tag>_<NAME>.jpg`.
The `eval` string is wrapped in `(()=>{ try { return (<expr>); } catch(e){...} })()`, so write
it as an expression.

Boot plan that works for the live site (the menu asks for a claim first):

    [{"wait":14000},
     {"eval":"(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/CLAIM/i.test(x.textContent));b.forEach(x=>x.click());return 'claim='+b.length})()","label":"CLAIM"},
     {"wait":1500},
     {"eval":"(()=>{document.getElementById('nbhPlay').click();return 'played'})()","label":"PLAY"},
     {"wait":6000},
     {"eval":"(()=>{const t=[...document.querySelectorAll('*')].find(e=>/^TAP TO START$/i.test((e.textContent||'').trim())&&e.children.length===0);if(t)t.click();return t?'started':'nostart'})()","label":"START"},
     {"wait":6000}]

Viewports in use: phone 390x844, desktop 1280x578 (and 1280x800 for stills).

## Useful handles inside the page

- `window.__game` exposes `state`, `player`, `camera`, `enemies`, `spawnEnemy`, `startWave`,
  `skipToWave(n)`, `damageEnemy`, `hurt`, `fire`, `ray`, `solids`, `enemyMeshes`, `renderer`,
  `keys`, `save`, `settings`, `net`, `pauseGame`, `endGame`, `openShop`.
- Enemy position is `e.root.position`. There is no `e.pos`; filtering on it silently hides
  every enemy.
- Current weapon is `state.cur`; magazine is `state.ammo[state.cur].mag` / `.res`.
- Camera rotation tracks `player.yaw` / `player.pitch` exactly. To aim: set both, then
  `camera.updateMatrixWorld(true)` before firing.
- Movement keys are the module map `keys` with codes `KeyW`/`KeyS`/`KeyA`/`KeyD`; dispatching
  KeyboardEvents on window works too.
- The arena picker is two-step: tapping a card opens `#arenaFull` preview, `.afGo` ("Choose
  arena") applies it. `save.map` and `window.__pendingMap` then hold the choice, and wave 1
  announces `ARENA: <NAME>`.

## Speed limits in this environment

- The simulation, not the drawing, is the bottleneck: with `renderer.render` stubbed out the
  loop still only manages about 8 frames a second at 480x270.
- `dt` is clamped to 0.05 in the frame loop, so game time runs at `0.05 * fps`. At 8 fps that
  is 0.4x real time. Wall-clock waits do not map to wave pacing.
- The bot experiment (aim + fire + move, driving `fire()` directly) lands about 1 hit in 50
  shots even when its own raycast along the same camera hits an enemy at 10 m. That bug was
  never solved; the injection point into the fire path is the suspect. Do not trust the bot
  as a player proxy until it is fixed.

## Version bump and push

Every build bumps the same label in three places, all identical:

1. `index.html`: `#verTag` text `NB10 v<label>` and the `?v=<label>` on the 29 script tags.
2. `sw.js`: `const CACHE = 'neon-breach10-v<n>'` (its own counter, bumped separately).
3. Confirm the live label after the push:
   `curl -s "https://4gmxsol-tech.github.io/Muse/neon-breach10/index.html?cb=$RANDOM" | grep -o 'NB10 v[0-9a-z]*'`

Push needs the GitHub token from the vault (`vault write-file`, key `password`, name
"GitHub token 4 sites (expires Dec 28 2026)"), used inline and deleted afterwards:

    cd /home/sandbox/Muse && git push "https://x-access-token:$(cat <vault-path>)/..." HEAD:main

Pages deploy takes 1 to 9 minutes and the builder stalls often. An empty commit pushed after
a failure, with nothing in flight, deploys in about a minute. Never retrigger while a run is
in flight: each new run cancels the previous one.

## Shipped log (what is live, as of v12e217)

- v12e208 lighting mood; arena layout seeded (mulberry32, fixed constant). The seed is
  load-bearing: it is what stopped a stray grey floor patch appearing.
- v12e209 fog depth (scene fog near x0.78, far x1.04, on top of each arena's own fog).
- v12e210/v12e211 viewmodel weight (walk bob, roll, run carry, landing lag) and a working
  recoil kick (`weaponKick` had been read in six places and never set).
- v12e212/v12e213 hit feedback: four ticks at the crosshair, white body / amber headshot,
  bigger kill tick, impact puff, stronger enemy flash. Ticks are white because red vanished
  against the red ring.
- v12e215 squads arrive 2-4 at a time from one bearing with a lull between squads; splitter
  band moved so splitters stop disappearing from wave 6.
- v12e216 squad spread: lanes plus a slight pincer; pair distance 1.0 m -> 7.5 m.
- v12e217 wave shapes from wave 6, composition only: rush (squads of 4-6, one bearing, no
  pause), siege (pairs, one elite in the back half that blows when it dies), ambush (from
  behind the player). Boss waves keep their own identity. Knobs live in `SHAPE_INFO`.

QA that has been run and passes on v12e217: pause mid-wave, reload mid-wave, death and
restart (PLAY AGAIN, id `play`), wave clear through the shop into the next wave, arena switch.
No console errors in any run.

## Do not

- Do not delete the two stale APKs in `neon-breach10/`; they are the user's files.
- Do not touch the arena picker or the `MAPS` data block from here; those belong to the arena
  work. `arenapick.js` and the `MAPS` block are not part of this harness.

## Which arena am I looking at

`window.__game.TH.name` is the loaded arena's name (Depot, Dunes, Foundry...). Read it rather
than guessing from the picture.

The default is Depot: `MAP` falls back to `'depot'` when `save.map` is unset, and a fresh
browser profile has no saved pick. A returning player opens whatever they last chose on the
arena row, so two screenshots from two machines can legitimately show different arenas.

Vantage matters more than it looks: spawn is at the edge of the yard looking out over open
ground, while the capture recipes teleport the player within a few metres of a target, which
puts the camera among crates and barrels. The same arena reads as bright and open from one and
dark and enclosed from the other.

## probe-party.mjs (v12e239)

    node probe-party.mjs http://127.0.0.1:8123/

Boots the page at a 390x844 phone viewport, taps CLAIM, taps PLAY WITH FRIENDS, and prints the party
sheet state: whether it opened, the room code, the host/client mode and the relay status line. Writes
`/tmp/shots/sheet2.jpg`. The live site needs about 22 s of boot before `window.__nbNet` exists.
