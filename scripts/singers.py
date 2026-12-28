# Makes borrowed/singers: single singers for what one person sings, each on a long "ah" at two or
# three heights, and the list of them, notes.json.
#
#   python scripts/singers.py <folder with f2_long_straight_a.wav and so on> borrowed/singers
#
# The recordings are from VocalSet (Wilkins, Seetharaman, Wahl and Pardo, 2018), which is shared
# under the licence CC BY 4.0: https://zenodo.org/records/1442513. In it twenty singers hold an "ah"
# at three heights as still as they can.
#
# The app does not play these files as they are. It takes single waves out of them and sets them
# down one after the other, as far apart as the height of the moment asks for (singer.ts in
# src/engine/score). So
# all that a singer does between two notes can be done with them, and the vowel stays the same. For
# that everything here is made as even as it can be, so that the app has nothing to look for:
#
# - Every wave of a tone has the same whole number of samples. No voice holds its height quite
#   still, and so each wave is run a little faster or slower. The app adds what a voice sways.
# - All waves begin at the same place, and the tones of one singer are laid on each other so that
#   two of them can sound as one: between two heights the app has a little of both.
# - All tones are as loud as each other, to the ear, and stay so from beginning to end.
# - Between two of them, where a wave of the one is laid over a wave of the other, both together are
#   up to 3 decibels softer. How much each key has to be turned up for that stands in the list.
#
# It needs numpy, scipy and soundfile. The app itself needs none of this: the files it makes are
# kept in the repository.

import json
import sys

import numpy as np
import soundfile as sf
from scipy.signal import butter, resample_poly, sosfiltfilt

SOURCE, DEST = sys.argv[1:3]
RATE = 44100
# Who sings what, and the heights at which that singer was recorded well. The first two of whom are
# the ones with whom the way of singing was tried out.
MEN, WOMEN = (48, 60, 65), (60, 72, 77)
WHO = {
    "soprano": ("f2", WOMEN),
    "soprano-2": ("f1", WOMEN),
    "soprano-3": ("f6", WOMEN),
    "alto": ("f8", WOMEN),
    "alto-2": ("f5", WOMEN),
    "tenor": ("m11", (48, 60, 66)),
    "tenor-2": ("m7", MEN[1:]),
    "baritone": ("m6", MEN),
    "baritone-2": ("m5", MEN),
    "basso": ("m8", MEN),
    "basso-2": ("m4", MEN),
}
# No tone is longer than this, in seconds.
LONGEST = 3.0
# What is softer than so much of a tone's usual strength still grows, or goes already.
SOFTEST = 0.75
# As loud as this is each of them to the ear, in decibels under the loudest there can be.
LEVEL = -24
# How finely places between two samples are told apart.
FINE = 4


def height(hz):
    return 69 + 12 * np.log2(np.maximum(hz, 1) / 440)


def heights(sound, low, high, step=0.01, half=0.04):
    """How high a voice is, a hundred times a second: the key, how sure that is, and how loud it is."""
    down = resample_poly(sound, 1, 4)
    rate = RATE // 4
    long = int(half * rate)
    out = []
    for at in range(0, len(down) - 2 * long, int(step * rate)):
        cut = down[at : at + 2 * long]
        cut = cut - cut.mean()
        loud = np.sqrt((cut * cut).mean())
        like = np.fft.irfft(abs(np.fft.rfft(cut, 4 * long)) ** 2)[:long]
        if loud < 1e-4 or like[0] <= 0:
            out.append((0, 0, loud))
            continue
        like = like / like[0] / (1 - np.arange(long) / (2 * long))
        first, last = int(rate / high), min(int(rate / low), long - 2)
        best = first + int(np.argmax(like[first:last]))
        most = like[best]
        # (A wave is like itself after two and three turns as well.)
        for turns in (2, 3, 4):
            near = max(first, int(round(best / turns)) - 2)
            if best / turns >= first and like[near : near + 5].max() > 0.93 * most:
                best = near + int(np.argmax(like[near : near + 5]))
        bend = like[best - 1] - 2 * like[best] + like[best + 1]
        place = best + (0.5 * (like[best - 1] - like[best + 1]) / bend if bend else 0)
        out.append((rate / place, most, loud))
    hz, sure, loud = np.array(out).T
    return np.where((sure > 0.8) & (loud > 0.012 * loud.max()), height(hz), np.nan), loud


def longest(fits):
    """The longest stretch in which all of these are so."""
    edges = np.flatnonzero(np.diff(np.concatenate([[0], fits.astype(int), [0]])))
    return max(zip(edges[::2], edges[1::2]), key=lambda stretch: stretch[1] - stretch[0])


