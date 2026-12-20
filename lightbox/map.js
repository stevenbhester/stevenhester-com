// THE TOWN MAP: the whole town on one canvas, seen from above and to one side. Drag to look around; tap a building to
// go and work on it, or a home with a letter over it to take a house call.
//
// Every building is drawn small from the same faces town.js builds for the big turning view, flattened by a fixed
// camera and painted back to front, then kept as a picture until its windows change. Districts open one after another;
// a locked one lies under cloud. The town fills with life as buildings are restored: people on the roads, smoke,
// flags, the windmill turning, the lighthouse sweeping, trains, planes, boats and birds.
import * as town from './town.js';
import { seeded, hash } from './util.js';

const D = Math.PI / 180, TAU = Math.PI * 2;
const VIEW = -32 * D, TILT = 28 * D, CV = Math.cos(VIEW), SV = Math.sin(VIEW), CT = Math.cos(TILT), ST = Math.sin(TILT);
const MINI = 0.4;                       // how big a building is on the map, against its size in the turning view
export const MAP = { w: 860, h: 1500 };

// Districts, each a set of buildings (by chapter number) that opens together.
export const DISTRICTS = [
  { name: 'The Green', b: [0, 1, 2], at: [400, 1235], r: [330, 250] },
  { name: 'The Shore', b: [3, 4, 5], at: [215, 800], r: [250, 290] },
  { name: 'High Town', b: [6, 7], at: [668, 860], r: [200, 250] },
  { name: 'Market Quarter', b: [8, 9, 10], at: [450, 520], r: [330, 200] },
  { name: 'The Heights', b: [11, 12, 13], at: [430, 215], r: [440, 190] },
];
export const districtOf = k => DISTRICTS.findIndex(d => d.b.includes(k));
// Where each building stands (the middle of its plot), and a short name for its label.
const SITE = [
  [245, 1340, 'Gingerbread House'], [575, 1300, 'Village Chapel'], [400, 1130, 'Old Schoolhouse'],
  [105, 935, 'Lighthouse'], [335, 870, 'Sandstone Mosque'], [185, 650, 'Skyharbour'],
  [640, 985, 'Town Hall'], [700, 745, 'Great Cathedral'],
  [455, 665, 'Corner Bakery'], [285, 445, 'Windmill'], [580, 470, 'Grand Station'],
  [140, 250, 'Observatory'], [420, 215, 'Playhouse'], [705, 235, 'Conservatory'],
];
// Roads: junctions after the buildings, then which points join. People walk these.
const JUNC = [[405, 1260], [440, 1010], [480, 815], [430, 565], [420, 345]];
const NODE = [...SITE.map(([x, y]) => [x, y + 46]), ...JUNC];
const J = n => SITE.length + n;
const ROAD = [[0, J(0)], [1, J(0)], [2, J(0)], [J(0), J(1)], [2, J(1)], [J(1), 4], [4, 3], [4, 5], [J(1), 6], [6, 7], [J(1), J(2)], [J(2), 8], [J(2), 7],
  [8, J(3)], [J(3), 10], [J(3), 9], [5, 9], [J(3), J(4)], [J(4), 11], [J(4), 12], [J(4), 13], [10, 13]];
const nodeDistrict = n => (n < SITE.length ? districtOf(n) : [0, 0, 2, 3, 4][n - SITE.length]);
// Homes, for house calls: [x, y, district].
export const HOMES = [
  [120, 1250, 0], [330, 1210, 0], [520, 1180, 0], [690, 1380, 0], [100, 1420, 0], [420, 1420, 0], [250, 1085, 0],
  [470, 905, 1], [260, 1010, 1], [400, 720, 1], [60, 560, 1], [330, 610, 1],
  [800, 1080, 2], [545, 870, 2], [800, 860, 2], [560, 690, 2],
  [160, 420, 3], [420, 430, 3], [720, 560, 3], [610, 620, 3], [330, 545, 3],
  [280, 300, 4], [560, 300, 4], [300, 120, 4], [570, 115, 4], [800, 330, 4],
];
const RAIL = [[900, 395], [720, 500], [582, 535], [420, 585], [200, 520], [-40, 430]];   // the line through Grand Station
const WATER = { x: -70, y: 930, rx: 250, ry: 360 };

