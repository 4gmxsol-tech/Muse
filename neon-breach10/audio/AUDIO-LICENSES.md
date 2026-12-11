# Neon Breach audio: sources and licences

**Every sound in this folder is generated in-project by the synthesis code in
`nb-synth.js`. No third-party recordings, sample packs, tracker modules or ripped
game audio are used, bundled or referenced, for any sound.** There is nothing here
to attribute and nothing whose licence needs tracking beyond this file: the sounds
are original work created by this project's own code (noise generators, oscillators,
filters, envelopes and a small Schroeder reverb).

If an external source is ever added to this layer, it gets its own row below with the
source URL, the licence and a copy of the licence text, and that row must replace the
"generated in-project" claim for the sound it covers. This file must stay accurate:
a sound listed here as generated must have no external source.

## Per-sound inventory

`kind` is the string the game passes to `sfx()`; every row is one recipe in
`RECIPES` (`nb-synth.js`). "Generated" describes how the sound is made, not a source
file, because there is no source file.

| Kind | Generated from | Third-party audio |
| --- | --- | --- |
| pistol, smg, rifle, minigun, shotgun, sniper, magnum | Layered gunshot: highpassed transient crack, broadband snap, bandpassed noise body sweeping down in frequency, pitched sub thump, room tail, mechanical action clicks. Per-class numbers in the `GUN` table. | none, generated in-project |
| rail, snipeshot | Saw/sine sweep with vibrato plus FM warble, ion hiss, capacitor ping, sub drop, crackle train | none, generated in-project |
| arc | Square sweep with fast vibrato, highpassed crackle clicks, sub | none, generated in-project |
| gl | Low thunk, hollow bandpass pop, latch click | none, generated in-project |
| flame | Filtered pink-noise swell plus low saw body | none, generated in-project |
| bow | String twang (saw + sine), arrow whoosh | none, generated in-project |
| blade | Bandpassed noise swell sweeping up, saw body | none, generated in-project |
| boom, blast | Lowpassed noise with rumble shaping, highpassed crack, sub drop, debris clicks, long reverb | none, generated in-project |
| hit, headshot | Metallic tick, ring, short noise tail (brighter for headshot) | none, generated in-project |
| shield, shieldbreak | Glassy ring plus clicks; shatter adds highpassed noise burst and a click cloud | none, generated in-project |
| enemyshot, die, boss, phase, pull, acid | Dull enemy gunshot; servo power-down with descending saw and metal clatter; sub-heavy horn; downward sweeps; rising suction; highpassed sizzle | none, generated in-project |
| hurt, heartbeat, step | Muffled square thud, sub pulse pair, soft lowpassed thud | none, generated in-project |
| reload, empty, latch, lock, turret, mine, overheat | Mechanical click sequences, thunks and metal rings, timed per weapon class | none, generated in-project |
| ui, buy, deny, zoom, combo, swap, surge | Short clicks and two-note blips | none, generated in-project |
| pickup, coin, powerup, armor, killding, sting, wave, win, lose | Short triangle/sine/saw figures and arpeggios | none, generated in-project |
| ambience (per map) | Looping bed: detuned sub drone, mains hum where a map has power, pink-noise air and gusts, ground rumble, rain hiss, sparse distant clanks and crackles. Seamless 6 s loop, crossfaded at the seam. | none, generated in-project |

## Dependencies

The layer uses the browser's built-in WebAudio API (`AudioContext`,
`AudioBufferSourceNode`, `GainNode`, `StereoPannerNode`, `DynamicsCompressorNode`,
`BiquadFilterNode`). No audio library, no worklets, no network requests.

The offline renderer (`tools/render-demo.mjs`) uses only Node's standard library.

## Code

`nb-synth.js`, `nb-audio.js` and `tools/render-demo.mjs` are original to this
project and ship under the same terms as the rest of the Neon Breach source.
