# Neon Breach audio layer

Procedural sound for the arena: weapon classes, impacts, enemies, reload, pickups,
UI, an ambience bed per map, a mixed bus graph, and persisted volume/mute.

Everything is synthesised in JavaScript at runtime. There are **no audio files**,
no samples and no downloads: the only cost on the wire is these two scripts
(~56 KB raw, ~15 KB gzipped together), and nothing is generated until after the
first user gesture, so the first paint is untouched.

| File | What it is |
| --- | --- |
| `nb-synth.js` | DSP core and every sound recipe. Pure JS (no WebAudio), so Node can render the same audio offline. |
| `nb-audio.js` | WebAudio engine: buses, limiter, ambience, voice pool, controls, persistence. Exposes `window.NeonAudio`. |
| `tools/render-demo.mjs` | Offline renderer used to record previews. Renders with the same bus levels and limiter as the game. |
| `AUDIO-LICENSES.md` | Where every sound comes from (all original, generated in-project). |

## Wiring (3 lines, all in files owned by the build task)

```html
<!-- index.html, after the other deferred scripts -->
<script defer src="audio/nb-synth.js"></script>
<script defer src="audio/nb-audio.js"></script>
```

```js
// game.js, first statement inside sfx()
function sfx(kind, vol = 1) {
  if (window.NeonAudio && NeonAudio.sfx(kind, vol)) return;
  // ... existing code untouched; it stays as the fallback for anything unknown
```

That is the whole integration. `NeonAudio.sfx()` accepts the game's existing kind
strings (including every alias the old chain handled, e.g. `lmg` -> rifle,
`shred` -> shotgun, `baton` -> blade) and returns `false` for a kind it does not
know, so the original synth still plays anything new that shows up.

Optional, and worth it:

```js
// game.js audioInit(), if you want the master mute to also silence the music:
master.disconnect(); master.connect(NeonAudio.externalBus());
// game.js where the arena/map is set up, to pin the ambience to the map
NeonAudio.arena(MAP);
```

Without the `arena()` call the layer watches `#hud` and picks the map from `?map=`,
so it still follows the match on its own.

## API

```js
NeonAudio.sfx(kind, vol)        // drop-in for the game's sfx(); true if handled
NeonAudio.fire(cls, opts)       // force a weapon class: pistol|smg|rifle|minigun|shotgun|sniper|magnum|rail|arc|gl|flame|bow|blade
NeonAudio.impact('hit'|'headshot'|'shield'|'shieldbreak', opts)
NeonAudio.enemy('enemyshot'|'die'|'boss'|'phase'|'pull'|'acid', opts)
NeonAudio.reload(cls)           // timing/mechanics vary by class
NeonAudio.pickup('pickup'|'coin'|'powerup'|'armor'|'killding')
NeonAudio.ui('ui'|'buy'|'deny'|'zoom'|'combo'|'sting'|'wave'|'win'|'lose')
NeonAudio.arena(mapId)          // ambience for a map; NeonAudio.stopAmbient()
NeonAudio.setVolume(0..1) / setMuted(bool) / setFxVolume(0..1) / setQuality('low'|'high')
NeonAudio.state()               // diagnostics: context, baked buffers, bytes, voices, ambience
```

`opts` = `{ gain, pan (-1..1), rate, variant, delay }`. Pans default to a small
random spread so repeated shots do not stack in the centre.

## Controls and persistence

- The existing **Settings -> Volume** slider (`#sVol`) now drives this layer's master
  gain; **Effects volume** (`#sSfx`) drives the effects trim. Both keep their old
  persistence through the game's own save, and the layer also stores its own copy
  under `localStorage['nb10.audio.v1']`, so a stale or reset game save cannot bring
  the volume back to full.
- A **Mute all sound** checkbox is injected into the same settings panel from
  `nb-audio.js` (no HTML edit needed). `M` toggles mute anywhere outside a text field.
- The layer suspends the context when the tab is hidden.

## Mixing

| Bus | Gain | Carries |
| --- | --- | --- |
| weapons | 0.92 | gunfire, reload, explosions |
| impacts | 0.72 | hit, headshot, shield |
| enemies | 0.58 | enemy fire, deaths, boss, phase |
| player | 0.80 | hurt, heartbeat, footsteps |
| ui | 0.50 | clicks, pickups, stings |
| ambience | 0.30 | per-map bed, lowpassed at 6.2 kHz and sidechain-ducked under gunfire |

Master -> `DynamicsCompressor` (threshold -2 dB, ratio 12) -> destination. Every
sound is peak-normalised when it is baked (0.55-0.95 depending on the class), so the
limiter is insurance rather than a working part of the sound: in the rendered demo
the loudest moment sits at -2.1 dBFS with **0 dB** of gain reduction. Measured
separation between gunfire and the ambience bed is 11.2 dB (RMS).

## Cost

- 57 KB raw / ~15.6 KB gzipped of script. No audio requests, ever.
- Sounds are baked on first use (median 2.4 ms, worst 13.5 ms for the 1.6 s boss
  horn on a desktop CPU) and cached as `AudioBuffer`s. A preload pass bakes the
  common ones in `requestIdleCallback` slices after the first gesture, then the
  arena bed for the current map.
- Buffers are capped: past 12 MB the least recently used non-weapon buffers are
  evicted. A typical run holds 10-15 sounds (~2 MB) plus a 0.8 MB ambience loop.
- 26 concurrent voices (14 on `setQuality('low')`), with per-sound cooldowns on
  spam-prone kinds (UI, impacts, footsteps).

## Regenerating the preview recordings

```bash
node audio/tools/render-demo.mjs /tmp/nbdemo   # stage1-weapons.wav, stage2-mix.wav, mix-stats.json
ffmpeg -i /tmp/nbdemo/stage1-weapons.wav -codec:a libmp3lame -b:a 128k /tmp/nbdemo/stage1-weapons.mp3
```

## Adding or changing a sound

Recipes live in `RECIPES` in `nb-synth.js`. Most are one line built from the shared
helpers (`noiseBurst`, `toneBurst`, `click`, `blip`, `mechClank`, `gunShot`,
`explosion`, `ambient`). Gunfire is a parameter table (`GUN`) of crack, snap, body
sweep, sub, tail, mechanical action and reverb, so a new weapon class is a config
block rather than new code.
