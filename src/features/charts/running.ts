// What runs through a chart: the band, which the app plays itself, or a record
// that plays in the room. Both say all the time where the song is, and the page
// lights up what sounds.

import { signal, type Signal } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { viewWindow } from '../../app/host';
import { audioReady, click, endOwnSounds, output, perfTimeOf, audio } from '../../audio/engine';
import { playBand, type Band } from '../../audio/band';
import { bandPlays, type Player } from '../../engine/charts/band';
import { beatOf, type BarSpan } from '../../engine/charts/chart';
import { clockOf, type RecordClock, type Tap } from '../../engine/charts/record';

/** What sounds now. */
export interface Place {
  bar: number;
  /** Which of the chords of this bar. */
  chord: number;
  /** Which beat of it, from 0. */
  beat: number;
}

export type Running = 'band' | 'record';

/** Which bars go round and round, first and last. */
export interface Round {
  from: number;
  to: number;
}

const same = (a: Place | null, b: Place | null) =>
  a === b || (a && b && a.bar === b.bar && a.chord === b.chord && a.beat === b.beat);

/** Where in the song an eighth note lies. Null before and after it. */
export function placeAt(bars: readonly BarSpan[], eighth: number): Place | null {
  const bar = lastFrom(bars, (one) => one.from <= eighth);
  const its = bars[bar];
  if (!its || eighth >= its.from + its.long) return null;
  return {
    bar,
    chord: Math.max(
      0,
      lastFrom(its.spans, (span) => span.from <= eighth + 1e-6),
    ),
    beat: Math.floor((eighth - its.from) / beatOf(its.bar.meter)),
  };
}

/** And where a second of the record lies. */
export function placeOnRecord(bars: readonly BarSpan[], second: number): Place | null {
  const bar = lastFrom(bars, (one) => one.at !== undefined && one.at.from <= second);
  const its = bars[bar];
  if (!its?.at || second >= its.at.to) return null;
  const share = (second - its.at.from) / (its.at.to - its.at.from);
  return placeAt(bars, its.from + share * its.long);
}

