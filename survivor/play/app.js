// Snuffed, the signed-in app: one page that redraws itself from the league state the server sends.
// app.js is the plumbing (session, polling, sending actions, the page frame, lobby and draft room);
// views.js draws the weekly tabs. The landing page (../index.html) signs people in and leaves
// { code, token, playerId, name } in localStorage under snuffed:session.
'use strict';

const API = /(^|\.)stevenhester\.com$/.test(location.hostname) ? 'https://music-grid-io-42616e204fd3.herokuapp.com/sv' : '/sv';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;

let session = null;
try { session = JSON.parse(localStorage.getItem('snuffed:session')); } catch { /* no session */ }
if (!session || !session.code || !session.token) location.replace('../' + location.search);

let S = null;                 // the league as the server last described it
let clockSkew = 0;            // server time minus this device's time
const ui = {                  // what this device is looking at; never sent anywhere
  tab: 'camp', draftSel: null, boot: null, bootDirty: false, claim: null, trade: null,
  form: null, formEp: 0, confirm: null, epOpen: null, teamOpen: null, chat: '', busy: false,
};

// ---------- talking to the server ----------

async function call(method, path, body) {
  const r = await fetch(API + path, {
    method, headers: { 'content-type': 'application/json', 'x-sv-token': session.token },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { signOut(true); throw new Error('Signed out'); }
  if (!r.ok) throw new Error(j.error || 'The server did not answer. Try again.');
  return j;
}
function take(state) {
  if (!state || state.unchanged) return;
  S = state; clockSkew = state.now - Date.now();
  if (!ui.bootDirty) ui.boot = null;
  draw();
}
// Actions go one at a time, in order; while any is on its way the poll's answer is ignored.
let chain = Promise.resolve(), inFlight = 0;
function act(action, { quiet } = {}) {
  inFlight++;
  const job = chain.then(() => call('POST', '/act', { code: session.code, action }))
    .then(state => { inFlight--; if (!inFlight) take(state); else { S = state; } return true; })
    .catch(e => { inFlight--; if (!quiet) toast(e.message); if (!inFlight) poll(true); return false; });
  chain = job;
  return job;
}
let pollTimer = null;
async function poll(now) {
  clearTimeout(pollTimer);
  if (!document.hidden || now) {
    try {
      const state = await call('GET', `/state?code=${session.code}&v=${S ? S.v : 0}`);
      if (!inFlight) take(state);
    } catch (e) { if (!S) $('#main').innerHTML = `<p class="loading">${esc(e.message)}</p>`; }
  }
  pollTimer = setTimeout(poll, S && S.phase === 'draft' ? 2000 : 6000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(true); });

function signOut(expired) {
  localStorage.removeItem('snuffed:session');
  location.replace('../' + (expired ? `?league=${session.code}` : ''));
}
let toastTimer = null;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 4200);
}

// ---------- lookups ----------

const P = pid => pid === 'field' ? 'The field' : ((S.players.find(p => p.id === pid) || {}).name || 'Someone');
const C = cid => S.cast.find(c => c.id === cid) || { id: cid, name: cid, tribe: '' };
const tribeColor = t => (S.tribes && S.tribes[t]) || '#a89e8e';
const aliveCast = () => S.cast.filter(c => c.out == null);
const isMe = pid => pid === S.me.id;
const total = pid => S.scores.totals[pid] ? S.scores.totals[pid].total : 0;
const rankOf = pid => S.scores.order.indexOf(pid) + 1;
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');
const num = n => (n < 0 ? '\u2212' : '') + Math.abs(n);   // a real minus sign for negative scores
const signed = n => (n > 0 ? '+' : n < 0 ? '\u2212' : '') + Math.abs(n);
const record = pid => { const t = S.scores.totals[pid]; return `${t.wins}\u2013${t.losses}${t.ties ? `\u2013${t.ties}` : ''}`; };

