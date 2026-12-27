# Makes borrowed/choir/choir.mp3 and its list, notes.json: the choir that sings what is sung in a
# piece, on an "ah".
#
#   python scripts/choir.py <FluidR3_GM.sf2> borrowed/choir
#
# The recordings are the "Ahh Choir" of the sound collection Fluid, by Frank Wen and helpers, which
# is shared under the MIT licence. Ubuntu and Debian keep it as the package fluid-soundfont-gm. In
# it are fifteen notes of a choir, every third key from a bass's to a soprano's, each two or three
# seconds long and in two channels.
#
# Such a note is too short to be held, and it would be heard to come round again. So what is steady
# in it is carried on: pieces of it follow each other, each from another place and faded into the
# last one where their waves lie best on each other. Under each note its neighbour sings along, a
# little softer, brought to the same height and with left and right changed over: more singers, and
# no two groups of them alike. A stretch of that is made to run round, as in the other instruments
# (scripts/instruments.py), and how high each note really is goes into the list, for the app to
# play it in tune: the recordings lie up to two fifths of a half step too low.
#
# It needs numpy, scipy, soundfile and ffmpeg. The app itself needs none of this: the files it
# makes are kept in the repository.

import json
import os
import struct
import subprocess
import sys
from fractions import Fraction

import numpy as np
import soundfile as sf
from scipy.signal import correlate, resample_poly

SOUNDS, DEST = sys.argv[1:3]
RATE = 32000
# The number of the choir in the list of sounds that such collections share, counted from 0.
CHOIR = 52
# As in every file of an instrument: silence before each note, and one sample that stands alone at
# this moment, by which the app finds how far a coder has shifted the file.
GAP = 0.08
MARK = 0.02
LEAD = 0.15
# From here on a recorded note is steady, and pieces of it are faded into each other over so long.
STEADY = 0.45
FADE = 0.35
# The stretch that runs round, in seconds from a note's beginning, and what is kept after it.
TURNS = (1.0, 4.3)
AFTER = 0.25
# How loud the second group is beside the first.
BESIDE = 0.6


def blocks(data, at, end):
    """The parts of such a file: a name of four letters, a length, and what is in it."""
    while at < end - 7:
        long = struct.unpack("<I", data[at + 4 : at + 8])[0]
        yield bytes(data[at : at + 4]), at + 8, long
        at += 8 + long + (long & 1)


def recorded():
    """The notes of the choir: the key that each is meant for, and its two channels."""
    data = np.memmap(SOUNDS, np.uint8, "r")
    lists = {}
    for name, at, long in blocks(data, 12, len(data)):
        if name == b"LIST":
            lists |= {one: (a, n) for one, a, n in blocks(data, at + 4, at + long)}

    def rows(name, shape):
        at, long = lists[name]
        size = struct.calcsize(shape)
        return [struct.unpack(shape, data[at + i : at + i + size]) for i in range(0, long, size)]

    presets, instruments = rows(b"phdr", "<20sHHHIII"), rows(b"inst", "<20sH")
    ways = {
        "preset": (rows(b"pbag", "<HH"), rows(b"pgen", "<HH")),
        "instrument": (rows(b"ibag", "<HH"), rows(b"igen", "<HH")),
    }

    def zones(kind, first, last):
        bags, says = ways[kind]
        return [dict(says[bags[i][0] : bags[i + 1][0]]) for i in range(first, last)]

    heads = rows(b"shdr", "<20sIIIIIBbHH")
    start = lists[b"smpl"][0]
    i = next(i for i, one in enumerate(presets) if one[1] == CHOIR and one[2] == 0)
    chosen = next(z[41] for z in zones("preset", presets[i][3], presets[i + 1][3]) if 41 in z)
    notes = {}
    for zone in zones("instrument", instruments[chosen][1], instruments[chosen + 1][1]):
        if 53 not in zone:
            continue
        head = heads[zone[53]]
        assert head[5] == RATE
        x = np.frombuffer(data[start + 2 * head[1] : start + 2 * head[2]].tobytes(), np.int16)
        side = 0 if zone.get(17, 0) > 32767 else 1
        notes.setdefault(zone.get(58, head[6]), {})[side] = x / 32768.0
    out = []
    for key, sides in sorted(notes.items()):
        long = min(len(sides[0]), len(sides[1]))
        out.append((key, np.stack([sides[0][:long], sides[1][:long]], 1)))
    return out


