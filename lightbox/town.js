// THE TOWN: the Stained Glass level select. Each chapter is a building with broken windows to repair, one window a
// level. A building is drawn in CSS 3D: every wall, roof slope, dome ring and tower side is a flat element placed in
// space, so the windows are real buttons on the walls and the whole thing turns under a finger.
//
// Space: x to the right, y up from the ground, z toward the viewer. Sizes are in px at scale 1.
// A face is placed by its centre, its turn about the vertical (yaw: 0 faces the viewer, 90 faces right) and its tilt
// back from upright (pitch). Its windows are given from the face's centre, v upward.

const D = Math.PI / 180;
const px = n => `${Math.round(n * 10) / 10}px`;

class Build {
  constructor() { this.faces = []; this.slots = []; this.data = []; this.extra = ''; }
  // A flat face. `wins`: [{ u, v, w, h, shape, feature }]. `cls`: 'wall' faces are hidden from behind; others show both sides.
  // `roll` turns the face in its own plane (a windmill's sails). `tag` names a face the town map treats specially.
  face({ cx = 0, cy = 0, cz = 0, yaw = 0, pitch = 0, roll = 0, w, h, bg, cls = 'wall', clip = '', wins = [], inner = '', shade = 0, tag = '' }) {
    // The same face as plain numbers, for the town map, which draws every building small on a canvas.
    this.data.push({ cx, cy, cz, yaw, pitch, roll, w, h, bg, wall: /\bwall\b/.test(cls), clip, shade, tag, wins: wins.map((o, j) => ({ n: this.slots.length + j, u: o.u || 0, v: o.v || 0, w: o.w, h: o.h, shape: o.shape || 'rect' })) });
    const html = wins.map(o => {
      const n = this.slots.length;
      this.slots.push({ yaw, y: cy + (o.v || 0), feature: !!o.feature, shape: o.shape || 'rect', w: o.w, h: o.h,
        style: `left:${px(w / 2 + (o.u || 0) - o.w / 2)};top:${px(h / 2 - (o.v || 0) - o.h / 2)};width:${px(o.w)};height:${px(o.h)}` });
      return `@@${n}@@`;
    }).join('');
    this.faces.push(`<div class="f ${cls}" data-yaw="${yaw}" data-pitch="${pitch}" data-shade="${shade}" style="width:${px(w)};height:${px(h)};transform:translate(-50%,-50%) translate3d(${px(cx)},${px(-cy)},${px(cz)}) rotateY(${yaw}deg) rotateX(${pitch}deg)${roll ? ` rotateZ(${roll}deg)` : ''};background:${bg};${clip ? `clip-path:${clip};-webkit-clip-path:${clip};` : ''}">${inner}${html}</div>`);
  }
  // A box. `win` and `inner` by side: f (front), r, b (back), l.
  box({ x = 0, z = 0, y = 0, w, d, h, bg, top, win = {}, inner = {}, cls = 'wall' }) {
    [['f', 0, x, z + d / 2, w], ['r', 90, x + w / 2, z, d], ['b', 180, x, z - d / 2, w], ['l', 270, x - w / 2, z, d]].forEach(([k, yaw, cx, cz, fw]) =>
      this.face({ cx, cy: y + h / 2, cz, yaw, w: fw, h, bg, cls, wins: win[k] || [], inner: inner[k] || '' }));
    if (top) this.face({ cx: x, cy: y + h, cz: z, pitch: 90, w, h: d, bg: top, cls: 'flat', shade: 0.15 });
  }
  // A gable roof on a w x d box top at height y, ridge running along z (gables front and back) or along x.
  gable({ x = 0, z = 0, y, w, d, rh, bg, end, along = 'z', over = 10, win = {} }) {
    const span = along === 'z' ? w : d, run = (along === 'z' ? d : w) + over * 2, half = span / 2 + over * 0.6;
    const L = Math.hypot(half, rh), tilt = 90 - Math.atan2(rh, half) / D;
    // The two slopes face out to the sides of the ridge.
    const yaws = along === 'z' ? [90, 270] : [0, 180];
    yaws.forEach(yaw => {
      const nx = Math.sin(yaw * D), nz = Math.cos(yaw * D);
      this.face({ cx: x + nx * half / 2, cy: y + rh / 2, cz: z + nz * half / 2, yaw, pitch: tilt, w: run, h: L, bg, cls: 'flat roof', shade: 0.1 });
    });
    // The triangular ends.
    const ends = along === 'z' ? [['f', 0, x, z + d / 2], ['b', 180, x, z - d / 2]] : [['r', 90, x + w / 2, z], ['l', 270, x - w / 2, z]];
    ends.forEach(([k, yaw, cx, cz]) => this.face({ cx, cy: y + rh / 2, cz, yaw, w: span, h: rh, bg: end || bg, cls: 'wall', clip: 'polygon(50% 0,100% 100%,0 100%)', wins: win[k] || [] }));
  }
  // A ring of n faces between two circles: radius r1 at height y1 and r2 at y2. Prisms, cones, and the bands of a dome.
  ring({ x = 0, z = 0, n, r1, r2 = r1, y1, y2, bg, rot = 0, cls = 'wall', win = null, inner = null }) {
    const a1 = r1 * Math.cos(Math.PI / n), a2 = r2 * Math.cos(Math.PI / n), w1 = 2 * r1 * Math.sin(Math.PI / n), w2 = 2 * r2 * Math.sin(Math.PI / n);
    const L = Math.hypot(a1 - a2, y2 - y1), tilt = 90 - Math.atan2(y2 - y1, a1 - a2) / D, inset = w1 > 0 ? ((w1 - w2) / 2 / w1) * 100 : 0;
    for (let k = 0; k < n; k++) {
      const yaw = rot + (k * 360) / n, am = (a1 + a2) / 2;
      this.face({ cx: x + Math.sin(yaw * D) * am, cy: (y1 + y2) / 2, cz: z + Math.cos(yaw * D) * am, yaw, pitch: Math.abs(tilt) < 0.01 ? 0 : tilt, w: Math.max(w1, w2) + 0.6, h: L + 0.4, bg: typeof bg === 'function' ? bg(k) : bg,
        cls: Math.abs(tilt) < 8 ? cls : 'flat', clip: inset > 0.5 ? `polygon(${inset}% 0,${100 - inset}% 0,100% 100%,0 100%)` : '', shade: Math.abs(tilt) < 8 ? 0 : 0.1,
        wins: win ? win(k) || [] : [], inner: inner ? inner(k) || '' : '' });
    }
  }
  prism(o) { this.ring({ ...o, r2: o.r, r1: o.r, y1: o.y, y2: o.y + o.h }); if (o.top) this.face({ cx: o.x || 0, cy: o.y + o.h, cz: o.z || 0, pitch: 90, w: o.r * 2, h: o.r * 2, bg: o.top, cls: 'flat cap', shade: 0.15 }); }
  cone({ x = 0, z = 0, y, r, h, n = 8, bg, rot = 0 }) { this.ring({ x, z, n, r1: r, r2: 0.01, y1: y, y2: y + h, bg, rot }); }
  dome({ x = 0, z = 0, y, r, n = 12, m = 5, bg, rot = 0 }) {   // bg may be a function of the side, as in ring
    for (let i = 0; i < m; i++) {
      const p1 = (i / m) * 90 * D, p2 = ((i + 1) / m) * 90 * D;
      this.ring({ x, z, n, r1: r * Math.cos(p1), r2: Math.max(0.01, r * Math.cos(p2)), y1: y + r * Math.sin(p1), y2: y + r * Math.sin(p2), bg, rot });
    }
  }
  // A thin flat piece lying on the ground or standing, for paths, runways, signs.
  flat(o) { this.face({ cls: 'flat', ...o }); }
}