/* ── a building, small ── */
const hexOf = bg => { const m = /#[0-9a-f]{3,8}\b/i.exec(bg); return m ? m[0] : '#cccccc'; };
const bandsOf = bg => { const m = /^repeating-linear-gradient\(0deg,\s*(#[0-9a-f]+) 0 (\d+)px,\s*(#[0-9a-f]+)/i.exec(bg); return m ? { a: m[1], b: m[3], h: +m[2] } : null; };
// A point on a face (x across, y down, from its middle) to a point on the map picture, with how near it is.
function placer(f) {
  const cr = Math.cos(f.roll * D), sr = Math.sin(f.roll * D), cp = Math.cos(f.pitch * D), sp = Math.sin(f.pitch * D), cy = Math.cos(f.yaw * D), sy = Math.sin(f.yaw * D);
  return (lx, ly) => {
    const x0 = lx * cr - ly * sr, y0 = lx * sr + ly * cr;
    const y1 = y0 * cp, z1 = y0 * sp;
    return project(x0 * cy + z1 * sy + f.cx, y1 - f.cy, -x0 * sy + z1 * cy + f.cz);
  };
}
// From the building's own space (x right, y down, z toward the front) to the picture.
function project(X, Y, Z) {
  const x = X * CV + Z * SV, z = -X * SV + Z * CV;
  return [x * MINI, (Y * CT + z * ST) * MINI, -Y * ST + z * CT];
}
export const lift = (x, y, z) => project(x, -y, z);   // the same, with y measured up from the ground
function shapeOf(o) {
  const x = o.u - o.w / 2, y = -o.v - o.h / 2, w = o.w, h = o.h;
  if (o.shape === 'round') return Array.from({ length: 14 }, (_, k) => [o.u + Math.cos(k / 14 * TAU) * w / 2, -o.v + Math.sin(k / 14 * TAU) * h / 2]);
  if (o.shape === 'arch') { const r = w / 2, top = Array.from({ length: 7 }, (_, k) => [o.u - Math.cos(k / 6 * Math.PI) * r, y + r - Math.sin(k / 6 * Math.PI) * r]); return [[x, y + h], ...top, [x + w, y + h]]; }
  if (o.shape === 'pointed') return [[0, 100], [0, 38], [8, 20], [24, 7], [50, 0], [76, 7], [92, 20], [100, 38], [100, 100]].map(([a, b]) => [x + a / 100 * w, y + b / 100 * h]);
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}
const cache = new Map();
// The picture of building k. `lit(slot)` says what each window shows: a colour, or null for broken glass.
function sprite(k, B, lit, key, dpr) {
  const id = `${k}:${key}:${dpr}`; if (cache.has(id)) return cache.get(id);
  const items = [];
  for (const f of B.faces) {
    if (f.tag === 'sail') continue;
    const P = placer(f), cp = Math.cos(f.pitch * D), sp = Math.sin(f.pitch * D);
    // Which way the face looks, to drop walls seen from behind and to shade the rest.
    const nx = cp * Math.sin(f.yaw * D), ny = -sp, nz = cp * Math.cos(f.yaw * D), near = -ny * ST + (-nx * SV + nz * CV) * CT;
    if (f.wall && near <= 0.02) continue;
    let pts = [[-f.w / 2, -f.h / 2], [f.w / 2, -f.h / 2], [f.w / 2, f.h / 2], [-f.w / 2, f.h / 2]];
    if (f.clip) { const m = [...f.clip.matchAll(/([\d.]+)%?\s+([\d.]+)%?/g)]; if (m.length >= 3) pts = m.map(q => [(+q[1] / 100 - 0.5) * f.w, (+q[2] / 100 - 0.5) * f.h]); }
    const flatDown = f.pitch > 60, dark = f.shade + (flatDown ? 0 : 0.34 * (1 - Math.max(0, Math.cos((f.yaw + VIEW / D + 40) * D))) + (f.pitch ? 0.05 : 0));
    const mid = P(0, 0);
    items.push({ f, P, pts, dark, z: flatDown && f.cy < 4 ? -1e6 : mid[2] });
  }
  items.sort((a, b) => a.z - b.z);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const it of items) { it.poly = it.pts.map(([a, b]) => it.P(a, b)); for (const [x, y] of it.poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } }
  const pad = 8, w = Math.ceil(x1 - x0) + pad * 2, h = Math.ceil(y1 - y0) + pad * 2;
  const cv = document.createElement('canvas'); cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(h * dpr);
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, (pad - x0) * dpr, (pad - y0) * dpr); c.lineJoin = 'round';
  const path = poly => { c.beginPath(); poly.forEach(([x, y], n) => (n ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
  for (const it of items) {
    const { f } = it, bands = bandsOf(f.bg);
    path(it.poly); c.fillStyle = hexOf(f.bg); c.fill();
    if (bands && it.pts.length === 4) {
      // Stripes across the face (the lighthouse): a band at a time, following the face's sides.
      const [tl, tr, br, bl] = it.pts, at = (t, e) => { const l = [tl[0] + (bl[0] - tl[0]) * t, tl[1] + (bl[1] - tl[1]) * t], r = [tr[0] + (br[0] - tr[0]) * t, tr[1] + (br[1] - tr[1]) * t]; return e ? r : l; };
      c.fillStyle = bands.b;
      for (let y = f.h - bands.h * 2; y > -bands.h; y -= bands.h * 2) {
        const t0 = Math.max(0, y / f.h), t1 = Math.min(1, (y + bands.h) / f.h); if (t1 <= t0) continue;
        path([at(t0, 0), at(t0, 1), at(t1, 1), at(t1, 0)].map(([a, b]) => it.P(a, b))); c.fill();
      }
    }
    if (it.dark > 0.01) { path(it.poly); c.fillStyle = `rgba(30,20,50,${Math.min(0.6, it.dark)})`; c.fill(); }
    path(it.poly); c.strokeStyle = 'rgba(43,37,53,.28)'; c.lineWidth = 0.6; c.stroke();
    for (const o of f.wins) {
      const col = lit(o.n), poly = shapeOf(o).map(([a, b]) => it.P(a, b));
      if (col && col !== 'plain') { c.save(); c.shadowColor = col; c.shadowBlur = 7; path(poly); c.fillStyle = col; c.fill(); c.restore(); path(poly); c.fillStyle = 'rgba(255,255,255,.28)'; c.fill(); }
      else { path(poly); c.fillStyle = col === 'plain' ? '#dfeaf2' : '#2b2535'; c.fill(); }
      path(poly); c.strokeStyle = '#2b2535'; c.lineWidth = 1; c.stroke();
    }
  }
  const out = { cv, ax: pad - x0, ay: pad - y0, w, h, top: y0 };
  cache.set(id, out); return out;
}

/* ── the town ── */
const SKIN = ['#f2c9a0', '#d9a273', '#a86b42', '#7a4a2a', '#ffe0c2'], CLOTH = ['#ff5d5d', '#4d8dff', '#35c27a', '#ffc53d', '#a26bf5', '#ff8a3d', '#5fd4d0', '#ffb3c1', '#3b3f6b'];
const HOUSE = [['#fff1dc', '#e2483b'], ['#ffe3ef', '#7a5a3a'], ['#e3f3ff', '#4d6fa8'], ['#fff7c9', '#c9573c'], ['#e9ffe3', '#5b6b88'], ['#f3e6ff', '#8a5a9a']];

// model: { glass: chapters, solved(i), calls, jobs: [{ n, home }], served: { home: colour }, focus: k, onPick(what) }
export function create(stage, model) {
  const cv = document.createElement('canvas'); cv.className = 'mapcv'; stage.appendChild(cv);
  const ctx = cv.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const T = { raf: 0, t: 0, cam: { x: 0, y: 0 }, vel: { x: 0, y: 0 }, drag: null, zoom: 1, vw: 0, vh: 0, last: 0, hits: [], dead: false, glide: null };
  // What is known about each building.
  const open = DISTRICTS.map((d, n) => n === 0 || DISTRICTS[n - 1].b.every(k => done(k)) || d.b.some(k => model.levels(k).some(l => model.solved(l.i))));
  function done(k) { const L = model.levels(k); return L.length > 0 && L.every(l => model.solved(l.i)); }
  const B = SITE.map(([x, y, short], k) => {
    const L = model.levels(k); if (!L.length) return null;
    const b = town.building(k, L, () => ''), fixed = L.filter(l => model.solved(l.i)).length, glass = model.glass(k);
    const key = b.slots.map(s => (s.i == null ? 'p' : model.solved(s.i) ? '1' : '0')).join('');
    const sp = sprite(k, b, n => { const s = b.slots[n]; return s.i == null ? 'plain' : model.solved(s.i) ? glass[n % glass.length] : null; }, key, dpr);
    return { k, x, y, short, b, sp, total: L.length, fixed, done: fixed === L.length, d: districtOf(k), open: open[districtOf(k)] };
  });
  const restored = B.filter(b => b && b.done).map(b => b.k), has = k => restored.includes(k), life = restored.length;
  // People: they set out from restored buildings and keep to the roads of open districts.
  const adj = NODE.map(() => []); ROAD.forEach(([a, b]) => { if (open[nodeDistrict(a)] && open[nodeDistrict(b)]) { adj[a].push(b); adj[b].push(a); } });
  const R = seeded(hash('town-life'));
  const starts = restored.length ? restored : []; const servedHomes = Object.keys(model.served || {}).length;
  const folk = Array.from({ length: starts.length ? Math.min(46, 2 + life * 4 + Math.min(10, servedHomes)) : 0 }, (_, n) => {
    const a = starts[n % starts.length], b = adj[a][Math.floor(R() * adj[a].length)];
    return b == null ? null : { a, b, u: R(), sp: 13 + R() * 9, skin: SKIN[Math.floor(R() * SKIN.length)], cloth: CLOTH[Math.floor(R() * CLOTH.length)], ph: R() * TAU, side: (R() - 0.5) * 12, kid: R() < 0.22 };
  }).filter(Boolean);
  const birds = Array.from({ length: Math.min(12, life * 2) }, () => ({ cx: 100 + R() * 660, cy: 200 + R() * 1100, r: 40 + R() * 90, sp: (0.25 + R() * 0.3) * (R() < 0.5 ? 1 : -1), ph: R() * TAU }));
  // Trees, kept off the plots, the roads and the water.
  const trees = []; { const Rt = seeded(hash('trees'));
    for (let n = 0; n < 900 && trees.length < 120; n++) {
      const x = 20 + Rt() * (MAP.w - 40), y = 60 + Rt() * (MAP.h - 90);
      if (SITE.some(([a, b]) => Math.hypot((x - a) / 1.5, y - b + 10) < 78) || HOMES.some(([a, b]) => Math.hypot(x - a, y - b) < 34)) continue;
      if (Math.hypot((x - WATER.x) / (WATER.rx + 16), (y - WATER.y) / (WATER.ry + 16)) < 1) continue;
      if (ROAD.some(([a, b]) => segDist(x, y, NODE[a], NODE[b]) < 20) || RAIL.some((p, i) => i && segDist(x, y, RAIL[i - 1], p) < 18)) continue;
      trees.push({ x, y, s: 0.7 + Rt() * 0.6, kind: Rt() < 0.3 ? 1 : 0, hue: Rt() });
    } }
  // Cloud over each locked district. It never covers a building or home in a district that is already open: a cloud
  // reaching over the boundary once hid Skyharbour under the Market Quarter, and the Shore could not be finished.
  const fresh = DISTRICTS.map((d, n) => n > 0 && open[n] && model.seen && !model.seen[n]);
  const clear = []; B.forEach(b => { if (b && b.open && !fresh[b.d]) clear.push({ x0: b.x - 100, x1: b.x + 100, y0: b.y - b.sp.ay - 16, y1: b.y + 84 }); });
  HOMES.forEach(([x, y, d]) => { if (open[d] && !fresh[d]) clear.push({ x0: x - 30, x1: x + 30, y0: y - 60, y1: y + 18 }); });
  const covers = p => clear.some(c => { const dx = Math.max(c.x0 - p.x, 0, p.x - c.x1), dy = Math.max(c.y0 - p.y, 0, p.y - c.y1) / 0.62; return Math.hypot(dx, dy) < p.r * 0.92; });
  const puffs = DISTRICTS.map((d, n) => { const Rp = seeded(hash('fog' + n)); return Array.from({ length: 46 }, () => { const a = Rp() * TAU, m = Math.sqrt(Rp()); return { x: d.at[0] + Math.cos(a) * d.r[0] * m, y: d.at[1] + Math.sin(a) * d.r[1] * m, r: 46 + Rp() * 50, ph: Rp() * TAU, a }; }).filter(p => !covers(p)); });
  // A district open now that the player has not yet seen open (`fresh`): its cloud rolls away the first time the map shows it.
  const revealQ = fresh.map((f, n) => (f ? n : -1)).filter(n => n >= 0);

  function size() {
    const r = stage.getBoundingClientRect(); T.vw = r.width; T.vh = r.height;
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
    // Close enough to read the labels, and never so far out that the map's edge shows.
    T.zoom = Math.max(0.72, Math.min(1.25, r.width / 430), r.width / MAP.w, r.height / MAP.h);
    clamp();
  }
  function clamp() {
    const w = T.vw / T.zoom, h = T.vh / T.zoom;
    T.cam.x = Math.max(0, Math.min(MAP.w - w, T.cam.x)); T.cam.y = Math.max(0, Math.min(MAP.h - h, T.cam.y));
  }
  const centreOn = (x, y) => ({ x: x - T.vw / T.zoom / 2, y: y - T.vh / T.zoom / 2 });
  size();
  { const cur = B[model.focus], f = (cur && !cur.done ? cur : null) || B.find(b => b && b.open && !b.done) || cur || B[0]; const to = centreOn(f.x, f.y - 30); T.cam = { x: to.x, y: to.y + (model.arrive ? 140 : 0) }; clamp(); if (model.arrive) T.glide = { from: { ...T.cam }, to, u: 0 }; }
  // The reveal: [district, time since it began]. The camera goes to the district, the cloud parts, a banner pops.
  if (revealQ.length) { const d = DISTRICTS[revealQ[0]]; T.reveal = { n: revealQ[0], t: -0.35 }; const to = centreOn(d.at[0], d.at[1]); T.glide = { from: { ...T.cam }, to, u: 0 }; }

  /* ── drawing ── */
  const ground = document.createElement('canvas'); ground.width = MAP.w * 1.5; ground.height = MAP.h * 1.5;
  { const g = ground.getContext('2d'); g.scale(1.5, 1.5); paintGround(g); }
  function paintGround(g) {
    const grad = g.createLinearGradient(0, 0, 0, MAP.h); grad.addColorStop(0, '#bfe6a0'); grad.addColorStop(0.5, '#a9dc8a'); grad.addColorStop(1, '#9bd47c');
    g.fillStyle = grad; g.fillRect(-40, -40, MAP.w + 80, MAP.h + 80);
    // Soft patches of meadow.
    const Rg = seeded(hash('meadow'));
    for (let n = 0; n < 70; n++) { g.fillStyle = `rgba(${Rg() < 0.5 ? '255,255,210' : '70,150,80'},${0.05 + Rg() * 0.07})`; g.beginPath(); g.ellipse(Rg() * MAP.w, Rg() * MAP.h, 40 + Rg() * 90, 20 + Rg() * 40, 0, 0, TAU); g.fill(); }
    // The sea, with sand round it.
    g.fillStyle = '#f1dfa8'; g.beginPath(); g.ellipse(WATER.x, WATER.y, WATER.rx + 22, WATER.ry + 22, 0, 0, TAU); g.fill();
    const sea = g.createRadialGradient(WATER.x, WATER.y, 40, WATER.x, WATER.y, WATER.ry); sea.addColorStop(0, '#4aa3d8'); sea.addColorStop(1, '#7cc9ea');
    g.fillStyle = sea; g.beginPath(); g.ellipse(WATER.x, WATER.y, WATER.rx, WATER.ry, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; g.setLineDash([14, 10]); g.beginPath(); g.ellipse(WATER.x, WATER.y, WATER.rx - 6, WATER.ry - 6, 0, 0, TAU); g.stroke(); g.setLineDash([]);
    // The railway.
    const line = () => { g.beginPath(); RAIL.forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y))); };
    g.lineJoin = g.lineCap = 'round';
    line(); g.strokeStyle = '#b9ad96'; g.lineWidth = 13; g.stroke();
    line(); g.strokeStyle = '#6e6259'; g.lineWidth = 7; g.setLineDash([2, 6]); g.stroke(); g.setLineDash([]);
    line(); g.strokeStyle = '#8d939e'; g.lineWidth = 1.5; g.stroke();
    // Roads.
    const roads = () => { g.beginPath(); ROAD.forEach(([a, b]) => { g.moveTo(NODE[a][0], NODE[a][1]); g.lineTo(NODE[b][0], NODE[b][1]); }); HOMES.forEach(([x, y]) => { const n = nearestRoad(x, y + 10); g.moveTo(x, y + 10); g.lineTo(n[0], n[1]); }); };
    roads(); g.strokeStyle = '#cdb98f'; g.lineWidth = 19; g.stroke();
    roads(); g.strokeStyle = '#f0dfb8'; g.lineWidth = 14; g.stroke();
    JUNC.forEach(([x, y]) => { g.fillStyle = '#cdb98f'; g.beginPath(); g.ellipse(x, y, 30, 17, 0, 0, TAU); g.fill(); g.fillStyle = '#f0dfb8'; g.beginPath(); g.ellipse(x, y, 26, 14, 0, 0, TAU); g.fill(); g.fillStyle = '#9ad6ff'; g.beginPath(); g.ellipse(x, y, 9, 5, 0, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); });
    // District names, written on the grass.
    g.textAlign = 'center'; g.font = '700 15px Fredoka, ui-rounded, system-ui, sans-serif';
    DISTRICTS.forEach(d => { g.fillStyle = 'rgba(40,90,50,.32)'; g.fillText(d.name.toUpperCase().split('').join(' '), d.at[0], d.at[1] + d.r[1] * 0.14); });
  }
  function nearestRoad(x, y) { let best = null, bd = 1e9; ROAD.forEach(([a, b]) => { const p = segPoint(x, y, NODE[a], NODE[b]), d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; best = p; } }); return best; }

  const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
  function drawTree(t) {
    ctx.fillStyle = 'rgba(40,70,40,.18)'; ctx.beginPath(); ctx.ellipse(t.x, t.y, 9 * t.s, 4 * t.s, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8a5a34'; ctx.fillRect(t.x - 1.5 * t.s, t.y - 9 * t.s, 3 * t.s, 9 * t.s);
    const sway = Math.sin(T.t * 0.9 + t.x) * 0.6;
    if (t.kind) { ctx.fillStyle = t.hue < 0.5 ? '#2f9a62' : '#3aa86e'; ctx.beginPath(); ctx.moveTo(t.x + sway, t.y - 30 * t.s); ctx.lineTo(t.x + 9 * t.s, t.y - 7 * t.s); ctx.lineTo(t.x - 9 * t.s, t.y - 7 * t.s); ctx.closePath(); ctx.fill(); }
    else { ctx.fillStyle = t.hue < 0.33 ? '#4fb86a' : t.hue < 0.66 ? '#63c476' : '#3fa65e'; ctx.beginPath(); ctx.arc(t.x + sway, t.y - 16 * t.s, 10 * t.s, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.beginPath(); ctx.arc(t.x - 3 * t.s + sway, t.y - 19 * t.s, 4.5 * t.s, 0, TAU); ctx.fill(); }
  }
  function drawHome(h, n) {
    const [x, y] = h, served = model.served && model.served[n], [wall, roof] = HOUSE[n % HOUSE.length], job = model.jobs.find(j => j.home === n);
    ctx.fillStyle = 'rgba(40,70,40,.2)'; ctx.beginPath(); ctx.ellipse(x + 2, y + 9, 24, 9, 0, 0, TAU); ctx.fill();
    // Front wall, side wall, roof.
    ctx.fillStyle = wall; ctx.beginPath(); ctx.moveTo(x - 17, y - 14); ctx.lineTo(x + 5, y - 9); ctx.lineTo(x + 5, y + 10); ctx.lineTo(x - 17, y + 5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shadeHex(wall, 0.2); ctx.beginPath(); ctx.moveTo(x + 5, y - 9); ctx.lineTo(x + 19, y - 16); ctx.lineTo(x + 19, y + 2); ctx.lineTo(x + 5, y + 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = roof; ctx.beginPath(); ctx.moveTo(x - 20, y - 13); ctx.lineTo(x - 5, y - 27); ctx.lineTo(x + 9, y - 22); ctx.lineTo(x + 7, y - 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shadeHex(roof, 0.22); ctx.beginPath(); ctx.moveTo(x + 9, y - 22); ctx.lineTo(x + 22, y - 17); ctx.lineTo(x + 7, y - 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7a4a22'; ctx.fillRect(x - 3, y - 1, 5, 9.5);
    // Its window: dark until a house call puts glass in it.
    if (served) { ctx.save(); ctx.shadowColor = served; ctx.shadowBlur = 8; ctx.fillStyle = served; ctx.fillRect(x - 13, y - 7, 7, 7); ctx.restore(); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x - 13, y - 7, 3.5, 3.5); }
    else { ctx.fillStyle = '#5b6478'; ctx.fillRect(x - 13, y - 7, 7, 7); }
    ctx.strokeStyle = '#2b2535'; ctx.lineWidth = 1; ctx.strokeRect(x - 13, y - 7, 7, 7);
    if (served) { [[-19, 9], [-13, 11], [10, 11]].forEach(([a, b], q) => { ctx.fillStyle = ['#ff5d5d', '#ffc53d', '#a26bf5'][(q + n) % 3]; ctx.beginPath(); ctx.arc(x + a, y + b, 2.2, 0, TAU); ctx.fill(); }); smoke(x + 12, y - 24, n); }
    if (job && open[h[2]]) {
      // A letter over the door: someone here wants a window.
      const by = y - 44 + Math.sin(T.t * 3 + n) * 3;
      ctx.fillStyle = 'rgba(43,37,53,.2)'; rr(x - 13, by - 8 + 3, 26, 22, 8); ctx.fill();
      ctx.fillStyle = '#fff'; rr(x - 13, by - 10, 26, 22, 8); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - 4, by + 11); ctx.lineTo(x, by + 17); ctx.lineTo(x + 4, by + 11); ctx.fill();
      ctx.fillStyle = '#ff7a59'; rr(x - 8, by - 5, 16, 11, 2.5); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x - 8, by - 4.5); ctx.lineTo(x, by + 1.5); ctx.lineTo(x + 8, by - 4.5); ctx.stroke();
      T.hits.push({ x: x - 24, y: by - 14, w: 48, h: 70, what: { type: 'job', n: job.n } });
    } else if (open[h[2]]) T.hits.push({ x: x - 22, y: y - 28, w: 44, h: 40, what: { type: 'home', n, served: !!served } });
  }
  function smoke(x, y, seed) {
    for (let q = 0; q < 3; q++) { const u = ((T.t * 0.22 + q / 3 + seed * 0.37) % 1); ctx.fillStyle = `rgba(255,255,255,${0.55 * (1 - u)})`; ctx.beginPath(); ctx.arc(x + Math.sin(u * 5 + seed) * 4 + u * 7, y - u * 34, 3 + u * 6, 0, TAU); ctx.fill(); }
  }
  function drawPerson(p) {
    const A = NODE[p.a], Bn = NODE[p.b], x = A[0] + (Bn[0] - A[0]) * p.u, y = A[1] + (Bn[1] - A[1]) * p.u, len = Math.hypot(Bn[0] - A[0], Bn[1] - A[1]) || 1;
    const ox = -(Bn[1] - A[1]) / len * p.side * 0.5, oy = (Bn[0] - A[0]) / len * p.side * 0.35, s = p.kid ? 0.72 : 1, bob = Math.abs(Math.sin(T.t * 7 + p.ph)) * 1.6;
    const px = x + ox, py = y + oy;
    ctx.fillStyle = 'rgba(43,37,53,.2)'; ctx.beginPath(); ctx.ellipse(px, py + 1, 4 * s, 1.8 * s, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = p.cloth; rr(px - 2.6 * s, py - 9 * s - bob, 5.2 * s, 8 * s, 2 * s); ctx.fill();
    ctx.fillStyle = p.skin; ctx.beginPath(); ctx.arc(px, py - 11.5 * s - bob, 2.9 * s, 0, TAU); ctx.fill();
    return py;
  }
  function drawBuilding(b) {
    const { sp, x, y, k } = b, info = b.b, target = b.open && !b.done && k === T.target;
    // Its plot: grey cobbles until it is restored, then its own colours.
    ctx.fillStyle = b.done ? info.ring : '#c9c2b4'; ctx.beginPath(); ctx.ellipse(x, y + 8, 92, 46, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = b.done ? info.ground : '#ddd6c8'; ctx.beginPath(); ctx.ellipse(x, y + 8, 80, 39, 0, 0, TAU); ctx.fill();
    if (target) { const u = (T.t * 0.7) % 1; ctx.strokeStyle = `rgba(255,150,40,${0.9 * (1 - u)})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(x, y + 8, 92 + u * 26, 46 + u * 13, 0, 0, TAU); ctx.stroke(); }
    ctx.drawImage(sp.cv, x - sp.ax, y - sp.ay, sp.w, sp.h);
    // Worn and grey until work begins; it brightens as windows go in.
    if (!b.done && b.open) { /* drawn bright: the dark windows say enough */ }
    extras(b);
  }
  const hitBuilding = b => { const { sp, x, y, k } = b; T.hits.push({ x: x - Math.max(sp.ax, 60), y: y - sp.ay, w: Math.max(sp.w, 120), h: sp.ay + 76, what: { type: 'building', k } }); };
  // Its name and progress, drawn after everything else so no tree or roof hides it.
  function drawLabel(b) {
    const { x, y } = b;
    const text = b.short, sub = b.done ? '✓ restored' : `${b.fixed} of ${b.total}`;
    ctx.font = '700 12px Fredoka, ui-rounded, system-ui, sans-serif'; const w = Math.max(ctx.measureText(text).width, 54) + 18, ly = y + 40;
    ctx.fillStyle = 'rgba(43,37,53,.22)'; rr(x - w / 2, ly + 3, w, 32, 11); ctx.fill();
    ctx.fillStyle = b.done ? '#35c27a' : '#fffaf0'; rr(x - w / 2, ly, w, 32, 11); ctx.fill();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = b.done ? '#fff' : '#3b3346'; ctx.fillText(text, x, ly + 11);
    ctx.font = '600 9.5px Fredoka, ui-rounded, system-ui, sans-serif'; ctx.fillStyle = b.done ? 'rgba(255,255,255,.9)' : '#8b8296';
    if (b.done) ctx.fillText(sub, x, ly + 23);
    else { const bw = w - 44; ctx.fillStyle = '#e6dccb'; rr(x - w / 2 + 8, ly + 20, bw, 6, 3); ctx.fill(); if (b.fixed) { ctx.fillStyle = '#ffb02e'; rr(x - w / 2 + 8, ly + 20, Math.max(6, bw * b.fixed / b.total), 6, 3); ctx.fill(); } ctx.fillStyle = '#8b8296'; ctx.textAlign = 'right'; ctx.fillText(`${b.fixed}/${b.total}`, x + w / 2 - 7, ly + 23.5); }
  }
  // What a restored building does: this is the town coming to life.
  function extras(b) {
    const { x, y, k } = b, info = b.b, at = (X, Y, Z) => { const p = lift(X, Y, Z); return [x + p[0], y + p[1]]; };
    if (k === 9) {   // the windmill's sails turn once it is mended
      const [hx, hy] = at(...info.sails), a = b.done ? T.t * 0.8 : 0.5;
      ctx.save(); ctx.translate(hx, hy); ctx.transform(CV, -SV * ST, 0, CT, 0, 0); ctx.rotate(a);
      for (let q = 0; q < 4; q++) { ctx.rotate(Math.PI / 2); ctx.fillStyle = '#7a5a3a'; ctx.fillRect(-1.2, 0, 2.4, 50); ctx.fillStyle = b.done ? '#fbf3e0' : '#cfc8b8'; ctx.fillRect(1.5, 9, 9, 40); ctx.strokeStyle = 'rgba(122,90,58,.6)'; ctx.lineWidth = 0.6; for (let s = 13; s < 49; s += 6) { ctx.beginPath(); ctx.moveTo(1.5, s); ctx.lineTo(10.5, s); ctx.stroke(); } }
      ctx.restore(); ctx.fillStyle = '#5a3a22'; ctx.beginPath(); ctx.arc(hx, hy, 2.6, 0, TAU); ctx.fill();
    }
    if (!b.done) return;
    // A flag on top.
    const fx = x, fy = y + b.sp.top - 2, col = model.glass(k)[0];
    ctx.strokeStyle = '#3b3346'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(fx, fy + 4); ctx.lineTo(fx, fy - 13); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(fx, fy - 13); for (let q = 0; q <= 6; q++) ctx.lineTo(fx + q * 2.4, fy - 13 + Math.sin(T.t * 6 + q * 0.9) * 1.4 * (q / 6)); for (let q = 6; q >= 0; q--) ctx.lineTo(fx + q * 2.4, fy - 6 + Math.sin(T.t * 6 + q * 0.9) * 1.4 * (q / 6)); ctx.closePath(); ctx.fill();
    if (info.smoke) { const [sx, sy] = at(...info.smoke); smoke(sx, sy, k); }
    if (k === 0) { const [sx, sy] = at(50, 222, -30); smoke(sx, sy, 3); }
    if (k === 1 || k === 2) {   // bells: notes drift up from the tower
      for (let q = 0; q < 2; q++) { const u = (T.t * 0.3 + q * 0.5 + k) % 1; ctx.font = '700 11px system-ui'; ctx.fillStyle = `rgba(59,51,70,${0.7 * (1 - u)})`; ctx.fillText(q ? '♪' : '♫', x + (k === 1 ? 44 : 0) + Math.sin(u * 6 + q) * 8, y + b.sp.top + 20 - u * 30); }
    }
    if (k === 3) {   // the lighthouse sweeps
      const [lx, ly] = at(0, 328, 0), a = T.t * 0.9;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const dir of [0, Math.PI]) { const c = Math.cos(a + dir), s = Math.sin(a + dir) * 0.45, g = ctx.createLinearGradient(lx, ly, lx + c * 150, ly + s * 150); g.addColorStop(0, 'rgba(255,240,170,.75)'); g.addColorStop(1, 'rgba(255,240,170,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + c * 150 - s * 26, ly + s * 150 + c * 12); ctx.lineTo(lx + c * 150 + s * 26, ly + s * 150 - c * 12); ctx.closePath(); ctx.fill(); }
      ctx.restore();
    }
    if (k === 11) { for (let q = 0; q < 7; q++) { const tw = 0.5 + 0.5 * Math.sin(T.t * 2.4 + q * 1.7); ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.6 * tw})`; star(x - 60 + q * 22 + (q % 2) * 6, y + b.sp.top - 16 - (q * 37 % 30), 2 + tw * 1.6); } }
    if (k === 12) {   // spotlights at the playhouse
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      [[-30, 0.9], [34, -0.7]].forEach(([dx, ph]) => { const a = Math.sin(T.t * 0.8 + ph) * 0.45, bx = x + dx, by = y + 12; ctx.fillStyle = 'rgba(255,235,160,.22)'; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.sin(a - 0.12) * 150, by - Math.cos(a - 0.12) * 150); ctx.lineTo(bx + Math.sin(a + 0.12) * 150, by - Math.cos(a + 0.12) * 150); ctx.closePath(); ctx.fill(); });
      ctx.restore();
    }
    if (k === 13) { for (let q = 0; q < 6; q++) { const a = T.t * (0.5 + q * 0.07) + q * 1.3, bx = x + Math.cos(a) * (50 + q * 7), by = y - 20 + Math.sin(a * 1.3) * 26 - q * 4, flap = Math.abs(Math.sin(T.t * 11 + q)); ctx.fillStyle = ['#ff8a3d', '#a26bf5', '#ff5d5d', '#4d8dff', '#ffc53d', '#ffb3c1'][q]; ctx.beginPath(); ctx.ellipse(bx - 2, by, 2.4 * flap + 0.4, 2.6, 0, 0, TAU); ctx.ellipse(bx + 2, by, 2.4 * flap + 0.4, 2.6, 0, 0, TAU); ctx.fill(); } }
  }
  function star(x, y, r) { ctx.beginPath(); for (let q = 0; q < 8; q++) { const a = q * Math.PI / 4, m = q % 2 ? r * 0.4 : r; ctx.lineTo(x + Math.cos(a) * m, y + Math.sin(a) * m); } ctx.closePath(); ctx.fill(); }
  function along(path, u) {
    const lens = path.slice(1).map((p, n) => Math.hypot(p[0] - path[n][0], p[1] - path[n][1])), total = lens.reduce((a, b) => a + b, 0); let d = Math.max(0, Math.min(1, u)) * total;
    for (let n = 0; n < lens.length; n++) { if (d <= lens[n] || n === lens.length - 1) { const t = lens[n] ? d / lens[n] : 0; return [path[n][0] + (path[n + 1][0] - path[n][0]) * t, path[n][1] + (path[n + 1][1] - path[n][1]) * t, Math.atan2(path[n + 1][1] - path[n][1], path[n + 1][0] - path[n][0])]; } d -= lens[n]; }
    return [...path[0], 0];
  }
  // The train comes through once Grand Station is restored: in from the east, a stop at the platform, out to the west.
  function trainAt() {
    if (!has(10)) return null;
    const c = (T.t % 26) / 26, stop = 0.3;   // the platform is at about 0.3 of the way along
    const u = c < 0.32 ? (c / 0.32) * stop : c < 0.5 ? stop : stop + ((c - 0.5) / 0.5) * (1.12 - stop);
    return { u, moving: !(c >= 0.32 && c < 0.5) };
  }
  function drawTrain(tr) {
    [0, 1, 2].forEach(car => {
      const [x, y, a] = along(RAIL, tr.u - car * 0.052); if (tr.u - car * 0.052 > 1 || tr.u - car * 0.052 < 0) return;
      ctx.save(); ctx.translate(x, y - 5); ctx.rotate(a > Math.PI / 2 || a < -Math.PI / 2 ? a + Math.PI : a);
      ctx.fillStyle = 'rgba(43,37,53,.2)'; ctx.fillRect(-15, 5, 30, 4);
      ctx.fillStyle = car ? '#e2483b' : '#2f7a5a'; rr(-15, -8, 30, 13, 3); ctx.fill();
      ctx.fillStyle = car ? '#fff7ea' : '#256349'; ctx.fillRect(-15, -9, 30, 3);
      ctx.fillStyle = '#ffe9a8'; for (let q = -11; q < 12; q += 7) ctx.fillRect(q, -4, 4, 4);
      if (!car) { ctx.fillStyle = '#2b2535'; ctx.fillRect(-12, -15, 5, 7); }
      ctx.fillStyle = '#2b2535'; [-9, 9].forEach(q => { ctx.beginPath(); ctx.arc(q, 6, 2.6, 0, TAU); ctx.fill(); });
      ctx.restore();
      if (!car && tr.moving) smoke(x - 6, y - 20, 9);
    });
  }
  function drawSky() {
    // Birds.
    ctx.strokeStyle = 'rgba(59,51,70,.65)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
    for (const b of birds) { const a = T.t * b.sp + b.ph, x = b.cx + Math.cos(a) * b.r, y = b.cy + Math.sin(a) * b.r * 0.45 - 70, f = Math.sin(T.t * 9 + b.ph) * 2.6; ctx.beginPath(); ctx.moveTo(x - 5, y - f); ctx.quadraticCurveTo(x - 2, y - 2, x, y); ctx.quadraticCurveTo(x + 2, y - 2, x + 5, y - f); ctx.stroke(); }
    // A plane, once Skyharbour is open again: off the runway, out over the town, and away.
    if (has(5)) {
      const c = (T.t % 19) / 19; if (c < 0.62) {
        const u = c / 0.62, x = 150 + u * 900, lift = Math.min(1, u * 3.2) * 150 + u * 60, gy = 700 - u * 330, y = gy - lift, sc = 0.9 + u * 0.5;
        ctx.fillStyle = `rgba(43,37,53,${0.16 * (1 - u)})`; ctx.beginPath(); ctx.ellipse(x, gy + 6, 16 * sc, 5 * sc, 0, 0, TAU); ctx.fill();
        ctx.save(); ctx.translate(x, y); ctx.rotate(-0.34 + u * 0.1); ctx.scale(sc, sc);
        ctx.fillStyle = '#4d8dff'; ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(-10, 12); ctx.lineTo(-4, 12); ctx.lineTo(7, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff'; rr(-17, -4, 36, 8, 4); ctx.fill();
        ctx.fillStyle = '#ff5d5d'; ctx.beginPath(); ctx.moveTo(-17, -2); ctx.lineTo(-21, -12); ctx.lineTo(-14, -12); ctx.lineTo(-9, -3); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#4d8dff'; ctx.beginPath(); ctx.moveTo(-2, -2); ctx.lineTo(-8, -10); ctx.lineTo(-3, -10); ctx.lineTo(6, -2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#9ad6ff'; ctx.fillRect(10, -3, 5, 3);
        ctx.restore();
      }
    }
  }
  function drawBoats() {
    if (!has(3)) return;
    [[0.0, 0.52, 0.55], [2.4, 0.3, 0.8], [4.4, 0.7, 0.36]].forEach(([ph, rad, sp], q) => {
      const a = T.t * 0.06 * sp + ph, x = WATER.x + Math.cos(a) * WATER.rx * rad + 70, y = WATER.y + Math.sin(a) * WATER.ry * rad * 0.8, bob = Math.sin(T.t * 2 + q) * 1.2;
      if (x < 6) return;
      ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.ellipse(x, y + 4, 11, 2.4, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = ['#e2483b', '#ffc53d', '#35c27a'][q]; ctx.beginPath(); ctx.moveTo(x - 9, y - 1 + bob); ctx.lineTo(x + 9, y - 1 + bob); ctx.lineTo(x + 6, y + 4 + bob); ctx.lineTo(x - 6, y + 4 + bob); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x, y - 17 + bob); ctx.lineTo(x + 8, y - 2 + bob); ctx.lineTo(x, y - 2 + bob); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#3b3346'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y - 18 + bob); ctx.lineTo(x, y - 1 + bob); ctx.stroke();
    });
  }
  // `go`: how far the cloud has rolled away, 0 to 1. Each puff drifts out from the middle and thins.
  function drawFog(n, go = 0) {
    const d = DISTRICTS[n], prevName = DISTRICTS[n - 1].name, e = go * go, fade = 1 - Math.min(1, go * 1.15);
    const at = p => [p.x + Math.sin(T.t * 0.25 + p.ph) * 9 + Math.cos(p.a) * e * 420, p.y + Math.cos(T.t * 0.2 + p.ph) * 4 + Math.sin(p.a) * e * 260, p.r * (1 + go * 0.5)];
    if (fade <= 0) return;
    for (const p of puffs[n]) { const [x, y, r] = at(p); ctx.fillStyle = `rgba(206,222,238,${0.5 * fade})`; ctx.beginPath(); ctx.ellipse(x + 5, y + 9, r, r * 0.62, 0, 0, TAU); ctx.fill(); }
    for (const p of puffs[n]) { const [x, y, r] = at(p); ctx.fillStyle = `rgba(255,255,255,${0.93 * fade})`; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.62, 0, 0, TAU); ctx.fill(); }
    if (go > 0) return;
    const [x, y] = d.at; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 17px Fredoka, ui-rounded, system-ui, sans-serif'; const line = open[n - 1] ? `Restore ${prevName} to open` : 'Further off still'; ctx.font = '600 11.5px Fredoka, ui-rounded, system-ui, sans-serif'; const w = Math.max(150, ctx.measureText(line).width + 34);
    ctx.fillStyle = 'rgba(43,37,53,.18)'; rr(x - w / 2, y - 24 + 4, w, 52, 16); ctx.fill();
    ctx.fillStyle = '#3b3346'; rr(x - w / 2, y - 24, w, 52, 16); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '700 16px Fredoka, ui-rounded, system-ui, sans-serif'; ctx.fillText(`🔒 ${d.name}`, x, y - 8);
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '600 11.5px Fredoka, ui-rounded, system-ui, sans-serif'; ctx.fillText(line, x, y + 13);
    T.hits.push({ x: d.at[0] - d.r[0], y: d.at[1] - d.r[1], w: d.r[0] * 2, h: d.r[1] * 2, what: { type: 'locked', d: n } });
  }
  // The banner over a district that has just opened, with sparks of coloured glass flying out from it.
  const SPARK = ['#ff5d5d', '#ffc53d', '#35c27a', '#4d8dff', '#a26bf5', '#ff8a3d'];
  function drawReveal(R) {
    const d = DISTRICTS[R.n], [x, y] = d.at, t = R.t;
    if (t > 0.5 && t < 3.2) {
      const u = (t - 0.5) / 2.7;
      for (let q = 0; q < 40; q++) {
        const a = q / 40 * TAU + q * 0.37, sp = 120 + (q * 53 % 90), dist = sp * Math.min(1, u * 1.6), fall = u * u * 90;
        ctx.globalAlpha = Math.max(0, 1 - u); ctx.fillStyle = SPARK[q % SPARK.length];
        ctx.save(); ctx.translate(x + Math.cos(a) * dist * 1.4, y + Math.sin(a) * dist * 0.8 + fall - 20); ctx.rotate(t * 5 + q); ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(4, 3); ctx.lineTo(-4, 3); ctx.closePath(); ctx.fill(); ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    if (t < 0.7 || t > 4.4) return;
    const pop = Math.min(1, (t - 0.7) / 0.35), sc = pop < 1 ? 0.4 + pop * 0.75 - Math.sin(pop * Math.PI) * -0.15 : 1 + Math.sin((t - 1.05) * 5) * 0.02, alpha = t > 3.9 ? (4.4 - t) / 0.5 : 1;
    ctx.save(); ctx.globalAlpha = Math.max(0, alpha); ctx.translate(x, y - 10); ctx.scale(sc, sc);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 22px Fredoka, ui-rounded, system-ui, sans-serif'; const w = Math.max(220, ctx.measureText(d.name).width + 60);
    ctx.fillStyle = 'rgba(43,37,53,.25)'; rr(-w / 2, -34 + 5, w, 68, 22); ctx.fill();
    const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0); g.addColorStop(0, '#ff8a3d'); g.addColorStop(0.5, '#ffc53d'); g.addColorStop(1, '#ff8a3d');
    ctx.fillStyle = g; rr(-w / 2, -34, w, 68, 22); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#4a2c00'; ctx.font = '700 12px Fredoka, ui-rounded, system-ui, sans-serif'; ctx.fillText('N E W   D I S T R I C T', 0, -14);
    ctx.fillStyle = '#fff'; ctx.font = '700 24px Fredoka, ui-rounded, system-ui, sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = '#7a3c00'; ctx.strokeText(d.name, 0, 10); ctx.fillText(d.name, 0, 10);
    ctx.restore();
  }

  T.target = (() => { const f = B[model.focus]; if (f && f.open && !f.done) return f.k; const nx = B.find(b => b && b.open && !b.done); return nx ? nx.k : -1; })();
  function frame(now) {
    if (T.dead) return;
    const dt = Math.min(0.05, (now - T.last) / 1000 || 0); T.last = now; T.t += dt;
    if (T.glide) { T.glide.u = Math.min(1, T.glide.u + dt / 0.9); const e = 1 - Math.pow(1 - T.glide.u, 3); T.cam.x = T.glide.from.x + (T.glide.to.x - T.glide.from.x) * e; T.cam.y = T.glide.from.y + (T.glide.to.y - T.glide.from.y) * e; if (T.glide.u >= 1) T.glide = null; clamp(); }
    else if (!T.drag && (Math.abs(T.vel.x) > 0.05 || Math.abs(T.vel.y) > 0.05)) { T.cam.x -= T.vel.x; T.cam.y -= T.vel.y; T.vel.x *= 0.93; T.vel.y *= 0.93; clamp(); }
    for (const p of folk) {
      const A = NODE[p.a], Bn = NODE[p.b], len = Math.hypot(Bn[0] - A[0], Bn[1] - A[1]) || 1; p.u += p.sp * dt / len;
      if (p.u >= 1) { const opts = adj[p.b].filter(n => n !== p.a); const nx = opts.length ? opts[Math.floor(Math.random() * opts.length)] : p.a; p.a = p.b; p.b = nx; p.u = 0; }
    }
    const z = T.zoom * dpr;
    ctx.setTransform(z, 0, 0, z, -T.cam.x * z, -T.cam.y * z);
    ctx.drawImage(ground, 0, 0, MAP.w, MAP.h);
    drawBoats();
    T.hits = [];
    // Everything that stands on the ground, back to front.
    const things = [];
    trees.forEach(t => things.push([t.y, () => drawTree(t)]));
    HOMES.forEach((h, n) => things.push([h[1] + 10, () => drawHome(h, n)]));
    B.forEach(b => { if (b) things.push([b.y + 9, () => drawBuilding(b)]); });
    folk.forEach(p => { const A = NODE[p.a], Bn = NODE[p.b]; things.push([A[1] + (Bn[1] - A[1]) * p.u, () => drawPerson(p)]); });
    const tr = trainAt(); if (tr) things.push([along(RAIL, tr.u)[1] + 2, () => drawTrain(tr)]);
    things.sort((a, b) => a[0] - b[0]).forEach(t => t[1]());
    drawSky();
    // Cloud over locked districts, and over one that is opening now; then the labels and taps of open buildings on top.
    for (let n = 1; n < DISTRICTS.length; n++) if (!open[n]) drawFog(n);
    const R = T.reveal;
    if (R) {
      if (!T.glide || T.glide.u > 0.6) R.t += dt;
      if (R.t >= 0 && !R.told) { R.told = true; if (model.onReveal) model.onReveal(R.n); }
      drawFog(R.n, Math.max(0, Math.min(1, (R.t - 0.2) / 2.4)));
      drawReveal(R);
      if (R.t > 4.5) { revealQ.shift(); if (revealQ.length) { const d = DISTRICTS[revealQ[0]]; T.reveal = { n: revealQ[0], t: -0.35 }; T.glide = { from: { ...T.cam }, to: centreOn(d.at[0], d.at[1]), u: 0 }; } else T.reveal = null; }
    }
    B.forEach(b => { if (b && b.open) drawLabel(b); });
    B.forEach(b => { if (b && b.open) hitBuilding(b); });
    T.raf = requestAnimationFrame(frame);
  }
  T.raf = requestAnimationFrame(frame);

  /* ── touch ── */
  const down = e => { T.drag = { x: e.clientX, y: e.clientY, cx: T.cam.x, cy: T.cam.y, lx: e.clientX, ly: e.clientY, moved: false }; T.vel = { x: 0, y: 0 }; T.glide = null; };
  const move = e => {
    const d = T.drag; if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
    d.moved = true; T.cam.x = d.cx - (e.clientX - d.x) / T.zoom; T.cam.y = d.cy - (e.clientY - d.y) / T.zoom;
    T.vel = { x: Math.max(-30, Math.min(30, (e.clientX - d.lx) / T.zoom)), y: Math.max(-30, Math.min(30, (e.clientY - d.ly) / T.zoom)) }; d.lx = e.clientX; d.ly = e.clientY; clamp();
    if (model.onPan) model.onPan();
  };
  const up = e => {
    const d = T.drag; if (!d) return; T.drag = null;
    if (d.moved) return;
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / T.zoom + T.cam.x, y = (e.clientY - r.top) / T.zoom + T.cam.y;
    for (let n = T.hits.length - 1; n >= 0; n--) { const h = T.hits[n]; if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) { model.onPick(h.what); return; } }
  };
  cv.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  const onSize = () => size(); window.addEventListener('resize', onSize);
  return {
    open, restored, _T: T,
    // Glide to a building or a home.
    goTo(x, y) { T.glide = { from: { ...T.cam }, to: centreOn(x, y), u: 0 }; },
    site: k => SITE[k],
    destroy() { T.dead = true; cancelAnimationFrame(T.raf); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); window.removeEventListener('resize', onSize); cv.remove(); },
  };
}

function segPoint(x, y, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return [a[0] + dx * t, a[1] + dy * t]; }
function segDist(x, y, a, b) { const p = segPoint(x, y, a, b); return Math.hypot(p[0] - x, p[1] - y); }
function shadeHex(hex, k) { const n = parseInt(hex.slice(1), 16), f = v => Math.round(v * (1 - k)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
