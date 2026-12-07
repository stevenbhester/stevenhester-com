// Robggle client. One file drives three pages: /robggle/ (home), /robggle/game/ (screen), /robggle/join/ (controller).
import { Conn, fnv, fetchLobbies, lobbyOpen, haptic, native, IN_APP, SERVER, BUILD, APP_BUILD, PID, fetchLatest, prefs, setPref, CAN_BUZZ } from './net.js?v=59955ed-1796608295';
import { makeBoard, tileText } from './board.js?v=59955ed-1796608295';
import { sfx, unlock, audioReady, resetAudio } from './sfx.js?v=59955ed-1796608295';
import { runReveal, chipHTML, confetti } from './reveal.js?v=59955ed-1796608295';
import { Chaos, INFO, bananaSVG, setBananaFill } from './chaos.js?v=59955ed-1796608295';
import { icon } from './icons.js?v=59955ed-1796608295';
import { startMusic, stopMusic, preloadMusic, startLobbyMusic, startResultsMusic, musicPlaying, setMusicVolume, resetMusic } from './music.js?v=59955ed-1796608295';

const MODE = document.body.dataset.mode; // home | screen | join
const $root = document.getElementById('root');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const params = new URLSearchParams(location.search);
const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
if (IN_APP) document.body.classList.add('app');

const LOGO = `<div class="logo">${'ROBGGLE'.split('').map((c, i) => `<span class="${i === 3 || i === 4 ? 'hot' : ''}" style="--i:${i};--r:${[-6, 4, -3, 5, -4, 3, -5][i]}deg">${c}</span>`).join('')}</div>`;
const SIZE_OPTS = [[4, '4×4'], [5, '5×5'], [6, '6×6']];
const MIN_OPTS = [[3, '3'], [4, '4'], [5, '5'], [6, '6']];
const TIME_OPTS = [[60, '1:00'], [90, '1:30'], [120, '2:00'], [180, '3:00'], [240, '4:00'], [300, '5:00']];
const PEN_OPTS = [[30, '30s'], [45, '45s'], [60, '1:00'], [90, '1:30']];
const DRY_OPTS = [[10, '10s'], [15, '15s'], [20, '20s'], [30, '30s']];
const MODES = [
  { key: 'versus', title: 'Versus', desc: 'Everyone for themselves. Most points wins.', icon: 'crown' },
  { key: 'coop', title: 'Pass the Pen', desc: 'One person writes, everyone calls out words. Find as many as you can together.', icon: 'pencil' },
];
const isCoop = () => S.st && S.st.settings.mode === 'coop';
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.max(0, s % 60)).padStart(2, '0')}`;

function joinURL(code) {
  const local = /^(localhost|127\.|\d+\.\d+\.\d+\.\d+)/.test(location.hostname);
  const base = local ? `${location.origin}` : 'https://www.stevenhester.com';
  return `${base}/robggle/join/?c=${code}`;
}

function toast(msg, ms = 2200) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

// ---------------- shared game state ----------------
const S = {
  conn: null,
  you: null,        // {id, token, role}
  code: null,
  st: null,         // last lobby state
  round: null,      // current round message
  mine: new Set(),
  ally: new Map(),  // word -> {by, path}
  score: 0,
  reveal: null,
  view: null,
  play: null,       // play view handles
  wantRole: MODE === 'screen' ? 'screen' : 'player',
  past: null,           // people you've played with before: { ready, list } from the server
  pastOff: new Set(),   // the ones you've unticked for a "game on!" notification
  inviteNote: '',
};
const member = id => S.st && S.st.members.find(m => m.id === id);
const isHost = () => S.st && S.you && S.st.hostId === S.you.id;
const players = () => (S.st ? S.st.members.filter(m => m.role === 'player') : []);

function connect(hello) {
  if (!S.conn) S.conn = new Conn(onMsg, onStatus);
  // A new player arrives with the icon they picked last time (a rejoin by token keeps what the lobby has).
  if (MODE !== 'screen' && !hello.token && store.get('rb:emoji')) hello = { ...hello, emoji: store.get('rb:emoji') };
  S.conn.hello = hello;
  S.conn.open();
  if (S.conn.ws && S.conn.ws.readyState === 1) S.conn.ws.send(JSON.stringify({ ...hello, build: BUILD, app: APP_BUILD, pid: PID }));
}

// ---------------- builds ----------------
// Everyone in a lobby plays the same build. A page that's behind (what's published, or anyone else in the
// lobby) reloads itself when nothing is happening: in the lobby, or once its end-of-round show is over.
// The reload lands back in the same lobby. The iPhone app's own shell only changes with a TestFlight build,
// so an old app gets an "Update in TestFlight" button instead.
const TESTFLIGHT = 'itms-beta://';
S.latest = null;
function newestBuild() {
  const others = S.st ? S.st.members.filter(m => m.connected && !m.bot).map(m => m.build || 0) : [];
  return Math.max(BUILD, (S.latest && S.latest.build) || 0, ...others);
}
const appBehind = () => APP_BUILD != null && S.latest && APP_BUILD < (S.latest.minApp || 1);
let latestAt = 0;
async function refreshLatest(force) {
  if (!BUILD || (!force && Date.now() - latestAt < 60000)) return;
  latestAt = Date.now();
  const v = await fetchLatest();
  if (v && v.build) { S.latest = v; checkBuild(); appPopup(); }
}
// An old iPhone app gets one pop-up per launch saying a new one is ready (version.json's "minApp" is the
// oldest build that's still fine, "appNote" says what the new one adds). It only shows on the home screen
// or in the lobby, never over a round, and the yellow button stays on those screens afterwards.
function appPopup() {
  if (!appBehind() || MODE === 'screen' || (S.view !== 'home' && S.view !== 'lobby')) return;
  // The studio card plays first when the app opens: wait for it to finish.
  if (document.querySelector('.studio-card')) { setTimeout(appPopup, 600); return; }
  try { if (sessionStorage.getItem('rb:appPopup') === '1') return; sessionStorage.setItem('rb:appPopup', '1'); } catch {}
  if (document.querySelector('.app-popup')) return;
  const el = document.createElement('div');
  el.className = 'app-popup';
  el.innerHTML = `<div class="app-popup-card pop-in">
    <div class="app-popup-ic">${icon('refresh')}</div>
    <h3>A new Robggle app is ready</h3>
    <p>${esc(S.latest.appNote || 'Update to get the newest features and fixes.')}</p>
    <a class="btn wide with-ic app-update" href="${TESTFLIGHT}">${icon('refresh')}Update in TestFlight</a>
    <button class="link-btn" data-later>Later</button>
  </div>`;
  document.body.appendChild(el);
  const close = () => el.remove();
  el.querySelector('[data-later]').onclick = close;
  el.querySelector('.app-update').addEventListener('click', () => setTimeout(close, 300));
  el.onclick = e => { if (e.target === el) close(); };
  haptic('tick');
}
function checkBuild() {
  if (!BUILD) return;
  const want = newestBuild();
  if (want <= BUILD) return;
  const phase = S.st ? S.st.phase : null;
  const finished = phase === 'results' && (!S.reveal || S.reveal.done());
  if (S.st && phase !== 'lobby' && !finished) return; // never mid-round or mid-show
  let tried = null;
  try { tried = JSON.parse(sessionStorage.getItem('rb:update')); } catch {}
  const n = tried && tried.build === want && Date.now() - tried.at < 300000 ? tried.n : 0;
  if (n >= 2) { // reloaded twice and still old (a stubborn cache): stop holding the lobby up
    if (!S.updateStuck && S.conn) { S.updateStuck = true; S.conn.send({ t: 'buildStuck' }); }
    return;
  }
  try {
    sessionStorage.setItem('rb:update', JSON.stringify({ build: want, n: n + 1, at: Date.now() }));
    if (phase === 'results') sessionStorage.setItem('rb:skipShow', String(S.st.roundNo || 0));
  } catch {}
  toast(`Updating to build ${want}…`, 3000);
  const q = new URLSearchParams(location.search);
  q.set('b', want);
  setTimeout(() => location.replace(`${location.pathname}?${q}`), 700);
}
setInterval(checkBuild, 3000);
const buildLine = () => `<div class="build-line">Build ${BUILD || 'dev'}${APP_BUILD != null ? ` · app ${APP_BUILD}` : ''}</div>`;
const appUpdateHTML = () => (appBehind() ? `<a class="btn wide with-ic app-update" href="${TESTFLIGHT}">${icon('refresh')}New app ready: update in TestFlight</a>` : '');
// Tags for people in the lobby who aren't on the newest build yet.
function buildTag(p) {
  if (p.bot) return '';
  const newest = newestBuild();
  if (newest && (p.build || 0) < newest) return `<span class="tag old">${(p.build || 0) ? 'updating…' : 'old version'}</span>`;
  const apps = S.st.members.filter(m => m.app != null && !m.bot).map(m => m.app);
  if (p.app != null && p.app < Math.max(p.app, (S.latest && S.latest.minApp) || 1, ...apps)) return '<span class="tag old">old app</span>';
  return '';
}

let statusTimer;
function onStatus(s) {
  clearTimeout(statusTimer);
  const bar = document.getElementById('netbar');
  if (s === 'open') { bar && bar.remove(); return; }
  if (!S.code) return;
  statusTimer = setTimeout(() => {
    if (document.getElementById('netbar')) return;
    const b = document.createElement('div');
    b.id = 'netbar'; b.className = 'toast'; b.textContent = 'Reconnecting…';
    document.body.appendChild(b);
  }, 1200);
}

function onMsg(m) {
  switch (m.t) {
    case 'joined': {
      const firstJoin = !S.you || S.code !== m.code;
      S.you = m.you; S.code = m.code;
      S.conn.hello = { t: 'join', code: m.code, token: m.you.token };
      store.set(MODE === 'screen' ? 'rb:screen' : 'rb:last', { code: m.code, token: m.you.token, at: Date.now() });
      if (MODE === 'join' && params.get('c') !== m.code) history.replaceState(null, '', `?c=${m.code}${IN_APP ? '&app=1' : ''}`);
      if (firstJoin) sfx.join();
      S.audioSent = undefined; reportAudio();
      native({ inLobby: m.code });
      if (MODE !== 'screen') {
        // The app asks to send notifications the first time you join a game (iOS shows that once).
        if (firstJoin) { S.past = null; S.pastOff = new Set(); S.inviteNote = ''; S.inviteOpen = false; native({ push: 'ask' }); }
        sendDevice();
        S.conn.send({ t: 'past' });
      }
      break;
    }
    case 'state': {
      const prev = S.st;
      S.st = m;
      if (prev && MODE === 'screen') {
        const before = new Set(prev.members.map(x => x.id));
        if (m.members.some(x => !before.has(x.id) && x.role === 'player')) sfx.join();
      }
      if (MODE === 'screen') setMusicVolume((m.tvMusic ?? 100) / 100);
      if (m.phase === 'lobby') { closeReveal(); closeVote(); renderLobby(); }
      else if (S.view === 'play') updatePlaySide();
      if (S.reveal) S.reveal.refreshActions();
      syncMusic();
      refreshSettings();
      checkBuild();
      if (m.phase === 'lobby') refreshLatest();
      break;
    }
    case 'round': startRound(m); break;
    case 'counts': if (S.st) { S.st.counts = m.counts; if (m.banana) S.bananaCounts = m.banana; updatePlaySide(true); } break;
    case 'wordResult': wordResult(m); break;
    case 'ally': allyWord(m); break;
    case 'tip': S.chaos && S.chaos.tip(m); break;
    case 'launch': S.chaos && S.chaos.launch(m); break;
    case 'point': showPoint(m); break;
    case 'wordle': S.chaos && S.chaos.wordleMark(m); break;
    case 'wordleWin': case 'wordleEnd': S.chaos && S.chaos.wordleOver(m); screenWordle(m); wordleParty(m); break;
    case 'naughty': screenNaughty(m); break;
    case 'bridge': screenBridge(m); break;
    case 'challengeAck': challengeAck(m); break;
    case 'marathon': S.chaos && S.chaos.marathonLead(m); screenMarathon(m); break;
    case 'marathonEnd': S.chaos && S.chaos.marathonOver(m); screenMarathon(m, true); break;
    case 'tvMusic': if (S.st) S.st.tvMusic = m.v; if (MODE === 'screen') setMusicVolume(m.v / 100); refreshSettings(); break;
    case 'fixMusic': if (MODE === 'screen') fixMusic(false); break;
    case 'bananaWin': {
      if (m.first) S.bananaSplit = [m.id];
      S.chaos && S.chaos.bananaWin(m);
      const p = member(m.id);
      if (m.first && S.you && m.id !== S.you.id && MODE !== 'screen') toast(`${p ? p.name : 'Someone'} filled Nana's banana first!`);
      if (MODE === 'screen') { if (m.first) { sfx.solo(); } updatePlaySide(); }
      break;
    }
    case 'bananaEnd':
      S.bananaCounts = m.counts || S.bananaCounts;
      if (MODE === 'screen') updatePlaySide();
      break;
    case 'pen': penUpdate(m); break;
    case 'coopWord': coopWord(m); break;
    case 'coopEnd': if (S.round && S.round.mode === 'coop' && !S.ended) { S.coopEndReason = m.reason; endLocal(); } break;
    case 'vote': showVote(m); break;
    case 'voteTally': voteTally(m); break;
    case 'voteResult': voteResult(m); break;
    case 'revealCtl': S.reveal && S.reveal.control(m); break;
    case 'banter': S.reveal && S.reveal.banter(m); break;
    case 'results': showResults(m); break;
    case 'past': S.past = m; if (S.view === 'lobby' && MODE !== 'screen') renderLobby(); break;
    case 'invited':
      S.inviteNote = m.sent ? `Sent to ${m.sent} ${m.sent === 1 ? 'person' : 'people'}${m.failed ? ` (${m.failed} didn't go through)` : ''}` : "That didn't go through. Try again in a bit.";
      S.inviting = false;
      if (m.sent) S.inviteOpen = false; // told them: fold the list away again
      if (m.sent) { sfx.like(); haptic('success'); }
      if (S.view === 'lobby' && MODE !== 'screen') renderLobby();
      break;
    case 'kicked': leftGame(`${m.by || 'The host'} removed you from the game`); break;
    case 'error':
      if (m.code === 'kicked') { leftGame(m.msg); break; }
      if (m.code === 'nolobby') {
        if (MODE === 'screen') { store.del('rb:screen'); S.conn.hello = null; connect({ t: 'create', role: 'screen' }); return; }
        store.del('rb:last');
        S.code = null; S.conn.hello = null;
        toast(m.msg);
        renderHome();
      } else toast(m.msg);
      break;
  }
}

