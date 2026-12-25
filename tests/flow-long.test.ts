// Whole songs in the rap flow lab: six minutes and more, tapped by made-up hands
// that are never quite on time, over music that does not always keep its speed.

import { describe, expect, it } from 'vitest';
import { fitBeat, momentOf } from '../src/engine/flow/beat';
import { follow } from '../src/engine/flow/follow';
import { flowFrom, MOST_BARS, recounted, slotsIn, type Read } from '../src/engine/flow/flow';
import {
  endOf,
  LONG_SILENCE,
  newTake,
  takenFrom,
  tapBeat,
  tapSyllable,
  type Take,
} from '../src/engine/flow/take';
import { tapSong, type Song } from './helpers/hands';

/** Six minutes at 90 beats a minute. */
const WHOLE = 135;
const seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

/** One tap after the other, as they come. */
function takeDown({ beatTaps, taps }: ReturnType<typeof tapSong>): Take {
  const all = [
    ...beatTaps.map((t) => ({ t, tap: tapBeat })),
    ...taps.map((t) => ({ t, tap: tapSyllable })),
  ].sort((a, b) => a.t - b.t);
  return all.reduce((take, { t, tap }) => tap(take, t), newTake(null, null, LONG_SILENCE));
}

/** The share of the syllables that stand on their slots: of all of them, or of those before one slot. */
function rightIn(read: Read, { slots, cut }: ReturnType<typeof tapSong>, before = Infinity) {
  const wide = slotsIn(cut);
  const from = Math.floor(slots[0]! / wide) * wide;
  const got = new Set(read.syllables.map(({ slot }) => slot + from));
  const wanted = slots.filter((slot) => slot - from < before);
  return wanted.filter((slot) => got.has(slot)).length / wanted.length;
}

function readAll(song: Omit<Song, 'seed' | 'bars'>, count = 10) {
  return seeds(count).map((seed) => {
    const tapped = tapSong({ seed, bars: WHOLE, ...song });
    const read = flowFrom(takenFrom(takeDown(tapped))!)!;
    return { tapped, read, right: rightIn(read, tapped) };
  });
}
const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;

describe('a whole song', () => {
  it('is written down as it was tapped, from the first bar to the last', () => {
    const all = readAll({});
    expect(mean(all.map(({ right }) => right))).toBeGreaterThan(0.99);
    for (const { read, tapped } of all) {
      expect(read.cut).toBe(4);
      expect(read.bars).toBeGreaterThanOrEqual(WHOLE - 1);
      expect(read.syllables.length).toBeGreaterThan(1200);
      expect(Math.abs(read.bpm - 60_000 / (tapped.moment(1) - tapped.moment(0)))).toBeLessThan(0.1);
      expect(read.doubts).toBeUndefined();
      // Each tap lies as near to its slot as the hand is steady, also at the end.
      const last = read.syllables.slice(-100).map(({ off }) => Math.abs(off!));
      expect(mean(last)).toBeLessThan(40);
    }
  });

  it('with eight bars of silence after every verse, and with three slots to a beat', () => {
    expect(mean(readAll({ breaks: 'silent' }).map(({ right }) => right))).toBeGreaterThan(0.99);
    const three = readAll({ cut: 3 }, 6);
    for (const { read } of three) expect(read.cut).toBe(3);
    expect(mean(three.map(({ right }) => right))).toBeGreaterThan(0.99);
  });

  it('over a band that gets faster and slower, as long as the beat is tapped where nobody raps', () => {
    const all = readAll({ breaks: 'tapped', wanders: 0.5, beats: 8, after: 4 });
    // The music has not kept its speed: the beat as it was tapped is seconds away from it by now.
    const strayed = all.map(({ tapped }) => {
      const end = tapped.moment(WHOLE * 4);
      return Math.abs(momentOf(fitBeat(tapped.beatTaps.slice(0, 8))!, WHOLE * 4) - end);
    });
    expect(mean(strayed)).toBeGreaterThan(1000);
    expect(mean(all.map(({ right }) => right))).toBeGreaterThan(0.99);
    expect(all.filter(({ read }) => read.doubts).length).toBeLessThan(2);
  });

  it('says from where on it may lie a slot too early or too late, and is right up to there', () => {
    const all = readAll({ breaks: 'silent', wanders: 0.4 }, 24);
    const open = all.filter(({ read }) => read.doubts);
    expect(open.length).toBeGreaterThan(6);
    const before = open.map(({ read, tapped }) => rightIn(read, tapped, read.doubts![0]!.from));
    expect(before.filter((right) => right > 0.95).length).toBeGreaterThan(0.7 * open.length);
    const sure = all.filter(({ read }) => !read.doubts);
    expect(sure.filter(({ right }) => right > 0.95).length).toBeGreaterThan(0.7 * sure.length);
  });
});

