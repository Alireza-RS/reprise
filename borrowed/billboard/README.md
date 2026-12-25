# The chords of the hits

`charts.txt` holds the chords of 742 songs that were in the American charts
between 1958 and 1991: which chord comes in which bar, when each line begins on
the record, which part of the song it belongs to, and who is in front. Musicians
wrote them down by ear for the
[McGill Billboard Project](https://ddmal.music.mcgill.ca/research/The_McGill_Billboard_Project_(Chord_Analysis_Dataset))
and gave them away (CC0). There is no tune in it, and there are no words.

It is made by `scripts/charts.ts` from
[a copy of the set](https://github.com/boomerr1/The-McGill-Billboard-Project):

    node --import ./scripts/as-ts.mjs scripts/charts.ts <the folder of that copy>

How it is written is explained at the top of `src/engine/charts/book.ts`, which
reads it. The script says which chords it had to make plainer, because no
songbook has a name for them: about 90 of 112,000.
