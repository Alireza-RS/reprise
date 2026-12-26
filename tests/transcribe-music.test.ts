// What is made of the notes that were heard: the tune, the beat, the bars, the
// key, the chords, and the page.

import { describe, expect, it } from 'vitest';
import { partnersOf, songOf } from '../src/engine/files/filesong';
import { dice } from '../src/engine/random';
import { readAbc, writeSheet } from '../src/engine/score/abc';
import { sounding } from '../src/engine/score/sheet';
import { builtInSongs } from '../src/engine/songs/library';
import { countsOf, signsOf } from '../src/engine/transcribe/bars';
import { beatAt, beatsIn, paceOf, type Beats, type Known } from '../src/engine/transcribe/beats';
import { recounted } from '../src/engine/transcribe/recount';
import {
  barAt,
  linesOf,
  meterOf,
  namedChords,
  pageFor,
  type Wanted,
} from '../src/engine/transcribe/draft';
import { chordsIn, hasChords } from '../src/engine/transcribe/harmony';
import type { KeyGuess } from '../src/engine/listen/keyfind';
import { howClear, shareRight } from '../src/engine/transcribe/how';
import { KEYS, LOWEST_KEY, columnAt } from '../src/engine/transcribe/net';
import { notesIn, THERE, type HeardNote } from '../src/engine/transcribe/notes';
import { keyOf, readingOf, type Reading } from '../src/engine/transcribe/reading';
import { tuneIn } from '../src/engine/transcribe/tune';
import { listenTo, perfectly, played, strings, type Struck } from './helpers/recordings';

const there = (notes: readonly HeardNote[]) => notes.filter((n) => n.sure > THERE);
const keys = (notes: readonly { midi: number }[]) => notes.map((n) => n.midi);
/** Of two rows of notes: how many are in both, as the F measure from 0 to 1. */
const shared = (got: readonly Struck[], want: readonly Struck[], near = 0.05) => {
  const left = new Set(got);
  let hits = 0;
  for (const one of want) {
    const hit = [...left].find((n) => n.midi === one.midi && Math.abs(n.from - one.from) < near);
    if (hit) left.delete(hit);
    if (hit) hits += 1;
  }
  return (2 * hits) / (got.length + want.length);
};

describe('the notes', () => {
  it('are the ones that were struck, and not their overtones', async () => {
    // Low strings are full of overtones: octaves, fifths and thirds far above them.
    for (const midi of [36, 43, 52]) {
      const { heard } = await listenTo(strings([{ midi, from: 0.4, to: 2.2 }], 2.6));
      expect(keys(there(heard.notes)), `${midi}`).toEqual([midi]);
      // (The lower a string, the longer it takes until its pitch can be told, and the wider its beginning.)
      expect(Math.abs(there(heard.notes)[0]!.from - 0.4)).toBeLessThan(0.08);
    }
  });

  it('are heard each time one is struck again', async () => {
    const notes = Array.from({ length: 9 }, (_, i) => ({
      midi: 64,
      from: 0.4 + 0.24 * i,
      to: 0.6 + 0.24 * i,
    }));
    const { heard } = await listenTo(strings(notes, 3));
    expect(keys(there(heard.notes))).toEqual(keys(notes));
  });

  it('are heard together in a chord, also in the octave', async () => {
    for (const chord of [
      [48, 55, 60, 64],
      [45, 52, 57, 61, 64],
      [60, 72],
    ]) {
      const { heard } = await listenTo(
        strings(
          chord.map((midi) => ({ midi, from: 0.5, to: 2 })),
          2.4,
        ),
      );
      expect(keys(there(heard.notes)).sort((a, b) => a - b)).toEqual(chord);
    }
  });
});

describe('the notes in a picture', () => {
  /** Rows of one key: how plainly it sounds from one column to another, and where it surely begins. */
  const paint = (
    rows: readonly { midi: number; from: number; to: number; sounds: number | number[] }[],
    begins: readonly (readonly [number, number])[],
    columns = 200,
  ) => {
    const activity = {
      columns,
      sounds: new Float32Array(columns * KEYS),
      begins: new Float32Array(columns * KEYS),
    };
    for (const { midi, from, to, sounds } of rows)
      for (let c = from; c < to; c += 1)
        activity.sounds[c * KEYS + midi - LOWEST_KEY] =
          typeof sounds === 'number' ? sounds : (sounds[c - from] ?? sounds.at(-1)!);
    for (const [midi, column] of begins) activity.begins[column * KEYS + midi - LOWEST_KEY] = 0.9;
    return there(notesIn(activity)).map(({ midi, from, to }) => {
      return [midi, Math.round(columnAt(from)), Math.round(columnAt(to))];
    });
  };

  it('begin where the network says so, and last until the key is silent', () => {
    const rows = [{ midi: 60, from: 20, to: 100, sounds: 0.9 }];
    expect(paint(rows, [[60, 20]])).toEqual([[60, 20, 100]]);
    // Struck again without a gap, it is two notes.
    expect(
      paint(rows, [
        [60, 20],
        [60, 60],
      ]),
    ).toEqual([
      [60, 20, 60],
      [60, 60, 100],
    ]);
    // Where the sound sinks for a moment is no end, where it is gone for longer is one.
    const sinks = (long: number) => [
      { midi: 60, from: 20, to: 60, sounds: 0.7 },
      { midi: 60, from: 60, to: 60 + long, sounds: 0.25 },
      { midi: 60, from: 60 + long, to: 110, sounds: 0.6 },
    ];
    expect(paint(sinks(5), [[60, 20]])).toEqual([[60, 20, 110]]);
    expect(paint(sinks(12), [[60, 20]])[0]).toEqual([60, 20, 60]);
    // What is over at once is no note.
    expect(paint([{ midi: 60, from: 20, to: 27, sounds: 0.9 }], [[60, 20]])).toEqual([]);
  });

  it('are also there when nobody noticed how they began', () => {
    // A hard stroke on another key, and one that swells, as a voice or a bow does.
    const rows = [
      { midi: 72, from: 10, to: 60, sounds: 0.9 },
      { midi: 60, from: 80, to: 160, sounds: [0.1, 0.2, 0.31, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9] },
    ];
    expect(paint(rows, [[72, 10]])).toEqual([
      [72, 10, 60],
      // (Its last column is not counted.)
      [60, 82, 159],
    ]);
  });

  it('are doubted where they may be overtones of a stronger one', () => {
    /** How sure a soft note is that begins together with a loud one so many keys beneath it. */
    const sure = (up: number) => {
      const columns = 100;
      const sounds = new Float32Array(columns * KEYS);
      const begins = new Float32Array(columns * KEYS);
      const rows = [
        [45, 0.9, 0.95],
        [45 + up, 0.45, 0.65],
      ] as const;
      for (const [midi, loud, struck] of rows) {
        begins[20 * KEYS + midi - LOWEST_KEY] = struck;
        for (let c = 20; c < 80; c += 1) sounds[c * KEYS + midi - LOWEST_KEY] = loud;
      }
      return notesIn({ columns, sounds, begins }).find(({ midi }) => midi === 45 + up)!.sure;
    };
    // An octave above it, an octave and a fifth, two octaves, and so on. The key below each of these is none.
    for (const up of [12, 19, 24, 28, 31, 34, 36])
      expect(sure(up), `${up} keys above`).toBeLessThan(sure(up - 1) - 0.1);
  });

  it('are not heard a second time on the keys beside them', () => {
    const rows = [
      { midi: 60, from: 20, to: 100, sounds: 0.9 },
      { midi: 59, from: 20, to: 100, sounds: 0.5 },
      { midi: 61, from: 20, to: 100, sounds: 0.5 },
      { midi: 65, from: 120, to: 180, sounds: 0.9 },
      { midi: 66, from: 120, to: 180, sounds: 0.5 },
    ];
    expect(
      paint(rows, [
        [60, 20],
        [65, 120],
      ]),
    ).toEqual([
      [60, 20, 100],
      [65, 120, 180],
    ]);
  });
});

