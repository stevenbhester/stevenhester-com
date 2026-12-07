// Cuts every Stained Glass picture into panes, plans the campaign, and writes glass-levels.js.
// Run: node lightbox/tools/cut-glass.mjs        (cuts are cached in tools/.cut-cache, so a second run is quick)
//
// CUTS. Every cut it keeps can be finished one line at a time, with no guessing. How hard a cut is comes from playing
// it through by the easiest steps on offer (glass.js's `rate`): rounds, how often only one line has anything to give,
// and how often the easy reasons run out. For each picture it finds cuts across the whole range it allows, from random
// cuts and then by reshaping them a pane at a time to find harder ones than chance turns up.
//
// THE PLAN. Levels are not a straight ramp. They are planned like training: the player has a fitness that grows over
// the campaign, each level puts a load on them, and the plan keeps an eye on recent load against long-run load the
// way a coach does (acute against chronic). Hard pushes and peaks are followed by cooldowns; a run of easy ones is
// followed by a push. Now and then the plan breaks its own pattern on purpose, so it never feels like a formula: a
// second peak straight after the first, a big window that turns out gentle, a small one that turns out fierce.
// Each chapter ends with a mosaic, a big picture made of several grids, as its commission.
// The same pictures always give the same plan.
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const out = fileURLToPath(new URL('../glass-levels.js', import.meta.url));
const cacheDir = fileURLToPath(new URL('./.cut-cache/', import.meta.url));
if (!existsSync(out)) writeFileSync(out, 'export default [];\n');
mkdirSync(cacheDir, { recursive: true });
const { tryCut, lines, rate } = await import('../glass.js');
const PIC = await import('../glass-pictures.js');
// `--check <file>` only tries the pictures in that file (same exports), reports on each, and writes no levels.
const CHECK = process.argv.includes('--check') ? process.argv[process.argv.indexOf('--check') + 1] : null;
const SRC = CHECK ? await import(new URL(CHECK, `file://${process.cwd()}/`).href) : PIC;
const PICTURES = SRC.PICTURES || [], MOSAICS = SRC.MOSAICS || [];
if (CHECK) {
  const { PAL } = await import('../glass.js'), taken = new Set([...PIC.PICTURES, ...(PIC.MOSAICS || [])].map(p => p.id)), seen = new Set(), bad = [];
  for (const P of [...PICTURES, ...MOSAICS]) {
    const N = P.pic.length;
    if (taken.has(P.id) || seen.has(P.id)) bad.push(`${P.id}: id already used`); seen.add(P.id);
    if (!P.label) bad.push(`${P.id}: no label`);
    P.pic.forEach((r, k) => { if (r.length !== N) bad.push(`${P.id}: row ${k + 1} is ${r.length} long, not ${N}`); for (const ch of r) if (ch !== '.' && !PAL[ch]) bad.push(`${P.id}: row ${k + 1} has unknown letter '${ch}'`); });
    const lit = P.pic.join('').replace(/\./g, '').length / (N * N);
    if (lit < 0.3 || lit > 0.8) bad.push(`${P.id}: ${(lit * 100).toFixed(0)}% lit (keep between 30% and 80%)`);
    if (P.pic.some(r => !r.includes('.')) && P.pic.filter(r => !r.includes('.')).length > N / 3) bad.push(`${P.id}: too many rows lit end to end`);
  }
  if (bad.length) { console.log(bad.join('\n')); process.exit(1); }
}
const { seeded, hash, pick } = await import('../util.js');

const VERSION = 3;
const depth = r => r.rounds + r.narrow + 2 * r.think + 4 * r.deep;
const paneMax = N => (N <= 7 ? 5 : N <= 9 ? 6 : N <= 10 ? 7 : N <= 12 ? 8 : 9);

