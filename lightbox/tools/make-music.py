#!/usr/bin/env python3
"""Writes the game's background music: lightbox/music.m4a. Run: python3 lightbox/tools/make-music.py
Needs numpy, and either ffmpeg or (on a Mac) the built-in afconvert.

An original 64-bar loop in D minor at 85 bpm, three minutes long. The feel is laid-back, reggae-tinged hip-hop:
a deep round bass, chords chopped short on the offbeats, a plucked-string lead with a soft echo, a breathy whistle
line that joins later, and quiet drums (kick, a rim click on 2 and 4, lightly swung hats). The mix is kept dark and
mellow, with no bright highs, so it sits behind a puzzle. Nothing in it is taken from another piece of music.

Eight sections of eight bars: an intro with no drums (which is also the breather each time the loop comes round),
the main tune, the tune again with more around it, a lift, the tune with the whistle, a breakdown, the lift again,
and a last pass that winds down into the intro.

Durations are in sixteenths, so a bar is 16.
"""
import os, shutil, subprocess, sys, tempfile, wave
import numpy as np

SR, BPM = 44100, 85
BEAT = 60 / BPM
UNIT = BEAT / 4
BAR = 16
SWING = 0.16   # how late every second sixteenth falls, as a share of a sixteenth

NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def midi(name):
    step, rest = NOTE[name[0]], name[1:]
    while rest[0] in '#b': step += 1 if rest[0] == '#' else -1; rest = rest[1:]
    return 12 * (int(rest) + 1) + step
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def when(u): return ((u // 2) * 2 + (u % 2) * (1 + SWING)) * UNIT   # the time of a sixteenth, with the swing

CHORD = {'Dm9': 'D F A C E', 'Bbmaj7': 'Bb D F A', 'Gm7': 'G Bb D F', 'A7': 'A C# E G', 'C7': 'C E G Bb', 'Fmaj7': 'F A C E', 'C': 'C E G', 'Dm': 'D F A'}
ROOT = {'Dm9': 'D2', 'Bbmaj7': 'Bb1', 'Gm7': 'G1', 'A7': 'A1', 'C7': 'C2', 'Fmaj7': 'F2', 'C': 'C2', 'Dm': 'D2'}
Ac = ['Dm9', 'Bbmaj7', 'Gm7', 'A7'] * 2
Bc = ['Gm7', 'C7', 'Fmaj7', 'Bbmaj7', 'Gm7', 'A7', 'Dm9', 'A7']
Cc = ['Bbmaj7', 'C', 'Dm9', 'Dm9', 'Bbmaj7', 'C', 'A7', 'A7']

def tune(text): return [(w.split(':')[0], int(w.split(':')[1])) for w in text.replace('|', ' ').split()]
RIFF1 = tune('r:2 A4:2 D5:2 F5:3 E5:3 D5:2 r:2 | r:2 F5:2 D5:2 Bb4:4 r:2 A4:2 Bb4:2 | D5:3 Bb4:3 G4:4 r:2 Bb4:2 D5:2 | E5:3 C#5:3 A4:6 r:4 | '
             'r:2 A4:2 D5:2 F5:3 A5:3 G5:2 F5:2 | r:2 F5:2 G5:2 F5:3 D5:3 r:4 | Bb4:2 D5:2 G5:4 F5:2 D5:2 Bb4:4 | A4:3 C#5:3 E5:4 r:6')
RIFF2 = tune('G5:3 F5:3 D5:2 r:2 Bb4:2 D5:2 F5:2 | E5:4 r:2 C5:2 E5:2 G5:3 E5:3 | A5:3 G5:3 F5:2 r:2 C5:2 F5:2 A5:2 | F5:4 D5:4 r:8 | '
             'G5:3 F5:3 D5:2 r:2 Bb4:2 D5:2 G5:2 | A5:4 G5:2 E5:2 C#5:4 r:4 | D5:6 r:2 F5:2 E5:2 D5:4 | C#5:3 E5:3 A4:6 r:4')
SPARSE = tune('r:4 D5:4 F5:4 A5:4 | G5:6 E5:6 r:4 | F5:8 D5:8 | r:16 | r:4 D5:4 F5:4 Bb5:4 | G5:6 E5:6 C5:4 | A4:8 C#5:8 | E5:8 r:8')
LAST = tune('r:2 A4:2 D5:2 F5:3 E5:3 D5:2 r:2 | r:2 F5:2 D5:2 Bb4:4 r:6 | D5:3 Bb4:3 G4:4 r:6 | E5:3 C#5:3 A4:6 r:4 | '
            'r:2 A4:2 D5:2 F5:6 r:4 | r:2 F5:2 D5:2 Bb4:6 r:4 | D5:4 Bb4:4 G4:8 | A4:8 r:8')
WHISTLE1 = tune('A5:12 r:4 | F5:12 r:4 | G5:8 Bb5:8 | A5:12 r:4 | A5:8 C6:8 | D6:12 r:4 | Bb5:8 G5:8 | E5:12 r:4')
WHISTLE2 = tune('Bb5:12 r:4 | G5:8 E5:8 | C6:12 r:4 | A5:12 r:4 | D6:8 Bb5:8 | A5:12 r:4 | F5:12 r:4 | E5:12 r:4')
for m in (RIFF1, RIFF2, SPARSE, LAST, WHISTLE1, WHISTLE2): assert sum(d for _, d in m) == 8 * BAR

# Each section: chords, plucked tune, whistle line, and how loud to play the tune, whistle, picked chords, offbeat
# chords, bass and drums. `fill` puts a little run of hats at the end of the section.
def section(chords, lead=None, whistle=None, lead_lv=1.0, whistle_lv=1.0, pick=0.0, chop=1.0, bass=1.0, drums=1.0, fill=True, bass_from=0):
    return dict(chords=chords, lead=lead, whistle=whistle, lead_lv=lead_lv, whistle_lv=whistle_lv, pick=pick, chop=chop, bass=bass, drums=drums, fill=fill, bass_from=bass_from)
SECTIONS = [
    section(Ac, pick=1.0, chop=0.0, drums=0.0, fill=False, bass_from=4),
    section(Ac, RIFF1, pick=0.35),
    section(Ac, RIFF1, pick=0.6),
    section(Bc, RIFF2, pick=0.35),
    section(Ac, RIFF1, WHISTLE1, lead_lv=0.9, pick=0.5),
    section(Cc, SPARSE, pick=1.0, chop=0.5, bass=0.8, drums=0.45, fill=False),
    section(Bc, RIFF2, WHISTLE2, lead_lv=0.9, pick=0.5),
    section(Ac, LAST, pick=0.7, chop=0.8, drums=0.8, fill=False),
]
BARS = 8 * len(SECTIONS)
LEN = int(round(BARS * BAR * UNIT * SR))
TAIL = int(4 * SR)
mix = np.zeros((2, LEN + TAIL))
rng = np.random.default_rng(11)

def put(sig, at, level=1.0, pan=0.0):
    i = int(round(at * SR)); sig = sig[: mix.shape[1] - i]
    mix[0, i:i + len(sig)] += sig * level * min(1, 1 - pan)
    mix[1, i:i + len(sig)] += sig * level * min(1, 1 + pan)

def fade(n, attack, release):
    e = np.ones(n); a, r = min(int(attack * SR), n // 2), min(int(release * SR), n // 2)
    if a: e[:a] = np.linspace(0, 1, a, endpoint=False)
    if r: e[n - r:] *= np.linspace(1, 0, r)
    return e

def pluck(freq, dur, bright=1.0, damp=1.0):
    """A plucked string: every overtone starts together, and the higher ones die away sooner."""
    n = int(dur * SR); t = np.arange(n) / SR; out = np.zeros(n)
    for k in range(1, 15):
        f = freq * k * (1 + 0.00012 * k * k)
        if f > 6000: break
        out += np.sin(2 * np.pi * f * t + 0.7 * k) * (bright / k ** 1.25) * np.exp(-t * damp * (1.6 + 0.55 * k * k ** 0.5)) * (1 if k % 4 else 0.5)
    return out * fade(n, 0.003, 0.03)

def whistle(freq, dur):
    """A breathy, slightly wavering note, close to a sine."""
    n = int(dur * SR); t = np.arange(n) / SR
    wob = 0.004 * np.sin(2 * np.pi * 5.1 * t) * np.clip((t - 0.25) / 0.4, 0, 1)
    ph = 2 * np.pi * freq * np.cumsum(1 + wob) / SR
    air = np.convolve(rng.standard_normal(n), np.ones(24) / 24, 'same') * 0.05
    return (np.sin(ph) + 0.12 * np.sin(2 * ph) + 0.04 * np.sin(3 * ph)) * (1 + air * 4) * fade(n, 0.09, 0.22)

def sub(freq, dur, slide_from=None):
    """The bass: mostly the bottom note, with enough overtones that a phone speaker, which cannot play it, still gives the pitch."""
    n = int(dur * SR); t = np.arange(n) / SR; f = np.full(n, float(freq))
    if slide_from: g = int(0.07 * SR); f[:g] = np.linspace(slide_from, freq, min(g, n))[: min(g, n)]
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = 0.75 * np.sin(ph) + 0.7 * np.sin(2 * ph) * np.exp(-t / 0.9) + 0.42 * np.sin(3 * ph) * np.exp(-t / 0.5) + 0.2 * np.sin(4 * ph) * np.exp(-t / 0.3) + 0.09 * np.sin(5 * ph) * np.exp(-t / 0.2)
    return body * np.exp(-t / 1.4) * fade(n, 0.006, 0.06)

def noise(dur, lo, hi):
    n = int(dur * SR); spec = np.fft.rfft(rng.standard_normal(n)); f = np.fft.rfftfreq(n, 1 / SR)
    spec *= (1 / (1 + (lo / np.maximum(f, 1)) ** 4)) * (1 / (1 + (f / hi) ** 4))
    out = np.fft.irfft(spec, n); return out / np.abs(out).max()

tk = np.arange(int(0.32 * SR)) / SR
KICK = np.sin(2 * np.pi * (46 * tk + (120 - 46) * 0.04 * (1 - np.exp(-tk / 0.04)))) * np.exp(-tk / 0.11) * fade(len(tk), 0.002, 0.05)
tr = np.arange(int(0.12 * SR)) / SR
RIM = (np.sin(2 * np.pi * 410 * tr) * 0.6 + np.sin(2 * np.pi * 820 * tr) * 0.3) * np.exp(-tr / 0.018) + noise(0.12, 1200, 5000) * np.exp(-tr / 0.03) * 0.5
HAT = noise(0.06, 4200, 7500) * np.exp(-np.arange(int(0.06 * SR)) / (0.012 * SR))
OPEN = noise(0.3, 3800, 7000) * np.exp(-np.arange(int(0.3 * SR)) / (0.09 * SR))
SHAKE = noise(0.09, 2600, 6000) * np.sin(np.pi * np.arange(int(0.09 * SR)) / int(0.09 * SR)) ** 2

def chord_notes(name, octave=3):
    """A chord's notes, stacked upward from its root."""
    out, last = [], -1
    for n in CHORD[name].split():
        m = midi(n + str(octave))
        while m <= last: m += 12
        out.append(m); last = m
    return out

for s, S in enumerate(SECTIONS):
    t0 = s * 8 * BAR * UNIT; chords = S['chords']
    # The plucked tune, with two quiet echoes a dotted eighth apart on either side.
    if S['lead']:
        u = 0
        for name, d in S['lead']:
            if name != 'r':
                sig = pluck(hz(midi(name)), max(d * UNIT * 1.6, 0.5)); at = t0 + when(u)
                put(sig, at, 0.2 * S['lead_lv'], -0.1)
                put(sig, at + 3 * UNIT, 0.06 * S['lead_lv'], 0.5); put(sig, at + 6 * UNIT, 0.025 * S['lead_lv'], -0.55)
            u += d
    if S['whistle']:
        u = 0
        for name, d in S['whistle']:
            if name != 'r': put(whistle(hz(midi(name)), d * UNIT), t0 + when(u), 0.05 * S['whistle_lv'], 0.22)
            u += d
    for bar in range(8):
        name = chords[bar]; notes = chord_notes(name); b0 = bar * BAR
        nxt = (chords if bar < 7 else SECTIONS[(s + 1) % len(SECTIONS)]['chords'])[(bar + 1) % 8]
        # A held pad under everything: the chord in soft, slightly detuned sines.
        hold = BAR * UNIT; n = int((hold + 0.6) * SR)
        for k, m in enumerate(notes[:4]):
            for det, pan in ((0.997, -0.5), (1.003, 0.5)):
                t = np.arange(n) / SR
                put((np.sin(2 * np.pi * hz(m + 12) * det * t) + 0.18 * np.sin(4 * np.pi * hz(m + 12) * det * t)) * fade(n, 0.5, 0.9), t0 + when(b0), 0.007, pan * (0.4 + 0.2 * k))
        # Picked chord: its notes one at a time in eighths, up and back, on a quieter string.
        if S['pick']:
            order = [0, 2, 1, 3, 2, 3, 1, 2] if bar % 2 == 0 else [0, 1, 2, 3, 2, 1, 3, 2]
            for j, k in enumerate(order):
                m = notes[k % len(notes)] + 12
                put(pluck(hz(m), 0.9, bright=0.7, damp=1.5), t0 + when(b0 + j * 2), 0.06 * S['pick'] * (1.0 if j % 2 == 0 else 0.8), 0.32 if j % 2 else -0.36)
        # The chord chopped short on every offbeat.
        if S['chop']:
            for j, u in enumerate((2, 6, 10, 14)):
                for k, m in enumerate(notes[1:5]):
                    put(pluck(hz(m + 12), 0.16, bright=0.9, damp=5.0) * fade(int(0.16 * SR), 0.004, 0.06), t0 + when(b0 + u), 0.04 * S['chop'] * (1.0 if j % 2 else 0.85), 0.34 - 0.1 * k)
        # Bass: the root, a push before the third beat, a higher note, and a lean into the next bar. Every other bar it sits back.
        if S['bass'] and bar >= S['bass_from']:
            root = midi(ROOT[name]); fifth = root + 7; lean = midi(ROOT[nxt]) + (2 if (bar + s) % 2 else -2)
            line = [(0, 5, root), (6, 2, root), (8, 4, root + 12 if bar % 4 == 2 else fifth), (14, 2, lean)] if bar % 2 == 0 else [(0, 6, root), (7, 3, root), (11, 3, fifth)]
            prev = None
            for u, d, m in line:
                put(sub(hz(m), d * UNIT * 0.96, slide_from=hz(prev) if prev and abs(prev - m) <= 7 and u in (8, 11) else None), t0 + when(b0 + u), 0.17 * S['bass'])
                prev = m
        # Drums: kick on one and pushing into three, a rim click on two and four, hats in eighths, a shaker between.
        lv = S['drums']
        if lv:
            for u in (0, 7, 10) if bar % 2 == 0 else (0, 10): put(KICK, t0 + when(b0 + u), 0.2 * lv * (1.0 if u == 0 else 0.8))
            for u in (4, 12): put(RIM, t0 + when(b0 + u), 0.075 * lv, 0.12)
            for u in range(0, 16, 2): put(HAT, t0 + when(b0 + u), 0.03 * lv * (0.7 if u % 4 == 0 else 1.0), -0.3)
            for u in (3, 7, 11, 15): put(SHAKE, t0 + when(b0 + u) - 0.02, 0.018 * lv, 0.4)
            if bar % 4 == 3: put(OPEN, t0 + when(b0 + 14), 0.024 * lv, -0.3)
            if S['fill'] and bar == 7:
                for j, u in enumerate((12, 13, 14, 15)): put(HAT, t0 + when(b0 + u), 0.022 * lv * (0.6 + 0.15 * j), -0.3 + 0.2 * j)

# A little room: each side convolved with a short burst of fading noise.
def room(x, seed):
    n = int(1.6 * SR); r = np.random.default_rng(seed).standard_normal(n) * np.exp(-np.arange(n) / (0.36 * SR)); r[: int(0.015 * SR)] = 0
    size = 1 << int(np.ceil(np.log2(len(x) + n)))
    return np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(r, size), size)[: len(x)] / np.sqrt((r ** 2).sum())
wet = np.stack([room(mix[0], 1), room(mix[1], 2)])
mix = mix + 0.2 * wet

# Fold the ringing end back onto the start so the loop has no seam, then roll off the highs and lows.
mix[:, :TAIL] += mix[:, LEN:LEN + TAIL]; mix = mix[:, :LEN]
f = np.fft.rfftfreq(LEN, 1 / SR)
shape = (1 / np.sqrt(1 + (f / 6500) ** 4)) * (1 / np.sqrt(1 + (44 / np.maximum(f, 1)) ** 4))
mix = np.fft.irfft(np.fft.rfft(mix, axis=1) * shape, LEN, axis=1)
mix = np.tanh(mix / np.abs(mix).max() * 1.7) * 0.7

here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, '..', 'music.m4a')
pcm = (np.clip(mix.T, -1, 1) * 32767).astype('<i2').tobytes()
if shutil.which('ffmpeg'):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'aac', '-b:a', '104k', '-movflags', '+faststart', out], input=pcm, check=True)
else:
    with tempfile.TemporaryDirectory() as tmp:
        raw = os.path.join(tmp, 'music.wav')
        with wave.open(raw, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm)
        subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', '104000', '-q', '127', raw, out], check=True)
if len(sys.argv) > 1:   # a plain copy as a .wav, for listening to or checking the loop
    with wave.open(sys.argv[1], 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm)
print(f'{BARS} bars, {LEN / SR:.1f}s, {os.path.getsize(out) // 1024} KB')
