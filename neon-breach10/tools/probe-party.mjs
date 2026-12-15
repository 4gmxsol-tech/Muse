// Phone-viewport check of the party sheet on a build (v12e239). Drives the real page headlessly:
// boots, taps CLAIM, taps PLAY WITH FRIENDS, and prints the sheet state (open, room code, mode,
// relay status). Screenshot to /tmp/shots/sheet2.jpg.
//   node probe-party.mjs http://127.0.0.1:8123/      (a local copy on :8123)
//   node probe-party.mjs https://4gmxsol-tech.github.io/Muse/neon-breach10/   (needs 22 s boot wait)
// Needs puppeteer-core, which HARNESS-NOTES.md installs.
import puppeteer from 'puppeteer-core';
const URL = process.argv[2] || 'http://127.0.0.1:8123/';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-sandbox','--autoplay-policy=no-user-gesture-required','--mute-audio'] });
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
p.on('console', (m) => { const t = m.text(); if (!/Failed to load resource|favicon/.test(t)) console.log('CONSOLE', m.type(), t.slice(0, 200)); });
p.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)));
await p.goto(URL, { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 22000));
console.log('claim', await p.evaluate(() => { const bs = [...document.querySelectorAll('button')].filter((x) => /CLAIM/i.test(x.textContent)); bs.forEach((x) => x.click()); return bs.length; }));
await new Promise((r) => setTimeout(r, 1200));
console.log('pre', await p.evaluate(() => JSON.stringify({ sheet: !!document.getElementById('nbSheet'), open: typeof window.__nbSheetOpen, party: !!document.getElementById('nbhParty'), nbnet: !!(window.__nbNet && window.__nbNet.NET) })));
await p.evaluate(() => document.getElementById('nbhParty').click());
await new Promise((r) => setTimeout(r, 9000));
console.log('post', await p.evaluate(() => JSON.stringify({ on: document.getElementById('nbSheet').classList.contains('on'), code: document.getElementById('nbShCode').textContent, roomCode: (document.getElementById('roomCode') || {}).textContent, mode: window.__nbNet ? window.__nbNet.NET.mode : 'noNet', stat: document.getElementById('nbShStat').textContent, partyTxt: document.getElementById('nbhParty').textContent })));
await p.screenshot({ path: '/tmp/shots/sheet2.jpg', quality: 80, type: 'jpeg' });
await b.close();
