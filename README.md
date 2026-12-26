# The list of free pieces

This branch holds one thing: the list of the free pieces of music that [Reprise](https://github.com/Alireza-RS/reprise)
can look up. It has 3,616 pieces, as three free libraries stood on 2026-12-26.

- `catalogue-1.txt` is the list, one piece to a line.
- `catalogue-1.stamp` is one line that names it: when it was made, how many pieces it has, how
  long it is, and its fingerprint (SHA-256).

A job in the repository makes both on every day on which one of the libraries has changed
(`.github/workflows/list.yml` on the main branch). The app looks here for a newer list than the
one it was built with. Nothing here is written by hand.

The libraries are [OpenEWLD](https://github.com/00sapo/OpenEWLD),
[OpenScore Lieder](https://github.com/OpenScore/Lieder) and the
[Mutopia Project](https://www.mutopiaproject.org). The list holds what their pieces are called
and where they are. The music itself stays with them.
