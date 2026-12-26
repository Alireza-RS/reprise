# Makes borrowed/instruments/drums.mp3 and its list, drums.json: the drum kit that plays the drum
# part of a file.
#
#   python scripts/drums.py <virtuosity_drums> <kringel-samples> borrowed/instruments
#
# The two folders are clones of github.com/sfzinstruments/virtuosity_drums (a jazz kit and hand
# percussion, played with sticks by Austin McMahon) and github.com/gradigang-solutions/kringel-samples
# (the clap). Both give their recordings away without any condition (CC0).
#
# What this script does to them: one or a few strengths of each drum, one channel, the sound from
# its first moment on, the long ring of a cymbal faded out after a few seconds, and all of them one
# after the other in one file. Nothing is added: no room, no pressing together, no brightening.
# The rumble of the room under cymbals and small percussion is taken away, as every mixing desk
# does.
#
# A kick and a snare were recorded twice at the same moment: by a microphone close to the drum and
# by the pair above the kit. The two are laid on each other as they were recorded, the far one a
# little later, as it is in every recording of a kit.
#
# It needs numpy, scipy, soundfile and ffmpeg. The app itself needs none of this: the files it
# makes are kept in the repository.

import json
import os
import subprocess
import sys
from math import gcd

import numpy as np
import soundfile as sf
from scipy.signal import butter, resample_poly, sosfilt

KIT, KRINGEL, DEST = sys.argv[1:4]
RATE = 44100
# Silence before each sound, in seconds: a coder smears a little of a sound into what lies before it.
GAP = 0.08
# One sample that stands alone at this moment of the file, and the silence it stands in (as in
# scripts/instruments.py): the app finds by it how far a coder has shifted the file.
MARK = 0.02
LEAD = 0.15

OH = f"{KIT}/Samples/oh"
PERC = f"{KIT}/Samples/perc/close"


