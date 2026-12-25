# The piano

`piano.mp3` is what the app plays its notes with: thirty notes of a concert
grand, every third key from the lowest A to the highest C, struck neither softly
nor hard. `notes.json` says of each note where in the file it begins, when it is
struck, how long it is, and how high it was measured to be: a grand is not tuned
like a formula, its lowest notes are lower and its highest ones higher than that.
`src/audio/piano.ts` strikes the keys in between by running the nearest note a
little faster or slower, by one key at the most, and puts every key exactly in
tune.

The file is packed as MP3 at the finest setting of its coder (LAME, quality 0).
What the packing changes lies 47 to 55 dB under the sound, measured against the
recording before it was packed. No hiss was found in it: before each stroke the
file is 96 dB and more under the stroke.

It is made by `scripts/piano.py` from the
[Salamander Grand Piano](https://github.com/sfzinstruments/SalamanderGrandPiano)
by Alexander Holm, which is shared under the
[Creative Commons licence Attribution 3.0](https://creativecommons.org/licenses/by/3.0/).
`LICENSE` says what was changed.
