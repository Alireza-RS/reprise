// The rap flow lab without a browser: made-up hands tap a beat and then the
// syllables of a verse, and what the app writes down has to be that verse.

import { describe, expect, it } from 'vitest';
import { barsAhead, bpmOf, errorAt, fasterBeat, fitBeat, momentOf } from '../src/engine/flow/beat';
import {
  addAt,
  canMove,
  flowFrom,
  markAt,
  MOST_BARS,
  moveAll,
  moveFrom,
  moveTo,
  removeAt,
  shapeOf,
  slotsIn,
  syllablesOf,
  type Bars,
} from '../src/engine/flow/flow';
import {
  clean,
  cutOf,
  doubt,
  fitBySlotShare,
  isHurried,
  shareOut,
  snap,
  type Cut,
} from '../src/engine/flow/snap';
import { newTake, takenFrom, tapBeat, tapSyllable } from '../src/engine/flow/take';
import { barsAbc, beatAbc, flowAbc, patternOf, slotName } from '../src/engine/flow/written';
import { dice } from '../src/engine/random';
import { parseScore } from '../src/engine/score/score';
import { patternTimeline } from '../src/engine/time/timeline';

/** One number from a bell curve. */
const bell = (roll: () => number) =>
  Math.sqrt(-2 * Math.log(1 - roll())) * Math.cos(2 * Math.PI * roll());

interface Hand {
  seed: number;
  bpm?: number;
  /** Beats tapped before the verse, how many go by without a tap until it begins, and beats tapped after it. */
  beats?: number;
  wait?: number;
  after?: number;
  bars?: number;
  cut?: Cut;
  /** How unsteady the hand is on beats and on syllables, and how much later it is on syllables, in ms. */
  onBeats?: number;
  onSyllables?: number;
  late?: number;
}

/** Somebody who taps. A hand that is late stays late for a while. */
function perform(hand: Hand) {
  const { seed, bpm = 92, beats = 16, wait = 4, after = 0, bars = 4, cut = 4 } = hand;
  const { onBeats = 20, onSyllables = 28, late = 20 } = hand;
  const roll = dice(seed);
  const beat = 60_000 / bpm;
  const start = 5000 + 700 * roll();
  let drift = 0;
  const tapped = (k: number) => {
    drift = 0.5 * drift + Math.sqrt(0.75) * onBeats * bell(roll);
    return start + k * beat + drift;
  };
  const beatTaps = Array.from({ length: beats }, (_, k) => tapped(k));
  const first = Math.ceil((beats + wait) / 4);
  const from = first * slotsIn(cut);
  for (let k = 0; k < after; k += 1) beatTaps.push(tapped((first + bars) * 4 + 1 + k));
  const slots: number[] = [];
  for (let s = 0; s < bars * slotsIn(cut); s += 1) if (roll() < 0.6) slots.push(s);
  const taps = slots.map(
    (s) => start + ((from + s) * beat) / cut + late + onSyllables * bell(roll),
  );
  return { beatTaps, taps, slots, start, beat };
}

const seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const slotsOf = (flow: Bars | null) => flow?.syllables.map(({ slot }) => slot);

type Performed = Pick<ReturnType<typeof perform>, 'beatTaps' | 'taps'>;
/** What the app makes of it, one tap after the other. */
function read({ beatTaps, taps }: Performed, bars: number | null = null) {
  const before = beatTaps.filter((t) => t < taps[0]!).reduce(tapBeat, newTake(bars));
  const verse = taps.reduce(tapSyllable, before);
  const after = beatTaps.filter((t) => t > taps.at(-1)!).reduce(tapBeat, verse);
  return flowFrom(takenFrom(after)!)!;
}
/** The share of the syllables that are on their slots. The first bar that is written down is the one the first syllable is in. */
function rightIn(flow: Bars, slots: readonly number[], cut: Cut = 4): number {
  const from = Math.floor(slots[0]! / slotsIn(cut)) * slotsIn(cut);
  const got = new Set(slotsOf(flow));
  return slots.filter((slot) => got.has(slot - from)).length / slots.length;
}

