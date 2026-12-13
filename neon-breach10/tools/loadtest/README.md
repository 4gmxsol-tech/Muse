# Host load test (neon-breach10)

Drives the real page as host in headless Chrome and connects N protocol clients that speak the
same relay protocol a phone does (hi -> wel, 20 Hz position packets, ping/pong, snapshots).
No game code is stubbed except `renderer.render`, which is switched off so the numbers show the
host's simulation and network cost instead of the test machine's GPU.

    npm i puppeteer-core mqtt aedes ws
    node loadtest.mjs --clients 10 --seconds 20 --wave 8 --extra 20 --tag before
    node loadtest-live.mjs --clients 10 --seconds 20 --wave 8 --extra 20 --tag live

`loadtest.mjs` serves a local copy of the folder and runs a local MQTT broker on :8099, so the
relay path is measured without public-broker throttling. Point it at a build with
`const BROKERS = ['ws://127.0.0.1:8099/mqtt']` in game.js (local copy only, never committed).
`loadtest-live.mjs` loads the live GitHub Pages build and uses the three public brokers.

Per second it reports, per client: snapshots received, bytes per snapshot, RTT (ping/pong);
and on the host: frames, simulation seconds, JS time inside `frame()`. `--diag 1` adds
WebSocket send counts, large JSON.stringify time and inbound handler time.

`solo.mjs` is a smoke check that the live page still boots and plays alone.

Caveat: this sandbox has one CPU core shared with Chrome, the broker and the clients, so its
frame rate is not a phone's. Snapshot rate, snapshot size, host uplink and RTT are the
numbers that transfer.
