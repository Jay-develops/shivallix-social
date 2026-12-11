"""Original background music and sound effects, made from scratch with numpy (no samples, no licences needed).

music(dur, key, bpm, seed) -> stereo float32 at 48 kHz: a bright, bouncy toy-pop loop
(marimba arpeggios, plucked bass, soft kick, clap and shaker) with a short intro and a clean ending.
sfx(name) -> mono float32 at 48 kHz.
"""
import numpy as np

SR = 48000


def _env(n, a=0.005, d=0.25, sr=SR):
    t = np.arange(n) / sr
    e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)
    return e


def _note(freq, dur, kind="marimba", vel=1.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    if kind == "marimba":
        x = np.sin(2 * np.pi * freq * t) + 0.25 * np.sin(2 * np.pi * freq * 4 * t) * np.exp(-t / 0.03)
        x *= _env(n, 0.002, 0.22)
    elif kind == "bell":
        x = (np.sin(2 * np.pi * freq * t) + 0.4 * np.sin(2 * np.pi * freq * 2.01 * t) +
             0.2 * np.sin(2 * np.pi * freq * 3.98 * t)) * _env(n, 0.002, 0.5)
    elif kind == "bass":
        x = np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * freq * 2 * t)
        x = np.tanh(1.6 * x) * _env(n, 0.004, 0.28)
    elif kind == "pad":
        x = sum(np.sin(2 * np.pi * freq * d * t + p) for d, p in ((1, 0), (1.004, 1.0), (0.996, 2.0))) / 3
        att = np.minimum(1, t / 0.15)
        rel = np.minimum(1, (dur - t) / 0.2).clip(0, 1)
        x *= att * rel
    else:
        x = np.sin(2 * np.pi * freq * t) * _env(n)
    return (x * vel).astype(np.float32)


def _add(buf, x, at, gain=1.0, pan=0.0):
    i = int(at * SR)
    if i >= len(buf):
        return
    x = x[: len(buf) - i]
    l, r = np.sqrt((1 - pan) / 2), np.sqrt((1 + pan) / 2)
    buf[i:i + len(x), 0] += x * gain * l * 1.414
    buf[i:i + len(x), 1] += x * gain * r * 1.414


def _midi(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def _kick():
    n = int(0.25 * SR)
    t = np.arange(n) / SR
    f = 110 * np.exp(-t / 0.04) + 45
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.12)).astype(np.float32)


def _noise(n, seed):
    return np.random.default_rng(seed).standard_normal(n).astype(np.float32)


def _clap(seed=0):
    n = int(0.18 * SR)
    t = np.arange(n) / SR
    x = _noise(n, seed)
    x = np.diff(x, prepend=0)  # brighter
    env = np.exp(-t / 0.05) * (1 + 0.6 * (np.sin(2 * np.pi * 90 * t) > 0) * (t < 0.03))
    return (x * env * 0.5).astype(np.float32)


def _shaker(seed=0):
    n = int(0.06 * SR)
    t = np.arange(n) / SR
    x = np.diff(_noise(n + 1, seed))
    return (x * np.exp(-t / 0.015) * 0.25).astype(np.float32)


PROGS = [[0, 7, 9, 5], [0, 5, 9, 7], [9, 5, 0, 7], [0, 9, 5, 7]]  # I V vi IV and friends


def music(dur, key=62, bpm=116, seed=1):
    rng = np.random.default_rng(seed)
    buf = np.zeros((int(dur * SR) + SR, 2), np.float32)
    beat = 60.0 / bpm
    prog = PROGS[seed % len(PROGS)]
    bar = 4 * beat
    nbars = int(np.ceil(dur / bar))
    pattern = [0, 4, 7, 12, 7, 4, 0, 7] if seed % 2 else [0, 7, 4, 12, 4, 7, 12, 16]
    for b in range(nbars):
        root = key + prog[b % 4]
        minor = prog[b % 4] == 9
        third = 3 if minor else 4
        chord = [0, third, 7]
        t0 = b * bar
        intro = b == 0
        # pad
        for c in chord:
            _add(buf, _note(_midi(root + c - 12), bar, "pad", 0.12), t0, 1.0, (c - 3) / 10)
        # marimba arpeggio in 8ths
        if not intro or True:
            for k in range(8):
                step = pattern[k]
                if step in (4, 16):
                    step += third - 4
                vel = 0.55 if k % 2 == 0 else 0.4
                if rng.random() < 0.12 and k % 2:
                    continue
                _add(buf, _note(_midi(root + step + 12), 0.4, "marimba", vel), t0 + k * beat / 2, 0.55,
                     -0.35 if k % 2 else 0.35)
        if intro:
            continue
        # bass on 1 and the "and" of 2, 3
        for pos, off in ((0, 0), (1.5, 0), (2, 7), (3.5, 12)):
            _add(buf, _note(_midi(root - 24 + off), beat * 0.9, "bass", 0.8), t0 + pos * beat, 0.5)
        # drums
        for q in range(4):
            if q in (0, 2):
                _add(buf, _kick(), t0 + q * beat, 0.55)
            else:
                _add(buf, _clap(b * 4 + q), t0 + q * beat, 0.35)
            for h in range(2):
                _add(buf, _shaker(b * 8 + q * 2 + h), t0 + q * beat + h * beat / 2, 0.5, 0.3)
        # a little bell sparkle every 4 bars
        if b % 4 == 3:
            _add(buf, _note(_midi(root + 24), 0.8, "bell", 0.3), t0 + 3 * beat, 0.5, 0.2)
    buf = buf[: int(dur * SR)]
    # fade the last 1.2 s, quick fade in
    n = len(buf)
    fade = np.ones(n, np.float32)
    k = int(1.2 * SR)
    fade[-k:] = np.linspace(1, 0, k)
    fade[: int(0.05 * SR)] = np.linspace(0, 1, int(0.05 * SR))
    buf *= fade[:, None]
    peak = np.abs(buf).max() or 1
    return buf / peak * 0.8


