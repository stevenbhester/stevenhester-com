// End-of-round show: every found word gets its moment, points fly into a racing scoreboard,
// words nobody else found get stamped x2. Every device plays it at its own speed: it follows the host's
// choice until someone picks a speed (or Skip) of their own. Then bonuses, heat maps, loot-box badges, and
// good/bad sport talk, which is held back until this screen's own show is over.
import { makeBoard } from './board.js?v=ba0ade7-1796604928';
import { sfx } from './sfx.js?v=ba0ade7-1796604928';
import { haptic } from './net.js?v=ba0ade7-1796604928';
import { ICONS, UI } from './icons.js?v=ba0ade7-1796604928';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initial = n => esc((n || '?').trim().charAt(0).toUpperCase() || '?');
const CROWN = '<svg class="crown" viewBox="0 0 28 20"><path d="M2 18 L4 5 L10 11 L14 2 L18 11 L24 5 L26 18 Z" fill="#ffd23f" stroke="#b38f10" stroke-width="1.5" stroke-linejoin="round"/></svg>';
const SPEEDS = [0.5, 1, 2, 4];
// Two words shown together each get a color, on their letters and on the little board.
const PAIR_A = '#3ee0b0', PAIR_B = '#5ab0ff';
const awardIcon = ic => ICONS[ic] || UI[ic] || ICONS.trophy;

export function chipHTML(p, cls = '') {
  // A player's tile: the emoji they picked, or their initial.
  return `<span class="chip ${cls}${p.emoji ? ' emo' : ''}" style="--c:${p.color}">${p.emoji ? esc(p.emoji) : initial(p.name)}</span>`;
}

