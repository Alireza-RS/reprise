// Playing along with a piece: which of its bars sound when, which keys fit,
// and how a take keeps its place. The piece here has eight bars of two
// seconds: a tune, a bass and drums.

import { describe, expect, it, vi } from 'vitest';
import { fitsIn, harmonyOf, keyAround, safeIn, shiftFor } from '../src/engine/freestyle/fitting';
import { isHeardIn, onStrip, roundOf, stripOf, wholeOf } from '../src/engine/freestyle/plan';
import {
  asFreestyle,
  asHeard,
  barsAt,
  keysFor,
  secondsAt,
  timed,
} from '../src/engine/freestyle/takes';
import { scalePitchClasses } from '../src/engine/music/scales';
import type { Piece, PiecePart } from '../src/engine/player/piece';
import { makeHands } from '../src/features/instruments/hands';

const BARS = 8;
const note = (at: number, high: number, dur = 0.9) => ({ at, dur, high });
/** C, A minor, F and G, two bars each, with the notes of the chord by turns. */
const CHORDS = [
  [60, 64, 67],
  [57, 60, 64],
  [53, 57, 60],
  [55, 59, 62],
];
const tune: PiecePart = {
  id: 'tune',
  name: 'Tune',
  role: 'tune',
  spots: Array.from({ length: BARS * 2 }, (_, i) =>
    note(i, CHORDS[Math.floor(i / 4)]![i % 3]! + 12),
  ),
};
const bass: PiecePart = {
  id: 'bass',
  name: 'Bass',
  spots: Array.from({ length: BARS }, (_, bar) =>
    CHORDS[Math.floor(bar / 2)]!.map((key, i) => note(2 * bar, key - (i === 0 ? 12 : 0), 1.9)),
  ).flat(),
};
/** Drums that rest in the third and the fourth bar. */
const drums: PiecePart = {
  id: 'drums',
  name: 'Drums',
  role: 'drums',
  spots: Array.from({ length: BARS * 4 }, (_, i) => note(i / 2, 1, 0.1)).filter(
    ({ at }) => at < 4 || at >= 8,
  ),
};
const piece = {
  parts: [tune, bass, drums],
  bars: Array.from({ length: BARS }, (_, i) => ({ at: 2 * i, number: i + 1, beats: 4 })),
  seconds: 2 * BARS + 1,
} satisfies Partial<Piece>;

/** The plan in words: which bar sounds in each of its bars, with "+" where it is new and "!" where it is the learner's. */
const read = ({ bars }: ReturnType<typeof roundOf>) =>
  bars
    .map(
      ({ of, isNew, isOpen, empty }) => `${isNew ? '+' : ''}${empty ?? of + 1}${isOpen ? '!' : ''}`,
    )
    .join(' ');

