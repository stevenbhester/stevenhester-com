// Small badge icons drawn as SVG (no emoji: they draw blank in some web views).
const svg = body => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICONS = {
  crown: svg('<path d="M3 18 L5 7 L10 12 L12 5 L14 12 L19 7 L21 18 Z" fill="currentColor" fill-opacity=".25"/><path d="M3 21h18"/>'),
  ribbon: svg('<circle cx="12" cy="9" r="5"/><path d="M9 13 L7 21 L12 18 L17 21 L15 13"/>'),
  ruler: svg('<rect x="2" y="8" width="20" height="8" rx="1.5"/><path d="M6 8v3M10 8v4M14 8v3M18 8v4"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>'),
  snail: svg('<path d="M3 18h13a5 5 0 1 0-5-5"/><circle cx="14" cy="13" r="2"/><path d="M3 18c0-2 1-4 3-4M18 8l1-4M20 9l2-3"/>'),
  bolt: svg('<path d="M13 2 L4 14 h7 l-1 8 9-12 h-7 Z" fill="currentColor" fill-opacity=".25"/>'),
  ghost: svg('<path d="M5 21V10a7 7 0 0 1 14 0v11l-2.5-2-2.5 2-2-2-2 2-2.5-2Z"/><circle cx="9.5" cy="10" r="1" fill="currentColor"/><circle cx="14.5" cy="10" r="1" fill="currentColor"/>'),
  ant: svg('<circle cx="7" cy="13" r="2.5"/><circle cx="12" cy="13" r="2"/><circle cx="17" cy="13" r="3"/><path d="M5 9 L3 6M9 10 L9 7M12 15l-2 4M12 15l2 4M17 16l-1 4M17 16l2 3"/>'),
  stack: svg('<path d="M12 3 L21 8 L12 13 L3 8 Z"/><path d="M3 12 L12 17 L21 12M3 16 L12 21 L21 16"/>'),
  hat: svg('<path d="M3 17h18M6 17V9a6 6 0 0 1 12 0v8"/><path d="M6 13h12"/>'),
  q: svg('<circle cx="11" cy="11" r="7"/><path d="M14 14 L20 20"/>'),
  book: svg('<path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4Z"/><path d="M20 4h-6a3 3 0 0 0-3 3"/><path d="M20 4v14h-7"/><path d="M7 9l3 3M10 9l-3 3"/>'),
  scroll: svg('<path d="M6 4h12v14a3 3 0 0 1-3 3H6a3 3 0 0 1 0-6h9"/><path d="M9 8h6M9 11h4"/>'),
  wolf: svg('<path d="M4 3 L8 8 L12 6 L16 8 L20 3 L19 12 L12 21 L5 12 Z"/><circle cx="9.5" cy="11" r="1" fill="currentColor"/><circle cx="14.5" cy="11" r="1" fill="currentColor"/>'),
  cat: svg('<path d="M4 20V8 L4 3 L9 7 h6 l5-4 v17Z"/><circle cx="9" cy="12" r="1" fill="currentColor"/><circle cx="15" cy="12" r="1" fill="currentColor"/><path d="M10 16h4"/>'),
  backpack: svg('<rect x="5" y="7" width="14" height="14" rx="3"/><path d="M9 7V5a3 3 0 0 1 6 0v2M8 14h8"/>'),
  bridge: svg('<path d="M2 17h20M4 17v-5M20 17v-5M2 12c4-6 16-6 20 0"/><path d="M8 17v-6M12 17V9M16 17v-6"/>'),
  gavel: svg('<rect x="9" y="3" width="8" height="5" rx="1" transform="rotate(45 13 5.5)"/><path d="M10 10 L3 17"/><path d="M13 21h8"/>'),
  banana: svg('<path d="M4 15c4 5 13 4 16-6 0-2-1-3-2-3-1 4-4 7-9 8-2 0-4 0-5 1Z" fill="currentColor" fill-opacity=".3"/><path d="M18 6l1-3"/>'),
  z: svg('<path d="M5 5h10 L5 15h10"/><path d="M15 12h5 l-5 6h5"/>'),
  car: svg('<path d="M3 15l2-5h12l4 5Z"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M9 10V7h4"/>'),
  cards: svg('<rect x="3" y="6" width="9" height="13" rx="1.5" transform="rotate(-10 7 12)"/><rect x="11" y="5" width="9" height="13" rx="1.5" transform="rotate(8 15 11)"/>'),
  three: svg('<path d="M8 5h7l-4 5a4 4 0 1 1-4 5"/>'),
  drop: svg('<path d="M12 3 C 8 9, 6 12, 6 15 a6 6 0 0 0 12 0 c0-3-2-6-6-12Z"/>'),
  // The winner's treat: a KitKat in a pile of ice, in full color.
  kitkat: `<svg viewBox="0 0 24 24" stroke-linejoin="round" stroke-linecap="round">
    <rect x="1.2" y="12.5" width="7" height="7" rx="1.6" transform="rotate(-16 4.7 16)" fill="#e3f6ff" stroke="#5aa9d6" stroke-width="1"/>
    <path d="M3 14.6l1.6-.5" stroke="#fff" stroke-width="1.1"/>
    <rect x="1.4" y="4.2" width="5.4" height="5.4" rx="1.3" transform="rotate(12 4.1 6.9)" fill="#e3f6ff" stroke="#5aa9d6" stroke-width="1"/>
    <path d="M2.9 5.8l1.3.3" stroke="#fff" stroke-width="1"/>
    <g transform="rotate(-18 12 12)">
      <rect x="7.5" y="1.8" width="9" height="16" rx="1.4" fill="#7a4520" stroke="#3f220c" stroke-width="1"/>
      <path d="M10.5 2.4v8.4M13.5 2.4v8.4" stroke="#3f220c" stroke-width="0.9"/>
      <path d="M8.3 3.2h1.4M11.3 3.2h1.4M14.3 3.2h1.4" stroke="#a9693c" stroke-width="0.8"/>
      <path d="M7 10.6h10l-.4 1.3.4 1.2v6.4a1.3 1.3 0 0 1-1.3 1.3H8.3A1.3 1.3 0 0 1 7 19.5v-6.4l.4-1.2Z" fill="#e0182b" stroke="#8f0c18" stroke-width="1"/>
      <path d="M9.3 15.2h5.4" stroke="#fff" stroke-width="1.7"/>
    </g>
    <rect x="14.6" y="12.2" width="7.2" height="7.2" rx="1.6" transform="rotate(14 18.2 15.8)" fill="#eaf8ff" fill-opacity=".92" stroke="#5aa9d6" stroke-width="1"/>
    <path d="M16.3 13.9l1.8.4" stroke="#fff" stroke-width="1.1"/>
    <rect x="9.6" y="16.8" width="6" height="6" rx="1.4" transform="rotate(-9 12.6 19.8)" fill="#eaf8ff" fill-opacity=".92" stroke="#5aa9d6" stroke-width="1"/>
    <path d="M11 18.4l1.4-.2" stroke="#fff" stroke-width="1.1"/>
    <rect x="18.2" y="19" width="4.6" height="4.6" rx="1.1" transform="rotate(-14 20.5 21.3)" fill="#eaf8ff" fill-opacity=".92" stroke="#5aa9d6" stroke-width="1"/>
    <path d="M20.6 6.2l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5Z" fill="#fff" stroke="none"/>
  </svg>`,
  // newer chaos events
  monster: svg('<path d="M5 20V11a7 7 0 0 1 14 0v9l-2.3-1.6L14.3 20 12 18.4 9.7 20l-2.4-1.6Z" fill="currentColor" fill-opacity=".25"/><path d="M6 6 4 2.5M18 6l2-3.5"/><circle cx="9.3" cy="11" r="1.4" fill="currentColor"/><circle cx="14.7" cy="11" r="1.4" fill="currentColor"/><path d="M9 15l1.5 1.5L12 15l1.5 1.5L15 15"/>'),
  swap: svg('<rect x="2.5" y="3" width="8" height="8" rx="2" fill="currentColor" fill-opacity=".25"/><rect x="13.5" y="13" width="8" height="8" rx="2" fill="currentColor" fill-opacity=".25"/><path d="M14 5h4a2 2 0 0 1 2 2v2M18 3l-4 2 4 2M10 19H6a2 2 0 0 1-2-2v-2M6 21l4-2-4-2"/>'),
  climb: svg('<rect x="3" y="15" width="5" height="6" rx="1" fill="currentColor" fill-opacity=".25"/><rect x="9.5" y="10" width="5" height="11" rx="1" fill="currentColor" fill-opacity=".25"/><rect x="16" y="4" width="5" height="17" rx="1" fill="currentColor" fill-opacity=".25"/><path d="M4 11l3-3M7 8v2.5M7 8H4.5"/>'),
  launch: svg('<path d="M12 2c3.5 3 4.5 7.5 3.5 12h-7C7.5 9.5 8.500 5 12 2Z" fill="currentColor" fill-opacity=".25"/><circle cx="12" cy="8.5" r="1.6"/><path d="M8.500 12 6 15.500l2.800-.5M15.500 12l2.500 3.500-2.800-.5M10.500 17.500 12 22l1.500-4.500"/>'),
  wordle: svg('<rect x="2" y="8.500" width="5.600" height="7" rx="1.200" fill="currentColor" fill-opacity=".6"/><rect x="9.200" y="8.500" width="5.600" height="7" rx="1.200"/><rect x="16.400" y="8.500" width="5.600" height="7" rx="1.200" fill="currentColor" fill-opacity=".25"/><path d="M3.500 4.500h17M3.500 19.500h17" stroke-opacity=".5"/>'),
  sun: svg('<circle cx="12" cy="12" r="4" fill="currentColor" fill-opacity=".25"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>'),
  moon: svg('<path d="M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10Z" fill="currentColor" fill-opacity=".25"/>'),
  trophy: svg('<path d="M7 4h10v5a5 5 0 0 1-10 0Z" fill="currentColor" fill-opacity=".25"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 21h8M9 18h6"/>'),
  // The Marathon medal: a gold disc on a ribbon, with a bell on it, in full color.
  medal: `<svg viewBox="0 0 24 24" stroke-linejoin="round" stroke-linecap="round">
    <path d="M6.600 1.500h3.800l2.300 6.200-3.300 1.700Z" fill="#ff5c8a" stroke="#8f1f45" stroke-width="1"/>
    <path d="M17.400 1.500h-3.800l-2.300 6.200 3.300 1.700Z" fill="#5ab0ff" stroke="#1f5a99" stroke-width="1"/>
    <circle cx="12" cy="15.200" r="7" fill="#ffd23f" stroke="#b38f10" stroke-width="1.200"/>
    <circle cx="12" cy="15.200" r="5.300" fill="none" stroke="#fff3a8" stroke-width=".8"/>
    <path d="M12 11.300v1" stroke="#5a3f05" stroke-width="1.100"/>
    <path d="M9.300 17.300v-2.200a2.700 2.700 0 0 1 5.400 0v2.200l1 1H8.300Z" fill="#7a5a10" stroke="#5a3f05" stroke-width=".8"/>
    <circle cx="12" cy="19.300" r=".95" fill="#5a3f05"/>
  </svg>`,
  gift: svg('<rect x="3" y="9" width="18" height="12" rx="1"/><path d="M3 13h18M12 9v12M12 9c-3 0-5-1-5-3s3-2 5 3c2-5 5-5 5-3s-2 3-5 3"/>'),
};