describe('the tune', () => {
  it('is found among its chords, however often they are struck', () => {
    const faults: string[] = [];
    for (const { id } of builtInSongs())
      for (const chords of [1, 2, 3, 4]) {
        const { notes, tune } = played(id, { chords, off: 0 });
        const heard = perfectly(notes);
        const share = shared(tuneIn(heard.notes, heard.activity), tune);
        if (share < 0.97) faults.push(`${id} ${chords}: ${share.toFixed(2)}`);
      }
    expect(faults).toEqual([]);
  });

  it('is not lost when it goes below its usual range for a moment', () => {
    const tune = [69, 71, 72, 74, 67, 74, 72, 71, 69, 72, 76, 74].map((midi, i) => ({
      midi,
      from: 0.5 * i,
      to: 0.5 * i + 0.45,
      force: 1.3,
    }));
    const bass = [0, 1, 2, 3, 4, 5].map((i) => ({ midi: 43, from: i, to: i + 0.9, force: 0.7 }));
    const heard = perfectly([...tune, ...bass].sort((a, b) => a.from - b.from));
    expect(keys(tuneIn(heard.notes, heard.activity))).toEqual(keys(tune));
  });

  /** A tune with chords beneath, both given as a key, a beginning and an end. */
  const of = (tune: [number, number, number][], beneath: [number, number, number][]) => {
    const struck = (force: number) => (row: [number, number, number]) => ({
      midi: row[0],
      from: row[1],
      to: row[2],
      force,
    });
    const heard = perfectly(
      [...tune.map(struck(1.2)), ...beneath.map(struck(0.8))].sort((a, b) => a.from - b.from),
    );
    return keys(tuneIn(heard.notes, heard.activity));
  };
  const steps: [number, number, number][] = [64, 65, 67, 69, 67, 65, 64, 62].map((midi, i) => [
    midi,
    0.5 * i,
    0.5 * i + 0.47,
  ]);
  /** A chord that is struck again and again from one moment to another. */
  const again = (chord: number[], from: number, to: number, every = 0.5) =>
    Array.from({ length: Math.round((to - from) / every) }, (_, i) =>
      chord.map((midi): [number, number, number] => [
        midi,
        from + every * i,
        from + every * (i + 1) - 0.03,
      ]),
    ).flat();

  it('ends with its last long note, and not with the chords that are struck beneath it', () => {
    const under = again([48, 52, 55], 0, 4);
    // The chord goes on as long as the note, or longer.
    for (const until of [6, 7.5]) {
      const got = of([...steps, [60, 4, 6]], [...under, ...again([48, 52, 55], 4, until, 0.25)]);
      expect(got.join(' '), `${until}`).toEqual([...steps.map(([midi]) => midi), 60].join(' '));
    }
    // Another chord comes in while the note still lies there.
    const two = of(
      [...steps, [60, 4, 8]],
      [...under, ...again([48, 53, 57], 4, 6), ...again([48, 52, 55], 6, 8)],
    );
    expect(two.at(-1)).toBe(60);
  });

  it('goes on after a long note when something new comes', () => {
    // The long note has chords beneath it, and then the tune walks down to its end.
    const down: [number, number, number][] = [71, 69, 67, 65, 64, 62, 60].map((midi, i) => [
      midi,
      6 + 0.5 * i,
      6.47 + 0.5 * i,
    ]);
    const got = of([...steps, [72, 4, 5.98], ...down], again([48, 52, 55], 0, 9.5));
    expect(got).toEqual([...steps.map(([midi]) => midi), 72, ...down.map(([midi]) => midi)]);
  });

  it('is not cut short where strings ring into each other', async () => {
    const ringing = [64, 67, 72, 71, 69, 67, 65, 64, 62, 60].map((midi, i) => ({
      midi,
      from: 0.4 + 0.4 * i,
      to: 1.5 + 0.4 * i,
    }));
    const { heard } = await listenTo(strings(ringing, 5.6));
    expect(keys(heard.tune)).toEqual(keys(ringing));
  });

  it('does not end with a high note that is over at once, and the chord goes on', () => {
    // E, short and on top, and then the last note under it: C, which was in the chord with the E as well.
    const line = [67, 69, 71, 72, 74, 76, 74, 72, 71, 72, 74, 76, 72];
    const tune = line.map((midi, i): Struck => {
      const long = i === 11 ? 0.3 : i === 12 ? 2 : 0.45;
      return { midi, from: i / 2, to: i / 2 + long, force: 1.3 };
    });
    const chord = (midis: number[], from: number, long: number) =>
      midis.map((midi): Struck => ({ midi, from, to: from + long, force: 0.6 }));
    const others = [
      ...[0, 1, 2, 3, 4, 5].flatMap((from) => chord([48, 52, 55], from, 0.9)),
      ...chord([60, 64, 67, 72], 5.5, 0.4),
      ...chord([60, 64, 67], 6, 2),
    ];
    const heard = perfectly([...tune, ...others].sort((a, b) => a.from - b.from));
    expect(keys(tuneIn(heard.notes, heard.activity))).toEqual(line);
  });

  it('is there up to the end of a recording that breaks off', () => {
    const line = [60, 64, 67, 72, 71, 67, 65, 64];
    const notes = [
      ...line.map((midi, i) => ({ midi, from: i / 2, to: i / 2 + 0.45, force: 1.3 })),
      ...[0, 1, 2, 3].flatMap((from) =>
        [48, 52, 55].map((midi) => ({ midi, from, to: from + 0.95, force: 0.7 })),
      ),
    ].sort((a, b) => a.from - b.from);
    const { notes: heard, activity } = perfectly(notes);
    // A twentieth of a second of the last note, and that was it.
    const columns = columnAt(3.55);
    const cut = {
      columns,
      sounds: activity.sounds.slice(0, columns * KEYS),
      begins: activity.begins.slice(0, columns * KEYS),
    };
    expect(keys(tuneIn(heard, cut))).toEqual(line);
  });

  it('is nothing where there is nothing', () => {
    expect(
      tuneIn([], { columns: 0, sounds: new Float32Array(), begins: new Float32Array() }),
    ).toEqual([]);
  });
});

