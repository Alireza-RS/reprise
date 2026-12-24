import { describe, expect, it } from 'vitest';
import { LETTERS, spelledToMidi, type SpelledNote } from '../src/engine/music/notes';
import { pitchToAbc, writeSheet } from '../src/engine/score/abc';
import { HAIR, TICKS_PER_QUARTER as Q } from '../src/engine/score/score';
import {
  emptySheet,
  eventTicks,
  keyWith,
  meterTicks,
  type Meter,
  type ModeName,
} from '../src/engine/score/sheet';
import {
  layOut,
  namesFor,
  placed,
  spellLine,
  spellOne,
  strengthAt,
  type Nameless,
  type Stretch,
} from '../src/engine/score/spell';

const FOUR: Meter = { num: 4, den: 4 };
const THREE: Meter = { num: 3, den: 4 };
const TWO: Meter = { num: 2, den: 4 };
const SIX: Meter = { num: 6, den: 8 };

/** The stretches of one voice, from lengths in beats of a quarter. A rest is given as a length below zero. */
function stretches(lengths: readonly number[]): Stretch[] {
  let start = 0;
  return lengths.map((beats, i) => {
    const ticks = Math.round(Math.abs(beats) * Q);
    const pitches: SpelledNote[] =
      beats < 0 ? [] : [{ letter: LETTERS[i % 7]!, alter: 0, octave: 4 }];
    const stretch = { start, ticks, pitches };
    start += ticks;
    return stretch;
  });
}

/** What stands on the page for these lengths, as the text of the bar. */
function page(meter: Meter, lengths: readonly number[]): string {
  const given = stretches(lengths);
  const length = given.reduce((sum, s) => sum + s.ticks, 0);
  const empty = emptySheet({ meter });
  const { abc } = writeSheet({
    ...empty,
    bars: [{ id: 1, voices: [layOut(given, length, meter)] }],
  });
  return /\n([^\n]*) \|\]\n$/.exec(abc)![1]!;
}

