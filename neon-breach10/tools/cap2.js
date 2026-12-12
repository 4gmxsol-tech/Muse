// cap2.js - drive the live game in headless Chrome and capture frames.
// usage: node cap2.js <url> <outdir> <w> <h> <tag> <planfile>
// plan: JSON array of steps. {"wait": ms} pauses. {"eval": "js", "label": "NAME"} evaluates
// in the page, prints "ev NAME => <json>", and writes <outdir>/<tag>_<NAME>.jpg.
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');

const [url, outdir, W, H, tag, planfile] = process.argv.slice(2);
if (!planfile) { console.error('usage: node cap2.js <url> <outdir> <w> <h> <tag> <planfile>'); process.exit(2); }
const plan = JSON.parse(fs.readFileSync(planfile, 'utf8'));
fs.mkdirSync(outdir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: [
      '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
      '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox',
      '--autoplay-policy=no-user-gesture-required', '--mute-audio',
      `--window-size=${W},${H}`,
    ],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: +W, height: +H, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.log('pageerror ' + (e && e.message)));
    page.on('console', (m) => { if (m.type() === 'error') console.log('consoleerr ' + m.text().slice(0, 200)); });
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });

    for (const step of plan) {
      if (step.wait) { await sleep(step.wait); continue; }
      if (step.eval) {
        let out;
        try {
          out = await page.evaluate(`(()=>{ try { return (${step.eval}); } catch(e) { return 'ERR ' + (e && e.message); } })()`);
        } catch (e) {
          out = 'EVALFAIL ' + (e && e.message);
        }
        const shown = typeof out === 'string' ? out : JSON.stringify(out);
        if (step.label) {
          console.log('ev ' + step.label + ' => ' + JSON.stringify(shown));
          const file = path.join(outdir, tag + '_' + step.label + '.jpg');
          try { await page.screenshot({ path: file, type: 'jpeg', quality: 86 }); } catch (e) { console.log('shotfail ' + e.message); }
        } else {
          console.log('ev => ' + JSON.stringify(shown));
        }
      }
    }
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error('fatal ' + (e && e.stack || e)); process.exit(1); });