describe('the beat that somebody taps', () => {
  it('is exact where the taps are, and says how far it can be trusted beyond them', () => {
    const steady = Array.from({ length: 8 }, (_, k) => 1000 + k * 600);
    const beat = fitBeat(steady)!;
    expect(beat.ms).toBeCloseTo(600, 6);
    expect(beat.first).toBeCloseTo(1000, 6);
    expect(bpmOf(beat)).toBeCloseTo(100, 6);
    expect(momentOf(beat, 9.5)).toBeCloseTo(1000 + 9.5 * 600, 6);
    // Taps that happen to be perfect do not make a perfect hand.
    expect(beat.spread).toBeGreaterThan(8);
    expect(errorAt(beat, 3.5)).toBeLessThan(errorAt(beat, 12));
    expect(errorAt(beat, 12)).toBeLessThan(errorAt(beat, 40));
    expect(errorAt(beat, -5)).toBeCloseTo(errorAt(beat, 12), 6);
  });

  it('needs four taps, forgives one that is left out, one that bounced and one far off', () => {
    const at = (beats: number[]) => beats.map((k) => 1000 + k * 600);
    expect(fitBeat(at([0, 1, 2]))).toBeNull();
    expect(fitBeat([])).toBeNull();
    expect(fitBeat(at([0, 0.02, 1, 1.03, 2]))).toBeNull();
    expect(fitBeat(at([0, 1, 2, 3]))!.ms).toBeCloseTo(600, 6);
    const gap = fitBeat(at([0, 1, 2, 4, 5, 6]))!;
    expect(gap.ms).toBeCloseTo(600, 6);
    expect(gap.last).toBe(6);
    expect(gap.taps).toBe(6);
    const double = fitBeat(at([0, 1, 1.05, 2, 3, 4]))!;
    expect(double.ms).toBeCloseTo(600, 0);
    expect(double.last).toBe(4);
    const stray = fitBeat(at([0, 1, 2, 3, 4.4, 5, 6, 7, 8, 9]))!;
    expect(stray.ms).toBeCloseTo(600, 6);
    expect(stray.taps).toBe(9);
    // Sixty beats without a tap are still sixty, although no two taps say exactly how long one is.
    const { beatTaps } = perform({ seed: 2, bars: 14, after: 4 });
    const pause = fitBeat(beatTaps)!;
    expect(pause.taps).toBe(20);
    expect(pause.last).toBe(80);
    expect(Math.abs(pause.ms - 60_000 / 92)).toBeLessThan(1);
    // Where nothing is alike there is nothing to take out.
    const wild = fitBeat(at([0, 0.7, 2.2, 2.9, 4.3]))!;
    expect(wild.spread).toBeGreaterThan(60);
  });

  it('lies where it says it does, nineteen times in twenty', () => {
    for (const beats of [8, 16, 32])
      for (const ahead of [0, 8, 24]) {
        const n = 400;
        const good = seeds(n).filter((seed) => {
          const { beatTaps, start, beat: ms } = perform({ seed, beats });
          const beat = fitBeat(beatTaps)!;
          const k = beats - 1 + ahead;
          return Math.abs(momentOf(beat, k) - start - k * ms) < 2 * errorAt(beat, k);
        }).length;
        expect(good / n, `${beats} taps, ${ahead} beats later`).toBeGreaterThan(0.92);
      }
  });

  it('may be left alone for longer the longer it was tapped, and with an uneven hand hardly at all', () => {
    const held = (beats: number, onBeats = 20) =>
      seeds(40).map((seed) => barsAhead(fitBeat(perform({ seed, beats, onBeats }).beatTaps)!));
    const middle = (values: number[]) => [...values].sort((a, b) => a - b)[20]!;
    const [four, eight, sixteen, more] = [4, 8, 16, 32].map((n) => middle(held(n)));
    expect(four).toBe(0);
    expect(eight).toBeGreaterThanOrEqual(1);
    expect(eight).toBeLessThanOrEqual(2);
    expect(sixteen).toBeGreaterThanOrEqual(4);
    expect(sixteen).toBeLessThanOrEqual(9);
    expect(more).toBeGreaterThan(sixteen!);
    expect(middle(held(16, 70))).toBeLessThanOrEqual(1);
    // A bar cut in three has wider slots.
    const beat = fitBeat(perform({ seed: 3 }).beatTaps)!;
    expect(barsAhead(beat, 3)).toBeGreaterThanOrEqual(barsAhead(beat, 4));
    expect(barsAhead(fitBeat(Array.from({ length: 200 }, (_, k) => k * 600))!)).toBe(16);
  });
});

