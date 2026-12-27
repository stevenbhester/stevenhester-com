// The Fridge: plans are papers stuck to a fridge door, and your vote is your magnet.
// One page, no build step. The board lives on the server; this file draws it, sends what a
// person did (never the whole board), and listens for what everyone else did.
(() => {
'use strict';

const API = /(^|\.)stevenhester\.com$/.test(location.hostname)
  ? 'https://music-grid-io-42616e204fd3.herokuapp.com/ff'
  : `http://${location.hostname}:5055/ff`;   // a server run on this machine, for working on the page
const ART = window.FRIDGE_ART || { magnets: {}, icons: {}, stickers: {} };
const TZ = 'America/Chicago';   // every time on the fridge is kitchen time, whatever the device thinks
const DAY_START = 7 * 60, DAY_END = 22 * 60, STEP = 30, ROWS = (DAY_END - DAY_START) / STEP;
const MAGNETS = ['banana', 'dinosaur', 'taco', 'pickle', 'cactus', 'armadillo', 'boot', 'donut', 'lobster', 'train', 'rocket', 'mushroom',
  'whale', 'pizza', 'owl', 'snail', 'strawberry', 'guitar', 'frog', 'crab', 'avocado', 'hotdog', 'bee', 'moon'];
const TYPES = [['outing', 'Outing'], ['kids', 'Kids'], ['food', 'Food'], ['shopping', 'Shopping'], ['babysitting', 'Babysitting']];
const REASONS = [['nap', 'Nap'], ['far', 'Too far'], ['tired', 'Too tired'], ['busy', 'Already busy'], ['other', 'Other']];

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};

// ---------- small things ----------

const $ = s => document.querySelector(s);
// Builds an element. People's words only ever go in as text, never as HTML.
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'value') el.value = v;
    else if (k === 'style') for (const p in v) el.style.setProperty(p, v[p]);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid);
  return el;
}
// One of our own drawings (fridge-art.js), never anything a person typed.
function art(group, name, cls) {
  const s = document.createElement('span');
  s.className = 'art ' + (cls || '');
  s.innerHTML = `<svg viewBox="${group === 'icons' ? '0 0 24 24' : '0 0 48 48'}" aria-hidden="true">${ART[group][name] || ''}</svg>`;
  return s;
}
function magnet(p, cls) {
  if (!p) return h('span', { class: 'mag blank ' + (cls || '') });
  const m = p.magnet ? art('magnets', p.magnet, 'mag ' + (cls || '')) : h('span', { class: 'mag letter ' + (cls || ''), text: p.name.slice(0, 1).toUpperCase() });
  m.title = p.name;
  return m;
}
// Appends children the way h() does: lists are flattened, and nothing is skipped as the text "null".
const add = (el, ...kids) => { for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k); return el; };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const hash = s => { let n = 0; for (const c of String(s)) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n; };
const list = names => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];

// ---------- kitchen time ----------

