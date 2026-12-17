// Snuffed: the weekly tabs. Each view returns a list of [key, class, html] sections (see sections() in app.js).
'use strict';

const LINE = {
  survive: 'Survived', snuffed: 'Voted out', quit: 'Quit', merge: 'Made the merge', tribeImmunity: 'Tribe won immunity',
  immunity: 'Won immunity', reward: 'Won a reward', found: 'Found an idol or advantage', idolPlayed: 'Played an idol',
  advPlayed: 'Played an advantage', sitd: 'Shot in the dark', sitdSafe: 'Shot in the dark: safe', fire: 'Won fire-making',
  finalist: 'Finalist', winner: 'Sole Survivor',
};
const HOW = { voted: 'voted out', twist: 'sent home by a twist', quit: 'quit', medevac: 'medically evacuated', fire: 'lost fire-making' };
const HOST_OPEN = ['Come on in', 'Dig deep', 'Worth playing for?', 'Anybody\u2019s game', 'Got your torch?', 'Time to vote'];
const isOpen = () => S.phase === 'open', isLocked = () => S.phase === 'locked', isDone = () => S.phase === 'done';
const myTeam = () => S.teams[S.me.id];
const myBoot = () => ui.boot || (S.my.vote ? S.my.vote.boot : {});
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
const when = t => new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const names = ids => { const n = ids.map(c => esc(C(c).name)); return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : n[0] || ''; };
const itemName = i => i.kind === 'idol' ? 'Idol' : 'Extra vote';
const itemFrom = i => i.from.journey ? `From a journey after episode ${i.from.ep}` : `From ${esc(C(i.from.cast).name)}\u2019s find in episode ${i.from.ep}`;
const lineText = l => l.k === 'parchment' ? `${plural(l.n, 'parchment')} on ${esc(C(l.cast).name)}`
  : l.k === 'immunityPick' ? `Immunity pick: ${esc(C(l.cast).name)}`
  : l.k === 'prop' ? `Called it: ${esc(S.rules.props[l.prop].toLowerCase())}` : LINE[l.k];

function outSentence(R) {
  if (R.finale) return `${esc(C(R.winner).name)} is the Sole Survivor.`;
  if (!R.out.length) return 'Nobody went home.';
  return R.out.map(o => o.how === 'voted' ? `${esc(C(o.id).name)}\u2019s torch was snuffed` : `${esc(C(o.id).name)} ${o.how === 'twist' ? 'was sent home by a twist' : o.how === 'quit' ? 'quit the game' : o.how === 'medevac' ? 'was pulled from the game' : 'lost at fire'}`).join('. ') + '.';
}

// ---------- Camp: this week ----------

