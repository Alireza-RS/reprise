# The numbers of Basic Pitch

`numbers.f32` holds the 16,702 trained numbers of
[Basic Pitch](https://github.com/spotify/basic-pitch), a small network by
Spotify's audio group that tells which notes sound in a recording, and when each
begins. They gave it away under the Apache licence 2.0 (`LICENSE`, `NOTICE`).
How it was made and trained:

> Rachel M. Bittner, Juan José Bosch, David Rubinstein, Gabriel Meseguer-Brocal
> and Sebastian Ewert: A Lightweight Instrument-Agnostic Model for Polyphonic
> Note Transcription and Multipitch Estimation. ICASSP 2022.

What was changed: the numbers themselves are as they were. They were taken out of
the package `@spotify/basic-pitch` 1.0.1, where they are stored for TensorFlow,
and written down one after the other. The 168,896 other numbers of the package,
the tables of a filter bank, were left out, because the app works them out from
their formula. `scripts/basic-pitch.ts` does it:

    npm pack @spotify/basic-pitch@1.0.1
    node scripts/basic-pitch.ts <the folder the archive was unpacked into>

The program around the numbers was written for this app: `picture.ts` turns sound
into a picture, `net.ts` does the network's arithmetic, `notes.ts` takes the notes
out of its answers (all in `src/engine/transcribe/`).