// ---------------- HOME (/robggle/) ----------------
function renderLanding() {
  $root.innerHTML = `<div class="wrap stack center landing">
    ${LOGO}
    <p class="tagline">A word hunt for the whole family, wherever they are.</p>
    <a class="big-choice" href="game/"><span class="choice-ic">${icon('tv')}</span><span><b>Show the game on this screen</b><small>The board, the timer and everyone's scores</small></span></a>
    <a class="big-choice alt" href="join/"><span class="choice-ic">${icon('phone')}</span><span><b>Play on this device</b><small>Trace words on your phone</small></span></a>
  </div>`;
}

// ---------------- JOIN home (no lobby yet) ----------------
let lobbyPoll;
function renderHome() {
  S.view = 'home';
  lobbyMusic();
  closeReveal();
  const name = store.get('rb:name', '');
  const last = store.get('rb:last');
  const recent = last && Date.now() - last.at < 3 * 3600e3 ? last : null;
  $root.innerHTML = `<div class="wrap stack roomy">
    <div class="center hero">${LOGO}</div>
    <section class="panel">
      <div class="panel-head">${icon('pencil')}<h3>Your name</h3>${gearHTML()}</div>
      <input id="name" class="field" maxlength="14" placeholder="What should we call you?" value="${esc(name)}" autocomplete="nickname">
    </section>
    ${recent ? `<button class="btn mint wide with-ic" id="rejoin" hidden>${icon('refresh')}Rejoin game ${esc(recent.code)}</button>` : ''}
    <section class="panel">
      <div class="panel-head">${icon('key')}<h3>Have a code?</h3></div>
      <div class="row"><input id="code" class="field code-field grow" maxlength="4" placeholder="ABCD" autocapitalize="characters" autocomplete="off"><button class="btn" id="go">Join</button></div>
    </section>
    <section class="panel">
      <div class="panel-head">${icon('list')}<h3>Open games</h3><button class="icon-btn" id="refresh" aria-label="Refresh">${icon('refresh')}</button></div>
      <div id="lobbies" class="stack"><div class="empty-note">Looking for games…</div></div>
    </section>
    <button class="btn ghost wide with-ic" id="create">${icon('plus')}Start a game (no screen needed)</button>
    ${appUpdateHTML()}
    ${buildLine()}
  </div>`;
  wireGear($root);
  const nameEl = $root.querySelector('#name');
  const getName = () => {
    const n = nameEl.value.trim();
    if (!n) { nameEl.focus(); toast('Pick a name first'); return null; }
    store.set('rb:name', n);
    return n;
  };
  nameEl.addEventListener('change', () => store.set('rb:name', nameEl.value.trim()));
  const codeEl = $root.querySelector('#code');
  codeEl.addEventListener('input', () => { codeEl.value = codeEl.value.toUpperCase().replace(/[^A-Z]/g, ''); });
  const join = code => { const n = getName(); if (!n) return; unlock(); connect({ t: 'join', code, role: 'player', name: n }); };
  $root.querySelector('#go').onclick = () => { if (codeEl.value.length === 4) join(codeEl.value); else toast('Codes are 4 letters'); };
  codeEl.addEventListener('keydown', e => { if (e.key === 'Enter') $root.querySelector('#go').click(); });
  $root.querySelector('#create').onclick = () => { const n = getName(); if (!n) return; unlock(); connect({ t: 'create', role: 'player', name: n }); };
  const rj = $root.querySelector('#rejoin');
  if (rj) rj.onclick = () => { unlock(); connect({ t: 'join', code: recent.code, token: recent.token, name: nameEl.value.trim() }); };
  // "Rejoin" only shows while that game still exists; once it's gone the phone forgets it.
  const checkRejoin = async () => {
    if (!rj || !rj.isConnected) return;
    const open = await lobbyOpen(recent.code);
    if (!rj.isConnected) return;
    if (open === false) { const l = store.get('rb:last'); if (l && l.code === recent.code) store.del('rb:last'); rj.remove(); }
    else rj.hidden = false; // (shown too when the server can't be asked, as before)
  };
  const list = $root.querySelector('#lobbies');
  const load = async () => {
    if (S.view !== 'home') return clearInterval(lobbyPoll);
    checkRejoin();
    try {
      const ls = await fetchLobbies();
      list.innerHTML = ls.length ? '' : `<div class="empty-note">${icon('sparkle')}No open games right now. Start one!</div>`;
      for (const l of ls) {
        const b = document.createElement('button');
        b.className = 'lobby-item';
        const playing = l.phase !== 'lobby';
        b.innerHTML = `<span class="lobby-code">${esc(l.code)}</span><span class="grow"><b>${l.screen && l.host === 'Screen' ? 'Game on a screen' : `${esc(l.host)}'s game`}</b><span class="lobby-meta">${icon('users', 'sm')}${l.players} · ${icon('grid', 'sm')}${l.settings.size}×${l.settings.size}${l.screen ? ` · ${icon('tv', 'sm')}` : ''}</span></span><span class="status-dot ${playing ? 'busy' : ''}">${playing ? 'Playing' : 'Open'}</span>`;
        b.onclick = () => join(l.code);
        list.appendChild(b);
      }
    } catch { list.innerHTML = `<div class="empty-note">Can't reach the game server.</div>`; }
  };
  $root.querySelector('#refresh').onclick = load;
  load();
  clearInterval(lobbyPoll);
  lobbyPoll = setInterval(load, 4000);
}

