# Makes borrowed/instruments/<name>.flac and their list, notes.json: the instruments that the app
# plays beside its piano.
#
#   python scripts/instruments.py <VSCO-2-CE> <VCSL> <spanish-classical-guitar> borrowed/instruments [name ...]
#
# The three folders are clones of github.com/sgossner/VSCO-2-CE, github.com/sgossner/VCSL and
# github.com/freepats/spanish-classical-guitar. All three give their recordings away without any
# condition (CC0). What this script does to them: one loudness of each instrument, about every
# third key, one channel, the sound from its first moment on, no key louder than the ones beside
# it, and all keys of an instrument one after the other in one file. How high each one really is
# goes into the list, for the app to play it in tune. Of the guitar every key is kept, so that a
# string that is struck again and again is not one and the same recording.
#
# A bowed or blown note can be held longer than its recording. So a stretch in the middle of each
# such note is made to run round: its end is faded into what lies before its beginning, at a
# place where the two waves lie on each other, and the list says where the stretch is.
#
# The players of an orchestra have more: each held note has its own ending, for a room and a string
# ring on when a player stops, and there are short strokes, each key twice. Some are kept a second
# time as they sound when they are played softly, or hard, in a file of its own.
#
# Every key was recorded by itself, and no two came out alike: one is brighter, the next one seems
# to stand further away. In a tune that leaps this is heard as somebody else who goes on. So the
# colour of each is brought near to that of the keys around it, and all are as loud to an ear.
#
# It needs numpy, scipy and soundfile. The app itself needs none of this: the files it makes are
# kept in the repository. They are packed without loss (FLAC): what comes out of them is what went
# in, sixteen bits deep and at the rate of the recordings.

import json
import os
import re
import sys

# (Many small sums: they are done sooner by one worker than by several who wait for each other.)
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")

import numpy as np
import soundfile as sf
from scipy.ndimage import uniform_filter1d
from scipy.signal import butter, correlate, resample_poly, sosfilt, sosfiltfilt

VSCO, VCSL, GUITAR, DEST = sys.argv[1:5]
ONLY = sys.argv[5:]
RATE = 44100
# Silence before each note, in seconds.
GAP = 0.08
# One sample that stands alone at this moment of every file, and the silence it stands in. There
# are ways to pack a sound that put a moment of silence before everything, and not all of them the
# same: the app finds by this how far a file was shifted.
MARK = 0.02
LEAD = 0.15

