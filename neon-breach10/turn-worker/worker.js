// Cloudflare Worker: mints short-lived Cloudflare Realtime TURN credentials for the game.
// The TURN key never leaves this Worker. Two secrets are required (set with `wrangler secret put`):
//   TURN_KEY_ID          - the key's uid from Realtime -> TURN Server
//   TURN_KEY_API_TOKEN   - the key's secret (shown once when the key is created)
// Optional: TTL_SECONDS (default 86400, clamped 300..86400), ALLOWED_ORIGINS (comma separated).
// API shape verified at https://developers.cloudflare.com/realtime/turn/generate-credentials/

export default {
  async fetch(request, env) {
    const cors = {
      'content-type': 'application/json',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET,OPTIONS',
      'access-control-allow-headers': 'content-type',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') return new Response(JSON.stringify({ error: 'GET only' }), { status: 405, headers: cors });

    // Best effort: only answer requests that come from the game's own pages. Origin is set by the
    // browser and can be spoofed by anything that is not a browser, so this reduces casual abuse of
    // the endpoint rather than preventing it.
    const allowed = (env.ALLOWED_ORIGINS || 'https://4gmxsol-tech.github.io').split(',').map((s) => s.trim()).filter(Boolean);
    const origin = request.headers.get('origin') || '';
    if (origin && allowed.length && !allowed.includes(origin)) {
      return new Response(JSON.stringify({ error: 'origin not allowed' }), { status: 403, headers: cors });
    }
    if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) {
      return new Response(JSON.stringify({ error: 'turn key not configured' }), { status: 500, headers: cors });
    }
    const ttl = Math.min(86400, Math.max(300, Number(env.TTL_SECONDS || 86400)));
    const url = 'https://rtc.live.cloudflare.com/v1/turn/keys/' + env.TURN_KEY_ID + '/credentials/generate-ice-servers';
    let r;
    try {
      r = await fetch(url, {
        method: 'POST',
        headers: { authorization: 'Bearer ' + env.TURN_KEY_API_TOKEN, 'content-type': 'application/json' },
        body: JSON.stringify({ ttl }),
      });
    } catch (e) {
      return new Response(JSON.stringify({ error: 'turn api unreachable' }), { status: 502, headers: cors });
    }
    const body = await r.text();
    // pass the iceServers payload straight through; the game reads { iceServers: [...] }
    return new Response(body, { status: r.ok ? 200 : r.status, headers: cors });
  },
};
