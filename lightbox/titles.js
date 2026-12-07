// TITLES: everything a glazier can be called. Two kinds:
//   RANKS    the career ladder, climbed with experience, one rung at a time
//   HONOURS  titles for particular deeds: a building restored, a clean run, a lucky kiln, a late night
// Any title earned can be worn in place of the rank's name, and the moment of earning one makes a card to share.

// [experience needed, name, what they say about you]
export const RANKS = [
  [0, 'Shard Sweeper', 'You sweep up after the real glaziers. Mind your fingers.'],
  [60, 'Bucket Carrier', 'Water, sand, ash. You carry it all and spill only some.'],
  [150, 'Putty Pusher', 'Trusted with putty. Not yet with glass.'],
  [280, 'Apprentice Glazier', 'They gave you an apron. Your name is spelled wrong on it.'],
  [450, 'Pattern Tracer', 'You trace the master’s lines and add none of your own. Yet.'],
  [660, 'Came Bender', 'You bend lead like it owes you money.'],
  [920, 'Glass Cutter', 'Score, snap, smile. Mostly in that order.'],
  [1230, 'Grozier', 'You nibble glass to shape with pliers. People wince. You don’t.'],
  [1600, 'Solder Hand', 'Every joint a tiny silver bead. You have stopped burning your thumb.'],
  [2030, 'Journeyman Glazier', 'Villages ask for you by name. Two of them.'],
  [2530, 'Kiln Tender', 'The kiln is six hundred degrees and you are on first-name terms.'],
  [3100, 'Leadlight Artisan', 'Your solder joints have made a grown man weep.'],
  [3750, 'Colour Mixer', 'A pinch of cobalt, a breath of gold. The recipe lives in your head and nowhere else.'],
  [4500, 'Window Whisperer', 'The glass tells you where it wants to go.'],
  [5350, 'Master Glazier', 'Apprentices sweep up after you now.'],
  [6300, 'Guild Warden', 'You sign other people’s certificates. Your signature is mostly flourish.'],
  [7400, 'Chapel Glazier', 'Small saints, big halos. The vicar sends cake.'],
  [8650, 'Cathedral Glazier', 'Bishops queue to see your work. You make them wait.'],
  [10050, 'Tracery Tamer', 'Stone curves, glass obeys. Nobody else is allowed up your scaffold.'],
  [11600, 'Rose Window Wizard', 'Twelve petals. Zero mistakes. Probably.'],
  [13300, 'Lightsmith', 'You don’t cut glass any more. You cut daylight to size.'],
  [15200, 'Grand Glassmaster', 'Kings commission you. Kings say please.'],
  [17300, 'Court Illuminator', 'The palace keeps a room for you. It has the best window.'],
  [19600, 'Prism Laureate', 'A medal for services to colour. It is, naturally, made of glass.'],
  [22100, 'Dawn Catcher', 'First light hits your east window and the town sets its clocks by it.'],
  [24900, 'Rainbow Wrangler', 'After a storm, the rainbow checks with you before going up.'],
  [28000, 'Sunsmith', 'Noon has looked better since you got involved.'],
  [31500, 'Legend of the Lead Line', 'Children draw windows the way you taught the town to see them.'],
  [35500, 'Glazier of the Age', 'They will date things from you: before the windows, and after.'],
  [40000, 'Keeper of the Light', 'Every sunrise is your gallery now.'],
];
export const rankAt = xp => { let k = 0; while (k + 1 < RANKS.length && xp >= RANKS[k + 1][0]) k++; return k; };