function avatar(cid, size) {
  const c = C(cid);
  const letters = c.name.replace(/[^A-Za-z ]/g, '').split(' ').map(w => w[0]).join('').slice(0, 2) || c.name.slice(0, 2);
  const two = size === 'sm' ? c.name.slice(0, 1) : letters.length === 1 ? c.name.slice(0, 2) : letters;
  return `<span class="av${size ? ' av--' + size : ''}${c.out != null ? ' is-out' : ''}" style="--tc:${esc(tribeColor(c.tribe))}" aria-hidden="true">${esc(two)}</span>`;
}
const castLabel = cid => { const c = C(cid); return `${avatar(cid)}<span class="who"><b>${esc(c.name)}</b><span class="meta">${esc(c.tribe)}${c.age ? ` · ${c.age}` : ''}</span></span>`; };

// the flame: the logo, and the torch at tribal council
const flame = () => '<svg class="flame" viewBox="0 0 24 30" aria-hidden="true"><path class="flame__o" d="M12 1c2 7 9 10 9 18a9 9 0 0 1-18 0c0-7 6-10 9-18Z"/><path class="flame__i" d="M12 13c1 4 4.500 5.500 4.500 9.500a4.500 4.500 0 0 1-9 0c0-3.500 3-5.500 4.500-9.500Z"/></svg>';
const torch = cls => `<span class="torch${cls ? ' ' + cls : ''}" aria-hidden="true">${flame()}<span class="torch__smoke"><i></i><i></i><i></i></span><span class="torch__stick"></span></span>`;

const ICONS = {
  camp: '<path d="M12 3c1 3-2 4-2 7a2 2 0 0 0 4 0c2 1 3 3 3 5a5 5 0 0 1-10 0c0-5 4-7 5-12Z"/>',
  tribe: '<circle cx="9" cy="8" r="3"/><path d="M3 19c0-3 3-5 6-5s6 2 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14c3 0 5 2 5 5"/>',
  league: '<path d="M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 6H4c0 3 1 5 3 5M17 6h3c0 3-1 5-3 5M12 14v4M8 20h8"/>',
  episodes: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16M9 5v5"/>',
  rules: '<path d="M6 4h9l3 3v13H6V4Z"/><path d="M9 10h6M9 14h6"/>',
  commish: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l2 2M14 9l2 2"/>',
};
const icon = k => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;

// ---------- drawing ----------

// Sections are keyed: one whose HTML did not change is left alone, so a field being typed in
// survives the redraw that a poll or another player's move causes.
function sections(root, list) {
  const have = new Map([...root.children].map(el => [el.dataset.k, el]));
  let prev = null;
  for (const [k, cls, html] of list.filter(Boolean)) {
    let el = have.get(k);
    if (!el) { el = document.createElement('section'); el.dataset.k = k; }
    have.delete(k);
    if (el.className !== cls) el.className = cls;
    if (el.__html !== html) { el.innerHTML = html; el.__html = html; }
    const want = prev ? prev.nextElementSibling : root.firstElementChild;
    if (want !== el) root.insertBefore(el, want);
    prev = el;
  }
  for (const el of have.values()) el.remove();
}

function tabs() {
  if (S.phase === 'lobby' || S.phase === 'draft') return [];
  const t = [['camp', 'Camp'], ['tribe', 'Tribe'], ['league', 'League'], ['episodes', 'Episodes'], ['rules', 'Rules']];
  if (S.me.commish) t.push(['commish', 'Commish']);
  return t;
}

