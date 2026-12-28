# The instruments beside the piano

Each `<name>.flac` here is one instrument: about every third key of it, and of
the guitar every key, one after the other in one file, from recordings of real
instruments that their makers gave away without any condition. `notes.json`
says of each note where in its file it begins, how long it is, how high it was
measured to be and how loud the whole file is, for `src/audio/instruments.ts`
to play every key exactly in tune by running the nearest note a little faster
or slower.

`violins`, `viola` and `cello` are groups that play together, in two channels.
`violin` is one violin by itself, in one channel like everybody else.
`<name>-soft.flac` and `<name>-loud.flac` hold the same instrument played softly
or hard. `violin-2` holds the soft takes of the same single violin, as loud as
the others: where two play against each other, they do not play the same
recordings.

They are packed without loss (FLAC), at the rate of the recordings and sixteen
bits deep: what comes out of them is what went in.

A bowed or blown note can be held longer than its recording. Such a note has
a stretch that runs round for as long as the key stays down (`turn` in the
list: where the stretch begins and ends, counted from the note's beginning).
Behind that stretch stands the end that the note had in the room, for the
players of an orchestra. They have short strokes too (`short`): each key that
was recorded twice, so that no two notes in a row are the same recording.

Every file begins with one sample that stands alone, a fiftieth of a second
in. Some ways to pack a sound put a moment of silence before everything, and not
all of them the same: the app finds by that sample how far a file was shifted.

No file here is part of the app's code or of what a browser keeps for times
without a connection. Each is fetched when a piece first needs it.

They are made by `scripts/instruments.py` from

- [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE), CC0
- [VCSL](https://github.com/sgossner/VCSL), CC0
- [the FreePats Spanish classical guitar](https://github.com/freepats/spanish-classical-guitar), CC0

`LICENSE` says which instrument comes from which, and what was changed.

## The drums

`drums.flac` is the kit that plays the drums of a song: 45 sounds, one after
the other, from the kick to the triangle. `drums.json` says of each sound
where in the file it begins, how long it is, and how loud it is beside a firm
stroke on the snare (every sound is stored as loud as the file allows, so
that the quiet ones lose nothing to the packing). `src/audio/drums.ts` plays
them, and `src/engine/drums/kit.ts` says which drum of a file is which sound
at which strength. They are made by `scripts/drums.py` from

- [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums), CC0
- the hand clap of [Body Percussion](https://github.com/sfzinstruments/body_percussion),
  CC0, as [kringel-samples](https://github.com/Gradigang-Solutions/kringel-samples) keeps it

Not here, because no recording free of conditions was found of one: a
mandolin. The guitar plays for it, and for a lute. The choir and those who sing
alone have folders of their own, `borrowed/choir` and `borrowed/singers`, for
their licences ask to be named.

Plucked violins are in the collections of Versilian Studios and are not
packed: the harp or the plucked bass plays a part for plucked strings.