/* ── cuts ── */
function judge(pic, pane) {
  const N = pic.length, flat = pic.join(''), ids = new Map(), tidy = pane.map(p => { if (!ids.has(p)) ids.set(p, ids.size); return ids.get(p); });
  const n = ids.size, sol = new Array(n).fill(false); tidy.forEach((p, i) => { if (flat[i] !== '.') sol[p] = true; });
  const rating = rate(lines(N, tidy, sol), n);
  return rating.ok ? { pane: tidy, n, rating } : null;
}
// One small change to a cut: a square moves to the pane next door, leaves to be a pane of its own, or two panes join.
function reshape(pic, pane, maxSize, R) {
  const N = pic.length, flat = pic.join(''), next = pane.slice(), i = pick(R, N * N), r = (i / N) | 0, q = i % N;
  const cells = p => next.reduce((a, v, k) => (v === p ? (a.push(k), a) : a), []);
  const holds = p => {
    const rest = cells(p).filter(k => k !== i); if (rest.length < 2) return true;
    const seen = new Set([rest[0]]), todo = [rest[0]];
    while (todo.length) { const k = todo.pop(); for (const j of [k % N ? k - 1 : -1, k % N < N - 1 ? k + 1 : -1, k - N, k + N]) if (j !== i && next[j] === p && !seen.has(j)) { seen.add(j); todo.push(j); } }
    return seen.size === rest.length;
  };
  const roll = R();
  if (roll < 0.2) { if (cells(pane[i]).length < 2 || !holds(pane[i])) return null; next[i] = Math.max(...next) + 1; return next; }
  const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [r + a, q + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N && flat[a * N + b] === flat[i] && pane[a * N + b] !== pane[i]).map(([a, b]) => a * N + b);
  if (!near.length) return null;
  const j = near[pick(R, near.length)], a = pane[i], b = pane[j];
  if (roll < 0.65) { if (cells(b).length >= maxSize || !holds(a)) return null; next[i] = b; return next; }
  if (cells(a).length + cells(b).length > maxSize) return null;
  return next.map(v => (v === a ? b : v));
}
// For a picture: the chunkiest cut found at each difficulty, with the 'sum' reason allowed 0, 1, 2 or 4 times.
// Cached by picture, so only new or changed pictures are cut again.
const CAPS = [0, 1, 2, 4];
function explore(id, pic, effort = 1) {
  const file = `${cacheDir}${id}.json`, key = `${VERSION}:${effort}:${pic.join('/')}`;
  if (existsSync(file)) { try { const c = JSON.parse(readFileSync(file, 'utf8')); if (c.key === key) return c.tables.map(t => new Map(t)); } catch (e) { /* cut again */ } }
  const N = pic.length, maxSize = paneMax(N), most = Math.max(N * N / 2, 13), R = seeded(hash(`cut:${id}`)), tables = CAPS.map(() => new Map());
  const note = c => { const d = depth(c.rating); CAPS.forEach((cap, k) => { if (c.rating.deep > cap) return; const b = tables[k].get(d); if (!b || c.n < b.n) tables[k].set(d, { pane: c.pane, n: c.n, rating: c.rating }); }); };
  const starts = [];
  for (let t = 0; t < 6000 * effort; t++) { const c = tryCut(pic, 3 + (t % (maxSize - 2)), R); if (c && c.n <= most && c.rating.deep <= 4) { note(c); starts.push(c); } }
  if (!starts.length) return null;
  CAPS.forEach(cap => {
    const from = starts.filter(c => c.rating.deep <= cap).sort((a, b) => depth(b.rating) - depth(a.rating)); if (!from.length) return;
    for (let k = 0; k < Math.max(1, Math.round(4 * effort)); k++) {
      let cur = k < 2 ? from[k % from.length] : from[pick(R, from.length)];
      for (let t = 0; t < 2500 * effort; t++) {
        const pane = reshape(pic, cur.pane, maxSize, R); if (!pane) continue;
        const c = judge(pic, pane); if (!c || c.n > most || c.rating.deep > cap) continue;
        note(c);
        const dc = depth(c.rating), dn = depth(cur.rating);
        if (dc > dn || (dc === dn && c.n <= cur.n)) cur = c;
      }
    }
  });
  writeFileSync(file, JSON.stringify({ key, tables: tables.map(t => [...t]) }));
  return tables;
}
// The cut nearest `want` difficulty, using the 'sum' reason no more than the intensity allows.
function choose(tables, want, I) {
  const table = tables[I < 0.35 ? 0 : I < 0.6 ? 1 : I < 0.8 ? 2 : 3].size ? tables[I < 0.35 ? 0 : I < 0.6 ? 1 : I < 0.8 ? 2 : 3] : tables[3];
  let best = null, bd = 0, gap = 1e9;
  for (const [d, c] of table) { const g = Math.max(0, Math.abs(d - want) - 1); if (g < gap || (g === gap && c.n < best.n)) { best = c; bd = d; gap = g; } }
  return { cut: best, d: bd };
}
const range = tables => { const ds = tables.flatMap(t => [...t.keys()]); return { lo: Math.min(...ds), hi: Math.max(...ds) }; };

