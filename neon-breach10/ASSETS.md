# Neon Breach — shipped asset sources & licenses

Every third-party asset bundled in this folder (repo, GitHub Pages deployment and Android APK) is listed here.

## 3D models / animations

| File | What it is | Source | License |
| --- | --- | --- | --- |
| `assets/kay_knight.glb` | Knight character + 76 animations (also used for the Vanguard default character) | KayKit Character Pack — Adventurers 1.0, github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventurers-1.0 | CC0 1.0 (see `assets/KAYKIT-LICENSE.txt`) |
| `assets/kay_rogue.glb` | Rogue character + animations | same KayKit Adventurers pack | CC0 1.0 |
| `assets/kay_mage.glb` | Mage character + animations | same KayKit Adventurers pack | CC0 1.0 |
| `assets/kay_barbarian.glb` | Barbarian character + animations | same KayKit Adventurers pack | CC0 1.0 |
| `models/RobotExpressive.glb` | "Bolt" robot character + animations | "RobotExpressive" by Tomas Laulhe (quaternius.com), via three.js examples (modified by Don McCurdy) | CC0 1.0 |

Weapons, arenas, pickups, drones and every other model are generated in code (procedural Three.js geometry) — original work, no third-party assets.

The previous default character (`assets/soldier.glb`, a Mixamo-derived model) was removed in v12e154: Adobe's license covers embedding in a game but is unclear on redistributing the raw downloadable model file, so it was replaced with the CC0 KayKit knight.

## Libraries (`lib/`)

| File | License |
| --- | --- |
| `three.module.js`, `three.core.js`, `GLTFLoader.js`, `SkeletonUtils.js`, `BufferGeometryUtils.js` (three.js) | MIT (`lib/LICENSE-three`) |
| `peerjs.min.js` (PeerJS 1.5.4) | MIT (`lib/LICENSE-peerjs`) |
| `qrgen.js` (qrcode-generator, Kazuhiko Arase) | MIT |
| `jsqr.js` (jsQR, Cosmo Wolfe) | Apache-2.0 |
| `mqttlite.js` | original in-project code |

## Audio, fonts, icons

All sound effects and music are synthesized in code (WebAudio). UI uses system fonts. App icons (`icon-192.png`, `icon-512.png`) are generated in-project.