// ---------------- LOBBY ----------------
const CHAOS_LIST = ['sam', 'sleepover', 'robbert', 'set', 'leak', 'banana', 'monster', 'swap', 'climb', 'launch', 'wordle', 'marathon'];
// These lean on each player's own words, so they sit out Pass the Pen.
const COOP_SKIP = ['leak', 'climb', 'launch', 'marathon'];
// How much Family Chaos a game gets, from one event to nearly wall to wall. 4 is how it always was.
const CHAOS_LEVELS = { 1: 'Just one', 2: 'A little', 3: 'Some', 4: 'Lots', 5: 'Tons of chaos' };
const chaosLevel = s => (CHAOS_LEVELS[s.chaosLevel] ? +s.chaosLevel : 4);
const BOT_LEVELS = [
  { key: 'tara', name: 'Tara', label: 'Very easy', pips: 1, color: '#3ee0b0' },
  { key: 'max', name: 'Max', label: 'Easy', pips: 2, color: '#5ab0ff' },
  { key: 'maya', name: 'Maya', label: 'Medium', pips: 3, color: '#ffd23f' },
  { key: 'valentina', name: 'Valentina', label: 'Hard', pips: 4, color: '#ff5c8a' },
];
const botLevel = key => BOT_LEVELS.find(b => b.key === key);
const pipsHTML = n => `<span class="pips">${[1, 2, 3, 4].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;

function botsHTML() {
  if (!isHost()) return '';
  if (isCoop()) return players().some(p => p.bot) ? `<div class="hint-line center">${icon('bot', 'sm')} Bots sit out Pass the Pen.</div>` : '';
  const count = players().filter(p => p.bot).length;
  return `<section class="panel">
    <div class="panel-head">${icon('bot')}<h3>Computer players</h3>${count ? `<span class="count-pill">${count}</span>` : ''}</div>
    <div class="hint-line">Add a bot to practice or fill out the table. Tap again for another.</div>
    <div class="bot-grid">${BOT_LEVELS.map(b => `<button class="bot-pick" data-bot="${b.key}" style="--c:${b.color}">
      <span class="bot-face">${icon('bot')}</span><b>${b.name}</b><small>${b.label}</small>${pipsHTML(b.pips)}<span class="bot-add">${icon('plus', 'sm')}</span></button>`).join('')}</div>
  </section>`;
}
function wireBots(scope) {
  scope.querySelectorAll('[data-bot]').forEach(b => { b.onclick = () => { S.conn.send({ t: 'addBot', level: b.dataset.bot }); haptic('tick'); sfx.join(); }; });
  scope.querySelectorAll('[data-unbot]').forEach(b => { b.onclick = e => { e.stopPropagation(); S.conn.send({ t: 'removeBot', id: b.dataset.unbot }); haptic('tick'); }; });
  // The host can remove a player (they're kept out of this game after that).
  scope.querySelectorAll('[data-kick]').forEach(b => {
    b.onclick = e => {
      e.stopPropagation();
      if (!confirm(`Remove ${b.dataset.name} from this game?`)) return;
      S.conn.send({ t: 'kick', id: b.dataset.kick });
      haptic('warning');
    };
  });
}

// ---------------- PLAYER ICONS ----------------
// A deliberately odd bunch: monsters, sea creatures, snacks and things that have no business being an icon.
// All plain single emoji from Emoji 14 (2021) or older, so every phone and TV in the family can draw them.
const EMOJI = [
  '🗿', '🧌', '👽', '👾', '🤖', '👻', '💀', '🤡', '👹', '👺', '🧟', '🧛',
  '🧙', '🧜', '🧞', '🦄', '🐲', '🦖', '🦕', '🫠', '🥸', '🤠', '🥴', '🤪',
  '🤯', '🥶', '😈', '🤓', '😼', '🙈', '🦑', '🐙', '🦞', '🦀', '🐡', '🦈',
  '🐊', '🦥', '🦦', '🦔', '🦩', '🦚', '🦜', '🦤', '🦭', '🦫', '🐌', '🪲',
  '🦋', '🐝', '🦇', '🐸', '🐧', '🦉', '🐓', '🦙', '🪩', '🧿', '🔮', '🪄',
  '🪅', '🪆', '🛸', '🚀', '🪐', '🌋', '🌈', '🍄', '🌵', '🌻', '🪷', '🧨',
  '🎃', '🪗', '🪕', '🎷', '🥁', '🛼', '🧲', '🦷', '🧠', '👀', '🦴', '🧦',
  '🩴', '🧀', '🥑', '🌮', '🍕', '🌭', '🥨', '🧇', '🥞', '🍩', '🧁', '🍣',
  '🥟', '🧋', '🫖', '🧃', '🥥', '🍍', '🫑', '🥦', '🧄', '🧅', '🥒', '🍌',
];
function openEmojiPicker(me) {
  document.querySelector('.emoji-sheet')?.remove();
  const sheet = document.createElement('div');
  sheet.className = 'emoji-sheet';
  const cur = me.emoji || '';
  const letter = esc((me.name || '?').trim().charAt(0).toUpperCase() || '?');
  sheet.innerHTML = `<div class="emoji-card pop-in" style="--c:${me.color}">
    <div class="panel-head">${icon('sparkle')}<h3>Pick your icon</h3><span class="grow"></span><button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></div>
    <div class="emoji-grid">
      <button class="emoji-opt letter ${cur ? '' : 'on'}" data-e="">${letter}</button>
      ${EMOJI.map(e => `<button class="emoji-opt ${e === cur ? 'on' : ''}" data-e="${e}">${e}</button>`).join('')}
    </div></div>`;
  document.body.appendChild(sheet);
  const close = () => sheet.remove();
  sheet.onclick = e => { if (e.target === sheet) close(); };
  sheet.querySelector('[data-close]').onclick = close;
  sheet.querySelectorAll('[data-e]').forEach(b => {
    b.onclick = () => {
      const e = b.dataset.e || null;
      if (e) store.set('rb:emoji', e); else store.del('rb:emoji');
      S.conn.send({ t: 'emoji', e });
      haptic('tick'); sfx.pop();
      close();
    };
  });
}

// A handicap as people read it: 12 means points added, −12 means points taken off.
const hcpText = v => (v < 0 ? `−${Math.abs(v)}` : `${v}`);

// Out of the game (removed by the host, or the lobby wouldn't take us back): tidy up and go home.
function leftGame(msg) {
  store.del('rb:last');
  S.code = null; S.you = null; S.st = null; S.round = null;
  if (S.conn) S.conn.hello = null;
  closeVote();
  closeReveal();
  S.chaos && S.chaos.destroy();
  cancelAnimationFrame(clockRAF);
  clearTimeout(S.musicTimer);
  document.querySelectorAll('.countdown, .chaos-tut, .chaos-banner').forEach(x => x.remove());
  if (S.play) { S.play.board.destroy(); S.play = null; }
  native({ inLobby: null });
  history.replaceState(null, '', IN_APP ? '?app=1' : location.pathname);
  renderHome();
  toast(msg, 4000);
}

// ---------------- "GAME ON!" INVITES ----------------
// The iPhone app (build 4 and up) hands over this phone's push address; the server keeps it against this
// device's id, so people you've played with can tell you a game is on.
let pushInfo = null;
S.pushState = null; // 'on' | 'off' (turned down in Settings) | 'ask' (not asked yet) | null (browser, or an older app)
window.addEventListener('robggle:push', e => {
  const d = e.detail || {};
  S.pushState = d.state || null;
  if (d.token) { pushInfo = { token: String(d.token), env: d.env === 'sandbox' ? 'sandbox' : 'production' }; sendDevice(); }
});
function sendDevice() { if (pushInfo && S.conn && S.you && MODE !== 'screen') S.conn.send({ t: 'device', ...pushInfo }); }
native({ push: 'status' });

// People you've played with before who aren't here: one quiet line under the player list that opens a
// tick-list. Everyone starts ticked; tap a name to leave them out.
const pastKey = x => `${x.name}|${x.lastAt}`;
function inviteHTML() {
  const P = S.past;
  if (!P || !P.ready) return '';
  const can = P.list.filter(x => x.can);
  if (!can.length) return '';
  const fresh = can.filter(x => !x.wait);
  const picked = fresh.filter(x => !S.pastOff.has(pastKey(x)));
  const open = !!S.inviteOpen;
  const row = x => `<button class="invite-row ${x.wait ? 'sent' : S.pastOff.has(pastKey(x)) ? '' : 'on'}" data-inv="${x.i}" ${x.wait ? 'disabled' : ''}><span class="tick">${icon('check', 'sm')}</span><span class="grow">${esc(x.name)}</span>${x.wait ? '<small>Notified</small>' : ''}</button>`;
  const all = fresh.length > 2 ? `<button class="invite-row all ${picked.length === fresh.length ? 'on' : ''}" data-inv-all><span class="tick">${icon('check', 'sm')}</span><span class="grow">Everyone</span></button>` : '';
  const label = S.inviting ? 'Sending…' : picked.length ? `Notify ${picked.length === 1 ? esc(picked[0].name) : picked.length}` : fresh.length ? 'Pick someone' : 'Everyone has been told';
  return `<div class="invite ${open ? 'open' : ''}">
    <button class="invite-bar" id="inviteToggle" aria-expanded="${open}">${icon('bell', 'sm')}<span class="grow">${S.inviteNote ? esc(S.inviteNote) : 'Notify past players'}</span><span class="invite-chev">${icon('chev', 'sm')}</span></button>
    ${open ? `<div class="invite-list">${all}${can.map(row).join('')}</div>
    <button class="btn small wide with-ic" id="inviteSend" ${picked.length && !S.inviting ? '' : 'disabled'}>${icon('bell', 'sm')}${label}</button>` : ''}
  </div>`;
}
function wireInvite(scope) {
  const bar = scope.querySelector('#inviteToggle');
  if (bar) bar.onclick = () => { S.inviteOpen = !S.inviteOpen; if (S.inviteOpen) S.inviteNote = ''; haptic('tick'); renderLobby(); };
  scope.querySelectorAll('[data-inv]').forEach(b => {
    b.onclick = () => {
      const x = S.past.list.find(y => y.i === +b.dataset.inv);
      if (!x) return;
      const k = pastKey(x);
      if (S.pastOff.has(k)) S.pastOff.delete(k); else S.pastOff.add(k);
      haptic('tick');
      renderLobby();
    };
  });
  const allBtn = scope.querySelector('[data-inv-all]');
  if (allBtn) allBtn.onclick = () => {
    const fresh = S.past.list.filter(x => x.can && !x.wait);
    const allOn = fresh.every(x => !S.pastOff.has(pastKey(x)));
    for (const x of fresh) { if (allOn) S.pastOff.add(pastKey(x)); else S.pastOff.delete(pastKey(x)); }
    haptic('tick');
    renderLobby();
  };
  const send = scope.querySelector('#inviteSend');
  if (send) send.onclick = () => {
    const picks = S.past.list.filter(x => x.can && !x.wait && !S.pastOff.has(pastKey(x))).map(x => x.i);
    if (!picks.length) return;
    S.inviting = true; S.inviteNote = '';
    S.conn.send({ t: 'invite', picks });
    haptic('tick');
    renderLobby();
    setTimeout(() => { if (S.inviting) { S.inviting = false; if (S.view === 'lobby') renderLobby(); } }, 12000);
  };
}

function toggleHTML(key, on, label, desc, ic) {
  return `<button class="toggle-row ${on ? 'on' : ''}" data-toggle="${key}" aria-pressed="${on}">
    <span class="setting-ic">${icon(ic)}</span>
    <span class="grow"><b>${label}</b><small>${desc}</small></span>
    <span class="switch"><i></i></span>
  </button>`;
}

function settingsHTML() {
  const s = S.st.settings;
  const types = s.chaosTypes || CHAOS_LIST;
  if (!isHost()) {
    const mode = MODES.find(x => x.key === (s.mode || 'versus'));
    const chips = [
      `<span class="info-chip ${s.mode === 'coop' ? 'mint' : ''}">${icon(mode.icon, 'sm')}${mode.title}</span>`,
      `<span class="info-chip">${icon('grid', 'sm')}${s.size}×${s.size}</span>`,
      `<span class="info-chip">${icon('letters', 'sm')}${s.minLen}+ letters</span>`,
      s.mode === 'coop' ? `<span class="info-chip">${icon('clock', 'sm')}${s.penTime}s turns</span>` : `<span class="info-chip">${icon('clock', 'sm')}${fmtTime(s.time)}</span>`,
      s.handicap && s.mode !== 'coop' ? `<span class="info-chip mint">${icon('flag', 'sm')}Handicap</span>` : '',
      s.funAwards && s.mode !== 'coop' ? `<span class="info-chip mint">${icon('star', 'sm')}For-fun awards</span>` : '',
      s.noGuess ? `<span class="info-chip hot">${icon('book', 'sm')}Thou Shalt Not Guess</span>` : '',
      s.chaos ? `<span class="info-chip hot">${icon('bolt', 'sm')}Family Chaos: ${CHAOS_LEVELS[chaosLevel(s)]}</span>` : '',
    ].join('');
    const chaosList = s.chaos ? `<div class="chaos-chips">${types.filter(t => INFO[t] && (s.mode !== 'coop' || !COOP_SKIP.includes(t))).map(t => `<span class="chaos-chip" style="--c:${INFO[t].color}">${icon(t, 'sm')}${esc(INFO[t].title)}</span>`).join('')}</div>` : '';
    return `<div class="info-chips">${chips}</div>${chaosList}`;
  }
  const seg = (key, opts) => `<div class="seg" data-key="${key}">${opts.map(([v, l]) => `<button data-v="${v}" class="${+s[key] === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const coop = s.mode === 'coop';
  const modePick = `<div class="mode-pick">${MODES.map(m => `<button class="mode-card ${(s.mode || 'versus') === m.key ? 'on' : ''}" data-mode="${m.key}"><span class="mode-ic">${icon(m.icon)}</span><b>${m.title}</b><small>${m.desc}</small></button>`).join('')}</div>`;
  const lvl = chaosLevel(s);
  const chaosAmount = s.chaos ? `<div class="setting-block chaos-amount"><div class="setting-label">${icon('bolt')}How much chaos<b class="range-val" data-chaos-name>${CHAOS_LEVELS[lvl]}</b></div>
    <input class="range" type="range" min="1" max="5" step="1" value="${lvl}" data-chaos-level aria-label="How much chaos">
    <div class="range-ends"><span>Just one</span><span>Tons of chaos</span></div></div>` : '';
  const chaosGrid = s.chaos ? `<div class="chaos-grid">${CHAOS_LIST.filter(t => !coop || !COOP_SKIP.includes(t)).map(t => {
    const on = types.includes(t);
    return `<button class="chaos-pick ${on ? 'on' : ''}" data-chaos="${t}" style="--c:${INFO[t].color}" aria-pressed="${on}">
      <span class="chaos-pick-ic">${icon(t)}</span><b>${esc(INFO[t].title)}</b><small>${esc(INFO[t].blurb)}</small><span class="tick">${icon(on ? 'check' : 'x', 'sm')}</span></button>`;
  }).join('')}</div><div class="hint-line">Tap to switch each one on or off. At least one stays on.</div>` : '';
  return `<div class="settings">
    ${modePick}
    <div class="setting-block"><div class="setting-label">${icon('grid')}Board size</div>${seg('size', SIZE_OPTS)}</div>
    <div class="setting-block"><div class="setting-label">${icon('letters')}Shortest word</div>${seg('minLen', MIN_OPTS)}</div>
    ${coop ? `<div class="setting-block"><div class="setting-label">${icon('pencil')}Pen time per turn</div>${seg('penTime', PEN_OPTS)}</div>
    <div class="setting-block"><div class="setting-label">${icon('clock')}Pass the pen after this long with no word</div>${seg('dryTime', DRY_OPTS)}</div>
    <div class="hint-line">The game ends when the pen gets passed twice in a row with no words written.</div>`
    : `<div class="setting-block"><div class="setting-label">${icon('clock')}Round length</div>${seg('time', TIME_OPTS)}</div>`}
    <div class="divider"></div>
    ${coop ? '' : toggleHTML('handicap', !!s.handicap, 'Handicap', 'Golf-style: after a couple of rounds, whoever usually trails gets points back, and whoever keeps running away with it gives some up.', 'flag')}
    ${coop ? '' : toggleHTML('funAwards', !!s.funAwards, 'For-fun awards', 'Silly bonus categories after every round, each worth real points. Totally unfair, on purpose.', 'star')}
    ${toggleHTML('noGuess', !!s.noGuess, 'Thou Shalt Not Guess', 'Two wrong words in a row and you sit out for 5 seconds. Nuh-uh-uh!', 'book')}
    ${toggleHTML('chaos', !!s.chaos, 'Family Chaos', 'Surprise events from the family drop in mid-round.', 'bolt')}
    ${chaosAmount}
    ${chaosGrid}
  </div>`;
}

function wireSettings(scope) {
  const send = patch => S.conn.send({ t: 'settings', ...S.st.settings, ...patch });
  scope.querySelectorAll('.seg').forEach(seg => {
    seg.querySelectorAll('button').forEach(b => { b.onclick = () => { send({ [seg.dataset.key]: +b.dataset.v }); haptic('tick'); }; });
  });
  scope.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => { send({ mode: b.dataset.mode }); haptic('tick'); }; });
  scope.querySelectorAll('[data-toggle]').forEach(b => {
    b.onclick = () => { send({ [b.dataset.toggle]: !S.st.settings[b.dataset.toggle] }); haptic('tick'); };
  });
  const lv = scope.querySelector('[data-chaos-level]');
  if (lv) {
    // Sliding only changes the name beside it; the game's setting changes when the thumb lets go.
    lv.oninput = () => {
      scope.querySelector('[data-chaos-name]').textContent = CHAOS_LEVELS[lv.value];
      haptic('tick');
    };
    lv.onchange = () => send({ chaosLevel: +lv.value });
  }
  scope.querySelectorAll('[data-chaos]').forEach(b => {
    b.onclick = () => {
      const cur = S.st.settings.chaosTypes || CHAOS_LIST;
      const t = b.dataset.chaos;
      const next = cur.includes(t) ? cur.filter(x => x !== t) : [...cur, t];
      if (!next.length) { toast('Keep at least one, or turn Family Chaos off'); return; }
      send({ chaosTypes: next });
      haptic('tick');
    };
  });
}

function playersHTML({ big } = {}) {
  const ps = players();
  if (!ps.length) return `<div class="empty-note">${icon('users')}Waiting for players to join…</div>`;
  const row = p => `<div class="player-row pop-in ${p.bot ? 'is-bot' : ''}" data-id="${p.id}">${chipHTML(p, p.connected ? '' : 'off')}<span class="name grow" style="${big ? 'font-size:24px' : ''}">${esc(p.name)}</span>${p.bot ? `<span class="tag bot" style="--c:${botLevel(p.bot).color}">${icon('bot', 'sm')}${botLevel(p.bot).label}</span>${isHost() ? `<button class="icon-btn tiny" data-unbot="${p.id}" aria-label="Remove bot">${icon('x', 'sm')}</button>` : ''}` : ''}${p.id === S.st.hostId ? `<span class="tag host">${icon('crown', 'sm')}host</span>` : ''}${S.you && p.id === S.you.id ? '<span class="tag">you</span>' : ''}${S.st.settings.handicap && p.hcp ? `<span class="tag hcp ${p.hcp < 0 ? 'minus' : ''}">${icon('flag', 'sm')}${hcpText(p.hcp)}</span>` : ''}${S.st.roundNo && p.total ? `<span class="tag">${p.total} pts</span>` : ''}${buildTag(p)}${isHost() && !p.bot && S.you && p.id !== S.you.id ? `<button class="icon-btn tiny" data-kick="${p.id}" data-name="${esc(p.name)}" aria-label="Remove ${esc(p.name)}">${icon('x', 'sm')}</button>` : ''}</div>`;
  let html = '';
  for (const a of S.st.alliances) {
    const mem = ps.filter(p => p.alliance === a.id);
    if (!mem.length) continue;
    html += `<div class="alliance-box" style="--ac:${a.color}"><div class="aname">${icon('handshake', 'sm')}${esc(a.name)}</div>${mem.map(row).join('')}</div>`;
  }
  html += ps.filter(p => !p.alliance).map(row).join('');
  return `<div class="stack" style="gap:8px">${html}</div>`;
}

function allianceHTML() {
  const me = member(S.you.id);
  if (!me || me.role !== 'player' || isCoop()) return '';
  const mine = me.alliance && S.st.alliances.find(a => a.id === me.alliance);
  if (mine) {
    return `<section class="panel" style="--ac:${mine.color}">
      <div class="panel-head">${icon('handshake')}<h3>Your alliance</h3></div>
      <div class="alliance-banner" style="--ac:${mine.color}"><b>${esc(mine.name)}</b><small>Your allies' words show up on your list to copy.</small></div>
      <button class="btn small ghost with-ic" data-ally="">${icon('door', 'sm')}Leave alliance</button></section>`;
  }
  const others = S.st.alliances.filter(a => players().some(p => p.alliance === a.id));
  return `<section class="panel">
    <div class="panel-head">${icon('handshake')}<h3>Team up</h3></div>
    <div class="hint-line">Allies see each other's words and can copy them. Teams can be any size.</div>
    <div class="ally-buttons">${others.map(a => `<button class="btn small" style="background:${a.color};color:#1b1036;box-shadow:0 3px 0 rgba(0,0,0,.3)" data-ally="${a.id}">Join ${esc(a.name)}</button>`).join('')}
    <button class="btn small ghost with-ic" data-ally="new">${icon('plus', 'sm')}Start an alliance</button></div></section>`;
}

function renderLobby() {
  if (!S.st || !S.you) return;
  S.view = 'lobby';
  lobbyMusic();
  S.play && S.play.board.destroy();
  S.play = null;
  if (MODE === 'screen') return renderScreenLobby();
  const me = member(S.you.id);
  const keepScroll = document.scrollingElement.scrollTop;
  $root.innerHTML = `<div class="wrap stack roomy">
    <header class="lobby-top">
      ${LOGO.replace('class="logo"', 'class="logo small"')}
      <span class="row"><button class="code-badge" id="share">${icon('share', 'sm')}<span>${esc(S.code)}</span></button>${gearHTML()}</span>
    </header>
    <section class="panel me-card">
      ${me ? `<button class="me-icon" id="pickIcon" aria-label="Pick your icon">${chipHTML(me, 'big')}<span class="me-icon-edit">${icon('pencil', 'sm')}</span></button>` : ''}
      <div class="grow"><div class="me-name">${esc(me ? me.name : '')}</div><div class="hint-line">Tap your tile to pick an icon. Tap the code above to invite people.</div></div>
      <button class="icon-btn" id="rename" aria-label="Rename">${icon('pencil')}</button>
    </section>
    ${allianceHTML()}
    <section class="panel"><div class="panel-head">${icon('users')}<h3>Players</h3><span class="count-pill">${players().length}</span></div>${playersHTML()}${inviteHTML()}</section>
    ${botsHTML()}
    <section class="panel"><div class="panel-head">${icon('sparkle')}<h3>${isHost() ? 'Game settings' : 'This game'}</h3></div>${settingsHTML()}</section>
    <div class="sticky-start">
      ${isHost() ? `<button class="btn wide big-btn with-ic" id="start">${icon('play')}Start game</button>` : `<div class="waiting-pill">${icon('clock', 'sm')}Waiting for the host to start…</div>`}
    </div>
    ${appUpdateHTML()}
    <div class="lobby-foot">
      ${isHost() && S.st.roundNo ? `<button class="link-btn" id="reset">Reset scores</button>` : ''}
      <button class="link-btn" id="leave">${icon('door', 'sm')}Leave game</button>
    </div>
    ${buildLine()}
  </div>`;
  document.scrollingElement.scrollTop = keepScroll;
  wireSettings($root);
  wireGear($root);
  wireBots($root);
  wireInvite($root);
  $root.querySelectorAll('[data-ally]').forEach(b => { b.onclick = () => { S.conn.send({ t: 'alliance', id: b.dataset.ally || null }); haptic('tick'); }; });
  const st = $root.querySelector('#start');
  if (st) st.onclick = () => { unlock(); S.conn.send({ t: 'start' }); };
  const rs = $root.querySelector('#reset');
  if (rs) rs.onclick = () => S.conn.send({ t: 'resetScores' });
  $root.querySelector('#leave').onclick = () => {
    S.conn.send({ t: 'leave' });
    store.del('rb:last');
    S.code = null; S.you = null; S.st = null; S.conn.hello = null;
    native({ inLobby: null });
    history.replaceState(null, '', IN_APP ? '?app=1' : location.pathname);
    renderHome();
  };
  const pick = $root.querySelector('#pickIcon');
  if (pick) pick.onclick = () => openEmojiPicker(me);
  $root.querySelector('#rename').onclick = () => {
    const n = prompt('Your name', me ? me.name : '');
    if (n && n.trim()) { store.set('rb:name', n.trim()); S.conn.send({ t: 'rename', name: n.trim() }); }
  };
  $root.querySelector('#share').onclick = async () => {
    const url = joinURL(S.code);
    if (IN_APP) return native({ share: url });
    try { if (navigator.share) return await navigator.share({ title: 'Play Robggle', url }); } catch { return; }
    try { await navigator.clipboard.writeText(url); toast('Invite link copied'); } catch { toast(url, 4000); }
  };
}

function qrSVG(text) {
  const qr = window.qrcode(0, 'M');
  qr.addData(text); qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}

function renderScreenLobby() {
  soundPrompt();
  const url = joinURL(S.code);
  const shown = url.replace(/^https?:\/\//, '').replace(/\?c=.*/, '');
  const s = S.st.settings;
  // The settings column scrolls on its own, and this redraws on every change: keep its place (and the page's).
  const side0 = $root.querySelector('.screen .side');
  const keepSide = side0 ? side0.scrollTop : 0, keepPage = document.scrollingElement.scrollTop;
  $root.innerHTML = `<div class="screen">
    <div class="left">
      ${LOGO}
      <div class="join-card">
        <div class="qr">${qrSVG(url)}</div>
        <div class="join-steps">
          <div class="step">${icon('phone')}<span>Scan with your phone camera</span></div>
          <div class="step-or">or go to <b>${esc(shown)}</b> and enter</div>
          <div class="big-code">${S.code.split('').map(c => `<span>${c}</span>`).join('')}</div>
        </div>
      </div>
      ${!isHost() ? `<div class="info-chips tv">${settingsHTML()}</div>` : ''}
    </div>
    <div class="side">
      <section class="panel"><div class="panel-head">${icon('users')}<h3>Players</h3><span class="count-pill">${players().length}</span></div>${playersHTML({ big: true })}</section>
      ${isHost() ? `${botsHTML()}<section class="panel"><div class="panel-head">${icon('sparkle')}<h3>Game settings</h3></div>${settingsHTML()}</section>
        <button class="btn wide big-btn with-ic" id="start" ${players().length ? '' : 'disabled'}>${icon('play')}Start game</button>` : `<div class="waiting-pill">${icon('crown', 'sm')}The host starts the game from their phone</div>`}
      <div class="lobby-foot">
        ${isHost() && S.st.roundNo ? '<button class="link-btn" id="reset">Reset scores</button>' : ''}
        <button class="link-btn" id="newlobby">${icon('refresh', 'sm')}New lobby</button>
        <button class="link-btn" data-gear>${icon('gear', 'sm')}Sound</button>
      </div>
      ${buildLine()}
    </div>
  </div>`;
  void s;
  const side = $root.querySelector('.screen .side');
  if (side) side.scrollTop = keepSide;
  document.scrollingElement.scrollTop = keepPage;
  wireSettings($root);
  wireGear($root);
  wireBots($root);
  const st = $root.querySelector('#start');
  if (st) st.onclick = () => { unlock(); S.conn.send({ t: 'start' }); };
  const rs = $root.querySelector('#reset');
  if (rs) rs.onclick = () => S.conn.send({ t: 'resetScores' });
  $root.querySelector('#newlobby').onclick = () => {
    if (!confirm('Start a brand new lobby? Everyone will need the new code.')) return;
    S.conn.send({ t: 'leave' });
    store.del('rb:screen');
    location.reload();
  };
}

// ---------------- PLAY ----------------
const msIntoRound = () => S.conn.now() - S.round.startAt;
function bridgeLocal(path, n) {
  const rows = new Set(path.map(i => Math.floor(i / n))), cols = new Set(path.map(i => i % n));
  const v = rows.has(0) && rows.has(n - 1), h = cols.has(0) && cols.has(n - 1);
  return v && h ? 5 : v || h ? 2 : 0;
}
const scoreOf = () => [...S.mine.values()].reduce((s, x) => s + x.pts, 0);

function startRound(r) {
  // A reconnect mid-round re-sends the round: keep what we already have.
  if (S.round && S.round.no === r.no && S.play && S.view === 'play') {
    for (const x of r.mine) if (!S.mine.has(x.w)) S.mine.set(x.w, { pts: x.pts, via: x.via, from: x.from });
    for (const a of r.allyWords) if (!S.ally.has(a.w)) S.ally.set(a.w, a);
    S.round = { ...r, chaos: S.round.chaos };
    renderWords(); updateScore(); tickClock();
    return;
  }
  closeReveal();
  closeVote();
  S.chaos && S.chaos.destroy();
  S.chaos = null;
  S.round = r;
  scheduleMusic(r);
  S.mine = new Map(r.mine.map(x => [x.w, { pts: x.pts, via: x.via, from: x.from }]));
  S.ally = new Map(r.allyWords.map(a => [a.w, a]));
  // challenged: true (you filed it), 'shared' (someone else filed it first; you're in on it), or false.
  S.rejected = new Map((r.rejected || []).map(x => [x.w, { challenged: x.shared ? 'shared' : !!x.challenged, by: x.shared || null, challengeable: true }]));
  S.pending = new Map();
  clearLock();
  S.hashes = new Set([...r.hashes, ...(r.custom || [])]);
  S.bananaCounts = r.bananaCounts || {};
  S.bananaSplit = r.bananaSplit || [];
  S.ended = false;
  S.coop = r.mode === 'coop';
  S.pen = r.pen || null;
  S.team = new Map((r.team || []).map(x => [x.w, x]));
  S.coopEndReason = null;
  S.view = 'play';
  if (MODE === 'screen') renderScreenPlay(); else renderPlay();
  if (r.lock > 0) lockOut(r.lock);
  S.chaos = new Chaos({
    round: r, board: S.play.board, mode: MODE === 'screen' ? 'tv' : 'phone',
    host: S.play.boardHost, hud: S.play.chaosHud, me: S.you && S.you.id,
    member, has: w => S.mine.has(w),
    onSetCleared: ms => { S.conn.send({ t: 'setCleared', ms }); toast('All cards cleared!'); },
  });
  if (MODE === 'screen' && S.bananaSplit.length) updatePlaySide();
  scheduleCountdown();
  tickClock();
  if (S.pen) penUpdate(S.pen, true);
}

function pointsFor(w) { const L = w.length; return L <= 4 ? 1 : L === 5 ? 2 : L === 6 ? 3 : L === 7 ? 5 : 11; }

function scheduleCountdown() {
  const r = S.round;
  const left = r.startAt - S.conn.now();
  if (left <= 0) { S.play.board.enabled = MODE !== 'screen' && !locked() && (!S.coop || (S.pen && S.pen.holder === S.you.id)); return; }
  const box = document.createElement('div');
  box.className = 'countdown';
  document.body.appendChild(box);
  const show = n => { box.innerHTML = `<b>${n}</b>`; sfx.beep(n === 'GO'); if (n !== 'GO') haptic('tick'); };
  for (let n = 3; n >= 1; n--) {
    const at = left - n * 1000;
    if (at >= -200) setTimeout(() => show(n), Math.max(0, at));
  }
  setTimeout(() => {
    show('GO');
    S.play.board.reveal();
    S.play.board.enabled = MODE !== 'screen' && !locked() && (!S.coop || (S.pen && S.pen.holder === S.you.id));
    haptic('success');
    setTimeout(() => box.remove(), 700);
  }, left);
}

let clockRAF;
function tickClock() {
  cancelAnimationFrame(clockRAF);
  const r = S.round;
  const total = r.endsAt - r.startAt;
  const step = () => {
    if (S.view !== 'play' || S.round.no !== r.no || !S.play) return;
    const now = S.conn.now();
    if (S.coop) { coopClock(now); if (S.chaos && now >= r.startAt && !S.ended) S.chaos.tick(now - r.startAt); clockRAF = requestAnimationFrame(step); return; }
    const left = Math.max(0, r.endsAt - Math.max(now, r.startAt));
    const sec = Math.ceil(left / 1000);
    const p = S.play;
    p.bar.style.transform = `scaleX(${left / total})`;
    if (p.lastSec !== sec) {
      p.lastSec = sec;
      p.clock.textContent = fmtTime(sec);
      const low = sec <= 10 && left > 0;
      p.clock.classList.toggle('low', low);
      p.timer.classList.toggle('low', low);
      if (low && now > r.startAt && sec <= 5) sfx.beep(false);
    }
    if (S.chaos && now >= r.startAt && !S.ended) S.chaos.tick(now - r.startAt);
    if (left <= 0 && now >= r.startAt && !S.ended) endLocal();
    clockRAF = requestAnimationFrame(step);
  };
  step();
}

// ---------------- MUSIC ----------------
// Who plays it: the TV, when there's one in the game and its sound is on. (A browser holds sound back until
// someone clicks the page, so a TV nobody has clicked says so, and the phones play the music themselves
// until it wakes up.) With no TV, every phone plays its own.
const tvPlays = () => !!(S.st && S.st.members.some(m => m.role === 'screen' && m.connected && m.audio !== false));
const musicIsMine = () => MODE === 'screen' || !tvPlays();
// Puts the right track on for what this device is showing, or turns it off if the TV has it. Safe to call
// any time: after a state change, after the first tap (which is what lets sound start), after a restart.
function syncMusic() {
  const v = S.view;
  if (v === 'home' || v === 'lobby') {
    if (v === 'lobby' && !musicIsMine()) { if (musicPlaying()) stopMusic(0.8); } else startLobbyMusic();
  } else if (v === 'play' && S.round) {
    if (!musicIsMine()) { if (musicPlaying()) stopMusic(0.8); return; }
    if (S.ended || S.conn.now() < S.round.startAt) return; // the round's own timer starts it on GO
    if (musicPlaying() !== 'round') startMusic(true);
  } else if (v === 'results') {
    if (!musicIsMine()) { if (musicPlaying()) stopMusic(1.2); } else if (musicPlaying() !== 'results') startResultsMusic();
  }
}
const lobbyMusic = syncMusic;
// The TV tells the game whether its sound is running.
function reportAudio() {
  if (MODE !== 'screen' || !S.conn || !S.you) return;
  const ok = audioReady();
  if (ok) document.getElementById('soundPrompt')?.remove(); // sound came on some other way (a restart from a phone)
  if (ok === S.audioSent) return;
  S.audioSent = ok;
  S.conn.send({ t: 'audio', ok });
}
if (MODE === 'screen') setInterval(reportAudio, 2000);
// The first tap or key press is what lets sound start, so try again right after it.
['pointerdown', 'keydown'].forEach(n => addEventListener(n, () => setTimeout(() => { reportAudio(); syncMusic(); }, 80)));
// "Music not playing? Restart it": throw the sound engine away, build a new one, and put the right track
// back on. From a phone it also tells the TV to do the same.
function fixMusic(tellTv) {
  resetAudio();
  resetMusic();
  if (MODE === 'screen') setMusicVolume(((S.st && S.st.tvMusic) ?? 100) / 100);
  setTimeout(() => { reportAudio(); syncMusic(); }, 200);
  if (tellTv && S.conn && S.st && S.st.members.some(m => m.role === 'screen' && m.connected)) S.conn.send({ t: 'tvCtl', fix: true });
}

function scheduleMusic(r) {
  clearTimeout(S.musicTimer);
  stopMusic(0.3);
  if (!musicIsMine()) return;
  preloadMusic('round');
  preloadMusic('results');
  S.musicTimer = setTimeout(() => { if (S.round === r && !S.ended && musicIsMine()) startMusic(); }, Math.max(0, r.startAt - S.conn.now()));
}

// ---------------- SETTINGS (the gear) ----------------
// This device's own choices: how loud the music is, how strong the buzzes are, and how it plays the
// end-of-round show. On the home screen, in the lobby, during a round and on the results.
const gearHTML = (cls = '') => `<button class="icon-btn gear-btn ${cls}" data-gear aria-label="Settings">${icon('gear')}</button>`;
function wireGear(scope) { scope.querySelectorAll('[data-gear]').forEach(b => { b.onclick = () => { openSettings(); haptic('tick'); }; }); }
const SHOW_OPTS = [['host', 'Host'], ['0.5', '½×'], ['1', '1×'], ['2', '2×'], ['4', '4×'], ['skip', 'Skip']];
const BUZZ_OPTS = [['off', 'Off'], ['soft', 'Soft'], ['full', 'Full']];
let setSheet = null, tvMusicTimer = null;
function openSettings() {
  closeSettings();
  setSheet = document.createElement('div');
  setSheet.className = `set-sheet ${MODE === 'screen' ? 'tv' : ''}`;
  setSheet.onclick = e => { if (e.target === setSheet) closeSettings(); };
  // On the TV the card is read from across the room: grow it with the screen.
  if (MODE === 'screen') setSheet.style.setProperty('--tvz', Math.max(1, Math.min(2.4, innerHeight / 560)).toFixed(2));
  document.body.appendChild(setSheet);
  drawSettings(true);
}
function closeSettings() { if (setSheet) { setSheet.remove(); setSheet = null; } }
function refreshSettings() { if (setSheet && !setSheet._dragging) drawSettings(); }
function drawSettings(first) {
  const onTv = MODE === 'screen';
  const tv = !onTv && S.st && S.st.members.find(m => m.role === 'screen' && m.connected);
  const tvOn = !!tv && tv.audio !== false;
  // The slider moves whichever music you can hear: the TV's (anyone may change it), or this device's own.
  const shared = onTv || tvOn;
  const vol = Math.round(shared ? ((S.st && S.st.tvMusic) ?? 100) : prefs.music);
  const seg = (key, opts, cur) => `<div class="seg" data-pref="${key}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(cur) === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const where = onTv ? 'on this screen' : tvOn ? 'on the TV' : 'on this device';
  const justFixed = setSheet._fixed && Date.now() - setSheet._fixed < 2400;
  setSheet.innerHTML = `<div class="prefs-card ${first ? 'pop-in' : ''}">
    <div class="panel-head">${icon('gear')}<h3>Settings</h3><button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></div>
    <div class="setting-block">
      <div class="setting-label">${icon('music')}Music ${where}<b class="range-val" data-vol-val>${vol ? `${vol}%` : 'Off'}</b></div>
      <input class="range" type="range" min="0" max="100" step="5" value="${vol}" data-vol aria-label="Music volume">
      ${tvOn ? '<div class="hint-line">Changes the TV for everyone.</div>' : tv ? `<div class="hint-line">The TV is silent until someone clicks its page. Playing here for now.</div>` : ''}
      <button class="btn small ghost wide with-ic" data-fix ${justFixed ? 'disabled' : ''}>${justFixed ? `${icon('check', 'sm')}Restarted${tv ? ' here and on the TV' : ''}` : `${icon('refresh', 'sm')}No music? Restart it`}</button>
    </div>
    ${!onTv && CAN_BUZZ ? `<div class="setting-block"><div class="setting-label">${icon('buzz')}Buzzes</div>${seg('haptics', BUZZ_OPTS, prefs.haptics)}</div>` : ''}
    <div class="setting-block">
      <div class="setting-label">${icon('film')}End-of-round show</div>${seg('show', SHOW_OPTS, prefs.show)}
      <div class="hint-line">${prefs.show === 'host' ? "Follows the host's speed." : prefs.show === 'skip' ? 'Straight to the final scores.' : `Always ${SHOW_OPTS.find(o => o[0] === String(prefs.show))?.[1] || '1×'} on this ${onTv ? 'screen' : 'device'}.`}</div>
    </div>
  </div>`;
  setSheet.querySelector('[data-close]').onclick = closeSettings;
  const range = setSheet.querySelector('[data-vol]');
  const apply = () => {
    const v = +range.value;
    setSheet.querySelector('[data-vol-val]').textContent = v ? `${v}%` : 'Off';
    if (shared) {
      if (S.st) S.st.tvMusic = v;
      if (onTv) setMusicVolume(v / 100);
      clearTimeout(tvMusicTimer);
      tvMusicTimer = setTimeout(() => S.conn && S.conn.send({ t: 'tvCtl', music: v }), 120);
    } else { setPref('music', v); setMusicVolume(v / 100); }
  };
  range.oninput = () => { setSheet._dragging = true; apply(); };
  range.onchange = () => { apply(); setSheet._dragging = false; };
  const fix = setSheet.querySelector('[data-fix]');
  fix.onclick = () => {
    fixMusic(true);
    haptic('success');
    setSheet._fixed = Date.now();
    drawSettings();
    setTimeout(() => { if (setSheet) drawSettings(); }, 2500);
  };
  setSheet.querySelectorAll('[data-pref] button').forEach(b => {
    b.onclick = () => {
      setPref(b.parentElement.dataset.pref, b.dataset.v);
      haptic(b.parentElement.dataset.pref === 'haptics' ? 'success' : 'tick');
      drawSettings();
    };
  });
}

function endLocal() {
  S.ended = true;
  clearTimeout(S.musicTimer);
  stopMusic(1.2);
  sfx.buzzer();
  haptic('error');
  S.chaos && S.chaos.destroy();
  if (!S.play) return;
  S.play.board.enabled = false;
  S.play.board.clear();
  S.play.board.el.classList.add('frozen');
  if (S.play.cur) S.play.cur.innerHTML = `<span style="color:var(--sun)">${S.coop ? 'Pens down!' : 'Time!'}</span>`;
  if (S.coop && S.play.penEl) S.play.penEl.innerHTML = `<div class="pen-banner done">${icon('pencil')}<span>${S.coopEndReason === 'all' ? 'You found every word!' : 'Two quiet turns in a row. Pens down!'}</span></div>`;
  if (S.play.fb && [...S.rejected.values()].some(x => x.challenged)) S.play.fb.textContent = 'Challenges go to a family vote next…';
  closeSettings();
}

function renderPlay() {
  const r = S.round;
  $root.innerHTML = `<div class="play ${S.coop ? 'coop' : ''}">
    <div class="hud"><span class="score-pill">${icon(S.coop ? 'users' : 'star', 'sm')}<span id="score">0 pts</span></span><div class="timer" id="timer"><i id="bar"></i></div><span class="clock-wrap">${icon(S.coop ? 'pencil' : 'clock', 'sm')}<span class="clock" id="clock"></span></span>${gearHTML('tiny')}</div>
    ${S.coop ? '<div id="pen" class="pen-zone"></div>' : ''}
    <div class="chaos-hud" id="chaosHud"></div>
    <div class="current" id="cur"></div>
    <div id="boardHost" class="board-host"></div>
    <div class="feedback-row"><span class="feedback grow" id="fb">${r.size}×${r.size} board · ${r.minLen}+ letters</span><span class="count-pill" id="count"></span></div>
    <div class="words" id="words"></div>
  </div>`;
  const cur = $root.querySelector('#cur');
  const board = makeBoard(r.tiles, r.size, {
    interactive: true,
    blank: r.startAt > S.conn.now(),
    onChange: w => { cur.textContent = w.toUpperCase(); cur.style.setProperty('--len', Math.max(1, w.length)); },
    onWord: (w, path) => submit(w, path),
  });
  board.enabled = false;
  wireGear($root);
  wirePointing(board);
  const host = $root.querySelector('#boardHost');
  host.appendChild(board.el);
  S.play = {
    board, cur, boardHost: host, chaosHud: $root.querySelector('#chaosHud'),
    bar: $root.querySelector('#bar'), clock: $root.querySelector('#clock'), timer: $root.querySelector('#timer'),
    words: $root.querySelector('#words'), fb: $root.querySelector('#fb'), scoreEl: $root.querySelector('#score'), count: $root.querySelector('#count'),
    penEl: $root.querySelector('#pen'),
  };
  renderWords();
  updateScore();
}

function floatText(text, cls = '') {
  const f = document.createElement('span');
  f.className = 'float ' + cls; f.textContent = text;
  S.play.cur.appendChild(f);
  setTimeout(() => f.remove(), 1000);
}

function bridgeReaction(bonus) {
  if (!S.play) return;
  S.play.board.sweep(bonus === 5 ? 'var(--pink)' : 'var(--sun)');
  const b = document.createElement('div');
  b.className = 'bridge-stamp';
  b.innerHTML = `${bonus === 5 ? 'MEGA BRIDGE' : 'BRIDGE'}<small>+${bonus} for crossing the board</small>`;
  S.play.board.fx.appendChild(b);
  setTimeout(() => b.remove(), 1500);
  sfx.bridge();
  haptic('success');
}

function submit(w, path) {
  const r = S.round;
  const fb = S.play.fb;
  const board = S.play.board;
  if (w.length < 2) return board.clear();
  const rule = S.chaos && S.chaos.rule(w, msIntoRound());
  if (rule) { board.result('no'); fb.textContent = rule; sfx.bad(); haptic('error'); S.conn.send({ t: 'word', w, path }); return; }
  const robbertNow = S.chaos && S.chaos.activeOf('robbert', msIntoRound());
  if (w.length < r.minLen && !(robbertNow && w.length === 3)) { board.result('no'); fb.textContent = `Too short (${r.minLen}+ letters)`; sfx.bad(); haptic('error'); return; }
  if (S.mine.has(w) || S.pending.has(w)) {
    // During G-ma's Wordle a word you already have still works as a guess.
    const guess = S.chaos && S.chaos.isActive('wordle') && S.mine.has(w);
    if (guess) S.conn.send({ t: 'word', w, path });
    board.result('dupe'); fb.textContent = guess ? 'Already yours, but it counts as a guess' : 'Already got that one'; sfx.dupe(); haptic('warning'); return;
  }
  if (S.coop && S.team.has(w)) {
    const guess = S.chaos && S.chaos.isActive('wordle');
    if (guess) S.conn.send({ t: 'word', w, path });
    board.result('dupe'); fb.textContent = guess ? 'The team has it, but it counts as a guess' : 'The team already has that one'; sfx.dupe(); haptic('warning'); return;
  }
  const letters = board.letters();
  const changed = path.some(i => letters[i] !== r.tiles[i]);
  const known = S.hashes.has(fnv(r.salt + w));
  S.conn.send({ t: 'word', w, path });
  if (known && !changed) {
    // Looks good locally: celebrate now, let the server confirm.
    const bonus = bridgeLocal(path, r.size);
    // Auntie JJ & Uncle T-Bone's Marathon doubles the extra a long word earns.
    const mara = S.chaos && S.chaos.activeOf('marathon', msIntoRound()) ? pointsFor(w) - 1 : 0;
    S.mine.set(w, { pts: pointsFor(w) + bonus + mara, via: S.ally.has(w) ? 'copy' : null, celebrated: true });
    board.result('ok');
    sfx.ok(w.length);
    haptic('success');
    const ally = S.ally.get(w);
    fb.textContent = ally ? `Copied from ${member(ally.by)?.name || 'your ally'}` : mara ? `Marathon bonus: +${mara}!` : pointsFor(w) >= 3 ? 'Nice one!' : '';
    floatText(`+${pointsFor(w) + mara}`);
    if (bonus) bridgeReaction(bonus);
    S.chaos && S.chaos.wordUsed(path);
    S.play.lastNew = w;
    renderWords();
    updateScore();
    return;
  }
  if (changed) {
    // A Z word: only the server knows the whole dictionary, so wait for it.
    S.pending.set(w, { path });
    board.result('wait');
    fb.textContent = `Checking ${w.toUpperCase()}…`;
    return;
  }
  board.result('no');
  sfx.bad();
  haptic('error');
  fb.textContent = `${w.toUpperCase()} isn't in our dictionary`;
  if (!S.rejected.has(w)) S.rejected.set(w, { challenged: false, challengeable: true });
  renderWords();
}

// ---------------- THOU SHALT NOT GUESS ----------------
// Two wrong words in a row (the server counts) and the board locks for a few seconds, with a wagging finger.
const FINGER = `<svg viewBox="0 0 70 96">
  <rect x="17" y="80" width="40" height="14" rx="4" fill="#5ab0ff" stroke="#2b1650" stroke-width="3.5"/>
  <path d="M14 50 h12 V14 a7.5 7.5 0 0 0 -15 0 V46 Z" fill="#ffe2bd" stroke="#2b1650" stroke-width="3.5" stroke-linejoin="round"/>
  <path d="M14.5 24 h8" stroke="#2b1650" stroke-width="2.5" stroke-linecap="round" opacity=".3"/>
  <path d="M11 48 h15 V44 a6 6 0 0 1 11 0 a6 6 0 0 1 11 0 a6 6 0 0 1 11 2 V68 a14 14 0 0 1 -14 14 H25 a14 14 0 0 1 -14 -14 Z" fill="#ffe2bd" stroke="#2b1650" stroke-width="3.5" stroke-linejoin="round"/>
  <path d="M37 46 v9 M48 46 v9" stroke="#2b1650" stroke-width="3" stroke-linecap="round"/>
  <path d="M16 70 c 8 -8 20 -9 30 -3 c 4 3 2 9 -4 8 l -12 -2" fill="#ffe2bd" stroke="#2b1650" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
const locked = () => S.lockUntil > Date.now();
function clearLock() {
  clearTimeout(S.lockTimer); clearInterval(S.lockTick);
  S.lockUntil = 0;
  document.querySelectorAll('.nuhuh').forEach(x => x.remove());
}
function lockOut(ms) {
  if (!S.play || MODE === 'screen' || !(ms > 0) || S.ended) return;
  clearLock();
  S.lockUntil = Date.now() + ms;
  const b = S.play.board;
  clearTimeout(b._t);
  b.enabled = false;
  b.clear();
  const el = document.createElement('div');
  el.className = 'nuhuh';
  el.innerHTML = `<div class="nuhuh-hand">${FINGER}</div><b>Nuh-uh-uh!</b><span>No guessing. Back in <i></i></span>`;
  S.play.boardHost.appendChild(el);
  S.play.fb.textContent = 'Two wrong in a row: time-out!';
  sfx.nuhuh();
  haptic('error');
  const tick = () => { el.querySelector('i').textContent = Math.max(1, Math.ceil((S.lockUntil - Date.now()) / 1000)); };
  tick();
  S.lockTick = setInterval(tick, 200);
  S.lockTimer = setTimeout(() => {
    clearLock();
    if (S.play && !S.ended) S.play.board.enabled = S.coop ? !!(S.pen && S.you && S.pen.holder === S.you.id) : true;
  }, ms);
}

// ---------------- POINTING AT A LETTER (PASS THE PEN) ----------------
// Anyone without the pen can hold a letter for a moment: it glows in their color on every screen.
function wirePointing(board) {
  let timer = null, start = null;
  const cancel = () => { clearTimeout(timer); timer = null; };
  board.el.addEventListener('pointerdown', e => {
    if (!S.coop || board.enabled || S.ended || !S.round || S.conn.now() < S.round.startAt) return;
    const t = e.target.closest && e.target.closest('.tile');
    if (!t) return;
    start = [e.clientX, e.clientY];
    cancel();
    timer = setTimeout(() => { timer = null; S.conn.send({ t: 'point', tile: +t.dataset.i }); haptic('tick'); }, 350);
  });
  board.el.addEventListener('pointermove', e => { if (timer && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 14) cancel(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => board.el.addEventListener(n, cancel));
}
function showPoint(m) {
  if (!S.play || S.view !== 'play' || S.ended) return;
  const p = member(m.id);
  if (!p) return;
  S.play.board.point(m.tile, p.id, p.color, (p.name || '?').trim().charAt(0).toUpperCase() || '?');
  const iHoldThePen = S.you && S.pen && S.pen.holder === S.you.id;
  if (MODE === 'screen' || iHoldThePen) sfx.point();
  if (iHoldThePen) haptic('tick');
}

// ---------------- NAUGHTY WORDS ----------------
// Swearing is allowed. It gets bleeped, scolded and counted toward the Potty Mouth badge.
const SCOLDS = ['Language!', 'Ooh, naughty!', 'Swear jar!', 'Nana heard that!', 'Wash that mouth out!', 'Who taught you that?'];
function naughtyReaction() {
  if (!S.play || MODE === 'screen') return;
  const b = document.createElement('div');
  b.className = 'bridge-stamp naughty-stamp';
  b.innerHTML = `${SCOLDS[Math.floor(Math.random() * SCOLDS.length)]}<small>It still counts</small>`;
  S.play.board.fx.appendChild(b);
  setTimeout(() => b.remove(), 1700);
  sfx.bleep();
  haptic('warning');
}
// The TV tells on them (who, not what).
function screenNaughty(m) {
  if (MODE !== 'screen' || !S.play || S.view !== 'play') return;
  const p = member(m.id);
  if (!p) return;
  sfx.bleep();
  let box = document.getElementById('scoreToasts');
  if (!box) { box = document.createElement('div'); box.id = 'scoreToasts'; box.className = 'score-toasts'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'score-toast naughty';
  t.style.setProperty('--c', '#ff5c8a');
  t.innerHTML = `${chipHTML(p, 'tiny')}<b>${esc(p.name)}</b><span>said a naughty word!</span>`;
  box.prepend(t);
  [...box.children].slice(4).forEach(x => x.remove());
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, 3200);
}

// ---------------- WORDLE IN ONE (OR TWO) ----------------
// Getting G-ma's word on the first guess takes over every screen; the second guess gets a banner across every board.
function wordleParty(m) {
  if (m.t !== 'wordleWin' || !(m.n <= 2) || S.view !== 'play') return;
  const p = member(m.id);
  const name = m.team ? 'The team' : esc(p ? p.name : 'Someone');
  const color = p ? p.color : '#6aaa64';
  document.querySelectorAll('.wordle-mega, .wordle-big').forEach(x => x.remove());
  const el = document.createElement('div');
  if (m.n === 1) {
    el.className = 'wordle-mega';
    el.style.setProperty('--c', color);
    el.innerHTML = `<div class="wm-rays"></div><div class="wm-card"><div class="wm-kicker">${p && !m.team ? chipHTML(p, 'big') : ''}<span>${name}</span></div><div class="wm-title"><span>WORDLE</span><span>IN</span><span class="one">ONE!</span></div><div class="wm-sub">First guess. No clues. Somebody check their pockets.</div></div>`;
    document.body.appendChild(el);
    [0, 500, 1100, 1800].forEach((t, k) => setTimeout(() => confetti(k % 2 ? color : null), t));
    sfx.fanfare(); setTimeout(() => sfx.box(), 250); setTimeout(() => sfx.fanfare(), 1300);
    haptic('success'); setTimeout(() => haptic('success'), 500);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 600); }, 5200);
  } else {
    el.className = 'wordle-big';
    el.style.setProperty('--c', color);
    el.innerHTML = `<div class="wb-title">WORDLE IN TWO!</div><div class="wb-sub">${p && !m.team ? chipHTML(p, 'tiny') : ''}<span>${name} only needed two guesses</span></div>`;
    (S.play ? S.play.boardHost : document.body).appendChild(el);
    S.play && S.play.board.sweep('#6aaa64');
    confetti(color);
    sfx.fanfare(); setTimeout(() => sfx.solo(), 300);
    haptic('success');
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 500); }, 3400);
  }
}

function wordResult(m) {
  if (!S.play) return;
  if (m.ok && m.naughty) naughtyReaction();
  if (m.lock > 0 && !locked()) lockOut(m.lock);
  if (m.reason === 'locked') return;
  const board = S.play.board;
  const pend = S.pending.get(m.w);
  S.pending.delete(m.w);
  if (m.ok) {
    const had = S.mine.get(m.w);
    S.mine.set(m.w, { pts: m.pts, via: had ? had.via : null, celebrated: true });
    if (!had) {
      board.result('ok');
      sfx.ok(m.w.length);
      haptic('success');
      S.play.fb.textContent = pend ? `${m.w.toUpperCase()} counts${m.w.includes('z') ? '. Sweet dreams!' : '!'}` : m.mara ? `Marathon bonus: +${m.mara}!` : '';
      if (pend && S.chaos) S.chaos.wordUsed(pend.path);
      floatText(`+${m.pts - (m.bonus || 0)}`);
      if (m.bonus) bridgeReaction(m.bonus);
      S.play.lastNew = m.w;
    }
    if (m.leaked) { S.play.fb.textContent = `Psst! Everyone just heard you found ${m.w.toUpperCase()}`; floatText('LEAKED', 'leak'); sfx.dupe(); }
    if (!had && S.chaos) S.chaos.tipFound(m.w);
    if (m.path && S.chaos) S.chaos.bananaWord(m.path, m.bananaDone);
    renderWords(); updateScore();
    return;
  }
  if (m.reason === 'dupe') return; // already counted (e.g. resent after a reconnect)
  const msgs = {
    time: 'came in after the buzzer', robbert: "isn't 3 letters (Robbert Mode!)", banana: 'used a tile that went to your banana', launch: 'used a letter that Jess launched into space',
    path: "didn't match the board", short: 'is too short', bad: "isn't in our dictionary",
    notyou: "didn't count: someone else has the pen", teamdupe: 'is already on the team list',
  };
  if (m.reason === 'bad') {
    const x = S.rejected.get(m.w) || { challenged: false };
    x.challengeable = !!m.challengeable;
    if (m.shared && !x.challenged) { x.challenged = 'shared'; x.by = m.shared; }
    S.rejected.set(m.w, x);
  }
  if (S.mine.has(m.w)) { S.mine.delete(m.w); }
  if (pend) { board.result('no'); sfx.bad(); }
  if (pend || m.reason !== 'robbert') S.play.fb.textContent = `${m.w.toUpperCase()} ${msgs[m.reason] || "didn't count"}`;
  if (m.lock > 0) S.play.fb.textContent = 'Two wrong in a row. Time-out!';
  else if (m.reason === 'bad' && m.shared) S.play.fb.textContent = `${m.w.toUpperCase()} isn't in our dictionary, but ${member(m.shared)?.name || 'someone'} already challenged it: you're in on the vote`;
  renderWords(); updateScore();
}

function allyWord(m) {
  if (!S.round) return;
  if (!S.ally.has(m.w)) {
    S.ally.set(m.w, m);
    if (!S.mine.has(m.w) && S.view === 'play' && !S.ended) { sfx.ally(); haptic('tick'); }
    renderWords();
  }
}

function challenge(w) {
  const x = S.rejected.get(w);
  if (!x || x.challenged) return;
  const used = [...S.rejected.values()].filter(y => y.challenged === true).length;
  if (used >= 3) return toast('Only 3 challenges per round');
  x.challenged = true;
  S.conn.send({ t: 'challenge', w });
  sfx.gavel();
  haptic('success');
  renderWords();
}
// A word goes to the vote once, however many people entered it. Whoever asks first files it (and spends
// one of their three); everyone else who entered it is in on it for free, and gets the points too if it passes.
function challengeAck(m) {
  if (m.shared) {
    const x = (S.rejected && S.rejected.get(m.w)) || { challengeable: true };
    x.challenged = 'shared'; x.by = m.shared;
    S.rejected && S.rejected.set(m.w, x);
    renderWords();
  }
  if (!S.play || !S.play.fb) return;
  S.play.fb.textContent = m.shared
    ? `${member(m.shared)?.name || 'Someone'} challenged ${m.w.toUpperCase()}. You're in on it!`
    : `Challenge filed: ${m.w.toUpperCase()} goes to a vote after the round`;
}
const listNames = a => (a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const challengeTag = x => (x.challenged === 'shared' ? `<em>challenged by ${esc(member(x.by)?.name || 'someone')}</em>` : '<em>challenged</em>');

// Tapping an ally's word shows where it is. Ally words arrive all the time and each one redraws the list, so
// the tap is read from the list itself (finger down on a word, finger up close by) and not from the button,
// which may have been replaced in between.
function wireAllyTaps(box) {
  if (box._allyTaps) return;
  box._allyTaps = true;
  let down = null;
  box.addEventListener('pointerdown', e => {
    const b = e.target.closest && e.target.closest('.word.ally[data-w]');
    down = b ? { w: b.dataset.w, x: e.clientX, y: e.clientY, at: performance.now() } : null;
  });
  box.addEventListener('pointerup', e => {
    const d = down; down = null;
    if (!d || performance.now() - d.at > 700 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
    const a = S.ally.get(d.w);
    if (!a || !a.path || !S.play || S.mine.has(d.w)) return;
    const p = member(a.by);
    S.play.board.hint(a.path, p ? p.color : 'var(--mint)');
    haptic('tick');
  });
  box.addEventListener('pointercancel', () => { down = null; });
}

function renderWords() {
  if (!S.play || MODE === 'screen') return;
  // The list is rebuilt whenever anything changes (a server confirm, an ally's word, a rejection), so the
  // newest word only pops in the first time it's drawn; after that it just keeps its tint.
  const popNow = S.play.lastNew && S.play.popped !== S.play.lastNew;
  S.play.popped = S.play.lastNew;
  const newCls = w => (w === S.play.lastNew ? (popNow ? ' new pop' : ' new') : '');
  const box = S.play.words;
  if (S.coop) {
    const team = [...S.team.values()].reverse();
    let html = team.length ? `<div class="list-head">${icon('users', 'sm')}Team words <small>${team.length} found</small></div>` : `<div class="empty-note">${icon('sparkle')}${S.pen && S.pen.holder === S.you.id ? 'Trace the words your family calls out' : 'Spot words and shout them to whoever has the pen'}</div>`;
    html += team.map(x => { const p = member(x.by); return `<span class="word team${newCls(x.w)}">${p ? chipHTML(p, 'tiny') : ''}${esc(x.w)}</span>`; }).join('');
    const rej = [...S.rejected].filter(([w]) => !S.team.has(w)).reverse().slice(0, 6);
    if (rej.length) {
      const left = 3 - [...S.rejected.values()].filter(y => y.challenged === true).length;
      html += `<div class="list-head">${icon('gavel', 'sm')}Not in our dictionary <small>challenge it (${left} left) and everyone votes at the end</small></div>`;
      html += rej.map(([w, x]) => `<span class="word rejected"><s>${esc(w)}</s>${x.challenged ? challengeTag(x) : x.challengeable && left > 0 ? `<button class="challenge-btn" data-c="${esc(w)}">Challenge</button>` : ''}</span>`).join('');
    }
    box.innerHTML = html;
    box.querySelectorAll('[data-c]').forEach(b => { b.onclick = () => challenge(b.dataset.c); });
    S.play.count.textContent = `${S.team.size} found`;
    return;
  }
  const mine = [...S.mine.keys()].reverse();
  const ghosts = [...S.ally.values()].filter(a => !S.mine.has(a.w)).reverse();
  let html = mine.length ? `<div class="list-head">${icon('list', 'sm')}Your words</div>` : `<div class="empty-note">${icon('sparkle')}Drag across touching letters to make words</div>`;
  html += mine.map(w => {
    const x = S.mine.get(w);
    const isNew = newCls(w);
    if (x.via === 'leak') { const p = member(x.from); return `<span class="word leak${isNew}" style="--c:${p ? p.color : '#b48cff'}">${esc(w)}</span>`; }
    const a = S.ally.get(w);
    const p = a && member(a.by);
    return a ? `<span class="word ally got${isNew}" style="--c:${p ? p.color : '#fff'}">${esc(w)}</span>` : `<span class="word${isNew}">${esc(w)}</span>`;
  }).join('');
  if (ghosts.length) {
    html += `<div class="list-head">${icon('handshake', 'sm')}From your allies <small>tap to see where, then trace it</small></div>`;
    html += ghosts.map(a => {
      const p = member(a.by);
      return `<button class="word ally" style="--c:${p ? p.color : '#fff'}" data-w="${esc(a.w)}">${p ? chipHTML(p, 'tiny') : ''}${esc(a.w)}</button>`;
    }).join('');
  }
  const rej = [...S.rejected].filter(([w]) => !S.mine.has(w)).reverse().slice(0, 6);
  if (rej.length) {
    const left = 3 - [...S.rejected.values()].filter(y => y.challenged === true).length;
    html += `<div class="list-head">${icon('gavel', 'sm')}Not in our dictionary <small>challenge it (${left} left) and the family votes after the round</small></div>`;
    html += rej.map(([w, x]) => `<span class="word rejected"><s>${esc(w)}</s>${x.challenged ? challengeTag(x) : x.challengeable && left > 0 ? `<button class="challenge-btn" data-c="${esc(w)}">Challenge</button>` : ''}</span>`).join('');
  }
  if (html !== box._html) { box.innerHTML = html; box._html = html; }
  wireAllyTaps(box);
  box.querySelectorAll('[data-c]').forEach(b => { b.onclick = () => challenge(b.dataset.c); });
  S.play.count.textContent = `${S.mine.size} word${S.mine.size === 1 ? '' : 's'}`;
}

function updateScore() {
  if (!S.play || !S.play.scoreEl) return;
  if (S.coop) { S.play.scoreEl.textContent = `${S.team.size} / ${S.round.total}`; return; }
  const n = scoreOf(); S.play.scoreEl.textContent = `${n} pt${n === 1 ? '' : 's'}`;
}

// ---------------- PASS THE PEN ----------------
function penUpdate(m, quiet) {
  const prev = S.pen;
  S.pen = m;
  if (!S.play || !S.round || S.ended) return;
  const mine = S.you && m.holder === S.you.id;
  const started = S.conn.now() >= S.round.startAt;
  if (MODE !== 'screen') S.play.board.enabled = mine && started && !locked();
  if (prev && prev.turnNo !== m.turnNo && !quiet) {
    if (mine) { sfx.solo(); haptic('success'); penStamp('Your pen!'); } else sfx.whoosh();
    if (MODE !== 'screen' && !mine) S.play.board.clear();
  } else if (!prev && mine && !quiet) { sfx.solo(); haptic('success'); penStamp('Your pen!'); }
  renderPen();
  updateScore();
  if (MODE === 'screen') updatePlaySide();
}

function penStamp(text) {
  if (!S.play || !S.play.board) return;
  const b = document.createElement('div');
  b.className = 'bridge-stamp pen-stamp';
  b.innerHTML = `${text}<small>Trace what everyone calls out</small>`;
  S.play.board.fx.appendChild(b);
  setTimeout(() => b.remove(), 1500);
}

function renderPen() {
  const el = S.play && S.play.penEl;
  if (!el || !S.pen) return;
  const holder = member(S.pen.holder);
  const mine = S.you && S.pen.holder === S.you.id;
  const strikes = S.pen.dryTurns ? `<span class="strike">${S.pen.dryTurns === 1 ? 'One quiet turn: one more and the game ends' : ''}</span>` : '';
  el.innerHTML = `<div class="pen-banner ${mine ? 'mine' : ''}" style="--c:${holder ? holder.color : 'var(--sun)'}">
      ${holder ? chipHTML(holder) : ''}
      <div class="grow"><b>${mine ? 'You have the pen!' : `${esc(holder ? holder.name : 'Someone')} has the pen`}</b><small>${mine ? 'Trace what everyone calls out' : 'Call out words. Hold a letter to point at it!'}</small></div>
      ${mine ? `<button class="btn small ghost" id="passPen">Pass</button>` : ''}
    </div>
    <div class="dry-meter"><i id="dryBar"></i><span id="dryText"></span></div>${strikes}`;
  const pass = el.querySelector('#passPen');
  if (pass) pass.onclick = () => { S.conn.send({ t: 'passPen' }); haptic('tick'); };
}

function coopClock(now) {
  const p = S.play;
  if (!p || !S.pen || S.ended) { if (p && p.clock && !S.pen) p.clock.textContent = '--'; return; }
  const turnLeft = Math.max(0, S.pen.turnEndsAt - now);
  const dryLeft = Math.max(0, S.pen.dryAt - now);
  const penMs = (S.round.settings ? S.round.settings.penTime : 45) * 1000;
  const dryMs = (S.round.settings ? S.round.settings.dryTime : 15) * 1000;
  p.bar.style.transform = `scaleX(${turnLeft / penMs})`;
  const sec = Math.ceil(turnLeft / 1000);
  if (p.lastSec !== sec) { p.lastSec = sec; p.clock.textContent = fmtTime(sec); }
  const dryBar = document.getElementById('dryBar');
  if (dryBar) {
    const soon = dryLeft < turnLeft;
    dryBar.style.transform = `scaleX(${Math.min(1, dryLeft / dryMs)})`;
    dryBar.parentElement.classList.toggle('urgent', soon && dryLeft < 5000);
    const t = document.getElementById('dryText');
    const ds = Math.ceil(dryLeft / 1000);
    if (t && t._s !== ds) { t._s = ds; t.textContent = soon ? `Passes in ${ds}s without a word` : `Turn ends in ${sec}s`; }
  }
}

function coopWord(m) {
  if (!S.round || !S.coop) return;
  if (!S.team.has(m.w)) S.team.set(m.w, { w: m.w, by: m.by, pts: m.pts });
  if (S.you && m.by !== S.you.id && MODE !== 'screen') { sfx.ally(); }
  if (S.play) S.play.lastNew = m.w;
  renderWords();
  updateScore();
  if (MODE === 'screen') { sfx.blip(S.team.size % 12); updatePlaySide(); }
}

function renderScreenPlay() {
  const r = S.round;
  soundPrompt();
  document.getElementById('scoreToasts')?.remove();
  $root.innerHTML = `<div class="screen">
    <div class="left">
      <div class="row" style="width:min(80vmin,100%)"><div class="timer grow" id="timer"><i id="bar"></i></div><span class="clock" id="clock"></span>${gearHTML('tiny')}</div>
      <div class="board-wrap board-host" id="boardHost"></div>
      <div class="muted" style="font-size:2.4vmin">${r.size}×${r.size} · words of ${r.minLen}+ letters · join late at ${esc(joinURL(S.code).replace(/^https?:\/\//, ''))}</div>
    </div>
    <div class="side"><div class="chaos-hud tv" id="chaosHud"></div><div class="card stack"><h3>${S.coop ? 'Pass the Pen' : 'Words found'}</h3><div id="counts" class="stack"></div></div><div id="bananaPanel"></div></div>
  </div>`;
  const board = makeBoard(r.tiles, r.size, { blank: r.startAt > S.conn.now() });
  const host = $root.querySelector('#boardHost');
  host.appendChild(board.el);
  S.play = { board, boardHost: host, chaosHud: $root.querySelector('#chaosHud'), bar: $root.querySelector('#bar'), clock: $root.querySelector('#clock'), timer: $root.querySelector('#timer'), countsEl: $root.querySelector('#counts'), bananaEl: $root.querySelector('#bananaPanel'), shown: {} };
  wireGear($root);
  updatePlaySide();
  if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {});
}

function updatePlaySide(bump) {
  if (!S.play || !S.st) return;
  if (MODE !== 'screen') { renderWords(); return; }
  if (S.coop) {
    const holder = S.pen && member(S.pen.holder);
    const team = [...S.team.values()].reverse();
    const total = S.round.total || 1;
    S.play.countsEl.innerHTML = `
      <div class="tv-pen" style="--c:${holder ? holder.color : 'var(--sun)'}">${holder ? chipHTML(holder, 'big') : ''}<div><b>${esc(holder ? holder.name : '…')}</b><small>has the pen. Call out words!</small></div></div>
      <div class="dry-meter tv"><i id="dryBar"></i><span id="dryText"></span></div>
      <div class="team-progress"><div class="tp-bar"><i style="transform:scaleX(${S.team.size / total})"></i></div><span><b>${S.team.size}</b> of ${total} words</span></div>
      <div class="tv-team-words">${team.slice(0, 18).map(x => { const p = member(x.by); return `<span class="word team">${p ? chipHTML(p, 'tiny') : ''}${esc(x.w)}</span>`; }).join('')}</div>`;
    return;
  }
  const counts = S.st.counts || {};
  const ps = players().slice().sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0) || a.name.localeCompare(b.name));
  const el = S.play.countsEl;
  // Whoever leads Auntie JJ & Uncle T-Bone's Marathon right now wears the medal in the list.
  const maraEv = S.chaos && S.round && S.chaos.activeOf('marathon', S.conn.now() - S.round.startAt);
  const maraLead = maraEv && S.chaos.mara.get(maraEv.id);
  el.innerHTML = ps.map(p => {
    const a = p.alliance && S.st.alliances.find(x => x.id === p.alliance);
    const n = counts[p.id] || 0;
    const changed = bump && S.play.shown[p.id] !== undefined && S.play.shown[p.id] !== n;
    const split = ((S.bananaSplit || []).includes(p.id) ? '<span class="split-badge small">Banana Split</span>' : '') + (maraLead && maraLead.id === p.id ? `<span class="mara-tag">${icon('marathon', 'sm')}${maraLead.len} letters</span>` : '');
    return `<div class="screen-player" data-id="${p.id}" ${a ? `style="box-shadow:inset 4px 0 0 ${a.color}"` : ''}>${chipHTML(p, p.connected ? '' : 'off')}<span class="name">${esc(p.name)}${a ? `<br><span class="muted small" style="color:${a.color}">${esc(a.name)}</span>` : ''}${split}</span><span class="count ${changed ? 'bump' : ''}">${n}</span></div>`;
  }).join('');
  if (bump) ps.forEach(p => { const n = counts[p.id] || 0, was = S.play.shown[p.id]; if (was !== undefined && n > was) { sfx.ding(n); scoreToast(p, n); } });
  ps.forEach(p => { S.play.shown[p.id] = counts[p.id] || 0; });
  renderBananaPanel();
}

