// STAINED GLASS
// A window cut into panes. Each row and column number is how many squares in that line are lit. A pane is lit or dark as a whole.
// Windows are cut so they can always be finished one line at a time: some row or column settles a pane outright, with no guessing.
import { rr, Fx, pick, shuffle, finger, bubble } from './util.js';
import LEVELS from './glass-levels.js';

export const id = 'glass';
export const title = 'Stained Glass';
export const blurb = 'Light the right panes to reveal the window.';
export const endlessName = 'House calls', endlessOne = 'House call';
export const howto = [
  'Each number is how many squares in that row or column are lit.',
  'Tap a pane to light all of it. Tap again to cross it out as dark. Tap once more to clear it.',
  'Hold a pane to cross it out straight away. Slide your finger on to do the same to more panes.',
  'If a pane has more squares in a line than the line still needs, it must be dark.',
  'Tap a number to see how far along its line is.',
];
export const W = 360;
const GUT = 30;
export const PAL = { r: '#ff5d5d', p: '#ffb3c1', y: '#ffc53d', o: '#ff8a3d', w: '#fff7ea', t: '#e8c08a', n: '#a8683a', b: '#4d8dff', m: '#7a4a22', g: '#35c27a', v: '#a26bf5', c: '#5fd4d0', k: '#3b3f6b',
  s: '#9ad6ff', l: '#a5e06e', e: '#aab3c2', d: '#1f8f5f' };

// One campaign, in chapters. Each level carries how hard it is (`d`, from tools/cut-glass.mjs's rating) and its place in
// the training plan (`tag`: 'push', 'peak', 'easy' or 'steady'). A mosaic is one big picture made of tiles x tiles
// grids, each its own puzzle, played row by row.
export const CHAPTERS = [
  { name: 'The Gingerbread House', sky: ['#ffe1ec', '#c9e8ff'], glass: ['#ff5d5d', '#ffc53d', '#35c27a'] },
  { name: 'The Village Chapel', sky: ['#fff1c9', '#ffd3a8'], glass: ['#ff8a3d', '#ffc53d', '#ff5d5d'] },
  { name: 'The Old Schoolhouse', sky: ['#d7f1ff', '#9fd6ff'], glass: ['#ffc53d', '#35c27a', '#4d8dff'] },
  { name: 'The Lighthouse', sky: ['#bfe9f2', '#7cc6dd'], glass: ['#5fd4d0', '#4d8dff', '#fff7ea'] },
  { name: 'The Sandstone Mosque', sky: ['#ffd9a8', '#ff9f7a'], glass: ['#5fd4d0', '#ffc53d', '#4d8dff'] },
  { name: 'Skyharbour Airport', sky: ['#dbe9ff', '#a9c8ff'], glass: ['#4d8dff', '#9ad6ff', '#fff7ea'] },
  { name: 'The Town Hall Clock', sky: ['#efe2ff', '#c2a8ff'], glass: ['#a26bf5', '#ffb3c1', '#ffc53d'] },
  { name: 'The Great Cathedral', sky: ['#3a2f6b', '#141029'], glass: ['#ffc53d', '#a26bf5', '#4d8dff'] },
  { name: 'The Corner Bakery', sky: ['#fff0d9', '#ffc9a8'], glass: ['#ff8a3d', '#ffc53d', '#ffb3c1'] },
  { name: 'The Windmill', sky: ['#e3f6d5', '#a9dcf5'], glass: ['#35c27a', '#ffc53d', '#ff5d5d'] },
  { name: 'Grand Station', sky: ['#f3e3cf', '#c9b8a8'], glass: ['#ff5d5d', '#4d8dff', '#ffc53d'] },
  { name: 'The Observatory', sky: ['#2b2a5e', '#0d0b24'], glass: ['#9ad6ff', '#a26bf5', '#fff7ea'] },
  { name: 'The Playhouse Theatre', sky: ['#ffd6e6', '#d9a8ff'], glass: ['#ff5d5d', '#ffc53d', '#a26bf5'] },
  { name: 'The Crystal Conservatory', sky: ['#dcfff3', '#a8e6d0'], glass: ['#35c27a', '#5fd4d0', '#ffb3c1'] },
];
export const levels = LEVELS.map(l => ({ id: l.id, name: l.label, n: l.T || l.pic.length, ch: l.ch || 0, d: l.d || 0, tag: l.tag || 'steady', mosaic: l.tiles || 0 }));
export const chapters = CHAPTERS.map((c, k) => {
  const idx = levels.map((l, i) => (l.ch === k ? i : -1)).filter(i => i >= 0);
  return { ...c, from: idx.length ? idx[0] : 0, to: idx.length ? idx[idx.length - 1] + 1 : 0 };
}).filter(c => c.to > c.from);

