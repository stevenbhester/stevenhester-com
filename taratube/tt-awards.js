// TaraTube awards: every logged entry earns exactly one award, worked out from the log itself so
// every phone agrees. The award after a log is always one that log earned (the rarest, if it earned
// several); the others wait in the queue in the cabinet. With nothing new, the entry pulls a sticker
// (rarity rolled from the entry's id, unseen stickers first).
//
// Some trophies are for time passing rather than for a tube: days without a drop, one tube staying in,
// days without a pull-out, a quiet week, a finished month. Those are earned the moment the time is up,
// with nothing logged, and they wait in the queue too.
//
// TTA.compute(events, fin, shown, now) -> awards, oldest first: [{ id, def, detail, at, n, eventId?, sticker? }]
//     fin    { gtube, free }: the moment the NG tubes ended by moving to a G-tube, and the moment all tubes
//            ended. (A bare Date means free.) At the first of them every trophy and sticker still missing
//            follows, marked grad: true; then "The Whole Face" (chap: true) and/or the final trophy (ult: true).
//     shown  { trophyKey: time } for queued trophies already opened (defaults to what the server last sent)
//     now    the time to judge the time-based trophies up to (defaults to the present)
//   The result also carries .queue (earned, not yet opened), .xp and .rank, .next (what's coming up) and .c (the counts).
// TTA.reveal(award, { capsule, onClose, ... })   the lootbox animation; tap skips, tap again closes
// TTA.unlock()          call inside a tap before any await, so iPhone lets sound play later
const TTA = (() => {
  const HOUR = 3600e3, DAY = 24 * HOUR;
  const RAR = {
    common:    { n: 1, label: 'Common',    stars: 1, pts: 10,  c1: '#ffb38a', c2: '#ff7aa2' },
    uncommon:  { n: 2, label: 'Uncommon',  stars: 2, pts: 25,  c1: '#5fd3b0', c2: '#3aa8d8' },
    rare:      { n: 3, label: 'Rare',      stars: 3, pts: 50,  c1: '#6fa8ff', c2: '#9a7cf0' },
    epic:      { n: 4, label: 'Epic',      stars: 4, pts: 100, c1: '#c06cff', c2: '#ff5fb7' },
    legendary: { n: 5, label: 'Legendary', stars: 5, pts: 200, c1: '#ffd166', c2: '#ff9a3c' },
    mythic:    { n: 6, label: 'Mythic',    stars: 6, pts: 0,   c1: '#ff9dbb', c2: '#9a7cf0' },
  };
  const STICKER_PTS = { common: 5, uncommon: 10, rare: 25, epic: 50, legendary: 100 };
  const D = (ms) => TT.dur(ms, { short: true });
  const hm = d => d.getHours() * 60 + d.getMinutes();
  const dayKey = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
  const pad = n => String(n).padStart(2, '0');
  const BORN = TT.BORN;                                      // [year, month (0-11), day]
  const nth = (d, month, weekday, n) => d.getMonth() === month && d.getDay() === weekday && Math.ceil(d.getDate() / 7) === n;
  // Where the moon is in its month: 0 is new, 0.5 is full.
  const moon = d => { const syn = 29.530588853 * DAY, ref = Date.UTC(2000, 0, 6, 18, 14); return ((((d - ref) % syn) + syn) % syn) / syn; };
  const weekOf = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; };   // its Monday
  const plusDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

  // Everything marked since: GEN2 joined the catalog at this moment. Entries before it keep the award they
  // were shown at the time. Whatever the older log had already earned from the new list waits in the queue
  // (one capsule per ladder, holding every level passed so far).
  const GEN2 = new Date('2027-01-02T06:20:00Z');
  const G2 = list => list.map(a => ({ ...a, since: GEN2 }));

  // ----- achievement catalog -----
  // check(c) returns a detail string when earned at this entry. once: earned one time ever.
  // yearly: once per calendar year. keyed: once per key it returns (a month, a week).
  // Otherwise it's a record that can be beaten again and again.
  // live: earned when `ms` has passed since base(S), with nothing logged. fam + need: a rung on a ladder.
  // secret: shows as ??? in the cabinet until earned.
  const lad = (fam, need) => ({ fam, need, have: c => c[fam] });
  const count = (key, n, id, name, icon, rarity, what) =>
    ({ id, name, icon, rarity, once: true, ...lad(key, n), hint: `Log ${n} ${what}`, check: c => (c[key] === n ? `${n} ${what} logged` : null) });
  const holiday = (id, name, icon, rarity, hint, test, detail) =>
    ({ id, name, icon, rarity, yearly: true, secret: true, hint, check: c => (test(c.at) ? (detail || `${hint} ${c.at.getFullYear()}`) : null) });
  const BASE = { stretch: S => S.last, tubeage: S => S.tubeStart, peace: S => S.lastPull, span: S => S.first };
  const timed = (fam, id, name, icon, rarity, days, what) =>
    ({ id, name, icon, rarity, once: true, fam, need: days * DAY, hint: what, live: { ms: days * DAY, base: BASE[fam], detail: what } });
  const liveToo = (fam, days, detail) => ({ fam, need: days * DAY, live: { ms: days * DAY, base: BASE[fam], detail } });

  const ACH = [
    { id: 'first', name: 'Day One', icon: '🌟', rarity: 'legendary', once: true, hint: 'Log the very first tube',
      check: c => (c.i === 0 ? 'The first tube on the record' : null) },
    { id: 'fresh', name: 'Fresh Start', icon: '✨', rarity: 'uncommon', once: true, hint: 'Log a new tube', ...lad('news', 1),
      check: c => (c.e.kind === 'new' ? 'First brand-new tube logged' : null) },
    { id: 'redrop', name: 'Back in Business', icon: '🔁', rarity: 'uncommon', once: true, hint: 'Log a re-drop', ...lad('sames', 1),
      check: c => (c.e.kind === 'same' ? 'First re-drop of the same tube' : null) },
    { id: 'lefty', name: 'Lefty', icon: '👈', rarity: 'common', once: true, hint: 'Place a tube on the left', ...lad('L', 1),
      check: c => (c.e.side === 'L' ? 'First tube on the left side' : null) },
    { id: 'righty', name: 'Righty', icon: '👉', rarity: 'common', once: true, hint: 'Place a tube on the right', ...lad('R', 1),
      check: c => (c.e.side === 'R' ? 'First tube on the right side' : null) },
    { id: 'switch', name: 'Switcheroo', icon: '🔀', rarity: 'common', once: true, hint: 'Switch sides',
      check: c => (c.prev && c.prev.side !== c.e.side ? `Swapped from ${TT.sideName(c.prev.side).toLowerCase()} to ${TT.sideName(c.e.side).toLowerCase()}` : null) },
    { id: 'pingpong', name: 'Ping Pong', icon: '🏓', rarity: 'rare', once: true, hint: 'Alternate sides 4 times in a row',
      check: c => (c.alt >= 4 ? 'L, R, L, R… four switches in a row' : null) },
    { id: 'measure', name: 'Measure Twice', icon: '📏', rarity: 'common', once: true, hint: 'Log a length', ...lad('lens', 1),
      check: c => (c.e.length_cm != null ? `First length logged: ${TT.cm(c.e.length_cm)}` : null) },
    { id: 'steady', name: 'Steady Hands', icon: '🎯', rarity: 'rare', once: true, hint: 'Same length 5 times in a row',
      check: c => (c.sameLen >= 5 ? `${TT.cm(c.e.length_cm)} five times running` : null) },

    { id: 'early', name: 'Early Bird', icon: '🐣', rarity: 'uncommon', once: true, hint: 'Log one between 5 and 8am', ...lad('earlies', 1),
      check: c => (c.mins >= 300 && c.mins < 480 ? `First early-morning tube, ${TT.time(c.at)}` : null) },
    { id: 'day', name: 'Sunshine Shift', icon: '☀️', rarity: 'uncommon', once: true, hint: 'Log one between 8am and 5pm', ...lad('dayshifts', 1),
      check: c => (c.mins >= 480 && c.mins < 1020 ? `First daytime tube, ${TT.time(c.at)}` : null) },
    { id: 'evening', name: 'Golden Hour', icon: '🌇', rarity: 'uncommon', once: true, hint: 'Log one between 5 and 10pm', ...lad('evenings', 1),
      check: c => (c.mins >= 1020 && c.mins < 1320 ? `First evening tube, ${TT.time(c.at)}` : null) },
    { id: 'night', name: 'Night Owl', icon: '🦉', rarity: 'rare', once: true, hint: 'Log one between 10pm and 5am', ...lad('nights', 1),
      check: c => (c.mins >= 1320 || c.mins < 300 ? `First nighttime tube, ${TT.time(c.at)}` : null) },
    { id: 'three', name: '3AM Club', icon: '🌙', rarity: 'rare', once: true, secret: true, hint: 'Log one in the 3 o\'clock hour of the night',
      check: c => (c.at.getHours() === 3 ? `Up at ${TT.time(c.at)}. Legend.` : null) },
    { id: 'nightpro', name: 'Night Shift Pro', icon: '🌌', rarity: 'epic', once: true, hint: 'Log 10 nighttime tubes', ...lad('nights', 10),
      check: c => (c.nights === 10 ? '10 tubes between 10pm and 5am' : null) },
    { id: 'wish', name: 'Make a Wish', icon: '🌠', rarity: 'epic', once: true, secret: true, hint: 'Log one at 11:11',
      check: c => (c.at.getMinutes() === 11 && c.at.getHours() % 12 === 11 ? `Logged at exactly ${TT.time(c.at)}` : null) },
    { id: 'lucky', name: 'Lucky Numbers', icon: '🍀', rarity: 'rare', once: true, secret: true, hint: 'Log one at a time like 2:22',
      check: c => { const h = c.at.getHours() % 12 || 12, m = c.at.getMinutes(); return (h < 10 && m === h * 11) || (h >= 10 && m === h) ? `Logged at ${TT.time(c.at)}` : null; } },
    { id: 'weekend', name: 'Weekend Warrior', icon: '🎉', rarity: 'uncommon', once: true, hint: 'Log one on a weekend', ...lad('weekends', 1),
      check: c => (c.at.getDay() % 6 === 0 ? `First ${c.at.toLocaleDateString([], { weekday: 'long' })} tube` : null) },

    { id: 'double', name: 'Double Header', icon: '✌️', rarity: 'uncommon', once: true, hint: 'Two in one day',
      check: c => (c.today === 2 ? 'Two tubes in one day' : null) },
    { id: 'hattrick', name: 'Hat Trick', icon: '🎩', rarity: 'rare', once: true, hint: 'Three in one day',
      check: c => (c.today === 3 ? 'Three tubes in one day. Hang in there.' : null) },
    { id: 'gap24', name: 'Full Day', icon: '🌤️', rarity: 'uncommon', once: true, hint: '24 hours without a drop', ...liveToo('stretch', 1, '24 hours without a drop'),
      check: c => (c.gap >= DAY ? `${D(c.gap)} without a drop` : null) },
    { id: 'gap48', name: 'Two Day Glow', icon: '🌈', rarity: 'rare', once: true, hint: '2 days without a drop', ...liveToo('stretch', 2, '2 days without a drop'),
      check: c => (c.gap >= 2 * DAY ? `${D(c.gap)} without a drop` : null) },
    { id: 'gap72', name: 'Three Day Unicorn', icon: '🦄', rarity: 'epic', once: true, hint: '3 days without a drop', ...liveToo('stretch', 3, '3 days without a drop'),
      check: c => (c.gap >= 3 * DAY ? `${D(c.gap)} without a drop` : null) },
    { id: 'gap7', name: 'A Whole Week!', icon: '👑', rarity: 'legendary', once: true, hint: 'A week without a drop', ...liveToo('stretch', 7, 'A week without a drop'),
      check: c => (c.gap >= 7 * DAY ? `${D(c.gap)} without a drop` : null) },

    count('total', 5, 'n5', 'High Five', '✋', 'common', 'entries'),
    count('total', 10, 'n10', 'Double Digits', '🔟', 'uncommon', 'entries'),
    count('total', 25, 'n25', 'Quarter Century', '🥉', 'rare', 'entries'),
    count('total', 50, 'n50', 'Half Hundred', '🥈', 'epic', 'entries'),
    count('total', 100, 'n100', 'Century Club', '💯', 'legendary', 'entries'),
    count('total', 250, 'n250', 'Tube Titan', '🏛️', 'legendary', 'entries'),
    count('news', 5, 't5', 'Tube Collector', '🧺', 'uncommon', 'new tubes'),
    count('news', 10, 't10', 'Tube Connoisseur', '🍷', 'rare', 'new tubes'),
    count('news', 25, 't25', 'Tube Sommelier', '🎩', 'epic', 'new tubes'),
    count('news', 50, 't50', 'Tube Tycoon', '💎', 'legendary', 'new tubes'),
    count('sames', 10, 'r10', 'Re-Drop Regular', '🔂', 'uncommon', 're-drops'),
    count('sames', 25, 'r25', 'Re-Drop Royalty', '🫅', 'rare', 're-drops'),
    count('sames', 50, 'r50', 'Re-Drop Deity', '⛩️', 'epic', 're-drops'),

    { id: 'week', name: 'One Week In', icon: '📅', rarity: 'rare', once: true, hint: 'Keep logging for a week', ...liveToo('span', 7, 'One week on the record'),
      check: c => (c.age >= 7 * DAY ? 'One week on the record' : null) },
    { id: 'month', name: 'One Month Strong', icon: '🗓️', rarity: 'epic', once: true, hint: 'Keep logging for a month', ...liveToo('span', 30, 'One month on the record'),
      check: c => (c.age >= 30 * DAY ? 'One month on the record' : null) },
    { id: 'hundred', name: '100 Days', icon: '🎖️', rarity: 'legendary', once: true, hint: 'Keep logging for 100 days', ...liveToo('span', 100, '100 days on the record'),
      check: c => (c.age >= 100 * DAY ? '100 days on the record' : null) },

    { id: 'houdini', name: 'Little Houdini', icon: '🙈', rarity: 'uncommon', once: true, hint: 'Log a time Tara pulled it out', ...lad('pulls', 1),
      check: c => (c.why('pulled') ? 'First great escape on record' : null) },
    count('pulls', 10, 'escape10', 'Escape Artist', '🪄', 'rare', 'pull-outs'),
    count('pulls', 25, 'escape25', 'Master Escapist', '🎪', 'epic', 'pull-outs'),
    { id: 'tape', name: 'Fresh Tape', icon: '🩹', rarity: 'common', once: true, hint: 'Log a tape change', ...lad('tapes', 1),
      check: c => (c.why('tape') ? 'First re-tape logged' : null) },
    count('tapes', 10, 'tape10', 'Tape Master', '🎀', 'rare', 'tape changes'),
    { id: 'retire', name: 'Retirement Party', icon: '🥳', rarity: 'uncommon', once: true, hint: 'Log a tube that aged out', ...lad('aged', 1),
      check: c => (c.why('aged') ? 'A tube made it all the way to retirement' : null) },
    count('aged', 5, 'retire5', 'Full Term', '🎓', 'epic', 'tubes that aged out'),
    { id: 'handsoff', name: 'Hands Off', icon: '🧤', rarity: 'epic', hint: 'Longest stretch without Tara pulling it out',
      check: c => (c.pullGap != null && c.pullGaps >= 3 && c.pullGap > c.maxPullGap ? `${D(c.pullGap)} without a pull-out, a new record` : null) },

    // Records: can be won again every time they're beaten.
    { id: 'longest', name: 'Personal Best', icon: '🏆', rarity: 'epic', hint: 'Beat the longest stretch between drops',
      check: c => (c.gaps >= 4 && c.gap > c.maxGap ? `New record: ${D(c.gap)} between drops (was ${D(c.maxGap)})` : null) },
    { id: 'quickest', name: 'Speedrun', icon: '⚡', rarity: 'uncommon', hint: 'Beat the quickest re-drop',
      check: c => (c.gaps >= 4 && c.gap < c.minGap ? `Quickest turnaround yet: ${D(c.gap)}. Any%.` : null) },
    { id: 'irontube', name: 'Iron Tube', icon: '🛡️', rarity: 'epic', hint: 'A tube that outlasts every other',
      check: c => (c.tubeLife != null && c.lives >= 2 && c.tubeLife > c.maxLife ? `Last tube lasted ${D(c.tubeLife)}, longest ever` : null) },
    { id: 'leftlane', name: 'Left Lane Legend', icon: '⬅️', rarity: 'rare', hint: 'Longest run on the left',
      check: c => (c.endedRun && c.endedRun.side === 'L' && c.bestRun.L && c.endedRun.ms > c.bestRun.L ? `${D(c.endedRun.ms)} straight on the left` : null) },
    { id: 'rightside', name: 'Right Side Royalty', icon: '➡️', rarity: 'rare', hint: 'Longest run on the right',
      check: c => (c.endedRun && c.endedRun.side === 'R' && c.bestRun.R && c.endedRun.ms > c.bestRun.R ? `${D(c.endedRun.ms)} straight on the right` : null) },
    { id: 'daily', name: 'Daily Grind', icon: '☕', rarity: 'uncommon', hint: 'Most days in a row with a tube',
      check: c => ([3, 5, 7, 10, 14, 21, 30, 45, 60, 90].includes(c.streak) && c.streak > c.bestStreak ? `A tube change ${c.streak} days in a row` : null) },

    holiday('thanksgiving', 'Turkey Tube', '🦃', 'epic', 'Thanksgiving',
      d => d.getMonth() === 10 && d.getDay() === 4 && d.getDate() >= 22 && d.getDate() <= 28),
    holiday('christmas', 'Merry Tubemas', '🎄', 'epic', 'Christmas', d => d.getMonth() === 11 && (d.getDate() === 24 || d.getDate() === 25)),
    holiday('newyear', 'Happy New Tube', '🎆', 'epic', 'New Year\'s', d => (d.getMonth() === 11 && d.getDate() === 31) || (d.getMonth() === 0 && d.getDate() === 1)),
    holiday('halloween', 'Spooky Tube', '🎃', 'epic', 'Halloween', d => d.getMonth() === 9 && d.getDate() === 31),
    holiday('valentine', 'Tube Love', '💘', 'epic', 'Valentine\'s Day', d => d.getMonth() === 1 && d.getDate() === 14),
    holiday('july4', 'Tube-ependence Day', '🎇', 'epic', 'the Fourth of July', d => d.getMonth() === 6 && d.getDate() === 4),
    holiday('birthday', 'Birthday Girl', '🎂', 'legendary', 'Tara\'s birthday', d => d.getMonth() === 4 && d.getDate() === 6),

    // ---------- added January 2027 ----------
    ...G2([
      // more rungs on the counting ladders
      count('total', 15, 'n15', 'Fifteen Down', '🧮', 'uncommon', 'entries'),
      count('total', 20, 'n20', 'A Full Score', '🎼', 'uncommon', 'entries'),
      count('total', 30, 'n30', 'Thirty Deep', '🌊', 'rare', 'entries'),
      count('total', 40, 'n40', 'Forty Winks Lost', '😴', 'rare', 'entries'),
      count('total', 75, 'n75', 'Diamond Jubilee', '💠', 'epic', 'entries'),
      count('total', 150, 'n150', 'Sesquicentennial', '🏟️', 'legendary', 'entries'),
      count('total', 200, 'n200', 'Double Century', '🗿', 'legendary', 'entries'),
      count('news', 3, 't3', 'Third Tube\'s the Charm', '🧿', 'common', 'new tubes'),
      count('news', 15, 't15', 'Bulk Order', '📦', 'rare', 'new tubes'),
      count('news', 20, 't20', 'Wholesale Account', '🏬', 'epic', 'new tubes'),
      count('news', 35, 't35', 'Preferred Customer', '💳', 'epic', 'new tubes'),
      count('sames', 3, 'r3', 'Again', '↩️', 'common', 're-drops'),
      count('sames', 5, 'r5', 'And Again', '🔄', 'uncommon', 're-drops'),
      count('sames', 15, 'r15', 'Once More, With Feeling', '🎭', 'rare', 're-drops'),
      count('sames', 35, 'r35', 'Old Hands', '🤲', 'epic', 're-drops'),
      count('pulls', 3, 'escape3', 'Repeat Performance', '🎬', 'common', 'pull-outs'),
      count('pulls', 5, 'escape5', 'Quick Hands', '🖐️', 'uncommon', 'pull-outs'),
      count('pulls', 15, 'escape15', 'Flight Risk', '🛫', 'rare', 'pull-outs'),
      count('pulls', 20, 'escape20', 'Most Wanted', '🕵️', 'epic', 'pull-outs'),
      count('pulls', 35, 'escape35', 'Escape Velocity', '🚀', 'epic', 'pull-outs'),
      count('pulls', 50, 'escape50', 'The Great Escapist', '🗝️', 'legendary', 'pull-outs'),
      count('tapes', 3, 'tape3', 'Sticking With It', '📎', 'common', 'tape changes'),
      count('tapes', 5, 'tape5', 'On a Roll', '🎞️', 'uncommon', 'tape changes'),
      count('tapes', 20, 'tape20', 'Tenured, Department of Tape', '🏢', 'epic', 'tape changes'),
      count('aged', 2, 'retire2', 'Pension Plan', '🪙', 'uncommon', 'tubes that aged out'),
      count('aged', 3, 'retire3', 'Gold Watch', '⌚', 'rare', 'tubes that aged out'),
      count('aged', 8, 'retire8', 'Retirement Community', '🏖️', 'epic', 'tubes that aged out'),
      count('aged', 12, 'retire12', 'Hall of Fame', '🎗️', 'legendary', 'tubes that aged out'),
      count('nights', 3, 'night3', 'Up Again', '🕯️', 'uncommon', 'nighttime tubes'),
      count('nights', 5, 'night5', 'Moonlighting', '🌛', 'rare', 'nighttime tubes'),
      count('nights', 15, 'night15', 'Graveyard Shift', '🦇', 'epic', 'nighttime tubes'),
      count('nights', 25, 'night25', 'Nocturnal', '🌃', 'legendary', 'nighttime tubes'),
      count('earlies', 3, 'early3', 'Before Coffee', '🥱', 'uncommon', 'early-morning tubes'),
      count('earlies', 5, 'early5', 'Dawn Patrol', '🌅', 'rare', 'early-morning tubes'),
      count('earlies', 10, 'early10', 'Sunrise Regular', '🐓', 'epic', 'early-morning tubes'),
      count('dayshifts', 10, 'day10', 'Business Hours', '💼', 'uncommon', 'daytime tubes'),
      count('dayshifts', 25, 'day25', 'Nine to Five', '🏙️', 'rare', 'daytime tubes'),
      count('evenings', 5, 'evening5', 'Dinner and a Tube', '🍽️', 'uncommon', 'evening tubes'),
      count('evenings', 10, 'evening10', 'Prime Time', '📺', 'rare', 'evening tubes'),
      count('evenings', 25, 'evening25', 'Evening Regulars', '🌆', 'epic', 'evening tubes'),
      count('weekends', 5, 'weekend5', 'No Weekends Off', '🛠️', 'uncommon', 'weekend tubes'),
      count('weekends', 10, 'weekend10', 'Working Weekends', '🗂️', 'rare', 'weekend tubes'),
      count('weekends', 20, 'weekend20', 'What Is a Weekend?', '🤷', 'epic', 'weekend tubes'),
      count('L', 5, 'left5', 'Left Leaning', '↖️', 'common', 'tubes on the left'),
      count('L', 10, 'left10', 'Left Nostril Laureate', '📜', 'rare', 'tubes on the left'),
      count('L', 25, 'left25', 'Hard to Port', '⚓', 'epic', 'tubes on the left'),
      count('R', 5, 'right5', 'Right Leaning', '↗️', 'common', 'tubes on the right'),
      count('R', 10, 'right10', 'Right Nostril Laureate', '🏅', 'rare', 'tubes on the right'),
      count('R', 25, 'right25', 'Hard to Starboard', '🧭', 'epic', 'tubes on the right'),
      count('lens', 5, 'len5', 'For the Record', '📝', 'common', 'lengths'),
      count('lens', 15, 'len15', 'Meticulous', '🔬', 'rare', 'lengths'),

      // good stretches: earned while they are happening, no tube needed
      timed('stretch', 'gap4', 'Four Day Weekend', '🏝️', 'epic', 4, '4 days without a drop'),
      timed('stretch', 'gap5', 'A Full Work Week', '📆', 'epic', 5, '5 days without a drop'),
      timed('stretch', 'gap10', 'Ten Day Forecast: Clear', '🌞', 'legendary', 10, '10 days without a drop'),
      timed('stretch', 'gap14', 'Fortnight', '🏰', 'legendary', 14, 'Two weeks without a drop'),
      timed('stretch', 'gap21', 'Three Weeks Running', '🎠', 'legendary', 21, 'Three weeks without a drop'),
      timed('stretch', 'gap30', 'A Whole Month!', '🌕', 'legendary', 30, 'A month without a drop'),
      timed('tubeage', 'age3', 'Settling In', '🪴', 'common', 3, 'One tube, three days old'),
      timed('tubeage', 'age7', 'Tenure Track', '🎒', 'uncommon', 7, 'One tube, a week old'),
      timed('tubeage', 'age14', 'Tenured', '📚', 'rare', 14, 'One tube, two weeks old'),
      timed('tubeage', 'age21', 'Senior Fellow', '🪑', 'epic', 21, 'One tube, three weeks old'),
      timed('tubeage', 'age28', 'Emeritus', '🏺', 'legendary', 28, 'One tube, four weeks old'),
      timed('peace', 'peace3', 'Truce', '🏳️', 'uncommon', 3, '3 days without a pull-out'),
      timed('peace', 'peace7', 'Ceasefire', '🕊️', 'rare', 7, 'A week without a pull-out'),
      timed('peace', 'peace14', 'Peace Treaty', '✍️', 'epic', 14, 'Two weeks without a pull-out'),
      timed('peace', 'peace21', 'Armistice', '📯', 'epic', 21, 'Three weeks without a pull-out'),
      timed('peace', 'peace30', 'Lasting Peace', '☮️', 'legendary', 30, 'A month without a pull-out'),
      timed('peace', 'peace60', 'Peace Prize', '🏵️', 'legendary', 60, 'Two months without a pull-out'),
      timed('span', 'span50', 'Fifty Days In', '🧗', 'rare', 50, '50 days on the record'),
      timed('span', 'span150', 'One Hundred Fifty', '🏔️', 'epic', 150, '150 days on the record'),
      timed('span', 'span200', 'Two Hundred Days', '⛰️', 'epic', 200, '200 days on the record'),
      timed('span', 'span365', 'A Year of Showing Up', '🎊', 'legendary', 365, 'A full year on the record'),
      { id: 'quietweek', name: 'Quiet Week', icon: '🤫', rarity: 'rare', weekly: true, fold: true, hint: 'A Monday-to-Sunday week with one tube or none' },
      { id: 'quiet2', name: 'Two Quiet Weeks', icon: '😌', rarity: 'epic', once: true, ...lad('quietRun', 2), hint: 'Two quiet weeks in a row' },
      { id: 'quiet4', name: 'A Quiet Month', icon: '🛏️', rarity: 'legendary', once: true, ...lad('quietRun', 4), hint: 'Four quiet weeks in a row' },
      { id: 'quiet8', name: 'Suspiciously Quiet', icon: '🦗', rarity: 'legendary', once: true, ...lad('quietRun', 8), hint: 'Eight quiet weeks in a row' },
      // tubes that lived their whole life without one pull-out, and how many of those in a row
      ...[[1, 'clean1', 'Left Alone', '🙌', 'uncommon', 'A tube lived its whole life without one pull-out'], [2, 'clean2', 'Twice in a Row', '✌🏼', 'rare', 'Two tubes in a row without a pull-out'],
        [3, 'clean3', 'Three-Peat', '🎰', 'epic', 'Three tubes in a row without a pull-out'], [5, 'clean5', 'Dynasty', '🏯', 'legendary', 'Five tubes in a row without a pull-out']]
        .map(([n, id, name, icon, rarity, what]) => ({ id, name, icon, rarity, once: true, ...lad('untouched', n), hint: what,
          check: c => (c.e.kind === 'new' && c.untouched === n ? what : null) })),
      { id: 'report', name: 'Monthly Report', icon: '🗞️', rarity: 'epic', monthly: true, hint: 'Finish a month' },
      { id: 'podium', name: 'Podium Finish', icon: '🏁', rarity: 'uncommon', hint: 'One of the three longest stretches between drops',
        check: c => (c.gaps >= 6 && (c.longer === 1 || c.longer === 2) ? `${D(c.gap)} between drops, the ${c.longer === 1 ? 'second' : 'third'} longest ever` : null) },
      { id: 'above', name: 'Better Than Usual', icon: '👍', rarity: 'uncommon', hint: 'A stretch half again as long as the average',
        check: c => (c.gaps >= 6 && c.gap >= DAY && c.gap >= 1.5 * c.avgGap ? `That one held ${D(c.gap)}. The usual is ${D(c.avgGap)}.` : null) },
      { id: 'setforget', name: 'Set It and Forget It', icon: '🧘', rarity: 'rare', hint: 'A tube that lasts 3 days and never needs a re-drop',
        check: c => (c.tubeLife != null && c.endedDrops === 0 && c.tubeLife >= 3 * DAY ? `The last tube went in once and stayed ${D(c.tubeLife)}` : null) },
      { id: 'nodo3', name: 'No Do-Overs', icon: '🥇', rarity: 'rare', once: true, hint: 'Three tubes in a row that never needed a re-drop', need: 3, have: c => c.cleanRun,
        check: c => (c.e.kind === 'new' && c.cleanRun === 3 ? 'Three tubes in a row went in once and stayed' : null) },

      // moments
      { id: 'saved', name: 'Saved Us the Trouble', icon: '🤝', rarity: 'uncommon', once: true, hint: 'She pulls out a tube that was due anyway',
        check: c => (c.why('pulled') && c.why('aged') ? 'She pulled it out. It was due anyway.' : null) },
      { id: 'works', name: 'The Works', icon: '🍔', rarity: 'rare', once: true, hint: 'Three reasons at once',
        check: c => (c.whyN >= 3 ? 'Three reasons for one tube change' : null) },
      { id: 'newside', name: 'New Tube, New Side', icon: '🪞', rarity: 'common', once: true, hint: 'A new tube on the other side',
        check: c => (c.e.kind === 'new' && c.prev && c.prev.side !== c.e.side ? 'Fresh tube, fresh nostril' : null) },
      { id: 'turns3', name: 'Taking Turns', icon: '⚖️', rarity: 'uncommon', once: true, hint: 'Three new tubes in a row, switching sides each time', need: 3, have: c => c.newAlt,
        check: c => (c.e.kind === 'new' && c.newAlt === 3 ? 'Three new tubes running, a different side each time' : null) },
      { id: 'lives3', name: 'Nine Lives', icon: '🐈', rarity: 'uncommon', once: true, hint: 'Re-drop the same tube 3 times',
        check: c => (c.e.kind === 'same' && c.tubeDrops === 3 ? 'The same tube, back in for the third time' : null) },
      { id: 'lives5', name: 'Still Going', icon: '🔋', rarity: 'rare', once: true, hint: 'Re-drop the same tube 5 times',
        check: c => (c.e.kind === 'same' && c.tubeDrops === 5 ? 'The same tube, back in for the fifth time' : null) },
      { id: 'round2', name: 'Round Two', icon: '🥊', rarity: 'uncommon', once: true, hint: 'Two placements within the hour',
        check: c => (c.gap != null && c.gap < HOUR ? `Back in after ${D(c.gap)}` : null) },
      { id: 'growing', name: 'Growing Girl', icon: '📈', rarity: 'rare', hint: 'A longer measurement than ever before',
        check: c => (c.e.length_cm != null && c.lenSeen && c.e.length_cm > c.maxLen ? `Measured at ${TT.cm(c.e.length_cm)}, up from ${TT.cm(c.maxLen)}. Somebody is growing.` : null) },
      { id: 'allweek', name: 'Seven for Seven', icon: '🗃️', rarity: 'rare', once: true, hint: 'A tube on every day of the week', need: 7, have: c => c.wdaysN,
        check: c => (c.wdaysN === 7 ? 'Every day of the week now has a tube to its name' : null) },
      { id: 'clock8', name: 'Around the Clock', icon: '🕰️', rarity: 'epic', once: true, hint: 'A tube in every 3-hour stretch of the day', need: 8, have: c => c.blocksN,
        check: c => (c.blocksN === 8 ? 'Morning, noon and night: all eight 3-hour stretches covered' : null) },
      { id: 'clock24', name: 'Open 24 Hours', icon: '🏪', rarity: 'legendary', once: true, hint: 'A tube in every hour of the day', need: 24, have: c => c.hoursN,
        check: c => (c.hoursN === 24 ? 'A tube logged in every single hour of the day' : null) },
      { id: 'fullset', name: 'Full Set', icon: '🃏', rarity: 'uncommon', once: true, hint: 'Use all four reasons', need: 4, have: c => c.reasonsN,
        check: c => (c.reasonsN === 4 ? 'Pulled out, tape, aged out and other: the full set' : null) },
      { id: 'bingo31', name: 'Calendar Bingo', icon: '🎱', rarity: 'legendary', once: true, hint: 'A tube on every date, the 1st to the 31st', need: 31, have: c => c.mdaysN,
        check: c => (c.mdaysN === 31 ? 'Every date from the 1st to the 31st' : null) },

      // secrets
      { id: 'slam', name: 'Grand Slam', icon: '🧨', rarity: 'epic', once: true, secret: true, hint: 'Four in one day',
        check: c => (c.today === 4 ? 'Four in one day. That is plenty.' : null) },
      { id: 'dblshift', name: 'Double Shift', icon: '🌗', rarity: 'epic', once: true, secret: true, hint: 'Two in the same night',
        check: c => (c.nightCount === 2 ? 'Two tubes in one night' : null) },
      { id: 'clockwork', name: 'Like Clockwork', icon: '⏰', rarity: 'rare', once: true, secret: true, hint: 'The same time of day as the tube before',
        check: c => (c.clockwork ? `${TT.time(c.at)} again, same as last time` : null) },
      { id: 'midnight', name: 'Stroke of Midnight', icon: '🕛', rarity: 'rare', once: true, secret: true, hint: 'Log one right at midnight',
        check: c => (c.mins < 10 ? `Logged at ${TT.time(c.at)}` : null) },
      { id: 'noon', name: 'High Noon', icon: '🤠', rarity: 'rare', once: true, secret: true, hint: 'Log one right at noon',
        check: c => (c.mins >= 720 && c.mins < 730 ? `Logged at ${TT.time(c.at)}` : null) },
      { id: 'dot', name: 'On the Dot', icon: '⏱️', rarity: 'uncommon', once: true, secret: true, hint: 'Log one exactly on the hour',
        check: c => (c.at.getMinutes() === 0 ? `${TT.time(c.at)} exactly` : null) },
      { id: 'count1234', name: 'One, Two, Three, Four', icon: '🔢', rarity: 'rare', once: true, secret: true, hint: 'Log one at 12:34',
        check: c => (c.at.getHours() % 12 === 0 && c.at.getMinutes() === 34 ? `Logged at ${TT.time(c.at)}` : null) },
      { id: 'fullmoon', name: 'Full Moon', icon: '🐺', rarity: 'rare', once: true, secret: true, hint: 'Log one under a full moon',
        check: c => (Math.abs(moon(c.at) - 0.5) < 0.017 ? 'Placed under a full moon' : null) },
      { id: 'fri13', name: 'Friday the 13th', icon: '🐈‍⬛', rarity: 'epic', once: true, secret: true, hint: 'Log one on a Friday the 13th',
        check: c => (c.at.getDay() === 5 && c.at.getDate() === 13 ? 'Friday the 13th. It went fine.' : null) },
      { id: 'older', name: 'Another Month Older', icon: '🌱', rarity: 'rare', secret: true, hint: `A tube on the day ${TT.KID} turns another month older`,
        keyed: c => (c.monthsOld ? `older-${c.at.getFullYear()}-${pad(c.at.getMonth() + 1)}` : null),
        title: c => `${c.monthsOld} Months Old`,
        check: c => (c.monthsOld ? `${TT.KID} is ${c.monthsOld} months old today` : null) },
      holiday('mothers', 'Mother\'s Day Shift', '💐', 'epic', 'Mother\'s Day', d => nth(d, 4, 0, 2)),
      holiday('fathers', 'Father\'s Day Shift', '👔', 'epic', 'Father\'s Day', d => nth(d, 5, 0, 3)),
      holiday('labor', 'Labor Day, Worked', '🧰', 'epic', 'Labor Day', d => nth(d, 8, 1, 1)),
      holiday('fools', 'Not a Joke', '🤡', 'epic', 'April Fools\' Day', d => d.getMonth() === 3 && d.getDate() === 1, 'April 1st. Not a joke.'),
      holiday('stpat', 'Lucky Day', '☘️', 'epic', 'St. Patrick\'s Day', d => d.getMonth() === 2 && d.getDate() === 17),
      holiday('longnight', 'Longest Night', '🌑', 'epic', 'The longest night of the year', d => d.getMonth() === 11 && d.getDate() === 21, 'The longest night of the year. It felt like it.'),
      holiday('longday', 'Longest Day', '🌻', 'epic', 'The longest day of the year', d => d.getMonth() === 5 && d.getDate() === 21, 'The longest day of the year'),
      holiday('leap', 'Leap Day', '🐸', 'legendary', 'Leap Day', d => d.getMonth() === 1 && d.getDate() === 29, 'February 29th. It only comes round every four years.'),
      holiday('halfbday', 'Half Birthday', '🍰', 'epic', `${TT.KID}'s half birthday`, d => d.getMonth() === (BORN[1] + 6) % 12 && d.getDate() === BORN[2]),
      holiday('spring', 'Spring Forward', '🌷', 'epic', 'The day the clocks spring forward', d => nth(d, 2, 0, 2), 'Lost an hour. Placed a tube anyway.'),
      holiday('fallback', 'Fall Back', '🍂', 'epic', 'The day the clocks fall back', d => nth(d, 10, 0, 1), 'An extra hour, and this is how it was spent.'),
    ]),
  ];
  const BY = Object.fromEntries(ACH.map(a => [a.id, a]));
  const LIVE = ACH.filter(a => a.live);
  const QUIET = BY.quietweek, REPORT = BY.report;

  // Ladders: trophies that are rungs of the same climb, lowest first.
  const FAM_INFO = {
    total: ['Tubes placed', 'ladder'], news: ['Brand-new tubes', 'ladder'], sames: ['Re-drops', 'ladder'], pulls: ['Great escapes', 'ladder'],
    tapes: ['Tape jobs', 'ladder'], aged: ['Tubes that went the distance', 'ladder'], nights: ['Night shift', 'ladder'], earlies: ['Early shift', 'ladder'],
    dayshifts: ['Day shift', 'ladder'], evenings: ['Evening shift', 'ladder'], weekends: ['Weekends', 'ladder'], L: ['Left side', 'ladder'], R: ['Right side', 'ladder'],
    lens: ['Measurements', 'ladder'], stretch: ['Days without a drop', 'calm'], tubeage: ['One tube, still in', 'calm'], peace: ['Days without a pull-out', 'calm'],
    span: ['Time on the record', 'time'], quietRun: ['Quiet weeks in a row', 'calm'], untouched: ['Tubes she left alone', 'calm'],
  };
  const FAMS = Object.fromEntries(Object.entries(FAM_INFO).map(([fam, [label, cat]]) =>
    [fam, { fam, label, cat, timed: !!BASE[fam], tiers: ACH.filter(a => a.fam === fam).sort((a, b) => a.need - b.need) }]));
  // Where each trophy sits in the cabinet.
  const CAT_IDS = {
    calm: ['handsoff', 'longest', 'irontube', 'podium', 'above', 'setforget', 'quietweek', 'nodo3'],
    time: ['report'],
  };
  for (const a of ACH) {
    a.cat = a.fam ? FAMS[a.fam].cat : CAT_IDS.calm.includes(a.id) ? 'calm' : CAT_IDS.time.includes(a.id) ? 'time' : (a.secret || a.yearly) ? 'secret' : 'moment';
    if (a.fam) a.lvl = FAMS[a.fam].tiers.indexOf(a) + 1;
  }
  const CATS = [['ladder', 'Milestones'], ['calm', 'Good stretches'], ['time', 'Time on the record'], ['moment', 'Moments'], ['secret', 'Calendar & secrets']];

  // The two trophies no tube can earn: they come from pressing the button.
  const ULT = { id: 'tubefree', name: 'Tube-Free Forever', icon: '💫', rarity: 'mythic', ult: true, hint: `Sealed until ${TT.OP}` };
  const NGFREE = { id: 'ngfree', name: 'The Whole Face', icon: '👶', rarity: 'mythic', chap: true, hint: 'For the day the NG tube is gone' };

  // ----- ranks: every award is worth points, and the points add up to a rank -----
  const RANKS = [[0, 'Trainee'], [200, 'Apprentice'], [500, 'Junior Technician'], [900, 'Technician'], [1400, 'Senior Technician'], [2000, 'Specialist'],
    [2700, 'Senior Specialist'], [3500, 'Expert'], [4400, 'Master Technician'], [5400, 'Grand Master'], [6500, 'Professor of Tape'],
    [7800, 'Dean of the Department of Tape'], [9300, 'Chief of Tubes'], [11000, 'Living Legend'], [13000, 'Legend Emeritus']];
  function rankAt(xp) {
    let i = 0;
    while (i + 1 < RANKS.length && xp >= RANKS[i + 1][0]) i++;
    const min = RANKS[i][0], next = i + 1 < RANKS.length ? RANKS[i + 1][0] : null;
    return { i, n: i + 1, of: RANKS.length, title: RANKS[i][1], xp, min, next, nextTitle: next == null ? null : RANKS[i + 1][1], frac: next == null ? 1 : (xp - min) / (next - min) };
  }
  // What the button hands over is worth nothing, except trophies that had been earned and were only waiting to be opened.
  const points = a => ((a.grad && !a.was) || a.ult || a.chap ? 0 : a.sticker ? STICKER_PTS[a.def.rarity] : RAR[a.def.rarity].pts);

  // ----- stickers (the "nothing special" pull) -----
  const STICKERS = [
    ['Little Star', '⭐', 'common'], ['Sleepy Moon', '🌙', 'common'], ['Fluffy Cloud', '☁️', 'common'], ['Bunny', '🐰', 'common'],
    ['Teddy', '🧸', 'common'], ['Duckling', '🐥', 'common'], ['Strawberry', '🍓', 'common'], ['Daisy', '🌼', 'common'],
    ['Bubbles', '🫧', 'common'], ['Ladybug', '🐞', 'common'], ['Pacifier', '🍼', 'common'], ['Balloon', '🎈', 'common'],
    ['Kitty', '🐱', 'common'], ['Puppy', '🐶', 'common'], ['Snail', '🐌', 'common'], ['Cherry Blossom', '🌸', 'common'],
    ['Fox', '🦊', 'uncommon'], ['Koala', '🐨', 'uncommon'], ['Panda', '🐼', 'uncommon'], ['Butterfly', '🦋', 'uncommon'],
    ['Rainbow', '🌈', 'uncommon'], ['Cupcake', '🧁', 'uncommon'], ['Penguin', '🐧', 'uncommon'], ['Hedgehog', '🦔', 'uncommon'],
    ['Otter', '🦦', 'rare'], ['Sloth', '🦥', 'rare'], ['Jellyfish', '🪼', 'rare'], ['Hot Air Balloon', '🪂', 'rare'],
    ['Narwhal', '🐳', 'rare'], ['Shooting Star', '🌠', 'epic'], ['Crystal Ball', '🔮', 'epic'], ['Tiny Crown', '👑', 'legendary'],
  ].map(([name, icon, rarity], k) => ({ id: 's' + k, name, icon, rarity, sticker: true }));
  // A sticker pulled again gets fancier instead of being a plain duplicate.
  const foil = n => (n >= 5 ? ['gold', 'Gold'] : n >= 3 ? ['holo', 'Holographic'] : n >= 2 ? ['shiny', 'Shiny'] : null);

  // Small stable hash, so the same entry always pulls the same sticker on every phone.
  const hash = s => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  function pull(eventId, got) {
    const roll = hash('r' + eventId) % 1000;
    const tier = roll < 600 ? 'common' : roll < 860 ? 'uncommon' : roll < 970 ? 'rare' : roll < 996 ? 'epic' : 'legendary';
    const pool = STICKERS.filter(s => s.rarity === tier);
    const fresh = pool.filter(s => !got.has(s.id));
    const from = fresh.length ? fresh : pool;
    return from[hash('p' + eventId) % from.length];
  }

  // ----- compute -----
  // From this moment on, the award after a log is always one that log itself earned (or a sticker).
  // Trophies earned at the same time as a better one wait in the queue, to be opened from the cabinet.
  // Entries before it keep the old rule (queued ones were handed out on later logs), so past awards don't reshuffle.
  const FRESH_ONLY_FROM = new Date('2026-12-12T03:00:00Z');

  function compute(evs, fin, shown, now) {
    shown = shown || TT.revealed();
    if (fin instanceof Date) fin = { free: fin };
    fin = fin || {};
    const ngEnd = fin.gtube && fin.free ? new Date(Math.min(fin.gtube, fin.free)) : (fin.gtube || fin.free || null);
    const until = ngEnd || now || new Date();                  // time-based trophies are judged up to here
    const out = [];
    const granted = new Map();    // key -> times
    const pending = new Map();    // one-time key -> { def, detail } earned but not yet handed out
    const stickers = new Map();   // sticker id -> times
    const perDay = new Map();
    const c = { total: 0, news: 0, sames: 0, nights: 0, earlies: 0, dayshifts: 0, evenings: 0, weekends: 0, L: 0, R: 0, lens: 0,
      maxGap: 0, minGap: Infinity, gaps: 0, sumGap: 0, maxLife: 0, lives: 0, pulls: 0, tapes: 0, aged: 0, pullGaps: 0, maxPullGap: 0,
      bestRun: { L: 0, R: 0 }, streak: 0, bestStreak: 0, alt: 0, sameLen: 0, newAlt: 0, tubeDrops: 0, cleanRun: 0, untouched: 0, quietRun: 0,
      hoursN: 0, blocksN: 0, wdaysN: 0, mdaysN: 0, reasonsN: 0, maxLen: 0, lenSeen: 0, why: () => false };
    const hours = new Set(), blocks = new Set(), wdays = new Set(), mdays = new Set(), reasons = new Set(), gapList = [], nightN = new Map();
    const S = { first: null, last: null, tubeStart: null, lastPull: null };     // where each kind of stretch started
    const weekN = new Map(), months = new Map();
    let run = null, lastDay = null, lastNewSide = null, weekCur = null, monCur = null, tubePulled = false;
    const agedAges = [];                                                        // how old each tube was when it aged out
    const hold = item => { if (!granted.has(item.key) && !pending.has(item.key)) pending.set(item.key, item); };

    // Trophies for time passing, judged as of time T (just before an entry at T, or at the very end).
    function liveAt(T) {
      if (!S.first) return;
      for (const a of LIVE) {
        if (!a.since && T < GEN2) continue;                   // the older ones were judged at the next entry until the changeover
        if (granted.has(a.id) || pending.has(a.id)) continue;
        const base = a.live.base(S);
        if (!base) continue;
        const at = new Date(base.getTime() + a.live.ms);
        if (at <= T) hold({ def: a, detail: a.live.detail, key: a.id, at, live: true, retro: !!a.since && at < a.since });
      }
      // Quiet weeks: a whole Monday-to-Sunday week, after the first, with one tube or none.
      if (!weekCur) weekCur = plusDays(weekOf(S.first), 7);
      for (let end = plusDays(weekCur, 7); end <= T; weekCur = end, end = plusDays(weekCur, 7)) {
        const n = weekN.get(weekCur.getTime()) || 0;
        c.quietRun = n <= 1 ? c.quietRun + 1 : 0;
        for (const a of FAMS.quietRun.tiers) if (c.quietRun === a.need) hold({ def: a, key: a.id, at: end, live: true, retro: end < GEN2, detail: a.hint });
        if (n <= 1) hold({ def: QUIET, key: `quietweek-${weekCur.getFullYear()}-${pad(weekCur.getMonth() + 1)}-${pad(weekCur.getDate())}`, at: end, live: true, retro: end < GEN2,
          detail: `The week of ${TT.shortDate(weekCur)}: ${n ? 'one tube all week' : 'not one tube'}` });
      }
      // Monthly reports: one for every finished month that had a tube in it.
      if (!monCur) monCur = new Date(S.first.getFullYear(), S.first.getMonth(), 1);
      for (let end = new Date(monCur.getFullYear(), monCur.getMonth() + 1, 1); end <= T; monCur = end, end = new Date(monCur.getFullYear(), monCur.getMonth() + 1, 1)) {
        const k = `${monCur.getFullYear()}-${pad(monCur.getMonth() + 1)}`, m = months.get(k);
        if (!m) continue;
        const name = monCur.toLocaleDateString([], { month: 'long' });
        const busy = [...m.days].reduce((b, [day, n]) => (n > b[1] ? [day, n] : b), [0, 1]);
        hold({ def: REPORT, key: `report-${k}`, at: end, live: true, retro: end < GEN2, title: `The ${name} Report`,
          detail: `${m.n} tube${m.n === 1 ? '' : 's'} in ${name} ${monCur.getFullYear()}`,
          lines: [`${m.news} new, ${m.sames} re-dropped`,
            [m.pulls && `${m.pulls} pulled out`, m.tapes && `${m.tapes} for tape`, m.aged && `${m.aged} aged out`].filter(Boolean).join(' · '),
            m.nights ? `${m.nights} after 10pm` : '', m.maxGap ? `Longest stretch: ${D(m.maxGap)}` : '',
            busy[0] ? `Busiest day: ${TT.shortDate(new Date(busy[0]))} (${busy[1]})` : ''].filter(Boolean) });
      }
    }

    evs.forEach((e, i) => {
      const prev = evs[i - 1];
      liveAt(e.at);
      Object.assign(c, { e, i, prev, at: e.at, mins: hm(e.at), age: e.at - evs[0].at });
      c.total++; e.kind === 'new' ? c.news++ : c.sames++;
      // an entry can have several reasons at once ("pulled,aged"), and each one counts
      const why = String(e.reason || '').split(',').filter(Boolean);
      c.why = k => why.includes(k); c.whyN = why.length;
      if (c.why('pulled')) c.pulls++;
      if (c.why('tape')) c.tapes++;
      if (c.why('aged')) c.aged++;
      c.pullGap = c.why('pulled') && S.lastPull ? e.at - S.lastPull : null;
      const night = c.mins >= 1320 || c.mins < 300;
      if (night) c.nights++; else if (c.mins < 480) c.earlies++; else if (c.mins < 1020) c.dayshifts++; else c.evenings++;
      const hr = e.at.getHours(), wd = e.at.getDay();
      if (wd % 6 === 0) c.weekends++;
      c[e.side]++;
      if (e.length_cm != null) c.lens++;
      hours.add(hr); blocks.add(Math.floor(hr / 3)); wdays.add(wd); mdays.add(e.at.getDate());
      for (const r of why) if (TT.REASONS[r]) reasons.add(r);
      Object.assign(c, { hoursN: hours.size, blocksN: blocks.size, wdaysN: wdays.size, mdaysN: mdays.size, reasonsN: reasons.size });
      c.gap = prev ? e.at - prev.at : null;
      c.longer = c.gap == null ? 0 : gapList.filter(g => g > c.gap).length;      // how many earlier stretches were longer
      c.avgGap = c.gaps ? c.sumGap / c.gaps : 0;
      const dk = dayKey(e.at);
      c.today = (perDay.get(dk) || 0) + 1; perDay.set(dk, c.today);
      if (lastDay !== dk) { c.streak = lastDay != null && dk - lastDay <= DAY + 2 * HOUR ? c.streak + 1 : 1; }
      c.alt = prev && prev.side !== e.side ? c.alt + 1 : 0;
      c.sameLen = e.length_cm != null && prev && prev.length_cm === e.length_cm ? c.sameLen + 1 : (e.length_cm != null ? 1 : 0);
      c.tubeLife = e.kind === 'new' && S.tubeStart ? e.at - S.tubeStart : null;
      c.endedRun = run && run.side !== e.side ? { side: run.side, ms: e.at - run.start } : null;
      if (e.kind === 'same') c.tubeDrops++;                                       // re-drops of the tube now in
      c.endedDrops = c.tubeLife != null ? c.tubeDrops : null;                     // re-drops the tube that just ended needed
      if (c.endedDrops != null) c.cleanRun = c.endedDrops === 0 ? c.cleanRun + 1 : 0;
      if (e.kind === 'new') c.newAlt = lastNewSide && lastNewSide !== e.side ? c.newAlt + 1 : 1;
      // a tube she never pulled: it ended by ageing out, and no entry in its life (this one included) was a pull-out
      if (c.why('pulled')) tubePulled = true;
      if (c.tubeLife != null) c.untouched = !tubePulled && c.why('aged') ? c.untouched + 1 : 0;
      if (c.tubeLife != null && c.why('aged')) agedAges.push(c.tubeLife);
      const nk = night ? dayKey(new Date(e.at - 5 * HOUR)) : null;               // which night this belongs to
      if (nk != null) nightN.set(nk, (nightN.get(nk) || 0) + 1);
      c.nightCount = nk == null ? 0 : nightN.get(nk);
      const apart = prev ? Math.abs(hm(prev.at) - c.mins) : 0;
      c.clockwork = !!prev && dayKey(prev.at) !== dk && Math.min(apart, 1440 - apart) <= 5;
      const mths = (e.at.getFullYear() - BORN[0]) * 12 + e.at.getMonth() - BORN[1];
      c.monthsOld = e.at.getDate() === BORN[2] && mths > 0 && mths % 12 ? mths : 0;

      // Candidates: records earned right now, plus one-timers earned now or (under the old rule) waiting.
      const now = [];
      const justNow = new Set();
      for (const a of ACH) {
        if (!a.check) continue;
        const single = a.once || a.yearly || a.keyed;
        const key = a.keyed ? a.keyed(c) : a.yearly ? `${a.id}-${e.at.getFullYear()}` : a.id;
        if (!key || (single && (granted.has(key) || pending.has(key)))) continue;
        const retro = !!a.since && e.at < a.since;          // earned before it existed: it can't change what this entry was awarded
        if (retro && !single) continue;
        const detail = a.check(c);
        if (!detail) continue;
        const item = { def: a, detail, key, at: e.at, retro, title: a.title ? a.title(c) : undefined };
        if (!single) now.push({ ...item, fresh: true });
        else { pending.set(key, item); if (!retro) justNow.add(key); }
      }
      // Only what this very entry earned can win now. (Before the switch, older ones waiting in line could too.)
      const strict = e.at >= FRESH_ONLY_FROM;
      const waiting = [...pending.values()].filter(p => justNow.has(p.key) || (!strict && !shown[p.key] && !p.retro && !p.live));
      const cands = [...now, ...waiting.map(p => ({ ...p, fresh: justNow.has(p.key) }))].sort((x, y) =>
        RAR[y.def.rarity].n - RAR[x.def.rarity].n || (y.fresh ? 1 : 0) - (x.fresh ? 1 : 0)
        || (strict ? (y.def.once ? 1 : 0) - (x.def.once ? 1 : 0) : 0));       // at the same rarity, a first beats a record that can be won again
      let award;
      if (cands.length) {
        const w = cands[0];
        pending.delete(w.key);
        const n = (granted.get(w.def.id) || 0) + 1;
        granted.set(w.key, 1); granted.set(w.def.id, n);
        award = { id: w.def.id, def: w.def, detail: w.detail, n, key: w.key, title: w.title };
      } else {
        const s = pull(e.id, stickers);
        const n = (stickers.get(s.id) || 0) + 1;
        stickers.set(s.id, n);
        const f = foil(n), stepped = n === 2 || n === 3 || n === 5;           // the pulls where it changes finish
        award = { id: s.id, def: s, n, sticker: true, foil: f ? f[0] : null,
          detail: n === 1 ? `New sticker! ${stickers.size} of ${STICKERS.length} collected` : stepped ? `Pulled again, so now it's ${f[1].toLowerCase()}. You have ${n}.` : `Another one. You have ${n}.` };
      }
      out.push({ ...award, at: e.at, eventId: e.id, ev: e });

      // Update running records after judging this entry.
      if (c.gap != null) { c.maxGap = Math.max(c.maxGap, c.gap); c.minGap = Math.min(c.minGap, c.gap); c.gaps++; c.sumGap += c.gap; gapList.push(c.gap); }
      if (c.tubeLife != null) { c.maxLife = Math.max(c.maxLife, c.tubeLife); c.lives++; }
      if (e.kind === 'new') { S.tubeStart = e.at; c.tubeDrops = 0; lastNewSide = e.side; tubePulled = false; }
      if (c.pullGap != null) { c.maxPullGap = Math.max(c.maxPullGap, c.pullGap); c.pullGaps++; }
      if (c.why('pulled')) S.lastPull = e.at;
      if (c.endedRun) c.bestRun[c.endedRun.side] = Math.max(c.bestRun[c.endedRun.side], c.endedRun.ms);
      if (!run || run.side !== e.side) run = { side: e.side, start: e.at };
      if (lastDay !== dk) { c.bestStreak = Math.max(c.bestStreak, c.streak); lastDay = dk; }
      if (e.length_cm != null) { c.maxLen = Math.max(c.maxLen, e.length_cm); c.lenSeen++; }
      if (!S.first) S.first = e.at;
      S.last = e.at;
      const wk = weekOf(e.at).getTime(); weekN.set(wk, (weekN.get(wk) || 0) + 1);
      const mk = `${e.at.getFullYear()}-${pad(e.at.getMonth() + 1)}`;
      if (!months.has(mk)) months.set(mk, { n: 0, news: 0, sames: 0, pulls: 0, tapes: 0, aged: 0, nights: 0, maxGap: 0, days: new Map() });
      const m = months.get(mk);
      m.n++; m[e.kind === 'new' ? 'news' : 'sames']++; if (night) m.nights++;
      if (c.why('pulled')) m.pulls++; if (c.why('tape')) m.tapes++; if (c.why('aged')) m.aged++;
      m.maxGap = Math.max(m.maxGap, c.gap || 0); m.days.set(dk, c.today);
    });
    if (evs.length) liveAt(until);

    // What's still pending was earned but never handed out. Opened from the cabinet, it counts from the moment
    // it was opened; the rest is the queue. Rungs the older log had already passed on a new ladder travel
    // together: the highest one is the capsule, and the lower ones come along when it's opened.
    const queue = [];
    const open = (p, at, extra) => {
      pending.delete(p.key);
      const n = (granted.get(p.def.id) || 0) + 1;
      granted.set(p.key, 1); granted.set(p.def.id, n);
      out.push({ id: p.def.id, def: p.def, detail: p.detail, n, key: p.key, title: p.title, lines: p.lines, earned: p.at, at: new Date(at), revealed: true, ...extra });
    };
    const groups = new Map();
    for (const p of [...pending.values()]) {
      const g = p.retro && (p.def.fam || (p.def.fold && p.def.id));
      if (g) { if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p); continue; }
      if (shown[p.key]) open(p, shown[p.key]); else queue.push(p);
    }
    for (const list of groups.values()) {
      list.sort((a, b) => (a.def.need || 0) - (b.def.need || 0) || a.at - b.at);
      let carrier = null;                                   // the nearest higher rung: either opened (at a time) or the capsule in the queue
      for (let k = list.length - 1; k >= 0; k--) {
        const p = list[k];
        if (shown[p.key]) { open(p, shown[p.key]); carrier = { at: shown[p.key] }; }
        else if (!carrier) { carrier = { item: p }; p.folds = []; queue.push(p); }
        else if (carrier.at) open(p, carrier.at, { folded: true });
        else carrier.item.folds.unshift(p);
      }
    }
    out.sort((a, b) => a.at - b.at);
    out.queue = ngEnd ? [] : queue.sort((a, b) => a.at - b.at);

    // What's coming up: the next rung of each ladder and anything else with a count, nearest first.
    const locked = a => !granted.has(a.id) && !pending.has(a.id);
    const progress = a => {
      if (a.live) { const base = a.live.base(S); return base ? { def: a, have: until - base, need: a.live.ms, eta: new Date(base.getTime() + a.live.ms) } : null; }
      return a.have && a.need ? { def: a, have: a.have(c), need: a.need, eta: null } : null;
    };
    // When this tube will probably be changed: the schedule if one is set, else a day past the usual age of tubes that aged out.
    // A "days without a drop" or "one tube, still in" rung beyond that is marked far, and isn't promised on screen.
    const usual = (Number(TT.settings().tube_days) || 0) * DAY || (agedAges.length >= 2 ? agedAges.reduce((a, b) => a + b, 0) / agedAges.length + DAY : 0);
    out.changeBy = usual && S.tubeStart && !ngEnd ? new Date(S.tubeStart.getTime() + usual) : null;
    out.next = ngEnd || !evs.length ? [] : [...Object.values(FAMS).map(f => f.tiers.find(locked)), ...ACH.filter(a => !a.fam && locked(a))]
      .filter(Boolean).map(progress).filter(Boolean)
      .map(x => ({ ...x, frac: Math.max(0, Math.min(1, x.have / x.need)),
        far: !!(out.changeBy && x.eta && (x.def.fam === 'stretch' || x.def.fam === 'tubeage') && x.eta > out.changeBy) })).sort((x, y) => y.frac - x.frac);
    // this week is on course to be a quiet one
    if (out.next.length || (evs.length && !ngEnd)) {
      const wk = weekOf(until), end = plusDays(wk, 7), n = weekN.get(wk.getTime()) || 0;
      if (!ngEnd && n <= 1 && wk > weekOf(S.first)) out.next.push({ def: QUIET, have: until - wk, need: end - wk, eta: end, frac: (until - wk) / (end - wk), soft: n ? 'One tube so far this week' : 'No tubes so far this week' });
    }
    out.c = c; out.S = S;
    out.waiting = new Set([...pending.keys()]);          // earned, still in the queue

    // The button: everything still locked is handed over at once, then the trophy for that ending.
    if (ngEnd) {
      const give = (def, detail, at, extra) => out.push({ id: def.id, def, detail, n: 1, at, grad: true, ...extra });
      const how = fin.gtube && ngEnd.getTime() === fin.gtube.getTime() ? 'The NG tube is gone, so this one is yours.' : 'No more tubes, so this one is yours.';
      for (const s of STICKERS) if (!stickers.has(s.id)) give(s, how, ngEnd, { sticker: true });
      // Trophies that were earned but still waiting in line arrive with their own story, every one of them;
      // then one of each trophy never earned at all. Commonest first, so the rarest land last.
      const rest = [...pending.values()].map(p => ({ def: p.def, detail: p.detail, extra: { title: p.title, lines: p.lines, key: p.key, was: true } }));
      const held = new Set(rest.map(x => x.def.id));
      for (const a of ACH) if (!granted.has(a.id) && !held.has(a.id)) rest.push({ def: a, detail: how, extra: {} });
      rest.sort((x, y) => RAR[x.def.rarity].n - RAR[y.def.rarity].n);
      for (const x of rest) give(x.def, x.detail, ngEnd, x.extra);
      if (fin.gtube) out.push({ id: NGFREE.id, def: NGFREE, detail: 'No more NG tube. Nothing on her face but her face.', n: 1, at: fin.gtube, chap: true });
      if (fin.free) out.push({ id: ULT.id, def: ULT, detail: 'Done with tubes. For good.', n: 1, at: fin.free, ult: true });
    }
    // Points and rank: everything earned along the way, whether or not its capsule had been opened when the button was pressed.
    out.xp = out.reduce((s, a) => s + points(a), 0);
    out.rank = rankAt(out.xp);
    return out;
  }
  // The trophy in a run of entries for a given event.
  const forEvent = (awards, id) => awards.find(a => a.eventId === id);

  // ----- sound (all synthesized, no files) -----
  let ac = null, master = null;
  const muted = () => TT.store.get('tt.mute') === '1';
  function unlock() {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      // A silent blip in the tap, which is what iOS wants before it allows sound later.
      const o = ac.createOscillator(), g = ac.createGain(); g.gain.value = 0; o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.01);
    } catch {}
  }
  function bus() {
    if (!ac || muted()) return null;
    if (master) { try { master.disconnect(); } catch {} }
    master = ac.createGain(); master.gain.value = 0.5;
    const comp = ac.createDynamicsCompressor(); master.connect(comp).connect(ac.destination);
    return master;
  }
  function hush() { if (master && ac) { try { master.gain.setTargetAtTime(0, ac.currentTime, 0.02); } catch {} } master = null; }
  function tone(out, t, f, dur, { type = 'sine', vol = 0.3, f2, attack = 0.005 } = {}) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(out, t, dur, { vol = 0.3, from = 800, to = 6000, type = 'bandpass', q = 1 } = {}) {
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let k = 0; k < len; k++) d[k] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = buf; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + dur + 0.05);
  }
  const NOTE = n => 523.25 * Math.pow(2, n / 12); // semitones from C5
  const SFX = {
    // Capsule lands, wobbles three times (each one higher), charges up and pops.
    buildup(rank) {
      const out = bus(); if (!out) return;
      const t = ac.currentTime;
      tone(out, t + 0.05, 160, 0.25, { f2: 55, vol: 0.6 });            // thud
      noise(out, t + 0.05, 0.12, { from: 300, to: 120, vol: 0.25, type: 'lowpass' });
      [0.55, 0.95, 1.3].forEach((dt, k) => {                            // rattles
        tone(out, t + dt, 700 * Math.pow(1.26, k), 0.07, { type: 'square', vol: 0.07 });
        tone(out, t + dt + 0.06, 900 * Math.pow(1.26, k), 0.06, { type: 'square', vol: 0.05 });
        noise(out, t + dt, 0.06, { from: 3000, to: 5000, vol: 0.08 });
      });
      noise(out, t + 1.45, 0.45, { from: 400, to: 9000, vol: 0.22 });  // charge whoosh
      tone(out, t + 1.45, 300, 0.45, { type: 'sawtooth', f2: 300 * Math.pow(2, 1 + rank / 3), vol: 0.06 });
    },
    pop(rank) {
      const out = bus(); if (!out) return;
      const t = ac.currentTime;
      noise(out, t, 0.25, { from: 8000, to: 1500, vol: 0.45, type: 'highpass', q: 0.5 });
      tone(out, t, 1200, 0.18, { f2: 2400, vol: 0.25, type: 'triangle' });
      for (let k = 0; k < 6 + rank * 3; k++) tone(out, t + 0.05 + k * 0.045, 2000 + Math.random() * 2500, 0.18, { vol: 0.07 });
      this.fanfare(rank, out, t + 0.12);
    },
    fanfare(rank, out = bus(), t = ac && ac.currentTime) {
      if (!out) return;
      rank = Math.min(rank, 5);
      const steps = [[0, 4, 7], [0, 4, 7, 12], [0, 4, 7, 12, 16], [0, 4, 7, 11, 12, 16, 19], [0, 4, 7, 12, 16, 19, 24, 28]][rank - 1];
      const gap = rank >= 4 ? 0.075 : 0.09;
      steps.forEach((s, k) => {
        tone(out, t + k * gap, NOTE(s), 0.35, { type: 'triangle', vol: 0.22 });
        tone(out, t + k * gap, NOTE(s + 12), 0.25, { vol: 0.06 });
      });
      const end = t + steps.length * gap;
      const chord = rank >= 4 ? [0, 4, 7, 12, 16] : rank >= 3 ? [0, 4, 7, 12] : [0, 7, 12];
      chord.forEach(s => tone(out, end, NOTE(s), rank >= 4 ? 1.6 : 0.9, { type: 'triangle', vol: 0.1, attack: 0.02 }));
      if (rank >= 4) {
        tone(out, end, NOTE(-24), 1.4, { vol: 0.25, attack: 0.02 });   // bass bloom
        for (let k = 0; k < 14; k++) tone(out, end + 0.1 + k * 0.09, NOTE(24 + [0, 4, 7, 12][k % 4]), 0.25, { vol: 0.05 }); // shimmer
      }
      if (rank === 5) noise(out, end, 1.2, { from: 6000, to: 12000, vol: 0.06, type: 'highpass' });
    },
    tap() { const out = bus(); if (out) tone(out, ac.currentTime, 900, 0.06, { type: 'triangle', vol: 0.12 }); },
    // a promotion: a quick climb over whatever is still ringing (no new bus, which would cut the fanfare off)
    promo() {
      if (!ac || muted() || !master) return;
      const t = ac.currentTime;
      [5, 9, 12, 17, 21].forEach((s, k) => tone(master, t + k * 0.075, NOTE(s), 0.32, { type: 'triangle', vol: 0.17 }));
      [5, 12, 17].forEach(s => tone(master, t + 0.4, NOTE(s), 1.1, { type: 'triangle', vol: 0.09, attack: 0.02 }));
    },
  };

  // ----- reveal animation -----
  const CSS = `
  .aw { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; overflow: hidden;
    background: radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--c1) 45%, #2a1035) 0%, #1a0b24 70%);
    color: #fff; font-family: var(--body); -webkit-user-select: none; user-select: none; touch-action: manipulation;
    animation: awIn .25s ease-out; }
  .aw.out { animation: awOut .22s ease-in forwards; }
  @keyframes awIn { from { opacity: 0; } } @keyframes awOut { to { opacity: 0; transform: scale(1.04); } }
  .aw-rays { position: absolute; width: 180vmax; height: 180vmax; left: 50%; top: 45%; margin: -90vmax 0 0 -90vmax;
    background: repeating-conic-gradient(from 0deg, color-mix(in srgb, var(--c1) 30%, transparent) 0 8deg, transparent 8deg 20deg);
    animation: awSpin 14s linear infinite; opacity: .0; transition: opacity .6s; mask: radial-gradient(circle, #000 10%, transparent 60%); -webkit-mask: radial-gradient(circle, #000 10%, transparent 60%); }
  .aw.charging .aw-rays { opacity: .5; } .aw.open .aw-rays { opacity: 1; }
  @keyframes awSpin { to { transform: rotate(360deg); } }
  .aw-cap { position: absolute; top: 45%; left: 50%; width: 130px; height: 168px; margin: -84px 0 0 -65px; animation: awDrop .55s cubic-bezier(.3,1.6,.5,1) both; }
  .aw-cap .half { position: absolute; left: 0; width: 130px; }
  /* Clear dome with a glowing mystery star inside */
  .aw-cap .top { top: 0; height: 88px; border-radius: 65px 65px 10px 10px / 80px 80px 10px 10px;
    background: radial-gradient(circle at 50% 70%, color-mix(in srgb, var(--c1) 55%, transparent), rgba(255,255,255,.18) 70%);
    border: 3px solid rgba(255,255,255,.75); box-shadow: inset 0 0 18px rgba(255,255,255,.45); backdrop-filter: blur(2px); }
  .aw-cap .top::before { content: "✦"; position: absolute; left: 0; right: 0; top: 22px; text-align: center; font-size: 44px; color: #fff; text-shadow: 0 0 14px var(--c1), 0 0 26px var(--c2); }
  .aw-cap .top::after { content: ""; position: absolute; left: 18px; top: 12px; width: 16px; height: 36px; border-radius: 50%; background: rgba(255,255,255,.65); transform: rotate(18deg); }
  /* Colored base, egg-shaped, with a stitched seam and a little heart */
  .aw-cap .bot { bottom: 0; height: 84px; border-radius: 10px 10px 65px 65px / 10px 10px 74px 74px;
    background: linear-gradient(160deg, var(--c1), var(--c2)); box-shadow: inset 0 -8px 0 rgba(0,0,0,.12), inset 0 6px 0 rgba(255,255,255,.3); }
  .aw-cap .bot::after { content: "♥"; position: absolute; left: 0; right: 0; top: 22px; text-align: center; color: rgba(255,255,255,.9); font-size: 26px; }
  .aw-cap .band { position: absolute; left: 6px; right: 6px; top: 81px; height: 6px; border-radius: 3px; background: repeating-linear-gradient(90deg, rgba(255,255,255,.95) 0 8px, transparent 8px 13px); }
  .aw-cap .btn { display: none; }
  .aw.charging .aw-cap { filter: drop-shadow(0 0 22px var(--c1)) drop-shadow(0 0 40px var(--c2)); }
  .aw.r5.charging .aw-cap .top { animation: awRainbow .5s linear infinite; }
  @keyframes awRainbow { to { filter: hue-rotate(360deg); } }
  @keyframes awDrop { from { transform: translateY(-70vh) rotate(-30deg); } }
  .aw-cap.w1 { animation: awWob .32s ease-in-out; } .aw-cap.w2 { animation: awWob2 .32s ease-in-out; } .aw-cap.w3 { animation: awWob3 .3s ease-in-out; }
  @keyframes awWob { 30% { transform: rotate(-9deg); } 70% { transform: rotate(7deg); } }
  @keyframes awWob2 { 30% { transform: rotate(13deg) translateY(-6px); } 70% { transform: rotate(-11deg); } }
  @keyframes awWob3 { 25% { transform: rotate(-17deg) translateY(-12px) scale(1.05); } 60% { transform: rotate(15deg) scale(1.08); } }
  .aw.charging .aw-cap { animation: awShake .07s linear infinite; }
  @keyframes awShake { 0%,100% { transform: translate(0,0) scale(1.08); } 25% { transform: translate(-3px,2px) scale(1.1); } 75% { transform: translate(3px,-2px) scale(1.1); } }
  .aw.open .aw-cap .top { animation: awLid .6s cubic-bezier(.2,.8,.4,1) forwards; }
  .aw.open .aw-cap .bot, .aw.open .aw-cap .band, .aw.open .aw-cap .btn { animation: awFall .5s ease-in forwards; }
  @keyframes awLid { to { transform: translate(60px,-60vh) rotate(160deg); } }
  @keyframes awFall { to { transform: translateY(60vh) rotate(-20deg); opacity: 0; } }
  .aw-flash { position: absolute; inset: 0; background: #fff; opacity: 0; pointer-events: none; }
  .aw.open .aw-flash { animation: awFlash .5s ease-out; }
  @keyframes awFlash { 0% { opacity: .95; } 100% { opacity: 0; } }
  .aw-bits { position: absolute; left: 50%; top: 45%; width: 0; height: 0; }
  .aw-bits i { position: absolute; font-style: normal; left: 0; top: 0; animation: awBit var(--t) cubic-bezier(.1,.7,.3,1) forwards; opacity: 0; }
  @keyframes awBit { 0% { opacity: 1; transform: translate(-50%,-50%) scale(.3); } 75% { opacity: 1; } 100% { opacity: 0; transform: translate(calc(-50% + var(--x)), calc(-50% + var(--y))) rotate(var(--r)) scale(1); } }
  .aw-card { position: relative; width: min(320px, 84vw); max-height: calc(100dvh - 150px); padding: 26px 22px 20px; border-radius: 30px; text-align: center; color: #3b2140;
    background: linear-gradient(#fff, #fff) padding-box, linear-gradient(135deg, var(--c1), var(--c2)) border-box; border: 5px solid transparent;
    box-shadow: 0 0 60px color-mix(in srgb, var(--c1) 60%, transparent), 0 20px 50px rgba(0,0,0,.4);
    transform: scale(.2) rotateY(90deg); opacity: 0; pointer-events: none; }
  .aw-scroll { max-height: calc(100dvh - 200px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; }
  .aw-scroll::-webkit-scrollbar { display: none; }
  .aw.open .aw-card { animation: awCard .7s .18s cubic-bezier(.2,1.5,.4,1) forwards; pointer-events: auto; }
  .aw.r5 .aw-card { background: linear-gradient(#fff, #fff) padding-box, linear-gradient(90deg, #ff7aa2, #ffd166, #5fd3b0, #6fa8ff, #c06cff, #ff7aa2) border-box; background-size: 100% 100%, 300% 100%; }
  .aw.r5.open .aw-card { animation: awCard .7s .18s cubic-bezier(.2,1.5,.4,1) forwards, awSlide 2s linear infinite; }
  @keyframes awSlide { to { background-position: 0 0, 300% 0; } }
  @keyframes awCard { to { transform: none; opacity: 1; } }
  .aw-rar { display: inline-flex; gap: 6px; align-items: center; font: 800 12px/1 var(--body); letter-spacing: .14em; text-transform: uppercase;
    background: linear-gradient(135deg, var(--c1), var(--c2)); color: #fff; padding: 6px 12px; border-radius: 999px; text-shadow: 0 1px 1px rgba(0,0,0,.2); }
  .aw-medal { width: 124px; height: 124px; margin: 16px auto 12px; border-radius: 50%; display: grid; place-items: center; font-size: 66px; line-height: 1;
    background: radial-gradient(circle at 35% 30%, #fff, color-mix(in srgb, var(--c1) 35%, #fff) 60%, var(--c1));
    box-shadow: inset 0 -8px 0 color-mix(in srgb, var(--c2) 45%, transparent), 0 0 0 6px color-mix(in srgb, var(--c2) 25%, #fff); }
  .aw.open .aw-medal { animation: awBounce .9s .55s ease-out; }
  @keyframes awBounce { 30% { transform: scale(1.18) rotate(-6deg); } 55% { transform: scale(.95) rotate(4deg); } 80% { transform: scale(1.03); } }
  .aw-card h3 { font: 600 28px/1.05 var(--display); margin: 0 0 6px; text-wrap: balance; }
  .aw-card p { margin: 0; font-weight: 700; color: #6d5170; font-size: 15px; text-wrap: balance; }
  .aw-card .when { margin-top: 10px; font-size: 13px; color: #9a83a0; font-weight: 700; }
  .aw-card .rung { margin-top: 8px; font-size: 12.5px; color: #9a83a0; }
  .aw-card .rung b { color: #6d5170; }
  .aw-new { position: absolute; top: -12px; right: -10px; background: #ffd166; color: #3b2a00; font: 800 13px/1 var(--display); padding: 7px 11px; border-radius: 999px; transform: rotate(10deg); box-shadow: 0 3px 8px rgba(0,0,0,.2); z-index: 1; }
  .aw-hint { position: absolute; bottom: calc(26px + env(safe-area-inset-bottom)); left: 0; right: 0; text-align: center; font-weight: 800; font-size: 14px; opacity: .75; letter-spacing: .04em; }
  .aw-tools { position: absolute; top: calc(14px + env(safe-area-inset-top)); left: 14px; right: 14px; display: flex; justify-content: space-between; }
  .aw-tools button, .aw-tools a { border: 0; background: rgba(255,255,255,.16); color: #fff; border-radius: 999px; min-height: 44px; padding: 0 16px; font: 700 15px/44px var(--body); text-decoration: none; }
  .aw-btns { display: flex; gap: 8px; margin-top: 14px; }
  .aw-btns button { flex: 1; border: 0; border-radius: 999px; min-height: 46px; padding: 0 14px; font: 700 15px/1.1 var(--body); }
  .aw-share { color: #fff; background: linear-gradient(135deg, var(--c1), var(--c2)); box-shadow: 0 3px 0 color-mix(in srgb, var(--c2) 70%, #000); }
  .aw-share:active { transform: translateY(2px); box-shadow: none; }
  .aw-next { color: #3b2a00; background: #ffd166; box-shadow: 0 3px 0 #c98a1a; }
  .aw-next:active { transform: translateY(2px); box-shadow: none; }
  .aw-list { margin: 12px 0 0; padding: 0; list-style: none; font-size: 13px; font-weight: 700; color: #6d5170; max-height: 120px; overflow: auto; text-align: left; border-top: 1px solid #f3dbe3; padding-top: 10px; }
  .aw-list li { padding: 3px 0; }
  .aw-lines { margin: 10px 0 0; padding: 10px 4px 0; list-style: none; border-top: 1px solid #f3dbe3; text-align: left; font-size: 13.5px; font-weight: 700; color: #6d5170; }
  .aw-lines li { padding: 2px 0; }
  /* points toward the next rank */
  .aw-xp { margin-top: 12px; display: grid; grid-template-columns: auto 1fr; gap: 5px 10px; align-items: center; text-align: left; }
  .aw-xp b { font: 700 15px/1 var(--display); color: #e8507f; }
  .aw-xp .bar { height: 8px; border-radius: 99px; background: #f3dbe3; overflow: hidden; }
  .aw-xp .bar i { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, var(--c1), var(--c2)); width: var(--from); }
  .aw.open .aw-xp .bar i { width: var(--to); transition: width .9s .9s cubic-bezier(.2,.8,.3,1); }
  .aw-xp em { grid-column: 1 / -1; font: 700 12px/1.25 var(--body); font-style: normal; color: #9a83a0; }
  .aw-promo { margin-top: 10px; padding: 9px 10px; border-radius: 14px; background: linear-gradient(135deg, #ffd166, #ffb38a); color: #3b2a00; font: 700 14.5px/1.2 var(--display); opacity: 0; transform: scale(.8); }
  .aw-promo small { display: block; font: 800 10px/1 var(--body); letter-spacing: .16em; margin-bottom: 3px; }
  .aw.open .aw-promo { animation: awPromo .5s 1.7s cubic-bezier(.2,1.6,.4,1) forwards; }
  @keyframes awPromo { to { opacity: 1; transform: none; } }
  .aw-foil { display: inline-block; margin-top: 6px; padding: 3px 9px; border-radius: 999px; font: 800 11px/1.3 var(--body); letter-spacing: .08em; text-transform: uppercase; color: #3b2a00; background: linear-gradient(90deg, #ffe08a, #ffc1d6, #c9b8ff, #a8e6cf); }
  @media (max-height: 700px) { .aw-medal { width: 92px; height: 92px; font-size: 48px; margin: 10px auto 8px; } .aw-card { padding: 20px 18px 16px; } .aw-card h3 { font-size: 24px; } }
  @media (prefers-reduced-motion: reduce) { .aw *, .aw { animation-duration: .01s !important; animation-delay: 0s !important; transition-duration: .01s !important; transition-delay: 0s !important; } .aw-rays { animation: none; } }`;

  let styled = false;
  function style() { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }

  function burst(host, rank) {
    const bits = host.querySelector('.aw-bits');
    const glyphs = ['✦', '★', '✧', '♥', '●', '✿'];
    const colors = ['#ffd166', '#ff7aa2', '#9a7cf0', '#5fd3b0', '#6fa8ff', '#fff'];
    const n = 26 + rank * 10;
    let h = '';
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, r = 120 + Math.random() * (180 + rank * 40);
      h += `<i style="--x:${Math.cos(a) * r}px;--y:${Math.sin(a) * r + 60}px;--r:${Math.random() * 540 - 270}deg;--t:${0.8 + Math.random() * 0.9}s;color:${colors[k % colors.length]};font-size:${10 + Math.random() * 18}px">${glyphs[k % glyphs.length]}</i>`;
    }
    bits.innerHTML = h;
  }

  const when = d => d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + TT.time(d);
  const nameOf = aw => aw.title || aw.def.name;

  // A note for texting family: what happened with the tube, and what it earned.
  function shareText(aw) {
    const e = aw.ev, r = RAR[aw.def.rarity], stars = `${'★'.repeat(r.stars)} ${r.label}`;
    if (aw.ult) return `${TT.KID} is done with tubes. For good.\n${aw.def.icon} ${aw.def.name}`;
    if (aw.chap) return `${TT.KID} is done with NG tubes.\n${aw.def.icon} ${aw.def.name}`;
    const whys = { pulled: 'after she yanked the old one out 🙈', tape: 'for a fresh tape job 🩹', aged: 'because the old one retired 🥳' };
    const why = e && String(e.reason || '').split(',').map(k => whys[k]).filter(Boolean).join(' and ');
    const what = e ? (e.kind === 'new' ? 'a brand-new NG tube' : 'her NG tube re-dropped') : null;
    const lines = [
      what ? `${TT.KID} got ${what} (${TT.sideName(e.side).toLowerCase()} side)${why ? ' ' + why : ''}, ${TT.dayName(aw.at).toLowerCase()} at ${TT.time(aw.at)}.` : null,
      e ? `${aw.sticker ? 'She pulled a sticker' : 'And she unlocked an achievement'}: ${aw.def.icon} ${nameOf(aw)}! ${stars}`
        : `${TT.KID}'s tube crew earned an award: ${aw.def.icon} ${nameOf(aw)}! ${stars}`,
      aw.detail,
      ...(aw.lines || []),
    ];
    return lines.filter(Boolean).join('\n') + '\n✦ TaraTube';
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch {}
    const t = document.createElement('textarea');
    t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(t); t.select(); t.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    t.remove();
    return ok;
  }
  // Hands text to the phone's share sheet, or copies it where there isn't one.
  async function shareOut(text, btn) {
    const label = btn && btn.textContent;
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch (err) { if (err && err.name === 'AbortError') return; }
    const ok = await copy(text);
    if (btn) { btn.textContent = ok ? '✓ Copied!' : "Couldn't copy"; setTimeout(() => { btn.textContent = label; }, 1800); }
  }

  // capsule: play the lootbox build-up first (true after a fresh log, false when replaying from the cabinet).
  // history: optional list of dates this trophy was earned, shown under the card.
  // xp: { before, after } points, to show what this award did for the rank.
  // next: { label, go } a second button (open the next queued award).
  function reveal(aw, { capsule = true, onClose, history, xp, next } = {}) {
    style();
    const r = RAR[aw.def.rarity], rank = Math.min(r.n, 5);   // mythic borrows the legendary show
    const el = document.createElement('div');
    el.className = `aw r${rank}`;
    el.style.setProperty('--c1', r.c1); el.style.setProperty('--c2', r.c2);
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', `${r.label} award: ${nameOf(aw)}`);
    const isNew = aw.n === 1 || !!aw.title;
    const fam = aw.def.fam && FAMS[aw.def.fam];
    const rung = fam ? `<p class="rung"><b>${TT.esc(fam.label)}</b> · level ${aw.def.lvl} of ${fam.tiers.length}${aw.folds && aw.folds.length ? `<br>You were already past ${aw.folds.length === 1 ? 'the level before it, so that one comes' : `the ${aw.folds.length} levels before it, so those come`} too.` : ''}</p>`
      : aw.folds && aw.folds.length ? `<p class="rung">And ${aw.folds.length} earlier one${aw.folds.length === 1 ? '' : 's'} with it.</p>` : '';
    const f = aw.sticker && foil(aw.n);
    let points = '';
    if (xp && xp.after > xp.before) {
      const a = rankAt(xp.before), b = rankAt(xp.after), up = b.i > a.i;
      points = `<div class="aw-xp" style="--from:${((up ? 0 : a.frac) * 100).toFixed(1)}%;--to:${(b.frac * 100).toFixed(1)}%"><b>+${xp.after - xp.before}</b><span class="bar"><i></i></span>
        <em>${TT.esc(b.title)}${b.next == null ? ' · top rank' : ` · ${b.next - xp.after} to ${TT.esc(b.nextTitle)}`}</em></div>`
        + (up ? `<div class="aw-promo"><small>PROMOTED</small>${TT.esc(b.title)}</div>` : '');
      if (up) el.dataset.promo = '1';
    }
    el.innerHTML = `<div class="aw-rays"></div><div class="aw-bits"></div>
      <div class="aw-cap"><div class="half top"></div><div class="half bot"></div><div class="band"></div><div class="btn"></div></div>
      <div class="aw-card">${capsule && isNew ? `<span class="aw-new">${aw.sticker ? 'NEW!' : 'UNLOCKED!'}</span>` : ''}<div class="aw-scroll">
        <span class="aw-rar">${'★'.repeat(r.stars)} ${r.label}${aw.sticker ? ' sticker' : ''}</span>
        <div class="aw-medal">${aw.def.icon}</div>
        <h3>${TT.esc(nameOf(aw))}${aw.n > 1 && !aw.sticker && !aw.title ? ` <span style="color:#9a83a0;font-size:.7em">×${aw.n}</span>` : ''}</h3>
        ${f ? `<span class="aw-foil">${f[1]}</span>` : ''}
        <p>${TT.esc(aw.detail)}</p>${rung}
        ${aw.lines && aw.lines.length ? `<ul class="aw-lines">${aw.lines.map(l => `<li>${TT.esc(l)}</li>`).join('')}</ul>` : ''}
        <p class="when">Earned ${TT.esc(when(aw.earned || aw.at))}</p>${points}
        <div class="aw-btns"><button type="button" class="aw-share">📤 Share</button>${next ? `<button type="button" class="aw-next">${TT.esc(next.label)}</button>` : ''}</div>
        ${history && history.length > 1 ? `<ul class="aw-list">${history.map(h => `<li>✦ ${TT.esc(when(h.at))}${h.detail ? ' — ' + TT.esc(h.detail) : ''}</li>`).join('')}</ul>` : ''}
      </div></div>
      <div class="aw-flash"></div>
      <div class="aw-tools"><button type="button" class="aw-snd" aria-label="Sound">${muted() ? '🔇 Sound off' : '🔊 Sound on'}</button>
        ${location.pathname.includes('/trophies') ? '' : '<a class="aw-cab" href="' + (/\/(stats|tubefree)\//.test(location.pathname) ? '../' : '') + 'trophies/">🏆 Cabinet</a>'}</div>
      <div class="aw-hint">${capsule ? 'Tap to open' : 'Tap to close'}</div>`;
    document.body.appendChild(el);
    const cap = el.querySelector('.aw-cap');
    const timers = [];
    let stage = capsule ? 0 : 2, closed = false;
    const later = (ms, fn) => timers.push(setTimeout(fn, ms));

    function open(skipped) {
      if (stage >= 2) return;
      stage = 2;
      timers.forEach(clearTimeout);
      el.classList.remove('charging'); el.classList.add('open');
      burst(el, rank);
      if (skipped) { hush(); }
      if (ac && !muted()) SFX.pop(rank);
      if (el.dataset.promo) later(1750, () => { if (!closed) SFX.promo(); });
      el.querySelector('.aw-hint').textContent = 'Tap to close';
    }
    function close(then) {
      if (closed) return; closed = true;
      timers.forEach(clearTimeout); hush();
      el.classList.add('out');
      setTimeout(() => { el.remove(); if (then) then(); else if (onClose) onClose(); }, 230);
    }

    if (capsule) {
      if (ac && !muted()) SFX.buildup(rank);
      later(500, () => cap.classList.add('w1'));
      later(900, () => { cap.classList.remove('w1'); cap.classList.add('w2'); });
      later(1250, () => { cap.classList.remove('w2'); cap.classList.add('w3'); });
      later(1450, () => { cap.classList.remove('w3'); el.classList.add('charging'); stage = 1; });
      later(1900, () => open(false));
    } else {
      cap.style.display = 'none';
      el.classList.add('open'); burst(el, rank);
      if (ac && !muted()) SFX.fanfare(rank);
    }

    el.addEventListener('click', ev => {
      if (ev.target.closest('.aw-snd')) {
        const m = !muted(); TT.store.set('tt.mute', m ? '1' : '0');
        ev.target.closest('.aw-snd').textContent = m ? '🔇 Sound off' : '🔊 Sound on';
        if (m) hush(); else { unlock(); SFX.tap(); }
        return;
      }
      if (ev.target.closest('.aw-cab')) return;
      if (ev.target.closest('.aw-share')) { shareOut(shareText(aw), ev.target.closest('.aw-share')); return; }
      if (ev.target.closest('.aw-next')) { unlock(); close(next.go); return; }
      if (stage < 2) open(true); else close();
    });
    return { close };
  }

  // Awards earned, grouped per trophy, for the cabinet.
  function shelf(awards) {
    const map = new Map();
    for (const a of awards) { if (!map.has(a.id)) map.set(a.id, []); map.get(a.id).push(a); }
    return map;
  }

  return { shareText, shareOut, copy, compute, forEvent, reveal, unlock, shelf, rankAt, points, foil, nameOf,
    ACH, STICKERS, RAR, BY, ULT, NGFREE, FAMS, CATS, RANKS, GEN2, muted };
})();