describe('what it calls certain', () => {
  /** Songs of several lengths, after few taps on the beat and after many. */
  const songs = (song: Omit<Song, 'seed' | 'bars'>, lengths: number[], count = 9) =>
    lengths.flatMap((bars) =>
      [6, 8, 16, 24].flatMap((beats) =>
        seeds(count).map((n) => {
          const tapped = tapSong({ seed: n * 31 + bars, bars, beats, ...song });
          const read = flowFrom(takenFrom(takeDown(tapped))!)!;
          const isLoose = read.looseFrom !== undefined;
          const isSure = !read.doubts && !isLoose;
          return { isSure, isLoose, right: rightIn(read, tapped), name: `${bars}/${beats}/${n}` };
        }),
      ),
    );
  const wrong = (all: ReturnType<typeof songs>) =>
    all.filter(({ isSure, right }) => isSure && right < 0.9).map(({ name }) => name);

  it.each([0, 0.2, 0.5])('is right, with the beat tapped in the breaks (%s)', (wanders) => {
    const all = songs({ breaks: 'tapped', wanders }, [32, 64], 12);
    expect(wrong(all)).toEqual([]);
    expect(all.filter(({ isSure }) => isSure).length).toBeGreaterThan(0.8 * all.length);
  });

  it('is right without breaks', () => {
    const all = songs({}, [8, 16, 32, 64]);
    expect(wrong(all)).toEqual([]);
    expect(all.filter(({ isSure }) => isSure).length).toBeGreaterThan(0.8 * all.length);
    // Taps that lie as near to their slots as these do are nothing to worry about.
    expect(all.filter(({ isLoose }) => isLoose)).toEqual([]);
  });

  it('is not much, where the hand is so uneven that other slots would fit nearly as well', () => {
    const all = songs({ onBeats: 38, onSyllables: 45 }, [8, 16, 32, 64]);
    const loose = all.filter(({ isLoose }) => isLoose);
    expect(loose.length).toBeGreaterThan(0.3 * all.length);
    // Of those that are right all the same only few are called certain, and hardly any that are not.
    expect(wrong(all).length).toBeLessThan(0.02 * all.length);
  });
});

describe('after a break', () => {
  const STEP = 150;
  const verse = [0, 2, 3, 5, 6, 8, 10, 11, 12, 14, 16, 18, 19, 21, 22, 24, 26, 27, 28, 30];
  const beat = fitBeat(Array.from({ length: 16 }, (_, k) => k * 4 * STEP))!;
  /** Two verses of two bars and between them ten in which nobody raps. Then the music is so many milliseconds behind where it was, or ahead of it. */
  const after = (by: number, strokes: number) => {
    const second = 64 + 12 * 16;
    const taps = [
      ...verse.map((slot) => (64 + slot) * STEP + 15),
      ...verse.map((slot) => (second + slot) * STEP + 15 + by),
    ];
    const last = second / 4 + 8;
    const beats = Array.from({ length: strokes }, (_, k) => (last + k) * 4 * STEP + by);
    const { slots, unsure } = follow(beat, taps, 4, undefined, beats);
    const slipped = slots.slice(verse.length).map((slot, i) => slot - second - verse[i]!);
    return { slipped: [...new Set(slipped)], unsure };
  };

  it.each([100, -100])('taps on the beat show where a verse lies that came %s ms off', (by) => {
    // Without them it is laid on the slot that is nearest, which is the wrong one, and nobody can know.
    expect(after(by, 0)).toEqual({
      slipped: [Math.sign(by)],
      unsure: [{ at: verse.length, by: 1 }],
    });
    // With them it is on its own: not on the next one, and not on the one three further on, which
    // would lie on the beat just as well.
    expect(after(by, 4)).toEqual({ slipped: [0], unsure: [] });
  });

  it('they show that the music stood still, and not one syllable before it is moved', () => {
    const [second, stands] = [64 + 6 * 16, 2 * STEP + 20];
    const first = [0, 32].flatMap((from) => verse.map((slot) => 64 + from + slot));
    const later = verse.map((slot) => second + slot);
    const taps = [...first, ...later].map(
      (slot) => slot * STEP + 15 + (slot < second ? 0 : stands),
    );
    const strokes = Array.from({ length: 4 }, (_, k) => (second / 4 - 8 + k) * 4 * STEP + stands);
    const { slots, unsure } = follow(beat, taps, 4, undefined, strokes);
    expect(slots.slice(0, first.length)).toEqual(first);
    // What comes after the stop is on a beat again: here one later than it was by the count.
    expect(slots.slice(first.length)).toEqual(later.map((slot) => slot + 4));
    expect(unsure).toEqual([]);
  });

  it('they cannot say which beat it is, once the music may have gone further astray than that', () => {
    // The beat tapped four times by an uneven hand, and the verse eight bars later.
    const rough = fitBeat([0, 640, 1170, 1800])!;
    const taps = verse.map((slot) => (128 + slot) * STEP + 15);
    const beats = Array.from({ length: 4 }, (_, k) => (40 + k) * 4 * STEP);
    const alone = follow(rough, taps, 4);
    expect(alone.unsure).toEqual([{ at: 0, by: 1 }]);
    const { slots, unsure } = follow(rough, taps, 4, undefined, beats);
    expect(slots[0]! % 4).toBe(0);
    expect(unsure).toEqual([{ at: 0, by: 4 }]);
  });
});

