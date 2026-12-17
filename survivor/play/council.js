// Snuffed: tribal council. When an episode is revealed, the league's parchments are read one name
// at a time, the torch is snuffed, and your night is scored. Each device plays an episode once
// (localStorage), and any episode can be replayed from the Episodes tab.
'use strict';

const PAYS = how => how === 'voted' || how === 'twist' || how === 'fire';   // exits a parchment scores on

// Who earned a sticker in an episode: { pid: [label, ...] }.
function awardsFor(E) {
  const sc = S.scores.eps[E.ep], out = {}, add = (pid, label) => (out[pid] = out[pid] || []).push(label);
  if (!sc) return out;
  const paid = E.results.out.filter(o => PAYS(o.how)).map(o => o.id);
  const on = pid => paid.reduce((a, c) => a + (((E.votes[pid] || {}).boot || {})[c] || 0), 0);
  const best = (f, min) => { const top = Math.max(...S.players.map(p => f(p.id))); return top >= min ? S.players.filter(p => f(p.id) === top).map(p => p.id) : []; };
  for (const pid of best(on, 1)) add(pid, 'Called it');
  for (const pid of best(pid => sc[pid] ? sc[pid].roster : -99, 1)) add(pid, 'Challenge beast');
  for (const p of S.players) {
    const L = (E.lineups[p.id] || {}).starters || [];
    if (paid.some(c => L.includes(c) && !(((E.votes[p.id] || {}).boot || {})[c]))) add(p.id, 'Blindsided');
  }
  return out;
}
const awardTags = list => (list && list.length ? `<span class="awards">${list.map(a => `<span class="award">${a}</span>`).join('')}</span>` : '');

let council = null;   // { E, steps, i }
const seenKey = () => `snuffed:seen:${session.code}`;

function councilCheck() {
  if (council || !S || S.phase === 'lobby' || S.phase === 'draft' || !S.episodes) return;
  if (localStorage.getItem('snuffed:ceremony') === 'off') return;
  const last = S.episodes.length ? S.episodes.at(-1).ep : 0, seen = Number(localStorage.getItem(seenKey())) || 0;
  if (last < seen) localStorage.setItem(seenKey(), String(last));        // an episode was taken back: play it again when it returns
  else if (last > seen) openCouncil(S.episodes.at(-1));
}

function buildSteps(E) {
  const R = E.results, steps = [{ k: 'open' }], tally = {};
  for (const p of S.players) for (const [c, n] of Object.entries(((E.votes[p.id] || {}).boot) || {})) if (n) (tally[c] = tally[c] || []).push([p.id, n]);
  const count = c => (tally[c] || []).reduce((a, v) => a + v[1], 0);
  const outIds = R.out.map(o => o.id);
  const decoys = Object.keys(tally).filter(c => !outIds.includes(c)).sort((a, b) => count(a) - count(b)).slice(-3);
  decoys.forEach((c, i) => steps.push({ k: 'slip', cast: c, voters: tally[c], n: count(c), first: i === 0 }));
  const before = S.cast.filter(c => c.out != null && c.out < E.ep).length;
  R.out.forEach((o, i) => {
    if (PAYS(o.how)) steps.push({ k: 'slip', cast: o.id, voters: tally[o.id] || [], n: count(o.id), out: o, nth: before + i + 1, first: !decoys.length && i === 0 });
    steps.push({ k: 'snuff', out: o });
  });
  if (!R.out.length) steps.push({ k: 'nobody' });
  if (R.finale) steps.push({ k: 'winner' });
  steps.push({ k: 'night' });
  return steps;
}

