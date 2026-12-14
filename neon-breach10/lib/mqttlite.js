// Minimal MQTT 3.1.1 client over WebSocket (QoS 0 only). Used as a relay fallback when WebRTC cannot connect.
const enc = new TextEncoder(), dec = new TextDecoder();
function varlen(n) { const o = []; do { let b = n % 128; n = Math.floor(n / 128); if (n > 0) b |= 128; o.push(b); } while (n > 0); return o; }
function str(s) { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; }
function pkt(first, body) { return new Uint8Array([first, ...varlen(body.length), ...body]); }
export class Mqtt {
  constructor(url, cid, user, pass) { this.url = url; this.cid = cid; this.user = user || ''; this.pass = pass || ''; this.primary = false; this.ws = null; this.ready = false; this.onmsg = null; this.onclose = null; this.buf = new Uint8Array(0); this.ping = null; this.pid = 1; }
  connect(timeoutMs = 6000) {
    return new Promise((res, rej) => {
      let settled = false; const fail = (e) => { if (settled) return; settled = true; try { this.ws.close(); } catch (x) {} rej(e); };
      const t = setTimeout(() => fail(new Error('timeout')), timeoutMs);
      try { this.ws = new WebSocket(this.url, 'mqtt'); } catch (e) { clearTimeout(t); return rej(e); }
      this.ws.binaryType = 'arraybuffer';
      this.ws.onopen = () => { const f = 2 | (this.user ? 0x80 : 0) | (this.pass ? 0x40 : 0); const body = [...str('MQTT'), 4, f, 0, 30, ...str(this.cid)]; if (this.user) body.push(...str(this.user)); if (this.pass) body.push(...str(this.pass)); this.ws.send(pkt(0x10, body)); };
      this.ws.onerror = () => fail(new Error('ws error'));
      this.ws.onclose = () => { clearInterval(this.ping); const was = this.ready; this.ready = false; if (!settled) fail(new Error('closed')); else if (was && this.onclose) this.onclose(); };
      this.ws.onmessage = (ev) => {
        const d = new Uint8Array(ev.data); const nb = new Uint8Array(this.buf.length + d.length); nb.set(this.buf); nb.set(d, this.buf.length); this.buf = nb;
        for (;;) {
          if (this.buf.length < 2) return; let i = 1, mul = 1, len = 0, b;
          do { if (i >= this.buf.length) return; b = this.buf[i++]; len += (b & 127) * mul; mul *= 128; } while (b & 128);
          if (this.buf.length < i + len) return; const type = this.buf[0] >> 4, body = this.buf.slice(i, i + len); this.buf = this.buf.slice(i + len);
          if (type === 2) { if (body[1] === 0) { this.ready = true; if (!settled) { settled = true; clearTimeout(t); this.ping = setInterval(() => { try { this.ws.send(new Uint8Array([0xc0, 0])); } catch (e) {} }, 20000); res(this); } } else fail(new Error('refused')); }
          else if (type === 3) { const tl = (body[0] << 8) | body[1]; const topic = dec.decode(body.slice(2, 2 + tl)); const qos = (this.buf, 0); const payload = body.slice(2 + tl); if (this.onmsg) this.onmsg(topic, dec.decode(payload)); }
        }
      };
    });
  }
  subscribe(topic) { const id = this.pid++; this.ws.send(pkt(0x82, [id >> 8, id & 255, ...str(topic), 0])); }
  publish(topic, text) { if (!this.ready) return; try { this.ws.send(pkt(0x30, [...str(topic), ...enc.encode(text)])); } catch (e) {} }
  close() { this.ready = false; clearInterval(this.ping); try { this.ws.send(new Uint8Array([0xe0, 0])); this.ws.close(); } catch (e) {} }
}
