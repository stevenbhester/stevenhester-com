// LIGHTBOX: picture-logic puzzles. Stained Glass is the main game, played on the windows of a town's buildings; Overlap is the
// side game. This file is the shell around the two game modules: screens, saved progress, hearts, ranks, sound.
// Screens follow the address after the '#', so the phone's back button works:
//   #/                      the town: Stained Glass's buildings, one per chapter (home)
//   #/overlap               Overlap's level list
//   #/glass/level/3         a level (counted from 0). A mosaic plays its next unfinished tile.
//   #/glass/endless/5       an endless puzzle (always the same puzzle for the same number)
import * as overlap from './overlap.js';
import * as glass from './glass.js';
import * as town from './town.js';
import * as map from './map.js';
import { RANKS, rankAt, HONOURS, honour, drawCard, duo } from './titles.js';
import { seeded, hash, finger } from './util.js';

const MODES = { glass, overlap };
const BUILD = 20;
const AHEAD = 2;   // how many levels past the first unsolved one are open
const root = document.getElementById('root'), modal = document.getElementById('modal');

/* ── saved progress ── */
const KEY = 'lightbox:v1';
// musicVol, sfxVol: 0 to 1. haptics: 'off', 'light', 'medium' or 'strong'.
// hintMode: 'nudge' (lights the line to look at), 'explain' (also shows the pane, says why) or 'fill' (makes the move).
// hintLimit: true for 3 hints a puzzle. colours: whether numbers turn green and red: 'on', 'off' or 'hint'.
// playMode: 'tap' (tap cycles a pane through lit, dark, clear) or 'switch' (nonogram play: a light/dark switch and hearts).
// glassColour: whether lit glass shows its colour while playing. Finished windows always show it.
// solved: for each finished level, its best time in seconds and whether it was done without a hint.
// mosaics: for a mosaic in progress, which tiles are done, its shared hearts, time, and whether a hint was used.
// xp: experience, for the glazier's rank. spins: how many times the kiln has been spun.
// calls: house calls finished. jobs: the house calls on offer now ({ n, home }) and the number of the next one.
// served: homes with a window put in, and its colour. honours: badges earned, with when. badgesSeen: how many the badge page has shown.
// stats: running counts some honours need.
const fresh = () => ({ v13: true, solved: { overlap: {}, glass: {} }, saves: {}, musicVol: 0.8, sfxVol: 0.8, haptics: 'medium', hintMode: 'explain', hintLimit: true, colours: 'hint',
  playMode: 'tap', glassColour: true, lockDrag: true, halfGlow: false, bld: null, restored: {}, endless: { overlap: 0, glass: 0 }, seenHelp: {}, at: {}, mosaics: {}, xp: 0, spins: 0,
  calls: 0, jobs: { board: [], next: 0 }, served: {}, honours: {}, badgesSeen: null, stats: { clean: 0, triples: 0, cold: 0, plain: 0, streak: 0, day: '' } });
function load() {
  try {
    const j = JSON.parse(localStorage.getItem(KEY)); if (!j) return fresh();
    const s = Object.assign(fresh(), j);
    // Saves from build 7 and before had music and sound as on or off.
    if (j.musicVol === undefined && j.music === false) s.musicVol = 0;
    if (j.sfxVol === undefined && j.sound === false) s.sfxVol = 0;
    // Players from before ranks start with the experience their finished levels would have earned.
    if (j.xp === undefined) s.xp = Object.keys(s.solved.glass || {}).length * 30 + Object.keys(s.solved.overlap || {}).length * 20;
    // Build 13: sliding keeps to one row or column unless turned off, since stray panes were the commonest slip.
    if (!j.v13) { s.lockDrag = true; s.v13 = true; }
    s.stats = Object.assign(fresh().stats, j.stats || {}); s.jobs = Object.assign(fresh().jobs, j.jobs || {});
    delete s.music; delete s.sound; delete s.daily; delete s.last; return s;
  } catch (e) { return fresh(); }
}
function persist() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode: play on without saving */ } }
let S = load();

/* ── sound: a tiny synth for effects ── */
let AC = null;
function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* no sound */ } } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
function blip(freq, dur = 0.08, type = 'triangle', vol = 0.12, slide = 0) {
  vol *= S.sfxVol; if (vol <= 0) return; const ac = audio(); if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.value = freq; if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, ac.currentTime + dur);
  g.gain.setValueAtTime(vol, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + dur + 0.02);
}
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const note = (i, dur = 0.12, vol = 0.1) => blip(262 * Math.pow(2, SCALE[i % SCALE.length] / 12), dur, 'triangle', vol);
// Inside the iPhone app, taps are felt through the phone's own haptics, at the strength picked in Settings.
const native = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.lightbox;
const STRENGTH = { off: 0, light: 0.3, medium: 0.6, strong: 1 };
const buzz = (ms, kind = 'tick') => {
  const k = STRENGTH[S.haptics] ?? 0.6; if (!k) return;
  if (native) native.postMessage({ haptic: kind, strength: k }); else if (navigator.vibrate) navigator.vibrate(Math.max(1, Math.round(ms * (0.5 + k))));
};
const sfx = {
  on: i => { note(2 + (i % 7)); buzz(8); },
  off: dark => { blip(dark ? 240 : 320, 0.05); buzz(6); },
  win: () => { buzz(30, 'success'); [0, 2, 4, 5, 7, 9].forEach((k, j) => setTimeout(() => note(k + 1, 0.2), j * 90)); },
  tick: () => blip(520, 0.04),
  hint: () => { blip(660, 0.09, 'sine', 0.09); setTimeout(() => blip(880, 0.12, 'sine', 0.07), 70); buzz(8); },
  hurt: () => { blip(150, 0.35, 'sawtooth', 0.05, 0.35); setTimeout(() => blip(95, 0.4, 'sawtooth', 0.05, 0.3), 120); },
  miss: () => { blip(180, 0.22, 'square', 0.06, 0.5); buzz(40, 'error'); },
  reel: () => { blip(900 + Math.random() * 300, 0.025, 'square', 0.03); },
  stop: () => { blip(330, 0.09, 'triangle', 0.12); buzz(10); },
  jackpot: () => { buzz(40, 'success'); [0, 4, 7, 12, 16, 19, 24].forEach((k, j) => setTimeout(() => blip(523 * Math.pow(2, k / 12), 0.16, 'triangle', 0.09), j * 70)); },
  // The promotion: a rattle that speeds up, glass breaking, then a fanfare.
  rattle: () => { for (let j = 0; j < 9; j++) setTimeout(() => blip(700 + j * 60, 0.03, 'square', 0.025), j * j * 11); },
  shatter: () => { buzz(50, 'success'); for (let j = 0; j < 12; j++) setTimeout(() => blip(1800 + Math.random() * 2400, 0.06 + Math.random() * 0.08, 'triangle', 0.05, 0.6), j * 22 + Math.random() * 20); },
  fanfare: () => {
    [0, 4, 7, 12].forEach((k, j) => setTimeout(() => blip(392 * Math.pow(2, k / 12), 0.18, 'sawtooth', 0.05), j * 95));
    setTimeout(() => [0, 4, 7, 12, 16].forEach(k => blip(392 * Math.pow(2, k / 12), 0.9, 'triangle', 0.045)), 420);
  },
  climb: i => { blip(523 * Math.pow(2, SCALE[(i + 2) % SCALE.length] / 12), 0.09, 'triangle', 0.07); buzz(8); },
  rank: () => { buzz(40, 'success'); [0, 4, 7, 12, 7, 12, 16].forEach((k, j) => setTimeout(() => blip(392 * Math.pow(2, k / 12), 0.22, 'sawtooth', 0.05), j * 110)); },
};

/* ── music: one track, looped, kept low. The volume setting scales it. ── */
const MUSIC_LEVEL = 0.62;
let music = null;
async function startMusic() {
  if (music || S.musicVol <= 0) return; const ac = audio(); if (!ac) return;
  const gain = ac.createGain(); gain.gain.value = 0; gain.connect(ac.destination); music = { gain };
  try {
    const buf = await ac.decodeAudioData(await (await fetch('music.m4a?v=' + BUILD)).arrayBuffer());
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(gain); src.start();
    gain.gain.linearRampToValueAtTime(MUSIC_LEVEL * S.musicVol, ac.currentTime + 3);
  } catch (e) { music = null; /* no music on this device: the game is fine without it */ }
}
function setMusic(v) {
  S.musicVol = v;
  if (music && AC) { const g = music.gain.gain; g.cancelScheduledValues(AC.currentTime); g.setValueAtTime(g.value, AC.currentTime); g.linearRampToValueAtTime(MUSIC_LEVEL * v, AC.currentTime + 0.15); }
  else startMusic();
}
document.addEventListener('visibilitychange', () => { if (!AC) return; if (document.hidden) AC.suspend(); else AC.resume(); });

/* ── ranks: a glazier's career, from sweeping up to keeping the light. The ladder and the honours are in titles.js. ── */
function rankInfo(xp = S.xp) {
  const k = rankAt(xp), lo = RANKS[k][0], hi = k + 1 < RANKS.length ? RANKS[k + 1][0] : lo + 3000;
  return { k, name: RANKS[k][1], quip: RANKS[k][2], into: xp - lo, need: hi - lo, frac: Math.min(1, (xp - lo) / (hi - lo)), last: k + 1 >= RANKS.length };
}
// A little round of coloured glass with the rank's number on it.
const medal = (k, big) => `<span class="medal${big ? ' big' : ''}" style="--a:${duo(k)[0]};--b:${duo(k)[1]}"><b>${k + 1}</b></span>`;
// The same for an honour, with its emblem in the middle.
const roundel = (h, big) => { const n = HONOURS.indexOf(h); return `<span class="medal mark${big ? ' big' : ''}" style="--a:${duo(n)[0]};--b:${duo(n + 2)[1]}"><b>${h.mark}</b></span>`; };
// What the player is called: their rank. Badges are kept on their own page.
const calledNow = () => rankInfo().name;
const badgeCount = () => HONOURS.filter(h => S.honours[h.id] != null).length;

/* ── which puzzle ── */
const lv = i => glass.levels[i];
const keyOf = r => `${r.mode}:${r.kind}:${r.kind === 'level' ? MODES[r.mode].levels[r.i].id + (r.part != null ? '#' + r.part : '') : r.i}`;
function makePuzzle(r) {
  const M = MODES[r.mode];
  if (r.kind === 'level') return r.part != null ? M.makeLevel(r.i, r.part) : M.makeLevel(r.i);
  if (r.mode === 'glass') { const j = jobSpec(r.i); return glass.makeJob(seeded(hash(`job:${r.i}`)), { N: j.N, style: j.style, inks: j.inks, hard: j.N >= 9 }); }
  return M.makeEndless(seeded(hash(`endless:${r.mode}:${r.i}`)), r.i);
}
const solvedCount = m => MODES[m].levels.filter(l => S.solved[m][l.id]).length;
const isSolved = (m, i) => !!S.solved[m][MODES[m].levels[i].id];
const frontier = m => { const n = MODES[m].levels.length; for (let i = 0; i < n; i++) if (!isSolved(m, i)) return i; return n; };
// Glass opens a whole building at a time: every window in an unlocked building can be fixed in any order.
// Overlap keeps its short run of open levels.
const isOpen = (m, i) => isSolved(m, i) || (m === 'glass' ? bldOpen(chapterIndex(i)) : i <= frontier(m) + AHEAD);
const stars = m => Object.values(S.solved[m]).filter(v => v && v.star).length;
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const chapterOf = i => glass.chapters.find(c => i >= c.from && i < c.to) || glass.chapters[0];
const mosaicState = i => (S.mosaics[lv(i).id] = S.mosaics[lv(i).id] || { done: [], hp: 3, t: 0, h: false });
const hearts = () => S.playMode === 'switch';

