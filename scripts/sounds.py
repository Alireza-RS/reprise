# Makes borrowed/drums/sounds.bin: the recordings the rap beats are played with.
#
#   python scripts/sounds.py <folder> borrowed/drums/sounds.bin
#
# <folder> holds clones of these repositories, each under its owner's name:
#   tidalcycles/sounds-tr808-fischer      gradigang-solutions/kringel-samples
#   sfzinstruments/virtuosity_drums       sfzinstruments/dsmolken.double-bass
#   sfzinstruments/jlearman.jRhodes3c
# It needs numpy, scipy and soundfile. The app itself needs none of this: the
# file it makes is kept in the repository.

import json
import os
import sys
import zlib
from math import gcd

import numpy as np
import soundfile as sf
from scipy.signal import butter, resample_poly, sosfilt

HERE, DEST = sys.argv[1:3]
KRINGEL = f"{HERE}/gradigang-solutions/kringel-samples/"
KIT = f"{HERE}/sfzinstruments/virtuosity_drums/Samples/"
TR808 = f"{HERE}/tidalcycles/sounds-tr808-fischer/"
RHODES = f"{HERE}/sfzinstruments/jlearman.jRhodes3c/jRhodes3c-looped-flac-sfz/"
BASS = f"{HERE}/sfzinstruments/dsmolken.double-bass/pizz/"

# Everything is worked on at this many samples a second.
RATE = 48000


def at_rate(x, rate, to):
    g = gcd(rate, to)
    return x if rate == to else resample_poly(x, to // g, rate // g)


def full(x):
    return x / np.abs(x).max()


def read(path, share=0.02):
    """A recording in one channel, from the moment it begins."""
    x, rate = sf.read(path)
    x = at_rate(x if x.ndim == 1 else x.mean(1), rate, RATE)
    first = int(np.argmax(np.abs(x) > share * np.abs(x).max()))
    return full(x[max(0, first - RATE // 2000) :])


def above(x, hz):
    return sosfilt(butter(2, hz, "hp", fs=RATE, output="sos"), x)


def below(x, hz):
    return sosfilt(butter(2, hz, "lp", fs=RATE, output="sos"), x)


def cut(x, seconds, fade=0.03):
    n, m = int(seconds * RATE), int(fade * RATE)
    x = np.pad(x, (0, max(0, n - len(x))))[:n].copy()
    x[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 2
    return x


def lower(x, half_steps):
    """Played slower, as a sampler does it."""
    at = np.arange(0, len(x) - 1, 2 ** (-half_steps / 12))
    return np.interp(at, np.arange(len(x)), x)


def together(*parts):
    out = np.zeros(max(len(x) for x, _ in parts))
    for x, gain in parts:
        out[: len(x)] += gain * x
    return out


def pressed(x, drive):
    return np.tanh(drive * x) / np.tanh(drive)


SOUNDS = []


def keep(name, x, rate, bits):
    SOUNDS.append((name, rate, bits, 0.98 * full(at_rate(full(x), RATE, rate))))


# --- a real kit

keep(
    "kick",
    pressed(
        cut(
            together(
                (read(KRINGEL + "SonicPiAcoustic/bd.flac"), 1),
                (below(lower(read(KIT + "lofi/kick/lofi_kick_snoff_vl4_rr1.flac"), 5), 900), 0.25),
            ),
            0.34,
        ),
        1.6,
    ),
    16000,
    16,
)
snare = pressed(
    cut(
        together(
            (read(KRINGEL + "SonicPiAcoustic/sd.flac"), 1),
            (above(lower(read(KIT + "lofi/snare/lofi_snare_center_vl34.flac"), 2), 180), 0.5),
            (lower(read(KIT + "snaremic/snare/snaremic_snare_center_vl34.flac"), 3), 0.35),
        ),
        0.3,
    ),
    1.8,
)
keep("snare", snare + 0.7 * above(snare, 3500), 32000, 8)
keep(
    "ghost",
    cut(
        together(
            (above(read(KIT + "snaremic/snare/snaremic_snare_center_vl6.flac"), 150), 1),
            (above(read(KIT + "lofi/snare/lofi_snare_center_vl6.flac"), 300), 0.5),
        ),
        0.16,
    ),
    24000,
    8,
)
for name, turn in (("hat", "rr1"), ("hat2", "rr2")):
    near = full(above(read(KIT + f"oh/hh/oh_hh_closed_vl3_{turn}.flac"), 500))
    old = full(above(read(KIT + f"lofi/hh/lofi_hh_closed_vl3_{turn}.flac"), 500))
    keep(name, cut(together((near, 1), (old, 0.35)), 0.12), 40000, 8)
keep("open", cut(above(read(KIT + "oh/hh/oh_hh_half_vl3_rr1.flac"), 400), 0.5, 0.12), 36000, 8)
keep("clap", cut(above(read(KRINGEL + "KringelPercussion/clap.wav"), 300), 0.22), 32000, 8)
shake = read(KIT + "perc/close/tambourine/Tamb1_Shake_rr1_Close.wav", 0.06)
keep("tambourine", cut(above(shake, 1500), 0.2), 36000, 8)
# --- the TR-808

keep("kick808", cut(read(TR808 + "bd8/BD2575.WAV", 0.01), 1.3, 0.2), 8000, 16)
keep("snare808", cut(read(TR808 + "sd8/SD5075.WAV"), 0.16), 40000, 8)
keep("clap808", cut(read(TR808 + "cp8/CP.WAV"), 0.3), 32000, 8)
keep("hat808", cut(read(TR808 + "ch8/CH.WAV"), 0.08, 0.01), 44000, 8)
keep("open808", cut(read(TR808 + "oh8/OH25.WAV"), 0.22, 0.03), 40000, 8)
keep("bell808", cut(read(TR808 + "cb8/CB.WAV"), 0.3), 22000, 8)
keep("rim808", cut(read(TR808 + "rs8/RS.WAV"), 0.05), 40000, 8)

# --- what plays the notes

keep("bass", cut(read(BASS + "pizz_bb1_fa.wav"), 1.1, 0.2), 8000, 16)
keep("rhodes3", cut(read(RHODES + "As_050__D3_287-mono.flac"), 1.9, 0.3), 16000, 8)
keep("rhodes4", cut(read(RHODES + "As_062__D4_293-mono.flac"), 1.9, 0.3), 16000, 8)


def stored(x, bits):
    if bits == 16:
        return (x * 32767).round().astype("<i2").tobytes()
    small_ones_finely = np.sign(x) * np.log1p(255 * np.abs(x)) / np.log(256)
    return (small_ones_finely * 127).round().astype(np.int8).tobytes()


listed = [[name, rate, bits, len(x)] for name, rate, bits, x in SOUNDS]
head = json.dumps(listed, separators=(",", ":")).encode()
head += b" " * (-len(head) % 4)
blob = len(head).to_bytes(4, "little") + head
blob += b"".join(stored(x, bits) for _, _, bits, x in SOUNDS)
os.makedirs(os.path.dirname(DEST) or ".", exist_ok=True)
with open(DEST, "wb") as out:
    out.write(blob)
packer = zlib.compressobj(9, zlib.DEFLATED, -15)
packed = len(packer.compress(blob) + packer.flush())
print(f"{len(SOUNDS)} sounds, {len(blob)} bytes, {packed} when packed")
