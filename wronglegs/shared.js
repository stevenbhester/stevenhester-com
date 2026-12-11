// Drawing format: list of strokes on a 400x300 board. t: p=pen, f=filled shape, e=eraser.
const W = 400, H = 300, TYPES = ['head', 'body', 'legs'];
const INK = '#1b1533';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// Where the game server is: the same place locally; the MusicGrid server when the pages are on stevenhester.com.
const API = /(^|\.)stevenhester\.com$/.test(location.hostname) ? 'https://music-grid-io-42616e204fd3.herokuapp.com/wl' : '';
const post = (url, b) => fetch(API + url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });

function stroke(g, s) {
  const p = s.p; g.globalCompositeOperation = s.t === 'e' ? 'destination-out' : 'source-over';
  g.strokeStyle = g.fillStyle = s.c; g.lineWidth = s.w; g.lineCap = g.lineJoin = 'round';
  g.beginPath(); g.moveTo(p[0], p[1]);
  if (p.length < 4) g.lineTo(p[0] + .1, p[1]);
  for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
  if (p.length >= 4) g.lineTo(p[p.length - 2], p[p.length - 1]);
  if (s.t === 'f') { g.closePath(); g.fill(); g.lineWidth = 3; }
  g.stroke(); g.globalCompositeOperation = 'source-over';
}
function paint(cv, strokes, scale = cv.width / W) {
  const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(scale, 0, 0, scale, 0, 0);
  strokes.forEach(s => stroke(g, s));
}