// Window rows: n windows spread across a face `fw` wide, centred at height v.
const row = (n, fw, v, w, h, shape = 'rect', skip = []) => {
  const out = [], gap = fw / n;
  for (let k = 0; k < n; k++) if (!skip.includes(k)) out.push({ u: -fw / 2 + gap * (k + 0.5), v, w, h, shape });
  return out;
};
const door = (w, h, fh, colour = '#7a4a22', round = true, off = 0) => `<b class="door" style="width:${w}px;height:${h}px;left:calc(50% + ${off - w / 2}px);top:${fh - h}px;background:${colour};border-radius:${round ? `${w / 2}px ${w / 2}px 2px 2px` : '3px'}"></b>`;

/* ── textures ── */
const T = {
  ginger: '#c07a3e radial-gradient(circle at 20% 30%, rgba(255,255,255,.12) 0 2px, transparent 3px) 0 0/22px 22px',
  icing: 'repeating-linear-gradient(90deg,#fffaf3 0 14px,#ffe3ef 14px 28px)',
  brick: '#c4573f repeating-linear-gradient(0deg, rgba(60,20,10,.22) 0 2px, transparent 2px 12px)',
  stone: '#efe6d6 repeating-linear-gradient(0deg, rgba(90,70,50,.12) 0 2px, transparent 2px 22px)',
  sand: '#e8c48c repeating-linear-gradient(0deg, rgba(120,80,30,.12) 0 2px, transparent 2px 18px)',
  tiles: '#c9573c repeating-linear-gradient(0deg, rgba(0,0,0,.18) 0 3px, transparent 3px 14px)',
  slate: '#5b6b88 repeating-linear-gradient(0deg, rgba(0,0,0,.18) 0 2px, transparent 2px 12px)',
  copper: '#58b8a3 repeating-linear-gradient(0deg, rgba(0,0,0,.1) 0 2px, transparent 2px 14px)',
  white: '#f7f3ea',
  glass: 'linear-gradient(160deg,#cfe7ff,#7fb0e8 60%,#5a8fd0)',
  stripes: 'repeating-linear-gradient(0deg,#f7f3ea 0 40px,#e2483b 40px 80px)',
  gothic: '#cfc6d8 repeating-linear-gradient(0deg, rgba(40,30,70,.14) 0 2px, transparent 2px 20px)',
  lilac: '#e9dcff repeating-linear-gradient(0deg, rgba(60,40,90,.12) 0 2px, transparent 2px 16px)',
  cream: '#f8e6c6 repeating-linear-gradient(0deg, rgba(140,90,40,.1) 0 2px, transparent 2px 20px)',
  awning: 'repeating-linear-gradient(90deg,#ff6f91 0 16px,#fff7ea 16px 32px)',
  plaster: '#fbf7ee repeating-linear-gradient(0deg, rgba(90,80,60,.08) 0 2px, transparent 2px 26px)',
  thatch: '#c9a25a repeating-linear-gradient(0deg, rgba(90,60,10,.2) 0 2px, transparent 2px 9px)',
  redbrick: '#b9503c repeating-linear-gradient(0deg, rgba(50,15,5,.25) 0 2px, transparent 2px 11px)',
  iron: '#3f4a5c',
  silver: '#cfd8e3 repeating-linear-gradient(0deg, rgba(40,60,90,.14) 0 2px, transparent 2px 13px)',
  navy: '#34406e repeating-linear-gradient(0deg, rgba(0,0,20,.18) 0 2px, transparent 2px 18px)',
  rose: '#f3b8c4 repeating-linear-gradient(0deg, rgba(120,30,60,.1) 0 2px, transparent 2px 22px)',
  velvet: '#b3324a repeating-linear-gradient(90deg, rgba(0,0,0,.14) 0 3px, transparent 3px 14px)',
  pane: 'repeating-linear-gradient(90deg, rgba(255,255,255,.8) 0 2px, transparent 2px 22px), repeating-linear-gradient(0deg, rgba(255,255,255,.55) 0 2px, transparent 2px 22px), linear-gradient(170deg,#e4fff8,#bfe6dc)',
  crystal: 'repeating-linear-gradient(90deg, rgba(255,255,255,.85) 0 2px, transparent 2px 22px), repeating-linear-gradient(0deg, rgba(255,255,255,.7) 0 2px, transparent 2px 22px), linear-gradient(160deg,#d8fff4,#9fdccb 60%,#79c7b6)',
};