/* ── cut everything ── */
const singles = [], failed = [];
let shown = 0;
for (const P of PICTURES) {
  const N = P.pic.length;
  if (P.pic.some(r => r.length !== N)) throw new Error(`${P.id}: every row must be ${N} long`);
  const tables = explore(P.id, P.pic);
  if (!tables) { failed.push(P.id); continue; }
  singles.push({ P, N, tables, ...range(tables) });
  if (++shown % 10 === 0) console.log(`cut ${shown} of ${PICTURES.length} pictures`);
}
const mosaics = [];
for (const M of MOSAICS) {
  const N = M.pic.length, T = N / M.tiles;
  if (!Number.isInteger(T) || M.pic.some(r => r.length !== N)) throw new Error(`${M.id}: must be square and split evenly into ${M.tiles} x ${M.tiles}`);
  const tiles = [];
  for (let t = 0; t < M.tiles * M.tiles; t++) {
    const r = Math.floor(t / M.tiles) * T, c = (t % M.tiles) * T, pic = M.pic.slice(r, r + T).map(row => row.slice(c, c + T));
    const tables = explore(`${M.id}-${t}`, pic, 0.5);
    if (!tables) { failed.push(`${M.id} tile ${t + 1}`); break; }
    tiles.push({ pic, tables, ...range(tables) });
  }
  if (tiles.length === M.tiles * M.tiles) mosaics.push({ M, N, T, tiles });
  console.log(`cut mosaic ${M.id}`);
}
if (failed.length) { console.log(`\nNot written. No cut can be finished line by line for: ${failed.join(', ')}`); process.exit(1); }
if (CHECK) {
  singles.forEach(s => console.log(`${s.P.id.padEnd(14)} ${s.N}x${s.N}  difficulty ${s.lo}-${s.hi}`));
  mosaics.forEach(m => console.log(`${m.M.id.padEnd(14)} mosaic ${m.M.tiles}x${m.M.tiles} of ${m.T}x${m.T}  tiles ${m.tiles.map(t => `${t.lo}-${t.hi}`).join(' ')}`));
  console.log(`\nAll ${singles.length} pictures and ${mosaics.length} mosaics can be cut.`); process.exit(0);
}