describe('syllables on their slots', () => {
  it('a verse is written down as it was tapped, over four bars and more', () => {
    for (const [bars, beats, after, least] of [
      [4, 16, 0, 0.98],
      [8, 24, 0, 0.98],
      [8, 16, 4, 0.99],
      [16, 32, 4, 0.99],
      // Eight taps do not say how many beats go by in sixteen bars. The syllables do.
      [16, 8, 4, 0.99],
      [16, 6, 4, 0.99],
    ] as const) {
      const all = seeds(60).map((seed) => {
        const hand = perform({ seed, bars, beats, after, bpm: 74 + (seed % 7) * 5 });
        return rightIn(read(hand), hand.slots);
      });
      const right = all.reduce((sum, one) => sum + one, 0) / all.length;
      expect(right, `${bars} bars, ${beats} beats and ${after}`).toBeGreaterThan(least);
    }
  });

  it('eight beats, a verse of eight bars and four beats after it settle where it lies, whatever a beat is cut into', () => {
    for (const cut of [3, 4] as const) {
      const right = seeds(30).filter((seed) => {
        const hand = { seed, cut, bars: 8, beats: 8, after: 4, onBeats: 16, onSyllables: 20 };
        const performed = perform(hand);
        return rightIn(read(performed, 8), performed.slots, cut) > 0.95;
      }).length;
      expect(right, `cut in ${cut}`).toBeGreaterThan(27);
    }
  });

  it('says when all of it may lie a slot too early or too late, and is right when it is sure', () => {
    const outcome = (beats: number, bars: number) => {
      const all = seeds(80).map((seed) => {
        const hand = perform({ seed, beats, bars, bpm: 100 });
        const flow = read(hand);
        return { sure: !flow.doubts, isRight: rightIn(flow, hand.slots) > 0.8 };
      });
      const sure = all.filter((one) => one.sure);
      return {
        sure: sure.length / all.length,
        wrong: sure.filter((one) => !one.isRight).length / Math.max(1, sure.length),
      };
    };
    const [few, enough] = [outcome(6, 8), outcome(24, 4)];
    expect(few.sure).toBeLessThan(0.7);
    expect(enough.sure).toBeGreaterThan(0.95);
    expect(enough.wrong).toBeLessThan(0.03);
    expect(few.wrong).toBeLessThan(0.15);
  });

  it('is right to the last syllable for a hand without fault, however late it is as a whole', () => {
    for (const late of [-30, 0, 45])
      for (const cut of [4, 3] as const) {
        const hand = { seed: 5, cut, late, onBeats: 0, onSyllables: 0, bars: 8 };
        const { beatTaps, taps, slots } = perform(hand);
        const flow = flowFrom({ beat: fitBeat(beatTaps)!, taps })!;
        expect(flow.cut).toBe(cut);
        expect(flow.bpm).toBeCloseTo(92, 1);
        expect(slotsOf(flow)).toEqual(
          slots.map((s) => s - Math.floor(slots[0]! / slotsIn(cut)) * slotsIn(cut)),
        );
        for (const { off } of flow.syllables) expect(Math.abs(off!)).toBeLessThanOrEqual(5);
      }
  });

  it('what it takes for likely about the beat is what happens', () => {
    // Taps that are each off by their own chance, and the beat drawn through them, thousands of times.
    const roll = dice(5);
    const centre = 45;
    const hand = { late: 12, spread: 9 };
    const all = Array.from({ length: 3000 }, () => {
      const beat = fitBeat(Array.from({ length: 16 }, (_, k) => 500 * k + 20 * bell(roll)))!;
      // How far the middle of the syllables really lies from where this beat has it, and how much longer a beat is.
      const shift = 500 * centre - momentOf(beat, centre) + hand.late + hand.spread * bell(roll);
      return doubt(beat, centre, hand).unlikely(shift, 500 - beat.ms);
    });
    const mean = all.reduce((sum, one) => sum + one, 0) / all.length;
    // Where two things are off by chance this comes to one on average, and here to a half:
    // the app trusts the taps on the beat less than it would have to, since real hands stay late for a while.
    const { place, bend, unlikely, pull } = doubt(fitBeat([0, 500, 1000, 1500, 2000])!, 9, hand);
    expect(Math.abs(mean - 0.48)).toBeLessThan(0.04);
    // Its own measures: one times as far off as usual costs a half, wherever it is likeliest otherwise.
    expect(unlikely(hand.late, 0)).toBe(0);
    expect(unlikely(hand.late + place, pull * place)).toBeCloseTo(0.5, 9);
    expect(unlikely(hand.late + place, pull * place + bend)).toBeCloseTo(1, 9);
    expect(unlikely(hand.late - place, -pull * place - bend)).toBeCloseTo(1, 9);
  });

  it('a tap is somewhere in its beat, whatever that is cut into', () => {
    // All the places it may have, each as likely as the app takes it to be, come to one.
    for (const [ms, cut] of [
      [600, 4],
      [500, 3],
    ] as const) {
      const fits = fitBySlotShare(ms / cut, 24, cut);
      const step = ms / cut / 2 / (fits.length - 1);
      const half = fits.reduce((sum, fit) => sum + Math.exp(fit) * step, 0);
      expect(2 * cut * half).toBeCloseTo(1, 1);
      expect(fits[0]!).toBeGreaterThan(fits.at(-1)! + 2);
    }
  });

  it('the verse itself says more exactly how fast the music is', () => {
    const off = seeds(60).map((seed) => {
      const { beatTaps, taps, beat: ms } = perform({ seed, beats: 8, bars: 8, onBeats: 25 });
      const beat = fitBeat(beatTaps)!;
      return [Math.abs(beat.ms - ms), Math.abs(4 * snap(beat, taps, 4).ms - ms)];
    });
    const mean = (which: 0 | 1) => off.reduce((sum, one) => sum + one[which]!, 0) / off.length;
    expect(mean(1)).toBeLessThan(0.6 * mean(0));
  });

  it('tells a beat cut in three from one cut in four, and says four where both would do', () => {
    for (const cut of [3, 4] as const) {
      const found = seeds(60).filter((seed) => {
        const { beatTaps, taps } = perform({ seed, cut });
        return cutOf(fitBeat(beatTaps)!, taps) === cut;
      }).length;
      expect(found, `cut in ${cut}`).toBeGreaterThan(56);
    }
    // One syllable on every beat fits both.
    const beat = fitBeat(Array.from({ length: 16 }, (_, k) => k * 650))!;
    expect(
      cutOf(
        beat,
        [16, 17, 18, 19, 20].map((k) => k * 650),
      ),
    ).toBe(4);
  });

  it('no two syllables share a slot, and none overtakes another', () => {
    expect(shareOut([])).toEqual([]);
    expect(shareOut([0.1, 1.2, 1.9])).toEqual([0, 1, 2]);
    // Two that are both nearest to the same slot: the one that is nearer to its other neighbour gives way.
    expect(shareOut([1.9, 2.3])).toEqual([2, 3]);
    expect(shareOut([1.6, 2.1])).toEqual([1, 2]);
    expect(shareOut([3, 3.1, 3.2])).toEqual([2, 3, 4]);
    expect(shareOut([-0.4, 0.4])).toEqual([-1, 0]);
    const roll = dice(4);
    for (let n = 1; n < 40; n += 1) {
      const places = Array.from({ length: n }, () => roll() * n).sort((a, b) => a - b);
      const slots = shareOut(places);
      expect(slots.every((s, i) => i === 0 || s > slots[i - 1]!)).toBe(true);
    }
  });

  it('a crowd is shared out as well as it can be, however long the row', () => {
    /** The least that all the places together can lie off, tried out one slot after the other. */
    const least = (places: readonly number[]) => {
      const low = Math.floor(Math.min(...places)) - places.length;
      const high = Math.ceil(Math.max(...places)) + places.length;
      let cost = new Array<number>(high - low + 2).fill(0);
      for (const place of places) {
        const next = [Infinity];
        for (let s = low; s <= high; s += 1)
          next.push(Math.min(next.at(-1)!, cost[s - low]! + (place - s) ** 2));
        cost = next;
      }
      return cost.at(-1)!;
    };
    const roll = dice(8);
    for (let n = 1; n < 60; n += 1) {
      let at = 0;
      const places = Array.from({ length: n }, () => (at += roll() ** 2 * 3 - 0.1));
      const slots = shareOut(places);
      const off = slots.reduce((sum, s, i) => sum + (places[i]! - s) ** 2, 0);
      expect(off, `${n} places`).toBeCloseTo(least(places), 9);
    }
  });

  it('a finger that bounced has tapped once, and nothing tapped is nothing', () => {
    expect(clean([500, 100, 120, 520, 900])).toEqual([100, 500, 900]);
    expect(clean([])).toEqual([]);
    const beat = fitBeat([0, 600, 1200, 1800])!;
    expect(flowFrom({ beat, taps: [] })).toBeNull();
    expect(slotsOf(flowFrom({ beat, taps: [2400, 2410] }))).toEqual([0]);
  });

  it('begins with the bar of the first syllable, and can be cut as it is told to', () => {
    const beat = fitBeat(Array.from({ length: 16 }, (_, k) => k * 600))!;
    // The last beat of a bar, then the bar after it, and one syllable of the third.
    const taps = [92, 94, 96, 100, 104, 108, 112].map((s) => s * 150);
    const flow = flowFrom({ beat, taps })!;
    expect(slotsOf(flow)).toEqual([12, 14, 16, 20, 24, 28, 32]);
    expect(flow.bars).toBe(3);
    expect(flow.taken).toEqual({ beat, taps });
    expect(flowFrom({ beat, taps }, 3)!.cut).toBe(3);
    // Nobody raps for longer than these.
    const long = Array.from({ length: (MOST_BARS + 8) * 4 }, (_, k) => (16 + k) * 600);
    expect(flowFrom({ beat, taps: long })!.bars).toBe(MOST_BARS);
  });

  it('counts twice as fast where only every other beat was tapped, and only there', () => {
    let right = 0;
    for (const seed of seeds(60)) {
      const bpm = 80 + (seed % 6) * 8;
      const { beatTaps, taps, slots } = perform({ seed, beats: 32, bpm });
      expect(isHurried(fitBeat(beatTaps)!, clean(taps)), `seed ${seed}`).toBe(false);
      const [all, half] = [beatTaps, beatTaps.filter((_, k) => k % 2 === 0)].map((beats) =>
        read({ beatTaps: beats, taps }),
      );
      expect(Math.abs(all!.bpm - bpm)).toBeLessThan(2);
      if (Math.abs(half!.bpm - bpm) < 2 && rightIn(half!, slots) > 0.9) right += 1;
    }
    expect(right).toBeGreaterThan(55);
    expect(isHurried(fitBeat([0, 600, 1200, 1800])!, [2400])).toBe(false);
    // The same line, counted faster: it is known exactly as well.
    const beat = fitBeat(perform({ seed: 9 }).beatTaps)!;
    const fast = fasterBeat(beat, 2);
    expect(momentOf(fast, 14)).toBeCloseTo(momentOf(beat, 7), 6);
    expect(errorAt(fast, 60)).toBeCloseTo(errorAt(beat, 30), 6);
    expect(barsAhead(fasterBeat(fast, 0.5))).toBe(barsAhead(beat));
  });

  it('one syllable a little off does not pull the others along', () => {
    const beat = fitBeat(Array.from({ length: 16 }, (_, k) => k * 600))!;
    const taps = [16, 17, 18, 19, 20, 21, 22, 23].map((k) => k * 600);
    const { slots, off } = snap(beat, [...taps, 24 * 600 + 60], 4);
    expect(slots).toEqual([64, 68, 72, 76, 80, 84, 88, 92, 96]);
    expect(Math.round(off.at(-1)!)).toBeGreaterThan(45);
    expect(Math.abs(off[0]!)).toBeLessThan(12);
  });
});

