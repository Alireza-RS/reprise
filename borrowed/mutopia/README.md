# Free pieces

The [Mutopia Project](https://www.mutopiaproject.org) is a library of music that
people have typed in from old editions. Its site lets no other web page read its
files, so somebody who looked for Debussy's Clair de lune in the app found it and
could not hear it. These are the notes of its pieces that may be passed on by
anyone, or with their source named, so that they come with the app.

- `00.bin` to `39.bin` hold the notes, as MIDI files, about thirty pieces in each.
  A piece lies in the file that its number leaves when it is divided by forty.
  `src/engine/songs/pack.ts` says how they are read. The web page fetches one of them
  when a piece is wanted, the plugin fetches it from this repository.
- `list.txt` has the numbers of all of them. A number with a `b` is the second piece
  that has it.
- `NOTICE` names those whose licence asks for it, `LICENSE` says what was changed.

They are made by `scripts/pieces.py`, which lets LilyPond read the sources that the
project keeps [in one place](https://github.com/MutopiaProject/MutopiaProject). Of
1,263 such pieces it can read 1,242. Those whose makers ask for more than a name are in
[a folder of their own](../mutopia-share-alike).