/* ── the plan ── */
const R = seeded(hash('plan:v1'));
const CH = 8, first = ['gem', 'heart'];
const pool = singles.filter(s => !first.includes(s.P.id)), total = singles.length;
// Fitness: the hardest a level may be at this point, growing over the campaign.
const fitness = f => 7 + 43 * Math.pow(f, 0.85);
// The biggest window allowed at this point. Smaller ones can turn up at any time.
const biggest = f => (f < 0.06 ? 8 : f < 0.18 ? 9 : f < 0.32 ? 10 : f < 0.5 ? 12 : 99);
const SPAN = { easy: [0.12, 0.3], steady: [0.38, 0.55], push: [0.6, 0.76], peak: [0.86, 1] };
// Mosaics close chapters, smallest first, and the biggest closes the last. One chapter goes without: a break in the pattern.
const bySize = mosaics.slice().sort((a, b) => a.N * a.M.tiles - b.N * b.M.tiles);
const closers = new Array(CH).fill(null);
if (bySize.length) {
  closers[CH - 1] = bySize.pop();
  const slots = [...Array(CH - 1).keys()]; if (bySize.length < slots.length) slots.splice(Math.min(6, slots.length - 1), slots.length - bySize.length);
  slots.forEach((c, k) => { closers[c] = bySize[k] || null; });
}
const perCh = Math.ceil(total / CH);
const rows = [];
let atl = 0.3, ctl = 0.3, prev = [], lastN = 0, t = 0;
const log = [];
const put = (s, tag, I, ch) => {
  const f = t / total, D = Math.max(s.lo, Math.min(s.hi, I * fitness(f)));
  const { cut, d } = choose(s.tables, s.P.id === 'gem' || s.P.id === 'heart' ? s.lo : D, I);
  rows.push({ id: s.P.id, label: s.P.label, pic: s.P.pic, panes: cut.pane, d, ch, tag });
  // The load actually laid on, as a share of what the player can take now.
  const load = Math.min(1.2, d / fitness(f));
  atl += (load - atl) * 0.45; ctl += (load - ctl) * 0.12; prev.push(tag); lastN = s.N; t++;
  log.push(`${String(rows.length).padStart(3)} ch${ch + 1} ${tag.padEnd(9)} ${s.P.id.padEnd(12)} ${String(s.N).padStart(2)}x${String(s.N).padEnd(2)} d ${String(d).padStart(2)} of ${String(s.lo).padStart(2)}-${String(s.hi).padEnd(2)} load ${load.toFixed(2)} acute/chronic ${(atl / ctl).toFixed(2)}`);
};
// Training cycles: a few levels that build to a peak and come down again. Each cycle is picked at random from these,
// so the shape changes, and the plan breaks from them on purpose now and then (see nextTag).
const CYCLES = [
  ['steady', 'push', 'peak', 'easy'],
  ['easy', 'steady', 'push', 'peak', 'easy'],
  ['push', 'steady', 'peak', 'easy', 'steady'],
  ['steady', 'push', 'push', 'peak', 'easy', 'easy'],
  ['steady', 'peak', 'easy'],
];
let queue = [];
// What the next level should be: the next step of the cycle, unless the load says otherwise or the plan surprises.
function nextTag(chapterLeft) {
  const last = prev[prev.length - 1], ratio = atl / Math.max(0.15, ctl), roll = R();
  if (chapterLeft === 1 && closers[ch]) return 'easy';          // a breather before the commission
  if (!queue.length) queue = CYCLES[pick(R, CYCLES.length)].slice();
  let tag = queue.shift();
  // Breaks from the pattern: a second peak straight after one, a fierce little window, a big gentle one, a skipped cooldown.
  if (last === 'peak' && tag === 'easy' && roll < 0.12) return 'peak';
  if (roll < 0.07) return 'curveball';
  if (roll < 0.12) return 'showpiece';
  if (tag === 'easy' && roll > 0.93) return 'steady';
  // Too much lately: ease off whatever the cycle says.
  if (ratio > 1.4 && (tag === 'peak' || tag === 'push')) { queue.unshift(tag); return 'easy'; }
  return tag;
}
// Each picture has a natural place in the campaign, by how hard it can be made. Pictures past their place are pulled
// forward, so the gentle ones keep turning up as cooldowns instead of piling up at the end.
const order = pool.slice().sort((a, b) => a.hi - b.hi), due = new Map(order.map((s, k) => [s, k / order.length]));
// Which picture fits a level best: one whose range covers the wanted difficulty without wasting a picture that could
// carry a much harder level later, and not the same size as the last.
function pickFor(tag, I) {
  const f = t / total, cap = biggest(f), fit = fitness(f), D = I * fit;
  let cands = pool.filter(s => s.N <= cap);
  if (!cands.length) cands = pool.slice();
  if (tag === 'curveball') { const small = cands.filter(s => s.N <= 9 && s.hi >= D * 0.85); if (small.length) cands = small; else tag = 'peak'; }
  if (tag === 'showpiece') { const big = cands.filter(s => s.N >= 12 && s.lo <= D + 2); if (big.length) cands = big; else tag = 'easy'; }
  const left = total - t, bigLeft = pool.filter(s => s.N > 12).length;
  if (bigLeft >= left * 0.8) { const big = cands.filter(s => s.N > 12); if (big.length) cands = big; }
  let best = null, bs = 1e9;
  for (const s of cands) {
    const got = Math.max(s.lo, Math.min(s.hi, D));
    let score = Math.abs(got - D) + 0.12 * Math.max(0, s.hi - Math.max(D, fit)) + (s.N === lastN ? 3 : 0) + R() * 2.5 - 30 * Math.max(0, f - due.get(s));
    if (tag === 'curveball' || tag === 'showpiece') score = Math.abs(got - D) + R() * 3;
    if (score < bs) { bs = score; best = s; }
  }
  pool.splice(pool.indexOf(best), 1); return { s: best, tag };
}
let ch = 0;
for (const id of first) { const s = singles.find(x => x.P.id === id); if (s) put(s, 'easy', 0, 0); }
for (ch = 0; ch < CH; ch++) {
  const goal = ch === CH - 1 ? pool.length : Math.min(pool.length, Math.round((total * (ch + 1)) / CH) - (t));
  for (let k = 0; k < goal && pool.length; k++) {
    const want = nextTag(goal - k), span = SPAN[want === 'curveball' ? 'peak' : want === 'showpiece' ? 'easy' : want], I = span[0] + R() * (span[1] - span[0]);
    const { s, tag } = pickFor(want, I); put(s, tag, I, ch);
  }
  const m = closers[ch];
  if (m) {
    const f = t / total, parts = [], ds = [];
    m.tiles.forEach(tile => { const want = Math.max(tile.lo, Math.min(tile.hi, tile.lo + 0.5 * (tile.hi - tile.lo))); const { cut, d } = choose(tile.tables, want, 0.5); parts.push(cut.pane); ds.push(d); });
    const d = Math.round(ds.reduce((a, b) => a + b, 0));
    rows.push({ id: m.M.id, label: m.M.label, pic: m.M.pic, tiles: m.M.tiles, T: m.T, parts, d, ch, tag: 'mosaic' });
    atl += (0.9 - atl) * 0.45; ctl += (0.9 - ctl) * 0.12; prev.push('mosaic');
    log.push(`${String(rows.length).padStart(3)} ch${ch + 1} mosaic    ${m.M.id.padEnd(12)} ${m.M.tiles}x${m.M.tiles} of ${m.T}x${m.T}, total d ${d} (${f.toFixed(2)})`);
  }
}