// The buildings. Each returns a Build, plus the ground and how big to show it.
const BUILDINGS = [
  // The Gingerbread House: cookie walls with icing, a frosted roof, gumdrops, candy canes. Round window in the gable.
  () => {
    const b = new Build(), w = 200, d = 150, h = 120;
    b.box({ w, d, h, bg: T.ginger, top: T.ginger,
      win: { f: [...row(2, 170, -18, 38, 44, 'arch'), ...row(2, 170, 34, 30, 30, 'round')], b: [...row(3, 180, -18, 34, 42, 'arch'), ...row(3, 180, 34, 28, 28, 'round')], r: row(2, 130, -10, 34, 44, 'arch'), l: row(2, 130, -10, 34, 44, 'arch') },
      inner: { f: door(34, 56, h, '#e2483b') } });
    b.gable({ y: h, w, d, rh: 90, bg: T.icing, end: T.ginger, win: { f: [{ u: 0, v: -6, w: 64, h: 64, shape: 'round', feature: true }], b: [{ u: 0, v: -10, w: 30, h: 30, shape: 'round' }] } });
    b.box({ x: 50, z: -30, y: 150, w: 26, d: 26, h: 70, bg: T.ginger, top: '#fffaf3' });
    [[-110, 85], [110, 85], [-110, -85], [110, -85]].forEach(([x, z]) => b.prism({ x, z, y: 0, r: 6, n: 6, h: 110, bg: k => (k % 2 ? '#fff' : '#ff4d6d'), top: '#ff4d6d' }));
    [-60, -20, 20, 60].forEach((z, k) => b.dome({ x: 0, z, y: 206, r: 9, n: 6, m: 2, bg: ['#ff5d5d', '#35c27a', '#ffc53d', '#a26bf5'][k] }));
    return { b, ground: '#fbfbff', ring: '#ffd5e5', height: 240, deco: '#ffe08a' };
  },
  // The Village Chapel: a white nave with a tiled roof and a square tower with a spire. Rose window at the back.
  () => {
    const b = new Build(), w = 140, d = 230, h = 110;
    b.box({ z: -20, w, d, h, bg: T.stone, win: { r: row(4, 200, 0, 26, 60, 'arch'), l: row(4, 200, 0, 26, 60, 'arch'), b: [{ u: 0, v: -10, w: 30, h: 64, shape: 'arch' }] } });
    b.gable({ z: -20, y: h, w, d, rh: 70, bg: T.tiles, end: T.stone, win: { b: [{ u: 0, v: -4, w: 58, h: 58, shape: 'round', feature: true }] } });
    b.box({ z: 125, w: 70, d: 70, h: 200, bg: T.stone, top: T.stone, win: { f: [{ u: 0, v: 50, w: 24, h: 40, shape: 'arch' }], r: [{ u: 0, v: 50, w: 24, h: 40, shape: 'arch' }], l: [{ u: 0, v: 50, w: 24, h: 40, shape: 'arch' }], b: [{ u: 0, v: 50, w: 24, h: 40, shape: 'arch' }] }, inner: { f: door(30, 50, 200, '#7a4a22') } });
    b.cone({ z: 125, y: 200, r: 50, h: 120, n: 4, rot: 45, bg: T.tiles });
    return { b, ground: '#9bd77a', ring: '#7cc25e', height: 330, deco: '#ffe9b0' };
  },
  // The Old Schoolhouse: two floors of red brick, a white-trimmed roof, a bell cupola. Round window in the side gable.
  () => {
    const b = new Build(), w = 260, d = 130, h = 130;
    b.box({ w, d, h, bg: T.brick, win: { f: [...row(4, 240, -28, 34, 40, 'rect', []), ...row(4, 240, 32, 34, 40)], b: [...row(3, 220, -28, 34, 40), ...row(3, 220, 32, 34, 40)], r: [{ u: 0, v: 32, w: 30, h: 40 }], l: [{ u: 0, v: 32, w: 30, h: 40 }] },
      inner: { f: door(30, 46, h, '#2d5a8a', false) } });
    b.gable({ y: h, w, d, rh: 60, along: 'x', bg: T.slate, end: T.brick, win: { r: [{ u: 0, v: -6, w: 40, h: 40, shape: 'round', feature: true }], l: [{ u: 0, v: -8, w: 24, h: 24, shape: 'round' }] } });
    b.box({ y: 175, w: 40, d: 40, h: 36, bg: T.white, top: T.white, inner: { f: '<b class="bell"></b>', b: '<b class="bell"></b>' } });
    b.cone({ y: 211, r: 32, h: 34, n: 4, rot: 45, bg: T.slate });
    return { b, ground: '#a8dd85', ring: '#d6c19a', height: 260, deco: '#fff4c2' };
  },
  // The Lighthouse: a striped tower with windows spiralling up it, a lantern room, and the keeper's cottage.
  () => {
    const b = new Build(), n = 8, R = 52, H = 300;
    const spiral = new Map(); for (let k = 0; k < 12; k++) { const side = (k * 3) % n; spiral.set(side, [...(spiral.get(side) || []), { u: 0, v: -H / 2 + 34 + k * 21, w: 16, h: 22, shape: 'arch' }]); }
    b.ring({ n, r1: R + 8, r2: R, y1: 0, y2: H, bg: T.stripes, win: k => spiral.get(k) || [] });
    b.prism({ y: H, r: R + 16, n, h: 8, bg: '#3b3346', top: '#3b3346' });
    b.ring({ y1: H + 8, y2: H + 50, n, r1: R - 8, bg: 'linear-gradient(#fff6c8,#ffd34d)', cls: 'flat lamp' });
    b.cone({ y: H + 50, r: R - 2, h: 34, n, bg: '#e2483b' });
    b.box({ x: 96, z: 38, w: 96, d: 70, h: 66, bg: T.white, win: { f: [{ u: 0, v: 2, w: 52, h: 52, shape: 'round', feature: true }], r: row(1, 70, 4, 22, 28) }, inner: { b: door(22, 40, 66, '#2d5a8a') } });
    b.gable({ x: 96, z: 38, y: 66, w: 96, d: 70, rh: 34, along: 'x', bg: '#2d5a8a', end: T.white });
    return { b, ground: '#f0dca8', ring: '#5fb8e0', height: 400, deco: '#fff2b0' };
  },
  // The Sandstone Mosque: a great hall with a copper dome on a drum, two minarets, pointed-arch windows, and a grand
  // arched portal at the front.
  () => {
    const b = new Build(), w = 200, d = 200, h = 110;
    b.box({ w, d, h, bg: T.sand, top: T.sand, win: { f: [{ u: -70, v: -6, w: 26, h: 52, shape: 'pointed' }, { u: 0, v: -4, w: 70, h: 84, shape: 'pointed', feature: true }, { u: 70, v: -6, w: 26, h: 52, shape: 'pointed' }],
      r: row(3, 180, -6, 26, 52, 'pointed'), b: row(3, 180, -6, 26, 52, 'pointed'), l: row(3, 180, -6, 26, 52, 'pointed') } });
    b.prism({ y: h, r: 68, n: 12, h: 26, bg: T.sand, win: null });
    b.dome({ y: h + 26, r: 72, n: 12, m: 6, bg: T.copper });
    b.cone({ y: h + 26 + 70, r: 5, h: 26, n: 6, bg: '#ffc53d' });
    [[-118, 110], [118, 110]].forEach(([x, z], j) => {
      b.prism({ x, z, y: 0, r: 15, n: 8, h: 250, bg: T.sand, win: k => (k === (j ? 2 : 6) ? [{ u: 0, v: 40, w: 9, h: 18, shape: 'pointed' }] : []) });
      b.prism({ x, z, y: 190, r: 22, n: 8, h: 8, bg: '#c9a46a', top: '#c9a46a' });
      b.dome({ x, z, y: 250, r: 15, n: 8, m: 3, bg: T.copper });
    });
    return { b, ground: '#f1d49c', ring: '#e7b978', height: 290, deco: '#bdeee6' };
  },
  // Skyharbour Airport: a long glass terminal, a control tower, and a little plane on the apron.
  () => {
    const b = new Build(), w = 320, d = 110, h = 74;
    b.box({ w, d, h, bg: '#e9eef6', top: '#f7f9fc', win: { f: [...row(7, 300, -2, 34, 58, 'rect', [3]), { u: 0, v: 0, w: 60, h: 60, shape: 'rect', feature: true }], b: row(4, 300, 0, 40, 50), r: row(1, 100, 0, 40, 50), l: row(1, 100, 0, 40, 50) } });
    b.prism({ x: 120, z: -60, y: h, r: 20, n: 10, h: 150, bg: '#e9eef6' });
    b.ring({ x: 120, z: -60, n: 10, r1: 34, r2: 46, y1: h + 150, y2: h + 186, bg: 'linear-gradient(#2e4a73,#5f8ed0)', win: k => ([0, 3, 7].includes(k) ? [{ u: 0, v: 0, w: 18, h: 22 }] : []) });
    b.prism({ x: 120, z: -60, y: h + 186, r: 46, n: 10, h: 6, bg: '#e9eef6', top: '#f7f9fc' });
    b.flat({ cx: -60, cy: 1, cz: 150, pitch: 90, w: 300, h: 40, bg: 'repeating-linear-gradient(90deg,#fff 0 26px,transparent 26px 50px) center/100% 4px no-repeat,#6b7180' });
    // The plane: a fuselage, wings and a tail fin.
    b.box({ x: -90, z: 125, y: 8, w: 110, d: 18, h: 18, bg: '#ffffff', top: '#ffffff' });
    b.flat({ cx: -84, cy: 17, cz: 125, pitch: 90, w: 30, h: 120, bg: '#4d8dff' });
    b.face({ cx: -140, cy: 34, cz: 125, w: 26, h: 30, bg: '#ff5d5d', cls: 'flat', clip: 'polygon(0 0,40% 0,100% 100%,0 100%)' });
    return { b, ground: '#c9ced8', ring: '#a9dd8a', height: 280, deco: '#cfe7ff' };
  },
  // The Town Hall Clock: a long hall with a tall clock tower rising through it.
  () => {
    const b = new Build(), w = 230, d = 120, h = 90;
    b.box({ w, d, h, bg: T.lilac, win: { f: row(4, 220, 4, 26, 44, 'arch'), b: row(4, 220, 4, 26, 44, 'arch'), r: row(1, 100, 4, 26, 44, 'arch'), l: row(1, 100, 4, 26, 44, 'arch') } });
    b.gable({ y: h, w, d, rh: 50, along: 'x', bg: T.slate, end: T.lilac });
    const clock = '<b class="clock"><i></i><i></i></b>';
    b.box({ w: 78, d: 78, y: h, h: 210, bg: T.lilac, top: T.lilac, win: { f: [{ u: 0, v: -10, w: 22, h: 40, shape: 'arch' }], r: [{ u: 0, v: -10, w: 22, h: 40, shape: 'arch' }], b: [{ u: 0, v: -10, w: 22, h: 40, shape: 'arch' }], l: [{ u: 0, v: -10, w: 22, h: 40, shape: 'arch' }] },
      inner: { f: clock, r: clock, b: clock, l: clock } });
    b.cone({ y: h + 210, r: 56, h: 90, n: 4, rot: 45, bg: T.slate });
    return { b, ground: '#cbbfd8', ring: '#a3d483', height: 400, deco: '#ffe0f0' };
  },
  // The Great Cathedral: a tall nave, two spired towers, and the great rose window between them. At night.
  () => {
    const b = new Build(), w = 150, d = 290, h = 150;
    b.box({ z: -30, w, d, h, bg: T.gothic, win: { r: row(4, 260, 10, 26, 76, 'pointed'), l: row(4, 260, 10, 26, 76, 'pointed'), b: [{ u: 0, v: 10, w: 34, h: 90, shape: 'pointed' }], f: [{ u: 0, v: 14, w: 92, h: 92, shape: 'round', feature: true }] }, inner: { f: door(36, 56, h, '#3b2a4a') } });
    b.gable({ z: -30, y: h, w, d, rh: 80, bg: T.slate, end: T.gothic });
    [-80, 80].forEach((x, j) => {
      b.box({ x, z: 120, w: 64, d: 64, h: 250, bg: T.gothic, top: T.gothic, win: { f: [{ u: 0, v: 70, w: 22, h: 50, shape: 'pointed' }], [j ? 'r' : 'l']: [{ u: 0, v: 70, w: 22, h: 50, shape: 'pointed' }], b: [] } });
      b.cone({ x, z: 120, y: 250, r: 44, h: 130, n: 4, rot: 45, bg: T.slate });
    });
    return { b, ground: '#3e5a46', ring: '#2c3f33', height: 400, deco: '#ffd98a', night: true };
  },
  // The Corner Bakery: two cream floors under a tiled roof, a striped awning over a wide shop window, a smoking chimney.
  () => {
    const b = new Build(), w = 200, d = 140, h = 116;
    b.box({ w, d, h, bg: T.cream, win: { f: [{ u: -42, v: -20, w: 86, h: 54, shape: 'rect', feature: true }, ...row(3, 180, 32, 26, 30)],
      b: [...row(3, 180, -20, 30, 42), ...row(3, 180, 32, 26, 30)], r: [...row(2, 120, -20, 30, 42), ...row(2, 120, 32, 26, 30)], l: [...row(2, 120, -20, 30, 42), ...row(2, 120, 32, 26, 30)] },
      inner: { f: door(30, 52, h, '#8a4a2a', false, 58) } });
    b.flat({ cx: 0, cy: 74, cz: d / 2 + 15, pitch: 58, w: 196, h: 36, bg: T.awning, shade: 0.02 });
    b.gable({ y: h, w, d, rh: 64, along: 'x', bg: T.tiles, end: T.cream, win: { r: [{ u: 0, v: -8, w: 26, h: 26, shape: 'round' }], l: [{ u: 0, v: -8, w: 26, h: 26, shape: 'round' }] } });
    b.box({ x: -60, z: -20, y: 140, w: 26, d: 26, h: 62, bg: T.redbrick, top: '#5a3a30' });
    return { b, ground: '#f3e2c4', ring: '#e9b98a', height: 240, deco: '#ffe9c2', smoke: [-60, 204, -20] };
  },
  // The Windmill: a tapering white tower with windows winding up it, a cap, four sails, and the miller's granary.
  () => {
    const b = new Build(), n = 8, H = 230;
    const spiral = new Map(); for (let k = 0; k < 13; k++) { const side = (k * 3 + 1) % n; spiral.set(side, [...(spiral.get(side) || []), { u: 0, v: -H / 2 + 30 + k * 14.5, w: 18, h: 24, shape: 'arch' }]); }
    b.ring({ n, r1: 70, r2: 44, y1: 0, y2: H, bg: T.plaster, win: k => (k === 0 ? [] : spiral.get(k) || []) });
    b.prism({ y: H, r: 50, n, h: 10, bg: '#7a5a3a', top: '#7a5a3a' });
    b.dome({ y: H + 10, r: 46, n, m: 3, bg: T.thatch });
    // Sails: two long bars crossed, out in front of the cap.
    [28, 118].forEach(roll => b.face({ cx: 0, cy: H + 14, cz: 78, roll, w: 26, h: 250, bg: 'linear-gradient(90deg,#7a5a3a 0 4px,transparent 4px), repeating-linear-gradient(0deg,#7a5a3a 0 3px,#f4ead6 3px 18px)', cls: 'flat sail', tag: 'sail' }));
    b.prism({ y: H + 6, z: 66, r: 7, n: 6, h: 16, bg: '#5a3a22' });
    b.box({ x: 118, z: 20, w: 100, d: 80, h: 66, bg: T.redbrick, win: { f: [{ u: 0, v: 2, w: 50, h: 50, shape: 'round', feature: true }], r: row(2, 80, 2, 22, 30), b: row(2, 90, 2, 24, 30) } });
    b.gable({ x: 118, z: 20, y: 66, w: 100, d: 80, rh: 40, along: 'x', bg: T.thatch, end: T.redbrick });
    return { b, ground: '#b9e08a', ring: '#f0d77a', height: 380, deco: '#fff2c9', sails: [0, H + 14, 78] };
  },
  // Grand Station: a long brick hall of arched windows, a tall clock gate at its middle, a glass roof, a train waiting.
  () => {
    const b = new Build(), w = 320, d = 110, h = 92;
    b.box({ w, d, h, bg: T.redbrick, win: { f: row(6, 300, 2, 28, 50, 'arch', [2, 3]), b: row(6, 300, 2, 28, 50, 'arch'), r: row(1, 100, 2, 30, 50, 'arch'), l: row(1, 100, 2, 30, 50, 'arch') } });
    b.gable({ y: h, w, d, rh: 46, along: 'x', bg: T.glass, end: T.redbrick, over: 4 });
    const clock = '<b class="clock" style="top:10px"><i></i><i></i></b>';
    b.box({ z: 10, w: 96, d: 130, h: 170, bg: T.cream, top: T.cream, win: { f: [{ u: 0, v: -22, w: 62, h: 76, shape: 'arch', feature: true }], r: [{ u: 0, v: 40, w: 26, h: 40, shape: 'arch' }], l: [{ u: 0, v: 40, w: 26, h: 40, shape: 'arch' }] }, inner: { f: clock } });
    b.cone({ z: 10, y: 170, r: 70, h: 50, n: 4, rot: 45, bg: T.iron });
    // The line, and a little engine with two carriages on it.
    b.flat({ cx: 0, cy: 1, cz: 128, pitch: 90, w: 380, h: 26, bg: 'repeating-linear-gradient(90deg,#7a5a3a 0 6px,transparent 6px 20px),#8d939e' });
    b.box({ x: -110, z: 128, y: 6, w: 60, d: 22, h: 26, bg: '#2f7a5a', top: '#256349' });
    b.box({ x: -128, z: 128, y: 32, w: 24, d: 22, h: 16, bg: '#2f7a5a', top: '#256349' });
    b.prism({ x: -90, z: 128, y: 32, r: 6, n: 6, h: 18, bg: '#2b2535', top: '#2b2535' });
    [-40, 30].forEach(x => b.box({ x, z: 128, y: 6, w: 60, d: 22, h: 24, bg: '#e2483b', top: '#f7f3ea' }));
    return { b, ground: '#d9d2c4', ring: '#b7ad9a', height: 250, deco: '#ffe6b8' };
  },
  // The Observatory: a round drum under a silver dome with its slit open, a second small dome, and a study alongside.
  () => {
    const b = new Build(), n = 12, R = 84, h = 96;
    b.prism({ y: 0, r: R, n, h, bg: T.navy, win: k => (k % 2 === 0 ? [{ u: 0, v: 0, w: 22, h: 38, shape: 'arch' }] : []) });
    b.prism({ y: h, r: R + 5, n, h: 8, bg: '#232a4d', top: '#232a4d' });
    b.dome({ y: h + 8, r: R - 2, n, m: 6, bg: k => (k === 1 ? '#1b2138' : T.silver) });
    b.box({ x: 134, z: 16, w: 120, d: 96, h: 70, bg: T.navy, top: '#2a3358', win: { f: [{ u: 4, v: 2, w: 50, h: 50, shape: 'round', feature: true }], r: row(2, 90, 2, 24, 34, 'arch'), b: row(3, 110, 2, 22, 34, 'arch') } });
    b.prism({ x: 160, z: -8, y: 70, r: 30, n: 8, h: 60, bg: T.navy, win: k => (k % 2 === 1 ? [{ u: 0, v: 0, w: 14, h: 24, shape: 'arch' }] : []) });
    b.dome({ x: 160, z: -8, y: 130, r: 30, n: 8, m: 4, bg: T.silver });
    return { b, ground: '#8fb6a0', ring: '#5d7fa8', height: 250, deco: '#d8e6ff' };
  },
  // The Playhouse Theatre: a rose-pink hall, a columned porch with a pediment, a marquee, and the fly tower behind.
  () => {
    const b = new Build(), w = 220, d = 170, h = 124;
    b.box({ w, d, h, bg: T.rose, top: T.rose, win: { f: [{ u: -84, v: 14, w: 24, h: 46, shape: 'arch' }, { u: 0, v: 26, w: 70, h: 62, shape: 'arch', feature: true }, { u: 84, v: 14, w: 24, h: 46, shape: 'arch' }],
      r: [...row(3, 150, -24, 26, 38, 'arch'), ...row(3, 150, 30, 26, 34)], l: [...row(3, 150, -24, 26, 38, 'arch'), ...row(3, 150, 30, 26, 34)], b: row(3, 190, 0, 28, 44, 'arch') },
      inner: { f: door(44, 44, h, '#5a1f2e', false) } });
    // The porch: four columns, a slab, a pediment, and the marquee board.
    [-66, -24, 24, 66].forEach(x => b.prism({ x, z: d / 2 + 30, y: 0, r: 7, n: 8, h: 62, bg: '#fff7ea' }));
    b.box({ z: d / 2 + 20, y: 62, w: 160, d: 44, h: 10, bg: '#fff7ea', top: '#fff7ea' });
    b.face({ cx: 0, cy: 80, cz: d / 2 + 42.4, w: 150, h: 20, bg: 'radial-gradient(circle, #fff2a8 0 2.5px, transparent 3px) 0 0/12px 10px, #5a1f2e', cls: 'flat' });
    b.gable({ y: h, w, d, rh: 44, bg: T.velvet, end: T.rose, over: 6 });
    b.box({ z: -40, y: h, w: 150, d: 70, h: 74, bg: T.rose, top: '#e39aaa' });
    return { b, ground: '#f0c9d0', ring: '#d98aa0', height: 250, deco: '#fff0c2' };
  },
  // The Crystal Conservatory: long glass wings, a tall glass transept with a dome, and the great rose over the door.
  () => {
    const b = new Build(), w = 340, d = 96, h = 84;
    b.box({ w, d, h, bg: T.crystal, win: { f: row(6, 320, 0, 30, 54, 'arch', [2, 3]), b: row(6, 320, 0, 30, 54, 'arch', [2, 3]), r: row(1, 90, 0, 30, 54, 'arch'), l: row(1, 90, 0, 30, 54, 'arch') } });
    b.gable({ y: h, w, d, rh: 40, along: 'x', bg: T.pane, end: T.crystal, over: 4 });
    b.box({ w: 118, d: 156, h: 150, bg: T.crystal, win: { f: [{ u: 0, v: 22, w: 86, h: 86, shape: 'round', feature: true }], r: [{ u: -62, v: 30, w: 24, h: 50, shape: 'arch' }, { u: 62, v: 30, w: 24, h: 50, shape: 'arch' }], l: [{ u: -62, v: 30, w: 24, h: 50, shape: 'arch' }, { u: 62, v: 30, w: 24, h: 50, shape: 'arch' }], b: [{ u: 0, v: 20, w: 40, h: 80, shape: 'arch' }] },
      inner: { f: door(34, 40, 150, '#2f7a5a') } });
    b.gable({ y: 150, w: 118, d: 156, rh: 44, bg: T.pane, end: T.crystal, over: 4 });
    b.prism({ y: 172, r: 34, n: 10, h: 22, bg: T.crystal });
    b.dome({ y: 194, r: 36, n: 10, m: 5, bg: T.pane });
    b.cone({ y: 228, r: 4, h: 24, n: 6, bg: '#ffc53d' });
    return { b, ground: '#bfe6b0', ring: '#f6c7d6', height: 270, deco: '#eafff8' };
  },
];
export const count = BUILDINGS.length;

