import * as THREE from './lib/three.module.js';
import { EffectComposer } from './lib/postprocessing/EffectComposer.js';
import { RenderPass } from './lib/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './lib/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './lib/postprocessing/OutputPass.js';
import { GLTFLoader } from './lib/GLTFLoader.js';
import { mergeGeometries } from './lib/BufferGeometryUtils.js';
// v12e208: arena layout must not move between builds. Everything below this point that draws
// from Math.random during world build (floor texture, props, fog, sky) now draws from a fixed
// seed instead, so a change to one layer cannot reshuffle the map. Restored to the real
// Math.random at the end of this module, so in-game randomness is untouched.
const __nbSeedRestore = (() => {
  const real = Math.random;
  let s = 0x1a2b3c4d;
  Math.random = () => {
    s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  return () => { Math.random = real; };
})();
import * as SkeletonUtils from './lib/SkeletonUtils.js';
import { Mqtt } from './lib/mqttlite.js';

const $ = (id) => document.getElementById(id);
const DEMO = false;
const SKEY = 'neonbreach6';
let save = {}; try { save = JSON.parse(localStorage.getItem(SKEY) || '{}') || {}; } catch (e) { save = {}; }
save = Object.assign({ hi: 0, kills: 0, bestWave: 0, games: 0, wins: 0, bestCombo: 0, settings: {} }, save);
save.meta = Object.assign({ cores: 0, perm: {}, board: [] }, save.meta || {}); save.meta.perm = Object.assign({ hp: 0, dmg: 0, coin: 0, spd: 0, crit: 0, rld: 0, arm: 0, reg: 0, mag: 0 }, save.meta.perm); if (!Array.isArray(save.meta.board)) save.meta.board = []; save.meta.ach = save.meta.ach || {}; save.meta.maps = save.meta.maps || [];
const _firstRun = !(save.settings && save.settings.quality);
const settings = Object.assign({ col: 'default', skin: 'stock', cls: 'assault', mode: 'campaign', vol: 0.6, sens: 1, music: true, diff: 'normal', quality: 'high', fov: 75, shake: true, fps: false, sfx: 1, assist: false, fx: true }, save.settings); save.settings = settings;
// v12e260: exact aim first. Assist now defaults off, and a save that had it on is switched off once
// (assistV) so the build he is testing is the raw one. The Settings checkbox still turns it back on.
if (settings.assistV !== 1) { settings.assist = false; settings.assistV = 1; }
// v12e263: the touch look default was 1.0 = 0.286 deg per CSS pixel, which on a phone reads as
// twitchy. 0.75 = 0.215 deg/px for touch; the Settings slider still spans 0.3 to 2.0 either way.
if ((('ontouchstart' in window) || navigator.maxTouchPoints > 0) && settings.sensV !== 1) { settings.sens = 0.75; settings.sensV = 1; }
function persist() { try { localStorage.setItem(SKEY, JSON.stringify(save)); } catch (e) {} }
const DIFF = { easy: { dmg: 0.6, hp: 0.8, coin: 1.3 }, normal: { dmg: 1, hp: 1, coin: 1 }, hard: { dmg: 1.5, hp: 1.35, coin: 0.8 }, nightmare: { dmg: 2.1, hp: 1.9, coin: 0.65, cnt: 1.3, spd: 1.12 } };
const diff = () => (gameMode() === 'daily' ? DIFF.hard : DIFF[settings.diff] || DIFF.normal);
const MAX_WAVE = 15, MAXP = 16, VOICE_MAX = 8;
const gameMode = () => (NET.mode === 'client' ? NET.gm || (NET.endless ? 'endless' : 'campaign') : settings.mode || 'campaign');
const isPvp = () => (gameMode() === 'pvp' || gameMode() === 'teams') && NET.mode !== 'solo';
const isTeams = () => gameMode() === 'teams' && NET.mode !== 'solo';
const pvpTeam = (pid) => (+pid) % 2;
function pvpName(pid) { const p = NET.players.get(pid); if (p) return p.name + (pid === 0 ? ' (host)' : ''); return pid === 0 ? (NET.name || 'Host') + ' (host)' : '?'; }
const isEndless = () => gameMode() === 'endless', isRush = () => gameMode() === 'rush', isDaily = () => gameMode() === 'daily', isStory = () => gameMode() === 'story', isDefense = () => gameMode() === 'defense';
const MODE_N = { C: 'Campaign', E: 'Endless', R: 'Boss rush', D: 'Daily' };
const dayKey = () => new Date().toISOString().slice(0, 10);
function hashStr(t) { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const DAILY_MUTS = [{ n: 'Glass cannons: 30% less enemy health, 30% more enemies', hp: 0.7, cnt: 1.3 }, { n: 'Tough hides: +50% enemy health', hp: 1.5 }, { n: 'Sprinters: enemies move 25% faster', spd: 1.25 }, { n: 'Swarm: 40% more enemies', cnt: 1.4 }, { n: 'Adrenaline: enemies 40% faster, 25% fewer', spd: 1.4, cnt: 0.75 }, { n: 'Horde night: 60% more enemies, weaker hides', cnt: 1.6, hp: 0.6 }, { n: 'Glass runner: your max health is halved', php: 0.5 }];
const dailyCfg = () => { const h = hashStr(dayKey()), maps = Object.keys(MAPS); return { day: dayKey(), seed: h, map: maps[h % maps.length], mut: DAILY_MUTS[(h >>> 5) % DAILY_MUTS.length] }; };
const CH_POOL = [
  { id: 'k50', n: 'Get 50 kills in one run', t: 50, m: (s) => s.kills, rw: 40 },
  { id: 'k120', n: 'Get 120 kills in one run', t: 120, m: (s) => s.kills, rw: 80 },
  { id: 'h15', n: 'Land 15 headshots in one run', t: 15, m: (s) => s.headshots, rw: 50 },
  { id: 'w6', n: 'Reach wave 6', t: 6, m: (s) => s.wave, rw: 40 },
  { id: 'w10', n: 'Reach wave 10', t: 10, m: (s) => s.wave, rw: 90 },
  { id: 'c12', n: 'Reach a 12x combo', t: 12, m: (s) => s.bestCombo, rw: 50 },
  { id: 'boss1', n: 'Defeat a boss', t: 1, m: (s) => s.bossKills || 0, rw: 60 },
  { id: 'sc5k', n: 'Score 5,000 in one run', t: 5000, m: (s) => s.score, rw: 70 },
  { id: 'k200', n: 'Get 200 kills in one run', t: 200, m: (s) => s.kills, rw: 120 },
  { id: 'h30', n: 'Land 30 headshots in one run', t: 30, m: (s) => s.headshots, rw: 90 },
  { id: 'c20', n: 'Reach a 20x combo', t: 20, m: (s) => s.bestCombo, rw: 90 },
  { id: 'sc12k', n: 'Score 12,000 in one run', t: 12000, m: (s) => s.score, rw: 130 },
  { id: 'w8', n: 'Reach wave 8', t: 8, m: (s) => s.wave, rw: 60 }
];
const dailyCh = () => { const h = hashStr(dayKey() + 'ch'); const picks = []; for (let i = 0; picks.length < 3 && i < 30; i += 5) { const c = CH_POOL[(h >>> i) % CH_POOL.length]; if (picks.indexOf(c) < 0) picks.push(c); } return picks; };
function chProgress() {
  const day = dayKey(); if (!save.meta.ch || save.meta.ch.day !== day) save.meta.ch = { day, prog: {}, done: {} };
  const ch = save.meta.ch; let gained = 0;
  for (const c of dailyCh()) {
    if (ch.done[c.id]) continue;
    const v = c.m(state) || 0;
    ch.prog[c.id] = Math.max(ch.prog[c.id] || 0, Math.min(c.t, v));
    if (v >= c.t) { ch.done[c.id] = 1; gained += c.rw; save.meta.cores += c.rw; toast('Challenge complete: ' + c.n + ' (+' + c.rw + ' cores)'); }
  }
  persist(); return gained;
}
function chLive() {
  if (NET.mode === 'client') return;
  const day = dayKey(); if (!save.meta.ch || save.meta.ch.day !== day) save.meta.ch = { day, prog: {}, done: {} };
  const ch = save.meta.ch; ch.marks = ch.marks || {};
  for (const c of dailyCh()) {
    if (ch.done[c.id]) continue;
    const v = c.m(state) || 0;
    if (v >= c.t) { ch.done[c.id] = 1; save.meta.cores += c.rw; persist(); say('CHALLENGE COMPLETE', 2, c.n + ' \u00b7 +' + c.rw + ' cores'); sfx('powerup', 0.7); continue; }
    if (v > (ch.prog[c.id] || 0)) ch.prog[c.id] = Math.min(c.t, v);
    if (v / c.t >= 0.5 && !ch.marks[c.id]) { ch.marks[c.id] = 1; toast('Challenge ' + Math.round(v / c.t * 100) + '%: ' + c.n); }
  }
}
let _rs = 0; function rnd() { if (!isDaily()) return Math.random(); _rs = (_rs + 0x6D2B79F5) | 0; let t = Math.imul(_rs ^ (_rs >>> 15), 1 | _rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const ACHX = {};
const ACH = [
  { id: 'first_blood', n: 'First Blood', d: 'Get a kill', t: () => save.kills + state.kills >= 1 },
  { id: 'first_head', n: 'Dead Eye', d: 'Land your first headshot', t: () => state.headshots >= 1 || (save.hsTot || 0) >= 1 },
  { id: 'kills500', n: 'Warlord', d: '500 total kills', t: () => save.kills + state.kills >= 500 },
  { id: 'centurion', n: 'Centurion', d: '100 total kills', t: () => save.kills + state.kills >= 100 },
  { id: 'slayer', n: 'Slayer', d: '1000 total kills', t: () => save.kills + state.kills >= 1000 },
  { id: 'sharpshooter', n: 'Sharpshooter', d: '10 headshots in one run', t: () => state.headshots >= 10 },
  { id: 'combo', n: 'Combo Master', d: 'Reach a 10 kill combo', t: () => state.bestCombo >= 10 },
  { id: 'wave5', n: 'Holding On', d: 'Reach wave 5', t: () => state.wave >= 5 },
  { id: 'wave10', n: 'Veteran', d: 'Reach wave 10', t: () => state.wave >= 10 },
  { id: 'wave15', n: 'Unbreakable', d: 'Reach wave 15', t: () => state.wave >= 15 },
  { id: 'boss', n: 'Giant Killer', d: 'Defeat a boss', t: () => !!ACHX.boss },
  { id: 'medic', n: 'Field Medic', d: 'Revive a teammate', t: () => !!ACHX.rev },
  { id: 'victor', n: 'Victory', d: 'Win a campaign run', t: () => !!ACHX.win },
  { id: 'ws3', n: 'Hot Streak', d: 'Win 3 games in a row', t: () => (save.meta.ws || 0) >= 3 },
  { id: 'nightmare', n: 'Nightmare Survivor', d: 'Win on Nightmare', t: () => !!ACHX.nm },
  { id: 'endless20', n: 'Marathon', d: 'Reach wave 20 in Endless', t: () => isEndless() && state.wave >= 20 },
  { id: 'bers', n: 'Cooled Down', d: 'Kill an enraged Berserker', t: () => !!ACHX.bersE },
  { id: 'bers3', n: 'Brawl Breaker', d: 'Kill 3 Berserkers in one run', t: () => (ACHX.bersN || 0) >= 3 },
  { id: 'rich', n: 'Big Spender', d: 'Hold 1000 coins at once', t: () => state.coins >= 1000 },
  { id: 'explorer', n: 'Explorer', d: 'Play all 5 arenas', t: () => (save.meta.maps || []).length >= 5 },
  { id: 'daily', n: 'Daily Driver', d: 'Finish a daily challenge', t: () => !!ACHX.daily },
  { id: 'rush', n: 'Boss Hunter', d: 'Finish Boss rush', t: () => !!ACHX.rush },
  { id: 'stalker', n: 'Ghost Buster', d: 'Kill 10 stalkers (total)', t: () => (save.meta.stalkK || 0) >= 10 },
  { id: 'dodger', n: 'Laser Dancer', d: 'Dodge 25 laser gate beams (total)', t: () => (save.meta.dodges || 0) >= 25 }
];
const COLS = [{ id: 'default', n: 'Team color', hex: 0 }, { id: 'crimson', n: 'Crimson', hex: 0xff3b4f, ach: 'first_blood' }, { id: 'gold', n: 'Gold', hex: 0xffc94a, ach: 'wave5' }, { id: 'emerald', n: 'Emerald', hex: 0x2ee27a, ach: 'sharpshooter' }, { id: 'ice', n: 'Ice', hex: 0x7fe8ff, ach: 'centurion' }, { id: 'violet', n: 'Violet', hex: 0xa66bff, ach: 'boss' }, { id: 'ember', n: 'Ember', hex: 0xff7a1a, ach: 'combo' }, { id: 'void', n: 'Void', hex: 0x6a2aff, ach: 'victor' }, { id: 'wraith', n: 'Wraith', hex: 0xd05aff, ach: 'stalker' }, { id: 'rose', n: 'Neon Rose', hex: 0xff4fa3, ach: 'dodger' }];
const SKINS = [{ id: 'stock', n: 'Stock' }, { id: 'tint', n: 'Color tint', ach: 'first_blood' }, { id: 'gold', n: 'Gold plated', ach: 'wave10' }, { id: 'neon', n: 'Neon glow', ach: 'victor' }];
const hasAch = (a) => !a || !!save.meta.ach[a];
const colHex = (id) => { const c = COLS.find((x) => x.id === id); return c && c.hex && hasAch(c.ach) ? c.hex : 0; };
const maxWave = () => (isEndless() ? 1e9 : isRush() ? 8 : isDaily() || isDefense() ? 10 : MAX_WAVE);
const evFor = (w) => WAVE_EVENTS[w];
const CLS = {
  assault: { n: 'Assault', d: 'Balanced. Ability FRENZY: 6s of fast fire and movement. Assault skills in the shop boost it.', ab: 'FRENZY', hp: 0, dmg: 1, spd: 1 },
  medic: { n: 'Medic', d: 'Regenerates health, revives teammates 2x faster. Ability PULSE: heals teammates within 13m for 40. Medic skills in the shop boost it.', ab: 'PULSE', hp: 0, dmg: 1, spd: 1.04 },
  sniper: { n: 'Sniper', d: 'Starts with the sniper rifle, +20% damage, -15 health. Ability OVERCHARGE: 6s of double damage. Sniper skills in the shop boost it.', ab: 'OVERCHARGE', hp: -15, dmg: 1.2, spd: 1, sniper: true },
  engineer: { n: 'Engineer', d: 'Starts with an Auto Turret and Mines. Ability DEPLOY: drops a free turret at your crosshair. Engineer skills in the shop boost it.', ab: 'DEPLOY', hp: 0, dmg: 1, spd: 1, kit: ['turret', 'mine'] },
  ghost: { n: 'Ghost', d: 'Fast and fragile, +10% damage, starts with the Plasma Blade. Ability CLOAK: 5s where enemy shots mostly miss. Ghost skills in the shop boost it.', ab: 'CLOAK', hp: -20, dmg: 1.1, spd: 1.12, kit: ['blade'] },
  pyro: { n: 'Pyro', d: 'Starts with the Flamethrower, +10 health. Ability INFERNO: burns every enemy within 9m. Pyro skills in the shop boost it.', ab: 'INFERNO', hp: 10, dmg: 1, spd: 1, kit: ['flame'] },
  volt: { n: 'Volt', d: 'Starts with the Arc Caster, +10% damage, -10 health, a bit faster. Ability CHAIN: lightning leaps between up to 6 enemies within 16m for 45 each and stuns them for 1.2s. Volt skills in the shop boost it.', ab: 'CHAIN', hp: -10, dmg: 1.1, spd: 1.05, kit: ['arc'] },
  warden: { n: 'Warden', d: 'Armored crowd breaker: +30 health, 30 armor, a little slower. Ability NOVA: a shockwave hurls every enemy within 11m back 7m, stuns them 1s and deals 25 damage. Warden skills in the shop boost it.', ab: 'NOVA', hp: 30, dmg: 1, spd: 0.97, armor: 30 },
  trapper: { n: 'Trapper', d: 'Starts with Mines, +10 health. Ability MINEFIELD: drops a ring of 6 proximity mines around you. Trapper skills in the shop boost it.', ab: 'MINEFIELD', hp: 10, dmg: 1, spd: 1, kit: ['mine'] },
  ranger: { n: 'Ranger', d: 'A fast marksman who starts with the Crossbow: +10% damage, -10 health, a bit quicker. Ability MARK: every enemy within 18m glows gold and takes +30% damage for 6s. Ranger skills in the shop boost it.', ab: 'MARK', hp: -10, dmg: 1.1, spd: 1.06, kit: ['xbow'] },
  tank: { n: 'Tank', d: 'Starts with 50 armor, +60 health, slower. Ability BULWARK: 6s taking 70% less damage. Tank skills in the shop boost it.', ab: 'BULWARK', hp: 60, dmg: 1, spd: 0.92, armor: 50 },
  cryo: { n: 'Cryo', d: 'Starts with the SMG, +10 health. Ability DEEP FREEZE: every enemy within 11m freezes solid for 3s (bosses thaw faster). Cryo skills in the shop boost it.', ab: 'DEEP FREEZE', hp: 10, dmg: 1, spd: 0.98, kit: ['smg'] },
  warp: { n: 'Warp', d: 'Starts with the Burst Rifle, +10% speed, -10 health. Ability BLINK: teleport 9m forward, straight through cover, with a 35 damage exit blast. Warp skills in the shop boost it.', ab: 'BLINK', hp: -10, dmg: 1, spd: 1.1, kit: ['burst'] },
  ronin: { n: 'Ronin', d: 'A duelist who starts with the Plasma Blade: +15% speed, -25 health. Ability BLADESTORM: a 3.5s spinning storm that cuts every enemy within 4.5m for 45 damage per second and makes you 40% faster. Ronin skills in the shop boost it.', ab: 'BLADESTORM', hp: -25, dmg: 1, spd: 1.15, kit: ['blade'] },
  alch: { n: 'Alchemist', d: 'Starts with the Shotgun, +10 health, slightly slower. Ability TOXIC FLASK: a green cloud poisons every enemy within 12m for 6s: 24 damage a second and a 45% slow. Alchemist skills in the shop boost it.', ab: 'TOXIC FLASK', hp: 10, dmg: 1, spd: 0.97, kit: ['shotgun'] },
  swarm: { n: 'Swarmer', d: 'Starts with the Hornet launcher, +5 health. Ability HIVE: releases 8 homing hornets in a ring that hunt the nearest enemies, 34 damage each plus a blast. Swarmer skills in the shop boost it.', ab: 'HIVE', hp: 5, dmg: 1, spd: 1.0, kit: ['horn'] },
  quake: { n: 'Quaker', d: 'Starts with the Shotgun, +20 health, slightly slower. Ability SLAM: smashes the ground, 90 damage to every ground enemy within 14m, stuns them for 2.5s and shoves them away. Quaker skills in the shop boost it.', ab: 'SLAM', hp: 20, dmg: 1, spd: 0.95, kit: ['shotgun'] },
  reaper: { n: 'Reaper', d: 'A harvester who starts with the Magnum: +15% damage, -20 health, a bit faster. Ability HARVEST: for 6s every kill heals you 12 health and you move 20% faster, so chain kills to stay alive. Reaper skills in the shop boost it.', ab: 'HARVEST', hp: -20, dmg: 1.15, spd: 1.04, kit: ['magnum'] },
  grav: { n: 'Gravitron', d: 'Starts with the SMG, slightly faster. Ability PULL: drags every ground enemy within 22m hard toward you, stuns them for 2s and deals 25 damage, so you can group them for a grenade or a burst. Gravitron skills in the shop boost it.', ab: 'PULL', hp: 0, dmg: 1, spd: 1.05, kit: ['smg'] }
};
const PERMS = [
  { k: 'dmg', br: 'OFFENSE', n: 'Firepower', d: '+4% damage', max: 10, cost: (l) => 50 + l * 40 },
  { k: 'crit', br: 'OFFENSE', req: 'dmg', n: 'Critical', d: '+4% crit chance (crits deal 160%)', max: 5, cost: (l) => 90 + l * 60 },
  { k: 'rld', br: 'OFFENSE', req: 'crit', n: 'Fast Hands', d: '-6% reload time', max: 5, cost: (l) => 80 + l * 55 },
  { k: 'hp', br: 'DEFENSE', n: 'Vitality', d: '+10 max health', max: 8, cost: (l) => 40 + l * 35 },
  { k: 'arm', br: 'DEFENSE', req: 'hp', n: 'Plating', d: 'Start each run with +12 armor', max: 4, cost: (l) => 90 + l * 60 },
  { k: 'reg', br: 'DEFENSE', req: 'arm', n: 'Nanobots', d: '+0.3 health regen/s', max: 4, cost: (l) => 100 + l * 70 },
  { k: 'coin', br: 'UTILITY', n: 'Scavenger', d: '+8% coins', max: 6, cost: (l) => 60 + l * 45 },
  { k: 'spd', br: 'UTILITY', req: 'coin', n: 'Agility', d: '+3% move speed', max: 6, cost: (l) => 60 + l * 45 },
  { k: 'mag', br: 'UTILITY', req: 'spd', n: 'Magnet', d: '+25% pickup pull radius', max: 4, cost: (l) => 70 + l * 50 }
];
let CURSRC = 0; const STATS = new Map();
const stat = (pid) => { let x = STATS.get(pid); if (!x) { x = { k: 0, d: 0, r: 0 }; STATS.set(pid, x); } return x; };
const WEV = { cnt: 1, hp: 1, spd: 1, name: '' };
const WAVE_EVENTS = { 7: { n: 'AMBUSH', sub: 'They were here all along', ambush: 1 }, 3: { n: 'SWARM', sub: 'Extra drones incoming', cnt: 1.4 }, 6: { n: 'ARMORED', sub: 'Enemies take more punishment', hp: 1.4 }, 8: { n: 'BLITZ', sub: 'Enemies move faster', spd: 1.25 }, 11: { n: 'SWARM', sub: 'A huge group is coming', cnt: 1.5 }, 12: { n: 'ARMORED BLITZ', sub: 'Tough and fast', hp: 1.3, spd: 1.2 }, 13: { n: 'HORDE', sub: 'Survive the flood', cnt: 1.6 }, 14: { n: 'ELITE', sub: 'The last push', hp: 1.5, spd: 1.1 } };
const STAGES = [
  { n: 'STAGE 1: THE BREACH', story: 'Drones pour through the rift. Hold the line.', boss: 'GATEKEEPER', bsub: 'The Gatekeeper guards the rift' },
  { n: 'STAGE 2: NEON DISTRICT', story: 'The city fell in one night. Take it back block by block.', boss: 'WARDEN', bsub: 'The Warden patrols the ruins' },
  { n: 'STAGE 3: THE FOUNDRY', story: 'They are built here. End the assembly line.', boss: 'OVERLORD', bsub: 'The Overlord has arrived' },
  { n: 'STAGE 4: STORM GRID', story: 'The grid feeds the rift. Cut the power.', boss: 'TEMPEST', bsub: 'The Tempest rides the storm' },
  { n: 'STAGE 5: CORE CHAMBER', story: 'The heart of the breach. Close it, whatever it takes.', boss: 'TITAN', bsub: 'The Titan has awakened' }
];
const stageOf = (w) => Math.max(0, Math.min(4, Math.ceil(w / 3) - 1));
const bossTitle = (w) => (isStory() ? STAGES[stageOf(w)].boss : w >= 15 ? 'SINGULARITY' : w >= 10 ? 'OVERLORD' : 'WARLORD');
const bossSub = (w) => (isStory() ? STAGES[stageOf(w)].bsub : w >= 15 ? 'The Titan has awakened' : w >= 10 ? 'The Overlord has arrived' : 'The Warlord is coming');
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }] };
const NET = { voice: new Set(), mode: 'solo', peer: null, conns: new Map(), hostConn: null, pid: 0, name: '', room: '', players: new Map(), emap: new Map(), bmap: new Map(), nextId: 1, started: false, hostReady: false, ready: new Set(), breakT: 0, snapT: 0, posT: 0, tk: new Map(), diag: [], via: '', reconn: 0, token: '', leaving: false, count() { return this.mode === 'host' ? 1 + this.conns.size : this.mode === 'client' ? 1 + this.players.size : 1; } };
const CUR = { t: null };
const IS_TOUCH = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
if (_firstRun && IS_TOUCH) settings.quality = 'low';
// ---------- maps ----------
const MAPS = {
  depot: { name: 'Depot', desc: 'Dusk freight yard. Crates, containers, sandbags.', floorBase: '#3d3a38', floorTint: [1, 1, 1], wallTint: [1, 1, 1], fog: [0x2b2033, 22, 95], sky: [[0, '#1c2a52'], [0.42, '#4a3960'], [0.62, '#a8543f'], [0.74, '#ff9a4a'], [0.78, '#3a2c33'], [1, '#241c22']], sunXY: [300, 355], sunRGB: '255,200,120', hemi: [0x6a76b8, 0x4a3626, 0.85], sunL: [0xffc084, 2.2, [-26, 26, -30]], lamp: 0xffb060, neon: [0xff8a3d, 0xff5e62, 0xffb25a, 0xff8a3d],
    crates: [[-8, -6, 2.4], [-6, -3.6, 1.4], [12, -6.5, 1.6], [-12, 8, 2.6], [4, 11, 2], [-3, 16, 3], [16, 10, 2.4], [-18, -14, 2.2], [0, -16, 1.8], [-20, 18, 2]],
    walls: [[9, -9, 6, 2.5, 2.6], [18, -18, 2.5, 6, 2.6]], pillars: [[-14, 0, 6.5], [14, 2, 6.5], [0, 0, 6.5], [-5, 20, 6.5], [7, -22, 6.5]],
    bags: [[-24, 6, 6, 0.5], [20, 8, 5, -0.6], [-2, -24, 7, 0.1]], lamps: [[-18, -18], [18, -18], [-18, 18], [18, 18]], barrels: [[-10, 12], [10, 16], [20, -4], [-22, -4], [6, -3], [-16, -20]], pits: [] },
  dunes: { name: 'Dust Bowl', desc: 'Bright desert ruins. Long sight lines, broken columns.', floorBase: '#c8a874', floorTint: [1.05, 1, 0.95], wallTint: [1.5, 1.25, 0.95], fog: [0xd9b886, 30, 130], sky: [[0, '#3f78b0'], [0.4, '#8fbbd8'], [0.6, '#efd9a6'], [0.74, '#f5c372'], [0.78, '#b58a52'], [1, '#8a6a3c']], sunXY: [640, 330], sunRGB: '255,240,200', hemi: [0xbcd4f0, 0xb08850, 1.05], sunL: [0xfff0cc, 3.0, [30, 40, -22]], lamp: 0xffd9a0, neon: [0xffd070, 0xffb050, 0xffd070, 0xffb050],
    crates: [[-10, -8, 3], [10, -10, 2.6], [-20, 4, 2.4], [18, 6, 3], [0, -3, 4], [-6, 12, 2], [8, 14, 2.4], [-24, -18, 3], [22, -22, 2.6], [-14, -24, 2]],
    walls: [[-12, -16, 8, 1.5, 2.4], [14, -16, 1.5, 8, 2.4], [-2, 5, 6, 1.2, 2]], pillars: [[-8, 0, 5], [8, 2, 3.2], [-18, -10, 5.5], [19, -4, 4], [0, -16, 6], [-3, 8, 2.6]],
    bags: [[-24, 10, 5, 0.3], [18, 12, 6, -0.5], [4, -22, 6, 0]], lamps: [[-18, -18], [18, 18]], barrels: [[-14, 12], [12, 14], [20, -8], [-22, -8], [4, -8]], pits: [] },
  foundry: { name: 'Foundry', desc: 'Dark furnace hall. Lava pits you can jump but enemies cannot cross.', floorBase: '#2c2826', floorTint: [1, 0.95, 0.9], wallTint: [0.8, 0.65, 0.6], fog: [0x1c0c0a, 18, 85], sky: [[0, '#0c0608'], [0.5, '#2a0f10'], [0.7, '#7a2a10'], [0.78, '#ff5a1a'], [0.8, '#1a0a08'], [1, '#120808']], sunXY: [300, 340], sunRGB: '255,110,40', hemi: [0x8a4a40, 0x2a1210, 0.75], sunL: [0xff8a50, 1.4, [-20, 30, -26]], lamp: 0xff5a20, neon: [0xff3a1a, 0xff6a20, 0xff3a1a, 0xff6a20],
    crates: [[-6, -6, 2.4], [6, -8, 2.4], [-16, 10, 2.6], [14, 12, 2.4], [0, 12, 2], [-22, -4, 2.2], [22, -2, 2.4], [-10, -22, 2], [12, -22, 2.2]],
    walls: [[-12, -1, 10, 2.4, 3], [12, -1, 10, 2.4, 3], [0, -14, 2.4, 9, 3]], pillars: [[-24, -24, 8], [24, -24, 8], [-24, 14, 8], [24, 14, 8], [0, 4, 8]],
    bags: [[-6, 18, 5, 0.1], [8, 18, 4, -0.1]], lamps: [[-18, -18], [18, -18], [-18, 18], [18, 18]], barrels: [[-8, 12], [8, 12], [-20, -4], [20, 0], [0, -4]], pits: [[-14, -13, 7, 4], [14, -13, 7, 4]] },
  neon: { name: 'Neon District', desc: 'Rain-dark cyber plaza. Neon signs, tight cover, long avenues.', floorBase: '#1b1a2b', floorTint: [0.9, 0.95, 1.2], wallTint: [0.7, 0.8, 1.3], fog: [0x0a0618, 16, 80], sky: [[0, '#05030f'], [0.4, '#150a34'], [0.62, '#4a1666'], [0.74, '#ff2fb4'], [0.78, '#12081e'], [1, '#080412']], sunXY: [330, 335], sunRGB: '255,60,200', hemi: [0x5a4aff, 0x1a0a2a, 0.8], sunL: [0xff40c8, 1.5, [-22, 28, -28]], lamp: 0x30e0ff, neon: [0x30e0ff, 0xff30c0, 0x30e0ff, 0xff30c0], dustCol: 0x8ae8ff, dustSize: 0.05,
    crates: [[-7, -7, 2.2], [7, -7, 2.2], [-15, 6, 2.6], [15, 6, 2.6], [0, 8, 2.4], [-22, -16, 2.2], [22, -16, 2.2], [0, -20, 2.6], [-8, 18, 2], [8, 18, 2]],
    walls: [[-10, -12, 1.4, 8, 3], [10, -12, 1.4, 8, 3], [0, 0, 10, 1.4, 3], [-20, 6, 1.4, 6, 3], [20, 6, 1.4, 6, 3]], pillars: [[-4, -4, 7], [4, -4, 7], [-18, -2, 7], [18, -2, 7], [0, 14, 7]],
    bags: [[-6, 22, 5, 0], [6, 22, 5, 0], [0, -26, 7, 0]], lamps: [[-16, -16], [16, -16], [-16, 16], [16, 16]], barrels: [[-12, 8], [12, 8], [0, -8], [-24, -8], [24, -8]], pits: [] },
  glacier: { name: 'Glacier', desc: 'Frozen field. Open ice, snow drifts, cold light and long shots.', floorBase: '#aebfcf', floorTint: [0.95, 1.02, 1.12], wallTint: [1.1, 1.25, 1.5], fog: [0xb7cce0, 26, 115], sky: [[0, '#4a7fb5'], [0.45, '#9cc4e4'], [0.65, '#dcebf6'], [0.74, '#f6efe4'], [0.78, '#9fb4c8'], [1, '#7f93a8']], sunXY: [560, 345], sunRGB: '240,250,255', hemi: [0xc8e0ff, 0x8aa0b8, 1.1], sunL: [0xe8f4ff, 2.6, [24, 38, -26]], lamp: 0xaee0ff, neon: [0x80d8ff, 0xb0f0ff, 0x80d8ff, 0xb0f0ff], dustCol: 0xffffff, dustSize: 0.1,
    crates: [[-9, -9, 2.8], [11, -8, 3], [-18, 8, 2.4], [16, 10, 2.8], [0, 4, 3.4], [-4, 18, 2.2], [24, -4, 2.6], [-24, -10, 2.8], [8, -22, 2.4]],
    walls: [[-14, -2, 9, 1.6, 2.6], [14, 0, 1.6, 9, 2.6], [0, -14, 7, 1.4, 2.4]], pillars: [[-8, 6, 5], [8, -4, 4.4], [-22, -22, 6], [22, 16, 6], [0, -8, 5.4]],
    bags: [[-20, 16, 6, 0.2], [20, -14, 5, 0.4], [2, 24, 6, 0]], lamps: [[-18, -18], [18, 18]], barrels: [[-12, 14], [14, 14], [22, -10], [-22, -2], [4, -4]], pits: [] },
  skyline: { name: 'Skyfall Terraces', desc: 'Huge dawn-lit rooftop. Stepped towers, jump pads and a high ground bonus: +25% damage above 3 m.', R: 44, high: true, floorBase: '#3b3f55', floorTint: [0.95, 1, 1.18], wallTint: [1.1, 0.95, 1.35], fog: [0x6a4a88, 34, 150], sky: [[0, '#2a1d5e'], [0.4, '#7a4aa0'], [0.62, '#ff8aa8'], [0.74, '#ffd29a'], [0.78, '#4a3a66'], [1, '#2a2040']], sunXY: [520, 345], sunRGB: '255,214,170', hemi: [0xa0b0ff, 0x4a3a6a, 1.0], sunL: [0xffc2a0, 2.4, [34, 36, -30]], lamp: 0xff9ad0, neon: [0xff8ad0, 0x7affff, 0xff8ad0, 0x7affff], dustCol: 0xffd9ff, dustSize: 0.08,
    crates: [[-12, -10, 2.4], [12, -12, 2.4], [-16, 10, 2.2], [16, 12, 2.4], [7, 22, 2.6], [0, -24, 2.6], [-34, 0, 2.4], [34, 2, 2.4], [-24, -30, 2.2], [26, -32, 2.2], [-26, 32, 2.2], [28, 30, 2.2]],
    walls: [[-20, -2, 1.4, 10, 2.6], [20, 2, 1.4, 10, 2.6], [0, 14, 10, 1.4, 2.6], [0, -16, 10, 1.4, 2.6], [-36, -18, 8, 1.4, 2.6], [36, 18, 8, 1.4, 2.6]], pillars: [[-26, -12, 7], [26, 12, 7], [-8, 30, 7], [8, -34, 7], [-38, 20, 7], [38, -20, 7]],
    bags: [[-10, 36, 6, 0.1], [10, -38, 6, 0.1], [-40, -6, 6, 1.5], [40, 6, 6, 1.5]], lamps: [[-30, -30], [30, -30], [-30, 30], [30, 30], [0, 0]], barrels: [[-14, 18], [14, -20], [-30, 8], [30, -8], [4, 36], [-4, -36]], pits: [],
    plats: [[0, 0, 20, 20, 1.0], [0, 0, 13, 13, 2.0], [0, 0, 6.5, 6.5, 3.0], [-30, -30, 9, 9, 1.0], [-30, -30, 5.5, 5.5, 2.0], [30, -30, 9, 9, 1.0], [30, -30, 5.5, 5.5, 2.0], [-30, 30, 9, 9, 1.0], [-30, 30, 5.5, 5.5, 2.0], [30, 30, 9, 9, 1.0], [30, 30, 5.5, 5.5, 2.0], [-38, 0, 5, 14, 1.0], [38, 0, 5, 14, 1.0]],
    pads: [[0, 13], [0, -13], [13, 0], [-13, 0], [-23, -23], [23, -23], [-23, 23], [23, 23]] },
  tide: { name: 'Sunken Temple', desc: 'Flooded jungle ruin. The tide rises and falls: knee-deep water slows you by 40%. Climb the stepped temple and stone islands to stay dry.', R: 38, tide: true, floorBase: '#35453f', floorTint: [0.9, 1.05, 1], wallTint: [0.7, 1.0, 0.9], fog: [0x1f4a46, 22, 105], sky: [[0, '#06202a'], [0.4, '#0f4a52'], [0.62, '#2a8f86'], [0.74, '#ffd9a0'], [0.78, '#10302e'], [1, '#081c1c']], sunXY: [380, 345], sunRGB: '255,230,170', hemi: [0x80e0d0, 0x1a3a30, 0.9], sunL: [0xffe0b0, 2.0, [-24, 32, -28]], lamp: 0x80ffd8, neon: [0x50ffd0, 0xffd060, 0x50ffd0, 0xffd060], dustCol: 0xc8ffe8, dustSize: 0.07,
    crates: [[-10, -10, 2.2], [10, -12, 2.2], [-14, 10, 2.4], [14, 12, 2.2], [0, 24, 2.4], [0, -26, 2.4], [-30, 0, 2.2], [30, 2, 2.2]],
    walls: [[-18, -2, 1.4, 9, 2.8], [18, 2, 1.4, 9, 2.8], [0, 15, 9, 1.4, 2.8], [0, -17, 9, 1.4, 2.8]], pillars: [[-24, -10, 7], [24, 10, 7], [-8, 28, 7], [8, -30, 7], [-32, 18, 7], [32, -18, 7]],
    bags: [[-8, 31, 6, 0.1], [8, -32, 6, 0.1]], lamps: [[-26, -26], [26, -26], [-26, 26], [26, 26]], barrels: [[-12, 18], [12, -20], [-24, 6], [24, -6]], pits: [],
    plats: [[0, 0, 16, 16, 0.8], [0, 0, 10, 10, 1.6], [0, 0, 5, 5, 2.4], [-24, -22, 8, 8, 1.2], [24, -22, 8, 8, 1.2], [-24, 22, 8, 8, 1.2], [24, 22, 8, 8, 1.2], [-24, -22, 4, 4, 2.0], [24, 22, 4, 4, 2.0]], pads: [[0, 14], [0, -14]] },
  storm: { name: 'Storm Spires', desc: 'Night ridge under a lightning storm. Blue rings telegraph incoming bolts: get clear or take 40 damage. Wind gusts shove you between strikes. Walkable spire tops for snipers.', R: 40, storm: true, cloudRGB: '18,22,38', cloudLit: '140,160,210', floorBase: '#23262e', floorTint: [0.9, 0.95, 1.1], wallTint: [0.8, 0.85, 1.1], fog: [0x141824, 24, 110], sky: [[0, '#05070f'], [0.45, '#141a30'], [0.62, '#2c3450'], [0.74, '#8a90b8'], [0.78, '#181c2c'], [1, '#0a0c16']], sunXY: [300, 330], sunRGB: '190,200,255', hemi: [0x8a9ac8, 0x1a1c26, 0.8], sunL: [0xaab8ff, 1.6, [-24, 34, -26]], lamp: 0x9ab8ff, neon: [0x7ab8ff, 0xb07aff, 0x7ab8ff, 0xb07aff], dustCol: 0xaac8ff, dustSize: 0.09,
    crates: [[-8, -8, 2.4], [9, -10, 2.2], [-14, 8, 2.4], [15, 10, 2.4], [7, 20, 2.4], [2, -22, 2.4], [-26, -2, 2.2], [26, 4, 2.2], [-20, 24, 2.2], [22, -24, 2.2]],
    walls: [[-12, 14, 1.4, 8, 2.6], [12, -14, 1.4, 8, 2.6], [0, -28, 9, 1.4, 2.6], [0, 28, 9, 1.4, 2.6]], pillars: [[-18, -18, 9], [18, 18, 9], [18, -18, 9], [-18, 18, 9], [-32, 8, 10], [32, -8, 10], [8, 32, 10], [-8, -32, 10]],
    bags: [[-24, 16, 5, 0.3], [24, -16, 5, -0.3], [0, 6, 6, 0.1]], lamps: [[-28, -28], [28, -28], [-28, 28], [28, 28]], barrels: [[-16, 4], [16, -4], [-4, -16], [4, 16], [-30, -20], [30, 20]], pits: [],
    plats: [[-18, -18, 7, 7, 1.4], [18, 18, 7, 7, 1.4], [18, -18, 5, 5, 2.2], [-18, 18, 5, 5, 2.2], [0, 0, 8, 8, 1.0]], pads: [[0, 12], [0, -12], [12, 0], [-12, 0]] },
  ember: { name: 'Ember Crater', desc: 'Volcanic crater with lava pools. Glowing vents erupt in geysers: stand on one as it flares and it launches you skyward, but the blast burns for 12. Ride the geysers onto the rim ledges.', R: 36, vents: [[0, 10], [10, -6], [-10, -6], [-22, 14], [22, 14]], floorBase: '#2a1f1c', floorTint: [1.1, 0.9, 0.8], wallTint: [1.0, 0.75, 0.6], cloudRGB: '40,16,10', cloudLit: '255,110,40', fog: [0x2a0f08, 20, 100], sky: [[0, '#140605'], [0.45, '#3a120a'], [0.62, '#8a2a10'], [0.74, '#ff8a2a'], [0.78, '#2a0e08'], [1, '#160806']], sunXY: [520, 340], sunRGB: '255,120,40', hemi: [0xff8a60, 0x2a1008, 0.85], sunL: [0xff9a60, 1.8, [24, 30, -26]], lamp: 0xff7a30, neon: [0xff6a20, 0xffc040, 0xff6a20, 0xffc040], dustCol: 0xffa060, dustSize: 0.08,
    crates: [[-8, -12, 2.2], [12, 6, 2.4], [-14, 4, 2.2], [0, -22, 2.4], [-26, -4, 2.2], [26, -6, 2.2], [-4, 24, 2.2]],
    walls: [[-16, -16, 8, 1.4, 2.6], [16, -18, 1.4, 8, 2.6], [10, 22, 8, 1.4, 2.6]], pillars: [[-24, -22, 8], [24, -22, 8], [-30, 10, 8], [30, 10, 8], [0, -30, 8]],
    bags: [[-6, 16, 5, 0.1], [8, -14, 5, 0.2]], lamps: [[-24, -24], [24, -24], [-24, 24], [24, 24]], barrels: [[-12, 16], [14, 14], [-18, -8], [18, -10]], pits: [[-6, 0, 6, 5], [8, 4, 5, 5], [0, -12, 7, 4]],
    plats: [[-30, -2, 6, 10, 1.4], [30, -2, 6, 10, 1.4], [0, 30, 12, 5, 1.4], [-30, -2, 3, 6, 2.2], [30, -2, 3, 6, 2.2]] },
  relay: { name: 'Relay Station', desc: 'Dark signal compound with three relay beacons. Stand in a ring for 3 s to light it (armor and ammo). Light all three in one wave for +20% damage until the wave ends.', R: 36, beacons: [[0, -18], [-20, 12], [20, 12]], floorBase: '#1c2830', floorTint: [0.85, 1.05, 1.1], wallTint: [0.7, 0.95, 1.1], cloudRGB: '10,26,34', cloudLit: '60,200,190', fog: [0x08161c, 22, 100], sky: [[0, '#030a10'], [0.45, '#0a2430'], [0.62, '#14505a'], [0.74, '#58f0d0'], [0.78, '#08181e'], [1, '#040c10']], sunXY: [420, 335], sunRGB: '120,255,220', hemi: [0x70e0d0, 0x102028, 0.85], sunL: [0x90ffe0, 1.7, [-22, 30, -26]], lamp: 0x50ffd0, neon: [0x30ffd0, 0xff40c0, 0x30ffd0, 0xff40c0], dustCol: 0x90ffe8, dustSize: 0.06,
    crates: [[-8, -6, 2.4], [8, -6, 2.4], [-12, 20, 2.2], [12, 20, 2.2], [0, 6, 2.6], [-26, -8, 2.2], [26, -8, 2.2], [0, -28, 2.4]],
    walls: [[-10, -14, 1.4, 8, 2.8], [10, -14, 1.4, 8, 2.8], [-10, 8, 8, 1.4, 2.8], [10, 8, 8, 1.4, 2.8], [0, 26, 10, 1.4, 2.8]], pillars: [[-24, -22, 8], [24, -22, 8], [-30, 22, 8], [30, 22, 8], [0, -4, 7]],
    bags: [[-6, 18, 5, 0.1], [6, 18, 5, -0.1], [0, -24, 6, 0]], lamps: [[-26, -26], [26, -26], [-26, 26], [26, 26]], barrels: [[-14, 2], [14, 2], [-4, 14], [4, 14], [-22, -14], [22, -14]], pits: [],
    plats: [[0, -18, 8, 8, 0.8], [-20, 12, 8, 8, 0.8], [20, 12, 8, 8, 0.8]] },
  frost: { name: 'Frostbite Lake', desc: 'Frozen lake under an aurora. Glassy ice sheets have almost no grip: you slide. Hit an enemy at speed on the ice for an Ice Ram (40 damage).', R: 38, ice: [[0, 0, 15], [-24, -16, 9], [24, -16, 9], [-22, 20, 8], [22, 20, 8]], floorBase: '#4a5a70', floorTint: [0.85, 0.95, 1.1], wallTint: [0.95, 1.15, 1.4], cloudRGB: '16,40,50', cloudLit: '120,255,200', fog: [0x0e1e30, 24, 105], sky: [[0, '#040a1c'], [0.45, '#0c2a48'], [0.62, '#1a6a78'], [0.74, '#7affd0'], [0.78, '#0c1c2c'], [1, '#08121c']], sunXY: [640, 335], sunRGB: '140,255,210', hemi: [0x90c8ff, 0x203040, 0.95], sunL: [0xb8e0ff, 1.8, [26, 32, -26]], lamp: 0x90e8ff, neon: [0x70e8ff, 0x90ffd0, 0x70e8ff, 0x90ffd0], dustCol: 0xe8faff, dustSize: 0.1,
    crates: [[-8, -10, 2.4], [10, -8, 2.4], [-14, 8, 2.2], [14, 10, 2.4], [0, 24, 2.4], [0, -26, 2.4], [-30, 2, 2.2], [30, -2, 2.2]],
    walls: [[-12, 0, 1.4, 8, 2.6], [12, 0, 1.4, 8, 2.6], [0, -12, 8, 1.4, 2.6], [0, 14, 8, 1.4, 2.6]], pillars: [[-28, -26, 7], [28, -26, 7], [-30, 28, 7], [30, 28, 7], [0, 0, 5]],
    bags: [[-8, 30, 6, 0.1], [8, -32, 6, 0.1]], lamps: [[-26, -26], [26, -26], [-26, 26], [26, 26]], barrels: [[-18, 6], [18, -6], [-4, 18], [4, -18]], pits: [] },
  orbit: { name: 'Orbit Deck', desc: 'Derelict station deck in low orbit. Gravity is 45%: jump huge, float, air-dash far. Stepped decks hold a Sky Cache and +25% high-ground damage.', R: 40, high: true, lowg: 0.45, stars: true, floorBase: '#2a3040', floorTint: [0.9, 1.0, 1.2], wallTint: [0.8, 0.9, 1.3], cloudRGB: '8,10,30', cloudLit: '90,110,255', fog: [0x05060f, 30, 130], sky: [[0, '#010208'], [0.45, '#04071a'], [0.62, '#0c1440'], [0.74, '#3a5aff'], [0.78, '#05060f'], [1, '#020308']], sunXY: [700, 300], sunRGB: '120,160,255', hemi: [0x8090ff, 0x10142a, 0.8], sunL: [0xaab8ff, 2.0, [30, 34, -26]], lamp: 0x80a0ff, neon: [0x6a8aff, 0xff6ad0, 0x6a8aff, 0xff6ad0], dustCol: 0xaaccff, dustSize: 0.07,
    crates: [[-12, -10, 2.4], [12, -12, 2.4], [-16, 12, 2.2], [16, 14, 2.4], [0, 24, 2.4], [0, -26, 2.4], [-32, 0, 2.2], [32, 2, 2.2]],
    walls: [[-22, 0, 1.4, 10, 2.6], [22, 0, 1.4, 10, 2.6], [0, 16, 10, 1.4, 2.6], [0, -18, 10, 1.4, 2.6]], pillars: [[-28, -26, 8], [28, -26, 8], [-28, 28, 8], [28, 28, 8]],
    bags: [[-10, 34, 6, 0.1], [10, -34, 6, 0.1]], lamps: [[-30, -30], [30, -30], [-30, 30], [30, 30], [0, 0]], barrels: [[-14, 18], [14, -20], [-30, 8], [30, -8]], pits: [],
    plats: [[0, 0, 18, 18, 1.0], [0, 0, 11, 11, 2.0], [0, 0, 5.5, 5.5, 3.0], [-30, -20, 8, 8, 1.4], [30, 20, 8, 8, 1.4], [-30, 22, 6, 6, 2.2], [30, -22, 6, 6, 2.2]], pads: [[0, 12], [0, -12], [-30, -12], [30, 12]] },
  spore: { name: 'Spore Marsh', desc: 'Toxic marsh at dusk. Drifting green spore clouds roam the arena: inside one you take damage and move slower. Lure enemies into them, they burn too (hazard kills give a bonus). Low mounds give cover and high ground.', R: 44, high: true, spores: 5, floorBase: '#27402c', floorTint: [0.7, 1.1, 0.75], wallTint: [0.7, 1.1, 0.8], cloudRGB: '14,30,16', cloudLit: '160,255,90', fog: [0x0c1a10, 20, 95], sky: [[0, '#06140c'], [0.45, '#123a1c'], [0.62, '#3a7a2a'], [0.74, '#d8ff6a'], [0.78, '#0c1c10'], [1, '#08140c']], sunXY: [560, 340], sunRGB: '200,255,110', hemi: [0xa0e090, 0x1a2c18, 0.9], sunL: [0xd8ffa0, 1.7, [-26, 30, -22]], lamp: 0xb8ff70, neon: [0x9aff50, 0xff90e0, 0x9aff50, 0xff90e0], dustCol: 0xd0ff90, dustSize: 0.12,
    crates: [[-10, -12, 2.4], [12, -10, 2.4], [-18, 10, 2.2], [18, 12, 2.4], [0, 26, 2.4], [0, -28, 2.4], [-34, 0, 2.2], [34, 2, 2.2]],
    walls: [[-20, -2, 1.4, 9, 2.6], [20, 2, 1.4, 9, 2.6], [0, 18, 9, 1.4, 2.6], [0, -20, 9, 1.4, 2.6]], pillars: [[-32, -30, 7], [32, -30, 7], [-32, 30, 7], [32, 30, 7]],
    bags: [[-10, 36, 6, 0.1], [10, -36, 6, 0.1]], lamps: [[-30, -30], [30, -30], [-30, 30], [30, 30], [0, 0]], barrels: [[-16, 20], [16, -22], [-32, 8], [32, -8]], pits: [],
    plats: [[-22, -22, 9, 9, 0.9], [22, 22, 9, 9, 0.9], [-22, 24, 7, 7, 1.5], [22, -24, 7, 7, 1.5], [0, 0, 8, 8, 1.2]], pads: [] },
  lava: { name: 'Magma Rise', desc: 'Volcanic basin. Every cycle the floor glows, then lava floods the low ground for a few seconds. Stand on the stone platforms or keep jumping. Lava burns you and enemies on the ground.', R: 40, high: true, lava: true, floorBase: '#2a1c18', floorTint: [1.0, 0.8, 0.7], wallTint: [1.0, 0.8, 0.7], cloudRGB: '40,12,6', cloudLit: '255,110,40', fog: [0x1c0a06, 22, 100], sky: [[0, '#0c0404'], [0.45, '#3a1008'], [0.62, '#a03a10'], [0.74, '#ff9a30'], [0.78, '#1c0a06'], [1, '#0c0504']], sunXY: [600, 340], sunRGB: '255,130,50', hemi: [0xffb080, 0x2a1008, 0.9], sunL: [0xffb070, 1.8, [24, 30, -24]], lamp: 0xff8a40, neon: [0xff6a20, 0xffc040, 0xff6a20, 0xffc040], dustCol: 0xffb060, dustSize: 0.12,
    crates: [[-12, -8, 2.4], [12, 8, 2.4], [-12, 10, 2.2], [12, -10, 2.2]],
    walls: [[-12, 0, 1.4, 5, 2.6], [12, 0, 1.4, 5, 2.6]], pillars: [[-34, -34, 7], [34, -34, 7], [-34, 34, 7], [34, 34, 7]],
    bags: [[-10, 36, 6, 0.1], [10, -36, 6, 0.1]], lamps: [[-30, -30], [30, -30], [-30, 30], [30, 30]], barrels: [[-16, 22], [16, -22]], pits: [],
    plats: [[-24, -20, 8, 8, 1.4], [24, -20, 8, 8, 1.4], [-24, 20, 8, 8, 1.4], [24, 20, 8, 8, 1.4], [0, 0, 10, 10, 1.4], [0, -28, 7, 7, 1.4], [0, 28, 7, 7, 1.4], [-34, 0, 6, 6, 1.4], [34, 0, 6, 6, 1.4]], pads: [] },
  mesa: { name: 'Thunder Mesa', desc: 'Desert mesa under a violent storm. Lightning strikes the ground at random: a ring flashes on the floor for about a second, then a bolt hits it. Get out of the ring. Bolts hurt enemies too, so lure them in.', R: 40, high: true, strikes: true, stars: true, floorBase: '#3a3040', floorTint: [0.95, 0.85, 1.05], wallTint: [0.95, 0.85, 1.1], cloudRGB: '30,18,50', cloudLit: '255,210,120', fog: [0x140c22, 24, 110], sky: [[0, '#0a0614'], [0.45, '#2a1648'], [0.62, '#7a3a8a'], [0.74, '#ffc860'], [0.78, '#140c22'], [1, '#080510']], sunXY: [600, 330], sunRGB: '255,200,120', hemi: [0xc0a0e0, 0x1a1028, 0.9], sunL: [0xffd8a0, 1.7, [24, 30, -24]], lamp: 0xffd070, neon: [0xffc040, 0xb070ff, 0xffc040, 0xb070ff], dustCol: 0xe0c8ff, dustSize: 0.1,
    crates: [[-14, -4, 2.2], [14, 4, 2.2], [-4, 14, 2.2], [4, -14, 2.2]],
    walls: [[-26, 0, 1.4, 8, 2.6], [26, 0, 1.4, 8, 2.6], [0, -26, 8, 1.4, 2.6], [-18, -18, 10, 1.4, 2.6], [18, 18, 10, 1.4, 2.6], [-18, 18, 1.4, 10, 2.6]], pillars: [[-34, -34, 9], [34, -34, 9], [-34, 34, 9], [34, 34, 9]],
    bags: [[-8, 32, 6, 0.1], [8, -32, 6, 0.1], [-30, 10, 6, 1.4], [30, -10, 6, 1.4]], lamps: [[-30, -30], [30, -30], [-30, 30], [30, 30]], barrels: [[-20, 4], [20, -4], [-6, -20], [10, 26]], pits: [],
    plats: [[-22, -22, 9, 9, 1.4], [-22, -22, 5, 5, 2.8], [22, 22, 9, 9, 1.4], [22, 22, 5, 5, 2.8], [0, 0, 10, 10, 1.4]], pads: [[-22, -14], [22, 14]] },
  quake: { name: 'Quake Basin', desc: 'Red-rock basin on a fault line. Every 20 s or so the ground rumbles, then a dust shockwave races outward from the centre: jump as it passes or take 16 damage. The wave flattens enemies too. A rock shelf in the middle is safe high ground.', R: 38, high: true, quake: true, floorBase: '#5a3a2c', floorTint: [1.1, 0.95, 0.85], wallTint: [1.3, 0.9, 0.7], cloudRGB: '60,30,16', cloudLit: '255,160,90', fog: [0x2a140c, 24, 105], sky: [[0, '#160806'], [0.45, '#4a1e10'], [0.62, '#a04a20'], [0.74, '#ffb060'], [0.78, '#2a120a'], [1, '#140806']], sunXY: [520, 335], sunRGB: '255,170,100', hemi: [0xe0a070, 0x2a140c, 0.95], sunL: [0xffb070, 2.0, [26, 32, -24]], lamp: 0xffa050, neon: [0xff9040, 0xffd060, 0xff9040, 0xffd060], dustCol: 0xffb070, dustSize: 0.12,
    crates: [[-10, -10, 2.6], [10, 8, 2.4], [-14, 12, 2.2], [14, -12, 2.2], [0, -24, 2.4], [0, 24, 2.2]],
    walls: [[-16, 0, 1.4, 8, 2.6], [16, 0, 1.4, 8, 2.6], [0, 16, 8, 1.4, 2.6], [0, -18, 8, 1.4, 2.6]], pillars: [[-26, -26, 6], [26, -26, 6], [-26, 26, 6], [26, 26, 6]],
    bags: [[-20, 8, 5, 0.3], [20, -8, 5, -0.3], [4, 30, 6, 0]], lamps: [[-24, -24], [24, -24], [-24, 24], [24, 24]], barrels: [[-6, 18], [6, -18], [-22, -8], [22, 8]], pits: [],
    plats: [[0, 0, 7, 7, 1.2]] },
  nexus: { name: 'Nexus Core', desc: 'Derelict reactor ring around a humming core. Every 20 s or so the core fires an EMP surge: enemies freeze for a moment and shields and plates drop for 6 s, but your radar goes dark too. Time your pushes to the surge.', R: 38, nexus: true, floorBase: '#232838', floorTint: [0.9, 0.95, 1.15], wallTint: [0.8, 0.85, 1.25], cloudRGB: '12,16,36', cloudLit: '90,220,255', fog: [0x0a0e1c, 22, 105], sky: [[0, '#04060f'], [0.45, '#0c1230'], [0.62, '#1c3a6a'], [0.74, '#58d8ff'], [0.78, '#0a1020'], [1, '#05070e']], sunXY: [330, 330], sunRGB: '140,220,255', hemi: [0x6ab8e8, 0x0c1020, 0.85], sunL: [0x8ad8ff, 1.7, [-24, 32, -26]], lamp: 0x58d8ff, neon: [0x58e8ff, 0x8a70ff, 0x58e8ff, 0x8a70ff], dustCol: 0x88d8ff, dustSize: 0.08,
    crates: [[-10, -10, 2.4], [10, -10, 2.4], [-10, 10, 2.4], [10, 10, 2.4], [-22, 0, 2.2], [22, 0, 2.2], [0, -22, 2.2], [7, 22, 2.2]],
    walls: [[-16, -16, 6, 1.4, 2.6], [16, -16, 6, 1.4, 2.6], [-16, 16, 6, 1.4, 2.6], [16, 16, 6, 1.4, 2.6]], pillars: [[-26, -26, 7], [26, -26, 7], [-26, 26, 7], [26, 26, 7], [0, -30, 6], [0, 30, 6]],
    bags: [[-6, 30, 5, 0], [6, -30, 5, 0]], lamps: [[-22, -22], [22, -22], [-22, 22], [22, 22]], barrels: [[-14, 20], [14, -20], [-26, 10], [26, -10]], pits: [] },
  sun: { name: 'Sunforge', desc: 'Solar furnace ring around a rotating beam tower. A blazing beam sweeps the arena like a clock hand: jump over it or take 22 damage. It cuts enemies too (hazard kills +50). Every full turn the beam speeds up a little.', R: 38, high: true, sweep: true, floorBase: '#3a2a22', floorTint: [1.15, 0.95, 0.8], wallTint: [1.2, 0.95, 0.7], cloudRGB: '50,26,10', cloudLit: '255,200,90', fog: [0x2a1608, 24, 108], sky: [[0, '#1a0a04'], [0.45, '#5a2a10'], [0.62, '#c8661c'], [0.74, '#ffe070'], [0.78, '#2a1408'], [1, '#160a04']], sunXY: [520, 330], sunRGB: '255,220,120', hemi: [0xffd090, 0x2a1408, 0.95], sunL: [0xffd890, 2.1, [26, 32, -24]], lamp: 0xffc060, neon: [0xffd040, 0xff7a20, 0xffd040, 0xff7a20], dustCol: 0xffe0a0, dustSize: 0.1,
    crates: [[-12, -10, 2.4], [12, 10, 2.4], [-14, 12, 2.2], [14, -12, 2.2], [0, -26, 2.4], [0, 26, 2.2], [-28, 0, 2.2], [28, 0, 2.2]],
    walls: [[-20, -20, 7, 1.4, 2.6], [20, 20, 7, 1.4, 2.6], [-20, 20, 1.4, 7, 2.6], [20, -20, 1.4, 7, 2.6]], pillars: [[-30, -30, 7], [30, -30, 7], [-30, 30, 7], [30, 30, 7]],
    bags: [[-8, 32, 6, 0.1], [8, -32, 6, 0.1]], lamps: [[-26, -26], [26, -26], [-26, 26], [26, 26]], barrels: [[-16, 20], [16, -20], [-24, 8], [24, -8]], pits: [], plats: [[-22, 0, 6, 8, 1.2], [22, 0, 6, 8, 1.2]], pads: [] },
  plains: { name: 'Mirage Plains', desc: 'Huge open desert plain at golden hour, the widest arena. Long sight lines, scattered ruins, stepped mesas and jump pads for the high ground: +25% damage above 3 m. Great for snipers, deadly for the careless.', R: 58, high: true, floorBase: '#c9a56a', floorTint: [1.1, 0.98, 0.85], wallTint: [1.35, 1.1, 0.85], cloudRGB: '90,60,40', cloudLit: '255,220,150', fog: [0xe6c48a, 40, 170], sky: [[0, '#2f6fb0'], [0.4, '#86b8dc'], [0.6, '#f7dca0'], [0.74, '#ffb860'], [0.78, '#c08a50'], [1, '#8a6a3c']], sunXY: [600, 335], sunRGB: '255,225,160', hemi: [0xcfe0f4, 0xb48a52, 1.05], sunL: [0xffe2a8, 2.8, [40, 44, -30]], lamp: 0xffd890, neon: [0xffd070, 0xff9a40, 0xffd070, 0xff9a40], dustCol: 0xffe4b0, dustSize: 0.1,
    crates: [[-18, -6, 1.8], [18, 8, 1.8], [-40, -26, 2.2], [40, 26, 2.2], [0, 44, 2.2], [0, -44, 2.2]],
    walls: [[-26, -20, 14, 1.2, 1.6], [26, 20, 14, 1.2, 1.6], [0, -6, 1.2, 14, 1.6], [-46, 14, 12, 1.2, 1.6], [46, -14, 12, 1.2, 1.6], [0, 34, 12, 1.2, 1.6]], pillars: [[-50, -10, 9], [50, 10, 9], [-10, 50, 9], [10, -50, 9]],
    bags: [[-24, 32, 6, 0.1], [24, -34, 6, 0.1], [-50, 4, 6, 1.5], [50, -4, 6, 1.5]], lamps: [[-40, -40], [40, -40], [-40, 40], [40, 40], [0, 0]], barrels: [[-34, 6], [34, -6], [-12, -34], [12, 34]], pits: [],
    plats: [[-32, -30, 12, 12, 1.2], [-32, -30, 7, 7, 2.4], [32, 30, 12, 12, 1.2], [32, 30, 7, 7, 2.4], [0, 0, 10, 10, 0.9]], pads: [[-32, -18], [32, 18], [-24, 36], [24, -36]] },
  crystal: { name: 'Crystal Expanse', desc: 'Vast violet crystal desert, even wider than Mirage Plains. Glowing crystal spires for cover, three stepped mesas and 6 jump pads. +25% damage on high ground. Long sight lines: bring a rifle.', R: 62, high: true, stars: true, floorBase: '#4a3a6a', floorTint: [0.95, 0.85, 1.2], wallTint: [1.0, 0.85, 1.4], cloudRGB: '30,14,60', cloudLit: '200,140,255', fog: [0x1c1030, 36, 165], sky: [[0, '#0a0620'], [0.45, '#2a1458'], [0.62, '#6a3aa8'], [0.74, '#ff9ae0'], [0.78, '#1c1030'], [1, '#0a0618']], sunXY: [560, 330], sunRGB: '255,160,230', hemi: [0xc0a0ff, 0x1c1030, 0.95], sunL: [0xffc0f0, 2.2, [38, 42, -30]], lamp: 0xd890ff, neon: [0xb070ff, 0x60f0ff, 0xb070ff, 0x60f0ff], dustCol: 0xe0c0ff, dustSize: 0.11,
    crates: [[-16, -14, 2.6], [18, -16, 2.6], [-24, 16, 2.4], [26, 18, 2.6], [0, 32, 2.6], [0, -36, 2.6], [-46, 6, 2.4], [46, 8, 2.4], [-40, -36, 2.4], [42, -38, 2.4], [-42, 38, 2.4], [44, 36, 2.4]],
    walls: [[-30, -6, 1.4, 12, 2.8], [30, 6, 1.4, 12, 2.8], [0, 14, 12, 1.4, 2.8], [0, -24, 12, 1.4, 2.8], [-50, -26, 10, 1.4, 2.8], [50, 26, 10, 1.4, 2.8], [-22, 50, 10, 1.4, 2.8], [22, -50, 10, 1.4, 2.8]], pillars: [[-36, -20, 9], [36, 20, 9], [-14, 42, 9], [14, -44, 9], [-52, 22, 9], [52, -22, 9], [-8, -10, 8], [8, 10, 8], [0, 0, 11]],
    bags: [[-16, 52, 6, 0.1], [16, -54, 6, 0.1], [-56, -8, 6, 1.5], [56, 8, 6, 1.5]], lamps: [[-44, -44], [44, -44], [-44, 44], [44, 44], [0, 0]], barrels: [[-20, 28, 0], [20, -30], [-42, 12], [42, -12], [8, 46], [-8, -46]], pits: [],
    plats: [[-36, 30, 11, 11, 1.2], [-36, 30, 6.5, 6.5, 2.4], [36, -30, 11, 11, 1.2], [36, -30, 6.5, 6.5, 2.4], [-34, -36, 9, 9, 1.2], [34, 36, 9, 9, 1.2], [0, 0, 14, 14, 1.2], [0, 0, 8, 8, 2.4]], pads: [[-30, 24], [30, -24], [-26, -30], [26, 30], [0, 12], [0, -12]] },
  titan: { name: 'Titan Ruins', desc: 'Colossal ruined fortress at dusk, the biggest arena. Broken walls, giant pillars, stepped towers and jump pads. +25% damage on high ground.', R: 66, high: true, floorBase: '#4a4640', floorTint: [1.0, 0.95, 0.9], wallTint: [1.05, 0.95, 0.85], cloudRGB: '60,36,28', cloudLit: '255,170,110', fog: [0x2a1c18, 38, 175], sky: [[0, '#1c1a3a'], [0.4, '#5a3a5a'], [0.62, '#d0705a'], [0.74, '#ffc080'], [0.78, '#2a1c20'], [1, '#161014']], sunXY: [330, 335], sunRGB: '255,190,130', hemi: [0xd8b0a0, 0x2a1c18, 0.95], sunL: [0xffc890, 2.4, [-40, 42, -30]], lamp: 0xffb070, neon: [0xffa050, 0xff6a50, 0xffa050, 0xff6a50], dustCol: 0xffd0a8, dustSize: 0.1,
    crates: [[-18, -14, 2.6], [20, -16, 2.6], [-26, 18, 2.4], [28, 20, 2.6], [0, 36, 2.6], [0, -40, 2.6], [-50, 6, 2.4], [50, 8, 2.4], [-44, -40, 2.4], [46, -42, 2.4], [-46, 42, 2.4], [48, 40, 2.4]],
    walls: [[-32, -8, 1.6, 16, 3], [32, 8, 1.6, 16, 3], [0, 14, 16, 1.6, 3], [0, -26, 16, 1.6, 3], [-54, -28, 12, 1.6, 3], [54, 28, 12, 1.6, 3], [-24, 54, 12, 1.6, 3], [24, -54, 12, 1.6, 3], [-12, 8, 6, 1.4, 2.6], [12, -8, 6, 1.4, 2.6]], pillars: [[-40, -22, 10], [40, 22, 10], [-16, 46, 10], [16, -48, 10], [-56, 24, 10], [56, -24, 10], [-10, -12, 9], [10, 12, 9]],
    bags: [[-18, 56, 6, 0.1], [18, -58, 6, 0.1], [-60, -10, 6, 1.5], [60, 10, 6, 1.5]], lamps: [[-48, -48], [48, -48], [-48, 48], [48, 48], [0, 0]], barrels: [[-22, 30], [22, -32], [-46, 14], [46, -14], [10, 50], [-10, -50]], pits: [],
    plats: [[-40, 34, 12, 12, 1.2], [-40, 34, 7, 7, 2.4], [40, -34, 12, 12, 1.2], [40, -34, 7, 7, 2.4], [-38, -40, 10, 10, 1.2], [38, 40, 10, 10, 1.2], [0, 0, 16, 16, 1.2], [0, 0, 9, 9, 2.4], [0, 0, 4, 4, 3.6]], pads: [[-34, 28], [34, -28], [-30, -34], [30, 34], [0, 14], [0, -14], [14, 0]] },
  meteor: { name: 'Meteor Fields', desc: 'Scorched wasteland under a burning sky. Meteors rain down: an orange ring marks the target for 1.6 s, then it explodes for 35 damage to you and 60 to enemies. Meteors come faster as waves rise and love to aim near you. Move, and lure enemies under them.', R: 60, high: true, meteor: true, stars: true, floorBase: '#3a2a26', floorTint: [1.1, 0.85, 0.75], wallTint: [1.1, 0.85, 0.7], cloudRGB: '50,14,8', cloudLit: '255,120,50', fog: [0x2a0e08, 30, 150], sky: [[0, '#100404'], [0.45, '#3a0e08'], [0.62, '#9a2a10'], [0.74, '#ff7a30'], [0.78, '#240c08'], [1, '#100604']], sunXY: [450, 335], sunRGB: '255,120,60', hemi: [0xff9a70, 0x2a0e08, 0.9], sunL: [0xff9a60, 1.9, [-30, 36, -26]], lamp: 0xff7a30, neon: [0xff5a20, 0xffb040, 0xff5a20, 0xffb040], dustCol: 0xff9a60, dustSize: 0.11,
    crates: [[-16, -12, 2.6], [18, -14, 2.6], [-24, 14, 2.4], [26, 16, 2.6], [6, 36, 2.6], [0, -38, 2.6], [-46, 6, 2.4], [46, 8, 2.4], [-40, -36, 2.4], [42, -38, 2.4], [-42, 38, 2.4], [44, 36, 2.4]],
    walls: [[-28, -4, 1.4, 12, 2.8], [28, 4, 1.4, 12, 2.8], [0, 12, 12, 1.4, 2.8], [0, -22, 12, 1.4, 2.8], [-46, -24, 10, 1.4, 2.8], [46, 24, 10, 1.4, 2.8]], pillars: [[-34, -18, 8], [34, 18, 8], [-12, 40, 8], [12, -42, 8], [-50, 20, 8], [50, -20, 8]],
    bags: [[-14, 48, 6, 0.1], [14, -50, 6, 0.1], [-52, -8, 6, 1.5], [52, 8, 6, 1.5]], lamps: [[-40, -40], [40, -40], [-40, 40], [40, 40], [0, 0]], barrels: [[-18, 26], [18, -28], [-40, 10], [40, -10]], pits: [],
    plats: [[-34, 28, 10, 10, 1.2], [34, -28, 10, 10, 1.2], [0, 0, 9, 9, 1.2]], pads: [[-28, 22], [28, -22], [0, 10]] },
  cyclone: { name: 'Cyclone Flats', desc: 'Huge golden savanna under a big sky. Three dust devils wander the field: step into one and it hurls you into the air for 12 damage, a wild escape route or a lift onto the mesas. Devils also shred enemies for 30 at a time. Watch where they drift.', R: 62, high: true, cyclone: true, floorBase: '#a8854f', floorTint: [1.05, 1, 0.9], wallTint: [1.2, 1.05, 0.85], fog: [0xc8a870, 34, 160], sky: [[0, '#3f78b0'], [0.42, '#8fb8d8'], [0.62, '#e8c878'], [0.74, '#ffb850'], [0.78, '#8a6a3a'], [1, '#5a4526']], sunXY: [600, 340], sunRGB: '255,220,150', hemi: [0xc8d8f0, 0x9a7a46, 1.05], sunL: [0xffe8c0, 2.6, [32, 38, -24]], lamp: 0xffd890, neon: [0xffc860, 0xffe8a0, 0xffc860, 0xffe8a0], dustCol: 0xe8c88a, dustSize: 0.12,
    crates: [[-14, -10, 2.6], [16, -12, 2.6], [-22, 16, 2.4], [24, 18, 2.6], [8, 34, 2.6], [-6, -36, 2.6], [-44, 4, 2.4], [44, 6, 2.4], [-38, -34, 2.4], [40, -36, 2.4], [-40, 36, 2.4], [42, 34, 2.4], [30, -2, 2.2], [-30, -4, 2.2]],
    walls: [[-26, -6, 1.4, 12, 2.6], [26, 6, 1.4, 12, 2.6], [0, 14, 12, 1.4, 2.6], [0, -20, 12, 1.4, 2.6], [-44, -22, 10, 1.4, 2.6], [44, 22, 10, 1.4, 2.6]], pillars: [[-32, -18, 7], [32, 18, 7], [-12, 38, 7], [12, -40, 7], [-50, 18, 7], [50, -18, 7]],
    bags: [[-14, 46, 6, 0.1], [14, -48, 6, 0.1], [-52, -6, 6, 1.5], [52, 6, 6, 1.5]], lamps: [[-40, -40], [40, -40], [-40, 40], [40, 40], [0, -28]], barrels: [[-18, 24], [18, -26], [-38, 8], [38, -8], [6, 40], [-8, -44]], pits: [],
    plats: [[-32, 26, 10, 10, 1.2], [32, -26, 10, 10, 1.2], [0, -30, 8, 8, 1.0]], pads: [[-26, 20], [26, -20], [0, 12]] },
  wells: { name: 'Gravity Wells', desc: 'Derelict lab around three gravity wells. Wells pull you and enemies in for 6 s, then push everything away for 6 s. The core burns: stay out of the dark centre. Use pulls to gather enemies, pushes to escape.', R: 42, high: true, stars: true, wells: [[-18, -10], [18, -10], [0, 20]], floorBase: '#2a2438', floorTint: [0.9, 0.85, 1.15], wallTint: [0.9, 0.85, 1.2], cloudRGB: '20,10,40', cloudLit: '200,90,255', fog: [0x0a0614, 28, 120], sky: [[0, '#04020c'], [0.45, '#140a30'], [0.62, '#3a1a6a'], [0.74, '#c05aff'], [0.78, '#0a0614'], [1, '#05030a']], sunXY: [600, 320], sunRGB: '200,110,255', hemi: [0xb090ff, 0x180c2a, 0.85], sunL: [0xd0b0ff, 1.8, [20, 30, -26]], lamp: 0xc080ff, neon: [0xb05aff, 0x40e8ff, 0xb05aff, 0x40e8ff], dustCol: 0xd8b8ff, dustSize: 0.09,
    crates: [[-8, -2, 2.4], [8, -2, 2.4], [0, -26, 2.4], [-34, 10, 2.2], [34, 10, 2.2], [-8, 28, 2.2], [8, 28, 2.2]],
    walls: [[-30, -20, 1.4, 7, 2.6], [30, -20, 1.4, 7, 2.6]], pillars: [[-34, -30, 7], [34, -30, 7], [-34, 32, 7], [34, 32, 7]],
    bags: [[-10, -36, 6, 0.1], [10, 36, 6, 0.1]], lamps: [[-30, -30], [30, -30], [-30, 30], [30, 30]], barrels: [[-4, 6], [4, 6], [-26, 4], [26, 4]], pits: [], plats: [[0, -6, 8, 8, 0.9]], pads: [] },
  conveyor: { name: 'Conveyor Yard', desc: 'Industrial yard ringed by conveyor belts. Belts drag you and enemies along and reverse direction every 14 s (a toast warns you). Use them to run, kite, or dump enemies into your fire.', R: 40, belts: [[0, -15, 44, 6, 1, 0], [0, 15, 44, 6, -1, 0], [-23, 0, 6, 24, 0, 1], [23, 0, 6, 24, 0, -1]], floorBase: '#343a42', floorTint: [0.8, 0.9, 1.05], wallTint: [0.85, 0.95, 1.1], cloudRGB: '30,22,14', cloudLit: '255,170,70', fog: [0x1a140e, 26, 110], sky: [[0, '#0a0806'], [0.45, '#2a1a10'], [0.62, '#7a4a20'], [0.74, '#ffb04a'], [0.78, '#1a120c'], [1, '#100a06']], sunXY: [640, 330], sunRGB: '255,170,80', hemi: [0xffd8a0, 0x2a2018, 0.9], sunL: [0xffcf90, 1.8, [26, 30, -24]], lamp: 0xffb060, neon: [0xffa030, 0x30d0ff, 0xffa030, 0x30d0ff], dustCol: 0xffd8a0, dustSize: 0.08,
    crates: [[-8, -6, 2.4], [8, 6, 2.4], [0, 26, 2.4], [0, -28, 2.4], [-34, 0, 2.2], [34, 2, 2.2], [-8, 8, 2.2], [8, -8, 2.2]],
    walls: [[-10, 0, 1.4, 6, 2.6], [10, 0, 1.4, 6, 2.6]], pillars: [[-32, -30, 7], [32, -30, 7], [-32, 30, 7], [32, 30, 7]],
    bags: [[-10, 34, 6, 0.1], [10, -34, 6, 0.1]], lamps: [[-30, -30], [30, -30], [-30, 30], [30, 30], [0, 0]], barrels: [[-16, 22], [16, -22], [-4, 4], [4, -4]], pits: [], plats: [[0, 0, 8, 8, 0.8]], pads: [] },
  breach: { name: 'Breach Fields', desc: 'The widest arena yet: a starlit indigo salt flat where the invasion began. Three pairs of glowing BREACH GATES (cyan, magenta, amber) teleport you instantly across the field - momentum carries through. Slip away with enemies on your heels for a SLIPSTREAM ESCAPE bonus (+25). Stepped mesas give +25% high-ground damage.', R: 70, high: true, stars: true, gates: [[-48, -30, 48, 30, 0], [48, -30, -48, 30, 1], [0, -58, 0, 58, 2]], floorBase: '#3a3f4a', floorTint: [0.85, 0.9, 1.1], wallTint: [0.9, 0.9, 1.3], cloudRGB: '20,14,44', cloudLit: '255,80,220', fog: [0x14102a, 40, 190], sky: [[0, '#05040f'], [0.4, '#160e3a'], [0.62, '#4a1a6a'], [0.74, '#ff50c0'], [0.78, '#1a1030'], [1, '#0a0618']], sunXY: [560, 330], sunRGB: '255,120,220', hemi: [0xa090ff, 0x141024, 0.95], sunL: [0xffa0e0, 2.0, [36, 40, -28]], lamp: 0xd080ff, neon: [0x50e8ff, 0xff50d0, 0x50e8ff, 0xff50d0], dustCol: 0xd0a0ff, dustSize: 0.09,
    crates: [[-12, -8, 2.4], [12, -10, 2.4], [-20, 16, 2.4], [20, 18, 2.4], [0, 30, 2.6], [0, -32, 2.6], [-40, -4, 2.4], [40, 6, 2.4], [-28, -40, 2.2], [28, 42, 2.2], [-56, 20, 2.4], [56, -20, 2.4]],
    walls: [[-24, -2, 1.4, 10, 2.8], [24, 2, 1.4, 10, 2.8], [0, 20, 10, 1.4, 2.8], [0, -22, 10, 1.4, 2.8], [-44, 24, 8, 1.4, 2.8], [44, -24, 8, 1.4, 2.8]], pillars: [[-34, -34, 8], [34, 34, 8], [-34, 34, 8], [34, -34, 8], [-60, 0, 9], [60, 0, 9], [0, -44, 8], [0, 44, 8]],
    bags: [[-14, 50, 6, 0.1], [14, -52, 6, 0.1], [-62, -14, 6, 1.5], [62, 14, 6, 1.5]], lamps: [[-44, -44], [44, -44], [-44, 44], [44, 44]], barrels: [[-16, 22], [16, -24], [-38, 8], [38, -8], [6, 40], [-6, -40]], pits: [],
    plats: [[0, 0, 16, 16, 1.0], [0, 0, 10, 10, 2.0], [0, 0, 5, 5, 3.0], [-30, -46, 9, 9, 1.2], [-30, -46, 5, 5, 2.2], [30, 46, 9, 9, 1.2], [30, 46, 5, 5, 2.2], [30, -46, 9, 9, 1.2], [-30, 46, 9, 9, 1.2]], pads: [[0, 12], [0, -12], [12, 0], [-12, 0], [-46, 0], [46, 0]] },
  slip: { name: 'Slipway', desc: 'A wide floodlit transit flat under a teal night sky, crossed by six glowing SLIP LANES. Run with the flowing arrows for +50% speed; push against the flow and you are slowed. Chain lanes around the ring to outrun any horde.', R: 66, stars: true, lanes: [[0, -34, 'x', 108, 1], [0, 34, 'x', 108, -1], [-34, 0, 'z', 108, 1], [34, 0, 'z', 108, -1], [0, 0, 'x', 80, 1], [0, 0, 'z', 80, -1]], floorBase: '#232830', floorTint: [0.9, 1.0, 1.1], wallTint: [0.8, 1.0, 1.3], cloudRGB: '8,20,34', cloudLit: '80,230,255', fog: [0x0c1420, 30, 165], sky: [[0, '#040814'], [0.42, '#0a1a34'], [0.62, '#14505a'], [0.74, '#58f0d0'], [0.78, '#0a1420'], [1, '#040a10']], sunXY: [520, 320], sunRGB: '120,230,255', hemi: [0x70b8d8, 0x0a1018, 0.9], sunL: [0x80e0ff, 1.8, [-30, 38, -24]], lamp: 0x50e8ff, neon: [0x50e8ff, 0x40c8ff, 0x50e8ff, 0x40c8ff], dustCol: 0x80e8ff, dustSize: 0.08,
    crates: [[-52, -52, 2.4], [52, -52, 2.4], [-52, 52, 2.4], [52, 52, 2.4], [-14, -48, 2.2], [14, 48, 2.2], [-48, 14, 2.2], [48, -14, 2.2]],
    walls: [[-52, 0, 1.4, 12, 2.8], [52, 0, 1.4, 12, 2.8], [0, -52, 12, 1.4, 2.8], [0, 52, 12, 1.4, 2.8]], pillars: [[-20, -20, 7], [20, 20, 7], [-20, 20, 7], [20, -20, 7]],
    bags: [[-40, -40, 5, 0.3], [40, 40, 5, 0.3]], lamps: [[-58, -58], [58, -58], [-58, 58], [58, 58]], barrels: [[-10, 20], [10, -20], [-24, 44], [24, -44]], pits: [] },
  jade: { name: 'Jade Terraces', desc: 'A vast green hillside garden at noon: bright jade ground, mossy ruins, stepped terraces and 5 jump pads to the high ground (+25% damage above 3 m). Wide open lanes, lots of cover. Great all-round arena.', R: 62, high: true, floorBase: '#4f8a52', floorTint: [0.8, 1.12, 0.8], wallTint: [0.8, 1.2, 0.95], cloudRGB: '40,80,60', cloudLit: '230,255,200', fog: [0xa8d8b0, 40, 175], sky: [[0, '#2a78b8'], [0.4, '#7cc4e8'], [0.6, '#d8f4d0'], [0.74, '#b8ec98'], [0.78, '#5a9a58'], [1, '#2c5a38']], sunXY: [580, 330], sunRGB: '255,250,200', hemi: [0xd0f0ff, 0x5a9a58, 1.1], sunL: [0xfff4d0, 2.8, [36, 46, -28]], lamp: 0xd8ffb0, neon: [0x80ff90, 0x40e0c0, 0x80ff90, 0x40e0c0], dustCol: 0xe0ffd0, dustSize: 0.1,
    crates: [[-34, -26, 2.4], [-20, -26, 2.2], [-6, -26, 2.4], [6, -26, 2.4], [20, -26, 2.2], [34, -26, 2.4], [-40, 14, 2.4], [40, 14, 2.4], [-14, 34, 2.2], [14, 34, 2.2]],
    walls: [[0, -46, 60, 1.4, 2.6], [-44, -20, 1.4, 16, 2.6], [44, -20, 1.4, 16, 2.6], [-20, 18, 14, 1.4, 2.6], [20, 18, 14, 1.4, 2.6], [0, 38, 16, 1.4, 2.6], [-34, 44, 12, 1.4, 2.6], [34, 44, 12, 1.4, 2.6]], pillars: [[-52, -30, 8], [52, -30, 8], [-52, 30, 8], [52, 30, 8], [0, -58, 8]],
    bags: [[-16, -30, 6, 0.2], [16, -30, 6, -0.2], [-44, 0, 6, 1.4], [44, 0, 6, 1.4]], lamps: [[-48, -48], [48, -48], [-48, 48], [48, 48], [0, 0]], barrels: [[-26, 6], [26, 4], [-6, 46], [6, -24]], pits: [],
    plats: [[0, -34, 54, 10, 1], [0, -40, 40, 6, 2], [0, -43, 24, 4, 3], [-44, -6, 10, 10, 1.2], [44, -6, 10, 10, 1.2], [-46, 20, 8, 8, 1.2], [46, 20, 8, 8, 1.2], [0, 10, 12, 12, 0.8]], pads: [[-22, -24], [22, -24], [0, -20], [-44, 10], [44, 10]] },
  grid: { name: 'Tesla Grid', desc: 'A wide electrical yard under a stormy violet dusk. Eight charge plates glow in the floor: each one flashes yellow, then discharges for 25 damage to anything standing on it (60 to enemies, hazard kills +50). Watch the rings, keep moving and lure enemies onto the plates.', R: 56, stars: true, plates: [[0, -22], [0, 22], [-22, 0], [22, 0], [-22, -22], [22, -22], [-22, 22], [22, 22]], floorBase: '#2c2a38', floorTint: [0.95, 0.9, 1.1], wallTint: [1.0, 0.95, 1.3], cloudRGB: '24,14,44', cloudLit: '255,226,120', fog: [0x1a1428, 30, 160], sky: [[0, '#0a0818'], [0.42, '#1c1440'], [0.62, '#4a2a7a'], [0.74, '#ffd860'], [0.78, '#181224'], [1, '#080610']], sunXY: [540, 330], sunRGB: '255,230,120', hemi: [0xb8a0e8, 0x14101e, 0.9], sunL: [0xffe890, 1.8, [-30, 40, -26]], lamp: 0xffe070, neon: [0xffd860, 0xb070ff, 0xffd860, 0xb070ff], dustCol: 0xffe8a0, dustSize: 0.08,
    crates: [[-26, -26, 2.2], [0, -26, 2.2], [26, -26, 2.2], [-26, 0, 2.2], [26, 0, 2.2], [-26, 26, 2.2], [26, 26, 2.2], [-13, -13, 1.8], [13, -13, 1.8], [-13, 13, 1.8], [13, 13, 1.8], [0, -40, 2.2]],
    walls: [[-40, -13, 1.2, 14, 2.4], [40, 13, 1.2, 14, 2.4], [-13, -40, 14, 1.2, 2.4], [13, 40, 14, 1.2, 2.4], [-40, 13, 1.2, 14, 2.4], [40, -13, 1.2, 14, 2.4], [-13, 40, 14, 1.2, 2.4], [13, -40, 14, 1.2, 2.4]], pillars: [[-44, -44, 8], [44, -44, 8], [-44, 44, 8], [44, 44, 8]],
    bags: [[-30, -30, 5, 0.3], [30, 30, 5, 0.3], [-30, 30, 5, -0.3], [30, -30, 5, -0.3]], lamps: [[-48, -48], [48, -48], [-48, 48], [48, 48]], barrels: [[-8, 8], [8, -8], [-8, -8], [8, 8]], pits: [], plats: [], pads: [] },

  reactor: { name: 'Pulse Reactor', desc: 'A wide reactor hall with a glowing core in the middle. Every 7 seconds the core flashes white, then fires a shockwave ring across the floor. Jump or dash over the ring or take 22 damage and a hard shove. Enemies hit by it take 70 and get knocked flat.', R: 60, stars: true, pulse: true, floorBase: '#1c2c30', floorTint: [0.8, 1.1, 1.1], wallTint: [1.0, 0.95, 1.3], cloudRGB: '24,14,44', cloudLit: '255,226,120', fog: [0x1a1428, 30, 160], sky: [[0, '#0a0818'], [0.42, '#1c1440'], [0.62, '#1a6a6a'], [0.74, '#ff7aa0'], [0.78, '#181224'], [1, '#080610']], sunXY: [540, 330], sunRGB: '255,230,120', hemi: [0xb8a0e8, 0x14101e, 0.9], sunL: [0xffe890, 1.8, [-30, 40, -26]], lamp: 0xffe070, neon: [0x40ffd0, 0xff5090, 0x40ffd0, 0xff5090], dustCol: 0xffe8a0, dustSize: 0.08,
    crates: [[-16, -16, 2.6], [16, -16, 2.6], [-16, 16, 2.6], [16, 16, 2.6]],
    walls: [[-30, -30, 14, 1.4, 2.8], [30, -30, 14, 1.4, 2.8], [-30, 30, 14, 1.4, 2.8], [30, 30, 14, 1.4, 2.8], [-34, 0, 1.4, 14, 2.8], [34, 0, 1.4, 14, 2.8], [0, -34, 14, 1.4, 2.8], [0, 34, 14, 1.4, 2.8]], pillars: [[-46, -20, 9], [46, -20, 9], [-46, 20, 9], [46, 20, 9], [0, -48, 9], [0, 48, 9]],
    bags: [[-20, -40, 6, 0.1], [20, 40, 6, 0.1], [-44, 0, 6, 1.5], [44, 0, 6, 1.5]], lamps: [[-48, -48], [48, -48], [-48, 48], [48, 48]], barrels: [[-24, 6], [24, -6], [-6, 28], [6, -28], [-40, 36], [40, -36]], pits: [], plats: [], pads: [] },

  gale: { name: 'Gale Pass', desc: 'A very wide windswept canyon pass. Every 8 seconds a warning streak shows the wind direction, then a gale blows for 3 seconds: it shoves you and every enemy across the floor. Use it to drift away, or to blow enemies off your back.', R: 66, stars: true, gust: true, floorBase: '#3a3228', floorTint: [1.15, 1.0, 0.85], wallTint: [1.0, 0.95, 1.3], cloudRGB: '24,14,44', cloudLit: '255,226,120', fog: [0x1a1428, 30, 160], sky: [[0, '#0a0818'], [0.42, '#1c1440'], [0.62, '#4a7aaa'], [0.74, '#ffd0a0'], [0.78, '#181224'], [1, '#080610']], sunXY: [540, 330], sunRGB: '255,230,120', hemi: [0xb8a0e8, 0x14101e, 0.9], sunL: [0xffe890, 1.8, [-30, 40, -26]], lamp: 0xffe070, neon: [0xc8e8ff, 0xffd8a0, 0xc8e8ff, 0xffd8a0], dustCol: 0xffe8a0, dustSize: 0.08,
    crates: [[-26, -30, 2.4], [26, -30, 2.4], [-26, 32, 2.4], [26, 32, 2.4], [0, -44, 2.4], [0, 46, 2.4]],
    walls: [[-36, -16, 40, 1.6, 3.2], [36, -16, 40, 1.6, 3.2], [-36, 16, 40, 1.6, 3.2], [36, 16, 40, 1.6, 3.2]], pillars: [[-50, -6, 9], [50, -6, 9], [-50, 6, 9], [50, 6, 9], [-58, 30, 9], [58, -30, 9]],
    bags: [[-8, -12, 5, 0.1], [8, 12, 5, 0.1], [-40, 0, 6, 1.5], [40, 0, 6, 1.5]], lamps: [[-48, -48], [48, -48], [-48, 48], [48, 48]], barrels: [[-12, -4], [12, 4], [-20, 10], [20, -10], [-46, 40], [46, -40]], pits: [], plats: [], pads: [] },

  maze: { name: 'Pinwheel Maze', desc: 'Four rotating wall arms form a pinwheel maze around a crate in the middle. No hazards: use the corners to break line of sight and force enemies to come around the arms.', R: 42, stars: true, floorBase: '#2f4a52', floorTint: [0.8, 1.1, 1.2], wallTint: [0.8, 1.2, 1.1], cloudRGB: '24,14,44', cloudLit: '255,226,120', fog: [0x1a1428, 30, 160], sky: [[0, '#0a0818'], [0.42, '#1c1440'], [0.62, '#8fb0d8'], [0.74, '#ffd0a0'], [0.78, '#181224'], [1, '#080610']], sunXY: [540, 330], sunRGB: '255,230,120', hemi: [0xb8a0e8, 0x14101e, 0.9], sunL: [0xffe890, 1.8, [-30, 40, -26]], lamp: 0x70ffe0, neon: [0x60ffe0, 0x40c8ff, 0x60ffe0, 0x40c8ff], dustCol: 0x90ffe8, dustSize: 0.08,
    crates: [[0, 0, 2.4], [-26, -26, 1.8], [26, 26, 1.8]],
    walls: [[-4, -10, 16, 1.4, 3], [10, -4, 1.4, 16, 3], [4, 10, 16, 1.4, 3], [-10, 4, 1.4, 16, 3], [-12, -22, 16, 1.4, 3], [22, -12, 1.4, 16, 3], [12, 22, 16, 1.4, 3], [-22, 12, 1.4, 16, 3], [0, -16, 1.4, 5, 3], [0, 16, 1.4, 5, 3], [-16, 0, 5, 1.4, 3], [16, 0, 5, 1.4, 3]], pillars: [],
    bags: [], lamps: [[-30, -30], [30, -30], [-30, 30], [30, 30]], barrels: [[-16, 0], [16, 0]], pits: [] },
  station: { name: 'Derelict Station', desc: 'Abandoned space station. A walled core room and a narrow ring corridor with offset doorways. Close quarters, tight corners, no hazards. Great for co-op: hold a door, cover each other.', R: 24, spawnZ: 15, stars: true, floorBase: '#262c34', floorTint: [0.8, 0.95, 1.15], wallTint: [2.2, 2.6, 3.4], cloudRGB: '10,14,28', cloudLit: '120,200,255', fog: [0x080a14, 20, 90], sky: [[0, '#02030a'], [0.42, '#060a1c'], [0.62, '#10204a'], [0.74, '#2a6a9a'], [0.78, '#080c18'], [1, '#03050c']], sunXY: [520, 330], sunRGB: '120,200,255', hemi: [0x8aaae8, 0x202838, 1.1], sunL: [0x9ad0ff, 1.2, [-20, 30, -20]], lamp: 0xff4a4a, neon: [0x40e0ff, 0xff4a4a, 0x40e0ff, 0xff4a4a], dustCol: 0x9ad8ff, dustSize: 0.06,
    crates: [[-14, -14, 1.8], [14, 14, 1.8], [14, -14, 1.8], [-14, 14, 1.8], [0, 0, 2.2], [-4, 3, 1.4], [4, -3, 1.4]],
    walls: [[-5.5, -8, 5, 1.2, 3.4], [5.5, -8, 5, 1.2, 3.4], [-5.5, 8, 5, 1.2, 3.4], [5.5, 8, 5, 1.2, 3.4], [-8, -5.5, 1.2, 5, 3.4], [-8, 5.5, 1.2, 5, 3.4], [8, -5.5, 1.2, 5, 3.4], [8, 5.5, 1.2, 5, 3.4],
      [-12, -21, 18, 1.2, 3.4], [13, -21, 16, 1.2, 3.4], [12, 21, 18, 1.2, 3.4], [-13, 21, 16, 1.2, 3.4], [-21, -12, 1.2, 18, 3.4], [-21, 13, 1.2, 16, 3.4], [21, 12, 1.2, 18, 3.4], [21, -13, 1.2, 16, 3.4]], pillars: [],
    bags: [], lamps: [[-15, -15], [15, -15], [-15, 15], [15, 15], [0, 0]], barrels: [[-14, 0], [14, 0], [0, -14], [0, 14]], pits: [] },
  colonnade: { name: 'Colonnade', desc: 'A marble hall packed with 30 tall columns in three rings. No hazards, just cover: columns block bullets, so you can hide, peek and flank. Enemies funnel between the columns.', R: 48, stars: true, floorBase: '#8a7f6a', floorTint: [1.2, 1.15, 1.0], wallTint: [1.0, 0.95, 1.3], cloudRGB: '24,14,44', cloudLit: '255,226,120', fog: [0x1a1428, 30, 160], sky: [[0, '#0a0818'], [0.42, '#1c1440'], [0.62, '#8fb0d8'], [0.74, '#ffd0a0'], [0.78, '#181224'], [1, '#080610']], sunXY: [540, 330], sunRGB: '255,230,120', hemi: [0xb8a0e8, 0x14101e, 0.9], sunL: [0xffe890, 1.8, [-30, 40, -26]], lamp: 0xffe070, neon: [0xffe2a0, 0xffc860, 0xffe2a0, 0xffc860], dustCol: 0xffe8a0, dustSize: 0.08,
    crates: [[0, 0, 2.4], [-6, 6, 1.8], [6, -6, 1.8]],
    walls: [], pillars: [[12, 0, 9], [6, 10, 9], [-6, 10, 9], [-12, 0, 9], [-6, -10, 9], [6, -10, 9], [22, 4, 9], [15, 16, 9], [3, 22, 9], [-11, 19, 9], [-20, 9, 9], [-22, -4, 9], [-15, -16, 9], [-3, -22, 9], [11, -19, 9], [20, -9, 9], [33, 0, 9], [30, 14, 9], [21, 26, 9], [7, 32, 9], [-7, 32, 9], [-21, 26, 9], [-30, 14, 9], [-33, 0, 9], [-30, -14, 9], [-21, -26, 9], [-7, -32, 9], [7, -32, 9], [21, -26, 9], [30, -14, 9]],
    bags: [], lamps: [[-30, -30], [30, -30], [-30, 30], [30, 30]], barrels: [[-16, 0], [16, 0]], pits: [] },
  horizon: { name: 'Event Horizon', desc: 'A violet void arena built around a raised central dais. Eight tall pylons ring the dais, four low walls split the outer floor into lanes, and the dark sky glows magenta at the rim. Hold the dais for the high ground, or use the pylons to hide from the boss.', R: 46, stars: true, floorBase: '#2a1c3e', floorTint: [1.0, 0.8, 1.3], wallTint: [1.1, 0.8, 1.3], cloudRGB: '40,12,60', cloudLit: '255,120,220', fog: [0x180a28, 34, 170], sky: [[0, '#05020c'], [0.42, '#1a0a38'], [0.62, '#7a2a9a'], [0.74, '#ff5ad0'], [0.78, '#140620'], [1, '#05020a']], sunXY: [540, 330], sunRGB: '255,140,230', hemi: [0xb080e8, 0x140a20, 0.9], sunL: [0xff9af0, 1.7, [-30, 40, -26]], lamp: 0xc070ff, neon: [0xc070ff, 0xff5ad0, 0xc070ff, 0xff5ad0], dustCol: 0xe0a0ff, dustSize: 0.08,
    crates: [[-30, -30, 1.8], [30, -30, 1.8], [-30, 30, 1.8], [30, 30, 1.8]],
    walls: [[-24, 0, 1.4, 12, 3], [24, 0, 1.4, 12, 3], [0, -24, 12, 1.4, 3], [0, 24, 12, 1.4, 3]], pillars: [[10, 4, 7], [4, 10, 7], [-4, 10, 7], [-10, 4, 7], [-10, -4, 7], [-4, -10, 7], [4, -10, 7], [10, -4, 7]], plats: [[0, 0, 12, 12, 1.2]],
    bags: [], lamps: [[-34, -34], [34, -34], [-34, 34], [34, 34]], barrels: [[-18, 18], [18, -18]], pits: [] },
  voidbloom: { name: 'Void Bloom', desc: 'A shattered garden island adrift in a violet void. A ringed planet hangs over the north wall, broken landmasses drift past beyond the arena, and the floor glows from below with bioluminescent veins. Three stepped terraces hold the high ground; the open middle is a killing floor.', R: 42, high: true, stars: true, floorBase: '#1c1830', floorTint: [0.95, 0.9, 1.25], wallTint: [0.5, 0.42, 0.8], cloudRGB: '24,12,48', cloudLit: '150,255,220', fog: [0x120c24, 30, 145], sky: [[0, '#04030e'], [0.4, '#100a2a'], [0.6, '#2a1460'], [0.72, '#8a5ae0'], [0.78, '#0a0618'], [1, '#04030a']], sunXY: [560, 330], sunRGB: '170,150,255', hemi: [0x9a7aff, 0x100a1e, 1.0], sunL: [0xc0a8ff, 1.9, [-28, 36, -26]], lamp: 0x8a6aff, neon: [0x7affe0, 0xb07aff, 0x7affe0, 0xb07aff], dustCol: 0x8affd8, dustSize: 0.09,
    crates: [[-20, -18, 2.4], [20, -18, 2.4], [-28, 4, 2.4], [28, 4, 2.4], [-10, -28, 2.2], [10, -28, 2.2], [-30, -14, 2.2], [30, -14, 2.2], [-4, 11, 1.8], [4, 11, 1.8]],
    walls: [[-15, -7, 10, 1.2, 2.6], [15, -7, 10, 1.2, 2.6]],
    pillars: [[-34, 6, 9], [34, 6, 9], [-22, -32, 8], [22, -32, 8], [0, 36, 8]],
    bags: [[-12, 30, 6, 0.1], [12, -34, 6, 0.1]], lamps: [[-36, -36], [36, -36], [-36, 36], [36, 36]],
    barrels: [[-16, 12], [16, 12], [-24, -20], [24, -20]], pits: [],
    plats: [[0, 0, 18, 18, 1.0], [0, 0, 12, 12, 2.0], [0, 0, 6.5, 6.5, 3.0], [-32, -6, 7, 7, 1.4], [32, -6, 7, 7, 1.4]],
    pads: [[0, -22], [22, 0], [-22, 0]] },
  // ---- Beacon Point: a new arena. The layout below is data, kept in one block on purpose so the
  // field can be rebuilt from an external map source later without touching the theme or the art.
  // Replace crates / walls / pillars / bags / lamps / barrels / pits and nothing else.
  beacon: { name: 'Beacon Point', desc: 'Storm coast at night. A lighthouse sweeps the field, rock cover and salt spray.', R: 32, floorBase: '#101a24', floorTint: [0.72, 0.82, 0.98], wallTint: [0.8, 0.95, 1.2], fog: [0x0a1420, 20, 100], sky: [[0, '#02060f'], [0.4, '#0a1a30'], [0.62, '#1e3e60'], [0.74, '#9ae0ff'], [0.78, '#0c1826'], [1, '#060c14']], sunXY: [520, 330], sunRGB: '150,220,255', hemi: [0x4a6a9a, 0x0a1420, 0.85], sunL: [0xbfe6ff, 1.9, [-22, 30, -28]], lamp: 0x8ae0ff, neon: [0x8ae0ff, 0xffd8a0, 0x8ae0ff, 0xffd8a0], dustCol: 0xaee8ff, dustSize: 0.06,
    crates: [[-10, -8, 2.6], [9, -9, 2.4], [-20, 6, 2.8], [18, 7, 2.6], [0, -4, 3.2], [-6, 13, 2.2], [7, 15, 2.4], [-24, -16, 2.6], [22, -18, 2.4], [0, 22, 2.8]],
    walls: [[-13, -2, 9, 1.6, 2.6], [13, 0, 1.6, 9, 2.6], [0, -15, 7, 1.5, 2.4], [-26, 18, 1.5, 8, 2.6]],
    pillars: [[-8, 6, 5.6], [8, -4, 5], [-22, -22, 6], [22, 18, 6], [0, -8, 6]],
    bags: [[-20, 14, 6, 0.3], [20, -14, 5, -0.4], [3, 26, 6, 0]],
    lamps: [[-16, -16], [16, -16], [-16, 16], [16, 16]],
    barrels: [[-12, 10], [12, 12], [20, -8], [-22, -6], [4, -6]],
    pits: [[-16, -14, 6, 4], [16, -12, 6, 4]] },
};
MAPS.citadel = Object.assign({}, MAPS.horizon, { name: 'Neon Citadel', desc: 'A walled night citadel with a tiled courtyard, glowing circuit inlays and a raised central dais. Eight crystal obelisks ring the dais, light beams rise from them, banners line the walls and shards orbit above. Cool teal and warm amber lighting. Hold the dais for the high ground.', floorBase: '#1d2a36', floorTint: [1.0, 1.0, 1.05], wallTint: [0.95, 1.0, 1.1], cloudRGB: '14,26,44', cloudLit: '255,170,90', fog: [0x0a1624, 40, 190], sky: [[0, '#02050c'], [0.45, '#0a1a30'], [0.64, '#1d5a78'], [0.74, '#ffb060'], [0.78, '#0a1220'], [1, '#03060c']], sunXY: [520, 330], sunRGB: '255,170,90', hemi: [0x90c8ff, 0x1a1410, 1.0], sunL: [0xffc890, 2.0, [-30, 40, -26]], lamp: 0x40e0ff, neon: [0x40e0ff, 0xffb060, 0x40e0ff, 0xffb060], dustCol: 0xffd8a0, dustSize: 0.07, crates: [[-20, -20, 2.4], [20, -20, 2.4], [-20, 20, 2.4], [20, 20, 2.4]], walls: [[-16, -28, 20, 1.4, 3], [16, -28, 20, 1.4, 3], [-16, 28, 20, 1.4, 3], [16, 28, 20, 1.4, 3], [-28, -16, 1.4, 20, 3], [-28, 16, 1.4, 20, 3], [28, -16, 1.4, 20, 3], [28, 16, 1.4, 20, 3]], pillars: [[11, 0, 7], [7.8, 7.8, 7], [0, 11, 7], [-7.8, 7.8, 7], [-11, 0, 7], [-7.8, -7.8, 7], [0, -11, 7], [7.8, -7.8, 7]], bags: [[-10, -22, 6, 0.1], [10, 22, 6, 0.1], [-22, -6, 6, 1.5], [22, 6, 6, 1.5]], barrels: [[-18, -6], [18, 6], [-6, -18], [6, 18]], plats: [[0, 0, 12, 12, 1.2], [-29, -29, 6, 6, 1.6], [29, -29, 6, 6, 1.6], [-29, 29, 6, 6, 1.6], [29, 29, 6, 6, 1.6]], pads: [[0, -18], [0, 18], [-18, 0], [18, 0]], lamps: [[-34, -34], [34, -34], [-34, 34], [34, 34]] });
const MAP = (() => { const q = new URLSearchParams(location.search).get('map'); if (q && MAPS[q]) return q; return MAPS[save.map] ? save.map : 'depot'; })();
const KIT = (() => { try { const k = localStorage.getItem('nb10kit'); return ['open', 'cover', 'maze', 'custom'].indexOf(k) >= 0 ? k : 'std'; } catch (e) { return 'std'; } })();
const TH = MAPS[MAP];
// arena kit: same seeded layout on every phone. open = no crates, cover = extra crates, maze = extra crates and short walls
if (KIT !== 'std' && !TH.__kit) {
  TH.__kit = KIT; let sd = 0; for (const ch of MAP + KIT) sd = (sd * 31 + ch.charCodeAt(0)) | 0;
  const rr = () => { sd = (sd + 0x6D2B79F5) | 0; let t = Math.imul(sd ^ (sd >>> 15), 1 | sd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const Rk = TH.R || 30, sz = TH.spawnZ || 22, hit = (x, z, w) => { const all = (TH.crates || []).map((c) => [c[0], c[1], c[2]]).concat((TH.walls || []).map((c) => [c[0], c[1], Math.max(c[2], c[3])]), (TH.barrels || []).map((c) => [c[0], c[1], 1.4])); return all.some((c) => Math.abs(c[0] - x) < (c[2] + w) / 2 + 1.5 && Math.abs(c[1] - z) < (c[2] + w) / 2 + 1.5) || Math.hypot(x, z - sz) < 7 || Math.hypot(x, z) < 3; };
  if (KIT === 'open') TH.crates = [];
  else if (KIT === 'custom') {
    let lay = []; try { lay = JSON.parse(localStorage.getItem('nb10layout') || '[]') || []; } catch (e) {}
    TH.crates = []; TH.barrels = [];
    for (const c of lay) { const x = Math.max(-Rk + 2, Math.min(Rk - 2, +c.x || 0)), z = Math.max(-Rk + 2, Math.min(Rk - 2, +c.z || 0)); if (Math.hypot(x, z - sz) < 7 || Math.hypot(x, z) < 3.5) continue; if (c.t === 'w') (TH.walls = TH.walls || []).push([x, z, c.v ? 0.8 : 6, c.v ? 6 : 0.8, 2.6]); else if (c.t === 'b') TH.barrels.push([x, z]); else TH.crates.push([x, z, c.b ? 2.6 : 1.6]); }
  }
  else if (KIT === 'fort') { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, x = Math.cos(a) * 9.5, z = Math.sin(a) * 9.5; if (!hit(x, z, 2.2)) (TH.crates = TH.crates || []).push([x, z, 2.2]); }
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, x = Math.cos(a) * 16, z = Math.sin(a) * 16, h = i % 2 === 0; if (!hit(x, z, 6)) (TH.walls = TH.walls || []).push([x, z, h ? 6 : 0.8, h ? 0.8 : 6, 2.6]); } }
  else if (KIT === 'pillars') { for (let gx = -2; gx <= 2; gx++) for (let gz = -2; gz <= 2; gz++) { if (!gx && !gz) continue; const x = gx * 11, z = gz * 11; if (!hit(x, z, 2.6)) (TH.crates = TH.crates || []).push([x, z, 2.6]); } }
  else { const n = KIT === 'cover' ? 12 : 8; for (let i = 0, g = 0; i < n && g < 400; g++) { const a = rr() * 6.283, r = 6 + rr() * (Rk - 12), x = Math.cos(a) * r, z = Math.sin(a) * r, w = 1.6 + rr() * 1.2; if (!hit(x, z, w)) { (TH.crates = TH.crates || []).push([x, z, w]); i++; } }
    if (KIT === 'maze') for (let i = 0, g = 0; i < 6 && g < 400; g++) { const a = rr() * 6.283, r = 7 + rr() * (Rk - 14), x = Math.cos(a) * r, z = Math.sin(a) * r, h = rr() < 0.5, w = h ? 6 : 0.8, d = h ? 0.8 : 6; if (!hit(x, z, 6)) { (TH.walls = TH.walls || []).push([x, z, w, d, 2.6]); i++; } } }
}

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: !IS_TOUCH, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Per-arena exposure, read off the arena's own floor colour so every arena gets its own number
// instead of one flat value: the night arenas (station, orbit, storm, foundry) lift until their
// floor and wall panels are readable, the bright ones (dunes, plains, glacier) sit at 1.0 so they
// stop washing out. Anchored on two measured points: a bright sand floor at lum 0.35 wants about
// 1.05, and Derelict Station at lum 0.17 wants about 1.75 (checked by eye at 1.85 in a still).
// Arenas already lit by their own strong neon need less of a lift, so they carry an override.
const EXPOSURE_OVR = { beacon: 1.15, voidbloom: 1.32, neon: 1.5, lava: 1.6, ember: 1.6, horizon: 1.6, citadel: 1.05, nexus: 2.0, storm: 2.0, reactor: 1.95, slip: 2.0, gale: 1.8, mesa: 1.8 };
const EXPOSURE = (() => {
  if (EXPOSURE_OVR[MAP]) return EXPOSURE_OVR[MAP];
  const h = String(TH.floorBase || '#333333').replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) / 255, g = parseInt(h.slice(2, 4), 16) / 255, b = parseInt(h.slice(4, 6), 16) / 255;
  const lum = Math.max(0.08, 0.2126 * r + 0.7152 * g + 0.0722 * b);
  return Math.max(1.0, Math.min(1.8, 0.506 / Math.pow(lum, 0.7)));
})();
const BLOOM = { on: false, composer: null, pass: null };
function ensureBloom() {
  if (BLOOM.composer) return;
  const c = new EffectComposer(renderer);
  c.addPass(new RenderPass(scene, camera));
  BLOOM.pass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), Math.max(0.62, Math.min(0.95, 0.68 * Math.pow(EXPOSURE / 1.26, 0.5))), 0.55, 0.72);
  c.addPass(BLOOM.pass); c.addPass(new OutputPass());
  BLOOM.composer = c;
}
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = EXPOSURE;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
// v12e209: fog depth. Haze starts closer in and holds slightly longer, so distance reads as
// distance instead of a flat wash that only bites at the far wall. Arena fog data untouched.
scene.fog = new THREE.Fog(TH.fog[0], TH.fog[1] * 0.78, TH.fog[2] * 1.04);
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 260);
camera.rotation.order = 'YXZ';
scene.add(camera);
{ const mo = new MutationObserver(() => { const o = $('menu').style.display !== 'none' || $('shop').style.display === 'grid'; document.body.classList.toggle('menuopen', o); }); mo.observe($('menu'), { attributes: true, attributeFilter: ['style'] }); mo.observe($('shop'), { attributes: true, attributeFilter: ['style'] }); document.body.classList.add('menuopen'); }
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); if (settings.quality === 'ultra' && window.applyQuality) { window.applyQuality(); return; } renderer.setSize(innerWidth, innerHeight); if (BLOOM.composer) BLOOM.composer.setSize(innerWidth, innerHeight); });

// dusk sky with sun and clouds
{
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 512);
  TH.sky.forEach((q) => gr.addColorStop(q[0], q[1]));
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
  // sun glow low on horizon
  const sx = TH.sunXY[0], sy = TH.sunXY[1];
  const sg = g.createRadialGradient(sx, sy, 4, sx, sy, 150);
  sg.addColorStop(0, 'rgba(255,245,220,1)'); sg.addColorStop(0.12, 'rgba(' + TH.sunRGB + ',.95)'); sg.addColorStop(1, 'rgba(' + TH.sunRGB + ',0)');
  g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, 150, 0, 7); g.fill();
  // clouds: soft dark puffs lit from below
  // v12e207: hard-edged ellipse fills read as dark smudges on a small screen. Soft radial puffs,
  // fewer of them and fainter, so the sky reads as sky instead of blobs.
  {
    const nC = IS_TOUCH ? 15 : 26;
    const rgb = TH.cloudRGB || '30,26,48', lit = TH.cloudLit || '255,150,90';
    for (let i = 0; i < nC; i++) {
      const cx = Math.random() * 1024, cy = 40 + Math.random() * 240, cw = 70 + Math.random() * 170, ch = 10 + Math.random() * 20;
      const rg = g.createRadialGradient(0, 0, 0, 0, 0, cw);
      rg.addColorStop(0, 'rgba(' + rgb + ',.26)'); rg.addColorStop(0.5, 'rgba(' + lit + ',.12)'); rg.addColorStop(1, 'rgba(' + rgb + ',0)');
      g.save(); g.translate(cx, cy); g.scale(1, Math.max(0.06, ch / cw));
      g.fillStyle = rg; g.beginPath(); g.arc(0, 0, cw, 0, 7); g.fill(); g.restore();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(220, 32, 20), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false }));
  scene.add(sky); globalThis._nbSky = sky;
  try { const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(t).texture; scene.environmentIntensity = 0.55; pm.dispose(); } catch (e) {}
}
{ const gr = document.getElementById('grade'); if (gr) gr.style.background = { depot: 'linear-gradient(180deg,rgba(255,170,90,.55),rgba(90,60,140,.45))', dunes: 'linear-gradient(180deg,rgba(255,210,120,.5),rgba(255,150,80,.35))', foundry: 'linear-gradient(180deg,rgba(255,90,40,.5),rgba(80,20,10,.5))', neon: 'linear-gradient(180deg,rgba(60,200,255,.45),rgba(255,40,180,.45))', glacier: 'linear-gradient(180deg,rgba(150,210,255,.5),rgba(255,255,255,.2))' }[MAP] || ''; }
const GLOWTEX = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const LAMPGLOW = [];
const FOGS = (() => { if (settings.quality === 'low') return null; const mk = (seed) => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.clearRect(0, 0, 256, 256); for (let i = 0; i < 70; i++) { const x = Math.random() * 256, y = Math.random() * 256, r = 20 + Math.random() * 50; for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) { const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); gr.addColorStop(0, 'rgba(255,255,255,.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2); } } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 5); const m = new THREE.Mesh(new THREE.PlaneGeometry(190, 190), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(TH.fog[0]).lerp(new THREE.Color(0xffffff), 0.35), transparent: true, opacity: 0.3, depthWrite: false, fog: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.8 + seed * 0.7; m.renderOrder = 1; scene.add(m); return m; }; return [mk(0), mk(1)]; })();
const RAYS = (() => { if (settings.quality === 'low') return null; const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,255,255,.85)'); gr.addColorStop(0.7, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
  // v12e206: the shaft texture only faded top-to-bottom, so its left and right edges were hard and
  // an additive quad read as a pale rectangle in the sky. Fade the sides too, so no edge can show.
  g.globalCompositeOperation = 'destination-in'; const gh = g.createLinearGradient(0, 0, 64, 0); gh.addColorStop(0, 'rgba(0,0,0,0)'); gh.addColorStop(0.32, 'rgba(0,0,0,1)'); gh.addColorStop(0.68, 'rgba(0,0,0,1)'); gh.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gh; g.fillRect(0, 0, 64, 256); g.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c); const sd = new THREE.Vector3(...TH.sunL[2]).normalize(); const grp = new THREE.Group(); const ms = []; for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(5 + i * 2.5, 55), new THREE.MeshBasicMaterial({ map: t, color: TH.sunL[0], transparent: true, opacity: 0.09 + i * 0.02, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); const off = new THREE.Vector3(-sd.z, 0, sd.x).multiplyScalar((i - 1.5) * 7); m.position.copy(sd).multiplyScalar(52).add(off); m.position.y = 24; m.lookAt(0, 6, 0); m.rotateZ(0.5 + i * 0.12); m.renderOrder = 2; grp.add(m); ms.push(m); } scene.add(grp); return { grp, ms }; })();
// v12e208: lighting mood. Pull the flat sky fill back, push the key light, and add a cool
// counter-fill so shadow sides keep their shape instead of going to mud.
const hemiL = new THREE.HemisphereLight(TH.hemi[0], TH.hemi[1], TH.hemi[2] * 0.88); scene.add(hemiL);
const sun = new THREE.DirectionalLight(TH.sunL[0], TH.sunL[1] * 1.14);
sun.position.set(...TH.sunL[2]); sun.castShadow = true;
sun.shadow.mapSize.set(IS_TOUCH ? 1024 : 2048, IS_TOUCH ? 1024 : 2048);
{ const sr = (TH.R || 30) + 6; Object.assign(sun.shadow.camera, { left: -sr, right: sr, top: sr, bottom: -sr, near: 1, far: 140 }); }
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
sun.shadow.radius = 2.2;
scene.add(sun);
const fill = new THREE.DirectionalLight(0x8090c0, 0.35); fill.position.set(20, 30, 25); scene.add(fill);
const fill2 = new THREE.DirectionalLight(0x5f7fb8, 0.22); fill2.position.set(-24, 14, 26); scene.add(fill2);

// ---------- textures ----------
function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (rep) t.repeat.set(rep[0], rep[1]); return t;
}
function noiseCanvas(w, h, base, amp) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w * h / 6; i++) { const v = Math.random(); g.fillStyle = `rgba(${v > 0.5 ? 255 : 0},${v > 0.5 ? 255 : 0},${v > 0.5 ? 255 : 0},${Math.random() * amp})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); }
  return c;
}
// asphalt floor with cracks, stains and faded paint
const floorCanvas = noiseCanvas(512, 512, TH.floorBase, 0.10);
if (MAP === 'citadel') {
  const g = floorCanvas.getContext('2d');
  g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 3;
  for (let i = 0; i <= 512; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
  for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) { g.fillStyle = 'rgba(' + (((x + y) & 1) ? '255,255,255' : '0,0,0') + ',' + (0.03 + Math.random() * 0.05) + ')'; g.fillRect(x * 64 + 3, y * 64 + 3, 58, 58); }
  g.strokeStyle = 'rgba(64,224,255,.55)'; g.lineWidth = 2;
  for (let i = 0; i < 8; i++) { const a = 64 + ((i * 3) % 7) * 64, b = ((i * 5) % 7) * 64 + 64; g.beginPath(); g.moveTo(a, 0); g.lineTo(a, b); g.lineTo(a + 64, b); g.lineTo(a + 64, 512); g.stroke(); g.fillStyle = 'rgba(64,224,255,.8)'; g.beginPath(); g.arc(a + 64, b, 4, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(255,176,96,.5)'; g.lineWidth = 3; g.beginPath(); g.arc(256, 256, 120, 0, 7); g.stroke(); g.beginPath(); g.arc(256, 256, 90, 0, 7); g.stroke();
  for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(0,0,0,' + Math.random() * 0.25 + ')'; g.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 14, 1); }
} else if (MAP === 'dunes') {
  const g = floorCanvas.getContext('2d');
  for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? '120,90,50' : '250,230,190'},0.13)`; g.lineWidth = 2 + Math.random() * 4; g.beginPath(); const y = Math.random() * 512; g.moveTo(0, y); g.bezierCurveTo(150, y + 18, 340, y - 20, 512, y + 6); g.stroke(); }
  for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(90,70,40,.12)'; g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 512, 20 + Math.random() * 40, 10 + Math.random() * 18, 0, 0, 7); g.fill(); }
} else if (MAP === 'neon') {
  const g = floorCanvas.getContext('2d'); g.strokeStyle = 'rgba(48,224,255,.30)'; g.lineWidth = 2;
  for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(512, i * 64); g.stroke(); }
  for (let i = 0; i < 14; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,48,192,.10)' : 'rgba(48,224,255,.10)'; g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 512, 18 + Math.random() * 40, 8 + Math.random() * 16, 0, 0, 7); g.fill(); }
} else if (MAP === 'glacier') {
  const g = floorCanvas.getContext('2d');
  for (let i = 0; i < 34; i++) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '120,160,200'},0.18)`; g.lineWidth = 1 + Math.random() * 3; g.beginPath(); const x = Math.random() * 512, y = Math.random() * 512; g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 220, y + (Math.random() - 0.5) * 220); g.stroke(); }
  for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 512, 22 + Math.random() * 44, 10 + Math.random() * 20, 0, 0, 7); g.fill(); }
} else if (MAP === 'tide') {
  const g = floorCanvas.getContext('2d'); g.strokeStyle = 'rgba(10,30,24,.7)'; g.lineWidth = 3;
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke(); }
  for (let i = 0; i < 40; i++) { g.fillStyle = Math.random() < 0.6 ? 'rgba(60,140,80,.16)' : 'rgba(20,90,90,.14)'; g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 512, 14 + Math.random() * 34, 8 + Math.random() * 16, Math.random() * 3, 0, 7); g.fill(); }
} else if (MAP === 'skyline') {
  const g = floorCanvas.getContext('2d'); g.strokeStyle = 'rgba(255,138,208,.28)'; g.lineWidth = 2;
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke(); }
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; for (let i = 0; i <= 16; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * 32); g.lineTo(512, i * 32); g.stroke(); }
  for (let i = 0; i < 10; i++) { g.fillStyle = 'rgba(255,200,230,.07)'; g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 512, 20 + Math.random() * 40, 10 + Math.random() * 20, 0, 0, 7); g.fill(); }
} else if (MAP === 'foundry') {
  const g = floorCanvas.getContext('2d');
  g.strokeStyle = 'rgba(10,8,8,.75)'; g.lineWidth = 3;
  for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(512, i * 64); g.stroke(); }
  g.fillStyle = 'rgba(255,110,40,.10)'; for (let i = 0; i < 12; i++) { g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 512, 18 + Math.random() * 36, 10 + Math.random() * 18, 0, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(190,150,100,.18)'; for (let i = 0; i < 8; i++) g.fillRect(Math.random() * 480, Math.random() * 480, 26, 4);
} else if (MAP === 'voidbloom') {
  const g = floorCanvas.getContext('2d');
  g.fillStyle = 'rgba(8,6,20,.5)'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 30; i++) {                       // glowing mycelium veins under the stone
    const teal = Math.random() < 0.6;
    g.strokeStyle = teal ? 'rgba(90,255,220,' + (0.25 + Math.random() * 0.35) + ')' : 'rgba(160,110,255,' + (0.22 + Math.random() * 0.3) + ')';
    g.lineWidth = 0.8 + Math.random() * 2.2;
    g.beginPath(); let x = Math.random() * 512, y = Math.random() * 512; g.moveTo(x, y);
    for (let k = 0; k < 7; k++) { x += (Math.random() - 0.5) * 95; y += (Math.random() - 0.5) * 95; g.lineTo(x, y); }
    g.stroke();
  }
  for (let i = 0; i < 34; i++) {                       // spore bloom patches
    g.fillStyle = 'rgba(120,255,210,' + (0.025 + Math.random() * 0.06) + ')';
    g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 512, 12 + Math.random() * 44, 8 + Math.random() * 26, Math.random() * 3, 0, 7); g.fill();
  }
  g.strokeStyle = 'rgba(4,4,12,.72)'; g.lineWidth = 4;  // shattered plate seams
  for (let i = 0; i < 16; i++) { const x = Math.random() * 512, y = Math.random() * 512; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 210, y + (Math.random() - 0.5) * 210); g.stroke(); }
  g.fillStyle = 'rgba(200,190,255,.16)';               // pale pebbles of alien rock
  for (let i = 0; i < 70; i++) g.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 3, 1 + Math.random() * 2);
} else {
  const g = floorCanvas.getContext('2d'), w = 512, h = 512;
  for (let i = 0; i < 26; i++) { // stains
    g.fillStyle = `rgba(20,18,16,${0.08 + Math.random() * 0.14})`;
    g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 20 + Math.random() * 70, 14 + Math.random() * 40, Math.random() * 3, 0, 7); g.fill();
  }
  g.strokeStyle = 'rgba(15,14,13,.5)'; g.lineWidth = 1.5; // cracks
  for (let i = 0; i < 14; i++) {
    g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y);
    for (let k = 0; k < 8; k++) { x += (Math.random() - 0.5) * 60; y += (Math.random() - 0.5) * 60; g.lineTo(x, y); }
    g.stroke();
  }
  g.strokeStyle = 'rgba(230,200,90,.30)'; g.lineWidth = 7; // faded paint line
  g.beginPath(); g.moveTo(0, 128); g.lineTo(w, 128); g.stroke();
  g.strokeStyle = 'rgba(220,220,220,.14)'; g.lineWidth = 5; g.strokeRect(2, 2, w - 4, h - 4);
}
const floorTex = new THREE.CanvasTexture(floorCanvas); floorTex.colorSpace = THREE.SRGBColorSpace; floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(10 * (TH.R || 30) / 30, 10 * (TH.R || 30) / 30); floorTex.anisotropy = 8;
const floorBump = new THREE.CanvasTexture(noiseCanvas(256, 256, '#808080', 0.5)); floorBump.wrapS = floorBump.wrapT = THREE.RepeatWrapping; floorBump.repeat.set(10, 10);
// concrete wall panels
const wallTex = canvasTex(512, 256, (g, w, h) => {
  g.fillStyle = '#6b6560'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 3200; i++) { g.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 240 : 10},${Math.random() * 0.06})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  g.strokeStyle = 'rgba(40,36,32,.7)'; g.lineWidth = 3;
  for (let x = 0; x <= w; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  g.beginPath(); g.moveTo(0, h - 40); g.lineTo(w, h - 40); g.stroke();
  const gr = g.createLinearGradient(0, h - 90, 0, h); gr.addColorStop(0, 'rgba(25,20,15,0)'); gr.addColorStop(1, 'rgba(25,20,15,.55)'); g.fillStyle = gr; g.fillRect(0, h - 90, w, 90);
  g.fillStyle = 'rgba(255,140,50,.85)'; g.font = 'bold 26px sans-serif'; g.fillText('SECTOR 7', 30, 60);
  g.fillStyle = 'rgba(255,140,50,.5)'; g.fillRect(30, 70, 120, 4);
}, [6, 1]);
const crateTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#8a6234'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) { g.fillStyle = `rgba(60,38,16,${Math.random() * 0.25})`; g.fillRect(0, y, w, 2); }
  g.strokeStyle = '#4f3216'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
  g.lineWidth = 5; g.beginPath(); g.moveTo(8, 8); g.lineTo(w - 8, h - 8); g.moveTo(w - 8, 8); g.lineTo(8, h - 8); g.stroke();
});
const metalTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#5d6675'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 8) { g.fillStyle = `rgba(255,255,255,${0.04 + Math.random() * 0.05})`; g.fillRect(x, 0, 3, h); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x + 5, 0, 2, h); }
  g.fillStyle = 'rgba(0,0,0,.3)'; for (const [x, y] of [[8, 8], [w - 12, 8], [8, h - 12], [w - 12, h - 12]]) g.fillRect(x, y, 4, 4);
});
const containerTex = canvasTex(256, 128, (g, w, h) => {
  g.fillStyle = '#7a3b2e'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, 0, 4, h); g.fillStyle = 'rgba(255,255,255,.09)'; g.fillRect(x + 8, 0, 3, h); }
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(40,20,10,${Math.random() * 0.3})`; g.fillRect(Math.random() * w, Math.random() * h, 3, 2); }
  g.fillStyle = 'rgba(230,230,220,.5)'; g.font = 'bold 20px sans-serif'; g.fillText('NB-02 CARGO', 60, 66);
});
const sandTex = canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = '#9a8455'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(60,45,20,${Math.random() * 0.3})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
  g.strokeStyle = 'rgba(70,55,30,.6)'; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
});

// ---------- sprite sheets (all generated) ----------
function makeSheet(cols, rows, size, drawFrame) {
  const c = document.createElement('canvas'); c.width = cols * size; c.height = rows * size;
  const g = c.getContext('2d');
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) { g.save(); g.translate(q * size, r * size); drawFrame(g, r * cols + q, size); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { tex: t, cols, rows, frames: cols * rows };
}
const flashSheet = makeSheet(4, 1, 64, (g, f, s) => {
  const cx = s / 2, arms = 5 + f;
  const gr = g.createRadialGradient(cx, cx, 2, cx, cx, s / 2);
  gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.25, 'rgba(255,205,110,.95)'); gr.addColorStop(0.6, 'rgba(255,120,30,.55)'); gr.addColorStop(1, 'rgba(255,80,0,0)');
  g.fillStyle = gr;
  g.beginPath();
  for (let i = 0; i < arms * 2; i++) { const a = (i / (arms * 2)) * 6.283 + f; const r = i % 2 ? s * 0.14 : s * (0.42 + 0.06 * Math.sin(f + i)); g.lineTo(cx + Math.cos(a) * r, cx + Math.sin(a) * r); }
  g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(cx, cx, s * 0.09, 0, 7); g.fill();
});
const boomSheet = makeSheet(4, 4, 96, (g, f, s) => {
  const cx = s / 2, k = f / 15; // 0..1
  if (k < 0.55) { // fireball grows
    const r = s * (0.12 + k * 0.75);
    const gr = g.createRadialGradient(cx, cx, 1, cx, cx, r);
    gr.addColorStop(0, 'rgba(255,255,220,1)'); gr.addColorStop(0.35, `rgba(255,${190 - k * 120},60,${1 - k * 0.4})`); gr.addColorStop(0.75, `rgba(200,60,20,${0.8 - k * 0.6})`); gr.addColorStop(1, 'rgba(120,30,10,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cx, r, 0, 7); g.fill();
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + f; g.fillStyle = `rgba(255,160,60,${0.5 - k * 0.4})`; g.beginPath(); g.arc(cx + Math.cos(a) * r * 0.8, cx + Math.sin(a) * r * 0.8, s * 0.08, 0, 7); g.fill(); }
  } else { // smoke fades
    const kk = (k - 0.55) / 0.45, r = s * (0.5 + kk * 0.42);
    const gr = g.createRadialGradient(cx, cx, 2, cx, cx, r);
    gr.addColorStop(0, `rgba(90,80,75,${0.85 * (1 - kk)})`); gr.addColorStop(0.7, `rgba(60,55,52,${0.6 * (1 - kk)})`); gr.addColorStop(1, 'rgba(50,45,42,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cx - kk * s * 0.2, r, 0, 7); g.fill();
  }
});
const puffSheet = makeSheet(2, 2, 48, (g, f, s) => {
  const cx = s / 2, k = f / 3, r = s * (0.2 + k * 0.3);
  const gr = g.createRadialGradient(cx, cx, 1, cx, cx, r);
  gr.addColorStop(0, `rgba(200,190,175,${0.7 - k * 0.5})`); gr.addColorStop(1, 'rgba(160,150,140,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cx, r, 0, 7); g.fill();
});
const dust = (() => { const n = 160, g = new THREE.BufferGeometry(), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = (Math.random() - 0.5) * 56; a[i * 3 + 1] = Math.random() * 9; a[i * 3 + 2] = (Math.random() - 0.5) * 56; } g.setAttribute('position', new THREE.BufferAttribute(a, 3)); const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: TH.dustCol || 0xffc99a, size: TH.dustSize || 0.07, transparent: true, opacity: 0.45, depthWrite: false })); scene.add(pts); return pts; })();
const sheetAnims = []; // {m, tex, sheet, fps, life, t, grow}
function playSheet(sheet, pos, scale, fps, blending, hold) {
  const tex = sheet.tex.clone(); tex.needsUpdate = true;
  tex.repeat.set(1 / sheet.cols, 1 / sheet.rows);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(scale, scale), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: blending || THREE.NormalBlending, fog: false }));
  m.position.copy(pos); scene.add(m);
  const a = { m, tex, sheet, fps, t: 0, hold }; sheetAnims.push(a); return a;
}
function stepSheets(dt) {
  for (let i = sheetAnims.length - 1; i >= 0; i--) {
    const a = sheetAnims[i]; a.t += dt;
    let f = Math.floor(a.t * a.fps);
    if (a.hold != null && f > a.hold) f = a.hold;
    if (a.hold == null && f >= a.sheet.frames) { scene.remove(a.m); a.tex.dispose(); sheetAnims.splice(i, 1); continue; }
    a.tex.offset.set((f % a.sheet.cols) / a.sheet.cols, 1 - 1 / a.sheet.rows - Math.floor(f / a.sheet.cols) / a.sheet.rows);
    a.m.quaternion.copy(camera.quaternion);
  }
}

// ---------- arena ----------
const R = TH.R || 30;
const colliders = []; const solids = [];
// v12e205: contact shadow under every grounded prop. Cheap (one blended quad), works at every
// quality level including Low, where the shadow map is switched off entirely.
const AOBLOB = new THREE.MeshBasicMaterial({ map: GLOWTEX, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.NormalBlending });
function addContact(x, z, w, d, strength) {
  if (w > 20 || d > 20) return;                       // perimeter walls: skip, the quad would be huge
  const g = new THREE.PlaneGeometry(w * 1.5, d * 1.5);
  const mat = strength === 1 ? AOBLOB : AOBLOB.clone();
  if (strength !== 1) mat.opacity = 0.5 * strength;
  const q = new THREE.Mesh(g, mat); q.rotation.x = -Math.PI / 2; q.position.set(x, 0.018, z); q.renderOrder = 2; scene.add(q);
}
function addBox(x, z, w, d, h, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, h / 2, z); m.castShadow = true; m.receiveShadow = true; scene.add(m);
  colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, h }); solids.push(m);
  if (!window.__noAO) addContact(x, z, w, d, 1);
  return m;
}
const floor = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, R * 2), new THREE.MeshStandardMaterial({ map: floorTex, bumpMap: floorBump, bumpScale: 0.6, roughness: 0.92, metalness: 0.04 }));
floor.material.color.setRGB(...TH.floorTint);
// a soft light falloff baked into the floor's own vertices: the arena reads as lit from the middle
// instead of flat, and it costs no extra draw call and no extra light on any preset.
{ const _fg = new THREE.PlaneGeometry(R * 2, R * 2, 10, 10);
  const _p = _fg.attributes.position, _c = new Float32Array(_p.count * 3);
  for (let i = 0; i < _p.count; i++) { const _d = Math.min(1, Math.hypot(_p.getX(i), _p.getY(i)) / R); const _k = 1 - 0.42 * Math.pow(_d, 1.6); _c[i * 3] = _k; _c[i * 3 + 1] = _k; _c[i * 3 + 2] = _k; }
  _fg.setAttribute('color', new THREE.BufferAttribute(_c, 3));
  floor.geometry.dispose(); floor.geometry = _fg; floor.material.vertexColors = true; floor.material.needsUpdate = true; }
// ---- planar reflections on the floor (High quality only) ----
const REFLK = { neon: 0.6, glacier: 0.42, foundry: 0.28, depot: 0.12, dunes: 0.06 }[MAP] || 0.1;
const REFL = { on: false, rt: null, cam: new THREE.PerspectiveCamera(), tm: new THREE.Matrix4(), n: 0, u: { tRefl: { value: null }, reflMat: { value: new THREE.Matrix4() }, reflK: { value: 0 } } };
floor.material.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, REFL.u);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 reflMat;\nvarying vec4 vRefl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRefl = reflMat * modelMatrix * vec4(position, 1.0);');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tRefl;\nuniform float reflK;\nvarying vec4 vRefl;').replace('#include <opaque_fragment>', 'if (reflK > 0.0) { vec2 ruv = vRefl.xy / vRefl.w + normal.xy * 0.02; vec3 rc = texture2D(tRefl, ruv).rgb; float fr = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0); outgoingLight = mix(outgoingLight, rc, reflK * (0.3 + 0.7 * fr)); }\n#include <opaque_fragment>');
};
function reflRender() {
  if (!REFL.on) return; if ((REFL.n++ & 1) && REFL.rt) return;
  const w = Math.max(64, Math.floor(innerWidth * 0.4)), h = Math.max(64, Math.floor(innerHeight * 0.4));
  if (!REFL.rt || REFL.rt.width !== w || REFL.rt.height !== h) { if (REFL.rt) REFL.rt.dispose(); REFL.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }); REFL.u.tRefl.value = REFL.rt.texture; }
  const c = camera, v = REFL.cam; camera.updateMatrixWorld();
  const cp = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld);
  if (cp.y <= 0.05) return;
  const rot = new THREE.Matrix4().extractRotation(c.matrixWorld);
  const look = new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(cp);
  v.position.set(cp.x, -cp.y, cp.z); v.up.set(0, 1, 0).applyMatrix4(rot); v.up.y *= -1;
  v.lookAt(new THREE.Vector3(look.x, -look.y, look.z)); v.fov = c.fov; v.aspect = c.aspect; v.near = c.near; v.far = 140; v.updateProjectionMatrix(); v.updateMatrixWorld();
  REFL.tm.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
  REFL.u.reflMat.value.copy(REFL.tm); REFL.u.reflK.value = REFLK;
  floor.visible = false; const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(REFL.rt); renderer.clear(); renderer.render(scene, v); renderer.setRenderTarget(null);
  renderer.shadowMap.autoUpdate = sh; floor.visible = true;
}
// ---- weather and fog banks (Med/High) ----
const WX = (() => {
  const grp = new THREE.Group(); scene.add(grp); const o = { grp, items: [], upd: null };
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const mt = new THREE.CanvasTexture(cv); const fc = new THREE.Color(TH.fog[0]);
  const bank = new THREE.Group(); grp.add(bank);
  const fogA = { depot: 0.16, dunes: 0.12, foundry: 0.2, neon: 0.2, glacier: 0.22 }[MAP] || 0.15;
  for (let i = 0; i < 26; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, color: fc.clone().lerp(new THREE.Color(0xffffff), MAP === 'glacier' ? 0.5 : 0.15), transparent: true, opacity: fogA * (0.6 + Math.random() * 0.6), depthWrite: false })); const sc = 9 + Math.random() * 9; sp.scale.set(sc, sc * 0.45, 1); sp.position.set((Math.random() - 0.5) * 70, 0.9 + Math.random() * 1.2, (Math.random() - 0.5) * 70); sp.userData.v = (Math.random() - 0.5) * 0.5; bank.add(sp); }
  o.upd = (dt) => { bank.children.forEach((sp) => { sp.position.x += sp.userData.v * dt; if (sp.position.x > 36) sp.position.x = -36; if (sp.position.x < -36) sp.position.x = 36; }); };
  if (MAP === 'neon') {
    const n = 450, a = new Float32Array(n * 6); for (let i = 0; i < n; i++) { const x = (Math.random() - 0.5) * 50, y = Math.random() * 18, z = (Math.random() - 0.5) * 50; a.set([x, y, z, x - 0.02, y + 0.7, z], i * 6); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(a, 3)); const rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x8ae8ff, transparent: true, opacity: 0.35, depthWrite: false })); rain.frustumCulled = false; grp.add(rain);
    const SN = 90, sg = new THREE.BufferGeometry(), sp0 = new Float32Array(SN * 3), sc0 = new Float32Array(SN * 3), sage = new Float32Array(SN).fill(9); sg.setAttribute('position', new THREE.BufferAttribute(sp0, 3)); sg.setAttribute('color', new THREE.BufferAttribute(sc0, 3));
    const splash = settings.quality === 'low' ? null : new THREE.Points(sg, new THREE.PointsMaterial({ size: 3, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: false })); if (splash) { splash.frustumCulled = false; grp.add(splash); }
    const u0 = o.upd; o.upd = (dt) => { u0(dt); if (splash) { for (let j = 0; j < 5; j++) { const i = (Math.random() * SN) | 0; if (sage[i] > 0.3) { sage[i] = 0; sp0[i * 3] = player.pos.x + (Math.random() - 0.5) * 28; sp0[i * 3 + 1] = 0.06; sp0[i * 3 + 2] = player.pos.z + (Math.random() - 0.5) * 28; } } for (let i = 0; i < SN; i++) { sage[i] += dt; const k = Math.max(0, 1 - sage[i] / 0.3); sc0[i * 3] = 0.3 * k; sc0[i * 3 + 1] = 0.9 * k; sc0[i * 3 + 2] = 1 * k; } sg.attributes.position.needsUpdate = true; sg.attributes.color.needsUpdate = true; } const p = geo.attributes.position.array; for (let i = 0; i < n; i++) { const k = i * 6, d = 22 * dt; p[k + 1] -= d; p[k + 4] -= d; if (p[k + 1] < 0) { p[k + 1] += 18; p[k + 4] += 18; } } geo.attributes.position.needsUpdate = true; rain.position.set(player.pos.x, 0, player.pos.z); };
  }
  if (MAP === 'foundry') {
    const n = 140, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([(Math.random() - 0.5) * 60, Math.random() * 12, (Math.random() - 0.5) * 60], i * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(a, 3)); const em = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xff8a3a, size: 0.12, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending })); em.frustumCulled = false; grp.add(em);
    const u0 = o.upd; o.upd = (dt) => { u0(dt); const p = geo.attributes.position.array; for (let i = 0; i < n; i++) { const k = i * 3; p[k + 1] += dt * (0.8 + (i % 5) * 0.3); p[k] += Math.sin(i + p[k + 1]) * dt * 0.4; if (p[k + 1] > 12) p[k + 1] = 0; } geo.attributes.position.needsUpdate = true; };
  }
  return o;
})();

floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85, metalness: 0.05 }); wallMat.color.setRGB(...TH.wallTint);
const wallH = 8;
addBox(0, -R - 1, R * 2 + 4, 2, wallH, wallMat); addBox(0, R + 1, R * 2 + 4, 2, wallH, wallMat);
addBox(-R - 1, 0, 2, R * 2, wallH, wallMat); addBox(R + 1, 0, 2, R * 2, wallH, wallMat);
// wall-top neon strips (identity), all four walls, gently pulsing
const neon = TH.neon; const neonStrips = [];
[[0, -R, R * 2, 0.18, 0], [0, R, R * 2, 0.18, 1], [-R, 0, 0.18, R * 2, 2], [R, 0, 0.18, R * 2, 3]].forEach(([x, z, w, d, i]) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), new THREE.MeshBasicMaterial({ color: neon[i % neon.length], transparent: true, opacity: 0.9 })); m.position.set(x > 0 ? x - 0.15 : x < 0 ? x + 0.15 : x, wallH - 0.4, z > 0 ? z - 0.15 : z < 0 ? z + 0.15 : z); scene.add(m); neonStrips.push(m);
});
{ const ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.0, 48), new THREE.MeshBasicMaterial({ color: neon[0], transparent: true, opacity: 0.4, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.07; scene.add(ring); neonStrips.push(ring); }
setInterval(() => { const t = performance.now() / 900, k = neonStrips.length; for (let i = 0; i < k; i++) neonStrips[i].material.opacity = 0.62 + 0.3 * (0.5 + 0.5 * Math.sin(t + i * 1.7)); }, 90);
const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.9 });
const metalMat = new THREE.MeshStandardMaterial({ map: metalTex, roughness: 0.45, metalness: 0.7 });
const contMat = new THREE.MeshStandardMaterial({ map: containerTex, roughness: 0.7, metalness: 0.35 });
const sandMat = new THREE.MeshStandardMaterial({ map: sandTex, roughness: 1 });
TH.crates.forEach(([x, z, w]) => addBox(x, z, w, w, w, crateMat));
// containers / walls
const stationMat = MAP === 'station' ? new THREE.MeshStandardMaterial({ color: 0xc8d4ea, roughness: 0.7, metalness: 0.1, emissive: 0x2a4468, emissiveIntensity: 1 }) : null;
const stationWalls = [];
TH.walls.forEach(([x, z, w, d, h]) => { const _w = addBox(x, z, w, d, h, stationMat ? (() => { const c = stationMat.clone(); c.needsUpdate = true; return c; })() : contMat); if (stationMat) stationWalls.push(_w); if (stationMat) { const t = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.12, d + 0.1), new THREE.MeshBasicMaterial({ color: (x + z) % 2 < 1 ? 0x40e0ff : 0xff4a4a })); t.position.set(x, h - 0.2, z); scene.add(t); const t2 = t.clone(); t2.position.y = 0.25; scene.add(t2); } });
if (stationMat) stationWalls.forEach((m) => { m.userData.noMerge = 1; });   // these get a fresh material later, so keep them out of the static merge
if (stationMat) [500, 2000, 5000].forEach((ms) => setTimeout(() => stationWalls.forEach((m) => { m.material = m.material.clone(); m.material.needsUpdate = true; }), ms));
// pillars
const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf2e6c8, roughness: 0.35, metalness: 0.05, emissive: 0x3a2a10, emissiveIntensity: 0.5 }), marbleBase = new THREE.MeshStandardMaterial({ color: 0xb8923c, roughness: 0.4, metalness: 0.3, emissive: 0x4a3410, emissiveIntensity: 0.6 });
TH.pillars.forEach(([x, z, h]) => { if (MAP === 'colonnade') { addBox(x, z, 1.6, 1.6, h, marbleMat); addBox(x, z, 2.3, 2.3, 0.7, marbleBase); addBox(x, z, 2.3, 2.3, 0.5, marbleBase).position.y += h - 0.5; } else addBox(x, z, 1.6, 1.6, h, metalMat); });
// ---- Neon Citadel detail ----
if (MAP === 'citadel') {
  const low = settings.quality === 'low';
  const cyan = new THREE.MeshBasicMaterial({ color: 0x40e0ff }), amber = new THREE.MeshBasicMaterial({ color: 0xffb060 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x4a5a6a, roughness: 0.6, metalness: 0.25 });
  const crystalMat = new THREE.MeshStandardMaterial({ color: 0x40e0ff, emissive: 0x20b0e0, emissiveIntensity: 1.6, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.92 });
  const beamMat = new THREE.MeshBasicMaterial({ color: 0x40e0ff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const decor = []; const add = (m) => { scene.add(m); return m; };
  TH.pillars.forEach(([x, z, h]) => {
    const base = add(new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.6, 0.7, 8), stone)); base.position.set(x, 0.35, z); base.receiveShadow = true;
    const cap = add(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.9, 0.5, 8), stone)); cap.position.set(x, h + 0.25, z);
    const ring = add(new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 1.75), cyan)); ring.position.set(x, h * 0.55, z);
    const cr = add(new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), crystalMat)); cr.position.set(x, h + 1.35, z); cr.scale.y = 1.7; decor.push(cr);
    const bm = add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.5, 18, 10, 1, true), beamMat)); bm.position.set(x, h + 10, z);
    const rs = add(new THREE.Mesh(new THREE.RingGeometry(1.7, 2.1, 32), new THREE.MeshBasicMaterial({ color: 0x40e0ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }))); rs.rotation.x = -Math.PI / 2; rs.position.set(x, 0.05, z);
  });
  if (!low) [[10, 10], [-10, 10], [-10, -10], [10, -10]].forEach(([x, z], i) => { const l = new THREE.PointLight(i % 2 ? 0xffb060 : 0x40e0ff, 28, 26, 1.6); l.position.set(x, 6.5, z); scene.add(l); });
  // dais: glowing edge trim and inner ring
  [[0, -6.05, 12.2, 0.25], [0, 6.05, 12.2, 0.25], [-6.05, 0, 0.25, 12.2], [6.05, 0, 0.25, 12.2]].forEach(([x, z, w, d]) => { const t = add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), amber)); t.position.set(x, 1.22, z); });
  const emb = add(new THREE.Mesh(new THREE.RingGeometry(2.2, 2.6, 48), new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0.8, side: THREE.DoubleSide }))); emb.rotation.x = -Math.PI / 2; emb.position.y = 1.26;
  // orbiting shards over the dais
  const shards = []; for (let i = 0; i < 7; i++) { const m = add(new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), crystalMat)); m.scale.y = 1.8; shards.push(m); }
  // perimeter: wall panels, banners, buttress columns
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x0a1a24, emissive: 0x2090b0, emissiveIntensity: 0.9, roughness: 0.4, metalness: 0.5 });
  const bannerMat = new THREE.MeshStandardMaterial({ color: 0xd06a18, emissive: 0x802c08, emissiveIntensity: 0.7, roughness: 0.9, side: THREE.DoubleSide });
  const Rr = R - 0.2;
  for (let i = -4; i <= 4; i++) {
    const p = i * ((R * 2 - 8) / 8);
    [[p, -Rr, 0], [p, Rr, Math.PI], [-Rr, p, Math.PI / 2], [Rr, p, -Math.PI / 2]].forEach(([x, z, ry], k) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.4, wallH, 1.0), stone); col.position.set(0, wallH / 2, 0.5); col.castShadow = true; g.add(col);
      const tr = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.3, 1.1), cyan); tr.position.set(0, 5.4, 0.5); g.add(tr);
      if ((i + k) % 2 === 0) { const bn = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 3.4), bannerMat); bn.position.set(0, 3.4, 1.03); g.add(bn); const em = new THREE.Mesh(new THREE.CircleGeometry(0.28, 6), amber); em.position.set(0, 3.6, 1.05); g.add(em); }
      else { const pn = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 3.4), panelMat); pn.position.set(0, 3.4, 1.03); g.add(pn); }
      scene.add(g);
    });
  }
  const t0 = performance.now(); (function anim() { const t = (performance.now() - t0) / 1000; decor.forEach((c, i) => { c.rotation.y = t * 0.8 + i; c.position.y += Math.sin(t * 2 + i) * 0.002; }); shards.forEach((m, i) => { const a = t * 0.6 + i * 6.283 / 7; m.position.set(Math.cos(a) * 3.6, 4 + Math.sin(t * 1.5 + i) * 0.4, Math.sin(a) * 3.6); m.rotation.y = t * 1.5; }); requestAnimationFrame(anim); })();
  renderer.toneMappingExposure = 1.05;
}
// ---- Void Bloom: a garden island adrift in the void. Every piece below is three.js geometry
// or a canvas drawn in code: no image assets, nothing downloaded.
if (MAP === 'voidbloom') {
  const low = settings.quality === 'low';
  const root = new THREE.Group(); scene.add(root);
  const anim = [];
  // the shared ground-fog planes are a flat grey sheet against this dark arena: tint them to the local haze
  if (FOGS) FOGS.forEach((m) => { m.material.color.setHex(0x3a2a6a); m.material.opacity = 0.13; });
  // the planet: a banded sphere drawn in code, hanging over the north wall, with its rings
  {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
    const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#160d2c'); gr.addColorStop(0.26, '#43287e'); gr.addColorStop(0.5, '#9a6ae0'); gr.addColorStop(0.74, '#cfaaff'); gr.addColorStop(1, '#20123a');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 48; i++) { g.fillStyle = 'rgba(255,255,255,' + (0.015 + Math.random() * 0.05) + ')'; g.fillRect(0, Math.random() * 256, 512, 1 + Math.random() * 6); }
    for (let i = 0; i < 18; i++) { g.fillStyle = 'rgba(14,5,32,' + (0.06 + Math.random() * 0.12) + ')'; g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 256, 26 + Math.random() * 90, 5 + Math.random() * 16, 0, 0, 7); g.fill(); }
    const pt = new THREE.CanvasTexture(cv); pt.colorSpace = THREE.SRGBColorSpace;
    const planet = new THREE.Mesh(new THREE.SphereGeometry(40, low ? 24 : 48, low ? 16 : 32), new THREE.MeshBasicMaterial({ map: pt, fog: false }));
    planet.position.set(-72, 58, -126); root.add(planet);
    for (let i = 0; i < (low ? 4 : 7); i++) {
      const r0 = 40 * (1.32 + i * 0.11), r1 = r0 + 40 * 0.07 * (0.55 + Math.random() * 0.7);
      const band = new THREE.Mesh(new THREE.RingGeometry(r0, r1, low ? 40 : 128, 1), new THREE.MeshBasicMaterial({ color: 0xd8c4ff, transparent: true, opacity: 0.07 + Math.random() * 0.2, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      band.position.copy(planet.position); band.rotation.set(-1.12, 0.34, 0.2); root.add(band);
    }
    const moon = new THREE.Mesh(new THREE.SphereGeometry(6.5, 20, 14), new THREE.MeshBasicMaterial({ color: 0xbfa8ff, fog: false }));
    moon.position.set(98, 76, -152); root.add(moon);
  }
  // broken landmasses adrift past the walls
  const isleMat = new THREE.MeshStandardMaterial({ color: 0x1b1630, roughness: 0.95, metalness: 0.05, emissive: 0x140a2a, emissiveIntensity: 0.55 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x8affe0, fog: false });
  for (let i = 0; i < (low ? 6 : 11); i++) {
    const a = i * 0.571 + 0.35, rr = 56 + Math.random() * 52, y = 5 + Math.random() * 40;
    const geo = new THREE.IcosahedronGeometry(3 + Math.random() * 6, 1);
    const pa = geo.attributes.position;
    for (let k = 0; k < pa.count; k++) {
      const x = pa.getX(k), yy = pa.getY(k), z = pa.getZ(k), f = yy > 0 ? 0.9 + Math.random() * 0.3 : 1.25 + Math.random() * 0.5;
      pa.setXYZ(k, x * f, yy * (yy > 0 ? 0.6 : 1.75), z * f);
    }
    geo.computeVertexNormals();
    const isle = new THREE.Mesh(geo, isleMat);
    isle.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr); isle.rotation.y = Math.random() * 6.283; root.add(isle);
    const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.9 + Math.random() * 0.8, 0), glowMat);
    cr.position.set(isle.position.x, y + 2.4, isle.position.z); cr.scale.y = 2.4; cr.rotation.y = Math.random() * 3; root.add(cr);
    anim.push({ m: isle, y, ph: Math.random() * 6.283, ry: 0.03 + Math.random() * 0.06 });
  }
  // bioluminescent flora: stalks with lit bulbs, swaying
  const stalkMat = new THREE.MeshStandardMaterial({ color: 0x24413c, roughness: 0.85, emissive: 0x0d3a34, emissiveIntensity: 0.6 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0x4affc0, fog: false });
  const violetMat = new THREE.MeshBasicMaterial({ color: 0xc59aff, fog: false });
  for (let i = 0; i < (low ? 10 : 22); i++) {
    const a = Math.random() * 6.283, rr = 11 + Math.random() * 27;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (Math.hypot(x, z) < 10.5) continue;
    const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = Math.random() * 6.283;
    const n = 3 + Math.floor(Math.random() * 4);
    for (let j = 0; j < n; j++) {
      const h = 1.1 + Math.random() * 2.3, lean = (Math.random() - 0.5) * 0.7, lean2 = (Math.random() - 0.5) * 0.7;
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, h, 5), stalkMat);
      st.position.set((Math.random() - 0.5) * 0.9, h / 2, (Math.random() - 0.5) * 0.9); st.rotation.set(lean2, 0, lean);
      grp.add(st);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15 + Math.random() * 0.13, 7, 5), Math.random() < 0.7 ? bulbMat : violetMat);
      bulb.position.set(st.position.x - Math.sin(lean) * h / 2, h * Math.cos(lean) * 0.97, st.position.z + Math.sin(lean2) * h / 2);
      grp.add(bulb);
    }
    if (!low) { const gs = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0x6affd0, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); gs.scale.set(2.2, 2.2, 1); gs.position.y = 1.7; grp.add(gs); }
    scene.add(grp); anim.push({ g: grp, ph: Math.random() * 6.283 });
  }
  // a crystal growing out of every crate: the supplies came from the garden, not a freight yard
  TH.crates.forEach(([x, z, w], i) => {
    const pod = new THREE.Mesh(new THREE.OctahedronGeometry(w * 0.17, 0), violetMat);
    pod.position.set(x, w + w * 0.2, z); pod.scale.y = 2.0; root.add(pod);
    anim.push({ m: pod, base: w + w * 0.2, ph: i * 1.3, spin: 0.35 });
  });
  // crystal crowns on the spires, with light shafts
  TH.pillars.forEach(([x, z, h], i) => {
    const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0), glowMat);
    cr.position.set(x, h + 1.6, z); cr.scale.y = 2.6; root.add(cr);
    anim.push({ m: cr, base: h + 1.6, ph: i * 1.7, spin: 0.5 });
    const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.42, 16, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0x7affe0, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    bm.position.set(x, h + 9, z); root.add(bm);
  });
  // glowing rims on the terraces
  [[6.3, 6.9, 3.05, 0x8affe0, 0.5], [11.7, 12.4, 2.05, 0xb07aff, 0.45], [17.6, 18.4, 1.05, 0x8affe0, 0.4]].forEach(([r0, r1, y, col, op]) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 64), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = y; root.add(ring);
  });
  // a violet inlay ring on every terrace top (thin, so it reads as a line of light, not a sheet)
  (TH.plats || []).forEach(([x, z, w, d, h]) => {
    const rr = Math.min(w, d) * 0.36;
    const m = new THREE.Mesh(new THREE.RingGeometry(rr * 0.9, rr, 48), new THREE.MeshBasicMaterial({ color: 0xb08aff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, h + 0.03, z); root.add(m);
  });
  // the bloom itself: a giant alien flower on the top terrace, opening and closing
  {
    const petalMat = new THREE.MeshStandardMaterial({ color: 0x3a1a5e, emissive: 0x8a4aff, emissiveIntensity: 0.95, roughness: 0.45, metalness: 0.2, side: THREE.DoubleSide });
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xd8b0ff, fog: false });
    const flower = new THREE.Group(); flower.position.set(0, 3.05, 0); root.add(flower);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 2.2, 8), stalkMat); stem.position.y = 1.1; flower.add(stem);
    const petalGeo = (() => {
      const g = new THREE.PlaneGeometry(1.1, 2.6, 3, 6), pa = g.attributes.position;
      for (let i = 0; i < pa.count; i++) {
        const x = pa.getX(i), y = pa.getY(i), tt = (y + 1.3) / 2.6;
        pa.setX(i, x * (0.35 + Math.sin(tt * Math.PI) * 0.95));
        pa.setZ(i, Math.sin(tt * Math.PI * 0.9) * 0.55 - tt * tt * 0.5);
      }
      g.computeVertexNormals(); return g;
    })();
    const petals = [];
    for (let i = 0; i < 8; i++) {
      const piv = new THREE.Group(); piv.position.y = 2.05; piv.rotation.y = i * Math.PI / 4; flower.add(piv);
      const pt = new THREE.Mesh(petalGeo, petalMat); pt.position.set(0, 1.25, 0.16); piv.add(pt);
      petals.push({ piv, pt, i });
    }
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), coreMat); core.position.y = 2.15; flower.add(core);
    const cg = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xc59aff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); cg.scale.set(4.5, 4.5, 1); cg.position.y = 2.15; flower.add(cg);
    const cl = new THREE.PointLight(0xb07aff, 26, 24, 1.7); cl.position.y = 2.4; flower.add(cl);
    const pn = 70, pp = new Float32Array(pn * 3);
    for (let i = 0; i < pn; i++) { const a = Math.random() * 6.283, rr = 0.6 + Math.random() * 2.6, yy = 2.2 + Math.random() * 2.6; pp.set([Math.cos(a) * rr, yy, Math.sin(a) * rr], i * 3); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
    const pollen = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xd8b0ff, size: 0.1, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending })); pollen.frustumCulled = false; flower.add(pollen);
    anim.push({ petals, core, pollen: pg });
  }
  // motes rising off the garden
  {
    const n = low ? 90 : 220, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) pos.set([(Math.random() - 0.5) * 80, Math.random() * 16, (Math.random() - 0.5) * 80], i * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const motes = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x8affd8, size: 0.11, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
    motes.frustumCulled = false; scene.add(motes);
    anim.push({ p: geo });
  }
  const t0 = performance.now();
  (function tick() {
    const t = (performance.now() - t0) / 1000;
    for (let i = 0; i < anim.length; i++) {
      const a = anim[i];
      if (a.petals) {
        const k = 0.32 + 0.42 * (0.5 + 0.5 * Math.sin(t * 0.55));
        for (let j = 0; j < a.petals.length; j++) { const pt = a.petals[j]; pt.piv.rotation.x = -k; pt.pt.rotation.z = Math.sin(t * 0.9 + pt.i) * 0.05; }
        a.core.rotation.y = t * 0.5; a.core.scale.setScalar(1 + Math.sin(t * 1.6) * 0.06);
        const pa = a.pollen.attributes.position.array;
        for (let j = 0; j < pa.length; j += 3) { const ang = t * 0.25 + j; const rr = Math.hypot(pa[j], pa[j + 2]); pa[j] = Math.cos(ang) * rr; pa[j + 2] = Math.sin(ang) * rr; pa[j + 1] += 0.004; if (pa[j + 1] > 5.2) pa[j + 1] = 2.2; }
        a.pollen.attributes.position.needsUpdate = true;
      } else if (a.g) a.g.rotation.z = Math.sin(t * 0.8 + a.ph) * 0.05;
      else if (a.base != null) { a.m.position.y = a.base + Math.sin(t * 1.2 + a.ph) * 0.25; a.m.rotation.y = t * a.spin; }
      else if (a.m) { a.m.position.y = a.y + Math.sin(t * 0.4 + a.ph) * 0.9; a.m.rotation.y += a.ry * 0.016; }
      else if (a.p) { const pa = a.p.attributes.position.array; for (let k = 0; k < pa.length; k += 3) { pa[k + 1] += 0.006; if (pa[k + 1] > 16) pa[k + 1] = 0; } a.p.attributes.position.needsUpdate = true; }
    }
    requestAnimationFrame(tick);
  })();
}

// ---- Foundry: the blast furnace and its molten pour, the hall's own light ----
// All of it stands outside the north wall and none of it is added to colliders, so the map
// plays exactly as it did.
if (MAP === 'foundry') {
  const low = settings.quality === 'low';
  const fg = new THREE.Group(); scene.add(fg);
  const iron = new THREE.MeshBasicMaterial({ color: 0x17120f });
  const ironLt = new THREE.MeshBasicMaterial({ color: 0x2b211b });
  const put = (w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || iron); m.position.set(x, y, z); fg.add(m); return m; };
  const X0 = -2, Z0 = -(R + 4);
  for (let i = 0; i < 8; i++) {
    const w = 10.5 - i * 0.62;
    put(w, 3.6, w, X0, 3.6 + i * 3.6, Z0, i % 2 ? iron : ironLt);
  }
  put(19, 9, 14, X0 - 1, 4.5, Z0 + 4, ironLt);
  put(12, 4, 10, X0 + 11, 2, Z0 + 5, iron);
  const pour = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 11, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  pour.position.set(X0 + 3.2, 15.0, Z0 + 6.6); pour.rotation.z = 0.06; fg.add(pour);
  const ladle = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.0, 2.4, 12), new THREE.MeshBasicMaterial({ color: 0xff7a20, fog: false }));
  ladle.position.set(X0 + 4.2, 8.0, Z0 + 7.0); fg.add(ladle);
  const mouth = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xffd08a, transparent: true, opacity: 0.95, depthWrite: false, fog: false }));
  mouth.scale.set(8, 8, 1); mouth.position.set(X0 + 3.2, 20.6, Z0 + 1.6); fg.add(mouth);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xff7a28, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  halo.scale.set(26, 26, 1); halo.position.set(X0 + 3, 18, Z0 + 4); fg.add(halo);
  const pool = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xff6a20, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  pool.scale.set(26, 26, 1); pool.position.set(X0 + 3, 0.4, Z0 + 18); fg.add(pool);
  const embers = [];
  for (let i = 0; i < (low ? 6 : 12); i++) {
    const e = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xffa040, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    e.scale.set(0.7, 0.7, 1); e.position.set(X0, 18, Z0); fg.add(e); embers.push(e);
  }
  const t0 = performance.now();
  (function tick() {
    const t = (performance.now() - t0) / 1000;
    mouth.material.opacity = 0.88 + 0.10 * Math.sin(t * 4.1);
    halo.material.opacity = 0.46 + 0.06 * Math.sin(t * 2.3);
    pour.scale.x = pour.scale.z = 1 + 0.10 * Math.sin(t * 9.0);
    for (let i = 0; i < embers.length; i++) {
      const q = (t * (0.30 + i * 0.025) + i * 0.41) % 1;
      embers[i].position.set(X0 + 3.2 + Math.sin(t * 1.9 + i) * (1.2 + q * 3.6), 21.6 + q * 13, Z0 + 3 + Math.cos(t * 1.4 + i) * (1.2 + q * 2.4));
      embers[i].material.opacity = 0.8 * (1 - q);
    }
    requestAnimationFrame(tick);
  })();
}

// ---- Dust Bowl: the buried colossus, and the fire on its crown that lights the sand ----
// Every piece stands outside the north-west wall and none of it is added to colliders, so the
// map plays exactly as it did: same ground, same cover, same spawns.
if (MAP === 'dunes') {
  const low = settings.quality === 'low';
  const mon = new THREE.Group(); scene.add(mon);
  const stone = new THREE.MeshBasicMaterial({ color: 0x6b4f2e });
  const stoneDk = new THREE.MeshBasicMaterial({ color: 0x46341d });
  const put = (w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || stone); m.position.set(x, y, z); mon.add(m); return m; };
  const X0 = -15, Z0 = -(R + 6);
  // skull: jaw block half-buried in the sand, then the upper skull and the headdress
  put(13.0, 6.0, 10.0, X0, 4.0, Z0);
  put(12.0, 5.2, 9.4, X0, 9.6, Z0 - 0.4);
  put(14.6, 2.2, 11.4, X0, 13.2, Z0, stoneDk);
  put(15.6, 1.4, 12.4, X0, 15.0, Z0, stone);
  put(3.2, 2.6, 2.2, X0, 8.6, Z0 + 5.2, stoneDk);
  [-3.4, 3.4].forEach((dx) => put(3.0, 1.4, 1.2, X0 + dx, 10.6, Z0 + 5.0, stoneDk));
  [-3.2, 3.2].forEach((dx) => put(3.4, 2.4, 0.6, X0 + dx, 9.0, Z0 + 4.8, new THREE.MeshBasicMaterial({ color: 0x1a1410 })));
  [-7.2, 7.2].forEach((dx) => put(2.2, 4.4, 4.0, X0 + dx, 8.0, Z0, stoneDk));
  // a broken forearm rising out of the sand to the east of the head
  put(3.2, 11.0, 3.2, X0 - 13, 5.5, Z0 + 4, stoneDk);
  put(2.8, 5.4, 2.8, X0 - 13, 12.8, Z0 + 5.6, stone);
  // brazier on the crown, with the fire that lights this arena
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 1.7, 1.3, 12), stoneDk); bowl.position.set(X0, 16.2, Z0); mon.add(bowl);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(1.3, 3.4, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffa63a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  flame.position.set(X0, 18.9, Z0); mon.add(flame);
  const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xffe0a0, transparent: true, opacity: 0.95, depthWrite: false, fog: false }));
  core.scale.set(4.6, 6.4, 1); core.position.set(X0, 18.7, Z0); mon.add(core);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xffb040, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  halo.scale.set(12, 12, 1); halo.position.set(X0, 18.4, Z0); mon.add(halo);
  const wash = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xff9a40, transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  wash.scale.set(26, 26, 1); wash.position.set(X0, 17.5, Z0 + 2); mon.add(wash);
  const pool = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xffc070, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  pool.scale.set(16, 16, 1); pool.position.set(X0 + 2, 0.4, Z0 + 18); mon.add(pool);
  // a dark smoke plume, so the fire reads against a bright desert sky
  const smoke = [];
  for (let i = 0; i < (low ? 5 : 9); i++) {
    const sm = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0x2e2620, transparent: true, opacity: 0.42, depthWrite: false, fog: false }));
    sm.scale.set(6, 6, 1); sm.position.set(X0, 19, Z0); mon.add(sm); smoke.push(sm);
  }
  // embers lifting off the fire
  const embers = [];
  for (let i = 0; i < (low ? 5 : 10); i++) {
    const e = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xffb050, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    e.scale.set(0.7, 0.7, 1); e.position.set(X0, 18, Z0); mon.add(e); embers.push(e);
  }
  const t0 = performance.now();
  (function tick() {
    const t = (performance.now() - t0) / 1000;
    flame.scale.y = 1 + 0.12 * Math.sin(t * 6.1) + 0.06 * Math.sin(t * 11.3);
    flame.scale.x = flame.scale.z = 1 + 0.08 * Math.sin(t * 7.7);
    halo.material.opacity = 0.85 + 0.12 * Math.sin(t * 5.3);
    core.material.opacity = 0.9 + 0.08 * Math.sin(t * 8.3);
    core.scale.y = 6.2 + 0.7 * Math.sin(t * 6.7);
    wash.material.opacity = 0.09 + 0.02 * Math.sin(t * 3.1);
    for (let i = 0; i < smoke.length; i++) {
      const q = (t * 0.13 + i / smoke.length) % 1;
      smoke[i].position.set(X0 + 2.4 + q * 9 + Math.sin(t * 0.6 + i) * 1.6, 19.5 + q * 26, Z0 + Math.cos(t * 0.5 + i) * 2.0);
      smoke[i].material.opacity = 0.40 * Math.sin(q * Math.PI);
      const sc = 5 + q * 13; smoke[i].scale.set(sc, sc, 1);
    }
    for (let i = 0; i < embers.length; i++) {
      const p = (t * (0.35 + i * 0.03) + i * 0.37) % 1;
      embers[i].position.set(X0 + Math.sin(t * 1.7 + i) * (1.4 + p * 3.4), 18.0 + p * 11, Z0 + Math.cos(t * 1.3 + i) * (1.2 + p * 2.8));
      embers[i].material.opacity = 0.75 * (1 - p);
    }
    requestAnimationFrame(tick);
  })();
}

// ---- Depot: the yard's own landmark, a gantry crane working over the north wall ----
// Nothing here touches the layout: every piece stands outside the perimeter or hangs above the
// wall line, and none of it is added to colliders, so the map plays exactly as it did.
if (MAP === 'depot') {
  const low = settings.quality === 'low';
  const rig = new THREE.Group(); scene.add(rig);
  const steel = new THREE.MeshBasicMaterial({ color: 0x6a5a48 });
  const dark = new THREE.MeshBasicMaterial({ color: 0x241f1a });
  const put = (w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || steel); m.position.set(x, y, z); rig.add(m); return m; };
  const Z0 = -(R + 7), H = 19;
  // two lattice legs behind the north wall
  [-10.5, 10.5].forEach((x) => {
    [-2.4, 2.4].forEach((dz) => put(0.55, H, 0.55, x, H / 2, Z0 + dz));
    for (let y = 2.4; y < H - 1; y += 3.2) { put(0.3, 0.3, 5.2, x, y, Z0); put(2.6, 0.24, 0.24, x, y + 1.4, Z0 - 2.4); put(2.6, 0.24, 0.24, x, y + 1.4, Z0 + 2.4); }
  });
  // cross girder, then the jib reaching out over the yard
  put(24, 1.2, 1.5, 0, H, Z0);
  put(1.5, 1.2, 22, 0, H, Z0 + 11);
  put(1.3, 1.0, 1.3, 0, H - 1.3, Z0 + 15, dark);                 // trolley
  // the load: a container on a cable, swinging a little
  const swing = new THREE.Group(); swing.position.set(0, H - 1.8, Z0 + 15); rig.add(swing);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 5.6, 5), dark); cable.position.y = -2.8; swing.add(cable);
  const load = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 6.2), new THREE.MeshBasicMaterial({ color: 0x7a4022 }));
  load.position.y = -6.4; swing.add(load);
  // warning beacons on the girder
  const beacons = [];
  [-11, 11].forEach((x) => { const b = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3a20, fog: false })); b.position.set(x, H + 0.9, Z0); rig.add(b); beacons.push(b); });
  // work floods on the jib, throwing warm light into the yard
  const beams = [];
  [-4.5, 4.5].forEach((x, i) => {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xffc890, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    glow.scale.set(2.8, 2.8, 1); glow.position.set(x, H - 0.4, Z0 + 18); rig.add(glow);
    const pool = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xffb878, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    pool.scale.set(13, 13, 1); pool.position.set(x * 1.5, 0.35, Z0 + 30); rig.add(pool);
    if (!low) {
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 3.4, 19, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb878, transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      cone.position.set(x * 1.15, H - 9.0, Z0 + 21.5); cone.rotation.x = -0.20; rig.add(cone); beams.push(cone);
    }
  });
  // stacked containers beyond the south wall, so the yard reads as part of a bigger site
  [[-14, 40, 3.2], [12, 44, 2.6], [26, 38, 2.2], [-30, 46, 2.8]].forEach(([x, z, h], i) => {
    for (let k = 0; k < 2 + (i % 2); k++) put(7, 2.6, 2.6, x, h + k * 2.7, z, new THREE.MeshBasicMaterial({ color: [0x2e475a, 0x5e2f22, 0x3a3a42][(i + k) % 3] }));
  });
  const t0 = performance.now();
  (function tick() {
    const t = (performance.now() - t0) / 1000;
    swing.rotation.z = Math.sin(t * 0.55) * 0.05;
    swing.rotation.x = Math.cos(t * 0.4) * 0.03;
    const blink = 0.35 + 0.65 * Math.max(0, Math.sin(t * 2.2));
    for (let i = 0; i < beacons.length; i++) beacons[i].material.opacity = blink;
    for (let i = 0; i < beams.length; i++) beams[i].material.opacity = 0.04 + 0.012 * Math.sin(t * 1.3 + i);
    requestAnimationFrame(tick);
  })();
}

// ---- Neon District: the district's own sign tower, burning over the north wall ----
// Every piece stands beyond the perimeter or above the wall line and none of it is added to
// colliders, so the plaza plays exactly as it did: same cover, same avenues, same spawns.
if (MAP === 'neon') {
  const low = settings.quality === 'low';
  const rig = new THREE.Group(); scene.add(rig);
  const frame = new THREE.MeshBasicMaterial({ color: 0x1d1832, fog: false });
  const dark = new THREE.MeshBasicMaterial({ color: 0x0e0b1a, fog: false });
  const cyanM = new THREE.MeshBasicMaterial({ color: 0x30e0ff, fog: false });
  const magM = new THREE.MeshBasicMaterial({ color: 0xff30c0, fog: false });
  const put = (w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || frame); m.position.set(x, y, z); rig.add(m); return m; };
  const X0 = 0, Z0 = -(R + 9), H = 34;
  // shaft, crown, and the two vertical blades that flank the screens
  put(9.5, H, 3.4, X0, H / 2, Z0);
  put(12.2, 1.5, 4.8, X0, H + 0.75, Z0, dark);
  put(6.2, 4.2, 2.4, X0, H + 3.5, Z0, frame);
  put(0.45, H - 6, 0.45, X0 - 5.05, (H - 6) / 2 + 3, Z0 + 1.95, cyanM);
  put(0.45, H - 6, 0.45, X0 + 5.05, (H - 6) / 2 + 3, Z0 + 1.95, magM);
  // three holo screens: blocks of glyphs on a canvas, scrolled and flickered in the tick
  const screenTex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#0a0718'; g.fillRect(0, 0, 128, 256);
    for (let row = 0; row < 17; row++) for (let col = 0; col < 6; col++) {
      if (Math.random() < 0.42) continue;
      g.fillStyle = Math.random() < 0.5 ? 'rgba(48,224,255,.9)' : 'rgba(255,48,192,.9)';
      g.fillRect(5 + col * 20 + Math.random() * 5, 4 + row * 15, 9 + Math.random() * 13, 6 + Math.random() * 5);
    }
    g.strokeStyle = 'rgba(180,240,255,.12)'; g.lineWidth = 1;
    for (let y = 0; y < 256; y += 4) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(128, y + 0.5); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; return t;
  })();
  const screens = [];
  [[26.0, 7.6, 7.0], [15.5, 7.6, 6.0], [6.5, 7.6, 4.6]].forEach(([y, w, h]) => {
    const tex = screenTex.clone(); tex.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.92, fog: false }));
    m.position.set(X0, y, Z0 + 1.98); rig.add(m); screens.push(m);
    put(w + 0.8, 0.26, 0.5, X0, y + h / 2 + 0.1, Z0 + 1.7, dark);
    put(w + 0.8, 0.26, 0.5, X0, y - h / 2 - 0.1, Z0 + 1.7, dark);
  });
  // the sign's light, carried with glow, cones and wet-floor smears instead of a spot light
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xff4ecb, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  halo.scale.set(26, 30, 1); halo.position.set(X0, 18, Z0 + 4); rig.add(halo);
  const cyanGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0x60ecff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  cyanGlow.scale.set(9, 16, 1); cyanGlow.position.set(X0 - 5.2, 24, Z0 + 3); rig.add(cyanGlow);
  const pools = [];
  [[-3.0, 0xff3fc4, 22, 0.16], [4.5, 0x30e0ff, 17, 0.11]].forEach(([x, col, sc, op]) => {
    const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    p.scale.set(sc, sc, 1); p.position.set(x, 0.45, Z0 + 20); rig.add(p); pools.push(p);
    if (!low) {
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 4.2, 26, 12, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.03, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      cone.position.set(x * 1.6, 12.5, Z0 + 12); cone.rotation.x = -0.18; rig.add(cone);
    }
  });
  const smears = [];
  [[-3.4, 0xff3fc4, 0.10], [4.0, 0x30e0ff, 0.07]].forEach(([x, col, op]) => {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 30), new THREE.MeshBasicMaterial({ map: GLOWTEX, color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    s.rotation.x = -Math.PI / 2; s.position.set(x, 0.1, Z0 + 22); rig.add(s); smears.push(s);
  });
  // aircraft beacons on the crown
  const beacons = [];
  [[-5.6, 0xff3a3a], [5.6, 0x8affff]].forEach(([x, col]) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, fog: false }));
    b.position.set(X0 + x, H + 1.9, Z0); rig.add(b); beacons.push(b);
  });
  // the district behind it: dark towers with lit windows, so the wall reads as a skyline edge
  const winTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#000000'; g.fillRect(0, 0, 64, 128);
    for (let y = 6; y < 124; y += 7) for (let x = 5; x < 60; x += 8) {
      if (Math.random() < 0.55) continue;
      g.fillStyle = Math.random() < 0.5 ? 'rgba(120,235,255,.9)' : 'rgba(255,120,220,.85)';
      g.fillRect(x, y, 4, 3);
    }
    return new THREE.CanvasTexture(c);
  })();
  const towers = low ? 8 : 14;
  for (let i = 0; i < towers; i++) {
    const t = towers > 1 ? i / (towers - 1) : 0.5;
    const x = -74 + t * 148 + (Math.random() - 0.5) * 9;
    const h = 13 + Math.random() * 22;
    const w = 5 + Math.random() * 9;
    const z = Z0 - 28 - Math.random() * 48;
    const mat = new THREE.MeshBasicMaterial({ map: winTex.clone(), color: 0x6f74a8, fog: false });
    mat.map.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat);
    m.position.set(x, h / 2, z); rig.add(m);
  }
  const t0 = performance.now();
  (function tick() {
    const t = (performance.now() - t0) / 1000;
    for (let i = 0; i < screens.length; i++) {
      const m = screens[i];
      m.material.map.offset.y = (t * (0.03 + i * 0.012)) % 1;
      const flick = 0.93 + 0.07 * Math.sin(t * (3.1 + i) + i) + (Math.random() < 0.005 ? -0.3 : 0);
      m.material.opacity = Math.max(0.25, Math.min(1, flick));
    }
    halo.material.opacity = 0.19 + 0.03 * Math.sin(t * 1.7);
    cyanGlow.material.opacity = 0.28 + 0.05 * Math.sin(t * 2.3 + 1);
    for (let i = 0; i < pools.length; i++) pools[i].material.opacity = (i ? 0.09 : 0.14) + 0.025 * Math.sin(t * 1.9 + i * 2.1);
    for (let i = 0; i < smears.length; i++) smears[i].material.opacity = (i ? 0.055 : 0.085) + 0.02 * Math.sin(t * 2.6 + i * 1.4);
    beacons[0].material.opacity = 0.2 + 0.8 * Math.max(0, Math.sin(t * 2.6));
    beacons[1].material.opacity = 0.2 + 0.8 * Math.max(0, Math.sin(t * 2.6 + Math.PI));
    requestAnimationFrame(tick);
  })();
}

// ---- Glacier: the ice wall the field sits at the foot of, with its cave mouth lit ----
// Every piece stands beyond the north wall and none of it is added to colliders, so the ice
// field plays exactly as it did: same drifts, same cover, same long sight lines.
if (MAP === 'glacier') {
  const low = settings.quality === 'low';
  const rig = new THREE.Group(); scene.add(rig);
  const iceHi = new THREE.MeshBasicMaterial({ color: 0x8fb6d2, fog: false });
  const iceMid = new THREE.MeshBasicMaterial({ color: 0x53788f, fog: false });
  const iceDk = new THREE.MeshBasicMaterial({ color: 0x2f5068, fog: false });
  const put = (w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || iceMid); m.position.set(x, y, z); rig.add(m); return m; };
  const Z0 = -(R + 8);
  // the wall itself: stepped columns of ice, tallest at the middle, each with a lit cap
  const cols = low ? 8 : 13;
  for (let i = 0; i < cols; i++) {
    const t = cols > 1 ? i / (cols - 1) : 0.5;
    const x = -38 + t * 76 + (Math.random() - 0.5) * 2.6;
    const peak = 9 + 21 * Math.sin(Math.PI * (0.12 + t * 0.76)) + Math.random() * 4;
    const tilt = (Math.random() - 0.5) * 0.14, zj = (Math.random() - 0.5) * 3.4;
    const a = put(7.4, peak, 9.5, x, peak / 2, Z0 - 3.5 + zj, iceMid); a.rotation.y = tilt; a.rotation.z = tilt * 0.4;
    const b = put(5.8, peak * 0.5, 5.5, x + (Math.random() - 0.5) * 2.2, peak * 0.76, Z0 + 2.0 + zj, iceHi); b.rotation.y = tilt * 1.4; b.rotation.z = tilt * 0.6;
    const c = put(4.2, peak * 0.22, 3.6, x + (Math.random() - 0.5) * 3.0, peak * 0.98, Z0 + 3.0 + zj, iceDk); c.rotation.y = tilt * 2.0;
  }
  // the cave mouth: a dark recess in the foot of the wall, with the cold light inside it
  const mouth = put(11.0, 9.4, 3.0, 0, 4.7, Z0 + 4.0, new THREE.MeshBasicMaterial({ color: 0x14283a, fog: false }));
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 7.4), new THREE.MeshBasicMaterial({ color: 0x8fe6ff, transparent: true, opacity: 0.30, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  inner.position.set(0, 4.4, Z0 + 5.6); rig.add(inner);
  const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xd8f6ff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  core.scale.set(9, 10, 1); core.position.set(0, 4.6, Z0 + 6.2); rig.add(core);
  const spill = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xaee8ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  spill.scale.set(30, 30, 1); spill.position.set(0, 1.0, Z0 + 12); rig.add(spill);
  if (!low) {
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 7.5, 30, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xaee8ff, transparent: true, opacity: 0.035, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    fan.position.set(0, 4.0, Z0 + 20); fan.rotation.x = -1.30; rig.add(fan);
  }
  // icicles along the lip of the wall
  const icicles = [];
  const iceMat = new THREE.MeshBasicMaterial({ color: 0xeaf8ff, transparent: true, opacity: 0.85, fog: false });
  for (let i = 0; i < (low ? 8 : 16); i++) {
    const t = i / (low ? 7 : 15);
    const x = -34 + t * 68 + (Math.random() - 0.5) * 2;
    const h = 1.6 + Math.random() * 3.4;
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.42 + Math.random() * 0.3, h, 6), iceMat);
    c.rotation.x = Math.PI; c.position.set(x, 8.6 - h / 2 + Math.random() * 1.2, Z0 + 4.6); rig.add(c); icicles.push(c);
  }
  // sun glitter on the ice face
  const glitter = [];
  for (let i = 0; i < (low ? 6 : 14); i++) {
    const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xeaffff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    g.scale.set(1.4, 1.4, 1);
    g.position.set((Math.random() - 0.5) * 60, 6 + Math.random() * 22, Z0 + 3 + Math.random() * 3);
    rig.add(g); glitter.push(g);
  }
  // snow blowing off the ridge, so the wall reads as wind-carved and alive
  const drift = [];
  for (let i = 0; i < (low ? 6 : 12); i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false, fog: false }));
    s.scale.set(7 + Math.random() * 7, 2.6, 1);
    s.position.set((Math.random() - 0.5) * 50, 20 + Math.random() * 6, Z0 + 2);
    s.userData.v = 1.4 + Math.random() * 1.6; s.userData.y = s.position.y;
    rig.add(s); drift.push(s);
  }
  const t0 = performance.now();
  (function tick() {
    const t = (performance.now() - t0) / 1000;
    core.material.opacity = 0.30 + 0.05 * Math.sin(t * 1.9);
    inner.material.opacity = 0.26 + 0.05 * Math.sin(t * 2.7 + 1);
    spill.material.opacity = 0.10 + 0.02 * Math.sin(t * 1.3 + 2);
    for (let i = 0; i < glitter.length; i++) {
      glitter[i].material.opacity = 0.12 + 0.30 * Math.pow(0.5 + 0.5 * Math.sin(t * (1.6 + i * 0.37) + i * 2.1), 6);
    }
    for (let i = 0; i < drift.length; i++) {
      const s = drift[i];
      s.position.x += s.userData.v * 0.016;
      if (s.position.x > 34) s.position.x = -34;
      s.position.y = s.userData.y + Math.sin(t * 0.7 + i) * 0.8;
      s.material.opacity = 0.10 + 0.10 * (0.5 + 0.5 * Math.sin(t * 0.9 + i * 1.7));
    }
    requestAnimationFrame(tick);
  })();
}

// ---- Beacon Point: the lighthouse that sweeps this coast, and the rocks it stands on ----
// The tower, the beam and the spray all stand beyond the north wall and none of it is added to
// colliders, so the field plays exactly as its layout data says.
const BEAMLIGHT = { at: 0, on: false, patch: null };
if (MAP === 'beacon') {
  const low = settings.quality === 'low';
  const rig = new THREE.Group(); scene.add(rig);
  const rock = new THREE.MeshBasicMaterial({ color: 0x1b2634, fog: false });
  const rockDk = new THREE.MeshBasicMaterial({ color: 0x111a24, fog: false });
  const paint = new THREE.MeshBasicMaterial({ color: 0x9fb4c6, fog: false });
  const paintDk = new THREE.MeshBasicMaterial({ color: 0x8f3a3a, fog: false });
  const glass = new THREE.MeshBasicMaterial({ color: 0xfff0c0, fog: false });
  const X0 = -13, Z0 = -(R + 11);
  // the rock the light stands on, and two broken stacks beside it
  const base = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 9.5, 6, 9), rock);
  base.position.set(X0, 3, Z0); rig.add(base);
  [[-11, -2, 4.4], [10, 2, 3.6], [3, -6, 5.2]].forEach(([dx, dz, h]) => {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.5, h * 0.8, h * 2.2, 7), rockDk);
    r.position.set(X0 + dx, h, Z0 + dz); rig.add(r);
  });
  // the tower: tapered shaft, three painted bands, gallery, lantern room
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 3.6, 30, 14), paint);
  shaft.position.set(X0, 21, Z0); rig.add(shaft);
  [12.5, 19.0, 25.5].forEach((y, i) => {
    const r = 3.6 - (y - 6) * 0.043;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.06, r + 0.09, 2.6, 14), i % 2 ? paint : paintDk);
    band.position.set(X0, y, Z0); rig.add(band);
  });
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.7, 14), rockDk);
  gallery.position.set(X0, 36.4, Z0); rig.add(gallery);
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.25, 0.16, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0x9ab8cc, transparent: true, opacity: 0.55, side: THREE.DoubleSide, fog: false }));
  rail.position.set(X0, 37.3, Z0); rig.add(rail);
  const room = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.1, 3.0, 12), glass);
  room.position.set(X0, 38.3, Z0); rig.add(room);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.5, 1.8, 12), paintDk);
  cap.position.set(X0, 40.7, Z0); rig.add(cap);
  // the lamp, its halo, and the two beams that sweep the coast
  const lampGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xfff2c8, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  lampGlow.scale.set(5.5, 5.5, 1); lampGlow.position.set(X0, 38.3, Z0); rig.add(lampGlow);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xbfe8ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  halo.scale.set(18, 18, 1); halo.position.set(X0, 38.3, Z0); rig.add(halo);
  const beamRig = new THREE.Group(); beamRig.position.set(X0, 38.3, Z0); rig.add(beamRig);
  const beams = [];
  [0, Math.PI].forEach((spin) => {
    const g = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const d = 5 + i * 8;                                  // distance out from the lamp
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xd6f0ff, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      sp.scale.set(5 + i * 3.2, 3.4 + i * 1.5, 1);
      sp.position.set(Math.cos(spin) * d, 0, -Math.sin(spin) * d);
      sp.userData.o = 0.17 - i * 0.021;                     // fades with distance
      g.add(sp);
    }
    beamRig.add(g); beams.push(g);
  });
  // the beam lands somewhere on the water: a lit patch that travels with it
  const patch = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xd8f4ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  patch.scale.set(26, 16, 1); rig.add(patch); BEAMLIGHT.patch = patch;
  BEAMLIGHT.x = X0; BEAMLIGHT.z = Z0;
  // the sweep drawn on the ground: a long lit wedge under each beam
  [0, Math.PI].forEach((spin) => {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(9, 56), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.055, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    w.rotation.x = -Math.PI / 2; w.rotation.z = -spin;
    w.position.set(X0 + Math.cos(spin) * 28, 0.07, Z0 - Math.sin(spin) * 28);
    rig.add(w);
    BEAMLIGHT.wedges = BEAMLIGHT.wedges || [];
    BEAMLIGHT.wedges.push(w);
  });
  // sea mist rolling across the rocks
  const mist = [];
  for (let i = 0; i < (low ? 6 : 12); i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xbcd8ee, transparent: true, opacity: 0.16, depthWrite: false, fog: false }));
    m.scale.set(16 + Math.random() * 14, 5 + Math.random() * 3, 1);
    m.position.set(X0 - 24 + Math.random() * 48, 2 + Math.random() * 4, Z0 + 6 + Math.random() * 10);
    m.userData.v = 0.5 + Math.random() * 0.9;
    rig.add(m); mist.push(m);
  }
  const t0 = performance.now();
  (function tick() {
    const t = (performance.now() - t0) / 1000;
    const a = t * 0.42;                                   // one full sweep every 15 s
    beamRig.rotation.y = a; BEAMLIGHT.a = a;
    lampGlow.material.opacity = 0.55 + 0.06 * Math.sin(t * 2.2);
    halo.material.opacity = 0.16 + 0.03 * Math.sin(t * 1.4);
    for (let i = 0; i < beams.length; i++) {
      const k = 0.42 + 0.58 * (0.5 + 0.5 * Math.cos(a * 2 + i * Math.PI));
      beams[i].children.forEach((sp) => { sp.material.opacity = sp.userData.o * k; });
    }
    // the patch follows the beam's leading edge across the water in front of the tower
    const rr = 30;
    patch.position.set(X0 + Math.sin(a) * rr, 0.5, Z0 + Math.cos(a) * rr);
    patch.material.opacity = (BEAMLIGHT.on ? 0.34 : 0.04) + 0.10 * Math.max(0, Math.cos(a - Math.PI * 0.5));
    for (let i = 0; i < mist.length; i++) {
      const m = mist[i];
      m.position.x += m.userData.v * 0.012;
      if (m.position.x > X0 + 26) m.position.x = X0 - 26;
      m.material.opacity = 0.10 + 0.08 * (0.5 + 0.5 * Math.sin(t * 0.6 + i * 1.3));
    }
    requestAnimationFrame(tick);
  })();
}

// sandbag lines
function sandbags(x, z, n, rot) {
  for (let i = 0; i < n; i++) for (let r = 0; r < 2; r++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), sandMat);
    b.scale.set(1.25, 0.55, 0.8);
    const dx = Math.cos(rot) * i * 0.85, dz = Math.sin(rot) * i * 0.85;
    b.position.set(x + dx + (r ? 0.2 : 0), 0.24 + r * 0.42, z + dz); b.castShadow = true; scene.add(b);
  }
  colliders.push({ minX: Math.min(x, x + Math.cos(rot) * n * 0.85) - 0.5, maxX: Math.max(x, x + Math.cos(rot) * n * 0.85) + 0.5, minZ: Math.min(z, z + Math.sin(rot) * n * 0.85) - 0.5, maxZ: Math.max(z, z + Math.sin(rot) * n * 0.85) + 0.5, h: 1 });
}
TH.bags.forEach((q) => sandbags(...q));
// light poles with warm lamps
const lights = [];
TH.lamps.forEach(([x, z], i) => {
  const pl = new THREE.PointLight(TH.lamp, 30, 26, 1.7); pl.position.set(x, 5, z); scene.add(pl); lights.push(pl);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); bulb.position.copy(pl.position); scene.add(bulb);
  { const gs = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: TH.lamp, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); gs.scale.set(5, 5, 1); gs.position.copy(pl.position); scene.add(gs); LAMPGLOW.push(gs); }
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1), metalMat); arm.position.set(x, 5, z); scene.add(arm);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 5.4, 8), metalMat); post.position.set(x, 2.7, z + 0.5); post.castShadow = true; scene.add(post);
});
// scattered debris
for (let i = 0; i < 24; i++) {
  const d = new THREE.Mesh(new THREE.BoxGeometry(0.2 + Math.random() * 0.4, 0.1 + Math.random() * 0.2, 0.2 + Math.random() * 0.4), Math.random() < 0.5 ? metalMat : crateMat);
  const a = Math.random() * 6.283, r = 4 + Math.random() * 24;
  d.position.set(Math.cos(a) * r, 0.1, Math.sin(a) * r); d.rotation.y = Math.random() * 3; d.castShadow = true; scene.add(d);
}
// explosive barrels
const barrels = [];
const barrelMat = new THREE.MeshStandardMaterial({ color: 0xb03028, roughness: 0.5, metalness: 0.5 });
TH.barrels.forEach(([x, z]) => {
  const grp = new THREE.Group(); grp.position.set(x, 0, z);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.4, 12), barrelMat); b.position.y = 0.7; b.castShadow = true; grp.add(b);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.615, 0.615, 0.1, 12), new THREE.MeshBasicMaterial({ color: 0xffd23f })); band.position.y = 0.95; grp.add(band);
  const band2 = band.clone(); band2.position.y = 0.45; grp.add(band2);
  scene.add(grp);
  const bar = { grp, mesh: b, pos: new THREE.Vector3(x, 0.7, z), hp: 30, dead: false };
  b.userData.barrel = bar; barrels.push(bar);
  colliders.push({ minX: x - 0.6, maxX: x + 0.6, minZ: z - 0.6, maxZ: z + 0.6, h: 1.4 }); solids.push(b);
});

// lava pits (low obstacles: the player can jump them, enemies cannot cross)
const lavaMat = new THREE.MeshStandardMaterial({ color: 0x331100, emissive: 0xff4a10, emissiveIntensity: 1.3, roughness: 0.6 });
TH.pits.forEach(([x, z, w, d]) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), lavaMat); m.position.set(x, 0.25, z); scene.add(m);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.58, d + 0.5), new THREE.MeshStandardMaterial({ color: 0x1a1412, roughness: 0.8 })); rim.position.set(x, 0.12, z); scene.add(rim);
  colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, h: 0.5 }); solids.push(m);
});

// skyline platforms (walkable tops) and jump pads
const PADS = [];
(TH.plats || []).forEach(([x, z, w, d, h]) => {
  addBox(x, z, w, d, h, metalMat); colliders[colliders.length - 1].plat = true;
  const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.1, d + 0.12), new THREE.MeshBasicMaterial({ color: new THREE.Color(TH.neon[h > 1.5 ? 1 : 0]).multiplyScalar(0.55) })); band.position.set(x, h - 0.12, z); scene.add(band);
});
(TH.pads || []).forEach(([x, z]) => {
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.12, 20), new THREE.MeshStandardMaterial({ color: 0x0a2a3a, emissive: 0x30e8ff, emissiveIntensity: 1.2 })); disc.position.set(x, 0.06, z); scene.add(disc);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.45, 24), new THREE.MeshBasicMaterial({ color: 0x7affff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.14, z); scene.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 6, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x40e8ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide, fog: false })); beam.position.set(x, 3, z); scene.add(beam);
  PADS.push({ x, z, ring, beam });
});
const TIDE = { wl: 0, inW: false, last: 0, mesh: null };
if (TH.tide) { const wm = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, R * 2), new THREE.MeshStandardMaterial({ color: 0x2aa8a0, emissive: 0x0a4a48, emissiveIntensity: 0.5, transparent: true, opacity: 0.55, roughness: 0.15, metalness: 0.3, depthWrite: false })); wm.rotation.x = -Math.PI / 2; wm.position.y = 0.02; wm.renderOrder = 1; wm.visible = false; scene.add(wm); TIDE.mesh = wm; }
const SNAP = { want: false, n: 0, save(url) {
  const fn = 'neon-breach-' + (++SNAP.n) + '-' + Date.now().toString(36) + '.png'; const a = document.createElement('a'); a.href = url; a.download = fn; document.body.appendChild(a); a.click(); a.remove();
  const fl = document.getElementById('snapFlash'); if (fl) { fl.style.opacity = 0.85; setTimeout(() => { fl.style.opacity = 0; }, 90); }
  const th = document.getElementById('snapThumb'); if (th) { th.src = url; th.style.display = 'block'; th.classList.remove('pop'); void th.offsetWidth; th.classList.add('pop'); clearTimeout(SNAP.tt); SNAP.tt = setTimeout(() => { th.style.display = 'none'; }, 3200); }
  sfx('pickup', 0.5); toast('Photo saved'); },
  take() { if (state.phase === 'menu' || document.body.classList.contains('menuopen')) return; SNAP.want = true; } };
{ const sb = document.getElementById('swapBtn'); if (sb) sb.addEventListener('click', (e) => { e.stopPropagation(); if (state.prevW && state.unlocked[state.prevW]) switchTo(state.prevW); }); }
{ const cb = document.getElementById('camBtn'); if (cb) cb.addEventListener('click', (e) => { e.stopPropagation(); SNAP.take(); }); addEventListener('keydown', (e) => { if (e.code === 'KeyP' && !e.repeat && !(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) SNAP.take(); }); }
const POD = { t: 12, list: [], said: false };
const RAIN = { ln: null };
function stepRain(dt) {
  if (MAP !== 'tide') return; if (!RAIN.ln) { const n = 300, rp = new Float32Array(n * 6); for (let i = 0; i < n; i++) { const x = (Math.random() * 2 - 1) * R, y = Math.random() * 16, z = (Math.random() * 2 - 1) * R; rp.set([x, y, z, x + 0.05, y - 0.7, z + 0.03], i * 6); } const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); RAIN.ln = new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0xb8e8e0, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); RAIN.ln.frustumCulled = false; scene.add(RAIN.ln); }
  RAIN.ln.visible = settings.fx !== false; if (!RAIN.ln.visible) return; const pa = RAIN.ln.geometry.attributes.position; for (let i = 0; i < pa.count; i += 2) { let dy = dt * 14; let y0 = pa.getY(i) - dy; if (y0 < 0) { y0 = 15 + Math.random() * 2; } pa.setY(i, y0); pa.setY(i + 1, y0 - 0.7); pa.setX(i + 1, pa.getX(i) + 0.05); pa.setZ(i + 1, pa.getZ(i) + 0.03); } pa.needsUpdate = true;
}
const SNOW = { pts: null };
function stepSnow(dt, t) {
  if (MAP !== 'frost' || !SNOW) return; if (!SNOW.pts) { const n = 420, pa = new Float32Array(n * 3); for (let i = 0; i < n; i++) pa.set([(Math.random() * 2 - 1) * R, Math.random() * 16, (Math.random() * 2 - 1) * R], i * 3); const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(pa, 3)); SNOW.pts = new THREE.Points(gg, new THREE.PointsMaterial({ color: 0xf0fbff, size: 0.14, transparent: true, opacity: 0.9, depthWrite: false, fog: false })); SNOW.pts.frustumCulled = false; scene.add(SNOW.pts); }
  SNOW.pts.visible = settings.fx !== false; if (!SNOW.pts.visible) return; const pa = SNOW.pts.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { let y = pa.getY(i) - dt * (1.1 + (i % 4) * 0.25), x = pa.getX(i) + Math.sin(t * 0.7 + i) * dt * 0.9; if (y < 0) y = 16; pa.setXYZ(i, x, y, pa.getZ(i)); } pa.needsUpdate = true;
}
function podTick(dt, t) {
  stepSnow(dt, t); stepRain(dt);
  for (let i = KR.list.length - 1; i >= 0; i--) { const r = KR.list[i]; r.t += dt; const k = r.t / 0.5; if (k >= 1) { scene.remove(r.m); r.m.material.dispose(); KR.list.splice(i, 1); continue; } r.m.scale.setScalar((0.6 + k * 3.4) * r.big); r.m.material.opacity = 0.9 * (1 - k); }
  if (state.magT > 0) state.magT -= dt; if (state.surgeT > 0) state.surgeT -= dt;
  if (NET.mode !== 'client' && state.phase === 'play' && !state.over && state.alive && !isPvp()) { POD.t -= dt; if (state.hp < state.maxHp * 0.35 && POD.t > 6 && !POD.low) { POD.t = 6; POD.low = true; toast('Low health: emergency supply pod inbound'); } else if (state.hp > state.maxHp * 0.6) POD.low = false; if (POD.t <= 0) { POD.t = 15 + Math.random() * 8; const a = Math.random() * 6.283, d = 6 + Math.random() * Math.min(18, R - 8); const px = Math.max(-(R - 4), Math.min(R - 4, player.pos.x + Math.cos(a) * d)), pz = Math.max(-(R - 4), Math.min(R - 4, player.pos.z + Math.sin(a) * d));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 40, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x7affa8, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })); beam.position.set(px, 20, pz); scene.add(beam);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.0, 28), new THREE.MeshBasicMaterial({ color: 0x7affa8, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(px, 0.08, pz); scene.add(ring);
    POD.list.push({ x: px, z: pz, t: 1.6, beam, ring }); toast('SUPPLY POD incoming'); sfx('lock', 0.5); } }
  for (let i = POD.list.length - 1; i >= 0; i--) { const p = POD.list[i]; p.t -= dt; p.beam.scale.x = p.beam.scale.z = 0.6 + Math.abs(Math.sin(t * 10)) * 0.5; p.ring.scale.setScalar(1 + (1 - p.t / 1.6) * 0.2);
    if (p.t <= 0) { scene.remove(p.beam); scene.remove(p.ring); POD.list.splice(i, 1); const bp = new THREE.Vector3(p.x, 0.4, p.z); spark(bp, 0x7affa8, 18, 5); sfx('boom', 0.35); const ks = ['health', 'ammo', 'armor', 'ammo']; ks.forEach((k, j) => dropPickup({ x: p.x + Math.cos(j * 1.57) * 1.1, z: p.z + Math.sin(j * 1.57) * 1.1 }, k)); dropPickup({ x: p.x, z: p.z }, 'coin', 25); if (Math.random() < 0.3) dropPickup({ x: p.x, z: p.z + 1.6 }, Math.random() < 0.5 ? 'rage' : 'haste'); if (Math.random() < 0.25) dropPickup({ x: p.x, z: p.z - 1.6 }, ['nuke', 'magnet', 'surge', 'emp', 'od', 'ct'][Math.floor(Math.random() * 6)]); } } }
const FROST = { on: false, ramT: 0 };
if (TH.stars) {
  const sn = 700, sp = new Float32Array(sn * 3); for (let i = 0; i < sn; i++) { const a = Math.random() * 6.283, el = 0.05 + Math.random() * 1.2, rr = 260; sp[i * 3] = Math.cos(a) * Math.cos(el) * rr; sp[i * 3 + 1] = Math.sin(el) * rr; sp[i * 3 + 2] = Math.sin(a) * Math.cos(el) * rr; }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); const st = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.9, fog: false, depthWrite: false })); st.frustumCulled = false; scene.add(st);
  const pc = document.createElement('canvas'); pc.width = pc.height = 256; const pg2 = pc.getContext('2d'); const pr = pg2.createRadialGradient(100, 96, 8, 128, 128, 120); pr.addColorStop(0, '#9fe8ff'); pr.addColorStop(0.45, '#2a7acc'); pr.addColorStop(0.8, '#0e2a66'); pr.addColorStop(1, '#050c22'); pg2.fillStyle = pr; pg2.beginPath(); pg2.arc(128, 128, 120, 0, 7); pg2.fill(); pg2.globalCompositeOperation = 'source-atop'; pg2.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 9; i++) { pg2.beginPath(); pg2.ellipse(60 + Math.random() * 140, 50 + Math.random() * 150, 20 + Math.random() * 30, 5 + Math.random() * 7, 0.3, 0, 7); pg2.fill(); }
  const pl2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(pc), transparent: true, fog: false, depthWrite: false })); pl2.scale.set(150, 150, 1); pl2.position.set(-120, 70, -200); scene.add(pl2);
}
if (TH.ice) for (const [ix, iz, ir] of TH.ice) { const m = new THREE.Mesh(new THREE.CircleGeometry(ir, 40), new THREE.MeshStandardMaterial({ color: 0xb8ecff, roughness: 0.06, metalness: 0.55, transparent: true, opacity: 0.8, emissive: 0x3a7a9a, emissiveIntensity: 0.35 })); m.rotation.x = -Math.PI / 2; m.position.set(ix, 0.03, iz); m.renderOrder = 1; scene.add(m); const rg2 = new THREE.Mesh(new THREE.RingGeometry(ir - 0.25, ir, 40), new THREE.MeshBasicMaterial({ color: 0xd8f8ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); rg2.rotation.x = -Math.PI / 2; rg2.position.set(ix, 0.05, iz); scene.add(rg2); }
const onIce = (x, z) => { if (!TH.ice) return false; for (const [ix, iz, ir] of TH.ice) if (Math.hypot(x - ix, z - iz) < ir) return true; return false; };
const BEACON = { list: [], all: -1, said: false };
let hzKills = 0;
function hazardHit(x, z, r, dmg) { if (NET.mode === 'client') return; for (const e of enemies) { if (e.dead) continue; if (Math.hypot(e.root.position.x - x, e.root.position.z - z) < r) { damageEnemy(e, dmg, false, e.root.position.clone().setY(1), true); if (e.dead) { hzKills++; state.score += 50; if (hzKills % 3 === 1) say('HAZARD KILL', 1.2, '+50 score'); } } } }
if (TH.beacons) for (const [bx, bz] of TH.beacons) {
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.8, 3.2, 10), new THREE.MeshStandardMaterial({ color: 0x14242c, emissive: 0x20d0c0, emissiveIntensity: 0.9 })); base.position.set(bx, 0.8 + 1.6, bz); scene.add(base);
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), new THREE.MeshBasicMaterial({ color: 0x40ffe0 })); orb.position.set(bx, 4.4, bz); scene.add(orb);
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.7, 3.0, 36), new THREE.MeshBasicMaterial({ color: 0x40ffe0, transparent: true, opacity: 0.7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(bx, 0.95, bz); scene.add(ring);
  const fill = new THREE.Mesh(new THREE.CircleGeometry(2.7, 36), new THREE.MeshBasicMaterial({ color: 0x40ffe0, transparent: true, opacity: 0.12, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); fill.rotation.x = -Math.PI / 2; fill.position.set(bx, 0.93, bz); scene.add(fill);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 22, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0x40ffe0, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); beam.position.set(bx, 11, bz); scene.add(beam);
  BEACON.list.push({ x: bx, z: bz, c: 0, w: -1, lit: false, orb, ring, fill, beam, base });
}
const VENT = { list: [] };
if (TH.vents) for (const [vx, vz] of TH.vents) {
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.18, 18), new THREE.MeshStandardMaterial({ color: 0x1a0c08, emissive: 0xff4a10, emissiveIntensity: 0.8 })); disc.position.set(vx, 0.09, vz); scene.add(disc);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 12, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xff8a30, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); col.position.set(vx, 6, vz); scene.add(col);
  VENT.list.push({ x: vx, z: vz, disc, col, t: 3 + Math.random() * 6, ph: 0 });
}
const GATE = { list: [], cd: 0, said: false };
const GATE_COLS = [0x40e8ff, 0xff50d0, 0xffb040];
if (TH.gates) TH.gates.forEach(([gx1, gz1, gx2, gz2, ci]) => {
  const col = GATE_COLS[ci % GATE_COLS.length]; const pair = [];
  for (const [gx, gz] of [[gx1, gz1], [gx2, gz2]]) {
    const g = new THREE.Group(); g.position.set(gx, 0, gz);
    const torus = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.16, 10, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); torus.position.y = 2.7; g.add(torus);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.9, 36), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.2, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); disc.position.y = 2.7; g.add(disc);
    const gring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.7, 36), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); gring.rotation.x = -Math.PI / 2; gring.position.y = 0.07; g.add(gring);
    const halo = new THREE.Mesh(new THREE.RingGeometry(2.9, 3.4, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); halo.rotation.x = -Math.PI / 2; halo.position.y = 0.05; g.add(halo);
    scene.add(g); pair.push({ x: gx, z: gz, g, torus, disc, gring, halo, col });
  }
  pair[0].twin = pair[1]; pair[1].twin = pair[0];
  for (const p of pair) p.g.rotation.y = Math.atan2(p.twin.x - p.x, p.twin.z - p.z);
  GATE.list.push(pair[0], pair[1]);
});
const LANE = { list: [], said: false };
if (TH.lanes) TH.lanes.forEach(([lx, lz, ax, len, dir]) => {
  const w = 3.2, col = 0x50e8ff;
  const g = new THREE.Group(); g.position.set(lx, 0, lz); if (ax === 'x') g.rotation.y = Math.PI / 2; scene.add(g);
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(w, len), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); strip.rotation.x = -Math.PI / 2; strip.position.y = 0.04; g.add(strip);
  for (const ex of [-w / 2, w / 2]) { const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.16, len), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); edge.rotation.x = -Math.PI / 2; edge.position.set(ex, 0.05, 0); g.add(edge); }
  const sh = new THREE.Shape(); sh.moveTo(0, 1.0 * dir); sh.lineTo(-0.65, -0.4 * dir); sh.lineTo(0.65, -0.4 * dir); sh.closePath();
  const cg = new THREE.ShapeGeometry(sh); cg.rotateX(-Math.PI / 2);
  const chevs = []; const n = Math.max(6, Math.floor(len / 7));
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ color: i % 2 ? 0x50e8ff : 0xbffcff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.position.y = 0.06; g.add(m); chevs.push({ m, u: i / n * len }); }
  LANE.list.push({ x: lx, z: lz, ax, len, dir, w, strip, chevs, g });
});
const GALE = { on: !!TH.gust, t: 4, dir: new THREE.Vector3(1, 0, 0), state: 'idle', said: false, streaks: [] };
if (GALE.on) for (let i = 0; i < 60; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(5, 0.06, 0.06), new THREE.MeshBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); s.visible = false; s.userData.o = Math.random(); scene.add(s); GALE.streaks.push(s); }
function stepGale(dt, t) {
  GALE.t += dt;
  if (GALE.state === 'idle' && GALE.t >= 6) { GALE.state = 'warn'; GALE.t = 0; const a = Math.floor(Math.random() * 8) * Math.PI / 4; GALE.dir.set(Math.cos(a), 0, Math.sin(a)); if (!GALE.said) { GALE.said = true; toast('GALE: strong wind incoming, watch the white streaks'); } }
  else if (GALE.state === 'warn' && GALE.t >= 2) { GALE.state = 'blow'; GALE.t = 0; sfx('boom', 0.25); }
  else if (GALE.state === 'blow' && GALE.t >= 3) { GALE.state = 'idle'; GALE.t = 0; }
  const act = GALE.state !== 'idle', pw = GALE.state === 'blow' ? 1 : 0.25;
  const side = new THREE.Vector3(-GALE.dir.z, 0, GALE.dir.x);
  GALE.streaks.forEach((s, i) => { s.visible = act; if (!act) return; const ph = (t * (GALE.state === 'blow' ? 1.6 : 0.5) + s.userData.o) % 1; const lat = ((i * 37) % 60 - 30) * 1.2, h = 0.4 + ((i * 53) % 10) * 0.45; const al = (ph - 0.5) * 80; s.position.set(player.pos.x + GALE.dir.x * al + side.x * lat, h, player.pos.z + GALE.dir.z * al + side.z * lat); s.rotation.y = -Math.atan2(GALE.dir.z, GALE.dir.x); s.material.opacity = GALE.state === 'blow' ? 0.6 : 0.25; });
  if (GALE.state === 'blow') {
    if (state.alive && !state.down) { player.vel.x += GALE.dir.x * 38 * dt; player.vel.z += GALE.dir.z * 38 * dt; }
    if (NET.mode !== 'client') for (const e of enemies) { if (e.dead || e.fly || e.type === 'boss') continue; e.root.position.x += GALE.dir.x * 5 * dt; e.root.position.z += GALE.dir.z * 5 * dt; const Rm = TH.R - 2; const d = Math.hypot(e.root.position.x, e.root.position.z); if (d > Rm) { e.root.position.x *= Rm / d; e.root.position.z *= Rm / d; } }
  }
}
const PULSE = { on: !!TH.pulse, t: 3, r: -1, said: false, ring: null, core: null };
if (PULSE.on) {
  PULSE.core = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 5, 20), new THREE.MeshBasicMaterial({ color: 0x40ffd0, fog: false })); PULSE.core.position.set(0, 2.5, 0); scene.add(PULSE.core);
  PULSE.ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); PULSE.ring.rotation.x = -Math.PI / 2; PULSE.ring.position.y = 0.4; PULSE.ring.visible = false; scene.add(PULSE.ring);
}
function stepPulse(dt, t) {
  PULSE.t += dt;
  const warn = PULSE.r < 0 && PULSE.t > 5.5;
  PULSE.core.material.color.setHex(warn ? (Math.sin(PULSE.t * 20) > 0 ? 0xffffff : 0xff5090) : 0x40ffd0);
  PULSE.core.scale.y = 1 + 0.08 * Math.sin(t * 4);
  if (PULSE.r < 0 && PULSE.t >= 7) { PULSE.r = 2; PULSE.t = 0; PULSE.hit = false; PULSE.ehit = new Set(); sfx('boom', 0.5); if (!PULSE.said) { PULSE.said = true; toast('SHOCKWAVE: jump or dash over the ring'); } }
  if (PULSE.r >= 0) {
    PULSE.r += 20 * dt; const r = PULSE.r; PULSE.ring.visible = true; PULSE.ring.scale.set(r, r, 1); PULSE.ring.material.opacity = Math.max(0.2, 0.9 - r / 90);
    if (!PULSE.hit && state.alive && !state.down && player.pos.y < 2.4) { const d = Math.hypot(player.pos.x, player.pos.z); if (Math.abs(d - r) < 1.4) { PULSE.hit = true; hurt(22 * diff().dmg, new THREE.Vector3(0, 0, 0)); const a = Math.atan2(player.pos.z, player.pos.x); player.vel.x += Math.cos(a) * 9; player.vel.z += Math.sin(a) * 9; } }
    if (NET.mode !== 'client') for (const e of enemies) { if (e.dead || e.fly || PULSE.ehit.has(e)) continue; const d = Math.hypot(e.root.position.x, e.root.position.z); if (Math.abs(d - r) < 1.6) { PULSE.ehit.add(e); damageEnemy(e, 70, false, e.root.position.clone().setY(1), true); } }
    if (r > TH.R + 4) { PULSE.r = -1; PULSE.ring.visible = false; }
  }
}
const GRID = { list: [], said: false };
if (TH.plates) TH.plates.forEach(([gx, gz], i) => {
  const disc = new THREE.Mesh(new THREE.CircleGeometry(4.4, 40), new THREE.MeshBasicMaterial({ color: 0x40c8ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); disc.rotation.x = -Math.PI / 2; disc.position.set(gx, 0.05, gz); scene.add(disc);
  const ring = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.5, 40), new THREE.MeshBasicMaterial({ color: 0x40c8ff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(gx, 0.06, gz); scene.add(ring);
  GRID.list.push({ x: gx, z: gz, t: (i * 1.9) % 8, disc, ring, z0: 0 });
});
function stepGrid(dt, t) {
  for (const p of GRID.list) {
    const was = p.t; p.t = (p.t + dt) % 8;
    const warn = p.t >= 5 && p.t < 6.5, zap = p.t >= 6.5 && p.t < 7.2;
    const col = zap ? 0xffffff : warn ? 0xffd23f : 0x40c8ff;
    p.disc.material.color.setHex(col); p.ring.material.color.setHex(col);
    p.disc.material.opacity = zap ? 0.6 : warn ? 0.2 + 0.2 * Math.abs(Math.sin(p.t * 14)) : 0.1 + 0.03 * Math.sin(t * 2 + p.x);
    p.ring.material.opacity = zap ? 1 : warn ? 0.9 : 0.5;
    if (was < 6.5 && p.t >= 6.5) {
      if (!GRID.said) { GRID.said = true; toast('CHARGE PLATE: step off the yellow rings before they discharge'); }
      spark(new THREE.Vector3(p.x, 0.8, p.z), 0xffffff, 28, 9); spark(new THREE.Vector3(p.x, 2.2, p.z), 0xffd23f, 16, 6); sfx('boom', 0.45);
      if (state.alive && !state.down && player.pos.y < 2 && Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < 4.4) hurt(25 * diff().dmg, new THREE.Vector3(p.x, 0, p.z));
      if (NET.mode !== 'client') for (const e of enemies) { if (e.dead || e.fly) continue; if (Math.hypot(e.root.position.x - p.x, e.root.position.z - p.z) < 4.4) { damageEnemy(e, 60, false, e.root.position.clone().setY(1), true); if (e.dead) { state.score += 50; if (state.abT > 0) state.abT = Math.max(0, state.abT - 3); state.combo += 2; state.comboT = Math.max(state.comboT, 4); say('PLATE KILL', 1.2, '+50 score, +2 combo, ability -3s'); } } }
    }
  }
}
function laneMul(px, pz, yaw, f, s) {
  if (!LANE.list.length || (!f && !s)) return 1;
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  let wx = -sin * f + cos * s, wz = -cos * f - sin * s;
  const wl = Math.hypot(wx, wz); if (wl < 0.01) return 1; wx /= wl; wz /= wl;
  for (const ln of LANE.list) {
    const rx = px - ln.x, rz = pz - ln.z;
    const along = ln.ax === 'x' ? rx : rz, perp = ln.ax === 'x' ? rz : rx;
    if (Math.abs(along) > ln.len / 2 || Math.abs(perp) > ln.w / 2 + 0.3) continue;
    const dirx = ln.ax === 'x' ? ln.dir : 0, dirz = ln.ax === 'x' ? 0 : ln.dir;
    const dot = wx * dirx + wz * dirz;
    if (dot > 0.45) { if (!LANE.said) { LANE.said = true; toast('SLIP LANE: run with the arrows for +50% speed'); } return 1.5; }
    if (dot < -0.45) return 0.8;
    return 1;
  }
  return 1;
}
function stepLane(dt, t) {
  for (const ln of LANE.list) {
    ln.strip.material.opacity = 0.10 + 0.05 * Math.sin(t * 2.2 + ln.x + ln.z);
    for (const cv of ln.chevs) {
      cv.u += dt * 9 * ln.dir;
      const a = ((cv.u + ln.len / 2) % ln.len + ln.len) % ln.len - ln.len / 2;
      cv.m.position.z = a;
    }
  }
}
const SPORE = { list: [], tick: 0.5, said: false };
function initSpore() { SPORE.inited = true; for (let i = 0; i < TH.spores; i++) {
  const g = new THREE.Group(); const R0 = 5.5;
  for (let k = 0; k < 7; k++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: k % 2 ? 0x7aff40 : 0xc8ff60, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); const a = k / 7 * 6.283, rr = k ? 2.6 : 0; sp.position.set(Math.cos(a) * rr, 1 + (k % 3) * 0.7, Math.sin(a) * rr); sp.scale.setScalar(5.5); sp.userData.ph = k; g.add(sp); }
  const ring = new THREE.Mesh(new THREE.RingGeometry(R0 - 0.3, R0, 36), new THREE.MeshBasicMaterial({ color: 0x9aff50, transparent: true, opacity: 0.5, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.07; g.add(ring);
  const x = (Math.random() * 2 - 1) * (R - 12), z = (Math.random() * 2 - 1) * (R - 12), a = Math.random() * 6.283, v = 1.2 + Math.random() * 0.8;
  g.position.set(x, 0, z); scene.add(g); SPORE.list.push({ g, x, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, r: R0 });
} }
const BELT = { list: [], t: 14, said: false, inited: false };
function initBelt() {
  BELT.inited = true; const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#2a2622'; x.fillRect(0, 0, 128, 64); x.strokeStyle = '#ffb040'; x.lineWidth = 8; x.lineJoin = 'round';
  for (let k = 0; k < 2; k++) { const ox = k * 64; x.beginPath(); x.moveTo(ox + 14, 12); x.lineTo(ox + 44, 32); x.lineTo(ox + 14, 52); x.stroke(); }
  x.fillStyle = '#ffb040'; x.fillRect(0, 0, 128, 4); x.fillRect(0, 60, 128, 4);
  for (const [bx, bz, w, d, dx, dz] of TH.belts) {
    const len = Math.abs(dx) > 0 ? w : d, wid = Math.abs(dx) > 0 ? d : w; const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(len / 4, 1);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, wid), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.92 })); m.rotation.x = -Math.PI / 2; const g = new THREE.Group(); g.add(m); g.position.set(bx, 0.06, bz); g.rotation.y = -Math.atan2(dz, dx); scene.add(g);
    BELT.list.push({ x: bx, z: bz, w, d, dx, dz, tex, g, dir: 1 });
  }
}
const WELL = { list: [], t: 6, sign: 1, said: false, inited: false };
function initWell() {
  WELL.inited = true;
  for (const [wx, wz] of TH.wells) {
    const g = new THREE.Group(); g.position.set(wx, 0, wz);
    const core = new THREE.Mesh(new THREE.SphereGeometry(1.3, 16, 12), new THREE.MeshBasicMaterial({ color: 0x050008 })); core.position.y = 1.4; g.add(core);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xb05aff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); halo.scale.set(6, 6, 1); halo.position.y = 1.4; g.add(halo);
    const rings = []; for (let k = 0; k < 3; k++) { const r = new THREE.Mesh(new THREE.RingGeometry(2 + k * 2.2, 2.3 + k * 2.2, 40), new THREE.MeshBasicMaterial({ color: 0xc080ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); r.rotation.x = -Math.PI / 2; r.position.y = 0.08 + k * 0.01; g.add(r); rings.push(r); }
    const zone = new THREE.Mesh(new THREE.RingGeometry(13.6, 14, 48), new THREE.MeshBasicMaterial({ color: 0xb05aff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); zone.rotation.x = -Math.PI / 2; zone.position.y = 0.06; g.add(zone);
    scene.add(g); WELL.list.push({ x: wx, z: wz, g, rings, halo, core });
  }
}
const STRIKE = { list: [], t: 4, g: null };
function addStrike(x, z, t) {
  if (!STRIKE.g) STRIKE.g = { ring: new THREE.RingGeometry(0.85, 1, 40), beam: new THREE.CylinderGeometry(0.35, 0.35, 40, 10, 1, true) };
  const ring = new THREE.Mesh(STRIKE.g.ring, new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.08, z); ring.scale.setScalar(3.2); scene.add(ring);
  STRIKE.list.push({ x, z, t, ring, beam: null, done: 0 });
}
function stepStrike(dt) {
  if (!STRIKE.g) STRIKE.g = { ring: new THREE.RingGeometry(0.85, 1, 40), beam: new THREE.CylinderGeometry(0.35, 0.35, 40, 10, 1, true) };
  STRIKE.t -= dt;
  if (STRIKE.t <= 0 && NET.mode === 'client') STRIKE.t = 99;
  if (STRIKE.t <= 0) {
    STRIKE.t = Math.max(1.1, 3.2 - state.wave * 0.12) + Math.random() * 1.2;
    const near = Math.random() < 0.55; let x, z; if (near) { x = player.pos.x + (Math.random() * 2 - 1) * 9; z = player.pos.z + (Math.random() * 2 - 1) * 9; } else { x = (Math.random() * 2 - 1) * (R - 6); z = (Math.random() * 2 - 1) * (R - 6); }
    x = Math.max(-R + 3, Math.min(R - 3, x)); z = Math.max(-R + 3, Math.min(R - 3, z));
    addStrike(x, z, 1.3);
  }
  for (let i = STRIKE.list.length - 1; i >= 0; i--) {
    const s = STRIKE.list[i];
    if (!s.beam) {
      s.t -= dt; s.ring.material.opacity = 0.35 + 0.45 * Math.abs(Math.sin(s.t * 12)); s.ring.scale.setScalar(3.2 * (0.9 + 0.1 * Math.sin(s.t * 12)));
      if (s.t <= 0) {
        s.beam = new THREE.Mesh(STRIKE.g.beam, new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); s.beam.position.set(s.x, 20, s.z); scene.add(s.beam); s.ring.material.color.set(0xffffff); s.done = 0.3;
        spark(new THREE.Vector3(s.x, 0.4, s.z), 0xffe070, 24, 9); sfx('gl', 0.7); player.shake = Math.max(player.shake || 0, Math.max(0, 0.45 - Math.hypot(player.pos.x - s.x, player.pos.z - s.z) / 60));
        if (state.alive && !state.down && Math.hypot(player.pos.x - s.x, player.pos.z - s.z) < 3.2 && player.pos.y < 3.6) hurt(24, new THREE.Vector3(s.x, 0, s.z));
        if (NET.mode !== 'client') { const d0 = enemies.filter((o) => o.dead).length; hazardHit(s.x, s.z, 3.2, 90); const nk = enemies.filter((o) => o.dead).length - d0; if (nk > 0 && !isPvp()) { state.coins += 10 * nk; floatText(new THREE.Vector3(s.x, 2.2, s.z), 'STORM KILL +' + 10 * nk, 'c'); } }
      }
    } else {
      s.done -= dt; s.beam.material.opacity = Math.max(0, s.done / 0.3); s.ring.material.opacity = Math.max(0, s.done / 0.3);
      if (s.done <= 0) { scene.remove(s.beam); scene.remove(s.ring); s.beam.material.dispose(); s.ring.material.dispose(); STRIKE.list.splice(i, 1); }
    }
  }
}
const QUAKE = { t: 14, r: -1, warn: 0, n: 0, hitP: false, ring: null };
function stepQuake(dt) {
  const R0 = (TH.R || 38) - 2; const isCli = NET.mode === 'client';
  if (!isCli && QUAKE.warn <= 0 && QUAKE.r < 0) { QUAKE.t -= dt; if (QUAKE.t <= 0) { QUAKE.warn = 1.6; say('QUAKE INCOMING', 1.5, 'Jump when the ring reaches you!'); sfx('lock', 0.7); } }
  if (QUAKE.warn > 0) {
    QUAKE.warn -= dt; player.shake = Math.max(player.shake || 0, 0.08);
    if (QUAKE.warn <= 0) { QUAKE.r = 0.01; QUAKE.n++; QUAKE.hitP = false; sfx('boom', 0.9); player.shake = Math.max(player.shake || 0, 0.5); if (!isCli) QUAKE.t = 16 + Math.random() * 6; }
  }
  if (QUAKE.r >= 0) {
    QUAKE.r += dt * 13;
    if (!QUAKE.ring) { const g = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 64), new THREE.MeshBasicMaterial({ color: 0xd08040, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); g.rotation.x = -Math.PI / 2; g.position.y = 0.09; scene.add(g); QUAKE.ring = g; }
    QUAKE.ring.visible = true; QUAKE.ring.scale.setScalar(Math.max(0.05, QUAKE.r)); QUAKE.ring.material.opacity = Math.max(0, 0.85 * (1 - QUAKE.r / (R0 * 1.4)));
    if (settings.fx !== false && Math.random() < dt * 20) { const _qa = Math.random() * 6.283; spark(new THREE.Vector3(Math.cos(_qa) * QUAKE.r, 0.3, Math.sin(_qa) * QUAKE.r), 0xc09050, 3, 4); }
    if (!QUAKE.hitP) { const _pd = Math.hypot(player.pos.x, player.pos.z); if (Math.abs(_pd - QUAKE.r) < 1.1) { QUAKE.hitP = true; if (player.pos.y > 2.15 && state.alive && !state.down) { state.score += 25; floatText(player.pos.clone().setY(2), 'QUAKE DODGE +25', 'k'); sfx('coin', 0.6); } else if (state.alive && !state.down) { hurt(16 * diff().dmg, new THREE.Vector3(0, 0, 0)); player.shake = Math.max(player.shake || 0, 0.5); } } }
    if (!isCli) for (const e of enemies) { if (e.dead || e.qkW === QUAKE.n || e.fly) continue; const _ed = Math.hypot(e.root.position.x, e.root.position.z); if (Math.abs(_ed - QUAKE.r) < 1.2) { e.qkW = QUAKE.n; damageEnemy(e, 30, false, e.root.position.clone().setY(1), true); if (e.dead) { state.score += 50; say('HAZARD KILL', 1.2, '+50 score'); } } }
    if (QUAKE.r > R0 * 1.4) { QUAKE.r = -1; if (QUAKE.ring) QUAKE.ring.visible = false; }
  } else if (QUAKE.ring) QUAKE.ring.visible = false;
}
// ---------- Nexus Core: EMP surge ----------
const EMP = { t: 18, warn: 0, down: 0, n: 0, flash: 0, inited: false, core: null, glow: null, flashRing: null, rings: [], conduits: [], _rad: false };
function initEmp() {
  EMP.inited = true;
  const py = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.9, 7, 10), new THREE.MeshStandardMaterial({ color: 0x141a2e, metalness: 0.85, roughness: 0.3, emissive: 0x0a1030 }));
  py.position.set(0, 3.5, 0); py.castShadow = true; scene.add(py); solids.push(py);
  colliders.push({ minX: -1.9, maxX: 1.9, minZ: -1.9, maxZ: 1.9, h: 7 });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.85, 20, 14), new THREE.MeshBasicMaterial({ color: 0x66e8ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); core.position.set(0, 5.8, 0); scene.add(core); EMP.core = core;
  const gs = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x66e8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7 })); gs.scale.set(6.5, 6.5, 1); gs.position.set(0, 5.8, 0); scene.add(gs); EMP.glow = gs;
  for (let i = 0; i < 2; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(1.7 + i * 0.55, 0.06, 8, 40), new THREE.MeshBasicMaterial({ color: i ? 0x8a70ff : 0x58e8ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); r.position.set(0, 4.6 + i * 1.2, 0); r.rotation.x = Math.PI / 2; scene.add(r); EMP.rings.push(r); }
  for (let i = 0; i < 4; i++) { const L = (TH.R || 38) - 8; const c = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, L), new THREE.MeshBasicMaterial({ color: 0x40c8ff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); const a = i * Math.PI / 2; c.position.set(Math.sin(a) * (L / 2 + 2.4), 0.07, Math.cos(a) * (L / 2 + 2.4)); c.rotation.y = a; scene.add(c); EMP.conduits.push(c); }
  const fr = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 64), new THREE.MeshBasicMaterial({ color: 0x8ae8ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); fr.rotation.x = -Math.PI / 2; fr.position.y = 0.12; fr.visible = false; scene.add(fr); EMP.flashRing = fr;
}
function empFireFx() { EMP.flash = 0.01; sfx('shieldbreak', 1); sfx('boom', 0.5); player.shake = Math.max(player.shake || 0, 0.3); say('EMP SURGE', 1.6, 'enemies stunned, shields down, radar offline'); }
function stepEmp(dt) {
  if (!EMP.inited) initEmp();
  const isCli = NET.mode === 'client'; const tt = performance.now() / 1000;
  EMP.core.scale.setScalar(1 + Math.sin(tt * 3) * 0.07 + (EMP.warn > 0 ? 0.3 : 0));
  EMP.glow.material.opacity = 0.55 + Math.sin(tt * 3) * 0.12 + (EMP.warn > 0 ? 0.35 : 0);
  EMP.rings.forEach((r, i) => { r.rotation.z += dt * (0.5 + i * 0.3) * (i ? -1 : 1); });
  EMP.conduits.forEach((c, i) => { c.material.opacity = Math.max(0.05, (EMP.warn > 0 ? 0.8 : 0.28) + Math.sin(tt * 4 + i * 1.7) * 0.1); });
  if (!isCli && EMP.warn <= 0 && EMP.down <= 0) { EMP.t -= dt; if (EMP.t <= 0) { EMP.warn = 2.5; say('EMP SURGE CHARGING', 2, 'get ready to push'); sfx('lock', 0.8); } }
  if (EMP.warn > 0) { EMP.warn -= dt; if (EMP.warn <= 0 && !isCli) { EMP.warn = 0; EMP.n++; EMP.down = 6; EMP.t = 20 + Math.random() * 6;
    for (const e of enemies) { if (e.dead || e.type === 'boss') continue; e.stunT = Math.max(e.stunT || 0, 2.5); e.empSup = 6; spark(e.root.position.clone().setY(1.3), 0x66e8ff, 8, 5); }
    empFireFx(); toast('EMP SURGE: enemies stunned, shields down'); } else if (EMP.warn < 0) EMP.warn = 0; }
  if (EMP.down > 0) { EMP.down = Math.max(0, EMP.down - dt); }
  const _off = EMP.down > 0; if (EMP._rad !== _off) { EMP._rad = _off; const _rc = $('radar'); if (_rc) _rc.style.opacity = _off ? '0.12' : ''; }
  if (EMP.flash > 0) { EMP.flash += dt * 26; const R0 = (TH.R || 38) * 1.5; EMP.flashRing.visible = true; EMP.flashRing.scale.setScalar(Math.max(0.05, EMP.flash)); EMP.flashRing.material.opacity = Math.max(0, 0.9 * (1 - EMP.flash / R0)); if (EMP.flash >= R0) { EMP.flash = 0; EMP.flashRing.visible = false; } }
}
const MET = { list: [], t: 4, inited: false, tex: null };
function metShow(x, z, warn) {
  const g = new THREE.Mesh(new THREE.RingGeometry(3.8, 4.2, 40), new THREE.MeshBasicMaterial({ color: 0xff7a20, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); g.rotation.x = -Math.PI / 2; g.position.set(x, 0.12, z); scene.add(g);
  const f = new THREE.Mesh(new THREE.CircleGeometry(4, 32), new THREE.MeshBasicMaterial({ color: 0xff4a10, transparent: true, opacity: 0.15, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); f.rotation.x = -Math.PI / 2; f.position.set(x, 0.1, z); scene.add(f);
  const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 0), new THREE.MeshBasicMaterial({ color: 0xffa040, fog: false })); rock.position.set(x + 8, 40, z - 8); scene.add(rock);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(1.0, 7, 8), new THREE.MeshBasicMaterial({ color: 0xff5a10, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); scene.add(tail);
  const m = { x, z, t: warn, w: warn, ring: g, fill: f, rock, tail, done: 0 }; MET.list.push(m); return m;
}
function stepMet(dt) {
  const isCli = NET.mode === 'client';
  if (!isCli) { MET.t -= dt; if (MET.t <= 0) { MET.t = Math.max(1.1, 2.6 - 0.12 * (state.wave || 1)) * (0.7 + Math.random() * 0.6); const RR = (TH.R || 38) - 6; let x, z; if (Math.random() < 0.6) { const a = Math.random() * 6.283, r = 3 + Math.random() * 11; x = player.pos.x + Math.cos(a) * r; z = player.pos.z + Math.sin(a) * r; } else { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * RR; x = Math.cos(a) * r; z = Math.sin(a) * r; } const q = Math.hypot(x, z); if (q > RR) { x *= RR / q; z *= RR / q; } metShow(x, z, 1.6); sfx('lock', 0.3); } }
  for (let i = MET.list.length - 1; i >= 0; i--) {
    const m = MET.list[i];
    if (m.t > 0) { m.t -= dt; const k = 1 - Math.max(0, m.t) / m.w; m.ring.scale.setScalar(1.15 - k * 0.15); m.ring.material.opacity = 0.5 + Math.sin(performance.now() / 70) * 0.4; m.fill.material.opacity = 0.1 + k * 0.35; m.rock.position.set(m.x + 8 * (1 - k), 1 + 39 * (1 - k), m.z - 8 * (1 - k)); m.tail.position.set(m.x + 8 * (1 - k) + 2 * (1 - k), 1 + 39 * (1 - k) + 3.4, m.z - 8 * (1 - k) - 2 * (1 - k)); m.tail.rotation.set(0.45 * (1 - k) * 0, 0, 0);
      if (m.t <= 0) { m.done = 0.5; scene.remove(m.rock); scene.remove(m.tail); sfx('boom', 0.8); player.shake = Math.max(player.shake || 0, Math.max(0, 0.5 - Math.hypot(player.pos.x - m.x, player.pos.z - m.z) / 40));
        for (let k2 = 0; k2 < 3; k2++) spark(new THREE.Vector3(m.x, 0.5, m.z), 0xffa040, 14, 8);
        if (!isCli) { if (state.alive && !state.down && Math.hypot(player.pos.x - m.x, player.pos.z - m.z) < 4.2) hurt(35 * diff().dmg, new THREE.Vector3(m.x, 0, m.z)); for (const e of enemies) { if (e.dead || e.fly) continue; if (Math.hypot(e.root.position.x - m.x, e.root.position.z - m.z) < 4.2) { damageEnemy(e, 60, false, e.root.position.clone().setY(1), true); if (e.dead) { state.score += 50; say('HAZARD KILL', 1.2, '+50 score'); } } } } }
    } else { m.done -= dt; m.ring.scale.setScalar(1 + (0.5 - m.done) * 1.2); m.ring.material.opacity = Math.max(0, m.done * 1.6); m.fill.material.opacity = Math.max(0, m.done * 0.8); if (m.done <= 0) { for (const o of [m.ring, m.fill]) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); } MET.list.splice(i, 1); } }
  }
}
// ---- cyclone flats: wandering dust devils ----
const DVL = { list: [], inited: false };
function initDvl() {
  DVL.inited = true;
  const starts = [[-22, -12], [24, -16], [-2, -38]];
  for (const [sx, sz] of starts) {
    const grp = new THREE.Group(); scene.add(grp);
    const mat = new THREE.MeshBasicMaterial({ color: 0xd8b878, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.9 + i * 0.7, 1.6, 10, 1, true), mat); c.position.y = 0.8 + i * 1.35; c.rotation.x = Math.PI; grp.add(c); }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd890, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 })); glow.scale.set(3.4, 3.4, 1); glow.position.y = 0.4; grp.add(glow);
    grp.position.set(sx, 0, sz);
    DVL.list.push({ x: sx, z: sz, a: Math.random() * 6.283, grp, cd: 0, ph: Math.random() * 6.283 });
  }
}
function stepDvl(dt) {
  if (!DVL.inited) initDvl();
  const isCli = NET.mode === 'client';
  const RR = (TH.R || 40) - 8;
  for (const d of DVL.list) {
    d.ph += dt * 9; d.grp.rotation.y += dt * 7; d.grp.position.set(d.x, Math.sin(d.ph * 0.4) * 0.15, d.z);
    for (let i = 0; i < 3; i++) { d.grp.children[i].scale.setScalar(1 + Math.sin(d.ph + i * 1.7) * 0.12); }
    if (!isCli) {
      d.a += (Math.random() - 0.5) * 6 * dt;
      d.x += Math.cos(d.a) * 2.4 * dt; d.z += Math.sin(d.a) * 2.4 * dt;
      if (Math.hypot(d.x, d.z) > RR) d.a = Math.atan2(-d.z, -d.x) + (Math.random() - 0.5);
    }
    d.cd -= dt;
    if (state.alive && !state.down && d.cd <= 0 && player.pos.y < 2.4 && Math.hypot(player.pos.x - d.x, player.pos.z - d.z) < 2.2) {
      d.cd = 3; player.vel.y = 13; player.onGround = false; const pa = Math.atan2(player.pos.z - d.z, player.pos.x - d.x); player.vel.x += Math.cos(pa) * 4; player.vel.z += Math.sin(pa) * 4;
      hurt(12, new THREE.Vector3(d.x, 0, d.z)); player.shake = Math.max(player.shake || 0, 0.4); toast('DUST DEVIL'); sfx('boom', 0.35);
    }
    if (!isCli && !state.over) for (const e of enemies) { if (e.dead || e.fly || (e.dvT || 0) > performance.now()) continue; if (Math.hypot(e.root.position.x - d.x, e.root.position.z - d.z) < 2.2) { e.dvT = performance.now() + 1200; damageEnemy(e, 30, false, e.root.position.clone().setY(1), true); if (e.dead) { hzKills++; state.score += 50; if (hzKills % 3 === 1) say('HAZARD KILL', 1.2, '+50 score'); } } }
  }
}
const SWP = { a: 0, spd: 0.5, inited: false, grp: null, beam: null, glow: null, hitT: 0, turns: 0, said: false };
function initSwp() {
  SWP.inited = true; const L = (TH.R || 38) - 3;
  const py = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.7, 6, 10), new THREE.MeshStandardMaterial({ color: 0x2a1a10, metalness: 0.8, roughness: 0.35, emissive: 0x401800 }));
  py.position.set(0, 3, 0); py.castShadow = true; scene.add(py); solids.push(py); colliders.push({ minX: -1.7, maxX: 1.7, minZ: -1.7, maxZ: 1.7, h: 6 });
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.9, 18, 12), new THREE.MeshBasicMaterial({ color: 0xffe070, fog: false })); orb.position.set(0, 6.6, 0); scene.add(orb);
  const g = new THREE.Group(); g.position.y = 0.85; scene.add(g); SWP.grp = g;
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, L - 1.5), new THREE.MeshBasicMaterial({ color: 0xffb030, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); b.position.z = 1.5 + (L - 1.5) / 2; g.add(b); SWP.beam = b;
  const c = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, L - 1.5), new THREE.MeshBasicMaterial({ color: 0xfff4c0, fog: false })); c.position.z = b.position.z; g.add(c);
  const tip = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc050, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 })); tip.scale.set(5, 5, 1); tip.position.z = L; g.add(tip); SWP.tip = tip;
  const hl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd070, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 })); hl.scale.set(7, 7, 1); hl.position.set(0, 6.6, 0); scene.add(hl); SWP.halo = hl;
  for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832, tk = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.04, i % 6 === 0 ? 2.2 : 1.1), new THREE.MeshBasicMaterial({ color: i % 6 === 0 ? 0xffd040 : 0xff8a20, transparent: true, opacity: 0.5, fog: false })); tk.position.set(Math.sin(a) * (L + 1.2), 0.06, Math.cos(a) * (L + 1.2)); tk.rotation.y = a; tk.userData.a = a; scene.add(tk); (SWP.ticks = SWP.ticks || []).push(tk); }
  const f = new THREE.Mesh(new THREE.PlaneGeometry(2.6, L - 1.5), new THREE.MeshBasicMaterial({ color: 0xff8a20, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })); f.rotation.x = -Math.PI / 2; f.position.set(0, -0.78, b.position.z); g.add(f); SWP.glow = f;
}
function stepSwp(dt) {
  if (!SWP.inited) initSwp(); const isCli = NET.mode === 'client'; const L = (TH.R || 38) - 3;
  if (!SWP.said) { SWP.said = true; say('SOLAR BEAM', 2, 'jump over the sweeping beam'); }
  const prev = SWP.a; SWP.a += dt * SWP.spd; if (Math.floor(SWP.a / 6.2832) > Math.floor(prev / 6.2832) && !isCli) { SWP.turns++; SWP.spd = Math.min(1.1, 0.5 + SWP.turns * 0.06); }
  SWP.grp.rotation.y = SWP.a; if (SWP.ticks) for (const tk of SWP.ticks) { let dd = Math.abs(((SWP.a - tk.userData.a) % 6.2832 + 9.4248) % 6.2832 - 3.1416); tk.material.opacity = 0.35 + Math.max(0, 1 - dd / 0.6) * 0.65; tk.scale.x = 1 + Math.max(0, 1 - dd / 0.6) * 1.5; } SWP.halo.material.opacity = 0.65 + Math.sin(performance.now() / 300) * 0.15; SWP.tip.scale.setScalar(4.5 + Math.sin(performance.now() / 110) * 0.7); SWP.beam.material.opacity = 0.75 + Math.sin(performance.now() / 90) * 0.12;
  const sa = Math.sin(SWP.a), ca = Math.cos(SWP.a);
  const hit = (x, z, w) => { const al = x * sa + z * ca, pp = x * ca - z * sa; return al > 1.5 && al < L && Math.abs(pp) < w; };
  SWP.hitT -= dt;
  if (SWP.hitT <= 0 && state.alive && !state.down && hit(player.pos.x, player.pos.z, 0.75) && player.pos.y - 1.7 < 1.1) { SWP.hitT = 0.9; hurt(22 * diff().dmg, new THREE.Vector3(Math.sin(SWP.a), 0, Math.cos(SWP.a))); player.shake = Math.max(player.shake || 0, 0.35); }
  else if (SWP.hitT <= 0 && state.alive && hit(player.pos.x, player.pos.z, 0.75) && player.pos.y - 1.7 >= 1.1 && !SWP.jt) { SWP.jt = 1; state.score += 15; floatText(player.pos.clone().setY(2.2), 'BEAM HOP +15', 'k'); }
  if (SWP.jt && !hit(player.pos.x, player.pos.z, 1.6)) SWP.jt = 0;
  if (!isCli) for (const e of enemies) { if (e.dead || e.fly || (e.swT || 0) > performance.now()) continue; if (hit(e.root.position.x, e.root.position.z, 0.9)) { e.swT = performance.now() + 900; damageEnemy(e, 25, false, e.root.position.clone().setY(1), true); spark(e.root.position.clone().setY(1), 0xffc040, 6, 5); if (e.dead) { state.score += 50; say('HAZARD KILL', 1.2, '+50 score'); } } }
}
const LAVA = { t: 10, ph: 0, lvl: 0, mesh: null, tick: 0.5, inited: false };
function initLava() {
  LAVA.inited = true; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#c03208'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 60; i++) { x.fillStyle = Math.random() < 0.5 ? '#ff8a20' : '#ffd040'; x.globalAlpha = 0.5; x.beginPath(); x.ellipse(Math.random() * 128, Math.random() * 128, 4 + Math.random() * 14, 3 + Math.random() * 8, Math.random() * 3, 0, 7); x.fill(); } x.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(8, 8);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(R * 2 + 20, R * 2 + 20), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.9, fog: false })); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); LAVA.mesh = m; LAVA.tex = tex;
  { const n = 320, pa = new Float32Array(n * 3); for (let i = 0; i < n; i++) pa.set([(Math.random() * 2 - 1) * R, Math.random() * 18, (Math.random() * 2 - 1) * R], i * 3); const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(pa, 3)); LAVA.ash = new THREE.Points(gg, new THREE.PointsMaterial({ color: 0xffa860, size: 0.16, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); LAVA.ash.frustumCulled = false; scene.add(LAVA.ash); }
  const rimM = new THREE.MeshBasicMaterial({ color: 0xffe070, fog: false }); for (const [px, pz, w, d, h] of TH.plats) { for (const [rx, rz, rw, rd] of [[px, pz - d / 2, w, 0.12], [px, pz + d / 2, w, 0.12], [px - w / 2, pz, 0.12, d], [px + w / 2, pz, 0.12, d]]) { const r = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.06, rd), rimM); r.position.set(rx, h + 0.04, rz); scene.add(r); } }
}
const STORM = { list: [], t: 6, gust: 9, rain: null, said: false };
if (TH.storm) {
  const rn = 260, rp = new Float32Array(rn * 6);
  for (let i = 0; i < rn; i++) { const x = (Math.random() * 2 - 1) * R, y = Math.random() * 17, z = (Math.random() * 2 - 1) * R; rp.set([x, y, z, x + 0.12, y - 0.55, z + 0.06], i * 6); }
  const rgeo = new THREE.BufferGeometry(); rgeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rlines = new THREE.LineSegments(rgeo, new THREE.LineBasicMaterial({ color: 0x9ab8e8, transparent: true, opacity: 0.33, blending: THREE.AdditiveBlending, depthWrite: false }));
  rlines.frustumCulled = false; scene.add(rlines); STORM.rain = rlines;
}
const platTop = (x, z, feet) => { let top = 0; for (const c of colliders) if (c.plat && c.h > top && c.h <= feet + 0.4 && x > c.minX - 0.25 && x < c.maxX + 0.25 && z > c.minZ - 0.25 && z < c.maxZ + 0.25) top = c.h; return top; };
// ---------- audio (all synthesized) ----------
let AC = null, master = null, musicGain = null, rev = null, revIn = null;
function audioInit() {
  if (AC) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = settings.vol; master.connect(AC.destination); try { if (window.NeonAudio && NeonAudio.externalBus && NeonAudio.externalBus()) { master.disconnect(); master.connect(NeonAudio.externalBus()); } if (window.NeonAudio && NeonAudio.arena) NeonAudio.arena(MAP); } catch (e) {} try { const len = Math.floor(AC.sampleRate * 1.3), ib = AC.createBuffer(2, len, AC.sampleRate); for (let c = 0; c < 2; c++) { const d = ib.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); } rev = AC.createConvolver(); rev.buffer = ib; revIn = AC.createGain(); revIn.gain.value = 0.28; revIn.connect(rev); rev.connect(master); } catch (e) { rev = null; } musicGain = AC.createGain(); musicGain.gain.value = settings.music ? 0.45 * (settings.musVol === undefined ? 1 : settings.musVol) : 0; musicGain.connect(master);
    const o = AC.createOscillator(), o2 = AC.createOscillator(), g = AC.createGain(); o.type = 'sawtooth'; o.frequency.value = 55; o2.type = 'sine'; o2.frequency.value = 82.5; g.gain.value = 0.022;
    const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 240; o.connect(f); o2.connect(f); f.connect(g); g.connect(master); o.start(); o2.start();
  } catch (e) { AC = null; }
}
function noiseBuf(dur) { const n = Math.floor(AC.sampleRate * dur), b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; }
const WET = { rail: 1.6, magnum: 1.1, minigun: 0.6, rifle: 1, shotgun: 1.4, pistol: 0.8, smg: 0.7, sniper: 1.8, boom: 1.4, gl: 1.2, snipeshot: 1.5, boss: 1.2, shieldbreak: 1, win: 0.8, wave: 0.8, lose: 1, flame: 0.4, powerup: 0.8, die: 0.5 };
function sfx(kind, vol = 1) {
  if (window.NeonAudio && NeonAudio.sfx(kind, vol)) return;
  if (kind === 'baton') kind = 'blade'; if (kind === 'harpoon') kind = 'bow'; if (kind === 'sunder') kind = 'rail'; if (kind === 'tremor') kind = 'blast';
  if (kind === 'lmg') kind = 'rifle'; if (kind === 'asg') kind = 'shotgun'; if (kind === 'wasp') kind = 'gl'; if (kind === 'burst') kind = 'rifle'; if (kind === 'xbow') kind = 'bow'; if (kind === 'rico') kind = 'magnum'; if (kind === 'horn') kind = 'gl'; if (kind === 'vortex') kind = 'gl'; if (kind === 'rang') kind = 'bow'; if (kind === 'nova') kind = 'gl'; if (kind === 'dmr') kind = 'rifle'; if (kind === 'shred') kind = 'shotgun'; if (kind === 'cryo') kind = 'smg'; if (kind === 'siphon') kind = 'magnum'; if (kind === 'breaker') kind = 'rifle'; if (kind === 'arc2') kind = 'magnum'; if (kind === 'reaper') kind = 'magnum'; if (kind === 'havoc') kind = 'rifle'; if (kind === 'cinder') kind = 'rifle'; if (kind === 'spot') kind = 'smg'; if (kind === 'long') kind = 'magnum'; if (kind === 'freeze') kind = 'rifle'; if (kind === 'bounty') kind = 'magnum'; if (kind === 'shove') kind = 'shotgun'; if (kind === 'sapper') kind = 'magnum'; if (kind === 'spin') kind = 'rifle'; if (kind === 'flak') kind = 'gl'; if (kind === 'rush') kind = 'rifle'; if (kind === 'echo') kind = 'smg'; if (kind === 'carom') kind = 'magnum'; if (kind === 'pulse') kind = 'smg'; if (kind === 'cascade') kind = 'rifle'; if (kind === 'anvil') kind = 'rifle'; if (kind === 'scav') kind = 'rifle';
  if (!AC) return; const t0 = AC.currentTime; const out = AC.createGain(); out.gain.value = vol * settings.sfx; out.connect(master); const RV = 0.965 + Math.random() * 0.07; if (rev && settings.quality !== 'low' && WET[kind]) { const sd = AC.createGain(); sd.gain.value = WET[kind]; out.connect(sd); sd.connect(revIn); }
  const noise = (dur, f0, f1, gain) => { const s = AC.createBufferSource(); s.buffer = noiseBuf(dur); const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(f1, t0 + dur); const g = AC.createGain(); g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur); s.connect(f); f.connect(g); g.connect(out); s.start(t0); };
  const tone = (f0, f1, dur, gain, type = 'sine', delay = 0) => { const o = AC.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0 * RV, t0 + delay); o.frequency.exponentialRampToValueAtTime(f1 * RV, t0 + delay + dur); const g = AC.createGain(); g.gain.setValueAtTime(gain, t0 + delay); g.gain.exponentialRampToValueAtTime(0.001, t0 + delay + dur); o.connect(g); g.connect(out); o.start(t0 + delay); o.stop(t0 + delay + dur); };
  const crack = (gain, dur = 0.03, fc = 2600) => { const s = AC.createBufferSource(); s.buffer = noiseBuf(dur + 0.02); const f = AC.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = fc; const gg = AC.createGain(); gg.gain.setValueAtTime(gain, t0); gg.gain.exponentialRampToValueAtTime(0.001, t0 + dur); s.connect(f); f.connect(gg); gg.connect(out); s.start(t0); };
  const click = (delay, fc, gain, dur = 0.03) => { const s = AC.createBufferSource(); s.buffer = noiseBuf(dur + 0.02); const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fc; f.Q.value = 3; const gg = AC.createGain(); gg.gain.setValueAtTime(gain, t0 + delay); gg.gain.exponentialRampToValueAtTime(0.001, t0 + delay + dur); s.connect(f); f.connect(gg); gg.connect(out); s.start(t0 + delay); };
  const thump = (f0, f1, dur, gain) => tone(f0, f1, dur, gain, 'sine');
  if (kind === 'minigun') { crack(0.6, 0.015, 3000); thump(150, 50, 0.06, 0.7); noise(0.07, 5000, 600, 0.5); click(0.02, 2500, 0.15, 0.01); }
  else if (kind === 'magnum') { crack(1.0, 0.03, 2200); noise(0.2, 4500, 300, 0.9); thump(140, 35, 0.25, 1.1); tone(70, 30, 0.3, 0.6); noise(0.6, 1000, 100, 0.2); }
  else if (kind === 'rail') { tone(1800, 200, 0.25, 0.5, 'sawtooth'); tone(90, 30, 0.5, 0.9); crack(0.8, 0.04, 1200); noise(0.5, 6000, 200, 0.5); tone(3200, 900, 0.12, 0.2, 'square', 0.03); }
  else if (kind === 'rifle') { crack(0.9, 0.03); noise(0.14, 6500, 500, 0.8); thump(170, 40, 0.14, 0.95); tone(65, 28, 0.28, 0.6); noise(0.7, 1100, 120, 0.22); click(0.05, 3000, 0.12, 0.02); }
  else if (kind === 'shotgun') { crack(1.1, 0.045, 1800); noise(0.4, 4200, 180, 1.2); thump(120, 28, 0.32, 1.1); tone(52, 24, 0.4, 0.8); noise(0.9, 900, 90, 0.25); click(0.42, 1300, 0.5, 0.05); click(0.5, 900, 0.7, 0.07); click(0.62, 1700, 0.5, 0.04); }
  else if (kind === 'pistol') { crack(0.8, 0.02, 3200); noise(0.11, 5200, 500, 0.7); thump(240, 70, 0.1, 0.75); noise(0.35, 1500, 200, 0.12); }
  else if (kind === 'smg') { crack(0.7, 0.018, 3600); noise(0.09, 6000, 700, 0.6); thump(210, 60, 0.07, 0.6); click(0.03, 4200, 0.12, 0.012); }
  else if (kind === 'sniper') { crack(1.2, 0.05, 1500); noise(0.55, 3200, 110, 1.3); thump(95, 26, 0.5, 1.2); tone(2400, 500, 0.1, 0.25, 'sawtooth'); noise(1.4, 800, 70, 0.3); click(0.7, 1500, 0.55, 0.04); click(0.82, 700, 0.7, 0.08); click(0.98, 1900, 0.55, 0.04); }
  else if (kind === 'gl') { noise(0.2, 2200, 200, 0.8); tone(140, 40, 0.18, 0.9); tone(420, 160, 0.14, 0.4, 'square'); tone(300, 600, 0.08, 0.2, 'triangle', 0.22); }
  else if (kind === 'flame') { noise(0.3, 1600, 500, 0.55); tone(70, 55, 0.3, 0.3, 'sawtooth'); }
  else if (kind === 'snipeshot') { tone(2200, 300, 0.3, 0.5, 'sawtooth'); noise(0.3, 4000, 300, 0.7); tone(120, 40, 0.3, 0.7); }
  else if (kind === 'bow') { tone(1400, 300, 0.18, 0.5, 'sawtooth'); tone(300, 120, 0.2, 0.5, 'sine'); noise(0.15, 5000, 1200, 0.3); }
  else if (kind === 'arc') { tone(1800, 200, 0.12, 0.5, 'sawtooth'); crack(0.8, 0.05, 4200); noise(0.12, 8000, 900, 0.4); tone(90, 45, 0.18, 0.4, 'square'); }
  else if (kind === 'overheat') { noise(0.9, 7000, 1500, 0.7); tone(900, 200, 0.5, 0.25, 'sawtooth'); tone(120, 60, 0.4, 0.3, 'square'); }
  else if (kind === 'acid') { noise(0.35, 6500, 1800, 0.35); tone(220, 90, 0.25, 0.15, 'sawtooth'); }
  else if (kind === 'killding') { tone(1500, 1900, 0.09, 0.3, 'triangle'); tone(2300, 2600, 0.12, 0.18, 'sine'); }
  else if (kind === 'heartbeat') { thump(70, 40, 0.14, 0.9); tone(60, 35, 0.12, 0.6, 'sine', 0.16); }
  else if (kind === 'sting') { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 0.22, 'triangle', i * 0.09)); }
  else if (kind === 'blade') { noise(0.22, 7000, 900, 0.55); tone(500, 1400, 0.1, 0.25, 'sawtooth'); tone(180, 90, 0.12, 0.3, 'square', 0.02); }
  else if (kind === 'turret' || kind === 'mine') { click(0, 1500, 0.6, 0.03); tone(300, 200, 0.12, 0.3, 'square'); }
  else if (kind === 'pull') { tone(70, 260, 1.6, 0.5, 'sawtooth'); tone(140, 520, 1.6, 0.25, 'sine', 0.1); noise(1.6, 300, 2400, 0.35); }
  else if (kind === 'blast') { tone(110, 28, 0.9, 0.9, 'sine'); tone(220, 40, 0.6, 0.5, 'sawtooth'); noise(0.7, 3000, 120, 0.8); }
  else if (kind === 'latch') { tone(260, 90, 0.14, 0.6, 'square'); noise(0.12, 900, 250, 0.5); tone(520, 180, 0.1, 0.25, 'triangle', 0.04); }
  else if (kind === 'lock') { tone(900, 1500, 0.5, 0.18, 'sine'); tone(1500, 1500, 0.04, 0.2, 'square', 0.45); }
  else if (kind === 'shield') { tone(1400, 900, 0.07, 0.3, 'triangle'); noise(0.05, 6000, 2000, 0.2); }
  else if (kind === 'shieldbreak') { noise(0.5, 6000, 500, 0.8); tone(900, 120, 0.4, 0.6, 'sawtooth'); tone(1800, 200, 0.3, 0.3, 'square'); }
  else if (kind === 'ui') { tone(700, 1100, 0.05, 0.22, 'triangle'); tone(1400, 1600, 0.03, 0.08, 'sine', 0.03); }
  else if (kind === 'powerup') { [440, 554, 659, 880].forEach((f, i) => tone(f, f * 1.02, 0.14, 0.35, 'triangle', i * 0.07)); }
  else if (kind === 'boom') { noise(1.1, 1500, 60, 1.6); tone(70, 22, 0.9, 1.2, 'sine'); }
  else if (kind === 'reload') { click(0, 2000, 0.55, 0.025); click(0.12, 800, 0.7, 0.07); click(0.7, 1500, 0.6, 0.03); click(0.78, 600, 0.8, 0.08); click(1.05, 2400, 0.5, 0.05); click(1.12, 1100, 0.6, 0.06); }
  else if (kind === 'empty') { click(0, 1800, 0.6, 0.02); click(0.02, 900, 0.4, 0.03); }
  else if (kind === 'hit') tone(1200, 800, 0.06, 0.35, 'triangle');
  else if (kind === 'headshot') tone(1800, 1100, 0.1, 0.45, 'triangle');
  else if (kind === 'die') { noise(0.5, 2000, 100, 0.8); tone(300, 40, 0.45, 0.7, 'sawtooth'); }
  else if (kind === 'hurt') { tone(160, 70, 0.22, 0.9, 'square'); noise(0.15, 800, 200, 0.5); }
  else if (kind === 'enemyshot') tone(700, 180, 0.2, 0.5, 'sawtooth');
  else if (kind === 'pickup') tone(600, 1200, 0.15, 0.4);
  else if (kind === 'wave') { tone(220, 440, 0.4, 0.5, 'sawtooth'); tone(600, 1200, 0.15, 0.4, 'sine', 0.3); }
  else if (kind === 'step') noise(0.06, 500, 200, 0.18);
  else if (kind === 'zoom') tone(800, 1000, 0.05, 0.15, 'square');
  else if (kind === 'coin') tone(1300, 1900, 0.09, 0.3, 'triangle');
  else if (kind === 'buy') { tone(500, 900, 0.1, 0.4, 'triangle'); tone(900, 1500, 0.14, 0.4, 'triangle', 0.09); }
  else if (kind === 'armor') { tone(300, 650, 0.22, 0.45, 'triangle'); }
  else if (kind === 'deny') tone(180, 120, 0.15, 0.4, 'square');
  else if (kind === 'boss') { noise(1.0, 1800, 80, 1.2); tone(80, 32, 0.9, 1.0, 'sawtooth'); tone(160, 50, 0.7, 0.5, 'square', 0.1); }
  else if (kind === 'lose') { tone(330, 70, 1.1, 0.6, 'sawtooth'); noise(0.8, 900, 80, 0.5); }
  else if (kind === 'win') { [523, 659, 784, 1047].forEach((f, i) => tone(f, f * 1.01, 0.35, 0.45, 'triangle', i * 0.16)); }
  else if (kind === 'combo') tone(700, 1000, 0.07, 0.25, 'square');
  else if (kind === 'phase') { tone(400, 100, 0.7, 0.5, 'sawtooth'); tone(600, 150, 0.5, 0.3, 'square', 0.08); noise(0.7, 2500, 200, 0.4); }

}


document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('.btn,.chip,.mapc,.item,summary,.nv,#menuTools button')) { audioInit(); if (AC) sfx('ui', 0.5); } }, true);
// ---------- procedural music (step sequencer) ----------
const MUS = { step: 0, next: 0, run: false };
const ROOTS = [55, 43.65, 65.41, 49];
const ARP = [1, 1.189, 1.498, 1.782];
function musOsc(t, f, dur, type, gain, cut) {
  const o = AC.createOscillator(), g = AC.createGain(), fl = AC.createBiquadFilter(); o.type = type; o.frequency.setValueAtTime(f, t); fl.type = 'lowpass'; fl.frequency.value = cut;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(fl); fl.connect(g); g.connect(musicGain); o.start(t); o.stop(t + dur + 0.02);
}
function musNoise(t, dur, gain, hp) {
  const s = AC.createBufferSource(); s.buffer = noiseBuf(dur); const f = AC.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp; const g = AC.createGain();
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(musicGain); s.start(t);
}
function musicTick() {
  if (!AC || !MUS.run || AC.state !== 'running') return;
  const bossE = enemies.find((o) => o.type === 'boss' && !o.dead); const boss = !!bossE || (state.wave > 0 && isBossWave(state.wave)); const ph = bossE ? (bossE.chanT ? 3 : (bossE.phase2 || bossE.enraged) ? 2 : bossE.warn2 ? 1 : 0) : 0; const low = state.alive && state.hp < state.maxHp * 0.3; const bpm = ph === 3 ? 168 : boss ? (ph >= 1 ? 152 : 142) : 112, eighth = 30 / bpm;
  if (MUS.next < AC.currentTime) MUS.next = AC.currentTime + 0.05;
  while (MUS.next < AC.currentTime + 0.3) {
    const s = MUS.step, t = MUS.next, bar = Math.floor(s / 8) % 4, pos = s % 8, root = ROOTS[bar] * (MAP === 'foundry' ? 0.84 : MAP === 'dunes' ? 1.12 : MAP === 'neon' ? 1.2 : MAP === 'glacier' ? 0.94 : 1);
    if (pos % 2 === 0) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.14); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18); o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + 0.2); }
    musOsc(t, root * (pos % 4 === 3 ? 2 : 1), eighth * 0.95, 'sawtooth', 0.3, 320);
    if (pos % 2 === 1) musNoise(t, 0.04, 0.12, 6000);
    if (pos === 4) musNoise(t, 0.12, 0.3, 1800);
    if (state.wave >= 3 || boss) musOsc(t, root * 4 * ARP[(s * 3 + bar) % 4], eighth * 0.8, 'triangle', boss ? 0.1 : 0.06, 2400);
    if (MAP === 'dunes' && pos % 2 === 0 && (s >> 3) % 2 === 1) musOsc(t, root * 8 * ARP[(s >> 1) % 4], eighth * 1.6, 'sine', 0.07, 3000);
    if (MAP === 'neon' && pos % 4 === 2) musOsc(t, root * 4 * ARP[(s + bar) % 4], eighth * 0.6, 'square', 0.04, 3200);
    if (MAP === 'glacier' && pos === 0) musOsc(t, root * 2, eighth * 7, 'sine', 0.09, 1800);
    if (MAP === 'foundry' && pos === 0) musOsc(t, root * 0.5, eighth * 6, 'sawtooth', 0.22, 160);
    if (MAP === 'frost' && pos === 0) musOsc(t, root * 6 * ARP[bar % 4], eighth * 5, 'sine', 0.07, 2600);
    if (MAP === 'storm' && pos === 6) musNoise(t, 0.3, 0.08, 900);
    if (MAP === 'lava' && pos === 0) musOsc(t, root * 0.5, eighth * 6, 'sawtooth', 0.2, 140);
    if (MAP === 'tide' && pos === 4) musOsc(t, root * 3 * ARP[(s + 1) % 4], eighth * 1.4, 'sine', 0.08, 2200);
    if (MAP === 'nexus' && pos % 4 === 1) musOsc(t, root * 4 * ARP[(s * 2 + bar) % 4], eighth * 0.5, 'square', 0.035, 3400);
    if (bossE && bossE.sig === 5) { if (pos === 0) { musOsc(t, root * 0.25, eighth * 7, 'sine', 0.5, 140); musOsc(t, root * 0.375, eighth * 7, 'sine', 0.28, 160); } if (pos === 6) musOsc(t, root * 1.5 * ARP[bar % 4], eighth * 1.6, 'triangle', 0.12, 1800); if (pos % 4 === 2) musNoise(t, 0.2, 0.1, 500); }
    if (MAP === 'horizon' && pos === 0) musOsc(t, root * 3 * ARP[(bar + 2) % 4], eighth * 6, 'sine', 0.08, 2000);
    if (MAP === 'horizon' && pos === 4) musOsc(t, root * 2, eighth * 3, 'triangle', 0.06, 1400);
    if (ph >= 1 && pos % 2 === 0) musOsc(t, root * 0.5, eighth * 0.9, 'sawtooth', 0.14, 200);
    if (ph === 3 && pos % 2 === 1) musOsc(t, root * 2, eighth * 0.5, 'square', 0.07, 1600);
    if (ph === 3) musNoise(t, 0.03, 0.1, 5000);
    if (low && (pos === 0 || pos === 3)) musOsc(t, pos === 0 ? 78 : 62, eighth * 0.8, 'sine', 0.5, 300);
    if (state.wave >= 7 && pos % 2 === 1) musOsc(t, root * 8 * ARP[(s * 5 + bar) % 4], eighth * 0.5, 'square', 0.025, 3200);
    if (state.wave >= 5 && pos % 4 === 2) musNoise(t, 0.05, 0.1, 7000);
    MUS.next += eighth; MUS.step++;
  }
}
setInterval(musicTick, 90);
function setMusic(on) { MUS.run = on; }

// ---------- weapons ----------
const SVGP = { eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', bow: '<path d="M6 3c8 4 8 14 0 18"/><path d="M6 3v18" stroke-width="1"/><path d="M4 12h16M17 9l3 3-3 3"/>', blade: '<path d="M20 3L9 14l1 1L21 4zM8 15l-4 4M6 13l5 5" fill="currentColor"/>', turret: '<rect x="6" y="14" width="12" height="6" rx="1" fill="currentColor"/><rect x="9" y="8" width="6" height="6" fill="currentColor"/><path d="M15 11h7" stroke-width="3"/>', mine: '<ellipse cx="12" cy="15" rx="9" ry="4" fill="currentColor"/><path d="M12 4v6M6 7l3 3M18 7l-3 3"/>','play': '<path d="M7 4l13 8-13 8z" fill="currentColor"/>', 'wave': '<path d="M2 9c3-3 5 3 8 0s5 3 8 0 3 0 4 0M2 15c3-3 5 3 8 0s5 3 8 0 3 0 4 0"/>', 'star': '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.400 9.300l6-.7z" fill="currentColor"/>', 'heart': '<path d="M12 21C5 15 3 11 3 8a4.500 4.500 0 018-2.800A4.500 4.500 0 0121 8c0 3-2 7-9 13z" fill="currentColor"/>', 'coin': '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9 9.500h4.500a1.800 1.800 0 010 3.500H9.500a1.800 1.800 0 000 3.500H15"/>', 'enemy': '<rect x="5" y="7" width="14" height="11" rx="3"/><circle cx="9.500" cy="12" r="1.500" fill="currentColor"/><circle cx="14.500" cy="12" r="1.500" fill="currentColor"/><path d="M12 7V3M9 21h6"/>', 'flame': '<path d="M12 22c-5 0-7-4-6-8 1-3 3-4 3-7 3 2 4 4 4 6 1-1 2-2 2-4 3 3 4 6 4 8 0 3-3 5-7 5z" fill="currentColor"/>', 'bolt': '<path d="M13 2L4 14h7l-1 8 9-12h-7z" fill="currentColor"/>', 'shield': '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" fill="currentColor"/>', 'plus': '<path d="M12 5v14M5 12h14" stroke-width="4"/>', 'target': '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.500" fill="currentColor"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5"/>', 'bomb': '<circle cx="11" cy="14" r="7" fill="currentColor"/><path d="M15 7l3-3M17 3l3 1"/>', 'inf': '<path d="M7 8c-4 0-4 8 0 8 4 0 6-8 10-8 4 0 4 8 0 8-4 0-6-8-10-8z"/>', 'cal': '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>', 'boss': '<path d="M5 4c0 5 1 6 3 7M19 4c0 5-1 6-3 7"/><circle cx="12" cy="15" r="6.500" fill="currentColor"/><circle cx="9.500" cy="14" r="1.400" fill="#000"/><circle cx="14.500" cy="14" r="1.400" fill="#000"/>', 'flag': '<path d="M6 21V4M6 5h12l-3 4 3 4H6"/>', 'smile': '<circle cx="12" cy="12" r="9"/><path d="M8 14c1 2 3 3 4 3s3-1 4-3"/><circle cx="9" cy="9.500" r="1" fill="currentColor"/><circle cx="15" cy="9.500" r="1" fill="currentColor"/>', 'meh': '<circle cx="12" cy="12" r="9"/><path d="M8 15h8"/><circle cx="9" cy="9.500" r="1" fill="currentColor"/><circle cx="15" cy="9.500" r="1" fill="currentColor"/>', 'angry': '<circle cx="12" cy="12" r="9"/><path d="M8 16c1-1.500 3-2 4-2s3 .5 4 2M7 8l4 2M17 8l-4 2"/>', 'skull': '<path d="M12 3a8 8 0 00-5 14v3h10v-3a8 8 0 00-5-14z" fill="currentColor"/><circle cx="9" cy="11" r="2" fill="#000"/><circle cx="15" cy="11" r="2" fill="#000"/>', 'gun': '<path d="M3 9h14l2 2v3h-6l-1 4H8l1-4H3z" fill="currentColor"/>', 'smg': '<path d="M2 9h15l3 2v3h-5v6h-3v-6H8v4H5v-4H2z" fill="currentColor"/>', 'rifle': '<path d="M1 11h16l2-2h4v4h-4l-2 1H9l-1 5H5l1-5H1z" fill="currentColor"/>', 'shotgun': '<path d="M1 10h18l3 2v2H8l-1 4H4l1-4H1z" fill="currentColor"/>', 'sniper': '<circle cx="8" cy="7" r="3"/><path d="M0 12h22v2H9l-1 5H5l1-5H0zM8 10v2"/>', 'zoom': '<circle cx="10" cy="10" r="6"/><path d="M15 15l6 6"/>', 'reload': '<path d="M20 12a8 8 0 11-3-6.200M20 3v5h-5"/>', 'jump': '<path d="M12 20V6M6 12l6-6 6 6"/>', 'swap': '<path d="M4 8h14l-3-3M20 16H6l3 3"/>', 'cart': '<path d="M2 3h3l3 12h11l2-8H6"/><circle cx="9" cy="20" r="1.600" fill="currentColor"/><circle cx="18" cy="20" r="1.600" fill="currentColor"/>', 'medkit': '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M12 10v7M8.500 13.500h7"/>', 'ammo': '<path d="M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9"/>', 'dmg': '<path d="M4 20L18 6l-2-2 5-1-1 5-2-2L6 22z" fill="currentColor"/>', 'rate': '<path d="M4 6l7 6-7 6zM13 6l7 6-7 6z" fill="currentColor"/>', 'rage': '<path d="M12 3l3 7 7 1-5 5 2 7-7-4-7 4 2-7-5-5 7-1z" fill="currentColor"/>', 'check': '<path d="M4 12l5 5L20 6" stroke-width="4"/>', 'full': '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 'pause': '<path d="M8 5v14M16 5v14" stroke-width="4"/>', 'revive': '<path d="M12 21C5 15 3 11 3 8a4.500 4.500 0 018-2.800A4.500 4.500 0 0121 8c0 3-2 7-9 13z"/><path d="M12 8v6M9 11h6"/>', 'frost': '<path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17M9 4.2l3 3 3-3M9 19.8l3-3 3 3M2.5 10.4l4.2.8-2.2 3.6M21.5 13.6l-4.2-.8 2.2-3.6M21.5 10.4l-4.2.8 2.2 3.6M2.5 13.6l4.2-.8-2.2 3.6"/>', 'warp': '<path d="M3 5l7 7-7 7M11 5l7 7-7 7M21 5v14"/>', 'pull': '<circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M4 4l4 4M8 5.5V8H5.5M20 4l-4 4M16 5.5V8h2.5M4 20l4-4M8 18.5V16H5.5M20 20l-4-4M16 18.5V16h2.5"/>'};
window.SVGP = SVGP;
function I(n, c) { return '<svg class="sv' + (c ? ' ' + c : '') + '" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (SVGP[n] || '') + '</svg>'; }
const WEAPONS = {
  pistol: { name: 'Pistol', mag: 12, rate: 0.24, dmg: 26, pellets: 1, spread: 0.008, recoil: 0.05, reload: 1.1, auto: false, res: 120, zoom: 0, fall: [18, 45, 0.55] },
  smg: { name: 'SMG', mag: 36, rate: 0.068, dmg: 14, pellets: 1, spread: 0.02, recoil: 0.026, reload: 1.6, auto: true, res: 300, zoom: 0, cost: 150, fall: [12, 30, 0.45] },
  rifle: { name: 'Rifle', mag: 30, rate: 0.095, dmg: 22, pellets: 1, spread: 0.006, recoil: 0.035, reload: 1.5, auto: true, res: 260, zoom: 0, fall: [22, 55, 0.6] },
  shotgun: { name: 'Shotgun', mag: 6, rate: 0.85, dmg: 13, pellets: 9, spread: 0.055, recoil: 0.11, reload: 2.1, auto: false, res: 72, zoom: 0, cost: 250, fall: [6, 20, 0.25] },
  gl: { name: 'Grenade Launcher', mag: 4, rate: 0.9, dmg: 150, pellets: 1, spread: 0.004, recoil: 0.12, reload: 2.2, auto: false, res: 32, zoom: 0, cost: 450, kind: 'gl' },
  flame: { name: 'Flamethrower', mag: 100, rate: 0.055, dmg: 7, pellets: 1, spread: 0.0, recoil: 0.006, reload: 2.4, auto: true, res: 320, zoom: 0, cost: 400, kind: 'flame' },
  bow: { name: 'Energy Bow', mag: 6, rate: 0.7, dmg: 80, pellets: 1, spread: 0.0, recoil: 0.06, reload: 1.6, auto: false, res: 54, zoom: 0, cost: 300, kind: 'bow' },
  blade: { name: 'Plasma Blade', mag: 99, rate: 0.42, dmg: 70, pellets: 1, spread: 0, recoil: 0.04, reload: 0.1, auto: true, res: 0, zoom: 0, cost: 250, kind: 'blade' },
  turret: { name: 'Auto Turret', mag: 1, rate: 0.8, dmg: 0, pellets: 1, spread: 0, recoil: 0, reload: 1.2, auto: false, res: 4, zoom: 0, cost: 400, kind: 'turret' },
  mine: { name: 'Proximity Mine', mag: 1, rate: 0.6, dmg: 0, pellets: 1, spread: 0, recoil: 0, reload: 1, auto: false, res: 6, zoom: 0, cost: 300, kind: 'mine' },
  arc: { name: 'Arc Caster', mag: 18, rate: 0.5, dmg: 30, pellets: 1, spread: 0, recoil: 0.05, reload: 1.9, auto: false, res: 90, zoom: 0, cost: 500, kind: 'arc' },
  minigun: { name: 'Minigun', mag: 120, rate: 0.042, dmg: 9, pellets: 1, spread: 0.03, recoil: 0.012, reload: 3.2, auto: true, res: 360, zoom: 0, cost: 600, fall: [14, 35, 0.45] },
  magnum: { name: 'Magnum', mag: 6, rate: 0.5, dmg: 72, pellets: 1, spread: 0.003, recoil: 0.14, reload: 2.0, auto: false, res: 48, zoom: 0, cost: 220, fall: [15, 40, 0.5] },
  xbow: { name: 'Crossbow', mag: 4, rate: 0.95, dmg: 115, pellets: 1, spread: 0.0, recoil: 0.08, reload: 2.0, auto: false, res: 36, zoom: 0, cost: 350, kind: 'xbow' },
  rico: { name: 'Ricochet', mag: 6, rate: 0.55, dmg: 38, pellets: 1, spread: 0.004, recoil: 0.1, reload: 1.7, auto: false, res: 60, zoom: 0, cost: 320, kind: 'rico' },
  horn: { name: 'Hornet', mag: 4, rate: 0.7, dmg: 34, pellets: 1, spread: 0, recoil: 0.12, reload: 1.9, auto: false, res: 24, zoom: 0, cost: 480, kind: 'horn' },
  burst: { name: 'Burst Rifle', mag: 30, rate: 0.4, dmg: 24, pellets: 1, spread: 0.005, recoil: 0.04, reload: 1.6, auto: true, res: 210, zoom: 0, cost: 400, kind: 'burst', fall: [20, 45, 0.6] },
  baton: { name: 'Shock Baton', mag: 99, rate: 0.28, dmg: 45, pellets: 1, spread: 0, recoil: 0.03, reload: 0.1, auto: true, res: 0, zoom: 0, cost: 200, kind: 'blade' },
  rail: { name: 'Railgun', mag: 3, rate: 1.1, dmg: 110, pellets: 1, spread: 0, recoil: 0.15, reload: 2.4, auto: false, res: 24, zoom: 0, cost: 650, kind: 'rail' },
  sniper: { name: 'Sniper', mag: 5, rate: 1.35, dmg: 120, pellets: 1, spread: 0.001, recoil: 0.16, reload: 2.4, auto: false, res: 45, zoom: 3.2, cost: 350, fall: [50, 120, 0.85] },
  vortex: { name: 'Vortex Launcher', mag: 2, rate: 1.3, dmg: 55, pellets: 1, spread: 0, recoil: 0.16, reload: 2.8, auto: false, res: 10, zoom: 0, cost: 700, kind: 'vortex' },
  glaive: { name: 'Breach Glaive', mag: 3, rate: 0.8, dmg: 40, pellets: 1, spread: 0, recoil: 0.08, reload: 1.8, auto: false, res: 18, zoom: 0, cost: 420, kind: 'rang' },
  dmr: { name: 'Marksman DMR', mag: 12, rate: 0.32, dmg: 52, pellets: 1, spread: 0.002, recoil: 0.09, reload: 1.9, auto: false, res: 84, zoom: 1.8, cost: 420, fall: [30, 70, 0.7] },
  scav: { name: 'Scavenger', mag: 6, rate: 0.34, dmg: 26, pellets: 1, spread: 0.012, recoil: 0.026, reload: 1.7, auto: true, res: 36, zoom: 0, cost: 800, kind: 'scav' },
  anvil: { name: 'Anvil', mag: 9, rate: 0.45, dmg: 20, pellets: 1, spread: 0.006, recoil: 0.03, reload: 2.0, auto: false, res: 54, zoom: 0, cost: 740, kind: 'anvil' },
  cascade: { name: 'Cascade', mag: 10, rate: 0.4, dmg: 22, pellets: 1, spread: 0.008, recoil: 0.032, reload: 1.9, auto: false, res: 60, zoom: 0, cost: 780, kind: 'cascade' },
  pulse: { name: 'Pulse', mag: 40, rate: 0.1, dmg: 7, pellets: 1, spread: 0.02, recoil: 0.012, reload: 2.2, auto: true, res: 200, zoom: 0, cost: 760, kind: 'pulse' },
  carom: { name: 'Carom', mag: 8, rate: 0.55, dmg: 26, pellets: 1, spread: 0.007, recoil: 0.04, reload: 2.1, auto: false, res: 48, zoom: 0, cost: 800, kind: 'carom' },
  harpoon: { name: 'Harpoon', mag: 8, rate: 0.62, dmg: 18, pellets: 1, spread: 0.006, recoil: 0.05, reload: 2.2, auto: false, res: 48, zoom: 0, cost: 760, kind: 'harpoon' },
  sunder: { name: 'Sunder', mag: 6, rate: 0.8, dmg: 24, pellets: 1, spread: 0.005, recoil: 0.07, reload: 2.3, auto: false, res: 36, zoom: 0, cost: 820, kind: 'sunder' },
  tremor: { name: 'Tremor', mag: 7, rate: 0.7, dmg: 20, pellets: 1, spread: 0.008, recoil: 0.06, reload: 2.2, auto: false, res: 42, zoom: 0, cost: 800, kind: 'tremor' },
  echo: { name: 'Echo', mag: 14, rate: 0.34, dmg: 20, pellets: 1, spread: 0.014, recoil: 0.022, reload: 1.9, auto: true, res: 84, zoom: 0, cost: 720, kind: 'echo' },
  rush: { name: 'Rush', mag: 12, rate: 0.42, dmg: 24, pellets: 1, spread: 0.009, recoil: 0.03, reload: 1.8, auto: false, res: 72, zoom: 0, cost: 700, kind: 'rush' },
  flak: { name: 'Flak', mag: 5, rate: 0.75, dmg: 40, pellets: 1, spread: 0.006, recoil: 0.05, reload: 2.2, auto: false, res: 30, zoom: 0, cost: 820, kind: 'flak' },
  grinder: { name: 'Grinder', mag: 60, rate: 0.26, dmg: 9, pellets: 1, spread: 0.032, recoil: 0.012, reload: 3.0, auto: true, res: 240, zoom: 0, cost: 780, kind: 'spin' },
  sapper: { name: 'Sapper', mag: 6, rate: 0.55, dmg: 12, pellets: 1, spread: 0.008, recoil: 0.045, reload: 1.9, auto: false, res: 36, zoom: 0, cost: 760, kind: 'sapper' },
  bruiser: { name: 'Bruiser', mag: 6, rate: 0.75, dmg: 12, pellets: 8, spread: 0.052, recoil: 0.105, reload: 2.2, auto: false, res: 54, zoom: 0, cost: 740, kind: 'shove' },
  prospector: { name: 'Prospector', mag: 8, rate: 0.34, dmg: 22, pellets: 1, spread: 0.01, recoil: 0.03, reload: 1.7, auto: false, res: 48, zoom: 0, cost: 720, kind: 'bounty' },
  shiver: { name: 'Shiver', mag: 12, rate: 0.26, dmg: 12, pellets: 1, spread: 0.012, recoil: 0.02, reload: 1.6, auto: true, res: 72, zoom: 0, cost: 660, kind: 'freeze' },
  longshot: { name: 'Longshot', mag: 6, rate: 0.7, dmg: 30, pellets: 1, spread: 0.004, recoil: 0.05, reload: 2.0, auto: false, res: 36, zoom: 0, cost: 700, kind: 'long' },
  spotter: { name: 'Spotter', mag: 20, rate: 0.14, dmg: 10, pellets: 1, spread: 0.018, recoil: 0.018, reload: 1.5, auto: true, res: 120, zoom: 0, cost: 580, kind: 'spot', fall: [15, 35, 0.5] },
  cinder: { name: 'Cinder', mag: 14, rate: 0.22, dmg: 18, pellets: 1, spread: 0.016, recoil: 0.025, reload: 1.6, auto: true, res: 84, zoom: 0, cost: 600, kind: 'cinder' },
  havoc: { name: 'Havoc', mag: 12, rate: 0.3, dmg: 34, pellets: 1, spread: 0.012, recoil: 0.035, reload: 1.7, auto: true, res: 72, zoom: 0, cost: 640, kind: 'havoc' },
  reaper: { name: 'Reaper', mag: 10, rate: 0.42, dmg: 40, pellets: 1, spread: 0.008, recoil: 0.03, reload: 1.6, auto: false, res: 60, zoom: 0, cost: 680, kind: 'reaper' },
  tempest: { name: 'Tempest', mag: 18, rate: 0.26, dmg: 30, pellets: 1, spread: 0.01, recoil: 0.02, reload: 1.7, auto: true, res: 108, zoom: 0, cost: 620, kind: 'arc2' },
  breaker: { name: 'Breaker', mag: 24, rate: 0.12, dmg: 14, pellets: 1, spread: 0.014, recoil: 0.03, reload: 1.8, auto: true, res: 144, zoom: 0, cost: 560, kind: 'breaker' },
  siphon: { name: 'Siphon', mag: 16, rate: 0.22, dmg: 30, pellets: 1, spread: 0.006, recoil: 0.05, reload: 1.9, auto: false, res: 96, zoom: 0, cost: 700, kind: 'siphon' },
  cryo: { name: 'Cryo Lance', mag: 20, rate: 0.13, dmg: 13, pellets: 1, spread: 0.012, recoil: 0.028, reload: 1.7, auto: true, res: 140, zoom: 0, cost: 520, kind: 'cryo' },
  shred: { name: 'Shredder', mag: 24, rate: 0.16, dmg: 9, pellets: 5, spread: 0.045, recoil: 0.045, reload: 2.0, auto: true, res: 144, zoom: 0, cost: 500 },
  nova: { name: 'Nova Cannon', mag: 4, rate: 0.9, dmg: 70, pellets: 1, spread: 0, recoil: 0.2, reload: 2.4, auto: false, res: 16, zoom: 0, cost: 550, kind: 'nova' },
  lmg: { name: 'Bastion LMG', mag: 80, rate: 0.088, dmg: 16, pellets: 1, spread: 0.022, recoil: 0.02, reload: 3.4, auto: true, res: 240, zoom: 0, cost: 550, fall: [20, 50, 0.55] },
  asg: { name: 'Mule Auto-Shotgun', mag: 10, rate: 0.36, dmg: 11, pellets: 7, spread: 0.058, recoil: 0.09, reload: 2.5, auto: true, res: 60, zoom: 0, cost: 460 },
  wasp: { name: 'Wasp', mag: 6, rate: 0.55, dmg: 30, pellets: 1, spread: 0, recoil: 0.1, reload: 1.8, auto: false, res: 30, zoom: 0, cost: 520, kind: 'horn' }
};
const ORDER = ['pistol', 'smg', 'rifle', 'shotgun', 'sniper', 'gl', 'flame', 'bow', 'arc', 'blade', 'turret', 'mine', 'magnum', 'minigun', 'rail', 'burst', 'baton', 'xbow', 'rico', 'horn', 'vortex', 'glaive', 'nova', 'dmr', 'cryo', 'siphon', 'breaker', 'tempest', 'reaper', 'havoc', 'cinder', 'spotter', 'longshot', 'shiver', 'prospector', 'bruiser', 'sapper', 'grinder', 'flak', 'rush', 'echo', 'carom', 'harpoon', 'sunder', 'tremor', 'pulse', 'cascade', 'anvil', 'scav', 'shred', 'lmg', 'asg', 'wasp'];
const state = { hp: 100, maxHp: 100, armor: 0, coins: 0, salvage: 0, mods: {}, score: 0, wave: 0, alive: false, phase: 'menu', cur: 'rifle', ammo: {}, fireT: 0, reloadT: 0, switchT: 0, kills: 0, over: false, betweenT: 0, toSpawn: 0, bossPending: false, waveClear: false, zoomed: false, combo: 0, comboT: 0, bestCombo: 0, dmgLvl: 0, hpLvl: 0, rateLvl: 0, unlocked: { pistol: true, rifle: true, smg: false, shotgun: false, sniper: false, gl: false, flame: false }, skills: {}, time: 0, shots: 0, hits: 0, headshots: 0 };
function effMag(k) { return Math.ceil(WEAPONS[k].mag * (state.mods && state.mods.mag ? 1.5 : 1)); }
function refillAmmo() { ORDER.forEach((k) => { if (state.unlocked[k]) state.ammo[k] = { mag: effMag(k), res: WEAPONS[k].res }; else state.ammo[k] = { mag: effMag(k), res: WEAPONS[k].res }; }); }
refillAmmo();

const mats = {
  dark: new THREE.MeshStandardMaterial({ color: 0x4a5060, roughness: 0.45, metalness: 0.75, flatShading: true }),
  gun: new THREE.MeshStandardMaterial({ color: 0x7d879b, roughness: 0.38, metalness: 0.85, flatShading: true }),
  accent: new THREE.MeshBasicMaterial({ color: 0xff8a3d }),
  sleeve: new THREE.MeshStandardMaterial({ color: 0x4a4436, roughness: 0.9, flatShading: true }),
  glove: new THREE.MeshStandardMaterial({ color: 0x2c2620, roughness: 0.9, flatShading: true }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6a4325, roughness: 0.8, flatShading: true }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc8a038, roughness: 0.3, metalness: 0.9, flatShading: true })
};
function box(w, h, d, m, x, y, z, parent) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); if (parent) parent.add(b); return b; }
function cyl(r, l, m, x, y, z, parent, seg = 10) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, seg), m); c.rotation.x = Math.PI / 2; c.position.set(x, y, z); if (parent) parent.add(c); return c; }
const muzzleLight = new THREE.PointLight(0xffb060, 0, 10, 1.8); muzzleLight.position.set(0.22, -0.1, -0.9); camera.add(muzzleLight);
const boomLight = new THREE.PointLight(0xff9040, 0, 22, 1.6); scene.add(boomLight); let boomT = 0;
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const CACHE = TH.high ? (() => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshStandardMaterial({ color: 0xffc94a, emissive: 0xffb020, emissiveIntensity: 1.0, flatShading: true })); m.position.set(0, 3.75, 0); const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc94a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 })); gl.scale.set(2.2, 2.2, 1); m.add(gl); scene.add(m); return m; })() : null;
function addFlash(g, s, x, y, z) {
  const tex = flashSheet.tex.clone(); tex.needsUpdate = true;
  tex.repeat.set(1 / flashSheet.cols, 1);
  const grp = new THREE.Group();
  for (let i = 0; i < 2; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.4 * s, 0.4 * s), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    p.rotation.z = i * 0.9; grp.add(p);
  }
  grp.userData.light = muzzleLight; grp.userData.tex = tex;
  grp.position.set(x, y, z); grp.visible = false; g.add(grp); g.userData.flash = grp;
}
function hands(g, fx, fz, rx, rz) {
  const lh = new THREE.Group(); box(0.09, 0.09, 0.22, mats.sleeve, 0, -0.05, 0.12, lh); box(0.08, 0.07, 0.12, mats.glove, 0, 0, 0, lh); lh.position.set(fx, -0.06, fz); g.add(lh); g.userData.lh = lh; g.userData.lh0 = lh.position.clone();
  const rh = new THREE.Group(); box(0.09, 0.1, 0.3, mats.sleeve, 0.01, -0.06, 0.14, rh); box(0.08, 0.09, 0.1, mats.glove, 0, 0, 0, rh); rh.position.set(rx, -0.13, rz); g.add(rh); g.userData.rh = rh; g.userData.rh0 = rh.position.clone();
}
function buildPistol() {
  const g = new THREE.Group();
  box(0.055, 0.08, 0.28, mats.gun, 0, 0, 0, g);
  cyl(0.02, 0.12, mats.dark, 0, 0.01, -0.19, g);
  const slide = box(0.06, 0.045, 0.24, mats.dark, 0, 0.055, 0, g); g.userData.slide = slide;
  box(0.05, 0.14, 0.07, mats.dark, 0, -0.1, 0.08, g).rotation.x = 0.18;
  box(0.012, 0.012, 0.03, mats.accent, 0, 0.085, -0.1, g);
  const mag = box(0.04, 0.1, 0.05, mats.gun, 0, -0.15, 0.09, g); g.userData.mag = mag;
  box(0.012, 0.02, 0.012, mats.accent, 0, 0.09, 0.1, g); box(0.012, 0.02, 0.012, mats.accent, 0, 0.09, -0.12, g); box(0.07, 0.012, 0.1, mats.dark, 0, 0.0, -0.1, g); const hammer = box(0.02, 0.04, 0.02, mats.dark, 0, 0.07, 0.15, g); hammer.rotation.x = -0.5; g.userData.hammer = hammer;
  hands(g, 0, 0.1, 0, 0.06);
  addFlash(g, 0.7, 0, 0.01, -0.27);
  g.userData.muzzle = new THREE.Vector3(0, 0.01, -0.27);
  return g;
}
function buildArc() {
  const g = new THREE.Group();
  const vm = new THREE.MeshStandardMaterial({ color: 0xb05aff, roughness: 0.35, metalness: 0.5, emissive: 0x5a2adf, emissiveIntensity: 0.7, flatShading: true });
  box(0.07, 0.1, 0.42, mats.gun, 0, 0, 0, g);
  cyl(0.03, 0.26, mats.dark, 0, 0.01, -0.32, g);
  box(0.014, 0.05, 0.16, vm, 0.032, 0.025, -0.5, g); box(0.014, 0.05, 0.16, vm, -0.032, 0.025, -0.5, g);
  box(0.05, 0.05, 0.1, mats.dark, 0, 0.01, -0.42, g);
  const mag = box(0.045, 0.18, 0.07, vm, 0, -0.14, -0.02, g); mag.rotation.x = 0.12; g.userData.mag = mag;
  box(0.06, 0.06, 0.16, mats.dark, 0, -0.02, 0.26, g);
  box(0.05, 0.12, 0.07, mats.dark, 0, -0.1, 0.14, g).rotation.x = 0.2;
  box(0.014, 0.02, 0.2, vm, 0, 0.06, -0.1, g);
  const ch = box(0.025, 0.025, 0.06, mats.brass, 0.045, 0.045, 0.02, g); g.userData.ch = ch;
  hands(g, -0.02, -0.22, 0, 0.14);
  addFlash(g, 0.8, 0, 0.01, -0.58);
  g.userData.muzzle = new THREE.Vector3(0, 0.01, -0.58);
  return g;
}
function buildSmg() {
  const g = new THREE.Group();
  box(0.07, 0.1, 0.42, mats.gun, 0, 0, 0, g);
  cyl(0.024, 0.3, mats.dark, 0, 0.01, -0.34, g);
  box(0.05, 0.05, 0.1, mats.dark, 0, 0.01, -0.52, g);
  const mag = box(0.045, 0.22, 0.07, mats.dark, 0, -0.15, -0.02, g); mag.rotation.x = 0.12; g.userData.mag = mag;
  box(0.06, 0.06, 0.16, mats.dark, 0, -0.02, 0.26, g); // stock
  box(0.05, 0.12, 0.07, mats.dark, 0, -0.1, 0.14, g).rotation.x = 0.2;
  box(0.014, 0.02, 0.2, mats.accent, 0, 0.06, -0.1, g);
  box(0.05, 0.012, 0.36, mats.dark, 0, 0.065, -0.14, g); box(0.012, 0.03, 0.012, mats.accent, 0, 0.09, -0.3, g); box(0.012, 0.03, 0.012, mats.accent, 0, 0.09, 0.06, g); box(0.02, 0.05, 0.12, mats.dark, 0.045, 0.02, -0.12, g); const ch = box(0.025, 0.025, 0.06, mats.brass, 0.045, 0.045, 0.02, g); g.userData.ch = ch; box(0.05, 0.05, 0.04, mats.dark, 0, -0.02, 0.36, g);
  hands(g, -0.02, -0.22, 0, 0.14);
  addFlash(g, 0.8, 0, 0.01, -0.58);
  g.userData.muzzle = new THREE.Vector3(0, 0.01, -0.58);
  return g;
}
function buildRifle() {
  const g = new THREE.Group();
  box(0.07, 0.1, 0.55, mats.gun, 0, 0, 0, g);
  cyl(0.022, 0.5, mats.dark, 0, 0.02, -0.5, g);
  box(0.05, 0.05, 0.14, mats.dark, 0, 0.02, -0.76, g);
  box(0.075, 0.13, 0.25, mats.wood, 0, -0.03, 0.4, g);
  box(0.05, 0.2, 0.08, mats.dark, 0, -0.14, 0.02, g).rotation.x = 0.25;
  const mag = box(0.045, 0.16, 0.06, mats.dark, 0, -0.13, 0.18, g); mag.rotation.x = -0.3; g.userData.mag = mag;
  box(0.04, 0.05, 0.12, mats.dark, 0, 0.09, -0.05, g);
  box(0.012, 0.012, 0.1, mats.accent, 0, 0.12, -0.05, g);
  box(0.09, 0.09, 0.28, mats.dark, 0, -0.01, -0.3, g);
  box(0.05, 0.015, 0.3, mats.dark, 0, 0.075, -0.1, g); box(0.014, 0.05, 0.014, mats.accent, 0, 0.1, -0.52, g); box(0.014, 0.04, 0.014, mats.accent, 0, 0.1, 0.12, g); box(0.025, 0.025, 0.07, mats.brass, 0.045, 0.03, 0.05, g); box(0.07, 0.03, 0.22, mats.dark, 0, -0.04, -0.52, g); const ch = box(0.02, 0.025, 0.05, mats.dark, 0.048, 0.045, 0.08, g); g.userData.ch = ch;
  hands(g, -0.03, -0.3, 0.02, 0.2);
  addFlash(g, 1, 0, 0.02, -0.86);
  g.userData.muzzle = new THREE.Vector3(0, 0.02, -0.86);
  return g;
}
function buildShotgun() {
  const g = new THREE.Group();
  box(0.08, 0.11, 0.42, mats.gun, 0, 0, 0.05, g);
  cyl(0.03, 0.75, mats.dark, 0, 0.03, -0.45, g); cyl(0.03, 0.75, mats.dark, 0, -0.03, -0.45, g);
  const pump = box(0.1, 0.08, 0.22, mats.wood, 0, -0.09, -0.35, g); g.userData.pump = pump;
  box(0.08, 0.13, 0.3, mats.wood, 0, -0.04, 0.42, g);
  box(0.02, 0.025, 0.04, mats.accent, 0, 0.08, -0.82, g);
  box(0.02, 0.02, 0.5, mats.dark, 0, -0.07, -0.4, g); box(0.09, 0.012, 0.35, mats.dark, 0, 0.065, -0.2, g); for (let i = 0; i < 3; i++) box(0.03, 0.03, 0.05, mats.brass, -0.05, -0.02, 0.2 + i * 0.05, g);
  hands(g, 0, -0.35, 0.02, 0.2);
  addFlash(g, 1.6, 0, 0, -0.9);
  g.userData.muzzle = new THREE.Vector3(0, 0, -0.9);
  return g;
}
function buildSniper() {
  const g = new THREE.Group();
  box(0.07, 0.1, 0.6, mats.gun, 0, 0, 0.05, g);
  cyl(0.024, 0.85, mats.dark, 0, 0.02, -0.6, g);
  box(0.05, 0.06, 0.12, mats.dark, 0, 0.02, -1.04, g); // muzzle brake
  const scope = cyl(0.035, 0.3, mats.dark, 0, 0.115, -0.05, g, 12); scope.rotation.x = Math.PI / 2;
  box(0.02, 0.05, 0.03, mats.dark, 0, 0.075, -0.12, g); box(0.02, 0.05, 0.03, mats.dark, 0, 0.075, 0.03, g);
  const lensT = new THREE.MeshBasicMaterial({ color: 0x77e0ff });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.03, 12), lensT); lens.position.set(0, 0.115, 0.11); g.add(lens);
  box(0.08, 0.13, 0.3, mats.wood, 0, -0.04, 0.48, g); // stock
  box(0.05, 0.16, 0.08, mats.dark, 0, -0.14, 0.16, g).rotation.x = 0.25;
  const mag = box(0.05, 0.12, 0.09, mats.dark, 0, -0.12, -0.05, g); g.userData.mag = mag;
  const bolt = box(0.1, 0.025, 0.025, mats.brass, 0.06, 0.03, 0.1, g); g.userData.bolt = bolt;
  box(0.01, 0.2, 0.01, mats.dark, 0.05, -0.12, -0.6, g).rotation.z = 0.5; box(0.01, 0.2, 0.01, mats.dark, -0.05, -0.12, -0.6, g).rotation.z = -0.5; box(0.1, 0.03, 0.1, mats.dark, 0, 0.05, 0.3, g);
  hands(g, -0.02, -0.42, 0.02, 0.18);
  addFlash(g, 1.8, 0, 0.02, -1.12);
  g.userData.muzzle = new THREE.Vector3(0, 0.02, -1.12);
  return g;
}
function buildGL() {
  const g = new THREE.Group();
  box(0.1, 0.12, 0.45, mats.gun, 0, 0, 0.05, g);
  const drum = cyl(0.085, 0.2, mats.dark, 0, 0.0, -0.05, g, 12); g.userData.drum = drum;
  cyl(0.055, 0.5, mats.dark, 0, 0.02, -0.5, g, 12);
  cyl(0.065, 0.06, mats.accent, 0, 0.02, -0.78, g, 12);
  box(0.07, 0.14, 0.25, mats.wood, 0, -0.05, 0.36, g);
  box(0.05, 0.16, 0.08, mats.dark, 0, -0.13, 0.12, g).rotation.x = 0.25;
  box(0.02, 0.05, 0.02, mats.accent, 0, 0.1, -0.2, g); box(0.012, 0.07, 0.012, mats.dark, 0, 0.12, 0.02, g);
  hands(g, 0, -0.3, 0.02, 0.17);
  addFlash(g, 1.6, 0, 0.02, -0.85);
  g.userData.muzzle = new THREE.Vector3(0, 0.02, -0.85);
  return g;
}
function buildFlame() {
  const g = new THREE.Group();
  box(0.09, 0.1, 0.5, mats.gun, 0, 0, 0.05, g);
  cyl(0.035, 0.55, mats.dark, 0, 0.02, -0.5, g, 10);
  cyl(0.05, 0.1, mats.accent, 0, 0.02, -0.8, g, 10);
  const pilot = box(0.025, 0.025, 0.025, new THREE.MeshBasicMaterial({ color: 0x66aaff }), 0, 0.06, -0.86, g); g.userData.pilot = pilot;
  const tank = cyl(0.1, 0.34, mats.dark, 0, -0.1, 0.12, g, 14); const tank2 = cyl(0.1, 0.34, mats.gun, 0.12, -0.1, 0.12, g, 14);
  box(0.09, 0.03, 0.3, mats.accent, 0.06, -0.01, 0.12, g);
  box(0.05, 0.16, 0.08, mats.dark, 0, -0.13, 0.15, g).rotation.x = 0.2;
  hands(g, 0, -0.3, 0.02, 0.2);
  addFlash(g, 1.4, 0, 0.02, -0.92);
  g.userData.muzzle = new THREE.Vector3(0, 0.02, -0.9);
  return g;
}
const cyanM = new THREE.MeshBasicMaterial({ color: 0x40e8ff });
function buildBow() {
  const g = new THREE.Group(); box(0.04, 0.16, 0.06, mats.dark, 0, 0, -0.1, g);
  const up = box(0.025, 0.34, 0.03, mats.gun, 0, 0.2, -0.16, g); up.rotation.x = 0.35; const lo = box(0.025, 0.34, 0.03, mats.gun, 0, -0.2, -0.16, g); lo.rotation.x = -0.35;
  box(0.006, 0.7, 0.006, cyanM, 0, 0, -0.03, g); const arrow = cyl(0.008, 0.5, cyanM, 0, 0.0, -0.3, g, 6); const tip = box(0.03, 0.03, 0.06, cyanM, 0, 0, -0.58, g);
  hands(g, 0, -0.1, 0.02, 0.2); addFlash(g, 1.0, 0, 0, -0.6); g.userData.muzzle = new THREE.Vector3(0, 0, -0.6); return g;
}
function buildBlade() {
  const g = new THREE.Group(); box(0.045, 0.05, 0.22, mats.dark, 0, -0.02, 0.05, g); box(0.1, 0.03, 0.03, mats.accent, 0, 0, -0.06, g);
  const bl = box(0.025, 0.04, 0.8, cyanM, 0, 0.0, -0.5, g); const core = box(0.012, 0.045, 0.78, new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, 0, -0.5, g);
  g.rotation.z = 0; hands(g, 0, 0.0, 0.02, 0.1); addFlash(g, 0.8, 0, 0, -0.9); g.userData.muzzle = new THREE.Vector3(0, 0, -0.9); return g;
}
function buildTurretKit() {
  const g = new THREE.Group(); box(0.18, 0.12, 0.18, mats.gun, 0, -0.02, -0.15, g); cyl(0.03, 0.22, mats.dark, 0, 0.04, -0.34, g, 8); box(0.05, 0.05, 0.05, mats.accent, 0, 0.1, -0.12, g);
  hands(g, 0, -0.1, 0.02, 0.2); addFlash(g, 0.5, 0, 0.04, -0.46); g.userData.muzzle = new THREE.Vector3(0, 0.04, -0.46); return g;
}
function buildMineKit() {
  const g = new THREE.Group(); cyl(0.11, 0.05, mats.dark, 0, -0.02, -0.18, g, 14).rotation.x = 0; box(0.03, 0.03, 0.03, new THREE.MeshBasicMaterial({ color: 0xff3a3a }), 0, 0.02, -0.18, g);
  hands(g, 0, -0.1, 0.02, 0.2); addFlash(g, 0.4, 0, 0, -0.3); g.userData.muzzle = new THREE.Vector3(0, 0, -0.3); return g;
}

// ---------- 12aa: laser gate hazard (waves 3+, not PvP; each client hurts its own player, host/solo hurt enemies) ----------
const LG = { len: 20, ph: 0, cyc: 0, tickP: 0, tickE: 0, mode: 'off' };
LG.grp = new THREE.Group(); LG.grp.visible = false; scene.add(LG.grp);
{ const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 1.6, 10), new THREE.MeshStandardMaterial({ color: 0x20242e, emissive: 0xff2a2a, emissiveIntensity: 0.4 })); pil.position.y = 0.8; LG.grp.add(pil);
  LG.mat = new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending });
  LG.beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, LG.len), LG.mat); LG.beam.position.set(0, 0.55, -LG.len / 2); LG.arm = new THREE.Group(); LG.arm.add(LG.beam); LG.arm.position.y = 0; LG.grp.add(LG.arm); LG.arm2 = LG.arm.clone(); LG.arm2.rotation.y = Math.PI; }
LG.grp.add(LG.arm2);
function laserTick(dt, t) {
  if (!LG.px && LG.px !== 0) { const free = (x, z) => !colliders.some((c) => c.maxX > x - 2.2 && c.minX < x + 2.2 && c.maxZ > z - 2.2 && c.minZ < z + 2.2); let best = [0, 0]; const cand = [[0, 0]]; for (let r = 4; r <= 16; r += 4) for (let k = 0; k < 8; k++) cand.push([Math.round(Math.cos(k * 0.785) * r), Math.round(Math.sin(k * 0.785) * r)]); for (const c of cand) if (free(c[0], c[1])) { best = c; break; } LG.px = best[0]; LG.pz = best[1]; LG.grp.position.set(LG.px, 0, LG.pz); }
  const live = !isPvp() && state.phase === 'play' && !state.over && (state.wave || 1) >= 3 && !state.waveBreak;
  LG.grp.visible = live; if (!live) return;
  LG.cyc = (LG.cyc + dt) % 13; const c = LG.cyc; const mode = c < 6 ? 'off' : c < 8 ? 'warn' : 'on'; LG.mode = mode;
  const spd = mode === 'on' ? 0.9 : 0.25; LG.ph += dt * spd; LG.arm.rotation.y = LG.ph; LG.arm2.rotation.y = LG.ph + Math.PI;
  LG.beam.visible = LG.arm2.children[0].visible = mode !== 'off';
  LG.mat.opacity = mode === 'warn' ? 0.12 + 0.1 * Math.abs(Math.sin(t * 14)) : 0.85; LG.beam.scale.x = LG.arm2.children[0].scale.x = mode === 'on' ? 1 : 0.4;
  if (mode !== 'on') return;
  LG.tickP -= dt; LG.tickE -= dt;
  const hitD = (px, pz) => { for (const A of [LG.ph, LG.ph + Math.PI]) { const dx = -Math.sin(A), dz = -Math.cos(A); const rx = px - LG.px, rz = pz - LG.pz; const along = rx * dx + rz * dz; if (along < 0 || along > LG.len) continue; const perp = Math.abs(rx * dz - rz * dx); if (perp < 0.6) return true; } return false; };
  if (LG.tickP <= 0 && state.alive && !state.down && player.pos.y < 1.7 + 0.9 && hitD(player.pos.x, player.pos.z)) { LG.tickP = 0.45; hurt(14, 'laser'); player.shake = Math.max(player.shake, 0.2); toast('LASER GATE - jump it'); }
  LG.dodgeCd = (LG.dodgeCd || 0) - dt; if (LG.dodgeCd <= 0 && state.alive && !state.down && player.pos.y >= 1.7 + 0.9 && hitD(player.pos.x, player.pos.z)) { LG.dodgeCd = 1.5; state.coins += 5; state.score += 50; save.meta.dodges = (save.meta.dodges || 0) + 1; state.dodges = (state.dodges || 0) + 1; try { persist(); } catch (er) {} floatText(player.pos.clone().setY(1.2), 'GATE DODGE +5', 'k'); sfx('ui', 0.5); updateHud(); }
  if (LG.tickE <= 0 && NET.mode !== 'client') { LG.tickE = 0.4; for (const e of enemies) { if (e.dead) continue; if (hitD(e.root.position.x, e.root.position.z)) damageEnemy(e, 18, false, e.root.position.clone().setY(1), true); } }
}

// ---------- 12ai: supply drop (local per player; once per wave from wave 2) ----------
const SD = { t: 0, wave: -1, crate: null, fall: 0, x: 0, z: 0 };
SD.grp = new THREE.Group(); SD.grp.visible = false; scene.add(SD.grp);
{ const cr = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), new THREE.MeshStandardMaterial({ color: 0x2c4a2a, emissive: 0x39ff7a, emissiveIntensity: 0.5, roughness: 0.6 })); cr.position.y = 0.35; SD.crate = cr; SD.grp.add(cr);
  const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 40, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0x39ff7a, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })); bm.position.y = 20; SD.beam = bm; SD.grp.add(bm); }
function supplyTick(dt, t) {
  const live = !isPvp() && state.phase === 'play' && !state.over && !state.waveBreak && state.alive;
  if (!live) { SD.grp.visible = false; return; }
  if (SD.wave !== state.wave) { SD.wave = state.wave; SD.t = state.wave >= 2 ? 20 : -1; SD.grp.visible = false; SD.fall = 0; }
  if (SD.t > 0) { SD.t -= dt; if (SD.t <= 0) {
    let x = 0, z = 0; let sd = (state.wave * 7919 + 104729) % 2147483647; const sr = () => { sd = (sd * 48271) % 2147483647; return sd / 2147483647; }; for (let k = 0; k < 40; k++) { x = (sr() - 0.5) * 40; z = (sr() - 0.5) * 40; if (!colliders.some((c) => c.maxX > x - 1.5 && c.minX < x + 1.5 && c.maxZ > z - 1.5 && c.minZ < z + 1.5)) break; }
    SD.x = x; SD.z = z; SD.fall = 1; SD.grp.position.set(x, 0, z); SD.grp.visible = true; toast('SUPPLY DROP - green beam on the map'); sfx('ui', 0.7); } }
  if (!SD.grp.visible) return;
  if (SD.fall > 0) { SD.fall = Math.max(0, SD.fall - dt * 0.5); SD.crate.position.y = 0.35 + SD.fall * 25; }
  SD.beam.material.opacity = 0.25 + 0.15 * Math.sin(t * 5); SD.crate.rotation.y += dt * 0.6;
  if (SD.fall <= 0 && Math.hypot(player.pos.x - SD.x, player.pos.z - SD.z) < 1.6) { SD.grp.visible = false; SD.t = -1; state.drops = (state.drops || 0) + 1; refillAmmo(); state.armor = Math.min(100, (state.armor || 0) + 40); state.coins += 25; floatText(player.pos.clone().setY(1.3), 'SUPPLY +AMMO +ARMOR +25c', 'k'); say('SUPPLY DROP', 1.2, 'ammo, armor, coins'); sfx('powerup', 0.6); updateHud(); }
}

// ---------- 12aq: boss SHOCKWAVE (host timing, broadcast to clients; each client hurts its own player, jump it) ----------
const SW = { cd: 9, mode: 'off', t: 0, r: 0, x: 0, z: 0, hit: false };
SW.ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 64), new THREE.MeshBasicMaterial({ color: 0xff4fd8, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); SW.ring.rotation.x = -Math.PI / 2; SW.ring.visible = false; scene.add(SW.ring);
SW.tele = new THREE.Mesh(new THREE.RingGeometry(0.0, 1, 40), new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })); SW.tele.rotation.x = -Math.PI / 2; SW.tele.visible = false; scene.add(SW.tele);
function swStart(x, z) { if (SW.mode !== 'off') return; SW.mode = 'tele'; SW.t = 1; SW.x = x; SW.z = z; SW.hit = false; SW.tele.position.set(x, 0.06, z); SW.ring.position.set(x, 0.08, z); SW.tele.visible = true; say('SHOCKWAVE', 1, 'jump!'); sfx('boss', 0.5); }
function swTick(dt, t) {
  const boss = NET.mode !== 'client' ? enemies.find((o) => o.type === 'boss' && !o.dead) : null;
  if (boss && state.phase === 'play' && !state.over) { SW.cd -= dt; if (SW.cd <= 0 && SW.mode === 'off') { SW.cd = 11 + Math.random() * 3; swStart(boss.root.position.x, boss.root.position.z); if (NET.mode === 'host') netBroadcast({ t: 'sw', x: r2(boss.root.position.x), z: r2(boss.root.position.z) }); } }
  if (SW.mode === 'off') return;
  if (SW.mode === 'tele') { SW.t -= dt; const k = 1 - Math.max(0, SW.t); SW.tele.scale.setScalar(2 + k * 3); SW.tele.material.opacity = 0.2 + 0.2 * Math.abs(Math.sin(t * 16)); if (SW.t <= 0) { SW.mode = 'ring'; SW.r = 1; SW.tele.visible = false; SW.ring.visible = true; sfx('boom', 0.6); } return; }
  const prev = SW.r; SW.r += dt * 14; SW.ring.scale.setScalar(SW.r); SW.ring.material.opacity = Math.max(0.1, 0.9 - SW.r / 34);
  const d = Math.hypot(player.pos.x - SW.x, player.pos.z - SW.z);
  if (!SW.hit && state.alive && !state.down && d > prev - 0.8 && d < SW.r + 0.8 && player.pos.y < 2.0) { SW.hit = true; hurt(22, 'shockwave'); player.shake = Math.max(player.shake, 0.4); toast('SHOCKWAVE - jump it'); }
  if (SW.r > 30) { SW.mode = 'off'; SW.ring.visible = false; }
}
const weapons = { bow: buildBow(), blade: buildBlade(), turret: buildTurretKit(), mine: buildMineKit(), pistol: buildPistol(), smg: buildSmg(), rifle: buildRifle(), shotgun: buildShotgun(), sniper: buildSniper(), gl: buildGL(), flame: buildFlame(), arc: buildArc() };
(function () { const tint = (g, hex, em, sc) => { g.traverse((o) => { if (!o.isMesh || !o.material) return; o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.color && m.emissive && m.emissive.getHex() !== 0 && m.emissiveIntensity > 0.3) { m.emissive.setHex(em); m.color.setHex(em); } else if (m.color && hex !== null) m.color.offsetHSL(0, 0, 0).lerp(new THREE.Color(hex), 0.45); }); }); if (sc) g.scale.multiplyScalar(sc); return g; };
  weapons.minigun = tint(buildSmg(), 0x6a3a3a, 0xff7a30, 1); weapons.magnum = tint(buildPistol(), 0x8a8a96, 0xffcf40, 1); weapons.rail = tint(buildSniper(), 0x3a3a6a, 0xff3a8a, 1); weapons.dmr = tint(buildRifle(), 0x3a5a4a, 0x40ffb0, 1); weapons.shred = tint(buildShotgun(), 0x5a3a5a, 0xff40d0, 1);
  weapons.baton = tint(buildBlade(), 0x4a5a7a, 0x40c8ff, 1);
  weapons.scav = tint(buildSmg(), 0x14352a, 0x7dffb0, 1); { const g = weapons.scav; const em = new THREE.MeshStandardMaterial({ color: 0x7dffb0, emissive: 0x7dffb0, emissiveIntensity: 1.6 }); const hook = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.01, 6, 12, Math.PI * 1.3), em); hook.position.set(0, 0.06, -0.3); g.add(hook); for (let i = 0; i < 2; i++) { const t3 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.02), em); t3.position.set((i ? 1 : -1) * 0.045, 0.02, -0.18); g.add(t3); } const can = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.07, 8), em); can.position.set(0, -0.03, -0.2); g.add(can); }
  weapons.anvil = tint(buildSmg(), 0x3a2a30, 0xffc8e0, 1); { const g = weapons.anvil; const em = new THREE.MeshStandardMaterial({ color: 0xffc8e0, emissive: 0xffc8e0, emissiveIntensity: 1.5 }); const blk = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.12), em); blk.position.set(0, 0.02, -0.26); g.add(blk); for (let i = 0; i < 2; i++) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.07, 0.012), em); leg.position.set((i ? 1 : -1) * 0.04, -0.03, -0.24); g.add(leg); } const stud = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), em); stud.position.set(0, 0.08, -0.2); g.add(stud); }
  weapons.cascade = tint(buildSmg(), 0x1e2440, 0x7a9cff, 1); { const g = weapons.cascade; const em = new THREE.MeshStandardMaterial({ color: 0x7a9cff, emissive: 0x7a9cff, emissiveIntensity: 1.7 }); for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05 - i * 0.012, 0.012, 0.02), em); b.position.set(0, 0.075, -0.14 - i * 0.045); g.add(b); } const tip2 = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.09, 8), em); tip2.rotation.x = -Math.PI / 2; tip2.position.set(0, 0.03, -0.34); g.add(tip2); }
  weapons.pulse = tint(buildSmg(), 0x3a3520, 0xffe9a0, 1); { const g = weapons.pulse; const em = new THREE.MeshStandardMaterial({ color: 0xffe9a0, emissive: 0xffb040, emissiveIntensity: 1.5 }); for (let i = 0; i < 4; i++) { const v = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 6), em); v.position.set(0, 0.06, -0.1 - i * 0.055); v.rotation.z = Math.PI / 2; g.add(v); } const core = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.05), em); core.position.set(0, 0.02, -0.3); g.add(core); }
  weapons.carom = tint(buildSmg(), 0x33300f, 0xe0ff3a, 1); { const g = weapons.carom; const em = new THREE.MeshStandardMaterial({ color: 0xe0ff3a, emissive: 0xe0ff3a, emissiveIntensity: 1.7 }); for (let i = 0; i < 3; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), em); d.position.set((i - 1) * 0.035, 0.035, -0.24 - i * 0.02); g.add(d); } const rail = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.16), em); rail.position.set(0, 0.075, -0.2); g.add(rail); }
  weapons.echo = tint(buildSmg(), 0x103a36, 0x3dffd0, 1); { const g = weapons.echo; const em = new THREE.MeshStandardMaterial({ color: 0x3dffd0, emissive: 0x3dffd0, emissiveIntensity: 1.7 }); for (let i = 0; i < 2; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.045 + i * 0.03, 0.008, 6, 14), em); r.position.set(0, 0.03, -0.2 - i * 0.09); g.add(r); } const fin = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.05, 0.1), em); fin.position.set(0, 0.08, -0.14); g.add(fin); }
  weapons.rush = tint(buildSmg(), 0x3a1016, 0xff2a3a, 1); { const g = weapons.rush; const em = new THREE.MeshStandardMaterial({ color: 0xff2a3a, emissive: 0xff2a3a, emissiveIntensity: 1.7 }); const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.09, 0.05), em); gauge.position.set(0.055, 0.03, -0.2); g.add(gauge); const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.1, 8), em); tip.rotation.x = Math.PI / 2; tip.position.set(0, 0.03, -0.34); g.add(tip); const bar = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.02, 0.14), em); bar.position.set(-0.05, 0.06, -0.2); g.add(bar); }
  weapons.flak = tint(buildSmg(), 0x3a2a10, 0xffb02a, 1); { const g = weapons.flak; const em = new THREE.MeshStandardMaterial({ color: 0xffb02a, emissive: 0xffb02a, emissiveIntensity: 1.6 }); const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.16, 10), em); tube.rotation.x = Math.PI / 2; tube.position.set(0, 0.03, -0.26); g.add(tube); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 6, 14), em); ring.position.set(0, 0.03, -0.33); g.add(ring); const pip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), em); pip.position.set(0, 0.09, -0.18); g.add(pip); }
  weapons.grinder = tint(buildSmg(), 0x33323f, 0xdcd8ff, 1); { const g = weapons.grinder; const em = new THREE.MeshStandardMaterial({ color: 0xdcd8ff, emissive: 0xdcd8ff, emissiveIntensity: 1.4 }); for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.036 + i * 0.006, 0.008, 6, 12), em); b.rotation.x = Math.PI / 2; b.position.set(0, 0.03, -0.14 - i * 0.06); g.add(b); } const dr = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 10), em); dr.rotation.x = Math.PI / 2; dr.position.set(0, 0.02, -0.32); g.add(dr); }
  weapons.sapper = tint(buildSmg(), 0x2a3410, 0xb0ff2a, 1); { const g = weapons.sapper; const em = new THREE.MeshStandardMaterial({ color: 0xb0ff2a, emissive: 0xb0ff2a, emissiveIntensity: 1.8 }); const can = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.11, 8), em); can.rotation.x = Math.PI / 2; can.position.set(0, 0.02, -0.22); g.add(can); const bl = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.06, 0.03), em); bl.position.set(0, -0.05, -0.18); g.add(bl); }
  weapons.bruiser = tint(buildShotgun(), 0x3a2410, 0xff7a2a, 1); { const g = weapons.bruiser; const em = new THREE.MeshStandardMaterial({ color: 0xff7a2a, emissive: 0xff7a2a, emissiveIntensity: 1.6 }); const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.07, 10), em); brake.rotation.x = Math.PI / 2; brake.position.set(0, 0.045, -0.3); g.add(brake); const pad = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.02), em); pad.position.set(0, 0.02, -0.1); g.add(pad); }
  weapons.prospector = tint(buildRifle(), 0x3a2c10, 0xffd23f, 1); { const g = weapons.prospector; const em = new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xffd23f, emissiveIntensity: 1.7 }); const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.014, 14), em); disc.rotation.x = Math.PI / 2; disc.position.set(0, 0.03, -0.3); g.add(disc); }
  weapons.shiver = tint(buildRifle(), 0x18384a, 0x9fe8ff, 1); { const g = weapons.shiver; const em = new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x9fe8ff, emissiveIntensity: 2.0 }); for (let i = 0; i < 3; i++) { const shard = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.07, 6), em); shard.rotation.x = -Math.PI / 2; shard.position.set(-0.03 + i * 0.03, 0.03 + (i % 2) * 0.02, -0.4); g.add(shard); } }
  weapons.longshot = tint(buildSniper(), 0x1a2a3a, 0x40e8ff, 1); { const g = weapons.longshot; const em = new THREE.MeshStandardMaterial({ color: 0x40e8ff, emissive: 0x40e8ff, emissiveIntensity: 1.6 }); const rail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.3), em); rail.position.set(0, 0.055, -0.28); g.add(rail); }
  weapons.spotter = tint(buildSmg(), 0x3a3410, 0xffe040, 1); { const g = weapons.spotter; const em = new THREE.MeshStandardMaterial({ color: 0xffe040, emissive: 0xffe040, emissiveIntensity: 1.6 }); const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.02, 12), em); lens.rotation.x = Math.PI / 2; lens.position.set(0, 0.06, -0.2); g.add(lens); }
  weapons.cinder = tint(buildRifle(), 0x401a0c, 0xff5a1a, 1); { const g = weapons.cinder; const em = new THREE.MeshStandardMaterial({ color: 0xff5a1a, emissive: 0xff5a1a, emissiveIntensity: 1.9 }); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.09, 10), em); tip.rotation.x = -Math.PI / 2; tip.position.set(0, 0.02, -0.42); g.add(tip); }
  weapons.havoc = tint(buildSmg(), 0x3a2410, 0xff8a1e, 1); { const g = weapons.havoc; const em = new THREE.MeshStandardMaterial({ color: 0xff8a1e, emissive: 0xff8a1e, emissiveIntensity: 1.7 }); const band = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.012, 6, 14), em); band.rotation.x = Math.PI / 2; band.position.set(0, 0.03, -0.32); g.add(band); }
  weapons.reaper = tint(buildRifle(), 0x2a1420, 0xff3a6a, 1); { const g = weapons.reaper; const core = new THREE.MeshStandardMaterial({ color: 0xff3a6a, emissive: 0xff3a6a, emissiveIntensity: 2.0 }); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.011, 6, 16), core); ring.position.set(0, 0.045, -0.34); g.add(ring); const dot = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), core); dot.position.set(0, 0.045, -0.34); g.add(dot); }
  weapons.tempest = tint(buildRifle(), 0x1e3a52, 0x8fd8ff, 1); { const g = weapons.tempest; const coil = new THREE.MeshStandardMaterial({ color: 0x8fd8ff, emissive: 0x8fd8ff, emissiveIntensity: 1.8 }); for (let i = 0; i < 2; i++) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 14), coil); c.rotation.x = Math.PI / 2; c.position.set(0, 0.03, -0.3 - i * 0.14); g.add(c); } }
  weapons.breaker = tint(buildSmg(), 0x4a3220, 0xffb020, 1); { const g = weapons.breaker; const emb = new THREE.MeshStandardMaterial({ color: 0xffb020, emissive: 0xffb020, emissiveIntensity: 1.5 }); for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.009, 6, 12), emb); c.position.set(0, 0.02, -0.26 - i * 0.1); g.add(c); } }
  weapons.siphon = tint(buildRifle(), 0x2e2a44, 0x9fff6a, 1); { const g = weapons.siphon; const ems = new THREE.MeshStandardMaterial({ color: 0x9fff6a, emissive: 0x9fff6a, emissiveIntensity: 1.4 }); const vial = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.17, 8), ems); vial.rotation.x = Math.PI / 2; vial.position.set(0, 0.075, -0.18); g.add(vial); const tipv = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.08, 8), ems); tipv.rotation.x = -Math.PI / 2; tipv.position.set(0, 0.075, -0.44); g.add(tipv); }
  weapons.harpoon = tint(buildSniper(), 0x10202a, 0x7ce8ff, 1);
  weapons.sunder = tint(buildRifle(), 0x2a1a10, 0xffd24a, 1);
  weapons.tremor = tint(buildSmg(), 0x102a24, 0x7affd0, 1);
  weapons.cryo = tint(buildSmg(), 0x24486a, 0x8fe8ff, 1); { const g = weapons.cryo; const emc = new THREE.MeshStandardMaterial({ color: 0x8fe8ff, emissive: 0x8fe8ff, emissiveIntensity: 1.5 }); for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.045 - i * 0.004, 0.01, 6, 14), emc); r.position.set(0, 0.03, -0.3 - i * 0.09); g.add(r); } const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), emc); tip.position.set(0, 0.03, -0.56); g.add(tip); }
  weapons.xbow = tint(buildBow(), 0x5a4030, 0xffb040, 1); weapons.rico = tint(buildPistol(), 0x2a4a5a, 0x7ce8ff, 1);
  weapons.vortex = tint(buildGL(), 0x3a2a5a, 0xc060ff, 1); { const g = weapons.vortex; const em2 = new THREE.MeshStandardMaterial({ color: 0xc060ff, emissive: 0xc060ff, emissiveIntensity: 1.6 }); for (let i = 0; i < 2; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 14), em2); r.position.set(0, 0.03, -0.3 - i * 0.14); g.add(r); } }
  weapons.horn = tint(buildSmg(), 0x4a3a26, 0xffa040, 1); { const g = weapons.horn; cyl(0.055, 0.34, mats.dark, 0, 0.07, -0.3, g, 8); cyl(0.058, 0.03, mats.accent, 0, 0.07, -0.48, g, 8); cyl(0.02, 0.05, mats.accent, 0, 0.07, -0.5, g, 6); }
  weapons.lmg = tint(buildRifle(), 0x4a4636, 0xffa040, 1); { const g = weapons.lmg; box(0.07, 0.12, 0.16, mats.dark, 0, -0.08, -0.1, g); box(0.02, 0.02, 0.3, mats.gun, 0, 0.09, -0.5, g); }
  weapons.asg = tint(buildShotgun(), 0x3a4a5a, 0xff6040, 1); { const g = weapons.asg; box(0.06, 0.1, 0.12, mats.dark, 0, -0.07, -0.12, g); }
  weapons.wasp = tint(buildPistol(), 0x5a4a20, 0xffe040, 1); { const g = weapons.wasp; cyl(0.05, 0.3, mats.dark, 0, 0.09, -0.28, g, 8); cyl(0.053, 0.03, mats.accent, 0, 0.09, -0.44, g, 8); }
  weapons.burst = tint(buildRifle(),  0x3a5a3a, 0x40ff80, 1); { const g = weapons.burst; box(0.05, 0.05, 0.2, mats.dark, 0, 0.07, -0.2, g); box(0.012, 0.02, 0.2, mats.accent, 0.03, 0.03, -0.3, g); }
  weapons.glaive = tint(buildSmg(), 0x3a2a5a, 0xc080ff, 1); { const g = weapons.glaive; const em3 = new THREE.MeshStandardMaterial({ color: 0xc080ff, emissive: 0xc080ff, emissiveIntensity: 1.5 }); const disc = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 6, 16), em3); disc.position.set(0, 0.1, -0.42); g.add(disc); }
  weapons.nova = tint(buildGL(), 0x5a2a10, 0xff8a40, 1); { const g = weapons.nova; const em4 = new THREE.MeshStandardMaterial({ color: 0xff8a40, emissive: 0xff8a40, emissiveIntensity: 1.6 }); for (let i = 0; i < 2; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 6, 14), em4); r.position.set(0, 0.04, -0.34 - i * 0.15); g.add(r); } const chg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa050, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 })); chg.position.set(0, 0.05, -0.62); chg.visible = false; g.add(chg); g.userData.chg = chg; }
  { const g = weapons.minigun; const gm = mats.dark; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; cyl(0.011, 0.34, gm, Math.cos(a) * 0.04, 0.01 + Math.sin(a) * 0.04, -0.46, g, 6); } cyl(0.058, 0.03, mats.gun, 0, 0.01, -0.34, g, 10); cyl(0.058, 0.03, mats.gun, 0, 0.01, -0.6, g, 10); box(0.15, 0.15, 0.17, gm, 0, -0.17, 0.04, g); box(0.16, 0.02, 0.17, mats.accent, 0, -0.1, 0.04, g); }
  { const g = weapons.magnum; cyl(0.045, 0.1, mats.gun, 0, 0.0, -0.04, g, 8); cyl(0.012, 0.1, mats.dark, 0, 0.0, -0.04, g, 6); box(0.035, 0.035, 0.22, mats.dark, 0, 0.05, -0.3, g); box(0.012, 0.02, 0.012, mats.accent, 0, 0.075, -0.4, g); }
  { const g = weapons.rail; const em = new THREE.MeshStandardMaterial({ color: 0xff3a8a, emissive: 0xff3a8a, emissiveIntensity: 1.6 }); for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 14), em); r.position.set(0, 0.02, -0.28 - i * 0.12); g.add(r); } }
})();
const weaponRoot = new THREE.Group(); camera.add(weaponRoot);
// v12e210: smoothed viewmodel states. sprint = how far into the run-carry pose, dip = landing lag.
const VM = { sprint: 0, dip: 0 };
const vmKey = new THREE.PointLight(0xfff0dc, 5.6, 3, 1.6); vmKey.position.set(0.1, 0.25, 0.2); camera.add(vmKey);
const vmRim = new THREE.PointLight(0xff8a3d, 3.2, 3, 1.6); vmRim.position.set(-0.4, -0.1, -0.3); camera.add(vmRim);
const vmEdge = new THREE.PointLight(0x8fd8ff, 2.6, 2.6, 1.7); vmEdge.position.set(0.5, 0.34, -0.5); camera.add(vmEdge);
const vmBounce = new THREE.HemisphereLight(0xbfd4ff, 0x2a2030, 0.55); camera.add(vmBounce);
const BASE = new THREE.Vector3(0.21, -0.21, -0.45);
weaponRoot.position.copy(BASE);
Object.values(weapons).forEach((w) => { w.visible = false; weaponRoot.add(w); });
function showWeapon() { for (const k in weapons) weapons[k].visible = k === state.cur; }
showWeapon();

// ---------- effects ----------
const fx = []; const sparkGeo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
function spark(pos, color = 0xffd27a, n = 6, speed = 4) {
  if (settings.quality !== 'low' && n >= 3) { const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9, fog: false })); fl.position.copy(pos); fl.scale.setScalar(0.6); scene.add(fl); fx.push({ m: fl, v: new THREE.Vector3(), life: 0.14, grav: 0, still: true, fadeT: 0.14, s0: 0.6 }); }
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffffff : color })); m.position.copy(pos); m.scale.set(0.7, 0.7, 1 + Math.random() * 2.5);
    fx.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed * 0.8, (Math.random() - 0.5) * speed), life: 0.35 + Math.random() * 0.25, grav: 12 }); scene.add(m);
  }
}
const tracerGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 5); tracerGeo.rotateX(Math.PI / 2); tracerGeo.translate(0, 0, -0.5);
function tracer(from, to, color = 0xfff0b0) {
  const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.copy(from); m.lookAt(to); m.scale.set(2.2, 2.2, from.distanceTo(to)); scene.add(m);
  const m2 = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); m2.position.copy(from); m2.lookAt(to); m2.scale.set(0.8, 0.8, from.distanceTo(to)); scene.add(m2);
  fx.push({ m, v: new THREE.Vector3(), life: 0.1, grav: 0, tracer: true, t0: 0.1 }); fx.push({ m: m2, v: new THREE.Vector3(), life: 0.06, grav: 0, tracer: true, t0: 0.06 });
}
const shardGeo = new THREE.BoxGeometry(0.13, 0.13, 0.13), ringGeo = new THREE.RingGeometry(0.4, 0.6, 28);
function deathBurst(e) { const p = e.root.position, col = ROBOT_TINT[e.type] || 0x66e0ff, n = settings.quality === 'low' ? 7 : 14, sc = e.scale || 1;
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(shardGeo, new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? 0xffffff : col })); m.position.set(p.x, 0.5 + Math.random() * 1.4 * sc, p.z); m.scale.setScalar(0.6 + Math.random() * 1.2); m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    fx.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 7, 2 + Math.random() * 5, (Math.random() - 0.5) * 7), life: 0.8 + Math.random() * 0.4, grav: 14, spin: true }); scene.add(m); }
  const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); r.rotation.x = -Math.PI / 2; r.position.set(p.x, 0.1, p.z); r.scale.setScalar(sc); scene.add(r); fx.push({ m: r, v: new THREE.Vector3(), life: 0.45, grav: 0, still: true, fadeT: 0.45, s0: sc * 1.2 }); }
function decal(pos, normal) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.09, 8), new THREE.MeshBasicMaterial({ color: 0x0a0a0a, transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.copy(pos).addScaledVector(normal, 0.02); m.lookAt(pos.clone().add(normal)); scene.add(m); fx.push({ m, v: new THREE.Vector3(), life: 6, grav: 0, still: true });
}
// shell casings
const casingGeo = new THREE.BoxGeometry(0.02, 0.02, 0.05);
function ejectCasing() {
  const wp = weapons[state.cur];
  const p = wp.localToWorld(new THREE.Vector3(0.06, -0.02, 0));
  const m = new THREE.Mesh(casingGeo, mats.brass); m.position.copy(p); scene.add(m);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  fx.push({ m, v: right.multiplyScalar(1.4 + Math.random()).add(new THREE.Vector3(0, 2 + Math.random(), 0)), life: 1.6, grav: 12, spin: true, still: false });
}
// explosion
function explode(bar) {
  if (bar.dead) return; bar.dead = true; if (NET.mode === 'host') netBroadcast({ t: 'boom', i: barrels.indexOf(bar) });
  scene.remove(bar.grp); bar.mesh.userData.barrel = null;
  const k = solids.indexOf(bar.mesh); if (k >= 0) solids.splice(k, 1);
  playSheet(boomSheet, bar.pos.clone(), 5.5, 19, THREE.NormalBlending, DEMO ? 5 : null);
  playSheet(boomSheet, bar.pos.clone().add(new THREE.Vector3(0.8, 0.6, 0.3)), 4, 19, THREE.NormalBlending);
  boomLight.position.copy(bar.pos).add(new THREE.Vector3(0, 1, 0)); boomT = 0.4;
  spark(bar.pos, 0xffa14a, 26, 9); spark(bar.pos, 0x555555, 14, 6);
  sfx('boom'); player.shake = Math.max(player.shake, 0.5);
  const pd = player.pos.distanceTo(bar.pos);
  if (pd < 6) hurt(Math.round(30 * (1 - pd / 6)));
  if (NET.mode !== 'client') for (const e of enemies) {
    if (e.dead) continue; const d = e.root.position.distanceTo(bar.pos);
    if (d < 7) damageEnemy(e, 140 * (1 - d / 7), false, e.root.position.clone().setY(1.2));
  }
  for (const o of barrels) { if (NET.mode !== 'client' && !o.dead && o !== bar && o.pos.distanceTo(bar.pos) < 5) setTimeout(() => explode(o), 180 + Math.random() * 250); }
}
function damageBarrel(bar, dmg, point) {
  if (bar.dead) return;
  if (NET.mode === 'client') { spark(point, 0xffd27a, 4, 3); netSend({ t: 'brl', i: barrels.indexOf(bar), d: dmg }); return; } bar.hp -= dmg; spark(point, 0xffd27a, 4, 3);
  if (bar.hp <= 0) explode(bar);
}

// ---------- enemies ----------
const enemies = []; const enemyMeshes = [];
const eMat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.6, flatShading: true, emissive: 0x000000 });
const TYPES = {
  grunt: { s: 1.1, body: 0x34405c, visor: 0xff7a3d, hp: 70, hpw: 6, speed: 2.8, ranged: true, coin: 8, score: 100, label: 'Gunner' },
  scout: { s: 0.85, body: 0x2d6a4f, visor: 0x7cff6b, hp: 40, hpw: 5, speed: 4.2, ranged: false, coin: 6, score: 100, label: 'Rusher' },
  heavy: { s: 1.5, body: 0x5c2c2c, visor: 0xff3d3d, hp: 200, hpw: 16, speed: 1.8, ranged: true, coin: 25, score: 250, label: 'Heavy' },
  bomber: { s: 0.95, body: 0x7a2a10, visor: 0xffe060, hp: 35, hpw: 4, speed: 4.6, ranged: false, coin: 7, score: 120, label: 'Bomber' },
  sentinel: { s: 1.05, body: 0x2a5a6a, visor: 0x40e0ff, hp: 55, hpw: 5, speed: 2.4, ranged: true, coin: 18, score: 220, label: 'Sentinel' },
  guardian: { s: 1.4, body: 0x6a6a30, visor: 0xffd23f, hp: 160, hpw: 12, speed: 1.9, ranged: true, coin: 30, score: 300, label: 'Guardian', shield: 140 },
  drone: { s: 0.62, body: 0x4a4a7a, visor: 0xff4fd8, hp: 45, hpw: 5, speed: 3.4, ranged: true, coin: 12, score: 150, label: 'Drone' },
  skimmer: { s: 1.0, body: 0x39496a, visor: 0x8ae0ff, hp: 90, hpw: 7, speed: 4.1, ranged: true, coin: 20, score: 260, label: 'Skimmer' },
  stalker: { s: 0.9, body: 0x23203a, visor: 0xd05aff, hp: 55, hpw: 5, speed: 4.6, ranged: false, coin: 12, score: 180, label: 'Stalker' },
  splitter: { s: 1.3, body: 0x2f5a3a, visor: 0xb6ff3d, hp: 95, hpw: 8, speed: 2.7, ranged: false, coin: 14, score: 200, label: 'Splitter' },
  weaver: { s: 0.95, body: 0x3a2a5c, visor: 0xff6bd0, hp: 60, hpw: 5, speed: 4.4, ranged: true, coin: 14, score: 200, label: 'Weaver' },
  bulwark: { s: 1.35, body: 0x2a4a6a, visor: 0x5ad8ff, hp: 130, hpw: 11, speed: 2.0, ranged: true, coin: 22, score: 260, label: 'Bulwark' },
  charger: { s: 1.15, body: 0x5a2a1a, visor: 0xff5a2a, hp: 120, hpw: 7, speed: 3.2, ranged: false, coin: 22, score: 300, label: 'Charger' },
  ravager: { s: 1.2, body: 0x4a1a5c, visor: 0xff4ad0, hp: 140, hpw: 9, speed: 3.5, ranged: false, coin: 18, score: 220, label: 'Ravager' },
  shifter: { s: 0.95, body: 0x3a2a6a, visor: 0xc080ff, hp: 85, hpw: 8, speed: 3.0, ranged: true, coin: 20, score: 260, label: 'Shifter' },
  mender: { s: 1.0, body: 0x2a5c4a, visor: 0x7dff9a, hp: 65, hpw: 5, speed: 2.6, ranged: false, coin: 16, score: 220, label: 'Mender' },
  burrower: { s: 1.05, body: 0x6a4a24, visor: 0xffc860, hp: 90, hpw: 7, speed: 3.4, ranged: false, coin: 24, score: 260, label: 'Burrower' },
  berserk: { s: 1.25, body: 0x4a1410, visor: 0xff4a3a, hp: 150, hpw: 10, speed: 3.0, ranged: false, coin: 22, score: 280, label: 'Berserker' },
  leech: { s: 0.8, body: 0x3a2a08, visor: 0xffb02e, hp: 70, hpw: 4, speed: 6.6, ranged: false, coin: 22, score: 240, label: 'Leech' },
  jammer: { s: 1.0, body: 0x103a3a, visor: 0x3dffe0, hp: 60, hpw: 5, speed: 3.0, ranged: false, coin: 20, score: 220, label: 'Jammer' },
  hexer: { s: 1.0, body: 0x3a1a5a, visor: 0xd060ff, hp: 75, hpw: 6, speed: 2.4, ranged: false, coin: 20, score: 240, label: 'Hexer' },
  anchor: { s: 1.45, body: 0x14404a, visor: 0xffb060, hp: 180, hpw: 14, speed: 1.7, ranged: false, coin: 26, score: 300, label: 'Anchor' },
  boss: { s: 2.4, body: 0x3a1f5c, visor: 0xff2bd6, hp: 1500, hpw: 0, speed: 2.3, ranged: true, coin: 300, score: 2500, label: 'Boss' }
};
const COVERS = colliders.filter((c) => (c.maxX - c.minX) >= 1.4 && (c.maxZ - c.minZ) >= 1.4 && c.h >= 1.5 && (c.maxX - c.minX) < 20 && (c.maxZ - c.minZ) < 20);

// ---------- robot model (RobotExpressive by Tomas Laulhe / Quaternius, CC0 1.0) ----------
let ROBOT = null;
try {
  const gltf = await new GLTFLoader().loadAsync('./models/RobotExpressive.glb');
  const bb = new THREE.Box3().setFromObject(gltf.scene); ROBOT = { scene: gltf.scene, clips: gltf.animations, h: bb.max.y - bb.min.y, minY: bb.min.y };
} catch (err) { console.warn('robot model failed, using blocky fallback', err); }
const ROBOT_TINT = { p0: 0x4fd1ff, p1: 0xffd23f, p2: 0x7cff6b, p3: 0xff7ad9, p4: 0xff8a3d, p5: 0xa98bff, p6: 0xf2f2f2, p7: 0x3dffd0, grunt: 0x6f94ff, scout: 0x6bff8a, heavy: 0xff7a6a, boss: 0xc27bff, bomber: 0xff6a2a, sentinel: 0x40d0ff, guardian: 0xd8c040, stalker: 0xc05aff, splitter: 0x8cff4a, weaver: 0xff6bd0, bulwark: 0x5aa8ff, mender: 0x6aff9a, charger: 0xff7a3a, ravager: 0xff4ad0, shifter: 0xc080ff, anchor: 0x2ad0c0, hexer: 0xb04aff, jammer: 0x3dffe0, leech: 0xffb02e, berserk: 0xff4a3a, burrower: 0xc89a50 };
function buildRobot(e, type, T, s) {
  const model = SkeletonUtils.clone(ROBOT.scene); const k = (2.05 * s) / ROBOT.h; model.scale.setScalar(k); model.position.y = -ROBOT.minY * k;
  const main = new THREE.MeshStandardMaterial({ color: ROBOT_TINT[type], roughness: 0.45, metalness: 0.5, emissive: 0x000000 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x20242e, roughness: 0.5, metalness: 0.6 });
  model.traverse((o) => {
    if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = true;
    const nm = o.material && o.material.name; o.material = nm === 'Main' ? main : (nm === 'Black' ? dark : o.material.clone());
    if (nm === 'Grey') o.material.color.multiplyScalar(0.8);
    if (o.name.startsWith('Head')) o.userData.head = true;
  });
  let hand = null; model.traverse((o) => { if (o.name === 'Hand.R' && o.isBone) hand = o; });
  const gun = new THREE.Group(); const gm = new THREE.MeshStandardMaterial({ color: 0x15171c, metalness: 0.8, roughness: 0.35 });
  const gb = (w, h, d, x, y, z, m) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m || gm); q.position.set(x, y, z); gun.add(q); return q; };
  gb(0.06, 0.09, 0.34, 0, 0, 0.08); gb(0.04, 0.04, 0.22, 0, 0.015, 0.34); gb(0.045, 0.1, 0.06, 0, -0.08, 0.02);
  const glow = gb(0.05, 0.05, 0.02, 0, 0.015, 0.46, new THREE.MeshBasicMaterial({ color: type === 'boss' ? 0xff4fd8 : 0xff8a3d }));
  const flash = { intensity: 0 };
  gun.scale.setScalar(1 / k * (type === 'boss' ? 1.6 : type === 'heavy' ? 1.3 : 1) * 4.4); gun.rotation.set(Math.PI / 2, 0, 0);
  if (hand) hand.add(gun); else model.add(gun);
  const mixer = new THREE.AnimationMixer(model); const act = {};
  ['Idle', 'Walking', 'Running', 'Punch', 'Death', 'Jump', 'Standing'].forEach((n) => { const c = THREE.AnimationClip.findByName(ROBOT.clips, n); if (c) act[n] = mixer.clipAction(c); });
  act.Death.setLoop(THREE.LoopOnce, 1); act.Death.clampWhenFinished = true; act.Punch.setLoop(THREE.LoopRepeat);
  e.anim = { mixer, act, cur: null, glow, flash, flashT: 0, gun };
  e.model = model; e.mat = main;
  animPlay(e, 'Idle', 0);
  return model;
}
function animPlay(e, name, fade = 0.2, ts = 1) {
  const a = e.anim; if (!a || !a.act[name]) return; const n = a.act[name];
  if (a.cur !== name) { const old = a.act[a.cur]; n.reset(); n.enabled = true; n.setEffectiveWeight(1); if (old) n.crossFadeFrom(old, fade, false); n.play(); a.cur = name; }
  n.setEffectiveTimeScale(ts);
}
// ---------- class preview ----------
let PV = null;
function classPreview() {
  const cv = $('clsPv'); if (!cv) return;
  if (!ROBOT) { cv.style.display = 'none'; return; }
  cv.style.display = 'block';
  if (!PV) {
    const rn = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true });
    rn.setSize(190, 190, false); rn.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xbfd4ff, 0x3a2c22, 1.5));
    const dl = new THREE.DirectionalLight(0xffffff, 1.8); dl.position.set(2, 4, 3); sc.add(dl);
    const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 50); cam.position.set(0, 1.45, 5.1); cam.lookAt(0, 1.0, 0);
    PV = { rn, sc, cam, grp: null, anim: null };
    const loop = () => { requestAnimationFrame(loop); if (!PV) return; if (PV.grp) PV.grp.rotation.y += 0.014; if (PV.anim) PV.anim.mixer.update(0.016); if (cv.offsetParent) PV.rn.render(sc, cam); };
    loop();
  }
  if (PV.grp) PV.sc.remove(PV.grp);
  const av = {}; const root = new THREE.Group();
  buildRobot(av, 'p0', {}, 0.85); root.add(av.model); av.root = root; addClassGear(av, settings.cls || 'assault'); if (av.gear) av.gear.scale.setScalar(0.85);
  if (av.anim) { animPlay(av, 'Idle', 0); PV.anim = av.anim; } else PV.anim = null;
  PV.grp = root; PV.sc.add(root);
}

// ---- "Little Bro": cartoon caricature head on a grunt. Restyle by editing BRO_STYLE only (never a real photo). ----
const BRO_STYLE = { model: false, name: 'LITTLE BRO', skin: '#7a4526', hair: '#0e0805', hairStyle: 'curly', glasses: false, glassesColor: '#222', eyeColor: '#3a2212', brows: 'thick', mouth: 'smirk', sleepy: true, shirt: '#0d1936', shirtDots: '#e8eef8', freckles: false, cheeks: '#d86a5a', ears: true, extra: null };
let _broTex = null;
function broTex() { if (_broTex) return _broTex; const B = BRO_STYLE, c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); const ell = (x, y, rx, ry, f, st) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); if (f) { g.fillStyle = f; g.fill(); } if (st) { g.lineWidth = 6; g.strokeStyle = st; g.stroke(); } };
  if (B.ears) { ell(32, 140, 20, 28, B.skin, '#3a2416'); ell(224, 140, 20, 28, B.skin, '#3a2416'); }
  g.fillStyle = B.hair; g.strokeStyle = '#3a2416'; g.lineWidth = 6;
  if (B.hairStyle === 'spiky') { g.beginPath(); g.moveTo(40, 110); for (let i = 0; i <= 8; i++) { g.lineTo(40 + i * 22, i % 2 ? 40 : 4 + (i % 4) * 6); } g.lineTo(216, 110); g.closePath(); g.fill(); g.stroke(); }
  else if (B.hairStyle === 'curly') { for (let i = 0; i < 8; i++) ell(48 + i * 23, 70 - Math.sin(i / 7 * 3.14) * 40, 27, 27, B.hair, '#3a2416'); for (let i = 0; i < 6; i++) ell(72 + i * 22, 38 - Math.sin(i / 5 * 3.14) * 14, 25, 25, B.hair, '#3a2416'); }
  else if (B.hairStyle === 'short') { ell(128, 80, 92, 56, B.hair, '#3a2416'); }
  ell(128, 138, 92, 104, B.skin, '#3a2416');
  if (B.ears) { ell(32, 142, 9, 15, '#00000022', '#6a3f22'); ell(224, 142, 9, 15, '#00000022', '#6a3f22'); }
  if (B.hairStyle === 'curly') { g.fillStyle = B.hair + 'aa'; g.beginPath(); g.moveTo(42, 118); g.quadraticCurveTo(38, 160, 52, 176); g.quadraticCurveTo(52, 140, 66, 100); g.fill(); g.beginPath(); g.moveTo(214, 118); g.quadraticCurveTo(218, 160, 204, 176); g.quadraticCurveTo(204, 140, 190, 100); g.fill(); }
  if (B.hairStyle !== 'bald') { g.fillStyle = B.hair; g.beginPath(); g.moveTo(40, 112); g.quadraticCurveTo(128, 30, 216, 112); g.quadraticCurveTo(190, 84, 128, 78); g.quadraticCurveTo(66, 84, 40, 112); g.fill(); }
  for (const x of [88, 168]) { ell(x, 128, 27, 31, '#fff', '#3a2416'); ell(x + (x < 128 ? 5 : -5), 134, 12, 14, B.eyeColor); ell(x + (x < 128 ? 8 : -2), 128, 4, 4, '#fff'); }
  if (B.sleepy) { g.fillStyle = B.skin; for (const x of [88, 168]) { g.beginPath(); g.ellipse(x, 128, 29, 33, 0, Math.PI, 0); g.lineTo(x + 29, 124); g.lineTo(x - 29, 124); g.fill(); g.lineWidth = 5; g.strokeStyle = '#3a2416'; g.beginPath(); g.moveTo(x - 28, 124); g.lineTo(x + 28, 124); g.stroke(); } }
  g.lineWidth = B.brows === 'thick' ? 15 : 9; g.strokeStyle = B.hair; g.lineCap = 'round'; g.beginPath(); if (B.brows === 'thick') { g.moveTo(56, 92); g.quadraticCurveTo(86, 76, 116, 90); g.moveTo(200, 92); g.quadraticCurveTo(170, 76, 140, 90); } else if (B.brows === 'angry') { g.moveTo(60, 84); g.lineTo(108, 102); g.moveTo(196, 84); g.lineTo(148, 102); } else { g.moveTo(62, 96); g.quadraticCurveTo(88, 80, 112, 94); g.moveTo(194, 96); g.quadraticCurveTo(168, 80, 144, 94); } g.stroke();
  if (B.glasses) { g.lineWidth = 7; g.strokeStyle = B.glassesColor; g.beginPath(); g.arc(88, 130, 36, 0, 7); g.moveTo(160 + 0, 130); g.arc(168, 130, 36, 0, 7); g.moveTo(124, 126); g.lineTo(132, 126); g.stroke(); }
  ell(128, 160, 10, 14, B.skin, '#a8744c'); if (B.freckles) { g.fillStyle = '#b8643c'; for (let i = 0; i < 10; i++) ell(84 + (i % 5) * 22, 168 + ((i * 7) % 3) * 6, 2.5, 2.5, '#b8643c'); }
  ell(66, 176, 16, 10, B.cheeks + '99'); ell(190, 176, 16, 10, B.cheeks + '99');
  g.beginPath(); if (B.mouth === 'grin') { g.moveTo(66, 196); g.quadraticCurveTo(128, 262, 190, 196); g.closePath(); g.fillStyle = '#4a1218'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#3a2416'; g.stroke(); g.fillStyle = '#fff'; g.fillRect(84, 200, 88, 16); ell(128, 226, 24, 14, '#ff6f86'); } else if (B.mouth === 'smirk') { g.moveTo(98, 206); g.quadraticCurveTo(136, 214, 168, 194); g.lineWidth = 8; g.strokeStyle = '#3a2416'; g.stroke(); g.beginPath(); g.moveTo(168, 194); g.lineTo(176, 190); g.stroke(); } else { g.arc(128, 208, 34, 0.1, 3.0); g.lineWidth = 8; g.strokeStyle = '#3a2416'; g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return (_broTex = t); }
// ---- Little Bro 3D head: stylized, posterized vertex-colour scan (models/littlebro.bin) + a hand-drawn face decal. Set BRO_STYLE.model = false for the drawn cartoon only. ----
const BRO3D = { ready: false, tried: false, head: null, decal: null, FB: { x0: -0.2, x1: 0.2, y0: -0.38, y1: 0.16 },
  load() { if (BRO3D.tried || BRO_STYLE.model === false) return; BRO3D.tried = true; fetch('models/littlebro.bin').then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then((buf) => { BRO3D.build(buf); BRO3D.ready = true; for (const e of enemies) if (e.bro && !e.bro3d) BRO3D.attach(e); }).catch(() => { BRO3D.ready = false; }); },
  build(buf) { const dv = new DataView(buf); const nV = dv.getUint32(4, true), nI = dv.getUint32(8, true), c = [12, 16, 20].map((o) => dv.getFloat32(o, true)), sc = dv.getFloat32(24, true), nD = dv.getFloat32(28, true) | 0; let o = 40; const q = new Int16Array(buf, o, nV * 3); o += nV * 6; const cb = new Uint8Array(buf, o, nV * 3); o += nV * 3; const ix = new Uint16Array(buf.slice(o, o + nI * 2)); o += nI * 2; const dx = new Uint16Array(buf.slice(o, o + nD * 2));
    const pos = new Float32Array(nV * 3), col = new Float32Array(nV * 3); for (let i = 0; i < nV; i++) for (let k = 0; k < 3; k++) { pos[i * 3 + k] = q[i * 3 + k] / 32767 * sc + c[k]; col[i * 3 + k] = Math.pow(cb[i * 3 + k] / 255, 2.2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.computeVertexNormals(); BRO3D.head = g;
    const nrm = g.attributes.normal.array, om = new Float32Array(nV * 3); for (let i = 0; i < nV * 3; i++) om[i] = pos[i] + nrm[i] * 0.007; const og = new THREE.BufferGeometry(); og.setAttribute('position', new THREE.BufferAttribute(om, 3)); og.setIndex(new THREE.BufferAttribute(ix, 1)); BRO3D.outline = og;
    const map = new Map(), dp = [], du = [], dn = [], di = []; const F = BRO3D.FB; for (const v of dx) { if (!map.has(v)) { map.set(v, dp.length / 3); const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; dp.push(x + nrm[v * 3] * 0.004, y + nrm[v * 3 + 1] * 0.004, z + nrm[v * 3 + 2] * 0.004); du.push((F.x1 - x) / (F.x1 - F.x0), (y - F.y0) / (F.y1 - F.y0)); } di.push(map.get(v)); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); dg.setAttribute('uv', new THREE.Float32BufferAttribute(du, 2)); dg.setIndex(di); BRO3D.decal = dg; },
  faceTex() { const F = BRO3D.FB, W = 512, H = Math.round(512 * (F.y1 - F.y0) / (F.x1 - F.x0)), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); const px = (x) => (F.x1 - x) / (F.x1 - F.x0) * W, py = (y) => (F.y1 - y) / (F.y1 - F.y0) * H, rs = W / (F.x1 - F.x0), ink = '#1a0d06', B = BRO_STYLE;
    const ell = (x, y, rx, ry, f) => { g.beginPath(); g.ellipse(px(x), py(y), rx * rs, ry * rs, 0, 0, 7); g.fillStyle = f; g.fill(); };
    g.lineCap = 'round'; g.lineJoin = 'round';
    ell(0.115, -0.1, 0.034, 0.022, 'rgba(235,110,100,.45)'); ell(-0.115, -0.1, 0.034, 0.022, 'rgba(235,110,100,.45)');
    for (const sx of [-1, 1]) { const ex = sx * 0.085, ey = 0.02; ell(ex, ey, 0.042, 0.026, '#f4efe6'); g.save(); g.beginPath(); g.ellipse(px(ex), py(ey), 0.042 * rs, 0.026 * rs, 0, 0, 7); g.clip(); ell(ex + sx * -0.004, ey - 0.004, 0.021, 0.021, B.eyeColor); ell(ex + sx * -0.004, ey - 0.004, 0.011, 0.011, '#120804'); ell(ex + sx * -0.011, ey + 0.004, 0.005, 0.005, '#fff'); g.fillStyle = B.skin; g.fillRect(px(ex) - 0.05 * rs, py(ey + 0.03), 0.1 * rs, 0.03 * rs + (0.03 * rs)); g.restore();
      g.lineWidth = 0.008 * rs; g.strokeStyle = ink; g.beginPath(); g.ellipse(px(ex), py(ey), 0.042 * rs, 0.026 * rs, 0, 0, 7); g.stroke(); g.lineWidth = 0.011 * rs; g.beginPath(); g.moveTo(px(ex - 0.046), py(ey + 0.005)); g.lineTo(px(ex + 0.046), py(ey + 0.005)); g.stroke();
      g.lineWidth = 0.03 * rs; g.strokeStyle = B.hair; g.beginPath(); g.moveTo(px(sx * 0.035), py(0.076)); g.quadraticCurveTo(px(sx * 0.085), py(0.096), px(sx * 0.14), py(0.082)); g.stroke(); }
    for (const [bx, by] of [[0.05, 0.1], [-0.07, 0.11], [0.11, -0.03], [-0.1, -0.06], [0.03, -0.02], [-0.04, 0.06], [0.07, -0.16]]) ell(bx, by - 0.0, 0.004, 0.004, 'rgba(120,55,35,.6)');
    g.strokeStyle = 'rgba(70,35,15,.7)'; g.lineWidth = 0.007 * rs; g.beginPath(); g.moveTo(px(0.022), py(-0.108)); g.quadraticCurveTo(px(0.0), py(-0.122), px(-0.022), py(-0.108)); g.stroke(); ell(0.012, -0.112, 0.006, 0.004, 'rgba(40,18,8,.8)'); ell(-0.012, -0.112, 0.006, 0.004, 'rgba(40,18,8,.8)');
    ell(0, -0.236, 0.05, 0.015, 'rgba(150,80,70,.55)'); g.strokeStyle = ink; g.lineWidth = 0.011 * rs; g.beginPath(); g.moveTo(px(0.05), py(-0.231)); g.quadraticCurveTo(px(0.0), py(-0.237), px(-0.05), py(-0.231)); g.stroke();
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; },
  mats: null, getMats() { if (BRO3D.mats) return BRO3D.mats; const gm = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat); gm.minFilter = gm.magFilter = THREE.NearestFilter; gm.needsUpdate = true; const B = BRO_STYLE, dc = document.createElement('canvas'); dc.width = dc.height = 128; const d = dc.getContext('2d'); d.fillStyle = '#7a45b8'; d.fillRect(0, 0, 128, 128); d.fillStyle = 'rgba(40,10,70,.18)'; for (let y = 0; y < 128; y += 8) d.fillRect(0, y, 128, 2); const dt = new THREE.CanvasTexture(dc); dt.wrapS = dt.wrapT = THREE.RepeatWrapping; dt.repeat.set(2, 2);
    const fc = document.createElement('canvas'); fc.width = fc.height = 128; const f = fc.getContext('2d'); f.drawImage(dc, 0, 0); f.fillStyle = '#9a9ca3'; f.beginPath(); f.moveTo(40, 0); f.lineTo(88, 0); f.lineTo(64, 46); f.closePath(); f.fill(); f.strokeStyle = '#c9ccd6'; f.lineWidth = 3; f.beginPath(); f.moveTo(64, 46); f.lineTo(64, 128); f.stroke(); f.fillStyle = '#d8d8e0'; for (let y = 56; y < 128; y += 10) f.fillRect(62, y, 4, 3); f.strokeStyle = '#efe8ff'; f.lineWidth = 3; f.beginPath(); f.moveTo(50, 14); f.lineTo(48, 56); f.moveTo(78, 14); f.lineTo(80, 56); f.stroke(); f.fillStyle = '#16161c'; f.fillRect(18, 0, 14, 128); f.fillRect(96, 0, 14, 128); f.fillStyle = '#b8bcc8'; f.fillRect(17, 74, 16, 9); f.fillRect(95, 74, 16, 9); const ft = new THREE.CanvasTexture(fc);
    const T = (o) => new THREE.MeshToonMaterial(Object.assign({ gradientMap: gm }, o)); BRO3D.mats = { head: T({ vertexColors: true, color: 0xb4b4b4 }), shirt: T({ map: dt, color: 0xb4b4b4 }), front: T({ map: ft, color: 0xb4b4b4 }), sleeve: T({ color: new THREE.Color('#7a45b8').multiplyScalar(0.72) }), white: T({ color: 0xe8e8f0 }), black: T({ color: 0x15151b }), tee: T({ color: 0x8c8e96 }), skin: T({ color: new THREE.Color(B.skin).multiplyScalar(1.0) }), pants: T({ color: 0x151a26 }), shoe: T({ color: 0xbfbfbf }), ink: new THREE.MeshBasicMaterial({ color: 0x120a06, side: THREE.BackSide }), decal: new THREE.MeshBasicMaterial({ map: BRO3D.faceTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) }; return BRO3D.mats; },
  attach(e) { if (!BRO3D.ready || e.bro3d) return; const M = BRO3D.getMats(), k = e.broK || 1, grp = new THREE.Group(); grp.scale.setScalar(k);
    const part = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); (parent || grp).add(m); const ol = new THREE.Mesh(geo, M.ink); ol.scale.setScalar(1.07); m.add(ol); return m; };
    const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const torso = part(bx(0.62, 0.62, 0.34), [M.shirt, M.shirt, M.shirt, M.shirt, M.front, M.shirt], 0, 0.95, 0);
    const mkLeg = (sx) => { const lg = new THREE.Group(); lg.position.set(sx * 0.16, 0.64, 0); part(bx(0.2, 0.46, 0.22), M.pants, 0, -0.22, 0, lg); part(bx(0.24, 0.12, 0.34), M.shoe, 0, -0.5, 0.05, lg); grp.add(lg); return lg; };
    const mkArm = (sx) => { const ag = new THREE.Group(); ag.position.set(sx * 0.4, 1.2, 0); part(bx(0.17, 0.4, 0.2), M.sleeve, 0, -0.18, 0, ag); part(bx(0.012, 0.4, 0.05), M.white, sx * 0.09, -0.18, -0.04, ag); part(bx(0.012, 0.4, 0.05), M.white, sx * 0.09, -0.18, 0.05, ag); part(new THREE.SphereGeometry(0.095, 10, 8), M.skin, 0, -0.44, 0, ag); grp.add(ag); return ag; };
    part(bx(0.44, 0.5, 0.2), M.black, 0, 0.98, -0.26); part(bx(0.34, 0.16, 0.06), M.black, 0, 0.82, -0.38);
    { const hood = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.09, 8, 16), M.shirt); hood.rotation.x = Math.PI / 2; hood.position.set(0, 1.3, -0.03); grp.add(hood); const hl = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.09, 8, 16), M.ink); hl.scale.setScalar(1.12); hl.position.copy(hood.position); hl.rotation.x = Math.PI / 2; grp.add(hl); }
    e.bro3d = { grp, legL: mkLeg(-1), legR: mkLeg(1), armL: mkArm(-1), armR: mkArm(1), torso };
    const hg = new THREE.Group(); hg.rotation.y = Math.PI; hg.scale.setScalar(1.25); hg.position.y = 1.75; const hm = new THREE.Mesh(BRO3D.head, M.head); hg.add(hm); const hol = new THREE.Mesh(BRO3D.outline, M.ink); hg.add(hol); const dm = new THREE.Mesh(BRO3D.decal, M.decal); dm.renderOrder = 2; hg.add(dm); grp.add(hg); e.bro3d.head = hg; e.bro3d.hm = hm;
    e.root.add(grp); if (e.broHead) e.broHead.visible = false; if (e.broName) e.broName.position.y = 3.05 * k; },
  tick(t, dt) { for (const e of enemies) { const b = e.bro3d; if (!b || e.dead) continue; const ph = t * 7 + (e.id || 0), mv = 1; b.grp.rotation.z = Math.sin(ph) * 0.06; b.grp.position.y = Math.abs(Math.sin(ph)) * 0.06; b.legL.rotation.x = Math.sin(ph) * 0.6; b.legR.rotation.x = -Math.sin(ph) * 0.6; b.armL.rotation.x = -Math.sin(ph) * 0.5; b.armR.rotation.x = Math.sin(ph) * 0.5; b.head.rotation.z = Math.sin(ph * 0.5) * 0.06; const fl = e.flash > 0; if (fl !== b.fl) { b.fl = fl; BRO3D.mats.head.emissive.setRGB(0, 0, 0); } if (fl) BRO3D.mats.head.emissive.setRGB(0.5, 0.1, 0.1); } } };
let _broFig = null;
function broFigTex() { if (_broFig) return _broFig; const B = BRO_STYLE, c = document.createElement('canvas'); c.width = 256; c.height = 448; const g = c.getContext('2d'); const ink = '#2a170c';
  const rr = (x, y, w, h, r, f) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fillStyle = f; g.fill(); g.lineWidth = 6; g.strokeStyle = ink; g.stroke(); };
  rr(78, 372, 40, 62, 12, '#232a3a'); rr(138, 372, 40, 62, 12, '#232a3a'); rr(64, 420, 58, 24, 12, '#f2f2f2'); rr(134, 420, 58, 24, 12, '#f2f2f2');
  rr(34, 292, 36, 80, 16, B.shirt); rr(186, 292, 36, 80, 16, B.shirt); g.fillStyle = B.skin; g.beginPath(); g.arc(52, 376, 17, 0, 7); g.arc(204, 376, 17, 0, 7); g.fill(); g.lineWidth = 5; g.strokeStyle = ink; g.stroke();
  rr(56, 250, 144, 142, 26, B.shirt); g.save(); g.beginPath(); g.rect(60, 254, 136, 134); g.clip(); g.fillStyle = B.shirtDots; for (let y = 268; y < 392; y += 18) for (let x = 70 + ((y / 18) % 2) * 9; x < 196; x += 18) { if (Math.abs(x - 128) < 9) continue; g.save(); g.translate(x, y); g.rotate(0.785); g.fillRect(-3.5, -3.5, 7, 7); g.restore(); } g.restore();
  g.fillStyle = '#f4f7ff'; g.fillRect(122, 262, 12, 130); g.strokeStyle = ink; g.lineWidth = 3; g.strokeRect(122, 262, 12, 130); g.fillStyle = '#8aa0c8'; for (let y = 290; y < 390; y += 30) { g.beginPath(); g.arc(128, y, 3.5, 0, 7); g.fill(); }
  g.fillStyle = B.skin; g.beginPath(); g.moveTo(104, 246); g.lineTo(152, 246); g.lineTo(128, 282); g.closePath(); g.fill(); g.strokeStyle = ink; g.lineWidth = 5; g.stroke();
  g.fillStyle = B.shirt; g.beginPath(); g.moveTo(98, 250); g.lineTo(122, 284); g.lineTo(122, 252); g.closePath(); g.fill(); g.beginPath(); g.moveTo(158, 250); g.lineTo(134, 284); g.lineTo(134, 252); g.closePath(); g.fill();
  g.drawImage(broTex().image, 0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return (_broFig = t); }
function makeBro(e, big) { if (e.bro) return; e.bro = true; e.bigBro = !!big; const s = e.scale || 1, k = Math.max(s, 0.9) * (big ? 1.75 : 1); if (big && NET.mode !== 'client') { e.hp *= 3.5; e.maxHp *= 3.5; e.speed *= 0.85; }
  e.root.traverse((o) => { if (o.isMesh && o.userData && o.userData.enemy) o.visible = false; });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: broFigTex(), transparent: true, depthWrite: false, fog: false })); sp.center.set(0.5, 0); sp.scale.set(1.5 * k, 2.63 * k, 1); sp.position.y = 0; sp.renderOrder = 4; e.root.add(sp); e.broHead = sp; e.broK = k; BRO3D.load(); BRO3D.attach(e);
  const bn = big ? 'BIG BRO' : BRO_STYLE.name; const cv = document.createElement('canvas'); cv.width = 256; cv.height = 48; const g = cv.getContext('2d'); g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = '#000'; g.strokeText(bn, 128, 36); g.fillStyle = big ? '#ff5e62' : '#ffd23f'; g.fillText(bn, 128, 36);
  const nm = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false })); nm.scale.set(1.6 * k, 0.3 * k, 1); nm.position.y = 2.95 * k; e.root.add(nm); e.broName = nm;
  if (big) { const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff5e62, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5, depthTest: false })); gl.scale.set(2.0 * k, 2.7 * k, 1); gl.position.y = 1.3 * k; gl.renderOrder = 5; gl.material.opacity = 0.22; e.root.add(gl); } if (NET.mode !== 'client') { toast(bn + ' has entered the arena'); if (big) sfx('boss', 0.4); } }
function makeLurk(e) { if (e.lurkGl) return; e.lurker = true; const s = e.scale || 1; const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xb050ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5, depthTest: false })); gl.scale.set(2.4 * s, 3.2 * s, 1); gl.position.y = 1.2 * s; gl.renderOrder = 5; e.root.add(gl); e.lurkGl = gl; }
const _lkF = new THREE.Vector3();
function lurkSeen(e) { const p = e.root.position; camera.getWorldDirection(_lkF); let dx = p.x - camera.position.x, dz = p.z - camera.position.z, d = Math.hypot(dx, dz) || 1; if (state.alive && (_lkF.x * dx + _lkF.z * dz) / (Math.hypot(_lkF.x, _lkF.z) || 1) / d > 0.72) { const o = camera.position, tv = new THREE.Vector3(p.x - o.x, 1.2 - o.y, p.z - o.z), td = tv.length(); ray.set(o, tv.normalize()); ray.far = td; const hs = ray.intersectObjects(solids, false); if (!hs.length || hs[0].distance > td - 0.6) return true; }
  for (const pl of NET.players.values()) { if (pl.pid === NET.pid || !pl.alive) continue; dx = p.x - pl.pos.x; dz = p.z - pl.pos.z; d = Math.hypot(dx, dz) || 1; if ((-Math.sin(pl.yaw || 0) * dx - Math.cos(pl.yaw || 0) * dz) / d > 0.72) return true; } return false; }
function barTint(e, k) { if (!e.barFg || e._bt === k) return; if (e._bc0 === undefined) e._bc0 = e.barFg.material.color.getHex(); e._bt = k; if (e.bar) e.bar.scale.y = k === 2 ? 1.8 : 1; e.barFg.material.color.setHex(k === 1 ? 0xff2a1a : k === 2 ? 0xffe000 : (e.elite ? 0xffd23f : e._bc0)); }
function makeElite(e) { if (e.eliteGl) return; e.elite = true; if (e.barFg) e.barFg.material.color.set(0xffd23f); const s = e.scale || 1; const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc94a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55, depthTest: false })); gl.scale.set(2.6 * s, 3.4 * s, 1); gl.position.y = 1.2 * s; gl.renderOrder = 5; e.root.add(gl); e.eliteGl = gl; }
function makeEnemy(type, x, z, wave) {
  const T = TYPES[type], s = T.s;
  const root = new THREE.Group(); root.position.set(x, 0, z);
  // v12e274: at low quality the shadow map is off, so an enemy had nothing tying it to the floor and
  // read as a floating sprite on a phone. A soft disc under each grounded enemy fixes that for one
  // extra draw call. It is a child of the root, so it follows the enemy for free, and a circle does not
  // care about the enemy turning.
  // v12e275: a damaged enemy shows a small health bar over its head. On a phone the drone is a few
  // pixels tall at range, so the only read on how close it is to dying was a floating damage number.
  // Sprites billboard themselves, so this costs no per-frame code.
  { const _w = 1.5, _h = 0.17, _y = 1.92 * T.s;
    const _bg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x0a0a12, transparent: true, opacity: 0.75, depthWrite: false, depthTest: false }));
    _bg.scale.set(_w, _h, 1); _bg.position.y = _y; _bg.renderOrder = 6; _bg.visible = false; root.add(_bg);
    const _fg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x6cff9a, transparent: true, depthWrite: false, depthTest: false }));
    _fg.center.set(0, 0.5); _fg.scale.set(_w, _h * 0.72, 1); _fg.position.set(-_w / 2, _y, 0.001); _fg.renderOrder = 7; _fg.visible = false; root.add(_fg);
    root.userData.hbBg = _bg; root.userData.hbFg = _fg; root.userData.hbW = _w; }
  if (!T.fly) { const sh = new THREE.Mesh(new THREE.CircleGeometry(1.15 * T.s, 18), new THREE.MeshBasicMaterial({ map: GLOWTEX, color: 0x000000, transparent: true, opacity: 0.78, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02; sh.renderOrder = 2; root.add(sh); root.userData.sh = sh; }
  let bm = eMat(T.body); const legL = new THREE.Group(), legR = new THREE.Group(), armL = new THREE.Group(), armR = new THREE.Group();
  const protoE = {};
  if (type === 'skimmer') {
    // Skimmer: a flying hunter. Nine rigid parts on joints, same box language as the rest.
    const dm = eMat(0x1a1f2e), vm = new THREE.MeshBasicMaterial({ color: T.visor });
    const hull = box(0.9 * s, 0.42 * s, 1.15 * s, bm, 0, 1.5 * s, 0, root);
    box(0.5 * s, 0.3 * s, 0.4 * s, bm, 0, 1.62 * s, 0.62 * s, root);                 // head
    box(0.34 * s, 0.12 * s, 0.06 * s, vm, 0, 1.63 * s, 0.84 * s, root);               // eye band
    const fanL = new THREE.Group(), fanR = new THREE.Group();
    fanL.position.set(-0.62 * s, 1.62 * s, -0.1 * s); fanR.position.set(0.62 * s, 1.62 * s, -0.1 * s);
    [fanL, fanR].forEach((f) => { box(0.16 * s, 0.1 * s, 0.5 * s, dm, 0, 0, 0, f);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34 * s, 0.035 * s, 6, 18), vm); ring.rotation.x = Math.PI / 2; f.add(ring);
      for (let i = 0; i < 3; i++) { const bl = box(0.5 * s, 0.02 * s, 0.07 * s, dm, 0, 0, 0, f); bl.rotation.y = i * 1.047; }
      root.add(f); });
    [-1, 1].forEach((sd) => { box(0.22 * s, 0.26 * s, 0.42 * s, dm, sd * 0.58 * s, 1.3 * s, 0.2 * s, root); });   // pods
    [-1, 1].forEach((sd) => { box(0.1 * s, 0.36 * s, 0.1 * s, dm, sd * 0.3 * s, 1.2 * s, 0.5 * s, root); });      // talons
    box(0.08 * s, 0.3 * s, 0.42 * s, vm, 0, 1.74 * s, -0.6 * s, root);                // tail fin
    const th = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x8ae0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.75 }));
    th.scale.set(1.5, 1.5, 1); th.position.set(0, 1.42 * s, -0.5 * s); root.add(th);
    const tellR = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.2, 26), new THREE.MeshBasicMaterial({ color: 0x8ae0ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    tellR.rotation.x = -Math.PI / 2; tellR.visible = false; root.add(tellR); protoE.tellR = tellR;
    protoE.fans = [fanL, fanR];
  } else if (ROBOT) { buildRobot(protoE, type, T, s); bm = protoE.mat; root.add(protoE.model); } else {
  bm = eMat(T.body); const dm = eMat(0x1a1f2e), vm = new THREE.MeshBasicMaterial({ color: T.visor });
  legL.position.set(-0.22 * s, 0.85 * s, 0); legR.position.set(0.22 * s, 0.85 * s, 0);
  [legL, legR].forEach((l) => { box(0.22 * s, 0.85 * s, 0.25 * s, dm, 0, -0.42 * s, 0, l); box(0.26 * s, 0.12 * s, 0.4 * s, bm, 0, -0.85 * s, 0.06 * s, l); root.add(l); });
  box(0.7 * s, 0.8 * s, 0.4 * s, bm, 0, 1.25 * s, 0, root);
  box(0.3 * s, 0.3 * s, 0.05 * s, vm, 0, 1.3 * s, 0.22 * s, root);
  if (type === 'heavy' || type === 'boss') box(0.85 * s, 0.2 * s, 0.5 * s, dm, 0, 1.62 * s, 0, root);
  if (type === 'scout') { box(0.05 * s, 0.05 * s, 0.7 * s, vm, -0.5 * s, 1.0 * s, 0.35 * s, root); }
  if (type === 'weaver') { box(0.34 * s, 0.06 * s, 0.5 * s, vm, -0.42 * s, 1.72 * s, -0.05 * s, root); box(0.34 * s, 0.06 * s, 0.5 * s, vm, 0.42 * s, 1.72 * s, -0.05 * s, root); }
  const head = box(0.4 * s, 0.34 * s, 0.38 * s, bm, 0, 1.9 * s, 0, root); head.userData.head = true;
  box(0.32 * s, 0.1 * s, 0.05 * s, vm, 0, 1.93 * s, 0.2 * s, root);
  box(0.04 * s, 0.25 * s, 0.04 * s, dm, 0.15 * s, 2.15 * s, 0, root);
  if (type === 'boss') { box(0.06 * s, 0.35 * s, 0.06 * s, vm, -0.18 * s, 2.2 * s, 0, root); box(0.06 * s, 0.35 * s, 0.06 * s, vm, 0.0 * s, 2.28 * s, 0, root); }
  armL.position.set(-0.46 * s, 1.6 * s, 0); armR.position.set(0.46 * s, 1.6 * s, 0);
  [armL, armR].forEach((a) => { box(0.18 * s, 0.7 * s, 0.2 * s, dm, 0, -0.3 * s, 0, a); root.add(a); });
  box(0.12 * s, 0.14 * s, 0.6 * s, eMat(0x111111), 0, -0.62 * s, 0.25 * s, armR);
    }
const hpv = type === 'boss' ? (isRush() ? 1100 + wave * 320 : wave >= 15 ? 6500 : wave >= 10 ? 3400 : 1500) : T.hp + wave * T.hpw;
  const maxHp = hpv * (1 + Math.max(0, wave - 15) * 0.07) * diff().hp * (type === 'boss' ? 1 : WEV.hp);
  const e = { anim: protoE.anim, model: protoE.model, root, type, T, hp: maxHp, maxHp, legL, legR, armL, armR, speed: Math.min(T.speed + wave * 0.07, T.speed * 1.5) * (diff().spd || 1) * WEV.spd, t: Math.random() * 6, shootT: 1.5 + Math.random() * 2, dead: false, deadT: 0, flash: 0, flinch: 0, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: 0, mat: bm, radius: 0.5 * s, scale: s,
    sub: 'move', subT: 0, cover: null, coverCycles: 0, peekSide: 1, burst: 0, burstT: 0, flankSide: Math.random() < 0.5 ? 1 : -1, flankT: 0, flankPt: null, atkT: 0.4, volleyT: 2.2, chargeT: 9, chargeDur: 0, summoned: 0, ringT: 6, charging: false, chargeHit: false };
  if (T.shield) { e.shield = T.shield * diff().hp; e.shieldMax = e.shield; const sm = new THREE.Mesh(new THREE.SphereGeometry(1.0 * s, 16, 12), new THREE.MeshBasicMaterial({ color: 0x4fd8ff, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); sm.position.y = 1.05 * s; root.add(sm); e.shieldMesh = sm; }
  if (type === 'bulwark') {
    e.plate = Math.round(70 * diff().hp); e.plateMax = e.plate; e.plateFlash = 0;
    const pg = new THREE.Group(); pg.position.set(0, 1.02 * s, 0.52 * s);
    const pm = new THREE.Mesh(new THREE.BoxGeometry(1.15 * s, 1.35 * s, 0.07), new THREE.MeshStandardMaterial({ color: 0x1c2838, metalness: 0.85, roughness: 0.35, emissive: 0x0a2038 }));
    pm.castShadow = true; pg.add(pm);
    const pe = new THREE.Mesh(new THREE.BoxGeometry(1.25 * s, 1.45 * s, 0.04), new THREE.MeshBasicMaterial({ color: 0x5ad8ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    pe.position.z = -0.03; pg.add(pe);
    const pk = new THREE.Mesh(new THREE.PlaneGeometry(0.95 * s, 0.95 * s), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    pk.position.z = 0.05; pk.rotation.z = Math.PI / 4; pk.visible = false; pg.add(pk);
    root.add(pg); e.plateMesh = pg; e.plateCore = pm; e.plateEdge = pe; e.plateCrack = pk;
  }
  root.traverse((o) => { if (o.isMesh && o !== e.shieldMesh) { o.userData.enemy = e; o.castShadow = true; enemyMeshes.push(o); } });
  if (DARKMAP.on) { const _hg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: T.visor, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); _hg.scale.set(2.3 * s, 2.3 * s, 1); _hg.position.set(0, 1.15 * s, -0.2 * s); root.add(_hg); e.halo = _hg; }
  const bw = Math.max(1.2, s * 1.0);
  const bar = new THREE.Group(); bar.position.set(0, 2.55 * s + 0.2, 0);
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(bw + 0.08, 0.21), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.8, depthTest: false })); bg.renderOrder = 998;
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(bw, 0.14), new THREE.MeshBasicMaterial({ color: type === 'boss' ? 0xff4fd8 : 0xff5e62, depthTest: false })); fg.renderOrder = 999; fg.position.z = 0.001;
  bar.add(bg); bar.add(fg); root.add(bar); e.bar = bar; e.barFg = fg; e.barW = bw; bar.visible = false;
  if (type === 'skimmer') { e.fly = true; e.skim = true; e.hoverY = 3.0 + Math.random() * 1.2; root.position.y = e.hoverY; e.fans = protoE.fans; e.tellR = protoE.tellR; e.spin = 0; e.diveT = 2.5 + Math.random() * 2; e.dive = 0; e.tell = 0; e.ring = 10.5; }
  if (type === 'drone') { e.fly = true; e.hoverY = 3.4 + Math.random() * 1.6; root.position.y = e.hoverY;
    const rot = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.05, 6, 24), new THREE.MeshBasicMaterial({ color: 0xff4fd8 })); rot.rotation.x = Math.PI / 2; rot.position.y = 1.9; root.add(rot); e.rotor = rot;
    const th = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x66e0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 })); th.scale.set(1.3, 1.3, 1); th.position.y = 0.1; root.add(th); }
  if (NET.mode !== 'client' && type !== 'boss' && wave >= 6 && !isPvp() && Math.random() < 0.08) { e.hp *= 2.2; e.maxHp *= 2.2; makeElite(e); }
  if (NET.mode !== 'client' && type === 'grunt' && wave >= 5 && !isPvp() && Math.random() < 0.12) makeLurk(e);
  if (NET.mode !== 'client' && type === 'grunt' && wave >= 2 && !isPvp() && !state.broW) { const br = Math.random(); if (wave >= 7 && br < 0.12) { state.broW = true; makeBro(e, true); } else if (br < 0.3) { state.broW = true; makeBro(e); } }
  e.id = NET.nextId++; scene.add(root); enemies.push(e); if (NET.mode !== 'client' && state.alive) { e.spawnT = 0.5; root.scale.setScalar(0.05); spark(new THREE.Vector3(x, 0.4, z), type === 'boss' ? 0xff4fd8 : 0x66e0ff, 12, 5); } return e;
}
const _fw = new THREE.Vector3();
const bolts = []; const boltGeo = new THREE.SphereGeometry(0.14, 8, 6); const boltMat = new THREE.MeshBasicMaterial({ color: 0xff8a3d }); const boltMatB = new THREE.MeshBasicMaterial({ color: 0xff4fd8 }); const boltMatC = new THREE.MeshBasicMaterial({ color: 0x40e8ff });
const CAMFX = { roll: 0 };
// how dark is this arena? read from its own fog colour, so night maps get the readability help
const DARKMAP = { on: (() => { try { const c = new THREE.Color(TH.fog[0]); return (c.r * 0.3 + c.g * 0.6 + c.b * 0.1) < 0.13; } catch (e) { return false; } })() };
const player = { pos: new THREE.Vector3(0, 1.7, TH.spawnZ || 22), vel: new THREE.Vector3(), yaw: 0, pitch: 0, onGround: true, bob: 0, stepT: 0, shake: 0, kick: 0, lookDX: 0, lookDY: 0 };
camera.position.copy(player.pos);
// ---------- v12e153: character roster + face-movement third-person camera ----------
const TPC = { av: null, mixer: null, acts: null, spine: null, rig: null, last: 0, proc: null, face: undefined }; window.__tpc = TPC;
const _tpcRay = new THREE.Raycaster(); const _tpcV = new THREE.Vector3(); const _tpcD = new THREE.Vector3();
const NB_CHARS = [
  { id: 'soldier', name: 'Vanguard', url: 'assets/kay_knight.glb', h: 1.62, yaw: Math.PI, anims: { idle: ['idle'], walk: ['walking_a'], run: ['running_a'] }, rifle: true },
  { id: 'knight', name: 'Knight', url: 'assets/kay_knight.glb', h: 1.62, yaw: Math.PI, anims: { idle: ['idle'], walk: ['walking_a'], run: ['running_a'] } },
  { id: 'rogue', name: 'Rogue', url: 'assets/kay_rogue.glb', h: 1.58, yaw: Math.PI, anims: { idle: ['idle'], walk: ['walking_a'], run: ['running_a'] } },
  { id: 'mage', name: 'Mage', url: 'assets/kay_mage.glb', h: 1.58, yaw: Math.PI, anims: { idle: ['idle'], walk: ['walking_a'], run: ['running_a'] } },
  { id: 'barbarian', name: 'Barbarian', url: 'assets/kay_barbarian.glb', h: 1.7, yaw: Math.PI, anims: { idle: ['idle'], walk: ['walking_a'], run: ['running_a'] } },
  { id: 'robot', name: 'Bolt', url: 'models/RobotExpressive.glb', h: 1.7, yaw: Math.PI, anims: { idle: ['idle'], walk: ['walking'], run: ['running'] } }
];
const _charCache = {};
function nbCharDef(id) { return NB_CHARS.find(c => c.id === id) || NB_CHARS[0]; }
function nbCharId() { try { return JSON.parse(localStorage.getItem('nb10char') || '"soldier"'); } catch (e) { return 'soldier'; } }
function nbSkinHex() { try { return JSON.parse(localStorage.getItem('nb10skin') || 'null'); } catch (e) { return null; } }
function loadChar(id) {
  const def = nbCharDef(id);
  if (!_charCache[def.id]) {
    _charCache[def.id] = new Promise((resolve) => {
      new GLTFLoader().load(def.url, (gt) => {
        const bb = new THREE.Box3().setFromObject(gt.scene);
        resolve({ def, gt, nativeH: Math.max(0.3, bb.max.y - bb.min.y), minY: bb.min.y });
      }, undefined, () => resolve(null));
    });
  }
  return _charCache[def.id];
}
function nbTintGroup(root, hex) {
  root.traverse(o => {
    if ((!o.isMesh && !o.isSkinnedMesh) || o.userData.noTint) return;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach(mat => {
      if (!mat || !mat.color) return;
      if (mat.userData.nbOrig === undefined) mat.userData.nbOrig = mat.color.getHex();
      if (hex == null) mat.color.setHex(mat.userData.nbOrig);
      else mat.color.setHex(mat.userData.nbOrig).multiply(new THREE.Color(hex));
    });
  });
}
function buildRig(inst) {
  const rig = SkeletonUtils.clone(inst.gt.scene);
  rig.traverse(o => { if (o.isMesh || o.isSkinnedMesh) o.frustumCulled = false; });
  const sc = inst.def.h / inst.nativeH;
  rig.scale.setScalar(sc);
  rig.position.y = -inst.minY * sc;
  const wrap = new THREE.Group();
  wrap.add(rig);
  const mixer = new THREE.AnimationMixer(rig);
  const all = {};
  inst.gt.animations.forEach(c => { all[c.name.toLowerCase()] = mixer.clipAction(c); });
  const pick = (keys) => { for (let i = 0; i < keys.length; i++) { if (all[keys[i]]) return all[keys[i]]; } return null; };
  const acts = { idle: pick(inst.def.anims.idle), walk: pick(inst.def.anims.walk), run: pick(inst.def.anims.run), air: pick(inst.def.anims.air || ['jump_idle', 'walkjump', 'jump']), land: pick(inst.def.anims.land || ['jump_land']) };
  ['idle', 'walk', 'run', 'air', 'land'].forEach(n => { if (acts[n]) { acts[n].play(); acts[n].setEffectiveWeight(n === 'idle' ? 1 : 0); } });
  if (acts.land) { acts.land.setLoop(THREE.LoopOnce, 1); acts.land.clampWhenFinished = true; }
  let spine = null;
  rig.traverse(o => { if (o.isBone && !spine && /spine1|spine_1|^spine$/.test(o.name.toLowerCase())) spine = o; });
  return { wrap, rig, mixer, acts, spine };
}
function attachRifle(rig) {
  let hand = null;
  rig.traverse(o => {
    if (hand) return;
    const n = (o.name || '').toLowerCase();
    if (n === 'handslot.r') hand = o;
    else if (o.isBone && n.indexOf('righthand') >= 0 && n.indexOf('index') < 0 && n.indexOf('thumb') < 0) hand = o;
  });
  if (!hand) return;
  const rp = makeRifleProp();
  rp.traverse(o => { o.userData.noTint = true; });
  const ws = new THREE.Vector3(); hand.getWorldScale(ws);
  rp.scale.setScalar(1 / Math.max(1e-6, ws.x));
  rp.rotation.set(-Math.PI / 2, 0, 0);
  rp.position.set(9, 3, 0);
  hand.add(rp);
}
function makeProcAvatar() {
  const acc = new THREE.Color(colHex(settings.col));
  const cloth = new THREE.MeshStandardMaterial({ color: 0x6b7a52, roughness: 0.92, metalness: 0.03, emissive: 0x141a0e, emissiveIntensity: 0.9 });
  const vestM = new THREE.MeshStandardMaterial({ color: 0x4a553c, roughness: 0.85, metalness: 0.06, emissive: 0x0f130a, emissiveIntensity: 0.9 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xd9a878, roughness: 0.6, metalness: 0, emissive: 0x2a1c10, emissiveIntensity: 0.7 });
  const bootM = new THREE.MeshStandardMaterial({ color: 0x3a3226, roughness: 0.85, metalness: 0.05 });
  const gunM = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.4, metalness: 0.65 });
  const glow = new THREE.MeshStandardMaterial({ color: acc, emissive: acc, emissiveIntensity: 1.4, roughness: 0.4 });
  const g = new THREE.Group();
  const fill = new THREE.PointLight(0xffe0b8, 0.5, 3.5, 1.6); fill.position.set(0.3, 2.1, 1.1); g.add(fill);
  const mk = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); (parent || g).add(m); return m; };
  const mkLeg = (sx) => {
    const hip = new THREE.Group(); hip.position.set(0.11 * sx, 0.98, 0); g.add(hip);
    mk(new THREE.CapsuleGeometry(0.09, 0.6, 4, 10), cloth, 0, -0.4, 0, hip);
    mk(new THREE.BoxGeometry(0.16, 0.11, 0.3), bootM, 0, -0.88, -0.05, hip);
    return hip;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);
  mk(new THREE.CapsuleGeometry(0.21, 0.36, 6, 14), cloth, 0, 1.27, 0);
  mk(new THREE.BoxGeometry(0.4, 0.4, 0.27), vestM, 0, 1.26, -0.005);
  mk(new THREE.BoxGeometry(0.34, 0.1, 0.2), vestM, 0, 1.02, 0);
  mk(new THREE.BoxGeometry(0.07, 0.05, 0.02), glow, 0, 1.02, -0.11);
  mk(new THREE.SphereGeometry(0.1, 10, 8), cloth, -0.26, 1.42, 0);
  mk(new THREE.SphereGeometry(0.1, 10, 8), cloth, 0.26, 1.42, 0);
  mk(new THREE.BoxGeometry(0.3, 0.38, 0.16), vestM, 0, 1.26, 0.2);
  mk(new THREE.BoxGeometry(0.26, 0.04, 0.02), glow, 0, 1.38, 0.29);
  mk(new THREE.SphereGeometry(0.12, 14, 12), skin, 0, 1.6, 0);
  mk(new THREE.SphereGeometry(0.15, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), vestM, 0, 1.6, 0);
  mk(new THREE.CylinderGeometry(0.155, 0.16, 0.05, 16), vestM, 0, 1.575, 0);
  mk(new THREE.BoxGeometry(0.31, 0.025, 0.025), glow, 0, 1.6, 0.155);
  mk(new THREE.BoxGeometry(0.19, 0.045, 0.03), gunM, 0, 1.62, -0.115);
  const aim = new THREE.Group(); aim.position.set(0.26, 1.4, 0); g.add(aim);
  const rArm = mk(new THREE.CapsuleGeometry(0.055, 0.3, 4, 8), cloth, -0.01, -0.06, -0.2, aim); rArm.rotation.x = -1.25;
  mk(new THREE.SphereGeometry(0.055, 8, 8), skin, -0.02, -0.1, -0.42, aim);
  const lArm = mk(new THREE.CapsuleGeometry(0.055, 0.3, 4, 8), cloth, -0.34, -0.08, -0.28, aim); lArm.rotation.set(-1.1, 0, -0.5);
  mk(new THREE.SphereGeometry(0.055, 8, 8), skin, -0.12, -0.12, -0.52, aim);
  mk(new THREE.BoxGeometry(0.07, 0.12, 0.55), gunM, -0.02, -0.1, -0.5, aim);
  mk(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 8), gunM, -0.02, -0.08, -0.9, aim).rotation.x = Math.PI / 2;
  mk(new THREE.BoxGeometry(0.06, 0.16, 0.1), gunM, -0.02, -0.2, -0.42, aim);
  mk(new THREE.BoxGeometry(0.05, 0.06, 0.22), gunM, -0.02, -0.07, -0.18, aim);
  mk(new THREE.BoxGeometry(0.04, 0.04, 0.06), glow, -0.02, -0.09, -1.05, aim);
  g.userData = { legL, legR, aim };
  return g;
}
function makeRifleProp() {
  const gm = new THREE.MeshStandardMaterial({ color: 0x232830, roughness: 0.45, metalness: 0.6 });
  const r = new THREE.Group();
  const add = (geo, x, y, z) => { const m = new THREE.Mesh(geo, gm); m.position.set(x, y, z); r.add(m); return m; };
  add(new THREE.BoxGeometry(0.05, 0.09, 0.4), 0, 0, 0);
  add(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 6), 0, 0.012, -0.3).rotation.x = Math.PI / 2;
  add(new THREE.BoxGeometry(0.045, 0.13, 0.08), 0, -0.1, 0.04);
  add(new THREE.BoxGeometry(0.045, 0.06, 0.18), 0, -0.01, 0.26);
  return r;
}
function nbMountChar(g, inst) {
  if (!inst) { const pa = makeProcAvatar(); g.add(pa); TPC.proc = pa.userData; return; }
  const b = buildRig(inst);
  b.rig.rotation.y = inst.def.yaw || 0;
  g.add(b.wrap);
  TPC.mixer = b.mixer; TPC.acts = b.acts; TPC.spine = b.spine; TPC.rig = b.rig;
  if (inst.def.rifle) attachRifle(b.rig);
  nbTintGroup(b.wrap, nbSkinHex());
}
function makeTpcAvatar() {
  const g = new THREE.Group();
  const fill = new THREE.PointLight(0xffe0b8, 0.5, 3.5, 1.6); fill.position.set(0.3, 2.1, 1.1); g.add(fill);
  TPC.face = player.yaw;
  loadChar(nbCharId()).then(inst => nbMountChar(g, inst));
  return g;
}
window.__nbChars = NB_CHARS.map(c => ({ id: c.id, name: c.name }));
window.__nbSetChar = (id) => {
  try { localStorage.setItem('nb10char', JSON.stringify(id)); } catch (e) {}
  if (!TPC.av) return;
  TPC.av.children.slice().forEach(c => { if (!c.isLight) TPC.av.remove(c); });
  TPC.mixer = null; TPC.acts = null; TPC.spine = null; TPC.rig = null; TPC.proc = null;
  loadChar(id).then(inst => nbMountChar(TPC.av, inst));
};
window.__nbSetSkin = (hex) => {
  try { localStorage.setItem('nb10skin', JSON.stringify(hex)); } catch (e) {}
  if (TPC.rig) nbTintGroup(TPC.av, hex);
};
window.__nbPreview = (() => {
  let renderer = null, pscene = null, pcam = null, holder = null, pmix = null, raf = 0, last = 0;
  const tick = (t) => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, ((t - last) / 1000) || 0.016); last = t;
    if (pmix) pmix.update(dt);
    if (holder) holder.rotation.y += dt * 0.7;
    if (renderer && pscene && pcam) renderer.render(pscene, pcam);
  };
  return {
    mount(canvas) {
      if (!renderer) {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
        pscene = new THREE.Scene();
        pscene.add(new THREE.HemisphereLight(0xcfd8ff, 0x30283a, 1.4));
        const dl = new THREE.DirectionalLight(0xfff0dd, 1.6); dl.position.set(2, 4, -3); pscene.add(dl);
        pcam = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
        pcam.position.set(0, 1.12, -4.3); pcam.lookAt(0, 0.82, 0);
      }
      const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300;
      renderer.setSize(w, h, false);
      pcam.aspect = w / h; pcam.updateProjectionMatrix();
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    },
    show(charId, tint) {
      return loadChar(charId).then(inst => {
        if (!inst || !pscene) return;
        if (holder) pscene.remove(holder);
        const b = buildRig(inst);
        b.rig.rotation.y = inst.def.yaw || 0;
        holder = new THREE.Group(); holder.add(b.wrap); pscene.add(holder);
        pmix = b.mixer;
        nbTintGroup(b.wrap, tint);
      });
    },
    unmount() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  };
})();
function thirdCam(mode) {
  if (!TPC.av) { TPC.av = makeTpcAvatar(); scene.add(TPC.av); }
  const tp = mode !== 'fp';
  weaponRoot.visible = !tp;
  TPC.av.visible = tp && state.phase === 'play' && state.alive && !state.over;
  if (!tp) return;
  const d = mode === 'far' ? 6.5 : 3.2, h = mode === 'far' ? 1.5 : 0.6;
  _tpcD.set(0, 0, -1).applyEuler(camera.rotation);
  const px = player.pos.x, py = camera.position.y, pz = player.pos.z;
  const tx = px - _tpcD.x * d, ty = py + h - _tpcD.y * d, tz = pz - _tpcD.z * d;
  _tpcV.set(tx - px, ty - py, tz - pz); const dist = _tpcV.length() || 0.001; _tpcV.normalize();
  _tpcRay.set(new THREE.Vector3(px, py, pz), _tpcV); _tpcRay.far = dist;
  const hs = _tpcRay.intersectObjects(solids, false);
  let k = 1;
  if (hs.length && hs[0].distance < dist) k = Math.max(0.12, (hs[0].distance - 0.4) / dist);
  camera.position.set(px + (tx - px) * k, py + (ty - py) * k, pz + (tz - pz) * k);
  const rr = Math.hypot(camera.position.x, camera.position.z), mR = R - 0.6;
  if (rr > mR) { camera.position.x *= mR / rr; camera.position.z *= mR / rr; }
  camera.position.y = Math.max(0.5, Math.min(26, camera.position.y));
  if (Math.hypot(camera.position.x - px, camera.position.y - py, camera.position.z - pz) < 1.1) TPC.av.visible = false;
  TPC.av.position.set(px, player.pos.y - 1.7, pz);
  const now = performance.now(); const dt = Math.min(0.05, ((now - TPC.last) / 1000) || 0.016); TPC.last = now;
  const sp = Math.hypot(player.vel.x, player.vel.z);
  let targetYaw = Math.atan2(-_tpcD.x, -_tpcD.z);
  if (sp > 0.8) targetYaw = Math.atan2(-player.vel.x, -player.vel.z);
  const curFace = (TPC.face === undefined ? targetYaw : TPC.face);
  let dyaw = targetYaw - curFace;
  while (dyaw > Math.PI) dyaw -= 2 * Math.PI; while (dyaw < -Math.PI) dyaw += 2 * Math.PI;
  TPC.face = curFace + dyaw * Math.min(1, dt * 9);
  TPC.av.rotation.y = TPC.face;
  if (TPC.mixer && TPC.acts) {
    TPC.mixer.update(dt);
    const A = TPC.acts;
    const rw = THREE.MathUtils.smoothstep(sp, 3.5, 6), ww = THREE.MathUtils.smoothstep(sp, 0.4, 2.5) * (1 - rw), iw = Math.max(0, 1 - ww - rw);
    const air = !player.onGround, gw = air ? 0.12 : 1;
    if (A.walk) A.walk.timeScale = Math.min(1.75, Math.max(0.55, sp / 2.3));
    if (A.run) A.run.timeScale = Math.min(1.6, Math.max(0.6, sp / 5.4));
    if (A.idle) A.idle.setEffectiveWeight(iw * gw);
    if (A.walk) A.walk.setEffectiveWeight(ww * gw);
    if (A.run) A.run.setEffectiveWeight(rw * gw);
    if (A.air) A.air.setEffectiveWeight(air ? 1 : 0);
    if (TPC.wasGround === undefined) TPC.wasGround = player.onGround;
    if (player.onGround && !TPC.wasGround) { TPC.landT = 0.26; if (A.land) { A.land.reset(); A.land.play(); } }
    TPC.wasGround = player.onGround;
    if (TPC.landT > 0) { TPC.landT = Math.max(0, TPC.landT - dt); const lk = Math.sin((TPC.landT / 0.26) * Math.PI); TPC.av.position.y -= lk * 0.15; if (A.land) A.land.setEffectiveWeight(lk); } else if (A.land) A.land.setEffectiveWeight(0);
    const bankT = THREE.MathUtils.clamp(-(dyaw / Math.max(dt, 0.001)) * 0.055, -0.22, 0.22) * Math.min(1, sp / 3);
    TPC.bank = (TPC.bank || 0) + (bankT - (TPC.bank || 0)) * Math.min(1, dt * 7);
    TPC.av.rotation.z = TPC.bank;
    if (TPC.spine) TPC.spine.rotation.x += (player.pitch + player.kick) * 0.35;
  } else if (TPC.proc) {
    const sw = Math.min(1, sp / 6);
    TPC.proc.legL.rotation.x = Math.sin(player.bob * 2) * 0.7 * sw;
    TPC.proc.legR.rotation.x = -Math.sin(player.bob * 2) * 0.7 * sw;
    TPC.proc.aim.rotation.x = (player.pitch + player.kick) * 0.8;
  }
}
window.__tpcHide = () => { if (TPC.av) TPC.av.visible = false; weaponRoot.visible = true; };
function updateLaser(e, on, to) {
  if (!on) { if (e.laser) e.laser.visible = false; return; }
  if (!e.laser) { e.laser = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })); e.laser.scale.x = e.laser.scale.y = 3; e.laser.frustumCulled = false; scene.add(e.laser); }
  const from = e.root.position.clone(); from.y = 1.5 * e.scale; e.laser.visible = true; e.laser.position.copy(from); e.laser.lookAt(to); e.laser.scale.z = from.distanceTo(to);
}
function bombBlast(e) {
  const pos = e.root.position.clone().setY(1);
  playSheet(boomSheet, pos, 4.2, 22, THREE.NormalBlending); spark(pos, 0xffa14a, 22, 8); sfx('boom', 0.8); boomLight.position.copy(pos); boomT = 0.35; player.shake = Math.max(player.shake, 0.35);
  const dmgAt = (p) => { const d = Math.hypot(p.x - pos.x, p.z - pos.z); return d < 4.5 ? 38 * diff().dmg * (1 - 0.6 * d / 4.5) : 0; };
  if (!state.down) { const n = dmgAt(player.pos); if (n > 0) hurt(n, pos); }
  if (isDefense() && NET.mode !== 'client') { const n = dmgAt(CORE.pos); if (n > 0) hurtCore(n, pos); }
  if (NET.mode === 'host') for (const pl of NET.players.values()) { if (!pl.alive) continue; const n = dmgAt(pl.pos); if (n > 0) netTo(pl.pid, { t: 'hurt', n, x: pos.x, z: pos.z }); }
}
function enemyShoot(e, ang = 0, spd = 17, spread = 0.06, aimAt = null, dmgBase = null) {
  if (state.cloakT > 0 && !aimAt) spread += 0.9;
  if (e.anim) { e.anim.flashT = 0.08; const wp = new THREE.Vector3(); e.anim.glow.getWorldPosition(wp); playSheet(flashSheet, wp, 0.7 * e.scale, 40, THREE.AdditiveBlending); }
  const from = e.root.position.clone(); from.y = e.root.position.y + 1.5 * e.scale; const to = aimAt ? aimAt.clone() : tgtEye(); if (!aimAt) to.y -= 0.2;
  const dir = to.sub(from).normalize(); dir.x += (Math.random() - 0.5) * spread; dir.y += (Math.random() - 0.5) * spread * 0.6; dir.z += (Math.random() - 0.5) * spread; dir.normalize();
  if (ang) dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), ang);
  const bk = e.type === 'boss' ? 1 : e.type === 'sentinel' ? 2 : 0; const m = new THREE.Mesh(boltGeo, bk === 1 ? boltMatB : bk === 2 ? boltMatC : boltMat); { const bs = bk === 1 ? 1.5 : bk === 2 ? 1.3 : 1.15; m.scale.set(bs, bs, bs * 4.5); m.position.copy(from); m.lookAt(from.clone().add(dir)); const gs = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: bk === 1 ? 0xff4fd8 : bk === 2 ? 0x40e8ff : 0xff7a2a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85 })); gs.scale.set(1.5 / bs, 1.5 / bs, 1); m.add(gs); } scene.add(m);
  bolts.push({ id: NET.nextId++, m, k: bk, v: dir.multiplyScalar(spd), life: 3.2, dmg: (dmgBase != null ? dmgBase : 8 * (e.type === 'boss' ? 1.4 : 1)) * diff().dmg, src: from.clone() }); sfx('enemyshot', 0.45);
}
function collide(p, r, y) {
  for (const c of colliders) {
    if (y > c.h - 0.01) continue;
    const nx = Math.max(c.minX, Math.min(p.x, c.maxX)), nz = Math.max(c.minZ, Math.min(p.z, c.maxZ));
    const dx = p.x - nx, dz = p.z - nz; const d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      if (d2 > 1e-6) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
      else { const ex = Math.min(p.x - c.minX, c.maxX - p.x), ez = Math.min(p.z - c.minZ, c.maxZ - p.z); if (ex < ez) p.x += (p.x < (c.minX + c.maxX) / 2 ? -ex - r : ex + r); else p.z += (p.z < (c.minZ + c.maxZ) / 2 ? -ez - r : ez + r); }
    }
  }
  p.x = Math.max(-R + r, Math.min(R - r, p.x)); p.z = Math.max(-R + r, Math.min(R - r, p.z));
}
function findCover(e) {
  let best = null, bd = 1e9; const P = player.pos, ep = e.root.position;
  for (const c of COVERS) {
    const cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2, hw = Math.max(c.maxX - c.minX, c.maxZ - c.minZ) / 2;
    let dx = cx - P.x, dz = cz - P.z; const dl = Math.hypot(dx, dz) || 1; if (dl < 7 || dl > 34) continue; dx /= dl; dz /= dl;
    const off = hw + 0.95, px = cx + dx * off, pz = cz + dz * off;
    if (Math.abs(px) > R - 2 || Math.abs(pz) > R - 2) continue;
    const d = Math.hypot(px - ep.x, pz - ep.z) + Math.random() * 6;
    if (d < bd) { bd = d; best = { x: px, z: pz, dx, dz, hw }; }
  }
  return best;
}
function stepToward(e, tx, tz, spd, dt) {
  const p = e.root.position, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
  if (d > 0.05) {
    const k = Math.min(1, spd * dt / d), bx = p.x, bz = p.z; p.x += dx * k; p.z += dz * k;
    if (e._sdT > 0) { e._sdT -= dt; p.x += (-dz / d) * e._sd * spd * dt; p.z += (dx / d) * e._sd * spd * dt; }
    collide(p, e.radius, 0);
    // unstick: if a column or crate eats most of the step for a moment, sidestep around it
    if (d > 3 && Math.hypot(p.x - bx, p.z - bz) < spd * dt * 0.3) { e._stk = (e._stk || 0) + dt; if (e._stk > 0.35 && !(e._sdT > 0)) { e._sd = Math.random() < 0.5 ? 1 : -1; e._sdT = 0.9; e._stk = 0; } } else e._stk = 0;
  }
  return d;
}
function separate(e) {
  const p = e.root.position; let mx = 0, mz = 0;
  // v12e216: 0.03 was a nudge, so a squad stacked into one silhouette. Push scales with overlap.
  for (const o of enemies) { if (o === e || o.dead) continue; const ox = p.x - o.root.position.x, oz = p.z - o.root.position.z, od = Math.hypot(ox, oz); if (od < 1.9 && od > 0.001) { const k = (1.9 - od) / 1.9; mx += (ox / od) * k; mz += (oz / od) * k; } }
  if (mx || mz) { const ml = Math.hypot(mx, mz) || 1; p.x += (mx / ml) * 0.075; p.z += (mz / ml) * 0.075; }
}
function stepEnemies(dt) {
  let boss = null;
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.dead) {
      if (e.root.userData.sh) e.root.userData.sh.visible = false; if (e.root.userData.hbBg) { e.root.userData.hbBg.visible = false; e.root.userData.hbFg.visible = false; }
      e.deadT += dt; const k = Math.min(1, e.deadT / 0.5); if (e.fly) e.root.position.y = Math.max(0, e.root.position.y - 9 * dt);
      if (e.anim) { e.anim.mixer.update(dt); e.anim.gun.visible = e.deadT < 0.6; e.mat.emissive.setHex(e.deadT < 0.25 ? 0xff5a20 : 0x000000); }
      else { e.root.rotation.x = -k * 1.5; e.root.rotation.y += dt * (1 - k) * 3; e.root.position.y = -k * 0.25; }
      if (e.deadT > 1.6) { e.root.position.y -= (e.deadT - 1.6) * 1.5; if (e.deadT > 3) { scene.remove(e.root); enemies.splice(i, 1); } }
      continue;
    }
    if (e.type === 'boss') boss = e;
    if (e.spawnT > 0) { e.spawnT -= dt; e.root.scale.setScalar(Math.max(0.05, 1 - e.spawnT / 0.5)); if (e.spawnT <= 0) e.root.scale.setScalar(1); }
    const __tg = pickTarget(e.root.position); const __sv = player.pos.clone(); player.pos.copy(__tg.pos); CUR.t = __tg;
    if (e.lurker) { if (e.baseSpd == null) e.baseSpd = e.speed; const sn = lurkSeen(e); e.lurkSeen = sn; e.speed = e.baseSpd * (sn ? 0 : 1.6); if (e.lurkGl) e.lurkGl.material.opacity = sn ? 0.25 : 0.7; }
    if (e.slowT && e.slowT > performance.now()) { if (e.slowBs == null) e.slowBs = e.speed; e.speed = e.slowBs * 0.55; } else if (e.slowBs != null) { e.speed = e.slowBs; e.slowBs = null; }
    e.t += dt; const p = e.root.position; const dx = player.pos.x - p.x, dz = player.pos.z - p.z, dist = Math.hypot(dx, dz) || 0.001;
    { const _ty = Math.atan2(dx, dz); if (e.type === 'bulwark') { let _da = _ty - e.root.rotation.y; _da = Math.atan2(Math.sin(_da), Math.cos(_da)); e.root.rotation.y += _da * Math.min(1, dt * 1.8); } else e.root.rotation.y = _ty; } const fxn = dx / dist, fzn = dz / dist;
    if (e.stunT > 0) { e.stunT -= dt; if (e.empSup > 0) e.empSup -= dt; if (e.shieldMesh) e.shieldMesh.visible = e.shield > 0 && !(e.empSup > 0); if (e.plateMesh) { const _s2 = e.empSup > 0; e.plateEdge.material.opacity = _s2 ? 0.08 : 0.4; e.plateCore.material.emissive.setHex(_s2 ? 0x000000 : 0x0a2038); } if (e.mat) { e.mat.emissive.setHex(Math.sin(e.t * 18) > 0 ? 0x2a7a9a : 0x000000); e.mat.emissiveIntensity = 1; } if (e.laser) e.laser.visible = false; if (e.bar) { e.bar.visible = true; e.bar.quaternion.copy(e.root.quaternion).invert().multiply(camera.quaternion); if (e.barFg && e.type !== 'boss') { const _f = Math.max(0.001, e.hp / e.maxHp); e.barFg.scale.x = _f; e.barFg.position.x = -(1 - _f) * e.barW / 2; barTint(e, (e.type === 'berserk' && e.enr) ? 1 : 2); } } if (e.anim) e.anim.mixer.update(dt); player.pos.copy(__sv); CUR.t = null; continue; }
    let moving = false;
    if (e.type === 'scout') {
      // flanker: circle to the side, then rush and hit in melee
      if (e.sub !== 'rush') {
        e.flankT -= dt;
        if (!e.flankPt || e.flankT <= 0) { const a = Math.atan2(p.z - player.pos.z, p.x - player.pos.x) + e.flankSide * 1.0; e.flankPt = { x: player.pos.x + Math.cos(a) * 10, z: player.pos.z + Math.sin(a) * 10 }; e.flankT = 0.6; }
        const d = stepToward(e, e.flankPt.x, e.flankPt.z, e.speed, dt); moving = true;
        if (d < 2.5 || dist < 9) e.sub = 'rush';
      } else {
        stepToward(e, player.pos.x, player.pos.z, e.speed * 1.25, dt); moving = true;
        if (dist < 1.9) { e.atkT -= dt; if (e.atkT <= 0) { hurtT(9 * diff().dmg, p.clone()); e.atkT = 0.7; e.armR.rotation.x = -2.2; } }
      }
    } else if (e.type === 'stalker') {
      // cloaked flanker: shimmers while cloaked, uncloaks for good when close or hit
      if (e.cloaked === undefined) e.cloaked = true;
      if (e.cloaked && (dist < 13 || e.flash > 0)) { e.cloaked = false; e.root.visible = true; spark(p.clone().setY(1.3), 0xd05aff, 22, 6); sfx('shieldbreak', 0.7); if (!state._stalkW) { state._stalkW = 1; say('STALKER', 1.2, 'Cloaked flankers - watch for the shimmer'); } }
      e.root.visible = e.cloaked ? Math.sin(e.t * 9) > 0.2 : true;
      if (e.sub !== 'rush') {
        e.flankT -= dt;
        if (!e.flankPt || e.flankT <= 0) { const a = Math.atan2(p.z - player.pos.z, p.x - player.pos.x) + e.flankSide * 1.2; e.flankPt = { x: player.pos.x + Math.cos(a) * 7, z: player.pos.z + Math.sin(a) * 7 }; e.flankT = 0.5; }
        const d = stepToward(e, e.flankPt.x, e.flankPt.z, e.speed, dt); moving = true;
        if (d < 2 || dist < 8) e.sub = 'rush';
      } else {
        stepToward(e, player.pos.x, player.pos.z, e.speed * 1.3, dt); moving = true;
        if (dist < 1.9) { e.atkT -= dt; if (e.atkT <= 0) { hurtT(12 * diff().dmg, p.clone()); e.atkT = 0.65; e.armR.rotation.x = -2.2; } }
      }
    } else if (e.type === 'drone') {
      e.orb = (e.orb === undefined ? Math.random() * 6.283 : e.orb) + dt * 0.45 * e.strafe; const want = 12 + Math.sin(e.t * 0.6) * 3;
      stepToward(e, player.pos.x + Math.cos(e.orb) * want, player.pos.z + Math.sin(e.orb) * want, e.speed * 1.3, dt); moving = true;
      e.shootT -= dt; if (e.shootT <= 0 && dist < 36) { enemyShoot(e, 0, 19, 0.05); e.dburst = (e.dburst || 0) + 1; e.shootT = e.dburst % 3 === 0 ? 2.0 + Math.random() * 1.2 : 0.2; }
    } else if (e.type === 'skimmer') {
      // flying hunter: holds a ring and strafes, spins its rotors up as a tell, then dives.
      // A hit during the dive breaks it off and it climbs back out.
      if (e.tellR) e.tellR.visible = false;
      e.orb = (e.orb === undefined ? Math.random() * 6.283 : e.orb) + dt * 0.62 * e.strafe;
      if (e.dive > 0) {
        stepToward(e, player.pos.x, player.pos.z, e.speed * 3.6, dt); moving = true;
        e.root.position.y = Math.max(1.35, e.root.position.y - dt * 7.5);
        if (dist < 2.0) { hurtT(14 * diff().dmg, p.clone()); spark(p.clone().setY(1.2), 0x8ae0ff, 16, 6); sfx('hit', 0.7); e.dive = 0; e.diveT = 3.2 + Math.random() * 1.4; e.root.position.y = e.hoverY; }
        else if (e.dive - dt <= 0) { e.dive = 0; e.diveT = 3.2 + Math.random() * 1.4; e.root.position.y = e.hoverY; }
        else e.dive -= dt;
      } else if (e.tell > 0) {
        e.tell -= dt;
        e.root.position.y = e.hoverY + 0.55 + Math.sin(e.t * 42) * 0.07;
        if (e.tellR) { const _k = 1 - Math.max(0, e.tell) / 0.6; e.tellR.visible = true; e.tellR.scale.setScalar(0.55 + _k * 1.7); e.tellR.material.opacity = 0.95 - _k * 0.45; }
        if (e.tell <= 0) { e.dive = 1.5; sfx('lock', 0.45); }
      } else {
        const want = e.ring + Math.sin(e.t * 0.7) * 2.5;
        stepToward(e, player.pos.x + Math.cos(e.orb) * want, player.pos.z + Math.sin(e.orb) * want, e.speed, dt); moving = true;
        e.diveT -= dt;
        if (e.diveT <= 0 && dist < 27) { e.tell = 0.6; sfx('lock', 0.35); }
        e.shootT -= dt; if (e.shootT <= 0 && dist < 30) { enemyShoot(e, 0, 15, 0.05); e.shootT = 2.4 + Math.random() * 1.2; }
      }
      if (e.fans) { e.spin += dt * ((e.tell > 0 || e.dive > 0) ? 34 : 11); for (let _f = 0; _f < e.fans.length; _f++) e.fans[_f].rotation.y = e.spin * (_f ? 1 : -1); }
      if (e.flinch > 0 && (e.dive > 0 || e.tell > 0)) { e.dive = 0; e.tell = 0; e.diveT = 3.0; e.root.position.y = e.hoverY; if (!e.brkFx) { e.brkFx = 1; floatText(p.clone().setY(1.4), 'DIVE BROKEN', 'sg'); } }
      if (e.flinch <= 0) e.brkFx = 0;
    } else if (e.type === 'bomber') {
      stepToward(e, player.pos.x, player.pos.z, e.speed * (1 + Math.min(0.4, state.wave * 0.03)), dt); moving = true;
      if (e.flash <= 0) e.mat.emissive.setHex(Math.floor(e.t * (dist < 9 ? 16 : 5)) % 2 ? 0xff5a10 : 0x000000);
      if (dist < 2.2) damageEnemy(e, 99999, false, p.clone().setY(1), true);
    } else if (e.type === 'sentinel') {
      if (e.aiming) {
        e.aimT -= dt; if (e.aimT < 0.35 && !e.lock) { e.lock = tgtEye(); e.lock.y -= 0.2; }
        if (e.aimT <= 0) { e.aiming = false; enemyShoot(e, 0, 52, 0, e.lock, 24); e.lock = null; e.shootT = 3 + Math.random() * 1.6; sfx('snipeshot', 0.7); }
      } else {
        if (dist > 30) { stepToward(e, player.pos.x, player.pos.z, e.speed, dt); moving = true; }
        else if (dist < 18) { stepToward(e, p.x - fxn * 6, p.z - fzn * 6, e.speed * 1.4, dt); moving = true; }
        else { stepToward(e, p.x - fzn * e.strafe * 4, p.z + fxn * e.strafe * 4, e.speed * 0.6, dt); moving = true; e.strafeT -= dt; if (e.strafeT < 0) { e.strafe = -e.strafe; e.strafeT = 2 + Math.random() * 2; } }
        e.shootT -= dt; if (e.shootT <= 0 && dist < 40) { e.aiming = true; e.aimT = 1.4; e.lock = null; sfx('lock', 0.5); }
      }
    } else if (e.type === 'boss') {
      const hpf = e.hp / e.maxHp;
      if (e.sig === undefined) { e.sig = isStory() ? stageOf(state.wave) : (state.wave >= 15 && !isRush()) ? 5 : -1; e.sigT = 3; }
      e.sigT -= dt;
      if (e.sig === 0 && e.sigT <= 0) { e.sigT = 6; if (dist < 9 && !e.slamT) { e.slamT = 0.9; const _rm = new THREE.Mesh(new THREE.RingGeometry(8.2, 9, 40), new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); _rm.rotation.x = -Math.PI / 2; _rm.position.y = 0.07; const _dm = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); _dm.rotation.x = -Math.PI / 2; _dm.position.y = 0.06; e.root.add(_rm); e.root.add(_dm); e.slamRing = _rm; e.slamDisc = _dm; say('RIFT SLAM INCOMING', 0.9, 'Get away from the boss!'); sfx('lock', 0.7); } }
      if (e.slamT) {
        e.slamT -= dt; const _f = 1 - Math.max(0, e.slamT) / 0.9;
        if (e.slamDisc) e.slamDisc.scale.setScalar(Math.max(0.05, _f * 9));
        if (e.slamRing) e.slamRing.material.opacity = 0.4 + 0.5 * Math.abs(Math.sin(t * 12));
        if (e.slamT <= 0) { if (e.slamRing) { e.root.remove(e.slamRing); e.slamRing = null; } if (e.slamDisc) { e.root.remove(e.slamDisc); e.slamDisc = null; } e.slamT = 0; if (dist < 9) { hurtT(22 * diff().dmg, p.clone()); player.shake = 0.8; say('RIFT SLAM', 1, ''); } spark(p.clone(), 0xff4fd8, 30, 10); sfx('boom', 0.8); }
      }
      else if (e.sig === 1 && e.sigT <= 0 && !e.blinkT) { e.sigT = 9; const _ba = Math.random() * 6.283; e.blinkPt = { x: Math.max(-R + 2, Math.min(R - 2, player.pos.x + Math.cos(_ba) * 7)), z: Math.max(-R + 2, Math.min(R - 2, player.pos.z + Math.sin(_ba) * 7)) }; e.blinkT = 0.85; spark(p.clone().setY(1.4), 0xb69cff, 20, 6); const _br = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.1, 40), new THREE.MeshBasicMaterial({ color: 0xb69cff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); _br.rotation.x = -Math.PI / 2; _br.position.set(e.blinkPt.x, 0.07, e.blinkPt.z); const _bd = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: 0xb69cff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); _bd.rotation.x = -Math.PI / 2; _bd.position.set(e.blinkPt.x, 0.06, e.blinkPt.z); scene.add(_br); scene.add(_bd); e.blinkRing = _br; e.blinkDisc = _bd; say('BLINK INCOMING', 0.85, 'Watch the marked spot!'); sfx('lock', 0.7); }
      else if (e.sig === 2 && e.sigT <= 0) { e.sigT = 8; say('ASSEMBLY', 1.4, 'The Overlord builds reinforcements'); for (let k = 0; k < 2; k++) spawnEnemy('grunt'); sfx('boss', 0.5); }
      else if (e.sig === 3 && e.sigT <= 0) { e.sigT = 5; let _hl = 0; for (const o of enemies) { if (o.dead || o === e || o.hp <= 0) continue; o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.04); _hl++; } if (_hl) { say('OVERCHARGE', 1, 'The Tempest empowers the swarm'); sfx('powerup', 0.5); } }
      else if (e.sig === 5) {
        if (!e.orbs) { const _og = new THREE.BoxGeometry(0.5, 0.5, 0.5), _om = new THREE.MeshBasicMaterial({ color: 0xc070ff, fog: false }); e.orbs = []; for (let _oi = 0; _oi < 6; _oi++) { const _o = new THREE.Mesh(_og, _om); e.root.add(_o); e.orbs.push(_o); } e.barFg.material.color.setHex(0xc070ff); e._bc0 = 0xc070ff; }
        e.orbA = (e.orbA || 0) + dt * (e.gpT ? 5 : 1.6); for (let _oi = 0; _oi < e.orbs.length; _oi++) { const _oa = e.orbA + _oi * 1.0472, _or = e.gpT ? 2.0 : 2.8; e.orbs[_oi].position.set(Math.cos(_oa) * _or, 2.1 + Math.sin(t * 2 + _oi) * 0.3, Math.sin(_oa) * _or); e.orbs[_oi].rotation.set(t * 2, t * 3, 0); }
        if (e.sigT <= 0 && !e.gpT && dist < 40 && NET.mode !== 'client') { e.sigT = 9; e.gpT = 1.8; const _gr = new THREE.Mesh(new THREE.RingGeometry(5.6, 6, 40), new THREE.MeshBasicMaterial({ color: 0xc070ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); _gr.rotation.x = -Math.PI / 2; _gr.position.y = 0.07; e.root.add(_gr); e.gpRing = _gr; say('GRAVITY PULL', 1.1, 'It drags you in. Break away or sprint out!'); sfx('pull', 0.8); }
        if (e.gpT) {
          e.gpT -= dt; if (e.gpRing) { e.gpRing.material.opacity = 0.4 + 0.5 * Math.abs(Math.sin(t * 14)); e.gpRing.scale.setScalar(Math.max(0.3, 0.3 + e.gpT / 1.8 * 1.5)); }
          if (e.gpT < 1.2 && NET.mode !== 'client' && state.alive && !state.down) { const _px = e.root.position.x - __sv.x, _pz = e.root.position.z - __sv.z, _pl = Math.hypot(_px, _pz); if (_pl > 4) { player.vel.x += _px / _pl * 45 * dt; player.vel.z += _pz / _pl * 45 * dt; } }
          if (e.gpT <= 0) { e.gpT = 0; if (e.gpRing) { e.root.remove(e.gpRing); e.gpRing.material.dispose(); e.gpRing = null; } if (dist < 7) { hurtT(18 * diff().dmg, p.clone()); player.shake = 0.7; say('SINGULARITY BLAST', 0.9, ''); } spark(p.clone().setY(1.2), 0xc070ff, 24, 7); sfx('blast', 0.8); }
        }
      }
      else if (e.sig === 4) { e.spiralA = (e.spiralA || 0) + dt * 2.2; e.spiralT = (e.spiralT === undefined ? 1 : e.spiralT) - dt; if (e.spiralT <= 0 && dist < 40) { e.spiralT = 0.9; for (let k = 0; k < 3; k++) enemyShoot(e, e.spiralA + k * 2.094, 12, 0); } }
      if (e.blinkT) { e.blinkT -= dt; const _bf = 1 - Math.max(0, e.blinkT) / 0.85; if (e.blinkDisc) e.blinkDisc.scale.setScalar(Math.max(0.05, _bf * 2.1)); if (e.blinkRing) e.blinkRing.material.opacity = 0.4 + 0.5 * Math.abs(Math.sin(t * 12)); if (e.blinkT <= 0) { if (e.blinkRing) { scene.remove(e.blinkRing); e.blinkRing = null; } if (e.blinkDisc) { scene.remove(e.blinkDisc); e.blinkDisc = null; } e.blinkT = 0; if (e.blinkPt) { p.x = e.blinkPt.x; p.z = e.blinkPt.z; } spark(p.clone().setY(1.4), 0xb69cff, 26, 7); say('BLINK', 0.7, ''); sfx('shieldbreak', 0.6); } }
      if (e.charging) {
        e.chargeDur -= dt; stepToward(e, player.pos.x, player.pos.z, 11, dt); moving = true; e.mat.emissive.setHex(0x550044);
        if (!e.chargeHit && dist < 3.2) { e.chargeHit = true; hurtT(26 * diff().dmg, p.clone()); player.shake = 0.6; }
        if (e.chargeDur <= 0) { e.charging = false; e.mat.emissive.setHex(0x000000); e.chargeT = 8 + Math.random() * 3; }
      } else if (e.chanT) {
        e.chanT -= dt; const _cf = 1 - Math.max(0, e.chanT) / 6;
        if (e.chanDisc) e.chanDisc.scale.setScalar(Math.max(0.05, _cf * 26));
        if (e.chanRing) e.chanRing.material.opacity = 0.4 + 0.5 * Math.abs(Math.sin(t * 14));
        if (Math.random() < dt * 8) spark(p.clone().setY(0.4), 0xffffff, 3, 3);
        if (e.hp < e.chanHp - e.maxHp * 0.08) { e.chanT = 0; if (e.chanRing) { e.root.remove(e.chanRing); e.chanRing = null; } if (e.chanDisc) { e.root.remove(e.chanDisc); e.chanDisc = null; } e.volleyT = Math.max(e.volleyT, 3); e.mortarT = (e.mortarT || 0) + 3; e.novaT = (e.novaT || 0) + 3; e.hitK = 1; say('CHANNEL BROKEN', 1.5, 'The boss staggers!'); sfx('shieldbreak', 0.9); spark(p.clone().setY(1.5), 0x7ce8ff, 30, 8); }
        else if (e.chanT <= 0) { e.chanT = 0; if (e.chanRing) { e.root.remove(e.chanRing); e.chanRing = null; } if (e.chanDisc) { e.root.remove(e.chanDisc); e.chanDisc = null; } say('RIFT BLAST', 1.2, ''); sfx('boom', 1); player.shake = Math.max(player.shake, 0.9); for (let k = 0; k < 12; k++) { const _ba = k / 12 * 6.2832; spark(new THREE.Vector3(p.x + Math.cos(_ba) * 8, 0.5, p.z + Math.sin(_ba) * 8), 0xff5030, 8, 6); } if (player.pos.y < 2.0) { hurtT(30 * diff().dmg, p.clone()); } else { say('BLAST DODGED', 1, '+25'); state.score += 25; } if (NET.mode === 'host') for (const pl of NET.players.values()) { if (pl.alive && pl.pos.y < 2.0) netTo(pl.pid, { t: 'hurt', n: 30 * diff().dmg, x: pl.pos.x, z: pl.pos.z }); } }
      } else {
        if (dist > 17) { stepToward(e, player.pos.x, player.pos.z, e.speed, dt); moving = true; }
        else if (dist < 10) { stepToward(e, p.x - fxn * 5, p.z - fzn * 5, e.speed, dt); moving = true; }
        else { stepToward(e, p.x - fzn * e.strafe * 4, p.z + fxn * e.strafe * 4, e.speed * 0.6, dt); moving = true; }
        e.strafeT -= dt; if (e.strafeT < 0) { e.strafe = -e.strafe; e.strafeT = 2 + Math.random() * 2; }
        if (!e.warn2 && e.hp < e.maxHp * 0.6) { e.warn2 = true; say('THE RIFT DESTABILIZES', 1.6, 'The boss is about to tear the arena open'); sfx('lock', 0.7); sfx('phase', 0.7); }
        if (!e.phase2 && e.hp < e.maxHp * 0.5 && NET.mode !== 'client') { e.phase2 = true; say('BREACH SHIFT', 2, 'The arena tears open - rift cracks burn'); sfx('boss', 0.9); sfx('phase', 0.8); player.shake = Math.max(player.shake, 0.7); spark(p.clone().setY(2), 0xff5030, 40, 10); const _rl = []; for (let k = 0; k < 5; k++) { const _ra = Math.random() * 6.2832, _rd = 5 + Math.random() * Math.max(4, R - 12); const _rx = Math.max(-R + 3, Math.min(R - 3, Math.cos(_ra) * _rd)), _rz = Math.max(-R + 3, Math.min(R - 3, Math.sin(_ra) * _rd)); if (Math.hypot(_rx - player.pos.x, _rz - player.pos.z) > 3.5) _rl.push([Math.round(_rx * 10) / 10, Math.round(_rz * 10) / 10]); } RIFT.set(_rl); for (let k = 0; k < 3; k++) spawnEnemy('drone'); }
        if (!e.enraged && e.hp < e.maxHp * 0.3) { e.enraged = true; e.speed *= 1.3; e.volleyT = Math.min(e.volleyT, 0.8); say('BOSS ENRAGED', 1.3, 'It moves and shoots faster'); sfx('boss', 0.8); sfx('phase', 0.8); spark(p.clone().setY(2), 0xff3050, 26, 7); }
        if (!e.phase3 && e.hp < e.maxHp * 0.2 && NET.mode !== 'client') { e.phase3 = true; e.chanT = 6; e.chanHp = e.hp; const _cr = new THREE.Mesh(new THREE.RingGeometry(25, 26, 56), new THREE.MeshBasicMaterial({ color: 0xff4030, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); _cr.rotation.x = -Math.PI / 2; _cr.position.y = 0.08; const _cd = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: 0xff5030, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); _cd.rotation.x = -Math.PI / 2; _cd.position.y = 0.07; e.root.add(_cr); e.root.add(_cd); e.chanRing = _cr; e.chanDisc = _cd; say('FINAL STAND', 2, 'Break the channel with damage, or jump the blast!'); sfx('boss', 1); sfx('phase', 0.9); spark(p.clone().setY(2), 0xffffff, 30, 8); }
        e.volleyT -= dt; if (e.volleyT <= 0) { for (let k = -2; k <= 2; k++) enemyShoot(e, k * 0.14, 14, 0.02); e.volleyT = e.enraged ? 1.3 : hpf < 0.5 ? 1.8 : 2.5; }
        if (NET.mode !== 'client') {
          if (e.phase2) { e.novaT = (e.novaT === undefined ? 4 : e.novaT) - dt; if (e.novaT <= 0 && dist < 42) { e.novaT = 7; for (let k = 0; k < 14; k++) enemyShoot(e, k * 0.4488, 12, 0); say('RIFT NOVA', 0.8, ''); sfx('boss', 0.5); } }
          e.mortarT = (e.mortarT === undefined ? 10 : e.mortarT) - dt;
          if (e.mortarT <= 0 && dist < 42) {
            e.mortarT = 11 + Math.random() * 4; e.mortars = e.mortars || [];
            for (let k = 0; k < 3; k++) {
              const _a2 = Math.random() * 6.283, _r2 = 1.5 + Math.random() * 6.5;
              const _mx = Math.max(-R + 2, Math.min(R - 2, player.pos.x + Math.cos(_a2) * _r2)), _mz = Math.max(-R + 2, Math.min(R - 2, player.pos.z + Math.sin(_a2) * _r2));
              const _ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 3, 32), new THREE.MeshBasicMaterial({ color: 0xff7a30, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); _ring.rotation.x = -Math.PI / 2; _ring.position.set(_mx, 0.07, _mz); scene.add(_ring);
              e.mortars.push({ ring: _ring, x: _mx, z: _mz, t: 1.3 });
            }
            say('MORTAR BARRAGE', 0.9, 'Move out of the marked rings!'); sfx('lock', 0.7);
          }
          if (e.mortars) for (let _mi = e.mortars.length - 1; _mi >= 0; _mi--) {
            const mo = e.mortars[_mi]; mo.t -= dt; mo.ring.material.opacity = 0.4 + 0.5 * Math.abs(Math.sin(mo.t * 14)); mo.ring.scale.setScalar(1 + (1.3 - Math.max(0, mo.t)) * 0.15);
            if (mo.t <= 0) {
              scene.remove(mo.ring); mo.ring.material.dispose(); e.mortars.splice(_mi, 1);
              const _ep = new THREE.Vector3(mo.x, 0.4, mo.z); spark(_ep, 0xff8a40, 26, 9); sfx('boom', 0.6); boomLight.position.copy(_ep); boomT = Math.max(boomT, 0.25); player.shake = Math.max(player.shake || 0, 0.25);
              if (state.alive && !state.down && Math.hypot(player.pos.x - mo.x, player.pos.z - mo.z) < 3.4) hurt(20 * diff().dmg, _ep);
              hazardHit(mo.x, mo.z, 3.4, 55);
            }
          }
        }
        if (hpf < 0.5) { e.ringT -= dt; if (e.ringT <= 0) { for (let k = 0; k < 12; k++) enemyShoot(e, (k / 12) * 6.283, 11, 0); e.ringT = 7; } }
        e.chargeT -= dt; if (e.chargeT <= 0 && dist < 26) { e.charging = true; e.chargeDur = 1.2; e.chargeHit = false; say('CHARGE!', 1, ''); }
        if ((e.summoned === 0 && hpf < 0.66) || (e.summoned === 1 && hpf < 0.33)) { e.summoned++; say('REINFORCEMENTS', 2, 'Rushers incoming'); for (let k = 0; k < 3; k++) spawnEnemy('scout'); sfx('boss', 0.6); }
      }
    } else if (e.type === 'charger') {
      // winds up, then charges in a straight line; dazed afterwards
      if (!state._chgW) { state._chgW = 1; say('CHARGER', 1.4, 'It rushes in a straight line - sidestep, then shoot it while dazed'); }
      if (e.chgS === undefined) { e.chgS = 'walk'; e.chgT = 1.5 + Math.random(); }
      e.chgT -= dt;
      if (e.chgS === 'walk') { const want = 12; if (dist > want) { p.x += fxn * e.speed * dt; p.z += fzn * e.speed * dt; collide(p, e.radius, 0); moving = true; } if (e.chgT <= 0 && dist < 22) { e.chgS = 'wind'; e.chgT = 0.9; e.chgDx = fxn; e.chgDz = fzn; } }
      else if (e.chgS === 'wind') { e.flash = Math.max(e.flash || 0, 0.05); e.chgDx = fxn; e.chgDz = fzn; if (e.chgT <= 0) { e.chgS = 'rush'; e.chgT = 1.3; sfx('lock', 0.5); } }
      else if (e.chgS === 'rush') { const sp = 15, _cx = p.x, _cz = p.z; p.x += e.chgDx * sp * dt; p.z += e.chgDz * sp * dt; collide(p, e.radius, 0); moving = true; if (!e.chgHit && e.chgT > 0.15 && Math.hypot(p.x - _cx, p.z - _cz) < sp * dt * 0.4 && NET.mode !== 'client') { e.chgS = 'dazed'; e.chgT = 3.2; e.wallStun = 1; e.flash = 0.2; spark(p.clone().setY(1.2), 0xffe080, 18, 6); floatText(p.clone().setY(2.6), 'STUNNED', 'k'); sfx('shieldbreak', 0.4); player.shake = Math.max(player.shake || 0, 0.15); } if (e.hitK !== undefined) e.hitK = Math.max(e.hitK, 0); if (!e.chgHit && dist < 1.7 && state.alive && !state.down) { e.chgHit = 1; hurt(28 * diff().dmg, new THREE.Vector3(p.x, 0, p.z)); player.shake = Math.max(player.shake || 0, 0.4); e.chgT = 0; } if (e.chgT <= 0) { e.chgS = 'dazed'; e.chgT = 1.8; e.chgHit = 0; spark(p.clone().setY(1), 0xffc060, 8, 4); } }
      else if (e.chgS === 'dazed') { if (e.flash <= 0) e.mat.emissive.setHex(Math.floor(e.t * 6) % 2 ? 0x6a5a00 : 0x1a1400); if (e.chgT <= 0) { e.chgS = 'walk'; e.chgT = 2 + Math.random() * 1.5; } }
    } else if (e.type === 'ravager') {
      // stalks in, crouches and glows, then leaps through the air and slams down
      if (!state._ravW) { state._ravW = 1; say('RAVAGER', 1.4, 'It leaps through the air - move before it lands'); }
      if (e.ravS === undefined) { e.ravS = 'walk'; e.ravT = 1.2 + Math.random(); }
      e.ravT -= dt;
      if (e.ravS === 'walk') { const want = 11; if (dist > want) { p.x += fxn * e.speed * dt; p.z += fzn * e.speed * dt; collide(p, e.radius, 0); moving = true; } if (e.ravT <= 0 && dist < 20) { e.ravS = 'crouch'; e.ravT = 0.7; sfx('lock', 0.45); } }
      else if (e.ravS === 'crouch') { e.flash = Math.max(e.flash || 0, 0.05); e.ravDx = fxn; e.ravDz = fzn; if (e.ravT <= 0) { e.ravS = 'leap'; e.ravT = 0.75; } }
      else if (e.ravS === 'leap') { const sp = Math.max(12, dist / 0.75); p.x += e.ravDx * sp * dt; p.z += e.ravDz * sp * dt; e.leapY = Math.max(0, Math.sin((1 - e.ravT / 0.75) * Math.PI) * 4); moving = true; if (e.ravT <= 0) { e.leapY = 0; e.ravS = 'land'; e.ravT = 1.4; spark(p.clone().setY(0.4), 0xff4ad0, 16, 6); sfx('boom', 0.55); player.shake = Math.max(player.shake || 0, dist < 6 ? 0.5 : 0.15); if (dist < 2.8 && state.alive && !state.down) hurt(20 * diff().dmg, new THREE.Vector3(p.x, 0, p.z)); const rr = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xff4ad0, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); rr.rotation.x = -Math.PI / 2; rr.position.set(p.x, 0.12, p.z); rr.scale.setScalar(1.2); scene.add(rr); fx.push({ m: rr, v: new THREE.Vector3(), life: 0.45, grav: 0, still: true, fadeT: 0.45, s0: 1.2 }); } }
      else if (e.ravS === 'land') { if (e.flash <= 0) e.mat.emissive.setHex(Math.floor(e.t * 6) % 2 ? 0x6a5a00 : 0x1a1400); if (e.ravT <= 0) { e.ravS = 'walk'; e.ravT = 1.6 + Math.random() * 1.5; } }
    } else if (e.type === 'mender') {
      // support: keeps its distance, pulses a heal onto nearby wounded allies every 4 s
      if (!state._mendW) { state._mendW = 1; say('MENDER', 1.4, 'It heals the others - kill it first'); }
      const want = 13; let mx = 0, mz = 0;
      if (dist > want) { mx = fxn; mz = fzn; } else if (dist < want - 4) { mx = -fxn * 0.7; mz = -fzn * 0.7; }
      e.strafeT -= dt; if (e.strafeT < 0) { e.strafe = -e.strafe; e.strafeT = 1 + Math.random(); }
      mx += -fzn * 0.8 * e.strafe; mz += fxn * 0.8 * e.strafe;
      const ml = Math.hypot(mx, mz); if (ml > 0.05) { p.x += (mx / ml) * e.speed * dt; p.z += (mz / ml) * e.speed * dt; collide(p, e.radius, 0); moving = true; }
      if (e.healT === undefined) e.healT = 2.5;
      e.healT -= dt;
      if (e.healT <= 0) {
        e.healT = 4; let healed = 0;
        for (const o of enemies) {
          if (o.dead || o === e || o.type === 'boss' || o.hp >= o.maxHp) continue;
          if (Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z) > 9) continue;
          o.hp = Math.min(o.maxHp, o.hp + 30); healed++;
          tracer(p.clone().setY(1.3 * e.scale), o.root.position.clone().setY(1.2 * o.scale), 0x6aff9a);
          spark(o.root.position.clone().setY(1.2 * o.scale), 0x6aff9a, 10, 5);
          if (healed >= 3) break;
        }
        if (healed) { floatText(p.clone().setY(2.2 * e.scale), 'MEND +' + healed * 30, ''); sfx('powerup', 0.35);
          const rr = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x6aff9a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
          rr.rotation.x = -Math.PI / 2; rr.position.set(p.x, 0.12, p.z); rr.scale.setScalar(1.5); scene.add(rr); fx.push({ m: rr, v: new THREE.Vector3(), life: 0.5, grav: 0, still: true, fadeT: 0.5, s0: 1.5 }); }
      }
    } else if (e.type === 'shifter') {
      // breach-touched skirmisher: keeps mid range, fires snapshots, blinks sideways or toward you
      if (!state._shftW) { state._shftW = 1; say('SHIFTER', 1.4, 'It blinks through the breach - watch for the flicker'); }
      const want = 10; let mx = 0, mz = 0;
      if (dist > want) { mx = fxn; mz = fzn; } else if (dist < want - 3) { mx = -fxn * 0.7; mz = -fzn * 0.7; }
      e.strafeT -= dt; if (e.strafeT < 0) { e.strafe = -e.strafe; e.strafeT = 0.8 + Math.random() * 0.8; }
      mx += -fzn * 0.9 * e.strafe; mz += fxn * 0.9 * e.strafe;
      const ml = Math.hypot(mx, mz); if (ml > 0.05) { p.x += (mx / ml) * e.speed * dt; p.z += (mz / ml) * e.speed * dt; collide(p, e.radius, 0); moving = true; }
      e.shootT -= dt; if (e.shootT <= 0 && dist < 28) { enemyShoot(e, 0, 19, 0.07); e.shootT = 1.4 + Math.random() * 0.8; }
      if (e.shiftT === undefined) e.shiftT = 2.5 + Math.random() * 1.5;
      e.shiftT -= dt;
      if (e.flash <= 0) e.mat.emissive.setHex(Math.floor(e.t * (e.shiftT < 0.5 ? 14 : 3)) % 2 ? 0x2a1a4a : 0x000000);
      if (e.shiftT <= 0) {
        e.shiftT = 3.5 + Math.random() * 1.5;
        const toward = dist > 14 ? 1 : 0;
        const ba = toward ? Math.atan2(fxn, fzn) + (Math.random() - 0.5) * 0.6 : Math.atan2(-fzn * e.strafe, fxn * e.strafe) + (Math.random() - 0.5) * 0.8;
        const bd = toward ? Math.min(6.5, dist - 5) : 5;
        const bx2 = p.x + Math.sin(ba) * bd, bz2 = p.z + Math.cos(ba) * bd;
        let free = Math.hypot(bx2, bz2) <= R - 1.5;
        if (free) for (const cl of colliders) { if (cl.maxX > bx2 - 0.4 && cl.minX < bx2 + 0.4 && cl.maxZ > bz2 - 0.4 && cl.minZ < bz2 + 0.4) { free = false; break; } }
        if (bd > 1 && free) {
          spark(p.clone().setY(1.2), 0xc080ff, 14, 5);
          tracer(p.clone().setY(1.2), new THREE.Vector3(bx2, 1.2, bz2), 0xc080ff);
          p.x = bx2; p.z = bz2;
          spark(p.clone().setY(1.2), 0xc080ff, 18, 6);
          sfx('shieldbreak', 0.35);
        }
      }
    } else if (e.type === 'burrower') {
      // dives underground (invisible, untouchable), tunnels fast to your feet, erupts with a shockwave, then fights above ground
      if (!state._burW) { state._burW = 1; say('BURROWER', 1.4, 'It dives underground and erupts under you'); }
      if (e.burT === undefined) { e.burT = 3; e.under = false; e.meleeCd = 0; }
      if (!e.mound) { e.mound = new THREE.Mesh(new THREE.ConeGeometry(0.9, 0.55, 10), new THREE.MeshBasicMaterial({ color: 0x8a6a34 })); e.mound.visible = false; scene.add(e.mound); }
      e.burT -= dt;
      if (!e.under) {
        stepToward(e, p.x + (player.pos.x - p.x) * 0.0 + (player.pos.x - p.x), p.z + (player.pos.z - p.z), e.speed * 0.9, dt); moving = true;
        e.meleeCd -= dt; if (dist < 2.3 && e.meleeCd <= 0 && state.alive && !state.down) { e.meleeCd = 1; hurt(10 * diff().dmg, e.root.position.clone()); }
        if (e.burT <= 0 && dist > 7) { e.under = true; e.burT = 3; e.root.visible = false; spark(new THREE.Vector3(p.x, 0.4, p.z), 0x8a6a34, 14, 5); sfx('gl', 0.3); }
        else if (e.burT <= 0) e.burT = 0.5;
      } else {
        stepToward(e, player.pos.x, player.pos.z, e.speed * 2.6, dt); e.mound.visible = true; e.mound.position.set(p.x, 0.28, p.z); e.mound.rotation.y += dt * 8; moving = false;
        e.dustT = (e.dustT || 0) - dt; if (e.dustT <= 0) { e.dustT = 0.12; spark(new THREE.Vector3(p.x, 0.2, p.z), 0xb08a50, 3, 2); }
        if (dist < 3 || e.burT <= -2) {
          e.under = false; e.burT = 3.4; e.root.visible = true; e.mound.visible = false; sfx('boom', 0.5); spark(new THREE.Vector3(p.x, 0.5, p.z), 0xffc860, 26, 8);
          const sr = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); sr.rotation.x = -Math.PI / 2; sr.position.set(p.x, 0.15, p.z); scene.add(sr); fx.push({ m: sr, v: new THREE.Vector3(), life: 0.6, grav: 0, still: true, fadeT: 0.6, s0: 2.5 });
          if (state.alive && !state.down && player.pos.y < 2.4 && dist < 5) { hurt(14 * diff().dmg, e.root.position.clone()); player.vel.y = Math.max(player.vel.y, 4); player.onGround = false; }
        }
      }
    } else if (e.type === 'leech') {
      // rusher that latches onto you and drains health. Jump to shake it off, or shoot it
      if (!state._lchW) { state._lchW = 1; say('LEECH', 1.4, 'It latches on and drains you - jump to shake it off'); }
      if (!e.halo) { e.halo = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 8, 24), new THREE.MeshBasicMaterial({ color: 0xffb02e, fog: false })); e.halo.rotation.x = Math.PI / 2; e.root.add(e.halo); }
      e.halo.position.y = 2.1; e.halo.rotation.z += dt * (e.latch ? 9 : 2); e.halo.scale.setScalar(e.latch ? 1.3 : 1);
      if (e.lchCd > 0) e.lchCd -= dt;
      if (e.latch) {
        e.latchT += dt; const _loc = !CUR.t || CUR.t.local;
        p.x = player.pos.x - fxn * 1.5 - fzn * 1.3; p.z = player.pos.z - fzn * 1.5 + fxn * 1.3; moving = false;
        e.drainT = (e.drainT || 0) - dt; if (e.drainT <= 0) { e.drainT = 0.5; hurtT(3 * diff().dmg, p.clone()); e.hp = Math.min(e.maxHp, e.hp + 3); sfx('latch', 0.5); }
        if ((_loc && !player.onGround) || e.latchT > 4 || !state.alive || state.down) { e.latch = false; e.lchCd = 3; const _sa = Math.atan2(-fzn, -fxn); p.x += Math.cos(_sa) * 2.5; p.z += Math.sin(_sa) * 2.5; collide(p, e.radius, 0); e.stunT = Math.max(e.stunT || 0, 0.6); spark(p.clone().setY(1.4), 0xffb02e, 12, 5); }
      } else {
        stepToward(e, player.pos.x, player.pos.z, e.speed, dt); moving = true;
        if (dist < 1.8 && !(e.lchCd > 0) && state.alive && !state.down && state.phase === 'play') { e.latch = true; e.latchT = 0; e.drainT = 0.2; spark(p.clone().setY(1.4), 0xffb02e, 10, 4); sfx('latch', 0.7); }
      }
    } else if (e.type === 'jammer') {
      // support caster: keeps its distance and beams you; while the beam holds, your ability cooldown is frozen. Kill it to cut the link
      if (!state._jamW) { state._jamW = 1; say('JAMMER', 1.4, 'Its beam freezes your ability cooldown - kill it'); }
      const want = 17; let mx = 0, mz = 0;
      if (dist > want + 3) { mx = fxn; mz = fzn; } else if (dist < want - 4) { mx = -fxn; mz = -fzn; }
      const ml = Math.hypot(mx, mz); if (ml > 0.05) { p.x += (mx / ml) * e.speed * dt; p.z += (mz / ml) * e.speed * dt; collide(p, e.radius, 0); moving = true; }
      if (!e.halo) { e.halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 24), new THREE.MeshBasicMaterial({ color: 0x3dffe0, fog: false })); e.halo.rotation.x = Math.PI / 2; e.root.add(e.halo); }
      e.halo.position.y = 2.7 + Math.sin(performance.now() / 300) * 0.08; e.halo.rotation.z += dt * 3;
      if (!e.jline) { const jg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]); e.jline = new THREE.Line(jg, new THREE.LineBasicMaterial({ color: 0x3dffe0, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); e.jline.frustumCulled = false; scene.add(e.jline); }
      const on = dist < 26 && state.alive && !state.down && state.phase === 'play'; e.jline.visible = on;
      if (on) { state.jamT = 0.5; const a = e.jline.geometry.attributes.position; a.setXYZ(0, p.x, 1.6 * e.scale, p.z); a.setXYZ(1, player.pos.x, player.pos.y - 0.4, player.pos.z); a.needsUpdate = true; e.jline.material.opacity = 0.5 + 0.4 * Math.abs(Math.sin(performance.now() / 120)); }
    } else if (e.type === 'hexer') {
      // caster: keeps its distance and plants a hex ring on your position that detonates after a short delay
      if (!state._hexW) { state._hexW = 1; say('HEXER', 1.4, 'It marks your spot - step out of the ring'); }
      const want = 14; let mx = 0, mz = 0;
      if (dist > want + 2) { mx = fxn; mz = fzn; } else if (dist < want - 3) { mx = -fxn; mz = -fzn; }
      const ml = Math.hypot(mx, mz); if (ml > 0.05) { p.x += (mx / ml) * e.speed * dt; p.z += (mz / ml) * e.speed * dt; collide(p, e.radius, 0); moving = true; }
      if (e.hexCd === undefined) e.hexCd = 1.5;
      if (!e.hex) { e.hexCd -= dt; if (e.hexCd <= 0 && dist < 40 && state.alive && !state.down && state.phase === 'play') {
        const hm = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xb04aff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
        hm.rotation.x = -Math.PI / 2; hm.position.set(player.pos.x, 0.14, player.pos.z); hm.scale.setScalar(3.2); scene.add(hm);
        e.hex = { m: hm, x: player.pos.x, z: player.pos.z, t: 1.4 }; spark(new THREE.Vector3(e.root.position.x, 1.6 * e.scale, e.root.position.z), 0xb04aff, 8, 4); sfx('gl', 0.3); } }
      else { e.hex.t -= dt; e.hex.m.material.opacity = 0.35 + 0.35 * Math.abs(Math.sin(e.hex.t * 9)); e.hex.m.material.color.setHex(e.hex.t < 0.45 ? 0xff3a2a : 0xb04aff);
        if (e.hex.t <= 0) { const hx = e.hex; spark(new THREE.Vector3(hx.x, 0.6, hx.z), 0xb04aff, 26, 8); sfx('boom', 0.5); if (state.alive && !state.down && player.pos.y < 2 && Math.hypot(player.pos.x - hx.x, player.pos.z - hx.z) < 3.2) hurt(20 * diff().dmg, new THREE.Vector3(hx.x, 0, hx.z)); scene.remove(hx.m); hx.m.material.dispose(); e.hex = null; e.hexCd = 3.6; } }
    } else if (e.type === 'anchor') {
      // area-denial bruiser: lumbers toward you and projects a slowing field
      if (!state._anchW) { state._anchW = 1; say('ANCHOR', 1.4, 'Its field slows you - kill it or back off'); }
      if (!e.aura) {
        const am = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x2ad0c0, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
        am.rotation.x = -Math.PI / 2; am.position.y = 0.1 / (e.scale || 1); am.scale.setScalar(7 / (e.scale || 1)); e.root.add(am); e.aura = am;
      }
      { const _in = dist < 7 && player.pos.y < 3; e.aura.material.opacity = (_in ? 0.55 : 0.26) + 0.16 * Math.sin(e.t * 4); e.aura.material.color.setHex(_in ? 0xff3a1a : 0x2ad0c0); }
      const want = 6; let mx = 0, mz = 0;
      if (dist > want) { mx = fxn; mz = fzn; }
      const ml = Math.hypot(mx, mz); if (ml > 0.05) { p.x += (mx / ml) * e.speed * dt; p.z += (mz / ml) * e.speed * dt; collide(p, e.radius, 0); moving = true; }
      if (dist < 7 && player.pos.y < 3 && state.alive && !state.down && state.phase === 'play') {
        state.anchorT = 0.3;
        if (!state._anchHit) { state._anchHit = 1; toast('ANCHOR FIELD: slowed 45% - break away or kill it'); }
      }
      if (e.meleeT === undefined) e.meleeT = 0.5;
      e.meleeT -= dt; if (e.meleeT <= 0 && dist < 2.6) { e.meleeT = 1.2; hurt(16, p.clone()); spark(p.clone().setY(1.4 * e.scale), 0xffb060, 8, 4); }
    } else if (e.type === 'berserk') {
      // melee brawler: at half health it enrages, 1.8x faster and hits harder
      if (!state._bersW) { state._bersW = 1; say('BERSERKER', 1.4, 'Enrages at half health: much faster, hits harder'); }
      if (!e.enr && e.hp <= e.maxHp * 0.5 && NET.mode !== 'client') { e.enr = 1; spark(p.clone().setY(1.4 * e.scale), 0xff4a3a, 20, 6); floatText(p.clone().setY(3.2 * e.scale), 'ENRAGED!', 'rg'); if (dist < 22) player.shake = Math.max(player.shake || 0, 0.35); sfx('shieldbreak', 0.5); }
      if (e.enr && e.flash <= 0) e.mat.emissive.setHex(Math.floor(e.t * 10) % 2 ? 0x6a0a0a : 0x2a0000);
      const bspd = e.speed * (e.enr ? 1.8 : 1); let mx = 0, mz = 0;
      if (dist > 1.8) { mx = fxn; mz = fzn; }
      const ml = Math.hypot(mx, mz); if (ml > 0.05) { p.x += (mx / ml) * bspd * dt; p.z += (mz / ml) * bspd * dt; collide(p, e.radius, 0); moving = true; }
      if (e.meleeT === undefined) e.meleeT = 0.6;
      e.meleeT -= dt; if (e.meleeT <= 0 && dist < 2.4 && NET.mode !== 'client') { e.meleeT = e.enr ? 0.7 : 1.1; hurt(e.enr ? 26 : 16, p.clone()); spark(p.clone().setY(1.4 * e.scale), 0xff6a3a, 10, 5); player.shake = Math.max(player.shake || 0, e.enr ? 0.3 : 0.18); { const ka = Math.atan2(player.pos.z - p.z, player.pos.x - p.x), kf = e.enr ? 11 : 7; player.vel.x += Math.cos(ka) * kf; player.vel.z += Math.sin(ka) * kf; } }
    } else if (e.type === 'weaver') {
      // skirmisher: never stops, weaves side to side and fires snapshots on the move
      if (!state._weavW) { state._weavW = 1; say('WEAVER', 1.2, 'Fast skirmishers - they shoot on the move'); }
      const want = 11 + Math.sin(e.t * 0.8) * 3;
      let mx = 0, mz = 0;
      if (dist > want) { mx = fxn; mz = fzn; } else if (dist < want - 3) { mx = -fxn * 0.8; mz = -fzn * 0.8; }
      e.strafeT -= dt; if (e.strafeT < 0) { e.strafe = -e.strafe; e.strafeT = 0.7 + Math.random() * 0.7; }
      mx += -fzn * 1.15 * e.strafe; mz += fxn * 1.15 * e.strafe;
      const ml = Math.hypot(mx, mz); if (ml > 0.05) { p.x += (mx / ml) * e.speed * dt; p.z += (mz / ml) * e.speed * dt; collide(p, e.radius, 0); moving = true; }
      e.shootT -= dt; if (e.shootT <= 0 && dist < 30) { enemyShoot(e, 0, 21, 0.08); e.shootT = 1.1 + Math.random() * 0.7; }
    } else {
      // ranged gunners and heavies: take cover, peek, shoot a burst, return, relocate
      const ranged = true;
      if (e.type === 'guardian') e.sub = 'open';
      if (e.sub === 'rush') e.sub = 'move';
      if (!e.cover && e.sub !== 'open') { e.cover = findCover(e); if (!e.cover) e.sub = 'open'; }
      if (e.sub === 'open') {
        const want = e.type === 'heavy' ? 12 : e.type === 'guardian' ? 6 : 9; let mx = 0, mz = 0;
        if (dist > want) {
          mx = fxn; mz = fzn;
          // v12e216: each squad member holds a lane, so a squad fans out on the way in instead of
          // walking down the same line. One pair per squad also arcs off to its own side.
          if (e.lane) { const l = Math.min(1, (dist - want) / 14); mx += -fzn * e.lane * 0.35 * l; mz += fxn * e.lane * 0.35 * l; }
          if (e.pincer) { const l2 = Math.min(1, (dist - want) / 10); mx += -fzn * e.pincer * 0.5 * l2; mz += fxn * e.pincer * 0.5 * l2; }
        } else if (dist < want - 2) { mx = -fxn * 0.6; mz = -fzn * 0.6; }
        e.strafeT -= dt; if (e.strafeT < 0) { e.strafe = -e.strafe; e.strafeT = 1.5 + Math.random() * 2; } mx += -fzn * 0.5 * e.strafe; mz += fxn * 0.5 * e.strafe;
        { const sa = (e.id * 2.399) % 6.283, tx = player.pos.x + Math.cos(sa) * want - p.x, tz = player.pos.z + Math.sin(sa) * want - p.z, tl = Math.hypot(tx, tz) || 1; if (tl > 2.5) { mx += (tx / tl) * 0.55; mz += (tz / tl) * 0.55; } }
        const ml = Math.hypot(mx, mz); if (ml > 0.05) { p.x += (mx / ml) * e.speed * dt; p.z += (mz / ml) * e.speed * dt; collide(p, e.radius, 0); moving = true; }
        e.shootT -= dt; if (e.shootT <= 0 && dist < 34) { enemyShoot(e); e.shootT = 1.8 + Math.random() * 1.4; }
        if (Math.random() < dt * 0.15) { e.sub = 'move'; e.cover = null; }
      } else if (e.sub === 'move') {
        const d = stepToward(e, e.cover.x, e.cover.z, e.speed * 1.15, dt); moving = true; if (d < 0.7) { e.sub = 'hide'; e.subT = 0.9 + Math.random() * 1.3; }
      } else if (e.sub === 'hide') {
        e.subT -= dt; if (e.subT <= 0) { e.sub = 'peek'; e.peekSide = Math.random() < 0.5 ? 1 : -1; e.subT = 2.6; e.burst = e.type === 'heavy' ? 4 : 3; e.burstT = 0.35; }
      } else if (e.sub === 'peek') {
        const c = e.cover; const px = c.x + (-c.dz) * e.peekSide * (c.hw + 1.0), pz = c.z + c.dx * e.peekSide * (c.hw + 1.0);
        const d = stepToward(e, px, pz, e.speed * 1.2, dt); moving = d > 0.3; e.subT -= dt;
        if (d < 0.6) { e.burstT -= dt; if (e.burstT <= 0 && e.burst > 0 && dist < 36) { enemyShoot(e, 0, e.type === 'heavy' ? 19 : 17, 0.05); e.burst--; e.burstT = 0.32; } }
        if (e.burst <= 0 || e.subT <= 0) { e.sub = 'return'; }
      } else if (e.sub === 'return') {
        const d = stepToward(e, e.cover.x, e.cover.z, e.speed * 1.2, dt); moving = true;
        if (d < 0.7) { e.coverCycles++; if (e.coverCycles >= 3) { e.coverCycles = 0; e.cover = null; e.sub = 'move'; } else { e.sub = 'hide'; e.subT = 0.8 + Math.random() * 1.2; } }
      }
    }
    // dodge: sidestep when the player's crosshair is on this enemy
    e.dodgeT = (e.dodgeT || 0) - dt;
    if (e.type !== 'boss' && e.type !== 'bomber' && e.type !== 'guardian' && e.type !== 'heavy' && e.dodgeT <= 0 && (mouseDown || tc.fire) && dist < 42 && NET.mode !== 'client') {
      camera.getWorldDirection(_fw); const ex = p.x - camera.position.x, ey = p.y + 1.2 - camera.position.y, ez = p.z - camera.position.z, el = Math.hypot(ex, ey, ez) || 1;
      if ((_fw.x * ex + _fw.y * ey + _fw.z * ez) / el > 0.9985 && Math.random() < 0.45 + Math.min(0.3, state.wave * 0.02)) { e.dodgeT = 1.7; e.dodgeLeft = 0.32; e.dodgeDir = Math.random() < 0.5 ? 1 : -1; }
    }
    if (e.dodgeLeft > 0) { e.dodgeLeft -= dt; p.x += -fzn * e.dodgeDir * 7.5 * dt; p.z += fxn * e.dodgeDir * 7.5 * dt; collide(p, e.radius, 0); moving = true; }
    separate(e);
    if (e.burn > 0) { e.burn -= dt; e.burnAcc = (e.burnAcc || 0) + dt; if (e.burnAcc >= 0.4) { e.burnAcc = 0; damageEnemy(e, 5, false, p.clone().setY(1.2 * e.scale), true); if (Math.random() < 0.5) spark(p.clone().setY(1.4 * e.scale), 0xff7a20, 2, 2); } }
    if (e.markT > 0) { e.markT -= dt; if (Math.random() < dt * 5) spark(p.clone().setY(1.8 * e.scale), 0xffe040, 1, 1.5); }
    if (e.shieldMesh) { e.shieldFlash = Math.max(0, (e.shieldFlash || 0) - dt); e.shieldMesh.visible = e.shield > 0 && !(e.empSup > 0); e.shieldMesh.material.opacity = 0.18 + (e.shieldFlash > 0 ? 0.45 : 0) + Math.sin(e.t * 4) * 0.04; }
    if (e.plateMesh) { e.plateFlash = Math.max(0, (e.plateFlash || 0) - dt); const _pf = e.plateMax ? Math.max(0, e.plate / e.plateMax) : 0; const _sup = e.empSup > 0; e.plateEdge.material.opacity = _sup ? 0.08 : 0.4 + (e.plateFlash > 0 ? 0.5 : 0) + Math.sin(e.t * 3) * 0.08; e.plateCore.material.emissive.setHex(_sup ? 0x000000 : (e.plateFlash > 0 ? 0x2a6a9a : 0x0a2038)); if (e.plateCrack) { e.plateCrack.visible = !_sup && e.plate > 0 && _pf < 0.55; e.plateCrack.material.opacity = Math.max(0, (0.55 - _pf)) * 1.5; } }
    if (e.empSup > 0) e.empSup -= dt;
    if (e.type === 'sentinel') updateLaser(e, e.aiming, e.lock || tgtEye());
    if (e.anim) {
      const A = e.anim; const fast = e.speed > 3.4 || e.charging;
      const rushing = (e.type === 'scout' || e.type === 'stalker') && e.sub === 'rush' && dist < 2.6;
      if (rushing) animPlay(e, 'Punch', 0.1, 1.6); else if (moving) animPlay(e, fast ? 'Running' : 'Walking', 0.2, Math.max(0.7, e.speed / (fast ? 4.4 : 2.6))); else animPlay(e, 'Idle', 0.25, 1);
      if (A.flashT > 0) { A.flashT -= dt; A.flash.intensity = A.flashT > 0 ? 6 : 0; A.glow.scale.setScalar(A.flashT > 0 ? 2.2 : 1); }
      A.mixer.update(dt);
      if (e.hitK > 0.01) { e.hitK *= Math.pow(0.015, dt); e.model.rotation.x = -e.hitK * 0.55 * (e.type === 'boss' ? 0.4 : 1); e.model.rotation.z = (e.hitSide || 1) * e.hitK * 0.3; e.model.position.z = -e.hitK * 0.18; if (e.type !== 'boss' && e.hitDir) { e.root.position.x += e.hitDir.x * e.hitK * dt * 4; e.root.position.z += e.hitDir.z * e.hitK * dt * 4; e.root.position.x = Math.max(-R + 1, Math.min(R - 1, e.root.position.x)); e.root.position.z = Math.max(-R + 1, Math.min(R - 1, e.root.position.z)); } } else { e.hitK = 0; e.model.rotation.x = 0; e.model.rotation.z = 0; e.model.position.z = 0; }
    }
    const sw = moving ? Math.sin(e.t * Math.max(2, e.speed) * 2.3) * 0.7 : 0; e.legL.rotation.x = sw; e.legR.rotation.x = -sw; e.armL.rotation.x = -sw * 0.6;
    if ((e.type === 'scout' || e.type === 'stalker') && e.sub === 'rush') e.armR.rotation.x += (-1.0 - e.armR.rotation.x) * Math.min(1, dt * 10); else e.armR.rotation.x = -1.35 + Math.sin(e.t * 3) * 0.04;
    if (e.rotor) e.rotor.rotation.z += dt * 18; if (e.flinch > 0) { e.flinch -= dt; e.root.position.y = e.fly ? e.hoverY : (e.anim ? 0 : Math.sin(e.flinch * 40) * 0.03); } else e.root.position.y = e.fly ? e.hoverY + Math.sin(e.t * 2.2) * 0.25 : (e.leapY || 0);
    if (e.flash > 0) { e.flash -= dt; e.mat.emissive.setHex(e.flashHead ? 0xffffff : 0xff2a14); e.mat.emissiveIntensity = e.flashHead ? 0.9 : 0.75; } else if (!e.charging && e.type !== 'bomber') { if (MEV.dark > 0) { e.mat.emissive.setHex({ boss: 0xff2020, bomber: 0xffa020, splitter: 0x40ff80, elite: 0xffd040, sniper: 0x40a0ff, runner: 0xff40d0 }[e.elite ? 'elite' : e.type] || 0xff3a1a); e.mat.emissiveIntensity = 0.45; } else if (e.enraged && e.type === 'boss') { e.mat.emissive.setHex(Math.floor(e.t * 6) % 2 ? 0x8a1030 : 0x1a0208); e.mat.emissiveIntensity = 0.7; } else if (e.phase2 && e.type === 'boss') { e.mat.emissive.setHex(Math.floor(e.t * 4) % 2 ? 0xff5a20 : 0x401005); e.mat.emissiveIntensity = 0.55; } else if (e.type === 'berserk' && e.enr) { e.mat.emissive.setHex(Math.floor(e.t * 10) % 2 ? 0x8a0a0a : 0x2a0000); e.mat.emissiveIntensity = 0.8; } else if ((e.type === 'charger' && e.chgS === 'dazed') || (e.type === 'ravager' && e.ravS === 'land')) { e.mat.emissive.setHex(Math.floor(e.t * 6) % 2 ? 0xc8a800 : 0x2a2200); e.mat.emissiveIntensity = 0.8; } else e.mat.emissive.setHex(0x000000); }
    // health bar faces the camera
    if (e.hp < e.maxHp && e.type !== 'boss') { e.bar.visible = true; e.bar.quaternion.copy(e.root.quaternion).invert().multiply(camera.quaternion); const f = Math.max(0.001, e.hp / e.maxHp); e.barFg.scale.x = f; e.barFg.position.x = -(1 - f) * e.barW / 2; barTint(e, (e.type === 'berserk' && e.enr) ? 1 : ((e.type === 'charger' && e.chgS === 'dazed') || (e.type === 'ravager' && e.ravS === 'land') || e.stunT > 0) ? 2 : 0); }
    player.pos.copy(__sv); CUR.t = null;
  }
  const bb = $('bossbar');
  if (boss) { bb.style.display = 'block'; $('bossName').textContent = bossTitle(state.wave) + '  ' + Math.ceil(boss.hp) + ' / ' + Math.round(boss.maxHp) + (boss.chanT ? ' - FINAL STAND' : boss.phase2 ? ' - BREACH' : boss.enraged ? ' - ENRAGED' : ''); bb.querySelector('.bar i').style.width = Math.max(0, boss.hp / boss.maxHp * 100) + '%'; }
  else bb.style.display = 'none';
}

// ---------- pickups ----------
const pickups = [];
const PK = { health: { col: 0x7be0a4, label: '+HP' }, armor: { col: 0x6cb6ff, label: '+ARMOR' }, ammo: { col: 0xffd23f, label: '+AMMO' }, orb: { col: 0x7ff0ff, label: 'ORB' }, coin: { col: 0xffc400, label: '' }, rage: { col: 0xff3a3a, label: 'RAGE' }, haste: { col: 0x40e0ff, label: 'HASTE' }, nuke: { col: 0xff5a2a, label: 'NUKE' }, magnet: { col: 0xc060ff, label: 'MAGNET' }, surge: { col: 0xffee40, label: 'SURGE' }, emp: { col: 0x66e8ff, label: 'EMP' }, od: { col: 0xff40c0, label: 'OVERDRIVE' }, ct: { col: 0x9aa8ff, label: 'CHRONO' } };
function dropPickup(pos, kind, val = 0, id = 0, exact = false, hi = 0) {
  const col = PK[kind].col, coin = kind === 'coin';
  const m = new THREE.Mesh(coin ? new THREE.CylinderGeometry(0.2, 0.2, 0.06, 12) : (kind === 'nuke' ? new THREE.IcosahedronGeometry(0.4, 0) : kind === 'magnet' ? new THREE.TorusGeometry(0.3, 0.1, 8, 16) : kind === 'surge' ? new THREE.ConeGeometry(0.28, 0.7, 6) : kind === 'emp' ? new THREE.BoxGeometry(0.5, 0.5, 0.5) : kind === 'ct' ? new THREE.OctahedronGeometry(0.42) : kind === 'od' ? new THREE.TetrahedronGeometry(0.45) : new THREE.OctahedronGeometry(kind === 'rage' || kind === 'haste' || kind === 'orb' ? 0.4 : 0.28)), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: coin ? 0.7 : 0.9, flatShading: true, metalness: coin ? 0.8 : 0.1 }));
  if (coin) m.rotation.x = Math.PI / 2;
  if (exact) m.position.set(pos.x, 0.8, pos.z); else m.position.set(pos.x + (Math.random() - 0.5) * 1.4, 0.8, pos.z + (Math.random() - 0.5) * 1.4);
  if (!coin) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 })); sp.scale.set(1.6, 1.6, 1); m.add(sp); }
  const grp = new THREE.Group(); grp.add(m); grp.position.copy(m.position); m.position.set(0, 0, 0); scene.add(grp);
  { const gr = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 24), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); gr.rotation.x = -Math.PI / 2; gr.position.y = -0.74; grp.add(gr); }
  if (!coin && kind !== 'health' && kind !== 'armor' && kind !== 'ammo') { const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 9, 6, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); pil.position.y = 3.8; grp.add(pil); }
  pickups.push({ id: id || NET.nextId++, m: grp, inner: m, kind, val, t: 0, life: coin ? 30 : 26, coin, hi });
}
function applyPickup(kind, val, base) {
  if (kind === 'health') { state.hp = Math.min(state.maxHp, state.hp + 30); sfx('pickup'); floatText(base.clone(), '+30 HP', 'k'); }
  else if (kind === 'armor') { state.armor = Math.min(100, state.armor + 35); sfx('armor'); floatText(base.clone(), '+35 armor', 'ar'); }
  else if (kind === 'ammo') { ORDER.forEach((k) => { if (state.unlocked[k]) state.ammo[k].res += Math.ceil(WEAPONS[k].mag * 0.6); }); sfx('pickup'); floatText(base.clone(), '+ammo', 'am'); }
  else if (kind === 'orb') { DR.give(Math.min(5, DR.n + 1)); sfx('powerup', 0.6); floatText(base.clone(), 'SHIELD ORB', 'k'); }
  else if (kind === 'rage') { state.rageT = 12; sfx('powerup'); floatText(base.clone(), 'RAGE: double damage', 'k'); }
  else if (kind === 'nuke') { let n = 0; for (const e of enemies) { if (e.dead) continue; damageEnemy(e, e.type === 'boss' ? 200 : 160, false, e.root.position.clone().add(new THREE.Vector3(0, 1, 0))); n++; } spark(base.clone(), 0xff5a2a, 40, 9); player.shake = Math.max(player.shake, 0.6); sfx('boom', 1); floatText(base.clone(), 'NUKE x' + n, 'k'); toast('NUKE: blast hit ' + n + ' enemies'); }
  else if (kind === 'magnet') { state.magT = 15; sfx('powerup'); floatText(base.clone(), 'MAGNET: loot flies to you', 'k'); }
  else if (kind === 'surge') { state.surgeT = 8; sfx('powerup'); floatText(base.clone(), 'SURGE: infinite ammo', 'k'); }
  else if (kind === 'ct') { let n = 0; if (NET.mode !== 'client') { const until = performance.now() + 6000; for (const e of enemies) { if (e.dead) continue; e.slowT = until; n++; } } state.chT = 6; sfx('powerup', 0.8); floatText(base.clone(), 'CHRONO: ' + n + ' enemies slowed', 'k'); toast('CHRONO 6s: enemies move at about half speed'); updateHud(); }
  else if (kind === 'od') { state.abT = 0; state.odT = 10; sfx('powerup', 0.8); floatText(base.clone(), 'OVERDRIVE: ability ready, 4x recharge', 'k'); toast('OVERDRIVE 10s: ability refreshed and recharges 4x faster'); updateHud(); }
  else if (kind === 'emp') { let n = 0; if (NET.mode !== 'client') for (const e of enemies) { if (e.dead) continue; if (Math.hypot(e.root.position.x - player.pos.x, e.root.position.z - player.pos.z) < 20) { e.empSup = 6; e.stunT = Math.max(e.stunT || 0, e.type === 'boss' ? 1 : 2.5); n++; spark(e.root.position.clone().setY(1.3), 0x66e8ff, 8, 5); } } sfx('shieldbreak', 0.8); floatText(base.clone(), 'EMP x' + n, 'k'); toast('EMP: shields and plates down 6s, ' + n + ' enemies stunned'); }
  else if (kind === 'haste') { state.hasteT = 12; sfx('powerup'); floatText(base.clone(), 'HASTE: faster fire and move', 'k'); }
  else { val = Math.max(1, Math.round(val * (1 + 0.08 * save.meta.perm.coin))); state.coins += val; sfx('coin', 0.7); floatText(base.clone(), '+' + val, 'c'); }
}
function stepPickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i]; p.t += dt; p.life -= dt;
    p.inner.rotation[p.coin ? 'z' : 'y'] += dt * 3; const base = p.m.position;
    base.y = (p.hi || 0) + 0.8 + Math.sin(p.t * 3) * 0.12;
    const dx = player.pos.x - base.x, dz = player.pos.z - base.z, d = state.down ? 99 : Math.hypot(dx, dz);
    const _vacR = state.magT > 0 ? 60 : state.clearVacT > 0 ? 95 : 7 * (1 + 0.25 * (save.meta.perm.mag || 0));
    if (d < _vacR && NET.mode !== 'client') { const msp = (p.coin ? 10 : 7) * ((state.magT > 0 || state.clearVacT > 0) ? 2.2 : 1); if (state.clearVacT > 0) p.life = Math.max(p.life, 1.2); base.x += dx / d * msp * dt; base.z += dz / d * msp * dt; }
    p.m.visible = p.life > 5 || Math.floor(p.t * 8) % 2 === 0;
    if (d < 2.2 && Math.abs((player.pos.y - 1.7) - (p.hi || 0)) < 2.0) {
      if (NET.mode === 'client') { if (!p.taking) { p.taking = true; netSend({ t: 'take', id: p.id }); setTimeout(() => { p.taking = false; }, 700); } continue; }
      applyPickup(p.kind, p.val, base);
      scene.remove(p.m); pickups.splice(i, 1); updateHud();
    } else if (p.life <= 0 && NET.mode !== 'client') { scene.remove(p.m); pickups.splice(i, 1); }
  }
}
function cancelHex(e) { if (e.hex) { scene.remove(e.hex.m); e.hex.m.material.dispose(); e.hex = null; e.hexCd = 3.6; return true; } return false; }
function dropLoot(e) {
  cancelHex(e);
  const T = e.T, pos = e.root.position; let coins = Math.round(T.coin * diff().coin * (e.elite ? 3 : 1) * (e.bigBro ? 3 : 1));
  const n = e.type === 'boss' ? 10 : e.type === 'heavy' ? 3 : 2; for (let i = 0; i < n; i++) { const v = Math.max(1, Math.round(coins / (n - i))); coins -= v; dropPickup(pos, 'coin', v); }
  const lowHp = state.hp < state.maxHp * 0.4; const drops = e.type === 'boss' ? 3 : (Math.random() < 0.6 ? 1 : 0) + (Math.random() < 0.15 ? 1 : 0); if (lowHp && !isPvp() && Math.random() < 0.45) dropPickup(pos, 'health');
  if (e.type === 'mender' && !isPvp()) dropPickup({ x: pos.x + 0.7, z: pos.z }, 'health');
  if (e.type === 'berserk' && !isPvp()) { if (e.enr) ACHX.bersE = 1; ACHX.bersN = (state._bersN = (state._bersN || 0) + 1); dropPickup({ x: pos.x + 0.7, z: pos.z }, 'health'); if (e.enr) dropPickup({ x: pos.x - 0.7, z: pos.z }, 'armor'); }
  if (e.type !== 'boss' && Math.random() < 0.07) dropPickup(pos, Math.random() < 0.5 ? 'rage' : 'haste');
  if (!isPvp() && (e.type === 'boss' || Math.random() < 0.035)) dropPickup(pos, ['nuke', 'magnet', 'surge', 'emp', 'od', 'ct'][Math.floor(Math.random() * 6)]);
  if (!isPvp() && (e.type === 'boss' || e.bro || Math.random() < 0.035)) dropPickup(pos, 'orb'); if (!isPvp() && e.bigBro) { dropPickup({ x: pos.x + 0.8, z: pos.z }, 'armor'); dropPickup({ x: pos.x - 0.8, z: pos.z }, 'health'); }
  for (let i = 0; i < drops; i++) { const r = Math.random(); dropPickup(pos, r < 0.33 ? 'health' : r < 0.55 ? 'armor' : 'ammo'); }
}

// ---------- HUD ----------
let msgT = 0, hitT = 0, vigT = 0, dirT = 0, subOn = false;
function say(t, sec = 2, sub = '') { const m = $('msg'); m.textContent = t; m.classList.remove('pop'); void m.offsetWidth; m.classList.add('pop'); m.style.opacity = 1; const s = $('sub'); s.textContent = sub; s.style.opacity = sub ? 1 : 0; subOn = !!sub; msgT = sec; document.body.classList.add('bn'); }
function comboMult() { return 1 + Math.min(4, Math.floor(state.combo / 3)); }
const CLSICON = { assault: 'gun', medic: 'plus', sniper: 'target', tank: 'shield', engineer: 'turret', ghost: 'eye', volt: 'bolt', warden: 'shield', trapper: 'target', pyro: 'flame', ranger: 'bow', cryo: 'frost', warp: 'warp', ronin: 'blade', alch: 'bomb', swarm: 'wave', quake: 'bomb', grav: 'pull', reaper: 'skull' };
const WICON = { scav: 'gun', anvil: 'rifle', cascade: 'rifle', pulse: 'smg', carom: 'bolt', harpoon: 'bolt', sunder: 'target', tremor: 'wave', echo: 'bolt', rush: 'gun', flak: 'bomb', grinder: 'smg', sapper: 'bomb', bruiser: 'shotgun', prospector: 'star', shiver: 'bolt', longshot: 'sniper', spotter: 'star', cinder: 'flame', havoc: 'gun', reaper: 'sniper', tempest: 'bolt', breaker: 'gun', siphon: 'star', cryo: 'bolt', lmg: 'smg', asg: 'shotgun', wasp: 'bolt', dmr: 'rifle', shred: 'shotgun', glaive: 'swap', nova: 'star', vortex: 'bomb', horn: 'bolt', rico: 'gun', xbow: 'bow', baton: 'blade', burst: 'rifle', minigun: 'smg', magnum: 'gun', rail: 'sniper', bow: 'bow', blade: 'blade', turret: 'turret', mine: 'mine', pistol: 'gun', smg: 'smg', rifle: 'rifle', shotgun: 'shotgun', sniper: 'sniper', gl: 'bomb', flame: 'flame', arc: 'bow' };
const SICON = { 'Barricade': 'shield', 'Spike trap': 'mine', 'Medkit': 'medkit', 'Armor plating': 'shield', 'Ammo crate': 'ammo', 'Damage +15%': 'dmg', 'Max health +20': 'heart', 'Fire rate +10%': 'rate', 'Extended mags': 'ammo', 'Match barrel': 'dmg', 'Stabilizer': 'target', 'Combat bot': 'turret' };
const WCOL = { scav: '#7dffb0', anvil: '#ffc8e0', cascade: '#7a9cff', pulse: '#ffe9a0', carom: '#e0ff3a', harpoon: '#7ce8ff', sunder: '#ffd24a', tremor: '#7affd0', echo: '#3dffd0', rush: '#ff2a3a', flak: '#ffb02a', grinder: '#dcd8ff', sapper: '#b0ff2a', bruiser: '#ff7a2a', prospector: '#ffd23f', shiver: '#9fe8ff', longshot: '#40e8ff', spotter: '#ffe040', cinder: '#ff5a1a', havoc: '#ff8a1e', reaper: '#ff3a6a', tempest: '#8fd8ff', breaker: '#ffb020', siphon: '#9fff6a', cryo: '#8fe8ff', lmg: '#ffa040', asg: '#ff6040', wasp: '#ffe040', dmr: '#40ffb0', shred: '#ff40d0', glaive: '#c080ff', nova: '#ff8a40', vortex: '#c060ff', horn: '#ffa040', rico: '#7ce8ff', xbow: '#ffb040', baton: '#40c8ff', burst: '#40ff80', minigun: '#ff9a40', magnum: '#ffe060', rail: '#ff3a8a', bow: '#40e8ff', arc: '#b05aff', flame: '#ff7a2a', gl: '#ff7a2a', shotgun: '#ffe060', sniper: '#ffffff', smg: '#a0e0ff', blade: '#40e8ff' };
const SHORT = { scav: 'Scav', anvil: 'Anvil', cascade: 'Cascade', pulse: 'Pulse', carom: 'Carom', harpoon: 'Harpoon', sunder: 'Sunder', tremor: 'Tremor', echo: 'Echo', rush: 'Rush', flak: 'Flak', grinder: 'Grinder', sapper: 'Sapper', bruiser: 'Bruiser', havoc: 'Havoc', cinder: 'Cinder', spotter: 'Spotter', longshot: 'Longshot', shiver: 'Shiver', prospector: 'Prospector', reaper: 'Reaper', tempest: 'Tempest', breaker: 'Breaker', siphon: 'Siphon', cryo: 'Cryo', lmg: 'LMG', asg: 'Mule', wasp: 'Wasp', dmr: 'DMR', shred: 'Shred', glaive: 'Glaive', nova: 'Nova', vortex: 'Vortex', horn: 'Hornet', rico: 'Rico', xbow: 'Xbow', baton: 'Baton', burst: 'Burst', minigun: 'Minigun', magnum: 'Magnum', rail: 'Rail', bow: 'Bow', blade: 'Blade', turret: 'Turret', mine: 'Mine', pistol: 'Pistol', smg: 'SMG', rifle: 'Rifle', shotgun: 'Shotgun', sniper: 'Sniper', gl: 'Grenade', flame: 'Flame', arc: 'Arc' };
function updateHud() {
  { const mp = document.getElementById('mutPill'); if (mp) { const on = isDaily() && (state.phase === 'play' || state.phase === 'shop'); mp.style.display = on ? 'block' : 'none'; if (on) mp.textContent = 'DAILY: ' + dailyCfg().mut.n.split(':')[0]; } }
  $('hp').textContent = Math.max(0, Math.ceil(state.hp)); $('hp').style.color = state.hp < state.maxHp * 0.35 ? '#ff6b6b' : ''; const bar = $('hpbar').firstElementChild; bar.style.width = Math.max(0, state.hp / state.maxHp * 100) + '%';
  bar.style.background = state.hp < state.maxHp * 0.35 ? 'linear-gradient(90deg,#ff5757,#ff9a5a)' : 'linear-gradient(90deg,#22d3a6,#7be0a4)';
  $('arbar').firstElementChild.style.width = state.armor + '%'; { let _an = document.getElementById('arN'); if (!_an) { _an = document.createElement('small'); _an.id = 'arN'; $('hp').appendChild(_an); } _an.textContent = state.armor > 0 ? ' +' + Math.ceil(state.armor) : ''; $('hpbar').classList.toggle('lowhp', state.hp > 0 && state.hp < state.maxHp * 0.25); }
  $('score').textContent = state.score; $('wave').textContent = Math.max(1, state.wave); $('waveMax').textContent = isEndless() ? '/ ∞' : '/ ' + maxWave(); $('wave').dataset.max = isEndless() ? '∞' : String(maxWave()); $('coins').innerHTML = I('coin') + ' ' + state.coins + ' &middot; ' + I('bolt') + ' ' + state.salvage;
  const living = enemies.filter((e) => !e.dead).length; $('left').innerHTML = state.wave ? I('enemy') + ' ' + (living + state.toSpawn + (state.bossPending ? 1 : 0)) : '';
  const m = comboMult(); $('combo').innerHTML = state.combo >= 2 ? I('flame') + ' x' + m + ' (' + state.combo + ')' + (state.odT > 0 ? ' OD ' + state.odT.toFixed(1) + 's' : (state.odCd > 0 ? '' : ' OD ' + state.combo + '/' + ((state.skills && state.skills.od_core) ? 10 : 15))) : ''; $('combobar').firstElementChild.style.width = state.combo >= 2 ? (state.comboT / 4 * 100) + '%' : '0'; { const _cb = $('combo'), _cr = $('combobar'), _on = state.combo >= 2; if (_cb) _cb.style.display = _on ? '' : 'none'; if (_cr) _cr.style.display = _on ? '' : 'none'; }
  { const hv = document.getElementById('hotv'); if (hv) hv.style.opacity = Math.min(1, Math.max(0, (state.combo - 4) / 10)); }
  { const aa = state.ammo[state.cur]; const mg = WEAPONS[state.cur] ? effMag(state.cur) : 0; document.body.classList.toggle('lowammo', !!(aa && mg > 1 && aa.mag <= Math.max(1, Math.floor(mg * 0.25)) && state.reloadT <= 0)); }
  const a = state.ammo[state.cur]; $('pw').innerHTML = (state.rageT > 0 ? '<b class="r">' + I('rage') + ' ' + Math.ceil(state.rageT) + '</b>' : '') + (state.hasteT > 0 ? '<b class="h">' + I('bolt') + ' ' + Math.ceil(state.hasteT) + '</b>' : '') + (state.magT > 0 ? '<b class="h" style="color:#c060ff">' + I('target') + ' ' + Math.ceil(state.magT) + '</b>' : '') + (state.surgeT > 0 ? '<b class="h" style="color:#ffee40">' + I('star') + ' ' + Math.ceil(state.surgeT) + '</b>' : ''); $('ammo').textContent = a.mag; $('res').textContent = a.res; { const _mm = effMag(state.cur) || 30, _lowM = a.mag <= Math.max(1, Math.floor(_mm * 0.25)), _rb = document.getElementById('btnRel'); if (_rb) { _rb.classList.toggle('lowmag', _lowM && a.res > 0 && a.mag > 0); _rb.classList.toggle('nomag', a.mag <= 0 && a.res > 0); } $('ammo').style.color = a.mag <= 0 ? '#ff4d4d' : a.mag <= Math.max(1, Math.floor(_mm * 0.25)) ? '#ffb04a' : ''; $('res').style.color = a.res <= 0 ? '#ff4d4d' : ''; } $('wname').innerHTML = I(WICON[state.cur] || 'gun') + '<span class="t">' + (SHORT[state.cur] || '') + '</span>' + (state.reloadT > 0 ? ' ' + I('reload') : '');
  renderDock();
  { const cb = $('corebar'); if (cb) { const on = isDefense(); cb.style.display = on ? 'block' : 'none'; if (on) { cb.querySelector('.bar i').style.width = Math.max(0, state.coreHp / state.coreMax * 100) + '%'; cb.querySelector('.sm').textContent = 'CORE ' + Math.max(0, Math.ceil(state.coreHp)) + ' / ' + state.coreMax; } } }
  $('hpbar').classList.toggle('low', state.hp < state.maxHp * 0.35); document.body.classList.toggle('lowhp', state.hp > 0 && state.hp < state.maxHp * 0.3 && state.phase === 'play');
}
function killPulse(head) { const r = $('hitRing'); if (r) { r.style.borderColor = head ? '#ffd23f' : '#ffffff'; r.classList.remove('go'); void r.offsetWidth; r.classList.add('go'); } const h = $('hit'); if (h) { h.style.borderColor = head ? '#ffd23f' : '#ffffff'; h.style.transform = 'scale(1.7) rotate(45deg)'; h.style.borderRadius = '4px'; h.style.opacity = 1; hitT = 0.26; } state.hitStop = Math.max(state.hitStop || 0, head ? 0.075 : 0.045); }
// v12e212: four ticks snap in at the crosshair on every hit, so a connection is visible in
// peripheral vision instead of only as a ring he has to be looking at.
function hitTicks(col) { const t = $('hitT'); if (!t) return; if (col) { const is = t.querySelectorAll('i'); for (let i = 0; i < is.length; i++) is[i].style.background = col; } t.classList.remove('go'); void t.offsetWidth; t.classList.add('go'); }
// v12e213: the ticks were red on a red ring around a red crosshair, which is the one combination
// that does not read at speed. Body hits are white, headshots amber, kills white.
function hitMarker(head, kill) { const h = $('hit'); hitTicks(head ? '#ffd23f' : '#ffffff'); h.style.transform = kill ? 'scale(1.7)' : ''; if (kill) { h.style.borderColor = head ? '#ffd23f' : '#ffffff'; h.style.transform = 'scale(1.7) rotate(45deg)'; h.style.borderRadius = '4px'; h.style.opacity = 1; hitT = 0.28; return; } h.style.borderRadius = '50%'; h.style.opacity = 1; h.style.borderColor = head ? '#ffd23f' : ({ glaive: '#c080ff', nova: '#ff8a40', vortex: '#c060ff', horn: '#ffa040', rico: '#7ce8ff', xbow: '#ffb040', bow: '#40e8ff', arc: '#b05aff', rail: '#ff3a8a', flame: '#ff7a2a', shotgun: '#ffe060', magnum: '#ffe060', sniper: '#ffffff', minigun: '#ff9a40', gl: '#ff7a2a' }[state.cur] || '#ff4d4d'); hitT = 0.15; }
const _v = new THREE.Vector3();
let FLP = [];
// HUD bands that own their strip: the banner (#msg word + #sub detail), the notification toast, the kill feed, the boss bar.
// Float text never draws inside one, so two strings can never land in the same band.
let _obsC = null, _obsT = -1e9;
function hudRects() {
  const _n = performance.now(); if (_obsT > 0 && _n - _obsT < 120) return _obsC;
  _obsT = _n; const out = [];
  const _add = (el, px, py) => { if (!el) return; const q = el.getBoundingClientRect(); if (q.width > 1 && q.height > 1) out.push({ t: q.top - py, b: q.bottom + py, l: q.left - px, r: q.right + px }); };
  const _vis = (el) => { if (!el) return false; if (el.getBoundingClientRect().height < 2) return false; const o = getComputedStyle(el); return o.display !== 'none' && o.visibility !== 'hidden' && parseFloat(o.opacity) > 0.05; };
  const m = $('msg'), s = $('sub');
  // the announcement slot and the detail slot are fixed, so they stay reserved even before their text is set
  if (m) { const q = m.getBoundingClientRect(); const _fs = parseFloat(getComputedStyle(m).fontSize) || 30; out.push({ t: q.top - 14, b: q.top + _fs * 1.34 + 12, l: innerWidth * 0.1, r: innerWidth * 0.9 }); }
  if (s) { const q = s.getBoundingClientRect(); const _fs = parseFloat(getComputedStyle(s).fontSize) || 16; out.push({ t: q.top - 10, b: q.top + _fs * 1.42 + 12, l: innerWidth * 0.06, r: innerWidth * 0.94 }); }
  const _t = document.getElementById('toast'); if (_vis(_t)) _add(_t, 16, 12);
  const _k = document.getElementById('kfeed'); if (_k) { const q = _k.getBoundingClientRect(); out.push({ t: q.top - 12, b: q.top + Math.max(86, q.height) + 12, l: innerWidth - 470, r: innerWidth }); }
  const _b = document.getElementById('bossbar'); if (_vis(_b)) _add(_b, 12, 10);
  document.querySelectorAll('.tl,.tr,.bl,.br').forEach((el) => { if (_vis(el)) _add(el, 10, 8); });
  _obsC = out; window.__hr = out; return out;
}
function floatText(point, text, cls = '') {
  const layer = $('fl'); if (layer.childElementCount > 14) return;
  camera.updateMatrixWorld(true); _v.copy(point).project(camera); if (_v.z > 1 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) return;
  const s = document.createElement('div'); s.className = 'fl ' + cls; s.textContent = text; { const n = parseFloat(text); if (n > 0 && /^[0-9]+!?$/.test(String(text))) { s.style.fontSize = Math.min(38, 15 + n * 0.2 + (cls === 'h' ? 6 : 0)) + 'px'; if (cls !== 'h') s.style.color = n >= 70 ? '#ff8a3d' : n >= 35 ? '#ffe27a' : '#ffffff'; } } { let _x = (_v.x + 1) / 2 * innerWidth, _y = (1 - _v.y) / 2 * innerHeight; const _w = Math.min(90, String(text).length * 6); _x = Math.max(_w, Math.min(innerWidth - _w, _x)); const _now = performance.now(); FLP = FLP.filter((q) => _now - q.t < 800); const _hw = Math.min(230, 20 + String(text).length * 8);
    const _ob = hudRects();
    const _free = (yy) => { for (let _i = 0; _i < _ob.length; _i++) { const _bd = _ob[_i]; if (_x + _w > _bd.l && _x - _w < _bd.r && yy + 13 > _bd.t && yy - 70 < _bd.b) return false; } return !FLP.some((q) => Math.abs(q.x - _x) < (q.w || 60) + _hw && Math.abs(q.y - yy) < 26); };
    if (!_free(_y)) { const _y0 = _y; let _ok = false; for (let _k = 1; _k <= 22 && !_ok; _k++) { for (let _d = 0; _d < 2 && !_ok; _d++) { const _c = _d ? _y0 - _k * 28 : _y0 + _k * 28; if (_c > 28 && _c < innerHeight - 28 && _free(_c)) { _y = _c; _ok = true; } } } if (!_ok) _y = _y0; }
    FLP.push({ x: _x, y: _y, w: _hw, t: _now }); s.style.left = _x + 'px'; s.style.top = _y + 'px'; } layer.appendChild(s); { const _hw = s.offsetWidth / 2 + 4; const _L = parseFloat(s.style.left); if (_hw > 0) s.style.left = Math.max(_hw, Math.min(innerWidth - _hw, _L)) + 'px'; } setTimeout(() => s.remove(), 820);
}
function showDir(src) {
  if (!src) return; const vx = src.x - player.pos.x, vz = src.z - player.pos.z; const fx_ = -Math.sin(player.yaw), fz_ = -Math.cos(player.yaw), rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  const a = Math.atan2(vx * rx + vz * rz, vx * fx_ + vz * fz_); const d = $('dirInd'); d.style.transform = 'rotate(' + a + 'rad)'; d.style.opacity = 1; dirT = 0.7;
}
function hurt(n, src) {
  if (state.over || n <= 0 || state.down) return;
  if (DR.absorb()) return;
  if (state.drT > 0) n *= (state.skills && state.skills.tank_pow) ? 0.2 : 0.3;
  state.hurtW = true;
  if (state.armor > 0) { const ab = Math.min(state.armor, n * 0.6); state.armor -= ab; n -= ab; if (state.armor <= 0.01) { state.armor = 0; toast('ARMOR DOWN'); } }
  window.__hap && window.__hap('hurt'); state.hp -= n; vigT = 0.12; $('vig').style.opacity = 1; player.shake = Math.max(player.shake, 0.25); sfx('hurt'); showDir(src);
  if (state.hp <= 0) { if (isPvp()) pvpDown(); else if (NET.mode === 'solo') endGame(false); else goDown(); } updateHud();
}
// radar
const rc = $('radar'), rg = rc.getContext('2d');
const pings = []; const PING_COLS = ['#ffd23f', '#4fd1ff', '#7be0a4', '#ff7ad9', '#ffa14a', '#b69cff'];
function showPing(x, z, name, pid) {
  const col = PING_COLS[(pid || 0) % PING_COLS.length]; const g0 = new THREE.Group(); g0.position.set(x, 0, z);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 14, 8, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); beam.position.y = 7;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.1, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, fog: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g0.add(beam); g0.add(ring); scene.add(g0);
  pings.push({ x, z, t: performance.now(), m: g0, col }); if (pings.length > 8) { const o = pings.shift(); scene.remove(o.m); } sfx('ui', 0.6); if (name) toast(name + ' pinged');
}
const _pd = new THREE.Vector3();
function doPing() {
  if (state.phase !== 'play') return; camera.getWorldDirection(_pd); let t = 40; if (_pd.y < -0.01) t = Math.min(60, -camera.position.y / _pd.y);
  const x = Math.max(-R, Math.min(R, camera.position.x + _pd.x * t)), z = Math.max(-R, Math.min(R, camera.position.z + _pd.z * t));
  showPing(x, z, '', NET.pid || 0); if (NET.mode === 'host') netBroadcast({ t: 'ping', pid: 0, x, z }); else if (NET.mode === 'client') netSend({ t: 'ping', x, z });
}
function drawRadar() {
  const S = rc.width, c = S / 2, sc = c / 32; rg.clearRect(0, 0, S, S); rg.save(); rg.beginPath(); rg.arc(c, c, c - 1, 0, 7); rg.clip();
  const cy = Math.cos(player.yaw), sy = Math.sin(player.yaw);
  const tr = (x, z) => { const dx = x - player.pos.x, dz = z - player.pos.z; return [c + (dx * cy - dz * sy) * sc, c + (dx * sy + dz * cy) * sc]; };
  rg.strokeStyle = 'rgba(255,138,61,.55)'; rg.lineWidth = 2; rg.beginPath();
  [[-R, -R], [R, -R], [R, R], [-R, R]].forEach(([x, z], i) => { const [a, b] = tr(x, z); i ? rg.lineTo(a, b) : rg.moveTo(a, b); }); rg.closePath(); rg.stroke();
  rg.fillStyle = 'rgba(190,190,210,.38)'; COVERS.forEach((cv) => { const [a, b] = tr((cv.minX + cv.maxX) / 2, (cv.minZ + cv.maxZ) / 2); rg.fillRect(a - 2.5, b - 2.5, 5, 5); });
  pickups.forEach((p) => { const [a, b] = tr(p.m.position.x, p.m.position.z); rg.fillStyle = '#' + PK[p.kind].col.toString(16).padStart(6, '0'); const _ps = (p.kind === 'nuke' || p.kind === 'magnet' || p.kind === 'surge') ? 3.2 + Math.sin(p.t * 7) * 1.2 : p.kind === 'ammo' ? 2.5 + Math.sin(p.t * 6) : 1.5; rg.fillRect(a - _ps, b - _ps, _ps * 2, _ps * 2); });
  if (CONTEST && CONTEST.live && CONTEST.at) { const [a, b] = tr(CONTEST.at.x, CONTEST.at.z); rg.strokeStyle = '#ffd23f'; rg.lineWidth = 2; rg.beginPath(); rg.arc(a, b, 6 + Math.sin(performance.now() / 160) * 2, 0, 7); rg.stroke(); }
  POD.list.forEach((p) => { const [a, b] = tr(p.x, p.z); rg.strokeStyle = '#7affa8'; rg.lineWidth = 2; rg.beginPath(); rg.arc(a, b, 4 + (performance.now() / 120 % 4), 0, 7); rg.stroke(); });
  if (SD.grp.visible) { let [a, b] = tr(SD.x, SD.z); const d = Math.hypot(a - c, b - c), lim = c - 7; if (d > lim) { a = c + (a - c) / d * lim; b = c + (b - c) / d * lim; } rg.fillStyle = '#39ff7a'; rg.strokeStyle = '#ffffff'; rg.lineWidth = 1; rg.beginPath(); rg.rect(a - 4, b - 4, 8, 8); rg.fill(); rg.stroke(); }
  enemies.forEach((e) => {
    if (e.dead) return; if (e.type === 'stalker' && e.cloaked !== false) return; let [a, b] = tr(e.root.position.x, e.root.position.z); const d = Math.hypot(a - c, b - c), lim = c - 7; if (d > lim) { a = c + (a - c) / d * lim; b = c + (b - c) / d * lim; }
    rg.fillStyle = e.type === 'boss' ? '#ff4fd8' : e.type === 'heavy' ? '#ff3d3d' : e.type === 'scout' ? '#7cff6b' : e.type === 'drone' ? '#b69cff' : e.type === 'skimmer' ? '#8ae0ff' : e.type === 'hexer' ? '#d060ff' : e.type === 'jammer' ? '#3dffe0' : e.type === 'berserk' ? (e.enr ? '#ff2a1a' : '#ff6a4a') : e.type === 'mender' ? '#6aff9a' : e.type === 'burrower' ? '#c89a50' : '#ff9a4a'; rg.beginPath(); rg.arc(a, b, e.type === 'boss' ? 5 : (e.type === 'berserk' && e.enr) ? 4.6 : 3.2, 0, 7); rg.fill();
  });
  if (NET.mode !== 'solo') for (const pl of NET.players.values()) { if (pl.pid === NET.pid) continue; let [a, b] = tr(pl.pos.x, pl.pos.z); const d = Math.hypot(a - c, b - c), lim = c - 7; if (d > lim) { a = c + (a - c) / d * lim; b = c + (b - c) / d * lim; } rg.fillStyle = isPvp() ? '#ff5e62' : '#4fd1ff'; rg.strokeStyle = '#fff'; rg.lineWidth = 1.5; rg.beginPath(); rg.rect(a - 3.5, b - 3.5, 7, 7); rg.fill(); rg.stroke(); }
  { const now = performance.now(); for (let i = pings.length - 1; i >= 0; i--) { const pg = pings[i], age = (now - pg.t) / 1000; if (age > 7) { scene.remove(pg.m); pings.splice(i, 1); continue; } pg.m.children[0].material.opacity = 0.9 * Math.min(1, (7 - age) / 1.5); pg.m.scale.setScalar(1 + 0.15 * Math.sin(age * 6));
      let [a, b] = tr(pg.x, pg.z); const d = Math.hypot(a - c, b - c), lim = c - 8; if (d > lim) { a = c + (a - c) / d * lim; b = c + (b - c) / d * lim; }
      rg.strokeStyle = pg.col; rg.lineWidth = 2.5; rg.beginPath(); rg.arc(a, b, 5 + (age * 9) % 9, 0, 7); rg.stroke(); rg.fillStyle = pg.col; rg.beginPath(); rg.arc(a, b, 3, 0, 7); rg.fill(); } }
  { let on = false; camera.getWorldDirection(_fw); for (const e of enemies) { if (e.dead) continue; const ex = e.root.position.x - camera.position.x, ey = e.root.position.y + 1.2 * e.scale - camera.position.y, ez = e.root.position.z - camera.position.z, el = Math.hypot(ex, ey, ez) || 1; if (el < 70 && (_fw.x * ex + _fw.y * ey + _fw.z * ez) / el > 0.9993) { on = true; break; } } document.body.classList.toggle('onTarget', on && state.phase === 'play'); }
  rg.fillStyle = 'rgba(255,255,255,.12)'; rg.beginPath(); rg.moveTo(c, c); rg.arc(c, c, c, -Math.PI / 2 - 0.65, -Math.PI / 2 + 0.65); rg.fill();
  rg.fillStyle = '#fff'; rg.beginPath(); rg.moveTo(c, c - 7); rg.lineTo(c + 5, c + 5); rg.lineTo(c - 5, c + 5); rg.closePath(); rg.fill(); rg.restore();
}
// shop
const SHOP = [
  { name: 'Medkit', sec: 'Supplies', desc: () => 'Restore full health', cost: () => 40, can: () => state.hp < state.maxHp, buy: () => { state.hp = state.maxHp; } },
  { name: 'Armor plating', sec: 'Supplies', desc: () => '+50 armor, absorbs 60% of damage', cost: () => 50, can: () => state.armor < 100, buy: () => { state.armor = Math.min(100, state.armor + 50); } },
  { name: 'Ammo crate', sec: 'Supplies', desc: () => 'Refill every weapon', cost: () => 25, can: () => true, buy: () => { ORDER.forEach((k) => { if (state.unlocked[k]) state.ammo[k] = { mag: effMag(k), res: WEAPONS[k].res }; }); } },
  { name: 'Damage +15%', sec: 'Upgrades', desc: () => 'Level ' + state.dmgLvl + ' of 5', cost: () => 100 + state.dmgLvl * 70, can: () => state.dmgLvl < 5, buy: () => { state.dmgLvl++; }, max: () => state.dmgLvl >= 5 },
  { name: 'Max health +20', sec: 'Upgrades', desc: () => 'Level ' + state.hpLvl + ' of 5', cost: () => 90 + state.hpLvl * 60, can: () => state.hpLvl < 5, buy: () => { state.hpLvl++; state.maxHp += 20; state.hp += 20; }, max: () => state.hpLvl >= 5 },
  { name: 'Fire rate +10%', sec: 'Upgrades', desc: () => 'Level ' + state.rateLvl + ' of 3', cost: () => 120 + state.rateLvl * 90, can: () => state.rateLvl < 3, buy: () => { state.rateLvl++; }, max: () => state.rateLvl >= 3 },
  { name: 'Extended mags', sec: 'Crafting', sal: 1, desc: () => 'Craft: +50% magazine size, all weapons', cost: () => 8, can: () => !state.mods.mag, buy: () => { state.mods.mag = 1; refillAmmo(); }, max: () => state.mods.mag, owned: () => state.mods.mag },
  { name: 'Match barrel', sec: 'Crafting', sal: 1, desc: () => 'Craft: +15% damage', cost: () => 10, can: () => !state.mods.barrel, buy: () => { state.mods.barrel = 1; }, max: () => state.mods.barrel, owned: () => state.mods.barrel },
  { name: 'Stabilizer', sec: 'Crafting', sal: 1, desc: () => 'Craft: -40% weapon spread', cost: () => 6, can: () => !state.mods.stab, buy: () => { state.mods.stab = 1; }, max: () => state.mods.stab, owned: () => state.mods.stab },
  { name: 'Combat bot', sec: 'Crafting', sal: 1, desc: () => 'Craft: a ground bot that follows you and shoots enemies. ' + BOTS.length + '/2 built', cost: () => 15, can: () => BOTS.length < 2, buy: () => { spawnBot(); } },
  { name: 'Barricade', sec: 'Build', desc: () => 'Place a cover wall where you look (' + buildCount('wall') + '/8 up). 240 health, blocks enemies and bullets; enemies batter it down', cost: () => 60, can: () => buildCount('wall') < 8, buy: () => buildPlace('wall') },
  { name: 'Spike trap', sec: 'Build', desc: () => 'Place a spike plate where you look (' + buildCount('spikes') + '/8 up). Enemies crossing it take 16 damage again and again', cost: () => 50, can: () => buildCount('spikes') < 8, buy: () => buildPlace('spikes') },
  { name: 'Slow field', sec: 'Build', desc: () => 'Place a slow emitter where you look (' + buildCount('slow') + '/4 up). Enemies within 3.5 m move 45% slower', cost: () => 70, can: () => buildCount('slow') < 4, buy: () => buildPlace('slow') },
  { name: 'Field repair', sec: 'Build', desc: () => { const ws = deployables.filter((q) => q.kind === 'wall'); const dm = ws.filter((q) => q.hp < q.maxHp).length; return 'Repair all barricades +120 health' + (ws.length ? ' (' + dm + ' of ' + ws.length + ' damaged)' : ' (no barricades up)'); }, cost: () => 40, can: () => deployables.some((q) => q.kind === 'wall' && q.hp < q.maxHp), buy: () => { for (const q of deployables) if (q.kind === 'wall') { q.hp = Math.min(q.maxHp, q.hp + 120); spark(new THREE.Vector3(q.x, 1.2, q.z), 0x6aff9a, 8, 4); } sfx('powerup'); say('REPAIRED', 1); } },
  { name: 'Chain Mastery', sec: 'Skills', show: () => state.cls === 'volt', desc: () => 'Volt skill: CHAIN leaps to 8 enemies (was 6)', cost: () => 150, can: () => !state.skills.volt_chain, buy: () => { state.skills.volt_chain = 1; }, max: () => state.skills.volt_chain, owned: () => state.skills.volt_chain },
  { name: 'High Voltage', sec: 'Skills', show: () => state.cls === 'volt', desc: () => 'Volt skill: CHAIN damage 45 to 55 per leap', cost: () => 150, can: () => !state.skills.volt_dmg, buy: () => { state.skills.volt_dmg = 1; }, max: () => state.skills.volt_dmg, owned: () => state.skills.volt_dmg },
  { name: 'Capacitor', sec: 'Skills', show: () => state.cls === 'volt', desc: () => 'Volt skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.volt_cd, buy: () => { state.skills.volt_cd = 1; }, max: () => state.skills.volt_cd, owned: () => state.skills.volt_cd },
  { name: 'Long Freeze', sec: 'Skills', show: () => state.cls === 'cryo', desc: () => 'Cryo skill: DEEP FREEZE lasts 5s (was 3)', cost: () => 150, can: () => !state.skills.cryo_dur, buy: () => { state.skills.cryo_dur = 1; }, max: () => state.skills.cryo_dur, owned: () => state.skills.cryo_dur },
  { name: 'Wide Freeze', sec: 'Skills', show: () => state.cls === 'cryo', desc: () => 'Cryo skill: DEEP FREEZE reaches 15m (was 11)', cost: () => 200, can: () => !state.skills.cryo_rad, buy: () => { state.skills.cryo_rad = 1; }, max: () => state.skills.cryo_rad, owned: () => state.skills.cryo_rad },
  { name: 'Rapid Coolant', sec: 'Skills', show: () => state.cls === 'cryo', desc: () => 'Cryo skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.cryo_cd, buy: () => { state.skills.cryo_cd = 1; }, max: () => state.skills.cryo_cd, owned: () => state.skills.cryo_cd },
  { name: 'Long Blink', sec: 'Skills', show: () => state.cls === 'warp', desc: () => 'Warp skill: BLINK travels 13m (was 9)', cost: () => 150, can: () => !state.skills.warp_rng, buy: () => { state.skills.warp_rng = 1; }, max: () => state.skills.warp_rng, owned: () => state.skills.warp_rng },
  { name: 'Hot Exit', sec: 'Skills', show: () => state.cls === 'warp', desc: () => 'Warp skill: exit blast deals 55 (was 35)', cost: () => 200, can: () => !state.skills.warp_dmg, buy: () => { state.skills.warp_dmg = 1; }, max: () => state.skills.warp_dmg, owned: () => state.skills.warp_dmg },
  { name: 'Overdrive Core', sec: 'Skills', show: () => true, desc: () => 'All classes: OVERDRIVE triggers at a 10 combo (was 15) and lasts 7s (was 5s)', cost: () => 180, can: () => !state.skills.od_core, buy: () => { state.skills.od_core = 1; }, max: () => state.skills.od_core, owned: () => state.skills.od_core },
  { name: 'Rapid Shift', sec: 'Skills', show: () => state.cls === 'warp', desc: () => 'Warp skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.warp_cd, buy: () => { state.skills.warp_cd = 1; }, max: () => state.skills.warp_cd, owned: () => state.skills.warp_cd },
  { name: 'Wide Well', sec: 'Skills', show: () => state.cls === 'grav', desc: () => 'Gravitron skill: PULL radius 32m (was 22m)', cost: () => 170, can: () => !state.skills.grav_r, buy: () => { state.skills.grav_r = 1; }, max: () => state.skills.grav_r, owned: () => state.skills.grav_r },
  { name: 'Crush', sec: 'Skills', show: () => state.cls === 'grav', desc: () => 'Gravitron skill: PULL deals 60 damage (was 25)', cost: () => 170, can: () => !state.skills.grav_pow, buy: () => { state.skills.grav_pow = 1; }, max: () => state.skills.grav_pow, owned: () => state.skills.grav_pow },
  { name: 'Quick Recharge', sec: 'Skills', show: () => state.cls === 'grav', desc: () => 'Gravitron skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.grav_cd, buy: () => { state.skills.grav_cd = 1; }, max: () => state.skills.grav_cd, owned: () => state.skills.grav_cd },
  { name: 'Wide Slam', sec: 'Skills', show: () => state.cls === 'quake', desc: () => 'Quaker skill: SLAM radius 19m (was 14m)', cost: () => 170, can: () => !state.skills.quake_r, buy: () => { state.skills.quake_r = 1; }, max: () => state.skills.quake_r, owned: () => state.skills.quake_r },
  { name: 'Heavy Fists', sec: 'Skills', show: () => state.cls === 'quake', desc: () => 'Quaker skill: SLAM deals +50% damage', cost: () => 170, can: () => !state.skills.quake_pow, buy: () => { state.skills.quake_pow = 1; }, max: () => state.skills.quake_pow, owned: () => state.skills.quake_pow },
  { name: 'Fast Recovery', sec: 'Skills', show: () => state.cls === 'quake', desc: () => 'Quaker skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.quake_cd, buy: () => { state.skills.quake_cd = 1; }, max: () => state.skills.quake_cd, owned: () => state.skills.quake_cd },
  { name: 'Big Swarm', sec: 'Skills', show: () => state.cls === 'swarm', desc: () => 'Swarmer skill: HIVE releases 12 hornets (was 8)', cost: () => 170, can: () => !state.skills.swarm_n, buy: () => { state.skills.swarm_n = 1; }, max: () => state.skills.swarm_n, owned: () => state.skills.swarm_n },
  { name: 'Hot Stings', sec: 'Skills', show: () => state.cls === 'swarm', desc: () => 'Swarmer skill: hornet direct hits deal +50% damage', cost: () => 170, can: () => !state.skills.swarm_pow, buy: () => { state.skills.swarm_pow = 1; }, max: () => state.skills.swarm_pow, owned: () => state.skills.swarm_pow },
  { name: 'Quick Hive', sec: 'Skills', show: () => state.cls === 'swarm', desc: () => 'Swarmer skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.swarm_cd, buy: () => { state.skills.swarm_cd = 1; }, max: () => state.skills.swarm_cd, owned: () => state.skills.swarm_cd },
  { name: 'Long Poison', sec: 'Skills', show: () => state.cls === 'alch', desc: () => 'Alchemist skill: TOXIC FLASK poison lasts 9s (was 6)', cost: () => 150, can: () => !state.skills.alch_dur, buy: () => { state.skills.alch_dur = 1; }, max: () => state.skills.alch_dur, owned: () => state.skills.alch_dur },
  { name: 'Wide Cloud', sec: 'Skills', show: () => state.cls === 'alch', desc: () => 'Alchemist skill: TOXIC FLASK reaches 17m (was 12)', cost: () => 150, can: () => !state.skills.alch_rad, buy: () => { state.skills.alch_rad = 1; }, max: () => state.skills.alch_rad, owned: () => state.skills.alch_rad },
  { name: 'Quick Brew', sec: 'Skills', show: () => state.cls === 'alch', desc: () => 'Alchemist skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.alch_cd, buy: () => { state.skills.alch_cd = 1; }, max: () => state.skills.alch_cd, owned: () => state.skills.alch_cd },
  { name: 'Long Harvest', sec: 'Skills', show: () => state.cls === 'reaper', desc: () => 'Reaper skill: HARVEST lasts 9s (was 6)', cost: () => 150, can: () => !state.skills.reaper_dur, buy: () => { state.skills.reaper_dur = 1; }, max: () => state.skills.reaper_dur, owned: () => state.skills.reaper_dur },
  { name: 'Deep Harvest', sec: 'Skills', show: () => state.cls === 'reaper', desc: () => 'Reaper skill: each HARVEST kill heals 20 (was 12)', cost: () => 170, can: () => !state.skills.reaper_heal, buy: () => { state.skills.reaper_heal = 1; }, max: () => state.skills.reaper_heal, owned: () => state.skills.reaper_heal },
  { name: 'Quick Reap', sec: 'Skills', show: () => state.cls === 'reaper', desc: () => 'Reaper skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.reaper_cd, buy: () => { state.skills.reaper_cd = 1; }, max: () => state.skills.reaper_cd, owned: () => state.skills.reaper_cd },
  { name: 'Long Storm', sec: 'Skills', show: () => state.cls === 'ronin', desc: () => 'Ronin skill: BLADESTORM lasts 5s (was 3.5)', cost: () => 150, can: () => !state.skills.ronin_dur, buy: () => { state.skills.ronin_dur = 1; }, max: () => state.skills.ronin_dur, owned: () => state.skills.ronin_dur },
  { name: 'Sharp Storm', sec: 'Skills', show: () => state.cls === 'ronin', desc: () => 'Ronin skill: BLADESTORM deals 65 damage a second (was 45)', cost: () => 150, can: () => !state.skills.ronin_dmg, buy: () => { state.skills.ronin_dmg = 1; }, max: () => state.skills.ronin_dmg, owned: () => state.skills.ronin_dmg },
  { name: 'Rapid Storm', sec: 'Skills', show: () => state.cls === 'ronin', desc: () => 'Ronin skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.ronin_cd, buy: () => { state.skills.ronin_cd = 1; }, max: () => state.skills.ronin_cd, owned: () => state.skills.ronin_cd },
  { name: 'Long Mark', sec: 'Skills', show: () => state.cls === 'ranger', desc: () => 'Ranger skill: MARK lasts 9s (was 6)', cost: () => 150, can: () => !state.skills.ranger_mark, buy: () => { state.skills.ranger_mark = 1; }, max: () => state.skills.ranger_mark, owned: () => state.skills.ranger_mark },
  { name: 'Deep Mark', sec: 'Skills', show: () => state.cls === 'ranger', desc: () => 'Ranger skill: marked enemies take +45% damage (was +30%)', cost: () => 150, can: () => !state.skills.ranger_bonus, buy: () => { state.skills.ranger_bonus = 1; }, max: () => state.skills.ranger_bonus, owned: () => state.skills.ranger_bonus },
  { name: 'Quick Eye', sec: 'Skills', show: () => state.cls === 'ranger', desc: () => 'Ranger skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.ranger_cd, buy: () => { state.skills.ranger_cd = 1; }, max: () => state.skills.ranger_cd, owned: () => state.skills.ranger_cd },
  { name: 'Long Frenzy', sec: 'Skills', show: () => state.cls === 'assault', desc: () => 'Assault skill: FRENZY lasts 9s (was 6)', cost: () => 150, can: () => !state.skills.assault_dur, buy: () => { state.skills.assault_dur = 1; }, max: () => state.skills.assault_dur, owned: () => state.skills.assault_dur },
  { name: 'Overdrive', sec: 'Skills', show: () => state.cls === 'assault', desc: () => 'Assault skill: during FRENZY fire 1.9x fast (was 1.6x) and move 1.4x fast (was 1.25x)', cost: () => 150, can: () => !state.skills.assault_pow, buy: () => { state.skills.assault_pow = 1; }, max: () => state.skills.assault_pow, owned: () => state.skills.assault_pow },
  { name: 'Second Wind', sec: 'Skills', show: () => state.cls === 'assault', desc: () => 'Assault skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.assault_cd, buy: () => { state.skills.assault_cd = 1; }, max: () => state.skills.assault_cd, owned: () => state.skills.assault_cd },
  { name: 'Long Bulwark', sec: 'Skills', show: () => state.cls === 'tank', desc: () => 'Tank skill: BULWARK lasts 9s (was 6)', cost: () => 150, can: () => !state.skills.tank_dur, buy: () => { state.skills.tank_dur = 1; }, max: () => state.skills.tank_dur, owned: () => state.skills.tank_dur },
  { name: 'Iron Skin', sec: 'Skills', show: () => state.cls === 'tank', desc: () => 'Tank skill: BULWARK blocks 80% of damage (was 70%)', cost: () => 150, can: () => !state.skills.tank_pow, buy: () => { state.skills.tank_pow = 1; }, max: () => state.skills.tank_pow, owned: () => state.skills.tank_pow },
  { name: 'Rapid Plating', sec: 'Skills', show: () => state.cls === 'tank', desc: () => 'Tank skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.tank_cd, buy: () => { state.skills.tank_cd = 1; }, max: () => state.skills.tank_cd, owned: () => state.skills.tank_cd },
  { name: 'Long Cloak', sec: 'Skills', show: () => state.cls === 'ghost', desc: () => 'Ghost skill: CLOAK lasts 8s (was 5)', cost: () => 150, can: () => !state.skills.ghost_dur, buy: () => { state.skills.ghost_dur = 1; }, max: () => state.skills.ghost_dur, owned: () => state.skills.ghost_dur },
  { name: 'Shadow Step', sec: 'Skills', show: () => state.cls === 'ghost', desc: () => 'Ghost skill: move 30% faster while cloaked', cost: () => 150, can: () => !state.skills.ghost_pow, buy: () => { state.skills.ghost_pow = 1; }, max: () => state.skills.ghost_pow, owned: () => state.skills.ghost_pow },
  { name: 'Dark Return', sec: 'Skills', show: () => state.cls === 'ghost', desc: () => 'Ghost skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.ghost_cd, buy: () => { state.skills.ghost_cd = 1; }, max: () => state.skills.ghost_cd, owned: () => state.skills.ghost_cd },
  { name: 'Big Pulse', sec: 'Skills', show: () => state.cls === 'medic', desc: () => 'Medic skill: PULSE heals 60 (was 40)', cost: () => 150, can: () => !state.skills.medic_heal, buy: () => { state.skills.medic_heal = 1; }, max: () => state.skills.medic_heal, owned: () => state.skills.medic_heal },
  { name: 'Wide Pulse', sec: 'Skills', show: () => state.cls === 'medic', desc: () => 'Medic skill: PULSE reaches 18m (was 13)', cost: () => 150, can: () => !state.skills.medic_rad, buy: () => { state.skills.medic_rad = 1; }, max: () => state.skills.medic_rad, owned: () => state.skills.medic_rad },
  { name: 'Field Medic', sec: 'Skills', show: () => state.cls === 'medic', desc: () => 'Medic skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.medic_cd, buy: () => { state.skills.medic_cd = 1; }, max: () => state.skills.medic_cd, owned: () => state.skills.medic_cd },
  { name: 'Long Overcharge', sec: 'Skills', show: () => state.cls === 'sniper', desc: () => 'Sniper skill: OVERCHARGE lasts 9s (was 6)', cost: () => 150, can: () => !state.skills.sniper_dur, buy: () => { state.skills.sniper_dur = 1; }, max: () => state.skills.sniper_dur, owned: () => state.skills.sniper_dur },
  { name: 'Hot Rounds', sec: 'Skills', show: () => state.cls === 'sniper', desc: () => 'Sniper skill: OVERCHARGE deals 2.5x damage (was 2x)', cost: () => 150, can: () => !state.skills.sniper_pow, buy: () => { state.skills.sniper_pow = 1; }, max: () => state.skills.sniper_pow, owned: () => state.skills.sniper_pow },
  { name: 'Quick Scope', sec: 'Skills', show: () => state.cls === 'sniper', desc: () => 'Sniper skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.sniper_cd, buy: () => { state.skills.sniper_cd = 1; }, max: () => state.skills.sniper_cd, owned: () => state.skills.sniper_cd },
  { name: 'Overclock', sec: 'Skills', show: () => state.cls === 'engineer', desc: () => 'Engineer skill: your turrets fire twice as fast', cost: () => 150, can: () => !state.skills.engineer_pow, buy: () => { state.skills.engineer_pow = 1; }, max: () => state.skills.engineer_pow, owned: () => state.skills.engineer_pow },
  { name: 'Long Deployment', sec: 'Skills', show: () => state.cls === 'engineer', desc: () => 'Engineer skill: turrets last 40s (was 24)', cost: () => 150, can: () => !state.skills.engineer_dur, buy: () => { state.skills.engineer_dur = 1; }, max: () => state.skills.engineer_dur, owned: () => state.skills.engineer_dur },
  { name: 'Spare Parts', sec: 'Skills', show: () => state.cls === 'engineer', desc: () => 'Engineer skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.engineer_cd, buy: () => { state.skills.engineer_cd = 1; }, max: () => state.skills.engineer_cd, owned: () => state.skills.engineer_cd },
  { name: 'Wide Inferno', sec: 'Skills', show: () => state.cls === 'pyro', desc: () => 'Pyro skill: INFERNO reaches 12m (was 9)', cost: () => 150, can: () => !state.skills.pyro_rad, buy: () => { state.skills.pyro_rad = 1; }, max: () => state.skills.pyro_rad, owned: () => state.skills.pyro_rad },
  { name: 'Hot Inferno', sec: 'Skills', show: () => state.cls === 'pyro', desc: () => 'Pyro skill: INFERNO deals 45 damage (was 30)', cost: () => 150, can: () => !state.skills.pyro_pow, buy: () => { state.skills.pyro_pow = 1; }, max: () => state.skills.pyro_pow, owned: () => state.skills.pyro_pow },
  { name: 'Fast Ignition', sec: 'Skills', show: () => state.cls === 'pyro', desc: () => 'Pyro skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.pyro_cd, buy: () => { state.skills.pyro_cd = 1; }, max: () => state.skills.pyro_cd, owned: () => state.skills.pyro_cd },
  { name: 'Wide Nova', sec: 'Skills', show: () => state.cls === 'warden', desc: () => 'Warden skill: NOVA reaches 14m (was 11)', cost: () => 150, can: () => !state.skills.warden_rad, buy: () => { state.skills.warden_rad = 1; }, max: () => state.skills.warden_rad, owned: () => state.skills.warden_rad },
  { name: 'Heavy Nova', sec: 'Skills', show: () => state.cls === 'warden', desc: () => 'Warden skill: NOVA hurls enemies 10m and deals 35 (was 7m and 25)', cost: () => 150, can: () => !state.skills.warden_pow, buy: () => { state.skills.warden_pow = 1; }, max: () => state.skills.warden_pow, owned: () => state.skills.warden_pow },
  { name: 'Quick Nova', sec: 'Skills', show: () => state.cls === 'warden', desc: () => 'Warden skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.warden_cd, buy: () => { state.skills.warden_cd = 1; }, max: () => state.skills.warden_cd, owned: () => state.skills.warden_cd },
  { name: 'Wide Minefield', sec: 'Skills', show: () => state.cls === 'trapper', desc: () => 'Trapper skill: MINEFIELD drops 8 mines (was 6)', cost: () => 150, can: () => !state.skills.trapper_cnt, buy: () => { state.skills.trapper_cnt = 1; }, max: () => state.skills.trapper_cnt, owned: () => state.skills.trapper_cnt },
  { name: 'Big Blast', sec: 'Skills', show: () => state.cls === 'trapper', desc: () => 'Trapper skill: your mines deal 190 damage (was 140)', cost: () => 150, can: () => !state.skills.trapper_pow, buy: () => { state.skills.trapper_pow = 1; }, max: () => state.skills.trapper_pow, owned: () => state.skills.trapper_pow },
  { name: 'Quick Traps', sec: 'Skills', show: () => state.cls === 'trapper', desc: () => 'Trapper skill: ability recharges 20% faster (25s to 20s)', cost: () => 200, can: () => !state.skills.trapper_cd, buy: () => { state.skills.trapper_cd = 1; }, max: () => state.skills.trapper_cd, owned: () => state.skills.trapper_cd }
].concat(['scav', 'anvil', 'cascade', 'pulse', 'carom', 'echo', 'rush', 'flak', 'grinder', 'sapper', 'bruiser', 'prospector', 'shiver', 'longshot', 'spotter', 'cinder', 'havoc', 'reaper', 'tempest', 'breaker', 'siphon', 'cryo', 'harpoon', 'sunder', 'tremor', 'lmg', 'asg', 'wasp', 'dmr', 'shred', 'nova', 'glaive', 'vortex', 'horn', 'rico', 'xbow', 'baton', 'magnum', 'smg', 'burst', 'shotgun', 'sniper', 'minigun', 'rail', 'gl', 'flame', 'bow', 'arc', 'blade', 'turret', 'mine'].map((k) => ({ name: 'Unlock ' + WEAPONS[k].name, sec: 'Weapons', desc: () => ({ scav: 'Scavenger: 26 damage a shot on a fast cycle, and every kill instantly refills the magazine, so a clean run never needs a reload. 6 per mag', anvil: 'Bastion rifle: 20 damage a shot, and 32 while you are standing still (1.6x). Plant your feet, take the shot, then move. Walking or sprinting drops the bonus. 9 per mag', cascade: 'Streak rifle: 22 damage a shot, +10% for every step on your combo meter, up to double at a 10 kill streak. It pays to keep the chain alive. 10 per mag', pulse: 'Pulse rifle: 7 damage a shot at a very fast cycle, but every shot builds heat. Fill the heat bar and the gun locks out until it cools, so fire in bursts. The heat bar shows under the crosshair. 40 per mag', carom: 'Ricochet rifle: the round hits for 26, then hops to the next drone within 9m for +25% damage, up to three hops (26, 32, 41, 51). Fire into a cluster and let it bounce. 8 per mag', echo: 'Echo carbine: every hit lands twice. The shot deals 20, then 0.45s later the same drone takes 12 more as the echo catches up, so keep a stream on one target. 14 per mag', rush: 'Adrenaline rifle: 24 damage at full health, rising as you get hurt, up to double (48) when you are nearly dead. The lower your health, the harder it hits. 12 per mag', flak: 'Airburst flak: the shell bursts in the air where you aim, hitting everything within 3.5m for 40 damage (24 at the edge). No direct hit needed, so aim at the group, not the drone. 5 per mag', grinder: 'Spin-up autocannon: starts slow at 9 damage a shot, and the longer you hold fire the faster it cycles, up to about 3.4x the rate once it is spun up. Let go and it winds back down. 60 round belt', sapper: 'Sticky charges: 12 damage on impact, then the charge sticks to the drone and blows 1.2s later for 55 damage in a 4m blast. Plant one in a cluster and keep moving. 6 per mag', bruiser: 'Punt shotgun: 8 pellets of 12 damage that shove the drone back about 3m and stagger it for a moment. Point blank it clears a lane. 6 per mag', prospector: 'Bounty rifle: 22 damage a shot, and every drone it kills pays you 20 coins on the spot. 8 per mag', shiver: 'Freeze rifle: 12 damage a shot, and every hit freezes the drone in place for 1.2s. 12 per mag', longshot: 'Range rifle: 30 damage up close, rising to 75 at 20m and beyond (up to 2.5x the farther the target is). 6 per mag', spotter: 'Marker SMG: 10 damage a shot, but every hit marks the drone for 6s so it takes +30% damage from everything, including your other guns. 20 per mag', cinder: 'Incendiary carbine: 18 damage a shot and sets the drone burning for 4s, ticking 5 damage every 0.4s. 14 per mag', havoc: 'Explosive rounds: 34 damage a shot, and any drone it kills detonates for 45 damage in a 5m blast. 12 per mag', reaper: 'Finisher rifle: 40 damage a shot, and 2.5x damage on any drone already below 35% health. 10 per mag', tempest: 'Chain arc carbine: every hit jumps to up to 2 more drones within 8m for 55% and 35% damage. 18 per mag', breaker: 'Ramp gun: every hit on the same drone adds 20% damage to the next one, up to +120%. Switching targets resets it. 24 per mag', siphon: 'Leech carbine: 30 damage a shot, and every hit heals you. 16 per mag', cryo: 'Rapid frost beam: 13 damage a hit, and every hit chills enemies within 4.5m to 55% speed for 1.6s. 20 per mag', dmr: 'Semi-auto marksman rifle: 52 damage, very accurate, light 1.8x zoom on aim. 12 per mag', shred: 'Automatic scatter gun: 5 pellets per pull at 9 damage each, fast cycle. 24 per mag', nova: 'Hold fire to charge, release to lob a burning orb: 70 damage at tap, 161 at full charge, splash up to 5m. 4 per mag', glaive: 'Throwing disc: flies 16m through enemies for 40 damage, then curves back and hits them again. 3 per mag', vortex: 'Singularity orb: sticks where it lands, drags enemies in for 2s, then detonates for 55. Bosses resist the pull. 2 per mag', horn: 'Homing rockets steer toward enemies: 34 damage on contact plus a small blast. 4 per pod', rico: 'Shots bounce off walls once: +25% damage after the bounce, bank shots pay +5 coins. 38 damage', xbow: 'Slow heavy bolt, 115 damage, pierces 2 enemies, sticks in walls. Skewer 2 for bonus coins', baton: 'Fast melee sweep, 45 damage, never runs out', burst: 'Fires 3 rounds per trigger pull, accurate, 24 damage each', magnum: 'Slow revolver, 72 damage per shot, accurate', minigun: '120 round belt, very fast, loose spread', rail: 'Piercing beam hits every enemy in line, 110 damage each', smg: 'Fast automatic fire', shotgun: '9 pellets, brutal up close', sniper: 'One-shot power, scope zoom', gl: 'Bouncing grenades, big blast. Careful up close', flame: 'Short range stream, sets enemies on fire', bow: 'Energy arrow pierces up to 3 enemies', arc: 'Lightning chains to up to 3 nearby enemies', blade: 'Melee sweep, never runs out', turret: 'Deploy a turret for 24s', mine: 'Deploy a mine that blasts on contact' })[k], cost: () => WEAPONS[k].cost, can: () => !state.unlocked[k], buy: () => { state.unlocked[k] = true; state.ammo[k] = { mag: effMag(k), res: WEAPONS[k].res }; }, max: () => state.unlocked[k], owned: () => state.unlocked[k] })));
function renderShop() {
  $('shopCoins').innerHTML = I('coin') + ' ' + state.coins + ' &nbsp;&middot;&nbsp; ' + I('bolt') + ' ' + state.salvage + ' salvage'; const g = $('shopGrid'); g.innerHTML = '';
  let lastSec = ''; SHOP.forEach((it) => {
    if (it.show && !it.show()) return;
    if (it.sec && it.sec !== lastSec) { lastSec = it.sec; const h2 = document.createElement('div'); h2.className = 'shopSec'; h2.textContent = it.sec; g.appendChild(h2); }
    const owned = it.max && it.max(); const cost = it.cost(); const ok = it.can() && (it.sal ? state.salvage : state.coins) >= cost;
    const b = document.createElement('button'); b.className = 'item' + (owned ? ' max' : ok ? '' : ' no');
    const ic = SICON[it.name] || (WICON[it.name.replace('Unlock ', '').toLowerCase()] || WICON[Object.keys(WEAPONS).find((k) => 'Unlock ' + WEAPONS[k].name === it.name)] || 'star'); b.title = it.name + ': ' + it.desc(); b.innerHTML = `<span class="ii" style="display:block;font-size:34px;color:#fff">${I(ic)}</span><b>${it.name}</b>` + (owned ? '<em>' + I('check') + '</em>' : `<em>${I(it.sal ? 'bolt' : 'coin')} ${cost}</em>`); b.dataset.name = it.name;
    b.addEventListener('click', () => { if (owned || !it.can() || (it.sal ? state.salvage : state.coins) < cost) { sfx('deny', 0.6); return; } if (it.sal) state.salvage -= cost; else state.coins -= cost; it.buy(); sfx('buy'); updateHud(); renderShop(); });
    g.appendChild(b);
  });
}
// coach starts with the first wave of a run
function openShop() {
  sfx('sting', 0.4);
  state.phase = 'shop'; state.alive = false; if (NET.mode === 'solo') $('nextWave').textContent = 'START NEXT WAVE'; setZoom(false); if (document.exitPointerLock) document.exitPointerLock(); tc.fire = false; mouseDown = false;
  $('shopTitle').textContent = 'Wave ' + state.wave + ' cleared. Next: wave ' + (state.wave + 1) + (isBossWave(state.wave + 1) ? ' (BOSS)' : '') + (evFor(state.wave + 1) ? ' - ' + evFor(state.wave + 1).n : '') + '.';
  $('abBtn').style.display = 'none'; if (NET.mode === 'solo') $('sbBox').innerHTML = ''; state.hp = Math.min(state.maxHp, state.hp + 15); $('repairCore').style.display = isDefense() ? '' : 'none'; coreShopTxt(); updateHud(); renderShop(); $('shop').style.display = 'grid';
}
$('repairCore').addEventListener('click', () => { if (!isDefense() || state.coreHp >= state.coreMax) return; if (state.coins < 100) { say('Need 100 coins', 1.2); sfx('deny', 0.5); return; } state.coins -= 100; state.coreHp = Math.min(state.coreMax, state.coreHp + 200); sfx('powerup'); updateHud(); coreShopTxt(); renderShop(); });
function coreShopTxt() { const el = $('coreShop'); if (el) el.textContent = isDefense() ? 'Core integrity: ' + Math.max(0, Math.ceil(state.coreHp)) + ' / ' + state.coreMax : ''; }
$('nextWave').addEventListener('click', () => { audioInit(); if (AC && AC.state === 'suspended') AC.resume(); $('shop').style.display = 'none'; state.alive = !state.down; state.phase = 'play'; if (!IS_TOUCH && renderer.domElement.requestPointerLock) renderer.domElement.requestPointerLock(); if (NET.mode === 'solo') startWave(); else if (NET.mode === 'client') netSend({ t: 'ready' }); else NET.hostReady = true; });

// ---------- shooting ----------
function dmgMul() { return (BEACON.all === state.wave && state.wave > 0 ? 1.2 : 1) * (state.mods && state.mods.barrel ? 1.15 : 1) * (1 + 0.15 * state.dmgLvl) * (state.rageT > 0 ? ((state.skills && state.skills.sniper_pow) ? 2.5 : 2) : 1) * (state.perfT > 0 ? 1.1 : 1) * (1 + 0.04 * save.meta.perm.dmg) * (state.odT > 0 ? 1.5 : 1) * (performance.now() - BEAMLIGHT.at < 900 ? 1.35 : 1) * (CLS[state.cls] || CLS.assault).dmg; }
const ray = new THREE.Raycaster();
let pendingWeapon = null, weaponKick = 0, flashT = 0;
const AIMX = { bloom: 0, last: 0, assistN: 0 };
function spreadMul(W) { const spd = Math.hypot(player.vel.x, player.vel.z); let m = spd < 0.6 && player.onGround ? 0.6 : 1 + Math.min(1, spd / 9) * 0.7; if (!player.onGround) m *= 1.7; if (state.zoomed) m *= 0.4; if (W === WEAPONS.sniper && !state.zoomed) m *= 6; return m * (W.pellets > 1 ? 1 + AIMX.bloom * 0.2 : 1 + AIMX.bloom); }
function assistDir(dir, origin) {
  if (settings.assist === false || isPvp()) return dir;
  const touch = 'ontouchstart' in window; const cone = touch ? 0.06 : 0.032, pull = touch ? 0.6 : 0.4;
  let best = null, bd = cone, bestAim = null;
  for (const e of enemies) {
    if (e.dead) continue;
    const cx = e.root.position.x - origin.x, cy = e.root.position.y + 1.2 * (e.scale || 1) - origin.y, cz = e.root.position.z - origin.z;
    const dl = Math.hypot(cx, cy, cz);
    if (dl > 70 || dl < 1.5) continue;
    const dx = cx / dl, dy = cy / dl, dz = cz / dl;
    const ang = Math.acos(Math.min(1, dir.x * dx + dir.y * dy + dir.z * dz));
    if (ang < bd) {
      bd = ang; best = new THREE.Vector3(dx, dy, dz);
      // aim at the point on the enemy's hit sphere nearest the reticle ray, not its centre, so a
      // shot aimed at a head or a plate lands where the player aimed instead of snapping to the middle
      const r = (e.radius || 0.5) / dl;
      const proj = dir.clone().multiplyScalar(Math.max(0, dir.dot(new THREE.Vector3(dx, dy, dz))));
      const perp = new THREE.Vector3(dx, dy, dz).sub(proj);
      const pl = perp.length();
      bestAim = pl > 1e-4 && pl > r * 0.55 ? perp.normalize().multiplyScalar(r * 0.55).add(proj).normalize() : new THREE.Vector3(dx, dy, dz);
    }
  }
  if (!best) return dir;
  AIMX.assistN++;
  return dir.clone().lerp(bestAim || best, pull).normalize();
}
function plantCharge(e) {
  if (!e || e.dead) return;
  const mat = new THREE.MeshStandardMaterial({ color: 0xb0ff2a, emissive: 0xb0ff2a, emissiveIntensity: 2.2 });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), mat);
  mesh.position.set(0, 1.1, 0);
  try { e.root.add(mesh); } catch (er) {}
  e._chargeN = (e._chargeN || 0) + 1;
  floatText(e.root.position.clone().setY(1.9 * e.scale), 'CHARGED', 'c');
  sfx('swap', 0.5);
  setTimeout(() => {
    try { e.root.remove(mesh); } catch (er) {}
    if (e.dead || !state.alive || state.over) return;
    const p = e.root.position.clone().setY(1.0 * e.scale);
    spark(p, 0xb0ff2a, 16, 6);
    let hit = 0;
    for (const o of enemies) { if (o.dead) continue; if (Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z) <= 4) { damageEnemy(o, 55 * dmgMul(), false, o.root.position.clone().setY(1.0 * o.scale)); hit++; } }
    if (isPvp()) for (const pl of NET.players.values()) { if (pl.pid === NET.pid || !pl.alive) continue; if (Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z) <= 4) pvpDamage({ pl, head: false, point: pl.pos.clone() }, 55 * dmgMul()); }
    if (hit) floatText(p, 'BOOM', 'h');
    sfx('boom', 0.55);
  }, 1200);
}
function fire() { recEv('s', 0, 0);
  const W = WEAPONS[state.cur], a = state.ammo[state.cur];
  if (state.reloadT > 0 || state.switchT > 0 || state.fireT > 0 || state.over) return;
  if (WEAPONS[state.cur].kind === 'burst' && !state._inBurst && state.ammo[state.cur].mag > 0) { for (let bi = 1; bi < 3; bi++) setTimeout(() => { if (state.over || !state.alive || state.cur !== 'burst' || state.ammo.burst.mag <= 0 || state.reloadT > 0 || state.switchT > 0) return; state.fireT = 0; state._inBurst = true; try { fire(); } finally { state._inBurst = false; } }, 75 * bi); }
  if ((W.kind === 'arc' || W.kind === 'pulse') && state.heatLock > 0) return;
  if (a.mag <= 0) { sfx('empty'); state.fireT = 0.25; if (a.res > 0) reload(); return; }
  if (!(state.surgeT > 0)) a.mag--; if (W.kind === 'blade') a.mag++; state.shots++; state.fireT = W.rate / ((1 + 0.1 * state.rateLvl) * (state.hasteT > 0 ? ((state.skills && state.skills.assault_pow) ? 1.9 : 1.6) : 1)); const _fl = W.kind === 'flame'; state.flameN = (state.flameN || 0) + 1; const _snd = !_fl || state.flameN % 3 === 1; if (_snd) { sfx(state.cur); if (NET.mode === 'client') netSend({ t: 'fire', cur: state.cur }); else if (NET.mode === 'host') netBroadcast({ t: 'fire', pid: 0, cur: state.cur }); } const _st = state.zoomed ? 0.7 : 1, _rq = W.recoil * _st; const _aimP = player.pitch + player.kick; player.kick += _rq * 1.1; state._rk = -(state._rk || 1); player.yawKick = (player.yawKick || 0) + state._rk * _rq * 0.55; player.fovPunch = Math.min(0.9, (player.fovPunch || 0) + _rq * 11); { const rp = _rq * 0.18; player.pitch += rp; player.rcl = Math.min(0.5, (player.rcl || 0) + rp); } AIMX.bloom = Math.min(1.6, AIMX.bloom + (W.pellets > 1 ? 0.05 : 0.16)); state._firstShot = !(AIMX.last && performance.now() - AIMX.last < 350); AIMX.last = performance.now(); weaponKick = 1;
  const wp = weapons[state.cur]; flashT = DEMO ? 0.3 : (0.05 + Math.min(0.10, W.recoil * 0.6));
  // v12e210: the gun never actually kicked before this - weaponKick was read in six places and
  // never set. Cosmetic only: aim recoil still comes from W.recoil through player.rcl.
  weaponKick = Math.min(1.5, weaponKick + 0.32 + W.recoil * 5);
  const fl = wp.userData.flash; fl.visible = true; fl.userData.light.intensity = 9 + Math.min(16, W.recoil * 95); 
  fl.userData.light.color.setHex({ scav: 0x7dffb0, anvil: 0xffc8e0, cascade: 0x7a9cff, pulse: 0xffe9a0, carom: 0xe0ff3a, harpoon: 0x7ce8ff, sunder: 0xffd24a, tremor: 0x7affd0, echo: 0x3dffd0, rush: 0xff2a3a, flak: 0xffb02a, grinder: 0xdcd8ff, sapper: 0xb0ff2a, bruiser: 0xff7a2a, prospector: 0xffd23f, shiver: 0x9fe8ff, longshot: 0x40e8ff, spotter: 0xffe040, cinder: 0xff5a1a, havoc: 0xff8a1e, reaper: 0xff3a6a, tempest: 0x8fd8ff, breaker: 0xffb020, siphon: 0x9fff6a, cryo: 0x8fe8ff, glaive: 0xc080ff, nova: 0xff8a40, vortex: 0xc060ff, horn: 0xffa040, rico: 0x7ce8ff, xbow: 0xffb040, bow: 0x40e8ff, arc: 0xb05aff, rail: 0xff3a8a, flame: 0xff7a2a, gl: 0xff7a2a, shotgun: 0xffe060, magnum: 0xffe060, sniper: 0xffffff, minigun: 0xff9a40, smg: 0xa0e0ff }[state.cur] || 0xffb060);
  if (W.kind === 'spin') { const _n2 = performance.now(), _since = _n2 - (state._spinAt || 0); state._spinAt = _n2; state.spin = _since < 380 ? Math.min(1, (state.spin || 0) + 0.17) : Math.max(0, (state.spin || 0) * 0.35); state.fireT = W.rate / (1 + state.spin * 2.4); if (state.spin >= 1 && !state._spinHot) { state._spinHot = 1; toast('SPUN UP'); sfx('powerup', 0.5); } else if (state.spin < 0.25 && state._spinHot) state._spinHot = 0; }
  fl.userData.tex.offset.set(Math.floor(Math.random() * 4) / 4, 0); fl.rotation.z = Math.random() * 6;
  if (state.cur !== 'shotgun' && !W.kind) ejectCasing();
  camera.updateMatrixWorld(true); const origin = new THREE.Vector3(); camera.getWorldPosition(origin);
  const muzzle = wp.localToWorld(wp.userData.muzzle.clone());
  playSheet(puffSheet, muzzle.clone().add(new THREE.Vector3(0, 0.03, 0).applyQuaternion(camera.quaternion)), state.cur === 'shotgun' ? 0.5 : 0.28, 9, THREE.NormalBlending);
  if (W.kind === 'blade') {
    camera.getWorldDirection(_fw); let hit = 0; for (const e of enemies) { if (e.dead) continue; const ex = e.root.position.x - origin.x, ez = e.root.position.z - origin.z, ed = Math.hypot(ex, ez); if (ed < 3.6 + e.scale * 0.5 && (ex * _fw.x + ez * _fw.z) / (ed || 1) > 0.35) { damageEnemy(e, W.dmg * dmgMul(), false, e.root.position.clone().setY(1.3 * e.scale)); hit++; } }
    if (isPvp()) for (const pl of NET.players.values()) { if (pl.pid === NET.pid || !pl.alive) continue; if (isTeams() && pvpTeam(pl.pid) === pvpTeam(NET.pid || 0)) continue; const ex = pl.pos.x - origin.x, ez = pl.pos.z - origin.z, ed = Math.hypot(ex, ez); if (ed < 4 && (ex * _fw.x + ez * _fw.z) / (ed || 1) > 0.35) { pvpDamage({ pl, head: false, point: pl.pos.clone().setY(pl.pos.y - 0.75) }, W.dmg * dmgMul()); hit++; } }
    if (hit) { state.hits++; player.shake = Math.max(player.shake, 0.12); } weaponRoot.rotation.z = 0.5; updateHud(); return;
  }
  if (W.kind === 'turret' || W.kind === 'mine') {
    camera.getWorldDirection(_pd); let t = 6; if (_pd.y < -0.01) t = Math.max(2, Math.min(14, -camera.position.y / _pd.y));
    const x = Math.max(-R + 1, Math.min(R - 1, origin.x + _pd.x * t)), z = Math.max(-R + 1, Math.min(R - 1, origin.z + _pd.z * t));
    if (NET.mode === 'client') { netSend({ t: 'deploy', k: W.kind, x, z }); say(WEAPONS[W.kind].name + ' requested', 1.2); updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 300); return; }
    deploy(W.kind, x, z); updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 300); return;
  }
  if (W.kind === 'rail') {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dir, origin)); ray.far = 160; const dr = ray.ray.direction.clone();
    const hitsS = ray.intersectObjects(solids, false); const hitsF = ray.intersectObject(floor, false); const dS = Math.min(hitsS.length ? hitsS[0].distance : 160, hitsF.length ? hitsF[0].distance : 160);
    const seen = new Set(); let n = 0; for (const h of ray.intersectObjects(enemyMeshes, false)) { const e = h.object.userData.enemy; if (e.dead || seen.has(e) || h.distance > dS) continue; seen.add(e); n++; const head = !!h.object.userData.head; damageEnemy(e, W.dmg * dmgMul() * (head ? 2 : 1), head, h.point); spark(h.point, 0xff3a8a, 8, 4); }
    const end = origin.clone().addScaledVector(dr, dS); tracer(muzzle, end, 0xff3a8a); tracer(muzzle, end, 0xffffff); spark(end, 0xff3a8a, 10, 4); player.shake = Math.max(player.shake, 0.2); if (n) state.hits++; updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'bow') {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, dir); ray.far = 140;
    const hitsS = ray.intersectObjects(solids, false); const hitsF = ray.intersectObject(floor, false); const dS = Math.min(hitsS.length ? hitsS[0].distance : 140, hitsF.length ? hitsF[0].distance : 140);
    const seen = new Set(); let n = 0; for (const h of ray.intersectObjects(enemyMeshes, false)) { const e = h.object.userData.enemy; if (e.dead || seen.has(e) || h.distance > dS || n >= 3) continue; seen.add(e); n++; const head = !!h.object.userData.head; damageEnemy(e, W.dmg * dmgMul() * (head ? 2 : 1) * (n === 1 ? 1 : 0.7), head, h.point); }
    { const pvB = pvpShot(origin, dir, dS); if (pvB) { pvpDamage(pvB, W.dmg * dmgMul() * (pvB.head ? 2 : 1)); n++; } } tracer(muzzle, origin.clone().addScaledVector(dir, dS), 0x40e8ff); spark(origin.clone().addScaledVector(dir, dS), 0x40e8ff, 5, 3); if (n) state.hits++; updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'xbow') {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, dir); ray.far = 160;
    const hitsS = ray.intersectObjects(solids, false); const hitsF = ray.intersectObject(floor, false); const dS = Math.min(hitsS.length ? hitsS[0].distance : 160, hitsF.length ? hitsF[0].distance : 160);
    const seen = new Set(); let n = 0; for (const h of ray.intersectObjects(enemyMeshes, false)) { const e = h.object.userData.enemy; if (e.dead || seen.has(e) || h.distance > dS || n >= 2) continue; seen.add(e); n++; const head = !!h.object.userData.head; damageEnemy(e, W.dmg * dmgMul() * (head ? 2.2 : 1) * (n === 1 ? 1 : 0.8), head, h.point); }
    { const pvB = pvpShot(origin, dir, dS); if (pvB) { pvpDamage(pvB, W.dmg * dmgMul() * (pvB.head ? 2 : 1)); n++; } }
    const endP = origin.clone().addScaledVector(dir, dS); tracer(muzzle, endP, 0xffb040); spark(endP, 0xffb040, 6, 3);
    if (dS < 159) { try { if (!window.__boltG) { window.__boltG = { g: new THREE.CylinderGeometry(0.02, 0.02, 0.7, 5), m: new THREE.MeshBasicMaterial({ color: 0xffc060 }) }; } const bolt = new THREE.Mesh(window.__boltG.g, window.__boltG.m); bolt.position.copy(endP).addScaledVector(dir, -0.25); bolt.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); scene.add(bolt); setTimeout(() => scene.remove(bolt), 9000); } catch (er) {} }
    if (n >= 2 && NET.mode !== 'client' && !isPvp()) { state.coins += 15; floatText(endP.clone(), 'SKEWER +15', 'c'); sfx('powerup', 0.5); }
    if (n) state.hits++; updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'rico') {
    let _o = origin.clone(), _d = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), _from = muzzle.clone(), _n = 0, _bounced = false;
    for (let leg = 0; leg < 2; leg++) {
      ray.set(_o, _d); ray.far = 120;
      const hS = ray.intersectObjects(solids, false), hF = ray.intersectObject(floor, false);
      const hW = (hS.length && (!hF.length || hS[0].distance < hF[0].distance)) ? hS[0] : (hF.length ? hF[0] : null);
      const dS = hW ? hW.distance : 120;
      const hE = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
      const pv = pvpShot(_o, _d, dS);
      if (hE.length && hE[0].distance < dS && (!pv || hE[0].distance < pv.t)) {
        const h = hE[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
        damageEnemy(e0, W.dmg * dmgMul() * (head ? 2 : 1) * (_bounced ? 1.25 : 1), head, h.point);
        tracer(_from, h.point, 0x7ce8ff); spark(h.point, 0x7ce8ff, 6, 3); _n++;
        if (_bounced && NET.mode !== 'client' && !isPvp()) { state.coins += 5; floatText(h.point.clone(), 'BANK SHOT +5', 'c'); sfx('coin', 0.5); }
        break;
      } else if (pv) {
        pvpDamage(pv, W.dmg * dmgMul() * (pv.head ? 2 : 1)); tracer(_from, pv.point, 0x7ce8ff); _n++; break;
      } else if (hW && dS < 119 && leg === 0) {
        const hp2 = _o.clone().addScaledVector(_d, dS);
        const nm = hW.face ? hW.face.normal.clone().transformDirection(hW.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
        tracer(_from, hp2, 0x7ce8ff); spark(hp2, 0x7ce8ff, 8, 4);
        _d = _d.clone().sub(nm.clone().multiplyScalar(2 * _d.dot(nm))).normalize();
        _o = hp2.clone().addScaledVector(_d, 0.06); _from = hp2; _bounced = true; continue;
      } else { tracer(_from, _o.clone().addScaledVector(_d, Math.min(dS, 120)), 0x7ce8ff); break; }
    }
    if (_n) state.hits++; updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'horn') { const d = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); launchHornet(muzzle.clone(), d, false, W.dmg); updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return; }
  if (W.kind === 'vortex') { const d = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); launchVortex(muzzle.clone(), d); updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return; }
  if (W.kind === 'rang') { const d = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); launchGlaive(muzzle.clone(), d); updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return; }
  if (W.kind === 'nova') { a.mag++; state.shots--; state.novaC = 0.0001; const nsp = weapons.nova && weapons.nova.userData.chg; if (nsp) { nsp.visible = true; nsp.material.opacity = 0.4; nsp.scale.setScalar(0.25); } sfx('swap', 0.35); updateHud(); return; }
  if (W.kind === 'arc') {
    state.heat = (state.heat || 0) + 0.22; if (state.heat >= 1) { state.heat = 1; state.heatLock = 1.5; toast('OVERHEAT'); sfx('overheat'); spark(muzzle.clone(), 0xdddddd, 14, 2.5); spark(muzzle.clone(), 0xff5030, 6, 3); }
    const dirA = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, dirA); ray.far = 120;
    const hS = ray.intersectObjects(solids, false), hF = ray.intersectObject(floor, false); const dS = Math.min(hS.length ? hS[0].distance : 120, hF.length ? hF[0].distance : 120);
    const hE = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    let end = origin.clone().addScaledVector(dirA, dS); const chained = [];
    const pvA = pvpShot(origin, dirA, Math.min(dS, 120));
    if (hE.length && hE[0].distance < dS && (!pvA || hE[0].distance < pvA.t)) {
      const h = hE[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      damageEnemy(e0, W.dmg * dmgMul() * (head ? 2 : 1), head, h.point); end = h.point.clone(); chained.push(e0); state.hits++;
      let from = e0;
      for (let k = 0; k < 3; k++) { let best = null, bd = 13; for (const o of enemies) { if (o.dead || chained.indexOf(o) >= 0) continue; const d = Math.hypot(o.root.position.x - from.root.position.x, o.root.position.z - from.root.position.z); if (d < bd) { bd = d; best = o; } } if (!best) break; tracer(from.root.position.clone().setY(1.2 * from.scale), best.root.position.clone().setY(1.2 * best.scale), 0xb05aff); damageEnemy(best, W.dmg * dmgMul() * 0.6, false, best.root.position.clone().setY(1.2 * best.scale)); spark(best.root.position.clone().setY(1.2 * best.scale), 0xb05aff, 8, 4); chained.push(best); from = best; }
    } else if (pvA) { pvpDamage(pvA, W.dmg * dmgMul() * (pvA.head ? 2 : 1)); end = pvA.point.clone(); state.hits++; }
    tracer(muzzle, end, 0xb05aff); spark(end, 0xb05aff, 6, 3);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'gl') { const d = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); launchGrenade(muzzle.clone(), d); updateHud(); return; }
  if (W.kind === 'flame') { flameTick(origin, muzzle, W); updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return; }
  if (W.kind === 'cryo') {
    const dirC = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirC, origin)); ray.far = 120;
    const hS = ray.intersectObjects(solids, false), hF = ray.intersectObject(floor, false);
    const dS = Math.min(hS.length ? hS[0].distance : 120, hF.length ? hF[0].distance : 120);
    const hE = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    let endC = origin.clone().addScaledVector(dirC, dS);
    const pvC = pvpShot(origin, dirC, Math.min(dS, 120));
    if (hE.length && hE[0].distance < dS && (!pvC || hE[0].distance < pvC.t)) {
      const h = hE[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      damageEnemy(e0, W.dmg * dmgMul() * (head ? 2 : 1), head, h.point); endC = h.point.clone(); state.hits++;
      const nowC = performance.now();
      for (const o of enemies) { if (o.dead) continue; const dx = o.root.position.x - endC.x, dz = o.root.position.z - endC.z; if (dx * dx + dz * dz < 20.25) o.slowT = nowC + 1600; }
      spark(endC, 0x8fe8ff, 8, 3.5);
    } else if (pvC) { pvpDamage(pvC, W.dmg * dmgMul() * (pvC.head ? 2 : 1)); endC = pvC.point.clone(); state.hits++; }
    tracer(muzzle, endC, 0x8fe8ff); tracer(muzzle, endC, 0xffffff); spark(endC, 0x9fefff, 4, 2.5);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'siphon') {
    const dirS = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirS, origin)); ray.far = 130;
    const hS2 = ray.intersectObjects(solids, false), hF2 = ray.intersectObject(floor, false);
    const dS2 = Math.min(hS2.length ? hS2[0].distance : 130, hF2.length ? hF2[0].distance : 130);
    const hE2 = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    let endS = origin.clone().addScaledVector(dirS, dS2), healed = 0;
    const pvS = pvpShot(origin, dirS, Math.min(dS2, 130));
    if (hE2.length && hE2[0].distance < dS2 && (!pvS || hE2[0].distance < pvS.t)) {
      const h = hE2[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      damageEnemy(e0, W.dmg * dmgMul() * (head ? 2 : 1), head, h.point); endS = h.point.clone(); state.hits++;
      if (state.hp < state.maxHp) { healed = Math.min(3, state.maxHp - state.hp); state.hp += healed; updateHud(); }
      spark(endS, 0x9fff6a, 8, 3.5);
    } else if (pvS) { pvpDamage(pvS, W.dmg * dmgMul() * (pvS.head ? 2 : 1)); endS = pvS.point.clone(); state.hits++; }
    tracer(muzzle, endS, 0x9fff6a); tracer(muzzle, endS, 0xffffff);
    if (!healed) spark(endS, 0xd8ffb0, 3, 2); 
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'bounty') {
    const dirQ = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirQ, origin)); ray.far = 130;
    const hSQ = ray.intersectObjects(solids, false), hFQ = ray.intersectObject(floor, false);
    const dSQ = Math.min(hSQ.length ? hSQ[0].distance : 130, hFQ.length ? hFQ[0].distance : 130);
    const hEQ = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    let endQ = origin.clone().addScaledVector(dirQ, dSQ);
    const pvQ = pvpShot(origin, dirQ, Math.min(dSQ, 130));
    if (hEQ.length && hEQ[0].distance < dSQ && (!pvQ || hEQ[0].distance < pvQ.t)) {
      const h = hEQ[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      damageEnemy(e0, W.dmg * dmgMul() * (head ? 2 : 1), head, h.point); endQ = h.point.clone(); state.hits++;
      spark(endQ, 0xffd23f, 7, 3.5);
      if (e0.dead && NET.mode !== 'client' && !isPvp()) {
        state.coins += 20; floatText(e0.root.position.clone().setY(2.2 * e0.scale), 'BOUNTY +20', 'c'); sfx('coin', 0.7);
        for (let ci = 0; ci < 3; ci++) dropPickup(e0.root.position.clone(), 'coin', 6);
      }
    }
    tracer(muzzle, endQ, 0xffd23f); tracer(muzzle, endQ, 0xffffff);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'freeze') {
    const dirF = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirF, origin)); ray.far = 130;
    const hSF = ray.intersectObjects(solids, false), hFF = ray.intersectObject(floor, false);
    const dSF = Math.min(hSF.length ? hSF[0].distance : 130, hFF.length ? hFF[0].distance : 130);
    const hEF = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    let endF = origin.clone().addScaledVector(dirF, dSF);
    const pvF = pvpShot(origin, dirF, Math.min(dSF, 130));
    if (hEF.length && hEF[0].distance < dSF && (!pvF || hEF[0].distance < pvF.t)) {
      const h = hEF[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      damageEnemy(e0, W.dmg * dmgMul() * (head ? 2 : 1), head, h.point); endF = h.point.clone(); state.hits++;
      if (!e0.dead) { e0.stunT = Math.max(e0.stunT || 0, 1.2); spark(e0.root.position.clone().setY(1.4 * e0.scale), 0x9fe8ff, 12, 4); floatText(e0.root.position.clone().setY(2.2 * e0.scale), 'FROZEN', 'sg'); }
      spark(endF, 0x9fe8ff, 7, 3);
    }
    tracer(muzzle, endF, 0x9fe8ff); tracer(muzzle, endF, 0xffffff);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'long') {
    const dirL = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirL, origin)); ray.far = 160;
    const hSL = ray.intersectObjects(solids, false), hFL = ray.intersectObject(floor, false);
    const dSL = Math.min(hSL.length ? hSL[0].distance : 160, hFL.length ? hFL[0].distance : 160);
    const hEL = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    let endL = origin.clone().addScaledVector(dirL, dSL);
    const pvL = pvpShot(origin, dirL, Math.min(dSL, 160));
    if (hEL.length && hEL[0].distance < dSL && (!pvL || hEL[0].distance < pvL.t)) {
      const h = hEL[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      const distL = h.distance;
      const mulL = 1 + Math.min(1.5, Math.max(0, distL - 5) / 10);
      damageEnemy(e0, W.dmg * dmgMul() * (head ? 2 : 1) * mulL, head, h.point); endL = h.point.clone(); state.hits++;
      spark(endL, 0x40e8ff, 9, 4);
      if (mulL > 1.8) say('LONG SHOT x' + mulL.toFixed(1), 0.9, '');
    }
    tracer(muzzle, endL, 0x40e8ff); tracer(muzzle, endL, 0xffffff);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'spot') {
    const dirP = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirP, origin)); ray.far = 130;
    const hSP = ray.intersectObjects(solids, false), hFP = ray.intersectObject(floor, false);
    const dSP = Math.min(hSP.length ? hSP[0].distance : 130, hFP.length ? hFP[0].distance : 130);
    const hEP = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    let endP = origin.clone().addScaledVector(dirP, dSP);
    const pvP = pvpShot(origin, dirP, Math.min(dSP, 130));
    if (hEP.length && hEP[0].distance < dSP && (!pvP || hEP[0].distance < pvP.t)) {
      const h = hEP[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      damageEnemy(e0, W.dmg * dmgMul() * (head ? 2 : 1), head, h.point); endP = h.point.clone(); state.hits++;
      if (NET.mode !== 'client') { e0.markT = Math.max(e0.markT || 0, 6); spark(e0.root.position.clone().setY(1.8 * e0.scale), 0xffe040, 8, 3); }
      spark(endP, 0xffe040, 6, 3);
    }
    tracer(muzzle, endP, 0xffe040); tracer(muzzle, endP, 0xffffff);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'cinder') {
    const dirC = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirC, origin)); ray.far = 130;
    const hSC = ray.intersectObjects(solids, false), hFC = ray.intersectObject(floor, false);
    const dSC = Math.min(hSC.length ? hSC[0].distance : 130, hFC.length ? hFC[0].distance : 130);
    const hEC = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    let endC = origin.clone().addScaledVector(dirC, dSC);
    const pvC = pvpShot(origin, dirC, Math.min(dSC, 130));
    if (hEC.length && hEC[0].distance < dSC && (!pvC || hEC[0].distance < pvC.t)) {
      const h = hEC[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      damageEnemy(e0, W.dmg * dmgMul() * (head ? 2 : 1), head, h.point); endC = h.point.clone(); state.hits++;
      if (NET.mode !== 'client') e0.burn = 4; else netSend({ t: 'burn', id: e0.id });
      spark(endC, 0xff5a1a, 10, 4);
    }
    tracer(muzzle, endC, 0xff5a1a); tracer(muzzle, endC, 0xffd0a0);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'havoc') {
    const dirH = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirH, origin)); ray.far = 130;
    const hSH = ray.intersectObjects(solids, false), hFH = ray.intersectObject(floor, false);
    const dSH = Math.min(hSH.length ? hSH[0].distance : 130, hFH.length ? hFH[0].distance : 130);
    const hEH = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    let endH = origin.clone().addScaledVector(dirH, dSH);
    const pvH = pvpShot(origin, dirH, Math.min(dSH, 130));
    if (hEH.length && hEH[0].distance < dSH && (!pvH || hEH[0].distance < pvH.t)) {
      const h = hEH[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      damageEnemy(e0, W.dmg * dmgMul() * (head ? 2 : 1), head, h.point); endH = h.point.clone(); state.hits++;
      spark(endH, 0xff8a1e, 7, 3.5);
      if (e0.dead) {
        const bp = e0.root.position.clone().setY(1.1);
        spark(bp, 0xff8a1e, 30, 9); spark(bp, 0xffe0a0, 16, 6); sfx('die', 0.5); say('DETONATE', 0.9, '');
        for (const x2 of enemies) {
          if (!x2 || x2.dead || x2 === e0 || !x2.root) continue;
          if (x2.root.position.distanceTo(e0.root.position) > 5) continue;
          damageEnemy(x2, 45 * dmgMul(), false, x2.root.position.clone().setY(1.2));
        }
      }
    }
    tracer(muzzle, endH, 0xff8a1e); tracer(muzzle, endH, 0xffffff);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'reaper') {
    const dirR = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirR, origin)); ray.far = 130;
    const hSR = ray.intersectObjects(solids, false), hFR = ray.intersectObject(floor, false);
    const dSR = Math.min(hSR.length ? hSR[0].distance : 130, hFR.length ? hFR[0].distance : 130);
    const hER = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    let endR = origin.clone().addScaledVector(dirR, dSR);
    const pvR = pvpShot(origin, dirR, Math.min(dSR, 130));
    if (hER.length && hER[0].distance < dSR && (!pvR || hER[0].distance < pvR.t)) {
      const h = hER[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      const low = e0.maxHp > 0 && e0.hp / e0.maxHp <= 0.35;
      const dmgR = W.dmg * dmgMul() * (head ? 2 : 1) * (low ? 2.5 : 1);
      damageEnemy(e0, dmgR, head, h.point); endR = h.point.clone(); state.hits++;
      spark(endR, low ? 0xff3a6a : 0xff8fae, low ? 16 : 7, low ? 6 : 3.5);
      if (low) { say('EXECUTE', 1.0, ''); sfx('boss', 0.25); }
    }
    tracer(muzzle, endR, 0xff3a6a); tracer(muzzle, endR, 0xffffff);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'arc2') {
    const dirT = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirT, origin)); ray.far = 130;
    const hST = ray.intersectObjects(solids, false), hFT = ray.intersectObject(floor, false);
    const dST = Math.min(hST.length ? hST[0].distance : 130, hFT.length ? hFT[0].distance : 130);
    const hET = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    let endT = origin.clone().addScaledVector(dirT, dST);
    const pvT = pvpShot(origin, dirT, Math.min(dST, 130));
    if (hET.length && hET[0].distance < dST && (!pvT || hET[0].distance < pvT.t)) {
      const h = hET[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      damageEnemy(e0, W.dmg * dmgMul() * (head ? 2 : 1), head, h.point); endT = h.point.clone(); state.hits++;
      spark(endT, 0x8fd8ff, 8, 4);
      const from = e0.root.position.clone().setY(1.2);
      const near = enemies.filter((x) => x && !x.dead && x !== e0 && x.root && x.root.position.distanceTo(e0.root.position) < 8)
        .sort((a2, b2) => a2.root.position.distanceTo(e0.root.position) - b2.root.position.distanceTo(e0.root.position)).slice(0, 2);
      for (let ci = 0; ci < near.length; ci++) {
        const x2 = near[ci], to = x2.root.position.clone().setY(1.2);
        damageEnemy(x2, W.dmg * dmgMul() * (ci === 0 ? 0.55 : 0.35), false, to);
        tracer(from, to, 0x8fd8ff); tracer(from, to, 0xffffff);
        spark(to, 0x8fd8ff, 5, 3);
      }
    }
    tracer(muzzle, endT, 0x8fd8ff); tracer(muzzle, endT, 0xffffff);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'breaker') {
    const dirB = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirB, origin)); ray.far = 130;
    const hSB = ray.intersectObjects(solids, false), hFB = ray.intersectObject(floor, false);
    const dSB = Math.min(hSB.length ? hSB[0].distance : 130, hFB.length ? hFB[0].distance : 130);
    const hEB = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    let endB = origin.clone().addScaledVector(dirB, dSB);
    const pvB2 = pvpShot(origin, dirB, Math.min(dSB, 130));
    if (hEB.length && hEB[0].distance < dSB && (!pvB2 || hEB[0].distance < pvB2.t)) {
      const h = hEB[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      const same = state.brkTgt === e0;
      state.brkN = same ? Math.min(6, (state.brkN || 0) + 1) : 0;
      state.brkTgt = e0;
      const mulB = 1 + 0.2 * state.brkN;
      damageEnemy(e0, W.dmg * dmgMul() * (head ? 2 : 1) * mulB, head, h.point); endB = h.point.clone(); state.hits++;
      spark(endB, 0xffb020, 6, 3);
    } else { state.brkN = 0; state.brkTgt = null; }
    tracer(muzzle, endB, 0xffb020); tracer(muzzle, endB, 0xffffff);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'scav') {
    const dirV = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirV, origin)); ray.far = 130;
    const hSV = ray.intersectObjects(solids, false), hFV = ray.intersectObject(floor, false);
    const dSV = Math.min(hSV.length ? hSV[0].distance : 130, hFV.length ? hFV[0].distance : 130);
    const hEV = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    let endV = origin.clone().addScaledVector(dirV, dSV);
    const pvV = pvpShot(origin, dirV, Math.min(dSV, 130));
    if (hEV.length && hEV[0].distance < dSV && (!pvV || hEV[0].distance < pvV.t)) {
      const h = hEV[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      damageEnemy(e0, W.dmg * dmgMul() * (head ? 2 : 1), head, h.point); endV = h.point.clone(); state.hits++;
      spark(endV, 0x7dffb0, 8, 3);
      if (e0.dead) { a.mag = W.mag; say('SCAVENGED', 0.9, 'mag refilled'); sfx('coin', 0.5); }
    } else if (pvV) { pvpDamage(pvV, W.dmg * dmgMul() * (pvV.head ? 2 : 1)); endV = pvV.point.clone(); state.hits++; }
    tracer(muzzle, endV, 0x7dffb0); tracer(muzzle, endV, 0xffffff);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'anvil') {
    const dirA = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirA, origin)); ray.far = 130;
    const hSA = ray.intersectObjects(solids, false), hFA = ray.intersectObject(floor, false);
    const dSA = Math.min(hSA.length ? hSA[0].distance : 130, hFA.length ? hFA[0].distance : 130);
    const hEA = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    const spdA = Math.hypot(player.vel.x, player.vel.z);
    const stillM = spdA < 0.6 ? 1.6 : 1;
    let endA = origin.clone().addScaledVector(dirA, dSA);
    const pvA = pvpShot(origin, dirA, Math.min(dSA, 130));
    if (hEA.length && hEA[0].distance < dSA && (!pvA || hEA[0].distance < pvA.t)) {
      const h = hEA[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      damageEnemy(e0, W.dmg * dmgMul() * stillM * (head ? 2 : 1), head, h.point); endA = h.point.clone(); state.hits++;
      spark(endA, 0xffc8e0, 8, 3);
      if (stillM > 1) { say('ANCHORED', 0.9, 'x1.6 damage'); }
    } else if (pvA) { pvpDamage(pvA, W.dmg * dmgMul() * stillM * (pvA.head ? 2 : 1)); endA = pvA.point.clone(); state.hits++; }
    tracer(muzzle, endA, 0xffc8e0); tracer(muzzle, endA, 0xffffff);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'cascade') {
    const dirQ = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirQ, origin)); ray.far = 130;
    const hSQ = ray.intersectObjects(solids, false), hFQ = ray.intersectObject(floor, false);
    const dSQ = Math.min(hSQ.length ? hSQ[0].distance : 130, hFQ.length ? hFQ[0].distance : 130);
    const hEQ = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    const comboM = 1 + Math.min(1, Math.max(0, state.combo || 0) * 0.1);
    let endQ = origin.clone().addScaledVector(dirQ, dSQ);
    const pvQ = pvpShot(origin, dirQ, Math.min(dSQ, 130));
    if (hEQ.length && hEQ[0].distance < dSQ && (!pvQ || hEQ[0].distance < pvQ.t)) {
      const h = hEQ[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      damageEnemy(e0, W.dmg * dmgMul() * comboM * (head ? 2 : 1), head, h.point); endQ = h.point.clone(); state.hits++;
      spark(endQ, 0x7a9cff, 8, 3);
      if (comboM >= 1.5) { say('CASCADE', 0.9, 'x' + comboM.toFixed(1) + ' damage'); }
    } else if (pvQ) { pvpDamage(pvQ, W.dmg * dmgMul() * comboM * (pvQ.head ? 2 : 1)); endQ = pvQ.point.clone(); state.hits++; }
    tracer(muzzle, endQ, 0x7a9cff); tracer(muzzle, endQ, 0xffffff);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'pulse') {
    const dirU = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirU, origin)); ray.far = 120;
    const hSU = ray.intersectObjects(solids, false), hFU = ray.intersectObject(floor, false);
    const dSU = Math.min(hSU.length ? hSU[0].distance : 120, hFU.length ? hFU[0].distance : 120);
    const hEU = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    let endU = origin.clone().addScaledVector(dirU, dSU);
    const pvU = pvpShot(origin, dirU, Math.min(dSU, 120));
    if (hEU.length && hEU[0].distance < dSU && (!pvU || hEU[0].distance < pvU.t)) {
      const h = hEU[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      damageEnemy(e0, W.dmg * dmgMul() * (head ? 2 : 1), head, h.point); endU = h.point.clone(); state.hits++;
      spark(endU, 0xffe9a0, 5, 2);
    } else if (pvU) { pvpDamage(pvU, W.dmg * dmgMul() * (pvU.head ? 2 : 1)); endU = pvU.point.clone(); state.hits++; }
    tracer(muzzle, endU, 0xffe9a0); tracer(muzzle, endU, 0xffffff);
    state.heat = (state.heat || 0) + 0.075;
    if (state.heat >= 1) { state.heat = 1; state.heatLock = 1.5; toast('OVERHEAT: let it cool'); sfx('overheat'); spark(muzzle.clone(), 0xff5030, 12, 3); }
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'carom') {
    const dirM = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirM, origin)); ray.far = 130;
    const hSM = ray.intersectObjects(solids, false), hFM = ray.intersectObject(floor, false);
    const dSM = Math.min(hSM.length ? hSM[0].distance : 130, hFM.length ? hFM[0].distance : 130);
    const hEM = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    let endM = origin.clone().addScaledVector(dirM, dSM);
    const pvM = pvpShot(origin, dirM, Math.min(dSM, 130));
    if (hEM.length && hEM[0].distance < dSM && (!pvM || hEM[0].distance < pvM.t)) {
      const h = hEM[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      damageEnemy(e0, W.dmg * dmgMul() * (head ? 2 : 1), head, h.point); endM = h.point.clone(); state.hits++;
      spark(endM, 0xe0ff3a, 9, 3);
      const seenM = new Set([e0]); let posM = e0.root.position.clone().setY(1.2 * e0.scale), mulM = 1, hopM = 0;
      for (let b = 0; b < 3; b++) {
        let bestM = null, bdM = 9;
        for (const o of enemies) { if (o.dead || seenM.has(o)) continue; const ddM = Math.hypot(o.root.position.x - posM.x, o.root.position.z - posM.z); if (ddM < bdM) { bdM = ddM; bestM = o; } }
        if (!bestM) break;
        mulM *= 1.25; hopM++;
        const p2M = bestM.root.position.clone().setY(1.2 * bestM.scale);
        tracer(posM, p2M, 0xe0ff3a); tracer(posM, p2M, 0xffffff);
        spark(p2M, 0xe0ff3a, 8, 3);
        damageEnemy(bestM, W.dmg * dmgMul() * mulM, false, p2M);
        seenM.add(bestM); posM = p2M; state.hits++;
      }
      if (hopM >= 2) say('CAROM', 0.9, 'x' + (hopM + 1) + ' hits');
    } else if (pvM) { pvpDamage(pvM, W.dmg * dmgMul() * (pvM.head ? 2 : 1)); endM = pvM.point.clone(); state.hits++; }
    tracer(muzzle, endM, 0xe0ff3a); tracer(muzzle, endM, 0xffffff);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'echo') {
    const dirE = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirE, origin)); ray.far = 130;
    const hSE = ray.intersectObjects(solids, false), hFE = ray.intersectObject(floor, false);
    const dSE = Math.min(hSE.length ? hSE[0].distance : 130, hFE.length ? hFE[0].distance : 130);
    const hEE = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    let endE = origin.clone().addScaledVector(dirE, dSE);
    const pvE = pvpShot(origin, dirE, Math.min(dSE, 130));
    if (hEE.length && hEE[0].distance < dSE && (!pvE || hEE[0].distance < pvE.t)) {
      const h = hEE[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      damageEnemy(e0, W.dmg * dmgMul() * (head ? 2 : 1), head, h.point); endE = h.point.clone(); state.hits++;
      spark(endE, 0x3dffd0, 8, 3);
      const echoDmg = W.dmg * 0.6 * dmgMul() * (head ? 2 : 1);
      setTimeout(() => { if (!e0 || e0.dead || !state.alive || state.over) return; const ep = e0.root.position.clone().setY(1.5 * e0.scale); damageEnemy(e0, echoDmg, false, ep); spark(ep, 0x3dffd0, 10, 4); floatText(ep.clone().setY(2.1 * e0.scale), 'ECHO', 'c'); sfx('coin', 0.22); }, 450);
    } else if (pvE) { pvpDamage(pvE, W.dmg * dmgMul() * (pvE.head ? 2 : 1)); endE = pvE.point.clone(); state.hits++; }
    tracer(muzzle, endE, 0x3dffd0); tracer(muzzle, endE, 0xffffff);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'rush') {
    const dirR = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirR, origin)); ray.far = 130;
    const hSR = ray.intersectObjects(solids, false), hFR = ray.intersectObject(floor, false);
    const dSR = Math.min(hSR.length ? hSR[0].distance : 130, hFR.length ? hFR[0].distance : 130);
    const hER = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    const rushM = 1 + Math.max(0, Math.min(1, 1 - state.hp / (state.maxHp || 100)));
    let endR = origin.clone().addScaledVector(dirR, dSR);
    const pvR = pvpShot(origin, dirR, Math.min(dSR, 130));
    if (hER.length && hER[0].distance < dSR && (!pvR || hER[0].distance < pvR.t)) {
      const h = hER[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      damageEnemy(e0, W.dmg * dmgMul() * rushM * (head ? 2 : 1), head, h.point); endR = h.point.clone(); state.hits++;
      spark(endR, 0xff2a3a, 8, 3);
      if (rushM >= 1.5) { say('ADRENALINE', 0.9, 'x' + rushM.toFixed(2) + ' damage'); }
    } else if (pvR) { pvpDamage(pvR, W.dmg * dmgMul() * rushM * (pvR.head ? 2 : 1)); endR = pvR.point.clone(); state.hits++; }
    tracer(muzzle, endR, 0xff2a3a); tracer(muzzle, endR, 0xffffff);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'flak') {
    const dirK = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirK, origin)); ray.far = 120;
    const hSK = ray.intersectObjects(solids, false), hFK = ray.intersectObject(floor, false);
    const dSK = Math.min(hSK.length ? hSK[0].distance : 120, hFK.length ? hFK[0].distance : 120);
    const hEK = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    const dK = Math.min(dSK, hEK.length ? hEK[0].distance : 120, 9.5);
    const bp = origin.clone().addScaledVector(dirK, dK);
    tracer(muzzle, bp, 0xffb02a); tracer(muzzle, bp, 0xffffff);
    spark(bp, 0xffb02a, 22, 7); spark(bp, 0xffffff, 10, 5);
    try { playSheet(puffSheet, bp.clone(), 1.4, 20, THREE.NormalBlending); } catch (er) {}
    let nK = 0;
    for (const o of enemies) { if (o.dead) continue; const dd = Math.hypot(o.root.position.x - bp.x, o.root.position.z - bp.z); if (dd <= 3.5) { damageEnemy(o, W.dmg * dmgMul() * (dd <= 2 ? 1 : 0.6), false, o.root.position.clone().setY(1.0 * o.scale)); nK++; } }
    if (isPvp()) for (const pl of NET.players.values()) { if (pl.pid === NET.pid || !pl.alive) continue; if (Math.hypot(pl.pos.x - bp.x, pl.pos.z - bp.z) <= 3.5) pvpDamage({ pl, head: false, point: pl.pos.clone() }, W.dmg * dmgMul()); }
    state.hits += nK;
    if (nK >= 2) { say('AIRBURST', 0.9, nK + ' drones hit'); }
    sfx('boom', 0.4);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  if (W.kind === 'sapper') {
    const dirS = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); ray.set(origin, assistDir(dirS, origin)); ray.far = 120;
    const hSS = ray.intersectObjects(solids, false), hFS = ray.intersectObject(floor, false);
    const dSS = Math.min(hSS.length ? hSS[0].distance : 120, hFS.length ? hFS[0].distance : 120);
    const hES = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    let endS = origin.clone().addScaledVector(dirS, dSS);
    const pvS = pvpShot(origin, dirS, Math.min(dSS, 120));
    if (hES.length && hES[0].distance < dSS && (!pvS || hES[0].distance < pvS.t)) {
      const h = hES[0], e0 = h.object.userData.enemy, head = !!h.object.userData.head;
      damageEnemy(e0, W.dmg * dmgMul() * (head ? 2 : 1), head, h.point); endS = h.point.clone(); state.hits++;
      if (NET.mode !== 'client') plantCharge(e0);
    } else if (pvS) { pvpDamage(pvS, W.dmg * dmgMul() * (pvS.head ? 2 : 1)); endS = pvS.point.clone(); state.hits++; }
    tracer(muzzle, endS, 0xb0ff2a); tracer(muzzle, endS, 0xffffff); spark(endS, 0xb0ff2a, 6, 3);
    updateHud(); if (a.mag === 0 && a.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); return;
  }
  let hitAny = false;
  for (let i = 0; i < W.pellets; i++) {
    // v12e260: the shot is cast along the camera's real orientation, not a rebuilt Euler. The camera also
    // carries recoil yaw (yawKick), the look lean and the bob pitch offset, and the old Euler carried none of
    // them, so the reticle and the ray drifted apart by up to 1.7 deg while moving and firing.
    let dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize(); if (W.pellets === 1) dir = assistDir(dir, origin);
    // first shot of a burst is exact: spread only starts once the weapon is actually being worked
    const _firstShot = !!state._firstShot;
    const _sp = (_firstShot && !(W === WEAPONS.sniper && !state.zoomed) ? 0 : 1) * W.spread * (state.mods && state.mods.stab ? 0.6 : 1) * spreadMul(W); { const ra = Math.random() * 6.2832, rr = Math.sqrt(Math.random()) * _sp * 2; const up = new THREE.Vector3(0, 1, 0), rt = new THREE.Vector3().crossVectors(dir, up).normalize(); const u2 = new THREE.Vector3().crossVectors(rt, dir).normalize(); dir.addScaledVector(rt, Math.cos(ra) * rr).addScaledVector(u2, Math.sin(ra) * rr).normalize(); }
    ray.set(origin, dir); ray.far = 160;
    const hitsE = ray.intersectObjects(enemyMeshes, false).filter((h) => !h.object.userData.enemy.dead);
    const hitsS = ray.intersectObjects(solids, false); const hitsF = ray.intersectObject(floor, false);
    const dS = Math.min(hitsS.length ? hitsS[0].distance : 1e9, hitsF.length ? hitsF[0].distance : 1e9);
    const pv = pvpShot(origin, dir, Math.min(dS, 160)); if (pv && (!hitsE.length || pv.t < hitsE[0].distance)) { pvpDamage(pv, W.dmg * dmgMul() * (pv.head ? 2 : 1) * (W.pellets > 1 ? Math.max(0.35, 1 - pv.t / 28) : 1)); tracer(muzzle, pv.point); hitAny = true; continue; }
    if (hitsE.length && hitsE[0].distance < dS) {
      const h = hitsE[0], e = h.object.userData.enemy, head = !!h.object.userData.head; const dmg = W.dmg * dmgMul() * (head ? 2 : 1) * (W.pellets > 1 ? Math.max(0.35, 1 - h.distance / 28) : 1) * (W.kind === 'sunder' && (e.type === 'heavy' || e.type === 'bulwark') ? 1.75 : 1);
      damageEnemy(e, dmg, head, h.point); if (W.kind === 'shove' && !e.dead) { const kx = e.root.position.x - origin.x, kz = e.root.position.z - origin.z, kd = Math.hypot(kx, kz) || 1; e.root.position.x = Math.max(-R + 1, Math.min(R - 1, e.root.position.x + (kx / kd) * 0.42)); e.root.position.z = Math.max(-R + 1, Math.min(R - 1, e.root.position.z + (kz / kd) * 0.42)); e.stunT = Math.max(e.stunT || 0, 0.35); const np2 = performance.now(); if (!state._puntAt || np2 - state._puntAt > 150) { state._puntAt = np2; floatText(e.root.position.clone().setY(1.9 * e.scale), 'PUNT', 'c'); sfx('powerup', 0.4); } } if (W.kind === 'tremor' && !e.dead) { const _tp = e.root.position.clone().setY(0.2); const _near = enemies.filter((x) => x && !x.dead && x !== e && x.root && x.root.position.distanceTo(e.root.position) < 3.6); for (let _ti = 0; _ti < _near.length; _ti++) { const _x = _near[_ti]; damageEnemy(_x, W.dmg * dmgMul() * 0.4, false, _x.root.position.clone().setY(1.1)); if (!_x.dead) _x.stunT = Math.max(_x.stunT || 0, 0.3); } if (_near.length) { const nt = performance.now(); if (!state._trmAt || nt - state._trmAt > 300) { state._trmAt = nt; floatText(_tp, 'TREMOR', 'c'); sfx('boom', 0.22); } spark(_tp, 0x7affd0, 10, 4); } } if (W.kind === 'sunder' && !e.dead && (e.type === 'heavy' || e.type === 'bulwark')) { const ns = performance.now(); if (!state._sunAt || ns - state._sunAt > 350) { state._sunAt = ns; floatText(e.root.position.clone().setY(2.1 * e.scale), 'SUNDER', 'c'); sfx('shieldbreak', 0.25); } } if (W.kind === 'harpoon' && !e.dead && e.type !== 'boss') { const hx = origin.x - e.root.position.x, hz = origin.z - e.root.position.z, hd = Math.hypot(hx, hz) || 1; const hpull = Math.min(1.1, Math.max(0, hd - 2.2)); e.root.position.x = Math.max(-R + 1, Math.min(R - 1, e.root.position.x + (hx / hd) * hpull)); e.root.position.z = Math.max(-R + 1, Math.min(R - 1, e.root.position.z + (hz / hd) * hpull)); e.stunT = Math.max(e.stunT || 0, 0.22); const np4 = performance.now(); if (!state._harpAt || np4 - state._harpAt > 400) { state._harpAt = np4; floatText(e.root.position.clone().setY(2.0 * e.scale), 'REELED', 'c'); sfx('powerup', 0.32); } } tracer(muzzle, h.point, state.cur === 'minigun' ? 0xff9a40 : state.cur === 'magnum' ? 0xffe060 : state.cur === 'smg' ? 0xa0e0ff : undefined); hitAny = true;
    } else if (dS < 1e8) {
      const p = origin.clone().addScaledVector(dir, dS); tracer(muzzle, p);
      const hs = (hitsS.length && hitsS[0].distance <= dS) ? hitsS[0] : null;
      if (hs && hs.object.userData.barrel) { damageBarrel(hs.object.userData.barrel, W.dmg * dmgMul(), p); continue; }
      spark(p, 0xffd27a, 4, 3);
      playSheet(puffSheet, p.clone().addScaledVector(dir, -0.1), 0.5, 14, THREE.NormalBlending);
      const n = (hs && hs.face) ? hs.face.normal.clone().transformDirection(hs.object.matrixWorld) : new THREE.Vector3(0, 1, 0); decal(p, n);
    } else tracer(muzzle, origin.clone().addScaledVector(dir, 80));
  }
  if (hitAny) state.hits++; updateHud(); if (a.mag === 0 && a.res > 0 && !DEMO) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250);
}
// ---- flashlight (F): spot light on the camera, battery drains while on ----
const FL = { on: false, bat: 100, lamp: null, toggle() { if (!FL.on && FL.bat < 8) { toast('Flashlight charging'); return; } FL.on = !FL.on; sfx('empty', 0.5); }, tick(dt) {
  if (!FL.lamp) { FL.lamp = new THREE.SpotLight(0xfff2d0, 60, 45, 0.45, 0.5, 1.2); FL.lamp.position.set(0, 0, 0); FL.lamp.target.position.set(0, 0, -1); camera.add(FL.lamp); camera.add(FL.lamp.target); FL.lamp.visible = false; }
  if (state.over || !state.alive) FL.on = false;
  if (FL.on) { FL.bat -= 6 * dt; if (FL.bat <= 0) { FL.bat = 0; FL.on = false; toast('Flashlight out'); } } else FL.bat = Math.min(100, FL.bat + 4 * dt);
  FL.lamp.visible = FL.on; const el = document.getElementById('flBar'); if (el) { const show = FL.on || FL.bat < 100; el.style.display = show ? 'block' : 'none'; if (show) el.firstChild.style.width = FL.bat + '%'; } } };
// ---- map events: bombardment, blackout, storm ----
const MEV = { next: 30, dark: 0, storm: 0, strikes: [], base: null };
function mevStart(k, pts, len) {
  if (k === 'bomb') { say('INCOMING', 1.6, 'Bombardment'); sfx('lock', 0.7); (pts || []).forEach(([x, z]) => { const ring = new THREE.Mesh(new THREE.RingGeometry(3.4, 4, 40), new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, fog: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.06, z); const disk = new THREE.Mesh(new THREE.CircleGeometry(3.4, 32), new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false, fog: false })); disk.rotation.x = -Math.PI / 2; disk.position.set(x, 0.05, z); scene.add(ring); scene.add(disk); MEV.strikes.push({ x, z, t: 1.9 + Math.random() * 1.2, ring, disk }); }); }
  else if (k === 'dark') { if (!MEV.base) MEV.base = { fog: scene.fog.color.clone(), fi: scene.fog.far, hi: hemiL.intensity, si: sun.intensity }; MEV.dl = len || 14; MEV.dark = MEV.dl; say('BLACKOUT', len ? 2.2 : 1.6, len ? 'Whole wave in the dark, +25% clear bonus' : 'Lights out'); sfx('boss', 0.4); }
  else if (k === 'storm') { MEV.storm = 14; say('STORM', 1.6, 'Lightning'); }
}
function mevBlast(s) {
  const pos = new THREE.Vector3(s.x, 0.8, s.z); playSheet(boomSheet, pos, 4.2, 22, THREE.NormalBlending); spark(pos, 0xffa14a, 22, 9); sfx('boom', 0.8); boomLight.position.copy(pos); boomT = 0.35; player.shake = Math.max(player.shake, 0.25);
  if (!state.down && Math.hypot(player.pos.x - s.x, player.pos.z - s.z) < 4) hurt(30 * diff().dmg, pos);
  if (NET.mode !== 'client') for (const e of enemies) { if (e.dead) continue; if (Math.hypot(e.root.position.x - s.x, e.root.position.z - s.z) < 4) damageEnemy(e, 120, false, e.root.position.clone().setY(1)); }
}
function mevTick(dt) {
  for (let i = MEV.strikes.length - 1; i >= 0; i--) { const s = MEV.strikes[i]; s.t -= dt; s.ring.material.opacity = 0.5 + 0.4 * Math.sin(s.t * 14); if (s.t <= 0) { mevBlast(s); scene.remove(s.ring); scene.remove(s.disk); MEV.strikes.splice(i, 1); } }
  if (MEV.dark > 0) { MEV.dark -= dt; const k = Math.min(1, MEV.dark / 2, (MEV.dl - MEV.dark) / 1.5); const f = 1 - 0.85 * k; hemiL.intensity = MEV.base.hi * f; sun.intensity = MEV.base.si * f; scene.fog.color.copy(MEV.base.fog).multiplyScalar(f); scene.fog.far = MEV.base.fi * (1 - 0.5 * k); if (globalThis._nbSky) globalThis._nbSky.material.color.setScalar(1 - 0.9 * k); if (MEV.dark <= 0) { if (globalThis._nbSky) globalThis._nbSky.material.color.setScalar(1); hemiL.intensity = MEV.base.hi; sun.intensity = MEV.base.si; scene.fog.color.copy(MEV.base.fog); scene.fog.far = MEV.base.fi; } }
  if (MEV.storm > 0) { MEV.storm -= dt; if (Math.random() < dt * 0.35) { const hi = hemiL.intensity; hemiL.intensity = hi * 4; sun.intensity += 2; setTimeout(() => { hemiL.intensity = hi; sun.intensity -= 2; }, 90); setTimeout(() => sfx('boom', 0.3), 400 + Math.random() * 600); } }
  if (NET.mode === 'client' || state.phase !== 'play' || !state.alive || state.wave < 2 || state.over) return;
  MEV.next -= dt; if (MEV.next > 0) return; MEV.next = 28 + Math.random() * 22;
  const r = Math.random(); if (r < 0.5) { const pts = []; const tg = [player.pos]; for (const pl of NET.players.values()) if (pl.alive) tg.push(pl.pos); for (let i = 0; i < 6; i++) { const b = tg[i % tg.length]; pts.push([Math.max(-R + 2, Math.min(R - 2, b.x + (Math.random() - 0.5) * 16)), Math.max(-R + 2, Math.min(R - 2, b.z + (Math.random() - 0.5) * 16))]); } mevStart('bomb', pts); if (NET.mode === 'host') netBroadcast({ t: 'mev', k: 'bomb', pts }); }
  else { const k = r < 0.75 ? 'dark' : 'storm'; mevStart(k); if (NET.mode === 'host') netBroadcast({ t: 'mev', k }); }
}
const deployables = [];
const _wallDark = new THREE.Color(0x2e2416);
function deploy(kind, x, z, ang) {
  const m = new THREE.Group(); m.position.set(x, 0, z);
  let d = null;
  if (kind === 'turret') { box(0.7, 0.5, 0.7, mats.gun, 0, 0.25, 0, m); const head = new THREE.Group(); head.position.y = 0.7; box(0.4, 0.3, 0.4, mats.dark, 0, 0, 0, head); cyl(0.07, 0.8, mats.dark, 0, 0, -0.5, head, 8); box(0.12, 0.12, 0.12, cyanM, 0, 0.22, 0, head); m.add(head); m.userData.head = head; }
  else if (kind === 'wall') {
    const wood = new THREE.MeshStandardMaterial({ color: 0x6a5a3a, roughness: 0.8, metalness: 0.1 });
    const main = box(3, 2.2, 0.5, wood, 0, 1.1, 0, m);
    box(3.1, 0.16, 0.56, mats.dark, 0, 2.24, 0, m); box(3.1, 0.16, 0.56, mats.dark, 0, 0.1, 0, m);
    box(0.2, 2.2, 0.6, new THREE.MeshBasicMaterial({ color: 0xffb25a }), -1.2, 1.1, 0, m); box(0.2, 2.2, 0.6, new THREE.MeshBasicMaterial({ color: 0xffb25a }), 1.2, 1.1, 0, m);
    m.rotation.y = ang || 0;
    d = { hp: 240, maxHp: 240, main, wood };
    const ca = Math.abs(Math.cos(ang || 0)), sa = Math.abs(Math.sin(ang || 0));
    d.col = { minX: x - (ca * 1.55 + sa * 0.35), maxX: x + (ca * 1.55 + sa * 0.35), minZ: z - (sa * 1.55 + ca * 0.35), maxZ: z + (sa * 1.55 + ca * 0.35), h: 2.2 };
    colliders.push(d.col); d.sol = main; solids.push(main);
  }
  else if (kind === 'spikes') {
    const base = box(2.6, 0.12, 2.6, mats.dark, 0, 0.06, 0, m);
    const sm = new THREE.MeshStandardMaterial({ color: 0x9aa8b8, roughness: 0.35, metalness: 0.8 });
    for (let i = 0; i < 9; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.5, 6), sm); sp.position.set(-0.8 + (i % 3) * 0.8, 0.36, -0.8 + Math.floor(i / 3) * 0.8); m.add(sp); }
    box(2.7, 0.05, 0.14, new THREE.MeshBasicMaterial({ color: 0xffb25a }), 0, 0.13, -1.28, m); box(2.7, 0.05, 0.14, new THREE.MeshBasicMaterial({ color: 0xffb25a }), 0, 0.13, 1.28, m);
    d = {};
  }
  else if (kind === 'slow') {
    box(1.2, 0.14, 1.2, mats.dark, 0, 0.07, 0, m);
    const py = cyl(0.09, 0.9, mats.dark, 0, 0.55, 0, m, 8);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), new THREE.MeshBasicMaterial({ color: 0x40e8ff })); orb.position.y = 1.1; m.add(orb);
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.1, 3.4, 40), new THREE.MeshBasicMaterial({ color: 0x40e8ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; m.add(ring);
    m.userData.orb = orb; m.userData.ring = ring;
    d = {};
  }
  else { cyl(0.45, 0.14, mats.dark, 0, 0.07, 0, m, 14).rotation.x = 0; const led = box(0.12, 0.08, 0.12, new THREE.MeshBasicMaterial({ color: 0xff3a3a }), 0, 0.17, 0, m); m.userData.led = led; }
  scene.add(m); d = Object.assign({ kind, x, z, m, life: kind === 'turret' ? ((state.skills && state.skills.engineer_dur) ? 40 : 24) : (kind === 'mine' ? 60 : 9999), cd: 0.5, t: 0, id: NET.nextId++ }, d || {}); deployables.push(d); sfx('ui', 0.8); spark(new THREE.Vector3(x, 0.3, z), kind === 'wall' || kind === 'spikes' ? 0xffb25a : 0x40e8ff, 8, 3);
}
function buildCount(k) { let n = 0; for (const d of deployables) if (d.kind === k) n++; return n; }
function buildPlace(k) {
  camera.getWorldDirection(_pd); let t = 7; if (_pd.y < -0.01) t = Math.max(2, Math.min(14, -camera.position.y / _pd.y));
  const x = Math.max(-R + 1, Math.min(R - 1, camera.position.x + _pd.x * t)), z = Math.max(-R + 1, Math.min(R - 1, camera.position.z + _pd.z * t));
  const a = k === 'wall' ? Math.round(player.yaw / (Math.PI / 2)) * (Math.PI / 2) : 0;
  const _bn = { wall: 'Barricade', spikes: 'Spike trap', slow: 'Slow field' }[k] || k;
  if (NET.mode === 'client') { netSend({ t: 'deploy', k, x: r2(x), z: r2(z), a: +a.toFixed(2) }); say(_bn + ' requested', 1.2); return; }
  deploy(k, x, z, a); say(_bn.toUpperCase() + ({ wall: ' UP', spikes: ' SET', slow: ' ON' }[k] || ''), 1.2);
}
function updateDeployables(dt) {
  for (let i = deployables.length - 1; i >= 0; i--) {
    const d = deployables[i]; MSRC = d.kind; d.life -= dt; d.t += dt; d.cd -= dt; let kill = d.life <= 0;
    if (d.kind === 'turret') {
      let best = null, bd = 26; for (const e of enemies) { if (e.dead) continue; const dd = Math.hypot(e.root.position.x - d.x, e.root.position.z - d.z); if (dd < bd) { bd = dd; best = e; } }
      if (best) { const h = d.m.userData.head; h.rotation.y = Math.atan2(-(best.root.position.x - d.x), -(best.root.position.z - d.z)); if (d.cd <= 0) { d.cd = (state.skills && state.skills.engineer_pow) ? 0.15 : 0.3; const from = new THREE.Vector3(d.x, 0.75, d.z), to = best.root.position.clone().setY(1.2 * best.scale); tracer(from, to, 0x40e8ff); damageEnemy(best, 15 * dmgMul(), false, to); sfx('smg', 0.25); } }
    } else if (d.kind === 'mine') {
      d.m.userData.led.visible = Math.floor(d.t * 3) % 2 === 0;
      for (const e of enemies) { if (e.dead) continue; if (Math.hypot(e.root.position.x - d.x, e.root.position.z - d.z) < 2.3) { kill = true; const pos = new THREE.Vector3(d.x, 0.8, d.z); playSheet(boomSheet, pos, 3.6, 22, THREE.NormalBlending); spark(pos, 0xffa14a, 18, 8); sfx('boom', 0.7); boomLight.position.copy(pos); boomT = 0.3; for (const o of enemies) { if (o.dead) continue; const dd = Math.hypot(o.root.position.x - d.x, o.root.position.z - d.z); if (dd < 5) damageEnemy(o, ((state.skills && state.skills.trapper_pow) ? 190 : 140) * dmgMul() * (1 - dd / 8), false, o.root.position.clone().setY(1)); } break; } }
    } else if (d.kind === 'wall') {
      if (d.main) { const r = Math.max(0, d.hp / d.maxHp); d.wood.color.setHex(0x6a5a3a).lerp(_wallDark, 1 - r); d.m.position.y = -(1 - r) * 0.35; }
      if (NET.mode !== 'client') for (const e of enemies) { if (e.dead) continue; const dd = Math.hypot(e.root.position.x - d.x, e.root.position.z - d.z); if (dd < 2.4) { d.hp -= 9 * dt; if (Math.random() < dt * 4) spark(new THREE.Vector3(d.x + (Math.random() - 0.5) * 2, 1 + Math.random(), d.z), 0xd8b878, 2, 2); if (d.hp <= 0) { kill = true; const pos = new THREE.Vector3(d.x, 1, d.z); playSheet(puffSheet, pos, 2.5, 12, THREE.NormalBlending); spark(pos, 0xd8b878, 22, 7); sfx('boom', 0.5); say('BARRICADE DOWN', 1.2); break; } } }
    } else if (d.kind === 'spikes') {
      d.m.rotation.y += dt * 0.25;
      if (NET.mode !== 'client' && state.phase === 'play' && !state.over) for (const e of enemies) { if (e.dead || e.fly || (e.spkT || 0) > performance.now()) continue; if (Math.abs(e.root.position.x - d.x) < 1.6 && Math.abs(e.root.position.z - d.z) < 1.6) { e.spkT = performance.now() + 800; damageEnemy(e, 16, false, e.root.position.clone().setY(0.6), true); spark(e.root.position.clone().setY(0.4), 0xb0c0d0, 4, 3); } }
    }
    else if (d.kind === 'slow') {
      d.m.userData.ring.rotation.z += dt * 0.8; d.m.userData.orb.position.y = 1.1 + Math.sin(d.t * 3) * 0.08;
      d.m.userData.ring.material.opacity = 0.25 + Math.sin(d.t * 3) * 0.12;
      if (NET.mode !== 'client') { const now = performance.now(); for (const e of enemies) { if (e.dead || e.fly) continue; if (Math.hypot(e.root.position.x - d.x, e.root.position.z - d.z) < 3.4) { if (Math.random() < dt * 2) spark(e.root.position.clone().setY(0.5), 0x40e8ff, 1, 2); e.slowT = now + 260; } } }
    }
    if (kill) { if (d.col) { const ci = colliders.indexOf(d.col); if (ci >= 0) colliders.splice(ci, 1); } if (d.sol) { const si = solids.indexOf(d.sol); if (si >= 0) solids.splice(si, 1); } scene.remove(d.m); deployables.splice(i, 1); }
  }
  MSRC = null;
}
const BOTS = [];
function spawnBot(remote) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 0.9), new THREE.MeshStandardMaterial({ color: 0x3a4a5e, roughness: 0.4, metalness: 0.7 })); body.position.y = 0.55; g.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.4), new THREE.MeshStandardMaterial({ color: 0x2a3646, emissive: 0x40e8ff, emissiveIntensity: 0.5, roughness: 0.4 })); head.position.y = 1.05; g.add(head);
  const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 6), new THREE.MeshStandardMaterial({ color: 0x222222 })); gun.rotation.x = Math.PI / 2; gun.position.set(0, 0.85, 0.5); g.add(gun);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0x40e8ff })); eye.position.set(0, 1.05, 0.22); g.add(eye);
  const treadL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.3, 1.0), new THREE.MeshStandardMaterial({ color: 0x1c2732 })); treadL.position.set(-0.32, 0.2, 0); g.add(treadL);
  const treadR = treadL.clone(); treadR.position.x = 0.32; g.add(treadR);
  g.position.set(player.pos.x + 1.5, 0, player.pos.z + 1.5); scene.add(g);
  BOTS.push({ grp: g, head, hp: 120, maxHp: 120, fireT: 0.5, t: 0 });
  if (!remote) { sfx('ui', 0.8); spark(g.position.clone().setY(0.6), 0x40e8ff, 10, 4); }
}
function hurtBot(b, n) {
  if (b.hp <= 0) return; b.hp -= n; spark(b.grp.position.clone().setY(0.8), 0x40e8ff, 4, 3);
  if (b.hp <= 0) { const p = b.grp.position.clone().setY(0.6); playSheet(boomSheet, p, 2.4, 18, THREE.NormalBlending); spark(p, 0xffa14a, 16, 7); sfx('boom', 0.6); scene.remove(b.grp); BOTS.splice(BOTS.indexOf(b), 1); }
}
function stepBots(dt) {
  for (const b of BOTS) {
    b.t += dt; b.fireT -= dt; const p = b.grp.position;
    const dx = player.pos.x - p.x, dz = player.pos.z - p.z, d = Math.hypot(dx, dz) || 0.001;
    if (d > 3.5) { const sp = Math.min(d - 3.5, 4.5 * dt); p.x += dx / d * sp; p.z += dz / d * sp; }
    let best = null, bd = 32;
    for (const e of enemies) { if (e.dead) continue; const ed = Math.hypot(e.root.position.x - p.x, e.root.position.z - p.z); if (ed < bd) { bd = ed; best = e; } }
    if (best) {
      b.grp.rotation.y = Math.atan2(best.root.position.x - p.x, best.root.position.z - p.z);
      if (b.fireT <= 0) { b.fireT = 0.4; const from = p.clone().setY(0.85), to = best.root.position.clone().setY(1.1 * best.scale); tracer(from, to, 0x7cf2ff); damageEnemy(best, 11, false, to); sfx('smg', 0.2); }
    }
  }
}
const grenades = [];
const grenGeo = new THREE.SphereGeometry(0.11, 10, 8), grenMat = new THREE.MeshStandardMaterial({ color: 0x4a5a3a, roughness: 0.5, metalness: 0.5, emissive: 0x331100 });
function launchGrenade(from, dir) {
  const m = new THREE.Mesh(grenGeo, grenMat); m.position.copy(from); scene.add(m);
  grenades.push({ m, v: dir.clone().multiplyScalar(20).add(new THREE.Vector3(0, 3.2, 0)), life: 2.2, bounces: 0 });
  playSheet(puffSheet, from.clone(), 0.5, 10, THREE.NormalBlending);
}
function grenadeBoom(pos) {
  playSheet(boomSheet, pos.clone(), 6, 20, THREE.NormalBlending); playSheet(boomSheet, pos.clone().add(new THREE.Vector3(0.6, 0.5, 0)), 4, 22, THREE.AdditiveBlending);
  spark(pos, 0xffa14a, 28, 10); spark(pos, 0x555555, 12, 6); boomLight.position.copy(pos).add(new THREE.Vector3(0, 0.8, 0)); boomT = 0.4; sfx('boom', 1); player.shake = Math.max(player.shake, 0.45);
  const pd = player.pos.distanceTo(pos); if (pd < 4.2 && !state.down) hurt(Math.round(24 * (1 - pd / 4.2)));
  for (const e of enemies) { if (e.dead) continue; const d = e.root.position.distanceTo(pos.clone().setY(e.root.position.y)); if (d < 6.5) damageEnemy(e, W_GL.dmg * dmgMul() * (1 - d / 6.5 * 0.7), false, e.root.position.clone().setY(1.2 * e.scale), true); }
  for (const b of barrels) { if (!b.dead && b.pos.distanceTo(pos) < 5) damageBarrel(b, 120, b.pos.clone()); }
}
// ---- hornet homing rockets ----
const hornets = [];
const hornGeo = new THREE.ConeGeometry(0.09, 0.4, 8); hornGeo.rotateX(Math.PI / 2);
const hornMat = new THREE.MeshStandardMaterial({ color: 0x2a2f3a, metalness: 0.8, roughness: 0.3, emissive: 0xff9040, emissiveIntensity: 0.7 });
let HIVE_N = 0;
function launchHornet(from, dir, hive, dmg) {
  const m = new THREE.Mesh(hornGeo, hornMat); if (hive) m.scale.setScalar(2.2); m.position.copy(from); m.lookAt(from.clone().add(dir)); scene.add(m);
  const gl2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa040, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 })); gl2.scale.set(hive ? 1.6 : 0.9, hive ? 1.6 : 0.9, 1); gl2.position.z = 0.22; m.add(gl2);
  hornets.push({ m, v: dir.clone().multiplyScalar(hive ? 22 : 26), life: hive ? 6 : 3.5, trailT: 0, hive: !!hive, dmg: dmg || 0, idx: hive ? (HIVE_N++) : 0 });
  sfx('gl', 0.5);
}
function hornBoom(pos) {
  playSheet(boomSheet, pos.clone(), 3.2, 16, THREE.NormalBlending);
  spark(pos, 0xffa040, 18, 7); sfx('boom', 0.55); player.shake = Math.max(player.shake || 0, 0.18);
  const pd = player.pos.distanceTo(pos); if (pd < 2.6 && !state.down) hurt(Math.round(12 * (1 - pd / 2.6)));
  for (const e of enemies) { if (e.dead) continue; const d = e.root.position.distanceTo(pos.clone().setY(e.root.position.y)); if (d < 3.2) damageEnemy(e, 20 * dmgMul() * (1 - d / 3.2 * 0.6), false, e.root.position.clone().setY(1.2 * e.scale), true); }
}
function stepHornets(dt) {
  for (let i = hornets.length - 1; i >= 0; i--) {
    const h = hornets[i]; h.life -= dt;
    let best = null, bd = h.hive ? 90 : 26;
    if (h.hive) { const lv = enemies.filter((e) => !e.dead).sort((p, q) => p.root.position.distanceToSquared(player.pos) - q.root.position.distanceToSquared(player.pos)); if (lv.length) { const te = lv[h.idx % lv.length]; best = te.root.position.clone().setY(1.1 * te.scale); bd = 0; } }
    for (const e of enemies) { if (e.dead) continue; const tp = e.root.position.clone().setY(1.1 * e.scale); const d = tp.distanceTo(h.m.position); if (d < bd) { if (h.hive || tp.clone().sub(h.m.position).normalize().dot(h.v.clone().normalize()) > 0.25) { bd = d; best = tp; } } }
    if (best) { const cur = h.v.clone().normalize(), to = best.clone().sub(h.m.position).normalize(); const ang = cur.angleTo(to); if (ang > 1e-4) cur.lerp(to, Math.min(1, (h.hive ? 8 : 3.2) * dt / ang)).normalize(); h.v.copy(cur.multiplyScalar(h.hive ? 22 : 26)); }
    h.m.position.addScaledVector(h.v, dt);
    h.m.lookAt(h.m.position.clone().add(h.v));
    h.trailT -= dt; if (h.trailT <= 0) { h.trailT = 0.035; spark(h.m.position.clone(), 0xffa040, 1, 0.4); }
    let boom = h.life <= 0 || h.m.position.y < 0.08;
    if (!boom) for (const c of colliders) { if (h.m.position.y < c.h && h.m.position.x > c.minX && h.m.position.x < c.maxX && h.m.position.z > c.minZ && h.m.position.z < c.maxZ) { boom = true; break; } }
    if (!boom && (Math.abs(h.m.position.x) > R + 2 || Math.abs(h.m.position.z) > R + 2)) boom = true;
    if (!boom) for (const e of enemies) { if (e.dead) continue; const d2 = (e.root.position.x - h.m.position.x) ** 2 + (e.root.position.z - h.m.position.z) ** 2; if (d2 < (0.5 * e.scale + 0.35) ** 2 && h.m.position.y < 2.4 * e.scale) { damageEnemy(e, (h.dmg || WEAPONS.horn.dmg) * dmgMul() * ((state.skills && state.skills.swarm_pow) ? 1.5 : 1), false, h.m.position.clone()); state.hits++; boom = true; break; } }
    if (boom) { hornBoom(h.m.position.clone()); scene.remove(h.m); hornets.splice(i, 1); }
  }
}
// ---- breach glaive: throw and return ----
const glaives = [];
function launchGlaive(from, dir) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.06, 8, 22), new THREE.MeshStandardMaterial({ color: 0x2a1a4a, emissive: 0xc080ff, emissiveIntensity: 1.4, roughness: 0.35, metalness: 0.6 })); g.add(ring);
  const gl3 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xc080ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 })); gl3.scale.set(1.5, 1.5, 1); g.add(gl3);
  g.position.copy(from); scene.add(g);
  glaives.push({ m: g, ring, v: dir.clone().multiplyScalar(30), t: 0, ph: 'out', hit: new Set(), hitB: new Set(), life: 3 });
  sfx('bow', 0.6);
}
function stepGlaives(dt) {
  for (let i = glaives.length - 1; i >= 0; i--) {
    const gl = glaives[i]; gl.life -= dt;
    const steps = Math.max(1, Math.ceil(dt / 0.02)), sdt = dt / steps;
    let caught = false;
    for (let s = 0; s < steps && !caught; s++) {
      gl.t += sdt;
      if (gl.ph === 'out') {
        gl.m.position.addScaledVector(gl.v, sdt);
        for (const c of colliders) { if (gl.m.position.y < c.h && gl.m.position.x > c.minX && gl.m.position.x < c.maxX && gl.m.position.z > c.minZ && gl.m.position.z < c.maxZ) { gl.ph = 'back'; break; } }
        if (gl.t > 0.55 || Math.abs(gl.m.position.x) > R + 2 || Math.abs(gl.m.position.z) > R + 2) gl.ph = 'back';
      } else {
        const tp = new THREE.Vector3(player.pos.x, player.pos.y - 0.3, player.pos.z);
        const to = tp.sub(gl.m.position), d = to.length();
        if (d < 1.3 || gl.life <= 0) { caught = true; break; }
        gl.v.copy(to.normalize().multiplyScalar(34));
        gl.m.position.addScaledVector(gl.v, sdt);
      }
      const hset = gl.ph === 'out' ? gl.hit : gl.hitB;
      for (const e of enemies) {
        if (e.dead || hset.has(e)) continue;
        const dx2 = e.root.position.x - gl.m.position.x, dz2 = e.root.position.z - gl.m.position.z;
        if (dx2 * dx2 + dz2 * dz2 < (0.7 * e.scale + 0.45) ** 2 && Math.abs(gl.m.position.y - 1.1 * e.scale) < 1.7 * e.scale) {
          hset.add(e); state.hits++;
          damageEnemy(e, WEAPONS.glaive.dmg * dmgMul(), false, gl.m.position.clone(), true);
          spark(gl.m.position.clone(), 0xc080ff, 6, 4);
        }
      }
    }
    gl.ring.rotation.z += dt * 22; gl.ring.rotation.x = Math.PI / 2 + Math.sin(gl.t * 6) * 0.2;
    if (caught) { spark(gl.m.position.clone(), 0xc080ff, 8, 3); sfx('pickup', 0.4); scene.remove(gl.m); glaives.splice(i, 1); }
  }
}
// ---- nova cannon: charge-up orb ----
const novas = [];
function launchNova(c) {
  const d = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  const origin = new THREE.Vector3(); camera.getWorldPosition(origin); origin.addScaledVector(d, 0.7); origin.y -= 0.18;
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.16 + c * 0.3, 12, 10), new THREE.MeshStandardMaterial({ color: 0xff8a40, emissive: 0xff6a20, emissiveIntensity: 2.2 }));
  const gs = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff9a50, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 })); gs.scale.setScalar(1 + c * 1.6); m.add(gs);
  m.position.copy(origin); scene.add(m);
  novas.push({ m, v: d.clone().multiplyScalar(24 + c * 8), c, life: 3 });
  sfx('boom', 0.5);
}
function boomNova(pos, c) {
  const R2 = 2.5 + 2.5 * c, base = WEAPONS.nova.dmg * (1 + 1.3 * c);
  spark(pos, 0xff9a40, 24, 9); spark(pos, 0xffd080, 10, 5);
  const rr = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xff9a40, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  rr.rotation.x = -Math.PI / 2; rr.position.copy(pos); rr.position.y = 0.12; rr.scale.setScalar(1 + c); scene.add(rr); fx.push({ m: rr, v: new THREE.Vector3(), life: 0.5, grav: 0, still: true, fadeT: 0.5, s0: 1 + c });
  sfx('boom', 0.9);
  if (NET.mode !== 'client') for (const e of enemies) { if (e.dead) continue; const dx = e.root.position.x - pos.x, dz = e.root.position.z - pos.z, d = Math.hypot(dx, dz); if (d < R2 + e.scale * 0.7) { state.hits++; damageEnemy(e, base * dmgMul() * (1 - Math.min(1, d / R2) * 0.5), false, e.root.position.clone().setY(1.1 * e.scale), true); } }
}
function stepNovas(dt) {
  for (let i = novas.length - 1; i >= 0; i--) {
    const n = novas[i]; n.life -= dt;
    const steps = Math.max(1, Math.ceil(dt / 0.02)), sdt = dt / steps;
    let boom = n.life <= 0;
    for (let s = 0; s < steps && !boom; s++) {
      n.m.position.addScaledVector(n.v, sdt);
      if (n.m.position.y <= 0.1) boom = true;
      if (!boom) for (const cl of colliders) { if (n.m.position.y < cl.h && n.m.position.x > cl.minX && n.m.position.x < cl.maxX && n.m.position.z > cl.minZ && n.m.position.z < cl.maxZ) { boom = true; break; } }
      if (!boom && (Math.abs(n.m.position.x) > R + 3 || Math.abs(n.m.position.z) > R + 3)) boom = true;
      if (!boom) for (const e of enemies) { if (e.dead) continue; const dx = e.root.position.x - n.m.position.x, dz = e.root.position.z - n.m.position.z; if (dx * dx + dz * dz < (0.5 + n.c * 0.6 + e.scale * 0.7) ** 2 && Math.abs(n.m.position.y - 1.1 * e.scale) < 1.8 * e.scale) { boom = true; break; } }
    }
    n.m.rotation.x += dt * 6;
    if (boom) { boomNova(n.m.position.clone(), n.c); scene.remove(n.m); novas.splice(i, 1); }
  }
}
// ---- vortex singularity launcher ----
const vorts = [];
const vortGeo = new THREE.SphereGeometry(0.14, 12, 10);
const vortMat = new THREE.MeshStandardMaterial({ color: 0x2a1a4a, emissive: 0xc060ff, emissiveIntensity: 1.5, roughness: 0.3, metalness: 0.4 });
function launchVortex(from, dir) {
  const m = new THREE.Mesh(vortGeo, vortMat); m.position.copy(from); scene.add(m);
  const gl2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xc060ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.95 })); gl2.scale.set(1.2, 1.2, 1); m.add(gl2);
  vorts.push({ m, v: dir.clone().multiplyScalar(18).add(new THREE.Vector3(0, 1.8, 0)), life: 3, mode: 'fly', t: 0, tick: 0, ring: null });
  sfx('gl', 0.5);
}
function vortBoom(pos) {
  playSheet(boomSheet, pos.clone(), 5.5, 20, THREE.NormalBlending); playSheet(boomSheet, pos.clone().add(new THREE.Vector3(0.5, 0.5, 0)), 3.5, 24, THREE.AdditiveBlending);
  spark(pos, 0xc060ff, 30, 11); spark(pos, 0xffffff, 10, 6); boomLight.position.copy(pos).add(new THREE.Vector3(0, 0.8, 0)); boomT = 0.4; sfx('boom', 0.9); player.shake = Math.max(player.shake, 0.42);
  const pd = player.pos.distanceTo(pos); if (pd < 3.4 && !state.down) hurt(Math.round(16 * (1 - pd / 3.4)));
  for (const e of enemies) { if (e.dead) continue; const d = e.root.position.distanceTo(pos.clone().setY(e.root.position.y)); if (d < 5.5) damageEnemy(e, WEAPONS.vortex.dmg * dmgMul() * (1 - d / 5.5 * 0.5), false, e.root.position.clone().setY(1.2 * e.scale), true); }
  for (const b of barrels) { if (!b.dead && b.pos.distanceTo(pos) < 4.5) damageBarrel(b, 120, b.pos.clone()); }
}
function stepVortex(dt) {
  for (let i = vorts.length - 1; i >= 0; i--) {
    const v = vorts[i];
    if (v.mode === 'fly') {
      v.life -= dt; v.v.y -= 10 * dt; v.m.position.addScaledVector(v.v, dt); v.m.rotation.y += dt * 8;
      let stick = v.life <= 0 || v.m.position.y < 0.15;
      if (!stick) for (const c of colliders) { if (v.m.position.y < c.h && v.m.position.x > c.minX && v.m.position.x < c.maxX && v.m.position.z > c.minZ && v.m.position.z < c.maxZ) { stick = true; break; } }
      if (!stick) for (const e of enemies) { if (e.dead) continue; const d2 = (e.root.position.x - v.m.position.x) ** 2 + (e.root.position.z - v.m.position.z) ** 2; if (d2 < (0.5 * e.scale + 0.4) ** 2 && v.m.position.y < 2.4 * e.scale) { stick = true; break; } }
      if (Math.abs(v.m.position.x) > R + 2 || Math.abs(v.m.position.z) > R + 2) stick = true;
      if (stick) {
        if (v.m.position.y < 0.15) v.m.position.y = 0.15;
        v.mode = 'well'; v.t = 2.2; v.tick = 0;
        v.ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40), new THREE.MeshBasicMaterial({ color: 0xc060ff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
        v.ring.rotation.x = -Math.PI / 2; v.ring.position.copy(v.m.position); v.ring.position.y = 0.1; scene.add(v.ring);
        say('VORTEX', 1); sfx('powerup', 0.6);
      }
      continue;
    }
    v.t -= dt; v.tick -= dt; const p = v.m.position;
    v.m.rotation.y += dt * 14; v.m.scale.setScalar(1 + 0.3 * Math.abs(Math.sin(v.t * 9)));
    if (v.ring) { const k = 1 - Math.max(0, v.t) / 2.2; v.ring.scale.setScalar(1 + k * 8); v.ring.material.opacity = 0.75 * (1 - k * 0.55); v.ring.rotation.z += dt * 3; }
    for (const e of enemies) {
      if (e.dead || e.type === 'boss') continue;
      const dx = p.x - e.root.position.x, dz = p.z - e.root.position.z, d = Math.hypot(dx, dz);
      if (d > 9 || d < 0.4) continue;
      const sp = Math.min(d, 7.5 * dt * (1 - d / 12));
      e.root.position.x += dx / d * sp; e.root.position.z += dz / d * sp;
    }
    if (v.tick <= 0) { v.tick = 0.4; spark(p.clone(), 0xc060ff, 4, 3); if (NET.mode !== 'client') for (const e of enemies) { if (e.dead) continue; const dd = Math.hypot(e.root.position.x - p.x, e.root.position.z - p.z); if (dd < 6) damageEnemy(e, 4, false, e.root.position.clone().setY(1.1 * e.scale), true); } }
    if (v.t <= 0) { vortBoom(p.clone()); if (v.ring) scene.remove(v.ring); scene.remove(v.m); vorts.splice(i, 1); }
  }
}
const W_GL = WEAPONS.gl;
function stepGrenades(dt) {
  for (let i = grenades.length - 1; i >= 0; i--) {
    const g = grenades[i]; g.life -= dt; g.v.y -= 14 * dt; const p = g.m.position; p.addScaledVector(g.v, dt); g.m.rotation.x += dt * 9; let boom = g.life <= 0;
    if (p.y < 0.12) { p.y = 0.12; if (Math.abs(g.v.y) > 2) { g.v.y *= -0.4; g.v.x *= 0.7; g.v.z *= 0.7; g.bounces++; sfx('hit', 0.3); } else { g.v.y = 0; g.v.x *= 0.9; g.v.z *= 0.9; } }
    for (const c of colliders) { if (p.y < c.h && p.x > c.minX - 0.1 && p.x < c.maxX + 0.1 && p.z > c.minZ - 0.1 && p.z < c.maxZ + 0.1) { const ex = Math.min(p.x - c.minX, c.maxX - p.x), ez = Math.min(p.z - c.minZ, c.maxZ - p.z); if (ex < ez) { g.v.x *= -0.45; p.x += (p.x < (c.minX + c.maxX) / 2 ? -1 : 1) * 0.15; } else { g.v.z *= -0.45; p.z += (p.z < (c.minZ + c.maxZ) / 2 ? -1 : 1) * 0.15; } g.v.y *= 0.8; sfx('hit', 0.25); break; } }
    if (Math.abs(p.x) > R - 0.2) { g.v.x *= -0.5; p.x = Math.sign(p.x) * (R - 0.2); } if (Math.abs(p.z) > R - 0.2) { g.v.z *= -0.5; p.z = Math.sign(p.z) * (R - 0.2); }
    if (!boom) for (const e of enemies) { if (e.dead) continue; const dx = e.root.position.x - p.x, dz = e.root.position.z - p.z; if (dx * dx + dz * dz < (0.45 * e.scale + 0.3) ** 2 && p.y < 2.3 * e.scale) { boom = true; break; } }
    if (boom) { grenadeBoom(p.clone()); scene.remove(g.m); grenades.splice(i, 1); }
  }
}
const flameDir = new THREE.Vector3();
function flameTick(origin, muzzle, W) {
  flameDir.set(0, 0, -1).applyQuaternion(camera.quaternion);
  for (let k = 0; k < 2; k++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: k ? 0xffd040 : 0xff5a10, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 }));
    sp.position.copy(muzzle).addScaledVector(flameDir, 0.2); sp.scale.setScalar(0.3);
    const v = flameDir.clone().multiplyScalar(9 + Math.random() * 3); v.x += (Math.random() - 0.5) * 1.6; v.y += (Math.random() - 0.3) * 1.6; v.z += (Math.random() - 0.5) * 1.6;
    scene.add(sp); fx.push({ m: sp, v, life: 0.5, fadeT: 0.5, s0: 0.35, grav: -2 });
  }
  const range = 9.5;
  for (const e of enemies) {
    if (e.dead) continue; const c = e.root.position.clone().setY(1.1 * e.scale); const to = c.clone().sub(origin); const d = to.length(); if (d > range || d < 0.1) continue;
    if (to.normalize().dot(flameDir) < 0.86) continue;
    damageEnemy(e, W.dmg * dmgMul() * (1 - d / range * 0.4), false, c, true); if (NET.mode !== 'client') e.burn = 3; else netSend({ t: 'burn', id: e.id });
  }
  for (const b of barrels) { if (b.dead) continue; const to = b.pos.clone().sub(origin); const d = to.length(); if (d < range && to.normalize().dot(flameDir) > 0.86) damageBarrel(b, 3, b.pos.clone()); }
}
function damageEnemy(e, dmg, head, point, quiet) {
  if (e.dead) return;
  // per-weapon range falloff: direct hits past the weapon's full-damage range taper to its floor
  if (!quiet && point && dmg < 9000) { const _W = WEAPONS[state.cur]; if (_W && _W.fall) { const _d = Math.hypot(point.x - player.pos.x, point.z - player.pos.z); if (_d > _W.fall[0]) dmg *= Math.max(_W.fall[2], 1 - (_d - _W.fall[0]) / Math.max(1, _W.fall[1] - _W.fall[0]) * (1 - _W.fall[2])); } }
  if (!quiet && window.__hap) window.__hap(head ? 'head' : 'hit');
  if (e.under && dmg < 9000) return;
  if (dmg < 9000 && NET.mode !== 'client' && ((e.type === 'charger' && e.chgS === 'dazed') || (e.type === 'ravager' && e.ravS === 'land'))) dmg *= e.type === 'charger' ? 1.3 : 1.25;
  if (e.type === 'hexer' && head && dmg < 9000 && NET.mode !== 'client' && cancelHex(e)) floatText(e.root.position.clone().setY(2.4), 'HEX BROKEN', 'hx');
  if (e.type === 'bulwark' && e.plate === 0 && dmg < 9000 && NET.mode !== 'client') dmg *= 1.15;
  if (e.type === 'bomber' && dmg < 9000 && NET.mode !== 'client') e.defuse = head ? 1 : 0;
  if ((e.type === 'sentinel' || e.type === 'heavy') && dmg < 9000 && NET.mode !== 'client') e.lastHead = head ? 1 : 0;
  if (e.type === 'splitter' && dmg < 9000 && NET.mode !== 'client') e.cleanK = head ? 1 : 0;
  if (e.type === 'drone' && head && dmg < 9000 && NET.mode !== 'client' && e.shootT !== undefined && performance.now() > (e.stgAt || 0)) { e.shootT += 0.9; e.stgAt = performance.now() + 2500; floatText(e.root.position.clone().setY(e.hoverY + 1.2), 'DISRUPTED', 'sg'); }
  if (e.type === 'sentinel' && head && e.aiming && dmg < 9000 && NET.mode !== 'client') { e.aiming = false; e.lock = null; e.shootT = 2.2; floatText(e.root.position.clone().setY(2.6 * e.scale), 'AIM BROKEN', 'sg'); }
  if (head && dmg < 9000 && NET.mode !== 'client' && ((e.type === 'scout' || e.type === 'stalker') && e.sub === 'rush' || e.type === 'heavy' || e.type === 'weaver') && !(e.stunT > 0) && performance.now() > (e.stgAt || 0)) { e.stunT = e.type === 'heavy' ? 0.4 : e.type === 'weaver' ? 0.5 : 0.6; e.stgAt = performance.now() + 3000; floatText(e.root.position.clone().setY(2.4 * e.scale), 'STAGGERED', 'sg'); }
  if (e.type === 'mender' && head && dmg < 9000 && NET.mode !== 'client' && e.healT !== undefined) { e.healT += 1.5; floatText(e.root.position.clone().setY(2.4), 'HEAL DELAYED', 'hd'); }
  if (e.type === 'berserk' && dmg < 9000 && NET.mode !== 'client') { if (e.enr) dmg *= 1.2; if (head && e.meleeT !== undefined) e.meleeT = Math.max(e.meleeT, 0) + 0.45; }
  if (e.markT > 0 && dmg < 9000) dmg *= (state.skills && state.skills.ranger_bonus) ? 1.45 : 1.3;
  if (NET.mode === 'client') { e.flash = 0.12; spark(point, 0xff7a3d, head ? 9 : 5, 4); hitMarker(head); sfx(head ? 'headshot' : 'hit', 0.6); if (dmg < 9000) floatText(point, Math.round(dmg) + (head ? '!' : ''), head ? 'h' : ''); netSend({ t: 'hit', id: e.id, d: Math.round(dmg), h: head ? 1 : 0 }); return; }
  if (TH.high && dmg < 9000 && player.pos.y > 4.6 && (NET.mode === 'solo' || CURSRC === 0)) { dmg *= 1.25; }
  let _crit = false; if (dmg < 9000 && (NET.mode === 'solo' || CURSRC === 0) && Math.random() < 0.04 * (save.meta.perm.crit || 0)) { dmg *= 1.6; _crit = true; }
  if (e.shield > 0 && !(e.empSup > 0)) { e.shield -= dmg; e.shieldFlash = 0.15; spark(point, 0x66e0ff, 5, 4); if (!quiet) { hitMarker(false); sfx('shield', 0.5); } if (e.shield <= 0) { e.shield = 0; spark(e.root.position.clone().setY(1.2), 0x66e0ff, 24, 7); sfx('shieldbreak', 0.7); floatText(point, 'SHIELD DOWN', 'h'); } return; }
  if (e.plate > 0 && !(e.empSup > 0)) {
    const _ry = e.root.rotation.y, _dx = player.pos.x - e.root.position.x, _dz = player.pos.z - e.root.position.z, _dl = Math.hypot(_dx, _dz) || 1;
    const _face = (Math.sin(_ry) * _dx + Math.cos(_ry) * _dz) / _dl;
    if (_face > 0.3) {
      e.plate -= dmg; e.plateFlash = 0.2; spark(point, 0x5ad8ff, 6, 4);
      if (!quiet) { hitMarker(false); sfx('shield', 0.55); if (dmg < 9000) floatText(point, 'BLOCKED', ''); }
      if (e.plate <= 0) { e.plate = 0; if (e.plateMesh) e.plateMesh.visible = false; spark(e.root.position.clone().setY(1.2), 0x5ad8ff, 26, 8); sfx('shieldbreak', 0.8); floatText(point, 'PLATE DOWN', 'h'); if (NET.mode !== 'client') e.shootT = Math.max(e.shootT || 0, 0) + 1.2; }
      return;
    }
    if (dmg < 9000) { dmg *= 1.25; if (!quiet) floatText(point, 'BACKSTAB', 'h'); }
  }
  if (NET.mode === 'host') stat(CURSRC).d += Math.round(Math.min(dmg, Math.max(e.hp, 0)));
  e.hp -= dmg; if (e.root.userData.hbBg) { const _f = Math.max(0, Math.min(1, e.hp / e.maxHp)), _on = e.hp > 0 && _f < 0.999; e.root.userData.hbBg.visible = _on; e.root.userData.hbFg.visible = _on; e.root.userData.hbFg.scale.x = e.root.userData.hbW * _f; e.root.userData.hbFg.material.color.setHex(_f > 0.55 ? 0x6cff9a : _f > 0.25 ? 0xffd23f : 0xff5a4a); } e.flash = 0.18; e.flashHead = !!head; if (point && dmg < 9000) playSheet(puffSheet, point.clone(), head ? 0.26 : 0.19, 12, THREE.NormalBlending); e.hitK = Math.min(1, (e.hitK || 0) + Math.min(0.9, dmg / (e.type === 'boss' ? 160 : 45))); e.hitSide = Math.random() < 0.5 ? 1 : -1; { const dx = e.root.position.x - player.pos.x, dz = e.root.position.z - player.pos.z, dl = Math.hypot(dx, dz) || 1; e.hitDir = { x: dx / dl, z: dz / dl }; } if (e.anim && dmg < 9000) { e.anim.hurtSpark = 0.12; } e.flinch = e.type === 'boss' ? 0.04 : 0.18; spark(point, 0xff7a3d, head ? 9 : 5, 4); if (!quiet) { hitMarker(head); sfx(head ? 'headshot' : 'hit', 0.6); }
  if (dmg < 9000 && !quiet) floatText(point, (_crit ? 'CRIT ' : '') + Math.round(dmg) + (head ? '!' : ''), _crit || head ? 'h' : '');
  if (e.hp <= 0) {
    e.dead = true; e.deadT = 0; if (e.laser) e.laser.visible = false; if (e.blinkRing) { scene.remove(e.blinkRing); e.blinkRing = null; } if (e.blinkDisc) { scene.remove(e.blinkDisc); e.blinkDisc = null; } e.blinkT = 0; if (e.plateMesh) e.plateMesh.visible = false; if (e.type === 'bomber' && e.defuse) { floatText(e.root.position.clone().setY(2.2 * e.scale), 'DEFUSED', 'df'); dropPickup(e.root.position.clone().setY(0.5), 'coin', 15); } else if (e.type === 'bomber') bombBlast(e); if (e.lastHead && (e.type === 'sentinel' || e.type === 'heavy')) { dropPickup(e.root.position.clone().setY(0.5), e.type === 'sentinel' ? 'ammo' : 'armor'); floatText(e.root.position.clone().setY(2.6 * e.scale), e.type === 'sentinel' ? 'AMMO LOOT' : 'ARMOR LOOT', 'df'); } if (e.anim) { animPlay(e, 'Death', 0.08, 1.2); playSheet(boomSheet, e.root.position.clone().setY(1.1 * e.scale), 2.6 * e.scale, 22, THREE.AdditiveBlending); } sfx('die', 0.8); spark(e.root.position.clone().setY(1.2), 0xffa14a, e.type === 'boss' ? 50 : 18, 6); e.bar.visible = false;
    e.root.traverse((o) => { if (o.isMesh) { const k = enemyMeshes.indexOf(o); if (k >= 0) enemyMeshes.splice(k, 1); } });
    if (NET.mode === 'host') stat(CURSRC).k++; onKill(e, head); updateHud();
  }
}
// v12e277: the first run coaches three things by making the player do them, not by showing a card:
// look around, put rounds down range, then reload. Each step clears when the action actually happens,
// and it never shows again on this device. The static control card still runs first.
const COACH = { step: -1, yaw0: 0, shots0: 0, t: 0, done: false };
function coachEl() { return document.getElementById('coach'); }
function coachStart() {
  if (COACH.done) return; let seen = false; try { seen = localStorage.getItem('nb10coach') === '1'; } catch (e) {}
  if (seen) { COACH.done = true; return; }
  COACH.step = 0; COACH.yaw0 = player.yaw || 0; COACH.shots0 = state.shots || 0; COACH.t = 0;
  const el = coachEl(); if (el) { el.textContent = 'DRAG TO LOOK AROUND'; el.classList.add('on'); }
}
function coachStep(n, text) { COACH.step = n; COACH.t = 0; COACH.shots0 = state.shots || 0; const el = coachEl(); if (el && text) { el.textContent = text; el.classList.add('on'); } }
function coachEnd() { COACH.step = -1; COACH.done = true; try { localStorage.setItem('nb10coach', '1'); } catch (e) {} const el = coachEl(); if (el) el.classList.remove('on'); }
function coachTick(dt) {
  if (COACH.step < 0) return; COACH.t += dt;
  if (COACH.step === 0) { if (Math.abs((player.yaw || 0) - COACH.yaw0) > 0.22 || COACH.t > 12) coachStep(1, 'HOLD FIRE TO SHOOT'); }
  else if (COACH.step === 1) { if ((state.shots || 0) - COACH.shots0 >= 3 || COACH.t > 14) coachStep(2, 'TAP RELOAD WHEN THE MAG IS LOW'); }
  else if (COACH.step === 2) { const a = state.ammo[state.cur]; if (state.reloadT > 0 || COACH.t > 12 || (a && a.mag === 0)) { if (state.zoomed) coachEnd(); else coachStep(3, 'TAP ZOOM TO AIM IN'); } }
  else if (COACH.step === 3) { if (state.zoomed || COACH.t > 12) coachEnd(); }
}
function reload() { const a = state.ammo[state.cur], W = WEAPONS[state.cur];
  if (state.reloadT > 0 && state.reloadMax > 0 && !state.reloadDone) { const pr = 1 - state.reloadT / state.reloadMax; if (pr >= 0.55 && pr <= 0.75) { state.reloadDone = true; state.reloadT = 0; finishReload(); state.perfT = 4; state.perfects = (state.perfects || 0) + 1; toast('PERFECT RELOAD +10% damage'); sfx('coin', 0.8); } return; } if (state.reloadT > 0 || a.mag >= effMag(state.cur) || a.res <= 0) return; state.reloadT = W.reload * Math.max(0.4, 1 - 0.06 * (save.meta.perm.rld || 0)); state.reloadMax = state.reloadT; state.reloadDone = false; sfx('reload'); updateHud(); }
function finishReload() { const a = state.ammo[state.cur], W = WEAPONS[state.cur]; const take = Math.min(effMag(state.cur) - a.mag, a.res); a.mag += take; a.res -= take; updateHud(); }
function switchTo(k) { if (k === state.cur || state.switchT > 0) return; if (!state.unlocked[k]) { say(WEAPONS[k].name + ' is locked', 1.2, 'Buy it in the shop (' + WEAPONS[k].cost + ' coins)'); sfx('deny', 0.5); return; } state.reloadT = 0; setZoom(false); state.prevW = state.cur; pendingWeapon = k; state.switchT = 0.26; }
function cycleWeapon() { let n = ORDER.indexOf(state.cur); for (let k = 0; k < ORDER.length; k++) { n = (n + 1) % ORDER.length; if (state.unlocked[ORDER[n]]) { switchTo(ORDER[n]); return; } } }
function setZoom(on) {
  const W = WEAPONS[state.cur]; if (on && !W.zoom) return;
  if (state.zoomed !== on) { state.zoomed = on; sfx('zoom', 0.5); $('scope').style.display = on ? 'block' : 'none'; $('cross').style.display = on ? 'none' : 'block'; $('btnZoom').classList.toggle('on', on); }
}

// ---------- waves ----------
let spawnT = 0;
const isBossWave = (w) => w > 0 && (isRush() || (isStory() ? w % 3 === 0 : w % 5 === 0));
const GRP = { left: 0, bear: 0, gap: 0, stag: 0, n: 0, id: 0 };
// lull between squads: long enough to reload and breathe, short enough that he does not wander off.
const lullFor = (w) => Math.max(1.05, 2.4 - w * 0.075);
// v12e217: wave shapes. Composition only - same counts, same health, same types. What changes is how
// a wave arrives: all at once from one side, a slow relentless trickle with one elite, or from behind.
const SHAPE_ORDER = ['rush', 'siege', 'ambush'];
const shapeFor = (w) => (w < 5 || isBossWave(w) || isPvp()) ? null : SHAPE_ORDER[(w - 5) % 3];
const SHAPE_INFO = {
  rush: { n: 'RUSH', sub: 'all of them, one side, no pause', gmin: 4, gmax: 6, gap: 0.35, stag: 0.09 },
  siege: { n: 'SIEGE', sub: 'a trickle that never stops, and an elite', gmin: 2, gmax: 2, gap: 0.85, stag: 0.34 },
  ambush: { n: 'AMBUSH', sub: 'from behind you', gmin: 2, gmax: 3, gap: 1.2, stag: 0.12 }
};
let SHAPE = null, SHAPE_W = -1, SHAPE_BEAR = 0, SHAPE_TOTAL = 0, SHAPE_ELITE = false;   // wave 1: 2.33s, wave 10: 1.65s, wave 18+: 1.05s
const waveTotal = (w) => { if (isRush()) return 2 + Math.min(w, 8); const c = Math.min(w, 24); return isBossWave(w) ? 4 + c : 5 + c * 2; };
const MTIERS = [[500, 'Gold', '#ffd23f'], [200, 'Silver', '#d0d8e4'], [50, 'Bronze', '#d08a4a']];
function mTier(n) { for (let i = 0; i < MTIERS.length; i++) if (n >= MTIERS[i][0]) return MTIERS[i]; return null; }
let MSRC = null;
function masteryKill() { if (MSRC === 'acid') return; const k = MSRC || state.cur; if (!k || !WEAPONS[k]) return; const m = save.meta; m.wkills = m.wkills || {}; m.wtier = m.wtier || {}; const n = m.wkills[k] = (m.wkills[k] || 0) + 1; const t = mTier(n); if (t && m.wtier[k] !== t[1]) { m.wtier[k] = t[1]; toast(WEAPONS[k].name + ' mastery: ' + t[1].toUpperCase()); } if (n % 10 === 0) persist(); }
// ---- acid pools: green puddles from wave 4, hurt grounded players standing in them ----
const ACID = { pools: [], grp: new THREE.Group(), tick: 0, set(list) { while (ACID.grp.children.length) ACID.grp.remove(ACID.grp.children[0]); ACID.pools = list.map(([x, z]) => ({ x, z })); for (const p of ACID.pools) { const m = new THREE.Mesh(new THREE.CircleGeometry(2.6, 28), new THREE.MeshBasicMaterial({ color: 0x59ff3a, transparent: true, opacity: 0.45, depthWrite: false, fog: false })); m.rotation.x = -Math.PI / 2; m.position.set(p.x, 0.05, p.z); const rg = new THREE.Mesh(new THREE.RingGeometry(2.5, 2.8, 28), new THREE.MeshBasicMaterial({ color: 0xb8ff70, transparent: true, opacity: 0.8, depthWrite: false, fog: false })); rg.rotation.x = -Math.PI / 2; rg.position.set(p.x, 0.06, p.z); ACID.grp.add(m, rg); } },
  roll(w) { const n = Math.min(5, 2 + Math.floor(w / 4)), out = []; const free = (x, z) => !colliders.some((c) => c.maxX > x - 3.2 && c.minX < x + 3.2 && c.maxZ > z - 3.2 && c.minZ < z + 3.2); for (let i = 0, tries = 0; i < n && tries < 60; tries++) { const x = (Math.random() * 2 - 1) * (R - 8), z = (Math.random() * 2 - 1) * (R - 8); if (free(x, z) && Math.hypot(x - player.pos.x, z - player.pos.z) > 6 && out.every((o) => Math.hypot(o[0] - x, o[1] - z) > 7)) { out.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10]); i++; } } ACID.set(out); if (out.length) toast('ACID POOLS - stay out of the green'); },
  inP(x, z) { return ACID.pools.some((p) => Math.hypot(p.x - x, p.z - z) < 2.6); },
  upd(dt, t) { ACID.grp.visible = state.phase === 'play' && ACID.pools.length > 0; if (!ACID.grp.visible) return; ACID.grp.children.forEach((c, i) => { if (i % 2 === 0) c.material.opacity = 0.38 + Math.sin(t * 3 + i) * 0.08; });
    if (NET.mode === 'client' || state.over) return; ACID.tick -= dt; if (ACID.tick > 0) return; ACID.tick = 0.5;
    MSRC = 'acid'; for (const e of enemies.slice()) { if (e.dead || e.type === 'boss' || e.spawnT > 0) continue; if (ACID.inP(e.root.position.x, e.root.position.z)) { damageEnemy(e, 3, false, e.root.position.clone().setY(1), true); spark(e.root.position.clone().setY(0.5), 0x59ff3a, 4, 2); } } MSRC = null;
    if (state.alive && !state.down && player.pos.y < 2.0 && ACID.inP(player.pos.x, player.pos.z)) { sfx('acid'); hurt(2, new THREE.Vector3(player.pos.x, 0, player.pos.z)); }
    if (NET.mode === 'host') for (const pl of NET.players.values()) if (pl.alive && pl.pos.y < 2.0 && ACID.inP(pl.pos.x, pl.pos.z)) netTo(pl.pid, { t: 'hurt', n: 2, x: pl.pos.x, z: pl.pos.z }); } };
scene.add(ACID.grp); ACID.grp.visible = false;
const _riftCol = () => ({ frost: [0x60c8ff, 0xa8e8ff], glacier: [0x60c8ff, 0xa8e8ff], nexus: [0x58d8ff, 0x8a70ff], orbit: [0x6a8aff, 0xa0b8ff], storm: [0x7ab8ff, 0xb07aff], tide: [0x30e0b8, 0x80ffe0], relay: [0x30ffd0, 0x90ffe0], spore: [0x9aff50, 0xd0ff90] }[MAP] || [0xff4030, 0xff8a40]);
const RIFT = { pools: [], grp: new THREE.Group(), tick: 0, set(list) { while (RIFT.grp.children.length) RIFT.grp.remove(RIFT.grp.children[0]); RIFT.pools = list.map(([x, z]) => ({ x, z })); const _rc = _riftCol(); for (const p of RIFT.pools) { const m = new THREE.Mesh(new THREE.CircleGeometry(2.4, 28), new THREE.MeshBasicMaterial({ color: _rc[0], transparent: true, opacity: 0.5, depthWrite: false, fog: false })); m.rotation.x = -Math.PI / 2; m.position.set(p.x, 0.055, p.z); const rg = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.6, 28), new THREE.MeshBasicMaterial({ color: _rc[1], transparent: true, opacity: 0.85, depthWrite: false, fog: false })); rg.rotation.x = -Math.PI / 2; rg.position.set(p.x, 0.065, p.z); RIFT.grp.add(m, rg); } },
  inP(x, z) { return RIFT.pools.some((p) => Math.hypot(p.x - x, p.z - z) < 2.4); },
  upd(dt, t) { RIFT.grp.visible = state.phase === 'play' && RIFT.pools.length > 0; if (!RIFT.grp.visible) return; RIFT.grp.children.forEach((c, i) => { if (i % 2 === 0) c.material.opacity = 0.42 + Math.sin(t * 4 + i) * 0.1; });
    if (NET.mode === 'client' || state.over) return; RIFT.tick -= dt; if (RIFT.tick > 0) return; RIFT.tick = 0.5;
    if (state.alive && !state.down && player.pos.y < 2.0 && RIFT.inP(player.pos.x, player.pos.z)) { sfx('acid'); hurt(4, new THREE.Vector3(player.pos.x, 0, player.pos.z)); }
    if (NET.mode === 'host') for (const pl of NET.players.values()) if (pl.alive && pl.pos.y < 2.0 && RIFT.inP(pl.pos.x, pl.pos.z)) netTo(pl.pid, { t: 'hurt', n: 4, x: pl.pos.x, z: pl.pos.z }); } };
scene.add(RIFT.grp); RIFT.grp.visible = false;
// ---- low-gravity zones: cyan columns where gravity is a third (jump gates, dodge shockwaves) ----
const ZG = { zones: [], grp: new THREE.Group(), _k: '', set(list) { while (ZG.grp.children.length) ZG.grp.remove(ZG.grp.children[0]); ZG.zones = list.map(([x, z]) => ({ x, z })); for (const p of ZG.zones) { const cyl = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 7, 28, 1, true), new THREE.MeshBasicMaterial({ color: 0x40d8ff, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })); cyl.position.set(p.x, 3.5, p.z); const dsk = new THREE.Mesh(new THREE.CircleGeometry(3.4, 28), new THREE.MeshBasicMaterial({ color: 0x40d8ff, transparent: true, opacity: 0.25, depthWrite: false, fog: false })); dsk.rotation.x = -Math.PI / 2; dsk.position.set(p.x, 0.07, p.z); const rg = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.5, 28), new THREE.MeshBasicMaterial({ color: 0xbff4ff, transparent: true, opacity: 0.85, depthWrite: false, fog: false })); rg.rotation.x = -Math.PI / 2; rg.position.set(p.x, 0.08, p.z); ZG.grp.add(cyl, dsk, rg); } },
  roll(w) { const n = w >= 8 ? 2 : 1, out = []; const free = (x, z) => !colliders.some((c) => c.maxX > x - 3.8 && c.minX < x + 3.8 && c.maxZ > z - 3.8 && c.minZ < z + 3.8); for (let i = 0, tries = 0; i < n && tries < 60; tries++) { const x = (Math.random() * 2 - 1) * (R - 9), z = (Math.random() * 2 - 1) * (R - 9); if (free(x, z) && out.every((o) => Math.hypot(o[0] - x, o[1] - z) > 10)) { out.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10]); i++; } } ZG.set(out); },
  inZ(x, z) { return ZG.zones.some((p) => Math.hypot(p.x - x, p.z - z) < 3.4); },
  upd(t) { ZG.grp.visible = state.phase === 'play' && ZG.zones.length > 0; if (ZG.grp.visible) ZG.grp.children.forEach((c, i) => { if (i % 3 === 0) c.material.opacity = 0.13 + Math.sin(t * 2 + i) * 0.04; }); } };
scene.add(ZG.grp); ZG.grp.visible = false;
// ---- shield drone: orbiting orbs, each one absorbs a full hit (3 orbs from wave 3, refilled every 3 waves) ----
const DR = { n: 0, grp: new THREE.Group(), orbs: [], flash: 0,
  give(k) { DR.n = k; DR.build(); },
  build() { DR.orbs.forEach((o) => DR.grp.remove(o)); DR.orbs = []; for (let i = 0; i < DR.n; i++) { const o = new THREE.Group(); o.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color: 0x7ff0ff, fog: false }))); const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0x40d8ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); halo.scale.set(1.1, 1.1, 1); o.add(halo); DR.grp.add(o); DR.orbs.push(o); } },
  absorb() { if (DR.n <= 0) return false; DR.n--; DR.flash = 0.4; sfx('powerup', 0.5); say('SHIELD ORB', 0.8, DR.n + ' left'); DR.build(); if (DR.n === 0) DR.nova(); return true; },
  nova() { const p = new THREE.Vector3(player.pos.x, 0.12, player.pos.z); say('ORB NOVA', 1, 'last orb burst'); spark(p.clone().setY(0.3), 0x7ff0ff, 12, 7); const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x7ff0ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); r.rotation.x = -Math.PI / 2; r.position.copy(p); r.scale.setScalar(3); scene.add(r); fx.push({ m: r, v: new THREE.Vector3(), life: 0.5, grav: 0, still: true, fadeT: 0.5, s0: 3 }); if (NET.mode !== 'client') for (const e of enemies) { if (e.dead) continue; if (Math.hypot(e.root.position.x - p.x, e.root.position.z - p.z) < 7) damageEnemy(e, 80, false, e.root.position.clone().setY(1)); } },
  upd(dt, t) { DR.grp.visible = state.phase === 'play' && DR.n > 0; if (!DR.grp.visible) return; DR.flash = Math.max(0, DR.flash - dt); DR.orbs.forEach((o, i) => { const a = t * 1.8 + i * (Math.PI * 2 / DR.orbs.length); o.position.set(player.pos.x + Math.cos(a) * 1.1, player.pos.y - 0.2 + Math.sin(t * 2.5 + i) * 0.15, player.pos.z + Math.sin(a) * 1.1); o.rotation.y = t * 3; }); } };
scene.add(DR.grp);
function goalUi() { const g = state.goal, on = g && !isPvp(); for (const id of ['goalL', 'goalP']) { const el = document.getElementById(id); if (!el) continue; if (!on) { el.style.display = 'none'; el.classList.remove('on'); continue; } el.classList.add('on'); el.style.display = id === 'goalL' ? 'inline-block' : ''; el.innerHTML = (g.done ? I('check') : I('target')) + ' ' + g.n + ' ' + Math.min(g.v, g.t) + '/' + g.t; el.style.color = g.done ? '#7dffa0' : '#ffd27a'; } }
function goalStart(w) { state.goal = null; if (NET.mode === 'client' || isPvp()) { goalUi(); return; } const gs = [{ k: 'head', n: 'Heads', t: 4 }, { k: 'combo', n: 'Combo', t: 5 }]; const g = Object.assign({ v: 0, done: false }, gs[Math.floor(Math.random() * gs.length)]); if (g.k === 'head') g.t = 3 + Math.min(4, Math.floor(w / 3)); state.goal = g; goalUi(); }
function goalKill(head) { const g = state.goal; if (!g || g.done) return; if (g.k === 'head' && head) g.v++; else if (g.k === 'combo') g.v = Math.max(g.v, state.combo); if (g.v >= g.t) { g.done = true; state.coins += 25; state.goals = (state.goals || 0) + 1; toast('SIDE GOAL done: +25 coins'); sfx('coin', 0.9); updateHud(); } goalUi(); }
function wavePreview(w) { const p = []; if (w >= 3 && w % 4 === 3 && !isPvp()) p.push('blackout'); if (w >= 3) p.push('laser gates'); if (w >= 5) p.push('lurkers'); if (w >= 6) p.push('elites');  return p.length ? ' \u00b7 Watch for: ' + p.join(', ') : ''; }
function startWave() {
  if (isPvp()) { state.wave = 1; state.toSpawn = 0; state.bossPending = false; updateHud(); return; }
  if (NET.mode === 'solo' && state.wave === 0) coachStart();
  state.broW = false; state.wave++; const w = state.wave; const ev = evFor(w) || {}; WEV.cnt = ev.cnt || 1; WEV.hp = ev.hp || 1; WEV.spd = ev.spd || 1; WEV.name = ev.n || ''; WEV.ambush = ev.ambush || 0; if (isDaily()) { const mu = dailyCfg().mut; WEV.cnt *= mu.cnt || 1; WEV.hp *= mu.hp || 1; WEV.spd *= mu.spd || 1; } state.toSpawn = Math.round(waveTotal(w) * (diff().cnt || 1) * WEV.cnt * (1 + 0.6 * (Math.min(NET.count(), 8) - 1))); state.bossPending = isBossWave(w); state.betweenT = 0; state.waveClear = false; GRP.left = 0; GRP.gap = 0.35; GRP.stag = 0;
  const stg = isStory() ? STAGES[stageOf(w)] : null; const stageStart = isStory() && w % 3 === 1;
  if (stageStart) say(stg.n, 4, stg.story); else say(isBossWave(w) ? 'BOSS WAVE ' + w : 'WAVE ' + w + (ev.n ? ': ' + ev.n : ''), 2.4, isBossWave(w) ? bossSub(w) : (ev.sub || 'Eliminate all drones') + wavePreview(w));
  if (w === 1 && !isPvp()) setTimeout(() => { if (state.phase === 'play') toast('ARENA: ' + (TH.name || MAP).toUpperCase()); }, 4800);
  recEv('w', w, 0); sfx('wave'); updateHud(); spawnT = 0.6; state.nightW = false; state.hurtW = false; goalStart(w); if (NET.mode !== 'client') { if (w >= 4 && !isPvp()) ACID.roll(w); else ACID.set([]); if (w >= 3 && w % 3 === 0 && !isPvp()) { DR.give(3); toast('SHIELD ORBS x3: each absorbs one hit'); } if (w >= 2 && !isPvp()) { ZG.roll(w); toast('LOW GRAVITY zone: jump high, clear laser gates'); } else ZG.set([]); } if (NET.mode !== 'client' && w >= 3 && w % 4 === 3 && !isBossWave(w) && !isPvp()) { state.nightW = true; mevStart('dark', null, 75); if (NET.mode === 'host') netBroadcast({ t: 'mev', k: 'dark', len: 75 }); } netBroadcast({ t: 'wv', w, boss: isBossWave(w), ev: ev.n || '', evs: ev.sub || '', st: stageStart ? stg.n : '', ss: stageStart ? stg.story : '' });
}
// v12e215: the splitter band used to sit at q>=0.93, fully shadowed by the jammer/hexer/burrower
// bands from wave 6 on, so splitters quietly vanished as the run got harder. It now has its own band.
// ---------- contested drop: a timed powerup on the map's top platform
const CONTEST = { t: 40, live: 0, t2: 0, at: null, mesh: null };
function contestSpot() {
  if (!TH.plats || !TH.plats.length) return { x: 0, z: 0, y: 0 };
  let best = TH.plats[0];
  for (const q of TH.plats) if (q[4] > best[4]) best = q;
  return { x: best[0], z: best[1], y: best[4] };
}
function contestTick(dt) {
  if (NET.mode === 'client' || state.over || !state.alive || state.phase !== 'play') return;
  if (!CONTEST.live) {
    CONTEST.t -= dt;
    if (CONTEST.t <= 0) {
      const sp = contestSpot(); CONTEST.at = sp; CONTEST.live = 1; CONTEST.t2 = 5;
      const g = new THREE.Group(); g.position.set(sp.x, 0, sp.z);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 26, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      beam.position.y = 13; g.add(beam);
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.0, 28), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = sp.y + 0.09; g.add(ring);
      scene.add(g); CONTEST.mesh = g;
      say('CONTESTED DROP', 2.4, 'Overdrive on the high platform - get there first');
      sfx('powerup', 0.6);
    }
  } else {
    CONTEST.t2 -= dt;
    if (CONTEST.mesh) CONTEST.mesh.rotation.y += dt * 1.7;
    if (CONTEST.t2 <= 0) {
      CONTEST.live = 0; CONTEST.t = 45;
      dropPickup(new THREE.Vector3(CONTEST.at.x, 0, CONTEST.at.z), 'od', 0, 0, true, CONTEST.at.y);
      if (CONTEST.mesh) { scene.remove(CONTEST.mesh); CONTEST.mesh = null; }
      sfx('powerup', 0.8);
    }
  }
}
function pickType(w) {
  if (WEV.ambush && rnd() < 0.5) return 'stalker';
  if (NET.mode === 'solo' && w >= 3 && rnd() < 0.12) return 'drone';
  if (w >= 4 && rnd() < 0.1) return 'skimmer';
  { const q = rnd(); if (w >= 4 && q >= 0.235 && q < 0.26) return 'leech'; if (w >= 5 && q >= 0.985) return 'berserk'; if (w >= 5 && q >= 0.88 && q < 0.90) return 'berserk'; if (w >= 6 && q >= 0.86 && q < 0.90) return 'shifter'; if (w >= 5 && q >= 0.90 && q < 0.93) return 'hexer'; if (w >= 4 && q >= 0.93 && q < 0.96) return 'burrower'; if (w >= 6 && q >= 0.96 && q < 0.985) return 'jammer'; if (w >= 3 && q >= 0.26 && q < 0.275) return 'splitter'; if (w >= 5 && q < 0.07) return 'stalker'; if (w >= 6 && q >= 0.07 && q < 0.14) return 'guardian'; if (w >= 4 && q >= 0.14 && q < 0.26) return 'sentinel'; if (w >= 2 && q < 0.26 + Math.min(0.1 + w * 0.015, 0.22) * 0.8 && q >= 0.26) return 'bomber'; if (w >= 4 && q >= 0.44 && q < 0.52) return 'weaver'; if (w >= 5 && q >= 0.52 && q < 0.6) return 'bulwark'; if (w >= 4 && q >= 0.6 && q < 0.67) return 'mender'; if (w >= 5 && q >= 0.67 && q < 0.74) return 'charger'; if (w >= 5 && q >= 0.74 && q < 0.79) return 'anchor'; if (w >= 6 && q >= 0.79 && q < 0.86) return 'ravager'; }
  const r = rnd(); const heavyP = w >= 3 ? Math.min(0.12 + (w - 3) * 0.025, 0.28) : 0; const scoutP = Math.min(0.28 + w * 0.02, 0.42);
  if (r < heavyP) return 'heavy'; if (r < heavyP + scoutP) return 'scout'; return 'grunt';
}
function spawnEnemy(type, bearing, lane, pincer, grp) {
  let x, z, tries = 0;
  if (bearing !== undefined) {
    // v12e215: a group shares one bearing, so a squad walks in together from one side instead of
    // every enemy rolling its own direction. Small spread keeps them from stacking.
    const sR = (TH.R || 30) - 5; const a = bearing + (Math.random() - 0.5) * 0.75;
    x = Math.max(-sR - 2, Math.min(sR + 2, Math.cos(a) * sR)); z = Math.max(-sR - 2, Math.min(sR + 2, Math.sin(a) * sR));
    if (Math.hypot(x - player.pos.x, z - player.pos.z) < 15) { x = -x; z = -z; }
  } else {
    do { const a = Math.random() * 6.283; const sR = (TH.R || 30) - 5; x = Math.max(-sR - 2, Math.min(sR + 2, Math.cos(a) * sR)); z = Math.max(-sR - 2, Math.min(sR + 2, Math.sin(a) * sR)); tries++; } while (Math.hypot(x - player.pos.x, z - player.pos.z) < 15 && tries < 24);
  }
  { const _t = type || pickType(state.wave); if (_t === 'bulwark' && !state._bulwW) { state._bulwW = 1; say('BULWARK', 1.6, 'Front plate eats bullets - flank it or break the plate'); }
    const _e = makeEnemy(_t, x, z, state.wave);
    if (lane) { _e.lane = lane; _e.pincer = pincer || 0; _e.grp = grp || 0; }
    return _e; }
}
function killCredit(pos, boss) {
  state.hp = Math.min(state.maxHp, state.hp + state.maxHp * 0.02); const _a = state.ammo[state.cur]; if (_a) _a.res += 4;
  if (boss) { state.salvage += 5; floatText(pos.clone().setY(2.6), '+5 salvage', 'k'); } else if (Math.random() < 0.35) { state.salvage++; floatText(pos.clone().setY(1.8), '+1 salvage', 'k'); }
  updateHud();
}
const KR = { list: [] };
function killRing(e, head) { if (settings.fx === false) return; try { const big = (e.type === 'boss' ? 2.2 : e.elite ? 1.4 : 1) * (state.odT > 0 ? 1.5 : 1); const wc = { glaive: 0xc080ff, nova: 0xff8a40, vortex: 0xc060ff, horn: 0xffa040, rico: 0x7ce8ff, minigun: 0xff9a40, magnum: 0xffe060, rail: 0xff3a8a, smg: 0xa0e0ff, bow: 0x40e8ff, arc: 0xb05aff, flame: 0xff6a20 }[state.cur]; const col = head || state.odT > 0 ? 0xffd23f : (wc || 0xffffff); const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 28), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.position.copy(e.root.position); m.position.y += 0.9; m.lookAt(camera.getWorldPosition(new THREE.Vector3())); scene.add(m); KR.list.push({ m, t: 0, big }); } catch (er) {} }
function onKill(e, head) {
  window.__hap && window.__hap('kill');
  killRing(e, head);
  if (e.jline) { scene.remove(e.jline); e.jline = null; }
  if (e.mound) { scene.remove(e.mound); e.mound = null; }
  if (e.hex) { scene.remove(e.hex.m); e.hex.m.material.dispose(); e.hex = null; }
  if (e.elite && NET.mode !== 'client' && !isPvp()) { try { const ep = e.root.position.clone().setY(0.15); say('VOLATILE ELITE', 0.9, 'it blows'); spark(ep.clone().setY(1), 0xff8a2a, 22, 8); const rr = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); rr.rotation.x = -Math.PI / 2; rr.position.copy(ep); rr.scale.setScalar(2); scene.add(rr); fx.push({ m: rr, v: new THREE.Vector3(), life: 0.45, grav: 0, still: true, fadeT: 0.45, s0: 2 }); sfx('gl', 0.5); for (const o of enemies) { if (o.dead || o === e) continue; if (Math.hypot(o.root.position.x - ep.x, o.root.position.z - ep.z) < 5) damageEnemy(o, 60, false, o.root.position.clone().setY(1)); } if (Math.hypot(player.pos.x - ep.x, player.pos.z - ep.z) < 4 && state.alive) hurt(14, ep); } catch (er) {} }
  if (NET.mode === 'solo' && state.toSpawn <= 0 && !enemies.some((o) => !o.dead && o !== e)) state.slowT = Math.max(state.slowT || 0, 0.6);
  if (NET.mode !== 'client' && !isPvp()) { if (head) { state.hsRun = (state.hsRun || 0) + 1; if (state.hsRun === 3) { state.hsRun = 0; state.coins += 40; const a = state.ammo[state.cur]; if (a && WEAPONS[state.cur].mag < 900) a.mag = effMag(state.cur); say('HEAD HUNTER', 1.4, '+40 coins, mag refilled'); sfx('powerup', 0.6); updateHud(); } } else state.hsRun = 0; }
  if (head && NET.mode !== 'client' && !isPvp() && Math.random() < 0.25) { for (let i = 0; i < 3; i++) dropPickup(e.root.position, 'coin', 6); floatText(e.root.position.clone().setY(2.4), 'HEADSHOT BOUNTY', 'c'); }
  if (e.bro && !isPvp()) { state.coins += 50; say('LITTLE BRO DOWN', 1.2, '+50 coins'); }
  if (e.type === 'boss' && e.mortars) { for (const mo of e.mortars) { scene.remove(mo.ring); mo.ring.material.dispose(); } e.mortars = null; }
  if (e.type === 'boss' && NET.mode !== 'client' && !isPvp()) { state.hp = Math.min(state.maxHp, state.hp + 40); const bp = e.root.position; dropPickup(bp, 'orb'); for (let i = 0; i < 6; i++) dropPickup(bp, 'coin', 20); spark(bp.clone().setY(1), 0xffd23f, 40, 9); toast('BOSS DOWN: +40 health, shield orb, coin shower'); }
  if (e.type === 'boss') { ACHX.boss = 1; state.bossKills = (state.bossKills || 0) + 1; }
  if (e.type === 'stalker') { save.meta.stalkK = (save.meta.stalkK || 0) + 1; }
  if (e.type === 'splitter' && NET.mode !== 'client' && !state.over) { const px = e.root.position.x, pz = e.root.position.z; if (e.cleanK) floatText(e.root.position.clone().setY(2.4), 'CLEAN KILL', 'df'); for (let k = 0; k < (e.cleanK ? 1 : 2); k++) { try { const m = makeEnemy('scout', Math.max(-27, Math.min(27, px + (k ? 1.3 : -1.3))), pz, state.wave); if (m && m.root) { m.root.scale.multiplyScalar(0.8); } } catch (er) {} } floatText(e.root.position.clone().setY(2.2), 'SPLIT!', 'k'); }
  try { const _loc = NET.mode === 'solo' || CURSRC === 0, _km = { n: _loc ? 'You' : ((NET.players.get(CURSRC) || {}).name || 'Ally'), w: _loc ? state.cur : '', h: head ? 1 : 0, t: e.type, b: e.type === 'boss' ? 1 : 0 }; if (window.__kfShow) window.__kfShow(_km); if (NET.mode === 'host') netBroadcast(Object.assign({ t: 'kf' }, _km, { n: _loc ? (NET.name || 'Host') : _km.n })); } catch (_e) {}
  killPulse(head); state.kills++; if (state.harvT > 0 && state.alive && !state.down) { state.hp = Math.min(state.maxHp, state.hp + ((state.skills && state.skills.reaper_heal) ? 20 : 12)); spark(new THREE.Vector3(player.pos.x, 1.4, player.pos.z), 0xe04060, 6, 3); updateHud(); } state.combo++; state.comboT = 4; state.bestCombo = Math.max(state.bestCombo, state.combo); if (head) state.headshots++; goalKill(head); masteryKill(); if (NET.mode !== 'client') { hitMarker(head, true); sfx('killding', 0.5); }
  if (!isPvp() && !isTeams()) { if (NET.mode === 'host' && CURSRC) netTo(CURSRC, { t: 'killcred', b: e.type === 'boss' ? 1 : 0, x: r2(e.root.position.x), z: r2(e.root.position.z) }); else killCredit(e.root.position, e.type === 'boss'); }
  deathBurst(e); recEv('k', e.root.position.x * 10, e.root.position.z * 10); const pts = Math.round(e.T.score * (e.elite ? 3 : 1) * (e.bigBro ? 3 : 1) * (head ? 1.5 : 1) * comboMult()); if (e.lurker) state.lurkers = (state.lurkers || 0) + 1; if (e.elite) { state.elites = (state.elites || 0) + 1; floatText(e.root.position.clone().setY(2.8 * e.scale), 'ELITE x3', 'k'); } if (e.bigBro) floatText(e.root.position.clone().setY(3.6 * e.scale), 'BIG BRO x3', 'k'); state.score += pts;
  floatText(e.root.position.clone().setY(2.2 * e.scale), '+' + pts + (comboMult() > 1 ? ' x' + comboMult() : ''), head ? 'h' : 'k'); if (state.combo > 1 && state.combo % 3 === 0) sfx('combo');
  if (state.alive && !state.down && !isPvp() && state.hp > 0 && state.hp < state.maxHp * 0.3) { const _h = Math.min(4, state.maxHp - state.hp); state.hp += _h; floatText(player.pos.clone().setY(1.9), '+' + Math.round(_h) + ' ADRENALINE', 'k'); }
  if (state.abT > 0 && !isPvp() && !(state.jamT > 0)) state.abT = Math.max(0, state.abT - 1 - (state.odT > 0 ? 1 : 0));
  if (state.odT > 0 && state.alive && !isPvp()) { state.hp = Math.min(state.maxHp, state.hp + 3); }
  { const SK = { 3: ['TRIPLE', 0, 'ui'], 7: ['RAMPAGE', 0, 'powerup'], 20: ['UNSTOPPABLE', 30, 'wave'], 30: ['GODLIKE', 60, 'boss'], 40: ['LEGEND', 100, 'boss'] }[state.combo]; if (SK && !isPvp()) { let _bn = ''; if (SK[1]) { state.coins += SK[1]; } if (state.combo === 7 && state.armor < 100) { state.armor = Math.min(100, state.armor + 20); _bn = '+20 armor'; } if (state.combo === 20) { state.hp = Math.min(state.maxHp || 100, state.hp + 25); _bn = (SK[1] ? '+' + SK[1] + ' coins, ' : '') + '+25 health'; } if (state.combo === 30) { state.armor = 100; state.hp = Math.min(state.maxHp || 100, state.hp + 40); _bn = '+60 coins, full armor, +40 health'; } if (state.combo === 40) { state.armor = 100; state.hp = state.maxHp || 100; _bn = '+100 coins, full health and armor'; } if (settings.fx !== false && state.combo >= 7) { const _pp = player.pos.clone(); _pp.y -= 1.2; spark(_pp, state.combo >= 30 ? 0xffe060 : 0xffa040, 18, 7); } updateHud(); say(SK[0], 1.2, _bn || (SK[1] ? '+' + SK[1] + ' coins' : 'x' + state.combo + ' streak')); sfx(SK[2], 0.6); } }
  if (state.combo === 5) { state.hp = Math.min(state.maxHp, state.hp + 25); say('STREAK x5', 1.4, '+25 health'); sfx('powerup', 0.6); }
  else if (state.combo === 25 && !isPvp()) { state.armor = Math.min(state.maxArmor || 100, (state.armor || 0) + 50); say('IRON WILL', 1.6, '+50 armor'); sfx('powerup', 0.7); }
  else if (state.combo === 10) { ORDER.forEach((k) => { if (state.unlocked[k]) { state.ammo[k].res += Math.ceil(WEAPONS[k].res * 0.3); } }); say('STREAK x10', 1.4, '+ammo'); sfx('powerup', 0.7); }
  else if (state.combo === 12) callDrone();
  else if (state.combo === 15) { say('STREAK x15', 1.6, 'AIRSTRIKE'); sfx('boss', 0.6); enemies.forEach((o, i) => { if (o.dead || o === e) return; const sx = o.root.position.x, sz = o.root.position.z; setTimeout(() => { if (state.over) return; mevBlast({ x: sx, z: sz }); }, 300 + i * 150); }); }
  dropLoot(e); if (e.type === 'boss') { say('BOSS DEFEATED', 2.6, 'Big coin drop'); sfx('win', 0.8); if (NET.mode === 'solo') { state.slowT = 1.3; player.shake = Math.max(player.shake, 0.5); } }
}
// ---- support drone: killstreak reward at combo 12, hovers by the player and shoots the nearest enemy for 25s ----
const DRONE = { g: null, t: 0, fireT: 0 };
function callDrone() {
  if (NET.mode === 'client' || isPvp()) { state.coins += 40; say('STREAK x12', 1.4, '+40 coins'); sfx('powerup', 0.6); updateHud(); return; }
  if (!DRONE.g) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshStandardMaterial({ color: 0x2a3a4a, emissive: 0x40c8ff, emissiveIntensity: 0.9, flatShading: true })));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.03, 6, 18), new THREE.MeshBasicMaterial({ color: 0x40c8ff })); ring.rotation.x = Math.PI / 2; g.add(ring);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x40c8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7 })); gl.scale.set(0.9, 0.9, 1); g.add(gl);
    g.visible = false; scene.add(g); DRONE.g = g;
  }
  DRONE.g.position.set(player.pos.x + 1.1, 2.6, player.pos.z + 1.1); DRONE.g.visible = true; DRONE.t = 25; DRONE.fireT = 0.4;
  say('STREAK x12', 1.6, 'SUPPORT DRONE'); sfx('powerup', 0.8);
}
function droneTick(dt) {
  if (!DRONE.g || !DRONE.g.visible) return;
  DRONE.t -= dt;
  if (DRONE.t <= 0 || state.over || NET.mode === 'client') { DRONE.g.visible = false; DRONE.t = 0; return; }
  const bob = Math.sin(performance.now() / 300) * 0.15;
  DRONE.g.position.lerp(new THREE.Vector3(player.pos.x + 1.1, 2.6 + bob, player.pos.z + 1.1), Math.min(1, dt * 5));
  DRONE.g.rotation.y += dt * 4;
  DRONE.fireT -= dt;
  if (DRONE.fireT <= 0) {
    let best = null, bd = 900;
    for (const e of enemies) { if (e.dead) continue; const d2 = (e.root.position.x - player.pos.x) ** 2 + (e.root.position.z - player.pos.z) ** 2; if (d2 < bd) { bd = d2; best = e; } }
    if (best) {
      DRONE.fireT = 0.75;
      const to = best.root.position.clone().setY(1.2 * best.scale);
      tracer(DRONE.g.position.clone(), to, 0x40c8ff); sfx('smg', 0.25);
      damageEnemy(best, 16 * dmgMul(), false, to);
    } else DRONE.fireT = 0.2;
  }
}
function shareText() {
  const mins = Math.floor(state.time / 60), secs = Math.floor(state.time % 60);
  const res = state.over && state.wave >= maxWave() && !isEndless() ? 'cleared all ' + maxWave() + ' waves' : 'reached wave ' + state.wave;
  return 'Neon Breach 10 - I ' + res + ' on ' + MAP + ' (' + gameMode() + ', ' + settings.diff + ') with score ' + state.score + ', ' + state.kills + ' kills, best combo ' + state.bestCombo + ', in ' + mins + ':' + String(secs).padStart(2, '0') + '. Play: ' + location.origin + location.pathname;
}
function showMenu(title, text, btn, fresh) {
  { const _mp = document.getElementById('mutPill'); if (_mp) _mp.style.display = 'none'; const _mi = document.getElementById('musInd'); if (_mi) _mi.classList.remove('on', 'boss'); } $('mp').style.display = (fresh && NET.mode === 'solo') ? 'block' : 'none'; $('mTitle').textContent = title; $('play').style.display = ''; $('mText').innerHTML = text; $('mText').classList.toggle('res', !!state.over); $('play').innerHTML = I('play') + '<span class="t"> ' + ((NET.mode !== 'solo' && state.over) ? (NET.mode === 'host' ? 'REMATCH' : 'WAITING FOR HOST') : btn) + '</span>';
  // v12e214: the home-menu button that mirrors #play kept its old label on desktop, so the paused
  // overlay said PLAY on one viewport and RESUME on the other. Keep the mirror in step here.
  { const _np = document.getElementById('nbhPlay'); if (_np && btn) _np.textContent = String(btn).toUpperCase(); } $('shareBtn').style.display = state.over ? '' : 'none'; $('watchBtn').style.display = (state.over && save.meta.replay) ? '' : 'none'; $('copyRpBtn').style.display = (state.over && save.meta.replay) ? '' : 'none'; $('loadRpBtn').style.display = (!state.over) ? '' : 'none'; $('bestBtn').style.display = (save.meta.bestGhost && save.meta.bestGhost[MAP + '|' + gameMode()]) ? '' : 'none'; $('diffRow').style.display = fresh ? 'block' : 'none';
  $('abBtn').style.display = 'none'; $('revP').style.display = 'none'; $('revBtn').style.display = 'none';
  renderMeta(); $('mStats').textContent = 'HIGH ' + save.hi + ' · WAVE ' + save.bestWave + ' · KILLS ' + save.kills + ' · GAMES ' + save.games + ' · WINS ' + save.wins;
  document.querySelectorAll('#diffRow .chip').forEach((b) => b.classList.toggle('on', b.dataset.d === settings.diff)); $('mapRow').style.display = (fresh && NET.mode === 'solo') ? 'block' : 'none'; $('menu').style.display = 'grid';
}
function endGame(win) {
  if (state.over) return; if (NET.mode === 'host') netBroadcast({ t: 'over', win, w: state.wave, sc: state.score, rows: sbRows() }); if (window.__nbBoardRows) { const _br = sbRows(); if (NET.mode === 'solo') _br[0][0] = ($('nick') && $('nick').value.trim()) || 'You'; window.__nbBoardRows(_br, state.wave, isPvp()); } state.over = true; state.alive = false; state.phase = 'over'; setZoom(false); if (document.exitPointerLock) document.exitPointerLock(); tc.fire = false; mouseDown = false; setMusic(false); sfx(win ? 'win' : 'lose');
  const _pHi = save.hi, _pW = save.bestWave, _pC = save.bestCombo || 0; const newHi = state.score > save.hi; save.hi = Math.max(save.hi, state.score); save.bestWave = Math.max(save.bestWave, win ? MAX_WAVE : state.wave); save.kills += state.kills; save.games++; if (win) { save.wins++; save.meta.ws = (save.meta.ws || 0) + 1; } else save.meta.ws = 0; save.bestCombo = Math.max(save.bestCombo, state.bestCombo); if (win) { ACHX.win = 1; if (settings.diff === 'nightmare') ACHX.nm = 1; if (isDaily()) ACHX.daily = 1; if (isRush()) ACHX.rush = 1; } checkAch(); const _pbL = []; if (state.score > _pHi) _pbL.push('Best score <b>' + state.score + '</b>' + (_pHi ? ' (was ' + _pHi + ')' : '')); { const _w = win ? MAX_WAVE : state.wave; if (_w > _pW) _pbL.push('Best wave <b>' + _w + '</b>' + (_pW ? ' (was ' + _pW + ')' : '')); } if (state.bestCombo > _pC) _pbL.push('Best combo <b>' + state.bestCombo + '</b>' + (_pC ? ' (was ' + _pC + ')' : '')); const _pb = _pbL.length ? '<br><span style="display:inline-block;margin:6px 0;padding:4px 10px;border-radius:10px;background:#ffd27a22;border:1px solid #ffd27a;color:#ffd27a">\u2605 NEW PERSONAL BEST: ' + _pbL.join(' &middot; ') + '</span>' : ''; const _cores = awardCores(win, state.wave, state.score); const _chC = chProgress(); let _dNote = ''; if (isDaily() && NET.mode !== 'client') { const dk = dayKey(), dm = save.meta.daily || (save.meta.daily = { hist: [], streak: 0, lastWinDay: '' }); const wv = win ? maxWave() : state.wave; const prev = dm.hist.find((r) => r.day === dk); if (prev) { prev.score = Math.max(prev.score, state.score); prev.wave = Math.max(prev.wave, wv); prev.win = prev.win || win; } else dm.hist.unshift({ day: dk, wave: wv, score: state.score, win }); dm.hist.sort((a, b) => (a.day < b.day ? 1 : -1)); dm.hist = dm.hist.slice(0, 7); if (win && dm.lastWinDay !== dk) { const yk = new Date(Date.now() - 864e5).toISOString().slice(0, 10); dm.streak = dm.lastWinDay === yk ? dm.streak + 1 : 1; dm.lastWinDay = dk; const sb = 10 * dm.streak; save.meta.cores += sb; _dNote = '<br>Daily streak <b>' + dm.streak + ' day' + (dm.streak > 1 ? 's' : '') + '</b> (+' + sb + ' bonus cores)'; } persist(); }
  let _ghostNote = ''; if (GHOST) { _ghostNote = '<br>Ghost race: the ghost reached wave <b>' + GHOST.R.wave + '</b> with <b>' + GHOST.R.score + '</b> pts.'; clearGhost(); }
  let _bestNote = ''; if (REC) { save.meta.replay = { v: 1, map: REC.map, mode: REC.mode, diff: REC.diff, cls: REC.cls, score: state.score, kills: state.kills, wave: state.wave, time: Math.round(state.time), s: REC.s, e: REC.e }; const _bk = REC.map + '|' + REC.mode; save.meta.bestGhost = save.meta.bestGhost || {}; const _old = save.meta.bestGhost[_bk]; if (REC.s.length >= 4 && (!_old || state.wave > _old.gh.wave || (state.wave === _old.gh.wave && state.score > _old.gh.score))) { save.meta.bestGhost[_bk] = { ts: Date.now(), gh: Object.assign({}, save.meta.replay, { s: REC.s.slice(0, 3000), e: REC.e.slice(0, 400) }) }; const _ks = Object.keys(save.meta.bestGhost); if (_ks.length > 8) { _ks.sort((a, b) => save.meta.bestGhost[a].ts - save.meta.bestGhost[b].ts); delete save.meta.bestGhost[_ks[0]]; } _bestNote = '<br>New best run for ' + REC.map + ' (' + REC.mode + ') - race it from the menu!'; } REC = null; persist(); }
  const acc = state.shots ? Math.round(state.hits / state.shots * 100) : 0, mins = Math.floor(state.time / 60), secs = Math.floor(state.time % 60);
  showMenu(win ? (isStory() ? 'CAMPAIGN COMPLETE' : isDefense() ? 'BASE HELD' : 'VICTORY') : (isDefense() && state.coreHp <= 0 ? 'CORE DESTROYED' : 'YOU FELL'), (win ? (isStory() ? 'The breach is closed. All five stages cleared.<br>' : 'All ' + maxWave() + ' waves cleared.<br>') : 'Reached wave <b>' + state.wave + '</b>.<br>') + 'Score <b>' + state.score + '</b>' + (newHi ? ' (new high score!)' : '') + ' &middot; Kills <b>' + state.kills + '</b> &middot; Headshots <b>' + state.headshots + '</b><br>Accuracy <b>' + acc + '%</b> &middot; Best combo <b>' + state.bestCombo + '</b> &middot; Time <b>' + mins + ':' + String(secs).padStart(2, '0') + '</b> &middot; ' + settings.diff.toUpperCase() + (isEndless() ? ' &middot; ENDLESS' : '') + ((state.dodges || 0) + (state.elites || 0) + (state.drops || 0) + (state.lurkers || 0) + (state.flawless || 0) + (state.goals || 0) + (state.perfects || 0) ? '<br>Gate dodges <b>' + (state.dodges || 0) + '</b> &middot; Elites <b>' + (state.elites || 0) + '</b> &middot; Supply drops <b>' + (state.drops || 0) + '</b>' + (state.lurkers ? ' &middot; Lurkers <b>' + state.lurkers + '</b>' : '') + (state.flawless ? ' &middot; Flawless waves <b>' + state.flawless + '</b>' : '') + (state.goals ? ' &middot; Side goals <b>' + state.goals + '</b>' : '') + (state.perfects ? ' &middot; Perfect reloads <b>' + state.perfects + '</b>' : '') : '') + '<br>Arena <b>' + TH.name + '</b> &middot; Class <b>' + ((CLS[state.cls] || {}).n || '') + '</b>' + (state.odN ? ' &middot; Overdrives <b>' + state.odN + '</b>' : '') + '<br><b>+' + _cores + ' cores</b>' + (_chC ? ' (includes <b>+' + _chC + '</b> from daily challenges)' : '') + _dNote + (state._rk || '') + _ghostNote + _bestNote + _pb + (NET.mode === 'host' ? sbTable(sbRows()) : ''), 'PLAY AGAIN', true);
}
function pauseGame() { if (NET.mode !== 'solo') return; if (state.phase !== 'play' || !state.alive) return; state.alive = false; state.phase = 'paused'; setZoom(false); tc.fire = false; mouseDown = false; if (document.exitPointerLock) document.exitPointerLock(); showMenu('PAUSED', 'Settings apply right away. Difficulty applies to the next run.', 'RESUME', false); }
function resetGame(noWave) {
  NET.emap.clear(); for (const o of NET.bmap.values()) scene.remove(o.m); NET.bmap.clear();
  enemies.splice(0).forEach((e) => { scene.remove(e.root); if (e.laser) scene.remove(e.laser); if (e.blinkRing) scene.remove(e.blinkRing); if (e.blinkDisc) scene.remove(e.blinkDisc); }); enemyMeshes.length = 0; bolts.splice(0).forEach((b) => scene.remove(b.m)); pickups.splice(0).forEach((p) => scene.remove(p.m)); BOTS.splice(0).forEach((b) => scene.remove(b.grp));
  for (const b of barrels) { if (b.dead) { b.dead = false; b.hp = 30; scene.add(b.grp); solids.push(b.mesh); b.mesh.userData.barrel = b; } }
  Object.assign(state, { magT: 0, surgeT: 0, clearVacT: 0, heat: 0, heatLock: 0, perfT: 0, perfects: 0, reloadMax: 0, hp: 100, maxHp: 100, armor: 0, coins: 0, score: 0, wave: 0, cur: 'rifle', kills: 0, dodges: 0, elites: 0, lurkers: 0, flawless: 0, goal: null, goals: 0, hurtW: false, drops: 0, over: false, fireT: 0, reloadT: 0, switchT: 0, combo: 0, comboT: 0, bestCombo: 0, dmgLvl: 0, hpLvl: 0, rateLvl: 0, time: 0, shots: 0, hits: 0, headshots: 0, bossPending: false, toSpawn: 0, waveClear: false, betweenT: 0, unlocked: { pistol: true, rifle: true, smg: false, shotgun: false, sniper: false, gl: false, flame: false }, skills: {}, rageT: 0, hasteT: 0 });
  ACID.set([]); ZG.set([]); RIFT.set([]); DR.n = 0; DR.build(); state.coreMax = 600; state.coreHp = 600; state.slowT = 0; state._stalkW = 0; buildCore(); state.salvage = 0; state.mods = {};
  { const cl = CLS[settings.cls] || CLS.assault, P = save.meta.perm; state.cls = CLS[settings.cls] ? settings.cls : 'assault'; state.maxHp = 100 + 10 * P.hp + cl.hp; if (isDaily() && dailyCfg().mut.php) state.maxHp = Math.max(20, Math.round(state.maxHp * dailyCfg().mut.php)); state.hp = state.maxHp; state.armor = (cl.armor || 0) + 12 * (P.arm || 0); if (cl.sniper) state.unlocked.sniper = true; (cl.kit || []).forEach((k) => { state.unlocked[k] = true; }); state.cloakT = 0; state.harvT = 0; state.abT = 0; state.drT = 0; state.revT = 0; STATS.clear(); _rs = dailyCfg().seed; }
  state.down = false; state.waveBreak = false; refillAmmo(); player.pos.set(spawnX(), 1.7, spawnZ(NET.pid || 0)); player.yaw = 0; player.pitch = 0; player.vel.set(0, 0, 0); clearGhost(); showWeapon(); $('bossbar').style.display = 'none'; updateHud(); if (NET.mode !== 'client') recStart(); if (!noWave && window.__pendingGhost && NET.mode !== 'client') { const _GR = window.__pendingGhost; window.__pendingGhost = null; if (startGhost(_GR)) { say('GHOST RACE', 2.6, 'Beat wave ' + _GR.wave + ' \u00b7 ' + _GR.score + ' pts'); if (_GR.map !== MAP || _GR.mode !== gameMode()) toast('Ghost was recorded on ' + _GR.map + ' (' + _GR.mode + ', ' + _GR.diff + ')'); } } if (!noWave) startWave();
}
function waveLogic(dt) {
  contestTick(dt);
  if (isPvp()) return;
  const living = enemies.filter((e) => !e.dead).length; const cap = Math.min(5 + state.wave, 11) + 4 * (Math.min(NET.count(), 8) - 1);
  if (state.toSpawn > 0 || state.bossPending) {
    if (state.bossPending) {
      spawnT -= dt;
      if (spawnT <= 0) { for (let bi = 0, bn = isRush() ? 1 + Math.floor((state.wave - 1) / 3) : 1; bi < bn; bi++) spawnEnemy('boss'); state.bossPending = false; sfx('boss'); spawnT = 1.5; }
    } else if (living < cap) {
      // v12e215: enemies arrive in squads of two to four from one bearing, then a lull. The lull is
      // what makes a wave read as pressure and relief instead of a queue at the spawn point.
      if (GRP.left > 0) {
        GRP.stag -= dt;
        if (GRP.stag <= 0) {
          { const gi = GRP.n - GRP.left; const lane = (gi % 2 ? 1 : -1) * (1.2 + Math.floor(gi / 2) * 1.1); const pincer = gi < 2 ? (gi ? 1 : -1) : 0; const _se = spawnEnemy(null, GRP.bear, lane, pincer, GRP.id);
            // v12e217: a siege wave puts one elite in its back half. Same type, same health; it just blows when it dies.
            if (SHAPE === 'siege' && !SHAPE_ELITE && _se && !_se.dead && state.toSpawn <= Math.max(1, Math.round(SHAPE_TOTAL * 0.45))) { SHAPE_ELITE = true; _se.elite = 1; say('ELITE', 1.4, 'it blows when it dies'); } }
          state.toSpawn--; GRP.left--;
          GRP.stag = (SHAPE ? SHAPE_INFO[SHAPE].stag : 0.16) + Math.random() * 0.08;
          if (GRP.left === 0) GRP.gap = lullFor(state.wave) * (SHAPE ? SHAPE_INFO[SHAPE].gap : 1);
        }
      } else {
        GRP.gap -= dt;
        if (GRP.gap <= 0) {
          const room = Math.min(cap - living, state.toSpawn);
          if (room > 0) {
            // v12e217: pick this wave's shape once, then let it steer squad size, bearing and pacing.
            if (SHAPE_W !== state.wave) { SHAPE_W = state.wave; SHAPE = shapeFor(state.wave); SHAPE_TOTAL = state.toSpawn; SHAPE_ELITE = false; if (SHAPE) { SHAPE_BEAR = Math.random() * 6.283; const _si = SHAPE_INFO[SHAPE]; setTimeout(() => { if (state.phase === 'play' && state.wave === SHAPE_W) toast(_si.n + ': ' + _si.sub); }, 1400); } }
            const _si = SHAPE ? SHAPE_INFO[SHAPE] : null;
            const _gn = _si ? (_si.gmin + Math.floor(Math.random() * (_si.gmax - _si.gmin + 1))) : (2 + Math.floor(Math.random() * 3));
            GRP.left = Math.min(room, _gn); GRP.n = GRP.left; GRP.id = (GRP.id || 0) + 1;
            GRP.bear = SHAPE === 'rush' ? SHAPE_BEAR : SHAPE === 'ambush' ? (1.5708 - player.yaw + (Math.random() - 0.5) * 0.7) : Math.random() * 6.283;
            GRP.stag = 0;
          }
        }
      }
    }
  } else if (living === 0 && !state.waveClear && !state.over) {
    state.waveClear = true; const _fl = !state.hurtW && !isPvp(); if (_fl && state.wave > 0) { state.odCd = 0; state.combo += 5; state.comboT = Math.max(state.comboT, 4); toast('FLAWLESS: Overdrive recharged, +5 combo'); } const bonus = Math.round((30 + state.wave * 10) * (state.nightW ? 1.25 : 1) * (_fl ? 1.5 : 1)); state.nightW = false; if (_fl) { state.flawless = (state.flawless || 0) + 1; sfx('coin', 0.9); } state.coins += bonus; state.score += state.wave * 200; save.bestWave = Math.max(save.bestWave, state.wave); persist();
    const _hb = (!isPvp() && state.alive && !state.down && state.hp < state.maxHp) ? Math.min(8, state.maxHp - state.hp) : 0; if (_hb > 0) { state.hp += _hb; updateHud(); }
    say(_fl ? 'FLAWLESS' : 'WAVE CLEARED', 2, '+' + bonus + ' coins' + (_hb > 0 ? ', +' + Math.round(_hb) + ' health' : '') + (_fl ? ' (no damage taken, +50%)' : '')); sfx('wave', 0.6); sfx('sting', 0.7); state.betweenT = 2.4; netBroadcast({ t: 'bonus', b: bonus });
    if (NET.mode !== 'client' && !isPvp()) { const _o = { x: player.pos.x, z: player.pos.z }; dropPickup({ x: _o.x + 2, z: _o.z }, 'health', 0, 0, true); dropPickup({ x: _o.x - 2, z: _o.z }, 'ammo', 0, 0, true); if (Math.random() < 0.45) dropPickup({ x: _o.x, z: _o.z + 2.5 }, ['nuke', 'magnet', 'surge', 'orb', 'armor', 'emp', 'od', 'ct'][Math.floor(Math.random() * 8)], 0, 0, true); state.clearVacT = 3; }
  }
  if (state.waveClear && state.betweenT > 0) { state.betweenT -= dt; if (state.betweenT <= 0) { state.betweenT = 0; if (state.wave >= maxWave()) endGame(true); else if (NET.mode === 'host') hostBreak(); else openShop(); } }
}
// ---- weapon dock: scrollable strip of owned weapons, one tap to equip ----
let _dockSig = '';
function dockScroll() {
  const el = $('wl'); if (!el) return; const on = el.querySelector('span.on'); if (!on) return;
  const target = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
  if (el.scrollTo) el.scrollTo({ left: Math.max(0, target), behavior: 'smooth' }); else el.scrollLeft = Math.max(0, target);
}
function renderDock() {
  const el = $('wl'); if (!el) return;
  const keys = ORDER.filter((k) => state.unlocked[k] || k === 'pistol');
  const sig = state.cur + '|' + keys.join(',');
  if (sig === _dockSig) return;
  _dockSig = sig;
  el.innerHTML = keys.map((k) => {
    const on = k === state.cur, wc = WCOL[k], i = ORDER.indexOf(k);
    const dg = i < 12 ? (i === 9 ? '0' : i === 10 ? '-' : i === 11 ? '=' : String(i + 1)) : '';
    return `<span data-k="${k}" class="${on ? 'on' : ''}"${on && wc ? ` style="border-color:${wc};box-shadow:0 0 12px ${wc}66"` : ''}>${dg ? `<kbd>${dg}</kbd>` : ''}${I(WICON[k])}<small class="t">${SHORT[k]}</small></span>`;
  }).join('');
  dockScroll();
}
{ const _wl = $('wl'); let _wx = 0, _wy = 0, _wMoved = false;
  const equip = (sp) => { if (!sp || !state.alive) return; switchTo(sp.dataset.k); updateHud(); };
  _wl.addEventListener('touchstart', (e) => { _wx = e.touches[0].clientX; _wy = e.touches[0].clientY; _wMoved = false; e.stopPropagation(); }, { passive: true });
  _wl.addEventListener('touchmove', (e) => { if (Math.abs(e.touches[0].clientX - _wx) > 8 || Math.abs(e.touches[0].clientY - _wy) > 8) _wMoved = true; e.stopPropagation(); }, { passive: true });
  _wl.addEventListener('touchcancel', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === tc.joyId) { tc.joyId = null; tc.mx = 0; tc.mz = 0; resetJoy(); }
    if (t.identifier === tc.lookId) tc.lookId = null;
  }
});
addEventListener('touchend', (e) => { if (_wMoved) return; const sp = e.target.closest && e.target.closest('span[data-k]'); if (!sp) return; e.preventDefault(); e.stopPropagation(); equip(sp); }, { passive: false });
  _wl.addEventListener('mousedown', (e) => { const sp = e.target.closest && e.target.closest('span[data-k]'); if (!sp) return; e.preventDefault(); e.stopPropagation(); equip(sp); });
}
// ---------- input (keyboard / mouse) ----------
const keys = {}; let mouseDown = false, locked = false, mouseLatch = false;
const DEFAULT_BINDS = { fwd: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', sprint: 'ShiftLeft', reload: 'KeyR', ability: 'KeyQ', ping: 'KeyG', revive: 'KeyE', light: 'KeyF' };
const BINDS = window.__binds || {};
for (const k in DEFAULT_BINDS) if (typeof BINDS[k] !== 'string') BINDS[k] = DEFAULT_BINDS[k];
try { const b = JSON.parse(localStorage.getItem('nb10keys') || 'null'); if (b) for (const k in DEFAULT_BINDS) if (typeof b[k] === 'string') BINDS[k] = b[k]; } catch (e) {}
window.__binds = BINDS; window.__defaultBinds = DEFAULT_BINDS;
function landSlam() { const p = new THREE.Vector3(player.pos.x, 0.12, player.pos.z); player.shake = Math.max(player.shake, 0.3); sfx('boom', 0.35); spark(p.clone().setY(0.2), 0xffd27a, 10, 8); const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); r.rotation.x = -Math.PI / 2; r.position.copy(p); r.scale.setScalar(2.2); scene.add(r); fx.push({ m: r, v: new THREE.Vector3(), life: 0.4, grav: 0, still: true, fadeT: 0.4, s0: 2.2 });
  if (NET.mode !== 'client') { let hit = 0; for (const e of enemies) { if (e.dead) continue; if (Math.hypot(e.root.position.x - p.x, e.root.position.z - p.z) < 4.5) { damageEnemy(e, 30, false, e.root.position.clone().setY(1)); hit++; } } if (hit) say('DASH SLAM', 0.8, 'x' + hit); } }
const BRO_LINES = ['Hey, that is my screen time!', 'I am telling mom!', 'Bro, seriously?', 'Zzz... huh? Oh, it is a war.', 'Do not shoot the hair!', 'I came here peacefully.', 'My shirt is clean, watch it!'];
function airDash() { if (state.over || state.down || state.phase !== 'play' || player.onGround || player.dashed) return; player.dashed = true; player.dashT = 0.35; let dx = player.vel.x, dz = player.vel.z; const sp = Math.hypot(dx, dz); if (sp > 2) { dx /= sp; dz /= sp; } else { dx = -Math.sin(player.yaw); dz = -Math.cos(player.yaw); } player.vel.x = dx * 15; player.vel.z = dz * 15; player.vel.y = Math.max(player.vel.y, 2.5); sfx('powerup', 0.35); spark(new THREE.Vector3(player.pos.x, player.pos.y - 0.8, player.pos.z), 0xbff4ff, 8, 5);
  if (NET.mode !== 'client') { let hit = 0; for (const e of enemies) { if (e.dead) continue; const ex = e.root.position.x - player.pos.x, ez = e.root.position.z - player.pos.z, d = Math.hypot(ex, ez); if (d < 6 && d > 0.01 && (ex * dx + ez * dz) / d > 0.8) { damageEnemy(e, 45, false, e.root.position.clone().setY(1)); hit++; } } if (hit) say('DASH STRIKE', 0.8, 'x' + hit); } }
addEventListener('keydown', (e) => {
  if (e.code === 'Escape') { pauseGame(); return; }
  if (e.code === BINDS.jump && !e.repeat) airDash();
  if (e.code === 'KeyX' && !e.repeat && state.prevW && state.unlocked[state.prevW]) { switchTo(state.prevW); return; }
  if (e.code === BINDS.ping) { doPing(); return; }
  keys[e.code] = true; if (!state.alive) return;
  if (e.code === BINDS.reload) reload();
  if (e.code === BINDS.light) FL.toggle();
  if (e.code === BINDS.ability) useAbility();
  const di = 'Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal'.split(' ').indexOf(e.code);
  if (di >= 0) switchTo(ORDER[di + (e.shiftKey && di < 4 ? 12 : 0)]);
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('mousedown', (e) => { if (!state.alive) return; if (e.button === 0) mouseDown = true; if (e.button === 2 && locked) setZoom(true); });
addEventListener('mouseup', (e) => { if (e.button === 0) mouseDown = false; if (e.button === 2) setZoom(false); });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (!locked) return;
  const sens = (state.zoomed ? 0.0007 : 0.0022) * settings.sens;
  player.yaw -= e.movementX * sens; player.pitch -= e.movementY * sens; player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch));
  player.lookDX = e.movementX; player.lookDY = e.movementY;
});
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === renderer.domElement; if (!locked && state.phase === 'play' && state.alive && !IS_TOUCH) pauseGame(); });
$('play').addEventListener('click', () => {
  audioInit(); if (AC && AC.state === 'suspended') AC.resume();
  if (NET.mode === 'client' && state.over) { try { toast('Waiting for the host to start a rematch. Reload the page to leave the room.'); } catch (e) {} return; }
  if (NET.mode === 'host' && state.over) { NET.started = false; try { RDY.length = 0; } catch (e) {} }
  if (NET.mode === 'client') return;
  const resume = state.phase === 'paused'; $('menu').style.display = 'none';
  if (!resume) { if (NET.mode === 'host') { NET.started = true; if (isPvp()) { NET.pvp = { end: performance.now() + 300000, target: isTeams() ? 20 : 10, sc: {} }; NET.pvpEnd = NET.pvp.end; } else { NET.pvp = null; NET.pvpEnd = 0; } netBroadcast({ t: 'start', e: isEndless() ? 1 : 0, gm: gameMode(), pt: isPvp() ? 300 : 0 }); } resetGame(); }
  state.alive = true; state.phase = 'play'; setMusic(true); if (!IS_TOUCH && renderer.domElement.requestPointerLock) renderer.domElement.requestPointerLock();
});
$('mapDesc').textContent = TH.desc;
document.querySelectorAll('#mapRow .mapc').forEach((b) => { b.classList.toggle('on', b.dataset.m === MAP); b.addEventListener('click', () => { if (b.dataset.m === MAP) return; if (NET.mode !== 'solo') return; save.map = b.dataset.m; persist(); if (true) { window.__pendingMap = b.dataset.m; document.querySelectorAll('#mapRow .mapc').forEach((x) => x.classList.toggle('on', x.dataset.m === b.dataset.m)); try { say('ARENA: ' + MAPS[b.dataset.m].name.toUpperCase(), 2.2, 'applies when the next round starts'); } catch (e) {} return; } }); });
document.querySelectorAll('#diffRow .chip').forEach((b) => b.addEventListener('click', () => { settings.diff = b.dataset.d; persist(); document.querySelectorAll('#diffRow .chip').forEach((x) => x.classList.toggle('on', x === b)); }));
$('sVol').value = Math.round(settings.vol * 100); $('sSens').value = Math.round(settings.sens * 100); $('sMus').checked = settings.music;
$('sVol').addEventListener('input', () => { settings.vol = $('sVol').value / 100; if (master) master.gain.value = settings.vol; persist(); });
{ const cf = $('sFx'); if (cf) { cf.checked = settings.fx !== false; cf.addEventListener('change', () => { settings.fx = cf.checked; persist(); }); } }
{ const ca = $('sAssist'); if (ca) { ca.checked = settings.assist !== false; ca.addEventListener('change', () => { settings.assist = ca.checked; persist(); }); } }
$('sSens').addEventListener('input', () => { settings.sens = $('sSens').value / 100; persist(); });
const ADAPT = { scale: 1, low: 0, high: 0 };
function adaptQuality(f) {
  if (f < 38) { ADAPT.low++; ADAPT.high = 0; } else if (f > 55) { ADAPT.high++; ADAPT.low = 0; } else { ADAPT.low = 0; ADAPT.high = 0; }
  if (ADAPT.low >= 6 && ADAPT.scale > 0.55) { ADAPT.scale = Math.max(0.55, ADAPT.scale - 0.15); ADAPT.low = 0; applyQuality(); return -1; }
  if (ADAPT.high >= 12 && ADAPT.scale < 1) { ADAPT.scale = Math.min(1, ADAPT.scale + 0.1); ADAPT.high = 0; applyQuality(); return 1; }
  return 0;
}
function qualityPR(q) {
  // low: spend on resolution up to a pixel budget instead of a fixed soft 0.7, so the cheap preset
  // stops being the blurry one. Never below 1 CSS pixel per pixel, never above 1.75x.
  if (q === 'low') { const _px = Math.max(1, innerWidth * innerHeight); const _b = Math.sqrt(900000 / _px); const _floor = _px > 1200000 ? 0.75 : 1; return Math.max(0.7, Math.max(_floor, Math.min(Math.min(devicePixelRatio, _b), 1.75)) * ADAPT.scale); }
  if (q === 'med') return Math.min(devicePixelRatio, 1.25); if (q !== 'ultra') return Math.min(devicePixelRatio, 2);
  // very high: up to 4K (8.3M pixels), at most 1.5x the screen's own density (at least 2x on 1x screens), and never past the GPU limit
  let pr = Math.min(Math.sqrt(8294400 / Math.max(1, innerWidth * innerHeight)), Math.max(devicePixelRatio * 1.5, 2));
  try { const gl = renderer.getContext(), mx = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), gl.getParameter(gl.MAX_TEXTURE_SIZE)); pr = Math.min(pr, mx / Math.max(innerWidth, innerHeight)); } catch (e) {}
  return Math.max(1, pr);
}
function applyQuality() { const q = settings.quality; const hi = q === 'high' || q === 'ultra'; const pr = qualityPR(q); renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight); if (BLOOM.composer) { BLOOM.composer.setPixelRatio(pr); BLOOM.composer.setSize(innerWidth, innerHeight); }
  { const w = Math.round(innerWidth * pr), h = Math.round(innerHeight * pr), rr = $('qRes'), qw = $('qWarn'); if (rr) rr.textContent = 'Render size: ' + w + ' x ' + h + (w * h >= 8e6 ? ' (about 4K)' : ''); if (qw) { qw.style.display = (q === 'ultra' || q === 'high') ? 'block' : 'none'; qw.textContent = q === 'ultra' ? 'Heads up: Very high renders up to 4K. It can make your device hot and drain the battery fast, and it can lag on weak devices. Use Low or Medium if it gets hot or slow. It drops to High by itself if the frame rate stays very low.' : 'High looks best but uses more battery and heat than Medium. Use Low on older phones.'; } } const sh = q !== 'low'; if (renderer.shadowMap.enabled !== sh) { renderer.shadowMap.enabled = sh; scene.traverse((o) => { if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; }); } }); } BLOOM.on = (q === 'high' && !IS_TOUCH) || q === 'ultra'; if (BLOOM.on) ensureBloom();
  lights.forEach((l, i) => { l.visible = q !== 'low' || i < 2; }); vmRim.visible = q !== 'low'; const sm = q === 'ultra' ? (IS_TOUCH ? 2048 : 4096) : q === 'high' ? (IS_TOUCH ? 1024 : 2048) : 1024; if (sun.shadow.mapSize.x !== sm) { sun.shadow.mapSize.set(sm, sm); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } dust.visible = q !== 'low'; WX.grp.visible = q !== 'low'; REFL.on = hi; if (!REFL.on) REFL.u.reflK.value = 0; document.querySelectorAll('#qRow .chip').forEach((b) => b.classList.toggle('on', b.dataset.q === q)); }
document.querySelectorAll('#qRow .chip').forEach((b) => b.addEventListener('click', () => { settings.quality = b.dataset.q; persist(); applyQuality(); }));
$('sFov').value = settings.fov; $('sFovV').textContent = settings.fov; $('sFov').addEventListener('input', () => { settings.fov = +$('sFov').value; $('sFovV').textContent = settings.fov; persist(); });
$('sShake').checked = settings.shake; $('sShake').addEventListener('change', () => { settings.shake = $('sShake').checked; persist(); });
$('sFps').checked = settings.fps; $('sFps').addEventListener('change', () => { settings.fps = $('sFps').checked; $('fpsBox').style.display = settings.fps ? 'block' : 'none'; persist(); }); $('fpsBox').style.display = settings.fps ? 'block' : 'none';
let fpsN = 0, fpsT = performance.now(), _lowF = 0; setInterval(() => { const n = performance.now(); if (settings.quality === 'ultra' && state.phase === 'play' && !document.hidden && !navigator.webdriver) { const f = fpsN * 1000 / (n - fpsT); _lowF = f < 18 ? _lowF + 1 : 0; if (_lowF >= 6) { _lowF = 0; settings.quality = 'high'; persist(); applyQuality(); toast('Frame rate was very low, switched Graphics to High'); } } else { _lowF = 0; if (!document.hidden && !navigator.webdriver && state.phase === 'play') adaptQuality(fpsN * 1000 / (n - fpsT)); } if (settings.fps) $('fpsBox').textContent = Math.round(fpsN * 1000 / (n - fpsT)) + ' FPS'; fpsN = 0; fpsT = n; }, 1000);
window.applyQuality = applyQuality; window.adaptQuality = adaptQuality; window.__adapt = ADAPT; window.mergeStaticWorld = mergeStaticWorld; applyQuality();
$('sMus').addEventListener('change', () => { settings.music = $('sMus').checked; if (musicGain) musicGain.gain.value = settings.music ? 0.45 * (settings.musVol === undefined ? 1 : settings.musVol) : 0; persist(); });
{ const sm = $('sMusV'), sf = $('sSfx'); if (sm) { sm.value = Math.round((settings.musVol === undefined ? 1 : settings.musVol) * 100); sm.addEventListener('input', () => { settings.musVol = sm.value / 100; if (musicGain && settings.music) musicGain.gain.value = 0.45 * settings.musVol; persist(); }); } if (sf) { sf.value = Math.round((settings.sfx === undefined ? 1 : settings.sfx) * 100); sf.addEventListener('input', () => { settings.sfx = sf.value / 100; persist(); }); sf.addEventListener('change', () => sfx('pistol', 0.8)); } }
showMenu('NEON BREACH 10', $('mText').innerHTML, 'TAP TO PLAY', true);
// ---------- touch controls ----------
const tc = { joyId: null, joyCX: 0, joyCY: 0, mx: 0, mz: 0, lookId: null, lookX: 0, lookY: 0, fire: false };
if (IS_TOUCH) document.body.classList.add('touch');
function bindHold(el, down, up) {
  el.addEventListener('touchstart', (e) => { e.preventDefault(); down(); }, { passive: false });
  el.addEventListener('touchend', (e) => { e.preventDefault(); up && up(); }, { passive: false });
}
bindHold($('btnFire'), () => { tc.fire = true; }, () => { tc.fire = false; });
bindHold($('btnJump'), () => { if (player.onGround) { player.vel.y = 6.4; player.onGround = false; } else airDash(); });
bindHold($('btnRel'), () => reload());
bindHold($('btnSwap'), () => cycleWeapon());
bindHold($('btnPause'), () => pauseGame());
bindHold($('btnPing'), () => doPing());
bindHold($('btnLight'), () => FL.toggle());
bindHold($('btnZoom'), () => setZoom(!state.zoomed));
addEventListener('touchstart', (e) => {
  if (!state.alive) return;
  for (const t of e.changedTouches) {
    if (t.target && t.target.classList && t.target.classList.contains('tbtn')) continue;
    if (t.clientX < innerWidth * 0.45 && tc.joyId === null) { tc.joyId = t.identifier; tc.joyCX = t.clientX; tc.joyCY = t.clientY; positionJoy(t.clientX, t.clientY, 0, 0); }
    // v12e263: the look finger is handled by pointer events below, which start turning on the
    // first pixel instead of after the browser's ~8px touch slop. Keep the touch path for the
    // stick only, so the two never double-apply.
    else if (!window.PointerEvent && tc.lookId === null) { tc.lookId = t.identifier; tc.lookX = t.clientX; tc.lookY = t.clientY; }
  }
}, { passive: false });
addEventListener('touchmove', (e) => {
  if (!state.alive) return;
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === tc.joyId) {
      let dx = (t.clientX - tc.joyCX) / 46, dy = (t.clientY - tc.joyCY) / 46;
      const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      tc.mx = dx; tc.mz = dy; positionJoy(tc.joyCX, tc.joyCY, dx, dy);
    } else if (!window.PointerEvent && t.identifier === tc.lookId) {
      const sens = (state.zoomed ? 0.002 : 0.005) * settings.sens;
      player.yaw -= (t.clientX - tc.lookX) * sens; player.pitch -= (t.clientY - tc.lookY) * sens;
      player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch));
      tc.lookX = t.clientX; tc.lookY = t.clientY;
    }
  }
}, { passive: false });
addEventListener('touchend', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === tc.joyId) { tc.joyId = null; tc.mx = 0; tc.mz = 0; resetJoy(); }
    if (t.identifier === tc.lookId) tc.lookId = null;
  }
});
// v12e263: touch look on pointer events. Same degrees-per-pixel as before
// (0.005 rad/px * settings.sens, 0.002 while scoped), relative drag, no acceleration - but it
// starts on the first pixel of the drag instead of after the touch slop, and the finger is
// captured so a drag that leaves the element keeps turning instead of dying mid-correction.
addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') return;
  if (tc.lookPid == null) tc.lookPid = null;
  if (!state.alive || tc.lookPid !== null) return;
  const tgt = e.target;
  if (tgt && tgt.closest && tgt.closest('button,.tbtn,#wl,#menu,#nbHome')) return;
  if (e.clientX < innerWidth * 0.45) return;   // that half belongs to the movement stick
  tc.lookPid = e.pointerId; tc.lookX = e.clientX; tc.lookY = e.clientY;
  try { if (tgt && tgt.setPointerCapture) tgt.setPointerCapture(e.pointerId); } catch (er) {}
}, { passive: true });
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') return;
  if (tc.lookPid === null || e.pointerId !== tc.lookPid) return;
  if (!state.alive) { tc.lookPid = null; return; }
  let dx = e.clientX - tc.lookX, dy = e.clientY - tc.lookY;
  const _cap = 140; if (dx > _cap) dx = _cap; if (dx < -_cap) dx = -_cap; if (dy > _cap) dy = _cap; if (dy < -_cap) dy = -_cap;
  const sens = (state.zoomed ? 0.002 : 0.005) * settings.sens;
  player.yaw -= dx * sens; player.pitch -= dy * sens;
  player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch));
  AIMX.last = performance.now();
  tc.lookX = e.clientX; tc.lookY = e.clientY;
}, { passive: true });
const _lookEnd = (e) => { if (e.pointerId === tc.lookPid) { tc.lookPid = null; tc.lookX = e.clientX; tc.lookY = e.clientY; } };
addEventListener('pointerup', _lookEnd); addEventListener('pointercancel', _lookEnd);
function positionJoy(cx, cy, dx, dy) {
  const j = $('joy'); j.style.left = (cx - 66) + 'px'; j.style.top = (cy - 66) + 'px'; j.style.bottom = 'auto';
  $('knob').style.left = (41 + dx * 36) + 'px'; $('knob').style.top = (41 + dy * 36) + 'px';
}
function resetJoy() { const j = $('joy'); j.style.left = '34px'; j.style.top = 'auto'; j.style.bottom = '110px'; $('knob').style.left = '41px'; $('knob').style.top = '41px'; }
if (IS_TOUCH) $('ctl').innerHTML = '<b>Left thumb</b> move &nbsp; <b>right thumb</b> aim &nbsp; <b>FIRE</b> hold to shoot &nbsp; buttons for jump, reload, scope and weapon.';

// ---------- simulation ----------
const clock = new THREE.Clock(); let t = 0;
function stepPlayer(dt) {
  let f = (keys[BINDS.fwd] ? 1 : 0) - (keys[BINDS.back] ? 1 : 0), s = (keys[BINDS.right] ? 1 : 0) - (keys[BINDS.left] ? 1 : 0);
  if (tc.joyId !== null) { f = -tc.mz; s = tc.mx; }
  const sprint = ((keys[BINDS.sprint] && f > 0) || Math.hypot(tc.mx, tc.mz) > 0.92) ? 1.62 : 1, sp = 6.55 * (1 + 0.03 * save.meta.perm.spd) * (CLS[state.cls] || CLS.assault).spd * sprint * (state.zoomed ? 0.55 : 1) * (state.hasteT > 0 ? ((state.skills && state.skills.assault_pow) ? 1.4 : 1.25) : 1) * (state.cloakT > 0 && state.skills && state.skills.ghost_pow ? 1.3 : 1) * (TIDE.inW ? 0.6 : 1) * (performance.now() - AIMX.last < 170 && sprint === 1 ? 0.9 : 1) * laneMul(player.pos.x, player.pos.z, player.yaw, f, s) * (state.anchorT > 0 ? 0.55 : 1) * (state.stormT > 0 ? 1.4 : 1) * (state.harvT > 0 ? 1.2 : 1);
  player.sprint = sprint > 1 && (f !== 0 || s !== 0);
  // Beacon Point: the lighthouse sweep lands on the field. Stand in it and you hit 35% harder.
  if (BEAMLIGHT.patch && BEAMLIGHT.a !== undefined) {
    const _dx = player.pos.x - BEAMLIGHT.x, _dz = player.pos.z - BEAMLIGHT.z, _dl = Math.hypot(_dx, _dz);
    let _d = Math.abs((Math.atan2(_dx, _dz) - BEAMLIGHT.a - Math.PI / 2) % Math.PI);
    if (_d > Math.PI / 2) _d = Math.PI - _d;
    const _in = state.alive && !state.over && _dl > 4 && _dl < 56 && _d < 0.15;
    if (_in && performance.now() - BEAMLIGHT.at > 1600) say('BEACON LIGHT', 1.5, '+35% damage while you stand in the sweep');
    BEAMLIGHT.on = _in;
    if (_in) BEAMLIGHT.at = performance.now();
    if (BEAMLIGHT.wedges) for (const w of BEAMLIGHT.wedges) w.material.opacity = _in ? 0.13 : 0.055;
  }
  const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
  const wish = new THREE.Vector3(-sin * f + cos * s, 0, -cos * f - sin * s); if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(sp);
  FROST.on = TH.ice && player.onGround && onIce(player.pos.x, player.pos.z);
  // Quake-style movement: friction, then acceleration toward the wish direction. On the
  // ground the wish speed caps you; in the air the projection is clamped low, so steering
  // into a strafe adds speed instead of fighting the cap.
  {
    const hspd = Math.hypot(player.vel.x, player.vel.z);
    const wl = Math.hypot(wish.x, wish.z), ux = wl > 0 ? wish.x / wl : 0, uz = wl > 0 ? wish.z / wl : 0;
    if (player.onGround) {
      // Friction always bites. With no input it decays the whole speed to zero; while you are
      // steering it only bites above a small stop speed, so it does not fight the accelerator.
      const fr = FROST.on ? (wl > 0 ? 1.6 : 0.5) : 11;                  // ice barely grips
      const drop = (wl === 0 ? hspd : Math.max(0, hspd - 0.9)) * Math.min(1, dt * fr);
      if (hspd > 0.001) { player.vel.x -= (player.vel.x / hspd) * drop; player.vel.z -= (player.vel.z / hspd) * drop; }
      // Quake accel: the step is proportional to the wish speed and capped by the deficit, which
      // is what lets you reach full speed while friction is pulling at you.
      const cur = player.vel.x * ux + player.vel.z * uz, add = Math.max(0, sp - cur);
      const step = Math.min(add, (FROST.on ? 6 : 14) * sp * dt);
      player.vel.x += ux * step; player.vel.z += uz * step;
    } else {
      const cur = player.vel.x * ux + player.vel.z * uz, add = Math.max(0, Math.min(sp, 1.5) - cur);
      const acc = Math.min(1, dt * 7);
      player.vel.x += ux * add * acc; player.vel.z += uz * add * acc;
    }
  }
  if (FROST.on) { FROST.ramT -= dt; const spd = Math.hypot(player.vel.x, player.vel.z); if (spd > 8.5 && FROST.ramT <= 0 && state.phase === 'play' && state.alive) { let hit = false; for (const e of enemies) if (!e.dead && Math.hypot(e.root.position.x - player.pos.x, e.root.position.z - player.pos.z) < 1.5) hit = true; if (hit) { FROST.ramT = 0.6; hazardHit(player.pos.x, player.pos.z, 1.5, 40); spark(player.pos.clone().setY(1), 0xbff0ff, 10, 5); sfx('hit', 0.6); say('ICE RAM', 0.8, '40 damage'); } } }
  // jump with a buffer and coyote time: a press just before landing still counts
  { const _now = performance.now();
    if (keys[BINDS.jump]) player.jumpAt = _now;
    if (player.onGround) { player.groundAt = _now; player.jumped = false; }
    const _buf = player.jumpAt && _now - player.jumpAt < 140;
    const _coy = player.groundAt && _now - player.groundAt < 110;
    if (_buf && (player.onGround || (_coy && !player.jumped && player.vel.y <= 0.001))) { player.vel.y = 6.4; player.onGround = false; player.jumped = true; player.jumpAt = 0; }
  }
  player.vel.y -= (ZG.inZ(player.pos.x, player.pos.z) ? 6 : 18) * (TH.lowg || 1) * dt; player.pos.x += player.vel.x * dt; player.pos.z += player.vel.z * dt; player.pos.y += player.vel.y * dt;
  const _gy = 1.7 + (PADS.length || TH.plats ? platTop(player.pos.x, player.pos.z, player.pos.y - 1.7) : 0);
  if (player.pos.y <= _gy && player.vel.y <= 0.001) { if (!player.onGround && -player.vel.y > 2.5) { player.landDip = Math.min(0.2, -player.vel.y * 0.024); player.shake = Math.max(player.shake, Math.min(0.22, -player.vel.y * 0.018)); } if (player.dashed && !player.onGround) landSlam(); player.pos.y = _gy; player.vel.y = 0; player.onGround = true; player.dashed = false; } else if (player.pos.y > _gy + 0.02) player.onGround = false;
  if (PADS.length && player.onGround && state.alive) for (const pd of PADS) if (Math.hypot(player.pos.x - pd.x, player.pos.z - pd.z) < 1.2) { player.vel.y = 11.5; player.onGround = false; sfx('powerup', 0.5); spark(new THREE.Vector3(pd.x, 0.3, pd.z), 0x7affff, 10, 6); break; }
  collide(player.pos, 0.42, player.pos.y - 1.7);
  const spd = Math.hypot(player.vel.x, player.vel.z);
  if (player.onGround && spd > 1) { player.bob += dt * spd * 1.55; player.stepT -= dt * spd; if (player.stepT <= 0) { sfx('step', 0.5); player.stepT = 4.2; } }
}
function stepBolts(dt) {
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i]; b.m.position.addScaledVector(b.v, dt); b.life -= dt; let kill = b.life <= 0;
    if (!kill && !state.down && b.m.position.distanceTo(camera.position) < 0.7) { hurt(b.dmg || 8, b.src); kill = true; spark(b.m.position, 0xff8a3d, 6, 4); }
    if (!kill && NET.mode === 'host') for (const pl of NET.players.values()) { if (pl.alive && pl.pos.distanceTo(b.m.position) < 0.9) { netTo(pl.pid, { t: 'hurt', n: b.dmg || 8, x: b.src.x, z: b.src.z }); kill = true; spark(b.m.position, 0xff8a3d, 6, 4); break; } }
    if (!kill && isDefense() && state.coreHp > 0 && b.m.position.distanceTo(CORE.pos) < 1.6) { hurtCore(b.dmg || 8, b.src); kill = true; spark(b.m.position, 0x40e0ff, 6, 4); }
    if (!kill) for (const bt of BOTS) { if (bt.hp > 0 && bt.grp.position.distanceTo(b.m.position) < 1.1) { hurtBot(bt, b.dmg || 8); kill = true; spark(b.m.position, 0x7cf2ff, 5, 3); break; } }
    if (!kill) {
      if (b.m.position.y < 0.05 || Math.abs(b.m.position.x) > R || Math.abs(b.m.position.z) > R) kill = true;
      for (const c of colliders) if (b.m.position.y < c.h && b.m.position.x > c.minX && b.m.position.x < c.maxX && b.m.position.z > c.minZ && b.m.position.z < c.maxZ) { kill = true; break; }
      if (kill) spark(b.m.position, 0xff8a3d, 4, 3);
    }
    if (kill) { scene.remove(b.m); bolts.splice(i, 1); }
  }
}
function stepFx(dt) {
  stepGrenades(dt); stepHornets(dt); stepVortex(dt);
  if (boomT > 0) { boomT -= dt; boomLight.intensity = Math.max(0, boomT / 0.4) * 160; }
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; f.life -= dt;
    if (false) {}
    else if (!f.tracer && !f.still) {
      f.v.y -= f.grav * dt; f.m.position.addScaledVector(f.v, dt);
      if (f.spin) { f.m.rotation.x += dt * 9; f.m.rotation.y += dt * 7; }
      if (f.m.position.y < 0.03) { f.m.position.y = 0.03; f.v.multiplyScalar(0.3); f.v.y = Math.abs(f.v.y) * 0.3; }
    }
    if (f.fadeT) { const k = Math.max(0, f.life / f.fadeT); f.m.material.opacity = k * 0.8; f.m.scale.setScalar(f.s0 * (1 + (1 - k) * 2.6)); }
    if (f.tracer) f.m.material.opacity = Math.max(0, f.life / (f.t0 || 0.07)) * 0.9;
    if (f.life <= 0) { scene.remove(f.m); fx.splice(i, 1); }
  }
}
function stepWeapon(dt) {
  if (state.fireT > 0) state.fireT -= dt;
  droneTick(dt);
  if (flashT > 0) { flashT -= dt; if (flashT <= 0) for (const k in weapons) { weapons[k].userData.flash.visible = false; weapons[k].userData.flash.userData.light.intensity = 0; } }
  if (state.reloadT > 0) { state.reloadT -= dt; if (state.reloadT <= 0) finishReload(); }
  if (state.perfT > 0) state.perfT -= dt; if (state.clearVacT > 0) state.clearVacT -= dt;
  { const rb = document.getElementById('rlBar'); if (rb) { const on = state.reloadT > 0 && state.reloadMax > 0.5 && !state.reloadDone; rb.style.display = on ? 'block' : 'none'; if (on) { const pr = 1 - state.reloadT / state.reloadMax; rb.firstChild.style.width = (pr * 100) + '%'; rb.children[1].style.background = pr >= 0.55 && pr <= 0.75 ? '#7dffa0' : '#ffffff55'; } } }
  if (state.switchT > 0) { state.switchT -= dt; if (state.switchT <= 0.13 && pendingWeapon) { state.cur = pendingWeapon; pendingWeapon = null; showWeapon(); updateHud(); } }
  weaponKick = Math.max(0, weaponKick - dt * 9); player.kick *= Math.pow(0.0004, dt); player.yawKick = (player.yawKick || 0) * Math.pow(0.0008, dt); player.fovPunch = Math.max(0, (player.fovPunch || 0) - dt * 26); player.landDip = Math.max(0, (player.landDip || 0) - dt * 0.85); AIMX.bloom = Math.max(0, AIMX.bloom - dt * 3.2); if (player.rcl > 0) { const dp = Math.min(player.rcl, player.rcl * Math.min(1, dt * (performance.now() - AIMX.last > 90 ? 6 : 1.6)) + 0.0002); player.pitch -= dp; player.rcl -= dp; }
  const W = WEAPONS[state.cur]; const spd = Math.hypot(player.vel.x, player.vel.z);
  // v12e210: weight. Walk bob with a roll, idle breathing, run-carry and landing lag, all cosmetic.
  VM.sprint += ((player.sprint ? 1 : 0) - VM.sprint) * Math.min(1, dt * 7);
  VM.dip += ((player.landDip || 0) - VM.dip) * Math.min(1, dt * 12);
  const spdK = Math.min(1, spd / 4.6);
  const bobX = Math.sin(player.bob) * 0.040 * spdK, bobY = Math.abs(Math.cos(player.bob)) * 0.030 * spdK;
  const bobRoll = Math.sin(player.bob) * 0.055 * spdK;
  const breathe = Math.sin(t * 1.35) * 0.0075 + Math.sin(t * 0.57) * 0.005;
  const runK = VM.sprint;
  let rx = 0, ry = 0, rz = 0;
  if (state.reloadT > 0) { const k = 1 - state.reloadT / W.reload, e = Math.sin(k * Math.PI); const RK = { pistol: 0.45, smg: 0.8, rifle: 1, shotgun: 0.4, sniper: 0.7, gl: 0.6, flame: 0.7 }[state.cur] || 1; ry -= 0.26 * e * RK; rx = -0.95 * e * RK + Math.sin(k * Math.PI * 4) * 0.04; rz = 0.5 * e * RK; weaponRoot.rotation.z += (0.55 * e - weaponRoot.rotation.z) * Math.min(1, dt * 14); }
  if (state.switchT > 0) { const k = 1 - state.switchT / 0.26, e = Math.sin(k * Math.PI); ry -= 0.45 * e; rx = -0.8 * e; }
  // sway from look movement
  player.lookDX *= Math.pow(0.001, dt); player.lookDY *= Math.pow(0.001, dt);
  const swayX = Math.max(-0.028, Math.min(0.028, -player.lookDX * 0.00075)), swayY = Math.max(-0.021, Math.min(0.021, player.lookDY * 0.00075));
  // sprint tilt
  { if (player.dashT > 0 && settings.quality !== 'low') { const gs = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0x7ff0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7, fog: false })); gs.position.set(player.pos.x, player.pos.y - 0.4, player.pos.z); gs.scale.setScalar(0.8); scene.add(gs); fx.push({ m: gs, v: new THREE.Vector3(), life: 0.4, grav: 0, still: true, fadeT: 0.4, s0: 0.8 }); } const di = document.getElementById('dashI'); if (di) di.className = (!player.onGround && !player.dashed) ? 'on' : ''; }
  { player.dashT = Math.max(0, (player.dashT || 0) - dt); const sv = document.getElementById('spd'); if (sv) sv.style.opacity = player.dashT > 0 ? 0.9 : player.sprint ? 0.28 : 0; }
  const tilt = player.sprint ? 0.3 : 0;
  weaponRoot.rotation.z += (tilt - weaponRoot.rotation.z) * Math.min(1, dt * 8);
  const zoomK = state.zoomed ? -0.14 : 0;
  weaponRoot.position.set(
    BASE.x + bobX + swayX + runK * 0.085,
    BASE.y + bobY + ry + swayY + breathe - runK * 0.15 - VM.dip * 0.10 + weaponKick * 0.018,
    BASE.z + weaponKick * 0.16 + rz * 0.1 + zoomK + runK * 0.045);
  // positive x rotation raises the muzzle in this rig, so the run-carry and the landing dip both
  // subtract: the weapon points down at the ground while he runs, then settles back up.
  weaponRoot.rotation.x = rx + weaponKick * 0.22 * (state.cur === 'shotgun' || state.cur === 'sniper' ? 2 : 1) - runK * 0.34 - VM.dip * 0.35;
  weaponRoot.rotation.y = -0.02 + bobX * 2.4 + runK * 0.28;
  weaponRoot.rotation.z += bobRoll + runK * 0.06;
  // part anims
  const wp = weapons[state.cur];
  if (wp.userData.pump) { const since = W.rate - state.fireT; wp.userData.pump.position.z = -0.35 + (state.fireT > 0 && since > 0.2 && since < 0.6 ? Math.sin((since - 0.2) / 0.4 * Math.PI) * 0.16 : 0); }
  if (wp.userData.slide) { wp.userData.slide.position.z = weaponKick > 0.4 ? 0.04 : 0; }
  if (wp.userData.bolt) { const since = W.rate - state.fireT; wp.userData.bolt.position.z = 0.1 + (state.fireT > 0 && since > 0.3 && since < 0.9 ? Math.sin((since - 0.3) / 0.6 * Math.PI) * 0.09 : 0); }
  if (wp.userData.mag && state.reloadT > 0) { const k = 1 - state.reloadT / W.reload; wp.userData.mag.position.y = (wp.userData.mag.userData.y0 ?? (wp.userData.mag.userData.y0 = wp.userData.mag.position.y)) - Math.sin(Math.min(1, k * 1.6) * Math.PI) * 0.16; }
  else if (wp.userData.mag && wp.userData.mag.userData.y0 !== undefined) wp.userData.mag.position.y = wp.userData.mag.userData.y0;
  // per-weapon hand animation
  { const u = wp.userData, lh = u.lh, rh = u.rh; if (lh) {
    const k = state.reloadT > 0 ? 1 - state.reloadT / W.reload : 0, sw = state.switchT > 0 ? 0 : 1; let tx = 0, ty = 0, tz = 0, rr = 0, rrx = 0;
    if (state.reloadT > 0) {
      const bell = Math.sin(Math.min(1, k * 1.25) * Math.PI);
      if (state.cur === 'shotgun') { const cyc = Math.sin(((k * 5) % 1) * Math.PI); tx = 0.04 * cyc; ty = -0.1 * cyc; tz = 0.3 + 0.12 * cyc; rr = 0.5 * cyc; }
      else if (state.cur === 'sniper') { const bk = k > 0.35 && k < 0.7 ? Math.sin((k - 0.35) / 0.35 * Math.PI) : 0; tx = -0.04 * bell; ty = -0.17 * Math.sin(Math.min(1, k * 1.4) * Math.PI) * (k < 0.3 ? 1 : 0.4); tz = 0.2 * bell; if (rh) { rh.position.x = u.rh0.x + 0.05 * bk; rh.position.z = u.rh0.z + 0.07 * bk; } }
      else { ty = -0.2 * bell; tz = (state.cur === 'pistol' ? 0.0 : 0.22) * bell; tx = -0.03 * bell; rrx = -0.4 * bell; }
    }
    lh.position.x += (u.lh0.x + tx - lh.position.x) * Math.min(1, dt * 18); lh.position.y += (u.lh0.y + ty - lh.position.y) * Math.min(1, dt * 18); lh.position.z += (u.lh0.z + tz - lh.position.z) * Math.min(1, dt * 18); lh.rotation.z = rr; lh.rotation.x = rrx;
    if (rh && state.cur !== 'sniper') { rh.position.x = u.rh0.x; rh.position.z = u.rh0.z; }
    if (rh) { const f = weaponKick > 0.3 ? 0.02 : 0; rh.position.y = u.rh0.y + f; }
    if (u.hammer) u.hammer.rotation.x = -0.5 - (weaponKick > 0.3 ? 0.9 : 0);
    if (u.ch) { const since = W.rate - state.fireT; u.ch.position.z = (u.ch.userData.z0 ?? (u.ch.userData.z0 = u.ch.position.z)) + (state.fireT > 0 && since < 0.07 ? 0.05 : 0); }
  } }
  // zoom fov
  const _spdNow = Math.hypot(player.vel.x, player.vel.z); const targetFov = (state.zoomed ? settings.fov / W.zoom : settings.fov) + (player.fovPunch || 0) + (state.alive && !state.zoomed && player.sprint && _spdNow > 4 ? 6 : 0);
  if (Math.abs(camera.fov - targetFov) > 0.2) { camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 10); camera.updateProjectionMatrix(); }
}

let hudT = 0;
function frame() {
  fpsN++;
  requestAnimationFrame(frame); if (window.__fpsCap || state.phase !== 'play') { const _n = performance.now(), _c = window.__fpsCap || (IS_TOUCH ? 30 : 60); if (_n - (window.__lastF || 0) < 1000 / _c - 3) return; window.__lastF = _n; } const _raw = clock.getDelta(); let dt = Math.min(0.1, _raw); const _cut = Math.min(0.2, _raw) - dt; if (state.slowT > 0 && NET.mode === 'solo') { state.slowT -= dt; dt *= 0.3; } if (state.hitStop > 0) { state.hitStop -= dt; dt *= 0.35; } t += dt;
  if (state.alive) {
    coachTick(dt);
    state.time += dt; recSample(); stepGhost(dt); classTick(dt); if (((state.time * 1) | 0) !== state._ach) { state._ach = (state.time * 1) | 0; checkAch(); chLive(); } stepPlayer(dt); if (state.rageT > 0) state.rageT -= dt; if (state.hasteT > 0) state.hasteT -= dt; if (state.anchorT > 0) state.anchorT -= dt;
    const firing = mouseDown || tc.fire;
    if (firing && WEAPONS[state.cur].auto) fire(); else if (firing && !mouseLatch) { fire(); mouseLatch = true; }
    if (!firing) mouseLatch = false;
    if (state.novaC > 0) {
      if (state.cur !== 'nova' || state.reloadT > 0 || state.switchT > 0) { state.novaC = 0; const nsp = weapons.nova && weapons.nova.userData.chg; if (nsp) nsp.visible = false; }
      else if (firing) { state.novaC = Math.min(1, state.novaC + dt / 1.1); const nsp = weapons.nova.userData.chg; if (nsp) { nsp.material.opacity = 0.4 + state.novaC * 0.6; nsp.scale.setScalar(0.25 + state.novaC * 1.3); } }
      else { const c = state.novaC; state.novaC = 0; const nsp = weapons.nova.userData.chg; if (nsp) nsp.visible = false; const na = state.ammo.nova; if (na && na.mag > 0) { na.mag--; state.shots++; launchNova(c); updateHud(); if (na.mag === 0 && na.res > 0) setTimeout(() => { if (!state.over && state.alive) reload(); }, 250); } }
    }
    if (state.comboT > 0) { state.comboT -= dt; if (state.comboT <= 0) state.combo = 0; } if (state.odCd > 0) state.odCd -= dt; document.body.classList.toggle('odNear', !(state.odT > 0) && !(state.odCd > 0) && state.combo >= ((state.skills && state.skills.od_core) ? 10 : 15) - 3); if (state.odT > 0) { state.odT -= dt; if (state.odT <= 0) { document.body.classList.remove('od'); say('OVERDRIVE OVER', 0.8); } } else if (state.combo >= ((state.skills && state.skills.od_core) ? 10 : 15) && !(state.odCd > 0)) { state.odT = (state.skills && state.skills.od_core) ? 7 : 5; state.odN = (state.odN || 0) + 1; state.odCd = 20; document.body.classList.add('od'); state.comboT = Math.max(state.comboT, 5); say('OVERDRIVE', 1.4, '+50% damage, kills heal'); sfx('powerup', 0.7); try { spark(player.pos.clone().setY(1), 0xffd23f, 30, 8); } catch (er) {} }
  }
  if (NET.mode === 'solo') { if (state.alive) { stepEnemies(dt); stepBolts(dt); stepPickups(dt); waveLogic(dt); } }
  else if (NET.mode === 'host') { if (NET.started && !state.over) { stepEnemies(dt); stepBolts(dt); stepPickups(dt); waveLogic(dt); hostTick(dt); } }
  else if (NET.started) { clientStep(dt); stepPickups(dt); }
  // A long frame must not slow the room. The old clamp cut dt to 0.05 s, so a host under 20 fps
  // ran the whole game in slow motion for everyone. Now the frame keeps its real length (up to
  // 0.2 s) and any remainder is caught up in simulation-only chunks: no input, no weapons, no
  // rendering repeat.
  if (_cut > 0.005) {
    let left = _cut;
    while (left > 0.005) {
      const h = Math.min(0.05, left); left -= h;
      if (state.alive) { state.time += h; stepPlayer(h); classTick(h); }
      if (NET.mode === 'solo') { if (state.alive) { stepEnemies(h); stepBolts(h); stepPickups(h); waveLogic(h); } }
      else if (NET.mode === 'host' && NET.started && !state.over) { stepEnemies(h); stepBolts(h); stepPickups(h); waveLogic(h); hostTick(h); }
    }
  }
  if (state.respawnT > 0) { state.respawnT -= dt; if (state.respawnT <= 0) { state.respawnT = 0; pvpRespawn(); } }
  if (isPvp()) { const el = $('left'); const end = NET.mode === 'host' ? (NET.pvp ? NET.pvp.end : 0) : NET.pvpEnd; if (el && end) { const sc = Math.max(0, Math.round((end - performance.now()) / 1000)); let txt;
    if (isTeams()) { let ta = 0, tb = 0; const src = NET.mode === 'host' ? Object.entries(NET.pvp ? NET.pvp.sc : {}).map(([k2, v2]) => [+k2, v2.k]) : (NET.lastRows || []).map((r) => [r[0], r[3]]); for (const [pid, kk] of src) { if (pvpTeam(pid)) tb += kk; else ta += kk; } txt = I('gun') + ' A ' + ta + ' : ' + tb + ' B · '; }
    else txt = I('gun') + ' ' + (state.pk || 0) + ' K · ';
    el.innerHTML = txt + Math.floor(sc / 60) + ':' + String(sc % 60).padStart(2, '0'); } }
  if (NET.mode !== 'solo') stepAvatars(dt);
  stepWeapon(dt); stepFx(dt); stepSheets(dt);
  { const a = dust.geometry.attributes.position.array; for (let i = 0; i < a.length; i += 3) { a[i] += Math.sin(t * 0.3 + i) * dt * 0.15; a[i + 1] += dt * 0.12; if (a[i + 1] > 9) a[i + 1] = 0; } dust.geometry.attributes.position.needsUpdate = true; }
  if (hitT > 0) { hitT -= dt; if (hitT <= 0) $('hit').style.opacity = 0; }
  if (state.alive && !state.over && state.phase === 'play' && state.hp > 0 && state.hp < state.maxHp * 0.3) { state._hbT = (state._hbT || 0) - dt; if (state._hbT <= 0) { state._hbT = 0.95; sfx('heartbeat', 0.8); } } else state._hbT = 0;
  if (vigT > 0) { vigT -= dt; if (vigT <= 0) $('vig').style.opacity = 0; }
  if (dirT > 0) { dirT -= dt; if (dirT <= 0) $('dirInd').style.opacity = 0; }
  if (msgT > 0) { msgT -= dt; if (msgT <= 0) { $('msg').style.opacity = 0; $('sub').style.opacity = 0; document.body.classList.remove('bn'); } }
  if (RP) stepReplay(dt);
  player.shake = Math.max(0, player.shake - dt);
  if (!RP) {
  // shake is a smooth time-sampled wobble, not per-frame noise: no jitter, and it reads as one hit
  const _sk = settings.shake ? player.shake : 0, _tn = performance.now() * 0.001;
  const _nx = Math.sin(_tn * 41.3) * 0.62 + Math.sin(_tn * 67.7 + 1.1) * 0.38;
  const _ny = Math.sin(_tn * 47.9 + 2.3) * 0.62 + Math.sin(_tn * 73.1 + 0.7) * 0.38;
  camera.position.set(player.pos.x + _nx * _sk * 0.1, player.pos.y + Math.abs(Math.cos(player.bob)) * 0.035 - (player.landDip || 0) + _ny * _sk * 0.12, player.pos.z);
  { const _lat = player.vel.x * Math.cos(player.yaw) - player.vel.z * Math.sin(player.yaw);
    const _want = Math.max(-0.028, Math.min(0.028, -_lat * 0.006));
    CAMFX.roll += (_want - CAMFX.roll) * Math.min(1, dt * 6); }
  camera.rotation.set(player.pitch + player.kick + _ny * _sk * 0.016, player.yaw + (player.yawKick || 0) + _nx * _sk * 0.03, Math.sin(player.bob) * 0.004 + CAMFX.roll);
  if (settings.cam && settings.cam !== 'fp') thirdCam(settings.cam); else if (TPC.av) thirdCam('fp'); }
  lights.forEach((l, i) => { l.intensity = 28 + Math.sin(t * 1.5 + i) * 4; });
  lavaMat.emissiveIntensity = 1.1 + Math.sin(t * 2.2) * 0.25;
  { const sp = Math.hypot(player.vel.x, player.vel.z); const k = 1 + Math.min(0.6, sp * 0.045) + AIMX.bloom * 0.3 + weaponKick * 0.2; $('cross').style.transform = 'scale(' + k.toFixed(2) + ')'; }
  // the reticle says when a shot has a target: throttled raycast, red bars over an enemy
  { AIMX.tickN = (AIMX.tickN || 0) + 1;
    if (AIMX.tickN % 3 === 0 && state.alive && !state.over) {
      camera.getWorldDirection(_fw); ray.set(camera.position, _fw); ray.far = 80;
      let onT = false; const hs = ray.intersectObjects(enemyMeshes, false);
      for (const h of hs) { const e = h.object.userData.enemy; if (e && !e.dead) { onT = true; break; } }
      const cx = $('cross'); if (cx) cx.classList.toggle('onT', onT);
    } }
  hudT -= dt; if (hudT <= 0) { updateHud(); hudT = 0.2; }
  if (CORE.grp && CORE.grp.visible) { CORE.inner.rotation.y += dt * 0.8; CORE.flash = Math.max(0, CORE.flash - dt); CORE.mat.emissiveIntensity = 0.8 + Math.sin(t * 3) * 0.25 + CORE.flash * 4; }
  laserTick(dt, t); swTick(dt, t); stepGlaives(dt); stepNovas(dt); FL.tick(dt); ACID.upd(dt, t); RIFT.upd(dt, t); ZG.upd(t); BRO3D.tick(t, dt); for (const e of enemies) if (e.bro && e.broHead && !e.dead) { e.broHead.material.rotation = Math.sin(t * 7 + (e.id || 0)) * 0.07; const bb = 1 + Math.abs(Math.sin(t * 7 + (e.id || 0))) * 0.05; e.broHead.scale.set(1.5 * e.broK, 2.63 * e.broK * bb, 1); if (e.flash > 0) e.broHead.material.color.setRGB(1, 0.45, 0.45); else e.broHead.material.color.setRGB(1, 1, 1); e.tauntT = (e.tauntT == null ? 3 : e.tauntT) - dt; if (e.tauntT <= 0 && NET.mode !== 'client') { e.tauntT = 7 + Math.random() * 5; toast((e.bigBro ? 'Big Bro: ' : 'Little Bro: ') + BRO_LINES[(Math.random() * BRO_LINES.length) | 0]); } } DR.upd(dt, t); LAMPGLOW.forEach((g, i) => { g.material.opacity = 0.62 + Math.sin(t * 1.7 + i * 2.1) * 0.12; }); if (TIDE.mesh) { const wl = 0.5 + 0.5 * Math.sin(state.time * 0.2 - 1); TIDE.wl = wl; TIDE.mesh.visible = wl > 0.04; TIDE.mesh.position.y = Math.max(0.02, wl); TIDE.mesh.material.opacity = 0.5 + Math.sin(t * 1.3) * 0.05; TIDE.inW = state.phase === 'play' && wl > 0.2 && player.pos.y - 1.7 < wl - 0.12; const hi = wl > 0.6; if (hi !== TIDE.hi && state.phase === 'play') { TIDE.hi = hi; toast(hi ? 'HIGH TIDE: water slows you. Climb the stone.' : 'Tide is falling'); } }
podTick(dt, t);
  if (BEACON.list.length) { let n = 0; for (const b of BEACON.list) {
    if (b.w !== state.wave) { b.w = state.wave; b.lit = false; b.c = 0; }
    if (!b.lit && state.phase === 'play' && state.alive && !state.over && Math.hypot(player.pos.x - b.x, player.pos.z - b.z) < 2.9 && player.pos.y < 3.2) { b.c += dt / 3; if (b.c >= 1) { b.c = 1; b.lit = true; const bp = new THREE.Vector3(b.x, 1.2, b.z); applyPickup('armor', 0, bp); applyPickup('ammo', 0, bp); spark(bp, 0xffd860, 14, 5); sfx('powerup', 0.6); say('RELAY LIT', 1.4, 'armor and ammo'); updateHud(); } }
    else if (!b.lit && b.c > 0) b.c = Math.max(0, b.c - dt * 0.5);
    const col = b.lit ? 0xffd860 : 0x40ffe0; b.orb.material.color.setHex(col); b.ring.material.color.setHex(col); b.fill.material.color.setHex(col); b.beam.material.color.setHex(col); b.base.material.emissive.setHex(b.lit ? 0xffa820 : 0x20d0c0);
    b.orb.rotation.y = t * 2; b.orb.position.y = 4.4 + Math.sin(t * 2 + b.x) * 0.15; b.fill.material.opacity = 0.1 + b.c * 0.5; b.ring.scale.setScalar(1 + (b.lit ? 0 : Math.sin(t * 4) * 0.02)); b.beam.material.opacity = b.lit ? 0.5 : 0.15 + b.c * 0.3; if (b.lit) n++; }
  const was = BEACON.all === state.wave; const now = n === BEACON.list.length && state.phase === 'play'; if (now && !was) { BEACON.all = state.wave; toast('All relays lit: +20% damage this wave'); sfx('combo', 0.6); } else if (!now && was && n === 0) BEACON.all = -1; }
  if (VENT.list.length) for (const v of VENT.list) {
    if (state.phase === 'play' && !state.over) v.t -= dt;
    if (v.ph === 0) { v.sk = (v.sk || 0) - dt; if (v.sk <= 0) { v.sk = 0.5; spark(new THREE.Vector3(v.x + (Math.random() - 0.5), 0.4, v.z + (Math.random() - 0.5)), 0xff8a30, 2, 2); } v.disc.material.emissiveIntensity = 0.8; v.col.material.opacity = 0; if (v.t <= 0) { v.ph = 1; v.t = 1.1; } }
    else if (v.ph === 1) { v.disc.material.emissiveIntensity = 1.2 + Math.abs(Math.sin(t * 14)) * 2.2; v.col.material.opacity = 0.08 + Math.abs(Math.sin(t * 14)) * 0.08; if (v.t <= 0) { v.ph = 2; v.t = 0.6; sfx('boom', 0.5); spark(new THREE.Vector3(v.x, 0.6, v.z), 0xff9a40, 16, 6); if (state.phase === 'play' && state.alive && !state.over && player.pos.y < 2.6 && Math.hypot(player.pos.x - v.x, player.pos.z - v.z) < 1.9) { player.vel.y = 15; player.onGround = false; hurt(12, new THREE.Vector3(v.x, 0, v.z)); toast('Geyser launch'); } hazardHit(v.x, v.z, 1.9, 70); } }
    else { v.col.material.opacity = Math.max(0, v.t / 0.6) * 0.5; if (v.t <= 0) { v.ph = 0; v.t = 7 + Math.random() * 5; } }
  }
  if (GATE.list.length) {
    GATE.cd = Math.max(0, GATE.cd - dt);
    for (const ga of GATE.list) { ga.torus.rotation.z = t * 0.9; ga.disc.rotation.z = -t * 0.7; ga.disc.material.opacity = 0.16 + Math.sin(t * 3 + ga.x) * 0.07; ga.gring.material.opacity = 0.45 + Math.sin(t * 2.4 + ga.z) * 0.18; ga.halo.material.opacity = 0.4 + Math.sin(t * 1.8 + ga.x) * 0.12; }
    if (GATE.cd <= 0 && state.phase === 'play' && state.alive && !state.down && !state.over && player.pos.y < 4) for (const ga of GATE.list) {
      if (Math.hypot(player.pos.x - ga.x, player.pos.z - ga.z) < 2.1) {
        const tb = ga.twin, dl = Math.hypot(tb.x, tb.z) || 1;
        spark(new THREE.Vector3(ga.x, 1.6, ga.z), ga.col, 16, 6);
        let esc = 0; for (const e of enemies) if (!e.dead && Math.hypot(e.root.position.x - ga.x, e.root.position.z - ga.z) < 9) esc++;
        player.pos.set(tb.x - tb.x / dl * 3.4, 1.7, tb.z - tb.z / dl * 3.4); player.vel.y = 0;
        spark(new THREE.Vector3(tb.x, 1.6, tb.z), ga.col, 20, 7); sfx('surge', 0.7); GATE.cd = 1.6;
        if (!GATE.said) { GATE.said = true; toast('BREACH GATE: instant travel. Momentum carries through.'); }
        if (esc) { state.score += 25; say('SLIPSTREAM ESCAPE', 1.2, '+25 score'); }
        break;
      }
    }
  }
  if (TH.lava && !LAVA.inited) initLava();
  if (LAVA.mesh) {
    if (state.phase === 'play' && !state.over) LAVA.t -= dt;
    // ph 0 calm(10s) 1 warn(3s) 2 rise(1.5s) 3 high(6s) 4 fall(2s)
    if (LAVA.t <= 0) { LAVA.ph = (LAVA.ph + 1) % 5; LAVA.t = [10, 3, 1.5, 6, 2][LAVA.ph]; if (LAVA.ph === 1) { toast('The floor glows: lava rising. Get onto the platforms'); sfx('ui', 0.8); } if (LAVA.ph === 2) sfx('boom', 0.5); }
    const tt = [10, 3, 1.5, 6, 2][LAVA.ph], k = 1 - LAVA.t / tt;
    LAVA.lvl = LAVA.ph === 2 ? k : LAVA.ph === 3 ? 1 : LAVA.ph === 4 ? 1 - k : 0;
    LAVA.mesh.visible = LAVA.ph === 1 || LAVA.lvl > 0.02; LAVA.mesh.position.y = LAVA.ph === 1 ? 0.04 : 0.05 + LAVA.lvl * 0.35; LAVA.mesh.material.opacity = LAVA.ph === 1 ? 0.12 + Math.abs(Math.sin(t * 9)) * 0.25 : 0.9; LAVA.tex.offset.x += dt * 0.02; LAVA.tex.offset.y += dt * 0.012;
    if (LAVA.ash) { LAVA.ash.visible = settings.fx !== false; const pa = LAVA.ash.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { let y = pa.getY(i) - dt * (0.7 + (i % 5) * 0.12); let x = pa.getX(i) + Math.sin(t * 0.6 + i) * dt * 0.8; if (y < 0) y = 18; pa.setXYZ(i, x, y, pa.getZ(i)); } pa.needsUpdate = true; }
    LAVA.tick -= dt; const lt = LAVA.tick <= 0; if (lt) LAVA.tick = 0.5;
    if (lt && LAVA.lvl > 0.5 && state.phase === 'play' && !state.over) {
      if (state.alive && !state.down && player.pos.y < 2.2) hurt(9, new THREE.Vector3(player.pos.x + 1, 0, player.pos.z));
      if (NET.mode !== 'client') for (const e of enemies) { if (e.dead || e.fly || e.type === 'boss') continue; if (e.root.position.y < 0.6 && !(COVERS.some && false)) { const px = e.root.position.x, pz = e.root.position.z; if (!TH.plats.some((p) => Math.abs(px - p[0]) < p[2] / 2 && Math.abs(pz - p[1]) < p[3] / 2)) hazardHit(px, pz, 0.6, 22); } }
    }
  }
  if (TH.strikes && state.phase === 'play' && !state.over) stepStrike(dt); if (TH.quake && state.phase === 'play' && !state.over) stepQuake(dt); if (TH.nexus && state.phase === 'play' && !state.over) stepEmp(dt); if (TH.sweep && state.phase === 'play' && !state.over) stepSwp(dt); if (TH.meteor && state.phase === 'play' && !state.over) stepMet(dt); if (TH.cyclone && state.phase === 'play' && !state.over) stepDvl(dt); if (LANE.list.length) stepLane(dt, t); if (GRID.list.length && state.phase === 'play' && !state.over) stepGrid(dt, t); if (PULSE.on && state.phase === 'play' && !state.over) stepPulse(dt, t); if (GALE.on && state.phase === 'play' && !state.over) stepGale(dt, t);
  if (TH.wells && !WELL.inited) initWell();
  if (WELL.list.length) {
    if (state.phase === 'play' && !state.over) WELL.t -= dt;
    if (WELL.t <= 0) { WELL.t = 6; WELL.sign *= -1; toast(WELL.sign > 0 ? 'Wells PULL' : 'Wells PUSH'); sfx('ui', 0.7); }
    const col = WELL.sign > 0 ? 0xc060ff : 0x40e8ff; WELL.tick = (WELL.tick || 0) - dt; const dmgTick = WELL.tick <= 0; if (dmgTick) WELL.tick = 0.5;
    for (const w of WELL.list) {
      w.rings.forEach((r, k) => { r.rotation.z += dt * (1.2 - k * 0.3) * WELL.sign; r.material.color.setHex(col); r.material.opacity = 0.35 + Math.abs(Math.sin(t * 3 + k)) * 0.25; }); w.halo.material.color.setHex(col);
      if (state.phase !== 'play' || state.over) continue;
      const pull = (p, k) => { const dx = w.x - p.x, dz = w.z - p.z, d = Math.hypot(dx, dz); if (d < 14 && d > 0.5) { const f = (1 - d / 14) * 7.5 * WELL.sign * k * dt; p.x += dx / d * f; p.z += dz / d * f; p.x = Math.max(-R + 1, Math.min(R - 1, p.x)); p.z = Math.max(-R + 1, Math.min(R - 1, p.z)); } return d; };
      if (state.alive && !state.down) { const d = pull(player.pos, 1); if (d < 2.4 && player.pos.y < 3 && dmgTick) hurt(8, new THREE.Vector3(w.x, 0, w.z)); }
      if (NET.mode !== 'client') for (const e of enemies) { if (e.dead || e.type === 'boss') continue; pull(e.root.position, e.fly ? 0.6 : 0.8); }
      if (dmgTick) hazardHit(w.x, w.z, 2.6, 25);
    }
  }
  if (TH.belts && !BELT.inited) initBelt();
  if (BELT.list.length) {
    if (state.phase === 'play' && !state.over) BELT.t -= dt;
    if (BELT.t <= 0) { BELT.t = 14; BELT.list.forEach((b) => { b.dir *= -1; }); toast('Belts reversed'); sfx('ui', 0.7); }
    const SPD = 4.5; BELT.list.forEach((b) => { b.tex.offset.x -= SPD * b.dir * dt / 4; b.g.children[0].material.opacity = BELT.t < 2 ? 0.55 + Math.abs(Math.sin(t * 12)) * 0.4 : 0.92; });
    if (!BELT.said && state.phase === 'play') { BELT.said = true; toast('Conveyor belts drag you and enemies. They reverse every 14 s'); }
    if (state.phase === 'play' && !state.over) {
      const on = (b, x, z) => Math.abs(x - b.x) < (Math.abs(b.dx) > 0 ? b.w : b.w) / 2 && Math.abs(z - b.z) < b.d / 2;
      for (const b of BELT.list) {
        if (state.alive && !state.down && player.onGround && on(b, player.pos.x, player.pos.z)) { player.pos.x = Math.max(-R + 1, Math.min(R - 1, player.pos.x + b.dx * b.dir * SPD * dt)); player.pos.z = Math.max(-R + 1, Math.min(R - 1, player.pos.z + b.dz * b.dir * SPD * dt)); }
        if (NET.mode !== 'client') for (const e of enemies) { if (e.dead || e.fly) continue; const p = e.root.position; if (on(b, p.x, p.z)) { p.x = Math.max(-R + 1, Math.min(R - 1, p.x + b.dx * b.dir * SPD * dt)); p.z = Math.max(-R + 1, Math.min(R - 1, p.z + b.dz * b.dir * SPD * dt)); } }
      }
    }
  }
  if (TH.spores && !SPORE.inited) initSpore();
  if (SPORE.list.length) {
    SPORE.tick -= dt; const doTick = SPORE.tick <= 0; if (doTick) SPORE.tick = 0.5; let inC = false;
    for (const c of SPORE.list) {
      c.x += c.vx * dt; c.z += c.vz * dt; const lim = R - 6; if (Math.abs(c.x) > lim) { c.vx *= -1; c.x = Math.sign(c.x) * lim; } if (Math.abs(c.z) > lim) { c.vz *= -1; c.z = Math.sign(c.z) * lim; }
      c.g.position.set(c.x, 0, c.z); c.g.children.forEach((s) => { if (s.isSprite) { s.material.opacity = 0.26 + Math.sin(t * 1.6 + s.userData.ph) * 0.08; s.position.y = 1 + (s.userData.ph % 3) * 0.7 + Math.sin(t * 1.2 + s.userData.ph) * 0.25; } });
      if (state.phase === 'play' && !state.over && state.alive && !state.down && player.pos.y < 3.2 && Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < c.r) { inC = true; if (doTick) { hurt(2.5, new THREE.Vector3(c.x, 0, c.z)); } }
      if (doTick && state.phase === 'play') hazardHit(c.x, c.z, c.r, 4);
    }
    SPORE.inC = inC; if (inC) { const k = Math.pow(0.12, dt); player.vel.x *= k; player.vel.z *= k; if (!SPORE.said) { SPORE.said = true; toast('Spore cloud: damage and slowdown. Step out, or lure enemies in'); } }
  }
  if (STORM.rain) { const pa = STORM.rain.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { let y = pa.getY(i) - dt * 11; if (y < 0) y = 15 + Math.random() * 3; pa.setY(i, y); } pa.needsUpdate = true; }
  if (TH.storm && state.phase === 'play' && !state.over && NET.mode !== 'client') {
    STORM.t -= dt; STORM.gust -= dt;
    if (STORM.t <= 0) { STORM.t = 5.5 + Math.random() * 3; const a = Math.random() * 6.283, d = 4 + Math.random() * 10; const sx = Math.max(-(R - 5), Math.min(R - 5, player.pos.x + Math.cos(a) * d)), sz = Math.max(-(R - 5), Math.min(R - 5, player.pos.z + Math.sin(a) * d));
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.4, 3.1, 28), new THREE.MeshBasicMaterial({ color: 0x8ab8ff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(sx, 0.07, sz); scene.add(ring);
      STORM.list.push({ x: sx, z: sz, t: 1.5, ring, bolt: null });
      if (!STORM.said) { STORM.said = true; toast('Storm front: blue rings mark incoming lightning'); } sfx('enemyshot', 0.5); }
    if (STORM.gust <= 0) { STORM.gust = 9 + Math.random() * 5; const a = Math.random() * 6.283; player.vel.x += Math.cos(a) * 6.5; player.vel.z += Math.sin(a) * 6.5; toast('Wind gust'); sfx('zoom', 0.4); }
  }
  for (let i = STORM.list.length - 1; i >= 0; i--) { const s = STORM.list[i];
    if (!s.bolt) { s.t -= dt; s.ring.material.opacity = 0.45 + Math.abs(Math.sin(t * 9)) * 0.45;
      if (s.t <= 0) { scene.remove(s.ring); const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 30, 6), new THREE.MeshBasicMaterial({ color: 0xd8e8ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); bolt.position.set(s.x, 15, s.z); scene.add(bolt); const gl2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWTEX, color: 0xbcd4ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9, fog: false })); gl2.scale.set(9, 9, 1); gl2.position.set(s.x, 1, s.z); scene.add(gl2); s.bolt = bolt; s.gl = gl2; s.fade = 0.28; sfx('boom', 0.7); spark(new THREE.Vector3(s.x, 0.4, s.z), 0x9ac8ff, 14, 4); if (state.phase === 'play' && !state.over && Math.hypot(player.pos.x - s.x, player.pos.z - s.z) < 3.4) hurt(40, new THREE.Vector3(s.x, 0, s.z)); hazardHit(s.x, s.z, 3.4, 120); } }
    else { s.fade -= dt; s.bolt.material.opacity = Math.max(0, s.fade / 0.28); s.gl.material.opacity = Math.max(0, s.fade / 0.28) * 0.9; if (s.fade <= 0) { scene.remove(s.bolt); scene.remove(s.gl); STORM.list.splice(i, 1); } } }
  if (CACHE) { CACHE.rotation.y = t * 1.5; CACHE.position.y = 3.75 + Math.sin(t * 2) * 0.12; CACHE.visible = state.cacheW !== state.wave; if (CACHE.visible && state.alive && player.pos.y > 4.5 && Math.hypot(player.pos.x, player.pos.z) < 2.4) { state.cacheW = state.wave; const bp = new THREE.Vector3(0, 4.2, 0); applyPickup('armor', 0, bp); applyPickup('ammo', 0, bp); applyPickup('coin', 80, bp); say('SKY CACHE', 1.6, 'armor, ammo and coins from the top tier'); updateHud(); } }
PADS.forEach((pd, i) => { pd.ring.material.opacity = 0.55 + Math.sin(t * 3 + i) * 0.25; pd.ring.scale.setScalar(1 + Math.sin(t * 3 + i) * 0.06); pd.beam.material.opacity = 0.1 + Math.sin(t * 2 + i) * 0.04; }); if (RAYS) RAYS.ms.forEach((m, i) => { m.material.opacity = 0.08 + i * 0.02 + Math.sin(t * 0.7 + i * 1.9) * 0.03; }); if (globalThis._nbSky) globalThis._nbSky.rotation.y += dt * 0.006; if (FOGS) { FOGS[0].material.map.offset.x += dt * 0.004; FOGS[1].material.map.offset.y -= dt * 0.003; }
  { if (state.heatLock > 0) { state.heatLock -= dt; if (state.heatLock <= 0) { state.heatLock = 0; state.heat = 0.3; } } else if (state.heat > 0 && state.fireT <= 0) state.heat = Math.max(0, state.heat - 0.35 * dt);
    const hb = document.getElementById('heatBar'); if (hb) { const on = state.cur !== undefined && WEAPONS[state.cur] && (WEAPONS[state.cur].kind === 'arc' || WEAPONS[state.cur].kind === 'pulse') && (state.heat > 0 || state.heatLock > 0); hb.style.display = on ? 'block' : 'none'; if (on) { const h = state.heatLock > 0 ? 1 : state.heat; const f = hb.firstChild; f.style.width = (h * 100) + '%'; f.style.background = 'hsl(' + Math.round(275 - 275 * h) + ',90%,60%)'; } } }
  supplyTick(dt, t);
  if (WX.grp.visible) WX.upd(dt); reflRender(); drawRadar(); if (NET.mode !== 'client') { updateDeployables(dt); stepBots(dt); } mevTick(dt); if (BLOOM.on && BLOOM.composer) BLOOM.composer.render(); else renderer.render(scene, camera); if (SNAP.want) { SNAP.want = false; try { SNAP.save(renderer.domElement.toDataURL('image/png')); } catch (er) { toast('Photo failed'); } }
}
// =====================================================================
// CO-OP MULTIPLAYER (WebRTC via PeerJS, host-authoritative)
// =====================================================================
const KINDS = ['health', 'armor', 'ammo', 'coin', 'rage', 'haste', 'orb', 'nuke', 'magnet', 'surge', 'emp', 'od', 'ct'], TYPE_NAMES = ['grunt', 'scout', 'heavy', 'boss', 'bomber', 'sentinel', 'guardian', 'drone', 'stalker', 'splitter', 'weaver', 'bulwark', 'mender', 'charger', 'ravager', 'shifter', 'anchor', 'hexer', 'burrower', 'jammer', 'berserk', 'leech', 'skimmer'], ANIMS = ['Idle', 'Walking', 'Running', 'Punch', 'Death'];
const r2 = (v) => Math.round(v * 100) / 100;
const RDY = {};
function rdyBcast() { const s = {}; for (const pl of NET.players.values()) s[pl.pid] = RDY[pl.pid] ? 1 : 0; s[0] = RDY[0] ? 1 : 0; netBroadcast({ t: 'rdys', s }); if (window.__rdyUpdate) window.__rdyUpdate(s); }
window.__rdySet = (r) => { if (NET.mode === 'host') { RDY[0] = r ? 1 : 0; rdyBcast(); } else if (NET.mode === 'client') netSend({ t: 'rdy', r: r ? 1 : 0 }); };
window.__rdyReset = () => { for (const k of Object.keys(RDY)) delete RDY[k]; if (NET.mode === 'host') rdyBcast(); };
function netSend(m) { if (NET.hostConn && NET.hostConn.open) { try { NET.hostConn.send(m); } catch (e) {} } }
function netBroadcast(m) { if (NET.mode !== 'host') return; for (const c of NET.conns.values()) if (c.open) { try { c.send(m); } catch (e) {} } }
function netTo(pid, m) { const c = NET.conns.get(pid); if (c && c.open) { try { c.send(m); } catch (e) {} } }
// One snapshot, one serialisation per tick. It goes out on every relay server the host is
// connected to, because one free public broker drops a large share of publishes: each phone takes
// the first copy that arrives and drops the rest by the sequence number stamped on the frame.
function netBroadcastSnap(s) {
  if (NET.mode !== 'host') return;
  const sq = (NET.sq = (NET.sq || 0) + 1);
  let base = null;
  try { base = JSON.stringify(s); } catch (e) { return; }
  // v12e271: serialise once without the sequence number so two frames that carry the same world can
  // be compared. If nothing changed, the relay publish is skipped - but never for longer than 400 ms,
  // because the client's liveness watchdog would then call the link dead.
  const _now = performance.now();
  const _dupe = (NET._lastBase === base) && (_now - (NET._lastPub || 0) < 400);
  NET._lastBase = base; 
  const txt = base.length > 2 ? base.slice(0, -1) + ',"sq":' + sq + '}' : '{"sq":' + sq + '}';
  let anyRelay = false;
  for (const c of NET.conns.values()) if (c.open) {
    if (c.relay) anyRelay = true;
    else { try { c.send(txt); } catch (e) {} }
  }
  if (!anyRelay || !RELAY.host || _dupe) return;
  NET._lastPub = _now;
  const topic = 'nb7/' + RELAY.host.code + '/b';
  for (const m of relaySnapTargets()) { try { m.publish(topic, txt); } catch (e) {} }
}
function spawnX() { return NET.mode === 'solo' ? 0 : ((NET.pid % 8) - 3.5) * 3; }
function spawnZ(pid) { return (TH.spawnZ || 22) - Math.floor(pid / 8) * 3; }
function mpStatus(t) {
  // after PLAY SOLO INSTEAD the abandoned join keeps reporting for a few seconds; keep the solo answer
  if (typeof JP !== 'undefined' && JP.cancelled && !NET.joining) { $('mpStatus').textContent = 'Playing solo. Press Create room when you want to host again.'; return; }
  // after a link-opened room falls back to solo, the abandoned attempt keeps reporting transport
  // progress for a few more seconds; keep the final answer on screen instead of the stale chatter
  if (NET.fallbackMsg) { $('mpStatus').textContent = NET.fallbackMsg; return; }
  $('mpStatus').textContent = t;
}
// invite links must be public web addresses: inside the Android app the page origin is localhost, which no friend can open
const LIVE_BASE = 'https://4gmxsol-tech.github.io/Muse/neon-breach10/';
function roomBase() { const o = location, pub = /^https?:$/.test(o.protocol) && !/^(localhost|127\.|0\.0\.0\.0|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(o.hostname); return pub ? o.origin + o.pathname : LIVE_BASE; }
function genCode() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)]; return s; }
function myName() { const n = ($('nick').value || '').trim().slice(0, 12) || 'Player'; try { localStorage.setItem('nb5name', n); } catch (e) {} return n; }
function refreshLobby() {
  const via = (pid) => { const c = NET.conns.get(pid); return c ? (c.relay ? 'relay' : 'direct') : '?'; };
  const nm = (p) => p.name + (p.gone ? ' (reconnecting)' : '') + (NET.mode === 'host' ? ' [' + via(p.pid) + ']' : '');
  const names = [NET.name + ' (host)'].concat([...NET.players.values()].map(nm));
  if (NET.mode === 'client') { names.length = 0; names.push(...[...NET.players.values()].sort((a, b) => a.pid - b.pid).map((p) => nm(p) + (p.pid === 0 ? ' (host)' : ''))); names.push(NET.name + ' (you)'); }
  $('plist').innerHTML = 'Players (' + names.length + '/' + MAXP + '): ' + names.map((n) => '<b>' + n.replace(/[<>&]/g, '') + '</b>').join(', ');
  if (NET.mode === 'host') {
    const srv = RELAY.host ? RELAY.host.live.filter((m) => m.ready).length : 0;
    const nRel = [...NET.conns.values()].filter((c) => c.relay).length;
    let line = '<div style="margin-top:5px;opacity:.85">Internet relay: ' + srv + ' server' + (srv === 1 ? '' : 's') + ' connected, ' + nRel + ' player' + (nRel === 1 ? '' : 's') + ' on it.</div>';
    if (!srv) line += '<div style="color:#ff9a8a;margin-top:3px">No relay server is connected, so players who cannot connect directly will not get in. Press Retry internet relay below.</div>';
    $('plist').innerHTML += line;
    $('play').textContent = 'START CO-OP GAME (' + names.length + ' player' + (names.length > 1 ? 's' : '') + ')';
  }
}
function lobbyShow() { $('mp').open = true; $('lobby').style.display = 'block'; $('roomCode').textContent = NET.room; const link = roomBase() + '?room=' + NET.room + '&map=' + MAP; $('roomLink').value = link; drawQr($('roomQr'), link); $('mpBtns').style.display = 'none'; $('mapRow').style.display = 'none'; $('diffRow').style.display = NET.mode === 'host' ? 'block' : 'none'; refreshLobby(); }

// =====================================================================
// VOICE CHAT (WebRTC audio mesh between humans; signalling goes through the game channel)
// =====================================================================
const VC = { on: false, muted: false, ptt: false, stream: null, pcs: new Map(), peers: new Set(), els: new Map() };
const VICE = { iceServers: ICE.iceServers.concat([{ urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turns:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' }]) };
// Co-op connection chain: direct STUN first, then TURN relays (UDP, TCP/443, TLS/443), then MQTT relay servers. Free public TURN servers; verify before adding more.
const TURNS = [
  { id: 'turn-udp', ice: [{ urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443'], username: 'openrelayproject', credential: 'openrelayproject' }] },
  { id: 'turn-tcp', ice: [{ urls: ['turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' }] },
  { id: 'turn-tls', ice: [{ urls: ['turns:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' }] },
  { id: 'turn-tls2', ice: [{ urls: ['turns:freeturn.net:5349?transport=tcp', 'turns:freeturn.tel:5349?transport=tcp'], username: 'free', credential: 'free' }] },
];
try { NET.token = sessionStorage.getItem('nb10tk') || ''; } catch (e) {}
if (!NET.token) { NET.token = Math.random().toString(36).slice(2) + Date.now().toString(36); try { sessionStorage.setItem('nb10tk', NET.token); } catch (e) {} }
function buffChip() { const el = $('buffChip'); if (!el) return; const a = []; if (state.odT > 0) a.push('OVERDRIVE ' + Math.ceil(state.odT) + 's'); if (state.chT > 0) a.push('CHRONO ' + Math.ceil(state.chT) + 's'); const t = a.join('  \u00b7  '); if (el._t !== t) { el._t = t; el.textContent = t; el.style.display = t ? 'block' : 'none'; } }
function netChip(t, warn) { const el = $('netChip'); if (!el) return; el.style.display = t ? 'block' : 'none'; el.textContent = t; el.classList.toggle('warn', !!warn); }
function netUi() {
  if (NET.mode === 'host') netChip('CO-OP HOST - direct ' + relayUi.direct + ' | relay ' + relayUi.relay, relayUi.direct !== 'ok' && relayUi.relay.indexOf('ok') !== 0);
  else if (NET.mode === 'client') { const _quiet = performance.now() - (NET.lastSnap || 0);
    // v12e270: a silent connection is not a healthy one. If no frames have arrived for 3 s, say that
    // instead of showing a stale snapshot rate and ping as if everything were fine.
    if (NET.reconn > 0) netChip('CO-OP: connection lost, auto-reconnecting (try ' + NET.reconn + ')...', true);
    else if (_quiet > 3000) netChip('CO-OP: no data from the host for ' + Math.round(_quiet / 1000) + 's', true);
    else netChip('CO-OP: ' + (NET.via || 'connecting') + (NET.snapRate ? ' | ' + NET.snapRate + ' per second' : '') + (NET.rtt ? ' | ' + NET.rtt + ' ms' : ''), false); }
  else netChip(NET.joining ? 'CO-OP: connecting...' : '', false);
}
function diagStr() { return NET.diag.slice(-5).join(' | '); }
setInterval(netUi, 2000);
setInterval(() => { try { if (NET.mode === 'host' && NET.room && $('lobby') && $('lobby').style.display !== 'none') refreshLobby(); } catch (e) {} }, 2000);
setInterval(() => { if (NET.mode === 'client') { NET.snapRate = NET.snapN || 0; NET.snapN = 0; } }, 1000);
setInterval(() => { if (NET.mode === 'host' && NET.started && !state.over && NET.conns.size) { try { netBroadcastSnap(hostSnapshot()); } catch (e) {} } }, 66);
function voiceUi() {
  const b = $('micBtn'); if (!b) return; b.style.display = NET.mode === 'solo' ? 'none' : 'flex'; $('micMode').style.display = NET.mode === 'solo' || !VC.on ? 'none' : 'flex';
  const live = VC.on && !VC.muted; b.classList.toggle('live', live); b.classList.toggle('muted', VC.on && VC.muted);
  const n = [...VC.pcs.values()].filter((p) => p.connectionState === 'connected').length;
  $('micTxt').textContent = !VC.on ? 'VOICE' : VC.muted ? (VC.ptt ? 'HOLD TO TALK' : 'MUTED') : 'MIC LIVE'; $('micN').textContent = VC.on ? n + ' linked' : '';
  $('micMode').textContent = VC.ptt ? 'PTT' : 'OPEN';
}
function voiceFail(t) { say(t, 2.5); mpStatus(t); VC.on = false; voiceUi(); }
function vsend(pid, d) { if (NET.mode === 'host') netTo(pid, { t: 'sig', from: 0, d }); else netSend({ t: 'sig', to: pid, d }); }
function voicePeer(pid, on) {
  if (pid === NET.pid) return;
  if (!on) { const pc = VC.pcs.get(pid); if (pc) { try { pc.close(); } catch (e) {} VC.pcs.delete(pid); } const el = VC.els.get(pid); if (el) { el.remove(); VC.els.delete(pid); } VC.peers.delete(pid); voiceUi(); return; }
  VC.peers.add(pid); if (VC.on && NET.pid < pid) voiceCall(pid);
}
function voiceMk(pid) {
  let pc = VC.pcs.get(pid); if (pc) return pc;
  pc = new RTCPeerConnection(VICE); VC.pcs.set(pid, pc);
  VC.stream.getTracks().forEach((t) => pc.addTrack(t, VC.stream));
  pc.onicecandidate = (e) => { if (e.candidate) vsend(pid, { c: e.candidate }); };
  pc.ontrack = (e) => { let el = VC.els.get(pid); if (!el) { el = document.createElement('audio'); el.autoplay = true; el.playsInline = true; document.body.appendChild(el); VC.els.set(pid, el); } el.srcObject = e.streams[0]; el.play().catch(() => {}); };
  pc.onconnectionstatechange = () => { voiceUi(); if (pc.connectionState === 'failed') { try { pc.close(); } catch (e) {} VC.pcs.delete(pid); } };
  return pc;
}
async function voiceCall(pid) { try { if (VC.pcs.has(pid)) return; const pc = voiceMk(pid); const o = await pc.createOffer(); await pc.setLocalDescription(o); vsend(pid, { o: pc.localDescription }); } catch (e) {} }
async function voiceSig(from, d) {
  if (!VC.on || !d) return;
  try {
    if (d.o) { const pc = voiceMk(from); await pc.setRemoteDescription(d.o); const a = await pc.createAnswer(); await pc.setLocalDescription(a); vsend(from, { a: pc.localDescription }); }
    else if (d.a) { const pc = VC.pcs.get(from); if (pc) await pc.setRemoteDescription(d.a); }
    else if (d.c) { const pc = VC.pcs.get(from); if (pc) await pc.addIceCandidate(d.c); }
  } catch (e) {}
}
function voiceMute(m) { VC.muted = m; if (VC.stream) VC.stream.getAudioTracks().forEach((t) => { t.enabled = !m; }); voiceUi(); }
async function voiceJoin() {
  if (VC.on) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.RTCPeerConnection) { voiceFail('Voice needs a browser with microphone support'); return; }
  try { VC.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false }); } catch (e) { voiceFail('Microphone blocked. Allow the mic in your browser settings.'); return; }
  VC.on = true; voiceMute(VC.ptt);
  if (NET.mode === 'host') { NET.voice.add(0); netBroadcast({ t: 'vj', pid: 0, on: 1 }); VC.peers.forEach((p) => { if (NET.pid < p) voiceCall(p); }); }
  else netSend({ t: 'vj', on: 1 });
  voiceUi(); say('Voice chat on', 1.6);
}
(function voiceInit() {
  const b = $('micBtn'); if (!b) return;
  b.addEventListener('click', () => { if (!VC.on) voiceJoin(); else if (!VC.ptt) voiceMute(!VC.muted); });
  b.addEventListener('pointerdown', () => { if (VC.on && VC.ptt) voiceMute(false); });
  const up = () => { if (VC.on && VC.ptt && !VC.muted) voiceMute(true); };
  b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
  $('micMode').addEventListener('click', () => { VC.ptt = !VC.ptt; if (VC.on) voiceMute(VC.ptt); voiceUi(); });
  addEventListener('keydown', (e) => { if (e.code === 'KeyV' && !e.repeat && VC.on) { if (VC.ptt) voiceMute(false); else voiceMute(!VC.muted); } });
  addEventListener('keyup', (e) => { if (e.code === 'KeyV' && VC.on && VC.ptt) voiceMute(true); });
  setInterval(voiceUi, 1500);
})();

// =====================================================================
// CLASSES, REVIVE, SCOREBOARD, PROGRESSION, LEADERBOARD
// =====================================================================
let revHold = false;
function healPulse(x, z, a) { spark(new THREE.Vector3(x, 1, z), 0x5dff9a, 30, 7); if (state.down || state.hp <= 0 || state.over) return; if (Math.hypot(player.pos.x - x, player.pos.z - z) < ((state.skills && state.skills.medic_rad) ? 18 : 13)) { state.hp = Math.min(state.maxHp, state.hp + a); floatText(player.pos.clone().setY(1.2), '+' + a, 'k'); updateHud(); } }
function wardenNova() {
  const px = player.pos.x, pz = player.pos.z, RR = (TH.R || 38) - 2;
  for (const e of enemies) {
    if (e.dead || e.type === 'boss') continue; const dx = e.root.position.x - px, dz = e.root.position.z - pz, dist = Math.hypot(dx, dz); if (dist > ((state.skills && state.skills.warden_rad) ? 14 : 11)) continue;
    const nx = dist > 0.1 ? dx / dist : 1, nz = dist > 0.1 ? dz / dist : 0; e.stunT = Math.max(e.stunT || 0, 1);
    let n = 0; const push = () => { if (e.dead || n++ >= ((state.skills && state.skills.warden_pow) ? 10 : 7)) return; const x = e.root.position.x + nx, z = e.root.position.z + nz; if (Math.hypot(x, z) < RR) { e.root.position.x = x; e.root.position.z = z; } setTimeout(push, 35); }; push();
    damageEnemy(e, ((state.skills && state.skills.warden_pow) ? 35 : 25) * dmgMul(), false, e.root.position.clone().setY(1.1), true);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.965, 1, 64), new THREE.MeshBasicMaterial({ color: 0x66e8ff, transparent: true, opacity: 0.6, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(px, 0.15, pz); scene.add(ring);
  let k = 0; const grow = () => { k += 1; ring.scale.setScalar((1 + k * 0.85) * ((state.skills && state.skills.warden_rad) ? 1.27 : 1)); ring.material.opacity = Math.max(0, 0.6 - k * 0.045); if (k > 13) { scene.remove(ring); ring.geometry.dispose(); ring.material.dispose(); } else setTimeout(grow, 30); }; grow();
  sfx('boom', 0.7); player.shake = Math.max(player.shake || 0, 0.4);
}
function abCd() { const s = state.skills || {}; return 25 * (s[(state.cls || '') + '_cd'] ? 0.8 : 1); }
function voltChain() {
  const pool = enemies.filter((e) => !e.dead && Math.hypot(e.root.position.x - player.pos.x, e.root.position.z - player.pos.z) < 16).sort((a, b) => Math.hypot(a.root.position.x - player.pos.x, a.root.position.z - player.pos.z) - Math.hypot(b.root.position.x - player.pos.x, b.root.position.z - player.pos.z)).slice(0, (state.skills && state.skills.volt_chain) ? 8 : 6);
  let prev = new THREE.Vector3(player.pos.x, player.pos.y - 0.5, player.pos.z);
  for (const e of pool) {
    const p = e.root.position.clone().setY(1.2 * (e.scale || 1)); const pts = [prev.clone()];
    for (let k = 1; k < 5; k++) { const q = prev.clone().lerp(p, k / 5); q.x += (Math.random() - 0.5) * 0.7; q.y += (Math.random() - 0.5) * 0.7; q.z += (Math.random() - 0.5) * 0.7; pts.push(q); } pts.push(p.clone());
    const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xbff4ff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); ln.frustumCulled = false; scene.add(ln);
    let o = 1; const fade = () => { o -= 0.12; ln.material.opacity = Math.max(0, o); if (o <= 0) { scene.remove(ln); ln.geometry.dispose(); ln.material.dispose(); } else setTimeout(fade, 40); }; setTimeout(fade, 60);
    spark(p, 0x9fe8ff, 8, 5); e.stunT = Math.max(e.stunT || 0, 1.2); damageEnemy(e, ((state.skills && state.skills.volt_dmg) ? 55 : 45) * dmgMul(), false, p, true); prev = p;
  }
  if (!pool.length) say('CHAIN', 1, 'no enemies in range'); else { sfx('shieldbreak', 0.6); player.shake = Math.max(player.shake || 0, 0.2); }
}
function useAbility() {
  if (!state.alive || state.over || state.abT > 0 || state.phase !== 'play') return;
  const c = state.cls || 'assault'; state.abMax = abCd(); state.abT = state.abMax;
  if (c === 'engineer') { if (NET.mode === 'client') { camera.getWorldDirection(_pd); let t2 = 7; if (_pd.y < -0.01) t2 = Math.max(2, Math.min(14, -camera.position.y / _pd.y)); netSend({ t: 'deploy', k: 'turret', x: Math.max(-R + 1, Math.min(R - 1, camera.position.x + _pd.x * t2)), z: Math.max(-R + 1, Math.min(R - 1, camera.position.z + _pd.z * t2)) }); say('Turret requested', 1.2); return; } camera.getWorldDirection(_pd); let t = 7; if (_pd.y < -0.01) t = Math.max(2, Math.min(14, -camera.position.y / _pd.y)); deploy('turret', Math.max(-R + 1, Math.min(R - 1, camera.position.x + _pd.x * t)), Math.max(-R + 1, Math.min(R - 1, camera.position.z + _pd.z * t))); }
  else if (c === 'volt') { voltChain(); }
  else if (c === 'warden') { wardenNova(); }
  else if (c === 'trapper') { const RR = R - 1; const _mn = (state.skills && state.skills.trapper_cnt) ? 8 : 6; for (let i = 0; i < _mn; i++) { const a = i / _mn * 6.2832 + Math.random() * 0.3, x = Math.max(-RR, Math.min(RR, player.pos.x + Math.cos(a) * 6)), z = Math.max(-RR, Math.min(RR, player.pos.z + Math.sin(a) * 6)); if (NET.mode === 'client') netSend({ t: 'deploy', k: 'mine', x, z }); else deploy('mine', x, z); } }
  else if (c === 'ranger') { let n = 0; for (const e of enemies) { if (e.dead) continue; if (Math.hypot(e.root.position.x - player.pos.x, e.root.position.z - player.pos.z) < 18) { e.markT = (state.skills && state.skills.ranger_mark) ? 9 : 6; n++; spark(e.root.position.clone().setY(1.7 * e.scale), 0xffe040, 6, 4); } } say('MARKED ' + n, 1.2, n ? (state.skills && state.skills.ranger_bonus ? 'marked enemies take +45% damage' : 'marked enemies take +30% damage') : 'no enemies in range'); }
  else if (c === 'reaper') { state.harvT = (state.skills && state.skills.reaper_dur) ? 9 : 6; sfx('powerup', 0.7); sfx('latch', 0.5); say('HARVEST', 1.4, 'every kill heals you, and you run faster'); spark(new THREE.Vector3(player.pos.x, 1.2, player.pos.z), 0xe04060, 22, 6); }
  else if (c === 'ronin') { const _dur = (state.skills && state.skills.ronin_dur) ? 5 : 3.5; state.stormT = _dur; state._stormK = 0; sfx('blade', 0.7); say('BLADESTORM', 1.4, 'spinning storm: cuts all around you, +40% speed'); const rr = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xff5a8a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); rr.rotation.x = -Math.PI / 2; rr.position.set(player.pos.x, 0.15, player.pos.z); scene.add(rr); fx.push({ m: rr, v: new THREE.Vector3(), life: 0.6, grav: 0, still: true, fadeT: 0.6, s0: 1.4 }); }
  else if (c === 'swarm') { const _n = (state.skills && state.skills.swarm_n) ? 12 : 8; for (let i = 0; i < _n; i++) { const a = i / _n * 6.283 + Math.random() * 0.2, dir = new THREE.Vector3(Math.cos(a) * 0.8, 0.55, Math.sin(a) * 0.8).normalize(); launchHornet(player.pos.clone().add(new THREE.Vector3(Math.cos(a) * 0.8, 1.4, Math.sin(a) * 0.8)), dir, true); } sfx('boom', 0.4); say('HIVE', 1.4, _n + ' homing hornets released'); const rr = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffa83a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); rr.rotation.x = -Math.PI / 2; rr.position.set(player.pos.x, 0.15, player.pos.z); scene.add(rr); fx.push({ m: rr, v: new THREE.Vector3(), life: 0.6, grav: 0, still: true, fadeT: 0.6, s0: 1.6 }); }
  else if (c === 'grav') { const _R = (state.skills && state.skills.grav_r) ? 32 : 22, _D = 25 * ((state.skills && state.skills.grav_pow) ? 2.4 : 1); let _n = 0; if (NET.mode !== 'client') for (const e of enemies) { if (e.dead || e.fly) continue; const dx = e.root.position.x - player.pos.x, dz = e.root.position.z - player.pos.z, dd = Math.hypot(dx, dz); if (dd > _R || dd < 0.5) continue; _n++; if (e.type !== 'boss') { const to = Math.max(4, dd * 0.35), sx0 = e.root.position.x, sz0 = e.root.position.z, tx0 = player.pos.x + dx / dd * to, tz0 = player.pos.z + dz / dd * to; let _k = 0; const _sl = () => { if (e.dead) return; _k++; e.root.position.x = sx0 + (tx0 - sx0) * _k / 7; e.root.position.z = sz0 + (tz0 - sz0) * _k / 7; if (_k >= 7) collide(e.root.position, e.radius, 0); else setTimeout(_sl, 35); }; _sl(); } e.stunT = Math.max(e.stunT || 0, e.type === 'boss' ? 1 : 2); damageEnemy(e, _D * dmgMul(), false, e.root.position.clone().setY(1), true); } sfx('boom', 0.5); say('PULL', 1.4, _n + ' enemies dragged in'); spark(new THREE.Vector3(player.pos.x, 0.8, player.pos.z), 0xb070ff, 30, 9); for (let q = 0; q < 3; q++) { const rr = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xb070ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); rr.rotation.x = -Math.PI / 2; rr.position.set(player.pos.x, 0.2 + q * 0.05, player.pos.z); scene.add(rr); fx.push({ m: rr, v: new THREE.Vector3(), life: 0.5 + q * 0.12, grav: 0, still: true, fadeT: 0.5 + q * 0.12, s0: _R * (0.45 - q * 0.1) }); } }
  else if (c === 'quake') { const _R = (state.skills && state.skills.quake_r) ? 19 : 14, _D = 90 * ((state.skills && state.skills.quake_pow) ? 1.5 : 1); let _n = 0; if (NET.mode !== 'client') for (const e of enemies) { if (e.dead || e.fly) continue; const dx = e.root.position.x - player.pos.x, dz = e.root.position.z - player.pos.z, dd = Math.hypot(dx, dz); if (dd > _R) continue; _n++; damageEnemy(e, _D * dmgMul(), false, e.root.position.clone().setY(1), true); if (!e.dead) { if (e.type !== 'boss') e.stunT = Math.max(e.stunT || 0, 2.5); const k = e.type === 'boss' ? 0 : 5 / Math.max(dd, 1); e.root.position.x += dx * k; e.root.position.z += dz * k; } } sfx('boom', 0.7); say('SLAM', 1.4, _n + ' enemies hit'); spark(new THREE.Vector3(player.pos.x, 0.4, player.pos.z), 0xd0a060, 30, 9); for (let q = 0; q < 3; q++) { const rr = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: q ? 0xffe0a0 : 0xd0a060, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); rr.rotation.x = -Math.PI / 2; rr.position.set(player.pos.x, 0.15 + q * 0.05, player.pos.z); scene.add(rr); fx.push({ m: rr, v: new THREE.Vector3(), life: 0.7, grav: 0, still: true, fadeT: 0.7, s0: 2 + q * 2 }); } }
  else if (c === 'alch') { const _ar = (state.skills && state.skills.alch_rad) ? 17 : 12, _ad = (state.skills && state.skills.alch_dur) ? 9 : 6; let _an = 0; for (const e of enemies) { if (e.dead) continue; if (Math.hypot(e.root.position.x - player.pos.x, e.root.position.z - player.pos.z) < _ar) { e.psnT = _ad; _an++; spark(e.root.position.clone().setY(1.2), 0x7aff3a, 8, 4); } } sfx('boom', 0.5); say('TOXIC FLASK', 1.4, _an + ' poisoned: 24 dps and slowed'); const rr = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x7aff3a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); rr.rotation.x = -Math.PI / 2; rr.position.set(player.pos.x, 0.15, player.pos.z); rr.scale.setScalar(_ar * 0.5); scene.add(rr); fx.push({ m: rr, v: new THREE.Vector3(), life: 0.7, grav: 0, still: true, fadeT: 0.7, s0: _ar * 0.5 }); }
  else if (c === 'cryo') { const _rad = (state.skills && state.skills.cryo_rad) ? 15 : 11, _dur = (state.skills && state.skills.cryo_dur) ? 5 : 3; let n = 0; for (const e of enemies) { if (e.dead) continue; if (Math.hypot(e.root.position.x - player.pos.x, e.root.position.z - player.pos.z) < _rad) { e.stunT = Math.max(e.stunT || 0, e.type === 'boss' ? _dur * 0.4 : _dur); n++; spark(e.root.position.clone().setY(1.4 * e.scale), 0x9ae8ff, 8, 5); } } for (let k = 0; k < 28; k++) { const a = k / 28 * 6.283; spark(new THREE.Vector3(player.pos.x + Math.cos(a) * (_rad - 1), 0.4, player.pos.z + Math.sin(a) * (_rad - 1)), 0x9ae8ff, 3, 3); } const rr = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x9ae8ff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); rr.rotation.x = -Math.PI / 2; rr.position.set(player.pos.x, 0.15, player.pos.z); scene.add(rr); fx.push({ m: rr, v: new THREE.Vector3(), life: 0.6, grav: 0, still: true, fadeT: 0.6, s0: _rad / 3.6 }); say('FROZEN ' + n, 1.2, n ? 'stopped cold' : 'no enemies in range'); }
  else if (c === 'warp') { const _rng = (state.skills && state.skills.warp_rng) ? 13 : 9, _dmg = (state.skills && state.skills.warp_dmg) ? 55 : 35;
    const dx = -Math.sin(player.yaw), dz = -Math.cos(player.yaw);
    const _free = (x, z) => { if (Math.hypot(x, z) > R - 1.5) return false; for (const cl of colliders) if (cl.maxX > x - 0.45 && cl.minX < x + 0.45 && cl.maxZ > z - 0.45 && cl.minZ < z + 0.45) return false; return true; };
    let d = 1.2; for (let dd = 1.2; dd <= _rng; dd += 0.4) if (_free(player.pos.x + dx * dd, player.pos.z + dz * dd)) d = dd;
    const _fx = player.pos.x, _fz = player.pos.z, tx = _fx + dx * d, tz = _fz + dz * d;
    spark(new THREE.Vector3(_fx, 1.2, _fz), 0xc080ff, 16, 6);
    player.pos.set(tx, 1.7, tz); player.vel.y = 0;
    spark(new THREE.Vector3(tx, 1.2, tz), 0xc080ff, 22, 7);
    tracer(new THREE.Vector3(_fx, 1.3, _fz), new THREE.Vector3(tx, 1.3, tz), 0xc080ff);
    const rr = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xc080ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); rr.rotation.x = -Math.PI / 2; rr.position.set(tx, 0.15, tz); scene.add(rr); fx.push({ m: rr, v: new THREE.Vector3(), life: 0.5, grav: 0, still: true, fadeT: 0.5, s0: 3 / 3.6 });
    sfx('surge', 0.7);
    let n = 0; for (const e of enemies) { if (e.dead) continue; if (Math.hypot(e.root.position.x - tx, e.root.position.z - tz) < 3) { damageEnemy(e, _dmg, false, e.root.position.clone().setY(1), true); n++; } }
    say('BLINK', 1, n ? 'exit blast hit ' + n : Math.round(d) + 'm through the breach'); }
  else if (c === 'ghost') state.cloakT = (state.skills && state.skills.ghost_dur) ? 8 : 5;
  else if (c === 'pyro') { for (const e of enemies) { if (e.dead) continue; if (Math.hypot(e.root.position.x - player.pos.x, e.root.position.z - player.pos.z) < ((state.skills && state.skills.pyro_rad) ? 12 : 9)) { e.burn = 4; damageEnemy(e, ((state.skills && state.skills.pyro_pow) ? 45 : 30) * dmgMul(), false, e.root.position.clone().setY(1.2 * e.scale), true); } } for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283; spark(new THREE.Vector3(player.pos.x + Math.cos(a) * ((state.skills && state.skills.pyro_rad) ? 11 : 8), 0.4, player.pos.z + Math.sin(a) * ((state.skills && state.skills.pyro_rad) ? 11 : 8)), 0xff7a20, 3, 3); } }
  else if (c === 'assault') state.hasteT = (state.skills && state.skills.assault_dur) ? 9 : 6; else if (c === 'sniper') state.rageT = (state.skills && state.skills.sniper_dur) ? 9 : 6; else if (c === 'tank') state.drT = (state.skills && state.skills.tank_dur) ? 9 : 6;
  else if (c === 'medic') { healPulse(player.pos.x, player.pos.z, (state.skills && state.skills.medic_heal) ? 60 : 40); const m = { t: 'pulse', x: r2(player.pos.x), z: r2(player.pos.z) }; if (NET.mode === 'client') netSend(m); else if (NET.mode === 'host') netBroadcast(m); }
  sfx('powerup'); say((CLS[c] || CLS.assault).ab, 1.2); updateHud();
}
function reviveInPlace() { if (!state.down) return; state.down = false; state.hp = Math.round(state.maxHp * 0.5); state.alive = state.phase === 'play'; say('REVIVED', 2, 'Back in the fight'); sfx('powerup'); updateHud(); }
function hostRevive(t, by) { stat(by).r++; if (t === 0) reviveInPlace(); else { const pl = NET.players.get(t); if (pl) { pl.alive = true; pl.hp = 50; } netTo(t, { t: 'revive' }); } }
function classTick(dt) {
  if (NET.mode !== 'client') for (const e of enemies) { if (!(e.psnT > 0)) { if (e._psnM) { scene.remove(e._psnM); e._psnM.material.dispose(); e._psnM = null; } continue; } if (e.dead) { e.psnT = 0; state.coins += 3; floatText(e.root.position.clone().setY(1.8), '+3 TOXIN', 'k'); if (e._psnM) { scene.remove(e._psnM); e._psnM.material.dispose(); e._psnM = null; } const _px = e.root.position.x, _pz = e.root.position.z; let _sp = 0; for (const o of enemies) { if (o.dead || o === e || o.psnT > 0) continue; if (Math.hypot(o.root.position.x - _px, o.root.position.z - _pz) < 5) { o.psnT = 4; _sp++; spark(o.root.position.clone().setY(1.2), 0x7aff3a, 8, 4); } } if (_sp) floatText(e.root.position.clone().setY(2.6), 'TOXIN SPREAD x' + _sp, 'k'); continue; } if (!e._psnM) { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x7aff3a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.rotation.x = -Math.PI / 2; scene.add(m); e._psnM = m; } e._psnM.position.set(e.root.position.x, 0.12, e.root.position.z); e._psnM.scale.setScalar((1.1 + 0.15 * Math.sin(performance.now() / 120)) * (e.scale || 1) * 1.2); e.psnT -= dt; e.slowT = performance.now() + 260; damageEnemy(e, 24 * dt * dmgMul(), false, e.root.position.clone().setY(1.1 * e.scale), true); e._psnK = (e._psnK || 0) - dt; if (e._psnK <= 0) { e._psnK = 0.3; spark(e.root.position.clone().setY(1.6 * e.scale), 0x7aff3a, 2, 2); } }
  if (state.harvT > 0) { state.harvT -= dt; if (state.harvT <= 0) say('HARVEST OVER', 0.9); }
  if (state.stormT > 0) {
    state.stormT -= dt; state._stormK = (state._stormK || 0) - dt;
    const _sd = (state.skills && state.skills.ronin_dmg) ? 65 : 45;
    if (NET.mode !== 'client') for (const e of enemies) { if (e.dead) continue; if (Math.hypot(e.root.position.x - player.pos.x, e.root.position.z - player.pos.z) < 4.5) damageEnemy(e, _sd * dt * dmgMul(), false, e.root.position.clone().setY(1.1 * e.scale), true); }
    if (state._stormK <= 0) { state._stormK = 0.14; const _sa = Math.random() * 6.283; spark(new THREE.Vector3(player.pos.x + Math.cos(_sa) * 2.2, 1.1 + Math.random(), player.pos.z + Math.sin(_sa) * 2.2), 0xff5a8a, 3, 3); sfx('blade', 0.22); }
    if (state.stormT <= 0) say('STORM OVER', 0.9);
  }
  if (state.chT > 0) { state.chT -= dt; if (NET.mode !== 'client') { const u = performance.now() + 400; for (const e of enemies) if (!e.dead && e.slowT && e.slowT < u) e.slowT = u; } } buffChip(); if (state.jamT > 0) state.jamT -= dt; if (state.abT > 0 && !(state.jamT > 0)) state.abT -= dt * (state.odT > 0 ? 4 : 1); if (state.odT > 0) state.odT -= dt; if (state.drT > 0) state.drT -= dt; if (state.cloakT > 0) state.cloakT -= dt; document.body.classList.toggle('cloak', state.cloakT > 0); document.body.classList.toggle('abact', state.drT > 0 || state.hasteT > 0 || state.rageT > 0 || state.cloakT > 0);
  if (state.cls === 'medic' && state.hp > 0 && state.hp < state.maxHp) state.hp = Math.min(state.maxHp, state.hp + dt);
  if ((save.meta.perm.reg || 0) > 0 && state.hp > 0 && state.hp < state.maxHp) state.hp = Math.min(state.maxHp, state.hp + dt * 0.3 * save.meta.perm.reg);
  let tgt = null;
  if (NET.mode !== 'solo' && !state.down) { let bd = 3.4; for (const pl of NET.players.values()) { if (pl.alive || pl.pid === NET.pid) continue; const d = Math.hypot(pl.pos.x - player.pos.x, pl.pos.z - player.pos.z); if (d < bd) { bd = d; tgt = pl; } } }
  if (tgt && (keys[BINDS.revive] || revHold)) { state.revT += dt / (state.cls === 'medic' ? 1.5 : 3); if (state.revT >= 1) { state.revT = 0; tgt.alive = true; ACHX.rev = 1; if (NET.mode === 'client') netSend({ t: 'rev', pid: tgt.pid }); else hostRevive(tgt.pid, 0); } } else state.revT = Math.max(0, state.revT - dt * 2);
  const rp = $('revP'); if (rp) { rp.style.display = tgt ? 'block' : 'none'; if (tgt) { rp.firstElementChild.textContent = (IS_TOUCH ? 'Hold REVIVE: ' : 'Hold E to revive ') + tgt.name; rp.lastElementChild.firstElementChild.style.width = Math.round(state.revT * 100) + '%'; } }
  const rb = $('revBtn'); if (rb) rb.style.display = tgt && IS_TOUCH ? 'block' : 'none';
  const ab = $('abBtn'); if (ab) { ab.style.display = state.phase === 'play' ? 'flex' : 'none'; const c = CLS[state.cls] || CLS.assault; $('abName').textContent = c.ab; const t = state.abT > 0 ? (state.jamT > 0 ? 'JAMMED' : Math.ceil(state.abT) + 's') : (state.drT > 0 ? 'ACTIVE' : 'READY'); if ($('abCd').textContent !== t) $('abCd').textContent = t; ab.classList.toggle('rdy', state.abT <= 0); ab.classList.toggle('jam', state.jamT > 0 && state.abT > 0); const _sk = state.skills || {}; ab.classList.toggle('skilled', Object.keys(_sk).some((k) => k.indexOf((state.cls || '') + '_') === 0)); const _k = state.abT > 0 ? 1 - state.abT / (state.abMax || 25) : 1; const _bg = _k >= 1 ? 'rgba(15,12,24,.8)' : 'conic-gradient(rgba(255,178,90,.55) ' + Math.round(_k * 360) + 'deg, rgba(15,12,24,.85) 0deg)'; if (ab.style.background !== _bg) ab.style.background = _bg; }
  const mi = $('musInd'); if (mi) { mi.classList.toggle('on', !!(settings.music && AC && AC.state === 'running')); mi.classList.toggle('boss', !!enemies.find((o) => o.type === 'boss' && !o.dead)); }
}
function pvpShot(origin, dir, maxD) {
  if (!isPvp()) return null; let best = null;
  for (const pl of NET.players.values()) {
    if (pl.pid === NET.pid || !pl.alive) continue; if (isTeams() && pvpTeam(pl.pid) === pvpTeam(NET.pid || 0)) continue;
    const cx = pl.pos.x - origin.x, cy = (pl.pos.y - 0.75) - origin.y, cz = pl.pos.z - origin.z;
    const t = cx * dir.x + cy * dir.y + cz * dir.z; if (t < 0.5 || t > maxD) continue;
    const px = origin.x + dir.x * t, py = origin.y + dir.y * t, pz = origin.z + dir.z * t;
    const d = Math.hypot(pl.pos.x - px, (pl.pos.y - 0.75) - py, pl.pos.z - pz); if (d > 0.85) continue;
    if (!best || t < best.t) best = { pl, t, head: py > pl.pos.y - 0.35, point: new THREE.Vector3(px, py, pz) };
  }
  return best;
}
function pvpDamage(pv, dmg) {
  hitMarker(pv.head); sfx(pv.head ? 'headshot' : 'hit', 0.6); spark(pv.point, 0xff7a3d, pv.head ? 9 : 5, 4); floatText(pv.point, Math.round(dmg) + (pv.head ? '!' : ''), pv.head ? 'h' : '');
  const d = Math.round(dmg);
  if (NET.mode === 'host') netTo(pv.pl.pid, { t: 'hurt', n: d, x: player.pos.x, z: player.pos.z, by: 0 });
  else netSend({ t: 'phit', pid: pv.pl.pid, d, h: pv.head ? 1 : 0 });
}
function pvpDown() {
  state.down = true; state.hp = 0; state.alive = false; setZoom(false); tc.fire = false; mouseDown = false; sfx('lose', 0.5);
  const by = state.lastBy != null ? state.lastBy : null; state.lastBy = null;
  say('ELIMINATED', 3, (by != null ? 'by ' + pvpName(by) + ' - ' : '') + 'Respawning...'); updateHud();
  if (NET.mode === 'client') netSend({ t: 'pdead', by }); else pvpScore(by, 0);
  state.respawnT = 3.5;
}
function pvpRespawn() {
  if (state.over) return;
  state.down = false; state.hp = state.maxHp; state.armor = 0; refillAmmo(); state.alive = state.phase === 'play';
  player.pos.set(spawnX() + (Math.random() - 0.5) * 10, 1.7, spawnZ(NET.pid || 0) + (Math.random() - 0.5) * 10); player.vel.set(0, 0, 0);
  say('BACK IN THE FIGHT', 1.6); sfx('powerup'); updateHud();
}
function pvpRows() {
  const S = NET.pvp ? NET.pvp.sc : {}; const g = (p) => (S[p] || { k: 0, d: 0 });
  const tp = (p) => (isTeams() ? (pvpTeam(p) ? 'B · ' : 'A · ') : '');
  const rows = [[0, tp(0) + (NET.name || 'Host'), settings.cls, g(0).k, g(0).d]];
  for (const p of NET.players.values()) rows.push([p.pid, tp(p.pid) + p.name, p.cls || 'assault', g(p.pid).k, g(p.pid).d]);
  return rows;
}
function pvpTable(rows) {
  if (!rows || !rows.length) return ''; const best = Math.max(...rows.map((r) => r[3]));
  return '<table class="sb"><tr><th>Player</th><th>Class</th><th>Kills</th><th>Deaths</th></tr>' + rows.slice().sort((a, b) => b[3] - a[3]).map((r) => '<tr' + (r[3] === best && best > 0 ? ' class="mvp"' : '') + '><td>' + String(r[1]).replace(/[<>&]/g, '') + '</td><td>' + ((CLS[r[2]] || CLS.assault).n) + '</td><td>' + r[3] + '</td><td>' + r[4] + '</td></tr>').join('') + '</table>';
}
function pvpScore(k, v) {
  if (!NET.pvp) NET.pvp = { end: performance.now() + 300000, target: 10, sc: {} };
  const S = NET.pvp.sc; const g = (p) => (S[p] = S[p] || { k: 0, d: 0 });
  g(v).d++; const ok = k != null && k !== v && (k === 0 || NET.players.has(k)) && (!isTeams() || pvpTeam(k) !== pvpTeam(v)); if (ok) g(k).k++;
  const feed = ok ? pvpName(k) + ' eliminated ' + pvpName(v) : pvpName(v) + ' fell';
  netBroadcast({ t: 'pscore', rows: pvpRows(), feed });
  say(feed, 1.8); state.pk = g(0).k; updateHud();
  if (ok) {
    if (isTeams()) { let tk = 0; for (const key in S) if (pvpTeam(key) === pvpTeam(k)) tk += S[key].k; if (tk >= NET.pvp.target) pvpEnd(null, pvpTeam(k)); }
    else if (g(k).k >= NET.pvp.target) pvpEnd(k);
  }
}
function pvpLeader() {
  const rows = pvpRows();
  if (isTeams()) { let a = 0, b = 0; for (const r of rows) { if (pvpTeam(r[0])) b += r[3]; else a += r[3]; } return { team: a >= b ? 0 : 1 }; }
  let w = 0, bk = -1; for (const r of rows) if (r[3] > bk) { bk = r[3]; w = r[0]; } return { pid: w };
}
function pvpEnd(winnerPid, team) {
  if (state.over) return; const rows = pvpRows(); const wname = (team != null ? 'TEAM ' + (team ? 'B' : 'A') : pvpName(winnerPid).toUpperCase()) + ' WINS';
  netBroadcast({ t: 'over', pvp: 1, rows, wname, target: NET.pvp ? NET.pvp.target : 10 });
  state.over = true; state.alive = false; state.phase = 'over'; state.respawnT = 0; setZoom(false); if (document.exitPointerLock) document.exitPointerLock(); tc.fire = false; mouseDown = false; setMusic(false); sfx('win');
  showMenu(wname, 'PvP arena - first to ' + (NET.pvp ? NET.pvp.target : 10) + ' kills.<br>' + pvpTable(rows), 'BACK TO LOBBY', true);
}
window.__sbRows = () => sbRows(); window.__netBc = (m) => netBroadcast(m);
function sbRows() { const rows = [[NET.name || 'Host', settings.cls, stat(0).k, stat(0).d, stat(0).r]]; for (const p of NET.players.values()) { const x = stat(p.pid); rows.push([p.name, p.cls || 'assault', x.k, x.d, x.r]); } return rows; }
function sbTable(rows) {
  if (!rows || !rows.length) return ''; const best = Math.max(...rows.map((r) => r[3]));
  return '<table class="sb"><tr><th>Player</th><th>Class</th><th>Kills</th><th>Damage</th><th>Revives</th></tr>' + rows.slice().sort((a, b) => b[3] - a[3]).map((r) => '<tr' + (r[3] === best && best > 0 ? ' class="mvp"' : '') + '><td>' + String(r[0]).replace(/[<>&]/g, '') + '</td><td>' + ((CLS[r[1]] || CLS.assault).n) + '</td><td>' + r[2] + '</td><td>' + r[3] + '</td><td>' + r[4] + '</td></tr>').join('') + '</table>';
}
function renderSb(rows) { const b = $('sbBox'); if (b) b.innerHTML = rows && rows.length ? '<div class="sec">Round scoreboard</div>' + sbTable(rows) : ''; }
function awardCores(win, wave, score) {
  const c = Math.floor(score / 40) + wave * 4 + (win ? 50 : 0); save.meta.cores += c;
  save.meta.board.push({ s: score, w: wave, m: gameMode()[0].toUpperCase(), map: MAP, d: settings.diff, c: state.cls || settings.cls, n: NET.mode === 'solo' ? 1 : NET.count(), t: Date.now() });
  const _ent = save.meta.board[save.meta.board.length - 1]; save.meta.board.sort((a, b) => b.s - a.s); const _rA = save.meta.board.indexOf(_ent) + 1; save.meta.board.length = Math.min(save.meta.board.length, 10);
  state._rk = ''; if (_rA > 0 && _rA <= 10) state._rk = '<br>Rank <b>#' + _rA + '</b> on this device\'s top 10';
  if (isDaily()) { const db = save.meta.dboard || (save.meta.dboard = []), day = dayKey(); const e2 = { day, s: score, w: wave, win: !!win, c: state.cls || settings.cls, t: Date.now() }; db.push(e2); const cut = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10); save.meta.dboard = db.filter((r) => r.day >= cut).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.s - a.s)); const today = save.meta.dboard.filter((r) => r.day === day), rk = today.indexOf(e2) + 1; if (rk > 0) state._rk = '<br>Rank <b>#' + rk + '</b> of ' + Math.min(today.length, 10) + ' on today\'s Daily board (this device)'; save.meta.dboard = save.meta.dboard.filter((r) => r.day !== day || today.indexOf(r) < 10); }
  persist(); return c;
}
function renderMeta() {
  const q = (id) => document.getElementById(id); if (!q('permGrid')) return;
  renderCosmetics(); { const mb = q('masteryBox'); if (mb) { const wk = save.meta.wkills || {}; const ids = Object.keys(WEAPONS).filter((k) => wk[k] > 0 || WEAPONS[k].kind !== 'turret'); mb.innerHTML = ids.map((k) => { const n = wk[k] || 0, t = mTier(n), nx = MTIERS.slice().reverse().find((x) => n < x[0]); return '<div class="mr"><span>' + WEAPONS[k].name + '</span><i style="background:' + (t ? t[2] : '#555') + '"></i><b>' + n + (nx ? ' / ' + nx[0] : ' MAX') + '</b><em>' + (t ? t[1] : '') + '</em></div>'; }).join(''); } }
  q('coresN').textContent = save.meta.cores + ' cores';
  q('permGrid').innerHTML = ['OFFENSE', 'DEFENSE', 'UTILITY'].map((br) => '<div class="permBr">' + br + ' TREE</div>' + PERMS.filter((x) => x.br === br).map((p) => { const l = save.meta.perm[p.k] || 0, mx = l >= p.max, cost = p.cost(l), locked = p.req && !(save.meta.perm[p.req] > 0); return '<button class="chip perm" data-p="' + p.k + '"' + (mx || locked || save.meta.cores < cost ? ' disabled' : '') + '><b>' + p.n + '</b> ' + l + '/' + p.max + '<small>' + p.d + (locked ? ' (needs ' + PERMS.find((x) => x.k === p.req).n + ')' : mx ? ' (max)' : ' - ' + cost + ' cores') + '</small></button>'; }).join('')).join('');
  q('permGrid').querySelectorAll('.perm').forEach((b) => b.addEventListener('click', () => { const p = PERMS.find((x) => x.k === b.dataset.p), l = save.meta.perm[p.k] || 0, cost = p.cost(l); if (l >= p.max || save.meta.cores < cost || (p.req && !(save.meta.perm[p.req] > 0))) return; save.meta.cores -= cost; save.meta.perm[p.k]++; persist(); sfx('powerup', 0.5); renderMeta(); }));
  document.querySelectorAll('#clsRow .chip').forEach((b) => b.classList.toggle('on', b.dataset.c === settings.cls));
  { const dc = dailyCh(), ch = (save.meta.ch && save.meta.ch.day === dayKey()) ? save.meta.ch : { prog: {}, done: {} }; q('chBox').innerHTML = dc.map((c) => { const dn = ch.done[c.id], p = Math.min(c.t, ch.prog[c.id] || 0); return '<div class="chal' + (dn ? ' chdone' : '') + '"><b>' + (dn ? '\u2713 ' : '') + c.n + '</b><small>' + (dn ? 'done' : p + '/' + c.t) + ' · +' + c.rw + ' cores</small></div>'; }).join(''); }
  { const _c = CLS[settings.cls] || CLS.assault; const _b = (l, v, col) => '<div class="cbar"><span>' + l + '</span><i><u style="width:' + Math.round(Math.max(8, Math.min(100, v * 100))) + '%;background:' + col + '"></u></i></div>'; q('clsDesc').textContent = _c.d; let _bx = document.getElementById('clsBars'); if (!_bx) { _bx = document.createElement('div'); _bx.id = 'clsBars'; const _pv = document.getElementById('clsPv'); if (_pv && _pv.parentNode) _pv.parentNode.insertBefore(_bx, _pv.nextSibling); } _bx.innerHTML = '<div class="cdesc"><b>' + _c.n + '</b> ' + _c.d + '</div><div class="cbars">' + _b('HEALTH', (100 + _c.hp + (_c.armor || 0) * 0.5) / 160, '#6bff8a') + _b('DAMAGE', (_c.dmg || 1) / 1.25, '#ff7a6a') + _b('SPEED', ((_c.spd || 1) - 0.8) / 0.4, '#6bc8ff') + '</div>'; }
  classPreview();
  document.querySelectorAll('#modeRow .chip').forEach((b) => b.classList.toggle('on', b.dataset.mo === settings.mode));
  { const tab = renderMeta._bt || 'all', day = dayKey(); const clsN = (c) => (CLS[c] || CLS.assault).n; let rows = [], head = '', body = '';
    if (tab === 'dtoday' || tab === 'dweek') { const db = save.meta.dboard || []; rows = db.filter((r) => tab === 'dtoday' ? r.day === day : true).sort((a, b) => b.s - a.s).slice(0, 10); head = '<tr><th>#</th><th>Score</th><th>Wave</th><th>Day</th><th>Class</th><th></th></tr>'; body = rows.map((r, i) => '<tr><td>' + (i + 1) + '</td><td>' + r.s + '</td><td>' + r.w + '</td><td>' + r.day.slice(5) + '</td><td>' + clsN(r.c) + '</td><td>' + (r.win ? 'CLEARED' : '') + '</td></tr>').join(''); }
    else { rows = save.meta.board.filter((r) => tab === 'all' || (tab === 'endless' && r.m === 'E') || (tab === 'rush' && r.m === 'R')); head = '<tr><th>#</th><th>Score</th><th>Wave</th><th>Mode</th><th>Class</th><th>Arena</th><th>Diff</th><th>Team</th></tr>'; body = rows.map((r, i) => '<tr><td>' + (i + 1) + '</td><td>' + r.s + '</td><td>' + r.w + '</td><td>' + (MODE_N[r.m] || 'Campaign') + '</td><td>' + clsN(r.c) + '</td><td>' + ((MAPS[r.map] || {}).name || r.map) + '</td><td>' + r.d + '</td><td>' + r.n + '</td></tr>').join(''); }
    const tabs = [['all', 'All'], ['dtoday', 'Daily today'], ['dweek', 'Daily 14 days'], ['endless', 'Endless'], ['rush', 'Boss rush']].map((t) => '<button class="chip' + (t[0] === tab ? ' on' : '') + '" data-bt="' + t[0] + '" style="font-size:11px;padding:3px 8px;margin:2px">' + t[1] + '</button>').join('');
    q('boardBox').innerHTML = '<div>' + tabs + '</div>' + (rows.length ? '<table class="sb">' + head + body + '</table>' : 'No runs here yet. Finish a run to enter the table (kept on this device only).');
    q('boardBox').querySelectorAll('button[data-bt]').forEach((b) => b.addEventListener('click', () => { renderMeta._bt = b.dataset.bt; renderMeta(); })); }
}

let _toastQ = [];
function toast(t) { const el = document.getElementById('toast'); if (!el) return; _toastQ.push(t); if (el.dataset.busy) return; let _hold = 0; const nx = () => { if (msgT > 0 && _hold < 24) { _hold++; el.dataset.busy = 1; setTimeout(nx, 200); return; } _hold = 0; const m = _toastQ.shift(); if (!m) { delete el.dataset.busy; el.style.opacity = 0; return; } el.dataset.busy = 1; el.textContent = m; el.style.opacity = 1; setTimeout(() => { el.style.opacity = 0; setTimeout(nx, 350); }, 2600); }; nx(); }
function checkAch() {
  let n = 0; for (const a of ACH) { if (save.meta.ach[a.id]) continue; let ok = false; try { ok = a.t(); } catch (e) {} if (ok) { save.meta.ach[a.id] = Date.now(); n++; toast('\u2605 Achievement: ' + a.n + ' - ' + a.d); sfx('powerup', 0.6); } }
  if (n) { persist(); applySkin(); }
}
function applySkin() {
  const sk = SKINS.find((x) => x.id === settings.skin) || SKINS[0], ok = hasAch(sk.ach), col = colHex(settings.col) || 0xff8a3d;
  for (const k in weapons) weapons[k].traverse((o) => { if (!o.isMesh || !o.material) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
    if (!m.color) return; if (!m.userData.oc) { m.userData.oc = m.color.clone(); m.userData.oe = m.emissive ? m.emissive.clone() : null; m.userData.om = m.metalness; }
    m.color.copy(m.userData.oc); if (m.emissive && m.userData.oe) m.emissive.copy(m.userData.oe); if ('metalness' in m && m.userData.om !== undefined) m.metalness = m.userData.om;
    if (!ok || sk.id === 'stock' || !m.isMeshStandardMaterial) return;
    if (sk.id === 'tint') m.color.lerp(new THREE.Color(col), 0.55); else if (sk.id === 'gold') { m.color.lerp(new THREE.Color(0xffc94a), 0.8); m.metalness = 0.9; } else if (sk.id === 'neon') m.emissive.set(col).multiplyScalar(0.45);
  }); });
}
function renderCosmetics() {
  const q = (id) => document.getElementById(id); if (!q('colRow')) return;
  q('colRow').innerHTML = COLS.map((c) => { const lk = !hasAch(c.ach); return '<button class="chip' + (settings.col === c.id ? ' on' : '') + '" data-col="' + c.id + '"' + (lk ? ' disabled title="Unlock: ' + ACH.find((a) => a.id === c.ach).n + '"' : '') + '><i class="sw" style="background:' + (c.hex ? '#' + c.hex.toString(16).padStart(6, '0') : 'linear-gradient(90deg,#4fd1ff,#ff7ad9)') + '"></i>' + c.n + (lk ? ' &#128274;' : '') + '</button>'; }).join('');
  q('skinRow').innerHTML = SKINS.map((c) => { const lk = !hasAch(c.ach); return '<button class="chip' + (settings.skin === c.id ? ' on' : '') + '" data-skin="' + c.id + '"' + (lk ? ' disabled title="Unlock: ' + ACH.find((a) => a.id === c.ach).n + '"' : '') + '>' + c.n + (lk ? ' &#128274;' : '') + '</button>'; }).join('');
  q('colRow').querySelectorAll('[data-col]').forEach((b) => b.addEventListener('click', () => { settings.col = b.dataset.col; persist(); applySkin(); renderCosmetics(); }));
  q('skinRow').querySelectorAll('[data-skin]').forEach((b) => b.addEventListener('click', () => { settings.skin = b.dataset.skin; persist(); applySkin(); renderCosmetics(); }));
  const got = ACH.filter((a) => save.meta.ach[a.id]).length; q('achN').textContent = got + '/' + ACH.length;
  q('achGrid').innerHTML = ACH.slice().sort((a, b) => (save.meta.ach[b.id] ? 1 : 0) - (save.meta.ach[a.id] ? 1 : 0)).map((a) => '<div class="ach' + (save.meta.ach[a.id] ? ' got' : '') + '"><b>' + (save.meta.ach[a.id] ? '&#9733; ' : '&#128274; ') + a.n + '</b><small>' + a.d + '</small></div>').join('');
  const d = dailyCfg(); const dm = save.meta.daily || { hist: [], streak: 0 }; const td = dm.hist.find((r) => r.day === d.day); q('dailyInfo').innerHTML = 'Daily ' + d.day + ': <b>' + (MAPS[d.map].name) + '</b>, Hard, 10 waves. ' + d.mut.n + '. Same arena, mutator and enemy order for everyone today.' + (td ? '<br>Today\'s best (this device): wave <b>' + td.wave + '</b> &middot; score <b>' + td.score + '</b>' + (td.win ? ' &middot; CLEARED' : '') : '<br>No run recorded yet today (this device).') + (dm.streak ? '<br>Daily streak: <b>' + dm.streak + ' day' + (dm.streak > 1 ? 's' : '') + '</b>' : '') + (dm.hist.length ? '<br>Recent: ' + dm.hist.slice(0, 5).map((r) => r.day.slice(5) + ' - w' + r.wave + ' / ' + r.score + (r.win ? ' *' : '')).join(' &middot; ') : ''); q('dailyInfo').style.display = settings.mode === 'daily' ? 'block' : 'none';
}
(function metaInit() {
  document.querySelectorAll('#clsRow .chip').forEach((b) => b.addEventListener('click', () => { settings.cls = b.dataset.c; persist(); renderMeta(); }));
  { const CLS_COL = { assault: '#ffb25a', medic: '#6aff9a', sniper: '#a0e0ff', engineer: '#ffd23f', ghost: '#c8c8ff', pyro: '#ff7a2a', volt: '#ffe040', warden: '#66e8ff', trapper: '#ff6a4a', tank: '#8a9ab8', ranger: '#b8e040', cryo: '#9ae8ff', warp: '#c080ff', ronin: '#ff5a8a', alch: '#7aff3a', swarm: '#ffa83a', quake: '#d0a060', grav: '#b070ff', reaper: '#e04060' }; document.querySelectorAll('#clsRow .chip').forEach((b) => { const col = CLS_COL[b.dataset.c] || '#8a7aa8'; b.style.borderColor = col; const ic = b.querySelector('.ic'); if (ic) ic.style.color = col; }); }
  document.querySelectorAll('#modeRow .chip').forEach((b) => b.addEventListener('click', () => { settings.mode = b.dataset.mo; persist(); if (settings.mode === 'daily') { const d = dailyCfg(); if (MAP !== d.map) { save.map = d.map; persist(); location.reload(); return; } } renderMeta(); }));
  const ab = $('abBtn'); if (ab) { ab.addEventListener('click', useAbility); }
  const rb = $('revBtn'); if (rb) { rb.addEventListener('pointerdown', () => { revHold = true; }); const up = () => { revHold = false; }; rb.addEventListener('pointerup', up); rb.addEventListener('pointerleave', up); rb.addEventListener('pointercancel', up); }
  if (save.meta.maps.indexOf(MAP) < 0) { save.meta.maps.push(MAP); persist(); }
  applySkin(); renderMeta(); setTimeout(checkAch, 800);
})();
// ---------- host ----------
// ---------- relay fallback (public MQTT brokers over WSS) ----------
// Our own relay first (EMQX Cloud Serverless, free monthly quota), then the free public brokers as
// fallback for when it is suspended, rate limited or unreachable. The username and password are in
// this file on purpose: the page is public, and a broker credential a player can read only lets them
// publish to a room topic. Rotate it in the EMQX console if it is ever abused.
const BROKERS = [
  { u: 'wss://pa5e1acf.aka.eu-central-1.emqxsl.com:8084/mqtt', usr: 'neonbreach', pw: 'kFtwCLfiilrnzxjU1E7QV0CEg_xacwus', primary: 1 },
  { u: 'wss://broker.emqx.io:8084/mqtt' },
  { u: 'wss://test.mosquitto.org:8081/' },
  { u: 'wss://broker.hivemq.com:8884/mqtt' },
];
const mqttFor = (u, cid) => { const b = BROKERS.find((x) => x.u === u) || {}; const m = new Mqtt(u, cid, b.usr, b.pw); m.primary = !!b.primary; return m; };
// With our own relay up, one publish is enough; the public brokers only get mirrored copies when it
// is not, which is also what keeps our monthly traffic quota from being spent three times over.
function relayPubTargets(live) { const l = (live || []).filter((m) => m.ready); const p = l.filter((m) => m.primary); return p.length ? p : l; }
// A player's own packets go out on every relay server that player is connected to. They are small
// (about 2 KB/s per player), and publishing them on our relay only means the player goes silent for
// the whole room the moment our relay drops the host.
function relayClientTargets(live) { return (live || []).filter((m) => m.ready); }
// Snapshots go to our own relay, plus any other relay server a player in this room is actually on.
// Without that second copy, a phone that cannot reach our relay (quota spent, carrier block) is
// welcomed through the free brokers and then sits in the room on a frozen screen: it is in the
// player list, and it receives no frames at all.
// One publish per relay server that the players in this room are actually reachable on: our own
// relay for everyone who can reach it, plus the free broker a player fell back to. A phone publishes
// its own packets on every server it is connected to, so the host knows per player which servers are
// carrying them, and a room where everyone reaches our relay still costs one publish per tick.
function rcTouch(rc, m) { rc.last = performance.now(); rc.broker = m; if (!rc.bseen) rc.bseen = new Map(); rc.bseen.set(m, rc.last); }
function relaySnapTargets() {
  const live = ((RELAY.host && RELAY.host.live) || []).filter((m) => m.ready);
  if (!live.length) return [];
  const now = performance.now(), out = new Set();
  let any = false;
  if (RELAY.host) for (const c of RELAY.host.conns.values()) {
    if (!c.open) continue;
    any = true;
    const seen = c.bseen;
    if (!seen || !seen.size) { const p = live.find((m) => m.primary); out.add(p || live[0]); continue; }
    let best = null;
    for (const [m, t] of seen) { if (now - t > 3000 || !m.ready) continue; if (m.primary) { best = m; break; } if (!best || t > (seen.get(best) || 0)) best = m; }
    if (best) out.add(best);
  }
  if (!any) { const p = live.filter((m) => m.primary); return p.length ? p : live; }
  return [...out];
}
class RConn { constructor(send) { this.open = true; this.h = {}; this._send = send; this.relay = true; } on(e, f) { this.h[e] = f; } emit(e, a) { if (this.h[e]) this.h[e](a); } send(m) { this._send(m); } close() { this.open = false; try { this._send({ t: 'bye' }); } catch (x) {} } }
const RELAY = { host: null, relayOk: false };
async function relayConnectAll(code, cid, subTopic, onmsg) {
  const subs = Array.isArray(subTopic) ? subTopic : [subTopic];
  const live = []; await Promise.all(BROKERS.map(async (b) => { try { const m = mqttFor(b.u, cid + Math.random().toString(36).slice(2, 6)); await m.connect(7000); for (const sb of subs) m.subscribe(sb); m.onmsg = (t, p) => onmsg(m, t, p); live.push(m); } catch (e) {} }));
  return live;
}
async function relayMaintain(url, code, subTopic, onmsg, attempt) {
  setTimeout(async () => {
    if (!RELAY.host || RELAY.host.code !== code) return;
    try { const m = mqttFor(url, 'nbh' + Math.random().toString(36).slice(2, 6)); await m.connect(7000); m.subscribe(subTopic); m.onmsg = (t, p) => onmsg(m, t, p); m.onclose = () => { const i = RELAY.host.live.indexOf(m); if (i >= 0) RELAY.host.live.splice(i, 1); relayMaintain(url, code, subTopic, onmsg, 0); }; RELAY.host.live.push(m); relayUiShow(); netUi(); } catch (e) { relayMaintain(url, code, subTopic, onmsg, (attempt || 0) + 1); }
  }, Math.min(20000, 3000 * ((attempt || 0) + 1)));
}
async function relayHostStart(code) {
  const onmsg = (m, t, p) => {
    let d; try { d = JSON.parse(p); } catch (e) { return; } if (!d || !d.c || !d.m || typeof d.m !== 'object') return;
    const cid = String(d.c).slice(0, 12); let rc = RELAY.host ? RELAY.host.conns.get(cid) : null;
    if (d.m.t === 'ping') { if (rc) rcTouch(rc, m); m.publish('nb7/' + code + '/c/' + cid, JSON.stringify({ t: 'pong' })); if (!rc) return; return; }
    if (!rc) { if (d.m.t !== 'hi' || !RELAY.host) return; rc = new RConn((msg) => { const txt = JSON.stringify(msg); const l = (RELAY.host && RELAY.host.live) || []; const t = l.filter((x) => x.ready); const use = t.length ? t : (rc.broker ? [rc.broker] : []); for (const b of use) { try { b.publish('nb7/' + code + '/c/' + cid, txt); } catch (e) {} } }); rc.pubB = (msg) => { const b = (RELAY.host && RELAY.host.live.find((x) => x.ready)) || rc.broker; if (b) b.publish('nb7/' + code + '/b', JSON.stringify(msg)); }; rc.broker = m; rc.cid = cid; RELAY.host.conns.set(cid, rc); hostAccept(rc); }
    rcTouch(rc, m);
    if (d.m.t === 'bye') { rc.emit('close'); RELAY.host.conns.delete(cid); return; }
    rc.emit('data', d.m);
  };
  const live = await relayConnectAll(code, 'nbh', 'nb7/' + code + '/h', onmsg);
  for (const m of live) m.onclose = () => { if (!RELAY.host) return; const i = RELAY.host.live.indexOf(m); if (i >= 0) RELAY.host.live.splice(i, 1); relayMaintain(m.url, code, 'nb7/' + code + '/h', onmsg, 0); };
  RELAY.host = { live, conns: new Map(), code };
  RELAY.host.iv = setInterval(() => { for (const [cid, rc] of RELAY.host.conns) if (performance.now() - rc.last > 45000) { rc.open = false; rc.emit('close'); RELAY.host.conns.delete(cid); } }, 1500);
  RELAY.relayOk = live.length > 0; return live.length;
}
let relayUi = { direct: '...', relay: '...' };
function relayUiShow() { const el = $('mpStatus'); const rb = $('relayRetry'); if (NET.mode === 'host' && $('lobby').style.display !== 'none') { let t = 'Room ready. Share the link, then press START. Direct connection: ' + relayUi.direct + ' | Relay fallback: ' + relayUi.relay + '.'; if (relayUi.relay === 'unavailable') t += ' WARNING: the relay is down, so friends far away may not be able to join. Press RETRY INTERNET RELAY below.'; else t += ' Friends can also join later.'; el.textContent = t; if (rb) rb.style.display = relayUi.relay === 'unavailable' ? '' : 'none'; } else if (rb) rb.style.display = 'none'; }
{ const rb = $('relayRetry'); if (rb) rb.addEventListener('click', () => { if (NET.mode !== 'host' || !NET.room) return; relayUi.relay = 'retrying...'; relayUiShow(); relayHostStart(NET.room).then((n) => { relayUi.relay = n ? 'ok (' + n + ' server' + (n > 1 ? 's' : '') + ')' : 'unavailable'; relayUiShow(); netUi(); }); }); }
function hostCreate() {
  audioInit(); NET.name = myName(); mpStatus('Creating room...');
  const code = genCode(); let opened = false;
  const openLobby = () => { if (opened) return; opened = true; NET.mode = 'host'; NET.room = code; NET.pid = 0; lobbyShow(); relayUiShow(); netUi(); };
  // The code, the QR and the link are ready the moment the room exists, so show them now instead of
  // making the host wait for the first transport to connect before they can invite anyone.
  let connected = false;
  openLobby();
  const tryPeer = (n) => {
    const peer = new Peer('nbr7-' + code, { config: CFTURN ? { iceServers: ICE.iceServers.concat(CFTURN) } : VICE }); NET.peer = peer;
    let wasOpen = false;
    peer.on('open', () => { wasOpen = true; connected = true; relayUi.direct = 'ok'; if (!opened) openLobby(); relayUiShow(); netUi(); });
    peer.on('connection', hostAccept);
    peer.on('error', (err) => {
      if (err.type === 'unavailable-id' && n < 3) { try { peer.destroy(); } catch (e) {} tryPeer(n + 1); return; }
      relayUi.direct = 'unavailable (' + err.type + ')'; relayUiShow(); netUi();
      if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error' || err.type === 'socket-closed' || err.type === 'unavailable-id') setTimeout(() => { if (NET.mode === 'host') tryPeer(0); }, 4000);
    });
    peer.on('disconnected', () => { relayUi.direct = 'reconnecting...'; relayUiShow(); netUi(); try { peer.reconnect(); } catch (e) {} setTimeout(() => { if (NET.mode === 'host' && NET.peer === peer && peer.disconnected && !peer.open) { try { peer.destroy(); } catch (e) {} tryPeer(0); } }, 9000); });
  };
  try { tryPeer(0); } catch (e) { relayUi.direct = 'unavailable'; }
  relayHostStart(code).then((n) => { relayUi.relay = n ? 'ok (' + n + ' server' + (n > 1 ? 's' : '') + ')' : 'unavailable'; if (n) { connected = true; openLobby(); } relayUiShow(); netUi(); });
  setTimeout(() => { if (!connected) mpStatus('Could not reach any connection server yet. The code below will start working as soon as one connects; if it does not, press Create room again.'); }, 12000);
}
function hostAccept(c) {
  let pid = 0;
  c.__seen = performance.now();
  c.on('data', (m) => {
    c.__n = (c.__n || 0) + 1;
    if (!m || typeof m !== 'object') return;
    c.__seen = performance.now();
    if (pid) { const pv = NET.players.get(pid); if (pv && pv.gone) { pv.gone = 0; if (pv.goneAlive) pv.alive = true; pv.goneAlive = 0; say(pv.name + ' is back', 2); netBroadcast({ t: 'back', pid, name: pv.name }); refreshLobby(); } }
    if (m.t === 'hi') {
      if (pid) return;
      const tk = String(m.tk || '').replace(/[^a-z0-9]/gi, '').slice(0, 24);
      if (tk && NET.tk.has(tk)) {
        const opid = NET.tk.get(tk), old = NET.conns.get(opid), pl0 = NET.players.get(opid);
        if (pl0) {
          pid = opid; NET.conns.set(pid, c);
          if (old && old !== c) { try { old.close(); } catch (e) {} }
          pl0.gone = 0; if (pl0.goneAlive) { pl0.alive = true; pl0.goneAlive = 0; }
          pl0.name = String(m.name || pl0.name).replace(/[<>&]/g, '').slice(0, 12);
          c.send({ t: 'wel', map: MAP, kit: KIT, lay: KIT === 'custom' ? (window.__nbLayout ? window.__nbLayout() : []) : 0, pid, host: NET.name, players: [...NET.players.values()].map((p) => ({ pid: p.pid, name: p.name })), running: NET.started });
          netBroadcast({ t: 'join', pid, name: pl0.name });
          if (NET.started) { c.send({ t: 'start', e: isEndless() ? 1 : 0, gm: gameMode() }); if (state.waveBreak) c.send({ t: 'brk' }); c.send(hostSnapshot()); }
          refreshLobby(); if (NET.started) say(pl0.name + ' reconnected', 2);
          return;
        }
      }
      let free = 0; for (let i = 1; i < MAXP; i++) if (!NET.conns.has(i)) { free = i; break; }
      if (!free) { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); return; }
      pid = free; NET.conns.set(pid, c); const name = String(m.name || 'Player').replace(/[<>&]/g, '').slice(0, 12);
      NET.players.set(pid, { col: (+m.col > 0 && +m.col <= 0xffffff) ? (+m.col | 0) : 0, cls: String(m.cls || 'assault').replace(/[^a-z]/g, '').slice(0, 8), pid, name, pos: new THREE.Vector3(((pid % 8) - 3.5) * 3, 1.7, spawnZ(pid)), yaw: 0, pitch: 0, hp: 100, alive: true, mv: 0, cur: 'rifle', av: null });
      c.send({ t: 'wel', map: MAP, kit: KIT, lay: KIT === 'custom' ? (window.__nbLayout ? window.__nbLayout() : []) : 0, pid, host: NET.name, players: [...NET.players.values()].map((p) => ({ pid: p.pid, name: p.name })), running: NET.started });
      netBroadcast({ t: 'join', pid, name }); if (NET.started) { c.send({ t: 'start', e: isEndless() ? 1 : 0, gm: gameMode() }); if (state.waveBreak) c.send({ t: 'brk' }); }
      { const cc = NET.players.get(pid).col; if (cc) netBroadcastExcept(pid, { t: 'col', pid, col: cc }); const hc = colHex(settings.col); if (hc) c.send({ t: 'col', pid: 0, col: hc }); for (const q of NET.players.values()) if (q.pid !== pid && q.col) c.send({ t: 'col', pid: q.pid, col: q.col }); }
      if (tk) NET.tk.set(tk, pid);
      refreshLobby(); if (NET.started) say(name + ' joined', 2);
    } else if (!pid) return;
    else if (m.t === 'p') { const pl = NET.players.get(pid); if (!pl) return; pl.pos.set(Math.max(-R, Math.min(R, +m.x || 0)), +m.y || 1.7, Math.max(-R, Math.min(R, +m.z || 0))); pl.yaw = +m.yaw || 0; pl.pitch = +m.pitch || 0; pl.hp = +m.hp || 0; pl.alive = !!m.al; pl.mv = m.mv ? 1 : 0; pl.cur = m.cur || pl.cur; pl.dr = +m.dr || 0; if (+m.rt > 0) { c.__rtt = Math.min(9999, Math.round(+m.rt)); c.__rttAt = performance.now(); } }
    else if (m.t === 'hit') { const e = enemies.find((x) => x.id === m.id); if (e && !e.dead && isFinite(m.d)) { CURSRC = pid; damageEnemy(e, Math.min(Math.max(m.d, 0), 600), !!m.h, e.root.position.clone().setY((m.h ? 1.9 : 1.2) * e.scale), true); CURSRC = 0; } }
    else if (m.t === 'burn') { const e = enemies.find((x) => x.id === m.id); if (e && !e.dead) e.burn = 3; }
    else if (m.t === 'brl') { const b = barrels[m.i]; if (b && !b.dead && isFinite(m.d)) damageBarrel(b, Math.min(m.d, 200), b.pos.clone()); }
    else if (m.t === 'deploy') { if ((m.k === 'turret' || m.k === 'mine' || m.k === 'wall' || m.k === 'spikes' || m.k === 'slow') && isFinite(+m.x) && isFinite(+m.z)) deploy(m.k, Math.max(-R + 1, Math.min(R - 1, +m.x)), Math.max(-R + 1, Math.min(R - 1, +m.z)), isFinite(+m.a) ? +m.a : 0); }
    else if (m.t === 'take') { const k = pickups.findIndex((p) => p.id === m.id); const pl = NET.players.get(pid); if (k >= 0 && pl && pl.pos.distanceTo(pickups[k].m.position) < 4.5) { const p = pickups[k]; netTo(pid, { t: 'give', k: p.kind, v: p.val }); scene.remove(p.m); pickups.splice(k, 1); } }
    else if (m.t === 'rdy') { RDY[pid] = m.r ? 1 : 0; rdyBcast(); }
    else if (m.t === 'emo') { const pl = NET.players.get(pid); showEmo(pl ? pl.name : '', String(m.e).slice(0, 4)); netBroadcastExcept(pid, { t: 'emo', pid, e: String(m.e).slice(0, 4) }); }
    else if (m.t === 'ping') { const pl = NET.players.get(pid); const px = +m.x || 0, pz = +m.z || 0; showPing(px, pz, pl ? pl.name : '', pid); netBroadcastExcept(pid, { t: 'ping', pid, x: px, z: pz }); }
    else if (m.t === 'phit') { const t2 = +m.pid; const sp = NET.players.get(pid); if ((t2 === 0 || NET.players.has(t2)) && isFinite(m.d)) { const dd = Math.min(Math.max(m.d, 0), 400), sx = sp ? sp.pos.x : 0, sz = sp ? sp.pos.z : 0; if (t2 === 0) { state.lastBy = pid; hurt(dd, new THREE.Vector3(sx, 0, sz)); } else netTo(t2, { t: 'hurt', n: dd, x: sx, z: sz, by: pid }); } }
    else if (m.t === 'pdead') { pvpScore((m.by === undefined ? null : m.by), pid); }
    else if (m.t === 'ready') NET.ready.add(pid);
    else if (m.t === 'rev') { const t = +m.pid; if (t === 0 ? state.down : (NET.players.get(t) && !NET.players.get(t).alive)) hostRevive(t, pid); }
    else if (m.t === 'pulse') { healPulse(+m.x || 0, +m.z || 0, 40); netBroadcastExcept(pid, { t: 'pulse', x: m.x, z: m.z }); }
    else if (m.t === 'vj') { if (m.on) { if (!NET.voice.has(pid) && NET.voice.size >= VOICE_MAX) { netTo(pid, { t: 'vfull' }); return; } NET.voice.add(pid); netTo(pid, { t: 'vl', list: [...NET.voice].filter((x) => x !== pid) }); } else NET.voice.delete(pid); netBroadcastExcept(pid, { t: 'vj', pid, on: m.on ? 1 : 0 }); voicePeer(pid, m.on ? 1 : 0); }
    else if (m.t === 'sig') { const to = +m.to; if (to === 0) voiceSig(pid, m.d); else if (NET.conns.has(to)) netTo(to, { t: 'sig', from: pid, d: m.d }); }
    else if (m.t === 'pi') { try { c.send({ t: 'po' }); } catch (e) {} }
    else if (m.t === 'fire') { const pl = NET.players.get(pid); if (pl) { avatarFire(pl, m.cur); netBroadcastExcept(pid, { t: 'fire', pid, cur: m.cur }); } }
  });
  // Liveness: a lost phone, a sleeping tab or a dead mobile link never fires 'close', so without
  // this the host keeps a frozen player in the round forever and the lobby never frees the slot.
  // Any packet revives them, and a healthy player sends 'p' 20 times a second.
  const live = setInterval(() => {
    if (!pid) { if (!c.open) clearInterval(live); return; }   // connected, not welcomed yet
    if (NET.conns.get(pid) !== c) { clearInterval(live); return; }
    if (!NET.started || state.over) { c.__seen = performance.now(); return; }
    const pl = NET.players.get(pid);
    if (!pl || pl.gone) return;
    if (performance.now() - c.__seen > 14000) {
      pl.gone = performance.now(); pl.goneAlive = pl.alive ? 1 : 0; pl.alive = false;
      say(pl.name + ' disconnected', 2, 'auto-reconnect pending (90 s)');
      netBroadcast({ t: 'lost', pid, name: pl.name }); refreshLobby();
      setTimeout(() => { if (NET.conns.get(pid) === c && pl.gone) { clearInterval(live); try { drop(); } catch (e) {} } }, 90000);
    }
  }, 3000);
  const drop = () => { clearInterval(live); const pl = NET.players.get(pid); NET.conns.delete(pid); NET.players.delete(pid); NET.ready.delete(pid); if (NET.voice.delete(pid)) { netBroadcast({ t: 'vj', pid, on: 0 }); voicePeer(pid, 0); } if (pl && pl.av) scene.remove(pl.av.root); netBroadcast({ t: 'leave', pid, name: pl ? pl.name : '' }); if (pl && NET.started) say((pl.name) + ' left', 2); refreshLobby(); };
  const gone = () => {
    if (!pid || NET.conns.get(pid) !== c) return; const pl = NET.players.get(pid), myPid = pid; pid = 0; NET.conns.delete(myPid);
    if (pl && NET.started && !state.over) {
      pl.gone = performance.now(); pl.goneAlive = pl.alive ? 1 : 0; pl.alive = false;
      say(pl.name + ' disconnected', 2, 'auto-reconnect pending (90 s)');
      setTimeout(() => { if (pl.gone && !NET.conns.has(myPid)) { pid = myPid; drop(); pid = 0; } }, 90000);
      refreshLobby(); return;
    }
    pid = myPid; drop(); pid = 0;
  };
  c.on('close', gone); c.on('error', gone);
}
function netBroadcastExcept(pid, m) { for (const [k, c] of NET.conns) if (k !== pid && c.open) { try { c.send(m); } catch (e) {} } }
function hostBreak() {
  revive(); openShop(); state.waveBreak = true; NET.breakT = 35; NET.hostReady = false; NET.ready.clear(); $('nextWave').textContent = 'READY';
  const rows = sbRows(); netBroadcast({ t: 'brk', rows }); renderSb(rows);
}
function revive(inplace) { if (state.down || state.hp <= 0) { state.down = false; state.hp = Math.round(state.maxHp * 0.5); if (!inplace) player.pos.set(spawnX(), 1.7, spawnZ(NET.pid || 0)); } }
function goDown() {
  state.down = true; state.hp = 0; state.alive = false; setZoom(false); tc.fire = false; mouseDown = false; sfx('lose', 0.5);
  say('YOU ARE DOWN', 4, 'A teammate can revive you, or wait for the wave to end'); updateHud();
}
const CORE = { pos: new THREE.Vector3(0, 1.0, 0), grp: null, flash: 0, mat: null, inner: null };
function coreSpot() {
  const cand = [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6], [8, 4], [-8, 4], [4, -8], [-4, -8], [10, -2], [-10, 2], [0, 10], [0, -10], [10, 8], [-10, -8]];
  let best = cand[0], bd = -1;
  for (const [x, z] of cand) {
    let cl = 1e9;
    for (const c of colliders) { const dx = Math.max(c.minX - x, 0, x - c.maxX), dz = Math.max(c.minZ - z, 0, z - c.maxZ); cl = Math.min(cl, Math.hypot(dx, dz)); }
    if (cl > bd) { bd = cl; best = [x, z]; }
  }
  return best;
}
function buildCore() {
  const [cx, cz] = coreSpot(); CORE.pos.set(cx, 1.0, cz);
  if (CORE.grp) { CORE.grp.visible = isDefense(); CORE.grp.position.set(cx, 0, cz); return; }
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0x2a2438, roughness: 0.6 })); base.position.y = 0.25; g.add(base);
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.9), new THREE.MeshStandardMaterial({ color: 0x66e0ff, emissive: 0x2288ff, emissiveIntensity: 0.8, roughness: 0.2, metalness: 0.4 })); m.position.y = 1.7; g.add(m); CORE.mat = m.material; CORE.inner = m;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.06, 8, 40), new THREE.MeshBasicMaterial({ color: 0x40e0ff, transparent: true, opacity: 0.5 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.12; g.add(ring);
  const lt = new THREE.PointLight(0x40c8ff, 12, 18); lt.position.y = 2.4; g.add(lt);
  g.position.set(cx, 0, cz); g.visible = isDefense(); scene.add(g); CORE.grp = g;
}
function hurtCore(n, src) {
  if (state.coreHp <= 0 || NET.mode === 'client') return;
  state.coreHp -= n; CORE.flash = 0.5; spark(CORE.pos.clone().setY(1.4), 0x40e0ff, 6, 4); sfx('hurt', 0.4); updateHud();
  if (state.coreHp <= 0) { state.coreHp = 0; spark(CORE.pos.clone().setY(1.7), 0x40e0ff, 40, 10); sfx('lose'); endGame(false); }
}
function pickTarget(ref) {
  const c = []; if (!state.down && state.hp > 0) c.push({ local: true, pos: player.pos, pid: 0 });
  for (const pl of NET.players.values()) if (pl.alive) c.push({ local: false, pos: pl.pos, pid: pl.pid });
  for (const b of BOTS) if (b.hp > 0) c.push({ bot: b, pos: b.grp.position, pid: -2 });
  if (isDefense() && state.coreHp > 0) c.push({ core: true, pos: CORE.pos, pid: -1 });
  if (!c.length) return { local: true, pos: player.pos, pid: 0 };
  let best = c[0], bd = 1e9; for (const t of c) { const d = Math.hypot(t.pos.x - ref.x, t.pos.z - ref.z); if (d < bd) { bd = d; best = t; } } return best;
}
function hurtT(n, src) { if (!CUR.t || CUR.t.local) hurt(n, src); else if (CUR.t.core) hurtCore(n, src); else if (CUR.t.bot) hurtBot(CUR.t.bot, n); else netTo(CUR.t.pid, { t: 'hurt', n, x: src.x, z: src.z }); }
function tgtEye() { return (CUR.t && !CUR.t.local) ? CUR.t.pos.clone() : camera.position.clone(); }
function r1(v) { return Math.round(v * 10) / 10; }
function hostSnapshot() {
  const en = enemies.filter((e) => e.id != null).map((e) => [e.id, TYPE_NAMES.indexOf(e.type), r1(e.root.position.x), r1(e.root.position.z), r1(e.root.rotation.y), e.anim ? Math.max(0, ANIMS.indexOf(e.anim.cur)) : 0, Math.max(0, r2(e.hp / e.maxHp)), e.dead ? 1 : 0, (e.flash > 0 ? 1 : 0) | (e.anim && e.anim.flashT > 0 ? 2 : 0) | (e.shield > 0 && !(e.empSup > 0) ? 4 : 0) | (e.aiming ? 8 : 0) | (e.cloaked ? 16 : 0) | (e.elite ? 32 : 0) | (e.lurker ? 64 : 0) | (e.bro ? 128 : 0) | (e.bigBro ? 256 : 0) | (e.plate > 0 && !(e.empSup > 0) ? 512 : 0) | (e.stunT > 0 ? 1024 : 0) | (e.type === 'berserk' && e.enr ? 2048 : 0) | ((e.type === 'charger' && e.chgS === 'dazed') || (e.type === 'ravager' && e.ravS === 'land') ? 4096 : 0) | (e.sig === 5 && e.type === 'boss' ? 16384 : 0) | (e.gpT > 0 ? 8192 : 0), r1(e.root.position.y)]);
  const bo = bolts.map((b) => [b.id, r1(b.m.position.x), r1(b.m.position.y), r1(b.m.position.z), r1(b.v.x), r1(b.v.y), r1(b.v.z), b.k || 0]);
  const pk = pickups.map((p) => [p.id, KINDS.indexOf(p.kind), r1(p.m.position.x), r1(p.m.position.z), Math.round(p.life), p.val]);
  const mv = Math.hypot(player.vel.x, player.vel.z) > 0.5 ? 1 : 0;
  const pl = [[0, r1(player.pos.x), r1(player.pos.y), r1(player.pos.z), r1(player.yaw), r1(player.pitch), Math.round(state.hp), state.down ? 0 : 1, mv, state.cur]];
  for (const p of NET.players.values()) pl.push([p.pid, r1(p.pos.x), r1(p.pos.y), r1(p.pos.z), r1(p.yaw), r1(p.pitch), Math.round(p.hp), p.alive ? 1 : 0, p.mv, p.cur]);
  const dp = deployables.map((d) => [d.id, { mine: 0, turret: 1, wall: 2, spikes: 3, slow: 4 }[d.kind] || 0, r1(d.x), r1(d.z), Math.round(d.life)]);
  const bt = BOTS.map((b) => [r1(b.grp.position.x), r1(b.grp.position.z), r1(b.grp.rotation.y), Math.max(0, Math.round(b.hp / b.maxHp * 100))]);
  const _snap = { t: 's', qk: TH.quake ? [+QUAKE.t.toFixed(2), +QUAKE.r.toFixed(2), +QUAKE.warn.toFixed(2)] : 0, mt: TH.meteor ? MET.list.filter((m) => m.t > 0).map((m) => [Math.round(m.x * 10) / 10, Math.round(m.z * 10) / 10, +m.t.toFixed(2)]) : 0, sw: TH.sweep ? [+SWP.a.toFixed(2), +SWP.spd.toFixed(2)] : 0, dv: TH.cyclone ? DVL.list.map((d) => [Math.round(d.x * 10) / 10, Math.round(d.z * 10) / 10]) : 0, ep: TH.nexus ? [+EMP.t.toFixed(2), +EMP.warn.toFixed(2), +EMP.down.toFixed(2)] : 0, sk: STRIKE.list.filter((q) => !q.beam).map((q) => [Math.round(q.x * 10) / 10, Math.round(q.z * 10) / 10, +q.t.toFixed(2)]), mp: [LAVA.ph, +LAVA.t.toFixed(2), WELL.sign, +WELL.t.toFixed(2), +BELT.t.toFixed(2), BELT.list.length ? BELT.list[0].dir : 1], w: state.wave, sc: state.score, ts: state.toSpawn + (state.bossPending ? 1 : 0), brk: state.waveBreak ? 1 : 0, ch: isDefense() ? Math.round(state.coreHp) : -1, en, bo, pk, pl, dp, bt, lg: [+LG.cyc.toFixed(2), +LG.ph.toFixed(2)], ac: ACID.pools.map((p) => [p.x, p.z]), rf: RIFT.pools.map((p) => [p.x, p.z]), zg: ZG.zones.map((p) => [p.x, p.z]), gl: state.goal ? [state.goal.n, state.goal.v, state.goal.t, state.goal.done ? 1 : 0] : 0 };
  // v12e271: the field-omission idea was tested and dropped: several of these keys are map constants
  // the client only learns from the first frame it receives, so leaving them out would leave a late
  // joiner without the quake, meteor or lava effect for the whole match. The saving is 30 bytes; the
  // frame-rate saving below is what actually matters.
  return _snap;
}
function hostTick(dt) {
  if (NET.pvp && NET.started && !state.over && performance.now() > NET.pvp.end) { const L = pvpLeader(); if (L.team != null) pvpEnd(null, L.team); else pvpEnd(L.pid); }
  // Snapshot tick on wall clock, not on the frame loop: the rate a phone sees must not fall when the host's frames do.
  if (state.waveBreak) {
    NET.breakT -= dt; const all = NET.hostReady && [...NET.players.keys()].every((k) => NET.ready.has(k));
    if (NET.breakT <= 0 || all) { state.waveBreak = false; $('shop').style.display = 'none'; if (!state.down) { state.alive = true; state.phase = 'play'; if (!IS_TOUCH && renderer.domElement.requestPointerLock) renderer.domElement.requestPointerLock(); } startWave(); }
  }
  if (!NET.pvp && NET.started && !state.over && state.down && [...NET.players.values()].filter((p) => !p.gone).length && [...NET.players.values()].filter((p) => !p.gone).every((p) => !p.alive)) endGame(false);
  else if (!NET.pvp && NET.started && !state.over && state.down && !NET.players.size) endGame(false);
}
// ---------- client ----------
// ---------- connection chain (direct -> TURN udp/tcp/tls -> MQTT relay), auto-retry, auto-reconnect ----------
function tryPeerJoin(code, cfg, timeoutMs) {
  return new Promise((resolve, reject) => {
    let done = false, peer = null;
    const fin = (ok, v) => { if (done) return; done = true; clearTimeout(to); if (!ok) { try { peer && peer.destroy(); } catch (e) {} reject(v); } else resolve(v); };
    const to = setTimeout(() => fin(false, 'timeout'), timeoutMs);
    try { peer = new Peer({ config: cfg }); } catch (e) { return fin(false, 'webrtc unavailable'); }
    peer.on('error', (err) => fin(false, err.type === 'peer-unavailable' ? 'room not found' : String(err.type || 'error')));
    peer.on('open', () => {
      const c = peer.connect('nbr7-' + code, { reliable: true, serialization: 'binary' });
      c.on('open', () => { c._peer = peer; c.send({ t: 'hi', name: NET.name, cls: settings.cls, col: colHex(settings.col), tk: NET.token }); });
      c.on('data', (d) => { if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { return; } } if (d && d.t === 'wel' && !done) fin(true, c); clientMsg(d); });
      c.on('close', onNetClose); c.on('error', () => fin(false, 'connect failed'));
    });
  });
}
function tryRelayJoin(code, timeoutMs, abort) {
  return new Promise(async (resolve) => {
    const cid = 'c' + Math.random().toString(36).slice(2, 9);
    let got = false, mq = null, done = false, last = performance.now();
    // Every packet goes out on every relay server we are connected to: one public broker drops
    // enough packets to stall a player. The host treats repeats as repeats (same cid, same pid).
    const c = new RConn((m) => { const txt = JSON.stringify({ c: cid, m }); for (const o of relayClientTargets(live)) { try { o.publish('nb7/' + code + '/h', txt); } catch (e) {} } });
    c.on('close', onNetClose);
    const fin = (v) => { if (done) return; done = true; clearTimeout(to); clearInterval(hiv); if (!v) { c.open = false; try { for (const o of live) o.close(); } catch (e) {} } resolve(v); };
    const live = await relayConnectAll(code, 'nbc', ['nb7/' + code + '/c/' + cid, 'nb7/' + code + '/b'], (m, t, p) => { let d; try { d = JSON.parse(p); } catch (e) { return; } last = performance.now(); if (d.t === 'pong') { if (got) { const rtt = performance.now() - _pingT; NET.rtt = Math.round(rtt); if (NET.started) nbReconShow(rtt > 2000, rtt > 2000 ? 'Weak connection - the game may lag' : undefined); } return; } if (c.open) { if (d.t === 'wel') { got = true; if (abort && abort.aborted) { fin(null); return; } fin(c); } clientMsg(d); } });
    if (done) return;
    if (!live.length) return fin(null);
    mq = live[0];
    const arm = (m) => { m.onclose = () => { const i = live.indexOf(m); if (i >= 0) live.splice(i, 1); if (m === mq) { const nx = live.find((x) => x.ready); if (nx) { mq = nx; try { toast('Switched to a backup relay server'); } catch (e) {} } else if (c.open) { c.open = false; c.emit('close'); } } }; };
    for (const o of live) arm(o);
    const hiv = setInterval(() => { if (!got && c.open) c.send({ t: 'hi', name: NET.name, cls: settings.cls, col: colHex(settings.col), tk: NET.token }); }, 1500);
    const pg = setInterval(() => { if (!c.open) { clearInterval(pg); return; } if (got) { _pingT = performance.now(); c.send({ t: 'ping' }); const sil = performance.now() - last; if (sil > 12000 && live.length > 1) { const nx = live.find((x) => x !== mq && x.ready); if (nx) { mq = nx; last = performance.now(); try { toast('Switched to a backup relay server'); } catch (e) {} } } else if (sil > 20000) { c.open = false; clearInterval(pg); c.emit('close'); } } }, 4000);
    const to = setTimeout(() => fin(null), timeoutMs);
    c.send({ t: 'hi', name: NET.name, cls: settings.cls, col: colHex(settings.col), tk: NET.token });
  });
}
// v12e268: Cloudflare Realtime TURN. The endpoint is a tiny Worker that mints short-lived
// credentials with the account's TURN key; the key itself never reaches this file or the client.
// Empty until the Worker is deployed, and with it empty nothing about the current path changes.
const TURN_ENDPOINT = '';
let CFTURN = null, CFTURN_ERR = '';
async function loadTurnCreds() {
  if (!TURN_ENDPOINT) return null;
  if (CFTURN) return CFTURN;
  try {
    const r = await fetch(TURN_ENDPOINT, { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (!j || !Array.isArray(j.iceServers) || !j.iceServers.length) throw new Error('no iceServers in payload');
    CFTURN = j.iceServers; CFTURN_ERR = '';
    try { console.info('[net] cloudflare turn credentials loaded (' + CFTURN.length + ' entries)'); } catch (e) {}
    return CFTURN;
  } catch (e) { CFTURN_ERR = e.message; try { console.warn('[net] turn credentials unavailable: ' + e.message); } catch (er) {} return null; }
}

// v12e279: a join used to be one line of text inside a collapsed panel, so 20-40 s on the relay read
// as a hang. This is the honest version: the stages it is actually trying, a live clock, what to
// expect on each path, and a way out to solo at any moment.
const JP = { el: null, t0: 0, iv: null, rows: {} };
const JP_STAGES = [['direct', 'Same Wi-Fi'], ['relay', 'Relay'], ['turn', 'TURN relay']];
function jpBuild(code) {
  if (JP.el) return;
  const d = document.createElement('div'); d.id = 'joinProg';
  d.style.cssText = 'position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9999;width:min(420px,92vw);background:rgba(10,12,22,.94);border:1px solid #3a5f8a;border-radius:16px;padding:12px 14px;color:#dfe9ff;font:600 13px system-ui;box-shadow:0 8px 30px #000a';
  d.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><b style="letter-spacing:.08em">JOINING ' + code + '</b><span id="jpClock" style="font-variant-numeric:tabular-nums;color:#9fd8ff">0.0s</span></div>'
    + '<div id="jpRows" style="margin:8px 0 6px"></div>'
    + '<div id="jpNote" style="font-weight:500;font-size:11.5px;line-height:1.45;color:#9aa8c4">Same Wi-Fi connects in a few seconds. On different networks the join goes through the relay and usually takes 20-40 seconds.</div>'
    + '<button id="jpSolo" type="button" style="margin-top:10px;width:100%;padding:9px;border-radius:10px;border:1px solid #ffb25a;background:#2a1a10;color:#ffd9a0;font:800 12px system-ui;letter-spacing:.06em">PLAY SOLO INSTEAD</button>';
  document.body.appendChild(d); JP.el = d; JP.rows = {};
  for (const [id, label] of JP_STAGES) {
    const r = document.createElement('div'); r.style.cssText = 'display:flex;align-items:center;gap:8px;margin:3px 0;opacity:.55';
    r.innerHTML = '<span class="dot" style="width:8px;height:8px;border-radius:50%;background:#5a6a86;flex:0 0 auto"></span><span class="lb">' + label + '</span><span class="st" style="margin-left:auto;color:#9aa8c4;font-size:11px">waiting</span>';
    d.querySelector('#jpRows').appendChild(r); JP.rows[id] = r;
  }
  const solo = d.querySelector('#jpSolo');
  solo.addEventListener('click', () => {
    NET.joining = false; JP.cancelled = true; jpHide();
    try { const u = new URL(location.href); u.searchParams.delete('room'); history.replaceState(null, '', u.pathname + u.search); } catch (e) {}
    const mp = $('mp'); if (mp) mp.open = false; document.body.classList.remove('menuopen');
    mpStatus('Playing solo. Press Create room when you want to host again.');
    toast('Solo on ' + (TH.name || MAP));
  });
}
function jpShow(code) {
  jpBuild(code); JP.cancelled = false; JP.t0 = performance.now();
  if (JP.iv) clearInterval(JP.iv);
  JP.iv = setInterval(() => {
    const sec = (performance.now() - JP.t0) / 1000;
    const c = JP.el && JP.el.querySelector('#jpClock'); if (c) c.textContent = sec.toFixed(1) + 's';
    const n = JP.el && JP.el.querySelector('#jpNote');
    if (n && sec > 14) n.textContent = 'Still connecting. The relay is slow on this network - a phone on the same Wi-Fi would already be in.';
    if (sec > 26 && n) n.textContent = 'This is taking longer than the relay usually needs. Press PLAY SOLO INSTEAD to start now; the room can be joined again later.';
  }, 120);
}
function jpStage(id, state) {
  const r = JP.rows[id]; if (!r) return;
  const dot = r.querySelector('.dot'), st = r.querySelector('.st');
  if (state === 'try') { dot.style.background = '#ffd23f'; st.textContent = 'trying...'; r.style.opacity = '1'; }
  else if (state === 'ok') { dot.style.background = '#5dffa0'; st.textContent = 'connected'; r.style.opacity = '1'; }
  else if (state === 'fail') { dot.style.background = '#ff6a5a'; st.textContent = 'no answer'; r.style.opacity = '.75'; }
}
function jpHide() { if (JP.iv) { clearInterval(JP.iv); JP.iv = null; } if (JP.el) { JP.el.remove(); JP.el = null; JP.rows = {}; } }

async function joinChain(code, silent) {
  let stages = [{ id: 'direct', cfg: ICE }];
  if (!silent) { jpShow(code); jpStage('direct', 'try'); }
  const _cf = await loadTurnCreds();
  if (_cf) stages.push({ id: 'cloudflare', cfg: { iceServers: ICE.iceServers.concat(_cf) } });
  for (const t of TURNS) stages.push({ id: t.id, cfg: { iceServers: ICE.iceServers.concat(t.ice) } });
  let lastVia = ''; try { lastVia = sessionStorage.getItem('nbvia:' + code) || ''; } catch (e) {}
  const saveVia = (v) => { try { sessionStorage.setItem('nbvia:' + code, v); } catch (e) {} };
  if (lastVia === 'relay') {
    if (!silent) mpStatus('Reconnecting through the relay... (room ' + code + ')'); netUi();
    const rc0 = await tryRelayJoin(code, 8000); if (rc0) { NET.via = 'relay'; saveVia('relay'); return rc0; }
    if (NET.diag[NET.diag.length - 1] !== 'relay: unreachable') NET.diag.push('relay: unreachable');
  } else if (lastVia) { const i = stages.findIndex((x) => x.id === lastVia); if (i > 0) stages = [stages[i]].concat(stages.slice(0, i), stages.slice(i + 1)); }
  const s0 = stages[0];
  if (!silent) mpStatus('Trying ' + s0.id + '... (room ' + code + ')'); netUi();
  try { const c = await tryPeerJoin(code, s0.cfg, 3000); NET.via = s0.id; saveVia(s0.id); if (!silent) jpStage(s0.id, 'ok'); return c; }
  catch (e) { const d = s0.id + ': ' + e; if (NET.diag[NET.diag.length - 1] !== d) NET.diag.push(d); if (!silent) jpStage(s0.id, 'fail'); }
  // race: relay starts now and competes with the remaining TURN stages
  const abort = { aborted: false }; let relayDone = null;
  const relayP = tryRelayJoin(code, 40000, abort).then((rc) => { relayDone = rc || false; return rc; });
  if (!silent) jpStage('relay', 'try');
  for (let i = 1; i < stages.length; i++) {
    if (relayDone !== null) break;
    const s = stages[i];
    if (!silent) { mpStatus('Trying ' + s.id + '... (room ' + code + ')'); jpStage('turn', 'try'); netUi(); }
    try { const c = await tryPeerJoin(code, s.cfg, 5000); abort.aborted = true; NET.via = s.id; saveVia(s.id); return c; }
    catch (e) { const d = s.id + ': ' + e; if (NET.diag[NET.diag.length - 1] !== d) NET.diag.push(d); }
  }
  if (!silent) { mpStatus('Trying relay servers... (room ' + code + ')'); jpStage('relay', 'try'); }
  const rc = await relayP;
  if (rc) { NET.via = 'relay'; saveVia('relay'); if (!silent) jpStage('relay', 'ok'); return rc; }
  if (!silent) jpStage('relay', 'fail');
  if (NET.diag[NET.diag.length - 1] !== 'relay: unreachable') NET.diag.push('relay: unreachable');
  return null;
}
let _nbRecon = null, _pingT = 0;
function nbReconShow(on, txt) { if (!_nbRecon) { _nbRecon = document.createElement('div'); _nbRecon.id = 'nbRecon'; _nbRecon.style.cssText = 'position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:9998;background:rgba(10,14,30,.92);border:1px solid #ffb25a;color:#ffd9a0;padding:8px 16px;border-radius:12px;font:600 14px system-ui;pointer-events:none;display:none'; _nbRecon.textContent = txt || 'Connection dropped - reconnecting, stay on this screen'; document.body.appendChild(_nbRecon); } _nbRecon.style.display = on ? 'block' : 'none'; }
// The host side of the same silence. A guest whose link dies stops sending, so their character just
// stands there while the host keeps playing: the host has no idea the other person is frozen. Name
// them on screen for as long as they are quiet, and say so when the relay itself is gone.
// Packets per second from each player. A phone on a dying link starts dropping packets long before
// it goes completely silent, so the party sheet can show that instead of waiting for the freeze.
setInterval(() => { for (const c of NET.conns.values()) { c.__rate = c.__n || 0; c.__n = 0; } }, 1000);
let _nbHostWarn = null;
setInterval(() => {
  if (NET.mode !== 'host' || !NET.started || state.over) { if (_nbHostWarn) _nbHostWarn.style.display = 'none'; return; }
  const now = performance.now(), quiet = [];
  for (const [pid, c] of NET.conns) { if (!pid || !c.open) continue; const pl = NET.players.get(pid); const q = now - (c.__seen || now); if (pl && q > 5000) quiet.push(pl.name + ' ' + Math.round(q / 1000) + 's'); }
  const relayClients = [...NET.conns.values()].filter((c) => c.relay && c.open).length;
  const relayUp = RELAY.host ? RELAY.host.live.filter((m) => m.ready).length : 0;
  if (!quiet.length && !(relayClients && !relayUp)) { if (_nbHostWarn) _nbHostWarn.style.display = 'none'; return; }
  if (!_nbHostWarn) { _nbHostWarn = document.createElement('div'); _nbHostWarn.id = 'nbHostWarn'; _nbHostWarn.style.cssText = 'position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:9998;background:rgba(40,10,10,.92);border:1px solid #ff6a4a;color:#ffd0c4;padding:8px 14px;border-radius:12px;font:600 13px system-ui;max-width:90vw;text-align:center;pointer-events:none'; document.body.appendChild(_nbHostWarn); }
  _nbHostWarn.textContent = quiet.length ? 'No word from ' + quiet.join(', ') + ' - they may be frozen on their screen.' : 'Relay lost - the players on it will freeze. Direct players are unaffected.';
  _nbHostWarn.style.display = 'block';
}, 1000);
// A relayed player can be in the room and get no frames at all (a relay server that carries the join
// but not the snapshots, or the host on a server this phone cannot reach). Say it on screen instead
// of leaving a frozen arena that looks like a slow phone.
let _nbSnapWarn = null;
setInterval(() => {
  if (NET.mode !== 'client' || state.over) { if (_nbSnapWarn) _nbSnapWarn.style.display = 'none'; return; }
  const quiet = performance.now() - (NET.lastSnap || 0);
  if (quiet < 4000) { if (_nbSnapWarn) _nbSnapWarn.style.display = 'none'; return; }
  if (!_nbSnapWarn) { _nbSnapWarn = document.createElement('div'); _nbSnapWarn.id = 'nbSnapWarn'; _nbSnapWarn.style.cssText = 'position:fixed;bottom:104px;left:50%;transform:translateX(-50%);z-index:9998;background:rgba(40,10,10,.92);border:1px solid #ff6a4a;color:#ffd0c4;padding:8px 14px;border-radius:12px;font:600 13px system-ui;max-width:88vw;text-align:center;pointer-events:none'; document.body.appendChild(_nbSnapWarn); }
  _nbSnapWarn.textContent = 'No game data from the host for ' + Math.round(quiet / 1000) + 's. This connection is not carrying the room.';
  try { netUi(); } catch (e) {}
  _nbSnapWarn.style.display = 'block';
}, 1000);
function finishOk(c, how) {
  nbReconShow(false); jpHide();
  NET.mode = 'client'; if (c._peer) NET.peer = c._peer; NET.hostConn = c; NET.joining = false; NET.via = how; NET.reconn = 0; netUi();
  mpStatus('Connected (' + how + ')' + (NET.diag.length ? ' - failed paths: ' + diagStr() : '') + '. Waiting for the host to start...');
  if (VC.on) netSend({ t: 'vj', on: 1 });
}
function onNetClose() {
  if (NET.lan && NET.mode === 'client') { if (!state.over) { state.over = true; state.alive = false; state.phase = 'over'; if (document.exitPointerLock) document.exitPointerLock(); showMenu('DISCONNECTED', 'The Wi-Fi link to the host dropped. Join again with a new code.', 'BACK TO LOBBY', true); } return; }
  if (NET.mode !== 'client' || state.over || NET.reconn > 0) { if (NET.mode === 'client' && state.over) netUi(); return; }
  NET.reconn = 1; netUi(); nbReconShow(true); say('CONNECTION LOST', 2.2, 'auto-reconnecting...');
  const again = async () => {
    if (NET.mode !== 'client' || state.over) { NET.reconn = 0; netUi(); return; }
    const c = await joinChain(NET.room, true);
    if (c) { finishOk(c, NET.via); say('RECONNECTED', 1.8, 'back in the game (' + NET.via + ')'); return; }
    NET.reconn++; netUi();
    if (NET.reconn > 40) { NET.reconn = 0; netUi(); nbReconShow(false); state.over = true; state.alive = false; state.phase = 'over'; if (document.exitPointerLock) document.exitPointerLock(); showMenu('DISCONNECTED', 'The host left or the connection dropped, and auto-reconnect gave up. Last errors: ' + diagStr(), 'BACK TO LOBBY', true); return; }
    setTimeout(again, Math.min(15000, 1000 * Math.pow(2, Math.min(NET.reconn, 4))));
  };
  setTimeout(again, 800);
}
function joinRoom(code) {
  audioInit(); NET.name = myName(); code = (code || '').trim().toUpperCase(); if (code.length < 4) { mpStatus('Enter the room code'); return; }
  if (NET.joining) return; NET.joining = true; NET.room = code; NET.diag = []; NET.fallbackMsg = null; netUi();
  (async () => {
    let round = 0;
    // v12e264: a shared link used to retry six rounds with no way out, parking the party panel over the
    // game for well over a minute with no answer. From a link it now tries three quick rounds, then drops
    // back to solo, closes the panel and takes the room out of the URL so a reload does not repeat it.
    const maxRounds = NET.autoJoin ? 2 : 6;
    // v12e267: a join must never hang. Whatever the transports do, the player gets an answer inside
    // this budget: 12 s from an invite link, 20 s when they typed the code themselves.
    const t0 = performance.now(), hardAt = t0 + (NET.autoJoin ? 12000 : 20000);
    while (NET.joining && round < maxRounds) {
      round++;
      const budget = Math.max(800, hardAt - performance.now());
      const c = await Promise.race([joinChain(code, false), new Promise((r) => setTimeout(() => r('__timeout'), budget))]);
      if (c === '__timeout') break;
      // every transport reports the same thing for a room that does not exist, so stop at the first
      // answer instead of walking the whole ladder: a dead code fails in seconds, not twenty
      if (/room not found/i.test(diagStr())) break;
      if (c) { NET.autoJoin = false; finishOk(c, NET.via); return; }
      if (!NET.joining) return;
      const wait = Math.min(NET.autoJoin ? 4000 : 12000, 1500 * round);
      mpStatus('No path worked yet (' + diagStr() + '). Auto-retry ' + round + ' in ' + Math.round(wait / 1000) + 's...');
      await new Promise((r) => setTimeout(r, wait));
    }
    if (NET.joining) {
      NET.joining = false; jpHide(); netUi(); const _auto = NET.autoJoin; NET.autoJoin = false; NET.room = '';
      const _why = diagStr();
      mpStatus('Could not connect to room ' + code + ' (' + Math.round((performance.now() - t0) / 1000) + 's). What was tried: ' + _why + '. The room may be closed, or your network may block the relay. Press Join to retry, or play solo.');
      try { console.warn('[net] join failed for room ' + code + ' after ' + Math.round((performance.now() - t0) / 1000) + 's; paths: ' + _why); } catch (e) {}
      if (_auto) {
        NET.fallbackMsg = 'Room ' + code + ' is not open. You are solo on ' + (TH.name || MAP) + '. Press Create room to start a new one.';
        try { const u = new URL(location.href); u.searchParams.delete('room'); history.replaceState(null, '', u.pathname + u.search); } catch (e) {}
        const mp = $('mp'); if (mp) mp.open = false; const ri = $('roomIn'); if (ri) ri.value = '';
        document.body.classList.remove('menuopen');
        toast('Room ' + code + ' is not open - playing solo');
        mpStatus('Room ' + code + ' is not open. You are solo on ' + (TH.name || MAP) + '. Press Create room to start a new one.');
      }
    }
  })();
}
// ---------- Local Wi-Fi: manual WebRTC link, no internet and no server needed ----------
const LAN = { pend: null, pcs: [] };
const lanGather = (pc) => new Promise((r) => { if (pc.iceGatheringState === 'complete') return r(); const t = setTimeout(r, 3500); pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } }; });
const lanSay = (t) => { const el = $('lanSt'); if (el) el.textContent = t; };
const lanSlim = (sdp) => { const L = sdp.split('\r\n'), isC = (l) => l.indexOf('a=candidate:') === 0, v6 = (l) => { const f = l.split(' '); return (f[4] || '').indexOf(':') >= 0; }; const keep = L.filter((l) => !isC(l) || !v6(l)); return keep.some(isC) ? keep.filter((l) => l.indexOf('a=extmap-allow-mixed') !== 0 && l.indexOf('a=msid-semantic') !== 0).join('\r\n') : sdp; };
const lanPack = (kind, sdp) => 'NB1~' + kind + '~' + MAP + '~' + btoa(lanSlim(sdp));
const lanUnpack = (txt) => { const p = String(txt || '').trim().split('~'); if (p.length !== 4 || p[0] !== 'NB1') return null; try { return { kind: p[1], map: p[2], sdp: atob(p[3]) }; } catch (e) { return null; } };
const lanLoad = (src) => new Promise((res, rej) => { const el = document.createElement('script'); el.src = src; el.onload = res; el.onerror = rej; document.head.appendChild(el); });
async function drawQr(cv, text) {
  if (!cv || !text) return;
  try {
    if (!window.qrcode) await lanLoad('lib/qrgen.js');
    // v12e266: this qrcode build does not auto-size on typeNumber 0 - it threw and the QR silently
    // never drew. Walk the versions up until the link fits.
    let q = null;
    for (let tv = 1; tv <= 40 && !q; tv++) { try { const cand = window.qrcode(tv, 'M'); cand.addData(text); cand.make(); q = cand; } catch (e) {} }
    if (!q) throw new Error('qr too long');
    const n = q.getModuleCount(), px = Math.max(2, Math.floor(280 / (n + 8))), sz = (n + 8) * px;
    cv.width = cv.height = sz; const x = cv.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, sz, sz); x.fillStyle = '#000';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect((c + 4) * px, (r + 4) * px, px, px);
    // v12e264: a QR that fails to draw left an empty white square in the party panel
    { const px0 = x.getImageData(0, 0, Math.max(1, sz), Math.max(1, sz)).data; let dark0 = 0; for (let i = 0; i < px0.length; i += 4) { if (px0[i] < 128 && px0[i + 3] > 0) { dark0++; if (dark0 > 40) break; } }
      if (dark0 <= 40) { cv.style.display = 'none'; return; } }
    cv.style.background = '#fff'; cv.style.display = 'block'; cv.style.width = cv.style.height = '180px'; cv.style.imageRendering = 'pixelated';
  } catch (e) { cv.style.display = 'none'; cv.style.background = 'transparent'; }
}
async function lanShowQr() {
  const cv = $('lanQr'), v = $('lanOut').value; if (!cv) return;
  if (!v) { cv.style.display = 'none'; return; }
  try { if (!window.qrcode) await lanLoad('lib/qrgen.js'); let q = null; for (let tv = 1; tv <= 40 && !q; tv++) { try { const cand = window.qrcode(tv, 'L'); cand.addData(v); cand.make(); q = cand; } catch (e) {} } if (!q) throw new Error('qr too long'); const n = q.getModuleCount(), px = Math.max(2, Math.floor(300 / (n + 8))), sz = (n + 8) * px; cv.width = cv.height = sz; const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, sz, sz); x.fillStyle = '#000'; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect((c + 4) * px, (r + 4) * px, px, px); cv.style.display = 'block'; cv.style.width = '270px'; cv.style.height = '270px'; cv.style.imageRendering = 'pixelated'; }
  catch (e) { cv.style.display = 'none'; lanSay('Could not draw the QR. Use Copy / Share instead.'); }
}
let lanScanOn = false;
async function lanScan() {
  if (lanScanOn) return; if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { lanSay('This browser cannot open the camera here. Paste the code instead.'); return; }
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); } catch (e) { lanSay('Camera not allowed. Allow camera access or paste the code instead.'); return; }
  lanScanOn = true; const ov = document.createElement('div'); ov.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center';
  const vid = document.createElement('video'); vid.setAttribute('playsinline', ''); vid.muted = true; vid.srcObject = stream; vid.style.cssText = 'width:100%;max-height:75%;object-fit:contain'; const tx = document.createElement('div'); tx.style.cssText = 'color:#fff;padding:10px;font:14px sans-serif'; tx.textContent = 'Point the camera at the other phone\'s QR code'; const bt = document.createElement('button'); bt.className = 'chip'; bt.textContent = 'Cancel'; ov.append(vid, tx, bt); document.body.appendChild(ov);
  const stop = () => { lanScanOn = false; try { stream.getTracks().forEach((t) => t.stop()); } catch (e) {} ov.remove(); }; bt.onclick = stop; await vid.play().catch(() => {});
  let det = null; if (window.BarcodeDetector) { try { det = new BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { det = null; } }
  if (!det && !window.jsQR) { try { await lanLoad('lib/jsqr.js'); } catch (e) { stop(); lanSay('Scanner failed to load. Paste the code instead.'); return; } }
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  while (lanScanOn) {
    let txt = null;
    try { if (vid.videoWidth) { if (det) { const r = await det.detect(vid); if (r.length) txt = r[0].rawValue; } else { const sc = Math.min(1, 640 / vid.videoWidth); cv.width = Math.floor(vid.videoWidth * sc); cv.height = Math.floor(vid.videoHeight * sc); cx.drawImage(vid, 0, 0, cv.width, cv.height); const im = cx.getImageData(0, 0, cv.width, cv.height), r = window.jsQR(im.data, im.width, im.height); if (r) txt = r.data; } } } catch (e) {}
    if (txt && lanUnpack(txt)) { stop(); $('lanIn').value = txt; lanSay('QR scanned.'); $('lanGo').click(); return; }
    await new Promise((r) => setTimeout(r, 180));
  }
}
async function lanHostOffer() {
  if (!window.RTCPeerConnection) { lanSay('This browser has no WebRTC'); return; }
  audioInit(); NET.name = myName();
  if (NET.mode !== 'host') { NET.mode = 'host'; NET.room = genCode(); NET.pid = 0; NET.lan = 1; lobbyShow(); netUi(); }
  lanSay('Making a code...');
  const pc = new RTCPeerConnection({ iceServers: [] }), dc = pc.createDataChannel('nb', { ordered: true });
  LAN.pend = pc; LAN.pcs.push(pc);
  dc.onopen = () => { const rc = new RConn((m) => { if (dc.readyState === 'open') dc.send(JSON.stringify(m)); }); rc.lan = true; dc.onmessage = (e) => { let d; try { d = JSON.parse(e.data); } catch (x) { return; } rc.emit('data', d); }; dc.onclose = () => { if (rc.open) { rc.open = false; rc.emit('close'); } }; hostAccept(rc); lanSay('A player connected over Wi-Fi. Press "Add player" again for the next one.'); if (LAN.pend === pc) LAN.pend = null; };
  await pc.setLocalDescription(await pc.createOffer()); await lanGather(pc);
  $('lanOut').value = lanPack('o', pc.localDescription.sdp); $('lanIn').value = ''; lanShowQr();
  lanSay('Let the other phone scan the QR (or send the code). Then scan its answer QR with Scan QR (or paste its code) and press Connect.');
}
async function lanJoinCode(txt) {
  const d = lanUnpack(txt); if (!d || d.kind !== 'o') { lanSay('That is not a host code. Use the code from "Host on Wi-Fi".'); return; }
  if (d.map && d.map !== MAP) { save.map = d.map; persist(); location.replace(location.pathname + '?map=' + d.map + '&lanjoin=' + encodeURIComponent(txt.trim())); return; }
  audioInit(); NET.name = myName(); NET.lan = 1; NET.room = 'WIFI'; NET.joining = true; lanSay('Connecting...');
  const pc = new RTCPeerConnection({ iceServers: [] }); LAN.pcs.push(pc); let done = false;
  pc.ondatachannel = (ev) => {
    const dc = ev.channel; const c = new RConn((m) => { if (dc.readyState === 'open') dc.send(JSON.stringify(m)); }); c.lan = true;
    dc.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (m && m.t === 'wel' && !done) { done = true; NET.joining = false; finishOk(c, 'wifi'); } clientMsg(m); };
    dc.onclose = () => { if (c.open) { c.open = false; c.emit('close'); } }; c.on('close', onNetClose);
    const hi = () => c.send({ t: 'hi', name: NET.name, cls: settings.cls, col: colHex(settings.col), tk: NET.token });
    if (dc.readyState === 'open') hi(); else dc.onopen = hi;
  };
  pc.onconnectionstatechange = () => { if (!done && (pc.connectionState === 'failed')) { NET.joining = false; lanSay('Could not link. Phones must be on the same Wi-Fi (or one phone hotspot) and the router must allow devices to talk to each other.'); } };
  await pc.setRemoteDescription({ type: 'offer', sdp: d.sdp }); await pc.setLocalDescription(await pc.createAnswer()); await lanGather(pc);
  $('lanOut').value = lanPack('a', pc.localDescription.sdp); lanShowQr();
  lanSay('Now the host scans this QR with Scan QR (or you send the code back). Waiting for the host...');
}
async function lanHostConnect(txt) {
  const d = lanUnpack(txt); if (!d || d.kind !== 'a') { lanSay('That is not an answer code from the other phone.'); return; }
  const pc = LAN.pend; if (!pc) { lanSay('Press "Add player" first to make a new code.'); return; }
  try { await pc.setRemoteDescription({ type: 'answer', sdp: d.sdp }); lanSay('Linking...'); } catch (e) { lanSay('Could not use that code. Press "Add player" for a fresh one.'); }
}
{ const g = (id) => $(id);
  if (g('lanHost')) {
    g('lanHost').addEventListener('click', lanHostOffer);
    g('lanScan').addEventListener('click', lanScan);
    g('lanJoin').addEventListener('click', () => { $('lanOut').value = ''; lanShowQr(); lanSay('Paste the host code below, then press Connect.'); LAN.mode = 'join'; });
    g('lanGo').addEventListener('click', () => { if (NET.mode === 'host') lanHostConnect($('lanIn').value); else lanJoinCode($('lanIn').value); });
    g('lanCopy').addEventListener('click', async () => { const v = $('lanOut').value; if (!v) return; try { if (navigator.share) await navigator.share({ text: v }); else await navigator.clipboard.writeText(v); lanSay('Code copied / shared.'); } catch (e) { $('lanOut').select(); try { document.execCommand('copy'); lanSay('Code copied.'); } catch (x) {} } });
    const lj = new URLSearchParams(location.search).get('lanjoin'); if (lj) setTimeout(() => { const t = document.querySelector('button.nv[data-tab=coop]'); if (t) t.click(); $('mp').open = true; $('lanIn').value = lj; lanJoinCode(lj); }, 900);
  } }
function mkPlayer(pid, name) { let p = NET.players.get(pid); if (!p) { p = { pid, name: name || 'Player', pos: new THREE.Vector3(0, 1.7, TH.spawnZ || 22), yaw: 0, pitch: 0, hp: 100, alive: true, mv: 0, cur: 'rifle', av: null }; NET.players.set(pid, p); } if (name) p.name = name; return p; }
function clientMsg(m) {
  if (m.t === 'wel' || m.t === 'start') NET.sqSeen = 0;
  if (!m || typeof m !== 'object') return;
  switch (m.t) {
    case 'wel': if (m.lay) { try { const s = JSON.stringify(m.lay); if (localStorage.getItem('nb10layout') !== s) { localStorage.setItem('nb10layout', s); if (!m.kit || m.kit === KIT) { location.replace(location.pathname + (NET.lan ? '?map=' + (m.map || MAP) : '?room=' + NET.room + '&map=' + (m.map || MAP))); return; } } } catch (e) {} }
    if (m.kit && m.kit !== KIT) { try { localStorage.setItem('nb10kit', m.kit); } catch (e) {} location.replace(location.pathname + (NET.lan ? '?map=' + (m.map || MAP) : '?room=' + NET.room + '&map=' + (m.map || MAP))); return; } if (m.map && m.map !== MAP) { save.map = m.map; persist(); location.replace(location.pathname + (NET.lan ? '?map=' + m.map : '?room=' + NET.room + '&map=' + m.map)); return; } mpStatus('Connected' + (NET.via ? ' (' + NET.via + ')' : '') + '. Waiting for the host to start...'); NET.pid = m.pid; for (const p of NET.players.values()) if (p.av) { scene.remove(p.av.root); p.av = null; } NET.players.clear(); mkPlayer(0, m.host); for (const p of m.players) if (p.pid !== NET.pid) mkPlayer(p.pid, p.name); lobbyShow(); $('play').style.display = 'none'; $('diffRow').style.display = 'none'; break;
    case 'full': mpStatus('Room is full (16 players max).'); break;
    case 'vj': voicePeer(m.pid, m.on); break;
    case 'vl': (m.list || []).forEach((p) => voicePeer(p, 1)); break;
    case 'vfull': voiceFail('Voice is full (8 talkers max)'); break;
    case 'sig': voiceSig(m.from, m.d); break;
    case 'pscore': { NET.lastRows = m.rows || []; if (m.feed) say(m.feed, 1.8); const r = (m.rows || []).find((x) => x[0] === NET.pid); if (r) { state.pk = r[3]; updateHud(); } break; }
    case 'ping': { const p = NET.players.get(m.pid); showPing(+m.x || 0, +m.z || 0, m.pid === 0 ? 'Host' : (p ? p.name : ''), m.pid); break; }
    case 'mev': mevStart(m.k, m.pts, m.len); break;
    case 'kf': { const _m = { n: m.n, w: '', h: m.h, t: m.t, b: m.b }; if (window.__kfShow) window.__kfShow(_m); break; }
    case 'rdys': { if (window.__rdyUpdate) window.__rdyUpdate(m.s || {}); break; }
    case 'sbl': { if (Array.isArray(m.rows)) window.__sbData = m.rows.slice(0, 20).map((r) => [String(r[0] || '').slice(0, 14), String(r[1] || '').slice(0, 8), +r[2] || 0, +r[3] || 0, +r[4] || 0]); break; }
    case 'emo': { const p = NET.players.get(m.pid); showEmo(m.pid === 0 ? 'Host' : (p ? p.name : ''), String(m.e).slice(0, 4)); break; }
    case 'sw': swStart(+m.x || 0, +m.z || 0); break;
    case 'pulse': healPulse(+m.x || 0, +m.z || 0, 40); break;
    case 'revive': reviveInPlace(); break;
    case 'col': { const p = mkPlayer(m.pid); p.col = +m.col || 0; if (p.av) { scene.remove(p.av.root); p.av = null; } break; }
    case 'join': if (m.pid !== NET.pid) mkPlayer(m.pid, m.name); refreshLobby(); if (NET.started) say(m.name + ' joined', 2); break;
    case 'leave': { const p = NET.players.get(m.pid); if (p && p.av) scene.remove(p.av.root); NET.players.delete(m.pid); refreshLobby(); if (NET.started) say((m.name || 'A player') + ' left', 2); break; }
    case 'lost': { const p = NET.players.get(m.pid); if (p) p.gone = 1; refreshLobby(); if (NET.started) say((m.name || 'A player') + ' disconnected', 2, 'waiting for them to come back'); break; }
    case 'back': { const p = NET.players.get(m.pid); if (p) { p.gone = 0; p.alive = true; } refreshLobby(); if (NET.started) say((m.name || 'A player') + ' is back', 2); break; }
    case 'start': if (NET.started) break; NET.started = true; NET.endless = !!m.e; NET.gm = m.gm || (m.e ? 'endless' : 'campaign'); NET.pvpEnd = m.pt ? performance.now() + m.pt * 1000 : 0; state.pk = 0; state.lastBy = null; $('menu').style.display = 'none'; resetGame(true); state.alive = true; state.phase = 'play'; setMusic(true); if (!IS_TOUCH && renderer.domElement.requestPointerLock) renderer.domElement.requestPointerLock(); say('CO-OP', 2, 'Click the screen if the mouse is not captured'); break;
    case 'wv': { $('shop').style.display = 'none'; if (!state.down) { state.alive = true; state.phase = 'play'; } if (m.st) say(m.st, 4, m.ss || ''); else say(m.boss ? 'BOSS WAVE ' + m.w : 'WAVE ' + m.w + (m.ev ? ': ' + m.ev : ''), 2.4, m.boss ? bossSub(m.w) : (m.evs || 'Eliminate all drones')); sfx('wave'); break; }
    case 'bonus': { state.coins += m.b; const _ch = (state.alive && !state.down && state.hp < state.maxHp) ? Math.min(8, state.maxHp - state.hp) : 0; if (_ch > 0) state.hp += _ch; say('WAVE CLEARED', 2, '+' + m.b + ' coins' + (_ch > 0 ? ', +' + _ch + ' health' : '')); } sfx('wave', 0.6); updateHud(); break;
    case 'brk': revive(); openShop(); renderSb(m.rows); $('nextWave').textContent = 'READY'; break;
    case 'hurt': state.lastBy = (m.by === undefined ? null : m.by); if (state.alive || state.phase === 'play') hurt(m.n, new THREE.Vector3(m.x, 0, m.z)); break;
    case 'give': applyPickup(m.k, m.v, player.pos.clone().setY(1)); updateHud(); break;
    case 'killcred': killCredit(new THREE.Vector3(m.x || 0, 0, m.z || 0), !!m.b); break;
    case 'boom': { const b = barrels[m.i]; if (b) explode(b); break; }
    case 'fire': { const p = NET.players.get(m.pid); if (p) avatarFire(p, m.cur); break; }
    case 'over': if (state.over) break; NET.started = false; if (m.pvp) { state.over = true; state.alive = false; state.phase = 'over'; state.respawnT = 0; setZoom(false); if (document.exitPointerLock) document.exitPointerLock(); tc.fire = false; mouseDown = false; setMusic(false); sfx('win'); showMenu(m.wname || 'MATCH OVER', 'PvP arena - first to ' + (m.target || 10) + ' kills.<br>' + pvpTable(m.rows), 'BACK TO LOBBY', true); break; } if (window.__nbBoardRows) window.__nbBoardRows(m.rows, m.w, false); state.over = true; state.alive = false; state.phase = 'over'; setZoom(false); if (document.exitPointerLock) document.exitPointerLock(); setMusic(false); sfx(m.win ? 'win' : 'lose'); showMenu(m.win ? (isStory() ? 'CAMPAIGN COMPLETE' : 'VICTORY') : 'YOU FELL', (m.win ? (isStory() ? 'The breach is closed. The team cleared all five stages.<br>' : 'The team cleared all ' + maxWave() + ' waves.<br>') : 'The team fell on wave <b>' + m.w + '</b>.<br>') + 'Team score <b>' + m.sc + '</b><br><b>+' + awardCores(m.win, m.w, m.sc) + ' cores</b>' + sbTable(m.rows), 'BACK TO LOBBY', true); break;
    case 's': NET.snapN = (NET.snapN || 0) + 1; NET.lastSnap = performance.now(); if (m.sq) { if (m.sq <= (NET.sqSeen || 0)) break; NET.sqSeen = m.sq; } applySnap(m); break;
  }
}
function clientKill(e) {
  e.dead = true; e.deadT = 0; if (e.laser) e.laser.visible = false; if (e.blinkRing) { scene.remove(e.blinkRing); e.blinkRing = null; } if (e.blinkDisc) { scene.remove(e.blinkDisc); e.blinkDisc = null; } e.blinkT = 0; if (e.shieldMesh) e.shieldMesh.visible = false; if (e.plateMesh) e.plateMesh.visible = false; if (e.type === 'bomber') { playSheet(boomSheet, e.root.position.clone().setY(1), 4.2, 22, THREE.NormalBlending); sfx('boom', 0.6); } if (e.anim) { animPlay(e, 'Death', 0.08, 1.2); playSheet(boomSheet, e.root.position.clone().setY(1.1 * e.scale), 2.6 * e.scale, 22, THREE.AdditiveBlending); } sfx('die', 0.5); e.bar.visible = false;
  e.root.traverse((o) => { if (o.isMesh) { const k = enemyMeshes.indexOf(o); if (k >= 0) enemyMeshes.splice(k, 1); } });
}
function removeEnemy(e) { scene.remove(e.root); if (e.laser) scene.remove(e.laser); e.root.traverse((o) => { if (o.isMesh) { const k = enemyMeshes.indexOf(o); if (k >= 0) enemyMeshes.splice(k, 1); } }); const k = enemies.indexOf(e); if (k >= 0) enemies.splice(k, 1); NET.emap.delete(e.id); }
function applySnap(s) {
  state.wave = s.w; state.score = s.sc; state.toSpawn = s.ts;
  if (s.lg) { LG.cyc = +s.lg[0] || 0; LG.ph = +s.lg[1] || 0; }
  if (NET.mode === 'client') { const zq = JSON.stringify(s.zg || []); if (zq !== ZG._k) { ZG._k = zq; ZG.set(s.zg || []); } }
  if (NET.mode === 'client') { const aq = JSON.stringify(s.ac || []); if (aq !== ACID._k) { ACID._k = aq; ACID.set(s.ac || []); } const rq = JSON.stringify(s.rf || []); if (rq !== RIFT._k) { RIFT._k = rq; RIFT.set(s.rf || []); } }
  if (NET.mode === 'client') { const q = s.gl; const ng = q ? { n: String(q[0]).slice(0, 14), v: +q[1] || 0, t: +q[2] || 1, done: !!q[3] } : null; if (JSON.stringify(ng) !== JSON.stringify(state.goal)) { state.goal = ng; goalUi(); } }
  if (s.ch != null && s.ch >= 0) { state.coreHp = s.ch; updateHud(); }
  const seen = new Set();
  for (const r of s.en) {
    const id = r[0]; seen.add(id); let e = NET.emap.get(id);
    if (!e) { if (r[7]) continue; e = makeEnemy(TYPE_NAMES[r[1]] || 'grunt', r[2], r[3], state.wave); e.id = id; e.maxHp = 100; e.net = {}; e.hpW = 1; NET.emap.set(id, e); }
    const n = e.net; n.x = r[2]; n.z = r[3]; n.ry = r[4]; n.a = r[5]; n.fl = r[8]; n.y = r[9] || 0; e.hp = r[6] * e.maxHp;
    if (r[7] && !e.dead) clientKill(e);
  }
  for (const e of enemies.slice()) if (e.id != null && !seen.has(e.id) && !e.dead) removeEnemy(e);
  // bolts
  const bs = new Set();
  for (const b of s.bo) { bs.add(b[0]); let o = NET.bmap.get(b[0]); if (!o) { const m = new THREE.Mesh(boltGeo, b[7] === 1 ? boltMatB : b[7] === 2 ? boltMatC : boltMat); if (b[7]) m.scale.setScalar(b[7] === 1 ? 1.5 : 1.3); scene.add(m); o = { m, v: new THREE.Vector3() }; NET.bmap.set(b[0], o); } o.m.position.set(b[1], b[2], b[3]); o.v.set(b[4], b[5], b[6]); }
  for (const [id, o] of NET.bmap) if (!bs.has(id)) { scene.remove(o.m); NET.bmap.delete(id); }
  // pickups
  const ps = new Set();
  if (s.sk && TH.strikes) { for (const q of s.sk) { { const k = q[0] + ',' + q[1], nw = performance.now(); STRIKE.seen = STRIKE.seen || new Map(); if (!STRIKE.seen.has(k) || nw - STRIKE.seen.get(k) > 4000) { STRIKE.seen.set(k, nw); addStrike(q[0], q[1], q[2]); } } } } if (s.qk && TH.quake) { QUAKE.t = s.qk[0]; QUAKE.r = s.qk[1]; QUAKE.warn = s.qk[2]; } if (s.mt && TH.meteor) { for (const q of s.mt) { const k = q[0] + ',' + q[1], nw = performance.now(); MET.seen = MET.seen || new Map(); if (!MET.seen.has(k) || nw - MET.seen.get(k) > 4000) { MET.seen.set(k, nw); metShow(q[0], q[1], q[2]); } } } if (s.sw && TH.sweep) { SWP.a = s.sw[0]; SWP.spd = s.sw[1]; } if (s.dv && TH.cyclone) { if (!DVL.inited) initDvl(); for (let i = 0; i < s.dv.length && i < DVL.list.length; i++) { DVL.list[i].x = s.dv[i][0]; DVL.list[i].z = s.dv[i][1]; } } if (s.ep && TH.nexus) { if (s.ep[2] > (EMP.down || 0) + 0.5) empFireFx(); EMP.t = s.ep[0]; EMP.warn = s.ep[1]; EMP.down = s.ep[2]; }
  if (s.mp) { LAVA.ph = s.mp[0]; LAVA.t = s.mp[1]; WELL.sign = s.mp[2]; WELL.t = s.mp[3]; BELT.t = s.mp[4]; BELT.list.forEach((b) => { b.dir = s.mp[5]; }); }
  for (const r of s.pk) { ps.add(r[0]); let p = pickups.find((q) => q.id === r[0]); if (!p) { dropPickup({ x: r[2], z: r[3] }, KINDS[r[1]], r[5], r[0], true); p = pickups[pickups.length - 1]; } p.life = r[4]; }
  for (let i = pickups.length - 1; i >= 0; i--) if (!ps.has(pickups[i].id)) { scene.remove(pickups[i].m); pickups.splice(i, 1); }
  // deployables (mirrored, logic runs host-side)
  { const ds = new Set();
    for (const r of s.dp || []) { ds.add(r[0]); let d = deployables.find((q) => q.id === r[0]); if (!d) { deploy(['mine', 'turret', 'wall', 'spikes', 'slow'][r[1]] || 'mine', r[2], r[3]); d = deployables[deployables.length - 1]; d.id = r[0]; d.remote = true; } d.life = r[4]; }
    for (let i = deployables.length - 1; i >= 0; i--) if (deployables[i].remote && !ds.has(deployables[i].id)) { const d = deployables[i]; if (d.kind === 'mine') { playSheet(boomSheet, new THREE.Vector3(d.x, 0.8, d.z), 3.6, 22, THREE.NormalBlending); sfx('boom', 0.6); } if (d.col) { const ci = colliders.indexOf(d.col); if (ci >= 0) colliders.splice(ci, 1); } if (d.sol) { const si = solids.indexOf(d.sol); if (si >= 0) solids.splice(si, 1); } scene.remove(d.m); deployables.splice(i, 1); } }
  // bots (mirrored)
  { const btl = s.bt || [];
    while (BOTS.length < btl.length) spawnBot(true);
    while (BOTS.length > btl.length) { const b = BOTS.pop(); spark(b.grp.position.clone().setY(0.6), 0xffa14a, 16, 7); sfx('boom', 0.5); scene.remove(b.grp); }
    btl.forEach((r, i) => { const b = BOTS[i]; b.grp.position.x = r[0]; b.grp.position.z = r[1]; b.grp.rotation.y = r[2]; b.hp = r[3] / 100 * b.maxHp; }); }
  // players
  for (const r of s.pl) { if (r[0] === NET.pid) continue; const p = mkPlayer(r[0]); p.pos.set(r[1], r[2], r[3]); p.yaw = r[4]; p.pitch = r[5]; p.hp = r[6]; p.alive = !!r[7]; p.mv = r[8]; p.cur = r[9]; }
  for (const k of [...NET.players.keys()]) if (!s.pl.some((r) => r[0] === k) && k !== NET.pid) { const p = NET.players.get(k); if (p.av) scene.remove(p.av.root); NET.players.delete(k); }
}
function clientStep(dt) {
  const k = Math.min(1, dt * 12); let boss = null;
  for (const e of enemies.slice()) {
    if (e.id == null) continue; const n = e.net; if (!n) continue;
    if (e.dead) { if (e.root.userData.sh) e.root.userData.sh.visible = false; if (e.root.userData.hbBg) { e.root.userData.hbBg.visible = false; e.root.userData.hbFg.visible = false; } e.deadT += dt; if (e.anim) { e.anim.mixer.update(dt); e.anim.gun.visible = e.deadT < 0.6; e.mat.emissive.setHex(e.deadT < 0.25 ? 0xff5a20 : 0x000000); }
      // v12e272: the host path topples a dead box enemy but this path, which is the one solo play uses,
      // left it standing upright for a second and a half and then sank it. Same animation here.
      else if (!e.fly) { const _k2 = Math.min(1, e.deadT / 0.5); e.root.rotation.x = -_k2 * 1.5; e.root.rotation.y += dt * (1 - _k2) * 3; e.root.position.y = -_k2 * 0.25; }
      if (e.deadT > 1.6) e.root.position.y -= (e.deadT - 1.6) * 1.5; if (e.deadT > 3) removeEnemy(e); continue; }
    if (e.type === 'boss') boss = e;
    const p = e.root.position; p.x += (n.x - p.x) * k; p.z += (n.z - p.z) * k; if (n.y !== undefined) p.y += (n.y - p.y) * k; let da = n.ry - e.root.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); e.root.rotation.y += da * k;
    if (e.anim) {
      const nm = ANIMS[n.a] || 'Idle'; animPlay(e, nm, nm === 'Punch' ? 0.1 : 0.2, nm === 'Running' ? 1.2 : nm === 'Punch' ? 1.6 : 1);
      if (n.fl & 2) { if (!e.gunPrev) { e.anim.flashT = 0.08; const wp = new THREE.Vector3(); e.anim.glow.getWorldPosition(wp); playSheet(flashSheet, wp, 0.7 * e.scale, 40, THREE.AdditiveBlending); } e.gunPrev = true; } else e.gunPrev = false;
      if (e.anim.flashT > 0) { e.anim.flashT -= dt; e.anim.flash.intensity = e.anim.flashT > 0 ? 6 : 0; e.anim.glow.scale.setScalar(e.anim.flashT > 0 ? 2.2 : 1); }
      e.anim.mixer.update(dt);
    }
    if (e.shieldMesh) { e.shieldMesh.visible = !!(n.fl & 4); e.shieldMesh.material.opacity = 0.2 + Math.sin(performance.now() / 250) * 0.04; } if (e.plateMesh) e.plateMesh.visible = !!(n.fl & 512);
    if (e.type === 'sentinel') updateLaser(e, !!(n.fl & 8), tgtEye());
    if (e.type === 'boss' && (n.fl & 16384)) {
      if (!e.orbs) { const _og = new THREE.BoxGeometry(0.5, 0.5, 0.5), _om = new THREE.MeshBasicMaterial({ color: 0xc070ff, fog: false }); e.orbs = []; for (let _oi = 0; _oi < 6; _oi++) { const _o = new THREE.Mesh(_og, _om); e.root.add(_o); e.orbs.push(_o); } }
      const _tt = performance.now() / 1000, _gp = !!(n.fl & 8192); e.orbA = (e.orbA || 0) + dt * (_gp ? 5 : 1.6);
      for (let _oi = 0; _oi < 6; _oi++) { const _oa = e.orbA + _oi * 1.0472, _or = _gp ? 2.0 : 2.8; e.orbs[_oi].position.set(Math.cos(_oa) * _or, 2.1 + Math.sin(_tt * 2 + _oi) * 0.3, Math.sin(_oa) * _or); e.orbs[_oi].rotation.set(_tt * 2, _tt * 3, 0); }
      if (_gp) {
        if (!e.gpRing) { const _gr = new THREE.Mesh(new THREE.RingGeometry(5.6, 6, 40), new THREE.MeshBasicMaterial({ color: 0xc070ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); _gr.rotation.x = -Math.PI / 2; _gr.position.y = 0.07; e.root.add(_gr); e.gpRing = _gr; e.gpC = 1.8; say('GRAVITY PULL', 1.1, 'It drags you in. Break away or sprint out!'); sfx('pull', 0.8); }
        e.gpC = Math.max(0, e.gpC - dt); e.gpRing.material.opacity = 0.4 + 0.5 * Math.abs(Math.sin(_tt * 14)); e.gpRing.scale.setScalar(Math.max(0.3, 0.3 + e.gpC / 1.8 * 1.5));
        if (e.gpC < 1.2 && state.alive && !state.down) { const _px = e.root.position.x - player.pos.x, _pz = e.root.position.z - player.pos.z, _pl = Math.hypot(_px, _pz); if (_pl > 4 && _pl < 40) { player.vel.x += _px / _pl * 45 * dt; player.vel.z += _pz / _pl * 45 * dt; } }
      } else if (e.gpRing) { e.root.remove(e.gpRing); e.gpRing.material.dispose(); e.gpRing = null; }
    }
    if ((n.fl & 32) && !e.elite) makeElite(e);
    if ((n.fl & 64) && !e.lurker) makeLurk(e);
    if ((n.fl & 128) && !e.bro) makeBro(e, !!(n.fl & 256));
    if (e.type === 'stalker') { e.cloaked = !!(n.fl & 16); e.root.visible = e.cloaked ? Math.sin(performance.now() / 90) > 0.2 : true; }
    if (n.fl & 1024) { e.mat.emissive.setHex(Math.sin(performance.now() / 55) > 0 ? 0x2a7a9a : 0x000000); e.mat.emissiveIntensity = 1; } else if (n.fl & 1) { e.mat.emissive.setHex(0xffffff); e.mat.emissiveIntensity = 0.8; } else if (n.fl & 2048) { e.mat.emissive.setHex(Math.floor(performance.now() / 100) % 2 ? 0x8a0a0a : 0x2a0000); e.mat.emissiveIntensity = 0.8; } else if (n.fl & 4096) { e.mat.emissive.setHex(Math.floor(performance.now() / 170) % 2 ? 0xc8a800 : 0x2a2200); e.mat.emissiveIntensity = 0.8; } else e.mat.emissive.setHex(0x000000);
    if (e.hp < e.maxHp && e.type !== 'boss') { e.bar.visible = true; e.bar.quaternion.copy(e.root.quaternion).invert().multiply(camera.quaternion); const f = Math.max(0.001, e.hp / e.maxHp); e.barFg.scale.x = f; e.barFg.position.x = -(1 - f) * e.barW / 2; barTint(e, (n.fl & 2048) ? 1 : (n.fl & 4096) || (n.fl & 1024) ? 2 : 0); }
  }
  const bb = $('bossbar');
  if (boss) { bb.style.display = 'block'; $('bossName').textContent = bossTitle(state.wave) + '  ' + Math.ceil(boss.hp / boss.maxHp * 100) + '%' + (boss.chanT ? ' - FINAL STAND' : boss.phase2 ? ' - BREACH' : boss.enraged ? ' - ENRAGED' : ''); bb.querySelector('.bar i').style.width = Math.max(0, boss.hp / boss.maxHp * 100) + '%'; } else bb.style.display = 'none';
  for (const o of NET.bmap.values()) o.m.position.addScaledVector(o.v, dt);
  NET.posT -= dt; if (NET.posT <= 0) { NET.posT = 0.05; netSend({ t: 'p', x: r2(player.pos.x), y: r2(player.pos.y), z: r2(player.pos.z), yaw: r2(player.yaw), pitch: r2(player.pitch), hp: Math.round(state.hp), al: state.down ? 0 : 1, mv: Math.hypot(player.vel.x, player.vel.z) > 0.5 ? 1 : 0, cur: state.cur, dr: DR.n, rt: NET.rtt || 0 }); }
}
// ---------- replay ----------
let REC = null, RP = null;
function recStart() { REC = { s: [], e: [], last: -1, map: MAP, mode: gameMode(), diff: settings.diff, cls: state.cls }; }
function recSample() { if (!REC || REC.s.length > 12000) return; const q = Math.round(state.time * 4); if (q === REC.last) return; REC.last = q; REC.s.push([q, Math.round(player.pos.x * 10), Math.round(player.pos.z * 10), Math.round(player.yaw * 50)]); }
function recEv(k, a, b) { if (!REC) return; REC.e.push([Math.round(state.time * 4), k, Math.round(a), Math.round(b || 0)]); }
function playReplay(R) {
  if (!R || !R.s || R.s.length < 4) { toast('No replay recorded yet'); return; }
  enemies.splice(0).forEach((e) => { scene.remove(e.root); if (e.laser) scene.remove(e.laser); }); enemyMeshes.length = 0;
  RP = { R, i: 0, ei: 0, t: 0, ghost: null };
  $('menu').style.display = 'none'; $('hud').style.display = 'none'; state.phase = 'replay'; state.alive = false;
  const av = {}; const root = new THREE.Group();
  if (ROBOT) { buildRobot(av, 'p2', {}, 0.9); root.add(av.model); } else { const b = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.9, 0.5), new THREE.MeshStandardMaterial({ color: 0x66aaff })); b.position.y = 0.95; root.add(b); }
  av.root = root; scene.add(root); addClassGear(av, R.cls || 'assault'); RP.ghost = av; weaponRoot.visible = false;
  say('REPLAY', 2.6, R.mode + ' \u00b7 ' + R.diff + ' \u00b7 score ' + R.score + ' \u00b7 Esc or click to exit');
}
function stepReplay(dt) {
  const r = RP; if (!r) return; const s = r.R.s; r.t += dt * 4;
  while (r.i < s.length - 1 && s[r.i + 1][0] <= r.t) r.i++;
  const a = s[r.i], b = s[Math.min(r.i + 1, s.length - 1)];
  const f = b[0] > a[0] ? Math.min(1, (r.t - a[0]) / (b[0] - a[0])) : 0;
  const x = (a[1] + (b[1] - a[1]) * f) / 10, z = (a[2] + (b[2] - a[2]) * f) / 10, yaw = (a[3] + (b[3] - a[3]) * f) / 50;
  const g = r.ghost; g.root.position.set(x, 0, z); g.root.rotation.y = yaw + Math.PI;
  if (g.anim) { animPlay(g, 'Running', 0.2, 1); g.anim.mixer.update(dt); }
  while (r.ei < r.R.e.length && r.R.e[r.ei][0] <= r.t) {
    const ev = r.R.e[r.ei++]; const px = ev[2] / 10, pz = ev[3] / 10;
    if (ev[1] === 'k') { spark(new THREE.Vector3(px, 1, pz), 0xff6a2a, 14, 6); sfx('hit', 0.25); }
    else if (ev[1] === 'w') say('WAVE ' + ev[2], 2, '');
    else if (ev[1] === 's') { const from = new THREE.Vector3(x, 1.5, z); const dir = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)); tracer(from, from.clone().addScaledVector(dir, 30), 0x9fd0ff); }
  }
  camera.position.set(x + Math.sin(yaw) * 6, 4, z + Math.cos(yaw) * 6); camera.lookAt(x, 1.2, z);
  if (r.t > s[s.length - 1][0] + 8) endReplay();
}
function endReplay() {
  if (!RP) return; if (RP.ghost) scene.remove(RP.ghost.root); RP = null; weaponRoot.visible = true;
  state.phase = 'over'; $('hud').style.display = '';
  showMenu('REPLAY OVER', 'That was the recording of your last run.<br>', 'PLAY AGAIN', true);
}
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && RP) endReplay(); });
renderer.domElement.addEventListener('click', () => { if (RP) endReplay(); });

// ---------- ghost race ----------
let GHOST = null;
function startGhost(R) {
  if (!R || !R.s || R.s.length < 4) { toast('Invalid ghost code'); return false; }
  const av = {}; const root = new THREE.Group();
  if (ROBOT) { buildRobot(av, 'p5', {}, 0.9); root.add(av.model); } else { const b = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.9, 0.5), new THREE.MeshStandardMaterial({ color: 0xff7ad9 })); b.position.y = 0.95; root.add(b); }
  av.root = root; scene.add(root); addClassGear(av, R.cls || 'assault');
  { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const cx = cv.getContext('2d'); cx.font = 'bold 38px system-ui, sans-serif'; cx.textAlign = 'center'; cx.lineWidth = 7; cx.strokeStyle = 'rgba(0,0,0,0.75)'; cx.strokeText('GHOST', 128, 44); cx.fillStyle = '#ff7ad9'; cx.fillText('GHOST', 128, 44); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.9, depthWrite: false })); sp.scale.set(2.4, 0.6, 1); sp.position.y = 2.75; root.add(sp); }
  root.traverse((o) => { if (o.isMesh && o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.55; } });
  GHOST = { R, i: 0, ei: 0, t: 0, av };
  return true;
}
function stepGhost(dt) {
  const g = GHOST; if (!g) return;
  g.t = state.time * 4; const s = g.R.s;
  while (g.i < s.length - 1 && s[g.i + 1][0] <= g.t) g.i++;
  const a = s[g.i], b = s[Math.min(g.i + 1, s.length - 1)];
  const f = b[0] > a[0] ? Math.min(1, (g.t - a[0]) / (b[0] - a[0])) : 0;
  const x = (a[1] + (b[1] - a[1]) * f) / 10, z = (a[2] + (b[2] - a[2]) * f) / 10, yaw = (a[3] + (b[3] - a[3]) * f) / 50;
  g.av.root.position.set(x, 0, z); g.av.root.rotation.y = yaw + Math.PI;
  if (g.av.anim) { animPlay(g.av, 'Running', 0.2, 1); g.av.anim.mixer.update(dt); }
  while (g.ei < g.R.e.length && g.R.e[g.ei][0] <= g.t) { const ev = g.R.e[g.ei++]; if (ev[1] === 'k') spark(new THREE.Vector3(ev[2] / 10, 1, ev[3] / 10), 0xff7ad9, 10, 5); }
  if (g.t > s[s.length - 1][0] + 4) {
    const meWon = state.wave > g.R.wave || (state.wave === g.R.wave && state.score >= g.R.score);
    say(meWon ? 'YOU BEAT THE GHOST' : 'GHOST WINS', 3, 'Ghost reached wave ' + g.R.wave + ' \u00b7 ' + g.R.score + ' pts \u00b7 you: wave ' + state.wave + ' \u00b7 ' + state.score);
    sfx(meWon ? 'win' : 'lose', 0.7);
    scene.remove(g.av.root); GHOST = null;
  }
}
function clearGhost() { if (GHOST) { scene.remove(GHOST.av.root); GHOST = null; } }

// ---------- avatars ----------
function pTint(pl) { if (pl.col) { const k = 'c' + pl.col; ROBOT_TINT[k] = pl.col; return k; } return 'p' + (pl.pid % 8); }
function addClassGear(av, cls) {
  const g = new THREE.Group(); av.gear = g; av.root.add(g);
  const S = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.45 });
  const B = (c) => new THREE.MeshBasicMaterial({ color: c });
  const bx = (w, h, d, m, x, y, z, rx, ry, rz) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.rotation.set(rx || 0, ry || 0, rz || 0); g.add(q); return q; };
  switch (cls) {
    case 'medic': { bx(0.72, 0.22, 0.72, S(0xf2f2f2), 0, 2.06, 0); bx(0.2, 0.07, 0.03, B(0xff3b3b), 0, 2.06, 0.37); bx(0.07, 0.2, 0.03, B(0xff3b3b), 0, 2.06, 0.37); bx(0.5, 0.5, 0.22, S(0xf2f2f2), 0, 0.75, -0.35); bx(0.24, 0.08, 0.03, B(0xff3b3b), 0, 0.75, -0.47); bx(0.08, 0.24, 0.03, B(0xff3b3b), 0, 0.75, -0.47); break; }
    case 'sniper': { const hood = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.55, 8), S(0x3c4a34)); hood.position.set(0, 2.1, 0); g.add(hood); bx(0.7, 0.09, 0.06, B(0x66e0ff), 0, 1.62, 0.6); bx(0.08, 0.95, 0.08, S(0x2a2e38), 0.25, 0.9, -0.35, 0.3, 0, 0); break; }
    case 'engineer': { const hat = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), S(0xffc93c)); hat.position.set(0, 2.0, 0); g.add(hat); const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.05, 14), S(0xffc93c)); brim.position.set(0, 1.98, 0); g.add(brim); bx(0.5, 0.45, 0.2, S(0x5a5f6b), 0, 0.75, -0.35); const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 6), S(0x2a2e38)); ant.position.set(0.2, 1.15, -0.35); g.add(ant); const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), B(0xff8a3d)); tip.position.set(0.2, 1.48, -0.35); g.add(tip); break; }
    case 'ghost': { const hood = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.62, 8), S(0x14161d)); hood.position.set(0, 2.08, 0); g.add(hood); const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.05), new THREE.MeshStandardMaterial({ color: 0x14161d, transparent: true, opacity: 0.8, side: THREE.DoubleSide })); cloak.position.set(0, 0.62, -0.36); g.add(cloak); bx(0.5, 0.07, 0.05, B(0x3dffd0), 0, 1.62, 0.6); break; }
    case 'pyro': { const tk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.62, 10), S(0xd8542a)); tk.position.set(0, 0.8, -0.4); g.add(tk); const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 8), S(0x2a2e38)); cap.position.set(0, 1.16, -0.4); g.add(cap); bx(0.66, 0.13, 0.06, B(0xff3b3b), 0, 1.66, 0.6); break; }
    case 'volt': { for (const sx of [-0.28, 0.28]) { bx(0.05, 0.55, 0.05, S(0x2a2e38), sx, 2.2, 0); const tp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), B(0xffe040)); tp.position.set(sx, 2.52, 0); g.add(tp); } bx(0.62, 0.1, 0.06, B(0xffe040), 0, 1.64, 0.6); bx(0.5, 0.55, 0.26, S(0x2a2e38), 0, 0.78, -0.36); bx(0.34, 0.08, 0.04, B(0xffe040), 0, 0.9, -0.5); bx(0.34, 0.08, 0.04, B(0x66e8ff), 0, 0.7, -0.5); break; }
    case 'warden': { bx(0.5, 0.26, 0.5, S(0x3a8aa8), -0.64, 1.16, 0); bx(0.5, 0.26, 0.5, S(0x3a8aa8), 0.64, 1.16, 0); bx(0.7, 0.14, 0.7, S(0x2a5a78), 0, 2.02, 0); bx(0.1, 0.4, 0.1, B(0x66e8ff), 0, 2.32, 0.1); bx(0.6, 0.6, 0.12, S(0x2a5a78), 0, 0.82, 0.3); bx(0.3, 0.3, 0.04, B(0x66e8ff), 0, 0.84, 0.37); bx(0.7, 0.09, 0.06, B(0x66e8ff), 0, 1.64, 0.6); break; }
    case 'trapper': { bx(0.8, 0.12, 0.8, S(0x4a3a22), 0, 2.0, 0); bx(0.5, 0.3, 0.5, S(0x4a3a22), 0, 2.14, 0); bx(0.7, 0.09, 0.06, B(0xff4a3a), 0, 1.64, 0.6); for (let i = 0; i < 3; i++) { const mn = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.07, 10), S(0x2a2e38)); mn.position.set(-0.22 + i * 0.22, 0.72, -0.4); mn.rotation.x = Math.PI / 2; g.add(mn); const ld = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), B(0xff3a3a)); ld.position.set(-0.22 + i * 0.22, 0.72, -0.45); g.add(ld); } bx(0.64, 0.14, 0.22, S(0x4a3a22), 0, 0.45, 0.25); break; }
    case 'ranger': { bx(0.5, 0.62, 0.22, S(0x5a4a2a), 0, 1.05, -0.42); for (let i = 0; i < 3; i++) { const ar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 5), S(0x8a6a3a)); ar.position.set(-0.1 + i * 0.1, 1.52, -0.44); ar.rotation.z = 0.12; g.add(ar); const tp2 = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 5), B(0xffe040)); tp2.position.set(-0.1 + i * 0.1 + 0.03, 1.8, -0.44); g.add(tp2); } const band = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.56, 0.18, 10), S(0x6a5a34)); band.position.set(0, 2.0, 0); g.add(band); bx(0.66, 0.09, 0.06, B(0xb8e040), 0, 1.64, 0.6); break; }
    case 'cryo': { const hood = new THREE.Mesh(new THREE.ConeGeometry(0.6, 0.5, 8), S(0x9adfff)); hood.position.set(0, 2.08, 0); g.add(hood); bx(0.66, 0.11, 0.06, B(0x9ae8ff), 0, 1.64, 0.6); const tk2 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.55, 10), S(0x7ac8e8)); tk2.position.set(0, 0.82, -0.4); g.add(tk2); const cp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 8), S(0x2a2e38)); cp.position.set(0, 1.16, -0.4); g.add(cp); bx(0.5, 0.09, 0.05, B(0x9ae8ff), 0, 0.55, 0.28); break; }
    case 'warp': { const t1 = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 8, 20), B(0xc080ff)); t1.position.set(-0.62, 1.5, 0); g.add(t1); const t2 = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 8, 20), B(0xc080ff)); t2.position.set(0.62, 1.5, 0); g.add(t2); bx(0.3, 0.3, 0.06, B(0xc080ff), 0, 1.05, 0.28); bx(0.5, 0.09, 0.05, B(0xc080ff), 0, 0.55, 0.28); break; }
    case 'grav': { bx(0.5, 0.2, 0.5, B(0x4a2a7a), 0, 1.95, 0.05); bx(0.1, 0.1, 0.1, B(0xb070ff), 0, 2.28, 0.05); bx(0.16, 0.16, 0.16, B(0xe0c0ff), 0, 2.45, 0.05); bx(0.8, 0.14, 0.4, B(0x2a1a4a), 0, 1.3, -0.05); bx(0.14, 0.14, 0.14, B(0xb070ff), -0.55, 1.5, 0.1); bx(0.14, 0.14, 0.14, B(0xb070ff), 0.55, 1.5, 0.1); break; }
    case 'quake': { bx(0.5, 0.2, 0.5, B(0x8a6a3a), 0, 1.95, 0.05); bx(0.12, 0.3, 0.12, B(0xd0a060), -0.18, 2.2, 0.05); bx(0.12, 0.3, 0.12, B(0xd0a060), 0.18, 2.2, 0.05); bx(0.12, 0.4, 0.12, B(0xffe0a0), 0, 2.28, 0.05); bx(0.9, 0.14, 0.4, B(0x5a4020), 0, 1.3, -0.05); bx(0.2, 0.5, 0.2, B(0xd0a060), -0.5, 1.1, -0.1); bx(0.2, 0.5, 0.2, B(0xd0a060), 0.5, 1.1, -0.1); break; }
    case 'swarm': { bx(0.05, 0.5, 0.05, B(0xffa83a), -0.2, 1.95, 0.05); bx(0.05, 0.5, 0.05, B(0xffa83a), 0.2, 1.95, 0.05); bx(0.16, 0.16, 0.16, B(0xffd060), -0.2, 2.22, 0.05); bx(0.16, 0.16, 0.16, B(0xffd060), 0.2, 2.22, 0.05); bx(0.7, 0.04, 0.34, B(0xffe8a0), -0.5, 1.2, -0.45); bx(0.7, 0.04, 0.34, B(0xffe8a0), 0.5, 1.2, -0.45); bx(0.5, 0.5, 0.3, B(0x3a2a1a), 0, 1.05, -0.4); bx(0.5, 0.08, 0.32, B(0xffa83a), 0, 1.15, -0.4); break; }
    case 'alch': { bx(0.8, 0.12, 0.8, B(0x7aff3a), 0, 1.86, 0.05); bx(0.46, 0.3, 0.46, B(0x7aff3a), 0, 2.02, 0.05); const bk = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), B(0x7aff3a)); bk.position.set(0, 1.0, -0.5); g.add(bk); const bn = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 8), B(0xcfe8c0)); bn.position.set(0, 1.36, -0.5); g.add(bn); const fl = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), B(0x7aff3a)); fl.position.set(-0.55, 0.55, 0.1); g.add(fl); const fn = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 8), B(0xcfe8c0)); fn.position.set(-0.55, 0.78, 0.1); g.add(fn); bx(0.9, 0.08, 0.05, B(0x5a3a1a), 0, 1.15, 0.3); break; }
    case 'reaper': { bx(0.6, 0.4, 0.5, S(0x1a1018), 0, 2.0, 0.05); bx(0.12, 0.12, 0.06, B(0xe04060), -0.14, 2.02, -0.22); bx(0.12, 0.12, 0.06, B(0xe04060), 0.14, 2.02, -0.22); const _sc = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), S(0x3a2a2a)); _sc.position.set(0.55, 1.2, 0); g.add(_sc); bx(0.5, 0.06, 0.12, B(0xe04060), 0.78, 1.95, 0); break; }
    case 'ronin': { bx(0.66, 0.1, 0.06, B(0xff5a8a), 0, 1.64, 0.6); bx(0.2, 0.34, 0.08, B(0xff5a8a), -0.62, 1.3, 0); bx(0.2, 0.34, 0.08, B(0xff5a8a), 0.62, 1.3, 0); bx(0.5, 0.09, 0.05, B(0xff5a8a), 0, 0.55, 0.28); const swd = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 6), B(0xff5a8a)); swd.position.set(0.3, 1.2, -0.4); swd.rotation.z = 0.5; g.add(swd); break; }
    case 'tank': { bx(0.45, 0.2, 0.45, S(0x3a3f4c), -0.62, 1.14, 0); bx(0.45, 0.2, 0.45, S(0x3a3f4c), 0.62, 1.14, 0); bx(0.7, 0.5, 0.12, S(0x3a3f4c), 0, 0.85, 0.28); bx(0.75, 0.1, 0.75, S(0x3a3f4c), 0, 2.0, 0); bx(0.55, 0.2, 0.55, S(0x3a3f4c), 0, 2.12, 0); break; }
    default: { bx(0.72, 0.12, 0.32, S(0x8a6a3c), 0, 0.85, 0.05, 0, 0, 0.5); bx(0.14, 0.16, 0.12, S(0x6b5335), -0.18, 0.35, 0.18); bx(0.14, 0.16, 0.12, S(0x6b5335), 0.18, 0.35, 0.18); break; }
  }
}
function ensureAvatar(pl) {
  if (pl.av) return pl.av; const av = {}; const root = new THREE.Group();
  if (ROBOT) { buildRobot(av, pTint(pl), {}, 1); root.add(av.model); } else { const b = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.9, 0.5), new THREE.MeshStandardMaterial({ color: 0x66aaff })); b.position.y = 0.95; root.add(b); }
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 80; av.cv = cv; av.tex = new THREE.CanvasTexture(cv); av.tagKey = '';
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: av.tex, transparent: true, depthTest: false })); sp.scale.set(2.8, 0.7, 1); sp.position.y = 2.7; sp.renderOrder = 997; root.add(sp);
  const col = isTeams() ? (pvpTeam(pl.pid) ? 0xff8a3d : 0x4fd1ff) : (pl.col || [0x4fd1ff, 0xffd23f, 0x7cff6b, 0xff7ad9, 0xff8a3d, 0xa98bff, 0xffffff, 0x3dffd0][pl.pid % 8]);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 14, 8, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); beam.position.y = 9; root.add(beam);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.9, 24), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; root.add(ring);
  const og = new THREE.Group(); const om = []; for (let oi = 0; oi < 5; oi++) { const ob = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), new THREE.MeshBasicMaterial({ color: 0x7ff0ff, fog: false })); og.add(ob); om.push(ob); } root.add(og); av.orbMeshes = om;
  root.position.set(pl.pos.x, pl.pos.y - 1.7, pl.pos.z); scene.add(root); av.root = root; addClassGear(av, pl.cls || 'assault'); pl.av = av; return av;
}
function avatarFire(pl, cur) {
  const av = ensureAvatar(pl); if (av.anim) av.anim.flashT = 0.08; const from = new THREE.Vector3();
  if (av.anim) av.anim.glow.getWorldPosition(from); else from.copy(pl.pos);
  const dir = new THREE.Vector3(-Math.sin(pl.yaw) * Math.cos(pl.pitch), Math.sin(pl.pitch), -Math.cos(pl.yaw) * Math.cos(pl.pitch));
  if (cur !== 'gl' && cur !== 'flame') tracer(from, from.clone().addScaledVector(dir, 45), cur === 'arc' ? 0xb05aff : 0x9fd0ff); sfx(cur || 'rifle', 0.3);
}
function stepAvatars(dt) {
  const k = Math.min(1, dt * 12);
  for (const pl of NET.players.values()) {
    if (pl.pid === NET.pid) continue; const av = ensureAvatar(pl), r = av.root;
    { const d = Math.round(Math.hypot(pl.pos.x - player.pos.x, pl.pos.z - player.pos.z)); const cl = (CLS[pl.cls] || CLS.assault).n; const key = pl.name + '|' + d + '|' + cl; if (key !== av.tagKey) { av.tagKey = key; const g = av.cv.getContext('2d'); g.clearRect(0, 0, 320, 80); g.font = 'bold 38px system-ui,Arial'; g.textAlign = 'center'; g.lineWidth = 7; g.strokeStyle = '#000'; g.fillStyle = '#fff'; g.strokeText(pl.name, 160, 38); g.fillText(pl.name, 160, 38); g.font = 'bold 24px system-ui,Arial'; g.fillStyle = '#9fe8ff'; g.strokeText(cl + ' \u00b7 ' + d + ' m', 160, 70); g.fillText(cl + ' \u00b7 ' + d + ' m', 160, 70); av.tex.needsUpdate = true; } }
    r.position.x += (pl.pos.x - r.position.x) * k; r.position.z += (pl.pos.z - r.position.z) * k; r.position.y = Math.max(0, pl.pos.y - 1.7);
    let da = pl.yaw + Math.PI - r.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); r.rotation.y += da * k;
    if (av.anim) {
      if (av.gear) av.gear.visible = !!pl.alive;
      animPlay(av, pl.alive ? (pl.mv ? 'Running' : 'Idle') : 'Death', 0.2, 1);
      if (av.anim.flashT > 0) { av.anim.flashT -= dt; av.anim.flash.intensity = av.anim.flashT > 0 ? 6 : 0; av.anim.glow.scale.setScalar(av.anim.flashT > 0 ? 2.2 : 1); }
      av.anim.mixer.update(dt);
    }
    { const on2 = Math.min(5, pl.dr | 0); const ovis = !!pl.alive && on2 > 0 && state.phase === 'play'; av.orbMeshes[0].parent.visible = ovis; if (ovis) { const tt = performance.now() / 1000; av.orbMeshes.forEach((ob, oi) => { ob.visible = oi < on2; const a = tt * 1.8 + oi * (Math.PI * 2 / on2); ob.position.set(Math.cos(a) * 1.1, 1.5 + Math.sin(tt * 2.5 + oi) * 0.15, Math.sin(a) * 1.1); ob.rotation.y = tt * 3; }); } }
  }
}
function updateTeamHud() {
  const el = $('team'); if (NET.mode === 'solo' || !NET.started) { el.innerHTML = ''; return; }
  let h = ''; for (const p of NET.players.values()) if (p.pid !== NET.pid) h += '<div>' + p.name.replace(/[<>&]/g, '') + ' <i style="width:' + Math.max(0, Math.min(100, p.hp)) + 'px"></i> ' + (p.alive ? Math.max(0, p.hp) : 'DOWN') + '</div>';
  el.innerHTML = h;
}
setInterval(updateTeamHud, 300);
// ---------- UI wiring ----------
try { $('nick').value = localStorage.getItem('nb5name') || ''; } catch (e) {}
{ const q = new URLSearchParams(location.search).get('room'); if (q) { $('roomIn').value = q.toUpperCase().slice(0, 5); $('mp').open = true; mpStatus('Room ' + q.toUpperCase() + ': joining automatically...'); if (q.trim().length >= 4) setTimeout(() => { if (!NET.joining && NET.mode === 'solo' && !state.over) { NET.autoJoin = true; $('mpJoin').click(); } }, 1500); } }
$('mpHost').addEventListener('click', hostCreate);
$('mpJoin').addEventListener('click', () => joinRoom($('roomIn').value));
$('copyLink').addEventListener('click', () => { const l = $('roomLink'); l.select(); try { navigator.clipboard.writeText(l.value); } catch (e) { document.execCommand('copy'); } $('copyLink').textContent = 'Copied'; });
renderer.domElement.addEventListener('click', () => { if (NET.mode !== 'solo' && NET.started && state.phase === 'play' && state.alive && !IS_TOUCH && !locked && renderer.domElement.requestPointerLock) renderer.domElement.requestPointerLock(); });

updateHud(); frame();
$('watchBtn').addEventListener('click', () => { if (save.meta.replay) playReplay(save.meta.replay); else toast('No replay recorded yet'); });
$('copyRpBtn').addEventListener('click', () => {
  if (!save.meta.replay) { toast('No replay recorded yet'); return; }
  const code = btoa(unescape(encodeURIComponent(JSON.stringify(save.meta.replay))));
  const done = () => { toast('Replay code copied - share it with a friend'); sfx('ui', 0.6); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, () => { window.prompt('Copy your replay code:', code); });
  else window.prompt('Copy your replay code:', code);
});
$('tutBtn').addEventListener('click', () => { if (window.__showTut) { window.__showTut(); sfx('ui', 0.5); } });
$('raceBtn').addEventListener('click', () => {
  const c = window.prompt('Paste a replay code to race its ghost:');
  if (!c) return;
  try { const R = JSON.parse(decodeURIComponent(escape(atob(c.trim())))); if (!R || !R.s || R.s.length < 4) throw 0; if (R.map && MAPS[R.map] && R.map !== MAP) { localStorage.setItem('nb10ghostx', JSON.stringify(R)); toast('Ghost was on ' + MAPS[R.map].name + ' - switching maps'); sfx('ui', 0.6); setTimeout(() => { location.search = '?map=' + R.map; }, 700); return; } window.__pendingGhost = R; toast('Ghost loaded - press PLAY to race it'); sfx('ui', 0.6); }
  catch (err) { toast('Invalid replay code'); }
});
$('bestBtn').addEventListener('click', () => {
  const g0 = (save.meta.bestGhost || {})[MAP + '|' + gameMode()];
  if (!g0) { toast('No best run for this map and mode yet'); return; }
  window.__pendingGhost = g0.gh; toast('Best ghost loaded (wave ' + g0.gh.wave + ', ' + g0.gh.score + ' pts) - press PLAY to race it'); sfx('ui', 0.6);
});
{ try { const _gx = localStorage.getItem('nb10ghostx'); if (_gx) { localStorage.removeItem('nb10ghostx'); const R = JSON.parse(_gx); if (R && R.s && R.s.length >= 4) { window.__pendingGhost = R; toast('Ghost loaded on ' + (MAPS[R.map] ? MAPS[R.map].name : 'its map') + ' - press PLAY to race it'); } } } catch (e) {} }
$('loadRpBtn').addEventListener('click', () => {
  const c = window.prompt('Paste a replay code to watch it:');
  if (!c) return;
  try { const R = JSON.parse(decodeURIComponent(escape(atob(c.trim())))); if (!R || !R.s) throw 0; playReplay(R); }
  catch (err) { toast('Invalid replay code'); }
});
$('shareBtn').addEventListener('click', () => {
  const t = shareText();
  const done = () => { toast('Result copied - paste it anywhere'); sfx('ui', 0.6); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, () => { window.prompt('Copy your result:', t); });
  else window.prompt('Copy your result:', t);
});

// ---------- static merge: same look, far fewer draw calls ----------
// Everything that does not move and does not animate its material gets merged per material, so a
// crate wall costs one draw call instead of thirty. The originals stay in the scene with an
// invisible material: the bullet raycasts still hit them, they just do not draw.
function mergeStaticWorld() {
  if (location.search.indexOf('nomerge') >= 0) return;
  const cands = [];
  scene.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh) return;
    if (!o.geometry || !o.material || Array.isArray(o.material)) return;
    if (enemyMeshes.indexOf(o) >= 0) return;
    if (o.userData.noMerge) return;
    if (o.material.transparent || o.material.opacity < 1) return;
    for (let q = o.parent; q; q = q.parent) if (q.isCamera) return;
    cands.push(o);
  });
  const sig = (o) => { o.updateWorldMatrix(true, false); const m = o.material; return o.matrixWorld.elements.join(',') + '|' + (m.opacity || 1) + '|' + (m.color ? m.color.getHex() : 0) + '|' + (m.emissiveIntensity === undefined ? '' : m.emissiveIntensity); };
  const before = new Map();
  for (const o of cands) before.set(o, sig(o));
  requestAnimationFrame(() => {
    const groups = new Map();
    for (const o of cands) {
      if (sig(o) !== before.get(o)) continue;            // it moved or its material animated: leave it alone
      let g = groups.get(o.material);
      if (!g) { g = { meshes: [], geos: [] }; groups.set(o.material, g); }
      const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); geo.clearGroups();
      g.meshes.push(o); g.geos.push(geo);
    }
    const GHOST = new THREE.MeshBasicMaterial({ visible: false });
    let saved = 0, made = 0;
    for (const [mat, g] of groups) {
      if (g.meshes.length < 2) { g.geos.forEach((x) => x.dispose()); continue; }
      let geo = null;
      try { geo = mergeGeometries(g.geos, false); } catch (e) { geo = null; }
      g.geos.forEach((x) => x.dispose());
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.matrixAutoUpdate = false; mesh.castShadow = g.meshes[0].castShadow; mesh.receiveShadow = g.meshes[0].receiveShadow;
      scene.add(mesh); made++;
      for (const o of g.meshes) o.material = GHOST;      // stays raycastable, stops drawing
      saved += g.meshes.length - 1;
    }
    window.__mergeStats = { candidates: cands.length, mergedMeshes: made, callsSaved: saved };
  });
}

window.__game = { stepPlayer, BEAMLIGHT, CONTEST, DARKMAP, contestSpot, callDrone, DRONE, renderer, GALE, PULSE, GRID, MET, metShow, vorts, DVL, launchVortex, stepVortex, SWP, STRIKE, pickups, RAIN, SNOW, LAVA, WELL, BELT, QUAKE, EMP, hornets, weapons, sfx, KR, SPORE, switchTo, showWeapon, fire, WEAPONS, ORDER, state, scene, SNAP, POD, TH, assistDir, stepWeapon, ray, solids, enemyMeshes, AIMX, spreadMul, FROST, BRO3D, STORM, TIDE, VENT, BEACON, GATE, glaives, launchGlaive, LANE, laneMul, novas, launchNova, landSlam, makeBro, BRO_STYLE, makeEnemy, enemies, damageEnemy, airDash, player, spark, dropPickup, DR, ZG, ACID, RIFT, goalKill, makeLurk, lurkSeen, FL, SW, SD, LG, colliders, spawnEnemy, MEV, mevStart, deployables, bots: BOTS, spawnBot, deploy, damageEnemy, pauseGame, hurt, shareText, pvpScore, pvpDamage, pvpShot, pvpDown, pvpEnd, isPvp, hostBreak, healPulse, useAbility, CLS, STATS, weapons, camera, net: NET, state, enemies, player, fire, barrels, switchTo, setZoom, keys, startWave, openShop, pickups, save, settings, endGame, pauseGame, spawnEnemy,
  hurt, skipToWave(n) { enemies.splice(0).forEach((e) => { scene.remove(e.root); if (e.laser) scene.remove(e.laser); }); enemyMeshes.length = 0; state.wave = n - 1; state.toSpawn = 0; state.bossPending = false; state.waveClear = false; startWave(); },
  killAll() { enemies.filter((e) => !e.dead).forEach((e) => damageEnemy(e, 99999, false, e.root.position.clone().setY(1.2))); }, MUS, getMusicGain: () => musicGain, getAC: () => AC, ghost: () => GHOST };

if ('serviceWorker' in navigator) { const reg = () => navigator.serviceWorker.register('sw.js').catch(() => {}); if (document.readyState === 'complete') reg(); else { addEventListener('load', reg); setTimeout(reg, 4000); } }
let _pwaEv = null; addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); _pwaEv = e; const b = document.getElementById('pwaBtn'); if (b) b.style.display = 'inline-block'; });
{ const b = document.getElementById('pwaBtn'); if (b) b.addEventListener('click', async () => { if (!_pwaEv) return; _pwaEv.prompt(); try { await _pwaEv.userChoice; } catch (e) {} _pwaEv = null; b.style.display = 'none'; }); }

// ---- round 10: emotes, fullscreen, orientation ----
function fillIcons() { document.querySelectorAll('[data-i]').forEach((el) => { if (!el.firstChild) el.innerHTML = I(el.dataset.i); }); }
fillIcons();
const EMOS = ['👍', '😂', '😮', '🔥', '❤️', '🆘', '👋', '🎯'];
function showEmo(name, e) { const f = document.getElementById('emoFeed'); const d = document.createElement('div'); d.innerHTML = e + '<small></small>'; d.querySelector('small').textContent = name; f.appendChild(d); setTimeout(() => d.remove(), 2000); }
{ const bar = document.getElementById('emoBar'); EMOS.forEach((e) => { const b = document.createElement('button'); b.textContent = e; b.addEventListener('click', (ev) => { ev.stopPropagation(); if (NET.mode === 'solo') return; showEmo('', e); if (NET.mode === 'host') netBroadcast({ t: 'emo', pid: 0, e }); else netSend({ t: 'emo', e }); }); bar.appendChild(b); });
  setInterval(() => document.body.classList.toggle('coop', NET.mode !== 'solo' && !!NET.started), 600); }
window.__emo = showEmo;
const fsBtn = document.getElementById('fsBtn');
async function goFull() { try { const el = document.documentElement; if (!document.fullscreenElement && el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' }); if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch (e) {} }
fsBtn.addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else goFull(); });
if (IS_TOUCH) document.getElementById('play').addEventListener('click', goFull);
if (matchMedia('(display-mode: standalone)').matches) document.body.classList.add('standalone-ok');

window.__nbNet = { KIT, NET, RConn, hostAccept, finishOk, clientMsg, onNetClose, lobbyShow, netUi, genCode, myName, audioInit, mpStatus, joinRoom, hostCreate, mkPlayer, colHex, settings };
__nbSeedRestore();

// run the static merge once the world exists (deferred so every arena block has finished)
setTimeout(() => { try { mergeStaticWorld(); } catch (e) { console.warn("merge skipped", e && e.message); } }, 60);
setTimeout(() => { try { loadTurnCreds(); } catch (e) {} }, 1200);
