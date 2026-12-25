import { describe, expect, it } from 'vitest';
import { pedalChanges, played, type Key, type Part } from '../src/engine/score/playing';

// How somebody plays what stands on a page: with a tune in front, a pedal, and
// hands that are not machines.

const key = (at: number, midi: number, dur = 0.5, part: Part = 'other'): Key => ({
  at,
  dur,
  midi,
  part,
});
const chord = (at: number, midis: readonly number[], dur = 0.5) =>
  midis.map((midi) => key(at, midi, dur));
const C = [48, 64, 67];
const G = [43, 62, 67, 71];

describe('the pedal', () => {
  it('stays down while a harmony is broken up, and is changed with the bass', () => {
    const broken = [key(0, 36), key(0.5, 55), key(1, 60), key(1.5, 64), key(2, 67)];
    expect(pedalChanges(broken)).toEqual([]);
    expect(pedalChanges([...broken, key(2.5, 41), key(3, 57)])).toEqual([2.5]);
    // The same bass again, an octave away, changes nothing.
    expect(pedalChanges([key(0, 48), key(0.5, 64), key(1, 36)])).toEqual([]);
    expect(pedalChanges([key(0, 45), key(0.5, 64), key(1, 33)])).toEqual([]);
  });

  it('is changed before two neighbours ring together, but not high up, where strings are short', () => {
    expect(pedalChanges([key(0, 60, 0.4), key(0.5, 62)])).toEqual([0.5]);
    expect(pedalChanges([key(0, 84, 0.4), key(0.5, 86)])).toEqual([]);
    expect(pedalChanges([key(0, 60, 0.4), key(0.5, 64)])).toEqual([]);
    // Low down a ninth is as bad.
    expect(pedalChanges([key(0, 45, 0.4), key(0.5, 57), key(1, 59)])).toEqual([1]);
    // What a finger still holds is meant to ring with the next one.
    expect(pedalChanges([key(0, 60, 2), key(0.5, 62)])).toEqual([]);
  });

  it('goes up with the hands where a silence is written, and after some seconds in any case', () => {
    expect(pedalChanges([...chord(0, C), ...chord(2, C)])).toEqual([0.5]);
    const long = Array.from({ length: 20 }, (_, i) => key(i / 2, 60 + 4 * (i % 2)));
    const changes = pedalChanges(long);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toBe(6.5);
  });
});

describe('what somebody plays', () => {
  const page = [...chord(0, C), ...chord(0.5, G), ...chord(1, C)];

  it('comes as good as when it stands there, and never earlier than the beginning', () => {
    const all = played(page, {});
    expect(all.map(({ midi }) => midi)).toEqual(page.map(({ midi }) => midi));
    all.forEach(({ at, dur }, i) => {
      expect(Math.abs(at - page[i]!.at)).toBeLessThanOrEqual(0.006);
      expect(at).toBeGreaterThanOrEqual(0);
      expect(Math.abs(dur - page[i]!.dur)).toBeLessThan(0.013);
    });
    // Not everything at the very same moment, and the same way each time.
    expect(new Set(all.map(({ at }) => at)).size).toBeGreaterThan(5);
    expect(played(page, {})).toEqual(all);
  });

  it('rings on until the pedal is changed, and the last notes until they fade', () => {
    const all = played(page, { hasPedal: true });
    // The first bass is over when the second one comes, a moment later, so that no hole is heard.
    expect(all[0]!.at + all[0]!.dur).toBeCloseTo(0.57, 1);
    expect(all.at(-1)!.dur).toBeGreaterThan(2);
    // A finger that holds longer than the foot does goes on.
    const held = played([key(0, 72, 3), key(0, 48, 0.4), key(0.5, 43, 0.4)], { hasPedal: true });
    expect(held[0]!.dur).toBeCloseTo(3, 1);
  });

  it('has its tune in front, a little louder where it is high', () => {
    const line = [60, 64, 67, 72].map((midi, i) => key(i / 2, midi, 0.5, 'tune'));
    const under = [0, 1, 2, 3].flatMap((i) => chord(i / 2, [48, 52]));
    const all = played([...line, ...under], {});
    const loud = (part: Part) => all.filter((one) => one.part === part).map(({ gain }) => gain);
    expect(Math.min(...loud('tune'))).toBeGreaterThan(1.3 * Math.max(...loud('other')));
    expect(all[3]!.gain).toBeGreaterThan(all[0]!.gain);
    // A tune by itself is not shouted.
    const alone = played(
      line.map((one) => ({ ...one, part: 'alone' as const })),
      {},
    );
    for (const { gain } of alone) expect(gain).toBeLessThan(0.41);
  });

  it('rises with the tune and falls with it, by a sixth at the most, and only the tune does', () => {
    const line = (part: Part) =>
      Array.from({ length: 90 }, (_, i) => key(i / 2, [36, 60, 84][i % 3]!, 0.4, part));
    /** What the lowest, the middle and the highest key are struck with, on average. */
    const means = (part: Part) => {
      const all = played(line(part), {});
      return [36, 60, 84].map((midi) => {
        const some = all.filter((one) => one.midi === midi).map(({ gain }) => gain);
        return some.reduce((sum, gain) => sum + gain, 0) / some.length;
      });
    };
    const near = (found: number[], wanted: number[]) =>
      found.forEach((one, i) => expect(Math.abs(one - wanted[i]!)).toBeLessThan(0.01));
    near(means('tune'), [0.302, 0.36, 0.418]);
    near(means('alone'), [0.269, 0.32, 0.371]);
    near(means('other'), [0.2, 0.2, 0.2]);
    near(means('chord'), [0.12, 0.12, 0.12]);
  });

  it('strikes many keys at once more softly than one', () => {
    const soft = played(chord(0, [48, 52, 55, 60, 64, 67, 72, 76]), {});
    const one = played([key(0, 60)], {});
    expect(Math.max(...soft.map(({ gain }) => gain))).toBeLessThan(0.75 * one[0]!.gain);
  });

  it('slows down at the end, and only there', () => {
    const beats = Array.from({ length: 17 }, (_, i) => key(i / 2, 60, 0.45));
    const all = played(beats, { slowsOver: 2 });
    const steps = all.slice(1).map(({ at }, i) => at - all[i]!.at);
    for (const step of steps.slice(0, 12)) expect(Math.abs(step - 0.5)).toBeLessThan(0.013);
    const last = steps.slice(12);
    for (const [i, step] of last.entries())
      if (i > 0) expect(step).toBeGreaterThan(last[i - 1]! - 0.013);
    expect(last.at(-1)!).toBeGreaterThan(0.75);
    expect(last.at(-1)!).toBeLessThan(1.05);
    // The whole of it takes under a third longer than it would.
    expect(all.at(-1)!.at - 8).toBeCloseTo(0.29 * 2, 1);
    // A piece that is shorter than that slows down from its beginning on, and no note goes backwards.
    const short = played(beats.slice(0, 3), { slowsOver: 5 }).map(({ at }) => at);
    expect([...short].sort((a, b) => a - b)).toEqual(short);
    expect(played([], { slowsOver: 2, hasPedal: true })).toEqual([]);
  });
});
