"""Cuts the app's four beats into loops, each instrument by itself: python scripts/beats.py <folder of the parts> borrowed/beats

Each beat was made for the app as a whole piece of music with a way in, a gap in the middle and
an end. What is kept is the stretch of it in which everything plays, cut out exactly as it
sounds there, and joined to its own beginning. The folder has one folder for each beat, with a
.wav file for each thing that sounds in it (the bass drum, the hats, the piano and so on), all
as long as the piece, and `beat.json`, which says when what is struck.

The parts and the whole. The sum of the parts is not yet the beat. The last thing on a mixing
desk is a soft clip, which rounds off what stands out of all of them together, and cannot be
shared out among them. So the parts are what goes into it, and the app puts the clip behind
their sum (src/audio/layers.ts). With every part on that gives the beat as it was judged.

The join. A loop begins on the first beat of a bar. The sounds of the bar before it are still
dying away at that moment, and the bar before the loop is not the bar at its end. So the last
fifteen thousandths of a second of the loop are not what followed in the piece: over eight of
them the end fades into what led up to the loop's first beat in the piece, and the last seven
are that lead itself. Then the first beat comes exactly as it came in the piece, with nothing
cut in the middle of a swing.

The file. An MP3 file can come out of a decoder a few hundredths of a second later than it
went in, and not out of every decoder the same. So every file begins with a moment of silence
in which one sample stands alone, a fiftieth of a second in, as the files of the
instruments do (scripts/instruments.py): by where the app finds it, it knows how far the file
was shifted. And a quarter of a second of the loop's end is written before the loop, and a
quarter of a second of its beginning after it, so that what lies at both ends of the loop is
the loop itself, however the packing smears a sound into its neighbours.

Needs numpy, soundfile and ffmpeg with libmp3lame.
"""

import json
import os
import subprocess
import sys

import numpy as np
import soundfile as sf

# The pieces begin after this much silence.
BREATH = 0.15
# What of the lead-up to the first beat is kept at the end of the loop, and how much of that is the fade.
LEAD = 0.015
FADE = 0.008
# The loop's own end before it, and its own beginning after it.
AROUND = 0.25
# The silence every file begins with, and the one sample that stands alone in it.
SILENCE = 0.15
MARK = 0.02
# A part whose two sides differ by less than this is kept as one: the share of what differs.
MONO = 10 ** (-36 / 20)
# How finely the packing works, from 0 (finest) to 9.
QUALITY = "2"

# For each beat: its tempo as written, how many written bars make one bar as it is counted, and
# the stretches of written bars that make the loop. For each part: its name, what it is made of,
# and of which of those the picture shows the strokes, the lowest first.
BEATS = [
    {
        "id": "dark-trap",
        "title": "Dark trap",
        "written": 140,
        "per": 2,
        "stretches": [(4, 20)],
        "about": "A piano loop, a long gliding bass drum, a clap on the third beat, hats in eighths with rolls. G minor.",
        "parts": [
            ("kick", "Kick", ["kick"], ["kick"]),
            ("bass", "808 bass", ["808"], ["808"]),
            ("clap", "Clap", ["clap", "perc"], ["perc", "clap"]),
            ("hats", "Hi-hats", ["hat", "ohat", "fx"], ["hat", "ohat"]),
            ("piano", "Piano", ["keys"], ["keys"]),
            ("bell", "Bells", ["bell"], ["bell"]),
            ("violas", "Violas", ["pad"], ["pad"]),
            ("flute", "Flute", ["flute"], ["flute"]),
        ],
    },
    {
        "id": "hard-piano",
        "title": "Hard piano",
        "written": 150,
        "per": 2,
        "stretches": [(4, 20)],
        "about": "Two bars of low piano that never let go, a bass drum under its accents, few hats. C sharp minor.",
        "parts": [
            ("kick", "Kick", ["kick"], ["kick"]),
            ("bass", "808 bass", ["808"], ["808"]),
            ("clap", "Clap", ["clap", "perc"], ["perc", "clap"]),
            ("hats", "Hi-hats", ["hat", "ohat", "fx"], ["hat", "ohat"]),
            ("piano", "Low piano", ["piano"], ["piano"]),
            ("high", "High piano", ["high"], ["high"]),
            ("cello", "Cello", ["cello"], ["cello"]),
        ],
    },
    {
        "id": "soul-sample",
        "title": "Soul sample",
        "written": 2 * 58 * 2 ** (4 / 12),
        "per": 2,
        "stretches": [(4, 12), (14, 22)],
        "about": "A slow record that never was, played too fast and cut into pieces, under half-time drums. A flat major.",
        "parts": [
            ("kick", "Kick", ["kick"], ["kick"]),
            ("bass", "808 bass", ["808"], ["808"]),
            ("clap", "Clap", ["clap", "perc"], ["clap"]),
            ("hats", "Hi-hats", ["hat", "ohat", "fx"], ["hat", "ohat"]),
            ("sample", "The record", ["sample"], ["sample"]),
        ],
    },
    {
        "id": "skip-the-one",
        "title": "Skip the one",
        "written": 88,
        "per": 1,
        "stretches": [(2, 10)],
        "about": "Boom bap: a warm electric piano, a plucked double bass and a drummer who leans back.",
        "parts": [
            ("kick", "Kick", ["kick"], ["kick"]),
            ("snare", "Snare", ["snare", "perc"], ["perc", "snare"]),
            ("hats", "Hi-hats", ["hat", "ohat"], ["hat", "ohat"]),
            ("bass", "Double bass", ["bass", "sub"], ["bass"]),
            ("keys", "Electric piano", ["rhodes"], ["rhodes"]),
            ("vibes", "Vibraphone", ["vibes"], ["vibes"]),
        ],
    },
]


