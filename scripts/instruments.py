# Makes borrowed/instruments/<name>.mp3 and their list, notes.json: the instruments that the app
# plays beside its piano.
#
#   python scripts/instruments.py <VSCO-2-CE> <VCSL> <spanish-classical-guitar> borrowed/instruments [name ...]
#
# The three folders are clones of github.com/sgossner/VSCO-2-CE, github.com/sgossner/VCSL and
# github.com/freepats/spanish-classical-guitar. All three give their recordings away without any
# condition (CC0). What this script does to them: one loudness of each instrument, about every
# third key, one channel, the sound from its first moment on, no key louder than the ones beside
# it, and all keys of an instrument one after the other in one file. How high each one really is
# goes into the list, for the app to play it in tune.
#
# A bowed or blown note can be held longer than its recording. So a stretch in the middle of each
# such note is made to run round: its end is faded into what lies before its beginning, at a
# place where the two waves lie on each other, and the list says where the stretch is.
#
# It needs numpy, scipy, soundfile and ffmpeg. The app itself needs none of this: the files it
# makes are kept in the repository.

import json
import os
import re
import subprocess
import sys

import numpy as np
import soundfile as sf
from scipy.signal import correlate, resample_poly

VSCO, VCSL, GUITAR, DEST = sys.argv[1:5]
ONLY = sys.argv[5:]
RATE = 32000
# Silence before each note, in seconds: a coder smears a little of a note into what lies before it.
GAP = 0.08
# One sample that stands alone at this moment of every file, and the silence it stands in. Coders
# put a moment of silence before everything, and not all of them the same: the app finds by this
# how far a file was shifted.
MARK = 0.02
LEAD = 0.15

WINDS = "Aerophones/Edge-blown Aerophones"
# name: how it sounds (held as long as the key is down, or struck and dying away), where its
# recordings lie, and which of them are taken.
INSTRUMENTS = {
    "violin": ("held", f"{VSCO}/Strings/Solo Violin/Arco Vib", r"_f\.wav$"),
    "viola": ("held", f"{VSCO}/Strings/Viola Section/susvib", r"_v2_1\.wav$"),
    "cello": ("held", f"{VSCO}/Strings/Cello Section/susvib", r"_v3_1\.wav$"),
    "bass": ("held", f"{VSCO}/Strings/Solo Contrabass/SusVib", r"_v3_rr1\.wav$"),
    "flute": ("held", f"{VSCO}/Woodwinds/Flute/susvib", r"_v1_1\.wav$"),
    "oboe": ("held", f"{VSCO}/Woodwinds/Oboe/Sus", r"_v1_Main\.wav$"),
    "clarinet": ("held", f"{VSCO}/Woodwinds/Clarinet/susLong", r"_v2_rr1_sum\.wav$"),
    "bassoon": ("held", f"{VSCO}/Woodwinds/Bassoon/sus", r"_v2_1\.wav$"),
    "trumpet": ("held", f"{VSCO}/Brass/Trumpet/sus", r"_v1_rr1\.wav$"),
    "horn": ("held", f"{VSCO}/Brass/F Horn/sus", r"_v1_1\.wav$"),
    "trombone": ("held", f"{VSCO}/Brass/Tenor Trombone/sus", r"_v2_1\.wav$"),
    "tuba": ("held", f"{VSCO}/Brass/Tuba/sus", r"_v1_rr1_Mid\.wav$"),
    "saxophone": ("held", f"{VCSL}/Aerophones/Reed Aerophones/Tenor Saxophone/Non-Vibrato", r"_vl2_rr1\.wav$"),
    "recorder": ("held", f"{VCSL}/{WINDS}/Baroque Alto Recorder/Sustain", r"_rr1_Main\.wav$"),
    "organ": ("held", f"{VCSL}/{WINDS}/Pipe Organ/Loud", r"\.wav$"),
    "guitar": ("struck", f"{GUITAR}/samples", r"^(?![A-G]#?1\.|C#?2\.).*\.flac$"),
    "harp": ("struck", f"{VCSL}/Chordophones/Composite Chordophones/Concert Harp", r"_f1\.wav$"),
    "harpsichord": ("struck", f"{VCSL}/Chordophones/Zithers/Harpsichord, Italian/Sustains/stop1", r"\.wav$"),
    "marimba": ("struck", f"{VSCO}/Percussion/Marimba", r"\.wav$"),
    "xylophone": ("struck", f"{VSCO}/Percussion/Xylo", r"\.wav$"),
    "glockenspiel": ("struck", f"{VSCO}/Percussion/Glock", r"\.wav$"),
    "vibraphone": ("struck", f"{VCSL}/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets", r"_v2_rr1_Main\.wav$"),
    "pluckedbass": ("struck", f"{VSCO}/Strings/Solo Contrabass/Pizz", r"_v1_rr1\.wav$"),
    "kettledrums": ("struck", f"{VCSL}/Membranophones/Struck Membranophones/Timpani 1/Hit", r"_v4_rr1_Sum\.wav$"),
}
# Bars of wood and metal do not sound their overtones where a string's or a pipe's lie.
BARS = {"marimba", "xylophone", "glockenspiel", "vibraphone"}
# Where a note's shape misleads by octaves (a soft pluck is mostly thump), the octave in the file's
# name is believed instead: so many octaves lie between how this library counts and a piano's keys.
OCTAVES = {"pluckedbass": 2}
# The files of the five kettledrums do not say which notes they are. What is heard as a kettledrum's
# note is the tone with which three others make 1 : 1.5 : 2 : 2.4. It was looked up in each.
HEIGHTS = {"Timpani1": 41.53, "Timpani2": 46.84, "Timpani3": 49.54, "Timpani4": 52.48, "Timpani5": 54.62}

