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

## loadtest-any.mjs (v12e235)

Same harness as loadtest-live.mjs, with two additions:

    node loadtest-any.mjs --local 1 --root /tmp/Muse/neon-breach10 --clients 10 --seconds 12 --wave 8 --tag after

`--local 1` serves `--root` on 127.0.0.1:8099 and drives that build against the real public
brokers, so a change can be measured before it is deployed. Without `--local` it drives the live
page. It also reports `uniqPerClientMed`: unique snapshots per client per second after dropping
repeats by the `sq` sequence number, which is the number that matters once the host publishes each
snapshot on more than one relay server.

Measured on v12e235, ten clients, public brokers, wave 8, 39 enemies: 4 unique snapshots per
client per second before, 15-16 after. Join failures on the free brokers did not move (6-7 of 10).

### --brokers (v12e238)

Which relay servers the protocol clients connect to, so the shipped configuration can be measured:

    --brokers public    the three free brokers only: a phone that cannot reach our relay
    --brokers all       our relay plus the free brokers: a phone that reaches all four (default config)
    --brokers private   our relay only

`public` is the default. Before v12e238 the host published snapshots only on our relay, so a
`--brokers public` run showed ten players in the host lobby with 0 snapshots per client: a phone
that could not reach our relay was welcomed and then got no frames. After v12e238 the same run
delivers 5 snapshots per client per second, and `--brokers all` is unchanged at 15.


### --killsocket (v12e240)

    node loadtest-any.mjs --local 1 --root /path/to/neon-breach10 --clients 6 --seconds 12 --brokers all --killsocket 4

At N seconds it kills client 1's connection to the first broker it joined (our relay under
`--brokers all`), which is the mid-session relay death a real guest hit on Dec 15, and it prints
`HOSTWARN`, the host-side silence banner text at the end of the run. Caveat measured on Dec 15:
from this sandbox the free brokers refuse connections (connack timeout), so a killed client has no
second broker to receive on and its unique snapshots stay at 0; the host's recovery to another
broker cannot be demonstrated here.