describe('where the music does not keep its beat', () => {
  const read = (song: Song) => {
    const tapped = tapSong(song);
    const it = flowFrom(takenFrom(takeDown(tapped))!)!;
    const isSure = !it.doubts && it.looseFrom === undefined;
    return { it, tapped, isSure, right: rightIn(it, tapped) };
  };
  /** Verses of sixteen bars. The change comes with the first break, in which the beat is tapped anew. */
  const between = (seed: number, turn: Song['turn']) =>
    read({ seed, bars: 64, breaks: 'tapped', turn: { bar: 16, ...turn } });

  it.each([-15, -3, 3, 10, 25])(
    'a beat that takes %s per cent longer from a break on',
    (longer) => {
      const all = seeds(12).map((seed) => between(seed, { bar: 16, longer }));
      expect(all.filter(({ isSure, right }) => isSure && right < 0.97)).toEqual([]);
      expect(all.filter(({ isSure }) => isSure).length).toBeGreaterThanOrEqual(10);
    },
  );

  it('music that stands still for a moment in a break', () => {
    const all = [0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 1, 1.35].flatMap((stands) =>
      seeds(12).map((seed) => between(seed, { bar: 16, stands })),
    );
    const sure = all.filter(({ isSure }) => isSure);
    expect(sure.length).toBeGreaterThan(75);
    // How many beats it stood still nobody can hear from the taps: what comes after it is on its slots
    // where it is so with some whole beats more or fewer.
    const wrong = sure.filter(({ it, tapped }) => {
      const from = Math.floor(tapped.slots[0]! / 16) * 16;
      const got = new Set(it.syllables.map(({ slot }) => slot + from));
      const share = (some: readonly number[], by: number) =>
        some.filter((slot) => got.has(slot + by)).length / some.length;
      const [before, after] = [true, false].map((isBefore) =>
        tapped.slots.filter((slot) => slot - from < 16 * 16 === isBefore),
      );
      const best = Math.max(...[-8, -4, 0, 4, 8].map((by) => share(after!, by)));
      return Math.min(share(before!, 0), best) < 0.95;
    });
    // A stop of just one slot looks the same as a verse that was laid one slot off.
    expect(wrong.length).toBeLessThan(8);
  });

  it('where it changes its speed in the middle of a verse, it names the bar from which on to listen', () => {
    const all = [-15, -4, 3, 10, 25].flatMap((longer) =>
      seeds(12).map((seed) => read({ seed, bars: 64, turn: { bar: 32, longer } })),
    );
    expect(all.filter(({ isSure }) => isSure)).toEqual([]);
    const bars = all.flatMap(({ it }) => (it.looseFrom === undefined ? [] : [it.looseFrom / 16]));
    expect(bars.length).toBeGreaterThan(55);
    // Not before the change by more than a few bars, and mostly not after it by more either.
    expect(Math.min(...bars)).toBeGreaterThan(26);
    expect(bars.filter((bar) => bar < 36).length / bars.length).toBeGreaterThan(0.8);
  });

  it('and nothing of the kind where the beat is steady', () => {
    for (const seed of seeds(24)) expect(read({ seed, bars: 64 }).it.looseFrom).toBeUndefined();
  });

  it('the longer nobody raps the less it knows, and sooner where the speed has changed before', () => {
    const verse = [0, 2, 3, 5, 6, 8, 10, 11, 12, 14, 16, 18, 19, 21, 22, 24, 26, 27, 28, 30];
    const beat = fitBeat(Array.from({ length: 16 }, (_, k) => k * 640))!;
    /** Eight bars, eight more with slots that take so many per cent longer, a pause, and two bars. */
    const isSure = (longer: number, pause: number) => {
      const at = (slot: number) => {
        const over = Math.max(0, slot - 12 * 16);
        return (slot + (over * longer) / 100) * 160;
      };
      const starts = [...seeds(8).map((n) => 32 * (n + 1)), (20 + pause) * 16];
      const slots = starts.flatMap((from) => verse.map((slot) => from + slot));
      const followed = follow(
        beat,
        slots.map((slot) => at(slot) + 15),
        4,
      );
      expect(followed.slots, `${longer} %, ${pause} bars`).toEqual(slots);
      return followed.unsure.length === 0;
    };
    expect([2, 6, 12].map((pause) => isSure(0, pause))).toEqual([true, true, true]);
    expect([2, 6, 8].map((pause) => isSure(1, pause))).toEqual([true, true, false]);
  });
});