NAMED = re.compile(r"(?:^|_)([A-G])(#?)(-?\d)(?:_|\.|$)")
STEPS = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def named(file):
    """Which of the twelve notes a file says it is. Its octave is not believed: the libraries count octaves in two ways."""
    letter, sharp, _ = NAMED.search(file).groups()
    return (STEPS[letter] + (1 if sharp else 0)) % 12


def period(x, low=27.0, high=5000.0, width=8192):
    """How many vibrations a second a sound makes, by where it best lies on itself when shifted (the way called YIN)."""
    most = int(RATE / low)
    width = min(width, len(x) - most - 1)
    x = x[: width + most].astype(np.float64)
    n = 1 << int(np.ceil(np.log2(width + most + 1)))
    lies = np.fft.irfft(np.conj(np.fft.rfft(x[:width], n)) * np.fft.rfft(x, n), n)[: most + 1]
    summed = np.concatenate([[0.0], np.cumsum(x**2)])
    shifts = np.arange(most + 1)
    apart = summed[width] + summed[width + shifts] - summed[shifts] - 2 * lies
    apart[0] = 0
    evened = np.concatenate([[1.0], apart[1:] * shifts[1:] / np.maximum(np.cumsum(apart[1:]), 1e-12)])
    least = max(2, int(RATE / high))
    at = None
    for shift in range(least, most):
        if evened[shift] < 0.12:
            while shift + 1 < most and evened[shift + 1] < evened[shift]:
                shift += 1
            at = shift
            break
    if at is None:
        at = least + int(np.argmin(evened[least:most]))
    a, b, c = evened[at - 1 : at + 2]
    bend = a - 2 * b + c
    return RATE / (at + (0.5 * (a - c) / bend if bend else 0))