// Starter parts: the title-screen cast, and stand-ins when someone's drawing goes missing.
const oval = (x, y, rx, ry, n = 28) => Array.from({ length: n + 1 }, (_, i) => [x + rx * Math.cos(i / n * 6.2832), y + ry * Math.sin(i / n * 6.2832)]).flat().map(Math.round);
const fill = (c, p) => [{ t: 'f', c, w: 3, p }, { t: 'p', c: INK, w: 7, p: [...p, p[0], p[1]] }];
const line = (p, w = 7, c = INK) => [{ t: 'p', c, w, p }];
const limb = (p, c, w = 26) => [{ t: 'p', c: INK, w: w + 13, p }, { t: 'p', c, w, p }];
const eye = (x, y, r = 18, dx = 4) => [...fill('#ffffff', oval(x, y, r, r)), ...fill(INK, oval(x + dx, y + 2, r / 4, r / 4, 10))];
const box = (x, y, w, h) => { const p = []; const c = [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]; for (let i = 0; i < 4; i++) for (let k = 0; k < 8; k++) p.push(Math.round(c[i][0] + (c[i + 1][0] - c[i][0]) * k / 8), Math.round(c[i][1] + (c[i + 1][1] - c[i][1]) * k / 8)); return p; };
const neck = c => limb([200, 225, 200, 262, 200, 300], c, 40);
const FIGHTERS = {
  head: [
    [...neck('#ff8fa3'), ...fill('#ff8fa3', oval(200, 150, 88, 98)), ...eye(165, 125, 26), ...eye(235, 130, 15), ...fill('#8d1f3c', oval(200, 198, 42, 18)), ...line([120, 80, 140, 30, 160, 62, 190, 18, 210, 55, 250, 20, 262, 72])],
    [...neck('#8ecae6'), ...fill('#8ecae6', box(105, 70, 190, 160)), ...eye(200, 130, 38, 10), ...line([140, 200, 160, 190, 180, 205, 200, 190, 220, 205, 240, 190, 262, 202]), ...line([200, 68, 200, 25]), ...fill('#ffd400', oval(200, 22, 13, 13))],
    [...neck('#ffd400'), ...fill('#ffd400', oval(200, 150, 70, 85)), ...eye(178, 125, 15, 5), ...eye(220, 125, 15, 5), ...fill('#ff7a00', [215, 150, 250, 158, 330, 168, 270, 185, 215, 185]), ...line([190, 65, 175, 25]), ...line([205, 64, 212, 18])],
    [...neck('#7bc950'), ...fill('#7bc950', oval(200, 165, 125, 62)), ...eye(125, 95, 27, -6), ...eye(275, 95, 27, 8), ...line([105, 180, 150, 205, 200, 210, 250, 205, 298, 176])]
  ],
  body: [
    [...limb([120, 70, 50, 120, 30, 40], '#ff8fa3'), ...limb([280, 70, 350, 120, 375, 215], '#ff8fa3'), ...limb([200, 0, 200, 20, 200, 45], '#ff8fa3', 40), ...fill('#2b59ff', box(115, 40, 170, 235)), ...line([200, 45, 200, 270]), ...fill('#ffd400', oval(200, 110, 8, 8, 10)), ...fill('#ffd400', oval(200, 170, 8, 8, 10)), ...limb([170, 278, 170, 300], '#2b59ff', 36), ...limb([230, 278, 230, 300], '#2b59ff', 36)],
    [...limb([200, 0, 200, 20, 200, 45], '#7bc950', 40), ...limb([110, 130, 30, 150, 25, 240], '#7bc950', 18), ...limb([115, 180, 60, 220, 75, 280], '#7bc950', 18), ...limb([290, 130, 370, 100, 365, 25], '#7bc950', 18), ...fill('#7bc950', oval(200, 155, 108, 128)), ...fill('#d8f3b0', oval(200, 180, 62, 78)), ...line([195, 195, 205, 200])],
    [...limb([130, 80, 40, 60, 25, 140], '#f2b880', 44), ...limb([270, 80, 360, 60, 375, 140], '#f2b880', 44), ...limb([200, 0, 200, 20, 200, 50], '#f2b880', 48), ...fill('#f2b880', [90, 45, 200, 30, 310, 45, 300, 130, 245, 210, 240, 298, 160, 298, 155, 210, 100, 130]), ...line([125, 110, 160, 130, 195, 108]), ...line([205, 108, 240, 130, 275, 110]), ...line([200, 150, 200, 225], 5)],
    [...limb([200, 0, 200, 20, 200, 45], '#8ecae6', 40), ...limb([140, 100, 70, 170, 130, 200], '#8ecae6'), ...limb([260, 100, 340, 170, 265, 200], '#8ecae6'), ...fill('#e5383b', [165, 40, 235, 40, 275, 150, 300, 295, 100, 295, 125, 150]), ...fill('#ffffff', oval(170, 150, 13, 13)), ...fill('#ffffff', oval(230, 190, 13, 13)), ...fill('#ffffff', oval(165, 245, 13, 13))]
  ],
  legs: [
    [...limb([170, 0, 170, 130, 165, 250], '#f2b880'), ...limb([230, 0, 230, 130, 240, 250], '#f2b880'), ...fill('#e5383b', [135, 0, 265, 0, 275, 75, 207, 75, 200, 45, 193, 75, 125, 75]), ...fill('#1b1533', oval(145, 268, 46, 18)), ...fill('#1b1533', oval(260, 268, 46, 18))],
    [...limb([170, 0, 120, 110, 180, 160, 130, 265], '#ffd400', 12), ...limb([230, 0, 285, 110, 220, 160, 270, 265], '#ffd400', 12), ...line([95, 280, 130, 262, 165, 282], 10, '#ff7a00'), ...line([235, 282, 270, 262, 310, 280], 10, '#ff7a00')],
    [...limb([200, 0, 200, 60, 200, 160], '#8d99ae', 44), ...fill('#3a3550', oval(200, 215, 72, 72)), ...fill('#ffd400', oval(200, 215, 28, 28))],
    [...[120, 160, 200, 240, 280].flatMap((x, i) => limb([200 + (i - 2) * 16, 20, x, 120, x + (i % 2 ? 26 : -26), 190, x + (i - 2) * 14, 270], '#b79ced', 20)), ...fill('#b79ced', oval(200, 22, 66, 34))]
  ]
};
// faces: top of head / eyes / mouth, skin runs edge to edge between x 90 and 310
const skin = (c, y0, y1) => fill(c, box(90, y0, 220, y1 - y0));
const chin = c => fill(c, [90, 0, 310, 0, 310, 150, 270, 230, 200, 260, 130, 230, 90, 150]);
const SUSPECTS = {
  head: [
    [...skin('#f2b880', 170, 300), ...fill('#6b3e26', [60, 230, 70, 120, 120, 60, 200, 40, 280, 60, 330, 120, 340, 230, 300, 175, 200, 160, 100, 175])],
    [...skin('#c68b59', 200, 300), ...fill('#1b1533', box(80, 185, 240, 25)), ...fill('#1b1533', box(130, 30, 140, 160)), ...fill('#e5383b', box(130, 150, 140, 22))],
    [...skin('#ffd9b0', 120, 300), ...fill('#ffd9b0', oval(200, 130, 110, 80)), ...line([130, 120, 150, 60, 170, 110, 200, 40, 230, 110, 250, 60, 270, 120], 6, '#ff7a00')]
  ],
  body: [
    [...skin('#f2b880', 0, 300), ...eye(150, 150, 38, 8), ...eye(255, 150, 38, -8), ...line([105, 90, 190, 110], 10), ...line([215, 110, 300, 85], 10)],
    [...skin('#c68b59', 0, 300), ...fill('#1b1533', [100, 120, 190, 120, 185, 180, 110, 180]), ...fill('#1b1533', [210, 120, 300, 120, 295, 180, 220, 180]), ...line([190, 135, 210, 135], 6)],
    [...skin('#ffd9b0', 0, 300), ...eye(200, 150, 60, 0), ...line([135, 70, 200, 55, 265, 70], 12)]
  ],
  legs: [
    [...chin('#f2b880'), ...fill('#8d1f3c', [140, 80, 260, 80, 240, 130, 160, 130]), ...fill('#ffffff', box(160, 80, 80, 18))],
    [...chin('#c68b59'), ...fill('#3a2418', [110, 60, 200, 40, 290, 60, 300, 110, 250, 85, 200, 95, 150, 85, 100, 110]), ...line([170, 140, 230, 140], 8)],
    [...chin('#ffd9b0'), ...fill('#1b1533', oval(200, 110, 45, 30)), ...fill('#ff8fa3', oval(200, 125, 22, 10))]
  ]
};
// rides, left to right: front / middle / back; roof line at y 90, floor at y 230, wheels below
const wheel = x => [...fill('#1b1533', oval(x, 240, 42, 42)), ...fill('#c9c3d9', oval(x, 240, 16, 16, 12))];
const RIDES = {
  head: [
    [...fill('#e5383b', [400, 90, 230, 90, 130, 150, 30, 170, 20, 230, 400, 230]), ...fill('#ffd400', oval(45, 190, 18, 14)), ...wheel(140), ...fill('#8ecae6', [380, 100, 250, 100, 180, 145, 380, 145])],
    [...fill('#7bc950', [400, 90, 300, 70, 120, 110, 20, 200, 120, 230, 400, 230]), ...eye(140, 140, 20, -6), ...fill('#ffffff', [40, 200, 70, 200, 55, 222]), ...wheel(200)]
  ],
  body: [
    [...fill('#2b59ff', box(0, 90, 400, 140)), ...[40, 150, 260].flatMap(x => fill('#d6e3ff', box(x, 110, 90, 60))), ...wheel(200)],
    [...fill('#ffd400', box(0, 120, 400, 110)), ...fill('#8ecae6', oval(200, 120, 150, 60)), ...fill('#ff8fa3', oval(150, 105, 22, 22)), ...fill('#f2b880', oval(250, 100, 22, 22)), ...wheel(90), ...wheel(310)]
  ],
  legs: [
    [...fill('#e5383b', [0, 90, 300, 90, 380, 150, 380, 230, 0, 230]), ...fill('#ff7a00', [380, 180, 400, 150, 400, 220]), ...wheel(260)],
    [...fill('#c9c3d9', [0, 90, 260, 90, 330, 40, 330, 280, 260, 230, 0, 230]), ...fill('#ff7a00', [330, 120, 400, 160, 330, 200]), ...fill('#ffd400', [330, 140, 375, 160, 330, 180])]
  ]
};
// homes: roof / house / yard, walls run between x 80 and 320
const HOMES = {
  head: [
    [...fill('#e5383b', [40, 300, 200, 90, 360, 300]), ...fill('#8d5a3c', box(270, 110, 40, 110))],
    [...fill('#c9c3d9', box(80, 140, 240, 160)), ...[80, 140, 200, 260].flatMap(x => fill('#c9c3d9', box(x, 100, 40, 45))), ...fill('#e5383b', [195, 100, 195, 20, 250, 40, 195, 60])],
    [...fill('#7bc950', oval(200, 300, 150, 170)), ...fill('#ffd400', oval(200, 135, 20, 20))]
  ],
  body: [
    [...fill('#fff6e5', box(80, 0, 240, 300)), ...fill('#8ecae6', box(110, 50, 70, 70)), ...fill('#8ecae6', box(220, 50, 70, 70)), ...fill('#8ecae6', box(110, 180, 70, 70)), ...fill('#ff8fa3', box(220, 180, 70, 70))],
    [...fill('#8d5a3c', box(80, 0, 240, 300)), ...[40, 90, 140, 190, 240].flatMap(y => line([80, y, 320, y], 5)), ...fill('#ffd400', box(160, 110, 80, 80))],
    [...fill('#d6e3ff', box(80, 0, 240, 300)), ...line([200, 0, 200, 300], 6), ...line([80, 150, 320, 150], 6), ...fill('#ffd9b0', oval(140, 90, 18, 18))]
  ],
  legs: [
    [...fill('#7bc950', box(0, 230, 400, 70)), ...fill('#fff6e5', box(80, 0, 240, 230)), ...fill('#8d5a3c', box(170, 110, 60, 120)), ...fill('#e5383b', oval(60, 240, 14, 14)), ...fill('#ffd400', oval(350, 250, 14, 14))],
    [...fill('#2b59ff', box(0, 200, 400, 100)), ...fill('#c9c3d9', box(80, 0, 240, 200)), ...fill('#8d5a3c', [160, 200, 240, 200, 260, 290, 140, 290]), ...fill('#7bc950', [20, 260, 40, 230, 60, 260])]
  ]
};
const STARTERS = { fighters: FIGHTERS, suspects: SUSPECTS, rides: RIDES, homes: HOMES, telephone: FIGHTERS };