function draw() {
  if (!S) return;
  const list = tabs();
  if (list.length && !list.some(t => t[0] === ui.tab)) ui.tab = 'camp';
  const bar = `<div class="wrap bar__in">
    <a class="logo" href="../" aria-label="Snuffed home"><span class="mark" aria-hidden="true">${flame()}</span><span class="logo__name">${esc(S.name)}</span></a>
    <nav class="toptabs" aria-label="League sections">${list.map(([k, n]) => `<button type="button" class="toptab" data-act="tab" data-tab="${k}"${ui.tab === k ? ' aria-current="page"' : ''}>${n}</button>`).join('')}</nav>
    <div class="bar__me">${S.phase !== 'lobby' && S.phase !== 'draft' ? `<span class="stat" title="Your points and place"><b>${total(S.me.id)}</b> pts · ${ordinal(rankOf(S.me.id))}</span>` : ''}
      <button type="button" class="btn btn--quiet" data-act="signout">Sign out</button></div></div>`;
  const b = $('#bar'); if (b.__html !== bar) { b.innerHTML = bar; b.__html = bar; }
  const tb = list.map(([k, n]) => `<button type="button" class="tabbtn" data-act="tab" data-tab="${k}"${ui.tab === k ? ' aria-current="page"' : ''}>${icon(k)}<span>${n}</span></button>`).join('');
  const t = $('#tabbar'); if (t.__html !== tb) { t.innerHTML = tb; t.__html = tb; }
  t.hidden = !list.length;
  document.body.dataset.phase = S.phase;
  document.title = `${S.name}: Snuffed`;
  const main = $('#main');
  if (!$('#col-top')) main.innerHTML = '<div id="col-top"></div><div class="cols"><div id="col-main"></div><div id="col-side"></div></div>';
  const view = (S.phase === 'lobby' ? lobbyView() : S.phase === 'draft' ? draftView() : VIEWS[ui.tab]()).filter(Boolean);
  main.dataset.view = S.phase === 'lobby' || S.phase === 'draft' ? S.phase : ui.tab;
  // a section's 4th entry says where it sits: 'top' (full width), 'side' (the right column on a wide screen), or the main column
  for (const col of ['top', 'main', 'side']) sections($('#col-' + col), view.filter(v => (v[3] || 'main') === col));
  main.classList.toggle('has-side', view.some(v => v[3] === 'side'));
  if (typeof councilCheck === 'function') councilCheck();   // a newly revealed episode opens tribal council
}

// ---------- lobby ----------

function inviteLink() { return new URL(`../?league=${S.code}`, location.href).href; }