def height(x, kind, is_bar, says, near=None):
    """How high a note really is, in keys: about, from its shape, and then exactly, from where its lowest tones lie."""
    start = int((0.05 if kind == "struck" else 0.3) * RATE)
    part = x[start : start + int(1.5 * RATE)]
    if len(part) < RATE // 4:
        part = x[len(x) // 5 :]
    about = period(part) if near is None else 440 * 2 ** ((near - 69) / 12)
    n = 1 << 19
    lines = np.abs(np.fft.rfft(part * np.hanning(len(part)), n)) ** 2
    if is_bar:
        # A bar's overtones do not lie where a string's do, and its shape can mislead by an octave:
        # then nothing sounds where the tone is said to be, and a great deal an octave above.
        def line(hz):
            low, high = (int(hz * 2 ** (cents / 1200) * n / RATE) for cents in (-60, 60))
            return lines[low:high].max()

        if line(2 * about) > 16 * line(about):
            about *= 2
        if round(69 + 12 * np.log2(about / 440)) % 12 != says:
            # Still not what the file is called: a bar's lowest tone is its loudest.
            low, high = int(200 * n / RATE), int(6000 * n / RATE)
            about = (low + int(np.argmax(lines[low:high]))) * RATE / n
    # The middle of what sounds near the tone, and near the one an octave above. Whatever else
    # lies there (the thump of a pluck, hiss) pulls that middle towards where it was looked for:
    # so it is looked for again around what was found, more narrowly each time.
    for wide in (70, 45, 30):
        found, weight = 0.0, 0.0
        for times, counts in [(1, 1.0)] if is_bar else [(1, 1.0), (2, 0.35)]:
            hz = times * about
            if hz * 2 ** (wide / 1200) >= RATE / 2:
                continue
            low, high = (int(hz * 2 ** (cents / 1200) * n / RATE) for cents in (-wide, wide))
            band = lines[low : high + 1]
            centre = float((np.arange(low, high + 1) * band).sum() / band.sum()) * RATE / n
            found += counts * band.sum() * (69 + 12 * np.log2(centre / times / 440))
            weight += counts * band.sum()
        about = 440 * 2 ** ((found / weight - 69) / 12)
    return found / weight


def loudness(x, kind):
    """
    How loud a note is to an ear, which hears low tones badly (the curve called A): a held note
    by its steady middle, a struck one by its loudest tenth of a second, however soon it is over.
    """
    f2 = np.fft.rfftfreq(len(x), 1 / RATE) ** 2
    ear = 1.2589 * 12194**2 * f2**2 / ((f2 + 20.6**2) * (f2 + 12194**2))
    ear /= np.sqrt((f2 + 107.7**2) * (f2 + 737.9**2))
    heard = np.fft.irfft(np.fft.rfft(x) * ear, len(x))
    if kind == "held":
        return np.sqrt((heard[int(0.3 * RATE) : int(1.3 * RATE)] ** 2).mean())
    return swell(heard, 0.1).max()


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
    return 2.5 * 0.28 * loudness(back[start : start + int(note["long"] * RATE)], "struck")


def swell(x, width=0.05):
    """How loud a sound is from moment to moment."""
    n = int(width * RATE)
    return np.sqrt(np.convolve(x**2, np.ones(n) / n, mode="same"))


def read(path):
    x, rate = sf.read(path, always_2d=True)
    x = x.mean(1)
    return resample_poly(x, RATE // 1000, rate // 1000) if rate != RATE else x


def hiss(x):
    """
    How far the noise of a recording lies under its tone, in decibels, at the least. A tone is a
    few narrow lines, and what lies between them from 1 to 8 kHz is the room, the breath and the
    microphone: half of all that lies there is quieter than the middle value, which is taken.
    """
    part = x[int(0.3 * RATE) : int(1.8 * RATE)]
    lines = np.abs(np.fft.rfft(part * np.hanning(len(part)))) ** 2
    at = np.fft.rfftfreq(len(part), 1 / RATE)
    between = (at > 1000) & (at < 8000)
    noise = np.median(lines[between]) / np.log(2) * between.sum()
    return 10 * np.log10(noise / lines.sum())


def struck(x):
    """A note that dies away: kept until it is forty decibels under its loudest moment, and no longer than 4.5 seconds."""
    loud = swell(x)
    peak = int(np.argmax(loud))
    under = np.nonzero(loud[peak:] < 0.01 * loud[peak])[0]
    end = peak + (int(under[0]) if len(under) else len(x) - peak)
    x = x[: max(int(0.5 * RATE), min(end, int(4.5 * RATE), len(x)))].copy()
    ends = int(0.3 * len(x))
    x[-ends:] *= np.cos(np.linspace(0, np.pi / 2, ends)) ** 2
    return x, None


def held(x, hz):
    """A note that is held: its beginning, and a stretch that runs round for as long as the key stays down."""
    loud = swell(x)
    steady = np.median(loud[int(0.3 * RATE) : max(int(0.4 * RATE), len(x) // 2)])
    lasting = np.nonzero(loud > 0.6 * steady)[0]
    last = int(lasting[-1]) - int(0.1 * RATE)
    fade = int(0.2 * RATE)
    a = int(0.7 * RATE)
    b = min(last, int(3.0 * RATE))
    if b - a < int(0.8 * RATE):
        # Too short to run round: it is kept as it is and ends where it ends.
        x = x[: min(len(x), int(3.2 * RATE))].copy()
        ends = int(0.15 * RATE)
        x[-ends:] *= np.cos(np.linspace(0, np.pi / 2, ends)) ** 2
        return x, None
    # The end of the stretch is moved back by up to a third of a second, to where the wave before
    # it lies best on the wave before the beginning: a player's hand sways the tone some six times
    # a second, and both the wave and the sway should meet.
    before = x[a - fade : a]
    reach = min(int(0.33 * RATE), b - a - int(0.6 * RATE))
    span = x[b - reach - fade : b]
    lie = correlate(span, before, mode="valid")
    summed = np.concatenate([[0.0], np.cumsum(span**2)])
    power = np.sqrt(np.maximum(summed[fade:] - summed[:-fade], 1e-18))
    fits = lie / (power * (np.linalg.norm(before) + 1e-12))
    best = int(np.argmax(fits))
    lies = float(fits[best])
    b = b - reach + best
    out = x[: b + int(0.25 * RATE)].copy()
    # Waves that lie on each other are faded straight, others by their power.
    ramp = np.linspace(0, 1, fade)
    down, up = (1 - ramp, ramp) if lies > 0.5 else (np.cos(ramp * np.pi / 2), np.sin(ramp * np.pi / 2))
    out[b - fade : b] = x[b - fade : b] * down + before * up
    # After the end comes what follows the beginning, so that a turn made a moment late is not heard.
    after = out[b:]
    after[:] = x[a : a + len(after)]
    ends = int(0.2 * RATE)
    out[-ends:] *= np.cos(np.linspace(0, np.pi / 2, ends)) ** 2
    return out, (a, b, lies)


def pack(name):
    kind, folder, which = INSTRUMENTS[name]
    heights = {f: HEIGHTS.get(f.split("_")[0]) for f in os.listdir(folder)}
    files = sorted(f for f in heights if re.search(which, f) and (heights[f] or NAMED.search(f)))
    taken = []
    for file in files:
        x = read(f"{folder}/{file}")
        # From its first moment on. A held note begins softly, and is taken a little later.
        first = int(np.argmax(np.abs(x) > (0.02 if kind == "struck" else 0.04) * np.abs(x).max()))
        x = x[max(0, first - RATE // 500) :]
        floor = hiss(x) if kind == "held" else 0.0
        near = None
        if name in OCTAVES:
            near = 12 * (int(NAMED.search(file).group(3)) + OCTAVES[name]) + named(file)
        midi = heights[file] or height(x, kind, name in BARS, named(file), near)
        if not heights[file] and round(midi) % 12 != named(file):
            print(f"   ! {file} sounds as key {midi:.2f}, which its name does not say: left out")
            continue
        taken.append((midi, file, x, floor))
    taken.sort(key=lambda one: one[0])
    # About every third key is enough: the app runs a note a little faster or slower for the keys between.
    kept = []
    for one in taken:
        if not kept or one[0] - kept[-1][0] > 2.4 or one is taken[-1]:
            if kept and one is taken[-1] and one[0] - kept[-1][0] < 1.2:
                kept.pop()
            kept.append(one)
    track = [np.zeros(int(LEAD * RATE))]
    track[0][int(MARK * RATE)] = 0.5
    at = len(track[0])
    notes, said = [], []
    for midi, file, x, floor in kept:
        hz = 440 * 2 ** ((midi - 69) / 12)
        x, turn = struck(x) if kind == "struck" else held(x, hz)
        x = x / loudness(x, kind)
        begins = RATE // 1000
        x[:begins] *= np.linspace(0, 1, begins)
        note = {"midi": round(float(midi), 4), "at": round(at / RATE, 4), "long": round(len(x) / RATE, 4)}
        if turn:
            note["turn"] = [round(turn[0] / RATE, 5), round(turn[1] / RATE, 5)]
        # How long it takes to speak: until it is half as loud as it will be. A bow and a breath
        # take their time, and the app begins such a note that much before its beat.
        heard = swell(x, 0.01)
        full = np.median(heard[RATE // 2 : RATE * 3 // 2]) if kind == "held" and len(x) > RATE else heard.max()
        rises = int(np.argmax(heard > 0.5 * full)) / RATE
        if rises > 0.02:
            note["rises"] = round(rises, 3)
        notes.append(note)
        said.append((midi, file, floor, turn[2] if turn else None, len(x) / RATE))
        track += [x, np.zeros(int(GAP * RATE))]
        at += len(x) + int(GAP * RATE)
    sound = np.concatenate(track)
    loudest = np.abs(sound[int(LEAD * RATE) :]).max()
    whole = 0.9 / loudest
    sound[int(LEAD * RATE) :] *= whole
    wav = f"/tmp/instrument-{name}.wav"
    sf.write(wav, sound, RATE, subtype="PCM_24")
    mp3 = f"{DEST}/{name}.mp3"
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
    print(f"{name}: {len(notes)} notes of {len(files)}, {len(sound) / RATE:.1f} s, {os.path.getsize(mp3) / 1e3:.0f} kB,")
    print(f"   the packing lies {-under:.0f} dB under the sound, the mark came {late} samples late")
    for midi, file, floor, lies, long in said:
        turn = "" if lies is None else f", runs round (waves lie {lies:.2f} on each other)"
        noise = f", noise {floor:.0f} dB" if floor else ""
        print(f"   key {midi:6.2f} ({100 * (midi - round(midi)):+3.0f} cents) {long:.1f} s{noise}{turn}  {file}")
    # `level` makes an ordinary note as loud as the piano's. A held note keeps its loudness, where
    # a struck one is at its loudest for a moment only, and so is given less. And none is turned
    # up further than the piano is (2.5): an ear hears low tones badly, but a sound card does not.
    level = min(2.5, PIANO / whole / 0.28 * (0.6 if kind == "held" else 1.0))
    print(f"   an ordinary note of it reaches {level * 0.28 * 0.9:.2f} at its highest (1 is all a sound card takes)")
    return {"kind": kind, "level": round(float(level), 3), "seconds": round(len(sound) / RATE, 3), "notes": notes}


os.makedirs(DEST, exist_ok=True)
PIANO = piano()
listed = f"{DEST}/notes.json"
out = json.load(open(listed)) if os.path.exists(listed) else {}
for name in ONLY or INSTRUMENTS:
    out[name] = pack(name)
with open(listed, "w") as file:
    json.dump({name: out[name] for name in INSTRUMENTS if name in out}, file, separators=(",", ":"))
    file.write("\n")