WINDS = "Aerophones/Edge-blown Aerophones"
# name: how it sounds (held as long as the key is down, or struck and dying away), where its
# recordings lie, and which of them are taken.
INSTRUMENTS = {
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
# Of these every key is kept.
WHOLE = {"guitar"}
# The players of an orchestra: in how many channels, where their held notes lie and where their
# short strokes, and which of them are taken. Where several are named, the later ones only fill the
# gaps that the first leaves. With "-soft" or "-loud" behind it stands the same player's other way.
# (Of the one violin by itself there are no short strokes.)
ORCHESTRA = {
    "violin": (1, "Strings/Solo Violin", "Arco Vib", [r"_f\.wav$"], None, []),
    # (Another violin, for whoever plays beside the first: the same keys played once more, softly. It
    # takes a second to speak, so its strokes are the beginnings of the first one's notes.)
    "violin-2": (1, "Strings/Solo Violin", "Arco Vib", [r"_p\.wav$"], "Arco Vib", [r"_f\.wav$"]),
    "violins": (2, "Strings/Violin Section", "susVib", [r"_v2\.wav$"], "Spic", [r"_v2_rr\d\.wav$"]),
    "viola": (2, "Strings/Viola Section", "susvib", [r"_v2_1\.wav$"], "spic", [r"_v2_rr\d\.wav$"]),
    "cello": (2, "Strings/Cello Section", "susvib", [r"_v3_1\.wav$"], "spic", [r"_v2_RR\d\.wav$"]),
    "bass": (1, "Strings/Solo Contrabass", "SusVib", [r"_v3_rr1\.wav$"], "Spic", [r"_v3_rr\d\.wav$", r"_v1_rr\d\.wav$"]),
    "flute": (1, "Woodwinds/Flute", "susvib", [r"_v1_1\.wav$"], "stac", [r"_v2_rr\d\.wav$"]),
    "oboe": (1, "Woodwinds/Oboe", "Vib", [r"_v3_Main\.wav$"], "Stacc", [r"_v3_rr\d_Main\.wav$"]),
    "clarinet": (1, "Woodwinds/Clarinet", "susLong", [r"_v2_rr1_sum\.wav$"], "stac", [r"_v2_rr\d_sum\.wav$"]),
    "bassoon": (1, "Woodwinds/Bassoon", "sus", [r"_v2_1\.wav$"], "stac", [r"_v2_rr\d\.wav$"]),
    "trumpet": (1, "Brass/Trumpet", "sus", [r"_v1_rr1\.wav$"], "stac", [r"_v1_rr\d\.wav$"]),
    "horn": (1, "Brass/F Horn", "sus", [r"_v3_1\.wav$", r"_v1_1\.wav$"], "stac", [r"_v3_rr\d\.wav$", r"_v2_rr\d\.wav$"]),
    "trombone": (1, "Brass/Tenor Trombone", "sus", [r"_v2_1\.wav$"], "stac", [r"_v2_rr\d\.wav$"]),
    "tuba": (1, "Brass/Tuba", "sus", [r"_v2_rr1_Mid\.wav$", r"_v1_rr1_Mid\.wav$"], "stac", [r"_v2_rr[12]_Sum\.wav$"]),
    "violins-soft": (2, "Strings/Violin Section", "susVib", [r"_v1\.wav$"], "Spic", [r"_v1_rr\d\.wav$"]),
    "viola-soft": (2, "Strings/Viola Section", "susvib", [r"_v1_1\.wav$"], "spic", [r"_v1_rr\d\.wav$"]),
    "cello-soft": (2, "Strings/Cello Section", "susvib", [r"_v1_1\.wav$"], "spic", [r"_v1_RR\d\.wav$"]),
    "bass-soft": (1, "Strings/Solo Contrabass", "SusVib", [r"_v1_rr1\.wav$"], "Spic", [r"_v1_rr\d\.wav$"]),
    "oboe-soft": (1, "Woodwinds/Oboe", "Vib", [r"_v1_Main\.wav$"], "Stacc", [r"_v1_rr\d_Main\.wav$"]),
    "horn-soft": (1, "Brass/F Horn", "sus", [r"_v3_1\.wav$", r"_v1_1\.wav$"], "stac", [r"_v3_rr\d\.wav$", r"_v2_rr\d\.wav$"]),
    "trumpet-loud": (1, "Brass/Trumpet", "sus", [r"_v3_rr1\.wav$"], "stac", [r"_v3_rr\d\.wav$"]),
}
# Strings that play softly take more than a second to come to their voice. Nobody waits for that:
# the app lays a short stroke over a held note and takes it up in its middle, so only that is kept.
FROM_THE_MIDDLE = {"violin-2", "violins-soft", "viola-soft", "cello-soft", "bass-soft"}
# When a bow takes a string its wood knocks: at a violin that lies about 240 Hz, far below most of
# its notes. Once in a slow note it belongs to it. With every one of eight notes a second it is a
# drum. Nothing of a string's tone lies below the note itself, so all that does is taken out.
BOWED = {"violin", "violin-2", "violins", "viola", "cello", "bass"}
# Held against real players on the same keys, recorded one by one (the University of Rochester's
# Multi-Modal Music Performance dataset, doi.org/10.1109/TMM.2018.2856090), clarinet and oboe have
# the same colour within a decibel in every octave. These here are sharper: the microphone stood
# close, and between 3,000 and 6,000 vibrations a second a bow is steel. So many decibels are taken
# off in the octaves round 1,000, 2,000, 4,000 and 8,000. What is played softly may be a little
# darker than the real ones were on the average, and what is played hard a little brighter.
SHARP = {
    "violin": (0, -1, -6, -6.5),
    "violin-2": (0, -0.5, -2, -0.5),
    "violins": (0, -2, -5, -5),
    "violins-soft": (0, -2, -6, -4.5),
    "viola": (-2, -5, -6.5, -6),
    "viola-soft": (-2, -4.5, -4, -2),
    "cello": (-3, -2, -6.5, -3),
    "cello-soft": (-1.5, 0, -2.5, 0),
    "bass": (-1, -7, -5, -5),
    "bass-soft": (0, -6.5, -4, -2),
    "flute": (0, -4, -6, -5),
    # (Its softest recordings are nearly without overtones, which no real horn is, however softly it
    # plays. So the same ones are taken as for the ordinary horn, and made darker.)
    "horn-soft": (-5, -10, -12, -12),
}
# Bars of wood and metal do not sound their overtones where a string's or a pipe's lie.
BARS = {"marimba", "xylophone", "glockenspiel", "vibraphone"}
# Where a note's shape misleads by octaves (a soft pluck is mostly thump), the octave in the file's
# name is believed instead: so many octaves lie between how this library counts and a piano's keys.
OCTAVES = {"pluckedbass": 2}
# What is struck or plucked is as loud as its neighbours in its loudest moment. But an ear goes by the
# half second after it as well, and there one string or bar rings on and the next one is a mere knock:
# from key to key some instruments jumped by up to 19 phon (10 are twice as loud). So many decibels each
# recording gets for that, the lowest first: what brings its loudness after Zwicker, at the stroke and in
# the half second after it, to a line through that of the keys around it. No step is above 6.5 now.
EVENED = {
    "harp": (0, 0, -1, 0, -2, 0, -3.5, 0, -2.5, -1.5, -1, 0, 0, -2.5, -2, 0, 0, -2.5, 0, -2, 2.5),
    "marimba": (-1.5, 3, 0, -8.5, -5.5, -2, -1.5, -1.5, -2, 1),
    "glockenspiel": (1, -2.5, 2, 6, -4, 1.5),
    "vibraphone": (9.5, -5.5, -6, -5, -4.5, -3.5, 0, 0, 1, 0),
    "pluckedbass": (0, 4, -2, -5, -3, 3, 2.5, 0, 0, -2),
}
# Of this one the second tone is the loudest, and lies 40 cents under all the others: they count.
SOUNDS_AT = {("pluckedbass", 31): 30.92}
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


def repeats(x, near):
    """
    How high a moment of sound is, in keys, by how many vibrations lie in the time after which it is
    most like itself again, looked for up to one and a half half steps around a key. And how like
    itself it is then: 1 is exactly alike.
    """
    hz = 440 * 2 ** ((near - 69) / 12)
    # The more vibrations are counted, the finer. But a stroke has not many of them.
    times = 1 if hz < 110 else 2 if hz < 300 else 3
    least, most = int(times * RATE / hz * 2 ** (-1.5 / 12)), int(times * RATE / hz * 2 ** (1.5 / 12)) + 2
    long = len(x) - most - 1
    if long < 0.05 * RATE:
        return near, 0.0
    here = x[:long]
    there = [x[shift : shift + long] for shift in range(least - 1, most + 1)]
    like = np.array([(here @ y) / (np.sqrt((here @ here) * (y @ y)) + 1e-12) for y in there])
    at = 1 + int(np.argmax(like[1:-1]))
    a, b, c = like[at - 1 : at + 2]
    bend = a - 2 * b + c
    shift = least - 1 + at + (0.5 * (a - c) / bend if bend else 0)
    return 69 + 12 * np.log2(times * RATE / shift / 440), float(b)


def tuned(x, kind, near):
    """
    How high a player's note is, in keys, where its file says `near`. Of a held note the stretch
    counts that will run round, a quarter of a second at a time: the hand sways around the middle.
    Of a stroke that part counts which is loud. What rings after it is the room, and that is
    seldom as high.
    """
    if kind == "held":
        step = RATE // 4
        moments = [x[at : at + step] for at in range(int(0.7 * RATE), min(len(x), 3 * RATE) - step, step // 2)]
    else:
        loud = swell(x, 0.02)
        on = np.nonzero(loud > 0.35 * loud.max())[0]
        moments = [x[on[0] : min(on[-1] + 1, on[0] + RATE // 2)]]
    found = [repeats(moment, near) for moment in moments]
    sure = [midi for midi, like in found if like > 0.8]
    # Where a sound is never quite like itself (a whole group of players, or a rough stroke), what
    # the file is called is nearer to the truth than what can be measured.
    return float(np.median(sure)) if 2 * len(sure) > len(found) else float(near)


# Where the colour of a tone is read off: from 50 to 12,800 vibrations a second, three places in every octave.
PLACES = 50 * 2 ** (np.arange(25) / 3)
# Keys so many half steps away still have a say in what colour a key should have, and so much of
# the way it is brought there, but no more than so many decibels anywhere.
AROUND, NEARER, FURTHEST = 5, 0.7, 7


def outline(x, midi):
    """
    The colour of a steady tone: how strong it is at each of those places, in decibels, read off its
    overtones and from one to the next between them. Below its lowest there is nothing to say.
    """
    hz = 440 * 2 ** ((midi - 69) / 12)
    n = 1 << 17
    part = weighed(one_row(x))[: 3 * RATE]
    lines = np.abs(np.fft.rfft(part * np.hanning(len(part)), n)) ** 2
    ear = 1.2589 * 12194**2 * PLACES**4 / ((PLACES**2 + 20.6**2) * (PLACES**2 + 12194**2))
    ear /= np.sqrt((PLACES**2 + 107.7**2) * (PLACES**2 + 737.9**2))
    times = np.arange(1, max(2, int(14000 / hz)) + 1)
    wide = np.minimum(times * hz * (2 ** (0.5 / 12) - 1), 0.4 * hz)
    strong = [lines[int((m * hz - w) * n / RATE) : int((m * hz + w) * n / RATE) + 1].sum() for m, w in zip(times, wide)]
    colour = np.interp(np.log2(PLACES), np.log2(times * hz), 10 * np.log10(np.array(strong) / lines.sum() + 1e-7))
    return np.where(PLACES < 0.85 * hz, np.nan, colour - 20 * np.log10(ear))


def coloured(x, by):
    """The same sound with so many decibels more or less at each of the places."""
    n = 1 << int(np.ceil(np.log2(len(x) + RATE // 4)))
    at = np.log2(np.maximum(np.fft.rfftfreq(n, 1 / RATE), 1))
    made = np.fft.rfft(x, n, axis=0) * (10 ** (np.interp(at, np.log2(PLACES), by) / 20)).reshape(-1, *[1] * (x.ndim - 1))
    return np.fft.irfft(made, n, axis=0)[: len(x)]


def alike(keys, colours):
    """By how many decibels each key is changed, place by place, for its colour to go with that of the keys around it."""
    keys, colours = np.array(keys), np.array(colours)
    near = np.exp(-0.5 * ((keys[:, None] - keys[None, :]) / AROUND) ** 2)
    says = ~np.isnan(colours)
    wanted = (near @ np.where(says, colours, 0)) / np.maximum(near @ says, 1e-9)
    by = np.clip(NEARER * (wanted - colours), -FURTHEST, FURTHEST)
    out = []
    for one in by:
        first = int(np.argmax(~np.isnan(one)))
        one = np.concatenate([np.full(first, one[first]), one[first:]])
        # Hills and valleys, and no needles.
        out.append(np.convolve(np.pad(one, 1, mode="edge"), [0.25, 0.5, 0.25], "valid"))
    return out


def moved(x, midi, to):
    """
    A single player's note at another height, as the same player would have it: its waves are cut
    out one by one and set down again closer together or further apart. So its height moves, and
    its colour stays, where a recording that is only run faster takes its colour along.
    """
    wave = RATE / (440 * 2 ** ((midi - 69) / 12))
    loud = swell(x)
    start = int(np.argmax(loud > 0.8 * np.median(loud[RATE // 2 : max(RATE, len(x) // 2)]))) + RATE // 4
    half = int(wave) + 2
    x = np.pad(x, 2 * half + 4)
    start += 2 * half + 4
    # They are cut where all the strength of a wave lies together: anywhere else its overtones
    # would meet those of its new neighbours out of step, and wipe each other out.
    lies = np.arange(-(half // 2), half // 2 + 1)
    window = np.cos(np.pi * lies / half) ** 2
    strength = [sum((window * x[start + o + int(k * wave) + lies] ** 2).sum() for k in range(12)) for o in range(int(wave))]
    start += int(np.argmax(strength))

    def next_one(at, way):
        """Where the wave after (or before) one begins: where it looks most like it."""
        here = x[int(at) - half : int(at) + half]
        tries = np.arange(int(0.93 * wave), int(np.ceil(1.07 * wave)) + 1)
        there = [x[int(at) + way * t - half : int(at) + way * t + half] for t in tries]
        like = np.array([here @ y / (np.linalg.norm(here) * np.linalg.norm(y) + 1e-9) if len(y) == len(here) else 0 for y in there])
        best = int(np.argmax(like))
        if like[best] < 0.6 or best in (0, len(tries) - 1):
            return at + way * wave
        a, b, c = like[best - 1 : best + 2]
        return int(at) + way * (tries[best] + 0.5 * (a - c) / (a - 2 * b + c)) + (at - int(at))

    marks = [float(start)]
    while marks[-1] < len(x) - 3 * half:
        marks.append(next_one(marks[-1], 1))
    while marks[0] > 3 * half:
        marks.insert(0, next_one(marks[0], -1))
    marks = np.array(marks)
    out = np.zeros(len(x))
    step = wave * 2 ** ((midi - to) / 12)
    row = np.arange(len(x))
    at = marks[0]
    while at < marks[-1]:
        mark = marks[int(np.argmin(np.abs(marks - at)))]
        lo, hi = int(np.ceil(at - wave)), int(np.floor(at + wave))
        if lo >= 0 and hi < len(x):
            away = np.arange(lo, hi + 1) - at
            span = slice(max(0, int(mark - wave) - 2), int(mark + wave) + 3)
            out[lo : hi + 1] += (0.5 + 0.5 * np.cos(np.pi * away / wave)) * np.interp(mark + away, row[span], x[span])
        at += step
    return out[2 * half + 4 : len(x) - 2 * half - 4] * step / wave


def weighed(x):
    """A sound as an ear weighs it, which hears low tones badly (the curve called A)."""
    f2 = np.fft.rfftfreq(len(x), 1 / RATE) ** 2
    ear = 1.2589 * 12194**2 * f2**2 / ((f2 + 20.6**2) * (f2 + 12194**2))
    ear /= np.sqrt((f2 + 107.7**2) * (f2 + 737.9**2))
    return np.fft.irfft((np.fft.rfft(x, axis=0).T * ear).T, len(x), axis=0)


def loudness(x, kind):
    """
    How loud a note is to an ear: a held note by its steady middle, a struck one by its loudest
    tenth of a second, however soon it is over.
    """
    if kind == "held":
        return np.sqrt((weighed(x)[int(0.3 * RATE) : int(1.3 * RATE)] ** 2).mean())
    return swell(weighed(x), 0.1).max()


# Low tones are heard badly, but less so the louder everything is. Made as loud as the rest by the
# curve alone, some notes of a double bass would come with four times the strength of a violin's,
# and drown the orchestra. So no note of its players gets more than so many times what is heard of it.
AT_MOST = 2


def evened_by(heard, strength):
    """What a note is divided by to be as loud as the others."""
    return max(heard, strength / AT_MOST)


def piano():
    """How loud the app's piano is at an ordinary stroke of its middle C, by the same measure."""
    folder = f"{DEST}/../piano"
    back = read(f"{folder}/piano.flac")
    note = min(json.load(open(f"{folder}/notes.json"))["notes"], key=lambda one: abs(one["midi"] - 60))
    start = int(note["at"] * RATE)
    # 2.5 is LEVEL in src/audio/piano.ts, and 0.28 what the app calls an ordinary stroke.
    return 2.5 * 0.28 * loudness(back[start : start + int(note["long"] * RATE)], "struck")


def swell(x, width=0.05):
    """How loud a sound is from moment to moment, all its channels together."""
    power = x**2 if x.ndim == 1 else (x**2).mean(1)
    return np.sqrt(np.maximum(uniform_filter1d(power, int(width * RATE), mode="constant"), 0))


def read(path, channels=1):
    """A recording at the app's rate: in one channel a plain row, in two a row of pairs."""
    x, rate = sf.read(path, always_2d=True)
    x = x.mean(1) if channels == 1 else x
    return resample_poly(x, RATE // 100, rate // 100, axis=0) if rate != RATE else x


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


def held(x):
    """A note that is held: its beginning, and a stretch that runs round for as long as the key stays down."""
    loud = swell(x)
    steady = np.median(loud[int(0.3 * RATE) : max(int(0.4 * RATE), len(x) // 2)])
    lasting = np.nonzero(loud > 0.6 * steady)[0]
    last = int(lasting[-1]) - int(0.1 * RATE)
    a = int(0.7 * RATE)
    b = min(last, int(3.0 * RATE))
    if b - a < int(0.8 * RATE):
        # Too short to run round: it is kept as it is and ends where it ends.
        return fading(x[: min(len(x), int(3.2 * RATE))], 0.15), None
    return round_and_round(x, a, b)


def cleaned(x, midi):
    """The note of a bow without the knocks that lie below it."""
    below = 0.85 * 440 * 2 ** ((midi - 69) / 12)
    return sosfilt(butter(6, below, "highpass", fs=RATE, output="sos"), x, axis=0)


def softened(x, name):
    """The same sound without its edge."""
    if name not in SHARP:
        return x
    n = 1 << int(np.ceil(np.log2(len(x) + RATE // 4)))
    octave = np.log2(np.maximum(np.fft.rfftfreq(n, 1 / RATE), 1) / 1000)
    by = np.interp(octave, [-1, 0, 1, 2, 3], [0, *SHARP[name]])
    made = np.fft.rfft(x, n, axis=0) * (10 ** (by / 20)).reshape(-1, *[1] * (x.ndim - 1))
    return np.fft.irfft(made, n, axis=0)[: len(x)]


def fading(x, seconds):
    """The same sound, softly closed at its end."""
    x, ends = x.copy(), min(len(x), int(seconds * RATE))
    x[-ends:] = (x[-ends:].T * np.cos(np.linspace(0, np.pi / 2, ends)) ** 2).T
    return x


def round_and_round(whole, a, b):
    """A stretch from about one place to another that can follow itself. A sound may have two channels."""
    fade = int(0.2 * RATE)
    x = whole if whole.ndim == 1 else whole.mean(1)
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
    out = whole[: b + int(0.25 * RATE)].copy()
    # Waves that lie on each other are faded straight, others by their power.
    ramp = np.linspace(0, 1, fade)
    down, up = (1 - ramp, ramp) if lies > 0.5 else (np.cos(ramp * np.pi / 2), np.sin(ramp * np.pi / 2))
    out[b - fade : b] = (whole[b - fade : b].T * down + whole[a - fade : a].T * up).T
    # After the end comes what follows the beginning, so that a turn made a moment late is not heard.
    after = out[b:]
    after[:] = whole[a : a + len(after)]
    return fading(out, 0.2), (a, b, lies)


def evened(sounds):
    """
    Recordings of keys that lie beside each other, brought to one brightness. One string of a guitar
    is duller than the next, and one stroke of a finger is harder than another. Where a key takes
    turns with the one beside it, that would be heard as two guitars.
    """
    first = RATE // 3
    at = np.fft.rfftfreq(first, 1 / RATE)

    def bright(x):
        """How far what lies above 1.5 kHz is over what lies under it, at the beginning of a note."""
        lines = np.abs(np.fft.rfft(x[:first], first)) ** 2
        return 10 * np.log10(lines[at > 1500].sum() / lines[at <= 1500].sum())

    for _ in range(2):
        now = [bright(x) for x in sounds]
        for i, x in enumerate(sounds):
            wanted = np.mean(now[max(0, i - 4) : i + 5]) - now[i]
            above = np.log2(np.maximum(np.fft.rfftfreq(len(x), 1 / RATE), 1) / 1500)
            lift = 10 ** (np.clip(wanted, -9, 9) * (0.5 + 0.5 * np.tanh(2 * above)) / 20)
            sounds[i] = np.fft.irfft(np.fft.rfft(x) * lift, len(x))
    return sounds


class Strip:
    """All sounds of a file, one after the other, with a little silence between them."""

    def __init__(self, channels=1):
        self.parts = [np.zeros((int(LEAD * RATE), channels))]
        self.parts[0][int(MARK * RATE)] = 0.5
        self.at = len(self.parts[0])

    def add(self, x):
        """Puts a sound behind the others. Gives where it lies and how long it is, in seconds."""
        x = x.reshape(len(x), -1).copy()
        begins = RATE // 1000
        x[:begins] *= np.linspace(0, 1, begins)[:, None]
        at = self.at
        self.parts += [x, np.zeros((int(GAP * RATE), x.shape[1]))]
        self.at += len(x) + int(GAP * RATE)
        return round(at / RATE, 4), round(len(x) / RATE, 4)

    def save(self, name):
        """Writes the file. Gives how much everything was turned up."""
        sound = np.concatenate(self.parts)
        whole = 0.9 / np.abs(sound[int(LEAD * RATE) :]).max()
        sound[int(LEAD * RATE) :] *= whole
        flac = f"{DEST}/{name}.flac"
        sf.write(flac, sound, RATE, subtype="PCM_16", format="FLAC", compression_level=1.0)
        print(f"{name}: {len(sound) / RATE:.1f} s, {os.path.getsize(flac) / 1e6:.1f} MB")
        return whole


def listed(kind, whole, strip, **notes):
    """
    What the list says about a file. `level` makes an ordinary note as loud as the piano's. A held
    note keeps its loudness, where a struck one is at its loudest for a moment only, and so is given
    less. An ear hears low tones badly, but a sound card does not: what is to be turned up further
    than the piano is (2.5) the app holds there where an instrument plays by itself.
    """
    level = PIANO / whole / 0.28 * (0.6 if kind == "held" else 1.0)
    print(f"   an ordinary note of it reaches {level * 0.28 * 0.9:.2f} at its highest (1 is all a sound card takes)")
    return {"kind": kind, "level": round(float(level), 3), "seconds": round(strip.at / RATE, 3), **notes}


def speaks(x, kind):
    """
    How long a note takes until it is half as loud as it will be. A bow and a breath take their
    time, and the app begins such a note that much before its beat.
    """
    heard = swell(x, 0.01)
    full = np.median(heard[RATE // 2 : RATE * 3 // 2]) if kind == "held" and len(x) > RATE else heard.max()
    return int(np.argmax(heard > 0.5 * full)) / RATE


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
        taken.append((SOUNDS_AT.get((name, round(midi)), midi), file, x, floor))
    taken.sort(key=lambda one: one[0])
    # About every third key is enough: the app runs a note a little faster or slower for the keys between.
    kept = []
    for one in taken:
        if name in WHOLE or not kept or one[0] - kept[-1][0] > 2.4 or one is taken[-1]:
            if name not in WHOLE and kept and one is taken[-1] and one[0] - kept[-1][0] < 1.2:
                kept.pop()
            kept.append(one)
    cut = [struck(x) if kind == "struck" else held(x) for _, _, x, _ in kept]
    if name in WHOLE:
        cut = [(x, None) for x in evened([x for x, _ in cut])]
    strip = Strip()
    notes = []
    for (midi, file, _, floor), (x, turn), more in zip(kept, cut, EVENED.get(name, [0] * len(kept)), strict=True):
        x = x / loudness(x, kind) * 10 ** (more / 20)
        at, long = strip.add(x)
        note = {"midi": round(float(midi), 4), "at": at, "long": long}
        if turn:
            note["turn"] = [round(turn[0] / RATE, 5), round(turn[1] / RATE, 5)]
        rises = speaks(x, kind)
        if rises > 0.02:
            note["rises"] = round(rises, 3)
        notes.append(note)
        lies = f", runs round (waves lie {turn[2]:.2f} on each other)" if turn else ""
        noise = f", noise {floor:.0f} dB" if floor else ""
        print(f"   key {midi:6.2f} ({100 * (midi - round(midi)):+3.0f} cents) {long:.1f} s{noise}{lies}  {file}")
    whole = strip.save(name)
    return listed(kind, whole, strip, notes=notes)


def recordings(folder, patterns, channels, kind):
    """
    The recordings that are taken from a folder of the orchestra, the lowest first, each from its
    first moment on: how high it is, how it sounds, and its file. What the first pattern finds is
    taken, and what a later one finds only where nothing lies near yet.
    """
    says = {f: 12 * int(NAMED.search(f).group(3)) + named(f) for f in os.listdir(folder) if NAMED.search(f)}
    files = []
    for which in patterns:
        there = [says[f] for f in files]
        files += [f for f in says if re.search(which, f) and all(abs(says[f] - key) > 2.4 for key in there)]
    sounds = {}
    for file in files:
        x = read(f"{folder}/{file}", channels)
        loud = np.abs(x) if x.ndim == 1 else np.abs(x).max(1)
        first = int(np.argmax(loud > (0.04 if kind == "held" else 0.03) * loud.max()))
        sounds[file] = x[max(0, first - RATE // 500) :]
    # How a folder counts its octaves is not said. It is heard, and all of its files count alike.
    start = int((0.3 if kind == "held" else 0.04) * RATE)
    heard = {f: 69 + 12 * np.log2(period(one_row(x)[start:]) / 440) for f, x in sounds.items()}
    octaves = round(np.median([(heard[f] - says[f]) / 12 for f in files]))
    out = []
    for file in files:
        midi = tuned(one_row(sounds[file]).astype(np.float64), kind, says[file] + 12 * octaves)
        out.append((midi, sounds[file], file))
    return sorted(out, key=lambda one: (round(one[0]), one[2]))


def one_row(x):
    return x if x.ndim == 1 else x.mean(1)


def filled(taken):
    """The recordings of a single player, and between two that lie far apart as many more as it takes, each made out of the nearer one."""
    out = []
    for i, (midi, x, file) in enumerate(taken):
        if i > 0 and midi - out[-1][0] > 5.5:
            below, far = out[-1], midi - out[-1][0]
            steps = int(np.ceil(far / 3.2))
            for step in range(1, steps):
                to = below[0] + far * step / steps
                near = below if to - below[0] <= midi - to else (midi, x, file)
                out.append((to, moved(near[1], near[0], to), f"{near[2]} moved by {to - near[0]:+.1f}"))
        out.append((midi, x, file))
    return out


# A soloist's stroke among others, held against recordings of two real ones in the same piece: a
# hundredth of a second after it began it is 13 dB softer than the note will be, and so on. The
# recorded violin takes up to three times as long, and a run of its quick notes sounds round.
STROKE = ((0, -26), (0.01, -13), (0.02, -7.5), (0.03, -4), (0.045, -1.5), (0.06, 0), (0.2, 0))
# And of what lies under a note, the bow on the string and the wood that it shakes, so much is left:
# with the real ones it is 23 dB softer than the note as it begins, and 36 later. In the library's
# recordings it is up to 19 dB louder than that, which drums, and without it a violin is a trumpet.
KNOCK = ((0, -21), (0.06, -22), (0.14, -32), (0.2, -32))
SOLOISTS = {"violin", "violin-2"}


def struck_alone(x, midi, steady):
    """A soloist's held note: its beginning as sharp as such a stroke, and what lies under it as loud as with the real ones."""
    a, b = steady
    below = 0.8 * 440 * 2 ** ((midi - 69) / 12)
    under = sosfiltfilt(butter(5, below, "lowpass", fs=RATE, output="sos"), x)
    level = swell(x - under)[a:b].mean()
    heard = swell(under, 0.02)
    first = int(np.argmax(swell(x, 0.004) > 0.03 * level))
    at, most = zip(*KNOCK)
    room = level * 10 ** (np.interp((np.arange(len(x)) - first) / RATE, at, most) / 20)
    width = int(0.01 * RATE)
    held_back = np.minimum(1, room / np.maximum(heard, 1e-9))
    held_back = np.convolve(np.pad(held_back, width, mode="edge"), np.hanning(2 * width + 1) / width, "valid")
    return sharpened(x - under, steady) + under * held_back


def sharpened(x, steady):
    """A held note whose beginning is brought to the shape of such a stroke. It is only ever made louder, and by no more than 11 dB."""
    a, b = steady
    long = int(0.32 * RATE)
    loud = 20 * np.log10(swell(x[: 2 * long], 0.008)[:long] / swell(x)[a:b].mean() + 1e-9)
    first = int(np.argmax(loud > -30))
    at, target = zip(*STROKE)
    wants = np.interp((np.arange(long) - first) / RATE, at, target)
    more = np.clip(wants - loud, 0, 11) * np.interp(np.arange(long) / RATE, (0.2, 0.32), (1, 0))
    width = int(0.008 * RATE)
    more = np.convolve(np.pad(more, width, mode="edge"), np.hanning(2 * width + 1) / width, "valid")
    out = x.copy()
    out[:long] *= 10 ** (more / 20)
    return out


def by_ear(x):
    """
    How loud a steady sound is. To an ear low tones are soft, but less so the louder everything is:
    half way between what is heard of it when all is quiet, and all that there is of it.
    """
    return np.sqrt(np.sqrt((weighed(x) ** 2).mean()) * np.sqrt((x**2).mean()))


def evenly(all_keys, sounds, spans, old):
    """
    Brings the colours of a player's keys near to each other, and says what each is divided by to
    be as loud to an ear as the rest: all of them together as loud as `old` would have made them.
    """
    bys = alike(all_keys, [outline(x[a:b], midi) for midi, x, (a, b) in zip(all_keys, sounds, spans)])
    was = [old(x[a:b]) / by_ear(x[a:b]) for x, (a, b) in zip(sounds, spans)]
    sounds = [coloured(x, by) for x, by in zip(sounds, bys)]
    now = [by_ear(x[a:b]) for x, (a, b) in zip(sounds, spans)]
    whole = np.exp(np.mean(np.log(was)))
    return sounds, [float(one * whole) for one in now], bys


def pack_player(name):
    """An orchestra's player, or a whole group of them: held notes, how each of them ends, and short strokes."""
    channels, folder, sustained, helds, strokes, shorts = ORCHESTRA[name]
    strip = Strip(channels)
    notes, short = [], []
    plain = name.split("-")[0]

    def taken(path, patterns, kind):
        is_group = plain in BOWED and name not in SOLOISTS
        found = [(midi, cleaned(x, midi) if is_group else x, file) for midi, x, file in recordings(path, patterns, channels, kind)]
        return [(midi, softened(x, name), file) for midi, x, file in found]

    held_ones = taken(f"{VSCO}/{folder}/{sustained}", helds, "held")
    if plain not in BOWED:
        held_ones = filled(held_ones)
    # What of each is steady: that says its colour, and how loud it is.
    steady = []
    for _, x, _ in held_ones:
        loud = swell(x)
        full = np.median(loud[RATE : max(int(1.5 * RATE), len(x) - int(1.5 * RATE))])
        a = max(int(0.7 * RATE), int(np.argmax(loud > 0.8 * full)))
        steady.append((a, max(a + RATE // 2, min(int(np.nonzero(loud > 0.5 * full)[0][-1]), a + int(2.6 * RATE)))))
    if name in SOLOISTS:
        held_ones = [(midi, struck_alone(x, midi, its), file) for (midi, x, file), its in zip(held_ones, steady)]
    old = lambda x: evened_by(np.sqrt((weighed(x) ** 2).mean()), np.sqrt((x**2).mean()))
    evened_ones, weights, bys = evenly([one[0] for one in held_ones], [one[1] for one in held_ones], steady, old)
    for (midi, _, file), x, (a, b), weight, by in zip(held_ones, evened_ones, steady, weights, bys):
        loud = swell(x)
        full = np.median(loud[RATE : max(int(1.5 * RATE), len(x) - int(1.5 * RATE))])
        # Where the player stops: the last moment that is nearly as loud as the second before it.
        last = int(np.nonzero(loud > 0.5 * full)[0][-1])
        back = np.median(loud[max(0, last - RATE) : last - int(0.15 * RATE)])
        stop = int(np.nonzero(loud[: last + 1] > 0.8 * back)[0][-1])
        # The stretch that runs round begins where the note has come to its voice.
        a = max(int(0.7 * RATE), int(np.argmax(loud > 0.8 * full)))
        b = min(stop - int(0.05 * RATE), a + int(2.6 * RATE))
        begins = a - int(0.2 * RATE) if name in FROM_THE_MIDDLE else 0
        sound, (a, b, lies) = round_and_round(x[begins:stop], a - begins, b - begins)
        at, long = strip.add(sound / weight)
        note = {"midi": round(midi, 4), "at": at, "long": long, "turn": [round(a / RATE, 5), round(b / RATE, 5)]}
        rises = speaks(sound, "held")
        if rises > 0.02 and not begins:
            note["rises"] = round(rises, 3)
        # The end goes on as loud as the stretch is.
        under = np.nonzero(loud[stop:] < 0.004 * back)[0]
        ends = x[stop - int(0.02 * RATE) : min(stop + int(0.9 * RATE), stop + int(under[0]) if len(under) else len(x))]
        ends = fading(ends, 0.4 * len(ends) / RATE) * np.median(swell(sound)[a:b]) / back
        note["ends"] = list(strip.add(ends / weight))
        notes.append(note)
        said = f"runs round {(b - a) / RATE:.1f} s from {(a + begins) / RATE:.1f} s (waves lie {lies:.2f} on each other)"
        most = max(by, key=abs)
        print(f"   key {midi:6.2f} {said}, ends in {note['ends'][1]:.1f} s, colour by {most:+.0f} dB at the most  {file}")
    short_ones = taken(f"{VSCO}/{folder}/{strokes}", shorts, "short") if strokes else []
    if strokes == sustained:
        middle = (int(0.7 * RATE), int(1.3 * RATE))
        short_ones = [(midi, fading(struck_alone(x, midi, middle)[: int(0.3 * RATE)], 0.2), file) for midi, x, file in short_ones]
    speaking = []
    for _, x, _ in short_ones:
        loud = swell(x, 0.015)
        peak = int(np.argmax(loud))
        speaking.append((max(0, peak - int(0.05 * RATE)), min(len(x), peak + int(0.15 * RATE))))
    old = lambda x: evened_by(swell(weighed(x), 0.1).max(), swell(x, 0.1).max())
    evened_ones, weights, _ = evenly([one[0] for one in short_ones], [one[1] for one in short_ones], speaking, old) if short_ones else ([], [], [])
    for (midi, _, file), x, weight in zip(short_ones, evened_ones, weights):
        loud = swell(x, 0.015)
        peak = int(np.argmax(loud))
        under = np.nonzero(loud[peak:] < 0.01 * loud[peak])[0]
        x = x[: min(len(x), int(0.75 * RATE), peak + int(under[0]) if len(under) else len(x))]
        x = fading(x, 0.3 * len(x) / RATE)
        at, long = strip.add(x / weight)
        lead = int(np.argmax(loud > 0.5 * loud[peak])) / RATE
        short.append({"midi": round(midi, 4), "at": at, "long": long, "lead": round(lead, 3)})
        print(f"   key {midi:6.2f} short, {long:.2f} s, speaks after {lead:.3f} s  {file}")
    whole = strip.save(name)
    return listed("held", whole, strip, notes=notes, **({"short": short} if short else {}))


os.makedirs(DEST, exist_ok=True)
PIANO = piano()
LIST = f"{DEST}/notes.json"
out = json.load(open(LIST)) if os.path.exists(LIST) else {}
ALL = [*INSTRUMENTS, *ORCHESTRA]
for name in ONLY or ALL:
    out[name] = pack_player(name) if name in ORCHESTRA else pack(name)
with open(LIST, "w") as file:
    json.dump({name: out[name] for name in ALL if name in out}, file, separators=(",", ":"))
    file.write("\n")
