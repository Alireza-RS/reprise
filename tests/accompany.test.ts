import { describe, expect, it } from 'vitest';
import { accompanyScore, accompanySheet, type Touch } from '../src/engine/score/accompany';
import { readAbc } from '../src/engine/score/abc';
import { parseScore, performanceTicks, TICKS_PER_QUARTER } from '../src/engine/score/score';
import { builtInSongs } from '../src/engine/songs/library';

// What a hand plays that has only the chord letters above a tune.

const Q = TICKS_PER_QUARTER;
const sheetOf = (body: string, head = 'M:4/4\nL:1/4\nK:C') => readAbc(`X:1\n${head}\n${body}\n`);
/** "2 C2" for a low C on the second beat (counted from 0), "3 C3 E3 G3" for a chord on the third. */
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const name = (midi: number) => `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
const told = (touches: readonly Touch[]) =>
  touches.map(({ at, midi }) => `${Math.round((at / Q) * 100) / 100} ${midi.map(name).join(' ')}`);
const lows = (touches: readonly Touch[]) => told(touches.filter(({ isLow }) => isLow));

describe('a tune with chord letters', () => {
  it('has a low note where a bar begins, the fifth in its middle, and the chord between them', () => {
    expect(told(accompanySheet(sheetOf('"C"c d e f | "G7"g4 |]')))).toEqual([
      '0 C2',
      '1 E3 G3 C4',
      '2 G2',
      '3 E3 G3 C4',
      '4 G2',
      '5 F3 G3 B3 D4',
      '6 D2',
      '7 F3 G3 B3 D4',
    ]);
  });

  it('goes with a chord that changes within the bar, and begins it with its own root', () => {
    expect(lows(accompanySheet(sheetOf('"C"c d "F"e f | "Am"g a "Dm"b "G"c |]')))).toEqual([
      '0 C2',
      '2 F2',
      '4 A2',
      '6 D2',
      '7 G2',
    ]);
    // A change between two beats comes with the nearer one: a hand goes with the beat.
    const early = sheetOf('"C"c/2 "F"d/2 e "G"f2 |]');
    expect(lows(accompanySheet(early))).toEqual(['0 C2', '1 F2', '2 G2']);
  });

  it('has the bass that is written below a line', () => {
    expect(lows(accompanySheet(sheetOf('"C/E"c4 |]')))).toEqual(['0 E2', '2 E2']);
  });

  it('is a waltz in three, and rolls in six', () => {
    const waltz = accompanySheet(sheetOf('"C"c3 | "F"f3 |]', 'M:3/4\nL:1/4\nK:C'));
    expect(told(waltz)).toEqual([
      '0 C2',
      '1 E3 G3 C4',
      '2 E3 G3 C4',
      '3 F2',
      '4 F3 A3 C4',
      '5 F3 A3 C4',
    ]);
    const six = accompanySheet(sheetOf('"C"c3 d3 |]', 'M:6/8\nL:1/8\nK:C'));
    expect(told(six)).toEqual(['0 C2', '0.5 E3 G3 C4', '1 E3 G3 C4', '2 E3 G3 C4', '2.5 E3 G3 C4']);
  });

  it('lets go in time: a low note lasts longer than the chords, and nothing longer than its bar', () => {
    /** How long each lasts, in hundredths of a quarter note. */
    const lasting = (touches: readonly Touch[]) =>
      touches.map(({ dur, isLow }) => `${isLow ? 'low' : 'chord'} ${Math.round((dur / Q) * 100)}`);
    expect(lasting(accompanySheet(sheetOf('"C"c4 |]')))).toEqual([
      'low 160',
      'chord 85',
      'low 160',
      'chord 85',
    ]);
    // In two there is no room for that: the chord comes between the beats.
    const two = accompanySheet(sheetOf('"C"c2 |]', 'M:2/4\nL:1/4\nK:C'));
    expect(told(two)).toEqual(['0 C2', '0.5 E3 G3 C4', '1.5 E3 G3 C4']);
    expect(lasting(two).slice(0, 2)).toEqual(['low 100', 'chord 45']);
    const six = accompanySheet(sheetOf('"C"c6 |]', 'M:6/8\nL:1/8\nK:C'));
    expect(lasting(six)).toEqual(['low 150', 'chord 45', 'chord 45', 'chord 45', 'chord 45']);
    const waltz = accompanySheet(sheetOf('"C"c3 |]', 'M:3/4\nL:1/4\nK:C'));
    expect(lasting(waltz)).toEqual(['low 160', 'chord 85', 'chord 85']);
    // A bar of three beats and a half: the last chord is over with it.
    const short = accompanySheet(sheetOf('c4 | "C"c3 d/2 | "C"c4 |]'));
    const ends = short.filter(({ at }) => at < 7.5 * Q).map(({ at, dur }) => (at + dur) / Q);
    expect(Math.max(...ends)).toBeLessThanOrEqual(7.5);
  });

  it('counts a short bar in the middle from its beginning, and only the first one from its end', () => {
    // A bar that a repeat divides: two beats before it and two after.
    const divided = sheetOf('"C"c d e f | "G"g2 | "C"c2 | "F"f4 |]');
    expect(lows(accompanySheet(divided))).toEqual([
      '0 C2',
      '2 G2',
      '4 G2',
      '6 C2',
      '8 F2',
      '10 C2',
    ]);
  });

  it('has the fifth on the third beat of a short bar, as of a whole one', () => {
    const three = sheetOf('"C"c d e f | "G"g3 | "C"c4 |]');
    expect(told(accompanySheet(three)).slice(4, 7)).toEqual(['4 G2', '5 G3 B3 D4', '6 D2']);
  });

  it('takes the fifth that the chord has', () => {
    expect(lows(accompanySheet(sheetOf('"Bdim"d4 |]')))).toEqual(['0 B2', '2 F2']);
    // One without any fifth of that kind stays where it is.
    expect(lows(accompanySheet(sheetOf('"Caug"c4 |]')))).toEqual(['0 C2', '2 C2']);
  });

  it('stays below most tunes and above the low notes, whatever the chord', () => {
    for (const root of ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'])
      for (const kind of ['', 'm', '7', 'maj7', 'm7', 'dim', 'sus4']) {
        const touches = accompanySheet(sheetOf(`"${root}${kind}"c4 |]`));
        const high = touches.filter(({ isLow }) => !isLow).flatMap(({ midi }) => midi);
        const deep = touches.filter(({ isLow }) => isLow).flatMap(({ midi }) => midi);
        expect(Math.min(...high), root + kind).toBeGreaterThanOrEqual(48);
        expect(Math.max(...high), root + kind).toBeLessThanOrEqual(69);
        expect(Math.min(...deep), root + kind).toBeGreaterThanOrEqual(36);
        expect(Math.max(...deep), root + kind).toBeLessThan(48);
      }
  });

  it('knows that a tune may begin before the first bar, and where its beats are then', () => {
    const upbeat = sheetOf('"G"G | "C"c d e f | "G"g3 |]');
    // A chord that comes on a light beat is struck whole at once.
    expect(told(accompanySheet(upbeat)).slice(0, 4)).toEqual([
      '0 G2',
      '0 G3 B3 D4',
      '1 C2',
      '2 E3 G3 C4',
    ]);
    // Without a letter there, nothing goes with the first notes.
    const bare = sheetOf('G | "C"c d e f | g3 |]');
    expect(told(accompanySheet(bare))[0]).toBe('1 C2');
  });

  it('says nothing where nothing is written, or "no chord", or what nobody can read', () => {
    expect(accompanySheet(sheetOf('c d e f | g4 |]'))).toEqual([]);
    expect(lows(accompanySheet(sheetOf('"C"c4 | "N.C."d4 | "F"f4 |]')))).toEqual([
      '0 C2',
      '2 G2',
      '8 F2',
      '10 C2',
    ]);
  });

  it('moves its fingers as little as it can from chord to chord', () => {
    const chords = accompanySheet(sheetOf('"C"c4 | "F"f4 | "G"g4 | "Am"a4 | "C"c4 |]')).filter(
      ({ isLow }) => !isLow,
    );
    for (const [i, one] of chords.entries()) {
      if (i === 0) continue;
      const before = chords[i - 1]!.midi;
      const moved = one.midi.map((key, k) => Math.abs(key - before[k]!));
      expect(Math.max(...moved)).toBeLessThanOrEqual(4);
    }
  });
});

describe('the songs of the library', () => {
  it('have the chord of the moment under their tune, with repeats, and never beyond their end', () => {
    let withChords = 0;
    for (const song of builtInSongs()) {
      const touches = accompanyScore(song.score);
      if (song.score.chordSymbols.length === 0) {
        expect(touches).toEqual([]);
        continue;
      }
      withChords += 1;
      const starts: number[] = [];
      let clock = 0;
      for (const i of song.score.playOrder) {
        starts.push(clock);
        clock += song.score.bars[i]!.lengthTicks;
      }
      for (const { at, dur, midi } of touches) {
        const place = starts.findLastIndex((start) => start <= at + 1);
        const bar = song.score.bars[song.score.playOrder[place]!]!;
        const tick = bar.startTick + at - starts[place]!;
        const chord = song.score.chordSymbols.findLast((one) => one.startTick <= tick + Q / 2)!;
        for (const key of midi) expect(chord.chord.pitchClasses).toContain(key % 12);
        expect(at + dur).toBeLessThanOrEqual(performanceTicks(song.score) + 1);
      }
    }
    expect(withChords).toBeGreaterThan(2);
  });

  it('go back to the chord that held before a bar without a letter', () => {
    const body = 'X:1\nM:4/4\nL:1/4\nK:C\n"F"f4 | g4 |: a4 | "C"c4 :|\n';
    // The third bar is under F both times, also when it comes after the C.
    expect(lows(accompanyScore(parseScore(body)))).toEqual(
      ['0 F2', '2 C2', '4 F2', '6 C2', '8 F2', '10 C2', '12 C2', '14 G2'].concat([
        '16 F2',
        '18 C2',
        '20 C2',
        '22 G2',
      ]),
    );
  });

  it('are the same whether read as a page or as a song', () => {
    const body = 'X:1\nM:3/4\nL:1/8\nK:G\n"G"g4 d2 | "C"e2 "D7"f4 | "G"g6 |]\n';
    expect(told(accompanyScore(parseScore(body)))).toEqual(told(accompanySheet(readAbc(body))));
  });
});