let skew = 0;   // the server's clock minus this device's
const nowMs = () => Date.now() + skew;
const clockFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function wall(ms = nowMs()) {
  const p = {};
  for (const x of clockFmt.formatToParts(new Date(ms))) p[x.type] = x.value;
  return { day: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayName = d => WEEKDAYS[new Date(d + 'T12:00:00Z').getUTCDay()];
const dayShort = d => dayName(d).slice(0, 3);
const dayDate = d => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8))}`;
// 10:30, 2:00; am or pm only where a 7am to 10pm day leaves it unclear.
function clock(min) {
  const hr = Math.floor(min / 60), m = String(min % 60).padStart(2, '0');
  return `${((hr + 11) % 12) + 1}:${m}${hr < 10 ? 'am' : hr >= 19 ? 'pm' : ''}`;
}
const clockFull = min => `${((Math.floor(min / 60) + 11) % 12) + 1}:${String(min % 60).padStart(2, '0')} ${min < 720 ? 'am' : 'pm'}`;
const span = s => `${clock(s.start)} to ${clock(s.start + s.minutes)}`;
const lengthWords = m => m < 60 ? `${m} minutes` : m === 60 ? '1 hour' : `${m / 60} hours`;
const isPast = (day, min) => { const w = wall(); return day < w.day || (day === w.day && min < w.min); };

// ---------- state ----------

let key = '', meId = null;
let server = { v: -1, state: null };   // what the server last said
let S = null;                          // that, plus my changes it has not confirmed yet
const pending = [];
const ui = { screen: 'gate', tab: 'door', day: null, sheet: null, gateMsg: '', who: { name: '', pick: false }, paint: null, council: null, letter: null };
const wide = matchMedia('(min-width: 900px)');

const person = id => S.people.find(p => p.id === id);
const idea = id => S.ideas.find(i => i.id === id);
const me = () => person(meId);
const byTime = (a, b) => a.day.localeCompare(b.day) || a.start - b.start || a.id.localeCompare(b.id);
const slotsOf = id => S.slots.filter(s => s.ideaId === id).sort(byTime);
const slotsOn = day => S.slots.filter(s => s.day === day && idea(s.ideaId)).sort(byTime);
const kids = () => S.people.filter(p => p.kid);

function tally(slot) {
  const t = { in: [], out: [], no: [] };
  for (const [pid, v] of Object.entries(slot.votes || {})) if (t[v.v] && person(pid)) t[v.v].push(pid);
  t.score = t.in.length - t.no.length;
  return t;
}
// How a paper hangs says how the plan is doing, so nobody has to read a number.
function paperState(slot) {
  if (slot.locked) return 'locked';
  const t = tally(slot);
  if (t.score >= 3) return 'bright';
  if (t.no.length && t.score <= 0) return 'peel';
  if (t.score >= 1) return 'held';
  return 'tilt';
}
function tallyWords(t) {
  const bits = [];
  if (t.in.length) bits.push(`${t.in.length} in`);
  if (t.no.length) bits.push(`${t.no.length} not then`);
  if (t.out.length) bits.push(`${t.out.length} sitting out`);
  return bits.join(' · ') || 'No votes yet';
}
// The red stamp a paper gets when it is on the door at a time the place is shut.
function stamp(i, day, start, minutes) {
  if (!i.hours || !(day in i.hours)) return null;
  const hrs = i.hours[day];
  if (!hrs) return `Closed ${dayName(day)}s`;
  if (start < hrs[0]) return `Opens ${clock(hrs[0])}`;
  if (start >= hrs[1]) return `Closed by ${clock(hrs[1])}`;
  if (start + minutes > hrs[1]) return `Closes ${clock(hrs[1])}`;
  return null;
}
const mapLink = place => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(place);
const safeLink = u => /^https?:\/\//i.test(u || '') ? u : null;

// ---------- talking to the server ----------

async function call(path, body) {
  let r;
  try {
    r = await fetch(API + path, {
      method: body ? 'POST' : 'GET', cache: 'no-store',
      headers: body ? { 'x-ff-key': key, 'content-type': 'application/json' } : { 'x-ff-key': key },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw Object.assign(new Error("Can't reach the fridge right now. Check your connection."), { offline: true }); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong. Try again.'), { status: r.status, code: j.code });
  return j;
}

function recompute() {
  if (!server.state) { S = null; return; }
  if (!pending.length) { S = server.state; return; }
  S = JSON.parse(JSON.stringify(server.state));
  for (const p of pending) { try { p.apply && p.apply(S); } catch {} }
}
function takeServer(d, force) {
  if (d.now) skew = d.now - Date.now();
  if (d.state == null || d.v == null) return;
  if (!force && d.v < server.v) return;
  server = { v: d.v, state: d.state };
  recompute();
  if (ui.screen === 'main' && !me()) { meId = null; store.del('ff.me'); ui.screen = 'who'; }
  if (ui.screen === 'main') hearPokes(true);
  render();
}
async function refresh() {
  if (!key) return;
  try {
    const d = await call('/state' + (server.v > 0 ? '?v=' + server.v : ''));
    if (d.unchanged) { if (d.now) skew = d.now - Date.now(); return; }
    takeServer(d, true);
  } catch (e) { if (e.status === 401) signOut('That password stopped working.'); }
}

// What my own change looks like, drawn at once while the server is still thinking.
const APPLY = {
  vote: a => s => {
    const sl = s.slots.find(x => x.id === a.slotId); if (!sl) return;
    if (a.v == null) delete sl.votes[meId];
    else sl.votes[meId] = a.v === 'in' ? { v: 'in', bringing: a.bringing || [] } : a.v === 'no' ? (a.why ? { v: 'no', why: a.why } : { v: 'no' }) : { v: 'out' };
  },
  move: a => s => {
    const sl = s.slots.find(x => x.id === a.slotId); if (!sl) return;
    const day = a.day || sl.day, start = a.start == null ? sl.start : a.start;
    if (day !== sl.day || Math.abs(start - sl.start) > 60) sl.votes = sl.votes[meId] ? { [meId]: sl.votes[meId] } : {};
    if (day !== sl.day || start !== sl.start) delete sl.placeholderTime;
    sl.day = day; sl.start = start;
    sl.minutes = Math.min(a.minutes == null ? sl.minutes : a.minutes, DAY_END - start);
  },
  place: a => s => {
    const i = s.ideas.find(x => x.id === a.ideaId); if (!i) return;
    i.frozen = false;
    s.slots.push({ id: a.tmp, tmp: true, ideaId: i.id, day: a.day, start: a.start, minutes: Math.min(a.minutes || i.minutes, DAY_END - a.start), locked: false, votes: {}, by: meId });
  },
  unplace: a => s => { s.slots = s.slots.filter(x => x.id !== a.slotId); },
  lock: a => s => {
    const sl = s.slots.find(x => x.id === a.slotId); if (!sl) return;
    sl.locked = a.on !== false;
    if (sl.locked) s.slots = s.slots.filter(x => x === sl || x.ideaId !== sl.ideaId);
  },
  want: a => s => {
    const i = s.ideas.find(x => x.id === a.id); if (!i) return;
    i.wants = (i.wants || []).filter(id => id !== meId);
    if (a.on !== false) i.wants.push(meId);
  },
  note: a => s => { s.notes.push({ id: a.tmp, tmp: true, ideaId: a.ideaId, by: meId, text: a.text, at: nowMs() }); },
  delNote: a => s => { s.notes = s.notes.filter(n => n.id !== a.id); },
  letter: a => s => { const l = s.letters.find(x => x.id === a.id); if (l) { l.x = a.x; l.y = a.y; l.rot = a.rot; } },
  sticker: a => s => { s.stickers.push({ id: 'tmp' + a.x + a.y, tmp: true, ideaId: a.ideaId, by: meId, kind: a.kind, x: a.x, y: a.y, rot: a.rot, at: nowMs() }); },
  freeze: a => s => {
    const i = s.ideas.find(x => x.id === a.id); if (!i) return;
    i.frozen = a.on !== false;
    if (i.frozen) s.slots = s.slots.filter(x => x.ideaId !== i.id);
  },
};
const DONE = {
  vote: 'Vote saved', move: 'Moved', place: 'Pencilled in', unplace: 'Back in the junk drawer', want: 'Got it', note: 'Note added',
  delNote: 'Note erased', sticker: 'Slapped on', delSticker: 'Peeled off', band: 'Marked', delBand: 'Cleared', addIdea: 'On the fridge', editIdea: 'Saved', delIdea: 'Thrown away', freeze: 'Done', lock: 'Done',
};

let queue = Promise.resolve(), tmpN = 0;
// Do something: show it at once, tell the server, and put it back (and say so) if the server says no.
function act(action, opts = {}) {
  const a = { ...action };
  if (a.type === 'place' || a.type === 'note') a.tmp = 'tmp' + (++tmpN);
  // Touching a paper that had gone moldy wipes it clean.
  const touched = a.type === 'vote' ? (S.slots.find(x => x.id === a.slotId) || {}).ideaId : a.type === 'note' ? a.ideaId : a.type === 'want' ? a.id : null;
  if (touched && idea(touched) && moldLevel(idea(touched))) { opts = { ...opts, quiet: false, done: 'Squeak! Wiped the mold off.' }; sound('squeak'); }
  const p = { apply: APPLY[a.type] ? APPLY[a.type](a) : null };
  pending.push(p);
  recompute(); render();
  const { tmp, ...wire } = a;
  const run = queue.then(() => call('/act', { who: meId, action: wire })).then(r => {
    pending.splice(pending.indexOf(p), 1);
    takeServer(r);
    if (r.canUndo && !opts.quiet) toast(opts.done || (a.type === 'lock' ? (a.on === false ? 'Unlocked' : 'Locked in') : DONE[a.type]) || 'Done', { undo: r.logId });
    return r;
  }, e => {
    pending.splice(pending.indexOf(p), 1);
    recompute();
    if (e.code === 'who') { meId = null; store.del('ff.me'); ui.screen = 'who'; }
    else if (e.status === 401) return signOut('That password stopped working.'), null;
    render();
    toast(APPLY[a.type] ? `That didn't stick, so it's back how it was. ${e.message}` : e.message, { bad: true });
    return null;
  });
  queue = run.catch(() => {});
  return run;
}
async function undo(logId) {
  try { takeServer(await call('/act', { who: meId, action: { type: 'undo', logId } })); toast('Undone'); }
  catch (e) { toast(e.message, { bad: true }); }
}

// Live updates. The stream needs a one-use ticket, because it cannot send the password header.
let es = null, connecting = false, backoff = 1000, retryTimer = 0;
async function connectLive() {
  if (es || connecting || !key || ui.screen === 'gate' || document.hidden) return;
  connecting = true;
  try {
    const { ticket } = await call('/ticket', {});
    es = new EventSource(API + '/live?ticket=' + encodeURIComponent(ticket));
    es.addEventListener('state', e => { backoff = 1000; try { takeServer(JSON.parse(e.data)); } catch {} });
    es.addEventListener('hello', e => { backoff = 1000; try { if (JSON.parse(e.data).v !== server.v) refresh(); } catch {} });
    es.onerror = () => { dropLive(); retryLive(); };   // a ticket works once, so reconnect by hand with a new one
  } catch { retryLive(); }
  connecting = false;
}
function dropLive() { if (es) { es.close(); es = null; } }
function retryLive() {
  clearTimeout(retryTimer);
  retryTimer = setTimeout(connectLive, backoff);
  backoff = Math.min(backoff * 2, 30000);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (ui.screen === 'main') store.set('ff.left', String(nowMs())); return; }
  if (ui.screen === 'gate') return;
  // Back after a while counts as a new visit: say what changed.
  if (ui.screen === 'main' && nowMs() - Number(store.get('ff.left') || 0) > 10 * 60e3) loadNews(true);
  refresh();
  if (!es || es.readyState === 2) { dropLive(); connectLive(); }
});
window.addEventListener('online', () => { refresh(); connectLive(); });
// A slow second opinion, in case the stream went quiet without saying so.
setInterval(() => { if (!document.hidden && ui.screen !== 'gate') refresh(); }, 20000);
window.addEventListener('pagehide', () => { if (ui.screen === 'main') store.set('ff.left', String(nowMs())); });
setInterval(() => { if (ui.screen === 'main' && !document.hidden) loadWeather(); }, 3600e3);
// The clock moves: past hours dim, and "today" changes.
setInterval(() => { if (ui.screen === 'main' && !document.hidden) render(); }, 60000);

// ---------- getting in ----------

function signOut(msg) {
  key = ''; store.del('ff.key'); dropLive();
  server = { v: -1, state: null }; S = null;
  ui.screen = 'gate'; ui.gateMsg = msg || ''; ui.sheet = null;
  render();
}
async function tryKey(k, quiet) {
  key = String(k || '').trim().toLowerCase();
  if (!key) return;
  ui.gateMsg = quiet ? '' : 'Checking…'; ui.gateBusy = true; render();
  try {
    const d = await call('/state');
    store.set('ff.key', key);
    ui.gateBusy = false; ui.gateMsg = '';
    server = { v: -1, state: null };
    if (d.now) skew = d.now - Date.now();
    server = { v: d.v, state: d.state }; recompute();
    const saved = store.get('ff.me');
    meId = saved && person(saved) && person(saved).joined ? saved : null;
    if (meId) enter(); else { ui.screen = 'who'; ui.who = { name: '', pick: false }; render(); connectLive(); }
  } catch (e) {
    ui.gateBusy = false;
    if (e.status === 401) { key = ''; store.del('ff.key'); ui.gateMsg = 'That password did not work. Try again?'; }
    else if (e.offline) ui.gateMsg = e.message + ' Then try again.';
    else ui.gateMsg = e.message;
    ui.screen = 'gate'; render();
  }
}
function enter() {
  ui.screen = 'main';
  const w = wall();
  ui.day = S.days.includes(w.day) ? w.day : (S.days.find(d => d > w.day) || S.days[S.days.length - 1] || null);
  // After the last day, the fridge opens to the leftovers first: the keepsake.
  if (S.days.length && w.day > S.days[S.days.length - 1]) ui.tab = 'inside';
  hearPokes(false);
  if (myPokes().length) ui.sheet = { kind: 'gone', skip: [] };
  render();
  connectLive();
  call('/act', { who: meId, action: { type: 'hello' } }).catch(() => {});
  loadNews(true); loadWeather();
  if (!wide.matches) requestAnimationFrame(() => { const t = $('.daycard.today'); if (t) t.scrollIntoView({ block: 'start' }); });
}
async function join(name, mag) {
  try {
    const r = await call('/act', { who: null, action: mag ? { type: 'join', name, magnet: mag } : { type: 'join', name } });
    meId = r.out.me; store.set('ff.me', meId);
    takeServer(r, true);
    enter();
  } catch (e) {
    if (e.code === 'magnet') { ui.who = { name, pick: true }; render(); }
    else { toast(e.message, { bad: true }); refresh(); }
  }
}

function closedFridge(...inside) {
  return h('div', { class: 'gate' },
    h('div', { class: 'fridge-closed' },
      h('span', { class: 'badge', text: 'The Fridge' }),
      h('span', { class: 'handle' }),
      h('div', { class: 'gate-note' }, h('span', { class: 'gate-magnet' }), inside)));
}
function gateScreen() {
  return closedFridge(
    h('form', { autocomplete: 'off', onsubmit: e => { e.preventDefault(); tryKey($('#pw').value); } },
      h('label', { for: 'pw', class: 'hand', text: "What's the password?" }),
      h('input', { id: 'pw', type: 'password', 'data-keep': 'pw', autocomplete: 'current-password', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', required: true }),
      h('button', { class: 'btn primary', type: 'submit', disabled: ui.gateBusy, text: 'Open the fridge' }),
      h('p', { class: 'gate-msg', role: 'alert', text: ui.gateMsg })));
}
function whoScreen() {
  const w = ui.who, known = S.people.filter(p => !p.kid);
  const taken = new Set(S.people.filter(p => p.magnet && p.name.trim().toLowerCase() !== w.name.trim().toLowerCase()).map(p => p.magnet));
  if (w.pick) {
    return h('div', { class: 'who' },
      h('h1', { class: 'hand', text: `Pick your magnet, ${w.name}` }),
      h('p', { class: 'sub', text: 'It goes on every plan you vote for. Faded ones are taken.' }),
      h('div', { class: 'magnets' }, MAGNETS.map(m => h('button', {
        class: 'magpick', disabled: taken.has(m), 'aria-label': m + (taken.has(m) ? ' (taken)' : ''), onclick: () => join(w.name, m),
      }, art('magnets', m, 'mag big'), h('span', { text: m })))),
      h('button', { class: 'btn ghost', text: '‹ Not ' + w.name + '?', onclick: () => { ui.who = { name: '', pick: false }; render(); } }));
  }
  const go = name => {
    name = String(name || '').trim().slice(0, 24);
    if (!name) return;
    const p = S.people.find(x => x.name.trim().toLowerCase() === name.toLowerCase());
    if (p && p.magnet) join(p.name); else { ui.who = { name: p ? p.name : name, pick: true }; render(); }
  };
  return h('div', { class: 'who' },
    h('h1', { class: 'hand', text: "Who's at the door?" }),
    known.length ? h('div', { class: 'chips' }, known.map(p => h('button', { class: 'chip big', onclick: () => go(p.name) }, p.magnet ? magnet(p) : null, p.name))) : null,
    h('form', { class: 'who-form', autocomplete: 'off', onsubmit: e => { e.preventDefault(); go($('#nm').value); } },
      h('label', { for: 'nm', text: known.length ? 'Not on the list? Type your name' : 'Type your name' }),
      h('div', { class: 'row' },
        h('input', { id: 'nm', 'data-keep': 'nm', maxlength: 24, autocomplete: 'given-name', autocapitalize: 'words', enterkeyhint: 'go' }),
        h('button', { class: 'btn primary', type: 'submit', text: 'Next' }))));
}

// ---------- papers ----------

function paper(slot, o = {}) {
  const i = idea(slot.ideaId), st = paperState(slot), t = tally(slot), mine = (slot.votes || {})[meId];
  const over = isPast(slot.day, slot.start + slot.minutes);
  const stamped = stamp(i, slot.day, slot.start, slot.minutes);
  const el = h('div', {
    class: `paper stock-${i.type} is-${st}${o.grid ? ' in-grid' : ''}${slot.tmp ? ' pending' : ''}${mine || over ? '' : ' unvoted'}${slot.minutes <= 30 ? ' tiny' : slot.minutes <= 60 ? ' short' : ''}`,
    role: 'button', tabindex: 0, 'data-drag': 'slot', 'data-id': slot.id,
    'aria-label': `${i.title}, ${dayName(slot.day)} ${span(slot)}, ${slot.locked ? 'locked in, ' : ''}${tallyWords(t)}`,
    style: { '--tilt': ((hash(slot.id) % 2 ? 1 : -1) * (2 + hash(slot.id) % 3 * 0.6)) + 'deg' },
    onclick: () => openPaper(i.id), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPaper(i.id); } },
  });
  if (st === 'tilt') el.append(h('span', { class: 'tape' }));
  if (st === 'peel') el.append(h('span', { class: 'peelcorner' }));
  if (st === 'locked') add(el, ['tl', 'tr', 'bl', 'br'].map(c => h('span', { class: 'pin ' + c })));
  add(el,
    h('div', { class: 'p-head' }, art('icons', i.icon, 'p-icon'), h('span', { class: 'p-title', text: i.title })),
    h('div', { class: 'p-when' },
      st === 'locked' ? h('span', { class: 'tag lockedtag', text: 'Locked in' }) : null,
      h('span', { text: o.grid ? span(slot) : `${dayShort(slot.day)} ${span(slot)}` }),
      slot.placeholderTime ? h('span', { class: 'tag', text: 'time?' }) : null,
      i.confirm ? h('span', { class: 'tag', text: 'call first' }) : null),
    h('div', { class: 'p-mags' },
      t.in.map(pid => [magnet(person(pid), 'v-in' + (pid === meId ? ' me' : '') + (clash.has(slot.id + '|' + pid) ? ' shiver' : '')),
        ((slot.votes[pid].bringing || []).map(person).filter(Boolean)).map(k => h('span', { class: 'plus', text: '+' + k.name }))]),
      t.out.map(pid => magnet(person(pid), 'v-out' + (pid === meId ? ' me' : ''))),
      h('span', { class: 'p-tally', text: tallyWords(t) })),
    t.no.length ? h('div', { class: 'p-tug' }, t.no.map(pid => magnet(person(pid), 'v-no' + (pid === meId ? ' me' : '')))) : null,
    stamped ? h('span', { class: 'stamp', text: stamped }) : null,
    mine || over ? null : h('span', { class: 'needs-you', text: 'your vote?' }),
    st === 'bright' ? h('button', { class: 'btn lockit', text: 'Lock it in', onclick: e => { e.stopPropagation(); act({ type: 'lock', slotId: slot.id }); } }) : null,
    o.grid && !slot.locked && !slot.tmp ? h('span', { class: 'grip', 'data-resize': slot.id, title: 'Drag to change the length' }) : null);
  return decorate(el, i, slot);
}

// A paper with no time yet: it lives in the junk drawer (or the freezer).
function drawerPaper(i) {
  const wants = (i.wants || []).map(person).filter(Boolean), mine = (i.wants || []).includes(meId);
  return decorate(h('div', {
    class: `paper stock-${i.type} is-loose${i.frozen ? ' frozen' : ''}`, role: 'button', tabindex: 0, 'data-drag': i.frozen ? null : 'idea', 'data-id': i.id,
    style: { '--tilt': ((hash(i.id) % 2 ? 1 : -1) * 1.2) + 'deg' },
    onclick: () => openPaper(i.id), onkeydown: e => { if (e.key === 'Enter') openPaper(i.id); },
  },
    h('div', { class: 'p-head' }, art('icons', i.icon, 'p-icon'), h('span', { class: 'p-title', text: i.title })),
    h('div', { class: 'p-when' }, h('span', { text: i.area || lengthWords(i.minutes) }), i.confirm ? h('span', { class: 'tag', text: 'call first' }) : null),
    h('div', { class: 'p-mags' }, wants.map(p => magnet(p, 'v-in' + (p.id === meId ? ' me' : ''))),
      h('span', { class: 'p-tally', text: wants.length ? `${wants.length} want${wants.length === 1 ? 's' : ''} to` : 'Nobody yet' })),
    i.frozen
      ? h('button', { class: 'btn small', text: 'Take out', onclick: e => { e.stopPropagation(); act({ type: 'freeze', id: i.id, on: false }, { done: 'Out of the freezer' }); } })
      : h('div', { class: 'p-actions' },
        h('button', { class: 'btn small' + (mine ? ' on' : ''), 'aria-pressed': mine, text: mine ? '✓ I want to' : 'I want to', onclick: e => { e.stopPropagation(); act({ type: 'want', id: i.id, on: !mine }, { quiet: true }); } }),
        h('button', { class: 'btn small', text: 'Pick a time', onclick: e => { e.stopPropagation(); openPick(i.id); } }))), i, null);
}

const lockedOn = day => slotsOn(day).filter(s => s.locked);
// Each day's locked plans, as train cars in order.
function train(day) {
  const cars = lockedOn(day), w = wall(), today = day === w.day;
  const car = s => {
    const i = idea(s.ideaId);
    return h('button', { class: 'car' + (justLocked.has(s.id) ? ' coupling' : ''), onclick: e => { e.stopPropagation(); openPaper(i.id); } }, art('icons', i.icon), h('b', { text: clock(s.start) }), h('span', { text: i.title }));
  };
  // Today's engine sits at the current time: plans already under way are behind it.
  const engine = h('span', { class: 'engine' + (today ? ' puff' : ''), title: today ? 'It is ' + clockFull(w.min) : null }, art('icons', 'train'), today ? [h('i'), h('i'), h('i')] : null);
  const behind = today ? cars.filter(s => s.start <= w.min) : [];
  return h('div', { class: 'train' + (cars.length ? '' : ' empty') },
    behind.map(car), engine,
    cars.length ? cars.filter(s => !behind.includes(s)).map(car) : h('span', { class: 'car none', text: 'Nothing locked in yet' }));
}

// ---------- the time grid ----------

// Plans that overlap sit side by side, because splitting up is normal here.
function layout(slots) {
  const out = [];
  let cluster = [], ends = [], clusterEnd = -1;
  const flush = () => { for (const o of cluster) o.cols = ends.length; cluster = []; ends = []; clusterEnd = -1; };
  for (const s of slots.slice().sort((a, b) => a.start - b.start || b.minutes - a.minutes)) {
    if (cluster.length && s.start >= clusterEnd) flush();
    let c = ends.findIndex(e => e <= s.start);
    if (c < 0) { c = ends.length; ends.push(0); }
    ends[c] = s.start + s.minutes;
    const o = { slot: s, col: c, cols: 1 };
    cluster.push(o); out.push(o);
    clusterEnd = Math.max(clusterEnd, s.start + s.minutes);
  }
  flush();
  return out;
}

function dayColumn(day, rowH) {
  const w = wall(), y = m => (m - DAY_START) / STEP * rowH;
  const col = h('div', {
    class: 'daycol' + (day < w.day ? ' gone' : ''), 'data-daycol': day, style: { height: ROWS * rowH + 'px', '--row': rowH + 'px' },
    onclick: ui.paint ? e => paintTap(e, day) : null,
  });
  if (day < w.day) col.append(h('div', { class: 'pastshade', style: { height: '100%' } }));
  else if (day === w.day && w.min > DAY_START) {
    col.append(h('div', { class: 'pastshade', style: { height: y(Math.min(w.min, DAY_END)) + 'px' } }));
    if (w.min < DAY_END) col.append(h('div', { class: 'nowline', style: { top: y(w.min) + 'px' } }, h('span', { text: 'now' })));
  }
  // While a paper is in the air, hatch the hours its place is shut.
  if (drag.on && drag.idea.hours && day in drag.idea.hours) {
    const hrs = drag.idea.hours[day];
    const shut = hrs ? [[DAY_START, Math.max(DAY_START, hrs[0])], [Math.min(DAY_END, hrs[1]), DAY_END]] : [[DAY_START, DAY_END]];
    for (const [a, b] of shut) if (b > a) col.append(h('div', { class: 'hatch', style: { top: y(a) + 'px', height: y(b) - y(a) + 'px' } }, h('span', { text: 'closed' })));
  }
  // The weather strip down the left: temperature by the hour, and the chance of rain when there is one.
  const hasWx = !!(wx && wx[day]);
  if (hasWx) {
    const lane = h('div', { class: 'wxlane', 'aria-hidden': true });
    for (let hr = DAY_START / 60; hr < DAY_END / 60; hr++) {
      const d = wx[day][hr];
      if (d) lane.append(h('span', { class: 'wx' + (d.rain >= 40 ? ' wet' : ''), style: { top: y(hr * 60) + 'px', height: rowH * 2 + 'px' } }, h('b', { text: d.t + '°' }), d.rain >= 20 ? h('i', { text: d.rain + '%' }) : null));
    }
    col.append(lane);
  }
  // Marked times down the right, one narrow lane for each person and kind.
  const lanes = bandLanes(day);
  const inner = h('div', { class: 'slots', style: { left: hasWx ? '34px' : '0', right: lanes.length * 22 + 'px' } });
  const g = golden(day);
  for (const [a, b] of g.windows || []) inner.append(h('button', {
    class: 'golden', style: { top: y(a) + 'px', height: y(b) - y(a) + 'px' }, onclick: e => { e.stopPropagation(); ticketThere(day, a, b); },
  }, h('span', { text: `Parents could escape, ${clock(a)} to ${clock(b)}` })));
  for (const o of layout(slotsOn(day).filter(s => !(drag.on && drag.slot && drag.slot.id === s.id)))) {
    const el = paper(o.slot, { grid: true });
    el.style.top = y(o.slot.start) + 'px';
    el.style.height = Math.max(rowH, o.slot.minutes / STEP * rowH) - 3 + 'px';
    el.style.left = `calc(${o.col / o.cols * 100}% + 2px)`;
    el.style.width = `calc(${100 / o.cols}% - 4px)`;
    inner.append(el);
  }
  col.append(inner);
  lanes.forEach((ln, k) => col.append(h('div', { class: 'lane', style: { right: (lanes.length - 1 - k) * 22 + 'px' } }, ln.map(b => h('button', {
    class: 'band b-' + b.kind, style: { top: y(b.start) + 'px', height: y(b.end) - y(b.start) + 'px' }, title: bandWords(b),
    onclick: e => { e.stopPropagation(); openSheet({ kind: 'confirm', text: `${bandWords(b)}, ${dayName(b.day)} ${clock(b.start)} to ${clock(b.end)}${b.note ? '. ' + b.note : ''}`, yes: 'Clear it', no: 'Keep it', run: () => act({ type: 'delBand', id: b.id }) }); },
  }, h('span', { text: bandWords(b) }))))));
  if (ui.paint && ui.paint.day === day && ui.paint.start != null) col.append(h('div', { class: 'paintmark', style: { top: y(ui.paint.start) + 'px' } }, h('span', { text: 'starts ' + clock(ui.paint.start) })));
  return col;
}
function axis(rowH) {
  const ticks = [];
  for (let m = DAY_START; m <= DAY_END; m += 60) ticks.push(h('span', { class: 'tick', style: { top: (m - DAY_START) / STEP * rowH + 'px' }, text: `${((m / 60 + 11) % 12) + 1}${m < 720 ? 'a' : 'p'}` }));
  return h('div', { class: 'axis', style: { height: ROWS * rowH + 'px' } }, ticks);
}
const dayHead = (day, o = {}) => {
  const w = wall();
  return h(o.tag || 'div', { class: 'dayhead' + (day === w.day ? ' today' : '') + (day < w.day ? ' gone' : ''), onclick: o.onclick },
    h('span', { class: 'dname', text: dayName(day) }), h('span', { class: 'ddate', text: dayDate(day) }),
    day === w.day ? h('span', { class: 'tag todaytag', text: 'today' }) : null,
    o.more ? h('span', { class: 'more', text: o.more }) : null);
};

// ---------- views ----------

const loose = () => S.ideas.filter(i => !i.frozen && !S.slots.some(s => s.ideaId === i.id))
  .sort((a, b) => (b.wants || []).length - (a.wants || []).length || a.title.localeCompare(b.title));
const frozen = () => S.ideas.filter(i => i.frozen);

function drawerBody() {
  const l = loose(), f = frozen();
  return [
    l.length ? h('div', { class: 'papers' }, l.map(drawerPaper)) : h('p', { class: 'empty', text: 'The junk drawer is empty. Everything has a time, or is in the freezer.' }),
    f.length ? h('details', { class: 'freezer' }, h('summary', { text: `Freezer: not this trip (${f.length})` }), h('div', { class: 'papers' }, f.map(drawerPaper))) : null,
  ];
}

function doorPhone() {
  const w = wall();
  const n = loose().length;
  return h('div', { class: 'door-list' },
    n && !S.slots.length ? h('button', { class: 'callout', onclick: () => openSheet({ kind: 'drawer' }) },
      h('b', { text: `${n} idea${n === 1 ? ' is' : 's are'} waiting in the junk drawer.` }), ' None has a time yet. Open the drawer, say which you want to do, and pick a time ›') : null,
    S.days.map(day => {
    const open = slotsOn(day).filter(s => !s.locked);
    return h('section', { class: 'daycard' + (day === w.day ? ' today' : '') + (day < w.day ? ' gone' : '') },
      dayHead(day, { tag: 'button', more: 'Open day ›', onclick: () => { ui.day = day; ui.tab = 'day'; render(); scrollTo(0, 0); } }),
      train(day),
      (golden(day).windows || []).map(([a, b]) => h('button', { class: 'goldline', onclick: () => ticketThere(day, a, b) }, `Parents could escape, ${clock(a)} to ${clock(b)}`)),
      open.length ? h('div', { class: 'papers' }, open.map(s => paper(s)))
        : h('p', { class: 'empty', text: day < w.day ? 'This day is done.' : lockedOn(day).length ? 'Nothing else is up for a vote.' : 'Nothing pencilled in yet. Pull something out of the junk drawer.' }));
    }),
    doorExtras());
}
function doorWide() {
  const rowH = 30;
  return h('div', { class: 'door-wide' },
    h('div', { class: 'gridheads' }, h('div', { class: 'axis-gap' }), S.days.map(day => h('div', { class: 'headcell' }, dayHead(day), train(day), goldPanel(day, true)))),
    h('div', { class: 'gridbody' }, axis(rowH), S.days.map(day => dayColumn(day, rowH))),
    h('section', { class: 'drawer-dock', 'data-dropdrawer': true },
      h('h2', { class: 'hand', text: 'Junk drawer' }), h('p', { class: 'sub', text: 'Ideas with no time yet. Drag one onto a day, or tap it and pick a time.' }),
      drawerBody()),
    doorExtras());
}
function dayView() {
  const day = ui.day, rowH = wide.matches ? 34 : 44;
  return h('div', { class: 'dayview' },
    h('div', { class: 'daychips', role: 'tablist' }, S.days.map(d => h('button', {
      class: 'daychip' + (d === day ? ' on' : '') + (d < wall().day ? ' gone' : ''), role: 'tab', 'aria-selected': d === day, 'data-daychip': d,
      onclick: () => { ui.day = d; render(); },
    }, h('b', { text: dayShort(d) }), h('span', { text: String(Number(d.slice(8))) })))),
    dayHead(day), train(day), goldPanel(day),
    h('div', { class: 'gridbody one' }, axis(rowH), dayColumn(day, rowH)),
    h('p', { class: 'sub hint', text: 'Hold a paper to drag it. Drag its bottom edge to change how long it is. Swipe for the next day.' }));
}

// Who is going to a locked plan, with the kids each one is bringing: "Alex, Jo +Kid".
const goers = slot => tally(slot).in.map(pid => {
  const b = (slot.votes[pid].bringing || []).map(person).filter(Boolean).map(k => '+' + k.name);
  return person(pid).name + (b.length ? ' ' + b.join(' ') : '');
});
function groupText() {
  const w = wall(), lines = [];
  for (const day of S.days) {
    if (day < w.day) continue;
    const locked = lockedOn(day);
    if (!locked.length) continue;
    lines.push(dayName(day).toUpperCase());
    for (const s of locked) { const g = goers(s); lines.push(`${clock(s.start)} ${idea(s.ideaId).title}${g.length ? ` (${g.join(', ')})` : ''}`); }
  }
  for (const s of S.slots.filter(s => !s.locked && idea(s.ideaId) && !isPast(s.day, s.start + s.minutes)).sort(byTime)) {
    const t = tally(s);
    lines.push(`STILL VOTING: ${idea(s.ideaId).title} ${dayShort(s.day)} ${clock(s.start)} (${t.in.length} in${t.no.length ? `, ${t.no.length} not then` : ''})`);
  }
  lines.push('Vote: stevenhester.com/fridge');
  return lines.join('\n');
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  const ta = h('textarea', { value: text, style: { position: 'fixed', opacity: '0' } });
  document.body.append(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch {}
  ta.remove();
  return ok;
}
function planView() {
  const days = S.days.filter(d => lockedOn(d).length);
  const voting = S.slots.filter(s => !s.locked && idea(s.ideaId) && !isPast(s.day, s.start + s.minutes)).sort(byTime);
  return h('div', { class: 'plan' },
    h('div', { class: 'plan-actions' },
      h('button', { class: 'btn primary', text: 'Copy for the group text', onclick: async () => toast(await copyText(groupText()) ? 'Copied. Paste it in the group text.' : 'Copying is blocked here. Press and hold the text below instead.') }),
      h('button', { class: 'btn', text: 'Print', onclick: () => print() })),
    days.length ? days.map(day => h('section', { class: 'plan-day' },
      h('h2', { text: `${dayName(day)}, ${dayDate(day)}` }),
      lockedOn(day).map(s => {
        const i = idea(s.ideaId), g = goers(s), notes = S.notes.filter(n => n.ideaId === i.id);
        return h('article', { class: 'plan-item' },
          h('div', { class: 'plan-time', text: span(s) }),
          h('div', { class: 'plan-what' },
            h('h3', { text: i.title }),
            i.place ? h('p', {}, h('a', { href: mapLink(i.place), target: '_blank', rel: 'noopener noreferrer', text: i.place })) : null,
            h('p', { class: 'plan-who', text: g.length ? 'Going: ' + g.join(', ') : 'Nobody has said they are in yet.' }),
            stamp(i, s.day, s.start, s.minutes) ? h('p', { class: 'plan-warn', text: 'Heads up: ' + stamp(i, s.day, s.start, s.minutes) }) : null,
            i.confirm ? h('p', { class: 'plan-warn', text: 'Call first: the hours could not be confirmed.' }) : null,
            notes.length ? h('ul', { class: 'plan-notes' }, notes.map(n => h('li', {}, h('b', { text: (person(n.by) || {}).name ? person(n.by).name + ': ' : '' }), n.text))) : null,
            h('button', { class: 'btn small cal', text: 'Add to calendar', onclick: () => calendarFile(s) })));
      })))
      : h('p', { class: 'empty big', text: 'Nothing is locked in yet. When a plan gets enough magnets, lock it in and it shows up here.' }),
    voting.length ? h('section', { class: 'plan-day voting' },
      h('h2', { text: 'Still voting' }),
      voting.map(s => h('button', { class: 'plan-vote', onclick: () => openPaper(s.ideaId) },
        h('b', { text: idea(s.ideaId).title }), h('span', { text: ` ${dayShort(s.day)} ${clock(s.start)} · ${tallyWords(tally(s))}` })))) : null,
    h('pre', { class: 'plan-text', 'aria-label': 'The plan as text', text: groupText() }));
}

function mainScreen() {
  const tabs = [['door', 'The Door'], ['day', 'Day'], ['who', "Who's Where"], ['plan', 'The Plan']];
  const tabBar = h('nav', { class: 'tabs', role: 'tablist' }, tabs.map(([id, label]) => h('button', {
    class: 'tab' + (ui.tab === id ? ' on' : ''), role: 'tab', 'aria-selected': ui.tab === id,
    onclick: () => { ui.tab = id; ui.paint = null; render(); scrollTo(0, 0); },
  }, label)));
  const n = loose().length, pile = unvoted().length;
  let view;
  if (!S.days.length) view = h('p', { class: 'empty big', text: 'The fridge is plugged in, but nothing has been stuck on it yet.' });
  else if (ui.tab === 'plan') view = planView();
  else if (ui.tab === 'day') view = dayView();
  else if (ui.tab === 'who') view = whoView();
  else if (ui.tab === 'inside') view = insideView();
  else view = wide.matches ? doorWide() : doorPhone();
  if (ui.council) return councilScreen();
  const poked = myPokes().length;
  return h('div', { class: 'main tab-' + ui.tab + (ui.paint ? ' painting' : '') },
    h('header', { class: 'top' },
      h('span', { class: 'badge', text: 'The Fridge' }),
      wide.matches ? tabBar : null,
      h('span', { class: 'grow' }),
      wide.matches ? h('button', { class: 'btn primary add-top', onclick: () => openSheet({ kind: 'add' }) }, '+ Add an idea') : null,
      wide.matches ? null : h('button', { class: 'handlebtn', 'aria-label': 'Look inside the fridge', title: 'Look inside the fridge', onclick: lookInside }),
      pile || poked || news.lines.length ? h('button', { class: 'newsbtn' + (pile || poked ? ' hot' : ''), onclick: () => openSheet({ kind: 'gone', skip: [] }) }, poked ? 'Poked!' : pile ? `${pile} to vote` : 'News') : null,
      h('button', { class: 'mebtn', 'aria-label': 'You: ' + me().name, onclick: () => openSheet({ kind: 'me' }) }, magnet(me(), poked ? 'wobble' : ''), h('span', { text: me().name }))),
    ui.paint ? paintBanner() : null,
    h('main', { class: 'view' }, view),
    wide.matches ? null : h('div', { class: 'dock' },
      drag.on && drag.kind === 'slot'
        ? h('div', { class: 'dropzone', 'data-dropdrawer': true, text: 'Drop here to take the time off' })
        : h('div', { class: 'dock-row' },
          h('button', { class: 'btn drawerbtn', onclick: () => openSheet({ kind: 'drawer' }) }, h('span', { class: 'knob' }), `Junk drawer${n ? ` (${n})` : ''}`),
          h('button', { class: 'btn primary fab', 'aria-label': 'Add an idea', onclick: () => openSheet({ kind: 'add' }) }, '+ Idea')),
      tabBar),
    h('button', { class: 'chrome-handle', 'aria-label': 'Look inside the fridge', title: 'Look inside the fridge', onclick: lookInside }));
}

// ---------- weather ----------
// Hourly temperature and chance of rain, from Open-Meteo (free, no key), kept for an hour.
// Where the kitchen is comes from the board itself, so it is not written down in this file.

let wx = null;   // { day: [{ t, rain } for each hour] }
let wxTries = 0;
async function loadWeather() {
  const at = S && S.meta && S.meta.weather;
  if (!at || !S.days.length) return;
  const want = S.days.join();
  try {
    const c = JSON.parse(store.get('ff.wx') || 'null');
    if (c && c.days === want && Date.now() - c.at < 3600e3) { wx = c.d; render(); return; }
  } catch {}
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${at.lat}&longitude=${at.lon}&hourly=temperature_2m,precipitation_probability&temperature_unit=fahrenheit&timezone=${encodeURIComponent(TZ)}&start_date=${S.days[0]}&end_date=${S.days[S.days.length - 1]}`);
    if (!r.ok) throw new Error('weather');
    const j = await r.json(), d = {};
    j.hourly.time.forEach((t, k) => {
      if (j.hourly.temperature_2m[k] == null) return;
      (d[t.slice(0, 10)] = d[t.slice(0, 10)] || [])[Number(t.slice(11, 13))] = { t: Math.round(j.hourly.temperature_2m[k]), rain: j.hourly.precipitation_probability[k] || 0 };
    });
    wx = d;
    store.set('ff.wx', JSON.stringify({ at: Date.now(), days: want, d }));
    wxTries = 0;
    render();
  } catch {
    // The forecast is a nicety: try again a few times, a minute apart, then leave it for the hourly check.
    if (++wxTries <= 3) setTimeout(loadWeather, 60e3);
  }
}
function slotWeather(slot) {
  const d = wx && wx[slot.day];
  if (!d) return null;
  let rain = 0, cold = 999, n = 0;
  for (let hr = Math.floor(slot.start / 60); hr * 60 < slot.start + slot.minutes; hr++) if (d[hr]) { rain = Math.max(rain, d[hr].rain); cold = Math.min(cold, d[hr].t); n++; }
  return n ? { rain, cold } : null;
}
// Outdoor plans get a warning at 40% rain or more. The train ride also warns below 50°F,
// since it may not run on wet rails or in the cold.
function weatherWarnings(i, slot) {
  const w = i.outdoor ? slotWeather(slot) : null, out = [];
  if (!w) return out;
  if (w.rain >= 40) out.push(`Rain is likely then (${w.rain}% chance).`);
  if (i.icon === 'train' && (w.cold < 50 || w.rain >= 40)) out.push(`The train may not run: ${w.cold < 50 ? `it will be about ${w.cold}°F` : 'the rails may be wet'}.`);
  return out;
}

