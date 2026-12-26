# The instruments beside the piano

Each `<name>.mp3` here is one instrument: about every third key of it, one
after the other in one file, from recordings of real instruments that their
makers gave away without any condition. `notes.json` says of each note where
in its file it begins, how long it is and how high it was measured to be, for
`src/audio/instruments.ts` to play every key exactly in tune by running the
nearest note a little faster or slower.

A bowed or blown note can be held longer than its recording. Such a note has
a stretch that runs round for as long as the key stays down (`turn` in the
list: where the stretch begins and ends, counted from the note's beginning).

Every file begins with one sample that stands alone, a fiftieth of a second
in. Decoders put a moment of silence before everything, and not all of them
the same: the app finds by that sample how far a file was shifted.

No file here is part of the app's code or of what a browser keeps for times
without a connection. Each is fetched when a piece first needs it.

They are made by `scripts/instruments.py` from

- [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE), CC0
- [VCSL](https://github.com/sgossner/VCSL), CC0
- [the FreePats Spanish classical guitar](https://github.com/freepats/spanish-classical-guitar), CC0

`LICENSE` says which instrument comes from which, and what was changed.

Not here, because no recording free of conditions was found for them: a
choir and a mandolin. Sung parts are played by a violin, a viola or a cello,
whichever has their range, and a mandolin or a lute by the guitar.

Kettledrums and plucked violins are in the two collections of Versilian
Studios and are not packed yet. Until they are, the piano plays a part for
kettledrums, and the harp or the plucked bass one for plucked strings.
