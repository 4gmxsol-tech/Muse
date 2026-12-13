import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const ROOT = '/tmp/load/neon-breach10';
const MIME = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png','.glb':'model/gltf-binary','.json':'application/json','.webmanifest':'application/manifest+json'};
const srv = http.createServer((req,res)=>{ const u = decodeURIComponent(req.url.split('?')[0]); let p = path.join(ROOT, u === '/' ? 'index.html' : u); if(!fs.existsSync(p)||fs.statSync(p).isDirectory()){res.writeHead(404);res.end('nf');return;} res.writeHead(200,{'content-type':MIME[path.extname(p)]||'application/octet-stream'}); fs.createReadStream(p).pipe(res); });
await new Promise(r=>srv.listen(8099,r));
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--window-size=480,270','--mute-audio','--autoplay-policy=no-user-gesture-required']});
const page = await b.newPage();
await page.setViewport({width:480,height:270});
page.on('console', m=>{ const t=m.text(); if(!/Failed to load resource/.test(t)) console.log('PAGE:', t.slice(0,200)); });
page.on('pageerror', e=>console.log('PAGEERR:', String(e).slice(0,300)));
await page.goto('http://127.0.0.1:8099/', {waitUntil:'load'});
await new Promise(r=>setTimeout(r,12000));
const info = await page.evaluate(()=>({
  nb: !!window.__nbNet, g: !!window.__game,
  nbh: !!document.getElementById('nbhPlay'),
  buttons: [...document.querySelectorAll('button')].slice(0,25).map(b=>(b.id||'')+':'+(b.textContent||'').trim().slice(0,20)),
  menu: (document.getElementById('menu')||{style:{}}).style.display,
  ver: (document.getElementById('verTag')||{}).textContent,
  net: window.__nbNet ? {mode:__nbNet.NET.mode, room:__nbNet.NET.room, started:__nbNet.NET.started} : null,
  phase: window.__game ? __game.state.phase : null
}));
console.log(JSON.stringify(info,null,1));
await b.close(); srv.close();
