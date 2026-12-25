# Makes borrowed/piano/piano.mp3 and its list, notes.json: the piano that the app plays.
#
#   python scripts/piano.py <clone of sfzinstruments/SalamanderGrandPiano> borrowed/piano
#
# Alexander Holm recorded every third key of a grand piano, each at sixteen
# strengths. One strength is enough here. What this script does to it: one
# channel, the sound from its first moment on, a shorter end, no key louder than
# the ones beside it, and all of them one after the other in one file. How high
# each one is goes into the list, for the app to play it in tune.
# It needs numpy, scipy, soundfile and ffmpeg. The app itself needs none of
# this: the files it makes are kept in the repository.

import json
import subprocess
import sys

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

SOURCE, DEST = sys.argv[1:3]
STRENGTH = 9
RATE = 32000
# Silence before each note, in seconds: a coder smears a little of a stroke into what lies before it.
GAP = 0.08

NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
KEYS = range(21, 109, 3)


def long(key):
    """How many seconds of a key are kept. High strings are short and fall silent sooner."""
    return float(np.interp(key, [21, 45, 60, 72, 84, 96, 108], [6.5, 6, 5, 4, 2.6, 1.5, 1]))


def loudness(x, rate):
    """How loud the first moments of a note are to an ear, which hears low tones badly (the curve called A)."""
    part = x[int(0.02 * rate) : int(0.62 * rate)]
    f2 = np.fft.rfftfreq(len(part), 1 / rate) ** 2
    ear = 1.2589 * 12194**2 * f2**2 / ((f2 + 20.6**2) * (f2 + 12194**2))
    ear /= np.sqrt((f2 + 107.7**2) * (f2 + 737.9**2))
    return np.sqrt((np.fft.irfft(np.fft.rfft(part) * ear, len(part)) ** 2).mean())


def height(x, rate, key):
    """How high a note really is, from its lowest overtones, in keys."""
    part = x[int(0.12 * rate) : int(min(len(x) / rate, 1.6) * rate)]
    n = 1 << 19
    lines = np.abs(np.fft.rfft(part * np.hanning(len(part)), n))
    found, weight = 0.0, 0.0
    # The lowest strings hardly sound their first tone. A string's overtones lie a little too high: the second counts less.
    for times, counts in [(1, 1.0), (2, 0.35)] if key >= 45 else [(2, 1.0), (3, 0.5)]:
        hz = times * 440 * 2 ** ((key - 69) / 12)
        low, high = (int(hz * 2 ** (cents / 1200) * n / rate) for cents in (-60, 60))
        at = low + int(np.argmax(lines[low:high]))
        a, b, c = np.log(lines[at - 1 : at + 2])
        exact = (at + 0.5 * (a - c) / (a - 2 * b + c)) * rate / n
        loud = counts * lines[at]
        found += loud * (69 + 12 * np.log2(exact / times / 440))
        weight += loud
    return found / weight


def begun(x):
    """When a note gets loud. The app finds by this how far a decoder has shifted everything."""
    return int(np.argmax(np.abs(x) > 0.1 * np.abs(x[: int(0.4 * RATE)]).max()))


# How loud each key should be to an ear, against the one in the middle. The recorded ones jump by
# up to eight decibels from one to the next, which a tune would stumble over.
EVEN = lambda key: np.interp(key, [21, 48, 60, 78, 90, 99, 108], [0.8, 0.9, 1, 1, 0.8, 0.5, 0.3])

track, notes = [np.zeros(int(GAP * RATE))], []
at = len(track[0])
for key in KEYS:
    name = f"{NAMES[key % 12]}{key // 12 - 1}"
    x, rate = sf.read(f"{SOURCE}/Samples/{name}v{STRENGTH}.flac")
    x = x.mean(1)
    x = resample_poly(x, RATE // 1000, rate // 1000)
    first = int(np.argmax(np.abs(x) > 0.02 * np.abs(x).max()))
    x = x[max(0, first - RATE // 500) :]
    midi = height(x, RATE, key)
    x *= EVEN(key) / loudness(x[begun(x) :], RATE)
    x = x[: int(long(key) * RATE)]
    ends = int(0.35 * len(x))
    x[-ends:] *= np.cos(np.linspace(0, np.pi / 2, ends)) ** 2
    begins = RATE // 1000
    x[:begins] *= np.linspace(0, 1, begins)
    note = {"midi": midi, "at": at / RATE, "hits": begun(x) / RATE, "long": len(x) / RATE}
    notes.append({name: round(float(value), 4) for name, value in note.items()})
    track += [x, np.zeros(int(GAP * RATE))]
    at += len(x) + int(GAP * RATE)
sound = np.concatenate(track)
whole = 0.9 / np.abs(sound).max()
sound *= whole
sf.write("/tmp/piano.wav", sound, RATE, subtype="PCM_24")
subprocess.run(
    ["ffmpeg", "-y", "-loglevel", "error", "-i", "/tmp/piano.wav", "-codec:a", "libmp3lame", "-q:a", "3"]
    + ["-map_metadata", "-1", "-write_xing", "0", "-id3v2_version", "0", f"{DEST}/piano.mp3"],
    check=True,
)
with open(f"{DEST}/notes.json", "w") as out:
    json.dump({"seconds": round(len(sound) / RATE, 3), "notes": notes}, out)
    out.write("\n")
for key, one in zip(KEYS, notes):
    print(key, one, "%.1f cents" % (100 * (one["midi"] - key)))
# LEVEL in src/audio/piano.ts is 0.058 (how loud the middle keys of the app's own tones are at an
# ordinary stroke) divided by this and by that stroke, 0.28.
print("%.1f s, the middle key is %.4f loud" % (len(sound) / RATE, whole))