// ---------- mold, stickers and the other things that grow on a paper ----------

// An idea nobody has touched for 24 hours starts to grow mold: more of it every half day.
function moldLevel(i) {
  if (!i || i.frozen || S.slots.some(s => s.ideaId === i.id && s.locked)) return 0;
  const hours = (nowMs() - (i.touched || i.at || nowMs())) / 3600e3;
  return hours < 24 ? 0 : Math.min(3, 1 + Math.floor((hours - 24) / 12));
}
const moldSpots = i => h('span', { class: 'mold', role: 'img', 'aria-label': 'This one is growing mold: nobody has touched it in over a day.' },
  Array.from({ length: moldLevel(i) * 3 + 2 }, (_, k) => {
    const n = Math.imul(hash(i.id) + k * 7919, 2654435761) >>> 0;   // scattered, and the same every time for the same paper
    return h('i', { style: { left: 6 + n % 86 + '%', top: 8 + (n >> 7) % 82 + '%', '--s': 13 + (n >> 3) % 15 + 'px' } });
  }));
// A sticker stays where it was slapped, slightly crooked. The Ice Cube melts over 24 hours and leaves a puddle.
function stickerEl(x, mini, sheet) {
  const melt = x.kind === 'icecube' ? clamp((nowMs() - x.at) / 86400e3, 0, 1) : 0;
  const el = h(mini ? 'span' : 'button', {
    class: `sticker k-${x.kind}${mini ? ' mini' : ''}${x.tmp ? ' pending' : ''}`, 'data-sticker': x.id,
    style: { left: x.x * 100 + '%', top: x.y * 100 + '%', '--rot': x.rot + 'deg' },
    'aria-label': mini ? null : `A ${x.kind} sticker. Tap to see who put it there.`,
    onclick: mini ? null : e => { e.stopPropagation(); if (sheet.arm) return; sheet.peek = sheet.peek === x.id ? null : x.id; render(); },
  });
  if (x.kind === 'icecube') {
    if (melt > 0.04) add(el, h('span', { class: 'puddle', style: { transform: `scale(${0.4 + melt * 0.8})` } }, art('stickers', 'puddle')));
    if (melt < 1) add(el, h('span', { class: 'cube', style: { transform: `scale(${1 - melt * 0.7})`, opacity: String(1 - melt * 0.4) } }, art('stickers', 'icecube')));
  } else add(el, art('stickers', x.kind));
  if (!mini && sheet.peek === x.id) el.classList.add('peeked');
  return el;
}
const STICKER_NAMES = { heart: 'Heart', laugh: 'Crying laughing', train: 'Train', cookie: 'Cookie', dinosaur: 'Dinosaur', monkey: 'Monkey covering its eyes', zzz: 'Zzz', icecube: 'The Ice Cube, a prestigious award', pickleball: 'The Pickleball' };
function stickerTray(s, i) {
  return h('section', { class: 'tray' },
    (() => {
      // Tap (or press and hold) a sticker to see who did it.
      const x = s.peek && S.stickers.find(k => k.id === s.peek);
      if (!x) return null;
      const by = person(x.by), melted = x.kind === 'icecube' && nowMs() - x.at >= 86400e3;
      return h('p', { class: 'peekline' }, h('b', { text: `${STICKER_NAMES[x.kind].split(',')[0]}: ` }), `${by ? by.name : 'somebody'} put it there${melted ? ', and it has melted' : ''}. `,
        x.tmp ? null : h('button', { class: 'btn tiny', text: 'Peel it off', onclick: () => { s.peek = null; act({ type: 'delSticker', id: x.id }); } }));
    })(),
    h('p', { class: 'sub', text: s.arm ? 'Now tap the paper where it goes.' : 'Slap a sticker on it:' }),
    h('div', { class: 'tray-row' }, Object.keys(STICKER_NAMES).map(k => h('button', {
      class: 'traybtn' + (s.arm === k ? ' on' : ''), 'aria-pressed': s.arm === k, 'aria-label': STICKER_NAMES[k], title: STICKER_NAMES[k],
      onclick: () => { s.arm = s.arm === k ? null : k; s.peek = null; render(); if (s.arm) { const p = $('.sheet-paper'); if (p) p.scrollIntoView({ block: 'nearest' }); } },
    }, art('stickers', k)))));
}
function slap(e, s, i) {
  const r = e.currentTarget.getBoundingClientRect();
  const a = { type: 'sticker', ideaId: i.id, kind: s.arm, x: Math.round(clamp((e.clientX - r.left) / r.width, 0.04, 0.96) * 1000) / 1000, y: Math.round(clamp((e.clientY - r.top) / r.height, 0.06, 0.94) * 1000) / 1000, rot: Math.round(Math.random() * 30 - 15) };
  s.arm = null;
  sound('slap');
  act(a);
}
// Everything that sits on top of a small paper: mold, stickers, and the weather.
function decorate(el, i, slot) {
  if (moldLevel(i)) { el.classList.add('moldy'); add(el, moldSpots(i)); }
  const st = S.stickers.filter(x => x.ideaId === i.id);
  if (st.length) add(el, h('span', { class: 'stuck' }, st.map(x => stickerEl(x, true))));
  const stars = (S.kidPicks.find(k => k.id === i.id) || {}).stars;
  if (stars) add(el, h('span', { class: 'kidstar', title: `Kid Council: ${stars} star${stars === 1 ? '' : 's'}` }, art('icons', 'star'), String(stars)));
  const warn = slot ? weatherWarnings(i, slot) : [];
  if (warn.length) add(el, h('span', { class: 'p-umb', title: warn.join(' ') }, art('icons', 'umbrella'), warn.some(t => t.startsWith('The train')) ? h('b', { text: 'may not run' }) : null));
  return el;
}
// The Pickleball bounces around its paper once each time someone opens it.
let bouncedFor = '';
function bouncePickleball() {
  const k = ui.sheet && ui.sheet.kind === 'paper' ? ui.sheet.ideaId : '';
  if (k === bouncedFor) return;
  bouncedFor = k;
  if (!k || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const surface = $('.sheet-paper');
  document.querySelectorAll('.sheet-paper .sticker.k-pickleball').forEach(el => {
    if (!el.animate) return;
    const W = surface.clientWidth, H = surface.clientHeight, x0 = el.offsetLeft, y0 = el.offsetTop;
    const to = (x, y) => `translate(${x - x0}px, ${y - y0}px) translate(-50%, -50%)`;
    el.animate([{ transform: to(0, H * 0.2) }, { transform: to(W * 0.3, H) }, { transform: to(W * 0.62, H * 0.1) }, { transform: to(W, H * 0.7) }, { transform: to(W * 0.8, H) }, { transform: 'translate(-50%, -50%)' }],
      { duration: 1500, easing: 'ease-in-out' });
    sound('bounce');
  });
}

// ---------- the day train comes through ----------

function trainCross(slot) {
  const i = idea(slot.ideaId);
  if (!i) return;
  document.querySelectorAll('.crossing').forEach(el => el.remove());
  const el = h('div', { class: 'crossing', 'aria-hidden': true },
    h('span', { class: 'cross-car' }, art('icons', i.icon), h('b', { text: clock(slot.start) }), h('span', { text: i.title })),
    h('span', { class: 'cross-engine' }, art('magnets', 'train'), h('i'), h('i'), h('i')));
  document.body.append(el);
  sound('toot');
  setTimeout(() => el.remove(), 3400);
}
// ---------- sounds ----------
// Off until someone turns them on. Every sound is made here from a few tones and a little noise.

const soundOn = () => store.get('ff.sound') === '1';
let audio = null;
function sound(name) {
  if (!soundOn()) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime + 0.01;
    const tone = (type, f0, f1, dur, vol, at = 0) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t + at);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + at + dur);
      g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(vol, t + at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
      o.connect(g); g.connect(audio.destination); o.start(t + at); o.stop(t + at + dur + 0.03);
    };
    const hiss = (dur, vol, cut, at = 0) => {
      const n = Math.ceil(audio.sampleRate * dur), buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0);
      for (let k = 0; k < n; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / n);
      const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
      src.buffer = buf; f.type = 'highpass'; f.frequency.value = cut; g.gain.value = vol;
      src.connect(f); f.connect(g); g.connect(audio.destination); src.start(t + at);
    };
    if (name === 'clack') { hiss(0.04, 0.3, 1800); tone('square', 300, 170, 0.05, 0.06); }
    else if (name === 'toot') { for (const at of [0, 0.3]) { tone('square', 392, 392, at ? 0.5 : 0.2, 0.05, at); tone('square', 494, 494, at ? 0.5 : 0.2, 0.05, at); } }
    else if (name === 'squeak') { tone('sine', 900, 2200, 0.12, 0.1); tone('sine', 2200, 1300, 0.1, 0.08, 0.13); }
    else if (name === 'slap') hiss(0.08, 0.35, 250);
    else if (name === 'bounce') [0, 0.28, 0.52, 0.72].forEach((at, k) => tone('sine', 520 - k * 50, 250, 0.13, 0.1, at));
    else if (name === 'poke') { tone('triangle', 660, 880, 0.08, 0.1); tone('triangle', 880, 660, 0.1, 0.1, 0.1); }
    else if (name === 'fanfare') [523, 659, 784, 1047].forEach((f, k) => tone('square', f, f, k === 3 ? 0.5 : 0.14, 0.06, k * 0.15));
    else if (name === 'silly') {
      const pick = Math.floor(Math.random() * 4);
      if (pick === 0) { tone('sine', 180, 620, 0.16, 0.14); tone('sine', 620, 240, 0.2, 0.12, 0.16); }          // boing
      else if (pick === 1) tone('sine', 300, 1500, 0.32, 0.12);                                                  // slide whistle
      else if (pick === 2) [0, 0.09, 0.18].forEach(at => tone('square', 700 + Math.random() * 500, 300, 0.07, 0.06, at));   // blips
      else { tone('sawtooth', 130, 90, 0.3, 0.1); hiss(0.25, 0.12, 120); }                                       // raspberry
    }
  } catch {}
}

