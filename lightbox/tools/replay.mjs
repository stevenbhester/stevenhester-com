// Plays every level of both games through with real taps, taken from each game's own next-move logic, and checks
// that each one ends solved. Also makes a run of endless puzzles. Run: node lightbox/tools/replay.mjs
const { seeded, hash } = await import('../util.js');
const quiet = { on() {}, off() {}, win() {}, tick() {} };
let bad = 0;
for (const name of ['glass', 'overlap']) {
  const M = await import(`../${name}.js`);
  // sw: nonogram play, where every tap is checked and a wrong one would count as a mistake.
  const play = (p, what, sw = false) => {
    const g = new M.Game(p, null, quiet); let taps = 0, slips = 0;
    if (sw) { g.switchMode = true; g.onMistake = () => slips++; }
    for (let n = 0; n < 2000 && !g.won; n++) { const a = g.autoStep(); if (!a) break; if (sw) g.tool = a.want; for (let k = 0; k < a.taps; k++) { g.tap(a.x, a.y); if (g.release) g.release(); taps++; } }
    if (!g.won) { bad++; console.log(`STUCK ${name} ${what}`); }
    if (slips) { bad++; console.log(`SLIPS ${name} ${what}: ${slips}`); }
    return taps;
  };
  // Every tile of a mosaic is its own puzzle. Stained Glass is played again in nonogram play, which must never slip.
  let taps = 0; M.levels.forEach((l, i) => {
    const parts = l.mosaic ? l.mosaic * l.mosaic : 0;
    if (!parts) { taps += play(M.makeLevel(i), `level ${i + 1} ${l.id}`); if (name === 'glass') play(M.makeLevel(i), `level ${i + 1} ${l.id} (nonogram play)`, true); }
    else for (let t = 0; t < parts; t++) { taps += play(M.makeLevel(i, t), `level ${i + 1} ${l.id} tile ${t + 1}`); play(M.makeLevel(i, t), `level ${i + 1} ${l.id} tile ${t + 1} (nonogram play)`, true); }
  });
  console.log(`${name}: ${M.levels.length} levels solved, ${taps} taps`);
  const t0 = Date.now(); let slow = 0;
  for (let i = 0; i < 30; i++) { const t = Date.now(); play(M.makeEndless(seeded(hash(`endless:${name}:${i}`)), i), `endless ${i + 1}`); slow = Math.max(slow, Date.now() - t); }
  console.log(`${name}: 30 endless puzzles made and solved, slowest ${slow} ms`);
}
// House calls: every kind of pattern at every size.
{
  const M = await import('../glass.js'); let n = 0, slow = 0, fell = 0; const first = JSON.stringify(M.makeLevel(0).pane);
  for (const style of ['rosette', 'panel', 'crest']) for (const N of [7, 8, 9, 10, 12]) for (let k = 0; k < 8; k++) {
    const t = Date.now(), p = M.makeJob(seeded(hash(`job:${style}:${N}:${k}`)), { N, style, hard: N >= 9 }); slow = Math.max(slow, Date.now() - t); n++;
    if (p.N !== N || JSON.stringify(p.pane) === first) { fell++; continue; }
    const g = new M.Game(p, null, quiet); g.switchMode = true; let slips = 0; g.onMistake = () => slips++;
    for (let i = 0; i < 2000 && !g.won; i++) { const a = g.autoStep(); if (!a) break; g.tool = a.want; g.tap(a.x, a.y); g.release(); }
    if (!g.won || slips) { bad++; console.log(`STUCK job ${style} ${N} ${k}`); }
  }
  console.log(`house calls: ${n} made and solved, slowest ${slow} ms, ${fell} fell back to the first level`);
  if (fell) bad++;
}
process.exit(bad ? 1 : 0);
