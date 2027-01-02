// Operation Tube-Free: the button for the day the tubes are done.
//
// It has two endings. "free": no more tubes at all. "gtube": no more NG tube, because a G-tube takes over;
// that one closes the NG log and leaves the button sealed again for the day there is no tube at all.
//
// The ceremony: unlock it (for real, or as a rehearsal that saves nothing), swipe the glass up, then
// hold the star until the ring fills. Then the show: the boom, every trophy and sticker still locked,
// the trophy for that ending, and end credits written from the real log. The words are about Tara, Erin
// and Steven and what they did; none of them are about this site.
//
// Nothing here loads a sound or picture file. The audio is synthesized and the sky, fireworks and
// confetti are drawn on one canvas, so it works the moment the page has loaded, signal or not.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = TT.esc;
  const KID = TT.KID, [P1, P2] = TT.PARENTS, OP = TT.OP;
  const SPEED = Math.max(1, Number(new URLSearchParams(location.search).get('speed')) || 1);   // tests: ?speed=8 runs it all faster
  const HOLD_MS = 7500 / SPEED;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
  const buzz = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch {} };
  const PAL = ['#ff7aa2', '#ffd166', '#9a7cf0', '#5fd3b0', '#6fa8ff', '#ffb38a', '#ffffff'];
  const STAR = TT.STAR.replace('class="star"', 'class="star-svg"');
  const both = `${P1} & ${P2}`;
  // What each ending says on its fixed screens. (The credits are further down, in creditsHTML.)
  const SAY = {
    free: {
      title: ['No', 'more', 'tubes!'], titleSub: `${KID} is officially tube-free.`, trophyLbl: '✦ THE FINAL TROPHY ✦',
      end: ['of the tubes.', 'The beginning of everything else.'],
      h1: `${esc(KID)} is <span class="gold-text">tube-free</span>`, lbl: 'and has been for', again: 'Need a tube again?',
    },
    gtube: {
      title: ['No', 'more', 'NG tube!'], titleSub: `Nothing on ${KID}'s face but her face.`, trophyLbl: '✦ FOR EVERY NG TUBE ✦',
      end: ['of the NG tube.', 'On to the next chapter.'],
      h1: 'No more <span class="gold-text">NG tube</span>', lbl: `${KID}'s face has been tube-free for`, again: 'Need an NG tube again?',
    },
  };
  // Where things stand: both endings' moments, and which one the "done" page is about.
  const nowFree = () => TT.grad(), nowG = () => TT.gtube();
  const standing = () => (nowFree() ? 'free' : nowG() ? 'gtube' : null);

  // ================================================================ sound
  const AU = (() => {
    let ctx = null, master, sfx, mus, echo, nbuf, on = true;
    const BPM = 84;                                          // the credits tune; the echo keeps time with it
    const hz = m => 440 * Math.pow(2, (m - 69) / 12);        // MIDI note number to pitch

    // given: a ready-made context (the tests render sound offline). Otherwise one is made here.
    function boot(given) {
      if (ctx) return ctx;
      const C = window.AudioContext || window.webkitAudioContext;
      if (!given && !C) return null;
      // iPhone: play the way a video does, even with the ringer switch off. This page has its own sound button.
      try { if (!given && navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
      ctx = given || new C();
      master = ctx.createGain(); master.gain.value = on ? 1 : 0;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -15; comp.knee.value = 10; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.22;
      master.connect(comp); comp.connect(ctx.destination);
      sfx = ctx.createGain(); sfx.gain.value = 0.85; sfx.connect(master);
      mus = ctx.createGain(); mus.gain.value = 1.35; mus.connect(master);
      // an echo in time with the music, for sparkle
      const d = ctx.createDelay(1), fb = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain();
      d.delayTime.value = 60 / BPM / 2; fb.gain.value = 0.33; lp.type = 'lowpass'; lp.frequency.value = 3600; wet.gain.value = 0.28;
      echo = ctx.createGain(); echo.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(wet); wet.connect(master);
      const len = Math.floor(ctx.sampleRate * 2);
      nbuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = nbuf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      return ctx;
    }
    // Call from a tap: makes the context if needed and wakes it if the phone put it to sleep.
    function wake() {
      const c = boot();
      if (c && c.state !== 'running' && c.resume) c.resume().catch(() => {});
      return !!c;
    }
    function setOn(v) { on = v; if (ctx) master.gain.setTargetAtTime(v ? 1 : 0, ctx.currentTime, 0.03); }

    function tone(t, f, dur, o = {}) {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(f, t);
      if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
      const vol = o.vol == null ? 0.2 : o.vol, a = o.attack || 0.006;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + a);
      if (o.hold) g.gain.setValueAtTime(vol, t + a + o.hold);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g); g.connect(o.dest || sfx);
      if (o.send) { const s = ctx.createGain(); s.gain.value = o.send; g.connect(s); s.connect(echo); }
      osc.start(t); osc.stop(t + dur + 0.05);
    }
    // Filtered noise. A hit by default; swell: true builds up instead (whooshes).
    function noise(t, dur, o = {}) {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = nbuf; src.loop = true;
      f.type = o.type || 'bandpass'; f.Q.value = o.q || 0.8;
      f.frequency.setValueAtTime(o.from || 1000, t);
      f.frequency.exponentialRampToValueAtTime(o.to || o.from || 1000, t + dur);
      const vol = o.vol == null ? 0.2 : o.vol;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + (o.swell ? dur * 0.7 : 0.004));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(o.dest || sfx);
      src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
    }
    // A music-box note: bright start, long ring, a little echo.
    function box(t, m, dur, vol, dest) {
      const ring = Math.min(2.8, dur * 0.9 + 0.9);
      tone(t, hz(m), ring, { type: 'triangle', vol, attack: 0.004, dest, send: 0.45 });
      tone(t, hz(m + 12), ring * 0.5, { vol: vol * 0.35, attack: 0.003, dest });
      tone(t, hz(m + 19), 0.12, { vol: vol * 0.15, attack: 0.002, dest });
    }

    const T = () => ctx.currentTime + 0.01;
    // Phone speakers can't play real bass, so every thump here also has a body higher up.
    const S = {
      tap() { tone(T(), 880, 0.07, { type: 'triangle', vol: 0.12 }); },
      chime() { const t = T(); [72, 76, 79, 84].forEach((m, k) => tone(t + k * 0.11, hz(m), 0.7, { type: 'triangle', vol: 0.16, send: 0.5 })); },
      rattle() { const t = T(); [0, 0.07, 0.15].forEach(d => { noise(t + d, 0.04, { type: 'highpass', from: 2600, vol: 0.2 }); tone(t + d, 190, 0.05, { type: 'square', vol: 0.07 }); }); },
      unlock(real) {
        const t = T();
        noise(t, 0.05, { type: 'highpass', from: 3000, vol: 0.28 });
        tone(t, 150, 0.09, { type: 'square', vol: 0.12 }); tone(t + 0.09, 220, 0.07, { type: 'square', vol: 0.1 });
        (real ? [67, 72, 76, 79, 84] : [67, 72, 76]).forEach((m, k) => tone(t + 0.2 + k * 0.085, hz(m), 0.3, { type: 'triangle', vol: 0.13, send: 0.4 }));
      },
      tick(k) { tone(T(), 1300 + k * 120, 0.03, { type: 'square', vol: 0.035 }); },
      // the glass: two clicks, then a two-note "armed" going up or "safe" coming down
      latch(open) {
        const t = T();
        noise(t, 0.035, { type: 'highpass', from: 2500, to: 5000, vol: 0.3 });
        tone(t, open ? 320 : 240, 0.06, { type: 'square', vol: 0.12, f2: open ? 180 : 120 });
        noise(t + 0.07, 0.03, { type: 'highpass', from: 3000, to: 6000, vol: 0.2 });
        const [a, b] = open ? [81, 88] : [81, 76];
        tone(t + 0.16, hz(a), 0.12, { type: 'triangle', vol: 0.13, send: 0.4 }); tone(t + 0.3, hz(b), 0.22, { type: 'triangle', vol: 0.13, send: 0.4 });
      },
      // heartbeat while holding: lub-dub, harder as it charges
      beat(p) {
        const t = T();
        tone(t, 240, 0.13, { type: 'triangle', f2: 80, vol: 0.22 + p * 0.25 });
        noise(t, 0.05, { type: 'lowpass', from: 900, to: 300, vol: 0.1 + p * 0.1 });
        tone(t + 0.14, 200, 0.1, { type: 'triangle', f2: 70, vol: 0.1 + p * 0.12 });
      },
      boom() {
        const t = T();
        noise(t, 1.6, { type: 'lowpass', from: 5000, to: 180, vol: 0.9 });
        noise(t, 2.4, { type: 'highpass', from: 5000, to: 9000, vol: 0.26 });
        tone(t, 190, 1.3, { f2: 36, vol: 0.9 }); tone(t, 380, 0.5, { type: 'triangle', f2: 70, vol: 0.5 });
        [48, 55, 60, 64, 67, 72, 76, 79, 84].forEach((m, k) => tone(t + 0.02 + k * 0.012, hz(m), 2.2, { type: k < 3 ? 'sawtooth' : 'triangle', vol: k < 3 ? 0.1 : 0.12, attack: 0.01, send: 0.3 }));
        for (let k = 0; k < 18; k++) tone(t + 0.1 + k * 0.05 + Math.random() * 0.03, hz(84 + pick([0, 4, 7, 12, 16, 19])), 0.3, { vol: 0.06, send: 0.6 });
      },
      // Fanfare: Tara's four notes (F A D A, see the music below), then home to C and up.
      fanfare() {
        const t = T() + 0.45, u = 0.13;
        const lead = (at, m, d, v = 0.16) => {
          tone(at, hz(m), d + 0.25, { type: 'sawtooth', vol: v * 0.42, attack: 0.012, hold: d * 0.6 });
          tone(at, hz(m), d + 0.3, { type: 'triangle', vol: v, attack: 0.01, hold: d * 0.6, send: 0.3 });
          tone(at, hz(m - 12), d + 0.2, { type: 'triangle', vol: v * 0.5, attack: 0.012 });
        };
        [[0, 77, u], [u, 81, u], [2 * u, 86, 2 * u], [4 * u, 81, 2 * u], [6 * u, 79, u], [7 * u, 83, u], [8 * u, 86, 2 * u],
          [10 * u, 84, u], [11 * u, 88, u], [12 * u, 91, u], [13 * u, 96, 9 * u]].forEach(([d, m, len]) => lead(t + d, m, len));
        [[0, [53, 57, 60]], [6 * u, [55, 59, 62]], [10 * u, [48, 55, 60, 64, 67]]].forEach(([d, ch]) => ch.forEach(m => tone(t + d, hz(m), d ? 1.9 : 0.9, { type: 'triangle', vol: 0.07, attack: 0.02 })));
        [0, 6 * u, 10 * u, 13 * u].forEach(d => { tone(t + d, 160, 0.16, { type: 'triangle', f2: 70, vol: 0.3 }); noise(t + d, 0.09, { type: 'lowpass', from: 1400, to: 400, vol: 0.2 }); });
        noise(t + 13 * u, 1.6, { type: 'highpass', from: 6500, to: 9000, vol: 0.12 });
      },
      pop(big) {
        const t = T();
        noise(t, big ? 0.5 : 0.28, { type: 'lowpass', from: 2600, to: 300, vol: big ? 0.3 : 0.15 });
        for (let k = 0; k < (big ? 10 : 5); k++) noise(t + 0.08 + Math.random() * 0.5, 0.02, { type: 'highpass', from: 5000, vol: 0.05 });
      },
      // one trophy lands: a note that climbs a five-note ladder, with a bell for the rare ones
      coin(i, rank) {
        const t = T(), k = i % 10, m = 72 + 12 * Math.floor(k / 5) + [0, 2, 4, 7, 9][k % 5];
        tone(t, hz(m), 0.11, { type: 'triangle', vol: 0.11 }); tone(t + 0.03, hz(m + 12), 0.1, { vol: 0.05 });
        if (rank >= 4) { tone(t, hz(m + 7), 0.4, { type: 'triangle', vol: 0.09, send: 0.5 }); noise(t, 0.12, { type: 'highpass', from: 7000, to: 10000, vol: 0.05 }); }
      },
      stamp() {
        const t = T();
        noise(t, 0.3, { type: 'lowpass', from: 2000, to: 200, vol: 0.6 }); tone(t, 180, 0.35, { type: 'triangle', f2: 55, vol: 0.6 });
        [60, 67, 72, 76, 79, 84].forEach(m => tone(t + 0.03, hz(m), 1.5, { type: 'triangle', vol: 0.1, attack: 0.01, send: 0.3 }));
        noise(t + 0.03, 1.3, { type: 'highpass', from: 7000, vol: 0.09 });
      },
      ultimate() {
        const t = T(), up = [60, 64, 67, 72, 76, 79, 84, 88, 91, 96];
        up.forEach((m, k) => tone(t + k * 0.06, hz(m), 0.9, { type: 'triangle', vol: 0.13, send: 0.5 }));
        const at = t + up.length * 0.06;
        [48, 55, 60, 64, 67, 72, 76].forEach((m, k) => tone(at, hz(m), 3.2, { type: k < 2 ? 'sawtooth' : 'triangle', vol: k < 2 ? 0.07 : 0.1, attack: 0.03, hold: 1.2 }));
        tone(at, 170, 0.5, { type: 'triangle', f2: 60, vol: 0.4 });
        noise(at, 2.4, { type: 'highpass', from: 7000, to: 11000, vol: 0.1 });
        for (let k = 0; k < 22; k++) tone(at + 0.15 + k * 0.1, hz(84 + pick([0, 4, 7, 12, 16])), 0.35, { vol: 0.05, send: 0.6 });
      },
    };
    const play = (name, ...a) => { if (!ctx) return; try { S[name](...a); } catch {} };

    // The charge-up while the button is held: one sound whose pitch, brightness and wobble follow the ring.
    let rz = null;
    function riser(p, holding) {
      if (!ctx) return;
      if (!rz) {
        const g = ctx.createGain(); g.gain.value = 0; g.connect(sfx);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 200; lp.Q.value = 5; lp.connect(g);
        const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), sub = ctx.createOscillator();
        o1.type = 'sawtooth'; o2.type = 'sawtooth'; sub.type = 'triangle';
        o1.connect(lp); o2.connect(lp); sub.connect(g);
        const trem = ctx.createOscillator(), tg = ctx.createGain(); trem.frequency.value = 3; tg.gain.value = 0; trem.connect(tg); tg.connect(g.gain);
        const ns = ctx.createBufferSource(); ns.buffer = nbuf; ns.loop = true;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
        const ng = ctx.createGain(); ng.gain.value = 0; ns.connect(bp); bp.connect(ng); ng.connect(sfx);
        [o1, o2, sub, trem, ns].forEach(x => x.start());
        rz = { g, lp, o1, o2, sub, trem, tg, bp, ng, all: [o1, o2, sub, trem, ns] };
      }
      const t = ctx.currentTime, f = 55 * Math.pow(2, p * 3.1);
      rz.o1.frequency.setTargetAtTime(f, t, 0.04); rz.o2.frequency.setTargetAtTime(f * 1.5, t, 0.04); rz.sub.frequency.setTargetAtTime(f, t, 0.04);
      rz.lp.frequency.setTargetAtTime(180 + p * p * 5200, t, 0.05);
      const v = p <= 0 ? 0 : holding ? 0.05 + p * 0.2 : 0.03 + p * 0.1;
      rz.g.gain.setTargetAtTime(v, t, 0.05);
      rz.trem.frequency.setTargetAtTime(3 + p * 13, t, 0.05); rz.tg.gain.setTargetAtTime(v * 0.35, t, 0.05);
      rz.bp.frequency.setTargetAtTime(500 + p * p * 7000, t, 0.05); rz.ng.gain.setTargetAtTime(p * p * 0.16 * (holding ? 1 : 0.5), t, 0.05);
    }
    function riserStop() {
      if (!rz) return;
      const old = rz, t = ctx.currentTime; rz = null;
      old.g.gain.setTargetAtTime(0, t, 0.03); old.ng.gain.setTargetAtTime(0, t, 0.03); old.tg.gain.setTargetAtTime(0, t, 0.03);
      setTimeout(() => old.all.forEach(x => { try { x.stop(); } catch {} }), 400);
    }

    // ---- "Tara's Theme", for the credits ----
    // The tune is the three names spelled in notes, counting letters round the scale A to G:
    //   T-A-R-A = F A D A      E-R-I-N = E D B G      S-T-E-V-E-N = E F E A E G
    // and then it walks home, F E D C. (If the names in tt.js ever change, this tune will not.)
    const music = (() => {
      const BEAT = 60 / BPM, BAR = BEAT * 4;
      // chord: [bass, three upper notes]
      const CH = { F: [41, 65, 69, 72], Dm: [38, 62, 65, 69], C: [36, 64, 67, 72], G: [43, 62, 67, 71], Am: [45, 64, 69, 72], CG: [43, 64, 67, 72], G7: [43, 62, 65, 71] };
      // melody: [beat, note, length in beats]
      const A = [
        { ch: 'F', mel: [[0, 77, 1.5], [1.5, 81, 0.5], [2, 86, 2]] },                 // Ta-ra-
        { ch: 'Dm', mel: [[0, 81, 3]] },                                             //        -a
        { ch: 'C', mel: [[0, 88, 1.5], [1.5, 86, 0.5], [2, 83, 2]] },                 // E-ri-
        { ch: 'G', mel: [[0, 79, 3]] },                                              //        -n
        { ch: 'Am', mel: [[0, 76, 1], [1, 77, 1], [2, 76, 1], [3, 81, 1]] },          // S-t-e-v-
        { ch: 'CG', mel: [[0, 76, 2], [2, 79, 2]] },                                 //          -e-n
        { ch: 'Dm', ch2: 'G7', mel: [[0, 77, 1.5], [1.5, 76, 0.5], [2, 74, 2]] },     // and home
        { ch: 'C', mel: [[0, 72, 3]] },
      ];
      const B = [
        { ch: 'Am', mel: [[0, 81, 1], [1, 84, 1], [2, 88, 1], [3, 84, 1]] },
        { ch: 'F', mel: [[0, 81, 1], [1, 84, 1], [2, 89, 2]] },
        { ch: 'C', mel: [[0, 79, 1], [1, 84, 1], [2, 88, 1], [3, 84, 1]] },
        { ch: 'G', mel: [[0, 79, 1], [1, 83, 1], [2, 86, 2]] },
        { ch: 'Am', mel: [[0, 88, 1.5], [1.5, 86, 0.5], [2, 84, 1], [3, 81, 1]] },
        { ch: 'F', mel: [[0, 77, 1], [1, 81, 1], [2, 84, 2]] },
        { ch: 'G', mel: [[0, 86, 1], [1, 83, 1], [2, 79, 1], [3, 83, 1]] },
        { ch: 'G7', mel: [[0, 86, 2.5]] },
      ];
      // Two bars of music box alone, then the tune four ways: alone, with bass and strings, the middle
      // part with a soft beat, and all together, slowing into the last chord.
      const SONG = [
        { ch: 'C', mel: [], lay: 0 }, { ch: 'G', mel: [], lay: 0 },
        ...A.map(b => ({ ...b, lay: 1 })), ...A.map(b => ({ ...b, lay: 2 })), ...B.map(b => ({ ...b, lay: 3 })), ...A.slice(0, 7).map(b => ({ ...b, lay: 4 })),
      ];
      SONG[SONG.length - 1].slow = 1.2;
      let timer = 0, bar = 0, next = 0, out = null, live = false, ended = true;

      function playBar(b, t0, dest) {
        const beat = BEAT * (b.slow || 1), lay = b.lay;
        const chord = q => CH[(q >= 2 && b.ch2) || b.ch];
        for (let e = 0; e < 8; e++) {                                   // the music-box pattern, eight to the bar
          const c = chord(e / 2), m = [c[1], c[3], c[2], c[3], c[1] + 12, c[3], c[2], c[3]][e];
          tone(t0 + e * beat / 2, hz(m), 0.5, { type: 'triangle', vol: lay ? 0.045 : 0.06, attack: 0.004, dest });
        }
        if (lay >= 2) {
          for (const q of [0, 2]) {
            const c = chord(q);
            tone(t0 + q * beat, hz(c[0] + 12), beat * 1.9, { type: 'triangle', vol: 0.11, attack: 0.02, hold: beat, dest });
            if (q && !b.ch2) continue;
            const len = (b.ch2 ? 2 : 4) * beat;
            c.slice(1).forEach(m => tone(t0 + q * beat, hz(m), len * 1.05, { type: 'triangle', vol: 0.024, attack: 0.45, hold: len * 0.6, dest }));
          }
        }
        if (lay >= 3) {
          for (const q of [0, 2]) tone(t0 + q * beat, 150, 0.13, { type: 'triangle', f2: 62, vol: 0.2, dest });
          for (const q of [1, 3]) noise(t0 + q * beat, 0.08, { from: 1900, q: 1.2, vol: 0.06, dest });
          for (let e = 1; e < 8; e += 2) noise(t0 + e * beat / 2, 0.035, { type: 'highpass', from: 7000, vol: 0.03, dest });
        }
        for (const [q, m, d] of b.mel) {
          box(t0 + q * beat, m, d * beat, 0.17, dest);
          if (lay >= 2) box(t0 + q * beat, m + 12, d * beat, 0.05, dest);
        }
        return 4 * beat;
      }
      function playEnd(t0, dest) {
        let t = t0;
        [60, 64, 67, 72, 76, 79, 84, 88, 91, 96].forEach((m, k) => { box(t, m, 2, 0.14, dest); t += 0.075 + k * 0.012; });
        [48, 55, 60, 64, 67, 72].forEach(m => tone(t0, hz(m), 4.5, { type: 'triangle', vol: 0.06, attack: 0.05, hold: 1.5, dest }));
        tone(t0, hz(48), 4, { type: 'triangle', vol: 0.14, attack: 0.02, hold: 1.5, dest });
        box(t + 0.25, 96, 3, 0.12, dest);
      }
      // Notes are booked a little ahead of time, a bar at a go, so the timing stays exact.
      function pump() {
        if (!live) return;
        const now = ctx.currentTime;
        if (next < now - 0.05) next = now + 0.05;            // back from being in the background: don't replay the gap
        while (live && next < now + 0.7) {
          if (bar >= SONG.length) { playEnd(next, out); ended = true; live = false; clearInterval(timer); break; }
          next += playBar(SONG[bar++], next, out);
        }
      }
      const fresh = () => { out = ctx.createGain(); out.gain.value = 1; out.connect(mus); };
      function stop() {
        live = false; clearInterval(timer);
        if (out && ctx) { const o = out; out = null; o.gain.setTargetAtTime(0, ctx.currentTime, 0.04); setTimeout(() => { try { o.disconnect(); } catch {} }, 600); }
      }
      function start() {
        if (!ctx) return;
        stop(); fresh();
        bar = 0; next = ctx.currentTime + 0.12; live = true; ended = false;
        pump(); timer = setInterval(pump, 120);
      }
      // The last chord, at the end of the bar now playing. Does nothing if the tune already got there itself.
      function finish() {
        if (!ctx || ended) return;
        const wasLive = live;
        live = false; ended = true; clearInterval(timer);
        if (!out) fresh();
        playEnd(wasLive ? Math.max(next, ctx.currentTime + 0.05) : ctx.currentTime + 0.05, out);
      }
      // Seconds from start() to the last chord: the credits scroll to this.
      const lead = () => SONG.reduce((s, b) => s + BAR * (b.slow || 1), 0) + 0.12;
      // All of it at once, from time t0 (offline renders in the tests).
      function all(t0) { fresh(); let t = t0; for (const b of SONG) t += playBar(b, t, out); playEnd(t, out); return t; }
      return { start, stop, finish, lead, all, arm: () => { ended = false; } };
    })();

    return { boot, wake, setOn, isOn: () => on, ok: () => !!ctx, play, riser, riserStop, music };
  })();

  // ================================================================ sky, fireworks, confetti (one canvas)
  const FX = (() => {
    const cv = $('fx'), g = cv.getContext('2d');
    let w = 0, h = 0, t = 0, last = 0;
    let stars = [], parts = [], rockets = [];
    let warp = 0, rays = 0, drift = 5, cx = 0, cy = 0, auto = 0, autoAcc = 0, hearts = 0, heartAcc = 0, shoot = false, shootIn = 3, popAt = -1;

    const newStar = () => ({ x: Math.random() * w, y: Math.random() * h, z: 0.25 + Math.random() * 0.75, ph: Math.random() * 6.28, sp: 0.5 + Math.random() * 1.8,
      c: Math.random() < 0.13 ? '#ffd9a8' : Math.random() < 0.16 ? '#cdbbff' : '#ffffff' });
    function size() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth; h = window.innerHeight;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!cx) { cx = w / 2; cy = h * 0.58; }
      const want = Math.round(clamp(w * h / 4200, 70, 190));
      while (stars.length < want) stars.push(newStar());
      stars.length = want;
    }
    const add = p => { if (parts.length > 900) parts.splice(0, 60); parts.push(p); };

    // The light rays behind the button are one small picture, drawn once here. CSS spins and stretches it,
    // which the phone's graphics chip does on its own; script only sets how bright it is.
    const rayEl = $('rays');
    {
      const N = rayEl.width, x = rayEl.getContext('2d'), grd = x.createRadialGradient(N / 2, N / 2, N * 0.02, N / 2, N / 2, N / 2);
      grd.addColorStop(0, 'rgba(255, 226, 160, .5)'); grd.addColorStop(0.7, 'rgba(255, 150, 190, .06)'); grd.addColorStop(1, 'rgba(255, 150, 190, 0)');
      x.fillStyle = grd; x.beginPath();
      for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; x.moveTo(N / 2, N / 2); x.arc(N / 2, N / 2, N / 2, a - 0.1, a + 0.1); x.closePath(); }
      x.fill();
    }
    function setRays(v) {
      if (Math.abs(v - rays) < 0.004 && v > 0) return;
      rays = v;
      rayEl.style.opacity = v.toFixed(3);
      rayEl.style.animationPlayState = v > 0.01 && !calm ? 'running' : 'paused';
    }

    function burst(x, y, o = {}) {
      const big = (o.n || 64) > 100, n = Math.round((o.n || 64) * (calm ? 0.5 : 1)), power = (o.power || 1) * clamp(w / 390, 0.8, 1.3);
      const base = o.color || pick(PAL), ringy = !o.multi && Math.random() < 0.3;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, sp = (ringy ? rand(210, 240) : rand(40, 300)) * power;
        add({ k: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.8, 1.6), max: 1.6, s: rand(1.6, 3), tw: Math.random() < 0.3,
          c: o.multi ? pick(PAL) : Math.random() < 0.18 ? '#ffffff' : base });
      }
      add({ k: 'glow', x, y, life: 0.25, max: 0.25, c: base, s: 90 * power });
      if (o.quiet !== true && t - popAt > 0.22) { popAt = t; AU.play('pop', big); }
    }
    function launch() {
      const g0 = 420, top = rand(0.45, 0.8) * h;
      rockets.push({ x: rand(0.12, 0.88) * w, y: h + 10, vx: rand(-30, 30), vy: -Math.sqrt(2 * g0 * top), c: pick(PAL) });
    }
    function confetti(n) {
      for (let i = 0; i < n; i++) add({ k: 'conf', x: Math.random() * w, y: rand(-h * 0.6, -10), vx: rand(-30, 30), vy: rand(60, 200), rot: Math.random() * 6.28, vr: rand(-7, 7), c: pick(PAL), s: rand(5, 10), life: 9, max: 9, ph: Math.random() * 6.28 });
    }
    // two confetti cannons from the bottom corners
    function cannon() {
      for (const [x, dir] of [[0, -1], [w, 1]]) {
        for (let i = 0; i < (calm ? 14 : 46); i++) {
          const a = -Math.PI / 2 - dir * rand(0.25, 0.95), sp = rand(380, 900) * Math.min(1.2, h / 760);
          add({ k: 'conf', x, y: h + 6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rot: 0, vr: rand(-9, 9), c: pick(PAL), s: rand(5, 10), life: 7, max: 7, ph: Math.random() * 6.28 });
        }
      }
    }
    function shards(x, y) {
      for (let i = 0; i < (calm ? 10 : 30); i++) {
        const a = Math.random() * 6.283, sp = rand(200, 700);
        add({ k: 'shard', x: x + Math.cos(a) * 30, y: y + Math.sin(a) * 30, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 150, rot: Math.random() * 6.28, vr: rand(-10, 10), s: rand(8, 24), life: 1.5, max: 1.5 });
      }
    }
    const ring = (x, y) => add({ k: 'ring', x, y, r: 20, life: 0.8, max: 0.8 });
    const heart = (x, y, up) => add({ k: 'heart', x, y, vx: 0, vy: -up, life: 9, max: 9, s: rand(12, 24), c: pick(['#ff7aa2', '#ff9dbb', '#ffb38a', '#cdbbff']), ph: rand(0, 6.28) });
    const puff = (x, y, n) => { for (let i = 0; i < n; i++) add({ k: 'heart', x: x + rand(-30, 30), y: y + rand(-20, 10), vx: rand(-40, 40), vy: -rand(90, 190), life: 1.8, max: 1.8, s: rand(14, 22), c: pick(['#ff7aa2', '#ff9dbb', '#ffd166']), ph: rand(0, 6.28) }); };

    function frame(ms) {
      requestAnimationFrame(frame);
      const dt = Math.min(0.05, last ? (ms - last) / 1000 : 0.016);
      last = ms; t += dt;
      g.clearRect(0, 0, w, h);

      // stars: twinkling and drifting, or streaking outward from the button when it's charging
      for (const s of stars) {
        if (warp > 0.02 && !calm) {
          let dx = s.x - cx, dy = s.y - cy;
          const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
          const v = (d * 1.4 + 40) * warp * warp * 3.2 * s.z, len = Math.min(160, v * 0.05 + warp * 6);
          g.strokeStyle = s.c; g.globalAlpha = Math.min(1, 0.35 + warp) * s.z; g.lineWidth = s.z * (1 + warp);
          g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - dx * len, s.y - dy * len); g.stroke();
          s.x += dx * v * dt; s.y += dy * v * dt;
          if (s.x < -20 || s.x > w + 20 || s.y < -20 || s.y > h + 20) { const a = Math.random() * 6.283, r = 10 + Math.random() * 60; s.x = cx + Math.cos(a) * r; s.y = cy + Math.sin(a) * r; }
        } else {
          s.y += drift * s.z * dt;
          if (s.y > h + 4) { s.y = -4; s.x = Math.random() * w; }
          const r = s.z * 1.6;
          g.globalAlpha = (0.25 + 0.75 * Math.abs(Math.sin(t * s.sp + s.ph))) * s.z; g.fillStyle = s.c;
          g.fillRect(s.x - r / 2, s.y - r / 2, r, r);
        }
      }
      g.globalAlpha = 1;

      if (auto > 0) { autoAcc += dt * auto; while (autoAcc >= 1) { autoAcc -= 1; launch(); } }
      if (hearts > 0) { heartAcc += dt * hearts; while (heartAcc >= 1) { heartAcc -= 1; heart(rand(0.05, 0.95) * w, h + 20, rand(40, 85)); } }
      if (shoot && !calm) { shootIn -= dt; if (shootIn <= 0) { shootIn = rand(4, 9); add({ k: 'shoot', x: rand(-0.2, 0.6) * w, y: rand(0, 0.35) * h, vx: rand(500, 800), vy: rand(120, 260), life: 0.9, max: 0.9 }); } }

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.vy += 420 * dt; r.x += r.vx * dt; r.y += r.vy * dt;
        add({ k: 'spark', x: r.x, y: r.y, vx: rand(-12, 12), vy: rand(10, 50), life: 0.35, max: 0.35, c: '#ffe7b0', s: 1.6 });
        if (r.vy > -60) { burst(r.x, r.y, { color: r.c }); rockets.splice(i, 1); }
      }

      // move everything, dropping what has burned out or fallen off the bottom
      let keep = 0;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.life -= dt;
        if (p.life <= 0 || p.y > h + 60) continue;
        switch (p.k) {
          case 'spark': p.vx *= 1 - 1.7 * dt; p.vy = p.vy * (1 - 1.7 * dt) + 80 * dt; break;
          case 'conf': p.vx = p.vx * (1 - 1.6 * dt) + Math.sin(t * 3 + p.ph) * 40 * dt; p.vy = p.vy * (1 - 1.6 * dt) + 300 * dt; p.rot += p.vr * dt; break;
          case 'shard': p.vy += 700 * dt; p.rot += p.vr * dt; break;
          case 'heart': p.x += Math.sin(t * 1.6 + p.ph) * 18 * dt; break;
          case 'ring': p.r += 1500 * dt; break;
        }
        if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt; }
        parts[keep++] = p;
      }
      parts.length = keep;

      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i], f = p.life / p.max;
        if (p.k === 'spark') {
          g.globalAlpha = Math.min(1, f * 1.4) * (p.tw ? 0.55 + 0.45 * Math.sin(t * 34 + i) : 1); g.fillStyle = p.c;
          g.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
        } else if (p.k === 'glow') {
          const grd = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.s);
          grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.3, p.c); grd.addColorStop(1, 'rgba(0,0,0,0)');
          g.globalAlpha = f; g.fillStyle = grd; g.beginPath(); g.arc(p.x, p.y, p.s, 0, 6.283); g.fill();
        } else if (p.k === 'ring') {
          g.globalAlpha = f * 0.8; g.strokeStyle = '#ffffff'; g.lineWidth = 2 + f * 8; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 6.283); g.stroke();
        } else if (p.k === 'shoot') {
          g.globalAlpha = Math.min(1, f * 2) * 0.9; g.strokeStyle = '#ffffff'; g.lineWidth = 1.6;
          g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.11, p.y - p.vy * 0.11); g.stroke();
        }
      }
      g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i], f = p.life / p.max;
        if (p.k === 'conf') {
          g.globalAlpha = Math.min(1, p.life); g.fillStyle = p.c;
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.cos(p.rot * 1.4)); g.fillRect(-p.s / 2, -p.s * 0.3, p.s, p.s * 0.6); g.restore();
        } else if (p.k === 'shard') {
          g.globalAlpha = f * 0.75; g.fillStyle = 'rgba(255,255,255,.55)'; g.strokeStyle = '#ffffff'; g.lineWidth = 1;
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.beginPath(); g.moveTo(-p.s / 2, p.s / 3); g.lineTo(p.s / 2, p.s / 4); g.lineTo(0, -p.s / 2); g.closePath(); g.fill(); g.stroke(); g.restore();
        } else if (p.k === 'heart') {
          g.globalAlpha = Math.min(1, p.life / 1.2, (p.max - p.life) / 0.5) * 0.85; g.fillStyle = p.c;
          g.font = `${p.s}px serif`; g.textAlign = 'center'; g.fillText('♥', p.x, p.y);
        }
      }
      g.globalAlpha = 1;
    }

    return {
      size, start: () => requestAnimationFrame(frame), burst, launch, confetti, cannon, shards, ring, puff,
      settle() { rockets.length = 0; for (const p of parts) p.life = Math.min(p.life, 0.9); },     // let whatever is in the air fade out quickly
      center(x, y) { cx = x; cy = y; }, warp(v) { warp = v; }, rays: setRays, drift(v) { drift = v; },
      auto(v) { auto = v; }, hearts(v) { hearts = v; }, shoot(v) { shoot = v; },
      get w() { return w; }, get h() { return h; }, count: () => parts.length + rockets.length,
    };
  })();

  // ================================================================ a photo of her
  // Kept on this phone only (never sent anywhere). It goes in the credits, on the counter page and on the keepsake.
  const photo = () => TT.store.get('tt.photo');
  const photoTag = cls => `<img class="${cls}" alt="" src="${photo()}">`;
  async function usePhoto(file) {
    const url = URL.createObjectURL(file), img = new Image();
    try {
      img.src = url; await img.decode();
      // a square from the middle, small enough to keep
      const side = Math.min(img.naturalWidth, img.naturalHeight), N = Math.min(720, side), cv = document.createElement('canvas');
      cv.width = cv.height = N;
      cv.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, N, N);
      const data = cv.toDataURL('image/jpeg', 0.85);
      TT.store.set('tt.photo', data);
      if (photo() !== data) throw new Error('no room');
      TT.toast('Photo added. It stays on this phone.', { ms: 3500 });
    } catch { TT.toast("Couldn't use that photo. Try another one.", { err: true }); }
    URL.revokeObjectURL(url);
    paintPhoto();
  }
  function paintPhoto() {
    const has = !!photo(), b = $('photoBtn');
    b.classList.toggle('has', has); b.textContent = has ? '' : '📷'; b.style.backgroundImage = has ? `url(${photo()})` : '';
    b.setAttribute('aria-label', has ? `Photo of ${KID}: change or remove` : `Add a photo of ${KID}`);
    $('photoPrev').innerHTML = has ? photoTag('') : STAR;
    $('photoDel').hidden = !has; $('photoPick').firstChild.textContent = has ? 'Choose a different photo' : 'Choose a photo';
    $('photoLink').hidden = has;
    if (mode === 'done') $('doneMedal').innerHTML = has ? photoTag('') : standing() === 'gtube' ? `<span>${TTA.NGFREE.icon}</span>` : STAR;
  }

  // ================================================================ the page
  const stage = $('stage'), box = $('console'), glass = $('glass'), btn = $('btn'), ring = $('ring'), halo = $('ringHalo');
  const RING = 2 * Math.PI * 46, OPEN = 98;
  const setRing = v => { const off = (RING * (1 - v)).toFixed(1); ring.style.strokeDashoffset = off; halo.style.strokeDashoffset = off; };
  ring.style.strokeDasharray = halo.style.strokeDasharray = RING.toFixed(1); setRing(0);
  btn.innerHTML = STAR; $('doneMedal').innerHTML = STAR; $('ultMedal').innerHTML = STAR;
  {
    const [first, ...rest] = OP.split(' ');
    $('opTitle').innerHTML = `${esc(first)}<br> <b>${esc(rest.join(' '))}</b>`;
    $('opKicker').textContent = `✦ For ${KID}, ${P1} & ${P2} ✦`;
    $('whichFreeSub').textContent = `${KID} eats without one. Done for good.`;
    $('whichGSub').textContent = 'A G-tube takes over. Nothing on her face any more.';
  }

  let mode = 'boot';       // locked | safe | armed | show | end | done
  let real = false;        // false: a rehearsal, nothing is saved
  let mission = 'free';    // which ending this press is: free (no more tubes) or gtube (no more NG tube)
  let evs = TT.cached();
  let ang = 0, drag = null, p = 0, holding = false, raf = 0, lastT = 0, nextBeat = 0, lineIx = -1, recapLines = [], lastGlow = 0;
  const fingers = new Set();

  function setMode(m) {
    mode = m;
    box.className = 'console ' + m;
    $('plate').textContent = m === 'locked' ? 'SEALED' : !real ? 'REHEARSAL' : m === 'armed' ? 'ARMED' : 'SAFE';
    $('tab').textContent = m === 'locked' ? '🔒 SEALED' : '▲ LIFT ▲';
    $('choices').hidden = m !== 'locked';
    $('cue').hidden = m === 'locked';
    const link = $('lidLink');
    link.hidden = m === 'locked';
    if (m === 'safe') { cue('Swipe the glass up', 'It lifts like a lid'); link.textContent = real ? 'Not today. Seal it again.' : 'Stop rehearsing'; }
    if (m === 'armed') { cue('Press and hold the star', 'All the way. Everyone can press together.'); link.textContent = 'Not yet. Close the glass.'; }
    glass.setAttribute('aria-label', m === 'locked' ? 'Glass cover, sealed. Choose an option below first.' : 'Glass cover. Swipe up to lift it.');
  }
  function cue(text, sub) {
    const c = $('cue');
    c.innerHTML = esc(text) + (sub ? `<small>${esc(sub)}</small>` : '');
    c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
  }
  function say(text) {
    const r = $('recap');
    r.classList.remove('on');
    if (!text) return;
    r.textContent = text; void r.offsetWidth; r.classList.add('on');
  }
  const center = () => { const r = btn.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  function place() {
    if (stage.hidden) return;
    const c = center(), wash = $('wash');
    FX.center(c.x, c.y);
    for (const el of [wash, $('rays')]) { el.style.setProperty('--cx', c.x + 'px'); el.style.setProperty('--cy', c.y + 'px'); }
  }

  // ---- step 0: unlock, for real or as a rehearsal ----
  function unlock(isReal, which) {
    AU.wake();
    real = isReal;
    if (which) mission = which;
    AU.play('unlock', isReal); buzz(20);
    setMode('safe');
    hint();
  }
  // "Today's the day" asks which day. Once the NG tube has gone there is only one day left to choose.
  const which = $('whichSheet'), whichBg = $('whichBg');
  const openWhich = () => { which.classList.add('open'); whichBg.classList.add('open'); which.setAttribute('aria-hidden', 'false'); };
  const closeWhich = () => { which.classList.remove('open'); whichBg.classList.remove('open'); which.setAttribute('aria-hidden', 'true'); };
  $('goReal').onclick = () => { AU.wake(); if (nowG()) unlock(true, 'free'); else { AU.play('tap'); openWhich(); } };
  $('whichFree').onclick = () => { closeWhich(); unlock(true, 'free'); };
  $('whichG').onclick = () => { closeWhich(); unlock(true, 'gtube'); };
  $('whichNo').onclick = whichBg.onclick = closeWhich;
  $('goReh').onclick = () => unlock(false);
  $('lidLink').onclick = () => { if (mode === 'armed') closeGlass(true); else if (mode === 'safe') { AU.play('rattle'); setMode('locked'); } };
  function sealedNudge() {
    AU.wake(); AU.play('rattle'); buzz(12);
    glass.classList.remove('rattle'); void glass.offsetWidth; glass.classList.add('rattle');
    const c = $('choices'); c.classList.remove('nudge'); void c.offsetWidth; c.classList.add('nudge');
  }

  // ---- step 1: the glass. It is hinged at the top and follows the finger up. ----
  const setAng = a => { ang = a; glass.style.setProperty('--a', a.toFixed(1) + 'deg'); };
  function angFor(dy) {
    const L = glass.offsetHeight * 0.92;
    if (dy <= 0) return Math.max(-3, dy * 0.05);
    if (dy < L) return Math.acos(1 - dy / L) * 180 / Math.PI;        // the bottom edge stays under the finger
    return Math.min(118, 90 + (dy - L) / L * 70);
  }
  // A tap rather than a swipe: lift it a little, to show which way it goes.
  function hint() {
    if (drag || mode !== 'safe') return;
    setAng(13);
    setTimeout(() => { if (!drag && mode === 'safe') setAng(0); }, 260);
  }
  function openGlass() { setAng(OPEN); glass.classList.add('open'); setMode('armed'); AU.play('latch', true); buzz([15, 30, 15]); place(); }
  function closeGlass(sound) { setAng(0); glass.classList.remove('open'); if (mode === 'armed') setMode('safe'); if (sound) AU.play('latch', false); }

  glass.addEventListener('pointerdown', e => {
    if (mode === 'locked') return sealedNudge();
    if (mode !== 'safe' || drag) return;
    AU.wake();
    drag = { id: e.pointerId, y0: e.clientY, y: e.clientY, t: performance.now(), v: 0, moved: false, tick: 0 };
    try { glass.setPointerCapture(e.pointerId); } catch {}
    glass.classList.add('dragging');
  });
  glass.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const now = performance.now(), dt = Math.max(1, now - drag.t);
    drag.v = lerp(drag.v, (drag.y - e.clientY) / dt, 0.5); drag.y = e.clientY; drag.t = now;     // upward speed, px per ms
    const dy = drag.y0 - e.clientY;
    if (Math.abs(dy) > 4) drag.moved = true;
    setAng(angFor(dy));
    const step = Math.floor(ang / 16);
    if (step !== drag.tick) { drag.tick = step; AU.play('tick', step); }
  });
  function dragEnd(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null; glass.classList.remove('dragging');
    if (!d.moved) return hint();
    if (ang > 46 || (d.v > 0.45 && ang > 10)) openGlass(); else closeGlass(ang > 8);       // far enough, or a quick flick
  }
  glass.addEventListener('pointerup', dragEnd);
  glass.addEventListener('pointercancel', dragEnd);
  glass.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (mode === 'locked') sealedNudge(); else if (mode === 'safe') openGlass();
  });

  // ---- step 2: hold the button. Any number of fingers; it charges while at least one is down. ----
  function press(id) {
    if (mode !== 'armed') return;
    AU.wake();
    fingers.add(id);
    if (fingers.size > 1) { const c = center(); FX.puff(c.x, c.y, 5); }
    if (holding) return;
    holding = true;
    btn.classList.add('down'); stage.classList.add('holding', 'charged');
    place();
    recapLines = recap(summary(new Date(), real ? mission : standing() === 'gtube' ? 'free' : mission));
    nextBeat = 0;
    if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(tick); }
  }
  function letGo(id) {
    fingers.delete(id);
    if (fingers.size || !holding) return;
    holding = false;
    btn.classList.remove('down');
  }
  btn.addEventListener('pointerdown', e => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch {} press(e.pointerId); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(n, e => letGo(e.pointerId));
  btn.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press('key'); } });
  btn.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') letGo('key'); });
  btn.addEventListener('blur', () => letGo('key'));
  window.addEventListener('blur', () => { fingers.clear(); if (holding) { holding = false; btn.classList.remove('down'); } });

  function tick(now) {
    const dt = Math.min(60, now - lastT);
    lastT = now;
    // Charges while held. Let go early and it drains (faster than it filled), so a slipped finger isn't the end.
    p = holding ? Math.min(1, p + dt / HOLD_MS) : Math.max(0, p - dt / (HOLD_MS * 0.45));
    paint();
    if (p >= 1) { raf = 0; return detonate(); }
    if (holding && now >= nextBeat) {
      nextBeat = now + lerp(700, 125, p) / Math.sqrt(SPEED);
      AU.play('beat', p); buzz(p > 0.8 ? 22 : 10);
      btn.classList.remove('thump'); void btn.offsetWidth; btn.classList.add('thump');
    }
    if (!holding && p <= 0) { raf = 0; return rest(); }
    raf = requestAnimationFrame(tick);
  }
  function paint() {
    setRing(p);
    $('wash').style.opacity = (p * p * 0.85).toFixed(3);
    // the button brightens in steps, so it isn't repainted on every single frame
    const glow = Math.round(p * 40) / 40;
    if (glow !== lastGlow) { lastGlow = glow; btn.style.filter = glow > 0.01 ? `brightness(${(1 + glow * 0.55).toFixed(2)}) saturate(${(1 + glow * 0.4).toFixed(2)})` : ''; }
    const amp = calm ? 0 : p * p * 6.5;
    stage.style.transform = amp > 0.08 ? `translate(${rand(-amp, amp).toFixed(1)}px, ${rand(-amp, amp).toFixed(1)}px) rotate(${(rand(-amp, amp) * 0.05).toFixed(2)}deg)` : '';
    FX.warp(p); FX.rays(p);
    AU.riser(p, holding);
    // the words above the button: the story so far, a line at a time
    let ix = -2;
    if (holding) { ix = recapLines.findIndex(l => p < l.until); if (ix < 0) ix = recapLines.length - 1; }
    if (ix !== lineIx) { lineIx = ix; say(ix < 0 ? 'Keep holding!' : recapLines[ix].text); }
  }
  // back to waiting, after a hold that was let go
  function rest() {
    stage.classList.remove('holding', 'charged');
    stage.style.transform = ''; btn.style.filter = ''; lastGlow = 0;
    say(''); lineIx = -1;
    AU.riserStop(); FX.warp(0); FX.rays(0);
    if (mode === 'armed') cue('Press and hold the star', 'Keep holding until the ring is full.');
  }
  function detonate() {
    holding = false; fingers.clear(); btn.classList.remove('down');
    AU.riserStop();
    const at = new Date();
    if (real) save(at, mission);
    runShow({ at, kind: real ? 'real' : 'rehearsal', mission });
  }

  // Saving the real thing. It is kept on this phone first, so no signal can't lose the moment;
  // TT.graduate sends it, and this keeps trying while the page is open (other pages retry on load too).
  let saveTimer = 0;
  function save(at, m) {
    const kind = m === 'gtube' ? 'gtube' : 'grad';
    clearTimeout(saveTimer);
    TT.mark(kind, at).then(() => note(), () => {
      note();
      saveTimer = setTimeout(() => { const g = TT.moment(kind); if (g && !TT.momentSaved(kind)) save(g, m); }, 12000);
    });
  }

  // ---- what the log says, for the words on screen ----
  // m: the ending. For "no more tubes" after a G-tube, the NG numbers stop where the NG tube did.
  function summary(at, m) {
    const gt = nowG(), afterG = m === 'free' && gt && gt < at;
    const ngAt = afterG ? gt : at;
    const s = TT.stats(evs, ngAt);
    const by = k => evs.filter(e => String(e.reason || '').split(',').includes(k)).length;
    const nights = evs.filter(e => { const mm = e.at.getHours() * 60 + e.at.getMinutes(); return mm >= 1320 || mm < 300; }).length;
    return {
      total: s.total, news: s.news, sames: s.sames, nights, pulls: by('pulled'), tapes: by('tape'),
      days: evs.length ? Math.max(1, Math.ceil((ngAt - evs[0].at) / TT.DAY)) : 0,
      longest: s.longestGap ? s.longestGap.ms : 0, stretch: s.longestGap,
      first: evs.length ? evs[0].at : null, last: evs.length ? evs[evs.length - 1].at : null,
      busiest: s.busiestDay && s.busiestDay.n > 1 ? s.busiestDay : null,
      gAt: afterG ? gt : null, gdays: afterG ? Math.max(1, Math.round((at - gt) / TT.DAY)) : 0,
    };
  }
  // The lines that pass while the button is held. Longer lines stay up longer: each gets a share of
  // the hold in proportion to its length, and "until" is the point on the ring where the next one takes over.
  function recap(S) {
    const lines = !S.total ? ['Hold on tight…', 'Keep going…', 'Nearly there…', "Don't let go…", 'Here it comes!'] : [
      'Hold on tight…',
      `${plural(S.total, 'tube')}.`,
      S.nights ? `${S.nights} in the middle of the night.` : `${plural(S.days, 'day')}.`,
      S.gdays ? `Then ${plural(S.gdays, 'day')} with the G-tube.` : S.pulls ? `${plural(S.pulls, 'great escape')}.` : S.sames ? `${plural(S.sames, 're-drop')}.` : 'A great deal of tape.',
      'You showed up for every one.',
      "Don't let go…",
      'Here it comes!',
    ];
    const weight = t => 1.5 + t.split(' ').length;
    const total = lines.reduce((n, t) => n + weight(t), 0);
    let sum = 0;
    return lines.map(text => ({ text, until: (sum += weight(text)) / total }));
  }
  // The credits. Every line is about the three of them: who did what, what the log remembers, and a word to each.
  function creditsHTML(o) {
    const S = o.S, g = o.mission === 'gtube', ng = g || S.gAt ? 'NG tube' : 'tube';       // after a G-tube, the ones they placed were the NG ones
    const sec = (...parts) => `<section>${parts.join('')}</section>`;
    const role = t => `<p class="c-role">${esc(t)}</p>`, name = t => `<p class="c-name">${esc(t)}</p>`, small = t => `<p class="c-note">${esc(t)}</p>`;
    const line = (t, cls = '') => `<p class="c-line ${cls}">${esc(t)}</p>`;
    const num = (n, label) => `<div class="c-num"><b class="gold-text">${esc(String(n))}</b><span>${esc(label)}</span></div>`;
    const when = (d, t) => `<div class="c-when"><b>${esc(d)}</b><span>${esc(t)}</span></div>`;
    const gap = px => `<div style="height:${px}px"></div>`;
    const day = d => d.toLocaleDateString([], { month: 'long', day: 'numeric', year: d.getFullYear() === o.at.getFullYear() ? undefined : 'numeric' });
    const h = [];
    h.push(sec(STAR, `<div class="c-logo"><h2>${esc(KID)}</h2><p class="t2 gold-text">${g ? 'no more NG tube' : 'is tube-free'}</p></div>`, small(TT.longDate(o.at))));
    h.push(sec(role('Starring'), name(KID), small('as herself')));
    h.push(sec(role(`Every ${ng} placed by`), name(P1), name(P2), S.total ? small(S.total === 1 ? 'The one and only.' : `All ${S.total} of them.`) : ''));
    h.push(sec(`<dl class="c-crew">${[['Night shift', both], ['Tape', both], ['Measuring twice', both], ['Holding her', both], ['Holding still', `${KID} (sometimes)`], ['Worrying', both], ['Pretending not to', both]]
      .map(([r, w]) => `<dt>${esc(r)}</dt><dd>${esc(w)}</dd>`).join('')}</dl>`));
    h.push(sec(role('Stunts'), name(KID), small(S.pulls
      ? `${S.pulls === 1 ? 'The one escape was' : `All ${S.pulls} escapes were`} performed by ${KID} herself, without authorization.`
      : `${KID} performed all of her own stunts.`)));
    if (S.total) h.push(sec(role('Quality assurance'), name(KID), small(`Tested ${plural(S.total, ng)}. Approved none.`)));
    h.push(sec(role('Production baby'), name(KID)));
    // the story, in dates the log remembers
    if (S.total) {
      const t = [role('How it went'), gap(14), when(day(S.first), 'The first tube on the record')];
      if (S.busiest) t.push(when(day(S.busiest.day), `${S.busiest.n} in one day`));
      if (S.stretch && S.stretch.ms >= TT.DAY) t.push(when(`${day(S.stretch.from)} to ${day(S.stretch.to)}`, `${TT.dur(S.stretch.ms, { short: true })} without a single drop`));
      if (S.last && +S.last !== +S.first) t.push(when(day(S.last), g || S.gAt ? 'The last NG tube you ever placed' : 'The last tube you ever placed'));
      if (S.gAt) t.push(when(day(S.gAt), 'The NG tube comes out. The G-tube takes over.'));
      t.push(when(day(o.at), g ? 'No more NG tube' : 'No more tubes'));
      h.push(sec(...t));
      const n = [role('By the numbers'), gap(14), num(S.days, S.days === 1 ? 'day' : 'days'), num(S.total, S.total === 1 ? ng : ng + 's')];
      if (S.news) n.push(num(S.news, 'brand-new'));
      if (S.sames) n.push(num(S.sames, S.sames === 1 ? 're-drop' : 're-drops'));
      if (S.pulls) n.push(num(S.pulls, S.pulls === 1 ? 'escape' : 'escapes'));
      if (S.tapes) n.push(num(S.tapes, S.tapes === 1 ? 'tape change' : 'tape changes'));
      if (S.nights) n.push(num(S.nights, 'in the middle of the night'));
      if (S.longest) n.push(num(TT.dur(S.longest, { short: true }), 'longest stretch without a drop'));
      if (S.gdays) n.push(num(S.gdays, S.gdays === 1 ? 'day with the G-tube' : 'days with the G-tube'));
      n.push(num(0, g ? 'NG tubes left to place' : 'left to go'));
      h.push(sec(...n));
    }
    h.push(sec(role('Honors'), gap(6),
      o.before.length ? line(`${plural(o.before.length, 'award')} earned along the way`) : '',
      line(`Final rank: ${o.rank.title}`, 'soft'),
      `<p class="c-big gold-text" style="margin-top:16px">${g ? 'Retired from NG duty, with full honors' : 'Retired with full honors'}</p>`));
    const pic = photo() ? photoTag('c-photo') : '';
    h.push(S.gAt
      ? sec(role('And introducing'), name('Nothing at all'), pic, small(`Not one tube anywhere on ${KID}.`))
      : sec(role('And introducing'), name(`${KID}'s whole face`), pic, small('No tape. No tube. Both cheeks.')));
    if (g) h.push(sec(role('Coming up next'), name('The G-tube'), small(`Same ${KID}. Same two people looking after her. You learned the last one from nothing, and you'll learn this one too.`)));
    h.push(sec(role('Special thanks'), gap(6), line(`Everyone who looked after ${KID}`), line('Tape'), line('Caffeine'), line('Each other')));
    h.push(sec(role('Music'), name(`${KID}'s Theme`), small('Her name in notes, then both of yours.')));
    h.push(g
      ? sec(role(`For ${both}`), gap(10),
        line('You learned to place an NG tube. Most parents never have to.'),
        S.total > 1 ? line(`Then you did it ${S.total} times.`) : '',
        S.nights ? line(`${S.nights === 1 ? 'Once' : S.nights + ' of them'} in the middle of the night.`) : '',
        line("You don't have to do it any more."),
        `<p class="c-big" style="margin-top:20px">You two were good at something very hard.</p>`)
      : sec(role(`For ${both}`), gap(10),
        line(S.total ? `${plural(S.total, 'time')}, you did the hard thing.` : 'You did the hard thing, again and again.'),
        S.nights ? line(`${S.nights === 1 ? 'Once' : S.nights + ' of them'} in the middle of the night.`) : '',
        S.gdays ? line(`Then ${plural(S.gdays, 'day')} of looking after a G-tube.`) : '',
        line(S.gdays ? 'You showed up for all of it.' : 'You showed up for every single one.'), line('That is what love looks like.'),
        `<p class="c-big" style="margin-top:20px">Congratulations, you two.</p>`));
    h.push(g
      ? sec(role(`For ${KID}`), gap(10), line('You put up with a lot, little star.'), line('No more tube in your nose. No more tape on your cheek.'), line('Just your face. All of it.'),
        `<p class="c-big gold-text" style="margin-top:20px">So proud of you, ${esc(KID)}.</p>`)
      : sec(role(`For ${KID}`), gap(10), line('You did it, little star.'), line(S.gAt ? 'No more tubes. Not one.' : 'No more tubes. No more tape.'), line('Just you.'),
        `<p class="c-big gold-text" style="margin-top:20px">Congratulations, ${esc(KID)}.</p>`));
    h.push(g
      ? sec(`<p class="c-big">One button left.</p>`, line("For the day there's no tube at all, whenever that is. It will keep.", 'soft'))
      : sec(`<p class="c-big">Now. Who's hungry?</p>`));
    return h.join('');
  }
  // The news, as one of them would text it.
  function shareText(o) {
    const S = o.S, g = o.mission === 'gtube', bits = [];
    if (S.total) bits.push(plural(S.total, g || S.gAt ? 'NG tube' : 'tube'), plural(S.days, 'day'));
    if (S.pulls) bits.push(plural(S.pulls, 'escape'));
    if (S.nights) bits.push(plural(S.nights, 'late night'));
    const on = o.at.toLocaleDateString([], { month: 'long', day: 'numeric' });
    return (g
      ? [`No more NG tube for ${KID}. 🎉`, `She has a G-tube now, so as of ${on} there's nothing on her face but her face.`, bits.join(' · ') + (bits.length ? '. That chapter is closed.' : '')]
      : [`${KID} is tube-free. 🎉`, `No more tubes, as of ${on}.`, bits.join(' · ') + (S.gdays ? `, then ${plural(S.gdays, 'day')} with the G-tube` : '') + (bits.length ? '. Done.' : '')]
    ).filter(Boolean).join('\n');
  }
  async function share(o, b) {
    const text = shareText(o), label = b.textContent;
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch (err) { if (err && err.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); }
    catch {
      const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); } catch {} t.remove();
    }
    b.textContent = '✓ Copied!'; setTimeout(() => { b.textContent = label; }, 1800);
  }

  // ================================================================ the show
  let run = 0;                 // each show gets a number; a skipped show's timers see theirs is stale and stop
  let current = null;
  const SKIP = { skipped: true };
  const sleep = (ms, id) => new Promise((ok, no) => setTimeout(() => (id === run ? ok() : no(SKIP)), ms / SPEED));
  const SECTIONS = ['sTitle', 'sJack', 'sUlt', 'sCred', 'sEnd', 'sReh'];
  const showOnly = id => { for (const s of SECTIONS) { const el = $(s); el.hidden = s !== id; el.classList.remove('out'); } };
  async function fade(id, runId) { const el = $(id); el.classList.add('out'); await sleep(420, runId); el.hidden = true; el.classList.remove('out'); }
  function flash() { const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }

  // Keep the screen awake through the credits (the phone would otherwise dim after 30 seconds untouched).
  let lock = null;
  async function awake(yes) {
    try {
      if (yes) { if (!lock && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } }
      else if (lock) { const l = lock; lock = null; await l.release(); }
    } catch {}
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && mode === 'show') awake(true); });

  // o: { at, kind, mission } where kind is real (just pressed), rehearsal (nothing saved) or replay (watching it again)
  // Works out what this ending hands over: the trophies and stickers still locked, and the trophy of its own.
  function prepare(o) {
    const g = o.mission === 'gtube', prior = !g && nowG() && nowG() < o.at ? nowG() : null;
    o.S = summary(o.at, o.mission);
    const all = TTA.compute(evs, g ? { gtube: o.at } : prior ? { gtube: prior, free: o.at } : { free: o.at });
    o.before = all.filter(a => (!a.grad || a.was) && !a.ult && !a.chap);     // earned along the way, opened or not
    o.inHand = all.filter(a => !a.grad && !a.ult && !a.chap);                // already in the cabinet before the button
    o.unlocked = prior ? [] : all.filter(a => a.grad);          // after a G-tube ending, everything was already handed over then
    o.rank = all.rank;
    o.trophy = g ? TTA.NGFREE : TTA.ULT;
  }
  async function runShow(o) {
    const id = ++run;
    o.mission = o.mission || 'free';
    current = o; mode = 'show';
    prepare(o);
    awake(true);
    clearInterval(doneTimer);
    document.body.classList.add('showing');
    $('rehTag').hidden = o.kind !== 'rehearsal';
    $('show').hidden = false; showOnly(null); $('skip').hidden = true; $('ffhint').hidden = true; $('done').hidden = true;
    try {
      await boom(id);
      if (o.kind === 'rehearsal') {
        const pick = await rehearsed(id);
        if (!pick) return showConsole();
        o.mission = pick; prepare(o);
      }
      $('skip').hidden = false;
      await title(id, o);
      if (o.unlocked.length) await jackpot(id, o);
      await ultimate(id, o);
      await credits(id, o);
    } catch (e) {
      if (e === SKIP) return;                 // whoever skipped has already moved things on
      console.error(e);                       // anything else: never leave the day on a blank screen
    }
    if (id === run) theEnd(o);
  }
  $('skip').onclick = () => { if (mode !== 'show' || !current) return; run++; AU.music.stop(); AU.music.arm(); theEnd(current); };

  async function boom(id) {
    const fromButton = !stage.hidden, c = fromButton ? center() : { x: FX.w / 2, y: FX.h * 0.42 };
    flash(); AU.play('boom'); buzz([70, 40, 140]);
    FX.warp(0); FX.rays(0); $('wash').style.opacity = 0; stage.style.transform = '';
    FX.burst(c.x, c.y, { n: 150, power: 1.6, multi: true, quiet: true });
    if (fromButton) { FX.ring(c.x, c.y); FX.shards(c.x, c.y); stage.classList.add('gone'); }
    FX.confetti(calm ? 40 : 130); FX.auto(calm ? 0.6 : 2.4); FX.drift(10); FX.shoot(false);
    await sleep(700, id);
    stage.hidden = true; stage.classList.remove('gone', 'holding', 'charged');
  }
  // Rehearsal stops here: everything has been proven to work, and the rest can stay a surprise.
  // Resolves with the ending to watch (free or gtube), or false to keep it a surprise.
  function rehearsed(id) {
    FX.auto(0.4);
    $('rehG').hidden = !!nowG();                         // with the NG tube already gone, only one show is left to see
    showOnly('sReh');
    return new Promise((ok, no) => {
      $('rehFree').onclick = () => (id === run ? ok('free') : no(SKIP));
      $('rehG').onclick = () => (id === run ? ok('gtube') : no(SKIP));
      $('rehBack').onclick = () => (id === run ? ok(false) : no(SKIP));
    });
  }
  async function title(id, o) {
    const say = SAY[o.mission], [a, b, c] = say.title;
    $('titleH').innerHTML = `<span>${esc(a)}</span> <span class="d2">${esc(b)}</span><br><span class="d3">${esc(c)}</span>`;
    $('titleH').classList.toggle('long', c.length > 6);
    $('titleSub').textContent = say.titleSub;
    showOnly('sTitle');
    AU.play('fanfare'); FX.auto(calm ? 0.6 : 2.6);
    await sleep(1500, id);
    FX.cannon();
    await sleep(2400, id);
    await fade('sTitle', id);
  }

  // Every trophy and sticker still locked, one after another onto a wall.
  function gridFor(n, W, H) {
    for (let z = Math.min(58, Math.floor(Math.sqrt(W * H / Math.max(1, n)))); z > 14; z--) {
      const cols = Math.floor((W + 5) / (z + 5));
      if (cols && Math.ceil(n / cols) * (z + 5) - 5 <= H) return { z, cols };
    }
    return { z: 14, cols: Math.max(1, Math.floor((W + 5) / 19)) };
  }
  async function jackpot(id, o) {
    const items = o.unlocked, wall = $('wall'), stamp = $('stamp');
    const have = new Set(o.inHand.map(a => a.id));                           // the counters climb once per trophy, however many of it arrive
    let haveT = TTA.ACH.filter(a => have.has(a.id)).length, haveS = TTA.STICKERS.filter(s => have.has(s.id)).length;
    wall.innerHTML = ''; stamp.classList.remove('hit'); $('jTick').innerHTML = '&nbsp;';
    $('jTn').textContent = '/' + TTA.ACH.length; $('jSn').textContent = '/' + TTA.STICKERS.length;
    $('jT').textContent = haveT; $('jS').textContent = haveS;
    showOnly('sJack');
    FX.auto(calm ? 0.3 : 1);
    const { z, cols } = gridFor(items.length, wall.clientWidth, wall.clientHeight);
    wall.style.gridTemplateColumns = `repeat(${cols}, ${z}px)`; wall.style.setProperty('--z', z + 'px');
    await sleep(500, id);
    const gap = clamp(5400 / Math.max(1, items.length), 45, 220);
    for (let i = 0; i < items.length; i++) {
      const a = items[i], r = TTA.RAR[a.def.rarity], cell = document.createElement('i');
      cell.textContent = a.def.icon;
      cell.className = (a.sticker ? 'stk' : '') + (r.n >= 4 ? ' hot' : '');
      cell.style.setProperty('--c1', r.c1); cell.style.setProperty('--c2', r.c2);
      wall.appendChild(cell);
      if (!have.has(a.id)) { have.add(a.id); if (a.sticker) $('jS').textContent = ++haveS; else $('jT').textContent = ++haveT; }
      $('jTick').textContent = `+ ${a.def.icon} ${TTA.nameOf(a)}`;
      AU.play('coin', i, r.n);
      if (r.n >= 5 && !calm) { const b = cell.getBoundingClientRect(); FX.burst(b.left + z / 2, b.top + z / 2, { n: 26, power: 0.5, color: r.c1, quiet: true }); }
      await sleep(gap, id);
    }
    await sleep(350, id);
    stamp.classList.add('hit'); AU.play('stamp'); buzz([40, 30, 80]); FX.cannon();
    $('jTick').textContent = 'Nothing left to earn.';
    await sleep(2300, id);
    await fade('sJack', id);
  }
  async function ultimate(id, o) {
    $('ultLbl').textContent = SAY[o.mission].trophyLbl;
    $('ultName').textContent = o.trophy.name;
    $('ultMedal').innerHTML = o.mission === 'gtube' ? `<span>${o.trophy.icon}</span>` : STAR;
    $('ultWho').textContent = `Awarded to ${KID}, ${P1} & ${P2}`;
    $('ultWhen').textContent = TT.longDate(o.at);
    showOnly('sUlt');
    AU.play('ultimate'); FX.auto(calm ? 0.4 : 1.2);
    const m = $('ultMedal').getBoundingClientRect(), mx = m.left + m.width / 2, my = m.top + m.height / 2;
    for (let k = 0; k < 3; k++) setTimeout(() => { if (id === run) FX.burst(mx + rand(-90, 90), my + rand(-90, 60), { n: 60, quiet: true }); }, (500 + k * 380) / SPEED);
    // a tap moves on, but not a finger still resting from the hold
    const tap = new Promise(ok => setTimeout(() => $('sUlt').addEventListener('pointerup', ok, { once: true }), 1200 / SPEED));
    await Promise.race([sleep(8000, id), tap]);
    if (id !== run) throw SKIP;
    await fade('sUlt', id);
  }
  // The credits roll at the pace that lands the last line as the music reaches its last chord.
  function credits(id, o) {
    const roll = $('roll'), pane = $('sCred');
    roll.innerHTML = creditsHTML(o);
    showOnly('sCred'); $('ffhint').hidden = false;
    FX.auto(calm ? 0 : 0.3); FX.hearts(calm ? 0 : 0.45); FX.drift(16); FX.shoot(true);
    AU.music.start();
    const H = pane.clientHeight, tall = roll.offsetHeight, pps = (tall + H) / (Math.max(30, AU.music.lead() - 0.8) / SPEED);
    let y = H, last = performance.now(), fast = false;
    const down = () => { fast = true; }, up = () => { fast = false; };
    pane.addEventListener('pointerdown', down); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    const tidy = () => { pane.removeEventListener('pointerdown', down); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); $('ffhint').hidden = true; };
    return new Promise((ok, no) => {
      (function step(now) {
        if (id !== run) { tidy(); return no(SKIP); }
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        y -= pps * dt * (fast ? 7 : 1);
        roll.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
        if (y <= -tall) { tidy(); return ok(); }
        requestAnimationFrame(step);
      })(last);
    });
  }
  function note(text) {
    const n = $('endNote');
    if (text === undefined) text = mode === 'end' && current && current.kind === 'real' && !TT.momentSaved(current.mission === 'gtube' ? 'gtube' : 'grad') ? 'Saved on this phone. It will reach your other phone once this one is back online.' : '';
    n.textContent = text; n.hidden = !text;
  }
  function theEnd(o) {
    mode = 'end';
    awake(false);
    $('endL2').textContent = SAY[o.mission].end[0]; $('endL3').textContent = SAY[o.mission].end[1];
    showOnly('sEnd'); $('skip').hidden = true; $('ffhint').hidden = true;
    AU.music.finish();
    FX.hearts(0); FX.shoot(true); FX.drift(8); FX.cannon(); FX.auto(calm ? 0.5 : 3);
    setTimeout(() => { if (mode === 'end') FX.auto(calm ? 0 : 0.3); }, 4500);
    const b = $('endBtns');
    // The buttons fade in after the last line; until then a stray tap shouldn't land on one.
    b.style.pointerEvents = 'none';
    setTimeout(() => { b.style.pointerEvents = ''; }, 3600);
    if (o.kind === 'rehearsal') {
      b.className = 'btns';
      b.innerHTML = '<button class="go" data-do="console" type="button">Back to the button</button>';
      note('That was the rehearsal. Nothing was saved, and the real button is still sealed.');
    } else {
      b.className = 'btns two';
      b.innerHTML = '<button class="go" data-do="share" type="button">📤 Share the news</button><button class="alt" data-do="keep" type="button">🖼 Keepsake</button>'
        + '<a class="alt" href="../trophies/">🏆 Cabinet</a><button class="alt" data-do="again" type="button">↺ Again</button><button class="alt" data-do="close" type="button">Done</button>';
      note();
    }
  }
  $('endBtns').addEventListener('click', e => {
    const d = e.target.closest('[data-do]');
    if (!d || !current) return;
    const k = d.dataset.do;
    if (k === 'share') share(current, d);
    else if (k === 'keep') keepsake(current, d);
    else if (k === 'again') { AU.wake(); runShow({ at: current.at, kind: 'replay', mission: current.mission }); }
    else if (k === 'close') showDone();
    else if (k === 'console') showConsole();
  });

  // ================================================================ before and after
  let doneTimer = 0;
  function quietSky() { FX.auto(0); FX.hearts(0); FX.warp(0); FX.rays(0); }
  // the page once it has been done: the counter, and a way to watch it again.
  // After the G-tube ending it also points at the button that is left.
  function showDone() {
    const m = standing();
    if (!m) return showConsole();
    const g = m === 'free' ? nowFree() : nowG(), say = SAY[m];
    mode = 'done';
    document.body.classList.remove('showing');
    $('show').hidden = true; stage.hidden = true; $('done').hidden = false; $('rehTag').hidden = true;
    quietSky(); FX.shoot(true); FX.drift(6);
    $('doneMedal').innerHTML = photo() ? photoTag('') : m === 'gtube' ? `<span>${TTA.NGFREE.icon}</span>` : STAR;
    $('doneKicker').textContent = `✦ For ${KID}, ${P1} & ${P2} ✦`; $('doneH1').innerHTML = say.h1; $('doneLbl').textContent = say.lbl;
    $('again').textContent = say.again; $('toFinal').hidden = m !== 'gtube';
    const paintFree = () => { $('free').innerHTML = TT.tickHTML(Date.now() - g); };
    paintFree(); clearInterval(doneTimer); doneTimer = setInterval(paintFree, 1000);
    const priorG = m === 'free' && nowG() && nowG() < g;
    $('since').textContent = `since ${TT.longDate(g)}, ${TT.time(g)}` + (m === 'gtube' ? ' · on to the G-tube' : priorG ? ` · the NG tube went ${TT.shortDate(nowG())}` : '')
      + (TT.momentSaved(m === 'gtube' ? 'gtube' : 'grad') ? '' : ' · saved on this phone, waiting to sync');
  }
  // the sealed button
  function showConsole() {
    clearInterval(doneTimer);
    run++;
    document.body.classList.remove('showing');
    $('show').hidden = true; $('done').hidden = true; $('rehTag').hidden = true;
    stage.hidden = false; stage.classList.remove('gone', 'holding', 'charged'); stage.style.transform = '';
    p = 0; holding = false; fingers.clear(); lineIx = -1; real = false;
    setRing(0); btn.style.filter = ''; lastGlow = 0; btn.classList.remove('down'); $('wash').style.opacity = 0; say('');
    setAng(0); glass.classList.remove('open', 'dragging');
    quietSky(); FX.settle(); FX.shoot(false); FX.drift(5);
    // with the NG tube already gone, this is the last button: only "no more tubes at all" is left
    $('opSub').textContent = nowG() ? `The NG tube is done. This one is for the day there's no tube at all.` : `For the day ${KID} is done with tubes, or done with the NG tube.`;
    $('goRealSub').textContent = nowG() ? `${KID} is done with tubes for good` : 'You choose which day next';
    $('toDone').hidden = !nowG();
    setMode('locked');
    place();
  }
  const doneOf = () => { const m = standing(); return m ? { at: m === 'free' ? nowFree() : nowG(), mission: m } : null; };
  $('watch').onclick = () => { const d = doneOf(); if (!d) return showConsole(); AU.wake(); runShow({ ...d, kind: 'replay' }); };
  $('shareDone').onclick = e => { const d = doneOf(); if (d) share({ ...d, S: summary(d.at, d.mission) }, e.currentTarget); };
  $('keepDone').onclick = e => { const d = doneOf(); if (d) { prepare(d); keepsake(d, e.currentTarget); } };
  $('toFinal').onclick = () => showConsole();
  $('toDone').onclick = () => showDone();

  // ---- the keepsake: one picture to save or send, drawn here so it needs no signal ----
  async function keepsake(o, btn) {
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = 'Drawing…';
    try {
      try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]); } catch {}
      const W = 1080, H = 1350, cv = document.createElement('canvas'), x = cv.getContext('2d'), S = o.S, g = o.mission === 'gtube';
      cv.width = W; cv.height = H;
      const bg = x.createRadialGradient(W / 2, 0, 0, W / 2, 0, H * 1.1);
      bg.addColorStop(0, '#3a2a78'); bg.addColorStop(0.5, '#1c1340'); bg.addColorStop(1, '#0d0820');
      x.fillStyle = bg; x.fillRect(0, 0, W, H);
      // the same sky every time for the same day
      let seed = Math.floor(o.at.getTime() / 864e5) | 0;
      const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
      for (let i = 0; i < 170; i++) { const r = 0.8 + rnd() * 2.6; x.globalAlpha = 0.25 + rnd() * 0.75; x.fillStyle = ['#ffffff', '#ffffff', '#ffe08a', '#cdbbff'][Math.floor(rnd() * 4)]; x.fillRect(rnd() * W, rnd() * H, r, r); }
      x.globalAlpha = 1; x.textAlign = 'center';
      const font = (w, px, fam = 'Fredoka') => { x.font = `${w} ${px}px "${fam}", "Nunito", system-ui, sans-serif`; };
      const fit = (text, w, px, max) => { font(w, px); while (x.measureText(text).width > max && px > 20) { px -= 4; font(w, px); } return px; };
      const gold = (y0, y1) => { const gr = x.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, '#ffe08a'); gr.addColorStop(1, '#ff9dbb'); return gr; };
      // the star
      const star = (cx, cy, R) => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * 0.46 : R; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); };
      const glow = x.createRadialGradient(W / 2, 250, 0, W / 2, 250, 260);
      glow.addColorStop(0, 'rgba(255, 209, 102, .55)'); glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
      x.fillStyle = glow; x.fillRect(0, 0, W, 520);
      let face = null;
      if (photo()) { try { face = new Image(); face.src = photo(); await face.decode(); } catch { face = null; } }
      if (face) {
        x.save(); x.beginPath(); x.arc(W / 2, 236, 168, 0, Math.PI * 2); x.closePath(); x.clip(); x.drawImage(face, W / 2 - 168, 236 - 168, 336, 336); x.restore();
        x.beginPath(); x.arc(W / 2, 236, 172, 0, Math.PI * 2); x.lineWidth = 10; x.strokeStyle = '#ffd166'; x.stroke();
        x.beginPath(); x.arc(W / 2, 236, 184, 0, Math.PI * 2); x.lineWidth = 3; x.strokeStyle = 'rgba(255, 255, 255, .6)'; x.stroke();
      } else { x.lineJoin = 'round'; star(W / 2, 250, 120); x.lineWidth = 26; x.strokeStyle = '#ffd166'; x.stroke(); x.fillStyle = '#ffd166'; x.fill(); }
      // the words
      x.fillStyle = '#ffd166'; font(800, 34, 'Nunito');
      x.fillText(`✦  ${TT.longDate(o.at).toUpperCase()}  ✦`, W / 2, 470);
      const l1 = g ? 'NO MORE' : `${KID.toUpperCase()} IS`, l2 = g ? 'NG TUBE' : 'TUBE-FREE';
      x.fillStyle = '#fbeef6'; fit(l1, 700, 110, W - 160); x.fillText(l1, W / 2, 620);
      x.fillStyle = gold(650, 800); const p2 = fit(l2, 700, 176, W - 120); x.fillText(l2, W / 2, 640 + p2 * 0.92);
      x.fillStyle = '#e9defa'; font(600, 44);
      x.fillText(g ? `${KID}'s whole face, all day, every day.` : (S.gAt ? 'Not one tube, anywhere.' : 'No tubes. No tape. Just her.'), W / 2, 900);
      // three numbers from the log
      const cells = [[S.total, S.total === 1 ? (g || S.gAt ? 'NG tube' : 'tube') : (g || S.gAt ? 'NG tubes' : 'tubes')], [S.days, S.days === 1 ? 'day' : 'days'],
        S.nights ? [S.nights, S.nights === 1 ? 'late night' : 'late nights'] : S.pulls ? [S.pulls, S.pulls === 1 ? 'escape' : 'escapes'] : null].filter(c => c && c[0]);
      cells.forEach(([n, label], i) => {
        const cx = W / 2 + (i - (cells.length - 1) / 2) * 300;
        x.fillStyle = gold(960, 1060); font(700, 104); x.fillText(String(n), cx, 1060);
        x.fillStyle = '#cdbbe6'; font(700, 34, 'Nunito'); x.fillText(label, cx, 1108);
      });
      x.fillStyle = '#fbeef6'; const who = S.total ? `Every one placed by ${P1} & ${P2}.` : `${KID}, ${P1} & ${P2}`; fit(who, 600, 46, W - 140); x.fillText(who, W / 2, 1230);
      const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
      const file = new File([blob], g ? `${KID}-no-more-NG-tube.png` : `${KID}-tube-free.png`, { type: 'image/png' });
      btn.disabled = false; btn.textContent = label;
      showKeepsake(URL.createObjectURL(blob), file);
    } catch (e) { btn.disabled = false; btn.textContent = label; TT.toast("Couldn't draw it on this phone", { err: true }); }
  }
  function showKeepsake(url, file) {
    const el = document.createElement('div'); el.className = 'keep';
    el.innerHTML = `<img alt="Keepsake picture" src="${url}"><div class="btns"><button class="go" type="button" data-k="send">📤 Save or send</button><button class="alt" type="button" data-k="x">Close</button></div><p>Or press and hold the picture to save it.</p>`;
    el.addEventListener('click', async e => {
      const k = e.target.closest('[data-k]');
      if (!k) return;
      if (k.dataset.k === 'x') { el.remove(); URL.revokeObjectURL(url); return; }
      try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; } } catch (err) { if (err && err.name === 'AbortError') return; }
      const a = document.createElement('a'); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    });
    document.body.appendChild(el);
  }

  // "Need a tube again?" takes back the most recent ending, and nothing else.
  const sheet = $('againSheet'), sheetBg = $('againBg');
  function openAgain() {
    const m = standing();
    if (!m) return;
    const backToG = m === 'free' && nowG();
    $('againTitle').textContent = SAY[m].again;
    $('againBody').textContent = backToG
      ? `This takes back "no more tubes" and returns to the G-tube chapter. The NG log stays closed, and the last button goes back under the glass for next time.`
      : `This goes back to logging ${m === 'gtube' ? 'NG tubes' : 'tubes'}. Nothing is lost: the whole log stays, and so does every trophy you earned along the way. What the button handed over goes back under the glass, and the button will be right here for next time.`;
    $('againYes').textContent = backToG ? 'Back to the G-tube chapter' : 'Go back to logging';
    sheet.classList.add('open'); sheetBg.classList.add('open'); sheet.setAttribute('aria-hidden', 'false');
  }
  const closeAgain = () => { sheet.classList.remove('open'); sheetBg.classList.remove('open'); sheet.setAttribute('aria-hidden', 'true'); };
  $('again').onclick = openAgain;
  $('againNo').onclick = sheetBg.onclick = closeAgain;
  $('againYes').onclick = async () => {
    const b = $('againYes'), label = b.textContent, m = standing();
    b.disabled = true; b.textContent = 'One moment…';
    try {
      await TT.unmark(m === 'free' ? 'grad' : 'gtube');
      if (standing()) { b.disabled = false; closeAgain(); showDone(); } else location.href = '../';
    } catch (e) { b.disabled = false; b.textContent = label; TT.toast("Couldn't change it: " + e.message, { err: true }); }
  };

  // the photo sheet
  const pSheet = $('photoSheet'), pBg = $('photoBg');
  const openPhoto = () => { paintPhoto(); pSheet.classList.add('open'); pBg.classList.add('open'); pSheet.setAttribute('aria-hidden', 'false'); };
  const closePhoto = () => { pSheet.classList.remove('open'); pBg.classList.remove('open'); pSheet.setAttribute('aria-hidden', 'true'); };
  $('photoBtn').onclick = $('photoLink').onclick = openPhoto;
  $('photoClose').onclick = pBg.onclick = closePhoto;
  $('photoFile').onchange = e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) usePhoto(f); };
  $('photoDel').onclick = () => { TT.store.del('tt.photo'); paintPhoto(); };

  // sound buttons
  $('snd').onclick = () => {
    const v = !AU.isOn();
    AU.setOn(v);
    $('snd').textContent = v ? '🔊' : '🔇'; $('snd').setAttribute('aria-label', v ? 'Sound is on' : 'Sound is off');
    if (v) { AU.wake(); AU.play('tap'); }
  };
  $('sndCheck').onclick = () => {
    AU.wake();
    if (!AU.isOn()) $('snd').click();
    AU.play('chime');
    TT.toast('Hear the chime? If not, turn the volume up.', { ms: 4200 });
  };

  // Keep the phone from scrolling, zooming or popping up menus under a finger that is busy holding.
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('touchmove', e => { if (!e.target.closest('input, textarea')) e.preventDefault(); }, { passive: false });
  for (const el of [glass, btn]) {
    el.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  // iPhones pause sound when the app is left; any touch after coming back wakes it.
  document.addEventListener('touchend', () => { if (AU.ok()) AU.wake(); }, { passive: true });

  // ---- go ----
  paintPhoto();
  FX.size(); FX.start();
  window.addEventListener('resize', () => { FX.size(); place(); });
  // After the G-tube ending the page opens on its counter; #final goes straight to the button that is left.
  if (standing() === 'free' || (standing() === 'gtube' && location.hash !== '#final')) showDone(); else showConsole();
  if (location.hash === '#again' && standing()) openAgain();
  TT.events().then(e => {
    evs = e;
    const m = standing(), beforeG = $('toDone').hidden;          // the button was showing as if the NG tube were still in
    if (mode === 'done') { if (m) showDone(); else showConsole(); }
    else if (mode === 'locked') {
      if (m === 'free' || (m === 'gtube' && beforeG && location.hash !== '#final')) showDone();     // the other phone already pressed it
      else showConsole();
    }
  }).catch(() => {});

  window.ttFinale = { AU, FX, runShow, keepsake, prepare, state: () => ({ mode, real, mission, p, ang, holding, fingers: fingers.size, run }) };
})();