// Everyone's bananas on the big screen while Nana's BaNanagrams is on.
function renderBananaPanel() {
  const el = S.play && S.play.bananaEl;
  if (!el) return;
  const ms = S.round ? S.conn.now() - S.round.startAt : 0;
  const on = S.chaos && S.chaos.activeOf('banana', ms);
  if (!on) { el.innerHTML = ''; return; }
  const counts = S.bananaCounts || {};
  const full = (on.data && on.data.full) || 30;
  const ranked = players().slice().sort((x, y) => (counts[y.id] || 0) - (counts[x.id] || 0));
  const lead = counts[ranked[0] && ranked[0].id] || 0;
  el.innerHTML = `<div class="card stack banana-panel"><div class="panel-head">${icon('banana')}<h3>Nana's banana race</h3></div><div class="hint-line">First to put ${full} letters in their banana wins the Banana Split badge.</div>${ranked.map(p => {
    const n = counts[p.id] || 0;
    const won = (S.bananaSplit || []).includes(p.id);
    return `<div class="banana-row ${won ? 'leader' : ''}">${chipHTML(p, 'tiny')}<span class="grow">${esc(p.name)}${won ? ` ${icon('crown', 'sm')}` : ''}</span><span class="banana-mini" data-n="${Math.min(n, full)}">${bananaSVG()}</span><b>${Math.min(n, full)}/${full}</b></div>`;
  }).join('')}</div>`;
  el.querySelectorAll('.banana-mini').forEach(b => setBananaFill(b, +b.dataset.n, full));
}