/** Notes on a grid, as a hand would play them: a little early or late. */
function hand(rows: readonly (readonly number[])[], beat: number, start = 1, seed = 4) {
  const roll = dice(seed);
  return rows.map(([midi, from, to, force = 1]): HeardNote => {
    const at = start + from! * beat + 0.016 * (2 * roll() - 1);
    return { midi: midi!, from: at, to: start + to! * beat, sure: 0.95, loud: 0.5 * force };
  });
}

/** Bars of a bass note and two or three chords, "oom-pah-pah", and a tune of two notes to a bar. */
function dance(inBar: number, bars: number, beat: number, start = 1, seed = 4) {
  const rows: number[][] = [];
  const roots = [48, 53, 55, 48];
  for (let bar = 0; bar < bars; bar += 1) {
    const at = bar * inBar;
    const root = roots[bar % 4]!;
    rows.push([root - 12, at, at + 0.9]);
    for (let i = 1; i < inBar; i += 1)
      rows.push([root + 4, at + i, at + i + 0.8], [root + 7, at + i, at + i + 0.8]);
    rows.push([root + 16 + (bar % 3), at, at + inBar - 1.1, 1.3]);
    rows.push([root + 19, at + inBar - 1, at + inBar - 0.1, 1.3]);
  }
  return hand(rows, beat, start, seed).sort((a, b) => a.from - b.from);
}

describe('the beat', () => {
  it('is found at slow and quick paces, wherever the music begins', () => {
    for (const bpm of [66, 84, 108, 132]) {
      const notes = dance(4, 10, 60 / bpm, 1.7);
      const beats = beatsIn(notes)!;
      expect(Math.abs(beats.bpm / bpm - 1), `${bpm}, found ${beats.bpm}`).toBeLessThan(0.02);
      expect(beats.parts).toBe('two');
      for (const at of [0, 12, 30]) {
        const beat = beatAt(beats.at, 1.7 + (at * 60) / bpm);
        expect(Math.abs(beat - Math.round(beat)), `${bpm} beat ${at}`).toBeLessThan(0.08);
      }
    }
  });

  it('goes along when the player speeds up', () => {
    // From 80 to 116 beats a minute within a minute.
    const beats = [1];
    for (let i = 0; i < 95; i += 1) beats.push(beats.at(-1)! + 60 / (80 + (36 * i) / 95));
    const straight = dance(4, 23, 1, 0);
    const when = (at: number) => {
      const i = Math.max(0, Math.min(beats.length - 2, Math.floor(at)));
      return beats[i]! + (at - i) * (beats[i + 1]! - beats[i]!);
    };
    const notes = straight.map((n) => ({ ...n, from: when(n.from), to: when(n.to) }));
    const found = beatsIn(notes)!;
    const off = beats.slice(2, 90).map((at) => {
      const beat = beatAt(found.at, at);
      return Math.abs(beat - Math.round(beat));
    });
    expect(Math.max(...off)).toBeLessThan(0.12);
    expect(found.at.filter((at) => at >= beats[0]! - 0.1 && at <= beats[90]! + 0.1)).toHaveLength(
      91,
    );
  });

  it('listens to whoever knows better', () => {
    const notes = dance(4, 10, 60 / 96);
    const near = (known: Parameters<typeof beatsIn>[1], bpm: number) =>
      expect(Math.abs(beatsIn(notes, known)!.bpm / bpm - 1), `${bpm}`).toBeLessThan(0.025);
    near({}, 96);
    // Twice and half as fast is not in the sound: it is a matter of how it is counted.
    near({ pace: 48 }, 48);
    near({ pace: 192 }, 192);
    // Said not quite exactly.
    near({ pace: 91 }, 96);
    // Eight taps, a little late each time.
    const roll = dice(2);
    const taps = Array.from({ length: 8 }, (_, i) => 1 + (i * 60) / 48 + 0.05 * roll());
    expect(Math.abs(paceOf(taps)! / 48 - 1)).toBeLessThan(0.05);
    near({ taps }, 48);
    // The beat lies where the notes are, and not where the taps are.
    const place = beatAt(beatsIn(notes, { taps })!.at, 1);
    expect(Math.abs(place - Math.round(place))).toBeLessThan(0.03);
  });

  it('falls into three when it is played so, or when somebody says so', () => {
    // A jig: in one beat three quick notes, in the next a long and a short one.
    const rows = Array.from({ length: 24 }, (_, beat) => [
      [60 + (beat % 5), beat, beat + (beat % 2 ? 0.6 : 0.3), 1.2],
      ...(beat % 2 ? [] : [[64, beat + 1 / 3, beat + 0.6, 1.2]]),
      [67, beat + 2 / 3, beat + 0.95, 1.2],
      [beat % 2 ? 48 : 43, beat, beat + 0.9],
    ]).flat();
    const notes = hand(rows, 60 / 72);
    const beats = beatsIn(notes)!;
    expect(beats.parts).toBe('three');
    expect(Math.abs(beats.bpm / 72 - 1)).toBeLessThan(0.02);
    expect(beatsIn(notes, { parts: 'two' })!.parts).toBe('two');
    expect(beatsIn(dance(4, 6, 0.6), { parts: 'three' })!.parts).toBe('three');
  });

  it('lies where the hands would have been if they had been quite even', () => {
    // Every hand is up to 12 thousandths of a second early or late here, and the speed wanders by 3 of 100.
    for (const id of ['stepping-stones', 'five-finger-walk', 'small-waltz', 'grey-morning']) {
      const { notes, beats } = played(id, { seed: 1 });
      const found = beatsIn(perfectly(notes).notes)!;
      const off = beats.slice(1, -2).map((at) => {
        const nearest = Math.round(beatAt(found.at, at));
        return Math.abs(found.at[nearest]! - at);
      });
      expect(Math.max(...off), id).toBeLessThan(0.01);
      expect(off.reduce((sum, x) => sum + x, 0) / off.length, id).toBeLessThan(0.004);
    }
  });

  it('falls into two where nothing says that it falls into three', () => {
    // Half notes and nothing else. A beat that is never divided has no thirds.
    const rows = Array.from({ length: 16 }, (_, i) => [
      [69 + (i % 5), 2 * i, 2 * i + 1.9, 1.3],
      [45 + (i % 3), 2 * i, 2 * i + 1.9],
      [52 + (i % 3), 2 * i, 2 * i + 1.9],
    ]).flat();
    const beats = beatsIn(hand(rows, 60 / 96))!;
    expect(beats.parts).toBe('two');
    expect(Math.abs(beats.bpm / 96 - 1)).toBeLessThan(0.02);
  });

  it('is not made up out of next to nothing', () => {
    expect(beatsIn([])).toBeNull();
    expect(
      beatsIn(
        hand(
          [
            [60, 0, 1],
            [62, 1, 2],
            [64, 2, 3],
          ],
          0.5,
        ),
      ),
    ).toBeNull();
    expect(paceOf([1, 2, 3])).toBeNull();
    expect(paceOf([1, 1.5, 2, 2.5])).toBeCloseTo(120, 5);
  });

  it('is told for any moment, also before the first and after the last', () => {
    const beats = [1, 2, 3, 5];
    expect([1, 2.5, 4, 0, 7].map((at) => beatAt(beats, at))).toEqual([0, 1.5, 2.5, -1, 4]);
    expect(beatAt([1], 5)).toBe(0);
  });
});