/* ── screens ── */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let play = null, raf = 0, demoRaf = 0, winTimer = 0;
function route() {
  cancelAnimationFrame(raf); clearTimeout(winTimer); play = null; closeModal(); document.body.className = '';
  document.querySelectorAll('.sharecard').forEach(e => e.remove());
  if (town3d) { cancelAnimationFrame(town3d.raf); if (town3d.off) town3d.off(); town3d = null; }
  if (townMap) { townMap.destroy(); townMap = null; }
  const [m, kind, n] = location.hash.replace(/^#\/?/, '').split('/');
  if (m === 'b' && glass.chapters[+kind] && bldOpen(+kind)) { S.bld = +kind; return townScreen(); }
  if (!MODES[m] || (m === 'glass' && !kind)) return mapScreen();
  if (!kind) return levelList(m);
  const M = MODES[m];
  if (kind === 'level' && M.levels[+n] && isOpen(m, +n)) {
    if (m === 'glass' && lv(+n).mosaic) {
      const ms = mosaicState(+n), tiles = lv(+n).mosaic ** 2;
      let part = 0; while (part < tiles && ms.done[part]) part++;
      if (part >= tiles) { S.mosaics[lv(+n).id] = { done: [], hp: 3, t: 0, h: false }; part = 0; }
      return playScreen({ mode: m, kind, i: +n, part });
    }
    return playScreen({ mode: m, kind, i: +n });
  }
  if (kind === 'endless' && +n >= 0 && (m !== 'glass' || S.jobs.board.some(j => j.n === +n))) return playScreen({ mode: m, kind, i: +n });
  location.hash = m === 'glass' ? '#/' : '#/' + m;
}
const go = h => { if (location.hash === h || (h === '#/' && !location.hash.replace(/^#\/?/, ''))) route(); else location.hash = h; };

function drawThumbs(scope = root) {
  scope.querySelectorAll('canvas[data-mode]').forEach(cv => {
    const M = MODES[cv.dataset.mode], px = Math.round(cv.clientWidth * Math.min(window.devicePixelRatio || 1, 3)) || 200;
    cv.width = cv.height = px;
    const tiles = +cv.dataset.tiles || 0, solved = cv.dataset.done ? cv.dataset.done.split(',').map(v => v === '1') : cv.dataset.solved === '1';
    M.thumb(cv.getContext('2d'), M.art(+cv.dataset.i), px, solved, tiles);
  });
}
const ICON = {
  badge: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M7.5 2h3.2l1.3 4.2L13.3 2h3.2l-2 6.3A6.5 6.5 0 1 1 9.5 8.3zM12 10.2a4.3 4.3 0 1 0 0 8.6 4.3 4.3 0 0 0 0-8.6zm0 1.6 1.1 2.1 2.3.3-1.7 1.6.4 2.3-2.1-1.1-2.1 1.1.4-2.3-1.7-1.6 2.3-.3z"/></svg>',
  gear: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.4 7.4 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.4 7.4 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.4 7.4 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.4 7.4 0 0 0 1.7-1l2.4 1 2-3.4zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/></svg>',
  map: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" opacity=".95"/></svg>',
  lock: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M7 10V7.5a5 5 0 0 1 10 0V10h1.2c.7 0 1.3.6 1.3 1.3v8.4c0 .7-.6 1.3-1.3 1.3H5.8c-.7 0-1.3-.6-1.3-1.3v-8.4c0-.7.6-1.3 1.3-1.3zm2.4 0h5.2V7.5a2.6 2.6 0 0 0-5.2 0z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><circle cx="12" cy="12" r="4.6" fill="currentColor"/><g stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3 7 7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7"/></g></svg>',
  moon: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M20.2 14.6A8.6 8.6 0 0 1 9.4 3.8a8.6 8.6 0 1 0 10.8 10.8z"/></svg>',
  heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.2 0 3.9 1.3 5.3 3.1 1.4-1.8 3.1-3.1 5.3-3.1 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z"/></svg>',
  flame: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ff7a2e" d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 1.5-5 3-6 0 2 1 3 2 3-1-3 0-6 1-9z"/><path fill="#ffd35c" d="M12 11c.5 2 3 3 3 5.5a3 3 0 0 1-6 0c0-1.6 1-2.6 1.8-3.1 0 1 .5 1.6 1 1.6-.4-1.4-.3-2.8.2-4z"/></svg>',
};

/* The town: each chapter is a building with broken windows to repair. Drag to turn it; tap a cracked window to fix it.
   When every window in a building is fixed it is restored, and the next job opens. */
let town3d = null;
const chapterIndex = i => glass.chapters.findIndex(c => i >= c.from && i < c.to);
const bldDone = k => { const c = glass.chapters[k]; for (let i = c.from; i < c.to; i++) if (!isSolved('glass', i)) return false; return true; };
// The town opens a district at a time: every building in an open district can be worked on, in any order. The next
// district opens when every building in this one is restored (or if a window in it was already fixed under older rules).
const bldAny = k => { const c = glass.chapters[k]; for (let i = c.from; i < c.to; i++) if (isSolved('glass', i)) return true; return false; };
const districtOpen = d => d <= 0 || map.DISTRICTS[d - 1].b.every(k => !glass.chapters[k] || bldDone(k)) || map.DISTRICTS[d].b.some(k => glass.chapters[k] && bldAny(k));
const districtDone = d => map.DISTRICTS[d].b.every(k => glass.chapters[k] && bldDone(k));
const bldOpen = k => !!glass.chapters[k] && districtOpen(Math.max(0, map.districtOf(k)));
// The job to show by default: the first open building with windows still to fix.
const bldNow = () => { const n = glass.chapters.length; let last = 0; for (let k = 0; k < n; k++) { if (!bldOpen(k)) continue; last = k; if (!bldDone(k)) return k; } return last; };
// How big a window's puzzle is, for picking an easy one or a long one: the grid size, and a tier for its colour.
const sizeOf = i => { const l = L_(i); return l.mosaic ? `${l.mosaic * l.mosaic} × ${l.n}²` : `${l.n}×${l.n}`; };
const tierOf = i => { const n = L_(i).n; return L_(i).mosaic ? 'tm' : n >= 15 ? 't4' : n >= 12 ? 't3' : n >= 9 ? 't2' : 't1'; };
const L_ = i => glass.levels[i];
// The panes a cracked window is leaded into: more panes, a bigger puzzle. Across: 2 small, 3 medium, 4 large, 6 huge.
const panesOf = i => ({ t1: 2, t2: 3, t3: 4, t4: 6 })[tierOf(i)] || 3;
const lattice = (i, w, h) => { const c = panesOf(i), r = Math.max(1, Math.min(14, Math.round(c * h / w))); return `<i class="lat" style="--c:${c};--r:${r}"></i>`; };
// A sky dark enough to need light writing on it.
const darkSky = sky => { const h = parseInt(sky[0].slice(1), 16), lum = (0.299 * (h >> 16) + 0.587 * ((h >> 8) & 255) + 0.114 * (h & 255)) / 255; return lum < 0.45; };
const bldFront = k => { const c = glass.chapters[k]; for (let i = c.from; i < c.to; i++) if (!isSolved('glass', i)) return i; return -1; };
function townScreen() {
  cancelAnimationFrame(town3d && town3d.raf);
  lastWas = 'inside';
  const L = glass.levels, rk = rankInfo(), nB = glass.chapters.length;
  if (S.bld == null || S.bld >= nB || !bldOpen(S.bld)) S.bld = bldNow();
  const k = S.bld, ch = glass.chapters[k], front = bldFront(k);
  const levels = []; for (let i = ch.from; i < ch.to; i++) levels.push({ i, mosaic: L[i].mosaic });
  let fixed = 0; levels.forEach(l => { if (isSolved('glass', l.i)) fixed++; });
  const fill = (slot, i) => {
    const st = `style="${slot.style}"`, shape = slot.shape;
    if (i == null) return `<i class="w3 deco ${shape}" ${st}></i>`;
    const l = L[i], rec = S.solved.glass[l.id], tiles = l.mosaic ? `data-tiles="${l.mosaic}"` : '';
    if (rec) return `<button class="w3 done ${shape}${rec.star ? ' star' : ''}${l.mosaic ? ' big' : ''}" data-go="#/glass/level/${i}" data-i="${i}" ${st}><canvas data-mode="glass" data-i="${i}" data-solved="1" ${tiles}></canvas></button>`;
    if (isOpen('glass', i)) {
      const ms = l.mosaic && S.mosaics[l.id], part = ms ? `<canvas data-mode="glass" data-i="${i}" ${tiles} data-done="${Array.from({ length: l.mosaic ** 2 }, (_, j) => (ms.done[j] ? 1 : 0)).join(',')}"></canvas>` : '';
      const hard = l.tag === 'peak' || l.tag === 'curveball';
      return `<button class="w3 broken ${shape} ${tierOf(i)}${i === front ? ' next' : ''}${hard ? ' hard' : ''}${l.mosaic ? ' big' : ''}" data-go="#/glass/level/${i}" data-i="${i}" aria-label="Window ${i + 1}, ${sizeOf(i)}" style="${slot.style};--gi:${i % 7}">${part}${l.mosaic ? '<b>★</b>' : lattice(i, slot.w, slot.h)}</button>`;
    }
    return `<i class="w3 boarded ${shape}" data-act="boarded" ${st}></i>`;
  };
  const B = town.building(k, levels, fill);
  document.body.className = 'in-town' + (B.night || darkSky(ch.sky) ? ' night' : '');
  // Every window still to fix, as a row of chips: none can hide behind a tower this way, and each says how big it is.
  const todoList = levels.filter(l => isOpen('glass', l.i) && !isSolved('glass', l.i));
  const chips = todoList.length ? `<div class="winchips" aria-label="Windows to fix">${todoList.map(l => `<button class="wchip ${tierOf(l.i)}${l.i === front ? ' next' : ''}" data-go="#/glass/level/${l.i}">${l.mosaic ? '<b class="star">★</b>' : `<i class="lat" style="--c:${panesOf(l.i)};--r:${panesOf(l.i)}"></i>`}${sizeOf(l.i)}</button>`).join('')}</div>` : '';
  root.innerHTML = `<main class="town" style="--s1:${ch.sky[0]};--s2:${ch.sky[1]};--deco:${B.deco};--ring:${B.ring}">
    <header class="hudbar">
      <button class="round" data-go="#/" aria-label="Back to the town">‹</button>
      <button class="rankchip" data-act="ranks">${medal(rk.k)}<span><b>${esc(calledNow())}</b><i class="xpbar"><i style="width:${(rk.frac * 100).toFixed(1)}%"></i></i></span></button>
      <button class="round" data-act="settings" aria-label="Settings">${ICON.gear}</button>
    </header>
    <div class="job">
      <div class="jobcard"><small>${esc(map.DISTRICTS[Math.max(0, map.districtOf(k))].name)}</small><b>${esc(ch.name)}</b><span><i class="fixbar"><i style="width:${(100 * fixed / levels.length).toFixed(1)}%"></i></i>${fixed === levels.length ? 'Restored ✓' : `${fixed} of ${levels.length} windows fixed`}</span></div>
    </div>
    <div class="stage3d" id="stage3d"><div class="sun"></div><i class="cloud c1"></i><i class="cloud c2"></i><i class="cloud c3"></i>
      <div class="world" id="world"><div class="f flat ground" style="width:560px;height:560px;transform:translate(-50%,-50%) rotateX(90deg);background:radial-gradient(circle, ${B.ground} 0 58%, var(--ring) 58.5% 70%, transparent 70.5%)"></div>${B.html}</div></div>
    <p class="townhint" id="townhint">&nbsp;</p>
    <footer class="dock">
      <div class="tally"><b>${solvedCount('glass')}</b> / ${L.length} windows <span class="gold">★ ${stars('glass')}</span></div>
      ${chips}
      <div class="dock-row one"><button class="btn" data-go="#/">‹ Back to the town</button></div>
    </footer>
  </main>`;
  drawThumbs();
  // Turning: drag sideways to spin, up and down to tilt a little. It keeps a little spin when let go.
  const stage = document.getElementById('stage3d'), world = document.getElementById('world');
  const faces = [...world.querySelectorAll('.f')].map(el => ({ el, yaw: +el.dataset.yaw || 0, pitch: +el.dataset.pitch || 0, base: +el.dataset.shade || 0 }));
  const H = B.height, fit = () => Math.min(stage.clientHeight * 0.74 / (H + 60), stage.clientWidth / 430);
  // Face the window last worked on, or the next one to fix, after a showy half-turn in.
  const aim = B.slots.find(s => s.i === S.at.glass && s.i != null && !s.feature) || B.slots.find(s => s.i === front) || B.slots.find(s => s.i != null && isOpen('glass', s.i) && !isSolved('glass', s.i));
  // A three-quarter view reads as a building; straight on it looks flat.
  const goal = (aim ? -aim.yaw : 0) + 24;
  const T3 = { raf: 0, ry: goal + 160, rx: -14, vel: 0, drag: null, moved: false, intro: 0, goal, from: goal + 160, scale: fit(), hintAt: 0 };
  town3d = T3;
  const LIGHT = -40;
  const draw = () => {
    world.style.transform = `translate3d(0, ${(H * 0.5 - 20) * T3.scale}px, 0) scale(${T3.scale}) rotateX(${T3.rx}deg) rotateY(${T3.ry}deg)`;
    for (const f of faces) {
      if (f.pitch > 60) { f.el.style.setProperty('--d', f.base); continue; }
      const c = Math.cos((f.yaw + T3.ry - LIGHT) * Math.PI / 180);
      f.el.style.setProperty('--d', (f.base + 0.38 * (1 - Math.max(0, c)) + (f.pitch ? 0.05 : 0)).toFixed(3));
    }
  };
  // What the hint line says: where the next cracked windows are.
  const hint = () => {
    const el = document.getElementById('townhint'); if (!el) return;
    const todo = B.slots.filter(s => s.i != null && isOpen('glass', s.i) && !isSolved('glass', s.i));
    if (!todo.length) { el.textContent = fixed === levels.length ? 'Every window repaired. Back to the town for the next job.' : 'Tap a cracked window to fix it.'; return; }
    const facing = todo.filter(s => Math.cos((s.yaw + T3.ry) * Math.PI / 180) > 0.25);
    if (facing.length) { el.textContent = S.turned ? `Tap any glowing window to fix it. ${todo.length} to go here.` : 'Tap any glowing window to fix it. Drag to turn the building.'; return; }
    const s = todo[0], side = Math.sin((s.yaw + T3.ry) * Math.PI / 180);
    el.innerHTML = `<b class="turn">${side > 0 ? '↻' : '↺'}</b> Cracked windows round the ${side > 0 ? 'right' : 'left'}. Drag to turn.`;
  };
  const loop = t => {
    if (T3.intro < 1) { T3.intro = Math.min(1, T3.intro + 1 / 60); const e = 1 - Math.pow(1 - T3.intro, 3); T3.ry = T3.from + (T3.goal - T3.from) * e; }
    else if (!T3.drag && Math.abs(T3.vel) > 0.02) { T3.ry += T3.vel; T3.vel *= 0.94; }
    draw();
    if (t - T3.hintAt > 200) { T3.hintAt = t; hint(); }
    if (town3d === T3) T3.raf = requestAnimationFrame(loop);
  };
  T3.raf = requestAnimationFrame(loop);
  stage.addEventListener('pointerdown', e => { T3.drag = { x: e.clientX, y: e.clientY, ry: T3.ry, rx: T3.rx, lx: e.clientX, t: performance.now() }; T3.moved = false; T3.vel = 0; T3.intro = 1; });
  const move = e => {
    const d = T3.drag; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!T3.moved && Math.hypot(dx, dy) < 7) return;
    if (!T3.moved) { T3.moved = true; if (!S.turned) { S.turned = true; persist(); } }
    T3.ry = d.ry + dx * 0.5; T3.rx = Math.max(-32, Math.min(-4, d.rx - dy * 0.15));
    T3.vel = Math.max(-9, Math.min(9, (e.clientX - d.lx) * 0.5)); d.lx = e.clientX;
  };
  const up = () => { if (!T3.drag) return; T3.drag = null; if (T3.moved) { T3.justDragged = true; setTimeout(() => { T3.justDragged = false; }, 50); } };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  T3.off = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
  // A drag that ends over a window is a turn, not a tap on it.
  stage.addEventListener('click', e => { if (T3.justDragged) { e.stopPropagation(); e.preventDefault(); } }, true);
  window.scrollTo(0, 0);
  // A building just finished: a lap of honour, then the next job.
  if (fixed === levels.length && !(S.restored || {})[k]) {
    S.restored = { ...(S.restored || {}), [k]: true }; persist();
    stage.classList.add('restored'); T3.from = T3.ry = goal - 360; T3.intro = 0;
    setTimeout(() => { if (town3d !== T3) return; sfx.rank(); openModal(`<div class="sheet restoredcard"><small>Job done</small><h3>${esc(ch.name)} is restored!</h3><p>Every window repaired. Go and see it in use: the town is livelier for it.</p>
      ${glass.chapters.every((c, q) => bldDone(q)) ? '<p><b>Every building in town is restored. The whole town glows.</b></p>' : ''}<button class="btn green" data-go="#/">See the town ›</button><button class="btn" data-act="close" style="margin-top:10px">Admire it</button></div>`, true); }, 1400);
  }
}
window.addEventListener('resize', () => { if (town3d && document.body.classList.contains('in-town')) { const st = document.getElementById('stage3d'); if (st) town3d.scale = Math.min(st.clientHeight * 0.74 / 460, st.clientWidth / 430); } });

// Overlap, the side game: a plain grid of its levels.
function levelList(m) {
  const M = MODES[m];
  let lastDone = -1; M.levels.forEach((l, i) => { if (S.solved[m][l.id]) lastDone = i; });
  const up = (() => { for (let k = 1; k <= M.levels.length; k++) { const i = (lastDone + k) % M.levels.length; if (isOpen(m, i) && !isSolved(m, i)) return i; } return -1; })();
  const tile = (l, i) => {
    const rec = S.solved[m][l.id];
    if (rec) return `<button class="tile${rec.star ? ' star' : ''}" data-i="${i}" data-go="#/${m}/level/${i}"><canvas data-mode="${m}" data-i="${i}" data-solved="1"></canvas>${l.name ? `<small>${esc(l.name.replace(/^(an?|the) /, ''))}</small>` : ''}</button>`;
    if (!isOpen(m, i)) return `<div class="tile locked">${i + 1}</div>`;
    return `<button class="tile${S.saves[`${m}:level:${l.id}`] ? ' started' : ''}${i === up ? ' up' : ''}" data-i="${i}" data-go="#/${m}/level/${i}">${i + 1}</button>`;
  };
  const n = solvedCount(m), total = M.levels.length;
  document.body.className = 'side';
  root.innerHTML = `<main class="screen">
    <header class="bar"><button class="round" data-go="#/" aria-label="Town">‹</button><h2>${esc(M.title)}</h2><button class="round" data-act="help" data-mode="${m}" aria-label="How to play">?</button><button class="round" data-act="settings" aria-label="Settings">${ICON.gear}</button></header>
    <p class="lede">${esc(M.blurb)} A side game: every picture earns experience too.</p>
    <div class="progress"><div class="meter"><i style="width:${(100 * n / total).toFixed(1)}%"></i></div><span>${n} of ${total}${stars(m) ? ` · <b class="gold">★ ${stars(m)}</b>` : ''}</span></div>
    <div class="grid">${M.levels.map(tile).join('')}</div>
    <button class="wide card" data-go="#/${m}/endless/${S.endless[m]}"><div><h3>${esc(M.endlessName)}</h3><p>Endless, a new one every time. ${S.endless[m]} finished.</p></div><b>›</b></button>
  </main>`;
  drawThumbs();
  const was = root.querySelector(`.tile[data-i="${S.at[m]}"]`);
  if (was && was.getBoundingClientRect().bottom > window.innerHeight) was.scrollIntoView({ block: 'center' }); else window.scrollTo(0, 0);
}

function playScreen(r) {
  const M = MODES[r.mode], key = keyOf(r), puzzle = makePuzzle(r), saved = S.saves[key], game = new M.Game(puzzle, saved, sfx), size = M.sizeOf(puzzle);
  const isGlass = r.mode === 'glass', L = r.kind === 'level' && isGlass ? lv(r.i) : null, mosaic = !!(L && L.mosaic);
  const ch = r.kind === 'level' && isGlass ? chapterOf(r.i) : null;
  const job = isGlass && r.kind === 'endless' ? jobSpec(r.i) : null;
  const title = r.kind === 'level' ? (isGlass ? (mosaic ? 'Commission' : `Window ${r.i + 1}`) : `${M.title} ${r.i + 1}`) : job ? 'House call' : `${M.endlessOne} ${r.i + 1}`;
  const sub = mosaic ? `Piece ${r.part + 1} of ${L.mosaic ** 2}` : ch ? ch.name : job ? `${job.who}, ${job.address}` : 'Side game';
  const back = r.mode === 'overlap' ? '#/overlap' : ch ? `#/b/${chapterIndex(r.i)}` : '#/';
  const sw = isGlass && hearts();
  document.body.className = 'playing' + (sw ? ' sw' : '') + (ch && darkSky(ch.sky) ? ' night' : '');
  if (ch) { document.body.style.setProperty('--s1', ch.sky[0]); document.body.style.setProperty('--s2', ch.sky[1]); } else { document.body.style.removeProperty('--s1'); document.body.style.removeProperty('--s2'); }
  root.innerHTML = `<main class="screen play">
    <header class="bar"><button class="round" data-go="${back}" aria-label="Back">${ICON.map}</button><div class="title"><h2>${esc(title)}</h2><small>${esc(sub)}</small></div><button class="round" data-act="help" data-mode="${r.mode}" aria-label="How to play">?</button><button class="round" data-act="settings" aria-label="Settings">${ICON.gear}</button></header>
    <div class="hud" id="hud"></div>
    <div class="stage card"><canvas id="cv"></canvas></div>
    <p class="msg" id="msg"></p>
    <div class="tools${sw ? ' sw' : ''}" id="tools">${sw
      ? `<button class="btn" data-act="restart">Restart</button><button class="switch" id="switch" data-act="tool" aria-label="Placing light panes. Tap to switch to dark." aria-pressed="false"><span class="lit">${ICON.sun}</span><span class="dark">${ICON.moon}</span><i></i></button><button class="btn go" data-act="hint">Hint</button>`
      : `<button class="btn" data-act="undo">Undo</button><button class="btn go" data-act="hint">Hint</button><button class="btn" data-act="restart">Restart</button>`}</div>
  </main>`;
  const cv = document.getElementById('cv'), dpr = Math.min(window.devicePixelRatio || 1, 3);
  cv.width = size.w * dpr; cv.height = size.h * dpr; cv.style.aspectRatio = `${size.w} / ${size.h}`;
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // time: seconds spent so far. helped: whether a hint has been used. hp: hearts left, in nonogram play.
  const ms = mosaic ? mosaicState(r.i) : null;
  play = { r, key, game, cv, ctx, size, puzzle, title, sub, lit: false, time: ms ? ms.t : (saved && saved.t) || 0, helped: ms ? ms.h : !!(saved && saved.h), hp: ms ? ms.hp : saved && saved.hp != null ? saved.hp : 3, sw, mosaic, ms, shown: false, job, slips: 0, revived: false, news: [], badges: [] };
  if (r.kind === 'level') { S.at[r.mode] = r.i; if (isGlass) S.bld = chapterIndex(r.i); }
  window.scrollTo(0, 0);
  if (isGlass) { game.plain = !S.glassColour; game.switchMode = sw; game.onMistake = mistake; game.lockLine = !!S.lockDrag; game.halfGlow = S.halfGlow === true; }
  // The first two windows point at each move and say why, so the rules can be picked up by doing.
  game.coach = r.kind === 'level' && r.i < 2 && !S.solved[r.mode][M.levels[r.i].id];
  if (game.drag) cv.classList.add('slides');
  const at = e => { const b = cv.getBoundingClientRect(), k = size.w / b.width; return [(e.clientX - b.left) * k, (e.clientY - b.top) * k]; };
  const moved = () => { play.lit = false; say(game.focus >= 0 ? game.lineInfo() : ''); afterMove(); };
  let down = null, holdTimer = 0;
  cv.addEventListener('pointerdown', e => {
    audio(); startMusic();
    if (!modal.hidden) return;
    if (play.pauseUntil && performance.now() < play.pauseUntil) return;
    if (!game.tap(...at(e))) { if (game.info != null) say(game.info); return; }
    moved();
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, slid: false };
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* fine without it */ }
    clearTimeout(holdTimer);
    if (game.hold && !sw) holdTimer = setTimeout(() => { if (down && !down.slid && play && play.game === game && game.hold()) moved(); }, 380);
  });
  cv.addEventListener('pointermove', e => {
    if (!down || e.pointerId !== down.id || !modal.hidden) return;
    if (play.pauseUntil && performance.now() < play.pauseUntil) { down = null; if (game.release) game.release(); return; }
    if (!down.slid && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10) return;
    down.slid = true;
    if (game.drag && game.drag(...at(e))) moved();
  });
  const up = e => { if (!down || e.pointerId !== down.id) return; down = null; clearTimeout(holdTimer); if (game.release) game.release(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  say(game.won || !game.coach ? '' : 'Read the bubble, then tap where the finger points.');
  setTool(1); refresh();
  let last = 0;
  raf = requestAnimationFrame(function loop(t) {
    const real = (t - last) / 1000 || 0, dt = Math.min(0.033, real); last = t;
    if (!game.won && play && play.game === game && modal.hidden) play.time += Math.min(1, real);
    game.frame(ctx, dt);
    if (play && play.game === game) raf = requestAnimationFrame(loop);
  });
  if (!S.seenHelp[r.mode]) { S.seenHelp[r.mode] = true; persist(); help(r.mode); }
}
const say = t => { const el = document.getElementById('msg'); if (el) el.textContent = t; };
function setTool(v) {
  if (!play || !play.sw) return; play.game.tool = v;
  const el = document.getElementById('switch');
  if (el) { el.classList.toggle('dark', v === 2); el.setAttribute('aria-pressed', v === 2 ? 'true' : 'false'); el.setAttribute('aria-label', v === 2 ? 'Placing dark panes. Tap to switch to light.' : 'Placing light panes. Tap to switch to dark.'); }
  // A faint tiled backdrop that leans light or dark with the switch, so the mode can be felt without looking.
  document.body.classList.toggle('tool-dark', v === 2);
}
const heartRow = (hp, max = 3) => `<span class="hearts" id="hearts">${Array.from({ length: max }, (_, k) => `<i class="${k < hp ? 'full' : ''}">${ICON.heart}</i>`).join('')}</span>`;
function refresh() {
  if (!play) return;
  const g = play.game, hud = document.getElementById('hud');
  if (hud && g.won) hud.innerHTML = `<span>Solved</span><span>${clock(play.time)}</span>`;
  else if (hud) hud.innerHTML = `${play.sw ? heartRow(play.hp) : `<span>Undecided <strong>${g.left}</strong></span>`}<span>Hints <strong>${S.hintLimit ? g.hints : '∞'}</strong></span>`;
  if (play.r.mode === 'glass') { g.plain = !S.glassColour; g.lockLine = !!S.lockDrag; g.halfGlow = S.halfGlow === true; }
  g.colours = g.coach || g.won || S.colours === 'on' || (S.colours === 'hint' && play.lit);
}
// A wrong pane in nonogram play: it has been put right already. Lose a heart, or with none left, choose what next.
function mistake() {
  if (!play) return;
  const g = play.game;
  if (play.hp > 0) {
    play.hp--; play.slips++; if (play.ms) { play.ms.hp = play.hp; play.ms.slips = (play.ms.slips || 0) + 1; }
    say(play.hp ? 'Not that one. It has been put right.' : 'No hearts left. One more slip and you choose what next.');
    refresh(); const h = document.getElementById('hearts'); if (h) { h.classList.remove('shake'); void h.offsetWidth; h.classList.add('shake'); }
    heartLost(play.hp);
    return;
  }
  if (g.won) return;
  openModal(`<div class="sheet out"><div class="broken">${ICON.heart}</div><h3>Out of hearts</h3><p>That pane has been put right. Keep going with one more heart, or start this ${play.mosaic ? 'piece' : 'window'} over.</p>
    <button class="btn green" data-act="life">+1 heart, keep going</button><button class="btn" data-act="restart-yes" style="margin-top:10px">Restart</button></div>`, true);
}
// Losing a heart should be felt: a heart breaks over the board, the board jolts, and taps pause for a moment so a
// slide can't run straight on into a second mistake.
function heartLost(left) {
  const stage = document.querySelector('.play .stage');
  if (stage) { stage.classList.remove('hurt'); void stage.offsetWidth; stage.classList.add('hurt'); }
  document.querySelectorAll('.heartloss').forEach(el => el.remove());
  const el = document.createElement('div'); el.className = 'heartloss'; el.setAttribute('role', 'status');
  el.innerHTML = `<div class="hb"><i class="l">${ICON.heart}</i><i class="r">${ICON.heart}</i></div><b>${left ? `${left} ${left === 1 ? 'heart' : 'hearts'} left` : 'Last heart gone'}</b>`;
  document.body.appendChild(el); setTimeout(() => el.remove(), 1500);
  play.pauseUntil = performance.now() + 650;
  sfx.hurt(); setTimeout(() => buzz(60, 'error'), 140);
}
function afterMove() {
  const { game, key, r } = play;
  if (game.won) {
    if (play.shown) return; play.shown = true;
    delete S.saves[key];
    if (play.mosaic) {
      const ms = play.ms, T = lv(r.i).mosaic; ms.done[r.part] = true; ms.t = Math.round(play.time); ms.h = play.helped;
      // A finished row of tiles fills the hearts again.
      const row = Math.floor(r.part / T), rowDone = Array.from({ length: T }, (_, c) => ms.done[row * T + c]).every(Boolean);
      if (rowDone) ms.hp = 3; else ms.hp = play.hp;
      const all = Array.from({ length: T * T }, (_, j) => ms.done[j]).every(Boolean);
      if (!all) { persist(); say('Piece done!'); winTimer = setTimeout(() => pieceDone(rowDone), 1300); return; }
    }
    finish();
    return;
  }
  S.saves[key] = { ...game.save(), t: Math.round(play.time), h: play.helped, hp: play.hp };
  if (play.ms) { play.ms.t = Math.round(play.time); play.ms.h = play.helped; play.ms.hp = play.hp; }
  persist(); refresh();
}
function pieceDone(refilled) {
  if (!play) return;
  const { r } = play, l = lv(r.i), ms = play.ms;
  openModal(`<div class="sheet piece"><h3>Piece ${r.part + 1} of ${l.mosaic ** 2} done</h3>
    <canvas class="mosaic" data-mode="glass" data-i="${r.i}" data-tiles="${l.mosaic}" data-done="${Array.from({ length: l.mosaic ** 2 }, (_, j) => (ms.done[j] ? 1 : 0)).join(',')}"></canvas>
    <p>${refilled && hearts() ? `Row finished: hearts filled up. ${heartRow(3)}` : 'The picture is coming together.'}</p>
    <button class="btn green" data-act="next-piece">Next piece</button><button class="btn" data-go="#/b/${chapterIndex(r.i)}" style="margin-top:10px">Back to the building</button></div>`, true);
  drawThumbs(modal);
}
// Experience for a finished puzzle, before the kiln multiplies it.
function earned() {
  const { r } = play, l = r.kind === 'level' && r.mode === 'glass' ? lv(r.i) : null;
  const base = l ? 12 + Math.round(l.d * (l.mosaic ? 0.8 : 1.2)) : play.job ? play.job.pay : 20;
  const again = r.kind === 'level' && S.solved[r.mode][MODES[r.mode].levels[r.i].id];
  const bonus = [];
  if (!play.helped) bonus.push(['No hints', Math.round(base * 0.5)]);
  if (play.sw && play.hp === 3) bonus.push(['Not a slip', Math.round(base * 0.25)]);
  let total = base + bonus.reduce((a, b) => a + b[1], 0);
  if (again) total = Math.max(3, Math.round(total * 0.25));
  return { base, bonus, total, again };
}
function finish() {
  const { r } = play, M = MODES[r.mode];
  const t = Math.round(play.time), star = !play.helped, xp = earned();
  if (r.kind === 'level') {
    const id = M.levels[r.i].id, old = S.solved[r.mode][id];
    S.solved[r.mode][id] = old && old.t ? { t: Math.min(old.t, t), star: old.star || star } : { t, star };
    if (play.mosaic) delete S.mosaics[id];
  }
  if (r.kind === 'endless' && r.mode === 'overlap') S.endless[r.mode] = Math.max(S.endless[r.mode], r.i + 1);
  if (play.job) {
    // The house call is done: glass in that home's window, and the next letter arrives somewhere else.
    const at = S.jobs.board.find(j => j.n === r.i);
    if (at) { S.served[at.home] = glass.PAL[play.job.inks[0]]; S.jobs.board = S.jobs.board.filter(j => j !== at); }
    S.calls++; delete S.saves[play.key]; jobBoard();
  }
  deeds(t, star);
  persist();
  const name = play.puzzle.name;
  say(name ? `It’s ${name}!` : '');
  // Let the light cross the window first.
  winTimer = setTimeout(() => winScreen(xp, t, star, name), play.puzzle.picture ? 2000 : 1500);
}
const CHEERS = ['LIT!', 'RADIANT!', 'GLORIOUS!', 'DAZZLING!', 'LUMINOUS!', 'BRILLIANT!'];
const GEMS = [['r', '#ff5d5d', 'Ruby'], ['b', '#4d8dff', 'Sapphire'], ['g', '#35c27a', 'Emerald'], ['y', '#ffc53d', 'Amber'], ['v', '#a26bf5', 'Amethyst'], ['s', '#fff2b0', 'Sunstone']];
const gem = k => `<i class="gem g-${GEMS[k][0]}" style="--c:${GEMS[k][1]}"></i>`;
function winScreen(xp, t, star, name) {
  if (!play) return;
  const { r } = play, l = r.kind === 'level' && r.mode === 'glass' ? lv(r.i) : null;
  const label = r.kind === 'level' ? (l ? (l.mosaic ? 'Commission' : `Window ${r.i + 1}`) : `${MODES[r.mode].title} ${r.i + 1}`) : play.job ? `House call · ${play.job.address}` : `${MODES[r.mode].endlessOne} ${r.i + 1}`;
  const thanks = play.job ? `<div class="thanks"><p>“${esc(play.job.thanks)}”</p><small>${esc(play.job.who)}, who also sends ${esc(play.job.tip)}</small></div>` : '';
  const cheer = l && l.mosaic ? 'MASTERWORK!' : l && (l.tag === 'peak' || l.tag === 'curveball') ? 'CONQUERED!' : CHEERS[(S.spins + r.i) % CHEERS.length];
  const art = play.job ? '<canvas class="art" id="jobart"></canvas>' : r.kind === 'level' ? `<canvas class="art" data-mode="${r.mode}" data-i="${r.i}" data-solved="1" ${l && l.mosaic ? `data-tiles="${l.mosaic}"` : ''}></canvas>` : '';
  const rows = [['Time', clock(t), 'c1'], ['Hints', star ? '★ none' : 'used', 'c2']];
  if (play.sw) rows.push(['Hearts', heartRow(play.hp), 'c3']);
  modal.innerHTML = `<div class="win" id="win">
    <div class="rays"></div>
    <div class="ribbon"><span>${esc(label)}${name ? ' · ' + esc(name.replace(/^(an?|the) /, '')) : ''}</span></div>
    ${art}
    <h1 class="cheer">${cheer}</h1>${thanks}
    <div class="stats">${rows.map(([a, b, c]) => `<div class="stat ${c}"><span>${a}</span><b>${b}</b></div>`).join('')}
      <div class="stat c4"><span>Experience</span><b id="xpnum">+${xp.total}${xp.again ? ' <small>replay</small>' : ''}</b></div></div>
    <div class="kiln" id="kiln">
      <div class="kiln-head">The Lucky Kiln <small>match gems to multiply</small></div>
      <div class="reels">${[0, 1, 2].map(k => `<div class="reel"><div class="strip" id="strip${k}">${gem(k)}</div></div>`).join('')}</div>
      <div class="payout" id="payout">&nbsp;</div>
    </div>
    <div class="rankrow" id="rankrow"></div>
    <div class="badgerow" id="badgerow"></div>
    <div class="win-btns" id="winbtns"><button class="btn spin" data-act="spin">Spin the kiln</button></div>
  </div>`;
  modal.hidden = false; modal.className = 'full'; modal.scrollTop = 0;
  drawThumbs(modal);
  const ja = document.getElementById('jobart'); if (ja) { const px = Math.round(ja.clientWidth * Math.min(window.devicePixelRatio || 1, 3)) || 300; ja.width = ja.height = px; glass.thumb(ja.getContext('2d'), play.puzzle, px, true); }
  play.xp = xp; showRank(S.xp, S.xp);
  setTimeout(winReveal, 1400);
}
// On a short phone the win screen's button can land below the screen's edge: the page scrolls, and this brings the
// button into view (once the entrance has played, and again when the spin's result adds to the page).
function winReveal() {
  if (!play || modal.hidden || !document.getElementById('win') || modal.scrollHeight <= modal.clientHeight + 4) return;
  modal.scrollTo({ top: modal.scrollHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
// The kiln: three reels of glass. Two the same doubles the experience, three triples it, three sunstones is five times.
function spin() {
  if (!play || !play.xp || play.spun) return; play.spun = true;
  const roll = Math.random(); let res;
  if (roll < 0.025) res = [5, 5, 5];
  else if (roll < 0.13) { const k = (Math.random() * 5) | 0; res = [k, k, k]; }
  else if (roll < 0.55) { const k = (Math.random() * 5) | 0, o = (k + 1 + ((Math.random() * 4) | 0)) % 5, at = (Math.random() * 3) | 0; res = [k, k, k]; res[at] = o; }
  else { const a = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5); res = a.slice(0, 3); }
  const same = res[0] === res[1] && res[1] === res[2], pair = !same && (res[0] === res[1] || res[1] === res[2] || res[0] === res[2]);
  const mult = same ? (res[0] === 5 ? 5 : 3) : pair ? 2 : 1;
  S.spins++;
  if (same) { S.stats.triples++; if (res[0] === 5) grant('sunstone'); if (S.stats.triples >= 5) grant('kiln5'); }
  S.stats.cold = mult === 1 ? S.stats.cold + 1 : 0; if (S.stats.cold >= 8) grant('cold');
  document.getElementById('winbtns').innerHTML = '';
  const strips = [0, 1, 2].map(k => document.getElementById('strip' + k));
  strips.forEach((st, k) => {
    // A long run of random gems that ends on the result.
    const run = Array.from({ length: 18 + k * 6 }, () => (Math.random() * 6) | 0); run.push(res[k]);
    st.innerHTML = run.map(gem).join(''); st.style.transition = 'none'; st.style.transform = 'translateY(0)';
    void st.offsetWidth;
    st.style.transition = `transform ${1.1 + k * 0.45}s cubic-bezier(.15,.7,.2,1.04)`;
    st.style.transform = `translateY(-${(run.length - 1) * 56}px)`;
  });
  let ticks = 0; const tk = setInterval(() => { sfx.reel(); if (++ticks > 26) clearInterval(tk); }, 55);
  [0, 1, 2].forEach(k => setTimeout(sfx.stop, (1.1 + k * 0.45) * 1000));
  setTimeout(() => {
    if (!play) return;
    const before = S.xp, gain = play.xp.total * mult; S.xp += gain; persist();
    const p = document.getElementById('payout');
    p.innerHTML = mult === 5 ? `<b class="jack">SUNSTONE JACKPOT! ×5</b>` : mult === 3 ? `<b class="jack">Triple ${GEMS[res[0]][2].toLowerCase()}! ×3</b>` : mult === 2 ? `<b>A pair! ×2</b>` : '<span>No match this time</span>';
    document.getElementById('xpnum').innerHTML = `+${gain}`;
    if (mult > 1) { sfx.jackpot(); document.getElementById('kiln').classList.add('hot'); }
    showRank(before, S.xp); showBadges();
    const { r } = play, more = r.kind === 'level' ? r.i + 1 < MODES[r.mode].levels.length : true;
    const k = r.mode === 'glass' && r.kind === 'level' ? chapterIndex(r.i) : -1, whole = k >= 0 && bldDone(k) && !(S.restored || {})[k];
    document.getElementById('winbtns').innerHTML = whole ? `<button class="btn green" data-go="#/b/${k}">See ${esc(glass.chapters[k].name.replace(/^The /, 'the '))} restored ›</button>`
      : play.job ? `<button class="btn green" data-go="#/">Back to the town ›</button>${S.jobs.board.length ? '<button class="btn ghost" data-act="jobs">More house calls</button>' : ''}`
      : `${more ? `<button class="btn green" data-act="next">${k >= 0 ? 'Back to the building ›' : 'Next ›'}</button>` : ''}${k >= 0 ? '' : `<button class="btn ghost" data-act="tomap">All levels</button>`}`;
    // A promotion gets its card. Badges only show in the row under the rank bar.
    requestAnimationFrame(winReveal);
    if (rankAt(S.xp) > rankAt(before)) play.news.unshift({ kind: 'rank', k: rankAt(S.xp), from: rankAt(before) });
    persist();
    if (play.news.length) setTimeout(showNews, 1500);
  }, (1.1 + 2 * 0.45) * 1000 + 150);
}
// The rank bar on the win screen fills from the old experience to the new. On a promotion it fills the old rank's bar
// right up and flares, and the promotion takes over from there.
function showRank(from, to) {
  const el = document.getElementById('rankrow'); if (!el) return;
  const a = rankInfo(from), b = rankInfo(to), up = b.k > a.k, c = up ? a : b;
  el.classList.remove('full');
  el.innerHTML = `${medal(c.k)}<div><b>${esc(c.name)}</b><i class="xpbar"><i id="xpfill" style="width:${(a.frac * 100).toFixed(1)}%"></i></i><small>${up ? 'Rank up!' : b.last ? 'Top rank' : `${b.need - b.into} to ${esc(RANKS[b.k + 1][1])}`}</small></div>`;
  requestAnimationFrame(() => requestAnimationFrame(() => { const f = document.getElementById('xpfill'); if (f) f.style.width = `${up ? 100 : (b.frac * 100).toFixed(1)}%`; }));
  if (up) setTimeout(() => { el.classList.add('full'); sfx.rattle(); }, 700);
}
// A promotion, as a little show: the old rank's medal rattles and breaks, the new one lands in a shower of glass,
// then the ladder climbs to the new rung and shows the next one. A tap skips to the end. Then it can be shared.
function showNews() {
  if (!play || !play.news.length) return;
  const w = document.getElementById('win'); if (!w || w.querySelector('.promo')) return;
  const n = play.news.shift(), k = n.k, from = n.from ?? k - 1, me = rankInfo(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [ca, cb] = duo(from), cols = ['#ff8a3d', '#ffc53d', '#35c27a', '#4d8dff', '#a26bf5', '#ff5d5d', '#fff3d6'];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const shards = still ? '' : Array.from({ length: 18 }, (_, j) => { const t = j / 18 * 6.283 + rnd(-.2, .2), d = rnd(120, 260);
    return `<i style="--x:${(Math.cos(t) * d).toFixed(0)}px;--y:${(Math.sin(t) * d).toFixed(0)}px;--r:${rnd(-540, 540).toFixed(0)}deg;--c:${j % 2 ? ca : cb};--s:${rnd(10, 22).toFixed(0)}px"></i>`; }).join('');
  const confetti = still ? '' : Array.from({ length: 46 }, () =>
    `<i style="left:${rnd(0, 100).toFixed(1)}%;--c:${cols[(Math.random() * cols.length) | 0]};--d:${rnd(0, 1.1).toFixed(2)}s;--t:${rnd(2.2, 3.6).toFixed(2)}s;--w:${rnd(-60, 60).toFixed(0)}px;--r:${rnd(360, 1080).toFixed(0)}deg;--s:${rnd(7, 13).toFixed(0)}px"></i>`).join('');
  // The whole ladder, top rank first, to scroll through.
  const top = RANKS.length - 1;
  const rung = q => `<li data-q="${q}" class="${q < from ? 'past' : q === from ? 'now' : q === k + 1 ? 'next goal' : 'next'}">${medal(q)}<div><b>${esc(RANKS[q][1])}</b><small>${q === k + 1 ? 'Next' : q > k ? `${RANKS[q][0]} experience` : ''}</small></div><span class="tick">✓</span></li>`;
  const rungs = []; for (let q = top; q >= 0; q--) rungs.push(rung(q));
  const nextLine = `<span>${me.last ? 'The top of the ladder. Every sunrise is yours.' : `<b>${me.need - me.into}</b> experience to <b>${esc(RANKS[me.k + 1][1])}</b>`}</span>`;
  const el = document.createElement('div'); el.className = 'promo levelup';
  el.innerHTML = `<div class="lu-flash"></div><div class="lu-confetti">${confetti}</div>
    <div class="promo-card"><div class="rays"></div>
      <div class="lu-medals"><span class="lu-old">${medal(from, true)}</span><span class="lu-shards">${shards}</span><span class="lu-new">${medal(k, true)}</span></div>
      <small class="lu-kicker">Promoted!</small>
      <h2 class="lu-name">${esc(RANKS[k][1])}</h2>
      <p class="lu-quip">${esc(RANKS[k][2])}</p>
      <div class="lu-ladder"><ol>${rungs.join('')}</ol></div>
      <div class="lu-next">${nextLine}${me.last ? '' : `<i class="xpbar"><i style="width:${(me.frac * 100).toFixed(1)}%"></i></i>`}</div>
      <div class="lu-btns"><button class="btn spin" data-act="share" data-kind="rank" data-id="${k}">Share this</button>
      <button class="btn green" data-act="promo-ok">${play.news.length ? 'Next ›' : 'Onward'}</button></div></div>`;
  w.appendChild(el);
  const list = el.querySelector('.lu-ladder'), li = q => list.querySelector(`li[data-q="${q}"]`);
  const centre = (q, smooth) => { const r = li(q); if (r) list.scrollTo({ top: r.offsetTop - list.clientHeight / 2 + r.offsetHeight / 2, behavior: smooth ? 'smooth' : 'auto' }); };
  centre(from, false);
  // The show, step by step. Each step is [when, what]; a tap runs whatever is left at once.
  const steps = [[0, () => el.classList.add('s1')],
    [still ? 200 : 1000, () => { el.classList.add('s2'); sfx.shatter(); setTimeout(sfx.fanfare, 120); }],
    [1500, () => el.classList.add('s3')],
    [2300, () => el.classList.add('s4')]];
  let at = 2700;
  for (let q = from + 1; q <= k; q++, at += 380) steps.push([at, ((q, j) => () => { const p = li(q - 1); if (p) { p.classList.remove('now'); p.classList.add('past'); } const r = li(q); if (r) { r.classList.remove('next'); r.classList.add('now', 'arrive'); } centre(q, true); sfx.climb(j); })(q, q - from)]);
  steps.push([at + 300, () => { el.classList.add('s5'); const g = list.querySelector('.goal'); if (g) g.classList.add('beckon'); }]);
  const timers = steps.map(([t, f]) => setTimeout(() => { f(); f.done = true; }, t));
  el.addEventListener('click', e => {
    if (el.classList.contains('s5') || e.target.closest('button')) return;
    timers.forEach(clearTimeout); steps.forEach(([, f]) => { if (!f.done) { f.done = true; f(); } }); el.classList.add('quick'); centre(k, false);
  });
}
// Badges earned on this job: a quiet row on the win screen. They are all kept on the badge page.
function showBadges() {
  const el = document.getElementById('badgerow'); if (!el || !play || !play.badges.length) return;
  el.innerHTML = `<small>${play.badges.length === 1 ? 'New badge' : `${play.badges.length} new badges`}</small>` +
    play.badges.map(id => honour(id)).filter(Boolean).map(h => `<span class="chip">${roundel(h)}<b>${esc(h.name)}</b></span>`).join('');
  el.classList.add('on');
}
// A badge is earned once. Returns true the first time.
function grant(id) {
  if (S.honours[id] != null || !honour(id)) return false;
  S.honours[id] = Date.now(); if (play) play.badges.push(id); return true;
}
// After a puzzle is finished: keep the running counts, and hand out any badges it earned.
function deeds(t, star) {
  const { r } = play, st = S.stats, l = r.kind === 'level' && r.mode === 'glass' ? lv(r.i) : null, N = play.puzzle.N || 0;
  const today = new Date(), day = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`, yest = new Date(today.getTime() - 864e5);
  if (st.day !== day(today)) { st.streak = st.day === day(yest) ? st.streak + 1 : 1; st.day = day(today); }
  if (st.streak >= 3) grant('streak3'); if (st.streak >= 7) grant('streak7'); if (st.streak >= 30) grant('streak30');
  grant('first');
  if (r.mode !== 'glass') return;
  const hour = today.getHours(); if (hour < 5) grant('night'); else if (hour < 7) grant('dawn');
  if (play.sw && !play.slips && !(play.ms && play.ms.slips)) { st.clean++; if (st.clean >= 10) grant('steady10'); if (st.clean >= 50) grant('steady50'); }
  if (!S.glassColour) { st.plain++; if (st.plain >= 10) grant('plain'); }
  const stars = Object.values(S.solved.glass).filter(v => v && v.star).length; if (stars >= 25) grant('purist25'); if (stars >= 100) grant('purist100');
  if (!play.mosaic) { if (star && N >= 8 && t < 60) grant('quick'); if (star && N >= 12 && t < 180) grant('blink'); if (t >= 1200) grant('slow'); }
  if (play.sw && play.hp === 0) grant('sliver');
  if (play.revived) grant('wind');
  if (play.job) { if (S.calls >= 5) grant('calls5'); if (S.calls >= 25) grant('calls25'); if (S.calls >= 100) grant('calls100'); }
  if (l) {
    if (l.mosaic) { grant('commission'); if (play.sw && !(play.ms && play.ms.slips)) grant('scratch'); if (glass.levels.every((x, i) => !x.mosaic || isSolved('glass', i))) grant('collector'); }
    const k = chapterIndex(r.i), d = map.districtOf(k);
    if (bldDone(k)) { grant('b' + k); if (d >= 0 && districtDone(d)) grant('d' + d); if (glass.chapters.every((c, q) => bldDone(q))) grant('town'); }
  }
}
// Players from before badges get the ones their finished buildings and windows already earned, without the fanfare.
function backfill() {
  const give = id => { if (S.honours[id] == null && honour(id)) S.honours[id] = 0; };
  if (Object.keys(S.solved.glass).length) give('first');
  const stars = Object.values(S.solved.glass).filter(v => v && v.star).length; if (stars >= 25) give('purist25'); if (stars >= 100) give('purist100');
  glass.chapters.forEach((c, k) => { if (bldDone(k)) give('b' + k); });
  map.DISTRICTS.forEach((d, n) => { if (districtDone(n)) give('d' + n); });
  if (glass.levels.some((x, i) => x.mosaic && isSolved('glass', i))) give('commission');
}
// Make the card for a title and hand it to the phone's share sheet (or the browser's).
async function share(kind, id) {
  const h = kind === 'honour' ? honour(id) : null, k = h ? HONOURS.indexOf(h) : +id, title = h ? h.name : RANKS[k][1];
  try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) { /* draw with what there is */ }
  const cv = document.createElement('canvas'), done = glass.chapters.filter((c, q) => bldDone(q)).length;
  drawCard(cv, { kind, k, mark: h ? h.mark : '', title, quip: h ? h.quip : RANKS[k][2], foot: `${solvedCount('glass')} windows fixed · ${done} ${done === 1 ? 'building' : 'buildings'} restored` });
  const text = h ? `I just earned the “${title}” badge in Lightbox.` : `I just made “${title}” in Lightbox.`;
  if (native) return native.postMessage({ share: cv.toDataURL('image/png'), text });
  cv.toBlob(async blob => {
    const file = new File([blob], 'lightbox-title.png', { type: 'image/png' });
    try { if (navigator.canShare && navigator.canShare({ files: [file] })) return await navigator.share({ files: [file], text }); } catch (e) { if (e && e.name === 'AbortError') return; }
    // No share sheet here: show the card to save by hand.
    const el = document.createElement('div'); el.className = 'promo sharecard'; el.innerHTML = `<div class="promo-card"><img alt="${esc(text)}" src="${URL.createObjectURL(blob)}"><p>Press and hold the card to save it.</p><button class="btn green" data-act="promo-ok">Done</button></div>`;
    document.body.appendChild(el);
  }, 'image/png');
}
function next() {
  const { r } = play, M = MODES[r.mode];
  // In Stained Glass, Next goes back to the building to find the next cracked window.
  if (r.kind === 'level' && r.mode === 'glass') go(`#/b/${chapterIndex(r.i)}`);
  else if (r.mode === 'glass') go('#/');
  else if (r.kind === 'level') go(r.i + 1 < M.levels.length ? `#/${r.mode}/level/${r.i + 1}` : `#/${r.mode}`);
  else go(`#/${r.mode}/endless/${r.i + 1}`);
}
function hint() {
  if (!play || play.game.won) return;
  if (S.hintLimit && play.game.hints <= 0) return say('No hints left. Restart for 3 more, or turn off the limit in Settings.');
  const t = play.game.hint(S.hintMode);
  if (t == null) return say('Nothing to point at right now.');
  if (S.hintLimit) play.game.hints--;
  play.helped = true; sfx.hint();
  if (S.hintMode === 'fill') { afterMove(); play.lit = !play.game.won; if (!play.game.won) say(t); refresh(); return; }
  play.lit = true; say(t); S.saves[play.key] = { ...play.game.save(), t: Math.round(play.time), h: true, hp: play.hp }; if (play.ms) play.ms.h = true; persist(); refresh();
}
const HINT_NOTE = {
  nudge: 'Lights up the row or number to look at. The rest is up to you.',
  explain: 'Shows the pane or shape that is sure next, and says why.',
  fill: 'Makes the next sure move for you, and says why.',
};
const MODE_NOTE = {
  tap: 'Tap a pane to light it, again to mark it dark, again to clear it.',
  switch: 'Flip a switch between light and dark, then tap. 3 hearts: a wrong pane costs one and is put right.',
};
function settings() {
  const seg = (key, options) => `<div class="seg">${options.map(([v, label]) => `<button class="${S[key] === v ? 'on' : ''}" data-act="set" data-key="${key}" data-val="${v}">${label}</button>`).join('')}</div>`;
  const slider = (key, label) => `<label class="row slide"><span>${label}</span><input type="range" min="0" max="100" step="5" value="${Math.round(S[key] * 100)}" data-vol="${key}" style="--v:${Math.round(S[key] * 100)}%"><output>${S[key] ? Math.round(S[key] * 100) : 'Off'}</output></label>`;
  openModal(`<div class="sheet settings"><h3>Settings</h3>
    <h4>Play</h4>
    <div class="row tall"><span>Stained Glass controls<small>${esc(MODE_NOTE[S.playMode])}</small></span>${seg('playMode', [['tap', 'Tap to cycle'], ['switch', 'Nonogram play']])}</div>
    <div class="row tall"><span>Lock drag to row/column<small>A slide keeps to the row or column it sets off along.</small></span>${seg('lockDrag', [[false, 'Off'], [true, 'On']])}</div>
    <div class="row tall"><span>Half-done glow<small>A number glows when all its light is in, and gets a shadow when all its dark is in.</small></span>${seg('halfGlow', [[false, 'Off'], [true, 'On']])}</div>
    <div class="row tall"><span>Glass while playing<small>Finished windows always show their colours.</small></span>${seg('glassColour', [[true, 'In colour'], [false, 'Plain']])}</div>
    <h4>Sound and feel</h4>
    ${slider('musicVol', 'Music')}${slider('sfxVol', 'Sound effects')}
    <div class="row tall"><span>Haptics</span>${seg('haptics', [['off', 'Off'], ['light', 'Light'], ['medium', 'Medium'], ['strong', 'Strong']])}</div>
    <h4>Hints</h4>
    <div class="row tall"><span>A hint…<small>${esc(HINT_NOTE[S.hintMode])}</small></span>${seg('hintMode', [['nudge', 'Nudges'], ['explain', 'Explains'], ['fill', 'Fills in']])}</div>
    <div class="row"><span>Hints a puzzle</span>${seg('hintLimit', [[true, '3'], [false, 'No limit']])}</div>
    <div class="row tall"><span>Numbers change colour<small>Green when met, red when broken</small></span>${seg('colours', [['off', 'Never'], ['hint', 'With a hint'], ['on', 'Always']])}</div>
    <button class="btn go" data-act="close">Done</button></div>`);
}
// The career ladder: the glazier's ranks, climbed with experience.
function ranks() {
  const me = rankAt(S.xp);
  openModal(`<div class="sheet ranks"><h3>Your glazier’s career</h3><p>${S.xp} experience. Finish windows and spin the kiln to rise.</p>
    <ol class="ladder">${RANKS.map(([xp, name, quip], k) => `<li class="${k < me ? 'past' : k === me ? 'now' : 'next'}">${medal(k)}<div><b>${esc(name)}</b><small>${k <= me ? esc(quip) : `${xp} experience`}</small></div>${k === me ? `<button class="mini" data-act="share" data-kind="rank" data-id="${k}">Share</button>` : ''}</li>`).reverse().join('')}</ol>
    <button class="btn go" data-act="close">Back to work</button></div>`);
  const now = modal.querySelector('.ladder .now'); if (now) now.scrollIntoView({ block: 'center' });
}
// Badges: every one earned, newest first, then the ones still to get and how.
function badges() {
  const got = badgeCount(), fresh = Math.max(0, got - S.badgesSeen);
  S.badgesSeen = got; persist();
  const dot = document.querySelector('.badgebtn .dot'); if (dot) dot.remove();
  const how = h => h.how || (h.building != null ? (glass.chapters[h.building] ? `Restore ${glass.chapters[h.building].name}.` : 'Restore a building not yet in town.') : `Restore every building in ${map.DISTRICTS[h.district].name}.`);
  const mine = HONOURS.filter(h => S.honours[h.id] != null).sort((a, b) => S.honours[b.id] - S.honours[a.id]), rest = HONOURS.filter(h => S.honours[h.id] == null);
  const item = (h, n) => {
    const on = S.honours[h.id] != null;
    return `<li class="${on ? 'past' : 'next'}${on && n < fresh ? ' new' : ''}" data-id="${h.id}">${on ? roundel(h) : '<span class="medal mark"><b>?</b></span>'}<div><b>${esc(h.name)}</b><small>${esc(on ? h.quip : how(h))}</small></div>
      ${on ? `<button class="mini" data-act="share" data-kind="honour" data-id="${h.id}">Share</button>` : ''}</li>`;
  };
  openModal(`<div class="sheet ranks"><h3>Badges</h3><p>${got} of ${HONOURS.length} earned. Badges come with particular jobs: a building restored, a clean run, a lucky kiln, a late night.</p>
    <ol class="ladder honours">${mine.map(item).join('')}${rest.map(item).join('')}</ol>
    <button class="btn go" data-act="close">Back to work</button></div>`);
}

/* ── house calls: unlimited small jobs in people's homes ── */
const WHO = ['Mrs Okafor', 'Mr Petrov', 'Old Tam Brightwater', 'the Castellano twins', 'Miss Hargreaves', 'Dr Banerjee', 'Captain Nakamura', 'Granny Olsen', 'Mr and Mr Whitlock', 'Señora Ybarra', 'young Finn Adeyemi', 'Madame Leclerc',
  'the Reverend Moss', 'Mx Calloway', 'Farmer Dunmore', 'Professor Achterberg', 'the Kowalski family', 'Auntie Mei', 'Mr Haddad', 'Nurse Abernathy', 'Big Ron Tully', 'the Sandhu sisters', 'Ms Fairweather', 'Uncle Bao'];
const STREET = ['Larkspur Lane', 'Candlewick Row', 'Mill Race', 'Pudding Hill', 'Sixpence Street', 'Lantern Walk', 'Thimble Court', 'Gull Steps', 'Honeypot Close', 'Bellrope Alley', 'Quince Yard', 'Tumbledown Terrace', 'Saltbox Road', 'Marigold Mews'];
// Where the window goes, and the kind of design that suits it.
const SPOT = [['a fanlight over the front door', 'rosette'], ['the landing window on the stairs', 'panel'], ['a porthole for the bathroom', 'rosette'], ['the kitchen window over the sink', 'panel'], ['a panel in the front door', 'crest'],
  ['the attic skylight', 'rosette'], ['a nursery window', 'crest'], ['the pantry door', 'panel'], ['a window for the reading nook', 'rosette'], ['the potting shed, of all places', 'crest'], ['a transom over the parlour door', 'panel'], ['the top light of the bay window', 'rosette']];
// What they ask for, and the colours that answer it.
const WISH = [['Something cheerful. The cat sits there in the mornings.', 'yor'], ['Blues, please. I miss the sea.', 'bcs'], ['The neighbours got one. Ours must be better.', 'vyr'], ['Like the one in the chapel, but smaller. Much smaller. It’s a pantry.', 'rby'],
  ['Green, for the garden I never get round to.', 'gld'], ['My late husband loved sunsets. Can you do a sunset?', 'opy'], ['Whatever you think. Surprise me. Not too surprising.', 'cvp'], ['The baby is due in spring. Something soft.', 'psw'],
  ['I want the postman to stop and stare.', 'ryg'], ['Purple. My mother said it was vulgar. Extra purple.', 'vpk'], ['It faces east. Make breakfast worth getting up for.', 'ywo'], ['Honey colours. We keep bees.', 'yon'],
  ['Something to hide the view of next door’s washing.', 'bgw'], ['A proper bit of red. This house has been beige for forty years.', 'row'], ['Cool colours. That room is an oven in July.', 'cbl'], ['The old one was my grandmother’s. Be gentle.', 'trg']];
const THANKS = ['I’ve moved my chair so I can look at it. I shall not be moving it back.', 'The cat has not left the windowsill since. High praise.', 'I cried a bit. Don’t tell the street.', 'Next door have been round three times “to borrow sugar”.',
  'It throws colours right across the floor at four o’clock. We have tea in them.', 'Worth every penny, and I counted every penny.', 'My grandmother would have approved. She approved of very little.', 'The postman stopped. He stared. Job done.',
  'I’ve started getting up earlier just to see it. I blame you.', 'The baby points at it and laughs. So do I.', 'You’ve ruined plain glass for me forever.', 'We had the whole lane round to look. I made them wipe their feet.'];
const TIP = ['a jar of honey', 'six warm scones', 'a knitted scarf', 'a bag of plums', 'half a fruit cake', 'a pot of marmalade', 'a dozen eggs', 'a very firm handshake', 'a loaf still hot', 'a bunch of sweet peas'];
// Everything about house call n. The same n is always the same job.
function jobSpec(n) {
  const R = seeded(hash(`jobcard:${n}`)), at = a => a[Math.floor(R() * a.length)];
  const size = n < 2 ? 0 : R(), N = size < 0.42 ? at([7, 8]) : size < 0.84 ? at([9, 10]) : 12;
  const [spot, style] = at(SPOT), [wish, inks] = at(WISH), who = at(WHO);
  return { n, N, style, inks: inks.split(''), who, address: `${1 + Math.floor(R() * 38)} ${at(STREET)}`, spot, wish, thanks: at(THANKS), tip: at(TIP),
    pay: { 7: 16, 8: 20, 9: 27, 10: 34, 12: 48 }[N], kind: { rosette: 'round design', panel: 'tall panel', crest: 'crest' }[style], pace: N <= 8 ? 'quick job' : N <= 10 ? 'half a day' : 'big job' };
}
// Keep three house calls on offer, each at a home in an open district.
function jobBoard() {
  const homes = map.HOMES.map((h, n) => n).filter(n => districtOpen(map.HOMES[n][2]));
  S.jobs.board = S.jobs.board.filter(j => homes.includes(j.home));
  while (S.jobs.board.length < 3 && homes.length > S.jobs.board.length) {
    const n = S.jobs.next++, R = seeded(hash(`jobhome:${n}`)), free = homes.filter(h => !S.jobs.board.some(j => j.home === h)), fresh = free.filter(h => !S.served[h]), pool = fresh.length ? fresh : free;
    S.jobs.board.push({ n, home: pool[Math.floor(R() * pool.length)] });
  }
  return S.jobs.board;
}
const avatar = j => `<span class="avatar" style="--c:${glass.PAL[j.inks[0]]};--d:${glass.PAL[j.inks[1]]}">${esc(j.who.replace(/^(the|Mrs|Mr|Miss|Ms|Mx|Dr|Old|young|Big|Captain|Granny|Madame|Señora|Professor|Farmer|Nurse|Auntie|Uncle) /i, '').replace(/^(and Mr|Reverend) /, '')[0])}</span>`;
function jobCard(n) {
  const j = jobSpec(n), started = S.saves[`glass:endless:${n}`];
  openModal(`<div class="sheet jobsheet"><div class="letter"><div class="from">${avatar(j)}<div><b>${esc(j.who)}</b><small>${esc(j.address)}</small></div></div>
    <p class="want">Wanted: <b>${esc(j.spot)}</b>.</p><p class="quote">“${esc(j.wish)}”</p>
    <div class="chips"><span>${j.N} × ${j.N}</span><span>${j.kind}</span><span>${j.pace}</span><span class="pay">+${j.pay} exp</span></div>
    <div class="swatch">${j.inks.map(c => `<i style="background:${glass.PAL[c]}"></i>`).join('')}</div></div>
    <button class="btn green" data-go="#/glass/endless/${n}">${started ? 'Carry on with it' : 'Take the job'}</button><button class="btn" data-act="jobs" style="margin-top:10px">Other house calls</button></div>`);
}
function jobList() {
  const board = jobBoard();
  openModal(`<div class="sheet jobsheet"><h3>House calls</h3><p>${S.calls ? `${S.calls} ${S.calls === 1 ? 'home has' : 'homes have'} your glass in. ` : ''}Small jobs for people in town, as many as you like. A new letter arrives whenever you finish one.</p>
    ${board.map(b => { const j = jobSpec(b.n); return `<button class="jobrow" data-act="job" data-n="${b.n}">${avatar(j)}<span><b>${esc(j.who)}</b><small>${esc(j.spot)}</small></span><em>${j.N}×${j.N}<small>+${j.pay}</small></em></button>`; }).join('')}
    <button class="btn" data-act="close" style="margin-top:6px">Back to the town</button></div>`);
}

/* ── the town map: home ── */
let townMap = null, lastWas = '';
function mapScreen() {
  const L = glass.levels, rk = rankInfo(), board = jobBoard();
  if (S.bld == null || !glass.chapters[S.bld] || !bldOpen(S.bld)) S.bld = bldNow();
  document.body.className = 'in-town on-map';
  root.innerHTML = `<main class="town map">
    <header class="hudbar">
      <button class="round" data-act="settings" aria-label="Settings">${ICON.gear}</button>
      <button class="round badgebtn" data-act="badges" aria-label="Badges">${ICON.badge}${badgeCount() > S.badgesSeen ? '<i class="dot"></i>' : ''}</button>
      <button class="rankchip" data-act="ranks">${medal(rk.k)}<span><b>${esc(calledNow())}</b><i class="xpbar"><i style="width:${(rk.frac * 100).toFixed(1)}%"></i></i></span></button>
      <button class="round" data-act="help" data-mode="glass" aria-label="How to play">?</button>
    </header>
    <div class="mapstage" id="mapstage"><p class="townhint maphint" id="townhint"></p></div>
    <footer class="dock">
      <div class="tally"><b>${solvedCount('glass')}</b> / ${L.length} windows <span class="gold">★ ${stars('glass')}</span> <span class="calls">🏠 ${S.calls}</span></div>
      <div class="dock-row"><button class="btn" data-act="jobs">House calls<small>${board.length} ${board.length === 1 ? 'letter' : 'letters'} waiting</small></button><button class="btn" data-go="#/overlap">Overlap<small>side game</small></button></div>
    </footer>
  </main>`;
  const hint = t => { const el = document.getElementById('townhint'); if (el) { el.textContent = t; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); } };
  townMap = map.create(document.getElementById('mapstage'), {
    levels: k => { const c = glass.chapters[k]; if (!c) return []; const out = []; for (let i = c.from; i < c.to; i++) out.push({ i, mosaic: L[i].mosaic }); return out; },
    solved: i => isSolved('glass', i), glass: k => glass.chapters[k].glass, jobs: board, served: S.served, focus: S.bld, arrive: lastWas === 'inside',
    seen: S.seenOpen, onReveal(n) { S.seenOpen[n] = true; persist(); sfx.shatter(); setTimeout(sfx.fanfare, 300); hint(`${map.DISTRICTS[n].name} is open! New buildings to fix.`); },
    onPick(w) {
      audio(); startMusic();
      if (w.type === 'building') { sfx.tick(); go(`#/b/${w.k}`); }
      else if (w.type === 'job') { sfx.tick(); jobCard(w.n); }
      else if (w.type === 'home') { sfx.off(true); hint(w.served ? 'Your glass is in that window already. They wave.' : 'Nobody here has written. Look for a letter over a door.'); }
      else if (w.type === 'locked') { sfx.off(true); const d = map.DISTRICTS[w.d], p = map.DISTRICTS[w.d - 1]; hint(districtOpen(w.d - 1) ? `${d.name} opens when every building in ${p.name} is restored.` : `${d.name} is a long way off yet.`); }
    },
  });
  lastWas = 'map';
  hint(solvedCount('glass') ? 'Tap a building to work on it. Drag to look around.' : 'Tap the Gingerbread House to start. Drag to look around.');
  window.scrollTo(0, 0);
}

/* ── pop-ups ── */
// `stay`: a pop-up that has to be answered (tapping outside does not close it).
function openModal(html, stay = false) { modal.innerHTML = html; modal.hidden = false; modal.className = stay ? 'stay' : ''; }
function closeModal() { cancelAnimationFrame(demoRaf); modal.hidden = true; modal.innerHTML = ''; modal.className = ''; }
function help(m) {
  const M = MODES[m], extra = m === 'glass' && hearts() ? ['Nonogram play is on: flip the switch to light or dark, then tap or slide over panes. A wrong pane costs a heart and is put right.'] : [];
  openModal(`<div class="sheet"><h3>${esc(M.title)}</h3>
    ${M.demos ? '<canvas id="demo"></canvas><p class="cap" id="cap"></p>' : ''}
    <ol class="${M.demos ? 'fine' : ''}">${[...M.howto, ...extra].map(t => `<li>${esc(t)}</li>`).join('')}</ol><button class="btn go" data-act="close">Got it</button></div>`);
  if (M.demos) runDemo(M, document.getElementById('demo'), document.getElementById('cap'));
}
function runDemo(M, cv, cap) {
  const quiet = { on() {}, off() {}, win() {} }, dpr = Math.min(window.devicePixelRatio || 1, 3);
  let n = -1, g, view, at = null, to = null, move = 0, wait = 0, taps = 0, press = 1, hold = 0, last = 0, t = 0;
  const ctx = cv.getContext('2d');
  const next = () => {
    n = (n + 1) % M.demos.length; const d = M.demos[n];
    g = new M.Game(d.puzzle, null, quiet); g.fx.confetti = () => {};
    view = d.view || { y: 0, h: M.sizeOf(d.puzzle).h };
    cv.width = M.W * dpr; cv.height = view.h * dpr; cv.style.aspectRatio = `${M.W} / ${view.h}`;
    cap.textContent = d.caption; to = null; hold = 0; wait = 0.5;
    if (!at) at = { x: M.W / 2, y: view.y + view.h + 30 };
  };
  next();
  demoRaf = requestAnimationFrame(function loop(now) {
    const dt = Math.min(0.033, (now - last) / 1000 || 0); last = now; t += dt; press = Math.min(1, press + dt * 2.4);
    if (wait > 0) wait -= dt;
    else if (!to) {
      const a = g.autoStep();
      if (a) { to = a; taps = a.taps; move = 0; to.from = { ...at }; }
      else if ((hold += dt) > 1.5) next();
    } else if (move < 1) {
      move = Math.min(1, move + dt / 0.55); const e = 1 - Math.pow(1 - move, 3);
      at = { x: to.from.x + (to.x - to.from.x) * e, y: to.from.y + (to.y - to.from.y) * e };
      if (move >= 1) wait = 0.25;
    } else { g.tap(to.x, to.y); press = 0; taps--; wait = 0.55; if (taps <= 0) to = null; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, -view.y * dpr);
    g.frame(ctx, dt);
    finger(ctx, at.x, at.y, t, 1, press);
    demoRaf = requestAnimationFrame(loop);
  });
}

/* ── one listener for every button ── */
document.addEventListener('click', e => {
  if (e.target === modal && !modal.className) return closeModal();
  const b = e.target.closest('[data-go], [data-act]'); if (!b) return;
  audio(); startMusic();
  if (b.dataset.go) { sfx.tick(); return go(b.dataset.go); }
  const a = b.dataset.act;
  if (a === 'settings') settings();
  else if (a === 'ranks') { sfx.tick(); ranks(); }
  else if (a === 'badges') { sfx.tick(); badges(); }
  else if (a === 'jobs') { sfx.tick(); if (play) go('#/'); jobList(); }
  else if (a === 'job') { sfx.tick(); jobCard(+b.dataset.n); }
  else if (a === 'share') { sfx.tick(); share(b.dataset.kind, b.dataset.id); }
  else if (a === 'boarded') { sfx.off(true); const t = document.getElementById('townhint'); if (t) t.textContent = 'Boarded up for now. Fix the cracked windows and these open.'; }
  else if (a === 'set') {
    const v = b.dataset.val === 'true' ? true : b.dataset.val === 'false' ? false : b.dataset.val;
    const wasMode = S.playMode;
    S[b.dataset.key] = v; persist();
    if (b.dataset.key === 'haptics') buzz(12); else sfx.tick();
    const sc = modal.querySelector('.sheet').scrollTop; settings(); modal.querySelector('.sheet').scrollTop = sc; refresh();
    // A change of controls mid-puzzle reopens the puzzle with the new ones when Settings closes.
    if (b.dataset.key === 'playMode' && play && wasMode !== v && play.r.mode === 'glass') play.reload = true;
  }
  else if (a === 'restart') openModal('<div class="sheet"><h3>Restart this puzzle?</h3><p>You start from scratch, with 3 fresh hints, full hearts and the clock back at zero.</p><button class="btn go" data-act="restart-yes">Restart</button><button class="btn" data-act="close" style="margin-top:10px">Keep going</button></div>');
  else if (a === 'restart-yes') {
    closeModal();
    if (play) { play.game.restart(); play.lit = false; play.hp = 3; if (play.ms) play.ms.hp = 3; if (!play.ms) { play.time = 0; play.helped = false; } sfx.tick(); say(''); afterMove(); }
  }
  else if (a === 'life') { closeModal(); if (play) { play.revived = true; play.hp = 1; if (play.ms) play.ms.hp = 1; say('One more heart. Steady hands.'); afterMove(); } }
  else if (a === 'tool') { setTool(play && play.game.tool === 1 ? 2 : 1); sfx.tick(); buzz(6); }
  else if (a === 'help') help(b.dataset.mode);
  else if (a === 'close') { const reload = play && play.reload; closeModal(); if (reload) route(); else if (play) refresh(); }
  else if (a === 'hint') hint();
  else if (a === 'spin') spin();
  else if (a === 'next') next();
  else if (a === 'next-piece') route();
  else if (a === 'tomap') go(play && play.r.mode === 'overlap' ? '#/overlap' : '#/');
  else if (a === 'promo-ok') { const p = b.closest('.promo'); if (p) { if (p.classList.contains('levelup')) showRank(S.xp, S.xp); p.remove(); } showNews(); }
  else if (play && a === 'undo') { if (play.game.undo()) { play.lit = false; sfx.tick(); say(play.game.focus >= 0 ? play.game.lineInfo() : ''); afterMove(); } }
});
// Volume sliders: music follows the finger; sound effects play a tick at the new level when let go.
document.addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.vol; if (!k) return;
  const v = +e.target.value / 100; S[k] = v; e.target.style.setProperty('--v', `${e.target.value}%`);
  e.target.nextElementSibling.textContent = v ? e.target.value : 'Off';
  if (k === 'musicVol') { audio(); setMusic(v); }
});
document.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.vol; if (!k) return; persist(); if (k === 'sfxVol') sfx.tick(); });

/* ── no double-tap zoom ──
   Safari can still zoom on a fast second tap even with touch-action set. A touch that starts soon after a tap, close
   to where that tap was, is cancelled outright, which is what stops the zoom. Cancelling a touch also cancels its click,
   so the click is sent by hand. The game board listens for pointerdown and is unaffected. */
(function () {
  let lastEnd = 0, lastTap = false, lx = 0, ly = 0, sx = 0, sy = 0, held = false;
  document.addEventListener('touchstart', e => {
    if (e.touches.length > 1) { if (e.cancelable) e.preventDefault(); return; }
    sx = e.touches[0].clientX; sy = e.touches[0].clientY;
    if (e.target.type === 'range') { held = false; lastTap = false; return; }
    held = lastTap && Date.now() - lastEnd < 600 && Math.hypot(sx - lx, sy - ly) < 90 && e.cancelable;
    if (held) e.preventDefault();
  }, { passive: false, capture: true });
  document.addEventListener('touchend', e => {
    const t = e.changedTouches[0], tap = !!t && Math.hypot(t.clientX - sx, t.clientY - sy) < 12;
    lastEnd = Date.now(); lastTap = tap; lx = sx; ly = sy;
    if (!held) return; held = false;
    if (e.cancelable) e.preventDefault();
    if (tap && e.target.click) e.target.click();
  }, { passive: false, capture: true });
  ['gesturestart', 'gesturechange', 'gestureend', 'dblclick'].forEach(n => document.addEventListener(n, e => e.preventDefault(), { passive: false, capture: true }));
})();

// The map sets its own scroll; the browser's memory of it would fight that.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.addEventListener('hashchange', route);
if (!Array.isArray(S.seenOpen)) S.seenOpen = map.DISTRICTS.map((d, n) => districtOpen(n));
backfill(); if (S.badgesSeen == null) S.badgesSeen = badgeCount(); jobBoard(); persist();
route();

// Handy when testing from the browser console.
window.lightbox = { get state() { return S; }, get play() { return play; }, get town() { return town3d; }, get map() { return townMap; }, grant, share, jobSpec, reset() { S = fresh(); S.seenOpen = map.DISTRICTS.map((d, n) => n === 0); persist(); go('#/'); } };