// Honours. `how` is shown before it is earned; `quip` after. `mark` is the emblem on its roundel.
// Building and district honours are listed by number so the town can hand them out when one is restored.
export const BUILDING_HONOURS = [
  ['Sugar Glazier', '🍬', 'The Gingerbread House is whole again. You only ate two of the offcuts.'],
  ['Friend of the Bells', '🔔', 'The Village Chapel glows on Sunday mornings. The ringers play your favourite. It is the same four notes as everything else.'],
  ['Top of the Class', '🍎', 'The Old Schoolhouse is mended. A gold star for you, and nobody has to stare out of a boarded window any more.'],
  ['Keeper’s Mate', '⚓', 'The Lighthouse is lit top to bottom. Ships find the harbour. One of them hoots at you specifically.'],
  ['Light of the Courtyard', '🌙', 'The Sandstone Mosque shines at dusk. The courtyard fills, and the dome holds the last of the sun a little longer.'],
  ['Cleared for Takeoff', '✈️', 'Skyharbour is open. Pilots dip a wing as they pass your windows.'],
  ['Right on Time', '🕰️', 'The Town Hall Clock runs again. It was only ever seven minutes slow, but people do talk.'],
  ['Rose Laureate', '🌹', 'The Great Cathedral is finished. Stand in the nave at noon. That light on the floor is yours. All of it.'],
  ['Baker’s Dozen', '🥐', 'The Corner Bakery is glazed. You are paid partly in bread. You have no complaints.'],
  ['Tilter at Windmills', '🌾', 'The Windmill turns again. The miller says the flour tastes brighter. Millers say things.'],
  ['First Class', '🚂', 'Grand Station is restored. The 8:15 now arrives in a blaze of colour, and still four minutes late.'],
  ['Stargazer', '🔭', 'The Observatory is open. The astronomers named a small, dim star after you. They meant it kindly.'],
  ['Standing Ovation', '🎭', 'The Playhouse is lit. Opening night took six curtain calls. Two were for the windows.'],
  ['Crystal Clear', '💎', 'The Crystal Conservatory stands finished: a whole house made of your trade. The orchids approve.'],
];
export const DISTRICT_HONOURS = [
  ['Freeman of the Green', '🐑', 'The Green is restored. You may graze one sheep on it, by ancient right. You do not own a sheep.'],
  ['Salt of the Shore', '🐚', 'The Shore is restored. Gulls, planes and evening prayers, all in good light.'],
  ['High Town Worthy', '🪑', 'High Town is restored. They put your name on a bench. It is a very good bench.'],
  ['Toast of the Market', '🧺', 'The Market Quarter is restored. Stallholders round your prices down and your portions up.'],
  ['Crown of the Heights', '👑', 'The Heights are restored. From up here you can see every window you ever fixed.'],
];
// [id, name, mark, how to earn it, what they say]
export const FEATS = [
  ['first', 'First Light', '🕯️', 'Fix your first window.', 'One window mended. The dark has been put on notice.'],
  ['steady10', 'Steady Hands', '🤲', 'Finish 10 windows in nonogram play without losing a heart.', 'Ten windows without a slip. Surgeons have asked for your number.'],
  ['steady50', 'Hands of Stone', '🗿', 'Finish 50 windows in nonogram play without losing a heart.', 'Fifty clean windows. The glass has stopped flinching when you pick it up.'],
  ['purist25', 'Never Asked', '🤐', 'Finish 25 windows without a hint.', 'Twenty-five windows, no hints. You would rather squint.'],
  ['purist100', 'Stubborn as Lead', '🪨', 'Finish 100 windows without a hint.', 'A hundred windows without a hint. Some call it pride. You call it Tuesday.'],
  ['quick', 'Quick Draw', '⚡', 'Finish a window of 8 × 8 or more in under a minute.', 'Under a minute. The putty had not even set.'],
  ['blink', 'Blink and It’s Glazed', '👁️', 'Finish a window of 12 × 12 or more in under three minutes.', 'A big window in under three minutes. Witnesses are still arguing about what they saw.'],
  ['slow', 'The Long Look', '🫖', 'Spend twenty minutes on a single window, and finish it.', 'Twenty minutes on one window. You and that window have been through something together.'],
  ['sliver', 'By a Sliver', '🩹', 'Finish a window with no hearts left.', 'Finished with nothing in reserve. You meant to do that.'],
  ['wind', 'Second Wind', '🌬️', 'Run out of hearts, take one more, and finish the window.', 'Out of hearts, one more go, and it was done. Stubbornness is a tool like any other.'],
  ['scratch', 'Not a Scratch', '🧤', 'Finish a whole commission without losing a heart.', 'A whole commission without a slip. They hung it with the price label still on.'],
  ['commission', 'Commissioned', '📜', 'Finish your first commission.', 'Your first commission. Someone paid for that. On purpose.'],
  ['collector', 'Collector’s Item', '🖼️', 'Finish every commission in town.', 'Every commission in town carries your mark. Small, bottom left, quietly smug.'],
  ['sunstone', 'Sunstruck', '☀️', 'Land three sunstones in the Lucky Kiln.', 'Three sunstones. You stood very still for a moment afterwards.'],
  ['kiln5', 'Kiln Whisperer', '🔥', 'Land five triples in the Lucky Kiln.', 'Five triples. The kiln likes you. Do not ask the kiln why.'],
  ['cold', 'Cold Kiln', '🧊', 'Spin the kiln eight times in a row without a match.', 'Eight spins, not one match. The kiln sends its regards.'],
  ['night', 'Night Shift', '🦉', 'Finish a window between midnight and five in the morning.', 'A window finished in the small hours. The moon did the lighting.'],
  ['dawn', 'Early Light', '🐓', 'Finish a window between five and seven in the morning.', 'A window before seven. The glass was still cold.'],
  ['streak3', 'Regular', '☕', 'Fix a window three days running.', 'Three days running. They have started saving you a stool.'],
  ['streak7', 'Part of the Furniture', '🐈', 'Fix a window seven days running.', 'Seven days running. The workshop cat sits on your bench now.'],
  ['streak30', 'Thirty Dawns', '🌅', 'Fix a window thirty days running.', 'Thirty days running. The cat has kittens. They sit on your bench too.'],
  ['plain', 'Blind Faith', '🎁', 'Finish 10 windows with the glass set to plain.', 'Ten windows in plain glass, trusting the colours to turn up at the end. They always did.'],
  ['calls5', 'Good Neighbour', '🏡', 'Finish 5 house calls.', 'Five house calls. People wave when you pass. One of them brings scones.'],
  ['calls25', 'Talk of the Street', '🗣️', 'Finish 25 house calls.', 'Twenty-five homes with your glass in them. Curtains are a dying trade round here.'],
  ['calls100', 'By Appointment', '📯', 'Finish 100 house calls.', 'A hundred house calls. There is a waiting list. There is a list to get on the waiting list.'],
  ['town', 'The Whole Town Glows', '🏮', 'Restore every building in town.', 'Every building, every window. At dusk the town looks like a lantern, and you are the one who lit it.'],
];
// One list of every honour: { id, name, mark, how, quip }.
export const HONOURS = [
  ...FEATS.map(([id, name, mark, how, quip]) => ({ id, name, mark, how, quip })),
  ...BUILDING_HONOURS.map(([name, mark, quip], k) => ({ id: 'b' + k, name, mark, quip, building: k })),
  ...DISTRICT_HONOURS.map(([name, mark, quip], k) => ({ id: 'd' + k, name, mark, quip, district: k })),
];
export const honour = id => HONOURS.find(h => h.id === id);