describe('what sounds', () => {
  it('plays two bars before, the bars themselves and two after, without a cut', () => {
    const plan = roundOf(piece, { bar: 3, bars: 2, under: 'song' });
    expect(read(plan)).toBe('2 3 4! 5! 6 7');
    expect(plan.legs).toEqual([{ at: 0, from: 2, long: 12, who: 'all' }]);
    expect(plan.open).toEqual({ from: 4, to: 8 });
    expect(plan.isRound).toBe(true);
    // Over all of it: from its beginning to the last note that rings.
    const all = roundOf(piece, null);
    expect([read(all), all.seconds, all.isRound]).toEqual(['1! 2! 3! 4! 5! 6! 7! 8!', 17, false]);
  });

  it('opens a gap: silent, with the drums, or with the last bars again but without who has the tune', () => {
    const at = { bar: 6, bars: 4 };
    const silent = roundOf(piece, { ...at, under: 'nothing' });
    expect(read(silent)).toBe('5 6 +silent! +silent! +silent! +silent! 7 8');
    expect(silent.legs).toEqual([
      { at: 0, from: 8, long: 4, who: 'all' },
      { at: 12, from: 12, long: 4, who: 'all' },
    ]);
    const band = roundOf(piece, { ...at, under: 'band' });
    expect(read(band)).toBe('5 6 +3! +4! +5! +6! 7 8');
    const goesOn = band.legs[1]!;
    expect(goesOn).toEqual({ at: 4, from: 4, long: 8, who: 'band' });
    expect(piece.parts.filter((part) => isHeardIn(goesOn, part)).map(({ id }) => id)).toEqual([
      'bass',
      'drums',
    ]);
    // The drums rest in bars 3 and 4: those bars of theirs come that lie nearest and have none empty.
    const drummed = roundOf(piece, { ...at, under: 'drums' });
    expect(read(drummed)).toBe('5 6 +5! +6! +7! +8! 7 8');
    // A piece without drums gets the plainest beat there is.
    const without = { ...piece, parts: [tune, bass] };
    expect(read(roundOf(without, { ...at, bars: 2, under: 'drums' }))).toBe(
      '5 6 +drummed! +drummed! 7 8',
    );
  });

  it('counts a bar where nothing comes before, and lets what goes round go round', () => {
    expect(read(roundOf(piece, { bar: 0, bars: 2, under: 'song' }))).toBe('+counted 1! 2! 3 4');
    const round = { ...piece, seconds: 16, isRound: true };
    const plan = roundOf(round, { bar: 0, bars: 2, under: 'song' });
    expect(read(plan)).toBe('7 8 1! 2! 3 4');
    expect(plan.legs).toEqual([{ at: 0, from: 12, long: 12, who: 'all' }]);
  });

  it('draws every bar with the gap in its place, and finds each bar of a round there', () => {
    const place = { bar: 2, bars: 2, under: 'drums' } as const;
    const strip = stripOf(piece, place);
    expect(strip.map(({ isNew, number }) => (isNew ? '+' : number)).join(' ')).toBe(
      '1 2 + + 3 4 5 6 7 8',
    );
    expect(onStrip(roundOf(piece, place), strip)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(wholeOf(piece, place).seconds).toBe(21);
  });
});

describe('which keys fit', () => {
  it('hears the key and the chords, and takes those that were written down', () => {
    const harmony = harmonyOf(piece);
    expect(harmony.key).toMatchObject({ pc: 0, mode: 'major' });
    expect(harmony.chords.map(({ at, symbol }) => `${at} ${symbol}`)).toEqual([
      '0 C',
      '4 Am',
      '8 F',
      '12 G',
    ]);
    const key = { pc: 9, mode: 'minor' } as const;
    expect(harmonyOf({ ...piece, harmony: { key, chords: [] } })).toEqual({ key, chords: [] });
    // Too few notes around a place say nothing: the key of the whole piece counts.
    expect(keyAround(piece, harmony, [{ from: 0, long: 1 }])).toBe(harmony.key);
  });

  it('moves the keyboard so that the five black keys are five notes of any key', () => {
    for (let pc = 0; pc < 12; pc += 1)
      for (const mode of ['major', 'minor'] as const) {
        const by = shiftFor({ pc, mode });
        const black = [1, 3, 6, 8, 10].map((key) => (key + by + 12) % 12);
        expect(new Set(black)).toEqual(new Set(safeIn({ pc, mode })));
        expect(scalePitchClasses(pc, mode)).toEqual(expect.arrayContaining(black));
        expect(Math.abs(by)).toBeLessThanOrEqual(6);
      }
    // Over a chord its own notes fit best, and the others of the key do no harm.
    const fit = fitsIn({ pc: 0, mode: 'major' }, [2, 7, 11]);
    expect([67, 71, 60, 61].map(fit)).toEqual(['best', 'best', 'good', null]);
  });
});

describe('a take', () => {
  const plan = roundOf(piece, { bar: 6, bars: 2, under: 'nothing' });
  const played = { at: barsAt(plan, 4.5), long: 0.25, key: 70, force: 90 };

  it('keeps its place in bars, in the round and in the whole piece, at any speed', () => {
    expect(played.at).toBe(0.25);
    const whole = wholeOf(piece, { bar: 6, bars: 2, under: 'nothing' });
    expect(timed(whole, [played])).toMatchObject([{ from: 12.5, to: 13 }]);
    const slow = {
      ...piece,
      seconds: 34,
      bars: piece.bars.map((bar) => ({ ...bar, at: 2 * bar.at })),
    };
    expect(secondsAt(roundOf(slow, { bar: 6, bars: 2, under: 'nothing' }), played.at)).toBe(9);
    // A note before the learner's bars belongs to it too.
    expect(barsAt(plan, 3)).toBe(-0.5);
  });

  it('goes to another instrument by octaves, and to a page with its beats', () => {
    // A tune around middle C on an instrument that was recorded an octave lower.
    expect(keysFor([60, 64, 67, 72], [36, 60], [30, 66])).toEqual([48, 52, 55, 60]);
    const reading = asHeard(plan, [played, { ...played, key: 60 }], { pc: 0, mode: 'major' });
    expect(reading.tune.map(({ midi }) => midi)).toEqual([70]);
    expect(reading.beats.at.slice(0, 3)).toEqual([0, 0.5, 1]);
    expect(reading.count).toEqual({ beats: 4, first: 0 });
  });

  it('comes out of the record as it went in, and something else does not', () => {
    const kept = {
      into: 'song/x1',
      title: 'Night bus',
      place: { bar: 6, bars: 2, under: 'nothing' },
      back: 0.3,
      as: 'saxophone',
      notes: [played],
      made: 1,
    };
    expect(asFreestyle(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
    expect(asFreestyle({ title: 'Night bus' })).toBeNull();
    expect(asFreestyle({ ...kept, place: { bar: 'x' }, notes: [played, {}] })).toMatchObject({
      place: null,
      notes: [played],
    });
  });
});

it('blows with one breath: a key takes over from a held one, and gives it back', () => {
  vi.useFakeTimers({ toFake: ['performance'] });
  const said: string[] = [];
  const hands = makeHands(
    (midi, _velocity, isJoined) => {
      said.push(`${midi}${isJoined ? ' joined' : ''}`);
      return { letGo: () => void said.push(`${midi} ends`), louder: () => undefined };
    },
    undefined,
    () => true,
  );
  hands.press(60);
  vi.advanceTimersByTime(300);
  hands.press(62);
  vi.advanceTimersByTime(300);
  hands.lift(62);
  hands.lift(60);
  expect(said).toEqual(['60', '60 ends', '62 joined', '62 ends', '60 joined', '60 ends']);
  // Two that go down together sound together, as two players would.
  said.length = 0;
  hands.press(60);
  vi.advanceTimersByTime(10);
  hands.press(64);
  expect(said).toEqual(['60', '64']);
  vi.useRealTimers();
});
