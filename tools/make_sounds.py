#!/usr/bin/env python3
"""Makes Commit Pet's sounds: raw PCM, mono, 16-bit little-endian, 44100 Hz (the BUSY Bar's .snd).

python3 tools/make_sounds.py src/sounds

- eat.snd: two quick "nom" blips, a soft square wave bending down (it eats a commit).
- dance.snd: a happy three-note arpeggio going up (a new star or follower).
- revive.snd: a rising sweep and a bright ding (back from fainting).
- pat.snd: a short warm trill (a pat).
Short and quiet on purpose: a pet on a desk, not an alarm.
"""
import os
import sys

import numpy as np

SR = 44100


def tone(f0: float, f1: float, dur: float, shape: str = "sine", decay: float = 6.0) -> np.ndarray:
    t = np.arange(int(SR * dur)) / SR
    f = f0 + (f1 - f0) * t / dur
    phase = 2 * np.pi * np.cumsum(f) / SR
    if shape == "square":
        sig = np.tanh(3 * np.sin(phase)) * 0.6
    else:
        sig = np.sin(phase) + 0.2 * np.sin(2 * phase)
    env = np.minimum(1, t / 0.004) * np.exp(-t * decay) * np.minimum(1, (dur - t) / 0.02)
    return sig * env


def gap(dur: float) -> np.ndarray:
    return np.zeros(int(SR * dur))


def save(path: str, sig: np.ndarray, peak: float = 0.55) -> None:
    sig = sig / np.max(np.abs(sig)) * peak
    (np.clip(sig, -1, 1) * 32767).astype("<i2").tofile(path)


def main() -> None:
    out = sys.argv[1] if len(sys.argv) > 1 else "src/sounds"
    os.makedirs(out, exist_ok=True)
    nom = tone(520, 330, 0.07, "square", 10)
    save(os.path.join(out, "eat.snd"), np.concatenate([nom, gap(0.04), nom]))
    notes = [tone(f, f, 0.09, "sine", 12) for f in (784, 988, 1175)]
    save(os.path.join(out, "dance.snd"), np.concatenate([notes[0], notes[1], tone(1568, 1568, 0.22, "sine", 9)]))
    save(os.path.join(out, "revive.snd"), np.concatenate([tone(400, 900, 0.18, "sine", 2), tone(1319, 1319, 0.25, "sine", 8)]))
    trill = np.concatenate([tone(660 if i % 2 == 0 else 740, 660 if i % 2 == 0 else 740, 0.045, "sine", 14) for i in range(5)])
    save(os.path.join(out, "pat.snd"), trill, 0.4)


if __name__ == "__main__":
    main()