describe('beats that were found, counted in another way', () => {
  /** Forty beats of a player who gets faster and slower. */
  const at = [1];
  while (at.length < 41) at.push(at.at(-1)! + 0.6 * (1 + 0.08 * Math.sin(at.length / 4)));
  const found = (parts: Beats['parts'] = 'two'): Beats => ({ at, bpm: 100, parts, likely: 0 });
  /** A chord on every second beat, the ones with even numbers, and a tune that never rests. */
  const strong = at.flatMap((from, beat): HeardNote[] => {
    const note = (midi: number, long: number) => ({
      midi,
      from,
      to: from + long,
      sure: 0.95,
      loud: 0.5,
    });
    return [note(72 + (beat % 3), 0.5), ...(beat % 2 ? [] : [note(48, 1.1), note(55, 1.1)])];
  });
  const between = (beat: number) => {
    const from = Math.min(at.length - 2, Math.floor(beat));
    return at[from]! + (beat - from) * (at[from + 1]! - at[from]!);
  };
  /** Eight taps, on every so-manyth beat from one of them on. */
  const tap = (from: number, step: number, late = 0.03) => {
    const roll = dice(3);
    return Array.from(
      { length: 8 },
      (_, i) => between(from + i * step) + late + 0.03 * (2 * roll() - 1),
    );
  };
  /** Where the beats lie, in beats of before. */
  const places = (known: Known, parts?: Beats['parts'], notes = strong) => {
    const again = recounted(found(parts), known, notes)!;
    const all = again.at.map((time) => Math.round(beatAt(at, time) * 1000) / 1000);
    const inside = all.filter((beat) => beat >= 0 && beat <= 40);
    return { from: inside[0], steps: [...new Set(gapsOf(inside))], to: inside.at(-1), again };
  };
  const gapsOf = (all: readonly number[]) =>
    all.slice(1).map((x, i) => Math.round((x - all[i]!) * 1000) / 1000);

  it('stay where they are up to the end, on the ones that are tapped', () => {
    expect(places({ taps: tap(2, 1) })).toMatchObject({ from: 0, steps: [1], to: 40 });
    expect(places({ taps: tap(0, 2) })).toMatchObject({ from: 0, steps: [2], to: 40 });
    expect(places({ taps: tap(1, 2) })).toMatchObject({ from: 1, steps: [2], to: 39 });
    expect(places({ taps: tap(5, 4) })).toMatchObject({ from: 1, steps: [4], to: 37 });
    // A finger that is as often early as late.
    expect(places({ taps: tap(0, 2, 0) })).toMatchObject({ from: 0, steps: [2], to: 40 });
    expect(places({ taps: tap(1, 2, 0) })).toMatchObject({ from: 1, steps: [2], to: 39 });
    expect(places({ taps: tap(5, 4, 0) })).toMatchObject({ from: 1, steps: [4], to: 37 });
    // Between them, and twice as often.
    expect(places({ taps: tap(3.5, 1) })).toMatchObject({ from: 0.5, steps: [1], to: 39.5 });
    expect(places({ taps: tap(4, 0.5, 0.01) })).toMatchObject({ from: 0, steps: [0.5], to: 40 });
  });

  it('begin before the first note and end after the last one', () => {
    const { again } = places({ taps: tap(1, 2) });
    expect(again.at[0]).toBeLessThan(at[0]!);
    expect(again.at.at(-1)).toBeGreaterThan(at.at(-1)!);
    // Every one of them comes after the one before.
    expect(gapsOf(again.at).every((gap) => gap > 0)).toBe(true);
  });

  it('fall into two or three according to how many old parts they are made of', () => {
    const parts = (known: Known, of?: Beats['parts']) => places(known, of).again.parts;
    expect(parts({ taps: tap(0, 2) })).toBe('two');
    // A waltz, one beat to a bar.
    expect(places({ taps: tap(1, 3) })).toMatchObject({ from: 1, steps: [3], to: 40 });
    expect(parts({ taps: tap(1, 3) })).toBe('three');
    // 6/8 that was counted in twos: every third eighth.
    expect(places({ taps: tap(1.5, 1.5) })).toMatchObject({ from: 0, steps: [1.5], to: 39 });
    expect(parts({ taps: tap(1.5, 1.5) })).toBe('three');
    // And the other way round.
    expect(parts({ taps: tap(0, 2 / 3, 0) }, 'three')).toBe('two');
    expect(parts({ taps: tap(0, 1) }, 'three')).toBe('three');
    // What somebody says for certain wins.
    expect(parts({ taps: tap(0, 1), parts: 'three' })).toBe('three');
    expect(parts({ parts: 'three' })).toBe('three');
  });

  it('are taken twice as fast or half as fast, and then the strong ones', () => {
    expect(places({ pace: 200 })).toMatchObject({ from: 0, steps: [0.5], to: 40 });
    expect(places({ pace: 50 })).toMatchObject({ from: 0, steps: [2], to: 40 });
    // The same notes a beat later: the strong ones are the others now.
    const later = strong.map((note) => ({ ...note, from: note.from + 0.6, to: note.to + 0.6 }));
    expect(places({ pace: 50 }, 'two', later)).toMatchObject({ from: 1, steps: [2] });
    expect(places({ pace: 50 }).again.bpm / 50).toBeCloseTo(1, 1);
    // None is lost, and none is added at the end.
    expect(places({ pace: 200 }).again.at).toHaveLength(81);
    expect(places({ pace: 50 }).again.at).toHaveLength(21);
    // Said in round numbers, it is the same pace. Then nothing moves.
    expect(places({ pace: 103 }).again.at).toEqual(at);
    expect(places({}).again.at).toEqual(at);
  });

  it('are given up where the listener hears another beat altogether', () => {
    const none = (known: Known) => expect(recounted(found(), known, strong)).toBeNull();
    none({ pace: 88 });
    none({ pace: 130 });
    none({ taps: tap(0, 0.8) });
    none({ taps: tap(0, 1.25) });
    // Five of them to a beat: nobody counts so.
    none({ taps: tap(0, 5) });
    // Taps all over the place.
    const roll = dice(8);
    none({ taps: tap(0, 1).map((time) => time + 0.5 * (roll() - 0.5)) });
    // Too few taps say nothing at all.
    expect(places({ taps: tap(1, 2).slice(0, 3) }).again.at).toEqual(at);
  });

  it('lead to the bars, the chords and the page as they are counted', () => {
    const notes = dance(4, 10, 60 / 96);
    const heard = { notes, tune: notes.filter((n) => n.midi >= 64) };
    const usual = readingOf(heard)!;
    const half = readingOf(heard, { pace: usual.beats.bpm / 2, until: usual.beats })!;
    expect(Math.abs(half.beats.bpm / 48 - 1)).toBeLessThan(0.02);
    expect(half.beats.at.length).toBeLessThan(0.6 * usual.beats.at.length);
    // What is said about the bars does not touch the beats.
    const three = readingOf(heard, { bar: 3, until: usual.beats })!;
    expect(three.beats.at).toEqual(usual.beats.at);
    expect(three.count.beats).toBe(3);
    // A pace that has nothing to do with the old one: it is looked for anew.
    const other = readingOf(heard, { pace: usual.beats.bpm * 0.8, until: usual.beats })!;
    expect(other.beats.bpm / usual.beats.bpm).toBeLessThan(0.95);
  });
});