// The TV pops a little toast (with a ding) every time somebody scores, so you feel everyone else finding words.
const TOAST_LINES = ['found one!', 'scores!', 'got another!', 'strikes again!', 'is cooking!', 'keeps going!'];
function scoreToast(p, n) {
  let box = document.getElementById('scoreToasts');
  if (!box) { box = document.createElement('div'); box.id = 'scoreToasts'; box.className = 'score-toasts'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'score-toast';
  t.style.setProperty('--c', p.color);
  t.innerHTML = `${chipHTML(p, 'tiny')}<b>${esc(p.name)}</b><span>${n === 1 ? 'found a word!' : TOAST_LINES[n % TOAST_LINES.length]}</span><em>${n}</em>`;
  box.prepend(t);
  [...box.children].slice(4).forEach(x => x.remove());
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, 2200);
}

// Browsers only allow sound after a click on the page, and nobody clicks the TV, so ask once.
function soundPrompt() {
  if (MODE !== 'screen' || audioReady() || document.getElementById('soundPrompt')) return;
  const b = document.createElement('button');
  b.id = 'soundPrompt';
  b.className = 'sound-prompt';
  b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4Z" fill="currentColor" fill-opacity=".25"/><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/></svg>Click anywhere to turn on sound`;
  document.body.appendChild(b);
  const gone = () => { unlock(); setTimeout(() => { if (audioReady()) b.remove(); }, 200); };
  addEventListener('pointerdown', gone);
  addEventListener('keydown', gone);
}