describe('lengths, as printed music has them', () => {
  it('gives a note that one shape can show one shape', () => {
    expect(page(FOUR, [1, 1, 2])).toBe('C2 D2 E4');
    expect(page(FOUR, [3, 1])).toBe('C6 D2');
    expect(page(FOUR, [1.5, 0.5, 2])).toBe('C3 D E4');
    expect(page(FOUR, [4])).toBe('C8');
    expect(page(FOUR, [0.75, 0.25, 0.5, 0.5, 2])).toBe('C3/2D/2 EF G4');
    expect(page(SIX, [1.5, 1, 0.5])).toBe('C3 D2 E');
    expect(page(SIX, [3])).toBe('C6');
  });

  it('lets a note run over one place a step stronger than its own beginning, and no further', () => {
    // Short, long, short.
    expect(page(FOUR, [0.5, 1, 0.5, 2])).toBe('C D2 E F4');
    expect(page(FOUR, [1, 2, 1])).toBe('C2 D4 E2');
    expect(page(FOUR, [0.5, 1.5, 2])).toBe('C D3 E4');
    // The middle of a bar of four stays to be seen, unless a note begins on a beat.
    expect(page(FOUR, [1.5, 1, 1.5])).toBe('C3 D- D E3');
    expect(page(FOUR, [0.5, 3.5])).toBe('C D3- D4');
    expect(page(FOUR, [3.5, 0.5])).toBe('C4- C3 D');
    // In a bar of three no note hides two beats that it does not begin on.
    expect(page(THREE, [0.5, 2, 0.5])).toBe('CD- D3 E');
    expect(page(THREE, [1, 2])).toBe('C2 D4');
    // Sixteenths: over half a beat, not over a beat.
    expect(page(TWO, [0.25, 0.5, 0.25, 1])).toBe('C/2DE/2 F2');
    expect(page(TWO, [0.75, 0.5, 0.75])).toBe('C3/2D/2- D/2E3/2');
    // In 6/8 nothing hides the second beat.
    expect(page(SIX, [1, 1, 1])).toBe('C2 D- D E2');
  });

  it('cuts a rest at every place stronger than its beginning', () => {
    expect(page(FOUR, [1, -3])).toBe('C2 z2 z4');
    expect(page(FOUR, [-3, 1])).toBe('z4 z2 D2');
    expect(page(FOUR, [0.5, -1, 0.5, 2])).toBe('C z z E F4');
    expect(page(TWO, [0.25, -0.75, 1])).toBe('C/2 z/2 z E2');
    expect(page(TWO, [-0.75, 0.25, 1])).toBe('z z/2 D/2 E2');
    // Beats that are dotted themselves have dotted rests.
    expect(page(SIX, [1.5, -1.5])).toBe('C3 z3');
    expect(page(SIX, [0.5, -2.5])).toBe('C z2 z3');
    // A bar with nothing in it has one rest, whatever its length.
    expect(page(FOUR, [-4])).toBe('z8');
    expect(page(THREE, [-3])).toBe('z6');
    expect(page(SIX, [-3])).toBe('z6');
  });

  it('finds triplets: of a beat, of half a beat and of two beats', () => {
    const third = 1 / 3;
    expect(page(FOUR, [third, third, third, 1, 2])).toBe('(3:2:3CDE F2 G4');
    expect(page(FOUR, [2 * third, third, 1, 2])).toBe('(3:2:2C2 D E2 F4');
    expect(page(FOUR, [third, -third, third, 1, 2])).toBe('(3:2:3C z E F2 G4');
    expect(page(FOUR, [2 * third, 2 * third, 2 * third, 2])).toBe('(3:2:3C2 D2 E2 F4');
    expect(page(FOUR, [4 * third, 2 * third, 2])).toBe('(3:2:2C4 D2 E4');
    // In the second half of a bar as well, but not over its middle.
    expect(page(FOUR, [2, 2 * third, 2 * third, 2 * third])).toBe('C4 (3:2:3D2 E2 F2');
    expect(page(FOUR, [1, 2 * third, 2 * third, 2 * third, 1])).not.toContain('(3:2:3D2');
    const sixth = 1 / 6;
    expect(page(TWO, [sixth, sixth, sixth, 0.5, 1])).toBe('(3:2:3C/2D/2E/2 F G2');
    expect(page(TWO, [sixth, sixth, sixth, sixth, sixth, sixth, 1])).toBe(
      '(3:2:3C/2D/2E/2 (3:2:3F/2G/2A/2 B2',
    );
    // Swung pairs beside even ones, each beat for itself.
    expect(page(TWO, [2 * third, third, 0.5, 0.5])).toBe('(3:2:2C2 D EF');
    // A note that is held into a triplet is cut where the triplet begins.
    expect(page(TWO, [0.5, 0.5 + third, third, third])).toBe('CD- (3:2:3DEF');
    // Three in a beat of three are no triplet.
    expect(page(SIX, [0.5, 0.5, 0.5, 1.5])).toBe('CDE F3');
  });

  it('counts a pickup from its end', () => {
    // Three and a half beats before the first bar line: the half beat comes first, then the middle of the bar.
    expect(page(FOUR, [3.5])).toBe('C3- C4');
    expect(page(FOUR, [0.5, 1])).toBe('C D2');
    expect(page(THREE, [0.5, 0.5])).toBe('CD');
    expect(page(FOUR, [0.5, 1 / 3, 1 / 3, 1 / 3])).toBe('C (3:2:3DEF');
  });

  it('keeps every length and every place, whatever the rhythm', () => {
    let seed = 7;
    const chance = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let round = 0; round < 3000; round += 1) {
      const meter = [FOUR, THREE, TWO, SIX, { num: 5, den: 4 }, { num: 7, den: 8 }][round % 6]!;
      const beats = meterTicks(meter) / Q;
      // Every beat is divided into halves of halves or into thirds, and notes are held over some of the divisions.
      const at = [0];
      for (let beat = 0; beat < beats; beat += 1) {
        const width = Math.min(1, beats - beat);
        const parts =
          width < 1 || (meter.den === 8 && meter.num % 3 === 0)
            ? 2
            : [1, 2, 4, 3, 6][Math.floor(chance() * 5)]!;
        for (let i = 1; i <= parts; i += 1) if (chance() < 0.7) at.push(beat + (width * i) / parts);
      }
      if (at.at(-1) !== beats) at.push(beats);
      const lengths = at.slice(1).map((end, i) => (chance() < 0.2 ? -1 : 1) * (end - at[i]!));
      const given = stretches(lengths);
      const events = layOut(given, meterTicks(meter), meter);
      const where = `${meter.num}/${meter.den}: ${lengths.map((l) => l.toFixed(3)).join(' ')}`;
      let position = 0;
      let next = 0;
      for (const stretch of given) {
        expect(Math.abs(position - stretch.start), where).toBeLessThan(HAIR);
        const own: typeof events = [];
        while (next < events.length && position < stretch.start + stretch.ticks - HAIR) {
          own.push(events[next]!);
          position += eventTicks(events[next]!);
          next += 1;
        }
        // All the shapes of one sound are the same notes, tied, and the last one lets go.
        const names = stretch.pitches.map(pitchToAbc);
        for (const event of own) expect(event.pitches.map(pitchToAbc), where).toEqual(names);
        if (names.length)
          expect(
            own.map((e) => !!e.pitches[0]!.tie),
            where,
          ).toEqual(own.map((_, i) => i < own.length - 1));
      }
      expect(Math.abs(position - meterTicks(meter)), where).toBeLessThan(HAIR);
      expect(next, where).toBe(events.length);
      // The notes of a triplet fill it.
      let group = 0;
      events.forEach((event, i) => {
        if (event.tuplet) group += eventTicks(event);
        const ends = event.tuplet && (!events[i + 1]?.tuplet || events[i + 1]!.opens);
        if (!ends) return;
        const wholes = [0.5, 1, 2].some((width) => Math.abs(group - width * Q) < HAIR);
        expect(wholes, `${where}: a group of ${group / Q}`).toBe(true);
        group = 0;
      });
    }
  });

  it('knows how strongly each place in a bar is felt', () => {
    const levels = (meter: Meter, step: number, count: number) =>
      Array.from({ length: count }, (_, i) => strengthAt(i * step * Q, meter));
    expect(levels(FOUR, 0.5, 8)).toEqual([0, 3, 2, 3, 1, 3, 2, 3]);
    expect(levels(THREE, 0.5, 6)).toEqual([0, 3, 2, 3, 2, 3]);
    expect(levels(TWO, 0.25, 8)).toEqual([0, 4, 3, 4, 2, 4, 3, 4]);
    expect(levels(SIX, 0.5, 6)).toEqual([0, 4, 4, 2, 4, 4]);
    expect(levels({ num: 12, den: 8 }, 1.5, 4)).toEqual([0, 2, 1, 2]);
  });
});