// Each line: the panes that cross it, how many squares each has in it, and how many squares must be lit.
export function lines(N, pane, sol) {
  const out = [];
  for (let k = 0; k < 2 * N; k++) {
    const m = new Map(); let target = 0;
    for (let j = 0; j < N; j++) { const i = k < N ? k * N + j : j * N + (k - N); m.set(pane[i], (m.get(pane[i]) || 0) + 1); if (sol[pane[i]]) target++; }
    out.push({ panes: [...m.keys()], cnt: [...m.values()], target });
  }
  return out;
}
// Every pane that some line settles on its own, with the reason. st: 0 undecided, 1 lit, 2 dark. The reasons, easiest first:
//   zero   the line already has all its lit squares, so the rest of it is dark
//   all    the line needs every square that is still undecided
//   big    the pane has more squares in the line than the line still needs, so it is dark
//   short  without the pane the line cannot reach its number, so it is lit
//   sum    the pane is in every way of making the number, or in none of them
const RANK = { zero: 0, all: 0, big: 1, short: 2, sum: 3 };
export function settle(L, st) {
  const out = [];
  for (let k = 0; k < L.length; k++) {
    const ln = L[k]; let need = ln.target, total = 0; const u = [];
    ln.panes.forEach((p, j) => { if (st[p] === 1) need -= ln.cnt[j]; else if (!st[p]) { u.push(j); total += ln.cnt[j]; } });
    if (!u.length || need < 0 || need > total) continue;
    const add = (j, v, why) => out.push({ p: ln.panes[j], v, k, why, rank: RANK[why], need, cnt: ln.cnt[j] });
    if (need === 0) { u.forEach(j => add(j, 2, 'zero')); continue; }
    if (need === total) { u.forEach(j => add(j, 1, 'all')); continue; }
    // Which totals the panes before and after each one can make, as bit sets.
    const pre = [1], suf = new Array(u.length + 1); suf[u.length] = 1;
    u.forEach((j, i) => pre.push(pre[i] | pre[i] << ln.cnt[j]));
    for (let i = u.length - 1; i >= 0; i--) suf[i] = suf[i + 1] | suf[i + 1] << ln.cnt[u[i]];
    u.forEach((j, i) => {
      const c = ln.cnt[j]; let rest = 0;
      for (let a = 0; a <= need; a++) if (pre[i] >> a & 1) rest |= suf[i + 1] << a;
      const lit = c <= need && (rest >> (need - c) & 1) === 1, dark = (rest >> need & 1) === 1;
      if (lit === dark) return;
      if (dark) add(j, 2, c > need ? 'big' : 'sum'); else add(j, 1, total - c < need ? 'short' : 'sum');
    });
  }
  return out;
}
// One sure step, the easiest there is, or null.
export function deduce(L, st) {
  let best = null;
  for (const d of settle(L, st)) if (!best || d.rank < best.rank) best = d;
  return best;
}
// Plays a window through the way a person would, always taking the easiest steps on offer. `ok` says whether that
// finishes it. `think` and `deep` count the rounds where nothing easier than a 'short' or a 'sum' step was there.
export function rate(L, n) {
  const st = new Array(n).fill(0); let rounds = 0, think = 0, deep = 0, narrow = 0;
  for (;;) {
    const all = settle(L, st); if (!all.length) break;
    const r = Math.min(...all.map(d => d.rank)), now = all.filter(d => d.rank === r);
    now.forEach(d => { st[d.p] = d.v; });
    rounds++; if (r === 2) think++; if (r === 3) deep++; if (new Set(now.map(d => d.k)).size === 1) narrow++;
  }
  return { ok: st.every(v => v), rounds, think, deep, narrow, score: think + deep * 3 + narrow };
}
// Cut a picture into panes at random: each pane grows through neighbouring squares of the same colour.
export function cut(pic, maxSize, R) {
  const N = pic.length, pane = new Array(N * N).fill(-1); let n = 0;
  for (const s of shuffle([...pane.keys()], R)) {
    if (pane[s] >= 0) continue;
    const want = 1 + pick(R, maxSize), cells = [s]; pane[s] = n;
    while (cells.length < want) {
      const f = [];
      for (const c of cells) { const r = (c / N) | 0, q = c % N; for (const [dr, dq] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const r2 = r + dr, q2 = q + dq; if (r2 < 0 || q2 < 0 || r2 >= N || q2 >= N) continue; const j = r2 * N + q2; if (pane[j] < 0 && pic[r2][q2] === pic[r][q]) f.push(j); } }
      if (!f.length) break; const j = f[pick(R, f.length)]; pane[j] = n; cells.push(j);
    }
    n++;
  }
  return { pane, n };
}
// One random cut with its rating, or null if it cannot be finished line by line.
export function tryCut(pic, maxSize, R = Math.random) {
  const N = pic.length, flat = pic.join(''), { pane, n } = cut(pic, maxSize, R), sol = new Array(n).fill(false);
  pane.forEach((p, i) => { if (flat[i] !== '.') sol[p] = true; });
  const rating = rate(lines(N, pane, sol), n);
  return rating.ok ? { pane, n, rating } : null;
}
// Try many cuts and keep one that can be finished line by line: the chunkiest, or with `hard` the one that takes the
// most thought. Null if none can.
export function bestCut(pic, tries, R = Math.random, hard = false) {
  const N = pic.length; let best = null;
  for (let t = 0; t < tries; t++) {
    const c = tryCut(pic, hard ? 3 + pick(R, 3) : N > 8 ? 6 : 5, R); if (!c) continue;
    if (!best || (hard ? c.rating.score > best.rating.score || (c.rating.score === best.rating.score && c.n < best.n) : c.n < best.n)) best = c;
  }
  return best && best.pane;
}
function build(pic, pane, label) {
  const N = pic.length, flat = pic.join(''), count = Math.max(...pane) + 1, sol = new Array(count).fill(false), col = new Array(count);
  const inks = [...new Set(flat.replace(/\./g, '').split(''))];
  pane.forEach((p, i) => { if (flat[i] !== '.') { sol[p] = true; col[p] = PAL[flat[i]]; } });
  // Panes that belong dark still get a colour, so lighting one by mistake does not give itself away.
  for (let p = 0; p < count; p++) if (!col[p]) col[p] = PAL[inks[(p * 7 + N) % inks.length]];
  // sig marks this particular cut, so progress saved on an older cut of the same picture is not laid over this one.
  return { N, pane, sol, col, flat, lines: lines(N, pane, sol), name: label, sig: pane.reduce((h, v) => (h * 31 + v) >>> 0, N) };
}
// A mosaic's tile t: rows and columns T*(t / tiles) on, T long.
const tilePic = (l, t) => { const r = Math.floor(t / l.tiles) * l.T, c = (t % l.tiles) * l.T; return l.pic.slice(r, r + l.T).map(row => row.slice(c, c + l.T)); };
// The whole of a mosaic as one window, for its picture: each tile's panes kept apart.
function whole(l) {
  const N = l.pic.length, pane = new Array(N * N); let base = 0;
  l.parts.forEach((pp, t) => {
    const r0 = Math.floor(t / l.tiles) * l.T, c0 = (t % l.tiles) * l.T;
    pp.forEach((v, j) => { pane[(r0 + Math.floor(j / l.T)) * N + c0 + j % l.T] = base + v; });
    base += Math.max(...pp) + 1;
  });
  return build(l.pic, pane, l.label);
}
export const art = i => (LEVELS[i].tiles ? whole(LEVELS[i]) : makeLevel(i));
export function makeLevel(i, part = 0) {
  const l = LEVELS[i];
  if (!l.tiles) return build(l.pic, l.panes, l.label);
  const p = build(tilePic(l, part), l.parts[part], l.label); p.part = part; p.tiles = l.tiles; return p;
}