def read(path):
    """A recording in one channel, at the rate of this file."""
    x, rate = sf.read(path, always_2d=True)
    x = x.mean(1)
    g = gcd(rate, RATE)
    return x if rate == RATE else resample_poly(x, RATE // g, rate // g)


def above(x, hz):
    return sosfilt(butter(2, hz, "hp", fs=RATE, output="sos"), x)


def begun(x, by=None):
    """From its first moment on. `by` is the recording whose first moment counts for both of a pair."""
    lead = x if by is None else by
    first = int(np.argmax(np.abs(lead) > 0.02 * np.abs(lead).max()))
    return x[max(0, first - RATE // 1000) :]


def cut(x, seconds, fade):
    n, m = int(seconds * RATE), int(fade * RATE)
    x = np.pad(x, (0, max(0, n - len(x))))[:n].copy()
    x[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 2
    return x


def pair(close, far, share):
    """A drum by its own microphone and by the pair above the kit, as they were recorded together."""
    a, b = read(close), read(far)
    n = min(len(a), len(b))
    return begun(a[:n] + share * b[:n], by=a[:n])


def swell(x, width=0.05):
    n = int(width * RATE)
    return np.sqrt(np.convolve(x**2, np.ones(n) / n, mode="same"))


def loudness(x):
    """How loud a stroke is to an ear, which hears low tones badly (the curve called A): by its loudest tenth of a second."""
    f2 = np.fft.rfftfreq(len(x), 1 / RATE) ** 2
    ear = 1.2589 * 12194**2 * f2**2 / ((f2 + 20.6**2) * (f2 + 12194**2))
    ear /= np.sqrt((f2 + 107.7**2) * (f2 + 737.9**2))
    return swell(np.fft.irfft(np.fft.rfft(x) * ear, len(x)), 0.1).max()


def piano():
    """How loud the app's piano is at an ordinary stroke of its middle C, by the same measure."""
    folder = f"{DEST}/../piano"
    back = subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-i", f"{folder}/piano.mp3", "-f", "f32le", "-ac", "1", "-ar", str(RATE), "-"],
        check=True,
        capture_output=True,
    ).stdout
    back = np.frombuffer(back, dtype=np.float32).astype(np.float64)
    note = min(json.load(open(f"{folder}/notes.json"))["notes"], key=lambda one: abs(one["midi"] - 60))
    start = int(note["at"] * RATE) + 1105
    # 2.5 is LEVEL in src/audio/piano.ts, and 0.28 what the app calls an ordinary stroke.
    return 2.5 * 0.28 * loudness(back[start : start + int(note["long"] * RATE)])


def kick(strength):
    name = f"kick_snoff_vl{strength}_rr1.flac"
    return pair(f"{KIT}/Samples/kickmic/kick/kickmic_{name}", f"{OH}/kick/oh_{name}", 3.0)


def snare(what):
    return pair(f"{KIT}/Samples/snaremic/snare/snaremic_snare_{what}.flac", f"{OH}/snare/oh_snare_{what}.flac", 1.0)


def over(path, rumble):
    """What only the pair above the kit recorded: cymbals, the hi-hat, the toms."""
    return begun(above(read(f"{OH}/{path}.flac"), rumble))


def hand(path, rumble=60):
    return begun(above(read(f"{PERC}/{path}.wav"), rumble))


# name: the sound, how long it is kept, and over how long its end is faded, in seconds.
SOUNDS = {
    "kick-soft": (lambda: kick(2), 0.6, 0.1),
    "kick": (lambda: kick(4), 0.7, 0.1),
    "snare-ghost": (lambda: snare("center_vl6"), 0.45, 0.08),
    "snare-soft": (lambda: snare("center_vl20"), 0.5, 0.08),
    "snare": (lambda: snare("center_vl33"), 0.55, 0.08),
    "rimshot": (lambda: snare("rimshot_vl10"), 0.6, 0.08),
    "stick": (lambda: snare("crossstick_vl12"), 0.35, 0.06),
    "hat-soft": (lambda: over("hh/oh_hh_closed_vl2_rr1", 200), 0.35, 0.06),
    "hat": (lambda: over("hh/oh_hh_closed_vl3_rr1", 200), 0.35, 0.06),
    "hat-again": (lambda: over("hh/oh_hh_closed_vl3_rr2", 200), 0.35, 0.06),
    "hat-hard": (lambda: over("hh/oh_hh_closed_vl4_rr1", 200), 0.35, 0.06),
    "pedal": (lambda: over("hh/oh_hh_pedal_vl2_rr1", 200), 0.45, 0.1),
    "open": (lambda: over("hh/oh_hh_open_vl3_rr1", 200), 2.2, 0.7),
    "tom-high-soft": (lambda: over("htom/oh_htom_center_vl8", 40), 0.8, 0.15),
    "tom-high": (lambda: over("htom/oh_htom_center_vl14", 40), 0.8, 0.15),
    "tom-low-soft": (lambda: over("ltom/oh_ltom_center_vl8", 30), 1.8, 0.4),
    "tom-low": (lambda: over("ltom/oh_ltom_center_vl14", 30), 1.8, 0.4),
    "crash": (lambda: over("crash/oh_crash_crash_vl3_rr1", 150), 3.4, 1.0),
    "sizzle": (lambda: over("crash/oh_crash_sizzle_vl3_rr1", 150), 3.0, 0.9),
    "crash-flat": (lambda: over("flatride/oh_flatride_crash_vl3", 150), 3.0, 0.9),
    "ride": (lambda: over("ride/oh_ride_ride_vl3_rr1", 150), 2.6, 0.9),
    "ride-flat": (lambda: over("flatride/oh_flatride_ride_vl2_rr1", 150), 2.6, 0.9),
    "bell": (lambda: over("ride/oh_ride_bell_vl2_rr1", 150), 2.4, 0.8),
    "clap": (lambda: begun(above(read(f"{KRINGEL}/KringelPercussion/clap.wav"), 150)), 0.3, 0.06),
    "tambourine": (lambda: hand("tambourine/Tamb1_Shake_rr1_Close", 300), 0.35, 0.08),
    "cowbell": (lambda: hand("cowbell/Cowbell1_Normal_v2_rr1_Close", 150), 0.4, 0.08),
    "vibraslap": (lambda: hand("vibraslap/Vibraslap1_1_Hit_71_127_rr1_Close", 150), 1.1, 0.2),
    "bongo-high": (lambda: hand("bongoh/BongoH_Hit1_v2_rr1_Close"), 0.4, 0.08),
    "bongo-low": (lambda: hand("bongol/BongoL_Hit1_v2_rr1_Close"), 0.5, 0.1),
    "conga-mute": (lambda: hand("conga/Conga_17_HitHM1_71_127_rr1_Close"), 0.55, 0.1),
    "conga": (lambda: hand("conga/Conga_22_HitN_51_100_rr1_Close"), 0.6, 0.1),
    "conga-low": (lambda: hand("tumba/Tumba_24_HitN_41_70_rr1_Close"), 0.7, 0.12),
    "agogo-high": (lambda: hand("agogo/Agogo_High_v2_rr1_Close", 150), 0.6, 0.12),
    "agogo-low": (lambda: hand("agogo/Agogo_Low_v2_rr1_Close", 150), 1.2, 0.3),
    "cabasa": (lambda: hand("cabasa/Cabasa1_Rub_v2_rr1_Close", 300), 0.25, 0.05),
    "shaker": (lambda: hand("shaker/LShaker_Shake1D_rr1_Close", 300), 0.45, 0.08),
    "whistle": (lambda: hand("whistle/Close_BallWhistle_Short-001", 300), 0.6, 0.08),
    "whistle-long": (lambda: hand("whistle/Close_BallWhistle_Long-001", 300), 1.45, 0.1),
    "guiro": (lambda: hand("guiro/Guiro_Fast_rr1_Close", 300), 0.4, 0.08),
    "guiro-long": (lambda: hand("guiro/Guiro_Med_rr1_Close", 300), 0.8, 0.1),
    "claves": (lambda: hand("claves/Claves1_Hit_v2_rr1_Close", 300), 0.25, 0.06),
    "triangle-mute": (lambda: hand("triangle/Triangle1_HitM_v1_rr1_Close", 300), 0.5, 0.1),
    "triangle": (lambda: hand("triangle/Triangle1_Hit_v2_rr1_Close", 300), 2.2, 0.7),
    "sleighbells": (lambda: hand("sleighbells/Sleighbells_Hit_rr1_Close", 300), 0.9, 0.2),
    "belltree": (lambda: hand("belltree/BellTree_Stroke_rr1_Close", 300), 3.0, 0.8),
}

# How loud each is beside a stroke on the snare of the same strength. Drums are set by their
# highest moment: a kick as high as the snare, toms a little under it. Everything else is set by
# what an ear makes of it, in decibels under the snare, as a kit sounds to somebody who sits at
# it: the hi-hat and the ride well under the drums, a crash nearly up with them.
BY_PEAK = {
    "kick-soft": 1.0,
    "kick": 1.0,
    "snare-ghost": 1.0,
    "snare-soft": 1.0,
    "snare": 1.0,
    "rimshot": 1.0,
    "tom-high-soft": 0.85,
    "tom-high": 0.85,
    "tom-low-soft": 0.85,
    "tom-low": 0.85,
}
BY_EAR = {
    "stick": -6,
    "hat": -12,
    "pedal": -13,
    "open": -10,
    "crash": -3,
    "sizzle": -4,
    "crash-flat": -4,
    "ride": -11,
    "ride-flat": -12,
    "bell": -9,
    "clap": -4,
    "tambourine": -9,
    "cowbell": -7,
    "vibraslap": -9,
    "bongo-high": -7,
    "bongo-low": -7,
    "conga-mute": -7,
    "conga": -7,
    "conga-low": -7,
    "agogo-high": -7,
    "agogo-low": -7,
    "cabasa": -9,
    "shaker": -9,
    "whistle": -9,
    "whistle-long": -9,
    "guiro": -9,
    "guiro-long": -9,
    "claves": -7,
    "triangle-mute": -9,
    "triangle": -9,
    "sleighbells": -9,
    "belltree": -9,
}
# The strengths of one drum are as loud as each other in the file: the stroke says how loud.
LIKE = {"hat-soft": "hat", "hat-again": "hat", "hat-hard": "hat"}

os.makedirs(DEST, exist_ok=True)
track = [np.zeros(int(LEAD * RATE))]
track[0][int(MARK * RATE)] = 0.5
at = len(track[0])
listed, said = {}, []
for name, (make, seconds, fade) in SOUNDS.items():
    x = cut(make(), seconds, fade)
    # Each as loud as the file takes: how loud it is beside the others is the app's to say.
    x = 0.9 * x / np.abs(x).max()
    begins = RATE // 2000
    x[:begins] *= np.linspace(0, 1, begins)
    listed[name] = [round(at / RATE, 4), round(len(x) / RATE, 4)]
    said.append((name, len(x) / RATE, loudness(x), int(np.argmax(np.abs(x))) / RATE))
    track += [x, np.zeros(int(GAP * RATE))]
    at += len(x) + int(GAP * RATE)
sound = np.concatenate(track)
wav = "/tmp/instrument-drums.wav"
sf.write(wav, sound, RATE, subtype="PCM_24")
mp3 = f"{DEST}/drums.mp3"
subprocess.run(
    ["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-codec:a", "libmp3lame", "-q:a", "0"]
    + ["-map_metadata", "-1", "-write_xing", "0", "-id3v2_version", "0", mp3],
    check=True,
)
# What the packing did: the file is read back, laid on what went in, and the difference measured.
back = subprocess.run(
    ["ffmpeg", "-loglevel", "error", "-i", mp3, "-f", "f32le", "-ac", "1", "-ar", str(RATE), "-"],
    check=True,
    capture_output=True,
).stdout
back = np.frombuffer(back, dtype=np.float32).astype(np.float64)
late = int(np.argmax(np.abs(back[: int(0.12 * RATE)]))) - int(MARK * RATE)
both = min(len(sound), len(back) - late)
lost = back[late : late + both] - sound[:both]
under = 20 * np.log10(np.sqrt((lost**2).mean()) / np.sqrt((sound[:both] ** 2).mean()))
print(f"drums: {len(listed)} sounds, {len(sound) / RATE:.1f} s, {os.path.getsize(mp3) / 1e3:.0f} kB,")
print(f"   the packing lies {-under:.0f} dB under the sound, the mark came {late} samples late")
heard = dict((name, loud) for name, _, loud, _ in said)
beside = lambda name: 20 * np.log10(heard[name] / heard["snare"])
for name, long, loud, peak in said:
    like = LIKE.get(name, name)
    share = BY_PEAK[like] if like in BY_PEAK else min(1.0, 10 ** ((BY_EAR[like] - beside(like)) / 20))
    listed[name].append(round(float(share), 3))
    print(f"   {name:14s} {long:4.2f} s, as high as the snare it is {beside(name):+5.1f} dB to an ear, loudest after {1000 * peak:3.0f} ms: taken at {share:.2f}")
# A firm stroke on the snare reaches four tenths of what a sound card takes at its highest moment,
# about as high as a note of the piano's tune. A drum is over in a moment, so to an ear it is
# quieter than that note: this much is said by the same measure as for the other instruments.
level = 0.4 / 0.9
quieter = 20 * np.log10(level * heard["snare"] / piano())
print(f"   level {level:.3f}: a firm stroke on the snare is {quieter:+.1f} dB to an ear beside an ordinary note of the piano")
with open(f"{DEST}/drums.json", "w") as file:
    json.dump({"level": round(float(level), 3), "seconds": round(len(sound) / RATE, 3), "sounds": listed}, file, separators=(",", ":"))
    file.write("\n")