const DUO = [['#ff8a3d', '#ffc53d'], ['#ffc53d', '#35c27a'], ['#35c27a', '#4d8dff'], ['#4d8dff', '#a26bf5'], ['#a26bf5', '#ff5d5d'], ['#ff5d5d', '#ff8a3d']];
export const duo = k => DUO[((k % 6) + 6) % 6];

/* ── the card to share ── */
function wrap(c, text, x, y, max, lh) {
  const words = text.split(' '); let line = '', n = 0;
  for (const w of words) { if (c.measureText(line + w).width > max && line) { c.fillText(line.trim(), x, y + n * lh); line = ''; n++; } line += w + ' '; }
  c.fillText(line.trim(), x, y + n * lh); return n + 1;
}
// Draws a 1080 x 1350 card. o: { kind: 'rank' | 'honour', k (colour, and the rank's number), mark, title, quip, foot }
export function drawCard(cv, o) {
  const W = 1080, H = 1350, c = cv.getContext('2d'), [a, b] = duo(o.k); cv.width = W; cv.height = H;
  const sky = c.createLinearGradient(0, 0, W, H); sky.addColorStop(0, '#2a2147'); sky.addColorStop(1, '#161129'); c.fillStyle = sky; c.fillRect(0, 0, W, H);
  // Rays of coloured light from behind the roundel.
  c.save(); c.translate(W / 2, 470);
  for (let n = 0; n < 24; n++) { c.rotate(Math.PI / 12); c.fillStyle = n % 2 ? `${a}26` : `${b}1c`; c.beginPath(); c.moveTo(0, 0); c.lineTo(-95, -1300); c.lineTo(95, -1300); c.closePath(); c.fill(); }
  c.restore();
  const glow = c.createRadialGradient(W / 2, 470, 60, W / 2, 470, 520); glow.addColorStop(0, `${a}88`); glow.addColorStop(1, `${a}00`); c.fillStyle = glow; c.fillRect(0, 0, W, 1000);
  // A leaded border, like the edge of a window.
  c.strokeStyle = '#f7c948'; c.lineWidth = 10; c.strokeRect(38, 38, W - 76, H - 76); c.strokeStyle = 'rgba(247,201,72,.35)'; c.lineWidth = 3; c.strokeRect(62, 62, W - 124, H - 124);
  [[38, 38], [W - 38, 38], [38, H - 38], [W - 38, H - 38]].forEach(([x, y], n) => { c.fillStyle = [a, b, b, a][n]; c.beginPath(); c.arc(x, y, 22, 0, 7); c.fill(); c.strokeStyle = '#f7c948'; c.lineWidth = 6; c.stroke(); });
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#f7c948'; c.font = '700 40px Fredoka, ui-rounded, system-ui, sans-serif'; c.fillText('L I G H T B O X', W / 2, 142);
  // The roundel: a disc of two-colour glass in a lead ring, cut into panes.
  const R = 210, cx = W / 2, cy = 470;
  c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(cx, cy + 16, R + 22, 0, 7); c.fill();
  c.fillStyle = '#2b2535'; c.beginPath(); c.arc(cx, cy, R + 22, 0, 7); c.fill();
  const g = c.createLinearGradient(cx - R, cy - R, cx + R, cy + R); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fill();
  c.save(); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.clip();
  c.strokeStyle = 'rgba(43,37,53,.55)'; c.lineWidth = 7; for (let n = 0; n < 8; n++) { const t = n * Math.PI / 4 + 0.2; c.beginPath(); c.moveTo(cx + Math.cos(t) * 118, cy + Math.sin(t) * 118); c.lineTo(cx + Math.cos(t) * R, cy + Math.sin(t) * R); c.stroke(); }
  c.beginPath(); c.arc(cx, cy, 118, 0, 7); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.ellipse(cx - 80, cy - 100, 120, 60, -0.7, 0, 7); c.fill();
  c.restore();
  c.fillStyle = 'rgba(255,255,255,.92)'; c.beginPath(); c.arc(cx, cy, 108, 0, 7); c.fill();
  if (o.kind === 'rank') { c.fillStyle = '#3b3346'; c.font = '700 124px Fredoka, ui-rounded, system-ui, sans-serif'; c.fillText(String(o.k + 1), cx, cy + 6); }
  else { c.font = '120px "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; c.fillText(o.mark, cx, cy + 10); }
  // Words.
  c.fillStyle = 'rgba(255,255,255,.7)'; c.font = '600 38px Fredoka, ui-rounded, system-ui, sans-serif'; c.fillText(o.kind === 'rank' ? `PROMOTED · RANK ${o.k + 1} OF ${RANKS.length}` : 'TITLE EARNED', W / 2, 792);
  c.fillStyle = '#fff'; let size = 104; c.font = `700 ${size}px Fredoka, ui-rounded, system-ui, sans-serif`;
  while (c.measureText(o.title).width > W - 180 && size > 56) { size -= 4; c.font = `700 ${size}px Fredoka, ui-rounded, system-ui, sans-serif`; }
  c.fillText(o.title, W / 2, 888);
  c.fillStyle = 'rgba(255,255,255,.88)'; c.font = '500 42px Nunito, ui-rounded, system-ui, sans-serif'; wrap(c, o.quip, W / 2, 990, W - 220, 58);
  c.fillStyle = '#f7c948'; c.font = '600 34px Fredoka, ui-rounded, system-ui, sans-serif'; c.fillText(o.foot, W / 2, H - 118);
}