function lobbyView() {
  const s = S.settings, n = S.players.length, boss = S.me.commish;
  const slots = n * s.rosterSize, k = s.copiesInUse;
  const opt = (v, cur, label) => `<option value="${v}"${v === cur ? ' selected' : ''}>${label}</option>`;
  const who = S.players.map(p => `<li class="row"><span class="who"><b>${esc(p.name)}</b><span class="meta">${p.commish ? 'Commissioner' : 'Player'}${isMe(p.id) ? ' · you' : ''}</span></span>
    ${boss && !isMe(p.id) ? `<button type="button" class="btn btn--quiet" data-act="kick" data-pid="${p.id}">Remove</button>` : ''}</li>`).join('');
  const fit = slots > k * S.cast.length ? `<p class="note note--warn">${plural(n, 'team')} of ${s.rosterSize} need ${slots} castaways and there are ${k * S.cast.length} to go round. Raise the sharing or shrink the rosters.</p>`
    : `<p class="note">${plural(n, 'team')} of ${s.rosterSize} draft ${slots} of ${S.cast.length} castaways${k > 1 ? `, each on up to ${k} teams` : ''}. ${k * S.cast.length - slots} stay free agents.</p>`;
  const settings = boss ? `<h2>League settings</h2>
    <div class="form">
      <label class="field"><span>Roster size</span><select data-set="rosterSize">${[2, 3, 4, 5, 6].map(v => opt(v, s.rosterSize, `${v} castaways, ${Math.max(1, v - 1)} start`)).join('')}</select></label>
      <label class="field"><span>Sharing a castaway</span><select data-set="copies">${opt(0, s.copies, `Automatic (now ${k === 1 ? 'no sharing' : `up to ${k} teams`})`)}${[1, 2, 3, 4].map(v => opt(v, s.copies, v === 1 ? 'Never: one team each' : `Up to ${v} teams`)).join('')}</select></label>
      <label class="field"><span>Draft pick clock</span><select data-set="draftSecs">${[[30, '30 seconds'], [60, '60 seconds'], [90, '90 seconds'], [120, '2 minutes'], [0, 'No clock']].map(([v, l]) => opt(v, s.draftSecs, l)).join('')}</select></label>
      <label class="field"><span>Scoring balance</span><select data-set="balance">${opt('balanced', s.balance, 'Balanced')}${opt('vote', s.balance, 'Vote-heavy: weekly calls count double')}${opt('draft', s.balance, 'Draft-heavy: castaway points count double')}</select></label>
    </div>${fit}
    <div class="btn-row"><button type="button" class="btn btn--primary" data-act="draft.start"${n < 2 ? ' disabled' : ''}>Start the draft</button></div>
    ${n < 2 ? '<p class="note">A league needs 2 players or more. Send the invite link first.</p>' : '<p class="note">Everyone should be on this page when you start: picks are live and the order is drawn at random.</p>'}`
    : `<h2>Waiting for the draft</h2><p class="lead">${esc(P(S.players.find(p => p.commish).id))} starts the draft once everyone has joined. Keep this page open: it changes by itself.</p>${fit}`;
  const byTribe = {};
  for (const c of S.cast) (byTribe[c.tribe] = byTribe[c.tribe] || []).push(c);
  const cast = Object.entries(byTribe).map(([t, cs]) => `<div class="tribe"><h3><span class="dot" style="--tc:${esc(tribeColor(t))}"></span>${esc(t)}</h3><ul class="chips">${cs.map(c => `<li class="chip">${avatar(c.id, 'sm')}${esc(c.name)}</li>`).join('')}</ul></div>`).join('');
  return [
    ['head', 'sec sec--head', `<p class="eyebrow">${esc(S.season.name)} · before the draft</p><h1>${esc(S.name)}</h1><p class="lead">${S.cast.length} castaways. ${plural(n, 'player')} so far. One of you outlasts the rest.</p>
      <div class="invite"><div><span class="label">League code</span><span class="code">${esc(S.code)}</span></div>
      <button type="button" class="btn btn--secondary" data-act="copy">Copy invite link</button></div>`],
    ['players', 'sec', `<h2>${plural(n, 'player')} in</h2><ul class="rows">${who}</ul>`],
    ['settings', 'sec', settings],
    ['cast', 'sec', `<h2>The cast</h2>${cast}`],
  ];
}

// ---------- draft room ----------

let clockTimer = null;
function tickClock() {
  const el = $('#clock');
  if (!el || !S || !S.draft || !S.draft.endsAt) return;
  const left = Math.max(0, Math.ceil((S.draft.endsAt - (Date.now() + clockSkew)) / 1000));
  el.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  el.classList.toggle('is-low', left <= 10);
  if (left === 0) poll(true);
}