// The TV says who cracked G-ma's Wordle (phones show it where their blanks were).
function screenWordle(m) {
  if (MODE !== 'screen' || !S.play || S.view !== 'play') return;
  const p = m.id && member(m.id);
  sfx.fanfare();
  const t = document.createElement('div');
  t.className = 'tv-callout pop-in';
  t.style.setProperty('--c', p ? p.color : '#6aaa64');
  // (The word only shows when the whole room got it together, in Pass the Pen.)
  const word = m.word ? ` <em>${esc(m.word.toUpperCase())}</em>` : '';
  t.innerHTML = m.id ? `${p ? chipHTML(p) : ''}<span><b>${m.team ? 'The team' : esc(p ? p.name : 'Someone')}</b> got the Wordle in ${m.n}!${word}</span>` : `<span>Nobody got G-ma's Wordle. She's keeping it to herself.</span>`;
  S.play.boardHost.appendChild(t);
  setTimeout(() => t.remove(), 4500);
}

// The TV calls out a change of lead in the Marathon (who and how long, never the word), and who took the medal.
function screenMarathon(m, over) {
  if (MODE !== 'screen' || !S.play || S.view !== 'play') return;
  updatePlaySide();
  if (!over && !m.took) return;
  const p = m.id && member(m.id);
  document.querySelectorAll('.tv-callout.mara').forEach(x => x.remove());
  const t = document.createElement('div');
  t.className = 'tv-callout mara pop-in';
  t.style.setProperty('--c', p ? p.color : '#4de8f0');
  t.innerHTML = !m.id ? '<span>Nobody ran the Marathon.</span>'
    : over ? `${p ? chipHTML(p) : ''}<span><b>${esc(p ? p.name : 'Someone')}</b> wins the Marathon Medal with <em>${m.len} letters</em>!</span>`
    : `${p ? chipHTML(p) : ''}<span><b>${esc(p ? p.name : 'Someone')}</b> takes the Marathon lead: <em>${m.len} letters</em></span>`;
  S.play.boardHost.appendChild(t);
  setTimeout(() => t.remove(), over ? 4500 : 2800);
}