def sfx(name):
    if name == "laser":
        n = int(0.45 * SR)
        t = np.arange(n) / SR
        f = 2600 * np.exp(-t / 0.12) + 380
        x = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.35 + np.sin(2 * np.pi * np.cumsum(f * 1.5) / SR) * 0.4
        x = x * np.exp(-t / 0.18) + _noise(n, 3) * 0.08 * np.exp(-t / 0.05)
    elif name == "pop":
        n = int(0.12 * SR)
        t = np.arange(n) / SR
        f = 900 * np.exp(-t / 0.02) + 300
        x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.035)
    elif name == "poof":
        n = int(0.7 * SR)
        t = np.arange(n) / SR
        x = _noise(n, 7)
        x = np.convolve(x, np.ones(40) / 40, "same") * 3
        x *= np.minimum(1, t / 0.02) * np.exp(-t / 0.2)
    elif name == "whoosh":
        n = int(0.6 * SR)
        t = np.arange(n) / SR
        x = _noise(n, 5)
        k = np.ones(25) / 25
        x = np.convolve(x, k, "same") * 3
        x *= np.sin(np.pi * t / t[-1]) ** 2
    elif name in ("flush", "splash", "hiss", "gurgle"):
        dur = {"flush": 1.4, "splash": 0.6, "hiss": 1.4, "gurgle": 1.1}[name]
        n = int(dur * SR)
        t = np.arange(n) / SR
        x = _noise(n, 9)
        if name == "hiss":
            x = np.diff(x, prepend=0) * 0.5
            x *= np.minimum(1, t / 0.05) * np.minimum(1, (dur - t) / 0.4)
        else:
            x = np.convolve(x, np.ones(12) / 12, "same") * 2.5
            env = np.minimum(1, t / 0.03) * np.exp(-t / (dur * 0.45))
            if name == "gurgle":
                env *= 0.5 + 0.5 * (np.sin(2 * np.pi * 7 * t) > 0.2)
                x += np.sin(2 * np.pi * (180 + 80 * np.sin(2 * np.pi * 9 * t)) * t) * 0.4
            x *= env
    elif name == "ding":
        x = _note(1568, 1.0, "bell", 0.8) + _note(2093, 1.0, "bell", 0.4)
    elif name == "click":
        n = int(0.05 * SR)
        t = np.arange(n) / SR
        x = _noise(n, 2) * np.exp(-t / 0.006) + np.sin(2 * np.pi * 2200 * t) * np.exp(-t / 0.01)
    elif name == "thud":
        x = _kick() * 1.2
    elif name == "zap":
        n = int(0.5 * SR)
        t = np.arange(n) / SR
        f = 400 + 1800 * t / t[-1]
        x = np.sin(2 * np.pi * np.cumsum(f) / SR) * (0.6 + 0.4 * np.sin(2 * np.pi * 40 * t)) * np.exp(-t / 0.3)
    elif name == "pulse":
        n = int(0.35 * SR)
        t = np.arange(n) / SR
        x = np.sin(2 * np.pi * 1200 * t) * np.exp(-t / 0.08) * 0.8
    elif name == "alarm":
        n = int(1.4 * SR)
        t = np.arange(n) / SR
        f = np.where((t * 5).astype(int) % 2 == 0, 1050, 820)
        x = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.28 * np.minimum(1, (1.4 - t) / 0.1)
    elif name == "shatter":
        n = int(0.8 * SR)
        t = np.arange(n) / SR
        x = np.diff(_noise(n + 1, 4)) * np.exp(-t / 0.15) * 0.6
        for k, fq in enumerate((3100, 4200, 5300, 3700, 6100)):
            x += np.sin(2 * np.pi * fq * t) * np.exp(-(t - 0.03 * k).clip(0) / 0.08) * (t > 0.03 * k) * 0.15
    elif name == "whistle":
        n = int(1.6 * SR)
        t = np.arange(n) / SR
        f = 2350 + 60 * np.sin(2 * np.pi * 6 * t)
        x = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.5 + np.diff(_noise(n + 1, 8)) * 0.18
        x *= np.minimum(1, t / 0.15) * np.minimum(1, (1.6 - t) / 0.3)
    else:
        x = np.zeros(10)
    x = np.asarray(x, np.float32)
    return x / (np.abs(x).max() or 1)