/** The last one that fits, of a row in which those that fit come first. -1 when none does. */
function lastFrom<T>(all: readonly T[], fits: (one: T) => boolean): number {
  let [low, high] = [0, all.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (fits(all[middle]!)) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

/** The record is over when its last bar has gone by for so many seconds. Until then a tap can still put it right. */
const SILENCE = 5;

/** A round is written down so many times in a row: then nothing is heard of its seam. */
const ROUNDS = 12;

export class Runner {
  readonly running: Signal<Running | null> = signal(null);
  readonly place: Signal<Place | null> = signal(null);
  /** The bar that sounds, or where none does, the one that comes next. */
  readonly ahead: Signal<number> = signal(0);
  /** Which beat is counted before the band begins, from 1. */
  readonly counted: Signal<number | null> = signal(null);
  /** How fast the record turns, compared with the one that was written down. */
  readonly rate = signal(1);
  /** The recordings the band plays with could not be fetched. */
  readonly isWithoutBand = signal(false);
  /** Which bars it plays round and round. */
  round: Round | null = null;
  private band: Band | null = null;
  private resting: ReadonlySet<Player> = new Set();
  private frame = 0;
  private taps: Tap[] = [];
  private clock: RecordClock | null = null;
  /** A start that takes a moment is not to begin after it was called off. */
  private wish = 0;

  constructor(private bars: readonly BarSpan[]) {}

  /** The same song in another key or plainer: its places stay what they are. */
  become(bars: readonly BarSpan[]): void {
    this.bars = bars;
  }

  /**
   * Lets the band play from a bar on, after a count of one bar. One that plays already falls silent,
   * and what is seen stays until the new one is heard.
   */
  async play(how: {
    from: number;
    round: Round | null;
    /** How long an eighth note is, in seconds. */
    eighth: number;
    isCounted: boolean;
  }): Promise<void> {
    if (this.running.value !== 'band') this.stop();
    const wish = this.halt();
    const { eighth, round } = how;

    this.round = round;
    this.isWithoutBand.value = false;
    this.ahead.value = how.from;
    this.running.value = 'band';
    const all = bandPlays(this.bars);
    const start = this.bars[how.from]!;
    const last = this.bars[round ? round.to : this.bars.length - 1]!;
    const end = last.from + last.long;
    const begins = round ? this.bars[round.from]!.from : 0;
    const long = end - begins;
    const strokes = round
      ? Array.from({ length: ROUNDS }, (_, i) =>
          all
            .filter(({ at }) => at >= begins && at < end)
            .map((stroke) => ({ ...stroke, at: stroke.at + i * long })),
        ).flat()
      : all;
    const beat = beatOf(start.bar.meter);
    const count = how.isCounted ? start.long / beat : 0;
    const startIn = 0.12 + count * beat * eighth;
    let band: Band;
    try {
      await audioReady();
      band = await playBand(strokes, {
        from: start.from,
        to: round ? begins + ROUNDS * long : end,
        eighth,
        startIn,
        onEnd: () =>
          round ? void this.play({ ...how, from: round.from, isCounted: false }) : this.stop(),
      });
    } catch {
      if (wish !== this.wish) return;
      this.stop();
      this.isWithoutBand.value = true;
      return;
    }
    if (wish !== this.wish) return band.stop();
    for (const player of this.resting) band.rest(player, true);
    this.band = band;
    const tap = audio().createGain();
    tap.connect(output());
    for (let i = 0; i < count; i += 1)
      click(band.start - (count - i) * beat * eighth, i === 0, 0.35, tap);
    this.release = () => {
      endOwnSounds(tap, audio().currentTime);
      tap.disconnect();
    };
    const begun = perfTimeOf(band.start);
    this.follow(() => {
      const gone = (performance.now() - begun) / 1000 / eighth;
      const beats = Math.floor(gone / beat) + count + 1;
      this.counted.value = gone < 0 && beats >= 1 ? beats : null;
      // Where nothing is counted it is about to begin, and the light is there already.
      if (gone < 0) return how.isCounted ? null : placeAt(this.bars, start.from);
      const at = start.from + gone;
      return placeAt(this.bars, round ? begins + ((at - begins) % long) : at);
    });
  }
  private release: (() => void) | null = null;

  /** Somebody says: the record is at the beginning of this bar now. */
  tap(bar: number): void {
    const at = this.bars[bar]?.at?.from;
    if (at === undefined) return;
    const isFirst = this.running.value !== 'record';
    if (isFirst) {
      this.stop();
      this.taps = [];
    }
    this.ahead.value = bar;
    this.taps.push({ real: performance.now() / 1000, at });
    this.clock = clockOf(this.taps);
    this.rate.value = this.clock.rate;
    if (!isFirst) return;
    this.running.value = 'record';
    const end = Math.max(...this.bars.map((one) => one.at?.to ?? 0));
    this.follow(() => {
      const second = this.clock!.at(performance.now() / 1000);
      if (second > end + SILENCE) this.stop();
      return placeOnRecord(this.bars, second);
    });
  }

  /** The light is a little early or late: all that was tapped was. */
  nudge(seconds: number): void {
    this.taps = this.taps.map(({ real, at }) => ({ real, at: at + seconds }));
    this.clock = clockOf(this.taps);
  }

  rest(player: Player, isResting: boolean): void {
    const resting = new Set(this.resting);
    if (isResting) resting.add(player);
    else resting.delete(player);
    this.resting = resting;
    this.band?.rest(player, isResting);
  }

  /** Ends what sounds, and what follows it. Returns the wish that counts from now on. */
  private halt(): number {
    viewWindow().cancelAnimationFrame(this.frame);
    this.band?.stop();
    this.band = null;
    this.release?.();
    this.release = null;
    return (this.wish += 1);
  }

  stop(): void {
    this.halt();
    this.round = null;
    this.running.value = null;
    this.place.value = null;
    this.counted.value = null;
    this.rate.value = 1;
  }

  private follow(where: () => Place | null): void {
    const wish = this.wish;
    const look = () => {
      const now = where();
      // It may have come to its end just now.
      if (wish !== this.wish) return;
      const before = this.place.value;
      if (!same(now, before)) {
        // (Where the record has a gap between two lines, the next line is what one waits for.)
        if (now) this.ahead.value = now.bar;
        else if (before) this.ahead.value = Math.min(before.bar + 1, this.bars.length - 1);
        this.place.value = now;
      }
      this.frame = viewWindow().requestAnimationFrame(look);
    };
    viewWindow().cancelAnimationFrame(this.frame);
    look();
  }
}

/** Something that runs through these bars. It stops when the page is left. */
export function useRunner(bars: readonly BarSpan[]): Runner {
  const first = useRef(bars);
  const runner = useMemo(() => new Runner(first.current), []);
  runner.become(bars);
  useEffect(() => () => runner.stop(), [runner]);
  return runner;
}
