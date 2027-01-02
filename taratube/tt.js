// TaraTube shared helpers: API with the family passcode, time formatting, stats math.
const TT = (() => {
  const API = 'https://music-grid-io-42616e204fd3.herokuapp.com/tt';
  const STAR = '<svg class="star" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.8c.5 0 .9.3 1.1.8l2.4 5.6 6 .6c.5 0 1 .4 1.1.9.2.5 0 1-.4 1.3l-4.6 4 1.4 5.9c.1.5-.1 1-.5 1.3-.4.3-.9.3-1.4.1L12 19.2l-5.1 3.1c-.4.3-1 .2-1.4-.1-.4-.3-.6-.8-.5-1.3l1.4-5.9-4.6-4c-.4-.3-.5-.8-.4-1.3.2-.5.6-.9 1.1-.9l6-.6 2.4-5.6c.2-.5.6-.8 1.1-.8z"/></svg>';

  // Who this is for, and what the big finish is called. Change them here and every page follows.
  const KID = 'Tara', PARENTS = ['Erin', 'Steven'];
  const BORN = [2026, 4, 6];                 // Tara's birthday: year, month (0 is January), day
  const OP = 'Operation Tube-Free';
  // The version of these shared files. Each page loads them with ?v= this; version.txt says what the newest is.
  const V = '20270102';

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };
  let key = store.get('tt.key');
  let gatePromise = null;

  // The "magic word" screen. Resolves with a passcode the server accepted.
  function askKey(wrong) {
    if (gatePromise) return gatePromise;
    gatePromise = new Promise(resolve => {
      const el = document.createElement('div');
      el.className = 'gate';
      el.innerHTML = `<form autocomplete="off">${STAR}<h2>Hi, it's TaraTube</h2>
        <p>What's the family passcode?</p>
        <input type="password" name="k" autocomplete="current-password" aria-label="Passcode" required>
        <button class="big-btn" type="submit">Let me in</button>
        <p class="oops" role="alert">${wrong ? 'That passcode stopped working. Try again?' : ''}</p></form>`;
      document.body.appendChild(el);
      const form = el.querySelector('form'), input = el.querySelector('input'), oops = el.querySelector('.oops');
      setTimeout(() => input.focus(), 50);
      form.onsubmit = async e => {
        e.preventDefault();
        oops.textContent = 'Checking…';
        try {
          const r = await fetch(API + '/check', { headers: { 'x-tt-key': input.value } });
          if (r.ok) {
            key = input.value; store.set('tt.key', key); el.remove(); gatePromise = null; resolve(key);
          } else {
            const j = await r.json().catch(() => ({}));
            oops.textContent = r.status === 401 ? 'Nope! Try again.' : (j.error || 'Something went wrong');
            input.select();
          }
        } catch { oops.textContent = "Can't reach the server. Are you online?"; }
      };
    });
    return gatePromise;
  }

  // quiet: never put the passcode screen up (for saves that happen in the middle of the celebration).
  async function api(path, { method = 'GET', body, quiet = false } = {}) {
    if (!key) { if (quiet) throw new Error('No passcode yet'); await askKey(); }
    const r = await fetch(API + path, {
      method, body: body ? JSON.stringify(body) : undefined,
      headers: { 'content-type': 'application/json', 'x-tt-key': key },
    });
    if (r.status === 401) {
      if (quiet) throw new Error('Wrong passcode');
      store.del('tt.key'); key = null; await askKey(true); return api(path, { method, body });
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Error ' + r.status);
    return j;
  }

  // reason arrives as "pulled,aged"; reasons is the same thing as a list
  const parse = e => ({ ...e, at: new Date(e.at), reasons: e.reason ? String(e.reason).split(',') : [] });
  const cached = () => { try { return (JSON.parse(store.get('tt.events')) || []).map(parse); } catch { return []; } };
  const remember = evs => store.set('tt.events', JSON.stringify(evs));
  async function events() {
    const j = await api('/events');
    remember(j.events);
    if (j.graduation !== undefined) sync('grad', j.graduation);
    if (j.gtube !== undefined) sync('gtube', j.gtube);
    if (j.revealed !== undefined) store.set('tt.revealed', JSON.stringify(j.revealed));
    if (j.settings !== undefined) store.set('tt.settings', JSON.stringify(j.settings || {}));
    return j.events.map(parse).sort((a, b) => a.at - b.at || a.id - b.id);
  }

  // ----- revealed awards: queued trophies that have been opened from the cabinet, { trophyKey: time } -----
  function revealed() { try { return JSON.parse(store.get('tt.revealed')) || {}; } catch { return {}; } }
  async function reveal(key) {
    const j = await api('/reveal', { method: 'POST', body: { key } });
    store.set('tt.revealed', JSON.stringify(j.revealed));
    return j.revealed;
  }

  // ----- settings every phone shares: { tube_days } -----
  function settings() { try { return JSON.parse(store.get('tt.settings')) || {}; } catch { return {}; } }
  async function saveSettings(change) {
    const j = await api('/settings', { method: 'POST', body: change });
    store.set('tt.settings', JSON.stringify(j.settings || {}));
    return j.settings || {};
  }

  // ----- the two endings -----
  // grad: the moment she was done with tubes for good. gtube: the moment the NG tube gave way to a G-tube
  // (the NG log closes, and the tube-free button is still there for later).
  // The server keeps each so every phone agrees. A press that couldn't be saved (no signal) waits in
  // tt.<kind>Pending and is sent again the next time any page loads the log.
  const PATH = { grad: '/graduation', gtube: '/gtube' }, FIELD = { grad: 'graduation', gtube: 'gtube' };
  function moment(kind) {
    const v = store.get(`tt.${kind}Pending`) || store.get(`tt.${kind}`);
    const d = v ? new Date(v) : null;
    return d && !isNaN(d) ? d : null;
  }
  const momentSaved = kind => !store.get(`tt.${kind}Pending`);
  function sync(kind, g) {
    if (g && g.at) { store.set(`tt.${kind}`, g.at); store.del(`tt.${kind}Pending`); return; }
    store.del(`tt.${kind}`);
    const waiting = store.get(`tt.${kind}Pending`);
    if (waiting) mark(kind, new Date(waiting)).catch(() => {});
  }
  async function mark(kind, at) {
    store.set(`tt.${kind}Pending`, at.toISOString());
    const j = await api(PATH[kind], { method: 'POST', body: { at: at.toISOString() }, quiet: true });
    store.set(`tt.${kind}`, j[FIELD[kind]].at); store.del(`tt.${kind}Pending`);
    return new Date(j[FIELD[kind]].at);
  }
  async function unmark(kind) {
    // A press that never reached the server only needs forgetting here; anything else must clear on the server too.
    const onlyHere = !store.get(`tt.${kind}`) && !!store.get(`tt.${kind}Pending`);
    store.del(`tt.${kind}Pending`);
    try { await api(PATH[kind], { method: 'DELETE' }); } catch (e) { if (!onlyHere) throw e; }
    store.del(`tt.${kind}`);
  }
  const grad = () => moment('grad'), gradSaved = () => momentSaved('grad');
  const graduate = at => mark('grad', at), ungraduate = () => unmark('grad');
  const gtube = () => moment('gtube');
  // When the NG log ended, by either ending (the earlier of the two), and both for the awards.
  function ngEnd() { const a = grad(), b = gtube(); return a && b ? (a < b ? a : b) : a || b; }
  const fin = () => { const free = grad(), g = gtube(); return free || g ? { free, gtube: g } : null; };

  // ----- formatting -----
  const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
  function dur(ms, { short = false } = {}) {
    if (ms < MIN) return short ? '<1m' : 'just now';
    const d = Math.floor(ms / DAY), h = Math.floor(ms % DAY / HOUR), m = Math.floor(ms % HOUR / MIN);
    if (d) return `${d}d ${h}h${short ? '' : ` ${m}m`}`;
    if (h) return `${h}h ${m}m`;
    return `${m}m`;
  }
  // Same thing split into parts, for the big timers.
  function durParts(ms) {
    const d = Math.floor(ms / DAY), h = Math.floor(ms % DAY / HOUR), m = Math.floor(ms % HOUR / MIN);
    return d ? [[d, 'd'], [h, 'h'], [m, 'm']] : h ? [[h, 'h'], [m, 'm']] : [[m, 'm']];
  }
  // With seconds, for the tube-free counter: 12d 04h 22m 07s (4m 07s in the first hour)
  function tickParts(ms) {
    ms = Math.max(0, ms);
    const d = Math.floor(ms / DAY), h = Math.floor(ms % DAY / HOUR), m = Math.floor(ms % HOUR / MIN), s = Math.floor(ms % MIN / 1000);
    return d ? [[d, 'd'], [h, 'h'], [m, 'm'], [s, 's']] : h ? [[h, 'h'], [m, 'm'], [s, 's']] : [[m, 'm'], [s, 's']];
  }
  const tickHTML = ms => tickParts(ms).map(([n, u], i) => `<span>${i ? pad(n) : n}<small>${u}</small></span>`).join('');
  const longDate = d => d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const dayStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  const time = d => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  function dayName(d, now = new Date()) {
    const diff = Math.round((dayStart(now) - dayStart(d)) / DAY);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    if (diff > 1 && diff < 7) return d.toLocaleDateString([], { weekday: 'long' });
    return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
  }
  const when = d => `${dayName(d)}, ${time(d)}`;
  const shortDate = d => d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  const pad = n => String(n).padStart(2, '0');
  const toInput = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const sideName = s => (s === 'L' ? 'Left' : 'Right');
  const kindName = k => (k === 'new' ? 'New tube' : 'Same tube');
  const REASONS = { pulled: ['🙈', 'Tara pulled it out'], tape: ['🩹', 'Replacing tape'], aged: ['⏳', 'Tube aged out'], other: ['💭', 'Other'] };
  const reasonName = r => (REASONS[r] ? REASONS[r][1] : '');
  // "🙈 Tara pulled it out + ⏳ Tube aged out"
  const reasonText = e => (e.reasons || []).filter(r => REASONS[r]).map(r => `${REASONS[r][0]} ${REASONS[r][1]}`).join(' + ');
  const cm = v => (v == null ? '' : `${String(v).replace(/\.0$/, '')} cm`);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function toast(msg, { action, onAction, err = false, ms = 6000 } = {}) {
    let el = document.querySelector('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.className = 'toast' + (err ? ' err' : '');
    el.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button type="button">${esc(action)}</button>` : '');
    if (!action) el.style.paddingRight = '18px'; else el.style.paddingRight = '';
    if (action) el.querySelector('button').onclick = () => { el.classList.remove('show'); onAction(); };
    requestAnimationFrame(() => el.classList.add('show'));
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), ms);
  }

  function sky() {
    const s = document.createElement('div');
    s.className = 'sky';
    const spots = [[6, 8], [88, 5], [72, 18], [14, 30], [94, 38], [4, 62], [90, 72], [22, 88], [64, 92], [48, 3]];
    s.innerHTML = spots.map(([x, y], i) => `<i style="left:${x}%;top:${y}%;--s:${8 + (i * 7) % 12}px;--d:${3 + (i % 4)}s">✦</i>`).join('');
    document.body.prepend(s);
  }

  // ----- menu -----
  // A sheet that slides up from the header's menu button. base is '' on the main page and '../' below it.
  function menu({ base = '', here = '' } = {}) {
    const host = document.querySelector('.top-btns') || document.querySelector('.top');
    if (!host) return;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'menu-btn'; btn.setAttribute('aria-label', 'Menu'); btn.setAttribute('aria-haspopup', 'dialog');
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14"/></svg>';
    host.appendChild(btn);

    let bg = null, sheet = null;
    const close = () => { if (!sheet) return; sheet.classList.remove('open'); bg.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); };
    function rows() {
      const g = grad(), gt = gtube(), n = cached().length, muted = store.get('tt.mute') === '1', days = Number(settings().tube_days) || 0;
      const row = (id, icon, title, sub, href, extra = '') =>
        `<a class="menu-row${here === id ? ' here' : ''}${extra}" href="${base}${href}"><i>${icon}</i><span><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></a>`;
      return `<div class="grab"></div>
        ${row('log', '📝', 'Home', g ? 'Tube-free, and counting' : gt ? 'No NG tube, and counting' : 'Log a tube', './')}
        ${row('stats', '📊', 'Stats & records', '', 'stats/')}
        ${row('trophies', '🏆', 'Trophy cabinet', n ? `${n} award${n === 1 ? '' : 's'} so far` : 'One award for every tube', 'trophies/')}
        <a class="menu-row op${g ? ' done' : ''}${here === 'op' ? ' here' : ''}" href="${base}tubefree/"><i>${g ? '💫' : gt ? '👶' : '🚀'}</i>
          <span><b>${esc(OP)}</b><small>${g ? `${esc(KID)} has been tube-free for ${esc(dur(Date.now() - g, { short: true }))}.`
            : gt ? `No NG tube for ${esc(dur(Date.now() - gt, { short: true }))}. One button left, for the day there's no tube at all.`
            : `Break glass when ${esc(KID)} is done with tubes, or done with the NG tube.`}</small></span>
          <em>${g ? 'DONE' : gt ? '1 OF 2' : 'SEALED'}</em></a>
        ${g || gt ? '' : `<button class="menu-row due" type="button"><i>⏳</i><span><b>Tube schedule</b><small>${days ? `A new tube every ${days} day${days === 1 ? '' : 's'}` : 'Off. Set how long one tube can stay in.'}</small></span></button>`}
        <button class="menu-row snd" type="button"><i>${muted ? '🔇' : '🔊'}</i><span><b>Award sounds</b><small>${muted ? 'Off' : 'On'}</small></span></button>`;
    }
    // The tube schedule: how many days one tube may stay in, so the home page can count down to the next one.
    let draft = 30;
    // How old the tubes logged as "aged out" were, in days: a starting point, and a line in the editor.
    function agedDays() {
      let lastNew = null; const ages = [];
      for (const e of cached()) if (e.kind === 'new') { if (lastNew && e.reasons.includes('aged')) ages.push(e.at - lastNew); lastNew = e.at; }
      return ages.length >= 2 ? ages.reduce((a, b) => a + b, 0) / ages.length / DAY : null;
    }
    const dueEditor = () => `<div class="grab"></div><div class="due-ed"><h3>Tube schedule</h3>
      <p>How many days can one tube stay in? Use the number ${esc(KID)}'s care team gave you. The home page then counts down to the next new tube.${agedDays() ? ` The tubes you've logged as aged out were about ${Math.round(agedDays())} days old.` : ''}</p>
      <div class="step"><button type="button" data-step="-1" aria-label="One day fewer">−</button><span><b>${draft}</b>day${draft === 1 ? '' : 's'}</span><button type="button" data-step="1" aria-label="One day more">+</button></div>
      <div class="quick">${[3, 7, 14, 30].map(n => `<button type="button" data-set="${n}" aria-pressed="${n === draft}">${n}</button>`).join('')}</div>
      <button class="big-btn" type="button" data-due="save">Save</button>
      <div class="two"><button class="pill-btn" type="button" data-due="off">Turn it off</button><button class="pill-btn" type="button" data-due="back">Back</button></div></div>`;
    btn.onclick = () => {
      if (!sheet) {
        bg = document.createElement('div'); bg.className = 'menu-bg'; bg.onclick = close;
        sheet = document.createElement('nav'); sheet.className = 'menu'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Menu');
        sheet.addEventListener('click', e => {
          const snd = e.target.closest('.snd');
          if (snd) { store.set('tt.mute', store.get('tt.mute') === '1' ? '0' : '1'); sheet.innerHTML = rows(); return; }
          if (e.target.closest('.due')) {
            const seen = agedDays();                       // start from the usual schedule nearest to what the log shows
            draft = Number(settings().tube_days) || (seen ? [3, 7, 14, 30].reduce((b, n) => (Math.abs(n - seen) < Math.abs(b - seen) ? n : b)) : 30);
            sheet.innerHTML = dueEditor(); return;
          }
          const step = e.target.closest('[data-step]'), set = e.target.closest('[data-set]'), act = e.target.closest('[data-due]');
          if (step || set) { draft = Math.max(1, Math.min(120, step ? draft + Number(step.dataset.step) : Number(set.dataset.set))); sheet.innerHTML = dueEditor(); return; }
          if (act) {
            if (act.dataset.due === 'back') { sheet.innerHTML = rows(); return; }
            const val = act.dataset.due === 'off' ? null : draft;
            act.disabled = true;
            saveSettings({ tube_days: val }).then(() => {
              sheet.innerHTML = rows(); close();
              document.dispatchEvent(new Event('tt:settings'));
              toast(val ? `Counting down to a new tube every ${val} day${val === 1 ? '' : 's'}` : 'Tube schedule is off', { ms: 3500 });
            }).catch(err => { sheet.innerHTML = rows(); toast("Couldn't save: " + err.message, { err: true }); });
            return;
          }
          if (e.target.closest('.here')) { e.preventDefault(); close(); }
        });
        document.body.append(bg, sheet);
        document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
      }
      sheet.innerHTML = rows();
      // Let the sheet land in the page before sliding it up.
      requestAnimationFrame(() => requestAnimationFrame(() => { sheet.classList.add('open'); bg.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); }));
    };
    fitHeader();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitHeader);
    window.addEventListener('resize', fitHeader);
    watchVersion(base);
  }
  // A page left open (or sitting on the home screen) keeps running the files it loaded. When it comes back
  // into view and version.txt names a newer set, it reloads itself once. Never in the middle of an award.
  function watchVersion(base = '') {
    const check = async () => {
      if (document.hidden || document.querySelector('.aw, .sheet.open, .menu.open') || document.body.classList.contains('showing')) return;
      try {
        const r = await fetch(base + 'version.txt?' + Date.now(), { cache: 'no-store' });
        if (!r.ok) return;
        const newest = (await r.text()).trim();
        if (!/^\d{8}\w*$/.test(newest) || newest === V) return;
        let tried = null;
        try { tried = sessionStorage.getItem('tt.reloadedFor'); sessionStorage.setItem('tt.reloadedFor', newest); } catch { return; }
        if (tried !== newest) location.reload();
      } catch {}
    };
    document.addEventListener('visibilitychange', check);
    setTimeout(check, 1500);
  }
  // On narrow phones the header drops its optional buttons (they are all in the menu) instead of overflowing.
  function fitHeader() {
    const top = document.querySelector('.top');
    if (!top) return;
    top.classList.remove('tight');
    if (top.scrollWidth > top.clientWidth + 1) top.classList.add('tight');
  }

  // ----- stats -----
  function stats(evs, now = new Date()) {
    const out = { total: evs.length, news: 0, sames: 0, L: 0, R: 0 };
    const gaps = [];      // time between consecutive placements
    const tubes = [];     // { start, end, redrops, open }
    let tube = null;
    evs.forEach((e, i) => {
      out[e.kind === 'new' ? 'news' : 'sames']++;
      out[e.side]++;
      if (i) gaps.push({ ms: e.at - evs[i - 1].at, from: evs[i - 1].at, to: e.at });
      if (e.kind === 'new') {
        if (tube) { tube.end = e.at; tube.open = false; }
        tube = { start: e.at, end: now, redrops: 0, open: true };
        tubes.push(tube);
      } else if (tube) tube.redrops++;
    });
    const last = evs[evs.length - 1];
    const lastNew = [...evs].reverse().find(e => e.kind === 'new');
    out.last = last; out.lastNew = lastNew;
    out.sinceLast = last ? now - last.at : null;
    out.sinceNew = lastNew ? now - lastNew.at : null;
    out.gaps = gaps;
    const avg = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
    out.avgGap = avg(gaps.map(g => g.ms));
    out.longestGap = gaps.reduce((b, g) => (!b || g.ms > b.ms ? g : b), null);
    out.shortestGap = gaps.reduce((b, g) => (!b || g.ms < b.ms ? g : b), null);
    const closed = tubes.filter(t => !t.open);
    out.tubes = tubes;
    out.avgTubeLife = avg(closed.map(t => t.end - t.start));
    out.longestTube = tubes.reduce((b, t) => (!b || t.end - t.start > b.end - b.start ? t : b), null);
    out.avgRedrops = avg(closed.map(t => t.redrops));
    out.mostRedrops = tubes.reduce((b, t) => (!b || t.redrops > b.redrops ? t : b), null);
    const lens = evs.filter(e => e.length_cm != null).map(e => e.length_cm);
    out.avgLength = avg(lens);
    out.lengthRange = lens.length ? [Math.min(...lens), Math.max(...lens)] : null;
    // Per calendar day
    const byDay = new Map();
    for (const e of evs) { const k = dayStart(e.at).getTime(); byDay.set(k, (byDay.get(k) || 0) + 1); }
    out.byDay = byDay;
    out.busiestDay = [...byDay].reduce((b, [k, n]) => (!b || n > b.n ? { day: new Date(k), n } : b), null);
    // Drop-free days in a row, ending today, and the record
    if (evs.length) {
      let best = 0, run = 0, bestEnd = null;
      for (let d = dayStart(evs[0].at).getTime() + DAY; d <= dayStart(now).getTime(); d += DAY) {
        if (byDay.has(d)) run = 0; else { run++; if (run > best) { best = run; bestEnd = new Date(d); } }
      }
      out.cleanDays = run; out.bestCleanDays = best; out.bestCleanEnd = bestEnd;
    }
    const week = now - 7 * DAY, prev = now - 14 * DAY;
    out.last7 = evs.filter(e => e.at >= week).length;
    out.prev7 = evs.filter(e => e.at >= prev && e.at < week).length;
    out.hours = Array.from({ length: 8 }, () => 0);
    for (const e of evs) out.hours[Math.floor(e.at.getHours() / 3)]++;
    // Is the current stretch a record?
    out.onRecord = out.longestGap && out.sinceLast != null && out.sinceLast > out.longestGap.ms;
    return out;
  }

  return { KID, PARENTS, BORN, OP, V, revealed, reveal, settings, saveSettings, moment, momentSaved, mark, unmark, grad, gradSaved, graduate, ungraduate, gtube, ngEnd, fin, menu, watchVersion, tickParts, tickHTML, longDate, REASONS, reasonName, reasonText, api, events, cached, remember, parse, askKey, stats, dur, durParts, dayStart, dayName, time, when, shortDate, toInput, sideName, kindName, cm, esc, toast, sky, STAR, MIN, HOUR, DAY, store };
})();
