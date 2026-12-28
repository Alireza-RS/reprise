// A tune with chord letters, as somebody at a piano would play it who has only
// that page: a low note where a bar begins, and the chord on the beats between.

import { nearestShape } from '../charts/band';
import { parseChord, type Chord } from '../music/chords';
import { beatTicksFor, chordAt, TICKS_PER_QUARTER, TICKS_PER_WHOLE, type Score } from './score';
import { barLength, eventTicks, inForce, type Sheet } from './sheet';

/** Some keys that go down together. When and how long is in ticks from the beginning. */
export interface Touch {
  at: number;
  dur: number;
  midi: number[];
  /** The low notes of the left hand, and not the chords between them. */
  isLow: boolean;
}

/** A bar as somebody sees it who accompanies. */
interface Bar {
  /** How long it is, how long it should be, and how long a beat is, in ticks. */
  long: number;
  whole: number;
  beat: number;
  /** The chords written in it, by their place in the bar. None at all is a letter that says "no chord", or nothing anybody could read. */
  chords: readonly { at: number; chord: Chord | null }[];
}

/** Between these keys the chords stay: under most tunes, and above the low notes. */
const HAND = { low: 48, high: 69, middle: 57 } as const;
/** The low note is the one of its name from here on. */
const LOWEST = 36;

const HAIR = 1;
const mod12 = (n: number) => ((n % 12) + 12) % 12;
const low = (pc: number) => LOWEST + mod12(pc - LOWEST);

/** Where in a bar the two parts of the hand's work fall: beats of a bar that is as long as it should be, or the last ones of a short one that leads up to it. */
function beatsOf({ long, whole, beat }: Bar, isFirst: boolean): { at: number; place: number }[] {
  const missing = isFirst && long < whole - HAIR ? whole - long : 0;
  const out: { at: number; place: number }[] = [];
  for (let place = 0; place * beat - missing < long - HAIR; place += 1) {
    const at = place * beat - missing;
    if (at >= -HAIR) out.push({ at: Math.max(0, at), place });
  }
  return out;
}

export function accompany(bars: readonly Bar[]): Touch[] {
  const out: Touch[] = [];
  let shape: number[] | null = null;
  let shaped: Chord | null = null;
  let now: Chord | null = null;
  let start = 0;
  bars.forEach((bar, b) => {
    const { beat, long, whole } = bar;
    const beats = Math.max(1, Math.round(whole / beat));
    const isRolling = beat === 1.5 * TICKS_PER_QUARTER;
    const touch = (at: number, dur: number, midi: number[], isLow: boolean) =>
      out.push({ at: start + at, dur, midi, isLow });
    let next = 0;
    for (const { at, place } of beatsOf(bar, b === 0)) {
      const lasts = Math.min(beat, long - at);
      let isNew = false;
      // What changes within a beat changes on it: a hand that accompanies goes with the beat.
      while (next < bar.chords.length && bar.chords[next]!.at < at + beat / 2 - HAIR) {
        const { chord } = bar.chords[next]!;
        isNew ||= chord?.symbol !== now?.symbol;
        now = chord;
        next += 1;
      }
      if (!now) continue;
      const chord: Chord = now;
      if (chord.intervals.length > 1 && chord.symbol !== shaped?.symbol) {
        shape = nearestShape(chord, shape, HAND);
        shaped = chord;
      }
      const isStrong = place === 0 || isNew;
      const isHalf = beats === 4 && place === 2;
      if (isStrong || isHalf) {
        // Where a chord stays, its root and its fifth take turns.
        const fifth = chord.pitchClasses.find((pc) => [6, 7].includes(mod12(pc - chord.root)));
        const other = !isNew && isHalf && chord.bass === chord.root ? fifth : undefined;
        touch(
          at,
          Math.min(long - at, (beats > 2 ? 1.6 : 1) * beat),
          [low(other ?? chord.bass)],
          true,
        );
      }
      if (chord.intervals.length < 2) continue;
      const third = beat / 3;
      if (isRolling) {
        for (const k of [1, 2])
          if (k * third < lasts - HAIR) touch(at + k * third, 0.9 * third, shape!, false);
      } else if (beats < 3) {
        if (beat / 2 < lasts - HAIR) touch(at + beat / 2, 0.45 * beat, shape!, false);
      } else if (place !== 0 && !isHalf) touch(at, 0.85 * lasts, shape!, false);
    }
    // One that comes at the very end of a bar holds from the next one on.
    for (; next < bar.chords.length; next += 1) now = bar.chords[next]!.chord;
    start += long;
  });
  return out;
}

const wholeOf = ({ num, den }: { num: number; den: number }) => (num * TICKS_PER_WHOLE) / den;

/** What goes with a tune that has chord letters above it, bar by bar in the order in which it is played. Nothing where there are none. */
export function accompanySheet(
  sheet: Sheet,
  order: readonly number[] = [...sheet.bars.keys()],
): Touch[] {
  const holds = inForce(sheet);
  let held: Chord | null = null;
  const bars = sheet.bars.map((bar, b) => {
    const { meter } = holds[b]!;
    const chords: { at: number; chord: Chord | null }[] = [];
    let at = 0;
    for (const event of bar.voices[0]!) {
      if (event.chord) chords.push({ at, chord: parseChord(event.chord) });
      at += eventTicks(event);
    }
    // Going back to a bar without a letter: the one that was written before it holds there.
    if (held && chords[0]?.at !== 0) chords.unshift({ at: 0, chord: held });
    if (chords.length > 0) held = chords.at(-1)!.chord;
    return { long: barLength(bar), whole: wholeOf(meter), beat: beatTicksFor(meter), chords };
  });
  return accompany(order.map((b) => bars[b]!));
}

/** The same for a song. */
export function accompanyScore(score: Score): Touch[] {
  return accompany(
    score.playOrder.map((i) => {
      const { startTick, lengthTicks, nominalTicks } = score.bars[i]!;
      const chords = score.chordSymbols
        .filter((one) => one.startTick >= startTick && one.startTick < startTick + lengthTicks)
        .map((one) => ({ at: one.startTick - startTick, chord: one.chord }));
      // Going back to a bar without a letter: the one that was written before it holds there.
      const held = chords[0]?.at === 0 ? null : chordAt(score, startTick);
      return {
        long: lengthTicks,
        whole: nominalTicks,
        beat: score.beatTicks,
        chords: held ? [{ at: 0, chord: held.chord }, ...chords] : chords,
      };
    }),
  );
}