const flow = (slots: number[], more: Partial<Bars> = {}): Bars => ({
  bpm: 90,
  cut: 4,
  bars: 2,
  syllables: slots.map((slot) => ({ slot, off: 5 })),
  ...more,
});

describe('changing a flow', () => {
  it('moves all of it by a slot or a beat, with as many bars as that takes', () => {
    const one = flow([0, 3, 16]);
    expect(slotsOf(moveAll(one, 1))).toEqual([1, 4, 17]);
    expect(moveAll(one, 1).bars).toBe(2);
    // Before the first bar there is another one, and what is empty then falls away.
    const back = moveAll(one, -1);
    expect(slotsOf(back)).toEqual([15, 18, 31]);
    expect(back.bars).toBe(2);
    const far = moveAll(flow([0, 3, 17]), -4);
    expect(slotsOf(far)).toEqual([12, 15, 29]);
    expect(moveAll(flow([0, 3, 31]), 1)).toMatchObject({ bars: 3 });
    expect(slotsOf(moveAll(flow([14, 20], { bars: 2 }), 4))).toEqual([2, 8]);
    expect(moveAll(flow([14, 20], { bars: 2 }), 4).bars).toBe(1);
    expect(moveAll(flow([]), 3)).toEqual(flow([]));
    for (const by of [1, 5, 16, -7, -16])
      expect(slotsOf(moveAll(moveAll(one, by), -by))).toEqual([0, 3, 16]);
  });

  it('moves everything from one slot on, up to what comes before it and no further', () => {
    const one = flow([0, 3, 32, 47], { bars: 3 });
    expect(slotsOf(moveFrom(one, 32, 1))).toEqual([0, 3, 33, 48]);
    expect(moveFrom(one, 32, 1)!.bars).toBe(4);
    expect(slotsOf(moveFrom(one, 32, -28))).toEqual([0, 3, 4, 19]);
    expect(moveFrom(one, 32, -28)!.bars).toBe(2);
    expect(moveFrom(one, 32, -29)).toBeNull();
    // The slot itself need not have a syllable, and before the first one there is nothing.
    expect(slotsOf(moveFrom(one, 20, 2))).toEqual([0, 3, 34, 49]);
    expect(slotsOf(moveFrom(one, 0, 1))).toEqual([1, 4, 33, 48]);
    expect(moveFrom(one, 0, -1)).toBeNull();
    expect(moveFrom(one, 48, 1)).toEqual(one);
    expect(moveFrom(one, 32, 0)).toEqual(one);
    // What is still open goes along with it, and so it does when all of it is moved.
    const open = { ...one, doubts: [{ from: 32, by: 1 }] };
    const from = (moved: typeof open | null) => moved!.doubts.map((doubt) => doubt.from);
    expect(from(moveFrom(open, 32, 1))).toEqual([33]);
    expect(from(moveFrom(open, 3, 1))).toEqual([33]);
    expect(from(moveFrom(open, 40, 1))).toEqual([32]);
    expect(from(moveAll(open, 2))).toEqual([34]);
    expect(from(moveAll(open, -1))).toEqual([47]);
    expect('doubts' in moveAll(one, 2)).toBe(false);
    // And the bar from which on it may have been misread.
    const loose = { ...one, looseFrom: 32 };
    expect(moveAll(loose, 2).looseFrom).toBe(34);
    expect(moveAll(loose, 2).looseFrom! - moveAll(loose, 2).syllables[0]!.slot).toBe(
      32 - one.syllables[0]!.slot,
    );
    expect(moveFrom(loose, 32, 1)!.looseFrom).toBe(33);
    expect(moveFrom(loose, 33, 1)!.looseFrom).toBe(32);
    expect('looseFrom' in moveAll(one, 2)).toBe(false);
    expect('looseFrom' in moveFrom(one, 32, 1)!).toBe(false);
  });

  it('adds, takes away and moves single ones, never two on a slot and never past a neighbour', () => {
    const one = flow([0, 4, 6]);
    expect(slotsOf(addAt(one, 2))).toEqual([0, 2, 4, 6]);
    expect(addAt(one, 4)).toBe(one);
    expect(slotsOf(removeAt(one, 4))).toEqual([0, 6]);
    expect(slotsOf(moveTo(one, 4, 5))).toEqual([0, 5, 6]);
    expect(canMove(one, 4, 6)).toBe(false);
    expect(canMove(one, 4, 7)).toBe(false);
    expect(canMove(one, 4, 0)).toBe(false);
    expect(canMove(one, 6, 4)).toBe(false);
    expect(canMove(one, 6, 5)).toBe(true);
    expect(canMove(one, 0, -1)).toBe(false);
    expect(canMove(flow([3, 6]), 3, 0)).toBe(true);
    expect(canMove(one, 6, 31)).toBe(true);
    expect(canMove(one, 6, 32)).toBe(false);
    expect(moveTo(one, 4, 7)).toBe(one);
    // How far it was tapped from its old slot says nothing about the new one.
    expect(moveTo(one, 4, 5).syllables[1]).toEqual({ slot: 5 });
    expect(addAt(one, 2).syllables[1]).toEqual({ slot: 2 });
  });

  it('marks a syllable as heavy or as a rhyme, and takes the mark away again', () => {
    const one = flow([0, 4]);
    const heavy = markAt(one, 4, { stress: true });
    expect(heavy.syllables[1]).toEqual({ slot: 4, off: 5, stress: true });
    const both = markAt(heavy, 4, { rhyme: 'B' });
    expect(both.syllables[1]).toEqual({ slot: 4, off: 5, stress: true, rhyme: 'B' });
    expect(markAt(both, 4, { stress: false }).syllables[1]).toEqual({
      slot: 4,
      off: 5,
      rhyme: 'B',
    });
    expect(markAt(both, 4, { rhyme: null }).syllables[1]).toEqual({
      slot: 4,
      off: 5,
      stress: true,
    });
    expect(both.syllables[0]).toEqual({ slot: 0, off: 5 });
  });

  it('cuts words into syllables where they are typed with a hyphen', () => {
    expect(syllablesOf('Ta-ble and chair')).toEqual(['Ta-', 'ble', 'and', 'chair']);
    expect(syllablesOf('  one\n two-  three — four ')).toEqual(['one', 'two-', 'three', 'four']);
    expect(syllablesOf("don't, stop! 1-2")).toEqual(["don't,", 'stop!', '1-', '2']);
    expect(syllablesOf('ca\u2011fé')).toEqual(['ca-', 'fé']);
    expect(syllablesOf(' - , ')).toEqual([]);
  });
});

