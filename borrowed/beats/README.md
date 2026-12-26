# The beats

Four pieces of music that were written for this app, to rap and to sing over.
Each is a loop of eight bars, those in which everything plays, cut out of the
whole piece exactly as they sound there and joined to their own beginning. Each
`<beat>-<part>.mp3` is one instrument of one of them, so that the app can play
any of them without the others. `beats.json` says of each beat how fast it is
counted, how many bars it has, where in its files the loop begins (`from`, in
seconds) and how long it is (`long`), and of each part what it is called and
when it sounds.

| Beat | Counted at | What plays |
| --- | --- | --- |
| `dark-trap` | 70 | a piano loop, a long gliding bass drum, a clap on the third beat, hats with rolls |
| `hard-piano` | 75 | two bars of low piano that never let go, a bass drum under its accents |
| `soul-sample` | 73 | a slow record that never was, played too fast and cut into pieces, half-time drums |
| `skip-the-one` | 88 | boom bap: an electric piano, a plucked double bass, a drummer who leans back |

The parts of a beat are what lay on the tracks of the mixing desk. The last
thing on that desk was a soft clip behind the sum of all tracks, which cannot be
shared out among them. Its three numbers are in `beats.json` (`clip`), and the
app puts it behind the sum (`src/audio/layers.ts`). With every part on, that is
the beat as it was mixed.

Nothing in them is taken from a record. The "record" in the third was written
and played for it. Nothing was added to make them sound old: no crackle and
no hiss.

Every file begins with a moment of silence in which one sample stands alone, a
fiftieth of a second in, as the files of the instruments do. Decoders put a
moment of silence before everything, and not all of them the same: the app
finds by that sample how far a file was shifted. A quarter of a second of the
loop's end lies before the loop and a quarter of a second of its beginning
after it, so that what a decoder finds at both ends of the loop is the loop.

No file here is part of the app's code or of what a browser keeps for times
without a connection. Each is fetched when it is first wanted, the way the
instruments are, and kept from then on.

`scripts/beats.py` cuts the loops from the tracks of the four pieces. The script that
made the pieces themselves from the recordings is not in this repository yet.
`LICENSE` names every recording that plays in them and the terms it came
under.