// Interface icons (lobby, settings, HUD).
export const UI = {
  heart: svg('<path d="M12 20s-7-4.4-9-8.6C1.6 8.4 3.6 5 7 5c2 0 3.3 1.1 5 3 1.7-1.9 3-3 5-3 3.4 0 5.4 3.4 4 6.4C19 15.6 12 20 12 20Z" fill="currentColor" stroke="none"/>'),
  grid: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  letters: svg('<path d="M3 19 L8 5 L13 19M5 14h6"/><path d="M15 12h4a2 2 0 0 1 0 4h-4v-8h3.5a2 2 0 0 1 0 4"/>'),
  clock: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>'),
  flag: svg('<path d="M6 21V3"/><path d="M6 4l11 4-11 4" fill="currentColor" fill-opacity=".25"/><path d="M3 21h8"/>'),
  bolt: svg('<path d="M13 2 L4 14 h7 l-1 8 9-12 h-7 Z" fill="currentColor" fill-opacity=".25"/>'),
  users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>'),
  handshake: svg('<path d="M2 12l4-4 4 2 3-2 3 1 6 4"/><path d="M6 8v6l4 4 2-1 2 1 2-2 3-1"/><path d="M10 14l2 2M12 12l3 3"/>'),
  share: svg('<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>'),
  door: svg('<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h8"/><path d="M10 12h11M18 9l3 3-3 3"/>'),
  pencil: svg('<path d="M4 20h4L19 9l-4-4L4 16Z"/><path d="M13 7l4 4"/>'),
  play: svg('<path d="M7 4l13 8-13 8Z" fill="currentColor"/>'),
  refresh: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>'),
  tv: svg('<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>'),
  phone: svg('<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>'),
  key: svg('<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  star: svg('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9Z" fill="currentColor" fill-opacity=".25"/>'),
  crown: svg('<path d="M3 18 L5 7 L10 12 L12 5 L14 12 L19 7 L21 18 Z" fill="currentColor" fill-opacity=".25"/>'),
  list: svg('<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1.2" fill="currentColor"/><circle cx="4" cy="12" r="1.2" fill="currentColor"/><circle cx="4" cy="18" r="1.2" fill="currentColor"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" fill="currentColor" fill-opacity=".2"/><path d="M10 20a2 2 0 0 0 4 0"/><path d="M12 3v2"/>'),
  chev: svg('<path d="M6 9l6 6 6-6"/>'),
  chat: svg('<path d="M4 5h16v11H9l-5 4Z"/>'),
  eye: svg('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'),
  check: svg('<path d="M5 12l5 5 9-10"/>'),
  bot: svg('<rect x="4" y="7" width="16" height="12" rx="4"/><path d="M12 3v4M9 21h6"/><circle cx="12" cy="3" r="1" fill="currentColor"/><circle cx="9" cy="13" r="1.6" fill="currentColor"/><circle cx="15" cy="13" r="1.6" fill="currentColor"/><path d="M2 12v3M22 12v3"/>'),
  sparkle: svg('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>'),
  gear: svg('<circle cx="12" cy="12" r="3.200"/><path d="M12 2.500l1.300 2.600 2.800-.700 1 2.700 2.800.800-.600 2.800L21.500 12l-2.200 1.300.600 2.800-2.800.800-1 2.700-2.800-.700L12 21.500l-1.300-2.600-2.800.700-1-2.700-2.800-.800.600-2.800L2.500 12l2.200-1.300-.600-2.800 2.800-.800 1-2.700 2.800.700Z"/>'),
  music: svg('<path d="M9 18V5l11-2v13"/><circle cx="6.500" cy="18" r="2.500" fill="currentColor" fill-opacity=".25"/><circle cx="17.500" cy="16" r="2.500" fill="currentColor" fill-opacity=".25"/>'),
  buzz: svg('<rect x="8" y="3" width="8" height="18" rx="2"/><path d="M4.500 8v8M2 10v4M19.500 8v8M22 10v4"/>'),
  help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.300 9.300a2.800 2.800 0 1 1 4.200 2.400c-.900.600-1.500 1.100-1.500 2.300"/><circle cx="12" cy="17.300" r=".7" fill="currentColor"/>'),
  target: svg('<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4.500"/><circle cx="12" cy="12" r="1" fill="currentColor"/>'),
  film: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/><path d="M10.500 9.500l4 2.500-4 2.500Z" fill="currentColor"/>'),
  // chaos events
  marathon: ICONS.medal,
  sam: ICONS.car,
  sleepover: ICONS.z,
  robbert: ICONS.three,
  set: ICONS.cards,
  leak: svg('<circle cx="7" cy="8" r="3"/><circle cx="17" cy="8" r="3"/><path d="M2 20a5 5 0 0 1 10 0M12 20a5 5 0 0 1 10 0"/><path d="M12 4v5M10 7l2 2 2-2"/>'),
  banana: ICONS.banana,
  monster: ICONS.monster,
  swap: ICONS.swap,
  climb: ICONS.climb,
  launch: ICONS.launch,
  wordle: ICONS.wordle,
};
export const icon = (name, cls = '') => `<span class="ic ${cls}">${UI[name] || ICONS[name] || ''}</span>`;