// ---------- the Golden Window: when could the parents go out together? ----------

const bandWords = b => { const p = person(b.personId), n = p ? p.name : 'Somebody'; return b.kind === 'needsParent' ? `${n} needs a parent` : b.kind === 'canSit' ? `${n} can watch kids` : `${n} is away`; };
function bandLanes(day) {
  const lanes = new Map();
  for (const b of S.bands.filter(b => b.day === day && person(b.personId)).sort((a, b) => a.kind.localeCompare(b.kind) || a.personId.localeCompare(b.personId))) {
    const k = b.kind + b.personId;
    if (!lanes.has(k)) lanes.set(k, []);
    lanes.get(k).push(b);
  }
  return [...lanes.values()];
}
// Where at least 2 sitters are free and no kid needs a parent, for 90 minutes or more.
// Nothing is guessed: with no times marked, the answer is a question.
function golden(day) {
  const bands = S.bands.filter(b => b.day === day && person(b.personId));
  const needs = bands.filter(b => b.kind === 'needsParent'), sits = bands.filter(b => b.kind === 'canSit'), away = bands.filter(b => b.kind === 'away');
  if (day < wall().day) return { past: true };
  if (!needs.length || !sits.length) return { ask: !needs.length && !sits.length ? 'both' : !needs.length ? 'needs' : 'sits' };
  const sitters = m => new Set(sits.filter(b => b.start <= m && b.end >= m + STEP && !away.some(a => a.personId === b.personId && a.start < m + STEP && a.end > m)).map(b => b.personId)).size;
  const needy = m => [...new Set(needs.filter(b => b.start < m + STEP && b.end > m).map(b => b.personId))];
  const runs = test => {
    const out = [];
    let a = null;
    for (let m = DAY_START; m <= DAY_END; m += STEP) {
      const ok = m < DAY_END && !isPast(day, m) && test(m);
      if (ok && a == null) a = m;
      if (!ok && a != null) { if (m - a >= 90) out.push([a, m]); a = null; }
    }
    return out;
  };
  const windows = runs(m => sitters(m) >= 2 && !needy(m).length);
  if (windows.length) return { windows };
  // No stretch works for every kid, so say what does: the longest one with a single kid left out.
  let alt = null;
  for (const kid of new Set(needs.map(b => b.personId))) {
    for (const r of runs(m => sitters(m) >= 2 && needy(m).every(id => id === kid))) if (!alt || r[1] - r[0] > alt.run[1] - alt.run[0]) alt = { kid, run: r };
  }
  if (alt) return { alt };
  return { none: runs(m => sitters(m) >= 2).length ? 'kids' : 'sitters' };
}
function ticketThere(day, a, b) {
  const t = S.ideas.find(i => i.type === 'babysitting' && !i.frozen);
  if (!t) return toast('There is no babysitting ticket on the fridge. Add one with + Idea.');
  const mine = slotsOf(t.id);
  if (mine.some(s => s.locked)) return toast('The babysitting ticket is locked in already. Unlock it to move it.');
  if (mine.some(s => s.day === day && s.start === a)) return openPaper(t.id);
  openSheet({ kind: 'confirm', text: `Parents could escape ${dayName(day)}, ${clock(a)} to ${clock(b)}. Put the babysitting ticket there?`, yes: 'Put the ticket there', no: 'Not now',
    run: async () => { const r = await act({ type: 'place', ideaId: t.id, day, start: a, minutes: Math.min(t.minutes, b - a) }); if (r) openPaper(t.id); } });
}
function goldPanel(day, compact) {
  const g = golden(day), d = dayName(day);
  if (g.past) return null;
  const mark = h('button', { class: 'btn small', text: compact ? 'Mark times' : 'Mark baby and sitter times', onclick: () => openSheet({ kind: 'mark', day }) });
  let lines;
  if (g.windows) lines = g.windows.map(([a, b]) => h('button', { class: 'goldline', onclick: () => ticketThere(day, a, b) }, `Parents could escape, ${clock(a)} to ${clock(b)}.`));
  else if (g.alt) lines = h('p', { text: `No window for everyone ${d}. Longest without ${person(g.alt.kid).name}: ${clock(g.alt.run[0])} to ${clock(g.alt.run[1])}. Take turns?` });
  else if (g.none) lines = h('p', { text: g.none === 'sitters' ? `No window ${d}: there are never 2 sitters free for 90 minutes.` : `No window ${d}: whenever 2 sitters are free, a kid needs a parent.` });
  else if (compact) lines = null;
  else lines = h('p', { text: g.ask === 'both' ? `When could the parents escape ${d}? Nobody has marked baby times or sitter times yet, and the fridge will not guess.`
    : g.ask === 'needs' ? `Sitters are marked for ${d}, but no baby times. Parents: mark when your kid needs you.`
      : `Baby times are marked for ${d}, but nobody has said when they can watch kids.` });
  return h('div', { class: 'goldpanel' + (g.windows ? ' has' : '') + (compact ? ' compact' : '') }, lines, mark);
}
function markSheet(s) {
  const adults = S.people.filter(p => !p.kid), go = (personId, kind) => { ui.paint = { personId, kind, day: s.day || ui.day, start: null }; if (!wide.matches || ui.tab !== 'door') { ui.tab = 'day'; ui.day = ui.paint.day; } ui.sheet = null; render(); };
  return [
    h('h2', { id: 'sheet-title', class: 'hand', text: 'Mark times on the day sheet' }),
    h('p', { class: 'sub', text: 'Pick what to mark, then tap the day sheet where it starts and again where it ends.' }),
    h('section', { class: 'time' }, h('h3', { text: 'A kid needs a parent' }),
      h('div', { class: 'chips' }, kids().map(k => h('button', { class: 'chip', text: k.name, onclick: () => go(k.id, 'needsParent') })), h('button', { class: 'chip dashed', text: '+ a kid', onclick: addKid }))),
    h('section', { class: 'time' }, h('h3', { text: 'Can watch kids' }),
      h('div', { class: 'chips' }, [me(), ...adults.filter(p => p.id !== meId)].map(p => h('button', { class: 'chip' + (p.id === meId ? ' on' : ''), onclick: () => go(p.id, 'canSit') }, p.id === meId ? 'Me' : p.name)))),
    h('section', { class: 'time' }, h('h3', { text: 'Is away' }),
      h('div', { class: 'chips' }, [me(), ...adults.filter(p => p.id !== meId)].map(p => h('button', { class: 'chip', onclick: () => go(p.id, 'away') }, p.id === meId ? 'Me' : p.name)))),
  ];
}
function paintBanner() {
  const p = ui.paint, who = person(p.personId);
  const what = !who ? '' : p.kind === 'needsParent' ? `when ${who.name} needs a parent` : p.kind === 'canSit' ? `when ${who.id === meId ? 'you' : who.name} can watch kids` : `when ${who.id === meId ? 'you are' : who.name + ' is'} away`;
  return h('div', { class: 'paintbar', role: 'status' },
    h('span', {}, h('b', { text: `Marking ${what}. ` }), p.start == null ? 'Tap the day sheet where it starts.' : `Starts ${clock(p.start)}. Now tap where it ends.`),
    h('button', { class: 'btn small', text: 'Done', onclick: () => { ui.paint = null; render(); } }));
}
// Painting a marked time: tap start, tap end.
function paintTap(e, day) {
  const p = ui.paint, r = e.currentTarget.getBoundingClientRect(), rowH = r.height / ROWS;
  const m = clamp(DAY_START + Math.floor((e.clientY - r.top) / rowH) * STEP, DAY_START, DAY_END - STEP);
  if (p.start == null || p.day !== day) { p.day = day; p.start = m; render(); return; }
  const start = Math.min(p.start, m), end = Math.max(p.start, m) + STEP;
  p.start = null;
  act({ type: 'band', personId: p.personId, day, start, end, kind: p.kind });
}

// ---------- Who's Where ----------

// Who is in for two overlapping things: their magnet shivers in both places.
function findClashes() {
  const out = new Set(), by = {};
  if (!S) return out;
  for (const s of S.slots) for (const [pid, v] of Object.entries(s.votes || {})) {
    if (v.v !== 'in') continue;
    for (const id of [pid, ...(v.bringing || [])]) (by[id] = by[id] || []).push(s);
  }
  for (const id in by) {
    const l = by[id];
    for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) {
      if (l[a].day === l[b].day && l[a].ideaId !== l[b].ideaId && l[a].start < l[b].start + l[b].minutes && l[b].start < l[a].start + l[a].minutes) { out.add(l[a].id + '|' + id); out.add(l[b].id + '|' + id); }
    }
  }
  return out;
}
// A row per person, time across the top. It answers "who has the babies while we're out?"
function whoView() {
  const day = ui.day, W = wide.matches ? 62 : 54, x = m => (m - DAY_START) / 60 * W, w = wall();
  const slots = slotsOn(day);
  const row = p => {
    const blocks = [];
    for (const s of slots) {
      const mine = (s.votes || {})[p.id], bringer = Object.keys(s.votes || {}).find(id => s.votes[id].v === 'in' && (s.votes[id].bringing || []).includes(p.id));
      if (!(mine && mine.v === 'in') && !bringer) continue;
      blocks.push({ a: s.start, b: s.start + s.minutes, text: idea(s.ideaId).title + (bringer && person(bringer) ? ` (with ${person(bringer).name})` : ''), cls: (s.locked ? 'locked' : 'maybe') + (clash.has(s.id + '|' + p.id) ? ' clash' : ''), go: s.ideaId, tag: s.locked ? '' : 'voting' });
    }
    for (const b of S.bands.filter(b => b.day === day && b.personId === p.id)) blocks.push({ a: b.start, b: b.end, text: b.kind === 'away' ? (b.note || 'Away') : b.kind === 'canSit' ? 'Can watch kids' : 'Needs a parent', cls: 'mark b-' + b.kind });
    // A kid nobody is bringing to a locked plan: who are they with?
    if (p.kid) for (const s of slots.filter(s => s.locked)) {
      if (blocks.some(k => k.go && k.a < s.start + s.minutes && k.b > s.start)) continue;
      if (blocks.some(k => k.q && k.a < s.start + s.minutes && k.b > s.start)) continue;
      blocks.push({ a: s.start, b: s.start + s.minutes, text: 'with: ?', cls: 'q', q: true });
    }
    return h('div', { class: 'wrow' + (p.kid ? ' kid' : '') },
      h('div', { class: 'wname' }, magnet(p, [...clash].some(k => k.endsWith('|' + p.id)) && slots.some(s => clash.has(s.id + '|' + p.id)) ? 'shiver' : ''), h('span', { text: p.name })),
      h('div', { class: 'wtrack', style: { width: x(DAY_END) + 'px' } },
        day === w.day && w.min > DAY_START && w.min < DAY_END ? h('i', { class: 'wnow', style: { left: x(w.min) + 'px' } }) : null,
        blocks.map(k => h(k.go ? 'button' : 'div', { class: 'wblock ' + k.cls, style: { left: x(k.a) + 'px', width: Math.max(20, x(k.b) - x(k.a) - 2) + 'px' }, title: `${k.text}, ${clock(k.a)} to ${clock(k.b)}`, onclick: k.go ? () => openPaper(k.go) : null },
          h('span', { text: k.text }), k.tag ? h('small', { text: k.tag }) : null))));
  };
  const ticks = [];
  for (let m = DAY_START; m < DAY_END; m += 60) ticks.push(h('span', { class: 'wtick', style: { left: x(m) + 'px' }, text: `${((m / 60 + 11) % 12) + 1}${m < 720 ? 'a' : 'p'}` }));
  const people = [...S.people.filter(p => !p.kid), ...S.people.filter(p => p.kid)];
  return h('div', { class: 'whoview' },
    h('div', { class: 'daychips', role: 'tablist' }, S.days.map(d => h('button', {
      class: 'daychip' + (d === day ? ' on' : '') + (d < w.day ? ' gone' : ''), role: 'tab', 'aria-selected': d === day, onclick: () => { ui.day = d; render(); },
    }, h('b', { text: dayShort(d) }), h('span', { text: String(Number(d.slice(8))) })))),
    h('div', { class: 'wscroll', 'data-day': day },
      h('div', { class: 'wrow whead' }, h('div', { class: 'wname' }), h('div', { class: 'wtrack', style: { width: x(DAY_END) + 'px' } }, ticks)),
      people.map(row)),
    h('p', { class: 'sub hint', text: 'Solid blocks are locked in. Dashed ones are still being voted on. A shivering magnet is in two places at once.' }));
}