function draftView() {
  const D = S.draft, turn = D.turn, mine = turn && isMe(turn.pid), n = D.order.length;
  const rounds = D.total / n;
  if (ui.draftSel && !(D.available || []).includes(ui.draftSel)) ui.draftSel = null;
  clearInterval(clockTimer); clockTimer = setInterval(tickClock, 250);
  const head = `<p class="eyebrow">Round ${turn.round} of ${rounds} · pick ${turn.pick} of ${D.total}</p>
    <div class="onclock${mine ? ' is-mine' : ''}"><h1>${mine ? 'You\u2019re on the clock' : `${esc(P(turn.pid))} is on the clock`}</h1>
    ${D.endsAt ? `<span class="clock" id="clock" aria-label="Time left">0:00</span>` : ''}</div>
    <p class="lead">${mine ? 'Choose a castaway below, then confirm.' : 'Picks appear here as they happen.'}${D.copies > 1 ? ` Each castaway can be on up to ${D.copies} teams.` : ''}</p>`;
  const taken = cid => D.picks.filter(p => p.cast === cid).length;
  const pool = S.cast.map(c => {
    const ok = (D.available || []).includes(c.id), left = D.copies - taken(c.id), own = D.picks.some(p => p.cast === c.id && isMe(p.pid));
    return `<li><button type="button" class="pickcard${ui.draftSel === c.id ? ' is-sel' : ''}" data-act="draft.sel" data-cast="${c.id}"${ok && mine ? '' : ' disabled'} aria-pressed="${ui.draftSel === c.id}">
      ${castLabel(c.id)}${own || left <= 0 || D.copies > 1 ? `<span class="tag">${own ? 'Yours' : left <= 0 ? 'Gone' : `${left} left`}</span>` : ''}</button></li>`;
  }).join('');
  const cell = (r, i) => {
    const idx = r * n + (r % 2 ? n - 1 - i : i), p = D.picks[idx];
    const now = idx === D.picks.length;
    return `<td class="${now ? 'is-now' : ''}">${p ? `${avatar(p.cast, 'sm')}<span>${esc(C(p.cast).name)}</span>` : now ? '<span class="meta">on the clock</span>' : ''}</td>`;
  };
  const board = `<div class="scroll"><table class="board"><thead><tr><th scope="col"><span class="sr">Round</span></th>${D.order.map(pid => `<th scope="col"${isMe(pid) ? ' class="is-me"' : ''}>${esc(P(pid))}</th>`).join('')}</tr></thead>
    <tbody>${Array.from({ length: rounds }, (_, r) => `<tr><th scope="row">${r + 1}</th>${D.order.map((_, i) => cell(r, i)).join('')}</tr>`).join('')}</tbody></table></div>`;
  const confirm = mine ? `<div class="confirm"><span>${ui.draftSel ? `Draft <b>${esc(C(ui.draftSel).name)}</b>?` : 'Choose a castaway'}</span>
    <button type="button" class="btn btn--primary" data-act="draft.pick"${ui.draftSel ? '' : ' disabled'}>Confirm the pick</button></div>` : '';
  return [
    ['head', 'sec sec--head', head],
    ['pool', 'sec', `<h2>Castaways</h2><ul class="pickgrid">${pool}</ul>${confirm}`],
    ['board', 'sec', `<h2>Draft board</h2>${board}`],
  ];
}

// ---------- events ----------

const HANDLERS = {
  tab(el) { ui.tab = el.dataset.tab; ui.confirm = null; draw(); window.scrollTo(0, 0); },
  signout() { signOut(false); },
  async copy() {
    try { await navigator.clipboard.writeText(inviteLink()); toast('Invite link copied'); }
    catch { toast(inviteLink()); }
  },
  kick(el) { act({ type: 'kick', pid: el.dataset.pid }); },
  'draft.start'() { act({ type: 'draft.start' }); },
  'draft.sel'(el) { ui.draftSel = ui.draftSel === el.dataset.cast ? null : el.dataset.cast; draw(); },
  'draft.pick'() { if (ui.draftSel) { const cast = ui.draftSel; ui.draftSel = null; act({ type: 'draft.pick', cast }); } },
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled || ['SELECT', 'INPUT', 'FORM'].includes(el.tagName)) return;
  const fn = HANDLERS[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el, e); }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.set) {
    const v = el.dataset.set === 'balance' ? el.value : Number(el.value);
    act({ type: 'settings', [el.dataset.set]: v });
  } else if (el.dataset.act && HANDLERS[el.dataset.act]) HANDLERS[el.dataset.act](el, e);
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.bind) ui[el.dataset.bind] = el.value;
  if (el.dataset.input && HANDLERS[el.dataset.input]) HANDLERS[el.dataset.input](el, e);
});
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-act]');
  if (f && HANDLERS[f.dataset.act]) { e.preventDefault(); HANDLERS[f.dataset.act](f, e); }
});

if (session) poll(true);