/* ── wave two ── */
// Six more buildings, added after players finished the first eight. The first 97 levels above are planned exactly as
// before, so nobody's progress moves. Each new building has its own twelve pictures (in the order they are drawn in
// tools/pictures-a.js and -b.js) and closes with its own mosaic. The player is fit by now, so these start hard and
// climb a little, but each building still breathes: cycles of build, peak and cooldown, and a breather before the mosaic.
if (!CHECK) {
  const A = await import('./pictures-a.js'), B = await import('./pictures-b.js');
  const pics = [...A.PICTURES, ...B.PICTURES], mos = new Map([...A.MOSAICS, ...B.MOSAICS].map(m => [m.id, m]));
  const CLOSE = ['bakerywindow', 'farmland', 'viaduct', 'nightsky', 'showtime', 'palmhouse'], PER = 12;
  if (pics.length !== PER * CLOSE.length) throw new Error(`wave two wants ${PER * CLOSE.length} pictures, has ${pics.length}`);
  const used = new Set(rows.map(r => r.id)), R2 = seeded(hash('plan:wave2')), bad = [];
  log.push('');
  CLOSE.forEach((mid, c) => {
    ch = CH + c;
    const fit = 44 + 1.5 * c;
    const group = pics.slice(c * PER, (c + 1) * PER).map(P => {
      if (used.has(P.id)) throw new Error(`${P.id}: id already used`); used.add(P.id);
      const tables = explore(P.id, P.pic); if (!tables) { bad.push(P.id); return null; }
      return { P, N: P.pic.length, tables, ...range(tables) };
    }).filter(Boolean);
    let q = [], last = 0;
    for (let k = 0; group.length; k++) {
      let tag;
      if (group.length === 1) tag = 'easy'; else if (k === 0) tag = c === 0 ? 'easy' : 'steady';
      else { if (!q.length) q = CYCLES[pick(R2, CYCLES.length)].slice(); tag = q.shift(); }
      // A cooldown here is still a proper puzzle: these players have finished the first town.
      const span = tag === 'easy' ? [0.25, 0.4] : SPAN[tag], I = span[0] + R2() * (span[1] - span[0]), D = I * fit;
      let best = null, bs = 1e9;
      for (const s of group) { const got = Math.max(s.lo, Math.min(s.hi, D)), score = Math.abs(got - D) + (s.N === last ? 3 : 0) + R2() * 2; if (score < bs) { bs = score; best = s; } }
      group.splice(group.indexOf(best), 1); last = best.N;
      const { cut, d } = choose(best.tables, Math.max(best.lo, Math.min(best.hi, D)), I);
      rows.push({ id: best.P.id, label: best.P.label, pic: best.P.pic, panes: cut.pane, d, ch, tag });
      log.push(`${String(rows.length).padStart(3)} ch${ch + 1} ${tag.padEnd(9)} ${best.P.id.padEnd(12)} ${String(best.N).padStart(2)}x${String(best.N).padEnd(2)} d ${String(d).padStart(2)} of ${String(best.lo).padStart(2)}-${String(best.hi).padEnd(2)}`);
    }
    const M = mos.get(mid); if (!M) throw new Error(`no mosaic ${mid}`);
    const N = M.pic.length, T = N / M.tiles, parts = [], ds = [];
    for (let t2 = 0; t2 < M.tiles * M.tiles; t2++) {
      const r = Math.floor(t2 / M.tiles) * T, q2 = (t2 % M.tiles) * T, pic = M.pic.slice(r, r + T).map(row => row.slice(q2, q2 + T));
      const tables = explore(`${M.id}-${t2}`, pic, 0.5); if (!tables) { bad.push(`${M.id} tile ${t2 + 1}`); continue; }
      const { lo, hi } = range(tables), { cut, d } = choose(tables, lo + 0.6 * (hi - lo), 0.6); parts.push(cut.pane); ds.push(d);
    }
    const d = Math.round(ds.reduce((a, b) => a + b, 0));
    rows.push({ id: M.id, label: M.label, pic: M.pic, tiles: M.tiles, T, parts, d, ch, tag: 'mosaic' });
    log.push(`${String(rows.length).padStart(3)} ch${ch + 1} mosaic    ${M.id.padEnd(12)} ${M.tiles}x${M.tiles} of ${T}x${T}, total d ${d}`);
  });
  if (bad.length) { console.log(`\nNot written. No cut can be finished line by line for: ${bad.join(', ')}`); process.exit(1); }
}
console.log(log.join('\n'));
const tally = {}; rows.forEach(r => { tally[r.tag] = (tally[r.tag] || 0) + 1; });
console.log(`\n${rows.length} levels: ${Object.entries(tally).map(([k, v]) => `${v} ${k}`).join(', ')}`);
const enc = l => l.tiles
  ? `  { id: ${JSON.stringify(l.id)}, label: ${JSON.stringify(l.label)}, ch: ${l.ch}, tag: 'mosaic', d: ${l.d}, tiles: ${l.tiles}, T: ${l.T}, pic: ${JSON.stringify(l.pic)},\n    parts: ${JSON.stringify(l.parts)} },`
  : `  { id: ${JSON.stringify(l.id)}, label: ${JSON.stringify(l.label)}, ch: ${l.ch}, tag: ${JSON.stringify(l.tag)}, d: ${l.d}, pic: ${JSON.stringify(l.pic)},\n    panes: ${JSON.stringify(l.panes)} },`;
writeFileSync(out, `// Written by tools/cut-glass.mjs from glass-pictures.js and tools/pictures-*.js. Do not edit by hand.\nexport default [\n${rows.map(enc).join('\n')}\n];\n`);
