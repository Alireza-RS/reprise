# The choir

`choir.flac` is a choir on an "ah": fifteen notes, every third key from a bass's
E flat to a soprano's A, one after the other in one file, in two channels.
`notes.json` says of each note where it begins, how long it is, how high it was
measured to be and which stretch of it runs round while a key stays down. It is
the same kind of list as in `borrowed/instruments`, and `src/audio/instruments.ts`
plays both. Those who sing alone are in `borrowed/singers`.

The recordings are the "Ahh Choir" of [Fluid](https://packages.debian.org/source/stable/fluid-soundfont),
a collection of sounds by Frank Wen and helpers under the MIT licence. This
folder is apart from the other instruments because that licence asks for its
text to go wherever the sounds go. `scripts/choir.py` made the files.