describe('what there is to see in a flow', () => {
  it('counts what falls on the beat, halfway and between', () => {
    const { perBar, onBeat, halfway, between, silent, aSecond } = shapeOf(
      flow([0, 2, 3, 4, 8, 11, 16, 18, 24]),
    );
    expect(perBar).toEqual([6, 3]);
    expect([onBeat, halfway, between]).toEqual([5, 2, 2]);
    // Nothing on the fourth beat in either bar.
    expect(silent).toEqual([3]);
    // Eight steps in six beats at ninety: four seconds.
    expect(aSecond).toBeCloseTo(8 / 4, 6);
    const thirds = shapeOf(flow([0, 1, 2, 3], { cut: 3, bars: 1 }));
    expect([thirds.onBeat, thirds.halfway, thirds.between]).toEqual([2, 0, 2]);
    expect(shapeOf(flow([5])).aSecond).toBe(0);
    // It is counted from the first syllable on, wherever that is.
    expect(shapeOf(flow([4, 8, 12])).aSecond).toBeCloseTo(90 / 60, 6);
    // Bars in which nobody raps do not make a rapper slow, wherever they are.
    const beats = [0, 4, 8, 12];
    const again = beats.map((slot) => slot + 5 * 16);
    expect(shapeOf(flow([...beats, ...again], { bars: 6 })).aSecond).toBeCloseTo(90 / 60, 6);
    expect(shapeOf(flow(beats, { bars: 9 })).aSecond).toBeCloseTo(90 / 60, 6);
    expect(shapeOf(flow(again, { bars: 6 })).aSecond).toBeCloseTo(90 / 60, 6);
    expect(shapeOf(flow([])).silent).toEqual([0, 1, 2, 3]);
  });

  it('finds bars with the same rhythm, also where one is varied a little', () => {
    const bar = [0, 2, 4, 7, 10, 12];
    const at = (n: number, slots: number[]) => slots.map((s) => s + 16 * n);
    const { form, isVaried } = shapeOf(
      flow(
        [
          ...at(0, bar),
          ...at(1, [1, 3, 5, 9, 11, 13]),
          ...at(2, bar),
          ...at(3, [0, 2, 4, 7, 10, 13]),
          ...at(5, [0, 8]),
        ],
        { bars: 6 },
      ),
    );
    expect(form).toEqual([0, 1, 0, 0, null, 5]);
    expect(isVaried).toEqual([false, false, false, true, false, false]);
    // Bars with one or two syllables are alike only where they are the same.
    expect(shapeOf(flow([0, 20], { bars: 2 })).form).toEqual([0, 1]);
    // Thirty-two bars can each have a rhythm of their own.
    const bits = Array.from({ length: 32 }, (_, n) =>
      at(
        n,
        [0, 1, 2, 3, 4].flatMap((bit) =>
          (n >> bit) & 1 ? [3 * bit, 3 * bit + 1, 3 * bit + 2] : [15],
        ),
      ),
    ).map((bar) => [...new Set(bar)].sort((a, b) => a - b));
    expect(shapeOf(flow(bits.flat(), { bars: 32 })).form).toEqual(bits.map((_, n) => n));
  });

  it('says where a rhyme falls most often', () => {
    let one = flow([12, 28, 44, 58, 60], { bars: 4 });
    for (const slot of [12, 28, 58]) one = markAt(one, slot, { rhyme: 'A' });
    one = markAt(one, 44, { rhyme: 'C' });
    expect(shapeOf(one).rhymes).toEqual([
      { rhyme: 'A', times: 3, slot: 12, there: 2 },
      { rhyme: 'C', times: 1, slot: 12, there: 1 },
    ]);
    // On two slots equally often: the earlier one.
    let two = flow([14, 21], { bars: 2 });
    for (const slot of [14, 21]) two = markAt(two, slot, { rhyme: 'B' });
    expect(shapeOf(two).rhymes).toEqual([{ rhyme: 'B', times: 2, slot: 5, there: 1 }]);
  });
});