function openCouncil(E) {
  council = { E, steps: buildSteps(E), i: 0 };
  let el = $('#council');
  if (!el) { el = document.createElement('div'); el.id = 'council'; el.className = 'council'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Tribal council'); document.body.appendChild(el); }
  el.hidden = false; document.body.classList.add('in-council');
  for (const id of ['bar', 'main', 'tabbar']) $('#' + id).inert = true;
  drawCouncil();
}

function closeCouncil() {
  if (!council) return;
  const last = S.episodes.length ? S.episodes.at(-1).ep : 0;
  if (council.E.ep === last) localStorage.setItem(seenKey(), String(last));
  council = null;
  $('#council').hidden = true; document.body.classList.remove('in-council');
  for (const id of ['bar', 'main', 'tabbar']) $('#' + id).inert = false;
  draw();
}

function bigAvatar(cid, out) {
  const c = C(cid), letters = c.name.replace(/[^A-Za-z ]/g, '').split(' ').map(w => w[0]).join('').slice(0, 2);
  return `<span class="av av--xl${out ? ' is-out' : ''}" style="--tc:${esc(tribeColor(c.tribe))}" aria-hidden="true">${esc(letters.length === 1 ? c.name.slice(0, 2) : letters)}</span>`;
}

function stepHtml(st) {
  const E = council.E, R = E.results, name = cid => esc(C(cid).name);
  const who = vs => vs.slice().sort((a, b) => b[1] - a[1]).map(([pid, n]) => `<span>${esc(isMe(pid) ? 'You' : P(pid))} ${n}</span>`).join('');
  if (st.k === 'open') return [`<p class="council__k">${esc(S.season.name)} \u00b7 episode ${E.ep}</p>${torch()}<h1>Tribal council</h1>
      <p class="council__say">${R.title ? `\u201c${esc(R.title)}\u201d. ` : ''}Every parchment in ${esc(S.name)} is in the urn.</p>`, 'I\u2019ll read the votes'];
  if (st.k === 'slip') {
    const say = st.out ? (st.out.how === 'fire' ? 'Out at fire-making\u2026' : st.out.how === 'twist' ? 'Sent home by a twist\u2026' : `The ${ordinal(st.nth)} person out of ${esc(S.season.name)}\u2026`) : st.first ? 'First vote\u2026' : 'Next vote\u2026';
    const none = st.out && !st.n;
    return [`<p class="council__k">${say}</p>
      <div class="paper slip"><span class="slip__name">${name(st.cast)}</span>
        <span class="slip__n">${none ? 'not one parchment' : plural(st.n, 'parchment')}</span>${none ? '' : `<span class="slip__who">${who(st.voters)}</span>`}</div>
      <p class="council__say">${st.out ? (none ? '<b>Blindside.</b> Nobody in the league saw it coming.' : `That\u2019s <b>${st.n}</b> ${st.n === 1 ? 'point' : 'points'} across the league.`) : 'Does not count. Still in the game.'}</p>`, st.out ? 'Bring the torch' : 'Next vote'];
  }
  if (st.k === 'snuff') {
    const o = st.out, n = name(o.id);
    const line = o.how === 'quit' ? `<b>${n}</b> laid down the torch and quit the game.` : o.how === 'medevac' ? `<b>${n}</b> was pulled from the game. No vote tonight.` : o.how === 'fire' ? `<b>${n}</b> lost at fire. The tribe has spoken.` : `<b>${n}</b>, the tribe has spoken.`;
    const mine = (E.lineups[S.me.id] || {}).starters || [];
    return [`<p class="council__k">Episode ${E.ep}</p><div class="council__pair">${bigAvatar(o.id, true)}${torch('is-out')}</div><h1>${n}</h1>
      <p class="council__say">${line}${mine.includes(o.id) ? ' <b>That one was in your lineup.</b>' : ''}</p>`, 'Next'];
  }
  if (st.k === 'nobody') return [`<p class="council__k">Episode ${E.ep}</p>${torch()}<h1>Nobody goes home</h1><p class="council__say">Every torch is still lit tonight.</p>`, 'Next'];
  if (st.k === 'winner') return [`<p class="council__k">The winner of ${esc(S.season.name)}</p><div class="council__pair">${bigAvatar(R.winner)}${torch('is-gold')}</div><h1 class="fire">${name(R.winner)}</h1>
      <p class="council__say">Sole Survivor. ${R.finalists.filter(f => f !== R.winner).length ? `${R.finalists.filter(f => f !== R.winner).map(name).join(' and ')} sat beside ${name(R.winner)} at the end.` : ''}</p>`, 'Next'];
  // your night
  const sc = S.scores.eps[E.ep], me = sc[S.me.id], T = S.teams[S.me.id], lines = [];
  const paid = R.out.filter(o => PAYS(o.how));
  for (const o of paid) { const n = ((E.votes[S.me.id] || {}).boot || {})[o.id] || 0; if (n) lines.push(`You called it: <b>${plural(n, 'parchment')}</b> on ${name(o.id)}.`); }
  lines.push(`<b>${num(me.roster)}</b> from your castaways, <b>${num(me.votes)}</b> from your calls.`);
  if (me.opp) lines.push([`You ${me.result === 'win' ? 'beat' : me.result === 'loss' ? 'lost to' : 'tied with'} <b>${me.opp === 'field' ? 'the field' : esc(P(me.opp))}</b>, ${num(me.week)} to ${num(me.oppScore)}${me.duel ? ` (${signed(me.duel)})` : ''}.`, me.result === 'loss']);
  for (const p of S.my.pendingPicks) lines.push(`Your idol was on ${name(p.lost)}. <b>You keep the spot</b>: pick a replacement.`);
  for (const i of (T ? T.items : [])) if (i.from && i.from.ep === E.ep) lines.push(i.from.journey ? 'Lowest score of the week: you went on a journey and came back with <b>an extra vote</b>.' : `${name(i.from.cast)} found something, so you now hold <b>${i.kind === 'idol' ? 'an idol' : 'an extra vote'}</b>.`);
  const mine = awardsFor(E)[S.me.id];
  const place = `${ordinal(rankOf(S.me.id))} of ${S.players.length}`;
  return [`<p class="council__k">Your night \u00b7 episode ${E.ep}</p><span class="bignum${me.total < 0 ? ' is-neg' : ''}" data-to="${me.total}">${num(me.total)}</span>${awardTags(mine)}
      <ul class="council__lines">${lines.map(l => Array.isArray(l) ? `<li${l[1] ? ' class="is-bad"' : ''}>${l[0]}</li>` : `<li>${l}</li>`).join('')}</ul>
      <p class="council__say">${isDone() ? `You finish <b>${place}</b> on ${total(S.me.id)}.` : `You\u2019re <b>${place}</b> on ${total(S.me.id)}.`}</p>`, isDone() ? 'See the final standings' : 'Head back to camp'];
}

function drawCouncil() {
  const el = $('#council'), st = council.steps[council.i], [html, next] = stepHtml(st), last = council.i === council.steps.length - 1;
  el.innerHTML = `<div class="council__stage" aria-live="polite">${html}</div>
    <div class="council__foot"><button type="button" class="btn btn--primary" data-act="council.next">${next}</button>
      <span class="council__dots" aria-hidden="true">${council.steps.map((_, i) => `<i${i <= council.i ? ' class="is-on"' : ''}></i>`).join('')}</span>
      ${last ? '' : '<button type="button" class="btn btn--quiet" data-act="council.skip">Skip to my score</button>'}</div>`;
  el.scrollTop = 0;
  el.querySelector('[data-act="council.next"]').focus({ preventScroll: true });
  const big = el.querySelector('.bignum');
  if (big && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const to = Number(big.dataset.to), t0 = performance.now(), dur = 900;
    const frame = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); big.textContent = num(Math.round(to * e)); if (k < 1 && council) requestAnimationFrame(frame); };
    big.textContent = '0'; requestAnimationFrame(frame);
  }
}

Object.assign(HANDLERS, {
  'council.next'() { if (!council) return; if (council.i >= council.steps.length - 1) { const done = isDone(); closeCouncil(); if (done) { ui.tab = 'league'; draw(); window.scrollTo(0, 0); } } else { council.i++; drawCouncil(); } },
  'council.skip'() { if (!council) return; council.i = council.steps.length - 1; drawCouncil(); },
  'council.replay'(el) { const E = S.episodes.find(e => e.ep === Number(el.dataset.ep)); if (E) openCouncil(E); },
});
document.addEventListener('keydown', e => { if (council && e.key === 'Escape') HANDLERS['council.skip'](); });