// ---------- While You Were Gone ----------

const news = { lines: [], more: 0 };
const unvoted = () => S.slots.filter(s => !s.tmp && !(s.votes || {})[meId] && idea(s.ideaId) && !isPast(s.day, s.start + s.minutes)).sort(byTime);
async function loadNews(arriving) {
  try {
    const seen = store.get('ff.seen'), left = Number(store.get('ff.left') || 0);
    const r = await call('/log' + (seen ? '?since=' + seen : ''));
    store.set('ff.seen', String(r.last));
    // What other people did after this device last looked. The first visit has nothing to catch up on.
    const lines = seen ? r.log.filter(l => l.who !== meId && !l.undone && l.at > left && !['letter', 'undo', 'import'].includes(l.verb)) : [];
    news.lines = lines.slice(0, 6); news.more = Math.max(0, lines.length - 6);
    if (arriving && lines.length && ui.screen === 'main' && !ui.sheet && !drag.on) ui.sheet = { kind: 'gone', skip: [] };
    render();
  } catch {}
}
function pileCard(slot, s) {
  const i = idea(slot.ideaId), t = tally(slot), stamped = stamp(i, slot.day, slot.start, slot.minutes);
  const card = h('div', { class: `paper pile-card stock-${i.type}`, 'data-lean': '' },
    h('div', { class: 'p-head' }, art('icons', i.icon, 'p-icon'), h('span', { class: 'p-title', text: i.title })),
    h('div', { class: 'p-when' }, slot.locked ? h('span', { class: 'tag lockedtag', text: 'Locked in' }) : null, h('span', { text: `${dayName(slot.day)} ${span(slot)}` }), i.confirm ? h('span', { class: 'tag', text: 'call first' }) : null),
    i.place ? h('p', { class: 'meta', text: i.place }) : null,
    stamped ? h('span', { class: 'stamp', text: stamped }) : null,
    weatherWarnings(i, slot).map(x => h('p', { class: 'wxwarn' }, art('icons', 'umbrella'), x)),
    h('div', { class: 'p-mags' }, t.in.map(pid => magnet(person(pid), 'v-in')), t.out.map(pid => magnet(person(pid), 'v-out')), t.no.map(pid => magnet(person(pid), 'v-no')), h('span', { class: 'p-tally', text: tallyWords(t) })));
  // Throw the card: right is "I'm in", left is "not then", up is "go without me".
  let g = null;
  const lean = (dx, dy) => dx > 80 ? 'in' : dx < -80 ? 'no' : dy < -80 ? 'out' : '';
  const stop = () => { if (g) { g = null; holdDraw--; } };
  card.addEventListener('pointerdown', e => { if (g) return; g = { x: e.clientX, y: e.clientY }; holdDraw++; try { card.setPointerCapture(e.pointerId); } catch {} });
  card.addEventListener('pointermove', e => {
    if (!g) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    card.style.transform = `translate(${dx}px, ${Math.min(dy, 24)}px) rotate(${dx / 20}deg)`;
    card.dataset.lean = lean(dx, dy);
  });
  card.addEventListener('pointerup', e => {
    if (!g) return;
    const v = lean(e.clientX - g.x, e.clientY - g.y);
    stop();
    if (v) pileVote(slot, v); else { card.style.transform = ''; card.dataset.lean = ''; render(); }
  });
  card.addEventListener('pointercancel', () => { stop(); render(); });
  return card;
}
const pileVote = (slot, v) => act({ type: 'vote', slotId: slot.id, v, ...(v === 'in' ? { bringing: lastBring() } : {}) });
function goneSheet(s) {
  s.skip = s.skip || [];
  const pile = unvoted(), top = pile.find(x => !s.skip.includes(x.id)), left = pile.filter(x => !s.skip.includes(x.id)).length;
  // Pokes are shown once, then marked as seen so the magnet stops wobbling.
  if (!s.pokes) {
    s.pokes = myPokes().map(k => ({ by: (person(k.by) || { name: 'Somebody' }).name, ideaId: k.ideaId, title: (idea(k.ideaId) || { title: 'a plan' }).title }));
    if (s.pokes.length) call('/act', { who: meId, action: { type: 'pokeSeen' } }).then(takeServer, () => {});
  }
  return [
    h('h2', { id: 'sheet-title', class: 'hand', text: s.pokes.length ? 'You got poked' : news.lines.length ? 'While you were gone' : 'Your pile' }),
    s.pokes.length ? h('ul', { class: 'newslist pokes' }, s.pokes.map(k => h('li', {}, magnet(me(), 'wobble'), h('span', { text: `${k.by} poked you about ${k.title}.` }),
      idea(k.ideaId) ? h('button', { class: 'btn tiny', text: 'Open it', onclick: () => openSheet({ kind: 'paper', ideaId: k.ideaId, back: s }) }) : null))) : null,
    news.lines.length ? h('ul', { class: 'newslist' }, news.lines.map(l => h('li', { text: l.say })),
      news.more ? h('li', {}, h('button', { class: 'btn small', text: `and ${news.more} more`, onclick: () => openSheet({ kind: 'log', back: s }) })) : null) : null,
    top ? [
      h('p', { class: 'sub', text: `${left} time${left === 1 ? '' : 's'} you have not voted on. Throw the paper, or use the buttons.` }),
      h('div', { class: 'pile' + (left > 1 ? ' deep' : '') }, pileCard(top, s)),
      h('div', { class: 'votes pilevotes' },
        h('button', { class: 'btn vote v-no', onclick: () => pileVote(top, 'no') }, h('span', { class: 'mark', text: '←' }), 'Not then'),
        h('button', { class: 'btn vote v-out', onclick: () => pileVote(top, 'out') }, h('span', { class: 'mark', text: '↑' }), 'Go without me'),
        h('button', { class: 'btn vote v-in', onclick: () => pileVote(top, 'in') }, h('span', { class: 'mark', text: '→' }), "I'm in")),
      h('div', { class: 'sheet-foot' },
        h('button', { class: 'btn small', text: 'Skip this one', onclick: () => { s.skip.push(top.id); render(); } }),
        h('button', { class: 'btn small', text: 'Open it', onclick: () => openSheet({ kind: 'paper', ideaId: top.ideaId, back: s }) })),
    ] : h('p', { class: 'empty big', text: pile.length ? 'That is the pile. The ones you skipped are still on the door.' : 'You are all caught up. Nothing is waiting for your vote.' }),
    h('div', { class: 'sheet-foot' }, h('button', { class: 'btn small', text: 'Everything that happened', onclick: () => openSheet({ kind: 'log', back: s }) })),
  ];
}
// The whole log, newest first, with Undo beside each line.
function logSheet(s) {
  if (!s.rows && !s.loading) {
    s.loading = true;
    call('/log').then(r => { s.rows = r.log; s.loading = false; render(); }, e => { s.rows = []; s.loading = false; toast(e.message, { bad: true }); render(); });
  }
  const whenWords = at => { const w = wall(at); return `${dayShort(w.day)} ${clockFull(w.min)}`; };
  return [
    h('h2', { id: 'sheet-title', class: 'hand', text: 'Everything that happened' }),
    !s.rows ? h('p', { class: 'sub', text: 'Reading the log…' }) : s.rows.length ? h('ul', { class: 'loglist' }, s.rows.filter(l => l.verb !== 'letter').map(l => h('li', { class: l.undone ? 'undone' : '' },
      h('div', {}, h('p', { text: l.say }), h('small', { text: whenWords(l.at) + (l.undone ? ' · undone' : '') })),
      l.canUndo ? h('button', { class: 'btn tiny', text: 'Undo', onclick: async () => { await undo(l.id); s.rows = null; render(); } }) : null)))
      : h('p', { class: 'sub', text: 'Nothing has happened yet.' }),
  ];
}

// ---------- fridge letters ----------
// A shared set of alphabet magnets along the bottom of the door. Drag one, or tap it and then
// tap where it goes. Everyone sees what was spelled.

const LETTER_COLORS = ['#d6453d', '#2e6fb5', '#e3a008', '#2f8f57', '#8a4fb0'];
function letterBoard() {
  return h('section', { class: 'letterwrap' },
    h('p', { class: 'sub', text: ui.letter ? 'Now tap where that letter goes.' : 'Fridge letters. Drag one, or tap it and then tap where it goes.' }),
    h('div', { class: 'letters' + (ui.letter ? ' placing' : ''), 'data-letters': true },
      S.letters.map((l, k) => h('button', {
        class: 'ltr' + (ui.letter === l.id ? ' on' : ''), 'data-letter': l.id, 'aria-label': 'Letter ' + l.ch, 'aria-pressed': ui.letter === l.id,
        style: { left: l.x * 100 + '%', top: l.y * 100 + '%', '--rot': l.rot + 'deg', color: LETTER_COLORS[k % LETTER_COLORS.length] }, text: l.ch,
        // The keyboard picks a letter up this way; fingers and mice are handled below.
        onclick: e => { if (e.detail === 0) { ui.letter = ui.letter === l.id ? null : l.id; render(); } },
      }))));
}
function moveLetter(id, x, y) {
  sound('clack');
  act({ type: 'letter', id, x: Math.round(clamp(x, 0.04, 0.96) * 1000) / 1000, y: Math.round(clamp(y, 0.08, 0.92) * 1000) / 1000, rot: Math.round(Math.random() * 16 - 8) }, { quiet: true });
}
// The letters sit close together, so a touch picks the nearest one, not whichever is on top.
let lt = null;
document.addEventListener('pointerdown', e => {
  const board = e.target.closest('[data-letters]');
  if (!board || lt || e.button > 0) return;
  const box = board.getBoundingClientRect();
  let el = null, best = 34;
  for (const b of board.querySelectorAll('[data-letter]')) {
    const r = b.getBoundingClientRect(), d = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
    if (d < best) { best = d; el = b; }
  }
  lt = { el, id: el && el.dataset.letter, pid: e.pointerId, x: e.clientX, y: e.clientY, moved: false, box };
  holdDraw++;
});
window.addEventListener('pointermove', e => {
  if (!lt || e.pointerId !== lt.pid || !lt.el) return;
  if (!lt.moved && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) < 6) return;
  lt.moved = true;
  lt.el.classList.add('lifted');
  lt.el.style.left = clamp((e.clientX - lt.box.left) / lt.box.width, 0.04, 0.96) * 100 + '%';
  lt.el.style.top = clamp((e.clientY - lt.box.top) / lt.box.height, 0.08, 0.92) * 100 + '%';
});
const letterEnd = (e, keep) => {
  if (!lt || e.pointerId !== lt.pid) return;
  const l = lt, x = (e.clientX - l.box.left) / l.box.width, y = (e.clientY - l.box.top) / l.box.height;
  lt = null; holdDraw--;
  noClickUntil = Date.now() + 350;
  if (!keep) return render();
  if (l.moved) { ui.letter = null; return moveLetter(l.id, x, y); }
  // A tap: put down the letter that was picked up, or pick one up.
  if (ui.letter && ui.letter !== l.id) { const id = ui.letter; ui.letter = null; return moveLetter(id, x, y); }
  ui.letter = ui.letter ? null : l.id;
  render();
};
window.addEventListener('pointerup', e => letterEnd(e, true));
window.addEventListener('pointercancel', e => letterEnd(e, false));

// What sits under the day sheets on the door: the letters, and the way in to the Kid Council.
const doorExtras = () => h('div', { class: 'door-extras' },
  letterBoard(),
  h('button', { class: 'btn councilbtn', onclick: startCouncil }, art('icons', 'star'), 'Kid Council: hand the phone to a kid'));

// ---------- poke ----------

const myPokes = () => S ? S.pokes.filter(k => k.to === meId && !k.seen) : [];
const heardPokes = new Set();
// A poke that lands while the fridge is open says so at once; ones from before wait in the news.
function hearPokes(live) {
  for (const k of myPokes()) {
    if (heardPokes.has(k.id)) continue;
    heardPokes.add(k.id);
    if (live) { toast(`${(person(k.by) || { name: 'Somebody' }).name} poked you about ${(idea(k.ideaId) || { title: 'a plan' }).title}.`); sound('poke'); }
  }
}
async function poke(p, slot) {
  try {
    takeServer(await call('/act', { who: meId, action: { type: 'poke', to: p.id, slotId: slot.id } }));
    sound('poke');
    toast(`Poked ${p.name}. Their magnet wobbles next time they open the fridge.`);
  } catch (e) { toast(e.message, { bad: true }); }
}

// ---------- leftovers: inside the fridge ----------

const SPOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="7.5" rx="4.6" ry="5.8"/><path d="M12 13.3V22" fill="none" stroke-width="2.6" stroke-linecap="round"/></svg>';
function spoons(n, of = 5) {
  const el = h('span', { class: 'spoons', role: 'img', 'aria-label': `${n} out of ${of} spoons` });
  for (let k = 1; k <= of; k++) { const sp = document.createElement('span'); sp.className = 'spoon' + (k <= n ? ' full' : ''); sp.innerHTML = SPOON; el.append(sp); }
  return el;
}
const isOver = s => s.locked && isPast(s.day, s.start + s.minutes);
function lookInside() { ui.tab = ui.tab === 'inside' ? 'door' : 'inside'; ui.paint = null; render(); scrollTo(0, 0); }
// Each plan that happened is a labeled container on a shelf.
function insideView() {
  const done = S.slots.filter(s => idea(s.ideaId) && isOver(s)).sort(byTime);
  const tub = s => {
    const i = idea(s.ideaId), ls = S.leftovers.filter(l => l.slotId === s.id), avg = ls.length ? Math.round(ls.reduce((a, l) => a + l.spoons, 0) / ls.length) : 0;
    return h('button', { class: 'tub', style: { '--lid': ['#d6453d', '#2e6fb5', '#e3a008', '#2f8f57', '#8a4fb0'][hash(s.id) % 5] }, onclick: () => openSheet({ kind: 'leftover', slotId: s.id }) },
      h('span', { class: 'lid' }),
      h('span', { class: 'tub-label' }, h('b', { class: 'hand', text: i.title }), h('small', { text: `${dayShort(s.day)} ${clock(s.start)} · ${goers(s).join(', ') || 'nobody signed up'}` })),
      ls.length ? spoons(avg) : h('span', { class: 'tub-ask', text: 'How was it?' }),
      ls.filter(l => l.text).slice(0, 2).map(l => h('span', { class: 'tub-line', text: `"${l.text}"` })));
  };
  return h('div', { class: 'inside' },
    h('div', { class: 'inside-head' }, h('h1', { class: 'hand', text: 'Inside the fridge' }),
      h('button', { class: 'btn', text: 'Close the door', onclick: lookInside })),
    h('p', { class: 'sub', text: 'Leftovers: every plan that happened, in a labeled container. Tap one to rate it out of 5 spoons and leave a line.' }),
    done.length ? S.days.filter(d => done.some(s => s.day === d)).map(d => h('section', { class: 'shelf' },
      h('h2', { text: `${dayName(d)}, ${dayDate(d)}` }), h('div', { class: 'tubs' }, done.filter(s => s.day === d).map(tub))))
      : h('p', { class: 'empty big', text: 'Nothing in here yet. When a locked plan is over, it goes in as leftovers.' }));
}
function leftoverSheet(s) {
  const slot = S.slots.find(x => x.id === s.slotId), i = slot && idea(slot.ideaId);
  if (!i) { ui.sheet = s.back || null; return sheetBody(); }
  const ls = S.leftovers.filter(l => l.slotId === slot.id), mine = ls.find(l => l.by === meId);
  if (s.spoons == null) s.spoons = mine ? mine.spoons : 0;
  return [
    h('h2', { id: 'sheet-title', class: 'hand', text: `How was ${i.title}?` }),
    h('p', { class: 'sub', text: `${dayName(slot.day)} ${span(slot)}. Out of 5 spoons:` }),
    h('div', { class: 'spoonpick', role: 'group', 'aria-label': 'Spoons' }, [1, 2, 3, 4, 5].map(n => {
      const b = h('button', { class: 'spoonbtn' + (n <= s.spoons ? ' full' : ''), 'aria-label': `${n} spoon${n === 1 ? '' : 's'}`, 'aria-pressed': n === s.spoons, onclick: () => { s.spoons = n; sound('clack'); render(); } });
      b.innerHTML = SPOON;
      return b;
    })),
    h('form', { class: 'form', onsubmit: e => {
      e.preventDefault();
      if (!s.spoons) return toast('Pick how many spoons first.');
      const text = $('#left-line').value.trim();
      ui.sheet = s.back || null;
      act({ type: 'leftover', slotId: slot.id, spoons: s.spoons, text }, { done: 'In the fridge' });
    } },
      h('label', { for: 'left-line', text: 'One line about it (optional)' }),
      h('input', { id: 'left-line', 'data-keep': 'left:' + slot.id, maxlength: 140, value: mine ? mine.text : '', enterkeyhint: 'done' }),
      h('button', { class: 'btn primary wide', type: 'submit', text: mine ? 'Change my rating' : 'Put the lid on' })),
    ls.length ? h('section', { class: 'notes' }, h('h3', { text: 'What everyone said' }),
      h('ul', {}, ls.map(l => h('li', {}, magnet(person(l.by)), h('div', {}, h('b', { text: (person(l.by) || { name: 'Somebody' }).name }), spoons(l.spoons), l.text ? h('p', { text: l.text }) : null))))) : null,
  ];
}

// ---------- calendar files ----------

