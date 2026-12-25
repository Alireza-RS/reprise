import { describe, expect, it } from 'vitest';
import { lengthOf, since } from '../src/engine/score/resume';

// Taking a piece up again in the middle: after a pause, or after a jump.

const note = (at: number, dur: number, hz = 440, gain?: number) => ({
  at,
  dur,
  hz,
  ...(gain === undefined ? {} : { how: { gain } }),
});

describe('how long a piece takes', () => {
  it('is where its last note ends, which need not be the note that begins last', () => {
    expect(lengthOf([])).toBe(0);
    expect(lengthOf([note(0, 1), note(2, 0.5)])).toBe(2.5);
    expect(lengthOf([note(0, 10), note(2, 0.5)])).toBe(10);
  });
});

describe('a piece taken up in the middle', () => {
  const piece = [note(0, 1, 100), note(1, 1, 200), note(2, 1, 300), note(3, 1, 400)];

  it('is the whole piece from the very beginning', () => {
    expect(since(piece, 0)).toEqual(piece);
    expect(since(piece, -3)).toEqual(piece);
    // (A list of its own: what is played must not change what was asked for.)
    expect(since(piece, 0)).not.toBe(piece);
  });

  it('has what comes after, counted from there', () => {
    expect(since(piece, 2)).toEqual([note(0, 1, 300), note(1, 1, 400)]);
    expect(since(piece, 4)).toEqual([]);
    expect(since(piece, 99)).toEqual([]);
  });

  it('is as much shorter as was left out', () => {
    for (const from of [0, 0.5, 1, 2.25, 3.5]) {
      expect(lengthOf(since(piece, from))).toBeCloseTo(lengthOf(piece) - from, 9);
    }
  });

  it('strikes again, softly, a note that is held across that place', () => {
    const held = [note(0, 8, 50), note(4, 1, 500)];
    const [bass, tune] = since(held, 3);
    expect(bass).toMatchObject({ at: 0, dur: 5, hz: 50 });
    // (An ordinary stroke is 0.28.)
    expect(bass!.how!.gain).toBeCloseTo(0.28 * 0.6, 9);
    expect(tune).toEqual(note(1, 1, 500));
    const loud = since([note(0, 8, 50, 0.5)], 3)[0]!;
    expect(loud.how!.gain).toBeCloseTo(0.3, 9);
  });

  it('lets a note go of which only the end is left', () => {
    expect(since([note(0, 3.3, 50)], 3)).toEqual([]);
    expect(since([note(0, 3.5, 50)], 3)).toHaveLength(1);
  });

  it('keeps everything else that is said of a note', () => {
    const events = [{ at: 5, dur: 1, hz: 220, how: { voice: 'keys', gain: 0.2 }, bar: 7 }];
    expect(since(events, 2)).toEqual([{ ...events[0]!, at: 3 }]);
    const across = since([{ ...events[0]!, at: 0, dur: 9 }], 2)[0]!;
    expect(across).toMatchObject({ bar: 7, hz: 220, how: { voice: 'keys' } });
    expect(across.how.gain).toBeCloseTo(0.12, 9);
  });

  it('leaves the piece it was given as it was', () => {
    const before = JSON.stringify(piece);
    since(piece, 1.5);
    expect(JSON.stringify(piece)).toBe(before);
  });
});