describe('the bars', () => {
  it('have as many beats as the dance, and begin where the bass does', () => {
    for (const inBar of [3, 4])
      for (const upbeat of [0, 1]) {
        // (With an upbeat a single note comes a beat before the first bar.)
        const notes = [
          ...(upbeat ? hand([[67, 0, 0.9]], 0.5) : []),
          ...dance(inBar, 12, 0.5, 1 + 0.5 * upbeat),
        ];
        const reading = readingOf({ notes, tune: notes })!;
        expect(reading.count.beats, `${inBar} ${upbeat}`).toBe(inBar);
        const first = beatAt(reading.beats.at, 1 + 0.5 * upbeat);
        expect(Math.abs(Math.round(first) - reading.count.first) % inBar, `${inBar}`).toBe(0);
      }
  });

  it('are counted as somebody says', () => {
    const notes = dance(4, 12, 0.5);
    const heard = { notes, tune: notes };
    const own = readingOf(heard)!;
    expect(readingOf(heard, { bar: 3 })!.count.beats).toBe(3);
    for (const later of [1, 2, 3, 4, -1, -5])
      expect(readingOf(heard, { later })!.count, `${later}`).toEqual({
        ...own.count,
        first: (((own.count.first + later) % 4) + 4) % 4,
      });
  });

  it('are told by six signs of a first beat', () => {
    // Beats a second apart. A full chord over a low C; two notes again; a low G that is held; nothing; one note.
    const notes = [
      [36, 1, 3],
      [60, 1, 2],
      [64, 1, 2],
      [67, 1, 2],
      [60, 2, 3],
      [64, 2, 3],
      [43, 3, 7],
      [59, 3, 4],
      [62, 5, 6],
    ].map(([midi, from, to]): HeardNote => {
      return { midi: midi!, from: from!, to: to!, sure: 1, loud: 0.5 };
    });
    const signs = signsOf([1, 2, 3, 4, 5, 6], notes);
    const [first, second, third, fourth, fifth] = signs.map((row) =>
      row.map((sign) => Math.round(sign * 100) / 100),
    );
    // Something begins; something low; how many; how long; how much else sounds than before; lower than beside it.
    expect(first).toEqual([1, 1, 1, 0.5, 0, 0.5]);
    expect(second).toEqual([1, 0, 0.5, 0.25, 0.06, 0]);
    expect(third).toEqual([1, 1, 0.5, 1, 0.81, 1]);
    expect(fourth!.slice(0, 4)).toEqual([0, 0, 0, 0]);
    expect(fourth![5]).toBe(0);
    expect(fifth!.slice(0, 4)).toEqual([1, 0, 0.25, 0.25]);
    expect(fifth![5]).toBe(1);
  });

  it('are asked with every count there is, the likeliest first', () => {
    const notes = dance(3, 12, 0.5);
    const at = Array.from({ length: 36 }, (_, i) => 1 + i / 2);
    const counts = countsOf(signsOf(at, notes));
    expect(counts).toHaveLength(7);
    expect(counts[0]).toEqual({ beats: 3, first: 0 });
    expect(countsOf(signsOf(at, notes), 5)).toHaveLength(5);
  });
});