describe('names of notes', () => {
  const names = (key: [number, ModeName], midis: readonly number[]) =>
    spellLine(midis, keyWith(...key))
      .map(pitchToAbc)
      .join(' ');

  it('takes them from the key', () => {
    expect(names([0, 'major'], [60, 62, 64, 65, 67, 69, 71, 72])).toBe('C D E F G A B c');
    expect(names([1, 'major'], [66])).toBe('^F');
    expect(names([-1, 'major'], [70])).toBe('_B');
    expect(names([-3, 'minor'], [60, 63, 68, 70])).toBe('C _E _A _B');
    expect(names([4, 'major'], [68, 63, 61])).toBe('^G ^D ^C');
    expect(names([-6, 'major'], [71, 66])).toBe('_c _G');
    expect(names([7, 'major'], [60, 65])).toBe('^B, ^E');
  });

  it('gives the five other keys the names that are usual in major, and in minor and what is like it', () => {
    const others = [61, 63, 66, 68, 70];
    const inC = (mode: ModeName) =>
      others.map((midi) => pitchToAbc(spellOne(midi, keyWith(0, mode)))).join(' ');
    expect(inC('major')).toBe('^C _E ^F ^G _B');
    expect(inC('minor')).toBe('^C ^D ^F ^G _B');
    expect(inC('dorian')).toBe('^C _E ^F ^G _B');
    expect(inC('mixolydian')).toBe('^C ^D ^F ^G _B');
    expect(inC('phrygian')).toBe('^C ^D ^F ^G ^A');
  });

  it('writes the leading note of a minor key as a raised one', () => {
    expect(names([0, 'minor'], [68, 69])).toBe('^G A');
    expect(names([0, 'minor'], [68])).toBe('^G');
    expect(names([-1, 'minor'], [61])).toBe('^C');
    expect(names([-3, 'minor'], [71])).toBe('B');
    expect(names([3, 'minor'], [65])).toBe('^E');
  });

  it('lets a note between two others lean towards where it goes', () => {
    // Up through a half step, and down through the same key.
    expect(names([0, 'major'], [62, 63, 64])).toBe('D ^D E');
    expect(names([0, 'major'], [64, 63, 62])).toBe('E _E D');
    expect(names([0, 'major'], [67, 68, 69])).toBe('G ^G A');
    expect(names([0, 'major'], [69, 68, 67])).toBe('A _A G');
    expect(names([1, 'major'], [65, 66])).toBe('^E ^F');
  });

  it('looks at what sounds around it, and lets the same key keep its name', () => {
    /** Chords of a quarter note each, in C, with the names their notes get. */
    const named = (signature: number, ...chords: number[][]) => {
      const key = keyWith(signature, 'major');
      const all = chords.map((midis, i) =>
        midis.map((midi): Nameless => ({
          midi,
          start: i * Q,
          end: (i + 1) * Q,
          key,
        })),
      );
      const names = namesFor(all.flat());
      return all
        .map((notes) => notes.map((n) => pitchToAbc(placed(n.midi, names.get(n)!))).join(''))
        .join(' ');
    };
    expect(named(0, [60, 64, 67], [65, 68, 72], [60, 64, 67])).toBe('CEG F_Ac CEG');
    expect(named(0, [60, 64, 69], [64, 68, 71], [60, 64, 69])).toBe('CEA E^GB CEA');
    expect(named(0, [62, 66, 69], [62, 67, 71])).toBe('D^FA DGB');
    expect(named(0, [60, 63, 67], [58, 62, 65])).toBe('C_EG _B,DF');
    // Far from the signature: the names found first help the others.
    expect(named(0, [61, 65, 68], [63, 66, 70], [56, 60, 63, 66])).toBe('_DF_A _E_G_B _A,C_E_G');
    expect(named(0, [66, 70, 73], [68, 71, 76], [66, 70, 73, 76])).toBe('^F^A^c ^GBe ^F^A^ce');
    // The last one goes up to E, and so all of them are D sharp.
    const key = keyWith(0, 'major');
    const line = [63, 63, 63, 64].map((midi, i): Nameless => ({
      midi,
      start: i * 5040,
      end: (i + 1) * 5040,
      key,
    }));
    line.forEach((n, i) => (n.next = line[i + 1]));
    const names = namesFor(line);
    expect(line.map((n) => names.get(n)!.letter).join('')).toBe('DDDE');
    // One and the same key between two others: up through it, and down.
    const through = (...midis: number[]) => {
      const run = midis.map((midi, i): Nameless => ({ midi, start: i * Q, end: (i + 1) * Q, key }));
      run.forEach((n, i) => (n.next = run[i + 1]));
      const found = namesFor(run);
      return run.map((n) => pitchToAbc(placed(n.midi, found.get(n)!))).join(' ');
    };
    expect(through(62, 63, 64)).toBe('D ^D E');
    expect(through(64, 63, 62)).toBe('E _E D');
  });

  it('gives every key of the keyboard a name that sounds like it, in every key', () => {
    for (const mode of ['major', 'minor', 'dorian', 'mixolydian'] as const)
      for (let signature = -7; signature <= 7; signature += 1)
        for (let midi = 21; midi <= 108; midi += 1)
          for (const next of [undefined, midi - 1, midi + 1, midi + 5]) {
            const name = spellOne(midi, keyWith(signature, mode), next);
            const where = `${signature} ${mode} ${midi} ${next}: ${pitchToAbc(name)}`;
            expect(spelledToMidi(name), where).toBe(midi);
            expect(Math.abs(name.alter), where).toBeLessThanOrEqual(2);
          }
  });
});

describe('a note as text', () => {
  it('has its letter for the octave, and commas and strokes for the others', () => {
    const at = (octave: number, alter = 0) => pitchToAbc({ letter: 'E', octave, alter });
    expect([1, 2, 3, 4, 5, 6, 7].map((octave) => at(octave))).toEqual([
      'E,,,',
      'E,,',
      'E,',
      'E',
      'e',
      "e'",
      "e''",
    ]);
    expect([-2, -1, -0.5, 0.5, 1, 2].map((alter) => at(4, alter))).toEqual([
      '__E',
      '_E',
      '_/E',
      '^/E',
      '^E',
      '^^E',
    ]);
  });
});
