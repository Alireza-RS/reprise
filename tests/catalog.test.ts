import { describe, expect, it } from 'vitest';
import { isNatural } from '../src/engine/music/notes';
import { Catalog, GUITAR_FIRST_POSITION } from '../src/engine/skills/catalog';
import { builtInSongs, loadSong } from '../src/engine/songs/library';

// The list of everything there is to learn. The numbers in it are written by
// hand, so they are held here against what they stand for.

const own = (id: string, notes: string) =>
  loadSong({
    id,
    title: id,
    abc: `X:1\nT:${id}\nM:4/4\nL:1/4\nK:C\n${notes}|]`,
    source: 'made for this test',
    origin: 'mine',
  });
const catalog = new Catalog([
  ...builtInSongs(),
  own('chord-first', '"C"CDEF|GFED|CDEF|G4'),
  own('chord-last', 'CDEF|GFED|CDEF|"C"G4'),
]);

describe('skills that hang on no song', () => {
  it('ask about as many intervals as there are answers to choose from, each of them once', () => {
    const games = catalog.fixedSkills().filter((def) => def.params.game === 'interval');
    // Half steps to the names that a title uses for them.
    const called: Record<string, RegExp> = {
      '2 4 7 12': /second, third, fifth or octave/,
      '2 3 4 5 7 9 12': /seconds to sixths and the octave/,
      '1 2 3 4 5 6 7 8 9 10 11 12': /any interval up to an octave/,
    };
    expect(games).toHaveLength(3);
    for (const { id, title, params, options } of games) {
      const set = params.set as number[];
      expect(options, id).toBe(set.length);
      expect(called[set.join(' ')], id).toBeDefined();
      expect(title, id).toMatch(called[set.join(' ')]!);
    }
  });

  it('ask for one of two where there are only two', () => {
    for (const id of ['ear.higher', 'ear.step-jump', 'ear.mode', 'ear.meter'])
      expect(catalog.get(id)!.options, id).toBe(2);
  });

  it('have the notes of the first position on the guitar: every white one on the open strings and three frets', () => {
    const strings = [40, 45, 50, 55, 59, 64];
    const reached = strings.flatMap((open) => [0, 1, 2, 3].map((fret) => open + fret));
    const natural = [...new Set(reached.filter(isNatural))].sort((a, b) => a - b);
    expect(GUITAR_FIRST_POSITION).toEqual(natural);
    for (const midi of natural)
      expect(catalog.get(`guitar.note.${midi}`)!.options, `${midi}`).toBe(natural.length);
  });

  it('rest on things that are there', () => {
    for (const { id, prereqs } of catalog.fixedSkills())
      for (const under of prereqs) expect(catalog.get(under), `${id}: ${under}`).not.toBeNull();
  });
});

describe('notes', () => {
  it('are there from the lowest key of a piano to the highest, and no further', () => {
    for (const kind of ['reading', 'keys'])
      for (const clef of ['treble', 'bass']) {
        const has = (midi: number) => catalog.get(`${kind}.${clef}.${midi}`);
        expect([has(20), has(109)]).toEqual([null, null]);
        expect(has(21)).toMatchObject({ short: 'A0' });
        expect(has(108)).toMatchObject({ short: 'C8' });
        // The seven letters, and the twelve keys of an octave.
        expect(has(60)!.options).toBe(kind === 'reading' ? 7 : 12);
      }
  });
});

describe('the way through a song', () => {
  it('brings every note once, with the first bars it is needed in', () => {
    for (const song of catalog.allSongs()) {
      const met = new Set<string>();
      for (const { chunk, newNotes } of catalog.path(song.id)!.steps) {
        const here = song.score.melody.filter(
          ({ bar }) => chunk.fromBar <= bar && bar <= chunk.toBar,
        );
        const where = `${song.id} ${chunk.id}`;
        for (const { find, midi } of newNotes) {
          expect(met.has(find), `${where}: ${find}`).toBe(false);
          met.add(find);
          expect(
            here.map((n) => Math.round(n.midi)),
            where,
          ).toContain(midi);
        }
        // Nothing is asked for in these bars that has not been brought by now.
        const keys = [...met].map((find) => Number(find.split('.')[2]!.split('-')[0]));
        for (const { midi } of here) expect(keys, where).toContain(Math.round(midi));
      }
    }
  });

  it('ends with the whole of it, from the first bar to the last', () => {
    for (const song of catalog.allSongs()) {
      const { through, whole, ...path } = catalog.path(song.id)!;
      expect(path.all, song.id).toHaveLength(1);
      const all = path.all[0]!;
      const bars = song.score.melody.map((n) => n.bar);
      expect(all.chunk.fromBar, song.id).toBe(Math.min(...bars));
      expect(all.chunk.toBar, song.id).toBeGreaterThanOrEqual(Math.max(...bars));
      for (const id of [through, whole]) expect(catalog.get(id)!.prereqs, id).toEqual([all.time]);
    }
  });

  it('asks for chords in every part that has one, at its first bar or at its last', () => {
    const withChords = (id: string) =>
      catalog
        .path(id)!
        .steps.filter((step) => step.chords)
        .map(({ chunk }) => chunk.id);
    for (const id of ['chord-first', 'chord-last']) {
      const bar = id === 'chord-first' ? 1 : 4;
      const long = catalog.path(id)!.steps.filter(({ chunk }) => chunk.level >= 1);
      const some = long.filter(({ chunk }) => chunk.fromBar <= bar && bar <= chunk.toBar);
      expect(some.length, id).toBeGreaterThan(0);
      expect(withChords(id), id).toEqual(some.map(({ chunk }) => chunk.id));
    }
  });
});