// How each mode looks: part labels, which way the parts stack, where the joins are, the question it asks.
const MODES = {
  fighters: { title: 'Fighters', blurb: 'Head, body, legs. Who wins at…?', icon: '🥊', thing: 'fighter', stem: 'Who wins at…', parts: ['head', 'body', 'legs'], ask: ['a head', 'a body', 'legs'], nameKind: 'Fighter name', qKind: 'Contest', qHint: 'folding a fitted sheet', nameHint: 'Gravy Dennis',
    guides: { head: [['neck', 175, 300], ['neck', 225, 300]], body: [['neck', 175, 0], ['neck', 225, 0], ['hip', 150, 300], ['hip', 250, 300]], legs: [['hip', 150, 0], ['hip', 250, 0]] } },
  suspects: { title: 'Most Likely To', blurb: 'Top of head, eyes, mouth. Who’s more likely to…?', icon: '🕵️', thing: 'suspect', stem: 'Who’s more likely to…', parts: ['top of head', 'eyes', 'mouth'], ask: ['the top of a head', 'eyes', 'a mouth and chin'], nameKind: 'Their name', qKind: 'Likely to…', qHint: 'steal your fries', nameHint: 'Aunt Cheryl',
    guides: { head: [['face', 90, 300], ['face', 310, 300]], body: [['face', 90, 0], ['face', 310, 0], ['face', 90, 300], ['face', 310, 300]], legs: [['face', 90, 0], ['face', 310, 0]] } },
  rides: { title: 'Dream Rides', blurb: 'Front, middle, back. Which would you rather take…?', icon: '🚗', thing: 'ride', stem: 'Which would you rather take…', parts: ['front', 'middle', 'back'], ask: ['the front of a vehicle', 'the middle of a vehicle', 'the back of a vehicle'], nameKind: 'Model name', qKind: 'Take it…', qHint: 'to prom', nameHint: 'The Divorce Van', row: true,
    guides: { head: [['roof', 400, 90], ['floor', 400, 230]], body: [['roof', 0, 90], ['floor', 0, 230], ['roof', 400, 90], ['floor', 400, 230]], legs: [['roof', 0, 90], ['floor', 0, 230]] } },
  telephone: { title: 'Telephone', blurb: 'Draw a part, guess it, draw the guess. Then they fight.', icon: '📞', thing: 'creature', stem: 'Who wins at…', parts: ['head', 'body', 'legs'], ask: ['the head', 'the body', 'the legs'], nameKind: 'Name', qKind: 'Contest', qHint: 'karaoke', nameHint: '', chain: true,
    guides: { head: [['neck', 175, 300], ['neck', 225, 300]], body: [['neck', 175, 0], ['neck', 225, 0], ['hip', 150, 300], ['hip', 250, 300]], legs: [['hip', 150, 0], ['hip', 250, 0]] } },
  homes: { title: 'Dream Homes', blurb: 'Roof, house, yard. Where would you rather…?', icon: '🏡', thing: 'home', stem: 'Where would you rather…', parts: ['roof', 'house', 'front yard'], ask: ['a roof', 'the house itself', 'the front door and yard'], nameKind: 'Listing title', qKind: 'Rather…', qHint: 'spend your honeymoon', nameHint: 'Cozy Crypt',
    guides: { head: [['wall', 80, 300], ['wall', 320, 300]], body: [['wall', 80, 0], ['wall', 320, 0], ['wall', 80, 300], ['wall', 320, 300]], legs: [['wall', 80, 0], ['wall', 320, 0]] } }
};

