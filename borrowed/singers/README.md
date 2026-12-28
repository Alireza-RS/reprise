# The single singers

Eleven people, one file each: three sopranos, and two each of altos, tenors,
baritones and basses (`basso`). A file holds an "ah" at two or three heights,
one after the other. `notes.json` says of each of them where in the file it
begins, how high it is, how many samples one of its waves has and how many
waves there are, and by how much each key has to be turned up so that all are
equally loud.

The app does not play these files as they are. For each note of a song it takes
single waves out of them and sets them down one after the other, as far apart
as the height of the moment asks for: so a voice can glide from note to note,
sway, grow and fade, and the vowel stays the same.
`src/engine/score/singer.ts` does that, and `src/audio/singers.ts` plays it.
They sing no words.

The recordings are from VocalSet, a singing voice dataset by Julia Wilkins, Prem
Seetharaman, Alison Wahl and Bryan Pardo (2018), shared under the
[Creative Commons licence Attribution 4.0](https://creativecommons.org/licenses/by/4.0/):
<https://zenodo.org/records/1442513>. Each of these folders has its licence for
itself. `LICENSE` says what was changed, and `scripts/singers.py` made the files.