// The moment a kitchen-clock time happens, whatever time zone the device is in.
function instant(day, min) {
  let t = Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8)), 0, min);
  for (let k = 0; k < 2; k++) {
    const w = wall(t), dayDiff = Math.round((Date.parse(day + 'T00:00:00Z') - Date.parse(w.day + 'T00:00:00Z')) / 86400e3);
    t += (dayDiff * 1440 + min - w.min) * 60e3;
  }
  return t;
}
// One .ics per plan, built here in the browser.
function calendarFile(slot) {
  const i = idea(slot.ideaId), g = goers(slot), notes = S.notes.filter(n => n.ideaId === i.id);
  const stampOf = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const esc = t => String(t).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const fold = line => line.replace(/(.{1,72})/g, '$1\r\n ').replace(/\r\n $/, '');
  const about = [g.length ? 'Going: ' + g.join(', ') : '', ...notes.map(n => `${(person(n.by) || { name: '' }).name}: ${n.text}`)].filter(Boolean).join('\n');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//The Fridge//EN', 'BEGIN:VEVENT',
    `UID:${slot.id}-${slot.day}@the-fridge`, `DTSTAMP:${stampOf(Date.now())}`,
    `DTSTART:${stampOf(instant(slot.day, slot.start))}`, `DTEND:${stampOf(instant(slot.day, slot.start + slot.minutes))}`,
    `SUMMARY:${esc(i.title)}`, i.place ? `LOCATION:${esc(i.place)}` : '', about ? `DESCRIPTION:${esc(about)}` : '',
    'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).map(fold).join('\r\n') + '\r\n';
  const a = h('a', { href: URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' })), download: (i.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'plan') + '.ics' });
  document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

// ---------- Kid Council ----------
// Hand the phone to a kid: two huge pictures at a time, five rounds. The results show as a
// crayon star on the paper and never count as votes. Leaving takes a 2-second hold.

function startCouncil() {
  const pool = S.ideas.filter(i => !i.frozen);
  if (pool.length < 2) return toast('The Council needs at least two ideas to choose between.');
  const pairs = [];
  let bag = [];
  while (pairs.length < 5) {
    if (bag.length < 2) bag = pool.slice().sort(() => Math.random() - 0.5);
    pairs.push([bag.pop().id, bag.pop().id]);
  }
  ui.council = { round: 0, pairs, picks: [], done: false };
  ui.sheet = null; ui.paint = null;
  render(); scrollTo(0, 0);
}
function confetti(x, y) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#d6453d', '#2e6fb5', '#f2c230', '#2f8f57', '#8a4fb0', '#ff8fb1'];
  for (let k = 0; k < 28; k++) {
    const bit = h('i', { class: 'confetti', style: { left: x + 'px', top: y + 'px', background: colors[k % colors.length] } });
    document.body.append(bit);
    const a = Math.random() * Math.PI * 2, d = 90 + Math.random() * 190;
    if (!bit.animate) { bit.remove(); continue; }
    bit.animate([{ transform: 'translate(0, 0) rotate(0deg)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d + 140}px) rotate(${Math.random() * 720 - 360}deg)`, opacity: 0 }],
      { duration: 900 + Math.random() * 500, easing: 'cubic-bezier(.2, .7, .4, 1)' }).onfinish = () => bit.remove();
  }
}
function councilScreen() {
  const c = ui.council;
  const pick = (id, e) => {
    c.picks.push(id);
    sound('silly'); confetti(e.clientX, e.clientY);
    if (++c.round >= c.pairs.length) {
      c.done = true;
      setTimeout(() => sound('fanfare'), 350);
      call('/act', { who: meId, action: { type: 'council', picks: c.picks } }).then(takeServer, () => {});
    }
    render();
  };
  // A grown-up leaves by holding the button for 2 seconds, so a toddler cannot wander into the calendar.
  let leaving = 0;
  const leave = h('button', { class: 'leavebtn' }, h('i'), h('span', { text: c.done ? 'Hold for 2 seconds to hand it back' : 'Grown-ups: hold for 2 seconds to leave' }));
  const stopLeaving = () => { clearTimeout(leaving); leave.classList.remove('holding'); };
  leave.addEventListener('pointerdown', () => { leave.classList.add('holding'); leaving = setTimeout(() => { ui.council = null; render(); }, 2000); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) leave.addEventListener(ev, stopLeaving);
  leave.addEventListener('contextmenu', e => e.preventDefault());
  let body;
  if (c.done) {
    const count = {};
    for (const id of c.picks) count[id] = (count[id] || 0) + 1;
    body = [h('h1', { class: 'hand council-done', text: 'The Council has spoken.' }),
      h('div', { class: 'council-results' }, Object.keys(count).filter(idea).sort((a, b) => count[b] - count[a]).map(id => h('div', { class: 'council-result' },
        art('icons', idea(id).icon), h('b', { text: idea(id).title }), h('span', { class: 'stars' }, Array.from({ length: count[id] }, () => art('icons', 'star'))))))];
  } else {
    const [a, b] = c.pairs[c.round].map(idea);
    if (!a || !b) { c.round++; if (c.round >= c.pairs.length) c.done = true; return councilScreen(); }
    body = [h('p', { class: 'council-round', text: `Round ${c.round + 1} of ${c.pairs.length}` }),
      h('h1', { class: 'hand council-q', text: `${a.title} or ${b.title}?` }),
      h('div', { class: 'council-pair' }, [a, b].map((i, k) => h('button', { class: 'council-pick pick-' + k, onclick: e => pick(i.id, e) }, art('icons', i.icon), h('span', { class: 'hand', text: i.title }))))];
  }
  return h('div', { class: 'council' }, body, leave);
}

// ---------- sheets ----------

// The kids this person said they were bringing last time: the starting guess for next time.
function lastBring() { try { return JSON.parse(store.get('ff.bring') || '[]').filter(id => person(id)); } catch { return []; } }
function openSheet(s) { ui.sheet = s; render(); }
function closeSheet() { ui.sheet = ui.sheet && ui.sheet.back ? ui.sheet.back : null; render(); }
function openPaper(ideaId) { if (idea(ideaId)) openSheet({ kind: 'paper', ideaId }); }
function openPick(ideaId, slotId) {
  const back = ui.sheet && ui.sheet.kind === 'paper' ? ui.sheet : { kind: 'paper', ideaId };
  openSheet({ kind: 'pick', ideaId, slotId: slotId || null, day: null, other: false, back });
}
const sheetKey = () => ui.sheet ? [ui.sheet.kind, ui.sheet.ideaId, ui.sheet.slotId].join(':') : '';

function voteRow(slot) {
  const mine = (slot.votes || {})[meId], t = tally(slot), st = paperState(slot);
  const vote = (v, extra = {}) => act({ type: 'vote', slotId: slot.id, v, ...extra }, { quiet: v == null });
  const pick = (v, label, mark) => h('button', {
    class: `btn vote v-${v}` + (mine && mine.v === v ? ' on' : ''), 'aria-pressed': !!(mine && mine.v === v), disabled: !!slot.tmp,
    onclick: () => mine && mine.v === v ? vote(null) : vote(v, v === 'in' ? { bringing: lastBring() } : {}),
  }, h('span', { class: 'mark', text: mark }), label);
  const i = idea(slot.ideaId), stamped = stamp(i, slot.day, slot.start, slot.minutes);
  const group = (ids, label) => ids.length ? h('div', { class: 'who-line' }, h('span', { class: 'who-label', text: label }),
    ids.map(pid => h('span', { class: 'who-chip' }, magnet(person(pid)), person(pid).name,
      ((slot.votes[pid].bringing || []).map(person).filter(Boolean)).map(k => ' +' + k.name),
      slot.votes[pid].why ? ` (${(REASONS.find(r => r[0] === slot.votes[pid].why) || [0, ''])[1].toLowerCase()})` : ''))) : null;
  return h('section', { class: `time is-${st}` },
    h('div', { class: 'time-head' },
      h('h3', { text: `${dayName(slot.day)} ${span(slot)}` }),
      slot.locked ? h('span', { class: 'tag lockedtag', text: 'Locked in' }) : null,
      slot.placeholderTime ? h('span', { class: 'tag', text: 'time is a guess' }) : null,
      stamped ? h('span', { class: 'stamp inline', text: stamped }) : null),
    weatherWarnings(i, slot).map(t => h('p', { class: 'wxwarn' }, art('icons', 'umbrella'), t)),
    h('div', { class: 'votes' }, pick('in', "I'm in", '✓'), pick('out', 'Go without me', '→'), pick('no', 'Not then', '✕')),
    mine && mine.v === 'in' && kids().length ? h('div', { class: 'chips-line' }, h('span', { class: 'who-label', text: 'Bringing:' }),
      kids().map(k => {
        const on = (mine.bringing || []).includes(k.id);
        return h('button', { class: 'chip' + (on ? ' on' : ''), 'aria-pressed': on, text: (on ? '✓ ' : '') + k.name, onclick: () => {
          const next = on ? mine.bringing.filter(id => id !== k.id) : [...(mine.bringing || []), k.id];
          store.set('ff.bring', JSON.stringify(next));
          vote('in', { bringing: next });
        } });
      }),
      h('button', { class: 'chip dashed', text: '+ a kid', onclick: addKid })) : null,
    mine && mine.v === 'in' && !kids().length ? h('div', { class: 'chips-line' }, h('button', { class: 'chip dashed', text: '+ add a kid to bring', onclick: addKid })) : null,
    mine && mine.v === 'no' ? h('div', { class: 'chips-line' }, h('span', { class: 'who-label', text: 'Why? (optional)' }),
      REASONS.map(([id, label]) => h('button', { class: 'chip' + (mine.why === id ? ' on' : ''), 'aria-pressed': mine.why === id, text: label, onclick: () => vote('no', { why: mine.why === id ? undefined : id }) }))) : null,
    h('div', { class: 'tallies' }, group(t.in, 'In'), group(t.no, 'Not then'), group(t.out, 'Sitting out'),
      !t.in.length && !t.no.length && !t.out.length ? h('p', { class: 'sub', text: 'No magnets yet. This one is hanging by a strip of tape.' }) : null),
    (() => {
      const waiting = slot.tmp ? [] : S.people.filter(p => !p.kid && p.id !== meId && !slot.votes[p.id]);
      if (!waiting.length) return null;
      const today = wall().day;
      return h('div', { class: 'chips-line' }, h('span', { class: 'who-label', text: "Hasn't voted:" }), waiting.map(p => {
        const done = S.pokes.some(k => k.by === meId && k.to === p.id && k.ideaId === slot.ideaId && k.day === today);
        return h('button', { class: 'chip', disabled: done, onclick: () => poke(p, slot) }, magnet(p), done ? `${p.name} (poked)` : `Poke ${p.name}`);
      }));
    })(),
    slot.locked && isPast(slot.day, slot.start + slot.minutes) ? h('button', { class: 'btn primary wide', text: 'How was it? Rate the leftovers', onclick: () => openSheet({ kind: 'leftover', slotId: slot.id, back: ui.sheet }) }) : null,
    h('div', { class: 'time-actions' },
      slot.locked
        ? h('button', { class: 'btn', text: 'Unlock', onclick: () => act({ type: 'lock', slotId: slot.id, on: false }) })
        : [h('button', { class: 'btn' + (st === 'bright' ? ' primary' : ''), disabled: !!slot.tmp, text: st === 'bright' ? 'Lock it in' : 'Lock it in anyway', onclick: () => act({ type: 'lock', slotId: slot.id }) }),
          h('button', { class: 'btn', disabled: !!slot.tmp, text: 'Move', onclick: () => openPick(slot.ideaId, slot.id) }),
          h('button', { class: 'btn', disabled: !!slot.tmp, text: 'Take the time off', onclick: () => act({ type: 'unplace', slotId: slot.id }) })]));
}
async function addKid() {
  const name = (prompt("The kid's name?") || '').trim();
  if (!name) return;
  try { takeServer(await call('/act', { who: meId, action: { type: 'addPerson', name, kid: true } })); }
  catch (e) { toast(e.message, { bad: true }); }
}

function paperSheet(s) {
  const i = idea(s.ideaId);
  if (!i) { ui.sheet = null; return null; }
  const slots = slotsOf(i.id), locked = slots.some(x => x.locked), notes = S.notes.filter(n => n.ideaId === i.id);
  const wants = (i.wants || []).map(person).filter(Boolean), mine = (i.wants || []).includes(meId);
  const nominated = (i.suggestedFor || []).map(person).filter(Boolean), by = person(i.by);
  const link = safeLink(i.link);
  const hoursToday = () => {
    if (!i.hours) return null;
    return h('details', { class: 'hours' }, h('summary', { text: 'Opening hours' }),
      h('ul', {}, S.days.map(d => h('li', {}, h('b', { text: dayShort(d) + ' ' }), d in i.hours ? (i.hours[d] ? `${clockFull(i.hours[d][0])} to ${clockFull(i.hours[d][1])}` : 'closed') : 'unknown'))));
  };
  const addNote = e => {
    e.preventDefault();
    const ta = $('#note-text'), text = ta.value.trim();
    if (!text) return;
    ta.value = '';
    act({ type: 'note', ideaId: i.id, text });
  };
  return [
    h('div', { class: `sheet-paper stock-${i.type}` + (s.arm ? ' armed' : '') + (moldLevel(i) ? ' moldy' : ''), 'data-surface': i.id, onclick: s.arm ? e => slap(e, s, i) : null },
      moldLevel(i) ? moldSpots(i) : null,
      h('div', { class: 'p-head' }, art('icons', i.icon, 'p-icon'), h('h2', { class: 'p-title', id: 'sheet-title', text: i.title })),
      i.type === 'babysitting' ? h('div', { class: 'ticket-halves' }, h('span', { text: 'Parents out' }), h('span', { text: 'Movie with the kids' })) : null,
      i.place ? h('p', { class: 'place' }, art('icons', 'pin'), h('a', { href: mapLink(i.place), target: '_blank', rel: 'noopener noreferrer', text: i.place })) : null,
      link ? h('p', { class: 'place' }, h('a', { href: link, target: '_blank', rel: 'noopener noreferrer', text: link.replace(/^https?:\/\//, '').slice(0, 48) })) : null,
      h('p', { class: 'meta' }, [by ? `From ${by.name}` : null, lengthWords(i.minutes), i.outdoor ? 'outdoors' : null, i.area || null].filter(Boolean).join(' · ')),
      i.confirm ? h('p', { class: 'callfirst' }, h('span', { class: 'tag', text: 'call first' }), ' The hours could not be confirmed.') : null,
      i.hint ? h('p', { class: 'hintline', text: i.hint }) : null,
      nominated.length && by ? h('p', { class: 'hintline', text: `${by.name} nominated ${list(nominated.map(p => p.name))}.` }) : null,
      (S.kidPicks.find(k => k.id === i.id) || {}).stars ? h('p', { class: 'kidcouncil' }, art('icons', 'star'), `Kid Council: ${S.kidPicks.find(k => k.id === i.id).stars} star${S.kidPicks.find(k => k.id === i.id).stars === 1 ? '' : 's'}`) : null,
      hoursToday(),
      i.type === 'shopping' && notes.length ? h('ul', { class: 'receipt-lines' }, notes.map(n => h('li', {}, h('span', { text: n.text }), h('b', { text: (person(n.by) || { name: '' }).name })))) : null,
      h('div', { class: 'stuck live' }, S.stickers.filter(x => x.ideaId === i.id).map(x => stickerEl(x, false, s)))),
    moldLevel(i) ? h('p', { class: 'moldnote', text: 'Nobody has touched this one in over a day, and it is growing mold. A vote or a note wipes it clean.' }) : null,
    stickerTray(s, i),
    i.frozen ? h('section', { class: 'time' }, h('p', { text: 'This one is in the freezer: not this trip, kept for next year.' }),
      h('button', { class: 'btn primary', text: 'Take it out of the freezer', onclick: () => act({ type: 'freeze', id: i.id, on: false }, { done: 'Out of the freezer' }) })) : null,
    slots.map(voteRow),
    !i.frozen && !slots.length ? h('section', { class: 'time' },
      h('p', { text: 'No time yet, so there is nothing to vote on. Say you want to, or pick a time.' }),
      h('div', { class: 'votes' },
        h('button', { class: 'btn vote v-in' + (mine ? ' on' : ''), 'aria-pressed': mine, onclick: () => act({ type: 'want', id: i.id, on: !mine }, { quiet: true }) }, h('span', { class: 'mark', text: '✓' }), 'I want to'),
        h('button', { class: 'btn primary', text: 'Pick a time', onclick: () => openPick(i.id) })),
      wants.length ? h('div', { class: 'who-line' }, h('span', { class: 'who-label', text: 'Want to' }), wants.map(p => h('span', { class: 'who-chip' }, magnet(p), p.name))) : null) : null,
    !i.frozen && slots.length && slots.length < 3 && !locked ? h('button', { class: 'btn wide', text: 'Pencil in another time', onclick: () => openPick(i.id) }) : null,
    h('section', { class: 'notes' },
      h('h3', { text: i.type === 'shopping' ? 'The list (each note prints on the receipt)' : 'Notes' }),
      notes.length ? h('ul', {}, notes.map(n => h('li', { class: n.tmp ? 'pending' : '' },
        magnet(person(n.by)), h('div', {}, h('b', { text: (person(n.by) || { name: 'Somebody' }).name }), h('p', { text: n.text })),
        n.by === meId && !n.tmp ? h('button', { class: 'btn tiny', 'aria-label': 'Erase this note', text: 'Erase', onclick: () => act({ type: 'delNote', id: n.id }) }) : null)))
        : h('p', { class: 'sub', text: 'Nothing written on it yet.' }),
      h('form', { class: 'note-form', onsubmit: addNote },
        h('textarea', { id: 'note-text', 'data-keep': 'note:' + i.id, maxlength: 500, rows: 2, placeholder: i.type === 'shopping' ? 'Add to the list…' : 'Write a note…', 'aria-label': 'Write a note' }),
        h('button', { class: 'btn primary', type: 'submit', text: 'Add' }))),
    h('div', { class: 'sheet-foot' },
      h('button', { class: 'btn small', text: 'Edit', onclick: () => openSheet({ kind: 'edit', ideaId: i.id, back: s }) }),
      !i.frozen ? h('button', { class: 'btn small', disabled: locked, text: 'Not this trip (freezer)', onclick: () => { ui.sheet = null; act({ type: 'freeze', id: i.id }, { done: 'In the freezer' }); } }) : null,
      h('button', { class: 'btn small', disabled: locked, text: 'Throw away', onclick: () => { ui.sheet = null; act({ type: 'delIdea', id: i.id }); } })),
  ];
}

// Up to 4 good times on a day: inside opening hours, clear of locked plans, and not already gone by.
function suggest(i, day, minutes, skipId) {
  const w = wall();
  if (day < w.day) return [];
  const hrs = i.hours && day in i.hours ? i.hours[day] : undefined;
  if (hrs === null) return [];
  const lo = hrs ? Math.max(DAY_START, Math.ceil(hrs[0] / STEP) * STEP) : DAY_START, hi = hrs ? Math.min(DAY_END, hrs[1]) : DAY_END;
  const locked = S.slots.filter(s => s.locked && s.day === day && s.ideaId !== i.id);
  const taken = slotsOf(i.id).filter(s => s.day === day && s.id !== skipId).map(s => s.start);
  const fits = len => {
    const ok = [];
    for (let m = lo; m + len <= hi; m += STEP) {
      if (day === w.day && m < w.min) continue;
      if (taken.includes(m)) continue;
      if (locked.some(s => m < s.start + s.minutes && s.start < m + len)) continue;
      ok.push(m);
    }
    return ok;
  };
  let ok = fits(minutes);
  if (!ok.length) ok = fits(Math.min(minutes, 60));
  const picks = [600, 780, 900, 1020, 1110, 540, 660, 840, 960, 1080].filter(m => ok.includes(m)).slice(0, 4);
  for (const m of ok) if (picks.length < 4 && !picks.includes(m)) picks.push(m);
  return picks.sort((a, b) => a - b);
}
function pickSheet(s) {
  const i = idea(s.ideaId), slot = s.slotId ? S.slots.find(x => x.id === s.slotId) : null;
  if (!i || (s.slotId && !slot)) { ui.sheet = s.back || null; return sheetBody(); }
  const w = wall(), minutes = slot ? slot.minutes : i.minutes;
  const choose = (day, start) => {
    ui.sheet = s.back || { kind: 'paper', ideaId: i.id };
    if (slot) act({ type: 'move', slotId: slot.id, day, start });
    else act({ type: 'place', ideaId: i.id, day, start, minutes: i.minutes });
  };
  const times = s.day ? suggest(i, s.day, minutes, s.slotId) : [];
  const closedDay = d => i.hours && d in i.hours && i.hours[d] === null;
  const all = [];
  for (let m = DAY_START; m <= DAY_END - STEP; m += STEP) all.push(m);
  return [
    h('h2', { id: 'sheet-title', class: 'hand', text: slot ? `Move "${i.title}"` : `When for "${i.title}"?` }),
    h('p', { class: 'sub', text: 'Which day?' }),
    h('div', { class: 'chips daypick' }, S.days.map(d => h('button', {
      class: 'chip big' + (s.day === d ? ' on' : ''), disabled: d < w.day, 'aria-pressed': s.day === d,
      onclick: () => { s.day = d; s.other = false; render(); },
    }, h('b', { text: dayShort(d) }), ' ' + Number(d.slice(8)), closedDay(d) ? h('small', { text: 'closed' }) : null))),
    s.day ? [
      h('p', { class: 'sub', text: closedDay(s.day) ? `It's closed ${dayName(s.day)}s. You can still put it there, and it gets a "closed" stamp.` : times.length ? 'Good times (open, and clear of locked plans):' : 'No clear times left that day. Pick any time:' }),
      h('div', { class: 'chips' }, times.map(m => h('button', { class: 'chip big time', onclick: () => choose(s.day, m) }, clockFull(m)))),
      s.other || !times.length
        ? h('div', { class: 'row other' },
          h('select', { id: 'other-time', 'aria-label': 'Other time', 'data-keep': 'other-time' }, all.map(m => {
            const gone = isPast(s.day, m), shut = stamp(i, s.day, m, minutes);
            return h('option', { value: m, disabled: gone, selected: m === (times[0] || (s.day === w.day ? Math.ceil(w.min / STEP) * STEP : 600)), text: clockFull(m) + (gone ? ' (gone by)' : shut ? ` (${shut.toLowerCase()})` : '') });
          })),
          h('button', { class: 'btn primary', text: 'Put it there', onclick: () => { const v = Number($('#other-time').value); if (!isPast(s.day, v)) choose(s.day, v); } }))
        : h('button', { class: 'btn', text: 'Other time…', onclick: () => { s.other = true; render(); } }),
    ] : null,
  ];
}

function ideaForm(s) {
  const i = s.kind === 'edit' ? idea(s.ideaId) : null;
  const f = s.form || (s.form = i ? { kind: i.type, outdoor: i.outdoor } : { kind: 'outing', outdoor: false });
  const submit = async e => {
    e.preventDefault();
    const v = id => ($('#' + id) ? $('#' + id).value.trim() : '');
    const title = v('f-title');
    if (!title) { $('#f-title').focus(); return; }
    const a = { title, kind: f.kind, place: v('f-place'), link: v('f-link'), minutes: Number(v('f-len')) || 90, outdoor: f.outdoor };
    if (i) { ui.sheet = s.back || null; act({ type: 'editIdea', id: i.id, ...a }); return; }
    const note = v('f-note');
    ui.sheet = null;
    const r = await act({ type: 'addIdea', ...a, note });
    if (r && r.out && r.out.ideaId) openPaper(r.out.ideaId);
    else if (!r) { ui.sheet = s; render(); }
  };
  const lens = [30, 60, 90, 120, 150, 180, 240, 300, 360, 480];
  const len = i ? i.minutes : 90;
  if (!lens.includes(len)) lens.push(len);
  return [
    h('h2', { id: 'sheet-title', class: 'hand', text: i ? 'Edit this idea' : 'A new idea for the fridge' }),
    h('form', { class: 'form', onsubmit: submit, autocomplete: 'off' },
      h('label', { for: 'f-title', text: 'What is it?' }),
      h('input', { id: 'f-title', 'data-keep': 'f-title', maxlength: 80, required: true, value: i ? i.title : '', placeholder: 'A place, or a thing to do', enterkeyhint: 'done' }),
      h('p', { class: 'sub', text: 'That is all it needs. The rest is optional.' }),
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Kind of paper' }, TYPES.map(([id, label]) => h('button', {
        type: 'button', class: 'chip' + (f.kind === id ? ' on' : ''), 'aria-pressed': f.kind === id, onclick: () => { f.kind = id; render(); },
      }, art('icons', id === 'babysitting' ? 'ticket' : id), label))),
      h('label', { for: 'f-place', text: 'Where' }),
      h('input', { id: 'f-place', 'data-keep': 'f-place', maxlength: 140, value: i ? i.place : '', placeholder: 'Name or address' }),
      h('label', { for: 'f-link', text: 'Link' }),
      h('input', { id: 'f-link', 'data-keep': 'f-link', maxlength: 300, inputmode: 'url', autocapitalize: 'none', value: i ? i.link : '', placeholder: 'https://' }),
      h('label', { for: 'f-len', text: 'How long' }),
      h('select', { id: 'f-len', 'data-keep': 'f-len' }, lens.sort((a, b) => a - b).map(m => h('option', { value: m, selected: m === len, text: lengthWords(m) }))),
      h('button', { type: 'button', class: 'chip' + (f.outdoor ? ' on' : ''), 'aria-pressed': f.outdoor, text: (f.outdoor ? '✓ ' : '') + 'Outdoors', onclick: () => { f.outdoor = !f.outdoor; render(); } }),
      i ? null : [h('label', { for: 'f-note', text: 'Note' }), h('textarea', { id: 'f-note', 'data-keep': 'f-note', maxlength: 500, rows: 2 })],
      h('button', { class: 'btn primary wide', type: 'submit', text: i ? 'Save' : 'Stick it on the fridge' })),
  ];
}

function meSheet() {
  const p = me(), taken = new Set(S.people.filter(x => x.id !== meId && x.magnet).map(x => x.magnet));
  return [
    h('h2', { id: 'sheet-title', class: 'hand', text: `You are ${p.name}` }),
    h('p', { class: 'sub', text: 'Your magnet. Tap another to swap. Faded ones are taken.' }),
    h('div', { class: 'magnets' }, MAGNETS.map(m => h('button', {
      class: 'magpick' + (p.magnet === m ? ' on' : ''), disabled: taken.has(m), 'aria-pressed': p.magnet === m, 'aria-label': m + (taken.has(m) ? ' (taken)' : ''),
      onclick: async () => { try { takeServer(await call('/act', { who: meId, action: { type: 'setMagnet', magnet: m } })); } catch (e) { toast(e.message, { bad: true }); } },
    }, art('magnets', m, 'mag big'), h('span', { text: m })))),
    h('div', { class: 'sheet-foot' },
      h('button', { class: 'btn', 'aria-pressed': soundOn(), text: soundOn() ? 'Sound is on. Turn it off' : 'Sound is off. Turn it on', onclick: () => { store.set('ff.sound', soundOn() ? '0' : '1'); sound('clack'); render(); } }),
      h('button', { class: 'btn', text: 'Kid Council', onclick: startCouncil }),
      h('button', { class: 'btn', text: 'Everything that happened', onclick: () => openSheet({ kind: 'log' }) }),
      h('button', { class: 'btn', text: `Not ${p.name}? Switch`, onclick: () => { meId = null; store.del('ff.me'); ui.sheet = null; ui.screen = 'who'; ui.who = { name: '', pick: false }; render(); } })),
  ];
}

function sheetBody() {
  const s = ui.sheet;
  if (!s) return null;
  if (s.kind === 'paper') return paperSheet(s);
  if (s.kind === 'pick') return pickSheet(s);
  if (s.kind === 'add' || s.kind === 'edit') return ideaForm(s);
  if (s.kind === 'me') return meSheet();
  if (s.kind === 'gone') return goneSheet(s);
  if (s.kind === 'leftover') return leftoverSheet(s);
  if (s.kind === 'log') return logSheet(s);
  if (s.kind === 'mark') return markSheet(s);
  if (s.kind === 'drawer') return [h('h2', { id: 'sheet-title', class: 'hand', text: 'Junk drawer' }),
    h('p', { class: 'sub', text: 'Ideas with no time yet. Tap one to pick a time, or hold it and drag it onto a day.' }), drawerBody()];
  if (s.kind === 'confirm') return [h('h2', { id: 'sheet-title', class: 'hand', text: s.text }),
    h('div', { class: 'votes' },
      h('button', { class: 'btn primary', text: s.yes, onclick: () => { ui.sheet = null; s.run(); render(); } }),
      h('button', { class: 'btn', text: s.no || 'Leave it', onclick: closeSheet }))];
  return null;
}
let lastSheetKey = '';
function sheetEl() {
  const body = sheetBody();
  if (!ui.sheet || !body) return null;
  const k = sheetKey(), fresh = k !== lastSheetKey;
  lastSheetKey = k;
  return h('div', { class: 'overlay' + (fresh ? ' fresh' : ''), onclick: e => { if (e.target === e.currentTarget) closeSheet(); } },
    h('div', { class: `sheet kind-${ui.sheet.kind}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sheet-title' },
      h('button', { class: 'close', 'aria-label': 'Close', onclick: closeSheet }, ui.sheet.back ? '‹ Back' : 'Close'),
      h('div', { class: 'sheet-body' }, body)));
}

// ---------- toasts ----------

function toast(text, o = {}) {
  const box = $('#toasts');
  box.replaceChildren();   // one at a time, so they never pile up over the buttons
  const el = h('div', { class: 'toast' + (o.bad ? ' bad' : ''), role: o.bad ? 'alert' : 'status', onclick: e => { if (!e.target.closest('button')) el.remove(); } }, h('span', { text }),
    o.undo ? h('button', { class: 'btn small', text: 'Undo', onclick: () => { el.remove(); undo(o.undo); } }) : null);
  box.append(el);
  setTimeout(() => el.remove(), o.undo ? 8000 : o.bad ? 6000 : 3200);   // Undo stays for 8 seconds
}

// ---------- drawing ----------

let queued = 0, holdDraw = 0, clash = new Set();
const justLocked = new Set();
function render() { if (!queued) queued = requestAnimationFrame(draw); }
let prevSig = null, prevMags = new Set();
function draw() {
  cancelAnimationFrame(queued); queued = 0;
  if (resizing || holdDraw) return;   // a finger is mid-gesture on something this would replace; it redraws when it lets go
  clash = findClashes();
  // What a person is in the middle of typing survives a redraw.
  const keep = {};
  document.querySelectorAll('[data-keep]').forEach(el => { keep[el.dataset.keep] = el.value; });
  const a = document.activeElement, focus = a && a.dataset && a.dataset.keep ? { k: a.dataset.keep, s: a.selectionStart, e: a.selectionEnd } : null;
  const sb = $('.sheet-body'), sbTop = sb ? sb.scrollTop : 0, sbKey = lastSheetKey;
  const ws = $('.wscroll'), wsLeft = ws ? ws.scrollLeft : 0, wsKey = ws ? ws.dataset.day : '';

  if (ui.screen !== 'gate' && !S) ui.screen = 'gate';
  if (ui.screen === 'main' && !me()) ui.screen = 'who';
  $('#app').replaceChildren(ui.screen === 'gate' ? gateScreen() : ui.screen === 'who' ? whoScreen() : mainScreen());
  const sh = ui.screen === 'main' ? sheetEl() : null;
  if (!sh) lastSheetKey = '';
  $('#sheet').replaceChildren(...(sh ? [sh] : []));
  document.documentElement.classList.toggle('has-sheet', !!sh);
  document.documentElement.classList.toggle('dragging', drag.on);

  document.querySelectorAll('[data-keep]').forEach(el => { const k = el.dataset.keep; if (k in keep && el.value !== keep[k]) el.value = keep[k]; });
  if (focus) { const el = document.querySelector(`[data-keep="${focus.k}"]`); if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(focus.s, focus.e); } catch {} } }
  const sb2 = $('.sheet-body'); if (sb2 && sbKey === lastSheetKey) sb2.scrollTop = sbTop;
  const ws2 = $('.wscroll');
  if (ws2) { const first = ws2.querySelector('.wblock, .wnow'); ws2.scrollLeft = wsKey === ws2.dataset.day ? wsLeft : Math.max(0, (first ? Math.min(...[...ws2.querySelectorAll('.wblock, .wnow')].map(el => el.offsetLeft)) : 0) - 24); }

  // Papers that changed since the last look sway; magnets that just arrived land with a little bounce.
  if (ui.screen === 'main' && S) {
    const sig = new Map(S.slots.map(s => [s.id, [s.day, s.start, s.minutes, s.locked, JSON.stringify(s.votes)].join('|')]));
    const mags = new Set();
    for (const s of S.slots) for (const pid in s.votes) mags.add(s.id + pid + s.votes[pid].v);
    let landed = false;
    if (prevSig) {
      // A plan that just locked: the engine comes through and couples its car.
      const fresh = S.slots.filter(s => s.locked && prevSig.has(s.id) && prevSig.get(s.id).split('|')[3] === 'false');
      if (fresh.length) { for (const s of fresh) justLocked.add(s.id); trainCross(fresh[0]); setTimeout(() => { for (const s of fresh) justLocked.delete(s.id); }, 1500); render(); }
      document.querySelectorAll('.paper[data-id]').forEach(el => { const id = el.dataset.id; if (sig.has(id) && prevSig.get(id) !== sig.get(id)) el.classList.add('sway'); });
      for (const s of S.slots) for (const pid in s.votes) {
        if (prevMags.has(s.id + pid + s.votes[pid].v)) continue;
        document.querySelectorAll(`.paper[data-id="${s.id}"] .mag`).forEach(m => { if (m.title === (person(pid) || {}).name) m.classList.add('land'); });
        landed = true;
      }
    }
    if (landed) sound('clack');
    prevSig = sig; prevMags = mags;
  }
  if (drag.on) aim();
  bouncePickleball();
}

// ---------- moving things around ----------
// Pointer Events, not HTML5 drag and drop (which is unreliable on phones). A finger has to hold
// still for a moment to lift a paper, so the page still scrolls; a mouse just drags.

let drag = { on: false }, press = null, resizing = null, noClickUntil = 0;
const HOLD_MS = 220;

document.addEventListener('pointerdown', e => {
  if (press || drag.on || resizing || e.button > 0 || ui.screen !== 'main') return;
  const grip = e.target.closest('[data-resize]');
  if (grip) return startResize(e, grip);
  const el = e.target.closest('[data-drag]');
  if (!el || el.classList.contains('pending') || e.target.closest('button, a, input, textarea, select')) return;
  press = { el, pid: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, kind: el.dataset.drag, ref: el.dataset.id, touch: e.pointerType !== 'mouse' };
  if (press.touch) press.timer = setTimeout(lift, HOLD_MS);
});
window.addEventListener('pointermove', e => {
  if (press && e.pointerId === press.pid) {
    press.lx = e.clientX; press.ly = e.clientY;
    const far = Math.hypot(e.clientX - press.x, e.clientY - press.y);
    if (press.touch) { if (far > 10) cancelPress(); }   // the finger moved first: that is a scroll
    else if (far > 6) lift();
  }
  if (drag.on && e.pointerId === drag.pid) { drag.x = e.clientX; drag.y = e.clientY; moveGhost(); aim(); }
  if (resizing && e.pointerId === resizing.pid) resizeMove(e);
});
window.addEventListener('pointerup', e => {
  if (press && e.pointerId === press.pid) cancelPress();
  if (drag.on && e.pointerId === drag.pid) drop();
  if (resizing && e.pointerId === resizing.pid) resizeEnd(true);
});
window.addEventListener('pointercancel', e => {
  if (press && e.pointerId === press.pid) cancelPress();
  if (drag.on && e.pointerId === drag.pid) endDrag();
  if (resizing && e.pointerId === resizing.pid) resizeEnd(false);
});
// Once a paper is in the air, the page must not scroll under the finger.
document.addEventListener('touchmove', e => { if (drag.on || resizing) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', e => { if (press || drag.on || resizing) e.preventDefault(); });
document.addEventListener('click', e => { if (Date.now() < noClickUntil) { e.stopPropagation(); e.preventDefault(); } }, true);
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (drag.on) endDrag(); else if (ui.sheet) closeSheet();
});

function cancelPress() { if (press) { clearTimeout(press.timer); press = null; } }

function lift() {
  const p = press;
  cancelPress();
  if (!p || !S) return;
  const slot = p.kind === 'slot' ? S.slots.find(s => s.id === p.ref) : null;
  const i = idea(slot ? slot.ideaId : p.ref);
  if (!i || (p.kind === 'slot' && !slot)) return;
  noClickUntil = Date.now() + 500;
  if (slot && slot.locked) {
    p.el.classList.remove('shake'); void p.el.offsetWidth; p.el.classList.add('shake');
    setTimeout(() => openSheet({ kind: 'confirm', text: "It's locked. Unlock it?", yes: 'Unlock it', run: () => act({ type: 'lock', slotId: slot.id, on: false }) }), 350);
    return;
  }
  if (navigator.vibrate) { try { navigator.vibrate(10); } catch {} }
  const r = p.el.getBoundingClientRect(), inGrid = p.el.classList.contains('in-grid');
  const ghost = p.el.cloneNode(true);
  ghost.classList.add('ghost'); ghost.classList.remove('in-grid', 'sway');
  ghost.removeAttribute('data-drag'); ghost.removeAttribute('style');
  const gw = Math.min(r.width, 230);
  ghost.style.width = gw + 'px';
  if (inGrid) ghost.style.height = r.height + 'px';
  const label = h('div', { class: 'draglabel' });
  document.body.append(ghost, label);
  // The original stays in the page, out of sight, so the finger that holds it keeps reporting.
  $('#hold').append(p.el);
  drag = {
    on: true, pid: p.pid, kind: p.kind, slot, idea: i, minutes: slot ? slot.minutes : i.minutes, ghost, label, src: p.el,
    x: p.lx, y: p.ly, offX: clamp(p.x - r.left, 12, gw - 12), grabY: inGrid ? clamp(p.y - r.top, 6, r.height) : 22, target: null, hover: null,
  };
  // Dragging always happens on the time grid.
  const before = ui.tab + '|' + !!ui.sheet;
  ui.sheet = null;
  if (wide.matches) { if (ui.tab !== 'door' && ui.tab !== 'day') ui.tab = 'door'; }
  else {
    ui.tab = 'day';
    if (slot) ui.day = slot.day;
    else if (!ui.day || ui.day < wall().day) ui.day = S.days.find(d => d >= wall().day) || ui.day;
  }
  const switched = before !== ui.tab + '|' + !!ui.sheet;
  draw();
  if (switched && !wide.matches) {
    // Bring the part of the day the paper came from (or the current hour) under the finger.
    const col = $('[data-daycol]');
    if (col) {
      const rowH = col.getBoundingClientRect().height / ROWS, w = wall();
      const at = slot ? slot.start : clamp(ui.day === w.day ? w.min : 600, DAY_START, DAY_END - 180);
      scrollTo(0, col.getBoundingClientRect().top + scrollY + (at - DAY_START) / STEP * rowH - (drag.y - drag.grabY));
    }
  }
  moveGhost(); aim();
  requestAnimationFrame(autoScroll);
}
function moveGhost() {
  drag.ghost.style.transform = `translate(${drag.x - drag.offX}px, ${drag.y - drag.grabY}px) rotate(3deg) scale(1.04)`;
  drag.label.style.transform = `translate(${clamp(drag.x, 70, innerWidth - 70)}px, ${Math.max(8, drag.y - drag.grabY - 46)}px) translateX(-50%)`;
}
function clearAim() {
  document.querySelectorAll('.pencil').forEach(el => el.remove());
  document.querySelectorAll('.hot').forEach(el => el.classList.remove('hot'));
}
// Work out what the paper is over: a time on a day sheet, the drawer, or a day tab.
function aim() {
  if (!drag.on) return;
  clearAim();
  // Everything under the finger, top first: the bottom bar floats over the day sheet, and a paper
  // held low on the screen is still aimed at the sheet behind it.
  const stack = document.elementsFromPoint(drag.x, drag.y);
  const find = sel => { for (const el of stack) { const hit = el.closest(sel); if (hit) return hit; } return null; };
  const chip = find('[data-daychip]');
  if (chip && chip.dataset.daychip !== ui.day && chip.dataset.daychip >= wall().day) {
    if (!drag.hover || drag.hover.day !== chip.dataset.daychip) {
      clearTimeout(drag.hover && drag.hover.t);
      const day = chip.dataset.daychip;
      // Hovering over another day for 400ms switches to it.
      drag.hover = { day, t: setTimeout(() => { if (drag.on) { ui.day = day; drag.hover = null; draw(); } }, 400) };
    }
    chip.classList.add('hot');
  } else if (drag.hover) { clearTimeout(drag.hover.t); drag.hover = null; }
  const dz = drag.kind === 'slot' ? find('[data-dropdrawer]') : null, col = chip ? null : find('[data-daycol]');
  let label;
  if (dz) {
    drag.target = { drawer: true }; dz.classList.add('hot'); label = 'Back to the junk drawer';
  } else if (col) {
    const r = col.getBoundingClientRect(), rowH = r.height / ROWS, day = col.dataset.daycol;
    const start = clamp(DAY_START + Math.round((drag.y - drag.grabY - r.top) / rowH) * STEP, DAY_START, DAY_END - STEP);
    const minutes = Math.min(drag.minutes, DAY_END - start), gone = isPast(day, start);
    const shut = stamp(drag.idea, day, start, minutes);
    drag.target = gone ? null : { day, start, minutes };
    col.append(h('div', { class: 'pencil' + (gone ? ' bad' : '') + (shut ? ' shut' : ''), style: { top: (start - DAY_START) / STEP * rowH + 'px', height: minutes / STEP * rowH - 3 + 'px' } }));
    label = gone ? 'Already gone by' : `${dayShort(day)} ${clock(start)}${shut ? ' · ' + shut : ''}`;
  } else {
    drag.target = null; label = chip ? `Hold to open ${dayShort(chip.dataset.daychip)}` : drag.kind === 'slot' ? 'Let go to leave it' : 'Drop it on a day';
  }
  drag.label.textContent = label;
}
function autoScroll() {
  if (!drag.on) return;
  const top = wide.matches ? 110 : 150, bottom = innerHeight - (wide.matches ? 70 : 150);
  const dy = drag.y < top ? -Math.ceil((top - drag.y) / 6) - 3 : drag.y > bottom ? Math.ceil((drag.y - bottom) / 6) + 3 : 0;
  if (dy) { const before = scrollY; scrollBy(0, clamp(dy, -22, 22)); if (scrollY !== before) aim(); }
  requestAnimationFrame(autoScroll);
}
function endDrag() {
  if (!drag.on) return;
  clearTimeout(drag.hover && drag.hover.t);
  drag.ghost.remove(); drag.label.remove(); drag.src.remove();
  clearAim();
  drag = { on: false };
  noClickUntil = Date.now() + 400;
  render();
}
function drop() {
  const d = drag, t = d.target;
  endDrag();
  if (!t) return;
  if (t.drawer) act({ type: 'unplace', slotId: d.slot.id });
  else if (d.kind === 'slot') { if (t.day !== d.slot.day || t.start !== d.slot.start) act({ type: 'move', slotId: d.slot.id, day: t.day, start: t.start }); }
  else act({ type: 'place', ideaId: d.idea.id, day: t.day, start: t.start, minutes: t.minutes });
}

// Dragging a paper's bottom edge changes how long it is.
function startResize(e, grip) {
  const slot = S.slots.find(s => s.id === grip.dataset.resize), el = grip.closest('.paper'), col = grip.closest('[data-daycol]');
  if (!slot || slot.locked || !el || !col) return;
  e.preventDefault();
  const label = h('div', { class: 'draglabel' });
  document.body.append(label);
  resizing = { pid: e.pointerId, slot, el, label, rowH: col.getBoundingClientRect().height / ROWS, top: el.getBoundingClientRect().top, minutes: slot.minutes };
  el.classList.add('resizing');
  resizeMove(e);
}
function resizeMove(e) {
  const r = resizing;
  r.minutes = clamp(Math.round((e.clientY - r.top) / r.rowH) * STEP, STEP, DAY_END - r.slot.start);
  r.el.style.height = r.minutes / STEP * r.rowH - 3 + 'px';
  r.label.textContent = `until ${clock(r.slot.start + r.minutes)} · ${lengthWords(r.minutes)}`;
  r.label.style.transform = `translate(${clamp(e.clientX, 80, innerWidth - 80)}px, ${e.clientY + 18}px) translateX(-50%)`;
}
function resizeEnd(keep) {
  const r = resizing;
  resizing = null;
  r.label.remove();
  noClickUntil = Date.now() + 400;
  if (keep && r.minutes !== r.slot.minutes) act({ type: 'move', slotId: r.slot.id, minutes: r.minutes }, { done: 'Length changed' });
  else render();
}

// Swipe left or right on the Day view for the next or previous day.
let swipe = null;
document.addEventListener('touchstart', e => {
  swipe = ui.screen === 'main' && ui.tab === 'day' && !ui.sheet && e.touches.length === 1 && e.target.closest('.dayview')
    ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() } : null;
}, { passive: true });
document.addEventListener('touchend', e => {
  if (!swipe || drag.on || resizing || Date.now() < noClickUntil) { swipe = null; return; }
  const t = e.changedTouches[0], dx = t.clientX - swipe.x, dy = t.clientY - swipe.y, quick = Date.now() - swipe.t < 600;
  swipe = null;
  if (!quick || Math.abs(dx) < 70 || Math.abs(dy) > 50) return;
  const n = S.days.indexOf(ui.day) + (dx < 0 ? 1 : -1);
  if (n >= 0 && n < S.days.length) { ui.day = S.days[n]; render(); }
}, { passive: true });

wide.addEventListener('change', () => { ui.sheet = ui.sheet && ui.sheet.kind === 'drawer' ? null : ui.sheet; render(); });

// ---------- start ----------

(function start() {
  // The link in the group text carries the password after the #, which browsers never send to
  // a server. Read it, then take it out of the address bar.
  let fromLink = '';
  if (location.hash.length > 1) {
    try { fromLink = decodeURIComponent(location.hash.slice(1)); } catch { fromLink = location.hash.slice(1); }
    try { history.replaceState(null, '', location.pathname + location.search); } catch {}
  }
  const saved = store.get('ff.key');
  draw();
  if (fromLink || saved) tryKey(fromLink || saved, true);
})();
})();