export function runReveal(R, opt) {
  const tv = opt.mode === 'tv';
  const root = document.createElement('div');
  root.className = `reveal ${tv ? 'tv' : 'phone'}`;
  const players = R.players.slice();
  const byId = Object.fromEntries(players.map(p => [p.id, p]));
  const alliances = Object.fromEntries((R.alliances || []).map(a => [a.id, a]));
  const me = opt.me;
  const coop = R.mode === 'coop';
  // The show's speed on this device: the host's, unless a speed was picked here (`own`). A standing choice
  // from the settings sheet ("always 2x", "always skip") comes in as opt.pref.
  let hostSpeed = 1, own = null;
  const standing = opt.pref ? String(opt.pref()) : 'host';
  if (SPEEDS.includes(+standing)) own = +standing;
  // 1x plays at what used to be half speed; the buttons scale from there.
  const BASE_PACE = 0.5;
  const pace = () => (own || hostSpeed) * BASE_PACE;
  let done = false, closed = false;

  const stageCol = document.createElement('div'); stageCol.className = 'stage-col';
  const stage = document.createElement('div'); stage.className = 'stage';
  stageCol.append(stage);
  const miniWrap = document.createElement('div'); miniWrap.className = 'mini';
  const mini = makeBoard(R.tiles, R.size);
  const miniLabel = document.createElement('div'); miniLabel.className = 'mini-label';
  miniWrap.append(mini.el, miniLabel);
  const scores = document.createElement('div'); scores.className = 'scores';
  const scoreCol = document.createElement('div'); scoreCol.className = 'score-col';
  scoreCol.appendChild(scores);
  const extra = document.createElement('div'); extra.className = 'extra';
  const actions = document.createElement('div'); actions.className = 'reveal-actions';
  const ctl = document.createElement('div'); ctl.className = 'speed-ctl';

  if (tv) root.append(miniWrap, stageCol, scoreCol, actions, ctl);
  else root.append(ctl, stageCol, miniWrap, scoreCol, extra, actions);
  if (tv) stageCol.appendChild(extra);
  document.body.appendChild(root);

  // ---------- speed control ----------
  // The host's buttons move everyone who is still following the host. Everyone else's buttons only change
  // their own screen; "Host" goes back to following.
  function renderCtl() {
    const gear = opt.onSettings ? `<button class="icon-btn ctl-gear" data-gear aria-label="Settings">${UI.gear}</button>` : '';
    if (done) ctl.innerHTML = gear;
    else {
      const host = opt.isHost();
      const cur = own || hostSpeed;
      ctl.innerHTML = `${host ? '' : `<button class="btn small ${own ? 'ghost' : ''}" data-follow="1">Host</button>`}${SPEEDS.map(s => `<button class="btn small ${(host || own) && s === cur ? '' : 'ghost'}${!host && !own && s === hostSpeed ? ' hosted' : ''}" data-s="${s}">${s === 0.5 ? '½' : s}×</button>`).join('')}<button class="btn small ghost" data-skip="1">Skip</button>${gear}`;
      ctl.querySelectorAll('[data-s]').forEach(b => {
        b.onclick = () => {
          if (opt.isHost()) { own = null; hostSpeed = +b.dataset.s; opt.control({ speed: hostSpeed }); } else own = +b.dataset.s;
          haptic('tick'); renderCtl();
        };
      });
      const follow = ctl.querySelector('[data-follow]');
      if (follow) follow.onclick = () => { own = null; haptic('tick'); renderCtl(); };
      ctl.querySelector('[data-skip]').onclick = () => { if (opt.isHost()) opt.control({ skip: true }); resolveSkip(); };
    }
    const g = ctl.querySelector('[data-gear]');
    if (g) g.onclick = () => opt.onSettings();
  }

  // ---------- scoreboard: a tower of letter tiles, seen edge-on, for each player ----------
  // Towers are scaled to whoever is ahead right now (at least 10 points' worth), so as someone pulls away
  // you watch the gap open up. Every word is its own piece, as thick as its points, with the word on its edge.
  const running = Object.fromEntries(players.map(p => [p.id, 0]));
  // A handicap as people read it: 12 means points added, −12 means points taken off.
  const hcpText = v => (v < 0 ? `−${Math.abs(v)}` : `${v}`);
  const signed = v => (v < 0 ? `−${Math.abs(v)}` : `+${v}`);
  let towerH = tv ? Math.max(180, Math.min(620, innerHeight * 0.6)) : Math.max(110, Math.min(250, innerHeight - 596));
  // On the TV the towers get shorter once the show is over, to make room under them for what people say:
  // the talk panel always gets a good third of the column, however small the window is.
  function tvFinalTowerH() {
    const avail = innerHeight - 0.08 * Math.min(innerWidth, innerHeight);
    const hint = scoreCol.querySelector('.tap-hint');
    const around = scores.offsetHeight - towerH + (hint ? hint.offsetHeight : 0) + 44; // names, scores, gaps
    const talk = Math.max(150, avail * 0.38);
    return Math.round(Math.max(80, Math.min(500, innerHeight * 0.36, avail - around - talk)));
  }
  const MIN_TOP = 10;
  scores.className = 'towers';
  scores.style.setProperty('--th', `${towerH}px`);
  // (Scaled to the tallest stack, which is the top score unless a minus handicap crossed some of it out.)
  const rescale = () => scores.style.setProperty('--ppx', `${(towerH / Math.max(MIN_TOP, ...Object.values(rows).map(c => c._cum || 0))).toFixed(3)}px`);
  const setTowerH = h => { towerH = h; scores.style.setProperty('--th', `${h}px`); rescale(); };
  const rows = {};
  rescale();
  const jitter = (id, i) => { const h = Math.sin(i * 12.9898 + id.charCodeAt(0) * 78.233) * 43758.5453; return h - Math.floor(h); };
  for (const p of players) {
    const col = document.createElement('div');
    col.className = 'tcol';
    const a = p.alliance && alliances[p.alliance];
    col.innerHTML = `<div class="tower" ${a ? `style="--ac:${a.color}"` : ''}>${CROWN}<div class="tiles"></div></div><div class="tsc">0</div><span class="tchip">${chipHTML(p, 'tiny')}</span><div class="tname">${esc(p.name)}</div>${R.handicap && !coop ? `<div class="thcp ${p.hcp ? (p.hcp < 0 ? 'minus' : '') : 'none'}">HCP ${hcpText(p.hcp || 0)}</div>` : ''}`;
    col.onclick = () => openPlayer(p.id);
    col.title = p.name;
    scores.appendChild(col);
    rows[p.id] = col;
    col._tiles = col.querySelector('.tiles');
    col._sc = col.querySelector('.tsc');
    col._cum = 0;
  }
  // Every scoring item, in the order the show plays them, so a skip can lay in whatever hadn't landed yet.
  // Short words first; at each length the words several people found, then the ones only one person (or
  // alliance) found. So it goes shared threes, unique threes, shared fours, unique fours, and so on.
  const order = R.words.slice().sort((a, b) => a.w.length - b.w.length || (a.solo - b.solo) || b.finders.length - a.finders.length || a.w.localeCompare(b.w));
  const laid = new Set();
  // What a word was worth to one finder: its points, plus their bridge bonus, plus their Marathon extra.
  const wordPts = (wd, id) => wd.pts + ((wd.bonus || {})[id] || 0) + ((wd.mara || {})[id] || 0);
  function itemsFor(id) {
    const p = byId[id];
    const out = [];
    for (const wd of order) if (wd.finders.includes(id)) out.push({ key: `w:${wd.w}:${id}`, pts: wordPts(wd, id), label: wd.w, cls: wd.solo ? 'solo' : '' });
    if (p.bananaBonus) out.push({ key: `banana:${id}`, pts: p.bananaBonus, label: 'banana', cls: 'solo' });
    if (p.strokes) out.push({ key: `stroke:${id}`, pts: p.strokes, label: 'handicap', cls: p.strokes < 0 ? 'minus' : 'stroke' });
    (R.fun || []).forEach((a, k) => { if (a.winners.some(w => w.id === id)) out.push({ key: `fun:${k}:${id}`, pts: a.pts, label: a.title, cls: 'fun' }); });
    return out;
  }
  // Adds one piece to a tower and its points to the score.
  function score(id, pts, label, { instant = false, cls = '', key } = {}) {
    const col = rows[id];
    if (!col || !pts || (key && laid.has(key))) return;
    if (key) laid.add(key);
    if (pts < 0) {
      // Points taken off (a minus handicap): the top of the stack gets knocked off. The pieces on top turn
      // red and tumble away, the tower drops to what's left, and a red cut line marks how much went.
      const total = Math.min(-pts, running[id]);
      if (total <= 0) return;
      let take = total;
      const gone = [];
      const pieces = [...col._tiles.children].filter(x => !x.classList.contains('cut'));
      for (let k = pieces.length - 1; k >= 0 && take > 0; k--) {
        const x = pieces[k];
        const p = +x.style.getPropertyValue('--pts') || 0;
        if (p <= take) { take -= p; gone.push(x); }
        else { x.style.setProperty('--pts', p - take); take = 0; } // a piece cut part-way just gets thinner
      }
      col._cum -= total;
      running[id] -= total;
      const settle = () => {
        gone.forEach(x => x.remove());
        const cut = document.createElement('i');
        cut.className = 'cut';
        cut.style.cssText = `--cum:${col._cum};--pts:0`;
        cut.innerHTML = `<span>HCP −${total}</span>`;
        col._tiles.appendChild(cut);
        col.style.setProperty('--ct', col._cum);
        col.classList.add('docked');
        col._sc.textContent = running[id];
        rescale();
        col.classList.remove('hit'); void col.offsetWidth; col.classList.add('hit');
      };
      if (instant) return settle();
      gone.forEach((x, n) => {
        x.classList.remove('drop');
        x.style.setProperty('--dir', n % 2 ? 1 : -1);
        x.style.animationDelay = `${n * 70}ms`;
        x.classList.add('knocked');
      });
      col.classList.add('chopping');
      sfx.chop(gone.length);
      setTimeout(() => { col.classList.remove('chopping'); settle(); }, 480 + gone.length * 70);
      return;
    }
    const i = col._tiles.children.length;
    const t = document.createElement('i');
    t.style.cssText = `--cum:${col._cum};--pts:${pts};--jx:${((jitter(id, i) - 0.5) * 4).toFixed(1)}px;--rot:${((jitter(id, i + 99) - 0.5) * 3).toFixed(1)}deg`;
    t.className = `${cls}${instant ? '' : ' drop'}`;
    if (label) {
      // Long award names go on two lines (split at the space nearest the middle), then shrink to the piece's width.
      const text = String(label).toUpperCase();
      let lines = [text];
      if (text.length > 11 && text.includes(' ')) {
        const cuts = [...text].map((c, k) => (c === ' ' ? k : -1)).filter(k => k > 0);
        const cut = cuts.reduce((a, b) => (Math.abs(b - text.length / 2) < Math.abs(a - text.length / 2) ? b : a));
        lines = [text.slice(0, cut), text.slice(cut + 1)];
      }
      t.innerHTML = `<span style="--chars:${Math.max(...lines.map(x => x.length))};--lines:${lines.length}">${lines.map(esc).join('<br>')}</span>`;
    }
    col._tiles.appendChild(t);
    col._cum += pts;
    col.style.setProperty('--ct', col._cum);
    running[id] += pts;
    col._sc.textContent = running[id];
    rescale();
    col.classList.remove('hit'); void col.offsetWidth; col.classList.add('hit');
  }
  const ranked = () => players.slice().sort((a, b) => running[b.id] - running[a.id] || a.name.localeCompare(b.name));

  // The Marathon Medal (longest word of Auntie JJ & Uncle T-Bone's Marathon) hangs by the winner's tile.
  const medals = [...new Map((R.marathon || []).filter(x => byId[x.id]).sort((a, b) => a.len - b.len).map(x => [x.id, x])).values()];
  const medaled = new Set();
  function giveMedal(id, instant) {
    const col = rows[id];
    if (!col || medaled.has(id)) return;
    medaled.add(id);
    const m = document.createElement('span');
    m.className = `tmedal${instant ? '' : ' drop'}`;
    m.innerHTML = ICONS.medal;
    m.title = 'Marathon Medal';
    col.querySelector('.tchip').appendChild(m);
    col.classList.add('medalist');
    if (!instant) { col.classList.remove('hit'); void col.offsetWidth; col.classList.add('hit'); }
  }

  // ---------- timing that follows the host's speed ----------
  let resolveSkip;
  const skipped = new Promise(r => { resolveSkip = r; });
  const wait = ms => new Promise(res => {
    let left = ms, last = performance.now();
    const step = () => {
      if (done) return res();
      const now = performance.now();
      left -= (now - last) * pace(); last = now;
      if (left <= 0) res(); else setTimeout(step, 25);
    };
    step();
  });

  // ---------- word card ----------
  function showBeat(beat, i) {
    if (i === 0) stage.innerHTML = '';
    stage.querySelectorAll('.wordcard, .wordpair, .stamp').forEach(x => x.remove());
    if (beat.length === 1) return [showCard(beat[0], i, stage, 1)];
    const pair = document.createElement('div');
    pair.className = 'wordpair';
    stage.appendChild(pair);
    const cards = beat.map((wd, j) => {
      if (j) pair.insertAdjacentHTML('beforeend', '<div class="pair-div"></div>');
      const c = showCard(wd, i, pair, 2);
      c.classList.add(j ? 'pb' : 'pa');
      return c;
    });
    // Each word lights in its own color on the little board; shared tiles get stripes of both.
    mini.lightPair(beat[0].path || [], beat[1].path || [], { ca: PAIR_A, cb: PAIR_B, step: 40 / pace() });
    return cards;
  }

  // One tile size for the whole show, so every word sits at the same height. It's set once the words are
  // lined up: big enough for the longest word (up to eight letters) and for the widest pair shown side by
  // side. Only a word longer than that shrinks to fit.
  let tileSize = 0;
  const GAP = 5, PAIR_GAP = 31; // 14px either side of a 3px divider
  const fitRow = (letters, cards = 1) => ((stage.clientWidth || 300) - 12 - (cards - 1) * PAIR_GAP - (letters - cards) * GAP) / letters;
  function sizeTiles(beats) {
    const longest = Math.min(8, Math.max(3, ...beats.flat().map(wd => wd.w.length)));
    const widestPair = Math.max(0, ...beats.filter(b => b.length === 2).map(b => b[0].w.length + b[1].w.length));
    tileSize = Math.min(tv ? 84 : 44, fitRow(longest), widestPair ? fitRow(widestPair, 2) : Infinity);
  }
  const letterSize = len => Math.min(tileSize || fitRow(Math.max(len, 5)), fitRow(len));

  function showCard(wd, i, host, share) {
    const card = document.createElement('div');
    card.className = 'wordcard' + (wd.solo ? ' solo' : '');
    card.style.setProperty('--ls', `${letterSize(wd.w.length)}px`);
    const letters = wd.w.toUpperCase().split('').map((c, k) => `<span style="--i:${k}">${c}</span>`).join('');
    const pts = wd.solo ? `+${wd.base} <span style="color:var(--sun)">×${R.soloMult}</span>` : `+${wd.pts}`;
    const tags = [];
    const bonusIds = Object.keys(wd.bonus || {});
    if (bonusIds.length) tags.push(`<span class="wtag bridge">+${Math.max(...Object.values(wd.bonus))} bridge</span>`);
    const maraPts = Object.values(wd.mara || {});
    if (maraPts.length) tags.push(`<span class="wtag mara">+${Math.max(...maraPts)} marathon</span>`);
    const vias = Object.values(wd.via || {});
    if (vias.includes('challenge')) tags.push('<span class="wtag vote">voted in</span>');
    if (vias.includes('leak')) tags.push('<span class="wtag leak">leaked</span>');
    if (vias.includes('copy')) tags.push('<span class="wtag copy">ally copy</span>');
    if (wd.naughty) tags.push('<span class="wtag naughty">naughty!</span>');
    const finders = wd.finders.map((id, k) => byId[id] ? chipHTML(byId[id], wd.via && wd.via[id] === 'leak' ? 'leaked' : '').replace('style="--c:', `style="--i:${k};--c:`) : '').join('');
    // Every row is always there (tags may be empty) so the letters never move between words.
    card.innerHTML = `<div class="letters">${letters}</div><div class="pts-row"><div class="pts">${pts}</div></div><div class="wtags">${tags.join('')}</div><div class="finders">${finders}</div>`;
    host.appendChild(card);
    const color = wd.solo ? 'var(--sun)' : wd.finders.length === 1 && byId[wd.finders[0]] ? byId[wd.finders[0]].color : 'var(--mint)';
    if (wd.path && share === 1) mini.light(wd.path, { color, step: Math.min(70, 300 / wd.path.length) / pace() });
    if (!wd.solo) sfx.blip(i); // a word only one person found gets its own note when the stamp lands
    if (bonusIds.length) setTimeout(() => sfx.bridge(), 200);
    return card;
  }

  function fly(fromEl, id, amount, cls = '', label = '', key = '') {
    const row = rows[id];
    if (!row || !fromEl) return;
    const from = fromEl.getBoundingClientRect();
    const to = row._sc.getBoundingClientRect();
    const f = document.createElement('div');
    f.className = 'flyer ' + cls;
    f.textContent = signed(amount);
    f.style.left = `${from.left + from.width / 2 - 16}px`;
    f.style.top = `${from.top}px`;
    document.body.appendChild(f);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      f.style.transitionDuration = `${0.55 / Math.min(pace(), 2)}s`;
      f.style.transform = `translate(${to.left - from.left - from.width / 2 + 16}px, ${to.top - from.top}px) scale(0.7)`;
      f.style.opacity = '0.2';
    }));
    setTimeout(() => { f.remove(); if (!done) score(id, amount, label, { cls, key }); }, 560 / Math.min(pace(), 2));
  }

  let uniques = 0;
  function soloStamp(wd, dur, card) {
    const by = wd.soloBy || {};
    let who;
    if (by.alliance && alliances[by.alliance]) who = `Only ${esc(alliances[by.alliance].name)}!`;
    else if (wd.finders.length === 1 && wd.finders[0] === me) who = 'Only you!';
    else if (wd.finders.length === 1 && byId[wd.finders[0]]) who = `Only ${esc(byId[wd.finders[0]].name)}!`;
    else who = 'Solo!';
    const s = document.createElement('div');
    s.className = 'stamp';
    s.innerHTML = `${who}<small>×${R.soloMult} points</small>`;
    // It lands beside the points, in a row that's always there, so it never covers the word.
    (card ? card.querySelector('.pts-row') : stage).appendChild(s);
    burst(stage, 26);
    sfx.unique(uniques++);
    if (wd.finders.includes(me)) haptic('success');
    setTimeout(() => s.remove(), Math.min(2800, dur / pace()));
  }

  let teamBar = null, teamFound = 0;
  async function sequence() {
    stage.innerHTML = `<div class="title-stamp">${R.mode === 'coop' ? 'PENS DOWN!' : "TIME'S UP!"}</div>`;
    if (R.mode === 'coop') {
      teamBar = document.createElement('div');
      teamBar.className = 'team-progress reveal-team';
      teamBar.innerHTML = `<div class="tp-bar"><i style="transform:scaleX(0)"></i></div><span><b>0</b> of ${R.coop.possible} words found together</span>`;
      stageCol.prepend(teamBar);
    }
    sfx.stamp();
    await Promise.race([wait(1100), skipped]);
    const words = order;
    if (!words.length) {
      stage.innerHTML = `<div class="title-stamp" style="font-size:32px">Nobody found a single word?!</div>`;
      await Promise.race([wait(1600), skipped]);
      return;
    }
    // Short words several people found go two at a time; long shared words and words only one person
    // found each get their own moment. Longer words and solos get more time; about 20-60s at 1x.
    const pairable = wd => wd.finders.length >= 2 && !wd.solo && wd.w.length <= 4;
    const beats = [];
    for (let i = 0; i < words.length; i++) {
      if (pairable(words[i]) && i + 1 < words.length && pairable(words[i + 1])) { beats.push([words[i], words[i + 1]]); i++; }
      else beats.push([words[i]]);
    }
    const N = beats.length;
    sizeTiles(beats);
    const weightOf = (b, i) => b.reduce((s, wd) => s + 0.7 + 0.18 * (wd.w.length - 3) + (wd.solo ? 0.7 : 0), 0) / (b.length === 2 ? 1.5 : 1) + (i >= N - 3 ? 0.9 : 0);
    const total = Math.min(30000, Math.max(7000, N * 650));
    const wsum = beats.reduce((s, b, i) => s + weightOf(b, i), 0);
    for (let i = 0; i < N; i++) {
      if (done) return;
      const beat = beats[i];
      const dur = Math.max(320, (total * weightOf(beat, i)) / wsum);
      const cards = showBeat(beat, i);
      const lead = Math.min(260, dur * 0.35);
      await Promise.race([wait(lead), skipped]);
      if (done) return;
      beat.forEach((wd, j) => {
        for (const id of wd.finders) fly(cards[j].querySelector('.pts'), id, wordPts(wd, id), wd.solo ? 'solo' : '', wd.w, `w:${wd.w}:${id}`);
        if (wd.solo) soloStamp(wd, dur, cards[j]);
      });
      await Promise.race([wait(dur - lead), skipped]);
      if (done) return;
      cards.forEach(c => c.classList.add('out'));
      if (teamBar) { teamFound += beat.length; teamBar.querySelector('i').style.transform = `scaleX(${teamFound / Math.max(1, R.coop.possible)})`; teamBar.querySelector('b').textContent = teamFound; }
    }
    await Promise.race([wait(500), skipped]);
    // The Marathon Medal: who had the longest word while Auntie JJ & Uncle T-Bone's Marathon was on.
    for (const x of medals) {
      if (done) return;
      const p = byId[x.id];
      mini.unlight();
      stage.innerHTML = `<div class="bonus-card medal-card pop-in"><div class="medal-big">${ICONS.medal}</div><div class="bonus-title">Marathon Medal</div><div class="medal-who">${chipHTML(p, 'big')}<b>${esc(p.name)}${x.id === me ? ' (you!)' : ''}</b></div><div class="muted">Longest word of Auntie JJ &amp; Uncle T-Bone's Marathon: ${x.len} letters</div></div>`;
      sfx.bell(true);
      burst(stage, 22);
      if (x.id === me) haptic('success');
      await Promise.race([wait(900), skipped]);
      if (done) return;
      giveMedal(x.id);
      await Promise.race([wait(1500), skipped]);
    }
    // Bonuses that land after the words.
    const banana = players.filter(p => p.bananaBonus);
    if (banana.length && !done) {
      stage.innerHTML = `<div class="bonus-card pop-in"><div class="bonus-title">Banana Split!</div><div class="muted">Fullest banana: +10% of the round</div><div class="finders">${banana.map(p => chipHTML(p)).join('')}</div></div>`;
      sfx.solo();
      await Promise.race([wait(500), skipped]);
      banana.forEach(p => fly(stage.querySelector('.bonus-card'), p.id, p.bananaBonus, 'solo', 'banana', `banana:${p.id}`));
      await Promise.race([wait(1500), skipped]);
    }
    const strokes = players.filter(p => p.strokes);
    if (strokes.length && !done) {
      stage.innerHTML = `<div class="bonus-card pop-in"><div class="bonus-title">Handicap strokes</div><div class="muted">${strokes.some(p => p.strokes < 0) ? 'Golf rules: points back if you usually trail, points off if you usually run away with it' : 'Golf rules: everyone gets their usual gap back'}</div><div class="stroke-list">${strokes.map(p => `<div class="row">${chipHTML(p, 'tiny')}<span class="grow">${esc(p.name)}</span><span class="muted small">HCP ${hcpText(p.hcp)}</span><b class="${p.strokes < 0 ? 'minus' : ''}">${signed(p.strokes)}</b></div>`).join('')}</div></div>`;
      sfx.coin();
      await Promise.race([wait(600), skipped]);
      strokes.forEach(p => fly(stage.querySelector('.bonus-card'), p.id, p.strokes, p.strokes < 0 ? 'minus' : 'stroke', 'handicap', `stroke:${p.id}`));
      await Promise.race([wait(1600), skipped]);
    }
    await funAwards();
  }

  // ---------- for-fun awards: each one is a box that shakes, then bursts open on the winner ----------
  async function funAwards() {
    const fun = R.fun || [];
    if (!fun.length || done) return;
    mini.unlight();
    stage.innerHTML = `<div class="title-stamp fun-stamp">BONUS AWARDS!</div>`;
    sfx.stamp();
    await Promise.race([wait(900), skipped]);
    for (let k = 0; k < fun.length; k++) {
      if (done) return;
      const a = fun[k];
      stage.innerHTML = `<div class="award-reveal">
        <div class="aw-count">Award ${k + 1} of ${fun.length}</div>
        <div class="aw-title"><span class="aw-ic">${awardIcon(a.icon)}</span>${esc(a.title)}</div>
        <div class="aw-blurb">${esc(a.blurb)}</div>
        <div class="aw-stage"><div class="loot-box aw-box shaking" style="--c:var(--hot)"><div class="lid"></div><div class="body"></div><div class="ribbon"></div></div><div class="aw-winners"></div></div>
      </div>`;
      const box = stage.querySelector('.aw-box');
      // Drumroll: ticks that climb while the box rattles harder.
      for (let t = 0; t < 7; t++) {
        if (done) return;
        sfx.tick(t + 2);
        if (t === 4) box.classList.add('frantic');
        await Promise.race([wait(t < 4 ? 150 : 100), skipped]);
      }
      if (done) return;
      box.classList.add('open');
      sfx.box();
      burst(stage.querySelector('.aw-stage'), 40);
      const host = stage.querySelector('.aw-winners');
      host.innerHTML = a.winners.map((wnr, j) => {
        const p = byId[wnr.id];
        return p ? `<div class="aw-winner" style="--c:${p.color};--i:${j}" data-id="${p.id}">${chipHTML(p, 'big')}<div><div class="aw-name">${esc(p.name)}${wnr.id === me ? ' (you!)' : ''}</div><div class="aw-detail">${esc(wnr.detail)}</div></div><div class="aw-pts">+${a.pts}</div></div>` : '';
      }).join('');
      if (a.winners.some(wnr => wnr.id === me)) haptic('success');
      setTimeout(() => box.remove(), 600);
      await Promise.race([wait(450), skipped]);
      if (done) return;
      host.querySelectorAll('.aw-winner').forEach(el => fly(el.querySelector('.aw-pts'), el.dataset.id, a.pts, 'fun', a.title, `fun:${k}:${el.dataset.id}`));
      sfx.coin();
      await Promise.race([wait(1300), skipped]);
    }
  }

  // ---------- collapsible sections (each player's open/closed choice is remembered) ----------
  const PREF = 'rb:sections';
  const prefs = () => { try { return JSON.parse(localStorage.getItem(PREF)) || {}; } catch { return {}; } };
  const savePref = (k, open) => { try { const p = prefs(); p[k] = open; localStorage.setItem(PREF, JSON.stringify(p)); } catch {} };
  function sectionHTML(key, title, ic, body, defOpen, badge = '') {
    const p = prefs();
    const open = key in p ? p[key] : defOpen;
    return `<section class="pg-sec ${open ? 'open' : ''}" data-sec="${key}">
      <button class="pg-head"><span class="pg-ic">${UI[ic] || ICONS[ic] || ''}</span><span class="grow">${title}</span>${badge}<span class="chev">${UI.chev}</span></button>
      <div class="pg-body">${body}</div></section>`;
  }
  function wireSections(scope) {
    scope.querySelectorAll('.pg-sec > .pg-head').forEach(h => {
      h.onclick = () => {
        const sec = h.parentElement;
        const open = !sec.classList.contains('open');
        sec.classList.toggle('open', open);
        savePref(sec.dataset.sec, open);
        if (open) sec.dispatchEvent(new CustomEvent('opened'));
        haptic('tick');
      };
    });
  }

  function heatBoards(host, id) {
    if (!host || host.dataset.built) return;
    host.dataset.built = '1';
    const all = R.heat ? R.heat.all : new Array(R.tiles.length).fill(0);
    const own = R.heat && R.heat.by && R.heat.by[id] ? R.heat.by[id] : new Array(R.tiles.length).fill(0);
    const b1 = makeBoard(R.tiles, R.size); b1.heat(own, 'mint');
    const b2 = makeBoard(R.tiles, R.size); b2.heat(all, 'hot');
    const who = byId[id];
    host.innerHTML = `<div class="heat-row"><div class="heat-box"><div data-h="1"></div><div class="mini-label">${id === me ? 'Your letters' : `${esc(who ? who.name : '')}'s letters`}</div></div><div class="heat-box"><div data-h="2"></div><div class="mini-label">Everyone's letters</div></div></div>`;
    host.querySelector('[data-h="1"]').appendChild(b1.el);
    host.querySelector('[data-h="2"]').appendChild(b2.el);
  }
  function wireHeat(scope, id) {
    const sec = scope.querySelector('[data-sec="heat"], [data-sec="p-heat"]');
    if (!sec) return;
    const build = () => heatBoards(sec.querySelector('.heat-host'), id);
    if (sec.classList.contains('open')) build();
    sec.addEventListener('opened', build);
  }

  function badgeCard(b, k) {
    return `<div class="badge-card ${b.tone}" style="--i:${k}"><div class="badge-icon">${ICONS[b.icon] || ICONS.ribbon}</div><div><div class="badge-title">${esc(b.title)}</div><div class="badge-desc">${esc(b.desc)}</div></div></div>`;
  }

  function marqueeHTML() {
    if (!R.missed || !R.missed.length) return '';
    const items = R.missed.map(m => `<span>${esc(m.w.toUpperCase())}</span>`).join('<i>·</i>');
    return `<div class="marquee"><span class="mq-label">${UI.eye}Nobody found</span><div class="mq-track"><div class="mq-inner">${items}<i>·</i>${items}<i>·</i></div></div></div>`;
  }

  function coopRating(pct) {
    if (pct >= 75) return 'Legendary word nerds!';
    if (pct >= 50) return 'Dictionary dream team!';
    if (pct >= 30) return 'Solid team effort!';
    if (pct >= 15) return 'Warming up!';
    return 'Room to grow!';
  }

  function finish() {
    if (done) return;
    done = true;
    renderCtl();
    mini.unlight();
    document.querySelectorAll('.flyer').forEach(f => f.remove());
    root.classList.add('final-state');
    if (teamBar) { teamBar.remove(); teamBar = null; }
    // Whatever didn't land yet (a skip), lay straight in.
    for (const p of players) {
      for (const it of itemsFor(p.id)) score(p.id, it.pts, it.label, { instant: true, cls: it.cls, key: it.key });
      if (running[p.id] < p.round) score(p.id, p.round - running[p.id], 'bonus', { instant: true });
    }
    medals.forEach(x => giveMedal(x.id, true));
    // Now (and only now) what people have been saying may show: after the fanfare has had its moment.
    talkOpenAt = performance.now() + (tv ? 1800 : 2600);
    setTimeout(pumpTalk, tv ? 1850 : 2650);
    const order = ranked();
    const top = order[0];
    const tied = order.filter(p => p.round === top.round);
    if (!coop && top && top.round > 0) tied.forEach(p => rows[p.id].classList.add('winner'));

    // Header: the result and a few fact chips.
    const facts = [];
    let title;
    if (coop) {
      const pct = Math.round((R.coop.found / Math.max(1, R.coop.possible)) * 100);
      title = coopRating(pct);
      facts.push(`${UI.users}<b>${R.coop.found}</b> of ${R.coop.possible} words (${pct}%)`);
      facts.push(`${UI.pencil}Pen passed ${R.coop.passes} time${R.coop.passes === 1 ? '' : 's'}`);
      facts.push(`${UI.star}<b>${R.coop.points}</b> team points`);
    } else {
      title = !top || top.round === 0 ? 'Nobody scored!' : tied.length > 1 ? "It's a tie!" : `${esc(top.name)} wins!`;
      facts.push(`${UI.list}<b>${R.words.length}</b> of ${R.possible} words found`);
    }
    if (R.best) facts.push(`${UI.star}Best: <b>${esc(R.best.w.toUpperCase())}</b>`);
    if (!coop && R.no > 1) facts.push(`${UI.crown}Totals: ${players.slice().sort((a, b) => b.total - a.total).slice(0, 3).map(p => `${esc(p.name)} <b>${p.total}</b>`).join(', ')}`);
    if ((R.fun || []).length) facts.push(`${ICONS.trophy}${R.fun.length} bonus awards`);
    (R.alliances || []).forEach(a => facts.push(`<span style="color:${a.color}">${UI.handshake}</span>${esc(a.name)} <b>${a.round}</b>`));
    const nextHcp = R.handicap && !coop
      ? `<div class="hcp-next"><div class="hcp-next-head">${UI.flag}Handicap next round</div><div class="hcp-next-list">${players.slice().sort((a, b) => (b.nextHcp || 0) - (a.nextHcp || 0) || a.name.localeCompare(b.name)).map(p => `<span class="hcp-next-item ${p.nextHcp ? (p.nextHcp < 0 ? 'minus' : '') : 'none'}">${chipHTML(p, 'tiny')}<span class="hn-name">${esc(p.name)}</span><b>${hcpText(p.nextHcp || 0)}</b></span>`).join('')}</div></div>`
      : '';
    stage.innerHTML = `<div class="pg-top"><div class="pg-title">${title}</div><div class="fact-chips">${facts.map(f => `<span class="fact">${f}</span>`).join('')}</div>${nextHcp}</div>`;
    sfx.fanfare();
    confetti(!coop && top && tied.length === 1 ? top.color : null);
    if (!coop && tied.some(p => p.id === me)) haptic('success');

    // The whole board's heat map stays on the TV; phones keep theirs in a section.
    mini.heat(R.heat ? R.heat.all : new Array(R.tiles.length).fill(0), 'hot');
    miniLabel.textContent = 'Letters everyone used';
    if (!tv) miniWrap.classList.add('hidden');
    scoreCol.insertAdjacentHTML('beforeend', `<div class="tap-hint">${UI.eye}Tap a player to see their round</div>`);

    if (tv) {
      extra.innerHTML = `${marqueeHTML()}${funListHTML('tv')}<div class="tv-badges">${players.map(p => `<div class="tv-badge-row">${chipHTML(p, 'tiny')}<b>${esc(p.name)}</b>${(R.badges[p.id] || []).map(b => `<span class="mini-badge ${b.tone}">${ICONS[b.icon] || ''}${esc(b.title)}</span>`).join('')}</div>`).join('')}</div>`;
    } else {
      const mine = byId[me];
      const sections = [];
      if (mine) sections.push(sectionHTML('badges', 'Your badges', 'ribbon', '<div class="loot-host"></div>', true, `<span class="count-pill">${(R.badges[me] || []).length}</span>`));
      if ((R.fun || []).length) sections.push(sectionHTML('fun', 'Bonus awards', 'trophy', funListHTML('phone'), true, `<span class="count-pill">${R.fun.length}</span>`));
      if (mine && !coop) sections.push(sectionHTML('react', 'Your reaction', 'chat', attitudeHTML(), true));
      sections.push(sectionHTML('talk', coop ? 'Team chatter' : 'Trash talk', 'chat', '<div class="banter-feed"><div class="empty-line">Nobody has said anything yet…</div></div>', true));
      const myWords = mine ? ownWords(me) : [];
      if (mine) sections.push(sectionHTML('mywords', 'Your words', 'list', myWords.length ? `<div class="hint-line">Tap a word to brag about it</div><div class="sheet-words brag-words">${myWords.map(w => `<button class="word ${w.solo ? 'solo' : ''}" data-brag="${esc(w.w)}">${esc(w.w)}<small>+${w.pts}</small></button>`).join('')}</div>` : '<div class="empty-line">No words this round.</div>', true, `<span class="count-pill">${myWords.length}</span>`));
      if (mine) sections.push(sectionHTML('heat', 'Your letters', 'grid', '<div class="heat-host"></div>', false));
      extra.innerHTML = marqueeHTML() + sections.join('');
      wireSections(extra);
      wireHeat(extra, me);
      wireAttitude();
      wireBrag();
      setTimeout(() => openLoot(extra.querySelector('.loot-host'), me), 900);
    }
    renderActions();
    if (tv) setTowerH(tvFinalTowerH());
  }

  // A player's own words (not ones leaked to them), longest first.
  function ownWords(id) {
    return R.words.filter(w => w.finders.includes(id) && (!w.via || w.via[id] !== 'leak')).sort((a, b) => b.w.length - a.w.length || (b.solo - a.solo) || a.w.localeCompare(b.w));
  }
  function wireBrag() {
    extra.querySelectorAll('[data-brag]').forEach(b => {
      b.onclick = () => {
        if (b.classList.contains('bragged')) return;
        b.classList.add('bragged');
        opt.brag && opt.brag(b.dataset.brag);
        haptic('tick');
        // Bring the trash talk into view so you see it land.
        const talk = extra.querySelector('[data-sec="talk"]');
        if (talk && !talk.classList.contains('open')) talk.querySelector('.pg-head').click();
        talk && talk.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      };
    });
  }
  function funListHTML(where) {
    const fun = R.fun || [];
    if (!fun.length) return '';
    return `<div class="fun-list ${where}">${fun.map(a => `<div class="fun-row"><span class="aw-ic">${awardIcon(a.icon)}</span><div class="grow"><b>${esc(a.title)}</b><small>${a.winners.map(wnr => `${esc(byId[wnr.id] ? byId[wnr.id].name : '?')}: ${esc(wnr.detail)}`).join(' · ')}</small></div><span class="fun-who">${a.winners.map(wnr => (byId[wnr.id] ? chipHTML(byId[wnr.id], 'tiny') : '')).join('')}</span><b class="fun-pts">+${a.pts}</b></div>`).join('')}</div>`;
  }

  async function openLoot(host, id) {
    if (!host || !R.badges) return;
    const p = byId[id];
    const list = R.badges[id] || [];
    const box = document.createElement('div');
    box.className = 'loot';
    box.innerHTML = `<div class="loot-box" style="--c:${p ? p.color : 'var(--hot)'}"><div class="lid"></div><div class="body"></div><div class="ribbon"></div></div><div class="loot-cards"></div>`;
    host.appendChild(box);
    const lb = box.querySelector('.loot-box');
    const open = () => {
      if (lb.classList.contains('open')) return;
      lb.classList.add('open');
      sfx.box();
      burst(box, 30);
      haptic('success');
      box.querySelector('.loot-cards').innerHTML = list.map(badgeCard).join('');
      if (list.some(b => b.key === 'kitkat')) setTimeout(() => sfx.ice(), 450);
      setTimeout(() => lb.remove(), 600);
    };
    lb.classList.add('shaking');
    lb.onclick = open;
    await new Promise(r => setTimeout(r, 1000));
    open();
  }

  // ---------- another player's round ----------
  function openPlayer(id) {
    if (!done) return;
    const p = byId[id];
    if (!p) return;
    document.querySelector('.pg-sheet')?.remove();
    const rank = players.slice().sort((a, b) => b.round - a.round).findIndex(x => x.id === id) + 1;
    const theirs = R.words.filter(w => w.finders.includes(id) && (!w.via || w.via[id] !== 'leak')).sort((a, b) => b.w.length - a.w.length);
    const sheet = document.createElement('div');
    sheet.className = `pg-sheet ${tv ? 'tv' : ''}`;
    sheet.innerHTML = `<div class="pg-sheet-card">
      <div class="pg-sheet-head">${chipHTML(p, 'big')}<div class="grow"><div class="pg-sheet-name">${esc(p.name)}${id === me ? ' (you)' : ''}</div><div class="hint-line">${coop ? `${p.round} points written` : `#${rank} · ${p.round} points`} · ${p.words} word${p.words === 1 ? '' : 's'}${p.solos ? ` · ${p.solos} only they found` : ''}</div></div><button class="icon-btn" data-close>${UI.x}</button></div>
      <div class="pg-sheet-body">
        ${sectionHTML('p-badges', 'Badges', 'ribbon', `<div class="stack">${(R.badges[id] || []).map(badgeCard).join('')}</div>`, true)}
        ${sectionHTML('p-words', 'Words', 'list', theirs.length ? `<div class="sheet-words">${theirs.map(w => `<span class="word ${w.solo ? 'solo' : ''}">${esc(w.w)}</span>`).join('')}</div>` : '<div class="empty-line">No words this round.</div>', true, `<span class="count-pill">${theirs.length}</span>`)}
        ${sectionHTML('p-heat', 'Letters', 'grid', '<div class="heat-host"></div>', false)}
      </div></div>`;
    document.body.appendChild(sheet);
    wireSections(sheet);
    wireHeat(sheet, id);
    const close = () => sheet.remove();
    sheet.querySelector('[data-close]').onclick = close;
    sheet.onclick = e => { if (e.target === sheet) close(); };
    haptic('tick');
  }

  // ---------- good / bad sport ----------
  // Tap a button to say a line. Hold it to go way over the top: a wheel of the other players opens around
  // your thumb, and sliding onto one of them aims the line at that person (let go in the middle for everyone).
  function attitudeHTML() {
    const mineP = byId[me];
    if (!mineP) return '';
    const ranked = players.slice().sort((a, b) => b.round - a.round);
    const won = mineP.round === ranked[0].round && mineP.round > 0;
    const others = players.length > 1;
    return `<div class="row attitude"><button class="btn small mint grow" data-att="good">${won ? 'Gracious winner' : 'Good sport'}</button><button class="btn small grow" data-att="bad">${won ? 'Sore winner' : 'Sore loser'}</button></div>
      <div class="hint-line att-hint">Tap to say it. <b>Hold</b> to go way over the top${others ? ', then slide to someone to aim it right at them' : ''}.</div>`;
  }
  const HOLD_MS = 320;
  function wireAttitude() {
    const others = players.filter(p => p.id !== me);
    extra.querySelectorAll('[data-att]').forEach(b => {
      const kind = b.dataset.att;
      let hold = null; // the press in progress: { id, x, y, timer, wheel }
      const say = o => {
        opt.attitude(kind, o);
        b.classList.add('picked');
        setTimeout(() => b.classList.remove('picked'), 2500);
      };
      const end = (send, e) => {
        const h = hold;
        hold = null;
        if (!h) return;
        clearTimeout(h.timer);
        b.classList.remove('charging');
        try { b.releasePointerCapture(h.id); } catch {}
        if (h.wheel) {
          const target = h.wheel.close();
          if (send) { say({ intense: true, target: target || undefined }); haptic('success'); }
          return;
        }
        // A plain tap, as long as the finger is still on (or near) the button.
        const r = b.getBoundingClientRect();
        const on = !e || (e.clientX > r.left - 24 && e.clientX < r.right + 24 && e.clientY > r.top - 24 && e.clientY < r.bottom + 24);
        if (send && on) { say(); haptic('tick'); }
      };
      b.onpointerdown = e => {
        if (hold || (e.pointerType === 'mouse' && e.button !== 0)) return;
        hold = { id: e.pointerId, x: e.clientX, y: e.clientY, wheel: null };
        try { b.setPointerCapture(e.pointerId); } catch {}
        b.classList.add('charging');
        hold.timer = setTimeout(() => {
          if (!hold) return;
          b.classList.remove('charging');
          hold.wheel = aimWheel(kind, others, hold.x, hold.y);
          haptic('warning');
        }, HOLD_MS);
      };
      b.onpointermove = e => {
        if (!hold || e.pointerId !== hold.id) return;
        hold.x = e.clientX; hold.y = e.clientY;
        if (hold.wheel) hold.wheel.move(e.clientX, e.clientY);
      };
      b.onpointerup = e => { if (hold && e.pointerId === hold.id) end(true, e); };
      b.onpointercancel = () => end(false);
      b.oncontextmenu = e => e.preventDefault();
      b.onclick = e => { if (e.detail === 0) say(); }; // a keyboard press
    });
  }

  // The wheel: everyone else around a ring, centred on the thumb (nudged in from the screen's edges so every
  // tile is reachable). Nothing is picked until the thumb has actually moved, so a plain hold means everyone.
  function aimWheel(kind, others, x, y) {
    const n = others.length;
    const pad = 44;
    const R = n ? Math.max(70, Math.min(Math.max(92, (n * 62) / (2 * Math.PI)), Math.min(innerWidth, innerHeight) / 2 - pad)) : 0;
    const cx = Math.max(R + pad, Math.min(innerWidth - R - pad, x));
    const cy = Math.max(R + 104, Math.min(innerHeight - R - pad, y));
    const el = document.createElement('div');
    el.className = `aim-wheel ${kind}${n > 7 ? ' crowded' : ''}`;
    el.style.cssText = `--x:${cx.toFixed(0)}px;--y:${cy.toFixed(0)}px;--r:${R.toFixed(0)}px`;
    const everyone = n ? 'Everyone' : kind === 'bad' ? 'Extra salty' : 'Extra sweet';
    el.innerHTML = `<div class="aw-cap"><small>${kind === 'bad' ? 'Way too salty, at' : 'Way too sweet, at'}</small><b>${everyone}</b></div>
      ${n ? '<div class="aw-ring"></div>' : ''}<div class="aw-hub on">${UI.target}</div>
      ${others.map((p, i) => {
        const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
        return `<div class="aw-opt" data-id="${p.id}" style="--ox:${(Math.cos(a) * R).toFixed(1)}px;--oy:${(Math.sin(a) * R).toFixed(1)}px;--c:${p.color}">${chipHTML(p, 'big')}<span>${esc(p.name)}</span></div>`;
      }).join('')}`;
    document.body.appendChild(el);
    const hub = el.querySelector('.aw-hub'), cap = el.querySelector('.aw-cap b');
    const opts = [...el.querySelectorAll('.aw-opt')];
    let sel = null, armed = false;
    return {
      move(px, py) {
        if (!n) return;
        if (!armed && Math.hypot(px - x, py - y) < 16) return;
        armed = true;
        const dx = px - cx, dy = py - cy;
        let pick = null;
        if (Math.hypot(dx, dy) > Math.max(34, R * 0.42)) {
          const a = (Math.atan2(dy, dx) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2); // 0 at the top, clockwise
          pick = others[Math.round((a / (Math.PI * 2)) * n) % n].id;
        }
        if (pick === sel) return;
        sel = pick;
        opts.forEach(o => o.classList.toggle('on', o.dataset.id === sel));
        hub.classList.toggle('on', !sel);
        cap.textContent = sel ? byId[sel].name : everyone;
        haptic('tick');
      },
      close() { el.classList.add('out'); setTimeout(() => el.remove(), 180); return sel; },
    };
  }

  // ---------- what people say: good/bad sport lines and brags ----------
  // Nothing shows until this screen's own show is over (a line that lands early gives the winner away).
  // Whatever arrived in the meantime then plays out, one line at a time.
  const talkQ = [];
  let talkBusy = false, talkOpenAt = Infinity, talkPanel = null;
  const tvLines = []; // the TV's last few lines, newest first (more than fit: the panel shows what it can)
  function banter(m) { talkQ.push(m); pumpTalk(); }
  function pumpTalk() {
    if (!done || closed || talkBusy || performance.now() < talkOpenAt) return;
    const m = talkQ.shift();
    if (!m) return;
    talkBusy = true;
    showTalk(m);
    setTimeout(() => { talkBusy = false; pumpTalk(); }, tv ? 2200 : 1100);
  }
  // Phones list the lines in the Trash talk section. The TV has a panel under the scoreboard: every line is
  // shown whole (it wraps, it's never cut off), newest on top.
  function showTalk(m) {
    const p = byId[m.id];
    if (!p) return;
    const kind = m.role === 'brag' ? 'brag' : m.tone || (String(m.role).startsWith('bad') ? 'bad' : 'good');
    const target = m.target ? byId[m.target] : null;
    // A brag shows the word it's about in bold.
    const W = m.word ? String(m.word).toUpperCase() : '';
    const textHTML = W ? esc(m.text).split(esc(W)).join(`<b>${esc(W)}</b>`) : esc(m.text);
    if (m.intense) (kind === 'bad' ? sfx.salty : sfx.gush)(); else sfx.pop();
    const pulse = (id, cls) => { const row = rows[id]; if (row) { row.classList.remove(cls); void row.offsetWidth; row.classList.add(cls); } };
    pulse(m.id, 'talking');
    if (target) pulse(target.id, kind === 'bad' ? 'zinged' : 'hugged');
    if (target && target.id === me) haptic(kind === 'bad' ? 'warning' : 'success');
    const line = document.createElement('div');
    line.className = `talk-line ${kind}${m.intense ? ' intense' : ''}`;
    line.innerHTML = `${chipHTML(p, 'tiny')}<span class="tl-body"><b class="tl-who" style="color:${p.color}">${esc(p.name)}</b>${target ? `<span class="tl-at">${UI.target}<i style="color:${target.color}">${esc(target.name)}</i></span>` : ''} <span class="tl-text">${textHTML}</span></span>`;
    if (tv) {
      if (!talkPanel) {
        talkPanel = document.createElement('div');
        talkPanel.className = 'talk-panel';
        talkPanel.innerHTML = `<div class="talk-head">${UI.chat}<span>${coop ? 'Team chatter' : 'Trash talk'}</span></div><div class="talk-list"></div>`;
        scoreCol.appendChild(talkPanel);
      }
      tvLines.forEach(x => x.classList.remove('fresh'));
      line.classList.add('fresh');
      tvLines.unshift(line);
      tvLines.length = Math.min(tvLines.length, 8);
      fitTalk();
      return;
    }
    const feed = extra.querySelector('.banter-feed');
    if (!feed) return;
    feed.querySelector('.empty-line')?.remove();
    feed.prepend(line);
    [...feed.querySelectorAll('.talk-line')].slice(8).forEach(x => x.remove());
  }
  // Fit the TV's talk panel to the room it has. Big type first: older lines make way until three are left.
  // Still too much? Smaller type, down to a size that reads from the sofa, and then older lines go too. On a
  // very small window one long line shrinks further: it is never cut off.
  function fitTalk() {
    if (!talkPanel) return;
    const list = talkPanel.querySelector('.talk-list');
    const vmin = Math.min(innerWidth, innerHeight);
    const max = Math.max(17, Math.min(34, vmin * 0.027)), floor = Math.min(max, Math.max(14, vmin * 0.019));
    let f = max;
    const set = () => talkPanel.style.setProperty('--tf', `${f.toFixed(1)}px`);
    const fits = () => list.scrollHeight <= list.clientHeight + 1;
    list.replaceChildren(...tvLines); // start from everything we have: a bigger window brings lines back
    set();
    while (!fits() && list.children.length > 3) list.lastElementChild.remove();
    while (!fits() && f > floor) { f = Math.max(floor, f - 1); set(); }
    while (!fits() && list.children.length > 1) list.lastElementChild.remove();
    while (!fits() && f > 9) { f -= 1; set(); }
  }
  const onResize = () => { if (tv && done && !closed) { setTowerH(tvFinalTowerH()); fitTalk(); } };
  addEventListener('resize', onResize);

  function renderActions() {
    actions.innerHTML = '';
    if (opt.isHost()) {
      const again = document.createElement('button');
      again.className = 'btn'; again.textContent = 'Play again';
      again.onclick = () => opt.onAgain();
      const lobby = document.createElement('button');
      lobby.className = 'btn ghost'; lobby.textContent = 'Lobby';
      lobby.onclick = () => opt.onLobby();
      actions.append(again, lobby);
    } else {
      actions.innerHTML = `<div class="muted">Waiting for the host to start the next round…</div>`;
    }
  }

  renderCtl();
  sequence().then(finish, finish);
  skipped.then(finish);
  if (standing === 'skip') resolveSkip(); // "always skip" in this device's settings

  return {
    el: root,
    refreshActions() { if (done) renderActions(); else renderCtl(); },
    done: () => done,
    // From the host, by way of the server. A device that picked its own speed keeps it, and keeps watching
    // when the host skips.
    control(m) {
      if (m.speed) { hostSpeed = m.speed; renderCtl(); }
      if (m.skip && !done && !own) resolveSkip();
    },
    skip() { if (!done) resolveSkip(); },
    banter,
    close() {
      done = true; closed = true;
      removeEventListener('resize', onResize);
      mini.destroy(); root.remove();
      document.querySelectorAll('.flyer, canvas.confetti, .aim-wheel').forEach(x => x.remove());
    },
  };
}

function burst(host, n) {
  const b = document.createElement('div');
  b.className = 'burst';
  const colors = ['#ffd23f', '#ff8a3d', '#ff5c8a', '#3ee0b0', '#fff1d2'];
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    const a = Math.random() * Math.PI * 2, d = 80 + Math.random() * 140;
    p.style.setProperty('--c', colors[i % colors.length]);
    p.style.setProperty('--dx', `${Math.cos(a) * d}px`);
    p.style.setProperty('--dy', `${Math.sin(a) * d}px`);
    p.style.setProperty('--rot', `${Math.random() * 720}deg`);
    b.appendChild(p);
  }
  host.appendChild(b);
  setTimeout(() => b.remove(), 900);
}

export function confetti(color) {
  const c = document.createElement('canvas');
  c.className = 'confetti';
  document.body.appendChild(c);
  const dpr = Math.min(2, devicePixelRatio || 1);
  c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  const colors = color ? [color, '#ffd23f', '#fff1d2', color] : ['#ffd23f', '#ff8a3d', '#ff5c8a', '#3ee0b0', '#5ab0ff'];
  const parts = Array.from({ length: 160 }, (_, i) => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 120, y: innerHeight * 0.35,
    vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 16 - 4,
    r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4,
    w: 6 + Math.random() * 7, h: 4 + Math.random() * 5, c: colors[i % colors.length],
  }));
  const t0 = performance.now();
  (function frame(t) {
    const age = t - t0;
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r);
      g.globalAlpha = Math.max(0, 1 - age / 3200);
      g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)));
      g.restore();
    }
    if (age < 3200 && c.isConnected) requestAnimationFrame(frame); else c.remove();
  })(t0);
}