function screenBridge(m) {
  if (MODE !== 'screen' || !S.play || S.view !== 'play') return;
  const p = member(m.id);
  S.play.board.sweep(m.kind === 'both' ? 'var(--pink)' : 'var(--sun)');
  sfx.bridgeBig();
  const t = document.createElement('div');
  t.className = 'tv-callout pop-in';
  t.style.setProperty('--c', p ? p.color : 'var(--sun)');
  t.innerHTML = `${p ? chipHTML(p) : ''}<span><b>${esc(p ? p.name : 'Someone')}</b> ${m.kind === 'both' ? 'crossed the board both ways' : 'bridged the board'}! <em>+${m.bonus}</em></span>`;
  S.play.boardHost.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

// ---------------- CHALLENGE VOTES ----------------
let voteEl = null, voteTimer = null;
// A very long challenged word goes on two or three even rows, and its tiles shrink to fit the card.
const voteCols = n => Math.ceil(n / Math.ceil(n / 12));
function showVote(v) {
  closeVote();
  S.chaos && S.chaos.destroy();
  cancelAnimationFrame(clockRAF);
  document.querySelectorAll('.chaos-tut').forEach(x => x.remove());
  S.view = 'vote';
  const me = S.you && S.you.id;
  const canVote = v.eligible.includes(me);
  const mine = v.by.includes(me);
  const names = v.by.map(id => member(id)).filter(Boolean);
  // Everyone else who entered the same word: one vote covers them all, and none of them vote on it.
  const also = (v.also || []).map(id => member(id)).filter(Boolean);
  const inOnIt = also.some(p => p.id === me);
  voteEl = document.createElement('div');
  voteEl.className = `vote-overlay ${MODE === 'screen' ? 'tv' : 'phone'}`;
  voteEl.innerHTML = `<div class="vote-card pop-in">
    <div class="chaos-kicker">Challenge ${v.index + 1} of ${v.total}</div>
    <div class="vote-who">${names.map(p => chipHTML(p)).join('')}<span>${esc(names.map(p => p.name).join(' & '))} say${names.length === 1 ? 's' : ''}</span></div>
    <div class="vote-word" style="--n:${voteCols(v.w.length)}">${v.w.toUpperCase().split('').map(c => `<span>${c}</span>`).join('')}</div>
    <div class="muted">is a real word. Should it count?</div>
    ${also.length ? `<div class="vote-also">${also.map(p => chipHTML(p, 'tiny')).join('')}<span>Counts for ${esc(listNames(also.map(p => (p.id === me ? 'you' : p.name))))} too</span></div>` : ''}
    <div class="vote-board"></div>
    <div class="vote-bar"><i></i></div>
    <div class="vote-tally"><span class="yes">Yes <b>${v.yes}</b></span><span class="no">No <b>${v.no}</b></span></div>
    ${canVote ? `<div class="row vote-btns"><button class="btn mint grow" data-v="1">It counts</button><button class="btn grow" style="background:var(--bad);box-shadow:0 5px 0 #a3203a" data-v="0">Nope</button></div>` : `<div class="muted center">${mine ? 'Your challenge. Waiting for the family…' : inOnIt ? "Your word too, so you can't vote. Waiting for the family…" : 'Waiting for votes…'}</div>`}
  </div>`;
  document.body.appendChild(voteEl);
  const b = makeBoard(v.tiles, v.size);
  voteEl.querySelector('.vote-board').appendChild(b.el);
  setTimeout(() => b.light(v.path, { color: 'var(--sun)', step: 120 }), 300);
  voteEl.querySelectorAll('[data-v]').forEach(btn => {
    btn.onclick = () => {
      S.conn.send({ t: 'castVote', id: v.id, yes: btn.dataset.v === '1' });
      voteEl.querySelectorAll('[data-v]').forEach(x => x.classList.toggle('picked', x === btn));
      haptic('tick');
    };
  });
  const bar = voteEl.querySelector('.vote-bar i');
  const total = v.endsAt - S.conn.now();
  const tick = () => {
    if (!voteEl) return;
    const left = Math.max(0, v.endsAt - S.conn.now());
    bar.style.transform = `scaleX(${left / Math.max(1, total)})`;
    if (left > 0) voteTimer = requestAnimationFrame(tick);
  };
  tick();
  voteEl.dataset.id = v.id;
  sfx.gavel();
}
function voteTally(m) {
  if (!voteEl || voteEl.dataset.id !== m.id) return;
  voteEl.querySelector('.yes b').textContent = m.yes;
  voteEl.querySelector('.no b').textContent = m.no;
  sfx.tick(m.yes + m.no);
}
function voteResult(m) {
  if (!voteEl || voteEl.dataset.id !== m.id) return;
  const s = document.createElement('div');
  s.className = `vote-stamp ${m.accepted ? 'ok' : 'no'}`;
  const n = (m.credit || []).length;
  s.textContent = m.accepted ? (m.auto ? 'Counts! (no one to object)' : n > 1 ? `It counts for all ${n}!` : 'It counts!') : 'Overruled';
  voteEl.querySelector('.vote-card').appendChild(s);
  voteEl.querySelectorAll('[data-v]').forEach(x => { x.disabled = true; });
  sfx.gavel();
  if (m.accepted) sfx.ok(5); else sfx.bad();
}
function closeVote() {
  cancelAnimationFrame(voteTimer);
  if (voteEl) { voteEl.remove(); voteEl = null; }
}

// ---------------- RESULTS ----------------
function showResults(R) {
  clearTimeout(S.musicTimer);
  // The post-game variant of the lobby tune, under the end card (TV, or phones when there's no TV in the game).
  if (musicIsMine()) startResultsMusic(); else stopMusic(1.2);
  if (S.reveal && S.reveal.no === R.no) return;
  closeReveal();
  closeVote();
  S.chaos && S.chaos.destroy();
  cancelAnimationFrame(clockRAF);
  document.querySelectorAll('.countdown, .chaos-tut, .chaos-banner').forEach(x => x.remove());
  S.view = 'results';
  const rv = runReveal(R, {
    mode: MODE === 'screen' ? 'tv' : 'phone',
    me: S.you && S.you.id,
    isHost,
    onAgain: () => S.conn.send({ t: 'start' }),
    onLobby: () => S.conn.send({ t: 'lobby' }),
    control: msg => S.conn.send({ t: 'revealCtl', ...msg }),
    attitude: (kind, o) => S.conn.send({ t: 'attitude', kind, ...(o || {}) }),
    pref: () => prefs.show,
    onSettings: openSettings,
    brag: w => S.conn.send({ t: 'brag', w }),
  });
  rv.no = R.no;
  S.reveal = rv;
  let skip = null;
  try { skip = sessionStorage.getItem('rb:skipShow'); sessionStorage.removeItem('rb:skipShow'); } catch {}
  if (skip != null) rv.skip(); // just reloaded for an update: they already watched it
}

function closeReveal() {
  if (S.reveal) { S.reveal.close(); S.reveal = null; }
}

// ---------------- boot ----------------
window.addEventListener('robggle:open', e => {
  // The iOS app hands us a join link it was opened with.
  const code = String(e.detail || '').toUpperCase();
  if (!/^[A-Z]{4}$/.test(code) || code === S.code) return;
  if (S.code) { S.conn.send({ t: 'leave' }); S.code = null; S.you = null; S.st = null; }
  const name = store.get('rb:name', '');
  if (!name) { renderHome(); $root.querySelector('#code').value = code; toast('Pick a name, then tap Join'); return; }
  connect({ t: 'join', code, role: 'player', name });
});

// The Door Bowl studio card: once a launch in the app, once a visit on the TV screen (or ?intro=1).
(() => {
  let seen = false;
  try { seen = sessionStorage.getItem('rb:intro') === '1'; } catch {}
  const want = params.has('intro') || (!seen && (IN_APP || MODE === 'screen'));
  if (!want) return;
  try { sessionStorage.setItem('rb:intro', '1'); } catch {}
  const freezeAt = location.hostname === 'localhost' && params.has('introAt') ? +params.get('introAt') : undefined;
  import('./intro.js?v=59955ed-1796608295').then(m => m.playIntro({ freezeAt })).catch(() => {});
})();

if (MODE === 'home') renderLanding();
else if (MODE === 'screen') {
  $root.innerHTML = `<div class="wrap center" style="padding-top:20vh">${LOGO}<p class="muted">Opening a lobby…</p></div>`;
  const saved = store.get('rb:screen');
  if (saved && Date.now() - saved.at < 8 * 3600e3) connect({ t: 'join', code: saved.code, token: saved.token, role: 'screen' });
  else connect({ t: 'create', role: 'screen' });
} else {
  const code = (params.get('c') || '').toUpperCase();
  const name = store.get('rb:name', '');
  const last = store.get('rb:last');
  if (/^[A-Z]{4}$/.test(code) && name) {
    $root.innerHTML = `<div class="wrap center" style="padding-top:20vh">${LOGO}<p class="muted">Joining ${esc(code)}…</p></div>`;
    const token = last && last.code === code ? last.token : undefined;
    connect({ t: 'join', code, role: 'player', name, token });
  } else {
    renderHome();
    if (code) { $root.querySelector('#code').value = code; toast('Pick a name, then tap Join'); }
  }
}
console.log('Robggle server:', SERVER, 'build', BUILD, 'app', APP_BUILD);
refreshLatest(true).then(() => { if (appBehind() && S.view === 'home') renderHome(); });
if (location.hostname === 'localhost') window.__rb = S; // local testing only
