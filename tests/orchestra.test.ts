import { describe, expect, it } from 'vitest';
import type { Player } from '../src/engine/files/midi';
import { seatOrchestra } from '../src/engine/files/orchestra';
import { isOrchestra, soundNamed } from '../src/engine/score/players';
import { TICKS_PER_QUARTER as QUARTER } from '../src/engine/score/score';

// Orchestras as they are typed in: horns that are called English horns, parts in the wrong octave
// or the wrong key, and double basses that share the cello's line.

const [PIANO, VIOLIN, VIOLA, CELLO, BASS, TIMPANI] = [0, 40, 41, 42, 43, 47];
const [TRUMPET, HORN, OBOE, ENGLISH, FLUTE] = [56, 60, 68, 69, 73];

/** A part with one note on each beat. */
const part = (program: number, ...keys: number[]): Player => ({
  name: soundNamed(program)!,
  program,
  family: program >> 3,
  notes: keys.map((midi, i) => ({ midi, start: i * QUARTER, end: (i + 1) * QUARTER })),
  words: [],
});
const keysOf = (player: Player) => player.notes.map(({ midi }) => midi);
const times = (count: number, ...keys: number[]) =>
  Array.from({ length: count }, () => keys).flat();
/** C major and G major by turns, and who stands around whom a test is about. */
const violins = () => [
  part(VIOLIN, ...times(12, 76, 74)),
  part(VIOLIN, ...times(12, 67, 71)),
  part(VIOLA, ...times(12, 60, 62)),
];
const winds = () => [part(FLUTE, ...times(12, 84, 79)), part(OBOE, ...times(12, 72, 74))];

describe('an orchestra', () => {
  it('has horns and trumpets where its typist wrote English horns', () => {
    const horns = part(ENGLISH, ...times(12, 60, 62));
    const trumpets = part(ENGLISH, ...times(12, 67, 67));
    const drums = part(TIMPANI, ...times(12, 48, 43));
    const players = [...winds(), horns, trumpets, drums, ...violins()];
    expect(seatOrchestra(players, 'Orchestra')[0]).toContain('English horn');
    expect([horns.program, trumpets.program]).toEqual([HORN, TRUMPET]);
    expect(horns.name).toBe('Horn');
    // Where the list knows of one, it is one.
    const own = part(ENGLISH, 60, 62);
    seatOrchestra([...winds(), own, ...violins()], 'Orchestra: Flute, Oboe, English Horn, Strings');
    expect(own.program).toBe(ENGLISH);
  });

  it('has horns where a horn can play, and leaves their lowest notes where they are', () => {
    const seat = (horn: Player) => seatOrchestra([horn, part(PIANO, 48, 52, 55)], 'Horn, Piano');
    const high = part(HORN, 67, 72, 76, 84);
    seat(high);
    expect(keysOf(high)).toEqual([55, 60, 64, 72]);
    const both = part(HORN, 39, 51, 58, 63, 67, 70, 75, 79);
    seat(both);
    expect(keysOf(both)).toEqual([39, 51, 46, 51, 55, 58, 63, 67]);
    const right = part(HORN, 48, 60, 77);
    expect(seat(right)).toEqual([]);
    expect(keysOf(right)).toEqual([48, 60, 77]);
    // (A study for a horn alone keeps the keys that it was given.)
    const study = part(HORN, 67, 72, 76, 84);
    expect(seatOrchestra([study], 'Horn')).toEqual([]);
    expect(keysOf(study)).toEqual([67, 72, 76, 84]);
  });

  it('moves a part that was typed in the wrong key to where the others meet it', () => {
    // C and D, which belong to the two chords, written as G and A.
    const trumpets = part(TRUMPET, ...times(12, 79, 81));
    const players = [...winds(), trumpets, ...violins()];
    seatOrchestra(players, 'Orchestra');
    expect(keysOf(trumpets).slice(0, 2)).toEqual([72, 74]);
  });

  it('has double basses an octave under the cellos, also where the two share a line', () => {
    const line = times(12, 48, 43, 36);
    const printed = part(BASS, ...line);
    seatOrchestra([...violins(), part(CELLO, ...line), printed], 'Violins, Viola, Cello, Bass');
    // (The C under its lowest string is played an octave higher.)
    expect(keysOf(printed).slice(0, 3)).toEqual([36, 31, 36]);

    const players = [...violins(), part(CELLO, ...line)];
    const [remark] = seatOrchestra(players, 'String Orchestra');
    expect(remark).toContain('share one line');
    expect(players.map(({ name }) => name).slice(-2)).toEqual(['Cello', 'Double bass']);
    expect(keysOf(players.at(-1)!).slice(0, 3)).toEqual([36, 31, 36]);
  });

  it('is told from a quartet, which stays as it is', () => {
    const players = [...violins(), part(CELLO, ...times(12, 48, 43))];
    expect(seatOrchestra(players, 'String Quartet')).toEqual([]);
    expect(players).toHaveLength(4);
    expect(isOrchestra(['violin', 'violin', 'viola', 'cello'])).toBe(false);
    expect(isOrchestra(['violin', 'violin', 'viola', 'cello', 'bass'])).toBe(true);
    expect(isOrchestra(['oboe', 'horn', 'violin', 'violin', 'viola', 'cello'])).toBe(true);
    expect(isOrchestra(['flute', 'violin', 'viola', 'cello'])).toBe(false);
  });
});