describe('the key', () => {
  it('is the one the notes are at home in, major and minor', () => {
    const cases: [string, number[], number, 'major' | 'minor'][] = [
      ['C major', [60, 64, 67, 72, 71, 67, 65, 64, 62, 60], 0, 'major'],
      ['A minor', [57, 60, 64, 69, 68, 64, 62, 60, 59, 57], 9, 'minor'],
      ['E flat major', [63, 67, 70, 75, 74, 72, 70, 68, 67, 65, 63], 3, 'major'],
      ['F sharp minor', [54, 57, 61, 66, 65, 61, 59, 57, 56, 54], 6, 'minor'],
    ];
    for (const [name, midis, pc, mode] of cases) {
      const notes = hand(
        midis.map((midi, i) => [midi, i, i + (i === midis.length - 1 ? 3 : 0.9)]),
        0.5,
      );
      expect(keyOf(notes), name).toMatchObject({ pc, mode });
    }
  });

  it('is not made by one note that rings on, nor by notes that are hardly there', () => {
    const line = [60, 64, 67, 72, 71, 67, 65, 64, 62, 60];
    const notes = hand(
      [...line, ...line, ...line].map((midi, i) => [midi, i, i + 0.9]),
      0.5,
    );
    const strange = (long: number, sure: number, midi = 66): HeardNote => ({
      midi,
      from: 1,
      to: 1 + long,
      sure,
      loud: 0.5,
    });
    // An F sharp that hums through the whole piece, and a handful of doubtful ones.
    expect(keyOf([...notes, strange(14, 0.5)])).toMatchObject({ pc: 0, mode: 'major' });
    const doubtful = Array.from({ length: 8 }, () => strange(0.5, 0.1));
    expect(keyOf([...notes, ...doubtful])).toMatchObject({ pc: 0, mode: 'major' });
    // Were they as sure as the others, it would be a key with an F sharp.
    const plain = keyOf([...notes, ...doubtful.map((note) => ({ ...note, sure: 0.95 }))]);
    expect(['7 major', '4 minor']).toContain(`${plain.pc} ${plain.mode}`);
  });

  it('is made by the notes that are held, and not by those that are only passed', () => {
    // All twelve, up and down, each as often as the others. Those of E flat major are held.
    const own = new Set([3, 5, 7, 8, 10, 0, 2]);
    const all = Array.from({ length: 48 }, (_, i) => 60 + (i % 24 < 12 ? i % 12 : 11 - (i % 12)));
    const notes = hand(
      all.map((midi, i) => [midi, i, i + (own.has(midi % 12) ? 0.95 : 0.15)]),
      0.5,
    );
    expect(keyOf(notes)).toMatchObject({ pc: 3, mode: 'major' });
  });

  it('is not asked, nor anything else, where hardly a note is sure', () => {
    const sure = hand(
      [60, 62, 64, 65].map((midi, i) => [midi, i, i + 0.9]),
      0.5,
    );
    expect(readingOf({ notes: sure, tune: sure })).not.toBeNull();
    const some = sure.map((note, i) => (i === 2 ? { ...note, sure: 0.3 } : note));
    expect(readingOf({ notes: some, tune: some })).toBeNull();
    expect(readingOf({ notes: [], tune: [] })).toBeNull();
  });
});

describe('the chords', () => {
  const at = Array.from({ length: 40 }, (_, i) => 1 + i / 2);
  const count = { beats: 4, first: 0 };
  const C = { pc: 0, mode: 'major', fit: 1 } as const;
  const struck = (chord: number[], bar: number) =>
    chord.flatMap((midi) => [
      [midi, 4 * bar, 4 * bar + 1.9],
      [midi, 4 * bar + 2, 4 * bar + 3.9],
    ]);

  it('have a root, a third, and a seventh where one sounds', () => {
    const notes = hand(
      [
        struck([48, 52, 55], 0),
        struck([45, 52, 57, 60], 1),
        struck([41, 53, 57, 60], 2),
        struck([43, 53, 55, 59], 3),
        struck([40, 52, 55, 59], 4),
        struck([38, 50, 53, 57, 60], 5),
        struck([48, 52, 55, 60], 6),
      ].flat(),
      0.5,
    );
    expect(hasChords(notes)).toBe(true);
    expect(chordsIn(notes, at, count, C).map((c) => `${c.beat} ${c.root}${c.kind}`)).toEqual([
      '0 0',
      '4 9m',
      '8 5',
      '12 77',
      '16 4m',
      '20 2m7',
      '24 0',
    ]);
  });

  /** The names in a row of chords, of which each lasts so many beats, struck on every beat. */
  const named = (row: readonly (readonly [number, readonly number[]])[], key: KeyGuess = C) => {
    const rows: number[][] = [];
    let beat = 0;
    for (const [beats, chord] of row)
      for (const last = beat + beats; beat < last; beat += 1)
        rows.push(...chord.map((midi) => [midi, beat, beat + 0.9]));
    return chordsIn(hand(rows, 0.5), at, count, key).map((c) => `${c.beat} ${c.root}${c.kind}`);
  };
  const triad = { C: [48, 52, 55], F: [41, 57, 60], G: [43, 50, 59], G7: [43, 53, 59] };

  it('change where they are struck, also within a bar', () => {
    const { F, G } = triad;
    expect(
      named([
        [2, triad.C],
        [2, F],
        [1, G],
        [3, triad.C],
        [3, F],
        [1, G],
        [4, triad.C],
      ]),
    ).toEqual(['0 0', '2 5', '4 7', '5 0', '8 5', '11 7', '12 0']);
    // In a waltz as well.
    const waltz = hand(
      [triad.C, triad.C, F, G, triad.C].flatMap((chord, bar) =>
        [0, 1, 2].flatMap((beat) =>
          chord.map((midi) => [midi, 3 * bar + beat, 3 * bar + beat + 0.9]),
        ),
      ),
      0.5,
    );
    expect(chordsIn(waltz, at, { beats: 3, first: 0 }, C).map(({ beat }) => beat)).toEqual([
      0, 6, 9, 12,
    ]);
  });

  it('have a seventh only where one sounds, however usual it is there', () => {
    const { G, G7 } = triad;
    expect(
      named([
        [4, triad.C],
        [4, G],
        [4, triad.C],
        [4, G7],
        [4, triad.C],
      ]),
    ).toEqual(['0 0', '4 7', '8 0', '12 77', '16 0']);
    // One that is struck without it first is one chord with it, and not two.
    expect(
      named([
        [4, triad.C],
        [2, G],
        [2, G7],
        [4, triad.C],
      ]),
    ).toEqual(['0 0', '4 77', '8 0']);
  });

  it('can lean on the raised seventh of a minor key, and can be diminished', () => {
    const minor = { pc: 9, mode: 'minor', fit: 1 } as const;
    const [Am, Dm, E] = [
      [45, 52, 60],
      [50, 57, 65],
      [40, 56, 59],
    ];
    expect(
      named(
        [
          [4, Am],
          [4, Dm],
          [4, E],
          [4, Am],
        ],
        minor,
      ),
    ).toEqual(['0 9m', '4 2m', '8 4', '12 9m']);
    // In a pause, or when it is over, no chord is made up: the last one goes on.
    expect(
      named(
        [
          [4, Am],
          [8, []],
          [4, Am],
        ],
        minor,
      ),
    ).toEqual(['0 9m']);
    expect(
      named([
        [4, triad.C],
        [4, [47, 50, 53, 59]],
        [4, triad.C],
      ]),
    ).toEqual(['0 0', '4 11dim', '8 0']);
  });

  it('are those of the song, bar by bar', () => {
    for (const id of ['stepping-stones', 'five-finger-walk', 'small-waltz', 'grey-morning']) {
      const { notes, bars, score } = played(id, { seed: 2 });
      const heard = perfectly(notes);
      const tune = tuneIn(heard.notes, heard.activity);
      const names = namedChords(readingOf({ notes: heard.notes, tune })!);
      const full = score.playOrder
        .map((index) => score.bars[index]!)
        .filter(({ lengthTicks, nominalTicks }) => lengthTicks >= nominalTicks);
      full.forEach((bar, i) => {
        const want = score.chordSymbols.findLast(({ startTick }) => startTick <= bar.startTick)!;
        const got = names.findLast(({ at: from }) => from <= bars[i]! + 0.1)!.name;
        // (A seventh may be in the tune of that bar. Then it is there.)
        expect(got.replace(/7$/, ''), `${id}, bar ${i + 1}`).toBe(want.symbol);
      });
    }
  });

  it('begin with the first chord, not with the notes before it', () => {
    const { notes } = played('small-waltz', { off: 0 });
    const heard = perfectly(notes).notes;
    // An upbeat on D, and then G: nobody has struck a D chord.
    expect(heard[0]!.midi % 12).toBe(2);
    expect(namedChords(readingOf({ notes: heard, tune: heard })!)[0]!.name).toBe('G');
  });

  it('are left out where one note sounds at a time', () => {
    const { tune } = played('grey-morning', { chords: 0 });
    const heard = perfectly(tune).notes;
    expect(hasChords(heard)).toBe(false);
    expect(readingOf({ notes: heard, tune: heard })!.chords).toEqual([]);
  });
});