def steady(keys, loud, near):
    """
    The longest stretch that stays at one height near this one, without its beginning and end. While
    a voice still grows it has another colour: only that is taken which is about as loud as most of it.
    """
    first, last = longest(abs(keys - near) < 0.9)
    first, last = first + 12, last - 14
    slow = smooth(loud[first:last], min(last - first, 20))
    begin, end = longest(slow > SOFTEST * np.median(slow))
    # (Of a long one its middle.)
    spare = max(0, end - begin - int(LONGEST * 100)) // 2
    return first + begin + spare, first + end - spare


def loudness(sound):
    """How loud it is to an ear, which hears low and very high tones badly, in decibels."""
    power = abs(np.fft.rfft(sound * np.hanning(len(sound)))) ** 2
    hz2 = np.fft.rfftfreq(len(sound), 1 / RATE) ** 2 + 1e-9
    ear = 12194**2 * hz2**2
    ear /= (hz2 + 20.6**2) * np.sqrt((hz2 + 107.7**2) * (hz2 + 737.9**2)) * (hz2 + 12194**2)
    return 10 * np.log10((power * ear**2).sum() / len(sound) ** 2 + 1e-15)


def smooth(values, long):
    kernel = np.hanning(long + 2)[1:-1]
    padded = np.pad(values, (long // 2, long - 1 - long // 2), mode="edge")
    return np.convolve(padded, kernel / kernel.sum(), "valid")


class Tone:
    """A stretch of a recording, and how many waves have gone by at each of its samples."""

    def __init__(self, sound, first, last, keys):
        spare = int(0.03 * RATE)
        begin, end = (int((at * 0.01 + 0.04) * RATE) for at in (first, last))
        self.sound = sound[begin - spare : end + spare].astype(float)
        count = len(self.sound)
        near = np.nan_to_num(keys[first - 6 : last + 6], nan=np.nanmedian(keys[first:last]))
        at = np.arange(-6, len(near) - 6) * 0.01 * RATE + spare
        hz = smooth(np.interp(np.arange(count), at, 440 * 2 ** ((near - 69) / 12)), int(0.05 * RATE))
        # What the measured height misses is seen in how the first overtone falls behind it, or goes ahead.
        turned = 2 * np.pi * np.cumsum(hz) / RATE
        behind = self.sound * np.exp(-1j * turned)
        wide = np.hanning(2 * int(2 * RATE / np.median(hz)) + 1)
        behind = np.convolve(behind, wide / wide.sum(), "same")
        self.waves = (turned + np.unwrap(np.angle(behind))) / (2 * np.pi)
        self.spare = spare
        self.long = RATE / np.median(hz)
        self.key = float(height(np.median(hz)))
        self.fine = resample_poly(self.sound, FINE, 1)
        # A wave begins where the voice is struck: where its high part is loudest.
        high = sosfiltfilt(butter(4, [2000, 6000], "bandpass", fs=RATE, output="sos"), self.sound)
        place = (self.waves % 1 * 48).astype(int) % 48
        struck = np.array([abs(high)[place == i].mean() for i in range(48)])
        around = np.minimum(np.arange(48), 48 - np.arange(48))
        struck = np.fft.ifft(np.fft.fft(struck) * np.exp(-(around**2) / 18)).real
        self.waves -= np.argmax(struck) / 48

    def marks(self, by=0.0):
        """Where its waves begin, if they began by so much of a wave later."""
        waves = self.waves - by
        whole = np.arange(np.ceil(waves[self.spare]) + 1, int(waves[-self.spare]))
        return np.interp(whole, waves, np.arange(len(waves)))

    def at(self, places):
        """The sound between its samples."""
        places = places * FINE
        whole = places.astype(int)
        part = places - whole
        return self.fine[whole] * (1 - part) + self.fine[whole + 1] * part

    def usual(self, half, by=0.0):
        """What stands around the beginning of a wave, on average."""
        marks = self.marks(by)[3:-3]
        marks = marks[:: max(1, len(marks) // 120)]
        marks = marks[(marks > half + 2) & (marks < len(self.sound) - half - 3)]
        around = np.arange(-half, half + 1)
        return self.at(marks[:, None] + around[None, :]).mean(0) * np.hanning(2 * half + 1)

    def lay_on(self, other):
        """Moves the beginnings of its waves to where they are most like the other's. Says how like they are then."""
        half = int(1.2 * max(self.long, other.long))
        model = other.usual(half)

        def like(by):
            own = self.usual(half, by)
            return (model @ own) / np.sqrt((model @ model) * (own @ own))

        best = max(np.arange(-0.5, 0.5, 0.02), key=like)
        alike = like(best)
        self.waves -= best
        return alike

    def evened(self):
        """All its waves, each of so many samples, and as loud as the one before."""
        marks = self.marks()
        first, count = np.interp(marks[0], np.arange(len(self.waves)), self.waves), len(marks) - 1
        period = int(round(self.long))
        places = np.interp(
            first + np.arange(count * period) / period, self.waves, np.arange(len(self.waves))
        )
        sound = self.at(places)
        loud = np.sqrt((sound.reshape(count, period) ** 2).mean(1))
        slow = smooth(loud, max(3, int(0.5 * RATE / period)))
        sound = sound / np.interp(np.arange(len(sound)), (np.arange(count) + 0.5) * period, slow)
        return sound * 10 ** ((LEVEL - loudness(sound)) / 20), period


# How the app goes from one recording to the next, and what it does above the highest: the same
# numbers as in singer.ts.
NEAR = 0.15
BRIGHTER = 0.75
# So many keys further than the recordings go.
BEYOND = 12


def held(tones, key, seconds=1.0):
    """A key that is held quite still, put together out of single waves as the app does it."""
    hz_of = lambda one: 440 * 2 ** ((one - 69) / 12)
    keys = [tone for tone, _, _ in tones]
    upper = next((i for i, one in enumerate(keys) if one > key), len(keys) - 1)
    lower = max(0, upper - 1) if keys[upper] > key else upper
    part = 1.0
    if lower != upper:
        part = np.clip(((key - keys[lower]) / (keys[upper] - keys[lower]) - NEAR) / (1 - 2 * NEAR), 0, 1)
        part = part * part * (3 - 2 * part)
    out = np.zeros(int(seconds * RATE))
    for which, much in ((upper, part), (lower, 1 - part))[: 1 + (lower != upper)]:
        own, waves, period = tones[which]
        hz = RATE / period
        speed = 2 ** ((key - own) / 12 * BRIGHTER) if key > own and which == len(keys) - 1 else 1
        half = 1 / (hz * speed)
        for i in range(int(seconds * hz_of(key))):
            at = i / hz_of(key)
            places = np.arange(max(0, int(np.ceil((at - half) * RATE))), min(len(out), int((at + half) * RATE) + 1))
            since = places - at * RATE
            wave = 3 + int(at * hz) % (len(waves) // period - 6)
            window = 0.5 + 0.5 * np.cos(np.pi * since / (half * RATE))
            sound = np.interp(wave * period + since * speed, np.arange(len(waves)), waves)
            out[places] += much * hz / hz_of(key) * np.sqrt(speed) * window * sound
    return out


def turned(tones):
    """By how many decibels each key has to be turned up or down so that all of them are as loud."""
    keys = [tone for tone, _, _ in tones]
    low, high = round(keys[0]) - BEYOND, round(keys[-1]) + BEYOND
    edge = int(0.1 * RATE)
    by = [LEVEL - loudness(held(tones, key)[edge:-edge]) for key in range(low, high + 1)]
    return {"from": low, "by": [round(float(one), 1) for one in by]}


def main():
    out = {}
    for name, (who, keys) in WHO.items():
        sound, rate = sf.read(f"{SOURCE}/{who}_long_straight_a.wav")
        assert rate == RATE
        sound = sound if sound.ndim == 1 else sound.mean(1)
        low, high = (200, 1100) if keys[0] == 60 and who[0] == "f" else (70, 600)
        found, loud = heights(sound, low, high)
        tones = [Tone(sound, *steady(found, loud, key), found) for key in keys]
        alike = [tone.lay_on(before) for before, tone in zip(tones, tones[1:])]
        parts, list_, at, made = [], [], 0, []
        for tone in tones:
            waves, period = tone.evened()
            count = len(waves) // period
            made.append((tone.key, waves, period))
            list_.append({"key": round(tone.key, 3), "at": at, "period": period, "count": count})
            parts.append(waves)
            at += len(waves)
        whole = np.concatenate(parts)
        most = abs(whole).max()
        assert most < 1, (name, most)
        sf.write(f"{DEST}/{name}.flac", whole, RATE, subtype="PCM_16")
        out[name] = {
            "kind": "sung",
            "seconds": round(at / RATE, 3),
            "tones": list_,
            "turned": turned(made),
        }
        print(
            f"{name:11} {who:4}",
            " ".join(f"{t['key']:.2f} ({t['count'] * t['period'] / RATE:.1f} s)" for t in list_),
            "alike " + " ".join(f"{one:.2f}" for one in alike),
            f"highest {most:.2f}",
            f"turned up by {min(out[name]['turned']['by'])} to {max(out[name]['turned']['by'])}",
        )
    with open(f"{DEST}/notes.json", "w") as file:
        json.dump(out, file, separators=(",", ":"))


main()