def cut(sound, rate, written, stretches):
    """The stretches one after the other, each joined to the next, and the last to the first."""
    bar = 4 * 60 / written
    at = lambda b: int(round((BREATH + b * bar) * rate))
    lead, fade = int(round(LEAD * rate)), int(round(FADE * rate))
    rise = 0.5 - 0.5 * np.cos(np.pi * np.arange(fade) / fade)
    parts = []
    for i, (a, b) in enumerate(stretches):
        part = sound[at(a) : at(b)].copy()
        # What led up to the first beat of the stretch that comes next.
        nxt = stretches[(i + 1) % len(stretches)][0]
        before = sound[at(nxt) - lead : at(nxt)]
        end = part[-lead:]
        end[:fade] = end[:fade] * (1 - rise[:, None]) + before[:fade] * rise[:, None]
        end[fade:] = before[fade:]
        parts.append(part)
    return np.concatenate(parts)


def strokes_in(beat, strokes, shows):
    """When a part is struck in the loop: thousandths of a second, how long, how high; one after the other in one row."""
    bar = 4 * 60 / beat["written"]
    out = []
    for place, name in enumerate(shows):
        for at, long, key, _ in strokes.get(name, []):
            before = 0
            for a, b in beat["stretches"]:
                # (A hand that comes a hair early still means the first beat of the loop.)
                if a * bar - 0.03 <= at < b * bar - 0.03:
                    out.append([max(0, round(1000 * (before + at - a * bar))), round(1000 * long), key or place])
                before += (b - a) * bar
    return [n for one in sorted(out) for n in one]


def packed(loop, rate, mp3):
    around = int(round(AROUND * rate))
    silence = np.zeros((int(round(SILENCE * rate)), loop.shape[1]))
    silence[int(round(MARK * rate))] = 0.5
    whole = np.concatenate([silence, loop[-around:], loop, loop[:around]])
    wav = mp3[:-4] + ".wav"
    sf.write(wav, whole, rate, subtype="FLOAT")
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-codec:a", "libmp3lame", "-q:a", QUALITY, mp3],
        check=True,
    )
    os.remove(wav)
    return len(whole) / rate


def main(source, out):
    os.makedirs(out, exist_ok=True)
    listed = []
    for beat in BEATS:
        folder = os.path.join(source, beat["id"])
        with open(os.path.join(folder, "beat.json")) as f:
            known = json.load(f)
        parts = []
        for name, title, made_of, shows in beat["parts"]:
            sound = 0
            for one in made_of:
                read, rate = sf.read(os.path.join(folder, one + ".wav"), always_2d=True)
                sound = sound + read
            loop = cut(sound, rate, beat["written"], beat["stretches"])
            middle, side = loop.mean(1), (loop[:, 0] - loop[:, 1]) / 2
            if np.sqrt((side**2).mean()) < MONO * np.sqrt((middle**2).mean()):
                loop = middle[:, None]
            mp3 = os.path.join(out, f"{beat['id']}-{name}.mp3")
            whole = packed(loop, rate, mp3)
            parts.append(
                {
                    "id": name,
                    "name": title,
                    "bytes": os.path.getsize(mp3),
                    "strokes": strokes_in(beat, known["strokes"], shows),
                }
            )
        written_bars = sum(b - a for a, b in beat["stretches"])
        listed.append(
            {
                "id": beat["id"],
                "title": beat["title"],
                "about": beat["about"],
                # As it is counted: a beat at 140 with its clap on every third beat is counted at 70.
                "bpm": round(beat["written"] / beat["per"], 3),
                "bars": written_bars // beat["per"],
                "from": SILENCE + AROUND,
                "long": round(len(loop) / rate, 6),
                "whole": round(whole, 6),
                # How far the sum is turned up before each round of the soft clip after the first.
                "clip": known["clip"],
                "parts": parts,
            }
        )
        print(beat["id"], [(p["id"], p["bytes"] // 1024, len(p["strokes"]) // 3) for p in parts], "KB")
    with open(os.path.join(out, "beats.json"), "w") as f:
        json.dump(listed, f, separators=(",", ":"))
        f.write("\n")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