describe('a flow written down', () => {
  /** The slots at which notes begin, read back from the notation by the reader that songs go through. */
  const readBack = (pattern: string, cut: Cut) =>
    patternTimeline('4/4', pattern, 60).onsets.map(({ beat }) => beat * cut);

  it('every beat there can be is read back as it was', () => {
    for (const cut of [4, 3] as const)
      for (let bits = 1; bits < 1 << cut; bits += 1) {
        const isOn = Array.from({ length: cut }, (_, i) => (bits & (1 << i)) !== 0);
        const slots = isOn.flatMap((on, i) => (on ? [i] : []));
        const abc = beatAbc(isOn);
        const back = readBack(`${abc} z z z |`, cut);
        expect(back.length, abc).toBe(slots.length);
        back.forEach((slot, i) => expect(slot, abc).toBeCloseTo(slots[i]!, 2));
      }
    expect(beatAbc([true, true, true, true])).toBe('B/4B/4B/4B/4');
    expect(beatAbc([true, false, false, true])).toBe('B3/4B/4');
    expect(beatAbc([false, false, true, false])).toBe('z/2B/2');
    expect(beatAbc([true, true, true])).toBe('(3:2:3B/2B/2B/2');
    expect(beatAbc([true, false, true])).toBe('(3:2:2BB/2');
  });

  it('whole flows are read back as they were, with full bars', () => {
    const roll = dice(11);
    for (const cut of [4, 3] as const)
      for (let i = 0; i < 30; i += 1) {
        const bars = 1 + (i % 4);
        const all = Array.from({ length: bars * slotsIn(cut) }, (_, s) => s);
        const slots = all.filter(() => roll() < 0.5);
        const one = flow(slots, { cut, bars });
        const back = readBack(patternOf(one), cut);
        expect(back.length).toBe(slots.length);
        back.forEach((slot, k) => expect(slot).toBeCloseTo(slots[k]!, 2));
        const score = parseScore(flowAbc(one));
        expect(score.bars).toHaveLength(bars);
        expect(score.warnings).toEqual([]);
        for (const bar of score.bars) expect(bar.lengthTicks).toBe(bar.nominalTicks);
      }
    expect(barsAbc(flow([0, 20], { bars: 3 }))).toEqual(['B z z z', 'z B z z', 'z4']);
  });

  it('each syllable has its word under it, also where words are missing or have odd signs', () => {
    // Two bars, and then two more on the next line.
    const one = { ...flow([0, 2, 20, 32, 36], { bars: 4 }), words: 'Ta-ble | with *four* legs' };
    const abc = flowAbc(one);
    expect(abc.split('\n').filter((line) => line.startsWith('w:'))).toEqual([
      'w: Ta-ble with ',
      'w: four legs ',
    ]);
    const words = parseScore(abc).melody.map(({ lyric }) => lyric);
    expect(words).toHaveLength(5);
    const few = flowAbc({ ...one, words: 'one' });
    expect(few).toContain('w: one **\n');
    expect(few).toContain('w: **\n');
    expect(flowAbc({ ...one, words: '' })).not.toContain('w:');
  });

  it('counts the slots the way musicians do', () => {
    expect([0, 1, 2, 3, 4, 13].map((slot) => slotName(slot, 4))).toEqual([
      '1',
      '1 e',
      '1 and',
      '1 a',
      '2',
      '4 e',
    ]);
    expect([0, 1, 2, 10].map((slot) => slotName(slot, 3))).toEqual([
      '1',
      '1, second third',
      '1, last third',
      '4, second third',
    ]);
  });
});