def height(x, key):
    """How high a note of about this key really is: the middle of what sounds near its tone and near the two above it."""
    part = x[int(0.3 * RATE) :].mean(1)
    n = 1 << 19
    lines = np.abs(np.fft.rfft(part * np.hanning(len(part)), n)) ** 2
    about = 440 * 2 ** ((key - 69) / 12)
    for wide in (70, 45, 30):
        found = weight = 0.0
        for times, counts in ((1, 1.0), (2, 0.5), (3, 0.3)):
            low, high = (int(times * about * 2 ** (c / 1200) * n / RATE) for c in (-wide, wide))
            band = lines[low : high + 1]
            centre = (np.arange(low, high + 1) * band).sum() / band.sum() * RATE / n
            found += counts * band.sum() * (69 + 12 * np.log2(centre / times / 440))
            weight += counts * band.sum()
        about = 440 * 2 ** ((found / weight - 69) / 12)
    return found / weight


def ear(x):
    """What an ear makes of a sound: it hears low tones badly (the curve called A)."""
    f2 = np.fft.rfftfreq(len(x), 1 / RATE) ** 2
    curve = 1.2589 * 12194**2 * f2**2 / ((f2 + 20.6**2) * (f2 + 12194**2))
    curve /= np.sqrt((f2 + 107.7**2) * (f2 + 737.9**2))
    return np.fft.irfft(np.fft.rfft(x, axis=0) * (curve if x.ndim == 1 else curve[:, None]), len(x), axis=0)


def loudness(x):
    """How loud its steady middle is to an ear, both channels together."""
    return np.sqrt((ear(x)[int(0.35 * RATE) : int(1.55 * RATE)] ** 2).mean())


def swell(x, width):
    """How loud a sound is from moment to moment."""
    n = int(width * RATE)
    return np.sqrt(np.convolve((x**2).mean(1), np.ones(n) / n, mode="same"))


def fits(span, before):
    """How well each place of a sound lies on another one: 1 where they are the same."""
    lie = correlate(span, before, mode="valid")
    summed = np.concatenate([[0.0], np.cumsum(span**2)])
    power = summed[len(before) :] - summed[: -len(before)]
    return lie / np.sqrt(np.maximum(power, 1e-9) * (before**2).sum())


def ramps(n):
    """One sound goes and another one comes. They are different voices: their powers add up."""
    way = np.linspace(0, np.pi / 2, n)[:, None]
    return np.cos(way), np.sin(way)


def carried(x, seconds, chance):
    """A note as it was recorded, and then on and on out of what is steady in it."""
    n = int(FADE * RATE)
    down, up = ramps(n)
    loud = swell(x, 0.1)
    first = int(STEADY * RATE)
    end = int(np.nonzero(loud > 0.6 * np.median(loud[first:]))[0][-1]) - int(0.05 * RATE)
    out, last = x[:end].copy(), None
    # Where a piece may begin: so that something of it is left after it was faded in.
    latest = max(first + 1, min(end - n - int(0.5 * RATE), end - 2 * n))
    while len(out) < seconds * RATE:
        lie = fits(x[first : latest + n].mean(1), out[-n:].mean(1))
        # One of the three best places, and not the one of last time.
        picks = []
        for i in np.argsort(-lie):
            if all(abs(i - other) > 0.12 * RATE for other in picks) and (
                last is None or abs(i - last) > 0.15 * RATE
            ):
                picks.append(int(i))
            if len(picks) == 3:
                break
        last = picks[chance.integers(len(picks))] if picks else int(np.argmax(lie))
        piece = x[first + last : end]
        out[-n:] = out[-n:] * down + piece[:n] * up
        out = np.concatenate([out, piece[n:]])
    return out[: int(seconds * RATE)]


def faster(x, speed):
    share = Fraction(speed).limit_denominator(300)
    return resample_poly(x, share.denominator, share.numerator, axis=0)


def both(notes, i, chance):
    """A note, with its nearest neighbour brought to its height beside it."""
    seconds = TURNS[1] + AFTER + 0.1
    midi, x = notes[i]
    near = [j for j in (i - 1, i + 1) if 0 <= j < len(notes)]
    other, y = notes[min(near, key=lambda j: abs(notes[j][0] - midi))]
    speed = 2 ** ((midi - other) / 12)
    beside = faster(carried(y, seconds * speed + 0.2, chance), speed)[:, ::-1]
    n = int(seconds * RATE)
    return (carried(x, seconds, chance)[:n] + BESIDE * beside[:n]) / np.sqrt(1 + BESIDE**2)