/* ── which windows can be seen ── */
// A window tucked inside another part of the building (under a roof, behind a tower, inside a wing) can't be seen or
// tapped from any turn of the building. Each window's middle is tested against every other face, looking from the
// angles the turning view allows (all the way round, from a little to quite far above). Space here has y downward,
// as on the page; a face is placed as CSS places it: turn in its plane, tilt back, turn about the vertical, move.
function faceFrame(f) {
  const r = f.roll * D, p = f.pitch * D, yw = f.yaw * D, cr = Math.cos(r), sr = Math.sin(r), cp = Math.cos(p), sp = Math.sin(p), cy = Math.cos(yw), sy = Math.sin(yw);
  const at = (lx, ly) => { const x0 = lx * cr - ly * sr, y0 = lx * sr + ly * cr, y1 = y0 * cp, z1 = y0 * sp; return [x0 * cy + z1 * sy + f.cx, y1 - f.cy, -x0 * sy + z1 * cy + f.cz]; };
  const o = at(0, 0), ex = at(1, 0).map((v, k) => v - o[k]), ey = at(0, 1).map((v, k) => v - o[k]);
  const n = [ex[1] * ey[2] - ex[2] * ey[1], ex[2] * ey[0] - ex[0] * ey[2], ex[0] * ey[1] - ex[1] * ey[0]];
  let pts = [[-f.w / 2, -f.h / 2], [f.w / 2, -f.h / 2], [f.w / 2, f.h / 2], [-f.w / 2, f.h / 2]];
  if (f.clip) { const m = [...f.clip.matchAll(/([\d.]+)%?\s+([\d.]+)%?/g)]; if (m.length >= 3) pts = m.map(q => [(+q[1] / 100 - 0.5) * f.w, (+q[2] / 100 - 0.5) * f.h]); }
  return { at, o, ex, ey, n, pts };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function inPoly(x, y, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
const VIEWS = []; for (let a = 0; a < 360; a += 6) for (const p of [6, 16, 28]) VIEWS.push([Math.sin(a * D) * Math.cos(p * D), -Math.sin(p * D), Math.cos(a * D) * Math.cos(p * D)]);
function hiddenSlots(data) {
  const frames = data.map(f => (f.tag === 'sail' ? null : faceFrame(f))), out = new Set();
  data.forEach((f, fi) => {
    const F = frames[fi]; if (!F) return;
    for (const w of f.wins) {
      const P0 = F.at(w.u, -w.v), out1 = F.n.map((v, k) => P0[k] + v * 0.8);
      // Seen if, from enough of the allowed angles, it faces the eye and nothing stands in front of it.
      let seen = 0;
      for (const d of VIEWS) {
        const facing = dot(d, F.n); if (facing < 0.25) continue;
        let blocked = false;
        for (let gi = 0; gi < data.length && !blocked; gi++) {
          const G = frames[gi]; if (!G || gi === fi) continue;
          const den = dot(d, G.n); if (Math.abs(den) < 1e-6) continue;
          const t = dot(G.o.map((v, k) => v - out1[k]), G.n) / den; if (t <= 0.5) continue;
          const H = out1.map((v, k) => v + d[k] * t), rel = H.map((v, k) => v - G.o[k]);
          if (inPoly(dot(rel, G.ex), dot(rel, G.ey), G.pts)) blocked = true;
        }
        if (!blocked && ++seen >= 3) break;
      }
      if (seen < 3) out.add(w.n);
    }
  });
  return out;
}

// The building for chapter k, as HTML. `fill(slot, levelIndex|null)` writes each window's element; slot.style places it.
// Ordinary windows take the chapter's levels in order, floor by floor and round the building, so each next window is a
// turn away from the last. The feature window takes the chapter's mosaic. Windows left over are whole, plain glass.
export function building(k, levels, fill) {
  const { b, ...info } = BUILDINGS[k]();
  const hidden = hiddenSlots(b.data);
  const order = b.slots.map((s, n) => ({ ...s, n })).filter(s => !s.feature && !hidden.has(s.n))
    .sort((p, q) => Math.round(p.y / 50) - Math.round(q.y / 50) || ((p.yaw % 360) + 360) % 360 - ((q.yaw % 360) + 360) % 360);
  const plain = levels.filter(i => !i.mosaic), mosaic = levels.find(i => i.mosaic);
  const put = new Map();
  order.forEach((s, j) => put.set(s.n, plain[j] != null ? plain[j].i : null));
  b.slots.forEach((s, n) => { if (s.feature) put.set(n, mosaic ? mosaic.i : null); else if (hidden.has(n)) put.set(n, null); });
  if ([...hidden].some(n => b.slots[n].feature)) console.warn(`building ${k}: its feature window is hidden`);
  if (plain.length > order.length) console.warn(`building ${k}: ${plain.length} levels, ${order.length} windows`);
  const html = b.faces.join('').replace(/@@(\d+)@@/g, (_, n) => fill(b.slots[+n], put.get(+n)));
  return { html, slots: b.slots.map((s, n) => ({ ...s, i: put.get(n), hidden: hidden.has(n) })), faces: b.data, ...info };
}
