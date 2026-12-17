# Neon Breach TURN credential endpoint

A single Cloudflare Worker that mints short-lived Cloudflare Realtime TURN credentials for the game.
The TURN key lives here as a Worker secret, never in the repo and never in the client.

## Why

Two phones on different mobile networks cannot connect peer to peer (both behind carrier NAT), and
the free public relay the game shipped with does not relay. This Worker plus Cloudflare Realtime TURN
gives every player a relay path that we control.

## One-time setup

1. Cloudflare dashboard -> Realtime -> TURN Server -> Get Started. This requires a card on the
   account even though the first 1,000 GB each month is free; that step is the account owner's.
2. Create a TURN key. Copy the `uid` (key id) and the `secret` (shown once).
3. Deploy:
   ```
   npx wrangler deploy
   npx wrangler secret put TURN_KEY_ID
   npx wrangler secret put TURN_KEY_API_TOKEN
   ```
4. Put the deployed URL into `TURN_ENDPOINT` in `game.js`. With it empty the game keeps its current
   behaviour, so this is safe to deploy before or after the Worker exists.

## What it returns

```
{ "iceServers": [ { "urls": ["stun:stun.cloudflare.com:3478", ...] },
                  { "urls": ["turn:turn.cloudflare.com:3478?transport=udp", ...],
                    "username": "...", "credential": "..." } ] }
```

The game passes that array to its peer connections, tries a direct connection first, then the
Cloudflare relay, then the older public stages.

## Failure behaviour

If the Worker cannot mint credentials (bad key, Cloudflare API down, origin refused) it answers with
a JSON `error` and a non-200 status. The game logs `[net] turn credentials unavailable: <reason>` and
falls back to the previous transport ladder, and a join that cannot connect still fails out loud with
the reason after its deadline instead of hanging.