def turning(x):
    """Makes a stretch of a note run round: its end is faded into what lies before its beginning."""
    n = int(FADE * RATE)
    a, b = (int(s * RATE) for s in TURNS)
    before = x[a - n : a]
    reach = int(0.3 * RATE)
    lie = fits(x[b - reach - n : b].mean(1), before.mean(1))
    b += int(np.argmax(lie)) - reach
    out = x[: b + int(AFTER * RATE)].copy()
    down, up = ramps(n)
    out[b - n : b] = x[b - n : b] * down + before * up
    # After the end comes what follows the beginning, so that a turn made a moment late is not heard.
    out[b:] = x[a : a + len(out) - b]
    ends = int(0.2 * RATE)
    out[-ends:] *= np.cos(np.linspace(0, np.pi / 2, ends))[:, None] ** 2
    return out, a, b, float(lie.max())


def decoded(path, channels):
    back = subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-i", path, "-f", "f32le", "-ac", str(channels)]
        + ["-ar", str(RATE), "-"],
        check=True,
        capture_output=True,
    ).stdout
    return np.frombuffer(back, dtype=np.float32).astype(np.float64).reshape(-1, channels)


def piano():
    """How loud the app's piano is at an ordinary stroke of its middle C (see scripts/instruments.py)."""
    folder = f"{DEST}/../piano"
    note = min(json.load(open(f"{folder}/notes.json"))["notes"], key=lambda one: abs(one["midi"] - 60))
    start = int(note["at"] * RATE) + 1105
    heard = ear(decoded(f"{folder}/piano.mp3", 1)[start : start + int(note["long"] * RATE), 0])
    n = int(0.1 * RATE)
    return 2.5 * 0.28 * np.sqrt(np.convolve(heard**2, np.ones(n) / n, mode="same")).max()


chance = np.random.default_rng(5)
notes = [(height(x, key - 0.2), x / loudness(x)) for key, x in recorded()]
track = [np.zeros((int(LEAD * RATE), 2))]
track[0][int(MARK * RATE)] = 0.5
at = len(track[0])
listed = []
for i, (midi, _) in enumerate(notes):
    x, a, b, lies = turning(both(notes, i, chance))
    x /= loudness(x)
    # (Measured once more: the neighbour sings along now.)
    midi = height(x, midi)
    begins = RATE // 1000
    x[:begins] *= np.linspace(0, 1, begins)[:, None]
    heard = swell(x, 0.03)
    rises = int(np.argmax(heard > 0.5 * np.median(heard[RATE // 2 : RATE * 3 // 2]))) / RATE
    listed.append(
        {
            "midi": round(float(midi), 4),
            "at": round(at / RATE, 4),
            "long": round(len(x) / RATE, 4),
            "turn": [round(a / RATE, 5), round(b / RATE, 5)],
            **({"rises": round(rises, 3)} if rises > 0.02 else {}),
        }
    )
    cents = 100 * (midi - round(midi))
    print(f"   key {midi:.2f} ({cents:+.0f} cents), speaks after {1000 * rises:.0f} ms, ", end="")
    print(f"runs round from {b / RATE:.2f} s to {a / RATE:.2f} s (waves lie {lies:.2f} on each other)")
    track += [x, np.zeros((int(GAP * RATE), 2))]
    at += len(x) + int(GAP * RATE)
sound = np.concatenate(track)
whole = 0.9 / np.abs(sound[int(LEAD * RATE) :]).max()
sound[int(LEAD * RATE) :] *= whole
os.makedirs(DEST, exist_ok=True)
wav, mp3 = "/tmp/choir-packed.wav", f"{DEST}/choir.mp3"
sf.write(wav, sound, RATE, subtype="PCM_24")
subprocess.run(
    ["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-codec:a", "libmp3lame", "-q:a", "2"]
    + ["-map_metadata", "-1", "-write_xing", "0", "-id3v2_version", "0", mp3],
    check=True,
)
back = decoded(mp3, 2)
late = int(np.argmax(np.abs(back[: int(0.12 * RATE), 0]))) - int(MARK * RATE)
long = min(len(sound), len(back) - late)
lost = back[late : late + long] - sound[:long]
under = 20 * np.log10(np.sqrt((lost**2).mean()) / np.sqrt((sound[:long] ** 2).mean()))
print(f"{len(listed)} notes, {len(sound) / RATE:.1f} s, {os.path.getsize(mp3) / 1e3:.0f} kB,")
print(f"the packing lies {-under:.0f} dB under the sound, the mark came {late} samples late")
level = min(2.5, piano() / whole / 0.28 * 0.6)
print(f"an ordinary note of it reaches {level * 0.28 * 0.9:.2f} at its highest (1 is all a sound card takes)")
out = {"kind": "held", "level": round(float(level), 3), "seconds": round(len(sound) / RATE, 3), "notes": listed}
with open(f"{DEST}/notes.json", "w") as file:
    json.dump({"choir": out}, file, separators=(",", ":"))
    file.write("\n")