// Masks: endless symmetrical faces. Half a grid is filled at random, denser toward the middle, then mirrored,
// with a band of a second colour and a pair of eyes. They grow, and take more thought, as the count goes up.
export function makeEndless(R, size = 0) {
  const N = size < 2 ? 7 : size < 5 ? 8 : size < 10 ? 9 : size < 18 ? 10 : 12, half = Math.ceil(N / 2);
  for (let t = 0; t < 400; t++) {
    const inks = shuffle(['r', 'o', 'y', 'b', 'v', 'g', 'c', 'p'], R), g = Array.from({ length: N }, () => new Array(N).fill('.'));
    for (let r = 0; r < N; r++) for (let c = 0; c < half; c++) {
      const dx = (half - 1 - c) / half, dy = Math.abs(r - (N - 1) / 2) / (N / 2);
      if (R() < 0.98 - 0.6 * dx - 0.4 * dy * dy) g[r][c] = inks[0];
    }
    for (let r = 0; r < N; r++) for (let c = 0; c < half; c++) {
      if (g[r][c] === '.') continue;
      const near = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([a, b]) => a >= 0 && a < N && b >= 0 && g[a][Math.min(b, N - 1 - b)] !== '.').length;
      if (!near) g[r][c] = '.';
    }
    const band = 1 + pick(R, N - 2), thick = 1 + pick(R, 2);
    for (let r = band; r < Math.min(N, band + thick); r++) for (let c = 0; c < half; c++) if (g[r][c] !== '.' && R() < 0.85) g[r][c] = inks[1];
    const er = 1 + pick(R, Math.max(1, half - 2)), ec = pick(R, half - 1);
    if (g[er][ec] === '.') continue;
    g[er][ec] = R() < 0.5 ? 'w' : 'k';
    if (R() < 0.5 && g[er + 1] && g[er + 1][ec] !== '.') g[er + 1][ec] = inks[2];
    for (let r = 0; r < N; r++) for (let c = 0; c < half; c++) g[r][N - 1 - c] = g[r][c];
    const pic = g.map(row => row.join('')), lit = pic.join('').replace(/\./g, '').length / (N * N);
    if (lit < 0.42 || lit > 0.74) continue;
    const pane = bestCut(pic, 40, R, size >= 2); if (!pane) continue;
    return build(pic, pane, null);
  }
  return makeLevel(0);
}

