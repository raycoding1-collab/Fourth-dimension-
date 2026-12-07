"""Procedural sound design, placeholder score and final mix.

Reads timing/sound-events.json (built from the narration cues by
scripts/sound-events.ts) and public/audio/narration.wav, and writes:

  public/audio/music.wav   placeholder ambient score (replace with the licensed track)
  public/audio/sfx.wav     sound design
  public/audio/mix.wav     narration + music + sfx, music ducked under the voice,
                           loudness-normalised to -16 LUFS / -1.5 dBTP

Everything is synthesised from seeded noise and sine partials, so the mix is
bit-identical on every run.

Run: /home/user/tts/venv/bin/python scripts/sound.py
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
SR = 48000
rng_master = np.random.default_rng(20261207)


def midi(m: float) -> float:
    return 440.0 * 2 ** ((m - 69) / 12)


def tsec(n: int) -> np.ndarray:
    return np.arange(n) / SR


def env_ad(n: int, attack: float, decay: float) -> np.ndarray:
    t = tsec(n)
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    return a * np.exp(-np.maximum(t - attack, 0) / max(decay, 1e-4))


def hump(n: int, peak: float = 0.5, power: float = 2.0) -> np.ndarray:
    """A smooth rise-and-fall envelope peaking at fraction `peak`."""
    x = np.linspace(0, 1, n)
    up = np.clip(x / peak, 0, 1)
    dn = np.clip((1 - x) / (1 - peak), 0, 1)
    return (np.sin(0.5 * np.pi * np.minimum(up, dn))) ** power


def bell(n: int, f0: float, decay: float, partials=((1, 1.0), (2.01, 0.22), (3.03, 0.07)), attack=0.012) -> np.ndarray:
    t = tsec(n)
    out = np.zeros(n)
    for ratio, amp in partials:
        f = f0 * ratio
        if f > 6000:  # keep the top end gentle on the ear
            continue
        out += amp * np.sin(2 * np.pi * f * t) * np.exp(-t / (decay / (0.6 + 0.4 * ratio)))
    return out * np.clip(t / attack, 0, 1)


def noise(n: int, rng) -> np.ndarray:
    return rng.standard_normal(n)


def band(x: np.ndarray, lo: float, hi: float, soft: float = 0.3) -> np.ndarray:
    """Zero-phase FFT band-pass with smooth (log-domain) edges."""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR) + 1e-3
    lf = np.log2(f)
    g = 1.0
    if lo > 0:
        g = g * 1 / (1 + np.exp(-(lf - np.log2(lo)) / soft))
    if hi < SR / 2:
        g = g * 1 / (1 + np.exp((lf - np.log2(hi)) / soft))
    return np.fft.irfft(X * g, len(x))


def sweep_noise(n: int, fc: np.ndarray, q: float, rng) -> np.ndarray:
    """Noise through a time-varying band-pass (STFT mask), fc in Hz per sample."""
    win = 2048
    hop = 512
    x = noise(n + win, rng)
    w = np.hanning(win)
    out = np.zeros(n + win)
    norm = np.zeros(n + win)
    freqs = np.fft.rfftfreq(win, 1 / SR) + 1e-3
    for s in range(0, n, hop):
        c = fc[min(s + win // 2, n - 1)]
        frame = np.fft.rfft(x[s : s + win] * w)
        g = np.exp(-0.5 * (np.log2(freqs / c) / q) ** 2)
        out[s : s + win] += np.fft.irfft(frame * g, win) * w
        norm[s : s + win] += w * w
    return (out / np.maximum(norm, 1e-3))[:n]


def soften(x: np.ndarray, corner: float = 4500.0) -> np.ndarray:
    """Zero-phase gentle low-pass (about -12 dB/octave above `corner`), per channel."""
    out = np.empty_like(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = 1 / (1 + (f / corner) ** 4) ** 0.5
    for c in range(x.shape[1]):
        out[:, c] = np.fft.irfft(np.fft.rfft(x[:, c]) * g, len(x))
    return out


def pan(x: np.ndarray, p) -> np.ndarray:
    """Equal-power pan, p in [-1, 1] (scalar or per-sample)."""
    a = (np.asarray(p) + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], axis=1)


def norm(x: np.ndarray) -> np.ndarray:
    m = np.max(np.abs(x))
    return x / m if m > 0 else x


# Pentatonic D major-ish ladder used for tinks and chimes.
PENTA = [0, 2, 4, 7, 9]


def penta(step: int, base: int) -> int:
    return base + 12 * (step // 5) + PENTA[step % 5]


# ---------------------------------------------------------------------------
# Sound design
# ---------------------------------------------------------------------------


def sfx_event(e: dict, rng) -> tuple[np.ndarray, float]:
    """Returns (stereo buffer, gain) for one event; buffer starts at e['t']."""
    k = e["kind"]
    if k == "blink":
        n = int(2.5 * SR)
        x = bell(n, midi(76), 1.4) * 0.5 + bell(n, midi(83), 1.0) * 0.15
        return pan(x, -0.2), 0.32
    if k == "shimmer":
        d = e["dur"]
        n = int((d + 2.0) * SR)
        t = tsec(n)
        x = np.zeros(n)
        envl = np.concatenate([hump(int(d * SR), 0.45, 1.5), np.zeros(n - int(d * SR))])
        envl = np.convolve(envl, np.ones(int(0.3 * SR)) / int(0.3 * SR), mode="same")
        for j in range(9):
            m = penta(rng.integers(5, 11), 57) + e["pitch"]
            f = midi(m) * (1 + rng.uniform(-0.002, 0.002))
            trem = 0.7 + 0.3 * np.sin(2 * np.pi * rng.uniform(1.5, 3.5) * t + rng.uniform(0, 6))
            x += np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * trem / 9
        left = x * envl
        right = np.roll(x, int(0.011 * SR)) * envl
        return np.stack([left, right], axis=1), 0.42
    if k == "title":  # gain kept low: it sits under the title, not over it
        n = int(7 * SR)
        t = tsec(n)
        x = (np.sin(2 * np.pi * midi(38) * t) + 0.6 * np.sin(2 * np.pi * midi(45) * t) + 0.3 * np.sin(2 * np.pi * midi(50) * t))
        x *= hump(n, 0.3, 1.5)
        x += bell(n, midi(74), 2.5) * 0.25 + bell(n, midi(69), 2.5) * 0.15
        return pan(x, 0), 0.17
    if k == "ping":
        n = int(3 * SR)
        x = bell(n, midi(69 + e["pitch"]), 1.4)
        return pan(x, 0.15), 0.3
    if k == "extrude":
        n = int(1.8 * SR)
        t = tsec(n)
        f = midi(62 + e["pitch"]) * 2 ** (np.clip(t / 0.9, 0, 1) * 7 / 12)
        tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_ad(n, 0.25, 0.6)
        wh = sweep_noise(n, 400 + 1600 * np.clip(t / 0.9, 0, 1), 0.6, rng) * hump(n, 0.35, 1.5)
        return pan(tone * 0.6 + wh * 0.35, np.linspace(-0.5, 0.5, n)), 0.35
    if k == "shudder":
        d = e["dur"]
        n = int((d + 1.5) * SR)
        t = tsec(n)
        envl = np.clip(t / 1.2, 0, 1) * np.clip((d + 1.2 - t) / 1.2, 0, 1)
        rum = band(noise(n, rng), 30, 140) * 0.8
        beat = np.sin(2 * np.pi * 55 * t) + np.sin(2 * np.pi * 57.3 * t)
        jit = 1 + 0.5 * np.sign(np.sin(2 * np.pi * 9 * t + 3 * np.sin(2 * np.pi * 0.7 * t)))
        x = (rum + 0.35 * beat) * envl * jit * 0.5
        return pan(x, 0), 0.42
    if k in ("whoosh", "sweep"):
        d = e["dur"]
        n = int((d + 0.6) * SR)
        t = tsec(n) / (d + 0.6)
        lo, hi = (200, 1800) if k == "whoosh" else (500, 2800)
        fc = lo * (hi / lo) ** np.sin(np.pi * np.clip(t, 0, 1))
        x = sweep_noise(n, fc, 0.7, rng) * hump(n, 0.55, 2)
        return pan(x, np.linspace(-0.6, 0.6, n)), 0.28 if k == "whoosh" else 0.18
    if k == "tink":
        i, nn = e["i"], e["n"]
        n = int(1.2 * SR)
        m = penta(int(i / nn * 11), 62)
        x = bell(n, midi(m), 0.45, partials=((1, 1), (2.0, 0.15), (3.0, 0.04)))
        g = 0.16 * (1.0 - 0.4 * i / nn)
        return pan(x, rng.uniform(-0.6, 0.6)), g
    if k == "swell":
        d = e["dur"]
        n = int((d + 1) * SR)
        t = tsec(n)
        notes = [38, 45, 50, 57] if e.get("tone") != "magenta" else [34, 41, 46, 50]
        x = sum(np.sin(2 * np.pi * midi(m) * t + j) / (1 + j * 0.4) for j, m in enumerate(notes))
        x *= hump(n, 0.6, 1.5)
        return pan(x, 0), 0.22
    if k == "flash":
        n = int(4 * SR)
        t = tsec(n)
        thump = np.sin(2 * np.pi * (45 + 40 * np.exp(-t / 0.05)) * t) * np.exp(-t / 0.5)
        x = thump * 0.9 + bell(n, midi(81), 2.0) * 0.3 + band(noise(n, rng), 600, 3500) * env_ad(n, 0.01, 0.15) * 0.2
        return pan(x, 0), 0.45
    if k == "riser":
        d = e["dur"]
        n = int(d * SR)
        t = tsec(n) / d
        x = sweep_noise(n, 250 * (10 ** (t ** 1.6)), 0.5, rng) * t ** 2
        f = 110 * 2 ** (t * 2)
        x += 0.3 * np.sin(2 * np.pi * np.cumsum(f) / SR) * t ** 3
        return pan(x, 0), 0.3
    if k == "glass":
        s = e["size"]
        n = int(3.5 * SR)
        t = tsec(n)
        x = band(noise(n, rng), 600, 4500) * env_ad(n, 0.006, 0.06) * 0.8
        x += np.sin(2 * np.pi * (40 + 30 * np.exp(-t / 0.04)) * t) * np.exp(-t / 0.35) * 0.9 * s
        st = np.zeros((n, 2))
        for _ in range(int(40 + 60 * s)):
            o = int(abs(rng.normal(0, 0.18 + 0.25 * s)) * SR)
            if o >= n - SR:
                continue
            m = int(0.6 * SR)
            f0 = rng.uniform(1000, 3200)
            g = bell(m, f0, rng.uniform(0.04, 0.25), partials=((1, 1), (1.53, 0.5), (2.37, 0.3))) * rng.uniform(0.06, 0.2)
            st[o : o + m] += pan(g, rng.uniform(-0.9, 0.9))
        st += pan(x, 0)
        return st, 0.38 + 0.1 * s
    if k == "tick":
        v = e["voice"]
        n = int(0.25 * SR)
        f0 = [880, 1180, 660][v]
        x = band(noise(n, rng), 500, 3000) * env_ad(n, 0.002, 0.005) * 0.35
        x += bell(n, f0, 0.035, partials=((1, 1), (2.3, 0.3)))
        p = [-0.35, 0.35, -0.2][v]
        return pan(x, p), 0.2 * e.get("gain", 1.0)
    if k == "reunion":
        n = int(5 * SR)
        t = tsec(n)
        x = sum(bell(n, midi(m), 2.5) * a for m, a in [(62, 0.6), (66, 0.4), (69, 0.45), (74, 0.3)])
        x += np.sin(2 * np.pi * (48 + 30 * np.exp(-t / 0.06)) * t) * np.exp(-t / 0.6) * 0.7
        return pan(x, 0), 0.4
    if k == "chalk":
        # Equation draw-on: soft, airy grains, one per stroke.
        d = max(e["dur"], 0.4)
        n = int((d + 0.5) * SR)
        x = np.zeros(n)
        for _ in range(int(d * 7)):
            m = int(rng.uniform(0.06, 0.18) * SR)
            o = int(rng.uniform(0, d) * SR)
            g = band(noise(m, rng), 900, 3500) * hump(m, 0.3, 1)
            x[o : o + m] += g * rng.uniform(0.3, 1)
        x += np.concatenate([bell(n - int(0.2 * SR), midi(74), 1.0), np.zeros(int(0.2 * SR))]) * 0.25
        return pan(x, 0.25), 0.1
    if k == "minus":
        pre = int(1.0 * SR)
        n = int(6 * SR)
        t = tsec(n)
        rev = (band(noise(pre, rng), 500, 3500) * np.linspace(0, 1, pre) ** 3)
        x = np.zeros(pre + n)
        x[:pre] += rev * 0.35
        hit = np.sin(2 * np.pi * (36 + 30 * np.exp(-t / 0.08)) * t) * np.exp(-t / 1.2) * 1.0
        hit += sum(bell(n, midi(m), 3.0) * a for m, a in [(58, 0.4), (62, 0.3), (65, 0.3), (70, 0.15)])
        x[pre:] += hit
        st = pan(x, 0)
        return st, 0.48  # note: placed 1 s early below
    if k == "drop":
        n = int(1.6 * SR)
        t = tsec(n)
        f = midi(67) * 2 ** (-np.clip(t / 1.2, 0, 1) * 12 / 12)
        x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_ad(n, 0.01, 0.6) * 0.6
        x += sweep_noise(n, 1500 * 2 ** (-3 * t), 0.6, rng) * hump(n, 0.4, 2) * 0.4
        return pan(x, 0.1), 0.25
    if k == "meet":
        n = int(3 * SR)
        x = bell(n, midi(penta(5 + e["i"], 57)), 1.6)
        return pan(x, rng.uniform(-0.5, 0.5)), 0.22
    raise ValueError(k)


def build_sfx(events: list, total_n: int) -> np.ndarray:
    out = np.zeros((total_n + 10 * SR, 2))
    for idx, e in enumerate(events):
        rng = np.random.default_rng(1000 + idx)
        buf, g = sfx_event(e, rng)
        start = int(round(e["t"] * SR))
        if e["kind"] == "minus":
            start -= SR
        start = max(start, 0)
        out[start : start + len(buf)] += buf * g
    return out[:total_n]


# ---------------------------------------------------------------------------
# Placeholder score: slow ambient pads, a sub drone, sparse celesta notes,
# swells and low "bloom" hits under the three crescendos.
# ---------------------------------------------------------------------------

CHORDS = [
    [38, 45, 52, 54, 57, 64],  # Act0  Dadd9
    [35, 42, 50, 52, 57, 61],  # Act1  Bm7(11)
    [31, 38, 47, 54, 57, 61],  # Act2  Gmaj7#11
    [38, 45, 54, 57, 61, 64],  # Act3  Dmaj9
    [40, 47, 50, 54, 55, 62],  # Act4  Em9
    [35, 42, 49, 50, 54, 57],  # Act5  Bm9
    [31, 38, 46, 50, 53, 57],  # Act6  Gm(9): the only minor colour, for gravity
    [38, 45, 52, 54, 61, 64],  # Act7  Dmaj9
]


def wavetable(bright: float, size: int = 4096) -> np.ndarray:
    ph = np.arange(size) / size
    w = np.zeros(size)
    for h in range(1, 14):
        w += np.sin(2 * np.pi * h * ph) / h ** (2.6 - 1.0 * bright) * (1 if h % 2 or bright > 0.3 else 0.6)
    return w / np.max(np.abs(w))


def osc(table: np.ndarray, f: np.ndarray, phase0: float) -> np.ndarray:
    ph = (phase0 + np.cumsum(f) / SR) % 1.0
    idx = ph * len(table)
    i0 = idx.astype(np.int64)
    fr = idx - i0
    return table[i0 % len(table)] * (1 - fr) + table[(i0 + 1) % len(table)] * fr


def build_music(cfg: dict, total_n: int) -> np.ndarray:
    t = tsec(total_n)
    E = np.interp(t, [p[0] for p in cfg["energy"]], [p[1] for p in cfg["energy"]])
    k = int(1.5 * SR)
    E = np.convolve(np.pad(E, (k, k), mode="edge"), np.hanning(2 * k) / np.hanning(2 * k).sum(), mode="same")[k:-k]
    dark, bright = wavetable(0.0), wavetable(1.0)

    out = np.zeros((total_n, 2))
    starts = [c[0] for c in cfg["chords"]] + [total_n / SR + 10]
    xf = 3.0  # chord crossfade seconds
    rng = np.random.default_rng(7)
    for ci, (s, idx) in enumerate(cfg["chords"]):
        a = max(0.0, s - xf / 2)
        b = min(total_n / SR, starts[ci + 1] + xf / 2)
        i0, i1 = int(a * SR), int(b * SR)
        n = i1 - i0
        tt = t[i0:i1]
        fade = np.clip((tt - a) / xf, 0, 1) if ci > 0 else np.ones(n)
        fade *= np.clip((b - tt) / xf, 0, 1) if ci < len(cfg["chords"]) - 1 else 1
        fade = np.sin(fade * np.pi / 2) ** 2
        e = E[i0:i1]
        seg = np.zeros((n, 2))
        for j, m in enumerate(CHORDS[idx]):
            for v, det in enumerate((-0.07, 0.0, 0.06)):
                f = midi(m + det) * (1 + 0.0015 * np.sin(2 * np.pi * (0.07 + 0.03 * v + 0.01 * j) * tt))
                lfo = 0.65 + 0.35 * np.sin(2 * np.pi * (0.05 + 0.02 * j + 0.013 * v) * tt + rng.uniform(0, 6))
                wv = osc(dark, f, rng.uniform()) * (1 - e) + osc(bright, f, rng.uniform()) * e
                g = (0.55 if j < 2 else 0.35) * lfo / 3
                p = (j / (len(CHORDS[idx]) - 1) - 0.5) * 1.2 + (v - 1) * 0.3
                seg += pan(wv * g, float(np.clip(p, -1, 1)))
            # octave-up "strings" that only bloom in the crescendos
            if j >= 2:
                f = midi(m) * (1 + 0.003 * np.sin(2 * np.pi * 5.1 * tt + j))
                seg += pan(osc(bright, f, rng.uniform()) * 0.16 * e ** 2.2, (j - 3.5) * 0.25)
        root = CHORDS[idx][0]
        seg += pan(np.sin(2 * np.pi * midi(root - 12) * tt) * 0.5 * (0.4 + 0.6 * e), 0)
        out[i0:i1] += seg * fade[:, None] * (0.12 + 0.88 * e[:, None])

    # Celesta: sparse chord tones, more of them as energy rises.
    rng = np.random.default_rng(11)
    tcur = 4.0
    while tcur < total_n / SR - 4:
        e = E[int(tcur * SR)]
        rate = 0.12 + 0.9 * e ** 1.5
        tcur += rng.exponential(1 / rate)
        if tcur >= total_n / SR - 4:
            break
        ci = max(i for i, c in enumerate(cfg["chords"]) if c[0] <= tcur)
        m = rng.choice(CHORDS[cfg["chords"][ci][1]][2:]) + 12 * rng.integers(0, 2)
        n = int(3.5 * SR)
        x = bell(n, midi(m), 1.6, partials=((1, 1), (2, 0.15), (3, 0.04))) * (0.08 + 0.12 * e)
        i = int(tcur * SR)
        out[i : i + n] += pan(x, rng.uniform(-0.7, 0.7))[: total_n - i]

    # Crescendo hits: a reverse swell into a low bloom.
    rng = np.random.default_rng(13)
    for h in cfg["hits"]:
        pre = int(2.0 * SR)
        n = int(7 * SR)
        tt = tsec(n)
        rev = sweep_noise(pre, np.geomspace(300, 3000, pre), 0.8, rng) * np.linspace(0, 1, pre) ** 3 * 0.5
        bloom = np.sin(2 * np.pi * 36.7 * tt) * np.exp(-tt / 2.5) * np.clip(tt / 0.02, 0, 1) * 0.9
        bloom += np.sin(2 * np.pi * 73.4 * tt) * np.exp(-tt / 1.8) * 0.3
        buf = np.concatenate([rev, bloom])
        i = int(h * SR) - pre
        out[i : i + len(buf)] += pan(buf, 0)[: total_n - i] * 0.6
    return out


# ---------------------------------------------------------------------------
# Reverb, ducking, mix
# ---------------------------------------------------------------------------


def make_ir(seconds: float, rt60: float, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(seconds * SR)
    t = tsec(n)
    ir = np.zeros((n, 2))
    for c in range(2):
        x = rng.standard_normal(n)
        # high frequencies decay faster: split into bands with their own RT60
        y = np.zeros(n)
        for lo, hi, scale in [(20, 500, 1.0), (500, 3000, 0.75), (3000, 20000, 0.45)]:
            y += band(x, lo, hi) * np.exp(-6.9 * t / (rt60 * scale))
        ir[:, c] = y
    pre = int(0.02 * SR)
    ir = np.concatenate([np.zeros((pre, 2)), ir])
    return ir / np.sqrt(np.sum(ir ** 2, axis=0, keepdims=True))


def convolve(x: np.ndarray, ir: np.ndarray) -> np.ndarray:
    n = len(x)
    m = len(ir)
    nfft = 1 << 20
    blk = nfft - m + 1
    out = np.zeros((n + m, 2))
    H = [np.fft.rfft(ir[:, c], nfft) for c in range(2)]
    for s in range(0, n, blk):
        for c in range(2):
            y = np.fft.irfft(np.fft.rfft(x[s : s + blk, c], nfft) * H[c], nfft)
            e = min(s + nfft, len(out))
            out[s:e, c] += y[: e - s]
    return out[:n]


def duck_gain(voice: np.ndarray, depth_db: float) -> np.ndarray:
    hop = SR // 100  # 10 ms
    nb = len(voice) // hop + 1
    v = np.pad(np.abs(voice), (0, nb * hop - len(voice)))
    rms = np.sqrt(np.mean(v.reshape(nb, hop) ** 2, axis=1))
    level = np.clip((20 * np.log10(rms + 1e-9) + 45) / 25, 0, 1)  # 0 below -45 dBFS, 1 above -20
    env = np.zeros(nb)
    a_att = 1 - np.exp(-1 / 4)  # ~40 ms attack
    a_rel = 1 - np.exp(-1 / 60)  # ~600 ms release
    cur = 0.0
    # look-ahead of 80 ms so the music is already down when the word lands
    look = 8
    tgt = np.maximum.reduce([np.roll(level, -k) for k in range(look)])
    for i in range(nb):
        a = a_att if tgt[i] > cur else a_rel
        cur += (tgt[i] - cur) * a
        env[i] = cur
    g_db = -depth_db * env
    g = 10 ** (g_db / 20)
    return np.interp(np.arange(len(voice)), np.arange(nb) * hop, g)


def main() -> None:
    cfg = json.loads((ROOT / "timing/sound-events.json").read_text())
    nar = ROOT / "public/audio/narration.wav"
    if not nar.exists():  # the repo keeps a lossless FLAC copy
        nar = nar.with_suffix(".flac")
    voice, sr = sf.read(nar, dtype="float64")
    assert sr == SR
    if voice.ndim > 1:
        voice = voice.mean(axis=1)
    total_n = int(round(cfg["music"]["total"] * SR))
    voice = np.pad(voice, (0, max(0, total_n - len(voice))))[:total_n]

    print("score…")
    music = build_music(cfg["music"], total_n)
    print("sound design…")
    sfx = build_sfx(cfg["events"], total_n)

    print("reverb…")
    big = make_ir(4.5, 4.2, 1)
    small = make_ir(2.0, 1.6, 2)
    music_wet = convolve(music, big)
    sfx_wet = convolve(sfx, small)
    music = 0.55 * music + 0.75 * music_wet
    sfx = 0.75 * sfx + 0.45 * sfx_wet

    # Ear comfort: roll off everything above ~5 kHz in music and sound design
    # (the voice keeps its own top end for clarity).
    music = soften(music)
    sfx = soften(sfx)

    print("mix…")
    gm = duck_gain(voice, 9.0)[:, None]
    gs = duck_gain(voice, 3.5)[:, None]
    # gentle de-essing shelf on the voice: -4 dB above ~7 kHz
    fv = np.fft.rfftfreq(len(voice), 1 / SR)
    shelf = 1 - (1 - 10 ** (-4 / 20)) / (1 + np.exp(-(fv - 7000) / 800))
    voice = np.fft.irfft(np.fft.rfft(voice) * shelf, len(voice))
    v = voice / (np.max(np.abs(voice)) + 1e-9)
    v_st = np.stack([v, v], axis=1)
    m_level = 0.30 / (np.percentile(np.abs(music), 99.5) + 1e-9)
    mix = v_st * 0.70 + music * m_level * gm + sfx * 0.95 * gs

    # Fade the very end and make the file a little longer than the picture.
    fade = int(1.0 * SR)
    mix[-fade:] *= np.linspace(1, 0, fade)[:, None]

    out_dir = ROOT / "public/audio"
    sf.write(out_dir / "music.wav", (music * m_level * 0.7).astype(np.float32), SR, subtype="PCM_24")
    sf.write(out_dir / "sfx.wav", (sfx * 0.7).astype(np.float32), SR, subtype="PCM_24")
    raw = ROOT / "out/mix_raw.wav"
    raw.parent.mkdir(exist_ok=True)
    pk = np.max(np.abs(mix))
    sf.write(raw, (mix / max(pk, 1) * 0.98).astype(np.float32), SR, subtype="FLOAT")

    print("loudness…")
    meas = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", str(raw), "-af", "loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"],
        capture_output=True,
        text=True,
    ).stderr
    j = json.loads(meas[meas.rindex("{") : meas.rindex("}") + 1])
    af = (
        f"loudnorm=I=-16:TP=-1.5:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:"
        f"measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true,"
        "aresample=48000"
    )
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(raw), "-af", af, "-c:a", "pcm_s24le", str(out_dir / "mix.wav")], check=True)
    print("wrote public/audio/mix.wav", j["input_i"], "LUFS in")


if __name__ == "__main__":
    main()
