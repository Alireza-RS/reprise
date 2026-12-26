"""Cuts the app's four beats into loops: python scripts/beats.py <folder of the four .wav files> borrowed/beats

Each beat was written for the app as a whole piece of music with a way in, a gap in the middle
and an end. What plays under a verse is a loop: the stretch of the piece in which everything
plays, cut out exactly as it sounds there, and joined to its own beginning.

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

# For each beat: the file it is cut from, its tempo as written, how many written bars make one
# bar as it is counted, and the stretches of written bars that make the loop.
BEATS = [
    {
        "id": "dark-trap",
        "title": "Dark trap",
        "file": "trap.wav",
        "written": 140,
        "per": 2,
        "stretches": [(4, 20)],
        "about": "A piano loop, a long gliding bass drum, a clap on the third beat, hats in eighths with rolls. G minor.",
    },
    {
        "id": "hard-piano",
        "title": "Hard piano",
        "file": "banger.wav",
        "written": 150,
        "per": 2,
        "stretches": [(4, 20)],
        "about": "Two bars of low piano that never let go, a bass drum under its accents, few hats. C sharp minor.",
    },
    {
        "id": "soul-sample",
        "title": "Soul sample",
        "file": "soul.wav",
        "written": 2 * 58 * 2 ** (4 / 12),
        "per": 2,
        "stretches": [(4, 12), (14, 22)],
        "about": "A slow record that never was, played too fast and cut into pieces, under half-time drums. A flat major.",
    },
    {
        "id": "skip-the-one",
        "title": "Skip the one",
        "file": "skip-beat.wav",
        "written": 88,
        "per": 1,
        "stretches": [(2, 10)],
        "about": "Boom bap: a warm electric piano, a plucked double bass and a drummer who leans back.",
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


def main(source, out):
    os.makedirs(out, exist_ok=True)
    listed = []
    for beat in BEATS:
        sound, rate = sf.read(os.path.join(source, beat["file"]), always_2d=True)
        loop = cut(sound, rate, beat["written"], beat["stretches"])
        around = int(round(AROUND * rate))
        silence = np.zeros((int(round(SILENCE * rate)), loop.shape[1]))
        silence[int(round(MARK * rate))] = 0.5
        whole = np.concatenate([silence, loop[-around:], loop, loop[:around]])
        wav = os.path.join("/tmp", beat["id"] + ".wav")
        sf.write(wav, whole, rate, subtype="PCM_16")
        mp3 = os.path.join(out, beat["id"] + ".mp3")
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-codec:a", "libmp3lame", "-b:a", "192k", mp3],
            check=True,
        )
        os.remove(wav)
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
                "whole": round(len(whole) / rate, 6),
                "bytes": os.path.getsize(mp3),
            }
        )
        print(beat["id"], listed[-1]["bpm"], listed[-1]["bars"], listed[-1]["long"], listed[-1]["bytes"])
    with open(os.path.join(out, "beats.json"), "w") as f:
        json.dump(listed, f, indent=2)
        f.write("\n")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
