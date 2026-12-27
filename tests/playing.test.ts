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
/** The moments of the changes. */
const changes = (keys: readonly Key[]) => pedalChanges(keys).map(({ at }) => at);
const C = [48, 64, 67];
const G = [43, 62, 67, 71];

describe('the pedal', () => {
  it('stays down while a harmony is broken up, and is changed with the bass', () => {
    const broken = [key(0, 36), key(0.5, 55), key(1, 60), key(1.5, 64), key(2, 67)];
    expect(changes(broken)).toEqual([]);
    expect(changes([...broken, key(2.5, 41), key(3, 57)])).toEqual([2.5]);
    // The same bass again, an octave away, changes nothing.
    expect(changes([key(0, 48), key(0.5, 64), key(1, 36)])).toEqual([]);
    expect(changes([key(0, 45), key(0.5, 64), key(1, 33)])).toEqual([]);
  });

  it('is changed before two neighbours ring together, but not high up, where strings are short', () => {
    expect(changes([key(0, 60, 0.4), key(0.5, 62)])).toEqual([0.5]);
    expect(changes([key(0, 84, 0.4), key(0.5, 86)])).toEqual([]);
    expect(changes([key(0, 60, 0.4), key(0.5, 64)])).toEqual([]);
    // Low down a ninth is as bad.
    expect(changes([key(0, 45, 0.4), key(0.5, 57), key(1, 59)])).toEqual([1]);
    // What a finger still holds is meant to ring with the next one.
    expect(changes([key(0, 60, 2), key(0.5, 62)])).toEqual([]);
  });

  it('goes up with the hands at every rest, however short, and after some seconds in any case', () => {
    // A march: every chord is followed by a rest of its own length.
    const march = [0, 0.4, 0.8, 1.2].flatMap((at) => chord(at, C, 0.2));
    const all = played(march, { hasPedal: true });
    all.forEach(({ at, dur }, i) => expect(at + dur).toBeCloseTo(march[i]!.at + 0.2, 1));
    // Fingers let go a little before the next note. That is no rest, and here the page says so.
    const bound = [0, 2, 4].flatMap((at) =>
      chord(at, C, 1.88).map((one) => ({ ...one, over: at + 2 })),
    );
    expect(changes(bound)).toEqual([]);
    const long = Array.from({ length: 20 }, (_, i) => key(i / 2, 60 + 4 * (i % 2)));
    expect(changes(long)).toEqual([6.5]);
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

  it('strikes many keys at once more softly than one', () => {
    const soft = played(chord(0, [48, 52, 55, 60, 64, 67, 72, 76]), {});
    const one = played([key(0, 60)], {});
    expect(Math.max(...soft.map(({ gain }) => gain))).toBeLessThan(0.75 * one[0]!.gain);
  });
});
