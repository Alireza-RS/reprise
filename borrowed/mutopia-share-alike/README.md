# Pieces that are shared alike

These too are pieces that people of the [Mutopia Project](https://www.mutopiaproject.org)
have typed in from old editions, and that the app could find but not play. Whoever
typed them in allows every use and asks for two things: to be named, and that whoever
changes a piece and passes it on does so under the same terms. So they have a folder of
their own, apart from the pieces in [`borrowed/mutopia`](../mutopia), which ask for less.

- `00.bin` to `39.bin` hold the notes, as MIDI files, in the same way as over there. The
  web page fetches one of them when a piece is wanted, the plugin fetches it from this
  repository.
- `list.txt` has the numbers of all of them.
- `NOTICE` names every piece with whoever typed it in, `LICENSE` says what was changed.

They are made by `scripts/pieces.py` with the word `share-alike` at the end. Of 729 such
pieces it can read 709. (One more has no number in the library. The app finds a piece
that comes with it by its number, so it stays where it is.)