describe('how well it went', () => {
  const some = (...sure: number[]) =>
    sure.map((one, i): HeardNote => ({ midi: 60, from: i, to: i + 1, sure: one, loud: 0.5 }));

  it('is told by how sure the notes are', () => {
    const clear = shareRight(some(...Array.from({ length: 20 }, () => 0.97)));
    const doubtful = shareRight(some(...Array.from({ length: 20 }, () => 0.7)));
    const missed = shareRight(some(0.97, 0.97, 0.97, 0.3, 0.3, 0.3, 0.3, 0.3));
    expect(clear).toBeGreaterThan(0.9);
    expect(doubtful).toBeLessThan(clear);
    expect(missed).toBeLessThan(clear);
    expect(shareRight([])).toBe(0);
    expect(shareRight(some(0.2, 0.3))).toBe(0);
  });

  it('has three names', () => {
    expect([0.95, 0.83, 0.82, 0.68, 0.67, 0].map(howClear)).toEqual([
      'clear',
      'clear',
      'patchy',
      'patchy',
      'thick',
      'thick',
    ]);
  });
});

/** The text of a page, without the lines that say nothing about its music. */
function textOf(reading: Reading, wanted: Wanted) {
  const file = pageFor(reading, wanted, 'Made up');
  const { abc } = writeSheet(songOf(file, file.tune, wanted === 'hands' ? partnersOf(file) : []));
  return abc
    .split('\n')
    .filter((line) => line && !/^(X|T|L|%%score.*|% reprise-parts.*)[:]?/.test(line))
    .join('\n');
}