// House calls: windows for people's homes. Three kinds of pattern, all made the same way every time for the same job:
//   'rosette'  a round design, the same in all four corners
//   'panel'    a tall design, the same left and right, with a band of a second colour
//   'crest'    a panel with a pair of eyes: a mask, an owl, a family crest
// `inks` are the colours the client asked for. Returns a puzzle, or the first level if nothing could be cut.
export function makeJob(R, { N = 8, style = 'rosette', inks = ['r', 'y', 'b'], hard = false } = {}) {
  const half = Math.ceil(N / 2);
  for (let t = 0; t < 400; t++) {
    const g = Array.from({ length: N }, () => new Array(N).fill('.'));
    if (style === 'rosette') {
      const metric = pick(R, 4), wide = [1, 1, 1.5, 2][pick(R, 4)], both = R() < 0.6, spokes = R() < 0.35, flip = R() < 0.5;
      const rings = Array.from({ length: N }, (_, k) => (k % 2 === (flip ? 1 : 0) ? R() < 0.9 : R() < 0.25));
      const q = Array.from({ length: half }, () => new Array(half).fill('.'));
      for (let r = 0; r < half; r++) for (let c = 0; c < half; c++) {
        if (both && c > r) continue;
        const dr = half - 1 - r, dc = half - 1 - c;
        const d = metric === 0 ? Math.max(dr, dc) : metric === 1 ? dr + dc : metric === 2 ? Math.hypot(dr, dc) : Math.max(dr, dc) + Math.min(dr, dc) * 0.5;
        const k = Math.floor(d / wide);
        let on = rings[k];
        if (spokes && (dr === 0 || dc === 0 || dr === dc)) on = !on;
        if (R() < 0.07) on = !on;
        if (on) q[r][c] = inks[k % inks.length];
      }
      if (both) for (let r = 0; r < half; r++) for (let c = r + 1; c < half; c++) q[r][c] = q[c][r];
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) g[r][c] = q[Math.min(r, N - 1 - r)][Math.min(c, N - 1 - c)];
    } else {
      for (let r = 0; r < N; r++) for (let c = 0; c < half; c++) {
        const dx = (half - 1 - c) / half, dy = Math.abs(r - (N - 1) / 2) / (N / 2);
        if (R() < 0.98 - 0.6 * dx - 0.4 * dy * dy) g[r][c] = inks[0];
      }
      for (let r = 0; r < N; r++) for (let c = 0; c < half; c++) {
        if (g[r][c] === '.') continue;
        const near = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([a, b]) => a >= 0 && a < N && b >= 0 && g[a][Math.min(b, N - 1 - b)] !== '.').length;
        if (!near) g[r][c] = '.';
      }
      const band = 1 + pick(R, N - 2), thick = 1 + pick(R, 2);
      for (let r = band; r < Math.min(N, band + thick); r++) for (let c = 0; c < half; c++) if (g[r][c] !== '.' && R() < 0.85) g[r][c] = inks[1 % inks.length];
      if (style === 'crest') {
        const er = 1 + pick(R, Math.max(1, half - 2)), ec = pick(R, half - 1);
        if (g[er][ec] === '.') continue;
        g[er][ec] = R() < 0.5 ? 'w' : 'k';
        if (R() < 0.5 && g[er + 1] && g[er + 1][ec] !== '.') g[er + 1][ec] = inks[2 % inks.length];
      } else if (R() < 0.6) {
        // A panel gets a border of the third colour down its sides, broken here and there.
        for (let r = 0; r < N; r++) if (R() < 0.8) g[r][0] = inks[2 % inks.length];
      }
      for (let r = 0; r < N; r++) for (let c = 0; c < half; c++) g[r][N - 1 - c] = g[r][c];
    }
    const pic = g.map(row => row.join('')), lit = pic.join('').replace(/\./g, '').length / (N * N);
    if (lit < 0.4 || lit > 0.72) continue;
    if (pic.filter(row => !row.includes('.')).length > 1) continue;
    const pane = bestCut(pic, 40, R, hard); if (!pane) continue;
    return build(pic, pane, null);
  }
  return makeLevel(0);
}

export const sizeOf = () => ({ w: W, h: W });

// A small still of the puzzle: the finished window, or just its lead lines if it has not been solved yet.
// For a mosaic, `solved` can be a list saying which tiles are done: those show their glass, the rest their lead.
export function thumb(ctx, p, size, solved, tiles = 0) {
  const N = p.N, pad = Math.round(size * 0.08), c = (size - pad * 2) / N, T = tiles ? N / tiles : N;
  const isDone = i => (Array.isArray(solved) ? !!solved[Math.floor(((i / N) | 0) / T) * tiles + Math.floor((i % N) / T)] : solved);
  ctx.save(); ctx.fillStyle = '#514a63'; ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < N * N; i++) {
    const x = pad + (i % N) * c, y = pad + ((i / N) | 0) * c;
    ctx.fillStyle = isDone(i) ? (p.sol[p.pane[i]] ? p.col[p.pane[i]] : '#514a63') : '#d3dae1'; ctx.fillRect(x, y, c + 0.6, c + 0.6);
  }
  if (solved !== true) {
    ctx.strokeStyle = '#2b2535'; ctx.lineWidth = Math.max(1.5, size / 60); ctx.lineCap = 'round'; ctx.beginPath();
    for (let i = 0; i < N * N; i++) {
      if (isDone(i)) continue;
      const q = i % N, r = (i / N) | 0, x = pad + q * c, y = pad + r * c;
      if (q < N - 1 && p.pane[i] !== p.pane[i + 1]) { ctx.moveTo(x + c, y); ctx.lineTo(x + c, y + c); }
      if (r < N - 1 && p.pane[i] !== p.pane[i + N]) { ctx.moveTo(x, y + c); ctx.lineTo(x + c, y + c); }
    }
    ctx.stroke();
  }
  // A mosaic's tiles are framed in heavier lead.
  if (tiles) {
    ctx.strokeStyle = '#2b2535'; ctx.lineWidth = Math.max(2, size / 70); ctx.beginPath();
    for (let k = 1; k < tiles; k++) { const at = pad + k * T * c; ctx.moveTo(at, pad); ctx.lineTo(at, size - pad); ctx.moveTo(pad, at); ctx.lineTo(size - pad, at); }
    ctx.stroke();
  }
  ctx.restore();
}

// The reason behind a sure step, in plain words. `it` names the pane: "this pane", "the flashing pane".
function explain(p, d, it) {
  const ln = p.lines[d.k], line = d.k < p.N ? 'row' : 'column';
  if (d.why === 'zero') return ln.target ? `This ${line} already has all ${ln.target} of its lit squares, so ${it} is dark.` : `This ${line} is a 0: nothing in it is lit, so ${it} is dark.`;
  if (d.why === 'all') return ln.target === p.N ? `${ln.target} is the whole ${line}: every pane in it is lit, so ${it} is lit.` : `This ${line} needs every square still undecided, so ${it} is lit.`;
  if (d.why === 'big') return `This ${line} needs ${d.need} more, and ${it} has ${d.cnt} squares in it. Too many, so it is dark.`;
  if (d.why === 'short') return `Without ${it}, this ${line} cannot reach ${ln.target}. So it is lit.`;
  return d.v === 1 ? `Every way to make ${ln.target} in this ${line} uses ${it}. So it is lit.` : `No way to make ${ln.target} in this ${line} uses ${it}. So it is dark.`;
}