function campView() {
  const ep = S.week, T = myTeam(), boot = myBoot(), cast = sum(boot), cap = S.my.cap;
  const out = [];
  // heading
  let h1, lead;
  if (isDone()) {
    const champ = S.scores.order[0];
    h1 = isMe(champ) ? 'You outlasted them all' : `${esc(P(champ))} wins it all`;
    lead = `${esc(C(S.episodes.at(-1).results.winner).name)} is the Sole Survivor. ${esc(P(champ))} finishes on ${total(champ)} points.`;
  } else if (isOpen()) {
    h1 = HOST_OPEN[(ep - 1) % HOST_OPEN.length];
    lead = `Episode ${ep} is open. Set your lineup, cast your parchments and make your calls ${S.thisWeek.lockAt ? `before it locks ${when(S.thisWeek.lockAt)}` : 'before the commissioner locks it'}.`;
  } else {
    h1 = 'I\u2019ll go tally the votes';
    lead = `Episode ${ep} is locked. Every parchment is in the urn, and nothing moves until the commissioner reveals what happened.`;
  }
  // one torch per castaway: lit while they are in the game
  const lit = aliveCast().length, gone = S.cast.length - lit;
  const torches = `<div class="torches" role="img" aria-label="${plural(lit, 'torch', 'torches')} still lit${gone ? `, ${gone} snuffed` : ''}">${[...S.cast].sort((a, b) => (a.out != null) - (b.out != null)).map((c, i) => `<i class="${c.out == null ? 'is-lit' : 'is-out'}" style="--i:${i}"></i>`).join('')}<span>${isDone() ? `${esc(C(S.episodes.at(-1).results.winner).name)} outlasted ${S.cast.length - 1}` : `${plural(lit, 'torch', 'torches')} still lit${gone ? ` \u00b7 ${gone} snuffed` : ''}`}</span></div>`;
  let todo = '';
  if (isOpen()) {
    const st = T.lineup.starters.length, need = Math.min(S.settings.starters, T.roster.length);
    const V = S.my.vote, calls = (S.thisWeek.immunityOpen ? [V.imm] : []).concat(V.props), made = calls.filter(x => x !== null).length;
    const li = (done, txt, tab) => `<li class="${done ? 'is-done' : ''}"><button type="button" class="todo__b" data-act="${tab ? 'tab' : 'jump'}" data-tab="${tab || ''}" data-jump="${tab ? '' : txt[1]}"><span class="tick" aria-hidden="true"></span>${txt[0]}</button></li>`;
    todo = `<ul class="todo">
      ${li(st >= need && !!T.lineup.captain, [`Lineup: ${st} of ${need} starting${T.lineup.captain ? `, captain ${esc(C(T.lineup.captain).name)}` : ', no captain'}`], 'tribe')}
      ${li(cast >= cap, [`Parchments: ${cast} of ${cap} cast`, 'tribal'])}
      ${li(made === calls.length, [`Calls: ${made} of ${calls.length} made`, 'calls'])}
      ${li(!!T.winner, [T.winner ? `Winner pick: ${esc(C(T.winner.cast).name)}, worth ${S.my.winnerValue}` : `Winner pick: not made, worth ${S.my.winnerValueNow} now`, 'calls'])}</ul>`;
  }
  out.push(['head', 'sec sec--head', `<p class="eyebrow">${esc(S.season.name)} · episode ${ep}</p><h1>${h1}</h1><p class="lead">${lead}</p>${torches}${todo}`, 'top']);

  // things waiting on me
  const alerts = [];
  for (const p of S.my.pendingPicks) alerts.push(`<li><span>Your idol was on <b>${esc(C(p.lost).name)}</b>. Pick a replacement.</span><button type="button" class="btn btn--primary" data-act="tab" data-tab="tribe">Pick a replacement</button></li>`);
  const offers = S.trades.filter(t => t.status === 'pending' && t.to === S.me.id);
  if (offers.length) alerts.push(`<li><span>${plural(offers.length, 'trade offer')} waiting for you.</span><button type="button" class="btn btn--secondary" data-act="tab" data-tab="tribe">See the ${offers.length > 1 ? 'offers' : 'offer'}</button></li>`);
  if (isOpen() && T.roster.length < S.settings.rosterSize && S.my.freeAgents.length && !S.my.claim && !S.my.pendingPicks.length) alerts.push(`<li><span>You have ${plural(S.settings.rosterSize - T.roster.length, 'open roster spot')} and ${plural(S.my.freeAgents.length, 'free agent')} to choose from.</span><button type="button" class="btn btn--secondary" data-act="tab" data-tab="tribe">Request a free agent</button></li>`);
  if (alerts.length) out.push(['alerts', 'sec sec--alert', `<ul class="alerts">${alerts.join('')}</ul>`, 'top']);

  // duel
  if (!isDone() && S.thisWeek.opponent) {
    const opp = S.thisWeek.opponent, K = S.thisWeek.locked;
    const side = pid => pid === 'field'
      ? `<div class="duel__side"><b>The field</b><span class="meta">the league\u2019s median score this week</span></div>`
      : `<div class="duel__side"><b>${isMe(pid) ? 'You' : esc(P(pid))}</b><span class="meta">${total(pid)} pts · ${record(pid)} in duels</span>
        ${K ? `<ul class="minis">${K.lineups[pid].starters.map(c => `<li>${avatar(c, 'sm')}${esc(C(c).name)}${K.lineups[pid].captain === c ? ' <span class="tag tag--cap">Captain</span>' : ''}</li>`).join('') || '<li class="meta">Nobody starting</li>'}</ul>` : ''}</div>`;
    out.push(['duel', 'sec sec--card', `<h2>This week\u2019s duel</h2><div class="duel">${side(S.me.id)}<span class="duel__vs">vs</span>${side(opp)}</div>
      <p class="note">Worth playing for? The higher score this week takes ${signed(S.rules.points.duelWin)}. A tie pays ${signed(S.rules.points.duelTie)} each.</p>`, 'side']);
  }

  // tribal council
  if (isOpen()) {
    const rows = aliveCast().map(c => {
      const n = boot[c.id] || 0, mine = T.roster.includes(c.id);
      return `<li class="row${n ? ' has-votes' : ''}">${castLabel(c.id)}${mine ? '<span class="tag">Yours</span>' : ''}
        <span class="slips" aria-hidden="true">${'<i></i>'.repeat(Math.min(n, 15))}</span>
        <span class="stepper"><button type="button" data-act="boot" data-cast="${c.id}" data-d="-1" aria-label="Take a parchment off ${esc(c.name)}"${n ? '' : ' disabled'}>\u2212</button>
        <output aria-label="${plural(n, 'parchment')} on ${esc(c.name)}">${n}</output>
        <button type="button" data-act="boot" data-cast="${c.id}" data-d="1" aria-label="Put a parchment on ${esc(c.name)}"${cast < cap ? '' : ' disabled'}>+</button></span></li>`;
    }).join('');
    const marks = Object.entries(boot).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
    const card = `<div class="paper ballotcard"><span class="ballotcard__k">Your vote</span>
      ${marks.length ? `<span class="ballotcard__names">${marks.map(([c, n]) => `<span>${esc(C(c).name)} <b>\u00d7${n}</b></span>`).join('')}</span>` : '<span class="ballotcard__none">Nobody yet. Pick up the pen.</span>'}
      <span class="ballotcard__left">${cast < cap ? `${cap - cast} of ${cap} still in your hand` : `All ${cap} cast. It\u2019s in the urn.`}</span></div>`;
    out.push(['tribal', 'sec', `<h2 id="tribal">Tribal council</h2>
      <p class="lead">It\u2019s time to vote. Who goes home this episode? You hold ${cap} parchments${cap > S.rules.baseVotes ? ' with your extra vote' : ''}: stack them on one name or spread them. Each one on a castaway who is voted out scores ${S.rules.points.parchment * S.rules.balance.votes}.</p>
      <div class="urnhead">${card}<button type="button" class="btn btn--quiet" data-act="boot.clear"${cast ? '' : ' disabled'}>Take them all back</button></div>
      <ul class="rows ballot">${rows}</ul>`]);
  } else if (isLocked()) {
    const K = S.thisWeek.locked, tally = {};
    for (const p of S.players) for (const [c, n] of Object.entries(K.votes[p.id].boot)) (tally[c] = tally[c] || []).push([p.id, n]);
    const rows = Object.entries(tally).sort((a, b) => sum(Object.fromEntries(b[1])) - sum(Object.fromEntries(a[1]))).map(([c, vs]) =>
      `<li class="row row--urn">${castLabel(c)}<span class="voters">${vs.sort((a, b) => b[1] - a[1]).map(([pid, n]) => `<span class="chip">${esc(isMe(pid) ? 'You' : P(pid))} ${n}</span>`).join('')}</span><span class="num">${vs.reduce((a, v) => a + v[1], 0)}</span></li>`).join('');
    out.push(['urn', 'sec', `<h2>The urn</h2><p class="lead">Every parchment in the league. No take-backs now.</p><ul class="rows">${rows || '<li class="row meta">Nobody cast a parchment this week.</li>'}</ul>`]);
  }

  // calls
  if (isOpen() || isLocked()) {
    const V = S.my.vote, ro = isLocked(), vm = S.rules.balance.votes, pts = S.rules.points;
    const opts = (sel) => `<option value="">No pick</option>` + aliveCast().map(c => `<option value="${c.id}"${sel === c.id ? ' selected' : ''}>${esc(c.name)} (${esc(c.tribe)})</option>`).join('');
    const imm = S.thisWeek.immunityOpen ? `<label class="field"><span>Who wins individual immunity? <span class="meta">${signed(pts.immunityPick * vm)}</span></span>
      <select data-act="imm"${ro ? ' disabled' : ''}>${opts(V.imm)}</select></label>` : '';
    const props = S.rules.props.map((t, i) => `<div class="call"><span>${esc(t)} <span class="meta">${signed(pts.prop * vm)}</span></span>
      <span class="seg" role="group" aria-label="${esc(t)}">${[[true, 'Yes'], [false, 'No']].map(([v, l]) => `<button type="button" data-act="prop" data-i="${i}" data-v="${v}" aria-pressed="${V.props[i] === v}"${ro ? ' disabled' : ''}>${l}</button>`).join('')}</span></div>`).join('');
    const w = T.winner;
    const win = `<label class="field"><span>Who wins the season? <span class="meta">${w ? `locked in at ${S.my.winnerValue}` : `worth ${S.my.winnerValueNow} now`}</span></span>
      <select data-act="winner"${ro ? ' disabled' : ''}>${opts(w ? w.cast : null)}</select></label>
      <p class="note">A right pick pays what it was worth the week you made it: ${pts.winnerPickMax} before episode 1, ${pts.winnerPickStep} less each week, never under ${pts.winnerPickMin}. Changing it resets the value to ${S.my.winnerValueNow}.</p>`;
    out.push(['calls', 'sec', `<h2 id="calls">${ro ? 'Your calls' : 'Make your calls'}</h2><div class="calls">${imm}${props}</div>${win}`]);
  }

  // last episode
  if (S.episodes.length) {
    const E = S.episodes.at(-1), me = S.scores.eps[E.ep][S.me.id];
    const duel = me.opp ? ` You ${me.result === 'win' ? 'beat' : me.result === 'loss' ? 'lost to' : 'tied with'} ${esc(me.opp === 'field' ? 'the field' : P(me.opp))}, ${num(me.week)} to ${num(me.oppScore)}${me.duel ? ` (${signed(me.duel)})` : ''}.` : '';
    out.push(['last', 'sec sec--card', `<h2>Episode ${E.ep}${E.results.title ? `: ${esc(E.results.title)}` : ''}</h2>
      <p>${outSentence(E.results)}</p><p>You scored <b>${num(me.total)}</b>: ${num(me.roster)} from your castaways, ${num(me.votes)} from your calls.${duel}</p>
      <div class="btn-row"><button type="button" class="btn btn--secondary" data-act="ep.open" data-ep="${E.ep}">See episode ${E.ep} in full</button></div>`, 'side']);
  }

  // league feed
  const reacts = f => {
    const open = ui.react === f.id;
    const btn = e => { const who = (f.reacts || {})[e] || []; if (!open && !who.length) return '';
      return `<button type="button" class="react${who.includes(S.me.id) ? ' is-on' : ''}" data-act="react" data-id="${f.id}" data-e="${e}" aria-label="React ${e}${who.length ? `, ${who.length} so far` : ''}" aria-pressed="${who.includes(S.me.id)}">${e}${who.length ? `<b>${who.length}</b>` : ''}</button>`; };
    return `<span class="reacts">${S.rules.reacts.map(btn).join('')}<button type="button" class="react react--add" data-act="react.open" data-id="${f.id}" aria-expanded="${open}">${open ? 'Done' : 'React'}</button></span>`;
  };
  const all = [...S.feed].reverse(), shown = ui.feedAll ? all.slice(0, 80) : all.slice(0, 10);
  const feed = shown.map(f => f.kind === 'chat'
    ? `<li class="post post--chat"><p><b>${esc(isMe(f.pid) ? 'You' : P(f.pid))}</b> ${esc(f.text)}</p>${reacts(f)}</li>`
    : `<li class="post"><p>${esc(f.text)}</p>${f.ep ? reacts(f) : ''}</li>`).join('')
    + (all.length > 10 ? `<li class="post post--more"><button type="button" class="btn btn--quiet" data-act="feed.more">${ui.feedAll ? 'Show less' : `Show older (${Math.min(all.length, 80) - 10} more)`}</button></li>` : '');
  out.push(['chat', 'sec', `<h2>League feed</h2><form class="chat" data-act="chat"><label class="sr" for="chat">Message the league</label>
    <input id="chat" data-bind="chat" maxlength="280" autocomplete="off" placeholder="Message the league"><button class="btn btn--secondary">Send</button></form>`, 'side']);
  out.push(['feed', 'sec sec--flush', `<ul class="feed">${feed}</ul>`, 'side']);
  return out;
}

