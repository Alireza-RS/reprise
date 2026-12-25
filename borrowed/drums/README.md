# The sounds of the rap beats

`sounds.bin` is what the beats of the rap flow lab are played with. It begins
with the length of a list (four bytes, the lowest first) and the list itself:
the name of each sound, its samples a second, its bits, and how many samples it
has. Then come the sounds, one after the other: in 16 bits, or in 8 bits that
store small values finely and large ones coarsely (µ-law, 255).
`src/engine/flow/kit.ts` reads it.

It is made by `scripts/sounds.py` from these recordings:

- [tidalcycles/sounds-tr808-fischer](https://github.com/tidalcycles/sounds-tr808-fischer), CC0
- [sfzinstruments/virtuosity_drums](https://github.com/sfzinstruments/virtuosity_drums), CC0
- [gradigang-solutions/kringel-samples](https://github.com/gradigang-solutions/kringel-samples), CC0
- [sfzinstruments/dsmolken.double-bass](https://github.com/sfzinstruments/dsmolken.double-bass), CC0
- [sfzinstruments/jlearman.jRhodes3c](https://github.com/sfzinstruments/jlearman.jRhodes3c), CC BY 4.0.
  Its author asks for the words in `LICENSE` here: based on jRhodes3d.

The patterns, the bass lines and the chords were written for this app, after
what is published about each style. Each beat names its sources on its page.