describe('the page', () => {
  /** A reading made by hand, with two beats to a second. */
  const read = (
    tune: readonly (readonly number[])[],
    others: readonly (readonly number[])[] = [],
    more: Partial<Reading> = {},
  ): Reading => {
    const own = hand(tune, 0.5);
    return {
      notes: [...own, ...hand(others, 0.5, 1, 9)].sort((a, b) => a.from - b.from),
      tune: own,
      beats: {
        at: Array.from({ length: 24 }, (_, i) => 1 + i / 2),
        bpm: 120,
        parts: 'two',
        likely: 0,
      },
      count: { beats: 4, first: 0 },
      key: { pc: 0, mode: 'major', fit: 1 },
      chords: [],
      ...more,
    };
  };
  const tune = [
    [60, 0, 0.9],
    [62, 1, 1.45],
    [64, 1.5, 1.95],
    [65, 2, 3.4],
    [67, 4, 7.9],
    [72, 8, 11.8],
  ];
  const beneath = [0, 2, 4, 6, 8, 10].flatMap((at) => [
    [48, at, at + 1.9],
    [55, at, at + 1.9],
  ]);

  it('has the tune, and the names of the chords where they change', () => {
    const reading = read(tune, beneath, {
      chords: [
        { beat: 0, root: 0, kind: '' },
        { beat: 4, root: 7, kind: '7' },
        { beat: 8, root: 0, kind: 'maj7' },
      ],
    });
    expect(textOf(reading, 'tune')).toBe(
      ['M:4/4', 'Q:1/4=120', 'K:C', '"C"C2 DE F4 | "G7"G8 | "Cmaj7"c8 |]'].join('\n'),
    );
    expect(namedChords(reading)).toEqual([
      { at: 1, name: 'C' },
      { at: 3, name: 'G7' },
      { at: 5, name: 'Cmaj7' },
    ]);
  });

  it('names no chord that comes after its last bar', () => {
    const reading = read(tune.slice(0, 4), beneath, {
      chords: [
        { beat: 0, root: 0, kind: '' },
        { beat: 2, root: 5, kind: '' },
        { beat: 4, root: 7, kind: '7' },
        { beat: 8, root: 0, kind: '' },
      ],
    });
    expect(textOf(reading, 'tune')).toContain('K:C\n"C"C2 DE "F"F3 z |]');
    expect(pageFor(reading, 'tune').marks).toHaveLength(2);
    // Whoever plays both hands goes on, and so do the names.
    expect(pageFor(reading, 'hands').marks).toHaveLength(4);
  });

  it('has two staves for both hands, the tune on top', () => {
    expect(textOf(read(tune, beneath), 'hands')).toBe(
      [
        'M:4/4',
        'Q:1/4=120',
        'K:C',
        'V:1 clef=treble',
        'V:2 clef=bass',
        '[V:1] C2 DE F4 | G8 | c8 |]',
        '[V:2] [C,G,]4 [C,G,]4 | [C,G,]4 [C,G,]4 | [C,G,]4 [C,G,]4 |]',
      ].join('\n'),
    );
  });

  it('keeps the tune in the right hand, wherever it lies and whatever goes with it', () => {
    const low = tune.map(([midi, ...when]) => [midi! - 7, ...when]);
    const under = beneath.map(([midi, ...when]) => [midi! - 12, ...when]);
    const page = textOf(read(low, under), 'hands');
    expect(page).toContain('V:2 clef=bass');
    expect(page).toContain('[V:1] F,2 G,A, _B,4 | C8 | F8 |]');
    // What lies above the tune goes to the hand that has the tune, and so does what the left one cannot reach.
    const above = [...beneath, [79, 0, 3.9], [79, 4, 7.9], [64, 8, 9.9]];
    const three = textOf(read(tune, above), 'hands').split('\n');
    const voice = (line: string) => three.find((one) => one.startsWith(line))!;
    expect(three.filter((one) => one.startsWith('V:'))).toHaveLength(3);
    expect(voice('[V:1]')).toBe('[V:1] C2 DE F4 | G8 | c8 |]');
    expect(voice('[V:2]')).toMatch(/g8 \| g8 \| E4/);
  });

  it('begins with the notes before the first bar', () => {
    const reading = read([[55, 3, 3.9], ...tune.map(([midi, a, b]) => [midi!, a! + 4, b! + 4])]);
    expect(textOf(reading, 'tune')).toContain('\nG,2 | C2 DE F4 | G8 | c8 |]');
    // Three beats of silence before it are not part of the page.
    expect(
      linesOf(reading)
        .filter(({ bar }) => bar !== null)
        .slice(0, 3),
    ).toEqual([
      { at: 1, bar: 0 },
      { at: 3, bar: 1 },
      { at: 5, bar: 2 },
    ]);
    // The bar of the page for a moment of the recording: the upbeat is bar 0.
    expect([1, 2.4, 2.6, 3.05, 5.1, 7.1].map((at) => barAt(reading, at))).toEqual([
      0, 0, 0, 1, 2, 3,
    ]);
  });

  it('is written in 6/8 where slow beats fall into three', () => {
    const thirds = [60, 62, 64, 65, 67, 69, 71, 72].map((midi, i) => [midi, i / 3, i / 3 + 0.3]);
    const slow = read(thirds, [], {
      beats: {
        at: Array.from({ length: 24 }, (_, i) => 1 + i / 2),
        bpm: 60,
        parts: 'three',
        likely: 0,
      },
    });
    expect(meterOf(slow)).toEqual({ num: 6, den: 8 });
    expect(textOf(slow, 'tune')).toContain('Q:3/8=60\nK:C\nCDE FGA | Bc');
    expect(meterOf({ ...slow, count: { beats: 3, first: 0 } })).toEqual({ num: 9, den: 8 });
    // With a note before the first bar: bars of two slow beats, and each begins where it is counted.
    const upbeat = read(
      [[55, 1 + 2 / 3, 2], ...thirds.map(([midi, a, b]) => [midi!, a! + 2, b! + 2])],
      [],
      { beats: slow.beats },
    );
    expect(textOf(upbeat, 'tune')).toContain('K:C\nz2 G, | CDE FGA | Bc');
    expect(
      linesOf(upbeat)
        .filter(({ bar }) => bar !== null)
        .slice(0, 4),
    ).toEqual([
      { at: 1, bar: 0 },
      { at: 2, bar: 1 },
      { at: 3, bar: 2 },
      { at: 4, bar: 3 },
    ]);
    expect([1.9, 2.1, 2.9, 3.1, 4.1].map((at) => barAt(upbeat, at))).toEqual([0, 1, 1, 2, 3]);
    // Quicker ones are a swing, and that is written even.
    expect(meterOf({ ...slow, beats: { ...slow.beats, bpm: 120 } })).toEqual({ num: 4, den: 4 });
  });

  it('spells keys and chords with as few signs as it can', () => {
    const reading = read(
      [
        [65, 0, 1],
        [70, 1, 3],
        [74, 3, 4],
      ],
      [],
      {
        key: { pc: 7, mode: 'minor', fit: 1 },
        chords: [
          { beat: 0, root: 10, kind: '' },
          { beat: 2, root: 2, kind: '7' },
          { beat: 3, root: 7, kind: 'm' },
        ],
      },
    );
    expect(textOf(reading, 'tune')).toContain('K:Gm\n"Bb"F2 B2- "D7"B2 "Gm"d2');
    const names = (pc: number, mode: 'major' | 'minor') =>
      /K:(\S+)/.exec(textOf({ ...reading, chords: [], key: { pc, mode, fit: 1 } }, 'tune'))![1];
    expect([1, 3, 6, 8, 10, 11].map((pc) => names(pc, 'major'))).toEqual([
      'Db',
      'Eb',
      'F#',
      'Ab',
      'Bb',
      'B',
    ]);
    expect([1, 3, 5, 10].map((pc) => names(pc, 'minor'))).toEqual(['C#m', 'D#m', 'Fm', 'Bbm']);
  });

  it('ends with its last note, also when that is held a little too long', () => {
    const [last, ...before] = [...tune].reverse();
    for (const until of [11.8, 12, 12.17]) {
      const reading = read([...before.reverse(), [last![0]!, 8, until]]);
      expect(textOf(reading, 'tune'), `${until}`).toMatch(/ \| c8 \|\]$/);
      before.reverse();
    }
  });

  it('has a rest only where there is a real one', () => {
    const reading = read([
      [60, 0, 0.5],
      [62, 3, 3.8],
      [64, 4, 4.3],
      [65, 5, 6],
    ]);
    // Two beats and a half of nothing are a rest; what fades within the beat is not.
    expect(textOf(reading, 'tune')).toContain('C z z2 z2 D2 | E2 F2');
  });
});

describe('a whole song, played by a hand that is not quite even, and written down', () => {
  /** What a page plays: where each note begins, its key and its length. */
  const plays = (abc: string) =>
    sounding(readAbc(abc))
      .filter(({ voice }) => voice === 0)
      .map(({ start, midi, dur }) => ({ start, midi, dur }));
  const one = async (id: string, how: Parameters<typeof played>[1]) => {
    const { sound, score } = played(id, how);
    const { heard, cents } = await listenTo(sound);
    const reading = readingOf(heard)!;
    const got = plays(writeSheet(songOf(pageFor(reading, 'tune'))).abc);
    const want = plays(score.abc);
    const placed = want.filter((w) => got.some((g) => g.start === w.start && g.midi === w.midi));
    const long = placed.filter((w) => got.some((g) => g.start === w.start && g.dur === w.dur));
    return { score, reading, cents, got, want, placed, long };
  };

  for (const { id, score } of builtInSongs())
    it(`${id}: every note at its place, in the right key and meter`, async () => {
      const { reading, got, want, placed, long } = await one(id, { seed: 2 });
      expect(placed).toHaveLength(want.length);
      expect(got.length - want.length).toBeLessThanOrEqual(1);
      expect(want.length - long.length).toBeLessThanOrEqual(1);
      expect(Math.abs(reading.beats.bpm / score.tempoBpm - 1)).toBeLessThan(0.04);
      // (Nothing in a round without chords says where a bar begins. It is counted in threes.)
      expect(reading.count.beats).toBe(id === 'morning-round' ? 3 : score.meter.num);
      // (The open strings of a guitar are in no key.)
      if (id === 'open-strings') return;
      const { tonic, mode } = score.key;
      const pc = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[tonic.letter] + tonic.alter;
      expect(reading.key).toMatchObject({ pc: (pc + 12) % 12, mode });
    });

  it('out of tune and with hiss it is the same song', async () => {
    const { cents, want, placed } = await one('grey-morning', { cents: 35, hiss: 0.004, seed: 5 });
    expect(Math.abs(cents - 35)).toBeLessThan(4);
    expect(placed.length).toBeGreaterThanOrEqual(want.length - 1);
  });
});