// ---------- Tribe: my team ----------

function tribeView() {
  const T = myTeam(), ro = !isOpen(), L = T.lineup, out = [], full = T.roster.length >= S.settings.rosterSize;
  const idolOn = c => T.items.some(i => i.kind === 'idol' && i.on === c);
  const pm = S.rules.points, rm = S.rules.balance.roster;
  out.push(['head', 'sec sec--head', `<p class="eyebrow">${esc(S.me.name)} · ${total(S.me.id)} points · ${ordinal(rankOf(S.me.id))} of ${S.players.length}</p><h1>Your tribe</h1>
    <p class="lead">Start ${S.settings.starters} of your ${S.settings.rosterSize}. Only starters score, your captain scores double, and a starter who is voted out costs ${Math.abs(pm.snuffed * rm)}.</p>`]);

  // an idol's replacement pick
  if (S.my.pendingPicks.length && S.my.replacementPool) {
    const pool = S.my.replacementPool, lost = S.my.pendingPicks[0].lost;
    const rows = pool.ids.map(c => `<li class="row">${castLabel(c)}${pool.shared ? `<span class="meta">with ${esc(C(c).owners.map(P).join(', ')) || 'nobody'}</span>` : ''}<button type="button" class="btn btn--primary" data-act="replace" data-cast="${c}"${ro || full ? ' disabled' : ''}>Take ${esc(C(c).name)}</button></li>`).join('');
    out.push(['replace', 'sec sec--alert', `<h2>Your idol saved your spot</h2><p class="lead">It was on ${esc(C(lost).name)}. ${pool.shared ? 'No free agents are left, so you may take anyone still in the game and share them with their team.' : 'Take any free agent, ahead of every request.'}${S.my.pendingPicks.length > 1 ? ` You have ${S.my.pendingPicks.length} picks.` : ''}</p>
      ${full ? '<p class="note note--warn">Your roster is full. Drop someone below first.</p>' : ''}${ro ? '<p class="note">You can pick once the episode is revealed.</p>' : ''}<ul class="rows">${rows}</ul>`]);
  }

  // lineup
  const row = c => {
    const st = L.starters.includes(c), cap = L.captain === c;
    const idol = idolOn(c) ? '<span class="tag tag--idol">Idol</span>' : '';
    if (ro) return `<li class="row">${castLabel(c)}${cap ? '<span class="tag tag--cap">Captain</span>' : ''}${idol}<span class="tag">${st ? 'Starting' : 'Bench'}</span></li>`;
    return `<li class="row row--wrap row--lineup">${castLabel(c)}${idol}<span class="ctl">
      <button type="button" class="tog" data-act="start" data-cast="${c}" aria-pressed="${st}">${st ? 'Starting' : 'Bench'}</button>
      <button type="button" class="tog" data-act="captain" data-cast="${c}" aria-pressed="${cap}"${st ? '' : ' disabled'}>Captain</button>
      ${ui.confirm === 'drop:' + c ? `<button type="button" class="btn btn--danger" data-act="drop" data-cast="${c}">Drop ${esc(C(c).name)} for good</button>` : `<button type="button" class="btn btn--quiet" data-act="confirm" data-what="drop:${c}">Drop</button>`}</span></li>`;
  };
  const empty = Array.from({ length: S.settings.rosterSize - T.roster.length }, () => `<li class="row row--empty"><span class="av av--empty" aria-hidden="true"></span><span class="who"><b>Open spot</b><span class="meta">Fill it with a free agent or a trade</span></span></li>`).join('');
  out.push(['lineup', 'sec', `<h2>Lineup</h2>${ro && !isDone() ? '<p class="note">Locked while the episode airs.</p>' : ''}<ul class="rows">${T.roster.map(row).join('')}${isDone() ? '' : empty}</ul>`]);

  // advantages
  const items = T.items.map(i => {
    if (i.kind === 'idol') return `<li class="item"><div><h3>Hidden immunity idol</h3><p>Congratulations. Park this on one castaway: if they are voted out you skip the ${Math.abs(pm.snuffed * rm)} point hit and pick a replacement. Good until ${S.rules.idolsExpireAt} castaways are left.</p><p class="meta">${itemFrom(i)}</p></div>
      <label class="field"><span>Protecting</span><select data-act="idol.place" data-item="${i.id}"${ro ? ' disabled' : ''}><option value="">Nobody yet</option>${T.roster.map(c => `<option value="${c}"${i.on === c ? ' selected' : ''}${T.items.some(x => x.id !== i.id && x.on === c) ? ' disabled' : ''}>${esc(C(c).name)}</option>`).join('')}</select></label></li>`;
    return `<li class="item"><div><h3>Extra vote</h3><p>This is good for ${S.rules.extraVotes} more parchments at one tribal council. Play it the week you feel sure.</p><p class="meta">${itemFrom(i)}</p></div>
      <button type="button" class="tog tog--wide" data-act="extra.play" data-item="${i.id}" aria-pressed="${!!i.playing}"${ro ? ' disabled' : ''}>${i.playing ? `Playing in episode ${S.week}` : `Play in episode ${S.week}`}</button></li>`;
  }).join('');
  const spent = S.my.spentItems.map(i => `<li>${itemName(i)}: ${i.spent.how === 'hit' ? `saved your spot when ${esc(C(i.spent.on).name)} left in episode ${i.spent.ep}` : i.spent.how === 'expired' ? `expired after episode ${i.spent.ep}` : `played in episode ${i.spent.ep}`}</li>`).join('');
  out.push(['items', 'sec', `<h2>Advantages</h2>${items ? `<ul class="items">${items}</ul>` : `<p class="lead">None yet. Start a castaway the week they find an idol or an advantage and you get one too. The lowest score of each week goes on a journey and comes back with an extra vote.</p>`}
    ${spent ? `<h3 class="sub">Used</h3><ul class="plain">${spent}</ul>` : ''}`]);

  // free agents
  if (!isDone()) {
    const cl = S.my.claim || { want: [], drop: null }, fa = S.my.freeAgents;
    const needDrop = full && !cl.drop && !ui.claimDrop;
    const drop = cl.drop || ui.claimDrop || '';
    const rows = fa.map(c => { const i = cl.want.indexOf(c); return `<li class="row">${castLabel(c)}${i >= 0 ? `<span class="tag">Choice ${i + 1}</span>` : ''}
      <button type="button" class="tog" data-act="claim.want" data-cast="${c}" aria-pressed="${i >= 0}"${ro || (i < 0 && (needDrop || cl.want.length >= S.rules.maxWant)) ? ' disabled' : ''}>${i >= 0 ? 'Requested' : 'Request'}</button></li>`; }).join('');
    const dropSel = full || cl.drop ? `<label class="field"><span>Your roster is full. Who would you drop?</span><select data-act="claim.drop"${ro ? ' disabled' : ''}><option value="">Choose a castaway</option>${T.roster.map(c => `<option value="${c}"${drop === c ? ' selected' : ''}>${esc(C(c).name)}</option>`).join('')}</select></label>` : '';
    const last = (S.thisWeek.waiverLog || []).find(w => w.pid === S.me.id);
    out.push(['agents', 'sec', `<h2>Free agents</h2><p class="lead">Ask for up to ${S.rules.maxWant}, in order. Requests are settled when the episode locks, lowest score first, and you get the first name on your list who is still free.</p>
      ${last && isLocked() ? `<p class="note">${last.ok ? `Your request went through: ${esc(C(last.cast).name)} joined your tribe.` : `Your request missed: ${last.why === 'taken' ? 'everyone you asked for was taken' : 'your roster was full'}.`}</p>` : ''}
      ${fa.length ? `${dropSel}<ul class="rows">${rows}</ul>` : '<p class="note">Every castaway still in the game is on a team.</p>'}`]);
  }

  // trades
  if (!isDone()) {
    const pack = p => [...p.cast.map(c => esc(C(c).name)), ...p.items.map(id => { const it = Object.values(S.teams).flatMap(t => t.items).find(x => x.id === id); return it ? (it.kind === 'idol' ? 'an idol' : 'an extra vote') : 'an item'; })].join(', ') || 'nothing';
    const pend = S.trades.filter(t => t.status === 'pending');
    const offers = pend.map(t => t.to === S.me.id
      ? `<li class="offer"><p><b>${esc(P(t.from))}</b> offers ${pack(t.give)} for your ${pack(t.get)}.</p><div class="btn-row"><button type="button" class="btn btn--primary" data-act="trade.accept" data-id="${t.id}"${ro ? ' disabled' : ''}>Accept the trade</button><button type="button" class="btn btn--secondary" data-act="trade.decline" data-id="${t.id}">Decline</button></div></li>`
      : `<li class="offer"><p>You offered <b>${esc(P(t.to))}</b> ${pack(t.give)} for ${pack(t.get)}.</p><div class="btn-row"><button type="button" class="btn btn--secondary" data-act="trade.cancel" data-id="${t.id}">Cancel the offer</button></div></li>`).join('');
    const tr = ui.trade;
    let build = '';
    if (!ro) {
      const others = S.players.filter(p => !isMe(p.id));
      const pickp = `<label class="field"><span>Trade with</span><select data-act="trade.to"><option value="">Choose a player</option>${others.map(p => `<option value="${p.id}"${tr && tr.to === p.id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>`;
      const side = (pid, key, label) => {
        const t = S.teams[pid];
        const chips = [...t.roster.map(c => [c, 'cast', `${avatar(c, 'sm')}${esc(C(c).name)}`]), ...t.items.map(i => [i.id, 'items', itemName(i)])]
          .map(([id, kind, html]) => `<button type="button" class="chip chip--tog" data-act="trade.tog" data-side="${key}" data-kind="${kind}" data-id="${id}" aria-pressed="${tr[key][kind].includes(id)}">${html}</button>`).join('');
        return `<div class="tradeside"><h3>${label}</h3><div class="chips">${chips || '<span class="meta">Nothing to trade</span>'}</div></div>`;
      };
      build = `<h3 class="sub">Propose a trade</h3>${pickp}${tr && tr.to ? `<div class="tradegrid">${side(S.me.id, 'give', 'You give')}${side(tr.to, 'get', `${esc(P(tr.to))} gives`)}</div>
        <div class="btn-row"><button type="button" class="btn btn--primary" data-act="trade.send"${[...tr.give.cast, ...tr.give.items, ...tr.get.cast, ...tr.get.items].length ? '' : ' disabled'}>Send the offer</button></div>` : ''}`;
    }
    const done = S.trades.filter(t => t.status === 'accepted').slice(-5).reverse().map(t => `<li>${esc(P(t.from))} sent ${pack(t.give)} to ${esc(P(t.to))} for ${pack(t.get)}.</li>`).join('');
    out.push(['trades', 'sec', `<h2>Trades</h2><p class="lead">Swap castaways, idols and extra votes with another player. A trade happens the moment it is accepted. Trading stops while an episode is locked.</p>
      ${offers ? `<ul class="offers">${offers}</ul>` : ''}${build}${done ? `<h3 class="sub">Done this season</h3><ul class="plain">${done}</ul>` : ''}`]);
  }
  return out;
}

// ---------- League ----------

const SERIES = [['roster', 'Castaways'], ['votes', 'Calls'], ['winner', 'Winner pick'], ['duel', 'Duels']];

function leagueView() {
  const out = [], order = S.scores.order, top = Math.max(1, ...order.map(p => Math.max(0, S.scores.totals[p].total)));
  const share = k => { const all = order.reduce((a, p) => a + Math.max(0, S.scores.totals[p][k]), 0), tot = order.reduce((a, p) => a + SERIES.reduce((b, [s]) => b + Math.max(0, S.scores.totals[p][s]), 0), 0); return tot ? Math.round(100 * all / tot) : 0; };
  const rows = order.map((pid, i) => {
    const t = S.scores.totals[pid];
    const bar = SERIES.map(([k, label]) => { const v = Math.max(0, t[k]); return v ? `<i class="seg-${k}" style="flex:${v}" title="${label}: ${t[k]}"></i>` : ''; }).join('');
    return `<tr${isMe(pid) ? ' class="is-me"' : ''}><td class="num">${i + 1}</td><th scope="row">${esc(P(pid))}<span class="meta">${record(pid)} in duels</span>
      <span class="stack" style="width:${Math.max(2, 100 * Math.max(0, t.total) / top)}%" aria-hidden="true">${bar}</span></th>
      ${SERIES.map(([k]) => `<td class="num col-${k}">${num(t[k])}</td>`).join('')}<td class="num total">${num(t.total)}</td></tr>`;
  }).join('');
  out.push(['head', 'sec sec--head', `<p class="eyebrow">${esc(S.season.name)} · after ${plural(S.episodes.length, 'episode')}</p><h1>Standings</h1>
    <p class="lead">Where the league\u2019s points have come from so far: ${SERIES.filter(([k]) => isDone() || k !== 'winner').map(([k, l]) => `${l.toLowerCase()} ${share(k)}%`).join(', ')}.${isDone() ? '' : ' Winner picks pay out at the finale.'}</p>`]);
  out.push(['table', 'sec', `<ul class="legend">${SERIES.map(([k, l]) => `<li><i class="seg-${k}"></i>${l}</li>`).join('')}</ul>
    <div class="scroll"><table class="standings"><thead><tr><th scope="col"><span class="sr">Place</span></th><th scope="col">Player</th>${SERIES.map(([k, l]) => `<th scope="col" class="num col-${k}">${l}</th>`).join('')}<th scope="col" class="num">Total</th></tr></thead><tbody>${rows}</tbody></table></div>`]);
  if (!isDone() && S.thisWeek.pairs.length) {
    out.push(['duels', 'sec', `<h2>Episode ${S.week} duels</h2><ul class="rows">${S.thisWeek.pairs.map(([a, b]) => `<li class="row row--duel"><span><b>${esc(P(a))}</b>${a !== 'field' ? `<span class="meta">${total(a)} pts</span>` : ''}</span><span class="duel__vs">vs</span><span><b>${esc(P(b))}</b>${b !== 'field' ? `<span class="meta">${total(b)} pts</span>` : ''}</span></li>`).join('')}</ul>`]);
  }
  const teams = order.map(pid => {
    const t = S.teams[pid], K = S.thisWeek.locked;
    const li = c => `<li class="chip">${avatar(c, 'sm')}${esc(C(c).name)}${K && K.lineups[pid].captain === c ? ' <span class="tag tag--cap">Captain</span>' : K && !K.lineups[pid].starters.includes(c) ? ' <span class="meta">bench</span>' : ''}</li>`;
    const its = t.items.length && !isDone() ? `<span class="meta">Holds ${[...new Set(t.items.map(i => i.kind))].map(k => { const n = t.items.filter(i => i.kind === k).length; return plural(n, k === 'idol' ? 'idol' : 'extra vote'); }).join(' and ')}</span>` : '';
    return `<li class="team"><h3>${esc(P(pid))}${isMe(pid) ? ' <span class="meta">you</span>' : ''}</h3><ul class="chips">${t.roster.map(li).join('') || '<li class="meta">No castaways left</li>'}</ul>${its}
      ${S.winners && S.winners[pid] ? `<span class="meta">Winner pick: ${esc(C(S.winners[pid].cast).name)}</span>` : ''}</li>`;
  }).join('');
  out.push(['teams', 'sec', `<h2>Every tribe</h2><ul class="teams">${teams}</ul>`]);
  const free = aliveCast().filter(c => c.free > 0);
  out.push(['pool', 'sec', `<h2>Castaways</h2><p class="lead">${isDone() ? outSentence(S.episodes.at(-1).results) : `${plural(aliveCast().length, 'castaway')} still in the game${free.length ? `, ${free.length} with a spot free` : ''}.`}</p>
    <ul class="chips">${S.cast.map(c => `<li class="chip${c.out != null ? ' is-out' : ''}">${avatar(c.id, 'sm')}${esc(c.name)}<span class="meta">${c.out != null ? `out, episode ${c.out}` : c.owners.length ? esc(c.owners.map(P).join(', ')) : 'free agent'}</span></li>`).join('')}</ul>`]);
  return out;
}

// ---------- Episodes ----------

function episodesView() {
  const out = [['head', 'sec sec--head', `<p class="eyebrow">${esc(S.season.name)}</p><h1>Episodes</h1><p class="lead">${S.episodes.length ? 'What happened, what everyone called, and where the points went.' : 'Nothing has been revealed yet. The first episode shows up here once the commissioner reveals it.'}</p>`]];
  const openEp = ui.epOpen ?? (S.episodes.length ? S.episodes.at(-1).ep : null);
  for (const E of [...S.episodes].reverse()) {
    const R = E.results, sc = S.scores.eps[E.ep], isO = openEp === E.ep;
    const head = `<h2><button type="button" class="ephead" data-act="ep.toggle" data-ep="${E.ep}" aria-expanded="${isO}"><span>Episode ${E.ep}${R.title ? `: ${esc(R.title)}` : ''}</span><span class="meta">${outSentence(R)}</span></button></h2>`;
    if (!isO) { out.push(['ep' + E.ep, 'sec sec--ep', head]); continue; }
    const facts = [];
    if (R.immunity.length) facts.push(`Individual immunity: ${names(R.immunity)}`);
    if (R.tribeImmunity.length) facts.push(`Tribe immunity: ${R.tribeImmunity.map(esc).join(' and ')}`);
    if (R.reward.length) facts.push(`Reward: ${names(R.reward)}`);
    if (R.merge) facts.push(`The tribes merged${R.mergeTribe ? ` into ${esc(R.mergeTribe)}` : ''}`);
    for (const f of R.found) facts.push(`${esc(C(f.id).name)} found ${f.kind === 'idol' ? 'an idol' : 'an advantage'}`);
    for (const f of R.played) facts.push(`${esc(C(f.id).name)} played ${f.kind === 'idol' ? 'an idol' : 'an advantage'}`);
    for (const f of R.sitd) facts.push(`${esc(C(f.id).name)} took the Shot in the Dark${f.safe ? ' and was safe' : ''}`);
    if (R.fire.length) facts.push(`Fire-making: ${names(R.fire)} won`);
    if (R.finale) facts.push(`Finalists: ${names(R.finalists)}`);
    const order = [...S.players].sort((a, b) => sc[b.id].total - sc[a.id].total);
    const aw = awardsFor(E), duels = [], seenDuel = new Set();
    for (const p of order) { const e = sc[p.id]; if (!e.opp || seenDuel.has(p.id)) continue; seenDuel.add(p.id); seenDuel.add(e.opp);
      const a = esc(p.name), b = e.opp === 'field' ? 'the field' : esc(P(e.opp)); duels.push(e.result === 'win' ? `${a} beat ${b}` : e.result === 'loss' ? `${b} beat ${a}` : `${a} tied with ${b}`); }
    const table = `<div class="scroll"><table class="standings standings--week"><thead><tr><th scope="col">Player</th><th scope="col" class="num">Castaways</th><th scope="col" class="num">Calls</th><th scope="col" class="num">Duel</th><th scope="col" class="num">Week</th></tr></thead><tbody>
      ${order.map(p => { const e = sc[p.id]; return `<tr${isMe(p.id) ? ' class="is-me"' : ''}><th scope="row">${esc(p.name)}${awardTags(aw[p.id])}</th><td class="num">${num(e.roster)}</td><td class="num">${num(e.votes)}</td><td class="num">${e.duel}</td><td class="num total">${num(e.total)}</td></tr>`; }).join('')}</tbody></table></div>${duels.length ? `<p class="note">Duels: ${duels.join('. ')}.</p>` : ''}`;
    const me = sc[S.me.id], byCast = {};
    for (const l of me.lines) (byCast[l.cast && !['parchment', 'immunityPick'].includes(l.k) ? l.cast : '_calls'] = byCast[l.cast && !['parchment', 'immunityPick'].includes(l.k) ? l.cast : '_calls'] || []).push(l);
    const cap = E.lineups[S.me.id].captain;
    const mine = Object.entries(byCast).map(([c, ls]) => `<li class="row row--top">${c === '_calls' ? '<span class="who"><b>Your calls</b></span>' : `${castLabel(c)}${cap === c ? '<span class="tag tag--cap">Captain</span>' : ''}`}
      <ul class="lines">${ls.map(l => `<li><span>${lineText(l)}</span><span class="num">${signed(l.pts)}</span></li>`).join('')}</ul></li>`).join('');
    const bench = S.teams[S.me.id] && E.lineups[S.me.id].starters.length === 0 ? '<p class="note">You started nobody this week.</p>' : '';
    const urn = R.out.map(o => { const vs = S.players.map(p => [p.id, E.votes[p.id].boot[o.id] || 0]).filter(v => v[1]).sort((a, b) => b[1] - a[1]);
      return `<li class="row row--urn">${castLabel(o.id)}<span class="meta">${HOW[o.how]}</span><span class="voters">${vs.map(([pid, n]) => `<span class="chip">${esc(isMe(pid) ? 'You' : P(pid))} ${n}</span>`).join('') || '<span class="award">Blindside</span>'}</span></li>`; }).join('');
    out.push(['ep' + E.ep, 'sec sec--ep is-open', `${head}
      <div class="btn-row"><button type="button" class="btn btn--secondary" data-act="council.replay" data-ep="${E.ep}">Replay tribal council</button></div>
      ${facts.length ? `<ul class="plain facts">${facts.map(f => `<li>${f}</li>`).join('')}</ul>` : ''}
      <h3 class="sub">Who called it</h3><ul class="rows">${urn || '<li class="row meta">Nobody left the game.</li>'}</ul>
      <h3 class="sub">The week</h3>${table}
      <h3 class="sub">Your points</h3>${bench}<ul class="rows">${mine || '<li class="row meta">No points this week.</li>'}</ul>`]);
  }
  return out;
}

// ---------- Rules ----------

function rulesView() {
  const p = S.rules.points, b = S.rules.balance, s = S.settings;
  const r = (label, n, m) => `<li><span>${label}</span><span class="num">${signed(n * m)}</span></li>`;
  return [
    ['head', 'sec sec--head', `<p class="eyebrow">${esc(S.name)}</p><h1>How to play</h1><p class="lead">Draft castaways, then win the week: start the right people, read the vote, and use what your castaways find. Scoring here is ${s.balance === 'balanced' ? 'balanced' : s.balance === 'vote' ? 'vote-heavy, so your weekly calls count double' : 'draft-heavy, so castaway points count double'}.</p>`],
    ['week', 'sec', `<h2>Each week</h2><ol class="steps">
      <li><b>Set your lineup.</b> Start ${s.starters} of your ${s.rosterSize} castaways and name a captain. Only starters score. The captain scores double, good and bad.</li>
      <li><b>Cast your parchments.</b> You hold ${S.rules.baseVotes}. Put them on whoever you think goes home, all on one name or spread out.</li>
      <li><b>Make your calls.</b> Two yes or no questions every week, and the immunity winner once the tribes merge.</li>
      <li><b>The commissioner locks the episode</b> when it starts. Free agent requests are settled, then everyone\u2019s lineup and parchments are shown.</li>
      <li><b>Results are revealed</b> and the points land.</li></ol>`],
    ['cast', 'sec', `<h2>Castaway points</h2><p class="lead">For each castaway you started that episode.</p><ul class="lines lines--rules">
      ${r('Survives the episode', p.survive, b.roster)}${r('Is voted out', p.snuffed, b.roster)}${r('Quits', p.quit, b.roster)}
      ${r('Their tribe wins immunity', p.tribeImmunity, b.roster)}${r('Wins individual immunity', p.immunity, b.roster)}${r('Wins a reward', p.reward, b.roster)}
      ${r('Makes the merge', p.merge, b.roster)}${r('Finds an idol or advantage', p.found, b.roster)}${r('Plays an idol', p.idolPlayed, b.roster)}${r('Plays an advantage', p.advPlayed, b.roster)}
      ${r('Takes the Shot in the Dark', p.sitd, b.roster)}${r('and it comes up safe', p.sitdSafe, b.roster)}${r('Wins fire-making', p.fire, b.roster)}
      ${r('Reaches the final tribal council', p.finalist, b.roster)}${r('Wins the season', p.winner, b.roster)}</ul>`],
    ['calls', 'sec', `<h2>Calls and duels</h2><ul class="lines lines--rules">
      ${r('Each parchment on a castaway who is voted out', p.parchment, b.votes)}${r('Right immunity pick', p.immunityPick, b.votes)}${r('Each right yes or no call', p.prop, b.votes)}
      ${r('Winning your weekly duel', p.duelWin, 1)}${r('Tying it', p.duelTie, 1)}</ul>
      <p class="note">Parchments pay when someone is voted out, sent home by a twist at tribal council, or loses fire-making. They do not pay for a quit or a medical evacuation.</p>
      <p class="note">The winner pick pays ${p.winnerPickMax} if you make it before episode 1 and ${p.winnerPickStep} less for each week you wait, never under ${p.winnerPickMin}.</p>
      <p class="note">Level on points at the end? It goes to whoever scored more from their calls, then whoever won more duels, then whoever drafted later.</p>
      <p class="note">Each week you duel one other player. Your castaway points plus your calls are your score for the week. With an odd number of players, one faces the field: the league\u2019s median score.</p>`],
    ['items', 'sec', `<h2>Advantages</h2><ul class="plain">
      <li><b>Idol.</b> When a castaway you started finds an idol, you get one. Park it on one of your castaways. If that castaway is voted out you skip the penalty and pick a replacement: a free agent, or with none left anyone still in the game, shared. An idol does nothing for a quit or an evacuation, and every idol expires when ${S.rules.idolsExpireAt} castaways are left.</li>
      <li><b>Extra vote.</b> When a castaway you started finds any other advantage, you get an extra vote: ${S.rules.extraVotes} more parchments for one tribal council.</li>
      <li><b>Journey.</b> The lowest score of each week comes back with an extra vote.</li></ul>`],
    ['moves', 'sec', `<h2>Free agents and trades</h2><ul class="plain">
      <li>${s.copiesInUse === 1 ? 'A castaway nobody has is a free agent.' : `A castaway on fewer than ${s.copiesInUse} teams is a free agent.`} Ask for up to ${S.rules.maxWant} in order; when the episode locks, requests are settled from the lowest score up.</li>
      <li>Trade castaways and advantages with any player while the week is open. A trade happens the moment it is accepted.</li>
      <li>Castaways who leave the game come off your roster. Nobody on your roster, no castaway points: your calls and your duel still score.</li></ul>`],
  ];
}

// ---------- Commissioner ----------

function blankForm() { return { title: '', out: [], immunity: [], reward: [], tribeImmunity: [], found: [], played: [], sitd: [], fire: [], merge: false, mergeTribe: '', finale: false, finalists: [], winner: '' }; }

function commishView() {
  const out = [], ep = S.week, cm = S.commish;
  let status, actions = '';
  if (isOpen()) {
    status = `Episode ${ep} is open. Lock it when the episode starts so nobody can change a lineup or a parchment after seeing it.`;
    actions = `<div class="btn-row"><button type="button" class="btn btn--primary" data-act="c.lock">Lock episode ${ep}</button>${cm.canUnreveal ? `<button type="button" class="btn btn--secondary" data-act="confirm" data-what="unreveal">Take back episode ${ep - 1}</button>` : ''}</div>
      ${ui.confirm === 'unreveal' ? `<p class="note note--warn">This removes episode ${ep - 1}\u2019s results and anything players did since. <button type="button" class="btn btn--danger" data-act="c.unreveal">Take back episode ${ep - 1}</button></p>` : ''}
      <label class="field"><span>Or lock by itself at</span><input type="datetime-local" data-act="c.lockAt" value="${S.thisWeek.lockAt ? new Date(S.thisWeek.lockAt - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''}"></label>
      ${S.thisWeek.lockAt ? `<p class="note">Locks ${when(S.thisWeek.lockAt)}. Clear the field to cancel.</p>` : ''}`;
  } else if (isLocked()) {
    const ready = cm.entered || cm.seeded;
    status = `Episode ${ep} is locked. ${cm.entered ? 'Your results are saved and ready.' : cm.seeded ? 'This season\u2019s results for the episode are built in.' : 'Enter what happened below, then reveal.'}`;
    actions = `<div class="btn-row"><button type="button" class="btn btn--primary" data-act="c.reveal"${ready ? '' : ' disabled'}>Reveal episode ${ep}</button>${cm.canUnlock ? `<button type="button" class="btn btn--secondary" data-act="c.unlock">Reopen episode ${ep}</button>` : ''}</div>`;
  } else {
    status = 'The season is over.';
    actions = cm.canUnreveal ? `<div class="btn-row"><button type="button" class="btn btn--secondary" data-act="c.unreveal">Take back the finale</button></div>` : '';
  }
  const voted = isOpen() ? `<p class="note">${S.thisWeek.votedIn.length} of ${S.players.length} have cast parchments${S.thisWeek.votedIn.length < S.players.length ? `. Still to vote: ${esc(S.players.filter(p => !S.thisWeek.votedIn.includes(p.id)).map(p => p.name).join(', '))}` : ''}.</p>` : '';
  out.push(['head', 'sec sec--head', `<p class="eyebrow">Commissioner</p><h1>Run the league</h1><p class="lead">${status}</p>${voted}${actions}`]);

  if (!isDone()) {
    if (ui.formEp !== ep) { ui.form = null; ui.formEp = ep; }
    const F = ui.form, alive = aliveCast();
    if (!F) {
      out.push(['results', 'sec', `<h2>Episode ${ep} results</h2><p class="lead">${cm.entered ? 'You have saved results for this episode.' : cm.seeded ? 'Built-in results will be used unless you enter your own. Opening them shows spoilers.' : 'Nothing entered yet.'}</p>
        <div class="btn-row"><button type="button" class="btn btn--secondary" data-act="c.form">${cm.entered ? 'Edit the results' : cm.seeded ? 'Open the built-in results' : 'Enter the results'}</button>${cm.entered ? '<button type="button" class="btn btn--quiet" data-act="c.clear">Delete what I entered</button>' : ''}</div>`]);
    } else {
      const chips = (key, list, label) => `<fieldset class="fs"><legend>${label}</legend><div class="chips">${list.map(([id, html]) => `<button type="button" class="chip chip--tog" data-act="f.tog" data-key="${key}" data-id="${esc(id)}" aria-pressed="${F[key].includes(id)}">${html}</button>`).join('')}</div></fieldset>`;
      const castChips = (key, label, pool = alive) => chips(key, pool.map(c => [c.id, `${avatar(c.id, 'sm')}${esc(c.name)}`]), label);
      const sel = (id, opts) => `<select id="${id}">${opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select>`;
      const castOpts = alive.map(c => [c.id, c.name]);
      const adder = (key, label, kinds, show) => `<fieldset class="fs"><legend>${label}</legend>
        ${F[key].length ? `<ul class="plain">${F[key].map((x, i) => `<li>${esc(C(x.id).name)}: ${show(x)} <button type="button" class="btn btn--quiet" data-act="f.del" data-key="${key}" data-i="${i}">Remove</button></li>`).join('')}</ul>` : ''}
        <div class="adder">${sel(`f-${key}-id`, castOpts)}${sel(`f-${key}-kind`, kinds)}<button type="button" class="btn btn--secondary" data-act="f.add" data-key="${key}">Add</button></div></fieldset>`;
      const tribes = [...new Set(alive.map(c => c.tribe))];
      out.push(['results', 'sec', `<h2>Episode ${ep} results</h2>
        <label class="field"><span>Episode title (optional)</span><input data-input="f.text" data-key="title" value="${esc(F.title)}" maxlength="80"></label>
        ${adder('out', 'Who left the game', [['voted', 'Voted out'], ['twist', 'Sent home by a twist'], ['quit', 'Quit'], ['medevac', 'Medically evacuated'], ['fire', 'Lost fire-making']], x => HOW[x.how])}
        ${S.merged ? '' : chips('tribeImmunity', tribes.map(t => [t, `<span class="dot" style="--tc:${esc(tribeColor(t))}"></span>${esc(t)}`]), 'Tribes that won immunity')}
        ${castChips('immunity', 'Won individual immunity')}${castChips('reward', 'Won a reward')}
        ${adder('found', 'Found an idol or advantage', [['idol', 'An idol'], ['adv', 'Another advantage']], x => x.kind === 'idol' ? 'an idol' : 'an advantage')}
        ${adder('played', 'Played an idol or advantage', [['idol', 'An idol'], ['adv', 'Another advantage']], x => x.kind === 'idol' ? 'an idol' : 'an advantage')}
        ${adder('sitd', 'Took the Shot in the Dark', [['no', 'Not safe'], ['yes', 'Safe']], x => x.safe ? 'safe' : 'not safe')}
        <fieldset class="fs"><legend>Twists</legend>
          <label class="check"><input type="checkbox" data-act="f.check" data-key="merge"${F.merge ? ' checked' : ''}> The tribes merged this episode</label>
          ${F.merge ? `<label class="field"><span>Merged tribe name</span><input data-input="f.text" data-key="mergeTribe" value="${esc(F.mergeTribe)}" maxlength="24"></label>` : ''}
          <label class="check"><input type="checkbox" data-act="f.check" data-key="finale"${F.finale ? ' checked' : ''}> This is the finale</label></fieldset>
        ${F.finale ? `${castChips('fire', 'Won fire-making')}${castChips('finalists', 'Finalists at the final tribal council')}
          <label class="field"><span>Sole Survivor</span><select data-act="f.winner"><option value="">Choose the winner</option>${alive.map(c => `<option value="${c.id}"${F.winner === c.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
          <p class="note">In a finale everyone still in the game is either out or a finalist.</p>` : ''}
        <div class="btn-row"><button type="button" class="btn btn--primary" data-act="c.save">Save the results</button><button type="button" class="btn btn--secondary" data-act="c.formclose">Close without saving</button></div>
        <p class="note">Saving does not show anything to the league. Reveal does.</p>`]);
    }
  }
  out.push(['pins', 'sec', `<h2>Players</h2><p class="lead">Someone forgot their PIN? Set a new one and tell them. It signs them out everywhere.</p>
    <form class="adder" data-act="c.pin"><label class="sr" for="pin-who">Player</label><select id="pin-who">${S.players.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select>
    <label class="sr" for="pin-new">New PIN</label><input id="pin-new" inputmode="numeric" pattern="[0-9]{4,8}" maxlength="8" placeholder="New PIN, 4 to 8 digits" autocomplete="off"><button class="btn btn--secondary">Set the PIN</button></form>
    <div class="invite"><div><span class="label">League code</span><span class="code">${esc(S.code)}</span></div><button type="button" class="btn btn--secondary" data-act="copy">Copy invite link</button></div>`]);
  return out;
}

const VIEWS = { camp: campView, tribe: tribeView, league: leagueView, episodes: episodesView, rules: rulesView, commish: commishView };

// ---------- handlers ----------

let bootTimer = null;
function sendBoot() {
  clearTimeout(bootTimer);
  bootTimer = setTimeout(async () => {
    const boot = { ...ui.boot };
    const ok = await act({ type: 'vote', boot });
    if (JSON.stringify(boot) === JSON.stringify(ui.boot)) { ui.bootDirty = false; ui.boot = null; if (ok) draw(); else poll(true); }
  }, 500);
}
function voteField(patch) { act({ type: 'vote', ...patch }); }

Object.assign(HANDLERS, {
  jump(el) { const t = document.getElementById(el.dataset.jump); if (t) t.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); },
  confirm(el) { ui.confirm = ui.confirm === el.dataset.what ? null : el.dataset.what; draw(); },
  boot(el) {
    const b = { ...myBoot() }, c = el.dataset.cast, d = Number(el.dataset.d);
    if (d > 0 && sum(b) >= S.my.cap) return;
    b[c] = Math.max(0, (b[c] || 0) + d); if (!b[c]) delete b[c];
    ui.boot = b; ui.bootDirty = true; draw(); sendBoot();
    const again = document.querySelector(`[data-act="boot"][data-cast="${c}"][data-d="${d}"]`); if (again && !again.disabled) again.focus();
  },
  'boot.clear'() { ui.boot = {}; ui.bootDirty = true; draw(); sendBoot(); },
  imm(el) { voteField({ imm: el.value || null }); },
  prop(el) {
    const props = [...S.my.vote.props], i = Number(el.dataset.i), v = el.dataset.v === 'true';
    props[i] = props[i] === v ? null : v; S.my.vote.props = props; draw(); voteField({ props });
  },
  winner(el) { act({ type: 'winner', cast: el.value || null }); },
  start(el) {
    const L = myTeam().lineup, c = el.dataset.cast;
    let st = [...L.starters], cap = L.captain;
    if (st.includes(c)) { st = st.filter(x => x !== c); if (cap === c) cap = null; }
    else { if (st.length >= S.settings.starters) return toast(`You can start ${S.settings.starters}. Bench someone first.`); st.push(c); }
    myTeam().lineup = { starters: st, captain: cap }; draw(); act({ type: 'lineup', starters: st, captain: cap });
  },
  captain(el) {
    const L = myTeam().lineup, c = el.dataset.cast, cap = L.captain === c ? null : c;
    myTeam().lineup = { starters: L.starters, captain: cap }; draw(); act({ type: 'lineup', starters: L.starters, captain: cap });
  },
  drop(el) { ui.confirm = null; act({ type: 'drop', cast: el.dataset.cast }); },
  replace(el) { act({ type: 'replace', cast: el.dataset.cast }); },
  'idol.place'(el) { act({ type: 'idol.place', item: el.dataset.item, on: el.value || null }); },
  'extra.play'(el) { act({ type: 'extra.play', item: el.dataset.item, on: el.getAttribute('aria-pressed') !== 'true' }); },
  'claim.want'(el) {
    const cl = S.my.claim || { want: [], drop: null }, c = el.dataset.cast;
    const want = cl.want.includes(c) ? cl.want.filter(x => x !== c) : [...cl.want, c];
    act(want.length ? { type: 'claim', want, drop: cl.drop || ui.claimDrop || null } : { type: 'claim', want: null });
  },
  'claim.drop'(el) {
    ui.claimDrop = el.value || null;
    const cl = S.my.claim;
    if (cl && cl.want.length) act({ type: 'claim', want: cl.want, drop: ui.claimDrop }); else draw();
  },
  'trade.to'(el) { ui.trade = el.value ? { to: el.value, give: { cast: [], items: [] }, get: { cast: [], items: [] } } : null; draw(); },
  'trade.tog'(el) {
    const list = ui.trade[el.dataset.side][el.dataset.kind], id = el.dataset.id, i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1); else list.push(id);
    draw();
  },
  async 'trade.send'() { const t = ui.trade; if (await act({ type: 'trade.propose', to: t.to, give: t.give, get: t.get })) { ui.trade = null; toast('Offer sent'); draw(); } },
  'trade.accept'(el) { act({ type: 'trade.accept', id: el.dataset.id }); },
  'trade.decline'(el) { act({ type: 'trade.decline', id: el.dataset.id }); },
  'trade.cancel'(el) { act({ type: 'trade.cancel', id: el.dataset.id }); },
  async chat(form) {
    const input = $('#chat'), msg = input.value.trim();
    if (!msg) return;
    input.value = ''; ui.chat = '';
    if (!await act({ type: 'chat', text: msg })) { input.value = msg; ui.chat = msg; }
  },
  react(el) { act({ type: 'react', id: el.dataset.id, emoji: el.dataset.e }); },
  'react.open'(el) { ui.react = ui.react === el.dataset.id ? null : el.dataset.id; draw(); },
  'feed.more'() { ui.feedAll = !ui.feedAll; draw(); },
  'ep.toggle'(el) { const ep = Number(el.dataset.ep); const cur = ui.epOpen ?? (S.episodes.length ? S.episodes.at(-1).ep : null); ui.epOpen = cur === ep ? 0 : ep; draw(); },
  'ep.open'(el) { ui.epOpen = Number(el.dataset.ep); ui.tab = 'episodes'; draw(); window.scrollTo(0, 0); },

  // commissioner
  'c.lock'() { act({ type: 'lock' }); },
  'c.unlock'() { act({ type: 'unlock' }); },
  async 'c.reveal'() { if (await act({ type: 'reveal' })) { $('#toast').hidden = true; ui.form = null; ui.epOpen = null; ui.tab = 'episodes'; draw(); window.scrollTo(0, 0); } },
  'c.unreveal'() { ui.confirm = null; act({ type: 'unreveal' }); },
  'c.lockAt'(el) { act({ type: 'lockAt', at: el.value ? new Date(el.value).getTime() : null }); },
  async 'c.form'() {
    try {
      const r = await call('GET', `/episode?code=${session.code}`);
      const F = blankForm(), R = r.results;
      if (R) for (const k of Object.keys(F)) if (R[k] !== undefined && R[k] !== null) F[k] = R[k];
      ui.form = F; ui.formEp = S.week; draw();
    } catch (e) { toast(e.message); }
  },
  'c.formclose'() { ui.form = null; draw(); },
  'c.clear'() { act({ type: 'episode.clear' }); },
  async 'c.save'() { if (await act({ type: 'episode.save', results: ui.form })) { ui.form = null; toast('Results saved. Nothing is shown until you reveal.'); draw(); } },
  async 'c.pin'() {
    const pid = $('#pin-who').value, pin = $('#pin-new').value.trim();
    try { await call('POST', '/pin', { code: session.code, pid, pin }); $('#pin-new').value = ''; toast(`New PIN set for ${P(pid)}`); } catch (e) { toast(e.message); }
  },
  'f.tog'(el) { const a = ui.form[el.dataset.key], id = el.dataset.id, i = a.indexOf(id); if (i >= 0) a.splice(i, 1); else a.push(id); draw(); },
  'f.add'(el) {
    const key = el.dataset.key, id = $(`#f-${key}-id`).value, kind = $(`#f-${key}-kind`).value;
    if (!id) return;
    if (key === 'out') { if (!ui.form.out.some(o => o.id === id)) ui.form.out.push({ id, how: kind }); }
    else if (key === 'sitd') ui.form.sitd.push({ id, safe: kind === 'yes' });
    else ui.form[key].push({ id, kind });
    draw();
  },
  'f.del'(el) { ui.form[el.dataset.key].splice(Number(el.dataset.i), 1); draw(); },
  'f.check'(el) { ui.form[el.dataset.key] = el.checked; draw(); },
  'f.text'(el) { ui.form[el.dataset.key] = el.value; },
  'f.winner'(el) { ui.form.winner = el.value; if (el.value && !ui.form.finalists.includes(el.value)) ui.form.finalists.push(el.value); draw(); },
});