// How to split a line of N into groups for the tick marks, or 0 for none.
function groupOf(N) {
  if (N > 5 && N % 5 === 0) return 5;
  if (N > 7 && N % 4 === 0) return 4;
  if (N > 4 && N % 3 === 0) return 3;
  return 0;
}

export class Game {
  constructor(p, saved, sfx) {
    this.p = p; this.sfx = sfx;
    const n = p.sol.length;
    this.H = W; this.cell = (W - GUT - 6) / p.N;
    const mine = saved && saved.st && saved.st.length === n && saved.sig === p.sig;
    this.st = mine ? saved.st.slice() : new Array(n).fill(0);
    this.hist = []; this.pop = new Array(n).fill(0);
    this.won = false; this.wonT = 0; this.hintK = -1; this.hintP = -1; this.flash = -1; this.flashT = 0; this.t = 0; this.fx = new Fx();
    // colours: whether numbers turn green and red as lines are met or broken. hints: how many are left for this puzzle.
    this.colours = true; this.hints = mine && saved.hints >= 0 ? saved.hints : 3; this.coach = false;
    // stroke: the finger's current press and slide. touch: the square under the finger. focus: a line picked by its number.
    this.stroke = null; this.touch = -1; this.focus = -1; this.info = null;
    // Nonogram play: `switchMode` on means a tap puts down whatever the switch is on (`tool`: 1 lit, 2 dark) and a wrong
    // one is put right at once and reported through `onMistake`. `plain` shows lit glass in one plain colour until the
    // window is finished.
    this.switchMode = false; this.lockLine = false; this.halfGlow = false; this.tool = 1; this.onMistake = null; this.plain = false; this.miss = -1; this.missT = 0;
  }
  // Nonogram play: put `v` on pane q. A wrong one is corrected and counted. Returns false on a mistake.
  place(q, v) {
    if (v === 1 === this.p.sol[q]) { this.set(q, v); this.check(); return true; }
    this.st[q] = this.p.sol[q] ? 1 : 2; this.pop[q] = 1; this.miss = q; this.missT = 1;
    if (this.sfx.miss) this.sfx.miss(); this.check(); if (this.onMistake) this.onMistake(); return false;
  }
  get left() { return this.st.filter(v => !v).length; }
  save() { return { st: this.st, hints: this.hints, sig: this.p.sig }; }
  // Back to the start, with a fresh set of hints.
  restart() { this.st.fill(0); this.hist = []; this.hints = 3; this.hintK = this.hintP = this.focus = -1; }
  solved() { return this.st.every((v, q) => (v === 1) === this.p.sol[q]); }
  cellAt(x, y) { const c = Math.floor((x - GUT) / this.cell), r = Math.floor((y - GUT) / this.cell), N = this.p.N; return c < 0 || r < 0 || c >= N || r >= N ? -1 : r * N + c; }
  lineAt(x, y) {
    const c = Math.floor((x - GUT) / this.cell), r = Math.floor((y - GUT) / this.cell), N = this.p.N;
    return x < GUT && r >= 0 && r < N ? r : y < GUT && c >= 0 && c < N ? N + c : -1;
  }
  // How far along a line is, for the line picked by tapping its number.
  lineInfo(k = this.focus) {
    if (k < 0) return '';
    const ln = this.p.lines[k]; let lit = 0, un = 0;
    ln.panes.forEach((q, j) => { if (this.st[q] === 1) lit += ln.cnt[j]; else if (!this.st[q]) un += ln.cnt[j]; });
    return `${k < this.p.N ? 'Row' : 'Column'} ${k < this.p.N ? k + 1 : k - this.p.N + 1}: ${lit} of ${ln.target} lit, ${un} square${un === 1 ? '' : 's'} undecided.`;
  }
  set(p, v) { this.st[p] = v; this.pop[p] = 1; if (v === 1) this.sfx.on(p); else this.sfx.off(v === 2); }
  // A press. On a number it picks that line out (`info` then holds a line of text about it). On a pane it is a move.
  tap(x, y) {
    this.info = null;
    if (this.won) return false;
    const k = this.lineAt(x, y);
    if (k >= 0) { this.focus = this.focus === k ? -1 : k; this.info = this.lineInfo(); if (this.sfx.tick) this.sfx.tick(); return false; }
    const i = this.cellAt(x, y); if (i < 0) return false;
    if (this.switchMode) {
      const p = this.p.pane[i]; this.touch = i;
      // A pane already decided stays as it is, but a slide can still start from it.
      this.stroke = { to: this.tool, first: p, start: i, seen: new Set([p]), moved: false, x0: x, y0: y };
      if (this.st[p]) return true;
      this.hist.push(this.st.slice()); this.hintK = this.hintP = -1;
      if (!this.place(p, this.tool)) this.stroke = null;
      return true;
    }
    const p = this.p.pane[i], from = this.st[p], to = (from + 1) % 3;
    this.hist.push(this.st.slice()); this.hintK = this.hintP = -1;
    this.stroke = { from, to, first: p, start: i, seen: new Set([p]), moved: false, x0: x, y0: y }; this.touch = i;
    this.set(p, to); this.check(); return true;
  }
  // The finger slides on to another pane: it gets what the first pane got. Lighting and crossing out only touch
  // undecided panes, and clearing only clears panes like the first one, so a slide never undoes other work.
  // With `lockLine` on, a slide keeps to the row or column it sets off along, so a wobble cannot stray into the
  // next line, and every square it passes over counts even when the finger moves fast.
  drag(x, y) {
    const s = this.stroke; if (!s || this.won) return false;
    let i = this.cellAt(x, y);
    if (!this.lockLine) { if (i < 0) return false; this.touch = i; return this.enter(i); }
    const N = this.p.N, r0 = (s.start / N) | 0, c0 = s.start % N;
    const c = Math.max(0, Math.min(N - 1, Math.floor((x - GUT) / this.cell))), r = Math.max(0, Math.min(N - 1, Math.floor((y - GUT) / this.cell)));
    // The line is chosen by which way the finger has travelled from where it pressed, once it has clearly set off.
    // (Choosing by the first square crossed went wrong when the press was near a square's edge.)
    if (!s.axis) {
      const dx = x - s.x0, dy = y - s.y0;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < Math.max(10, this.cell * 0.45)) return false;
      s.axis = Math.abs(dy) > Math.abs(dx) ? 'col' : 'row';
    }
    i = s.axis === 'row' ? r0 * N + c : r * N + c0;
    const last = s.last == null ? s.start : s.last, from = s.axis === 'row' ? last % N : (last / N) | 0, to = s.axis === 'row' ? c : r, dir = Math.sign(to - from);
    let changed = false;
    for (let k = from + dir; dir && this.stroke && k !== to + dir; k += dir) changed = this.enter(s.axis === 'row' ? r0 * N + k : k * N + c0) || changed;
    s.last = i; this.touch = i; return changed;
  }
  // The slide reaches square i.
  enter(i) {
    const s = this.stroke; if (!s) return false;
    const p = this.p.pane[i]; if (s.seen.has(p)) return false;
    s.seen.add(p); s.moved = true;
    if (this.switchMode) { if (this.st[p]) return false; if (!this.place(p, s.to)) this.stroke = null; return true; }
    if (s.to ? this.st[p] !== 0 : this.st[p] !== s.from) return false;
    this.set(p, s.to); this.check(); return true;
  }
  // The finger stays down on a pane it has just lit: cross it out instead.
  hold() {
    const s = this.stroke; if (!s || this.won || s.moved || s.to !== 1 || this.switchMode) return false;
    s.to = 2; this.set(s.first, 2); this.check(); return true;
  }
  release() { this.stroke = null; this.touch = -1; }
  check() { if (!this.won && this.solved()) { this.won = true; this.st = this.st.map(v => v || 2); this.focus = -1; this.fx.confetti(W); this.sfx.win(); } }
  undo() { if (this.won || !this.hist.length) return false; this.st = this.hist.pop(); this.hintK = this.hintP = -1; return true; }
  clear() { if (this.won) return; this.hist.push(this.st.slice()); this.st.fill(0); this.hintK = this.hintP = -1; }
  // mode: 'nudge' only lights up the line to look at, 'explain' also flashes the pane and says why, 'fill' makes the move.
  hint(mode = 'explain') {
    if (this.won) return null;
    const wrong = this.st.findIndex((v, p) => v && (v === 1) !== this.p.sol[p]);
    if (wrong >= 0) { this.hist.push(this.st.slice()); this.st[wrong] = 0; this.flash = wrong; this.flashT = 1; return 'That pane was wrong, so it is undecided again.'; }
    const d = deduce(this.p.lines, this.st); if (!d) return null;
    const line = `${d.k < this.p.N ? 'row' : 'column'} ${d.k < this.p.N ? d.k + 1 : d.k - this.p.N + 1}`;
    this.hintK = d.k; this.hintP = -1; this.focus = -1;
    if (mode === 'nudge') return `Look at ${line}. Something in it is sure now.`;
    if (mode === 'fill') {
      this.hist.push(this.st.slice()); this.set(d.p, d.v); this.check();
      return this.won ? '' : explain(this.p, d, 'the pane').replace(/\.$/, '') + '. Done for you.';
    }
    this.hintP = d.p;
    return explain(this.p, d, 'the flashing pane');
  }
  // The next sure move as a place to tap and how many taps it takes. Used by the pointing finger and the animated how-to.
  autoStep() {
    if (this.won) return null;
    const N = this.p.N; let q = this.st.findIndex((v, i) => v && (v === 1) !== this.p.sol[i]), want, k = -1, why = 'That one does not fit the numbers.';
    if (q >= 0) want = this.p.sol[q] ? 1 : 2;
    else { const d = deduce(this.p.lines, this.st); if (!d) return null; q = d.p; want = d.v; k = d.k; why = explain(this.p, d, 'this pane'); }
    // Point at the pane where it crosses the line being used.
    let i = this.p.pane.indexOf(q);
    if (k >= 0) for (let j = 0; j < N; j++) { const c = k < N ? k * N + j : j * N + (k - N); if (this.p.pane[c] === q) { i = c; break; } }
    const taps = (want - this.st[q] + 3) % 3, at = { x: GUT + (i % N + 0.5) * this.cell, y: GUT + (((i / N) | 0) + 0.5) * this.cell };
    if (this.switchMode) return { ...at, taps: 1, want, k, why: `${why} ${this.tool === want ? 'Tap it.' : `Flip the switch to ${want === 1 ? 'light' : 'dark'}, then tap it.`}` };
    return { ...at, taps, k, want, why: `${why} ${taps === 2 ? 'Tap twice.' : 'Tap it.'}` };
  }
  frame(ctx, dt) {
    const g = this, p = this.p, N = p.N, C = this.cell, X = GUT, Y = GUT, S = N * C; g.t += dt; g.flashT = Math.max(0, g.flashT - dt * 1.5); g.missT = Math.max(0, g.missT - dt * 1.2);
    if (g.won) g.wonT += dt;
    g.fx.step(dt);
    ctx.clearRect(0, 0, W, g.H);
    // Once it is solved the marks fade and the window is left as plain coloured glass on a dark ground.
    const done = g.won ? Math.min(1, g.wonT / 0.7) : 0;
    for (let q = 0; q < g.pop.length; q++) g.pop[q] = Math.max(0, g.pop[q] - dt * 4);
    for (let i = 0; i < N * N; i++) {
      const q = p.pane[i], x = X + (i % N) * C, y = Y + ((i / N) | 0) * C, v = g.st[q];
      // Three states that cannot be mistaken for each other, whatever colour a lit pane turns out to be:
      // untouched glass is pale with fine diagonal lines, a pane marked dark is near-black with a cross,
      // and a lit pane is flat colour with a bright rim and a glint, as if light were coming through it.
      // Plain glass is a warm gold, well apart from both the pale undecided glass and the near-black dark glass.
      ctx.fillStyle = v === 1 ? (g.plain && !g.won ? '#f7c948' : p.col[q]) : v === 2 ? '#2f2a3d' : '#e3e7ec'; ctx.fillRect(x, y, C + 0.5, C + 0.5);
      if (v === 0) {
        ctx.save(); ctx.beginPath(); ctx.rect(x, y, C, C); ctx.clip(); ctx.strokeStyle = 'rgba(59,51,70,.13)'; ctx.lineWidth = 1.5; ctx.beginPath();
        for (let d = -C; d < C; d += 9) { ctx.moveTo(x + d, y + C); ctx.lineTo(x + d + C, y); }
        ctx.stroke(); ctx.restore();
      } else if (v === 2) {
        const m = C * 0.32; ctx.strokeStyle = `rgba(255,255,255,${0.3 * (1 - done)})`; ctx.lineWidth = Math.min(2.5, C / 9); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x + m, y + m); ctx.lineTo(x + C - m, y + C - m); ctx.moveTo(x + C - m, y + m); ctx.lineTo(x + m, y + C - m); ctx.stroke();
      } else {
        const e = Math.min(3, C / 9);
        ctx.strokeStyle = `rgba(255,255,255,${0.55 - 0.3 * done})`; ctx.lineWidth = Math.min(2, C / 12); ctx.strokeRect(x + e, y + e, C - e * 2, C - e * 2);
        ctx.fillStyle = `rgba(255,255,255,${0.6 - 0.25 * done})`; ctx.beginPath(); ctx.moveTo(x + e * 2, y + e * 2); ctx.lineTo(x + e * 2 + C * 0.3, y + e * 2); ctx.lineTo(x + e * 2, y + e * 2 + C * 0.3); ctx.closePath(); ctx.fill();
      }
      if (g.pop[q] > 0) { ctx.fillStyle = `rgba(255,255,255,${g.pop[q] * 0.45})`; ctx.fillRect(x, y, C + 0.5, C + 0.5); }
      if (!v && g.hintP === q) { ctx.fillStyle = `rgba(255,122,89,${0.35 + 0.3 * Math.sin(g.t * 8)})`; ctx.fillRect(x, y, C + 0.5, C + 0.5); }
      if (g.miss === q && g.missT > 0) { ctx.fillStyle = `rgba(255,60,60,${g.missT * 0.75})`; ctx.fillRect(x, y, C + 0.5, C + 0.5); }
      if (g.flash === q && g.flashT > 0) { ctx.fillStyle = `rgba(255,93,93,${g.flashT * 0.7})`; ctx.fillRect(x, y, C + 0.5, C + 0.5); }
    }
    // A band of light crosses the finished window, over the lit glass only.
    if (g.won && g.wonT < 1.5) {
      const at = -0.25 + (g.wonT / 1.4) * 1.5, band = ctx.createLinearGradient(X, Y, X + S, Y + S), stop = (o, a) => band.addColorStop(Math.max(0, Math.min(1, at + o)), `rgba(255,255,255,${a})`);
      stop(-0.2, 0); stop(0, 0.75); stop(0.2, 0);
      ctx.save(); ctx.beginPath();
      for (let i = 0; i < N * N; i++) if (g.st[p.pane[i]] === 1) ctx.rect(X + (i % N) * C, Y + ((i / N) | 0) * C, C + 0.5, C + 0.5);
      ctx.clip(); ctx.fillStyle = band; ctx.fillRect(X, Y, S, S); ctx.restore();
    }
    // The row and column under the finger, and any line picked out by its number, are tinted so they are easy to follow.
    const marked = new Set();
    if (g.touch >= 0) { marked.add((g.touch / N) | 0); marked.add(N + g.touch % N); }
    if (g.focus >= 0) marked.add(g.focus);
    ctx.fillStyle = 'rgba(255,122,89,.2)';
    for (const k of marked) { if (k < N) ctx.fillRect(X, Y + k * C, S, C); else ctx.fillRect(X + (k - N) * C, Y, C, S); }
    // lead: heavy lines between panes, hairlines inside one
    ctx.lineCap = 'round'; const lead = Math.min(3.5, 1.6 + C / 22), hair = `rgba(43,37,53,${0.17 * (1 - done)})`;
    for (let i = 0; i < N * N; i++) {
      const c = i % N, r = (i / N) | 0, x = X + c * C, y = Y + r * C;
      if (c < N - 1) { const edge = p.pane[i] !== p.pane[i + 1]; ctx.strokeStyle = edge ? '#2b2535' : hair; ctx.lineWidth = edge ? lead : 1; ctx.beginPath(); ctx.moveTo(x + C, y); ctx.lineTo(x + C, y + C); ctx.stroke(); }
      if (r < N - 1) { const edge = p.pane[i] !== p.pane[i + N]; ctx.strokeStyle = edge ? '#2b2535' : hair; ctx.lineWidth = edge ? lead : 1; ctx.beginPath(); ctx.moveTo(x, y + C); ctx.lineTo(x + C, y + C); ctx.stroke(); }
    }
    ctx.strokeStyle = '#2b2535'; ctx.lineWidth = 4.5; rr(ctx, X, Y, S, S, 5); ctx.stroke();
    // Ticks just outside the frame split long lines into easy groups: fives on 10 and 15, threes on 6 and 9, and so on.
    const grp = groupOf(N);
    if (grp) {
      ctx.strokeStyle = '#2b2535'; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.beginPath();
      for (let k = grp; k < N; k += grp) {
        const at = k * C;
        ctx.moveTo(X + at, Y - 2); ctx.lineTo(X + at, Y - 10); ctx.moveTo(X + at, Y + S + 2); ctx.lineTo(X + at, Y + S + 6.5);
        ctx.moveTo(X - 2, Y + at); ctx.lineTo(X - 10, Y + at); ctx.moveTo(X + S + 2, Y + at); ctx.lineTo(X + S + 6.5, Y + at);
      }
      ctx.stroke();
    }
    // The grid's size in the empty corner, for reference.
    ctx.fillStyle = '#3b3346'; rr(ctx, 0, 6, X - 3, 16, 8); ctx.fill();
    ctx.font = `700 ${N >= 10 ? 9 : 10.5}px Fredoka, ui-rounded, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff'; ctx.fillText(`${N}×${N}`, (X - 3) / 2, 14.5);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const size = Math.max(11, Math.min(17, C * 0.64));
    p.lines.forEach((ln, k) => {
      let lit = 0, un = 0; ln.panes.forEach((q, j) => { if (g.st[q] === 1) lit += ln.cnt[j]; else if (!g.st[q]) un += ln.cnt[j]; });
      const met = g.colours && !un && lit === ln.target, bad = g.colours && (lit > ln.target || lit + un < ln.target), hint = g.hintK === k, mark = marked.has(k) && !g.won;
      const x = k < N ? X / 2 - 1 : X + (k - N + 0.5) * C, y = k < N ? Y + (k + 0.5) * C : Y / 2 - 1;
      if (hint) { ctx.fillStyle = `rgba(255,122,89,${0.5 + 0.3 * Math.sin(g.t * 8)})`; ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.fill(); }
      else if (mark) { const w = Math.min(26, k < N ? 26 : C - 2), h = Math.min(24, k < N ? C - 2 : 24); ctx.fillStyle = '#3b3346'; rr(ctx, x - w / 2, y - h / 2, w, h, Math.min(w, h) / 2.4); ctx.fill(); }
      // Half done: every lit square is in (what is left is all dark) shows as a warm glow behind the number; every
      // dark square is in (what is left is all lit) shows as a soft shadow. Either way there is one easy thing left to do.
      if (g.halfGlow && un && !bad && !hint && !mark && !g.won && (lit === ln.target || lit + un === ln.target)) {
        const warm = lit === ln.target, halo = ctx.createRadialGradient(x, y, 2, x, y, 15);
        halo.addColorStop(0, warm ? 'rgba(255,190,50,.75)' : 'rgba(47,42,61,.34)'); halo.addColorStop(0.55, warm ? 'rgba(255,190,50,.4)' : 'rgba(47,42,61,.2)'); halo.addColorStop(1, warm ? 'rgba(255,190,50,0)' : 'rgba(47,42,61,0)');
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); ctx.fill();
      }
      // A line with nothing left undecided is finished with: its number fades back.
      const settled = !un && !bad && !hint && !mark && !g.won;
      ctx.font = `700 ${met ? size - 2 : size}px Fredoka, ui-rounded, system-ui, sans-serif`;
      ctx.fillStyle = bad ? '#ff5d5d' : mark && !hint ? '#fff' : met ? 'rgba(53,160,105,.75)' : '#3b3346';
      if (settled) ctx.globalAlpha = 0.38;
      ctx.fillText(ln.target, x, y + 0.5); ctx.globalAlpha = 1;
    });
    // The first windows point at each move and say why.
    if (g.coach && !g.won && !g.stroke) {
      const a = g.autoStep();
      if (a) {
        if (a.k >= 0) { const k = a.k, x = k < N ? X / 2 - 1 : X + (k - N + 0.5) * C, y = k < N ? Y + (k + 0.5) * C : Y / 2 - 1; ctx.strokeStyle = '#ff7a59'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 14 + Math.sin(g.t * 6) * 1.5, 0, Math.PI * 2); ctx.stroke(); }
        finger(ctx, a.x, a.y, g.t, a.taps);
        const above = a.y > g.H * 0.55; bubble(ctx, a.x, above ? a.y - 4 : a.y + 22, a.why, above, W, g.H);
      }
    }
    g.fx.draw(ctx);
  }
}

// A tiny window for the animated how-to, played by the same sure steps the game checks for.
export const demos = [
  { puzzle: build(['yy.', 'yy.', 'bbb'], [0, 0, 1, 0, 0, 1, 2, 2, 3], null), caption: 'Numbers count the lit squares in each line' },
];