describe('while it is taken down', () => {
  it('the beat goes along with the music, and with the bars that are counted', () => {
    for (const seed of seeds(6)) {
      const tapped = tapSong({ seed, bars: WHOLE, wanders: 0.3 });
      const now = takeDown(tapped).beat!;
      // Where the lights are, there is the beat: well within a slot, after six minutes.
      const last = (tapped.taps.at(-1)! - now.first) / now.ms;
      const lit = momentOf(now, Math.floor(last));
      const off = seeds(WHOLE * 4 + 24).map((k) => Math.abs(tapped.moment(k) - lit));
      expect(Math.min(...off), `seed ${seed}`).toBeLessThan(80);
      // And the bars are counted as they went by.
      expect(Math.round(last / 4) - Math.round(tapped.slots.at(-1)! / 16)).toBe(0);
    }
  });

  it('is over after silence, and goes on for as long as the beat is tapped', () => {
    const onBeat = (k: number) => 1000 + k * 600;
    const verse = (patience?: number) =>
      [8, 8.5, 9].map(onBeat).reduce(
        tapSyllable,
        seeds(8)
          .map((k) => onBeat(k - 1))
          .reduce(tapBeat, newTake(null, null, patience)),
      );
    expect(endOf(verse())).toBeCloseTo(onBeat(9 + 16), 6);
    expect(endOf(verse(LONG_SILENCE))).toBeCloseTo(onBeat(9 + LONG_SILENCE), 6);
    const kept = [20, 21, 22, 23].map(onBeat).reduce(tapBeat, verse());
    expect(endOf(kept)! - onBeat(23)).toBeCloseTo(16 * 600, -1);
    expect(endOf(kept)!).toBeGreaterThan(onBeat(30));
    // And there is an end to everything.
    expect(verse().span!.to).toBe(8 + 4 * MOST_BARS);
  });

  it('what was tapped on the beat later on is kept with the taps, and read again with them', () => {
    const tapped = tapSong({ seed: 3, bars: 40, breaks: 'tapped', after: 4 });
    const taken = takenFrom(takeDown(tapped))!;
    expect(taken.strokes).toHaveLength(8 * 4 + 4);
    expect(JSON.parse(JSON.stringify(taken))).toEqual(taken);
    const read = flowFrom(taken)!;
    expect(rightIn(read, tapped)).toBeGreaterThan(0.98);
    expect(flowFrom(recounted(taken, 2), 4)!.bars).toBeGreaterThan(1.9 * read.bars);
    // Counted more slowly nobody knows which of them lie on a beat.
    expect(recounted(taken, 0.5).strokes).toBeUndefined();
    expect(flowFrom(recounted(taken, 0.5), 4)!.bars).toBeLessThan(0.6 * read.bars);
  });
});