const cache = {};
function getPart(id) {
  const m = /^starter-(\w+)-(\w+)-(\d+)$/.exec(id);
  if (m) { const set = STARTERS[m[1]][m[2]]; return Promise.resolve(set[m[3] % set.length]); }
  return cache[id] ||= fetch(API + '/part?c=' + window.CODE + '&id=' + id).then(r => { if (!r.ok) throw 0; return r.json(); }).catch(() => { delete cache[id]; return []; });
}
function partEl(id, type, px = 800) {
  const cv = document.createElement('canvas'); cv.width = px; cv.height = px * H / W; cv.className = 'part ' + type;
  getPart(id).then(s => paint(cv, s)); return cv;
}
function partialEl(list, px) {
  const d = document.createElement('div'); d.className = 'fighter';
  TYPES.forEach(t => { const x = list.find(p => p.type === t); if (x) d.append(partEl(x.id, t, px)); else { const b = document.createElement('div'); b.className = 'part ' + t + ' blank'; d.append(b); } });
  return d;
}
function fighterEl(f, px, mode = window.MODE || 'fighters') { const d = document.createElement('div'); d.className = 'fighter' + (MODES[mode].row ? ' row' : ''); TYPES.forEach(t => d.append(partEl(f[t], t, px))); return d; }

// Keepsake card as an image.
async function cardImage(f, mode = window.MODE || 'fighters') {
  const M = MODES[mode], cv = document.createElement('canvas'); cv.width = 800; cv.height = 1100; const g = cv.getContext('2d');
  const disp = px => `${px}px "Futura-CondensedExtraBold","Futura Condensed ExtraBold",Impact,"Roboto Condensed",sans-serif`;
  g.fillStyle = f.round === 2 ? '#d6e3ff' : '#ffd9dc'; g.fillRect(0, 0, 800, 1100); g.fillStyle = INK; g.fillRect(0, 840, 800, 260);
  // The drawing sits on white, like the canvas it was drawn on.
  g.fillStyle = '#fff'; g.beginPath(); M.row ? g.roundRect(30, 315, 740, 210, 18) : g.roundRect(205, 20, 390, 830, 18); g.fill();
  for (let i = 0; i < 3; i++) {
    const t = document.createElement('canvas'); t.width = 800; t.height = 600; paint(t, await getPart(f[TYPES[i]]));
    if (M.row) g.drawImage(t, 40 + i * 240, 330, 240, 180); else g.drawImage(t, 220, 30 + i * 270, 360, 270);
  }
  g.textAlign = 'center'; const fit = (s, y, px, c) => { do g.font = disp(px--); while (g.measureText(s).width > 730); g.fillStyle = c; g.fillText(s, 400, y); };
  fit(f.name.toUpperCase(), 940, 84, '#ffd400');
  const c = f.credits || {}; g.font = '26px -apple-system,Roboto,sans-serif'; g.fillStyle = '#cfc9e6';
  g.fillText(M.parts.map((p, i) => `${p[0].toUpperCase() + p.slice(1)}: ${c[TYPES[i]] || '?'}`).join('   '), 400, 1000, 740);
  g.fillText(`${mode === 'telephone' ? '' : 'Built by '}${f.ownerName || '?'}   ${f.wins} ${f.wins === 1 ? 'win' : 'wins'}   Wrong Legs`, 400, 1050, 740);
  return cv.toDataURL('image/png');
}
